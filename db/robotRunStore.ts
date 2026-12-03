// Запуски перека на сервере: волны заданий, пакеты у провайдера, журнал для экрана /robot.
import { refKey, MAX_ATTEMPTS, type TaskRow } from './robotTaskStore.ts';
export const MAX_BATCHES = 3; // одновременно в обработке у провайдера
export const RUN_BATCHES = 2; // из них на один запуск: медленный пакет не держит остальные
export const DEFAULT_WAVE = 10;
export { MAX_ATTEMPTS };

/** Пределы параллельности: пакетов на запуск, пакетов всего, одновременно идущих переков. Меняются секретами без выкладки. */
export type RunLimits = { runBatches: number; maxBatches: number; activeRuns: number };
export const DEFAULT_RUN_LIMITS: RunLimits = { runBatches: RUN_BATCHES, maxBatches: MAX_BATCHES, activeRuns: 1000 };
const bounded = (value: unknown, min: number, max: number, fallback: number) => { const n = Number(value); return Number.isInteger(n) && n >= min && n <= max ? n : fallback; };
/** ROBOT_RUN_BATCHES (по умолчанию 2), ROBOT_MAX_BATCHES (3), ROBOT_ACTIVE_RUNS (1: переки идут по одному, остальные ждут в очереди). */
export function limitsFromEnv(env: Record<string, unknown>): RunLimits {
  const runBatches = bounded(env.ROBOT_RUN_BATCHES, 1, 8, RUN_BATCHES);
  return { runBatches, maxBatches: Math.max(runBatches, bounded(env.ROBOT_MAX_BATCHES, 1, 16, MAX_BATCHES)), activeRuns: bounded(env.ROBOT_ACTIVE_RUNS, 1, 8, 1) };
}

export type RunRow = { id: number; tractate: string; perek: number; status: 'active' | 'stopping' | 'queued' | 'done' | 'stopped'; provider: string; waveSize: number; totalTasks: number; createdAt: string; finishedAt: string | null };
type RawRun = { id: number; tractate: string; perek: number; status: RunRow['status']; provider: string; wave_size: number; total_tasks: number; created_at: string; finished_at: string | null };
const readRun = (row: RawRun): RunRow => ({ id: row.id, tractate: row.tractate, perek: row.perek, status: row.status, provider: row.provider, waveSize: row.wave_size, totalTasks: row.total_tasks, createdAt: row.created_at, finishedAt: row.finished_at });

export type BatchRow = { id: number; runId: number; provider: string; providerBatchId: string; status: 'submitting' | 'submitted' | 'processing' | 'done' | 'failed'; taskIds: number[]; requests: { id: string; prompt: string }[]; submittedAt: string; doneCount: number; totalCount: number; okCount: number; failedCount: number; inputTokens: number; outputTokens: number };
type RawBatch = { id: number; run_id: number; provider: string; provider_batch_id: string; status: BatchRow['status']; task_ids_json: string; requests_json: string; submitted_at: string; done_count: number; total_count: number; ok_count: number; failed_count: number; input_tokens: number; output_tokens: number };
const readBatch = (row: RawBatch): BatchRow => ({ id: row.id, runId: row.run_id, provider: row.provider, providerBatchId: row.provider_batch_id, status: row.status, taskIds: JSON.parse(row.task_ids_json), requests: JSON.parse(row.requests_json), submittedAt: row.submitted_at, doneCount: row.done_count, totalCount: row.total_count, okCount: row.ok_count, failedCount: row.failed_count, inputTokens: row.input_tokens, outputTokens: row.output_tokens });

export type LogRow = { id: number; at: string; level: 'info' | 'ok' | 'error'; runId: number | null; tractate: string | null; perek: number | null; message: string };
export async function logEvent(db: D1Database, level: LogRow['level'], message: string, where: { runId?: number | null; tractate?: string | null; perek?: number | null } = {}, now = new Date().toISOString()): Promise<void> {
  await db.prepare('INSERT INTO robot_log (at,level,run_id,tractate,perek,message) VALUES (?,?,?,?,?,?)').bind(now, level, where.runId ?? null, where.tractate ?? null, where.perek ?? null, message.slice(0, 600)).run();
}
/** Записи журнала новее sinceId (по возрастанию); без sinceId — последние `limit`. */
export async function listLog(db: D1Database, sinceId = 0, limit = 150): Promise<LogRow[]> {
  const rows = sinceId > 0
    ? (await db.prepare('SELECT * FROM robot_log WHERE id>? ORDER BY id ASC LIMIT 500').bind(sinceId).all<{ id: number; at: string; level: LogRow['level']; run_id: number | null; tractate: string | null; perek: number | null; message: string }>()).results
    : (await db.prepare('SELECT * FROM (SELECT * FROM robot_log ORDER BY id DESC LIMIT ?) ORDER BY id ASC').bind(limit).all<{ id: number; at: string; level: LogRow['level']; run_id: number | null; tractate: string | null; perek: number | null; message: string }>()).results;
  return rows.map((row) => ({ id: row.id, at: row.at, level: row.level, runId: row.run_id, tractate: row.tractate, perek: row.perek, message: row.message }));
}

