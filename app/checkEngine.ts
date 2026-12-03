// Движок проверок качества перевода: статьи уходят проверяющему моделью пакетом (тот же провайдер, что у Робота, но можно другую модель),
// ответы разбираются в замечания. Вызывается Cron-ом и экраном /robot; повторные вызовы безопасны (переходы защищены условиями в базе).
import { EDITORIAL_STANDARD } from "./editorialStandard.ts";
import { logEvent } from "../db/robotRunStore.ts";
import { buildCheckPrompt, readCheckResponse, severityOf } from "./checkModel.ts";
import { parseModelResponse } from "./parseModelResponse.ts";
import { providerFor, type BatchProvider, type BatchRequest, type BatchResult } from "./robotProvider.ts";
import type { LoadUnits } from "./robotService.ts";
import type { SavedRow } from "./batchModel.ts";

export const MAX_CHECK_BATCHES = 2, CHECK_WAVE = 15;
const RESPONSE_LIMIT = 20_000; // полный ответ проверяющего хранится для просмотра (и для разбора неудачных ответов)
const OPEN = "('submitting','submitted','processing')";
const isBudgetError = (text: string) => /too many subrequests/i.test(text);
type BatchUnit = { id: string; firstRef: string; refs: string[] };
type RawBatch = { id: number; provider_batch_id: string; status: string; tractate: string; units_json: string; requests_json: string; submitted_at: string; total_count: number; done_count: number };

/** Провайдер проверок: ROBOT_CHECK_PROVIDER и ROBOT_CHECK_MODEL заменяют провайдера и модель перевода (проверяющий лучше сильнее переводчика). */
export function checkEnv(env: Record<string, unknown>): Record<string, unknown> {
  const next = { ...env };
  if (env.ROBOT_CHECK_PROVIDER) next.ROBOT_PROVIDER = env.ROBOT_CHECK_PROVIDER;
  if (env.ROBOT_CHECK_MODEL) { next.ROBOT_OPENAI_MODEL = env.ROBOT_CHECK_MODEL; next.ROBOT_ANTHROPIC_MODEL = env.ROBOT_CHECK_MODEL; }
  return next;
}

/** Есть ли что двигать в проверках (без таблиц — нет). */
export async function checksBusy(db: D1Database): Promise<boolean> {
  try {
    const open = await db.prepare(`SELECT EXISTS(SELECT 1 FROM article_checks WHERE status IN ('queued','processing')) AS q, EXISTS(SELECT 1 FROM check_batches WHERE status IN ${OPEN}) AS b`).first<{ q: number; b: number }>();
    return Boolean(open?.q || open?.b);
  } catch { return false; }
}

