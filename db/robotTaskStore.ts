import { taskPartRefs } from '../app/robotModel.ts';
// Очередь заданий Робота. Задание — порция статей одной стороны листа.
// Статья «занята заданием», пока её первый ref лежит в robot_task_units (уникально по трактату и ref):
// это защита от дублей при повторном нажатии «подготовить» и при гонке двух запросов.
export const MAX_ATTEMPTS = 3;
export const LEASE_MS = 15 * 60 * 1000;

export type TaskRow = { id: number; tractate: string; perek: number; page: string; refs: string[]; taskText: string; status: 'queued' | 'claimed' | 'done' | 'failed'; attempts: number; claimToken: string | null; leaseUntil: string | null; error: string | null; runId: number | null; batchId: number | null };
type Raw = { id: number; tractate: string; perek: number; page: string; refs_json: string; task_text: string; status: TaskRow['status']; attempts: number; claim_token: string | null; lease_until: string | null; error: string | null; run_id: number | null; batch_id: number | null };
const read = (row: Raw): TaskRow => ({ id: row.id, tractate: row.tractate, perek: row.perek, page: row.page, refs: JSON.parse(row.refs_json), taskText: row.task_text, status: row.status, attempts: row.attempts, claimToken: row.claim_token, leaseUntil: row.lease_until, error: row.error, runId: row.run_id, batchId: row.batch_id });

/** Первые refs статей, которые уже стоят в очереди (в любом активном задании). */
export async function queuedRefs(db: D1Database, tractate: string, refs: string[]): Promise<Set<string>> {
  const rows = (await db.prepare('SELECT first_ref FROM robot_task_units WHERE tractate=? AND first_ref IN (SELECT value FROM json_each(?))').bind(tractate, JSON.stringify(refs)).all<{ first_ref: string }>()).results;
  return new Set(rows.map((row) => row.first_ref));
}

/** Создаёт задание. false — какая-то статья уже в очереди (вся запись откатывается). */
export async function createTask(db: D1Database, task: { tractate: string; perek: number; page: string; refs: string[]; taskText: string }, now = new Date().toISOString()): Promise<boolean> {
  return (await createTaskId(db, task, now)) !== null;
}

/** То же, но возвращает id созданного задания (null — какая-то статья уже в очереди). */
export async function createTaskId(db: D1Database, task: { tractate: string; perek: number; page: string; refs: string[]; taskText: string }, now = new Date().toISOString()): Promise<number | null> {
  try {
    await db.batch([
      db.prepare("INSERT INTO robot_tasks (tractate,perek,page,refs_json,task_text,status,attempts,created_at,updated_at) VALUES (?,?,?,?,?,'queued',0,?,?)").bind(task.tractate, task.perek, task.page, JSON.stringify(task.refs), task.taskText, now, now),
      ...task.refs.map((ref) => db.prepare('INSERT INTO robot_task_units (tractate,first_ref,task_id) VALUES (?,?,(SELECT MAX(id) FROM robot_tasks))').bind(task.tractate, ref)),
    ]);
    return (await db.prepare('SELECT MAX(id) AS id FROM robot_tasks').first<{ id: number }>())!.id;
  } catch (error) {
    if (error instanceof Error && /UNIQUE|constraint/i.test(error.message)) return null;
    throw error;
  }
}

const freeUnits = (db: D1Database, where: string, ...params: unknown[]) => db.prepare(`DELETE FROM robot_task_units WHERE task_id IN (SELECT id FROM robot_tasks WHERE ${where})`).bind(...params);

/** Задания с истёкшей арендой и исчерпанными попытками становятся failed; статьи освобождаются. */
export async function failExhausted(db: D1Database, now: string): Promise<void> {
  const where = "status='claimed' AND lease_until<? AND attempts>=?";
  await db.batch([freeUnits(db, where, now, MAX_ATTEMPTS), db.prepare(`UPDATE robot_tasks SET status='failed',error=COALESCE(error,'Бот не сдал ответ в срок'),claim_token=NULL,updated_at=? WHERE ${where}`).bind(now, now, MAX_ATTEMPTS)]);
}

