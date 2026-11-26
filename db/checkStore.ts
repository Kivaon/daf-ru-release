// Проверки качества перевода: очередь, результаты, замечания. Статьи читаются только для сверки версий и для «принять правку».
import { checkCode, severityOf, type CheckCode, type CheckIssue, type IssueState } from '../app/checkModel.ts';

export const CHECK_BULK = 500, CHECK_CHUNK = 40;
const refKey = (ref: string) => { const m = ref.match(/^(\d+)([ab]):(\d+)$/); return m ? (Number(m[1]) * 2 + (m[2] === 'b' ? 1 : 0)) * 1000 + Number(m[3]) : 0; };
const json = (value: unknown) => JSON.stringify(value);

export type ArticleGroup = { first: string; refs: string[]; updatedAt: string };
/** Статьи по списку refs: составная статья — одной группой всех своих частей (две выборки, сколько бы refs ни было). */
export async function articleGroups(db: D1Database, tractate: string, refs: string[]): Promise<ArticleGroup[]> {
  if (!refs.length) return [];
  const rows = (await db.prepare('SELECT ref,unit_ref,updated_at FROM articles WHERE tractate=? AND ref IN (SELECT value FROM json_each(?))').bind(tractate, json(refs)).all<{ ref: string; unit_ref: string | null; updated_at: string }>()).results;
  const composites = [...new Set(rows.map((row) => row.unit_ref).filter((value): value is string => !!value))];
  const parts = composites.length ? (await db.prepare('SELECT ref,unit_ref,updated_at FROM articles WHERE tractate=? AND unit_ref IN (SELECT value FROM json_each(?))').bind(tractate, json(composites)).all<{ ref: string; unit_ref: string; updated_at: string }>()).results : [];
  const groups = new Map<string, { refs: string[]; updatedAt: string }>();
  const add = (key: string, ref: string, updatedAt: string) => { const group = groups.get(key) ?? { refs: [], updatedAt: '' }; if (!group.refs.includes(ref)) group.refs.push(ref); if (updatedAt > group.updatedAt) group.updatedAt = updatedAt; groups.set(key, group); };
  for (const row of rows) if (!row.unit_ref) add(row.ref, row.ref, row.updated_at);
  for (const part of parts) add(part.unit_ref, part.ref, part.updated_at);
  return [...groups.values()].map((group) => { const sorted = group.refs.sort((a, b) => refKey(a) - refKey(b)); return { first: sorted[0], refs: sorted, updatedAt: group.updatedAt }; }).sort((a, b) => refKey(a.first) - refKey(b.first));
}

/** Отправить статьи на проверку. Уже проверенные без изменений пропускаются (force — проверить заново), идущие — тоже. */
export async function queueChecks(db: D1Database, tractate: string, refs: string[], options: { force?: boolean; now?: string } = {}): Promise<{ queued: number; skipped: number; rest: number }> {
  const now = options.now ?? new Date().toISOString();
  const all = await articleGroups(db, tractate, refs);
  const todo = all.slice(0, CHECK_BULK);
  const existing = todo.length ? (await db.prepare('SELECT first_ref,status,article_updated_at FROM article_checks WHERE tractate=? AND ref=first_ref AND first_ref IN (SELECT value FROM json_each(?))').bind(tractate, json(todo.map((group) => group.first))).all<{ first_ref: string; status: string; article_updated_at: string }>()).results : [];
  const known = new Map(existing.map((row) => [row.first_ref, row]));
  const statements: D1PreparedStatement[] = [];
  let queued = 0, skipped = 0;
  for (const group of todo) {
    const old = known.get(group.first);
    if (old && (old.status === 'queued' || old.status === 'processing' || (old.status === 'done' && old.article_updated_at === group.updatedAt && !options.force))) { skipped++; continue; }
    queued++;
    for (const ref of group.refs) statements.push(db.prepare(`INSERT INTO article_checks (tractate,ref,first_ref,status,severity,issues_json,article_updated_at,batch_id,error,created_at,updated_at)
      VALUES (?,?,?,'queued','none','[]',?,NULL,NULL,?,?)
      ON CONFLICT(tractate,ref) DO UPDATE SET first_ref=excluded.first_ref,status='queued',severity='none',issues_json='[]',response_text=NULL,article_updated_at=excluded.article_updated_at,batch_id=NULL,error=NULL,updated_at=excluded.updated_at`).bind(tractate, ref, group.first, group.updatedAt, now, now));
  }
  for (let i = 0; i < statements.length; i += CHECK_CHUNK) await db.batch(statements.slice(i, i + CHECK_CHUNK));
  return { queued, skipped, rest: Math.max(0, all.length - todo.length) };
}