export type CheckTick = { submitted: number; completed: number; failed: number };
export async function checkTick(db: D1Database, ctx: { provider: BatchProvider; load: LoadUnits; now?: Date }): Promise<CheckTick> {
  const nowDate = ctx.now ?? new Date(), now = nowDate.toISOString(), summary: CheckTick = { submitted: 0, completed: 0, failed: 0 };
  let open: { q: number; b: number } | null;
  try { open = await db.prepare(`SELECT EXISTS(SELECT 1 FROM article_checks WHERE status='queued') AS q, EXISTS(SELECT 1 FROM check_batches WHERE status IN ${OPEN}) AS b`).first<{ q: number; b: number }>(); }
  catch { return summary; } // таблиц проверок ещё нет (миграция не применена): режим выключен
  if (!open?.q && !open?.b) return summary;
  if (ctx.provider.dryRun) return summary; // имитация проверки не делает: нужен настоящий провайдер
  const where = (tractate: string | null) => ({ tractate });

  // А0. пакет завис на отправке (вызов оборвался): статьи возвращаются в очередь
  for (const stuck of (await db.prepare(`SELECT id,tractate FROM check_batches WHERE status='submitting' AND submitted_at<?`).bind(new Date(nowDate.getTime() - 5 * 60_000).toISOString()).all<{ id: number; tractate: string }>()).results) {
    if ((await db.prepare("UPDATE check_batches SET status='failed',error='отправка оборвалась',completed_at=? WHERE id=? AND status='submitting'").bind(now, stuck.id).run()).meta.changes === 1) {
      await db.prepare("UPDATE article_checks SET status='queued',batch_id=NULL,updated_at=? WHERE batch_id=? AND status='processing'").bind(now, stuck.id).run();
      await logEvent(db, "error", "Проверка: отправка пакета оборвалась, статьи вернулись в очередь", where(stuck.tractate), now);
    }
  }

  // А. пакеты в обработке
  for (const batch of (await db.prepare("SELECT * FROM check_batches WHERE status IN ('submitted','processing') ORDER BY id").all<RawBatch>()).results) {
    let status;
    try { status = await ctx.provider.status(batch.provider_batch_id, { submittedAt: batch.submitted_at, total: batch.total_count, now: nowDate }); }
    catch (error) { await logEvent(db, "error", `Проверка: не удалось узнать статус пакета: ${error instanceof Error ? error.message : "ошибка"}`, where(batch.tractate), now); continue; }
    if (status.state === "processing") {
      await db.prepare("UPDATE check_batches SET status='processing',checked_at=?,done_count=? WHERE id=? AND status IN ('submitted','processing')").bind(now, status.done, batch.id).run();
      continue;
    }
    if (status.state === "failed") {
      if ((await db.prepare("UPDATE check_batches SET status='failed',error=?,completed_at=? WHERE id=? AND status IN ('submitted','processing')").bind(status.error ?? "пакет не выполнен", now, batch.id).run()).meta.changes === 1) {
        await db.prepare("UPDATE article_checks SET status='failed',error=?,updated_at=? WHERE batch_id=? AND status='processing'").bind(status.error ?? "пакет не выполнен", now, batch.id).run();
        summary.failed++;
        await logEvent(db, "error", `Проверка: пакет не выполнен: ${status.error ?? "причина не указана"}`, where(batch.tractate), now);
      }
      continue;
    }
    let results;
    try { results = await ctx.provider.results(batch.provider_batch_id, JSON.parse(batch.requests_json) as BatchRequest[]); }
    catch (error) { await logEvent(db, "error", `Проверка: не удалось получить результаты: ${error instanceof Error ? error.message : "ошибка"}. Повтор в следующем вызове`, where(batch.tractate), now); continue; }
    // результат принимает ровно один вызов
    if ((await db.prepare("UPDATE check_batches SET status='done',completed_at=?,checked_at=?,done_count=total_count WHERE id=? AND status IN ('submitted','processing')").bind(now, now, batch.id).run()).meta.changes !== 1) continue;
    const units = JSON.parse(batch.units_json) as BatchUnit[], statements: D1PreparedStatement[] = [];
    let issues = 0, critical = 0, failed = 0, input = 0, output = 0;
    for (const unit of units) {
      const result = results.find((item) => item.id === unit.id);
      let reason = "";
      let outcome: ReturnType<typeof readCheckResponse> = { ok: false, error: "" };
      if (!result || result.error || !result.text) reason = result?.error ?? "провайдер не вернул ответ";
      else { try { outcome = readCheckResponse(parseModelResponse(result.text)); } catch (error) { reason = `ответ не разобран: ${error instanceof Error ? error.message : "ошибка"}`; } if (!outcome.ok && !reason) reason = outcome.error; }
      input += result?.inputTokens ?? 0; output += result?.outputTokens ?? 0;
      if (reason || !outcome.ok) {
        failed++;
        statements.push(db.prepare("UPDATE article_checks SET status='failed',error=?,response_text=?,updated_at=? WHERE tractate=? AND first_ref=? AND batch_id=? AND status='processing'").bind(reason.slice(0, 300), result?.text?.slice(0, RESPONSE_LIMIT) ?? null, now, batch.tractate, unit.firstRef, batch.id));
        continue;
      }
      issues += outcome.issues.length; critical += outcome.issues.filter((item) => item.severity === "critical").length;
      statements.push(db.prepare("UPDATE article_checks SET status='done',severity=?,issues_json=?,error=NULL,response_text=?,input_tokens=?,output_tokens=?,model=?,updated_at=? WHERE tractate=? AND first_ref=? AND batch_id=? AND status='processing'")
        .bind(severityOf(outcome.issues), JSON.stringify(outcome.issues), result?.text?.slice(0, RESPONSE_LIMIT) ?? null, result?.inputTokens ?? 0, result?.outputTokens ?? 0, ctx.provider.label, now, batch.tractate, unit.firstRef, batch.id));
    }
    for (let i = 0; i < statements.length; i += 25) await db.batch(statements.slice(i, i + 25));
    summary.completed++; summary.failed += failed;
    await logEvent(db, failed ? "error" : "ok", `Проверка: пакет получен: статей ${units.length}, замечаний ${issues} (критических ${critical}), с ошибками ${failed}; токенов: ${input} на входе, ${output} на выходе`, where(batch.tractate), now);
  }

  // Б. новая волна: статьи одного трактата из очереди
  if (!(await db.prepare("SELECT 1 AS x FROM article_checks WHERE status='queued' LIMIT 1").first())) return summary;
  const tractate = (await db.prepare("SELECT tractate FROM article_checks WHERE status='queued' ORDER BY created_at LIMIT 1").first<{ tractate: string }>())?.tractate;
  if (!tractate) return summary;
  const firsts = (await db.prepare("SELECT DISTINCT first_ref FROM article_checks WHERE status='queued' AND tractate=? ORDER BY first_ref LIMIT ?").bind(tractate, CHECK_WAVE).all<{ first_ref: string }>()).results.map((row) => row.first_ref);
  if (!firsts.length) return summary;
  const reserved = await db.prepare(`INSERT INTO check_batches (provider,status,tractate,units_json,requests_json,submitted_at,total_count)
    SELECT ?,'submitting',?,'[]','[]',?,? WHERE (SELECT COUNT(*) FROM check_batches WHERE status IN ${OPEN})<?`).bind(ctx.provider.name, tractate, now, firsts.length, MAX_CHECK_BATCHES).run();
  if (reserved.meta.changes !== 1) return summary; // потолок одновременных пакетов
  const batchId = (await db.prepare("SELECT MAX(id) AS id FROM check_batches").first<{ id: number }>())!.id;
  const claimed = await db.prepare("UPDATE article_checks SET status='processing',batch_id=?,updated_at=? WHERE status='queued' AND tractate=? AND first_ref IN (SELECT value FROM json_each(?))").bind(batchId, now, tractate, JSON.stringify(firsts)).run();
  if (claimed.meta.changes === 0) { await db.prepare("UPDATE check_batches SET status='failed',error='статьи уже заняты',completed_at=? WHERE id=?").bind(now, batchId).run(); return summary; }
  const requests: BatchRequest[] = [], units: BatchUnit[] = [], missing: string[] = [];
  let budget = false;
  try {
    for (const first of firsts) {
      const page = first.split(":")[0];
      const unit = (await ctx.load(tractate, page)).find((item) => item.parts[0].ref === first);
      const refs = unit ? unit.parts.map((part) => part.ref) : [];
      const rows = unit ? (await db.prepare("SELECT * FROM articles WHERE tractate=? AND ref IN (SELECT value FROM json_each(?)) ORDER BY ref").bind(tractate, JSON.stringify(refs)).all<SavedRow>()).results : [];
      if (!unit || !rows.length) { missing.push(first); continue; }
      const id = `chk-${units.length + 1}`;
      requests.push({ id, prompt: buildCheckPrompt(unit, rows) });
      units.push({ id, firstRef: first, refs: rows.map((row) => row.ref) });
    }
  } catch (error) { budget = isBudgetError(error instanceof Error ? error.message : ""); await abandon(db, batchId, tractate, firsts, budget, error instanceof Error ? error.message : "не удалось прочитать источники", now); return summary; }
  if (missing.length) await db.prepare("UPDATE article_checks SET status='failed',error='нет статьи или источника',updated_at=? WHERE batch_id=? AND tractate=? AND first_ref IN (SELECT value FROM json_each(?)) AND status='processing'").bind(now, batchId, tractate, JSON.stringify(missing)).run();
  if (!requests.length) { await db.prepare("UPDATE check_batches SET status='failed',error='нет статей для проверки',completed_at=? WHERE id=?").bind(now, batchId).run(); return summary; }
  try {
    const providerId = await ctx.provider.submit(requests, EDITORIAL_STANDARD);
    await db.prepare("UPDATE check_batches SET provider_batch_id=?,status='submitted',units_json=?,requests_json=?,total_count=? WHERE id=?").bind(providerId, JSON.stringify(units), JSON.stringify(requests), requests.length, batchId).run();
    summary.submitted++;
    await logEvent(db, "info", `Проверка: отправлено статей ${requests.length} (${ctx.provider.label})`, where(tractate), now);
  } catch (error) { await abandon(db, batchId, tractate, firsts, isBudgetError(error instanceof Error ? error.message : ""), error instanceof Error ? error.message : "не удалось отправить", now); }
  return summary;
}