/** Атомарно берёт следующее задание: ждущее или с истёкшей арендой. scope ограничивает трактат и перек (экран админа). */
export async function claimTask(db: D1Database, token: string, now = new Date(), leaseMs = LEASE_MS, scope: { tractate?: string; perek?: number; id?: number } = {}): Promise<TaskRow | null> {
  const iso = now.toISOString();
  await failExhausted(db, iso);
  const row = await db.prepare(`UPDATE robot_tasks SET status='claimed',attempts=attempts+1,claim_token=?,lease_until=?,updated_at=?
    WHERE id=(SELECT id FROM robot_tasks WHERE run_id IS NULL AND (status='queued' OR (status='claimed' AND lease_until<? AND attempts<?)) AND (? IS NULL OR tractate=?) AND (? IS NULL OR perek=?) AND (? IS NULL OR id=?) ORDER BY id LIMIT 1) RETURNING *`)
    .bind(token, new Date(now.getTime() + leaseMs).toISOString(), iso, iso, MAX_ATTEMPTS, scope.tractate ?? null, scope.tractate ?? null, scope.perek ?? null, scope.perek ?? null, scope.id ?? null, scope.id ?? null).first<Raw>();
  return row ? read(row) : null;
}

/** Задание, взятое именно этим токеном и ещё не просроченное. */
export async function claimedTask(db: D1Database, id: number, token: string, now = new Date().toISOString()): Promise<TaskRow | null> {
  const row = await db.prepare("SELECT * FROM robot_tasks WHERE id=? AND status='claimed' AND claim_token=? AND lease_until>=?").bind(id, token, now).first<Raw>();
  return row ? read(row) : null;
}

/** Завершение попытки. remaining=null — всё сохранено; иначе остаток вернётся в очередь с новым текстом (или станет failed). */
export async function finishTask(db: D1Database, task: TaskRow, outcome: { remaining: { refs: string[]; taskText: string } | null; error?: string }, now = new Date().toISOString()): Promise<TaskRow['status']> {
  const done = outcome.remaining === null || outcome.remaining.refs.length === 0;
  const retry = !done && task.attempts < MAX_ATTEMPTS;
  const status: TaskRow['status'] = done ? 'done' : retry ? 'queued' : 'failed';
  const keep = retry ? outcome.remaining!.refs : [];
  await db.batch([
    db.prepare('DELETE FROM robot_task_units WHERE task_id=? AND first_ref NOT IN (SELECT value FROM json_each(?))').bind(task.id, JSON.stringify(keep)),
    db.prepare("UPDATE robot_tasks SET status=?,refs_json=?,task_text=?,parts_json=NULL,error=?,claim_token=NULL,lease_until=NULL,updated_at=? WHERE id=? AND claim_token IS ?")
      .bind(status, JSON.stringify(retry ? keep : task.refs), retry ? outcome.remaining!.taskText : task.taskText, done ? null : outcome.error ?? null, now, task.id, task.claimToken),
  ]);
  return status;
}

/** Отмена ждущих заданий перека (взятые ботом не трогаются). Возвращает число отменённых. */
export async function cancelQueued(db: D1Database, tractate: string, perek: number): Promise<number> {
  const where = "status='queued' AND tractate=? AND perek=? AND run_id IS NULL";
  const results = await db.batch([freeUnits(db, where, tractate, perek), db.prepare(`DELETE FROM robot_tasks WHERE ${where}`).bind(tractate, perek)]);
  return results[1].meta.changes;
}

export type TaskSummary = { perek: number; page: string; status: TaskRow['status']; tasks: number };
/** Сводка для карты: сколько заданий в каком состоянии на каждой стороне. */
export async function taskSummary(db: D1Database, tractate: string): Promise<TaskSummary[]> {
  return (await db.prepare('SELECT perek,page,status,COUNT(*) AS tasks FROM robot_tasks WHERE tractate=? GROUP BY perek,page,status ORDER BY perek,page').bind(tractate).all<TaskSummary>()).results;
}

/** Вернуть взятое задание в очередь (админ передумал): попытка не считается. */
export async function releaseTask(db: D1Database, id: number, token: string, now = new Date().toISOString()): Promise<boolean> {
  const result = await db.prepare("UPDATE robot_tasks SET status='queued',attempts=MAX(attempts-1,0),claim_token=NULL,lease_until=NULL,updated_at=? WHERE id=? AND status='claimed' AND claim_token=?").bind(now, id, token).run();
  return result.meta.changes === 1;
}