/** Состояние проверки каждой реплики трактата для карты; проверка устаревшей версии статьи не показывается. */
export async function checkStates(db: D1Database, tractate: string): Promise<Record<string, { c: CheckCode; n: number }>> {
  const rows = (await db.prepare(`SELECT c.ref,c.status,c.severity,(SELECT COUNT(*) FROM json_each(c.issues_json) j WHERE json_extract(j.value,'$.state')='open') AS n
    FROM article_checks c JOIN articles a ON a.tractate=c.tractate AND a.ref=c.ref WHERE c.tractate=? AND a.updated_at=c.article_updated_at`).bind(tractate).all<{ ref: string; status: string; severity: 'none' | 'minor' | 'critical'; n: number }>()).results;
  return Object.fromEntries(rows.map((row) => [row.ref, { c: checkCode(row.status, row.severity), n: row.n }]));
}

export type CheckInfo = { tractate: string; ref: string; firstRef: string; refs: string[]; status: string; severity: 'none' | 'minor' | 'critical'; issues: CheckIssue[]; model: string | null; error: string | null; response: string | null; stale: boolean };
export async function getCheck(db: D1Database, tractate: string, ref: string): Promise<CheckInfo | null> {
  const row = await db.prepare('SELECT c.*,a.updated_at AS current_updated FROM article_checks c LEFT JOIN articles a ON a.tractate=c.tractate AND a.ref=c.ref WHERE c.tractate=? AND c.ref=?').bind(tractate, ref)
    .first<{ first_ref: string; status: string; severity: 'none' | 'minor' | 'critical'; issues_json: string; model: string | null; error: string | null; response_text: string | null; article_updated_at: string; current_updated: string | null }>();
  if (!row) return null;
  const refs = (await db.prepare('SELECT ref FROM article_checks WHERE tractate=? AND first_ref=?').bind(tractate, row.first_ref).all<{ ref: string }>()).results.map((item) => item.ref).sort((a, b) => refKey(a) - refKey(b));
  return { tractate, ref, firstRef: row.first_ref, refs, status: row.status, severity: row.severity, issues: JSON.parse(row.issues_json || '[]'), model: row.model, error: row.error, response: row.response_text, stale: row.current_updated !== row.article_updated_at };
}

/** Статьи с открытыми замечаниями: сначала критические, затем по порядку листов. Для перехода «следующая с замечанием». */
export async function checkList(db: D1Database, tractate: string): Promise<{ ref: string; severity: 'minor' | 'critical'; open: number }[]> {
  const rows = (await db.prepare(`SELECT c.first_ref AS ref,c.severity,(SELECT COUNT(*) FROM json_each(c.issues_json) j WHERE json_extract(j.value,'$.state')='open') AS open
    FROM article_checks c JOIN articles a ON a.tractate=c.tractate AND a.ref=c.ref WHERE c.tractate=? AND c.ref=c.first_ref AND c.status='done' AND c.severity!='none' AND a.updated_at=c.article_updated_at`).bind(tractate).all<{ ref: string; severity: 'minor' | 'critical'; open: number }>()).results;
  return rows.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'critical' ? -1 : 1) || refKey(a.ref) - refKey(b.ref));
}

const saveIssues = (db: D1Database, tractate: string, firstRef: string, issues: CheckIssue[], now: string, articleUpdatedAt?: string) =>
  db.prepare(`UPDATE article_checks SET issues_json=?,severity=?,updated_at=?${articleUpdatedAt ? ',article_updated_at=?' : ''} WHERE tractate=? AND first_ref=? AND status='done'`)
    .bind(...[json(issues), severityOf(issues), now, ...(articleUpdatedAt ? [articleUpdatedAt] : []), tractate, firstRef]);

/** Решение редактора по замечанию: отклонить, «исправлю сам» (manual) или вернуть в открытые. */
export async function resolveIssue(db: D1Database, tractate: string, ref: string, issueId: number, state: IssueState, now = new Date().toISOString()): Promise<CheckInfo | null> {
  const info = await getCheck(db, tractate, ref);
  if (!info || info.status !== 'done') return null;
  const issue = info.issues.find((item) => item.id === issueId);
  if (!issue) return null;
  issue.state = state;
  await saveIssues(db, tractate, info.firstRef, info.issues, now).run();
  return getCheck(db, tractate, ref);
}

