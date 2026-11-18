// Черновики РОБОТА: строки articles со status='draft'. Читателям и редакторам они не отдаются (см. api/articles),
// публикует их только админ. Опубликованный текст черновиком не затирается никогда.
import { queueMail } from './mailJobs.ts';
import type { Draft, Unit } from '../app/batchModel.ts';

export const ROBOT_PROVIDER = 'РОБОТ';
export const ROBOT_USER = 'robot';

/** Refs, которые заняты: опубликованная статья или черновик робота. */
export async function takenRefs(db: D1Database, tractate: string, refs: string[]): Promise<Map<string, 'published' | 'draft'>> {
  const rows = (await db.prepare('SELECT ref,status FROM articles WHERE tractate=? AND ref IN (SELECT value FROM json_each(?))').bind(tractate, JSON.stringify(refs)).all<{ ref: string; status: 'published' | 'draft' }>()).results;
  return new Map(rows.map((row) => [row.ref, row.status]));
}

/** Сохраняет принятую статью как черновик. Возвращает false, если какая-то часть уже опубликована. */
export async function saveRobotDraft(db: D1Database, tractate: string, unit: Unit, draft: Draft, now = new Date().toISOString()): Promise<boolean> {
  const refs = unit.parts.map((part) => part.ref);
  const taken = await takenRefs(db, tractate, refs);
  if ([...taken.values()].includes('published')) return false;
  const unitRef = refs.length > 1 ? `${tractate} ${refs[0]}-${refs.at(-1)}` : null;
  const sql = `INSERT INTO articles (tractate,ref,title,translation,explanation,unit_ref,parts_json,rashi_json,tosafot_json,provider,author_user_id,created_at,updated_at,status)
   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'draft')
   ON CONFLICT(tractate,ref) DO UPDATE SET title=excluded.title,translation=excluded.translation,explanation=excluded.explanation,unit_ref=excluded.unit_ref,parts_json=excluded.parts_json,rashi_json=excluded.rashi_json,tosafot_json=excluded.tosafot_json,updated_at=excluded.updated_at WHERE articles.status='draft'`;
  const statements = draft.pages.map((page) => db.prepare(sql).bind(tractate, page.ref, draft.title, draft.parts.map((part) => part.translation).join(' '), draft.explanation, unitRef,
    JSON.stringify(refs.length > 1 ? draft.parts : []), JSON.stringify(page.rashi), JSON.stringify(page.tosafot), ROBOT_PROVIDER, ROBOT_USER, now, now));
  await db.batch(statements);
  return true;
}

export type DraftRow = { tractate: string; ref: string; unitRef: string | null; title: string; updatedAt: string };
/** Список черновиков (одна строка на статью — по первому ref составной). Тексты не возвращаются. */
export async function listDrafts(db: D1Database): Promise<DraftRow[]> {
  const rows = (await db.prepare("SELECT tractate,ref,unit_ref,title,updated_at FROM articles WHERE status='draft' ORDER BY tractate,ref").all<{ tractate: string; ref: string; unit_ref: string | null; title: string; updated_at: string }>()).results;
  const seen = new Set<string>(), list: DraftRow[] = [];
  for (const row of rows) {
    const key = `${row.tractate}|${row.unit_ref ?? row.ref}`;
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({ tractate: row.tractate, ref: row.ref, unitRef: row.unit_ref, title: row.title, updatedAt: row.updated_at });
  }
  return list;
}

/** Refs статьи-черновика: все части составной или сам ref. */
export async function draftUnitRefs(db: D1Database, tractate: string, ref: string): Promise<string[]> {
  const row = await db.prepare("SELECT unit_ref FROM articles WHERE status='draft' AND tractate=? AND ref=?").bind(tractate, ref).first<{ unit_ref: string | null }>();
  if (!row) return [];
  if (!row.unit_ref) return [ref];
  return (await db.prepare("SELECT ref FROM articles WHERE status='draft' AND tractate=? AND unit_ref=? ORDER BY ref").bind(tractate, row.unit_ref).all<{ ref: string }>()).results.map((item) => item.ref);
}

/** Разрешить: черновик становится опубликованной статьёй; письмо о первом завершении ставится в очередь до записи. */
export async function approveDraft(db: D1Database, tractate: string, refs: string[]): Promise<boolean> {
  if (!refs.length) return false;
  const result = await db.batch([
    queueMail(db, tractate, refs),
    db.prepare("UPDATE articles SET status='published' WHERE status='draft' AND tractate=? AND ref IN (SELECT value FROM json_each(?))").bind(tractate, JSON.stringify(refs)),
  ]);
  return result[1].meta.changes === refs.length;
}

/** Отклонить: черновик удаляется, ref возвращается в очередь заданий. */
export async function rejectDraft(db: D1Database, tractate: string, refs: string[]): Promise<number> {
  if (!refs.length) return 0;
  const result = await db.prepare("DELETE FROM articles WHERE status='draft' AND tractate=? AND ref IN (SELECT value FROM json_each(?))").bind(tractate, JSON.stringify(refs)).run();
  return result.meta.changes;
}
