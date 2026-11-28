import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
import { peekIsAdmin } from '../../roles';
import { BatchError } from '../../../db/batchStore';
import { approveDraft, approveDrafts, draftUnitRefs, listDrafts, rejectDraft, rejectDrafts } from '../../../db/robotStore';
import { pageIdentity } from '../../batchSources';
import type { AssetFetcher } from '../../batchSources';
import { loadPageUnits } from '../../pageUnits';
import { perakimOf, perekOf } from '../../perakim';
import { planPage, planPerek, findNextWork, planSelected, submitAnswers, taskForSelection } from '../../robotService';
import { DEFAULT_LIMITS, linkGroups, mergeLinkGroups, perekPages, savedLinkGroups } from '../../robotPlan';
import { sourceIndex } from '../../sourceIndex';
import { providerFor } from '../../robotProvider';
import { runTick, startRun, stopRun } from '../../robotEngine';
import { checkProviderFor, checkTick } from '../../checkEngine';
import { checkStates, queueChecks } from '../../../db/checkStore';
import { cancelQueuedRun, limitsFromEnv, listLog, listRuns, queuePaused, queuedRuns, setQueuePaused } from '../../../db/robotRunStore';
import { inPerek } from '../../robotPlan';
import { TRACTATES } from '../../talmudCatalog';
import { cancelQueued, cancelQueuedByRefs, mapStates, peekTask, taskById, releaseByRefs, releaseClaimed, retryFailed, tasksForRefs, toFirstRefs } from '../../../db/robotTaskStore';

// Задания для ChatGPT и черновики РОБОТА — только админу.
const assetFetcher = (request: Request): AssetFetcher => { const binding = (env as unknown as { ASSETS?: { fetch: (request: Request) => Promise<Response> } }).ASSETS; return (path) => binding ? binding.fetch(new Request(new URL(path, request.url))) : fetch(new URL(path, request.url)); };
async function admin() { const user = await getChatGPTUser(); if (!user) throw new BatchError('Требуется вход', 401); if (!(await peekIsAdmin(user))) throw new BatchError('Раздел доступен только администратору', 403); return user; }
const failure = (error: unknown) => { console.error('Robot request failed', error instanceof Error ? error.message : 'unknown'); return Response.json({ error: error instanceof Error ? error.message : 'Не удалось выполнить запрос' }, { status: error instanceof BatchError ? error.status : 503, headers: { 'cache-control': 'no-store' } }); };
const noStore = { headers: { 'cache-control': 'no-store' } };