export async function activeRun(db: D1Database, tractate: string, perek: number): Promise<RunRow | null> {
  const row = await db.prepare("SELECT * FROM robot_runs WHERE tractate=? AND perek=? AND status IN ('active','stopping','queued') LIMIT 1").bind(tractate, perek).first<RawRun>();
  return row ? readRun(row) : null;
}
/** Запуск перека: ждущие задания перека (ещё не в запуске) переходят в запуск; limit — только первые N в порядке листов (пробный запуск). null — нечего запускать или запуск уже идёт. */
export async function createRun(db: D1Database, input: { tractate: string; perek: number; provider: string; waveSize: number; limit?: number; queued?: boolean }, now = new Date().toISOString()): Promise<{ run: RunRow; tasks: number } | null> {
  if (await activeRun(db, input.tractate, input.perek)) return null;
  const free = (await db.prepare("SELECT id,refs_json FROM robot_tasks WHERE tractate=? AND perek=? AND status='queued' AND run_id IS NULL").bind(input.tractate, input.perek).all<{ id: number; refs_json: string }>()).results
    .map((row) => ({ id: row.id, key: refKey((JSON.parse(row.refs_json) as string[])[0] ?? '') })).sort((a, b) => a.key - b.key || a.id - b.id);
  const chosen = (input.limit && input.limit > 0 ? free.slice(0, input.limit) : free).map((row) => row.id);
  if (!chosen.length) return null;
  await db.prepare("INSERT INTO robot_runs (tractate,perek,status,provider,wave_size,total_tasks,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)").bind(input.tractate, input.perek, input.queued ? 'queued' : 'active', input.provider, input.waveSize, chosen.length, now, now).run();
  const run = (await db.prepare("SELECT * FROM robot_runs WHERE id=(SELECT MAX(id) FROM robot_runs)").first<RawRun>())!;
  await db.prepare("UPDATE robot_tasks SET run_id=? WHERE status='queued' AND run_id IS NULL AND id IN (SELECT value FROM json_each(?))").bind(run.id, JSON.stringify(chosen)).run();
  return { run: readRun(run), tasks: chosen.length };
}
export async function listRuns(db: D1Database, finishedSince = new Date(Date.now() - 3600_000).toISOString()): Promise<(RunRow & { remaining: number; inFlight: number; okTasks: number; failedTasks: number })[]> {
  const rows = (await db.prepare("SELECT * FROM robot_runs WHERE status IN ('active','stopping','queued') OR finished_at>? ORDER BY id DESC LIMIT 20").bind(finishedSince).all<RawRun>()).results;
  const out = [];
  for (const row of rows) {
    const counts = await db.prepare("SELECT SUM(status IN ('queued','claimed')) AS remaining, SUM(status='claimed') AS inflight FROM robot_tasks WHERE run_id=?").bind(row.id).first<{ remaining: number | null; inflight: number | null }>();
    const sums = await db.prepare('SELECT COALESCE(SUM(ok_count),0) AS ok, COALESCE(SUM(failed_count),0) AS failed FROM robot_batches WHERE run_id=?').bind(row.id).first<{ ok: number; failed: number }>();
    out.push({ ...readRun(row), remaining: counts?.remaining ?? 0, inFlight: counts?.inflight ?? 0, okTasks: sums?.ok ?? 0, failedTasks: sums?.failed ?? 0 });
  }
  return out;
}
export async function setRunStatus(db: D1Database, id: number, status: RunRow['status'], now = new Date().toISOString()): Promise<void> {
  await db.prepare('UPDATE robot_runs SET status=?,updated_at=?,finished_at=? WHERE id=?').bind(status, now, status === 'done' || status === 'stopped' ? now : null, id).run();
}