type ArticleRow = { id: number; ref: string; translation: string; explanation: string; rashi_json: string; tosafot_json: string; parts_json: string };
const occurrences = (text: string, part: string) => part ? text.split(part).length - 1 : 0;

/** «Принять правку»: цитата из перевода заменяется предложением проверяющего. Только если цитата найдена ровно один раз; составные статьи правятся вручную. */
export async function applyIssue(db: D1Database, tractate: string, ref: string, issueId: number, now = new Date().toISOString()): Promise<{ ok: true; info: CheckInfo | null } | { ok: false; error: string }> {
  const info = await getCheck(db, tractate, ref);
  if (!info || info.status !== 'done') return { ok: false, error: 'Проверка не найдена' };
  if (info.stale) return { ok: false, error: 'Статья изменилась после проверки: проверьте её заново' };
  const issue = info.issues.find((item) => item.id === issueId);
  if (!issue) return { ok: false, error: 'Замечание не найдено' };
  if (!issue.quoteTranslation || !issue.suggestion) return { ok: false, error: 'У замечания нет цитаты или предложения: исправьте вручную' };
  const rows = (await db.prepare('SELECT id,ref,translation,explanation,rashi_json,tosafot_json,parts_json FROM articles WHERE tractate=? AND ref IN (SELECT value FROM json_each(?))').bind(tractate, json(info.refs)).all<ArticleRow>()).results;
  if (!rows.length) return { ok: false, error: 'Статья не найдена' };
  if (rows.some((row) => (row.parts_json || '[]') !== '[]')) return { ok: false, error: 'Составная статья: исправьте вручную' };
  const { quoteTranslation: quote, suggestion } = issue;
  const updates: { id: number; set: string; value: string }[] = [];
  if (issue.field === 'translation' || issue.field === 'explanation') {
    const total = rows.reduce((sum, row) => sum + occurrences(row[issue.field as 'translation' | 'explanation'], quote), 0);
    if (total === 0) return { ok: false, error: 'Цитата не найдена в тексте: исправьте вручную' };
    if (total > rows.length) return { ok: false, error: 'Цитата встречается несколько раз: исправьте вручную' };
    for (const row of rows) { const text = row[issue.field as 'translation' | 'explanation']; if (text.includes(quote)) updates.push({ id: row.id, set: issue.field, value: text.replace(quote, () => suggestion) }); }
  } else {
    const column = issue.field === 'rashi' ? 'rashi_json' : 'tosafot_json';
    let hits = 0;
    for (const row of rows) {
      let list: { ref?: string; translation?: string; explanation?: string }[];
      try { list = JSON.parse(row[column] || '[]'); } catch { continue; }
      let changed = false;
      for (const item of list) {
        if (issue.ref && item.ref && item.ref !== issue.ref) continue;
        for (const key of ['translation', 'explanation'] as const) {
          const n = occurrences(item[key] ?? '', quote);
          if (n === 1) { item[key] = (item[key] ?? '').replace(quote, () => suggestion); hits++; changed = true; } else if (n > 1) hits += 2;
        }
      }
      if (changed) updates.push({ id: row.id, set: column, value: JSON.stringify(list) });
    }
    if (hits === 0) return { ok: false, error: 'Цитата не найдена в комментарии: исправьте вручную' };
    if (hits > 1) return { ok: false, error: 'Цитата встречается несколько раз: исправьте вручную' };
  }
  issue.state = 'accepted';
  // правка меняет статью; проверка остаётся актуальной, потому что берёт новую версию статьи
  await db.batch([
    ...updates.map((update) => db.prepare(`UPDATE articles SET ${update.set}=?,updated_at=? WHERE id=?`).bind(update.value, now, update.id)),
    ...(info.refs.length ? [db.prepare('UPDATE articles SET updated_at=? WHERE tractate=? AND ref IN (SELECT value FROM json_each(?)) AND updated_at<>?').bind(now, tractate, json(info.refs), now)] : []),
    saveIssues(db, tractate, info.firstRef, info.issues, now, now),
  ]);
  return { ok: true, info: await getCheck(db, tractate, ref) };
}