export type RefState = 'a' | 'd' | 'q' | 'w' | 'e' | 'p';
/** Состояние каждой реплики трактата: a — опубликована, d — черновик, w — задание у бота или в пакете у провайдера, p — ждёт отправки в запуске перека, q — задание ждёт, e — задание не удалось. Остальные — «не подготовлено» (не возвращаются). */
export async function mapStates(db: D1Database, tractate: string): Promise<{ states: Record<string, RefState>; notes: Record<string, string> }> {
  const [articles, units, failed] = await Promise.all([
    db.prepare('SELECT ref,status FROM articles WHERE tractate=?').bind(tractate).all<{ ref: string; status: 'published' | 'draft' }>(),
    db.prepare('SELECT u.first_ref AS ref,t.status AS status,t.error AS error,t.attempts AS attempts,t.run_id AS run_id,t.batch_id AS batch_id FROM robot_task_units u JOIN robot_tasks t ON t.id=u.task_id WHERE u.tractate=?').bind(tractate).all<{ ref: string; status: 'queued' | 'claimed'; error: string | null; attempts: number; run_id: number | null; batch_id: number | null }>(),
    db.prepare("SELECT refs_json,error FROM robot_tasks WHERE tractate=? AND status='failed'").bind(tractate).all<{ refs_json: string; error: string | null }>(),
  ]);
  const states: Record<string, RefState> = {}, notes: Record<string, string> = {}, parts = await activeParts(db, tractate);
  const mark = (first: string, state: RefState, note?: string) => { for (const ref of parts[first] ?? [first]) { states[ref] = state; if (note) notes[ref] = note; } };
  for (const row of failed.results) for (const ref of JSON.parse(row.refs_json) as string[]) mark(ref, 'e', row.error ? row.error.slice(0, 200) : undefined);
  for (const row of units.results) mark(row.ref, row.status === 'claimed' ? 'w' : row.run_id ? 'p' : 'q', row.error ? `попытка ${row.attempts}: ${row.error.slice(0, 200)}` : row.status === 'claimed' ? `попытка ${row.attempts}` : undefined);
  for (const row of articles.results) states[row.ref] = row.status === 'published' ? 'a' : 'd';
  return { states, notes };
}

/** Вернуть в очередь все взятые задания перека (потерянные токены, зависшие аренды); попытка не считается. */
export async function releaseClaimed(db: D1Database, tractate: string, perek: number, now = new Date().toISOString()): Promise<number> {
  const result = await db.prepare("UPDATE robot_tasks SET status='queued',attempts=MAX(attempts-1,0),claim_token=NULL,lease_until=NULL,updated_at=? WHERE status='claimed' AND batch_id IS NULL AND tractate=? AND perek=?").bind(now, tractate, perek).run();
  return result.meta.changes;
}

const refsIn = (refs: string[]) => JSON.stringify(refs);
/** Задания (в нужном состоянии), в которых стоит хоть одна из реплик. Для failed refs берутся из refs_json. */
export async function tasksForRefs(db: D1Database, tractate: string, refs: string[], status: TaskRow['status'], onlyFree = false): Promise<TaskRow[]> {
  const rows = (await db.prepare(`SELECT DISTINCT t.* FROM robot_tasks t WHERE t.tractate=? AND t.status=? ${onlyFree ? 'AND t.run_id IS NULL AND t.batch_id IS NULL' : ''} AND (
    EXISTS (SELECT 1 FROM robot_task_units u WHERE u.task_id=t.id AND u.first_ref IN (SELECT value FROM json_each(?)))
    OR EXISTS (SELECT 1 FROM json_each(t.refs_json) r WHERE r.value IN (SELECT value FROM json_each(?)))) ORDER BY t.id`).bind(tractate, status, refsIn(refs), refsIn(refs)).all<Raw>()).results;
  return rows.map(read);
}

/** Убрать из очереди ждущие задания с этими репликами (целиком). Возвращает число заданий. */
export async function cancelQueuedByRefs(db: D1Database, tractate: string, refs: string[]): Promise<number> {
  const ids = (await tasksForRefs(db, tractate, refs, 'queued', true)).map((task) => task.id);
  if (!ids.length) return 0;
  const list = refsIn(ids as unknown as string[]);
  const results = await db.batch([
    db.prepare("DELETE FROM robot_task_units WHERE task_id IN (SELECT value FROM json_each(?))").bind(list),
    db.prepare("DELETE FROM robot_tasks WHERE status='queued' AND id IN (SELECT value FROM json_each(?))").bind(list),
  ]);
  return results[1].meta.changes;
}

/** Вернуть в очередь взятые задания с этими репликами; попытка не считается. */
export async function releaseByRefs(db: D1Database, tractate: string, refs: string[], now = new Date().toISOString()): Promise<number> {
  const ids = (await tasksForRefs(db, tractate, refs, 'claimed', true)).map((task) => task.id);
  if (!ids.length) return 0;
  const result = await db.prepare("UPDATE robot_tasks SET status='queued',attempts=MAX(attempts-1,0),claim_token=NULL,lease_until=NULL,updated_at=? WHERE status='claimed' AND id IN (SELECT value FROM json_each(?))").bind(now, refsIn(ids as unknown as string[])).run();
  return result.meta.changes;
}

