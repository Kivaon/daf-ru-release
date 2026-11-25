// Словарь в базе: слова, сокращения и статьи-термины. Читателям отдаётся только опубликованное; черновики видит админ.
export type LexiconKind = 'word' | 'abbr' | 'term';
export type LexiconStatus = 'published' | 'draft';
type Row = { kind: LexiconKind; id: string; payload_json: string; status: LexiconStatus; provider: string; updated_at: string };

export type LexiconBundle = {
  /** слова и сокращения (формат файлов core и abbr) */
  words: Record<string, unknown>[];
  /** статьи-термины (формат файлов formulas) */
  terms: Record<string, unknown>[];
  /** меняется при любой правке: для кэша и ETag */
  version: string;
};

/** Статьи словаря в формате файлов; у черновика (для админа) добавлены draft и provider. */
export async function readLexicon(db: D1Database, includeDrafts: boolean): Promise<LexiconBundle> {
  const rows = (await db.prepare(`SELECT kind,id,payload_json,status,provider,updated_at FROM lexicon_entries ${includeDrafts ? '' : "WHERE status='published'"} ORDER BY kind,rowid`).all<Row>()).results;
  const words: Record<string, unknown>[] = [], terms: Record<string, unknown>[] = [];
  let latest = '';
  for (const row of rows) {
    const payload = JSON.parse(row.payload_json) as Record<string, unknown>;
    const entry = row.status === 'draft' ? { ...payload, kind: row.kind, draft: true, provider: row.provider } : { ...payload, kind: row.kind };
    (row.kind === 'term' ? terms : words).push(entry);
    if (row.updated_at > latest) latest = row.updated_at;
  }
  return { words, terms, version: `${rows.length}-${latest}` };
}

export type LexiconListItem = { kind: LexiconKind; id: string; lemma: string; pos: string; status: LexiconStatus; provider: string; updatedAt: string };
/** Список для админа: без тел статей. */
export async function listLexicon(db: D1Database, filter: { status?: LexiconStatus; kind?: LexiconKind; query?: string } = {}): Promise<LexiconListItem[]> {
  const rows = (await db.prepare('SELECT kind,id,payload_json,status,provider,updated_at FROM lexicon_entries ORDER BY kind,rowid').all<Row>()).results;
  const query = (filter.query ?? '').trim();
  const out: LexiconListItem[] = [];
  for (const row of rows) {
    if ((filter.status && row.status !== filter.status) || (filter.kind && row.kind !== filter.kind)) continue;
    const payload = JSON.parse(row.payload_json) as { lemma?: string; phrase?: string; pos?: string; group?: string };
    const lemma = payload.lemma ?? payload.phrase ?? '';
    if (query && !`${lemma} ${row.id}`.includes(query)) continue;
    out.push({ kind: row.kind, id: row.id, lemma, pos: payload.pos ?? payload.group ?? '', status: row.status, provider: row.provider, updatedAt: row.updated_at });
  }
  return out;
}

export async function getLexiconEntry(db: D1Database, kind: LexiconKind, id: string): Promise<{ payload: Record<string, unknown>; status: LexiconStatus; provider: string } | null> {
  const row = await db.prepare('SELECT payload_json,status,provider FROM lexicon_entries WHERE kind=? AND id=?').bind(kind, id).first<{ payload_json: string; status: LexiconStatus; provider: string }>();
  return row ? { payload: JSON.parse(row.payload_json), status: row.status, provider: row.provider } : null;
}

/** Правка админом: тело меняется, статус и авторство остаются (разрешает только setLexiconStatus). */
export async function updateLexiconEntry(db: D1Database, kind: LexiconKind, id: string, payload: Record<string, unknown>, now = new Date().toISOString()): Promise<boolean> {
  const result = await db.prepare('UPDATE lexicon_entries SET payload_json=?,updated_at=? WHERE kind=? AND id=?').bind(JSON.stringify({ ...payload, id }), now, kind, id).run();
  return result.meta.changes === 1;
}

/** Новые статьи от робота — всегда черновики; существующие не затираются. Возвращает число добавленных. */
export async function addDraftEntries(db: D1Database, kind: LexiconKind, payloads: Record<string, unknown>[], source = 'робот', now = new Date().toISOString()): Promise<number> {
  const sql = "INSERT INTO lexicon_entries (kind,id,payload_json,status,provider,author_user_id,source,created_at,updated_at) VALUES (?,?,?,'draft','РОБОТ','robot',?,?,?) ON CONFLICT(kind,id) DO NOTHING";
  const results = await db.batch(payloads.map((payload) => db.prepare(sql).bind(kind, String(payload.id), JSON.stringify(payload), source, now, now)));
  return results.reduce((sum, result) => sum + result.meta.changes, 0);
}

export async function setLexiconStatus(db: D1Database, kind: LexiconKind, ids: string[], status: LexiconStatus, now = new Date().toISOString()): Promise<number> {
  if (!ids.length) return 0;
  const result = await db.prepare('UPDATE lexicon_entries SET status=?,updated_at=? WHERE kind=? AND id IN (SELECT value FROM json_each(?))').bind(status, now, kind, JSON.stringify(ids)).run();
  return result.meta.changes;
}

export async function deleteLexiconEntries(db: D1Database, kind: LexiconKind, ids: string[]): Promise<number> {
  if (!ids.length) return 0;
  return (await db.prepare("DELETE FROM lexicon_entries WHERE kind=? AND status='draft' AND id IN (SELECT value FROM json_each(?))").bind(kind, JSON.stringify(ids)).run()).meta.changes;
}

export type LexiconWorkbenchRow = { kind: LexiconKind; id: string; payload: Record<string, unknown>; status: LexiconStatus; provider: string; source: string; updatedAt: string };
/** Все статьи с источником и статусом: для рабочего места редактора словаря. */
export async function listLexiconFull(db: D1Database): Promise<LexiconWorkbenchRow[]> {
  const rows = (await db.prepare('SELECT kind,id,payload_json,status,provider,source,updated_at FROM lexicon_entries ORDER BY kind,rowid').all<Row & { source: string }>()).results;
  return rows.map((row) => ({ kind: row.kind, id: row.id, payload: JSON.parse(row.payload_json) as Record<string, unknown>, status: row.status, provider: row.provider, source: row.source, updatedAt: row.updated_at }));
}

/**
 * Отметка «проверено» живёт в самой статье (поле checked с датой) и не зависит от статуса черновик/опубликовано.
 * Время правки не меняется: отметка не должна двигать порядок «по дате правки» и сбрасывать кэш читателей.
 */
export async function setLexiconChecked(db: D1Database, kind: LexiconKind, ids: string[], checked: boolean, today = new Date().toISOString().slice(0, 10)): Promise<number> {
  if (!ids.length) return 0;
  const body = checked ? "json_set(payload_json,'$.checked',?)" : "json_remove(payload_json,'$.checked')";
  const statement = db.prepare(`UPDATE lexicon_entries SET payload_json=${body} WHERE kind=? AND id IN (SELECT value FROM json_each(?))`);
  const result = await (checked ? statement.bind(today, kind, JSON.stringify(ids)) : statement.bind(kind, JSON.stringify(ids))).run();
  return result.meta.changes;
}