export async function inFlightBatches(db: D1Database): Promise<BatchRow[]> {
  return (await db.prepare("SELECT * FROM robot_batches WHERE status IN ('submitting','submitted','processing') ORDER BY id").all<RawBatch>()).results.map(readBatch);
}
/** Резервирует пакет для запуска: не больше RUN_BATCHES пакетов на запуск и не больше MAX_BATCHES всего. null — нельзя. */
export async function reserveBatch(db: D1Database, run: RunRow, taskIds: number[], requests: { id: string; prompt: string }[], now = new Date().toISOString(), limits: RunLimits = DEFAULT_RUN_LIMITS): Promise<number | null> {
  const result = await db.prepare(`INSERT INTO robot_batches (run_id,provider,provider_batch_id,status,task_ids_json,requests_json,submitted_at,total_count)
    SELECT ?,?,'','submitting',?,?,?,? WHERE (SELECT COUNT(*) FROM robot_batches WHERE run_id=? AND status IN ('submitting','submitted','processing'))<?
    AND (SELECT COUNT(*) FROM robot_batches WHERE status IN ('submitting','submitted','processing'))<?`)
    .bind(run.id, run.provider, JSON.stringify(taskIds), JSON.stringify(requests), now, taskIds.length, run.id, limits.runBatches, limits.maxBatches).run();
  if (result.meta.changes !== 1) return null;
  return (await db.prepare('SELECT MAX(id) AS id FROM robot_batches').first<{ id: number }>())!.id;
}
/** Задания пакета переходят «в обработку»: только ещё не взятые, возвращает число перешедших. */
export async function claimForBatch(db: D1Database, batchId: number, runId: number, taskIds: number[], now = new Date().toISOString()): Promise<number> {
  const result = await db.prepare("UPDATE robot_tasks SET status='claimed',batch_id=?,attempts=attempts+1,claim_token='batch',lease_until=NULL,error=NULL,updated_at=? WHERE status='queued' AND run_id=? AND batch_id IS NULL AND id IN (SELECT value FROM json_each(?))").bind(batchId, now, runId, JSON.stringify(taskIds)).run();
  return result.meta.changes;
}
export async function markBatchSubmitted(db: D1Database, id: number, providerBatchId: string): Promise<void> {
  await db.prepare("UPDATE robot_batches SET provider_batch_id=?,status='submitted' WHERE id=?").bind(providerBatchId, id).run();
}
export async function updateBatchProgress(db: D1Database, id: number, done: number, now = new Date().toISOString()): Promise<boolean> {
  const row = await db.prepare('SELECT done_count FROM robot_batches WHERE id=?').bind(id).first<{ done_count: number }>();
  await db.prepare("UPDATE robot_batches SET status='processing',done_count=?,checked_at=? WHERE id=? AND status IN ('submitted','processing')").bind(done, now, id).run();
  return row?.done_count !== done;
}
/** Закрывает пакет один раз (защита от двух одновременных обработчиков): true — этот вызов и обрабатывает результат. */
export async function finishBatch(db: D1Database, id: number, outcome: { status: 'done' | 'failed'; ok: number; failed: number; inputTokens: number; outputTokens: number; error?: string }, now = new Date().toISOString()): Promise<boolean> {
  const result = await db.prepare("UPDATE robot_batches SET status=?,completed_at=?,checked_at=?,ok_count=?,failed_count=?,input_tokens=?,output_tokens=?,error=? WHERE id=? AND status IN ('submitting','submitted','processing')")
    .bind(outcome.status, now, now, outcome.ok, outcome.failed, outcome.inputTokens, outcome.outputTokens, outcome.error ?? null, id).run();
  return result.meta.changes === 1;
}
/** Плюсует итоги частичной обработки пакета (результаты принимаются по несколько заданий за вызов из-за лимита внешних запросов Worker). */
export async function addBatchProgress(db: D1Database, id: number, add: { ok: number; failed: number; inputTokens: number; outputTokens: number }): Promise<void> {
  await db.prepare("UPDATE robot_batches SET ok_count=ok_count+?,failed_count=failed_count+?,input_tokens=input_tokens+?,output_tokens=output_tokens+? WHERE id=?").bind(add.ok, add.failed, add.inputTokens, add.outputTokens, id).run();
}
/** Атомарно «занимает» задание пакета для приёма результата: параллельные вызовы (Cron, открытый экран) не принимают одно задание дважды. Занятость старше staleBefore считается брошенной (вызов оборвался). */
export async function lockForSettle(db: D1Database, taskId: number, batchId: number, owner: string, now: string, staleBefore: string): Promise<boolean> {
  const result = await db.prepare("UPDATE robot_tasks SET claim_token=?,updated_at=? WHERE id=? AND status='claimed' AND batch_id=? AND (claim_token='batch' OR (claim_token LIKE 'settle:%' AND updated_at<?))").bind(`settle:${owner}`, now, taskId, batchId, staleBefore).run();
  return result.meta.changes === 1;
}
/** Снимает занятость (приём не состоялся, задание остаётся в пакете). */
export async function unlockSettle(db: D1Database, taskId: number, batchId: number): Promise<void> {
  await db.prepare("UPDATE robot_tasks SET claim_token='batch' WHERE id=? AND batch_id=? AND status='claimed' AND claim_token LIKE 'settle:%'").bind(taskId, batchId).run();
}
/** Задания пакета, результаты которых ещё не приняты. */
export async function claimedInBatch(db: D1Database, batchId: number): Promise<number[]> {
  return (await db.prepare("SELECT id FROM robot_tasks WHERE batch_id=? AND status='claimed' ORDER BY id").bind(batchId).all<{ id: number }>()).results.map((row) => row.id);
}
/** Закрывает пакет без изменения накопленных итогов: true — этот вызов и закрывает; итоги возвращаются. */
export async function closeBatch(db: D1Database, id: number, now = new Date().toISOString()): Promise<{ ok: number; failed: number; input: number; output: number } | null> {
  const result = await db.prepare("UPDATE robot_batches SET status='done',completed_at=?,checked_at=? WHERE id=? AND status IN ('submitting','submitted','processing')").bind(now, now, id).run();
  if (result.meta.changes !== 1) return null;
  const row = await db.prepare("SELECT ok_count,failed_count,input_tokens,output_tokens FROM robot_batches WHERE id=?").bind(id).first<{ ok_count: number; failed_count: number; input_tokens: number; output_tokens: number }>();
  return { ok: row?.ok_count ?? 0, failed: row?.failed_count ?? 0, input: row?.input_tokens ?? 0, output: row?.output_tokens ?? 0 };
}
/** Ждущие задания запуска в порядке листов (для следующей волны). */
export async function nextWaveTasks(db: D1Database, runId: number, limit: number): Promise<{ id: number; refs: string[]; taskText: string }[]> {
  const rows = (await db.prepare("SELECT id,refs_json,task_text FROM robot_tasks WHERE run_id=? AND status='queued' AND batch_id IS NULL").bind(runId).all<{ id: number; refs_json: string; task_text: string }>()).results
    .map((row) => ({ id: row.id, refs: JSON.parse(row.refs_json) as string[], taskText: row.task_text }));
  return rows.sort((a, b) => refKey(a.refs[0] ?? '') - refKey(b.refs[0] ?? '') || a.id - b.id).slice(0, limit);
}
export async function runTaskCount(db: D1Database, runId: number): Promise<{ waiting: number; remaining: number }> {
  const row = await db.prepare("SELECT SUM(status='queued' AND batch_id IS NULL) AS waiting, SUM(status IN ('queued','claimed')) AS remaining FROM robot_tasks WHERE run_id=?").bind(runId).first<{ waiting: number | null; remaining: number | null }>();
  return { waiting: row?.waiting ?? 0, remaining: row?.remaining ?? 0 };
}
export async function taskById(db: D1Database, id: number): Promise<TaskRow | null> {
  const row = await db.prepare('SELECT * FROM robot_tasks WHERE id=?').bind(id).first<Record<string, unknown>>();
  if (!row) return null;
  return { id: row.id as number, tractate: row.tractate as string, perek: row.perek as number, page: row.page as string, refs: JSON.parse(row.refs_json as string), taskText: row.task_text as string, status: row.status as TaskRow['status'], attempts: row.attempts as number, claimToken: row.claim_token as string | null, leaseUntil: row.lease_until as string | null, error: row.error as string | null, runId: row.run_id as number | null, batchId: row.batch_id as number | null };
}
export async function openRuns(db: D1Database): Promise<RunRow[]> {
  return (await db.prepare("SELECT * FROM robot_runs WHERE status IN ('active','stopping') ORDER BY id").all<RawRun>()).results.map(readRun);
}
export async function runInFlight(db: D1Database, runId: number): Promise<number> {
  return (await db.prepare("SELECT COUNT(*) AS n FROM robot_batches WHERE run_id=? AND status IN ('submitting','submitted','processing')").bind(runId).first<{ n: number }>())?.n ?? 0;
}
export async function runById(db: D1Database, id: number): Promise<RunRow | null> {
  const row = await db.prepare('SELECT * FROM robot_runs WHERE id=?').bind(id).first<RawRun>();
  return row ? readRun(row) : null;
}