/** Повторить неудавшиеся задания: создаётся новое задание с тем же текстом и репликами, старая запись удаляется. */
export async function retryFailed(db: D1Database, tractate: string, refs: string[], now = new Date().toISOString()): Promise<number> {
  let retried = 0;
  for (const task of await tasksForRefs(db, tractate, refs, 'failed')) {
    const id = await createTaskId(db, { tractate: task.tractate, perek: task.perek, page: task.page, refs: task.refs, taskText: task.taskText }, now);
    if (id !== null) { await db.prepare('DELETE FROM robot_tasks WHERE id=?').bind(task.id).run(); retried++; }
  }
  return retried;
}

/** Части статей активных (ждущих, взятых, неудавшихся) заданий: ref первой части → refs всех частей. Недостающее читается из текста задания и запоминается. */
export async function activeParts(db: D1Database, tractate: string): Promise<Record<string, string[]>> {
  const rows = (await db.prepare("SELECT id,parts_json FROM robot_tasks WHERE tractate=? AND status IN ('queued','claimed','failed')").bind(tractate).all<{ id: number; parts_json: string | null }>()).results;
  const result: Record<string, string[]> = {};
  for (const row of rows) {
    let parts: Record<string, string[]> | null = row.parts_json ? JSON.parse(row.parts_json) : null;
    if (!parts) {
      const text = await db.prepare('SELECT task_text FROM robot_tasks WHERE id=?').bind(row.id).first<{ task_text: string }>();
      parts = text ? taskPartRefs(text.task_text) : null;
      if (parts) await db.prepare('UPDATE robot_tasks SET parts_json=? WHERE id=? AND parts_json IS NULL').bind(JSON.stringify(parts), row.id).run();
    }
    Object.assign(result, parts ?? {});
  }
  return result;
}

/** Выбранные реплики → первые части статей активных заданий, в которые они входят (остальные реплики остаются как есть). */
export async function toFirstRefs(db: D1Database, tractate: string, refs: string[]): Promise<string[]> {
  const parts = await activeParts(db, tractate), wanted = new Set(refs), out = new Set(refs);
  for (const [first, list] of Object.entries(parts)) if (list.some((ref) => wanted.has(ref))) out.add(first);
  return [...out];
}

/** Позиция реплики вида «3b:12» в трактате (для порядка заданий по листам, а не по номеру задания). */
export const refKey = (ref: string) => { const m = ref.match(/^(\d+)([ab]):(\d+)$/); return m ? (Number(m[1]) * 2 + (m[2] === 'b' ? 1 : 0)) * 1000 + Number(m[3]) : 0; };
/** Следующее ждущее задание (без взятия) в порядке листов: первое после реплики afterRef, по кругу; perek — только этот перек. Для кнопки «Следующее задание». */
export async function peekTask(db: D1Database, tractate: string, perek: number | null, afterRef?: string): Promise<TaskRow | null> {
  const rows = (await db.prepare("SELECT id,refs_json FROM robot_tasks WHERE status='queued' AND run_id IS NULL AND tractate=? AND (? IS NULL OR perek=?)").bind(tractate, perek, perek).all<{ id: number; refs_json: string }>()).results
    .map((row) => ({ id: row.id, key: refKey((JSON.parse(row.refs_json) as string[])[0] ?? '') })).sort((a, b) => a.key - b.key || a.id - b.id);
  const after = afterRef ? refKey(afterRef) : 0;
  const pick = rows.find((row) => row.key > after) ?? rows[0];
  if (!pick) return null;
  const row = await db.prepare('SELECT * FROM robot_tasks WHERE id=?').bind(pick.id).first<Raw>();
  return row ? read(row) : null;
}
export async function taskById(db: D1Database, id: number): Promise<TaskRow | null> {
  const row = await db.prepare("SELECT * FROM robot_tasks WHERE id=? AND status='queued'").bind(id).first<Raw>();
  return row ? read(row) : null;
}

