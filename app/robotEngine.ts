// Движок запусков перека: волны заданий уходят провайдеру пакетом, результаты принимаются теми же проверками, что и ручной ответ.
// Вызывается по расписанию (Cron) и при открытом экране /robot; повторные вызовы безопасны (все переходы защищены условиями в базе).
import { EDITORIAL_STANDARD } from "./editorialStandard.ts";
import { failTask, MAX_ATTEMPTS, requeueTask } from "../db/robotTaskStore.ts";
import { activeRunsCount, addBatchProgress, cancelQueuedRun, claimedInBatch, claimForBatch, closeBatch, DEFAULT_RUN_LIMITS, lockForSettle, unlockSettle, createRun, finishBatch, inFlightBatches, logEvent, markBatchSubmitted, promoteNextRun, queuedRuns, runStats, setQueuePaused, type RunLimits, nextWaveTasks, openRuns, reserveBatch, runById, runInFlight, runTaskCount, setRunStatus, taskById, updateBatchProgress, type BatchRow, type RunRow } from "../db/robotRunStore.ts";
import { readRobotResponse } from "./robotModel.ts";
import { parseModelResponse } from "./parseModelResponse.ts";
import { pageOfRef } from "./robotPlan.ts";
import { submitAnswers, type LoadUnits } from "./robotService.ts";
import type { BatchProvider, BatchResult } from "./robotProvider.ts";
import type { TaskRow } from "../db/robotTaskStore.ts";
import type { Unit } from "./batchModel.ts";

const label = (task: TaskRow) => `задание № ${task.id} (${task.page}: ${task.refs[0]}${task.refs.length > 1 ? "…" : ""})`;

export async function startRun(db: D1Database, provider: BatchProvider, input: { tractate: string; perek: number; waveSize: number; limit?: number }, now = new Date().toISOString(), limits: RunLimits = DEFAULT_RUN_LIMITS) {
  // перек идёт сразу, только если есть свободное место и впереди никто не ждёт; иначе встаёт в очередь (переки идут по одному)
  const queued = (await activeRunsCount(db)) >= limits.activeRuns || (await queuedRuns(db)).length > 0;
  const created = await createRun(db, { ...input, provider: provider.name, queued }, now);
  if (!created) return null;
  const note = `${created.tasks} заданий${input.limit ? " (пробный: первые " + input.limit + ")" : ""}, волны по ${input.waveSize} (${provider.label})`;
  await logEvent(db, "info", queued ? `В очередь: перек ${input.perek} — ${note}; позиция ${(await queuedRuns(db)).length}` : `Запуск: ${note}`, { runId: created.run.id, tractate: input.tractate, perek: input.perek }, now);
  return { ...created, queued };
}

/** Остановка: ещё не отправленные задания возвращаются в ручную очередь, отправленные дорабатывают. */
export async function stopRun(db: D1Database, runId: number, now = new Date().toISOString()): Promise<boolean> {
  const run = await runById(db, runId);
  if (run?.status === "queued") { // перек ещё не начат: снимаем с очереди
    const cancelled = await cancelQueuedRun(db, runId, now);
    if (cancelled) await logEvent(db, "info", `Перек ${run.perek} снят с очереди, задания вернулись в ручную очередь`, { runId, tractate: run.tractate, perek: run.perek }, now);
    return cancelled;
  }
  if (!run || run.status !== "active") return false;
  const released = await db.prepare("UPDATE robot_tasks SET run_id=NULL WHERE run_id=? AND batch_id IS NULL AND status='queued'").bind(runId).run();
  await logEvent(db, "info", `Остановка по просьбе: в ручную очередь возвращено заданий: ${released.meta.changes}`, { runId, tractate: run.tractate, perek: run.perek }, now);
  if ((await queuedRuns(db)).length) { await setQueuePaused(db, true); await logEvent(db, "info", "Очередь на паузе: следующий перек сам не начнётся, пока вы не нажмёте «Продолжить очередь»", {}, now); }
  if ((await runInFlight(db, runId)) === 0) { await setRunStatus(db, runId, "stopped", now); await logEvent(db, "info", "Запуск остановлен", { runId, tractate: run.tractate, perek: run.perek }, now); }
  else await setRunStatus(db, runId, "stopping", now);
  return true;
}