// ——— очередь переков ———
/** Очередь на паузе: после ручной остановки идущего перека или сбоя отправки следующий перек сам не стартует. */
export async function queuePaused(db: D1Database): Promise<boolean> {
  try { return (await db.prepare("SELECT value FROM robot_settings WHERE key='queue_paused'").first<{ value: string }>())?.value === '1'; } catch { return false; } // таблицы ещё нет (миграция не применена)
}
export async function setQueuePaused(db: D1Database, paused: boolean): Promise<void> {
  await db.prepare("INSERT INTO robot_settings (key,value) VALUES ('queue_paused',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(paused ? '1' : '0').run();
}
export async function queuedRuns(db: D1Database): Promise<RunRow[]> {
  return (await db.prepare("SELECT * FROM robot_runs WHERE status='queued' ORDER BY id").all<RawRun>()).results.map(readRun);
}
/** Самый ранний перек из очереди становится идущим, если идущих меньше предела и очередь не на паузе. Один запрос, безопасен при одновременных вызовах. */
export async function promoteNextRun(db: D1Database, activeRuns: number, now = new Date().toISOString()): Promise<RunRow | null> {
  if (await queuePaused(db)) return null;
  const result = await db.prepare("UPDATE robot_runs SET status='active',updated_at=? WHERE id=(SELECT id FROM robot_runs WHERE status='queued' ORDER BY id LIMIT 1) AND (SELECT COUNT(*) FROM robot_runs WHERE status IN ('active','stopping'))<?").bind(now, activeRuns).run();
  if (result.meta.changes !== 1) return null;
  const row = await db.prepare("SELECT * FROM robot_runs WHERE status='active' AND updated_at=? ORDER BY id LIMIT 1").bind(now).first<RawRun>();
  return row ? readRun(row) : null;
}
/** Снять перек с очереди: задания возвращаются в ручную очередь. */
export async function cancelQueuedRun(db: D1Database, runId: number, now = new Date().toISOString()): Promise<boolean> {
  const result = await db.prepare("UPDATE robot_runs SET status='stopped',updated_at=?,finished_at=? WHERE id=? AND status='queued'").bind(now, now, runId).run();
  if (result.meta.changes !== 1) return false;
  await db.prepare("UPDATE robot_tasks SET run_id=NULL WHERE run_id=? AND batch_id IS NULL AND status='queued'").bind(runId).run();
  return true;
}
export async function activeRunsCount(db: D1Database): Promise<number> {
  return (await db.prepare("SELECT COUNT(*) AS n FROM robot_runs WHERE status IN ('active','stopping')").first<{ n: number }>())?.n ?? 0;
}
/** Итог запуска для журнала: пакеты, заданий принято и с ошибками, токены, длительность. */
export async function runStats(db: D1Database, runId: number, now = new Date().toISOString()): Promise<{ batches: number; ok: number; failed: number; input: number; output: number; minutes: number } | null> {
  const run = await runById(db, runId);
  if (!run) return null;
  const row = await db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(ok_count),0) AS ok, COALESCE(SUM(failed_count),0) AS failed, COALESCE(SUM(input_tokens),0) AS i, COALESCE(SUM(output_tokens),0) AS o, MIN(submitted_at) AS first, MAX(completed_at) AS last FROM robot_batches WHERE run_id=?').bind(runId).first<{ n: number; ok: number; failed: number; i: number; o: number; first: string | null; last: string | null }>();
  const from = Date.parse(row?.first ?? run.createdAt);
  return { batches: row?.n ?? 0, ok: row?.ok ?? 0, failed: row?.failed ?? 0, input: row?.i ?? 0, output: row?.o ?? 0, minutes: Math.max(1 / 60, (Date.parse(row?.last ?? now) - from) / 60000) }; // до последнего принятого пакета, а не до момента закрытия запуска
}