/** Статьи сохранены ответом: убрать их из активных заданий (ждущих и взятых). Опустевшее задание закрывается, у остальных сокращается список и обновляется текст. */
export async function settleRefs(db: D1Database, tractate: string, saved: string[], rebuild: (task: TaskRow, remaining: string[]) => Promise<string>, now = new Date().toISOString()): Promise<{ closed: number; shrunk: number }> {
  const result = { closed: 0, shrunk: 0 };
  if (!saved.length) return result;
  const rows = (await db.prepare(`SELECT * FROM robot_tasks t WHERE t.tractate=? AND t.status IN ('queued','claimed') AND EXISTS (SELECT 1 FROM json_each(t.refs_json) r WHERE r.value IN (SELECT value FROM json_each(?)))`).bind(tractate, JSON.stringify(saved)).all<Raw>()).results.map(read);
  for (const task of rows) {
    const remaining = task.refs.filter((ref) => !saved.includes(ref));
    if (!remaining.length) {
      await db.batch([db.prepare('DELETE FROM robot_task_units WHERE task_id=?').bind(task.id), db.prepare("UPDATE robot_tasks SET status='done',claim_token=NULL,lease_until=NULL,error=NULL,updated_at=? WHERE id=?").bind(now, task.id)]);
      result.closed++;
    } else {
      const text = await rebuild(task, remaining);
      await db.batch([
        db.prepare('DELETE FROM robot_task_units WHERE task_id=? AND first_ref NOT IN (SELECT value FROM json_each(?))').bind(task.id, JSON.stringify(remaining)),
        db.prepare('UPDATE robot_tasks SET refs_json=?,task_text=?,parts_json=NULL,updated_at=? WHERE id=?').bind(JSON.stringify(remaining), text, now, task.id),
      ]);
      result.shrunk++;
    }
  }
  return result;
}

/** Вынуть статьи из ждущих заданий (для пересборки по выделению): опустевшее задание удаляется, у остальных сокращается список и обновляется текст. Взятые ботом задания не трогаются. */
export async function detachFromQueued(db: D1Database, tractate: string, firstRefs: string[], rebuild: (task: TaskRow, remaining: string[]) => Promise<string>, now = new Date().toISOString()): Promise<void> {
  if (!firstRefs.length) return;
  const rows = (await db.prepare(`SELECT * FROM robot_tasks t WHERE t.tractate=? AND t.status='queued' AND t.run_id IS NULL AND EXISTS (SELECT 1 FROM json_each(t.refs_json) r WHERE r.value IN (SELECT value FROM json_each(?)))`).bind(tractate, JSON.stringify(firstRefs)).all<Raw>()).results.map(read);
  for (const task of rows) {
    const remaining = task.refs.filter((ref) => !firstRefs.includes(ref));
    if (!remaining.length) {
      await db.batch([db.prepare('DELETE FROM robot_task_units WHERE task_id=?').bind(task.id), db.prepare('DELETE FROM robot_tasks WHERE id=?').bind(task.id)]);
    } else {
      const text = await rebuild(task, remaining);
      await db.batch([
        db.prepare('DELETE FROM robot_task_units WHERE task_id=? AND first_ref NOT IN (SELECT value FROM json_each(?))').bind(task.id, JSON.stringify(remaining)),
        db.prepare('UPDATE robot_tasks SET refs_json=?,task_text=?,parts_json=NULL,updated_at=? WHERE id=?').bind(JSON.stringify(remaining), text, now, task.id),
      ]);
    }
  }
}

/** Задание не удалось окончательно: статьи освобождаются, запуск перека его больше не ведёт. */
export async function failTask(db: D1Database, id: number, error: string, now = new Date().toISOString()): Promise<void> {
  await db.batch([db.prepare('DELETE FROM robot_task_units WHERE task_id=?').bind(id), db.prepare("UPDATE robot_tasks SET status='failed',error=?,run_id=NULL,batch_id=NULL,claim_token=NULL,lease_until=NULL,updated_at=? WHERE id=?").bind(error.slice(0, 1000), now, id)]);
}

/** Задание из пакета вернулось в очередь (повтор в запуске: run_id сохраняется; иначе — в ручную очередь). */
export async function requeueTask(db: D1Database, id: number, error: string | null, keepRun: boolean, now = new Date().toISOString(), restoreAttempt = false): Promise<void> {
  await db.prepare(`UPDATE robot_tasks SET status='queued',batch_id=NULL,${keepRun ? '' : 'run_id=NULL,'}${restoreAttempt ? 'attempts=MAX(attempts-1,0),' : ''}claim_token=NULL,lease_until=NULL,error=?,updated_at=? WHERE id=? AND status='claimed'`).bind(error ? error.slice(0, 1000) : null, now, id).run();
}