/** Ответ проверяется как при ручной вставке, но ничего не сохраняется (имитация). */
async function validateOnly(load: LoadUnits, task: TaskRow, text: string): Promise<string[]> {
  let parsed: unknown;
  try { parsed = parseModelResponse(text); } catch (error) { return [`Ответ не разобран: ${error instanceof Error ? error.message : "ошибка"}`]; }
  const units: Unit[] = [];
  for (const page of [...new Set(task.refs.map(pageOfRef))]) for (const unit of await load(task.tractate, page)) if (task.refs.includes(unit.parts[0].ref) && !units.some((item) => item.id === unit.id)) units.push(unit);
  return readRobotResponse(units, parsed).filter((result) => !result.ok).map((result) => `${result.ref || "ответ"}: ${(result as { error: string }).error}`);
}

/** Лимит внешних запросов одного вызова Worker на бесплатном тарифе — 50 (на платном Workers — 1000): за вызов принимается ограниченная порция заданий (по умолчанию 40; на бесплатном тарифе задайте ROBOT_TICK_TASKS=5), остальные — в следующих вызовах. */
export const DEFAULT_TICK_TASKS = 40;
/** Пакет в статусе «отправляется» дольше этого времени считается оборванным. */
export const STUCK_SUBMIT_MS = 3 * 60_000;
const isBudgetError = (text: string) => /too many subrequests/i.test(text);

async function processBatch(db: D1Database, provider: BatchProvider, load: LoadUnits, batch: BatchRow, run: RunRow | null, results: BatchResult[], now: string, limit: number) {
  const owner = Math.random().toString(36).slice(2, 10), stale = new Date(Date.parse(now) - 3 * 60_000).toISOString();
  let ok = 0, failed = 0, input = 0, output = 0, handled = 0, more = false;
  const where = { runId: batch.runId, tractate: run?.tractate ?? null, perek: run?.perek ?? null };
  const waiting = await claimedInBatch(db, batch.id);
  for (const taskId of waiting) {
    if (handled >= limit) { more = true; break; }
    if (!(await lockForSettle(db, taskId, batch.id, owner, now, stale))) { more = true; continue; } // это задание принимает другой вызов
    const task = await taskById(db, taskId);
    if (!task || task.status !== "claimed" || task.batchId !== batch.id) continue; // задание уже обработано иначе
    const result = results.find((item) => item.id === `task-${taskId}`);
    let errors: string[] = [];
    if (!result || result.error || !result.text) errors = [result?.error ?? "провайдер не вернул ответ"];
    else if (provider.dryRun) errors = await validateOnly(load, task, result.text);
    else { const saved = await submitAnswers(db, load, task.tractate, result.text); errors = saved.results.filter((item) => !item.ok).map((item) => `${item.ref || "ответ"}: ${item.error}`); }
    if (errors.some(isBudgetError)) { await unlockSettle(db, taskId, batch.id); more = true; break; } // не хватило внешних запросов в этом вызове: задание останется «в пакете» и будет принято в следующем
    handled++; input += result?.inputTokens ?? 0; output += result?.outputTokens ?? 0;
    if (provider.dryRun) {
      // имитация: ничего не сохраняется, задание возвращается в ручную очередь
      await requeueTask(db, task.id, null, false, now, true);
      if (errors.length) { failed++; await logEvent(db, "error", `${label(task)}: ${errors.join("; ")} (имитация)`, where, now); }
      else { ok++; await logEvent(db, "ok", `${label(task)}: ответ верный (имитация, не сохранён), задание возвращено в очередь`, where, now); }
      continue;
    }
    const after = await taskById(db, task.id);
    if (after?.status === "done" || (after && after.refs.length === 0)) { ok++; await logEvent(db, "ok", `${label(task)}: принято`, where, now); continue; }
    failed++;
    const reason = errors.join("; ") || "ответ не принят";
    if (task.attempts >= MAX_ATTEMPTS) { await failTask(db, task.id, reason, now); await logEvent(db, "error", `${label(task)}: ${reason}. Попытки исчерпаны`, where, now); }
    else { await requeueTask(db, task.id, reason, true, now); await logEvent(db, "error", `${label(task)}: ${reason}. Повтор ${task.attempts}/${MAX_ATTEMPTS}`, where, now); }
  }
  await addBatchProgress(db, batch.id, { ok, failed, inputTokens: input, outputTokens: output });
  return { handled, more };
}