export async function GET() {
  try { await admin(); return Response.json({ drafts: await listDrafts(env.DB) }, noStore); } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    await admin();
    const raw = await request.text();
    if (raw.length > 2_000_000) throw new BatchError('Запрос слишком большой');
    let input: Record<string, unknown>;
    try { input = JSON.parse(raw); } catch { throw new BatchError('Некорректный запрос'); }
    const { action, tractate } = input;
    if (typeof action !== 'string' || typeof tractate !== 'string') throw new BatchError('Некорректный запрос');
    if (action === 'approve' || action === 'reject') {
      const ref = typeof input.ref === 'string' ? input.ref : '';
      const refs = await draftUnitRefs(env.DB, tractate, ref);
      if (!refs.length) throw new BatchError('Черновик не найден', 404);
      if (action === 'approve') { if (!(await approveDraft(env.DB, tractate, refs))) throw new BatchError('Черновик изменился; обновите список', 409); return Response.json({ ok: true, refs }, noStore); }
      return Response.json({ ok: true, removed: await rejectDraft(env.DB, tractate, refs) }, noStore);
    }
    if (action === 'checkQueue') {
      // отправить выбранные статьи на проверку качества: упаковка в очередь, дальше их ведёт Cron
      const provider = checkProviderFor(env as unknown as Record<string, unknown>);
      if (provider.dryRun) throw new BatchError('Для проверки нужен настоящий провайдер (сейчас включена имитация)', 409);
      const refs = Array.isArray(input.refs) ? input.refs.filter((ref): ref is string => typeof ref === 'string' && /^\d+[ab]:\d+$/.test(ref)) : [];
      if (!refs.length || refs.length > 1500) throw new BatchError(refs.length ? 'Выбрано слишком много реплик: не больше 1500 за раз' : 'Выберите реплики');
      return Response.json({ ok: true, provider: provider.label, ...(await queueChecks(env.DB, tractate, refs, { force: input.force === true })) }, noStore);
    }
    if (action === 'apply') {
      // действие над выбранными репликами карты; допустимость проверяет каждая операция по фактическому состоянию
      const refs = Array.isArray(input.refs) ? input.refs.filter((ref): ref is string => typeof ref === 'string' && /^\d+[ab]:\d+$/.test(ref)) : [];
      if (!refs.length || refs.length > 1500) throw new BatchError(refs.length ? 'Выбрано слишком много реплик: не больше 1500 за раз' : 'Выберите реплики');
      const load = (t: string, p: string) => loadPageUnits(env.DB, t, p, assetFetcher(request));
      const op = input.op;
      const queueRefs = (op === 'unqueue' || op === 'release' || op === 'retry') ? await toFirstRefs(env.DB, tractate, refs) : refs; // часть составной статьи → её первая часть
      if (op === 'prepare') return Response.json({ ok: true, ...(await planSelected(env.DB, load, tractate, perakimOf(tractate), refs)) }, noStore);
      if (op === 'unqueue') return Response.json({ ok: true, tasks: await cancelQueuedByRefs(env.DB, tractate, queueRefs) }, noStore);
      if (op === 'release') return Response.json({ ok: true, tasks: await releaseByRefs(env.DB, tractate, queueRefs) }, noStore);
      if (op === 'retry') return Response.json({ ok: true, tasks: await retryFailed(env.DB, tractate, queueRefs) }, noStore);
      if (op === 'copy') {
        // задание ровно из выбранных статей (при необходимости ждущие задания перенарезаются)
        const made = await taskForSelection(env.DB, load, tractate, perakimOf(tractate), refs);
        const task = made.task;
        return Response.json(task ? { task: { id: task.id, tractate: task.tractate, perek: task.perek, page: task.page, refs: task.refs, text: task.taskText }, regrouped: made.regrouped } : { task: null, reason: made.reason ?? 'Не удалось получить задание.' }, noStore);
      }
      if (op === 'approve' || op === 'reject') {
        if (op === 'approve') { const result = await approveDrafts(env.DB, tractate, refs); return Response.json({ ok: true, ...result }, noStore); }
        return Response.json({ ok: true, done: await rejectDrafts(env.DB, tractate, refs) }, noStore);
      }
      throw new BatchError('Неизвестное действие');
    }
    if (action === 'plan' || action === 'cancel' || action === 'releaseAll') {
      const { perek, pages } = perekOf(tractate, input.perek);
      if (action === 'releaseAll') return Response.json({ ok: true, released: await releaseClaimed(env.DB, tractate, perek.n) }, noStore);
      if (action === 'cancel') return Response.json({ ok: true, cancelled: await cancelQueued(env.DB, tractate, perek.n) }, noStore);
      const from = Number.isInteger(input.from) && (input.from as number) >= 0 ? input.from as number : 0;
      const load = (t: string, p: string) => loadPageUnits(env.DB, t, p, assetFetcher(request));
      const int = (value: unknown, min: number, max: number, fallback: number) => Number.isInteger(value) && (value as number) >= min && (value as number) <= max ? value as number : fallback;
      const limits = { maxArticles: int(input.maxArticles, 1, 12, DEFAULT_LIMITS.maxArticles), maxChars: int(input.maxChars, 500, 30000, DEFAULT_LIMITS.maxChars) };
      return Response.json(await planPerek(env.DB, load, tractate, perek, pages, from, limits), noStore);
    }
    if (action === 'links') {
      // сцепленные реплики перека (фраза на двух листах): для значков на карте; сторона за стороной, чтобы не перегружать загрузку
      const { perek, pages: all } = perekOf(tractate, input.perek), pages = perekPages(perek, all);
      const load = (t: string, p: string) => loadPageUnits(env.DB, t, p, assetFetcher(request));
      // сначала то, что уже записано в базе (мгновенно и надёжно), затем ещё не переведённые фразы — по границам в источниках
      const saved = savedLinkGroups((await env.DB.prepare('SELECT unit_ref, ref FROM articles WHERE tractate=? AND unit_ref IS NOT NULL').bind(tractate).all<{ unit_ref: string | null; ref: string }>()).results);
      const units = [];
      let problem = '';
      try { for (let at = 0; at < pages.length; at += 4) units.push(...(await Promise.all(pages.slice(at, at + 4).map((page) => load(tractate, page)))).flat()); }
      catch (error) { problem = error instanceof Error ? error.message : 'не удалось прочитать источники'; }
      return Response.json({ links: mergeLinkGroups(saved, linkGroups(units)), ...(problem ? { problem } : {}) }, noStore);
    }
    if (action === 'next') {
      // «Скопировать задание»: ничего не занимается и не берётся; следующее ждущее после уже скопированного (after), по кругу
      const toTask = (task: { id: number; tractate: string; perek: number; page: string; refs: string[]; taskText: string }) => ({ id: task.id, tractate: task.tractate, perek: task.perek, page: task.page, refs: task.refs, text: task.taskText });
      if (typeof input.page === 'string') {
        // ручной режим: первые свободные статьи стороны становятся обычным заданием
        pageIdentity(tractate, input.page);
        const count = Number.isInteger(input.count) ? Math.max(1, Math.min(12, input.count as number)) : 3;
        const fromRef = typeof input.from === 'string' && /^\d+[ab]:\d+$/.test(input.from) ? input.from : undefined;
        const made = await planPage(env.DB, (t, p) => loadPageUnits(env.DB, t, p, assetFetcher(request)), tractate, perakimOf(tractate), input.page, count, fromRef);
        const task = made === null ? null : await taskById(env.DB, made);
        return Response.json(task ? { task: toTask(task) } : { task: null, reason: 'На этой стороне нет свободных статей: всё уже переведено, в черновиках или в очереди.' }, noStore);
      }
      const task = await peekTask(env.DB, tractate, Number.isInteger(input.perek) ? input.perek as number : null, typeof input.after === 'string' && /^\d+[ab]:\d+$/.test(input.after) ? input.after : undefined);
      return Response.json(task ? { task: toTask(task) } : { task: null, reason: 'В очереди этого перека нет ждущих заданий.' }, noStore);
    }
    if (action === 'answer') {
      if (typeof input.answer !== 'string' || !input.answer.trim()) throw new BatchError('Вставьте ответ ChatGPT');
      return Response.json(await submitAnswers(env.DB, (t, p) => loadPageUnits(env.DB, t, p, assetFetcher(request)), tractate, input.answer), noStore);
    }
    if (action === 'monitor') {
      // состояние запусков и журнал для экрана; заодно «тик» движка (повторные вызовы безопасны)
      const provider = providerFor(env as unknown as Record<string, unknown>);
      const load = (t: string, p: string) => loadPageUnits(env.DB, t, p, assetFetcher(request));
      try { await runTick(env.DB, { provider, load, tasksPerTick: Number((env as unknown as Record<string, unknown>).ROBOT_TICK_TASKS) || undefined, limits: limitsFromEnv(env as unknown as Record<string, unknown>) }); } catch (error) { console.error('Robot tick failed', error instanceof Error ? error.message : 'unknown'); }
      try { await checkTick(env.DB, { provider: checkProviderFor(env as unknown as Record<string, unknown>), load }); } catch (error) { console.error('Check tick failed', error instanceof Error ? error.message : 'unknown'); }
      const since = Number.isInteger(input.sinceLogId) ? input.sinceLogId as number : 0;
      return Response.json({ provider: { name: provider.name, label: provider.label, dryRun: provider.dryRun }, runs: await listRuns(env.DB), queue: { paused: await queuePaused(env.DB) }, log: await listLog(env.DB, since) }, noStore);
    }
    if (action === 'providerCheck') {
      // бесплатная проверка ключа и модели у провайдера (деньги не тратятся)
      const provider = providerFor(env as unknown as Record<string, unknown>);
      try { return Response.json({ ok: true, message: provider.check ? await provider.check() : 'Для этого провайдера проверка не предусмотрена.' }, noStore); }
      catch (error) { return Response.json({ ok: false, message: error instanceof Error ? error.message : 'не удалось проверить' }, noStore); }
    }
    if (action === 'runPreview') {
      const { perek } = perekOf(tractate, input.perek);
      const provider = providerFor(env as unknown as Record<string, unknown>);
      const states = (await mapStates(env.DB, tractate)).states, pages = sourceIndex.tractates[tractate]?.pages ?? {};
      const need = Object.values(pages).flat().filter((ref) => inPerek(perek, ref) && (!states[ref] || states[ref] === 'e')).length;
      const queued = await env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(length(task_text)),0) AS chars FROM robot_tasks WHERE tractate=? AND perek=? AND status='queued' AND run_id IS NULL").bind(tractate, perek.n).first<{ n: number; chars: number }>();
      const running = await env.DB.prepare("SELECT COUNT(*) AS n FROM robot_runs WHERE tractate=? AND perek=? AND status IN ('active','stopping','queued')").bind(tractate, perek.n).first<{ n: number }>();
      return Response.json({ need, queuedTasks: queued?.n ?? 0, queuedChars: queued?.chars ?? 0, running: (running?.n ?? 0) > 0, provider: { name: provider.name, label: provider.label, dryRun: provider.dryRun } }, noStore);
    }
    if (action === 'runStart') {
      const { perek } = perekOf(tractate, input.perek);
      const waveSize = Number.isInteger(input.waveSize) ? Math.max(1, Math.min(50, input.waveSize as number)) : 10;
      const limit = Number.isInteger(input.limit) && (input.limit as number) > 0 ? Math.min(input.limit as number, 500) : undefined;
      const created = await startRun(env.DB, providerFor(env as unknown as Record<string, unknown>), { tractate, perek: perek.n, waveSize, limit }, new Date().toISOString(), limitsFromEnv(env as unknown as Record<string, unknown>));
      if (created) await setQueuePaused(env.DB, false).catch(() => undefined); // новая постановка в очередь снимает паузу
      if (!created) throw new BatchError('Запускать нечего: в переке нет ждущих заданий или запуск уже идёт', 409);
      return Response.json({ ok: true, runId: created.run.id, tasks: created.tasks, queued: created.queued }, noStore);
    }
    if (action === 'queuePause' || action === 'queueResume') { await setQueuePaused(env.DB, action === 'queuePause'); return Response.json({ ok: true, paused: action === 'queuePause' }, noStore); }
    if (action === 'queueStop') {
      // снять с очереди все ещё не начатые переки; идущий дорабатывает
      let removed = 0;
      for (const run of await queuedRuns(env.DB)) if (await cancelQueuedRun(env.DB, run.id)) removed++;
      return Response.json({ ok: true, removed }, noStore);
    }
    if (action === 'runStop') {
      if (!Number.isInteger(input.runId)) throw new BatchError('Некорректный запрос');
      return Response.json({ ok: await stopRun(env.DB, input.runId as number) }, noStore);
    }
    if (action === 'nextWork') {
      // ближайший перек с работой: дальше в этом трактате, затем следующие трактаты по списку, по кругу
      const catalog = TRACTATES.map((t) => ({ name: t.sefaria, label: t.ru, perakim: perakimOf(t.sefaria), pages: sourceIndex.tractates[t.sefaria]?.pages ?? {} }));
      return Response.json({ found: await findNextWork(env.DB, catalog, tractate, Number.isInteger(input.perek) ? input.perek as number : 0) }, noStore);
    }
    if (action === 'queue') return Response.json({ perakim: perakimOf(tractate), pages: sourceIndex.tractates[tractate]?.pages ?? {}, ...(await mapStates(env.DB, tractate)), checks: await checkStates(env.DB, tractate).catch(() => undefined) }, noStore);
    throw new BatchError('Неизвестное действие');
  } catch (error) { return failure(error); }
}