/** Волна не ушла: при нехватке внешних запросов статьи ждут следующего вызова, иначе помечаются «проверка не удалась» (повтор — кнопкой). */
async function abandon(db: D1Database, batchId: number, tractate: string, firsts: string[], budget: boolean, reason: string, now: string) {
  await db.prepare("UPDATE check_batches SET status='failed',error=?,completed_at=? WHERE id=?").bind(reason.slice(0, 300), now, batchId).run();
  if (budget) await db.prepare("UPDATE article_checks SET status='queued',batch_id=NULL,updated_at=? WHERE batch_id=? AND status='processing'").bind(now, batchId).run();
  else { await db.prepare("UPDATE article_checks SET status='failed',error=?,updated_at=? WHERE batch_id=? AND status='processing'").bind(reason.slice(0, 300), now, batchId).run(); }
  await logEvent(db, "error", budget ? "Проверка: волна отложена (не хватило внешних запросов)" : `Проверка: волна не отправлена: ${reason.slice(0, 200)}`, { tractate }, now);
}

/** Тестовый проверяющий для локальной проверки без затрат (ROBOT_CHECK_PROVIDER=mock): через delayMs отвечает заготовками — критическое, мелкое, «замечаний нет» по кругу. */
export function mockCheckProvider(delayMs = 20_000): BatchProvider {
  return {
    name: "mock-check", label: "тестовый проверяющий (заготовки, без затрат)", dryRun: false,
    async submit() { return `mock-check-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`; },
    async status(_id, info) {
      const elapsed = info.now.getTime() - new Date(info.submittedAt).getTime();
      return elapsed >= delayMs ? { state: "completed", done: info.total, total: info.total } : { state: "processing", done: Math.floor(info.total * Math.max(0, elapsed) / delayMs), total: info.total };
    },
    async results(_id, requests): Promise<BatchResult[]> {
      return requests.map((request, index) => {
        const quote = (request.prompt.match(/Перевод: (.{3,30})/)?.[1] ?? "").trim();
        const answer = index % 3 === 0 && quote
          ? { verdict: "issues", issues: [{ field: "translation", ref: "", quote_original: "חרש בידי שמים", quote_translation: quote, problem: "Тестовое критическое замечание: термин передан неточно.", suggestion: `${quote} (исправлено)`, severity: "critical" }, { field: "explanation", ref: "", quote_original: "", quote_translation: "", problem: "Тестовое мелкое замечание: не названа трудность.", suggestion: "", severity: "minor" }] }
          : index % 3 === 1 ? { verdict: "issues", issues: [{ field: "explanation", ref: "", quote_original: "", quote_translation: "", problem: "Тестовое замечание: объяснение можно дополнить.", suggestion: "", severity: "minor" }] }
          : { verdict: "ok", issues: [] };
        return { id: request.id, text: JSON.stringify(answer), inputTokens: 1500, outputTokens: 250 };
      });
    },
  };
}

/** Провайдер проверок из секретов: mock — тестовый, иначе провайдер Робота с учётом ROBOT_CHECK_PROVIDER и ROBOT_CHECK_MODEL. */
export function checkProviderFor(env: Record<string, unknown>): BatchProvider {
  if (env.ROBOT_CHECK_PROVIDER === "mock") { const delay = Number(env.ROBOT_MOCK_DELAY_MS); return mockCheckProvider(Number.isFinite(delay) && delay >= 0 && env.ROBOT_MOCK_DELAY_MS !== undefined ? delay : 20_000); }
  return providerFor(checkEnv(env));
}