export type TickResult = { submitted: number; completed: number; finished: number };
export async function runTick(db: D1Database, ctx: { provider: BatchProvider; load: LoadUnits; now?: Date; tasksPerTick?: number; limits?: RunLimits }): Promise<TickResult> {
  const limits = ctx.limits ?? DEFAULT_RUN_LIMITS;
  const tickTasks = ctx.tasksPerTick && ctx.tasksPerTick > 0 ? Math.floor(ctx.tasksPerTick) : DEFAULT_TICK_TASKS, nowDate = ctx.now ?? new Date(), now = nowDate.toISOString(), summary: TickResult = { submitted: 0, completed: 0, finished: 0 };
  // страницы читаются один раз за вызов (экономия внешних запросов); задания одного листа делят загрузку
  const pageCache = new Map<string, Promise<Unit[]>>();
  const load: LoadUnits = (tractate, page) => { const key = `${tractate}|${page}`; let cached = pageCache.get(key); if (!cached) { cached = ctx.load(tractate, page); pageCache.set(key, cached); cached.catch(() => pageCache.delete(key)); } return cached; };
  let spent = false; // в этом вызове уже принимались результаты: отправку новой волны оставляем следующему вызову
  // самоисцеление: задания остановленных и завершённых запусков не должны оставаться «в запуске» (иначе они недоступны ручной работе)
  const heal = () => db.prepare("UPDATE robot_tasks SET run_id=NULL WHERE run_id IS NOT NULL AND batch_id IS NULL AND status='queued' AND run_id NOT IN (SELECT id FROM robot_runs WHERE status IN ('active','stopping','queued'))").run();
  // нет ни открытых запусков, ни пакетов в обработке: проход почти ничего не читает (самоисцеление — раз в 10 минут)
  const open = await db.prepare("SELECT (SELECT COUNT(*) FROM robot_runs WHERE status IN ('active','stopping','queued')) AS runs, (SELECT COUNT(*) FROM robot_batches WHERE status IN ('submitting','submitted','processing')) AS batches").first<{ runs: number; batches: number }>();
  if (!open?.runs && !open?.batches) { if (nowDate.getUTCMinutes() % 10 === 0) await heal(); return summary; }
  await heal();
  // очередь переков: освободилось место — начинается следующий перек
  const startQueued = async () => { for (let guard = 0; guard < 8; guard++) { const next = await promoteNextRun(db, limits.activeRuns, now); if (!next) break; await logEvent(db, "info", `Очередь: начат перек ${next.perek}`, { runId: next.id, tractate: next.tractate, perek: next.perek }, now); } };
  await startQueued();
  // А. пакеты в обработке
  for (const batch of await inFlightBatches(db)) {
    if (batch.status === "submitting") {
      // пакет ещё отправляется другим вызовом; но если отправка оборвалась (вызов прерван между резервом и отправкой), он держит слот запуска вечно
      if (Date.parse(now) - Date.parse(batch.submittedAt) < STUCK_SUBMIT_MS) continue;
      if (await finishBatch(db, batch.id, { status: "failed", ok: 0, failed: 0, inputTokens: 0, outputTokens: 0, error: "отправка оборвалась" }, now)) {
        const run = await runById(db, batch.runId);
        for (const id of await claimedInBatch(db, batch.id)) await requeueTask(db, id, null, true, now, true);
        await logEvent(db, "error", "Пакет завис на отправке и снят, его задания вернулись в очередь запуска", { runId: batch.runId, tractate: run?.tractate ?? null, perek: run?.perek ?? null }, now);
      }
      continue;
    }
    const run = await runById(db, batch.runId);
    let status;
    try { status = await ctx.provider.status(batch.providerBatchId, { submittedAt: batch.submittedAt, total: batch.totalCount, now: nowDate }); }
    catch (error) { await logEvent(db, "error", `Не удалось узнать статус пакета: ${error instanceof Error ? error.message : "ошибка"}`, { runId: batch.runId, tractate: run?.tractate, perek: run?.perek }, now); continue; }
    const where = { runId: batch.runId, tractate: run?.tractate ?? null, perek: run?.perek ?? null };
    if (status.state === "processing") { if (await updateBatchProgress(db, batch.id, status.done, now)) await logEvent(db, "info", `Пакет в обработке: готово ${status.done} из ${status.total} запросов`, where, now); continue; }
    if (status.state === "failed") {
      if (await finishBatch(db, batch.id, { status: "failed", ok: 0, failed: batch.taskIds.length, inputTokens: 0, outputTokens: 0, error: status.error }, now)) {
        for (const id of batch.taskIds) { const task = await taskById(db, id); if (task && task.status === "claimed" && task.batchId === batch.id) await requeueTask(db, id, status.error ?? "пакет не выполнен", true, now, true); }
        await logEvent(db, "error", `Пакет не выполнен: ${status.error ?? "причина не указана"}. Задания вернулись в очередь запуска`, where, now);
      }
      continue;
    }
    // завершён: результат принимает ровно один вызов
    let results;
    try { results = await ctx.provider.results(batch.providerBatchId, batch.requests); }
    catch (error) { await logEvent(db, "error", `Не удалось получить результаты пакета: ${error instanceof Error ? error.message : "ошибка"}. Повтор в следующем вызове`, where, now); continue; }
    const outcome = await processBatch(db, ctx.provider, load, batch, run, results, now, tickTasks);
    if (outcome.handled > 0 || outcome.more) spent = true;
    if (outcome.more) continue; // остальные задания пакета принимаются в следующих вызовах
    const totals = await closeBatch(db, batch.id, now);
    if (totals) {
      summary.completed++;
      await logEvent(db, totals.failed ? "error" : "ok", `Пакет получен: принято заданий ${totals.ok}, с ошибками ${totals.failed}; токенов: ${totals.input} на входе, ${totals.output} на выходе`, where, now);
    }
  }
  // Б. запуски: следующая волна или завершение
  for (const run of await openRuns(db)) {
    const where = { runId: run.id, tractate: run.tractate, perek: run.perek };
    const inflight = await runInFlight(db, run.id);
    if (run.status === "stopping") { if (inflight === 0) { await setRunStatus(db, run.id, "stopped", now); await logEvent(db, "info", "Запуск остановлен", where, now); summary.finished++; } continue; }
    const counts = await runTaskCount(db, run.id);
    if (counts.remaining === 0 && inflight === 0) {
      await setRunStatus(db, run.id, "done", now);
      const stats = await runStats(db, run.id, now);
      const detail = stats ? ` — принято заданий ${stats.ok}, с ошибками ${stats.failed}; пакетов ${stats.batches}; ${stats.minutes < 10 ? stats.minutes.toFixed(1) : Math.round(stats.minutes)} мин (${(stats.ok / stats.minutes).toFixed(1)} заданий/мин); токенов ${stats.input} на входе, ${stats.output} на выходе` : "";
      await logEvent(db, "ok", `Запуск завершён: перек ${run.perek}${detail}`, where, now); summary.finished++; continue;
    }
    if (inflight >= limits.runBatches || counts.waiting === 0 || spent) continue;
    const tasks = await nextWaveTasks(db, run.id, run.waveSize);
    if (!tasks.length) continue;
    const requests = tasks.map((task) => ({ id: `task-${task.id}`, prompt: task.taskText }));
    const batchId = await reserveBatch(db, run, tasks.map((task) => task.id), requests, now, limits);
    if (batchId === null) continue; // потолок одновременных пакетов
    const claimed = await claimForBatch(db, batchId, run.id, tasks.map((task) => task.id), now);
    if (claimed === 0) { await finishBatch(db, batchId, { status: "failed", ok: 0, failed: 0, inputTokens: 0, outputTokens: 0, error: "задания уже заняты" }, now); continue; }
    try {
      const providerId = await ctx.provider.submit(requests, EDITORIAL_STANDARD);
      await markBatchSubmitted(db, batchId, providerId);
      summary.submitted++;
      await logEvent(db, "info", `Волна: отправлено заданий ${claimed} (пакет ${providerId}); ждёт отправки в запуске: ${Math.max(0, counts.waiting - claimed)}`, where, now);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "ошибка отправки";
      if (isBudgetError(reason)) { // временная нехватка внешних запросов: волна уйдёт в следующем вызове, запуск не останавливается
        await finishBatch(db, batchId, { status: "failed", ok: 0, failed: claimed, inputTokens: 0, outputTokens: 0, error: reason }, now);
        for (const task of tasks) await requeueTask(db, task.id, null, true, now, true);
        await logEvent(db, "info", "Волна отложена: не хватило внешних запросов в этом вызове, отправка повторится", where, now);
        continue;
      }
      await finishBatch(db, batchId, { status: "failed", ok: 0, failed: claimed, inputTokens: 0, outputTokens: 0, error: reason }, now);
      for (const task of tasks) await requeueTask(db, task.id, null, true, now, true);
      await setRunStatus(db, run.id, "stopped", now); // чтобы не повторять неудачную отправку бесконечно
      if ((await queuedRuns(db)).length) await setQueuePaused(db, true); // и чтобы следующий перек из очереди не упёрся в ту же причину
      await db.prepare("UPDATE robot_tasks SET run_id=NULL WHERE run_id=? AND batch_id IS NULL AND status='queued'").bind(run.id).run(); // задания возвращаются в ручную очередь
      const hint = /billing|quota|insufficient|hard limit|credit/i.test(reason) ? " Похоже, исчерпан лимит расходов или нулевой баланс API: проверьте Billing на сайте провайдера (баланс и лимит расходов)." : "";
      await logEvent(db, "error", `Не удалось отправить волну: ${reason}. Запуск остановлен, задания возвращены в ручную очередь.${hint}`, where, now);
    }
  }
  if (summary.finished > 0) await startQueued(); // перек закончился: следующий начнётся уже в этом проходе (первая волна уйдёт в следующем)
  return summary;
}

/** Есть ли что двигать: идущие или ждущие в очереди запуски, пакеты в обработке. */
export async function robotBusy(db: D1Database): Promise<boolean> {
  const open = await db.prepare("SELECT (SELECT COUNT(*) FROM robot_runs WHERE status IN ('active','stopping','queued')) AS runs, (SELECT COUNT(*) FROM robot_batches WHERE status IN ('submitting','submitted','processing')) AS batches").first<{ runs: number; batches: number }>();
  return Boolean(open?.runs || open?.batches);
}

export type BurstOptions = { passes?: number; intervalMs?: number; sleep?: (ms: number) => Promise<void>; clock?: () => Date };
/** Cron срабатывает раз в минуту, а пакет у провайдера может закончиться в любую секунду: проход повторяется внутри минуты каждые intervalMs, пока есть что двигать.
 *  Так ночью (экран /robot закрыт) слот простаивает секунды, а не минуту. Ошибка одного прохода не останавливает остальные. Возвращает число проходов. */
export async function runBurst(pass: (now: Date | undefined) => Promise<unknown>, busy: () => Promise<boolean>, options: BurstOptions = {}): Promise<number> {
  const passes = Math.max(1, options.passes ?? 5), interval = options.intervalMs ?? 10_000, sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let done = 0;
  for (let index = 0; index < passes; index++) {
    try { await pass(options.clock?.()); } catch (error) { console.error("Robot burst pass failed", error instanceof Error ? error.message : "unknown"); }
    done++;
    if (index < passes - 1) { if (!(await busy().catch(() => false))) break; await sleep(interval); }
  }
  return done;
}
/** ROBOT_BURST_PASSES (проходов за минуту, по умолчанию 5; 1 — как раньше, один проход) и ROBOT_BURST_SECONDS (интервал, по умолчанию 10). */
export function burstFromEnv(env: Record<string, unknown>): BurstOptions {
  const bounded = (value: unknown, min: number, max: number, fallback: number) => { const n = Number(value); return Number.isInteger(n) && n >= min && n <= max ? n : fallback; };
  return { passes: bounded(env.ROBOT_BURST_PASSES, 1, 6, 5), intervalMs: bounded(env.ROBOT_BURST_SECONDS, 5, 30, 10) * 1000 };
}
