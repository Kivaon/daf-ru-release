import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
import { peekIsAdmin } from '../../roles';
import { BatchError } from '../../../db/batchStore';
import { addDraftEntries, deleteLexiconEntries, getLexiconEntry, listLexicon, listLexiconFull, readLexicon, setLexiconChecked, setLexiconStatus, updateLexiconEntry } from '../../../db/lexiconStore';
import type { LexiconKind } from '../../../db/lexiconStore';
import { isLexicon } from '../../lexicon';
import { isFormulaFile } from '../../formulas';

const KINDS: LexiconKind[] = ['word', 'abbr', 'term'];
const noStore = { 'cache-control': 'no-store' };
const failure = (error: unknown) => { console.error('Lexicon request failed', error instanceof Error ? error.message : 'unknown'); return Response.json({ error: error instanceof Error ? error.message : 'Не удалось выполнить запрос' }, { status: error instanceof BatchError ? error.status : 503, headers: noStore }); };
async function admin() { const user = await getChatGPTUser(); if (!user) throw new BatchError('Требуется вход', 401); if (!(await peekIsAdmin(user))) throw new BatchError('Раздел доступен только администратору', 403); }
const kindOf = (value: unknown): LexiconKind => { if (typeof value !== 'string' || !KINDS.includes(value as LexiconKind)) throw new BatchError('Неизвестный вид статьи'); return value as LexiconKind; };
/** Статья должна проходить ту же проверку формата, что и файлы словаря. */
function checkEntries(kind: LexiconKind, entries: unknown): Record<string, unknown>[] {
  if (!Array.isArray(entries) || !entries.length || entries.length > 500) throw new BatchError('Нужен непустой список статей (не больше 500)');
  const ok = kind === 'term' ? isFormulaFile({ v: 1, entries }) : isLexicon({ v: 1, status: '', entries });
  if (!ok) throw new BatchError('Статьи не проходят проверку формата');
  const ids = (entries as { id: string }[]).map((entry) => entry.id);
  if (new Set(ids).size !== ids.length) throw new BatchError('В списке повторяются id');
  return entries as Record<string, unknown>[];
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const user = await getChatGPTUser();
    const isAdmin = await peekIsAdmin(user);
    // рабочее место словаря: все статьи со статусом и источником; на локальной разработке читается без входа, как черновики ниже
    if (url.searchParams.has('workbench')) {
      if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)) await admin();
      return Response.json({ rows: await listLexiconFull(env.DB) }, { headers: noStore });
    }
    if (url.searchParams.has('list') || url.searchParams.has('entry')) {
      await admin();
      if (url.searchParams.has('entry')) {
        const entry = await getLexiconEntry(env.DB, kindOf(url.searchParams.get('kind')), url.searchParams.get('entry') ?? '');
        if (!entry) throw new BatchError('Статья не найдена', 404);
        return Response.json(entry, { headers: noStore });
      }
      const status = url.searchParams.get('status');
      return Response.json({ items: await listLexicon(env.DB, { status: status === 'draft' || status === 'published' ? status : undefined, kind: url.searchParams.get('kind') ? kindOf(url.searchParams.get('kind')) : undefined, query: url.searchParams.get('q') ?? '' }) }, { headers: noStore });
    }
    // черновики видит админ, а на локальной разработке — любой (как раньше показывались черновики терминов)
    const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname) && url.searchParams.get('drafts') === '1';
    const bundle = await readLexicon(env.DB, isAdmin || local);
    // читателям — кэшируемый набор опубликованного; остальным — всё, без кэша
    if (isAdmin || local) return Response.json(bundle, { headers: noStore });
    const etag = `"${bundle.version}"`;
    if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: { etag, 'cache-control': 'public, max-age=300' } });
    return Response.json(bundle, { headers: { etag, 'cache-control': 'public, max-age=300' } });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    await admin();
    const raw = await request.text();
    if (raw.length > 3_000_000) throw new BatchError('Запрос слишком большой');
    let input: Record<string, unknown>;
    try { input = JSON.parse(raw); } catch { throw new BatchError('Некорректный запрос'); }
    const kind = kindOf(input.kind), action = input.action;
    const ids = Array.isArray(input.ids) ? input.ids.filter((id): id is string => typeof id === 'string').slice(0, 1000) : [];
    if (action === 'add') return Response.json({ added: await addDraftEntries(env.DB, kind, checkEntries(kind, input.entries)) }, { headers: noStore });
    if (action === 'update') {
      const { kind: _kind, draft: _draft, provider: _provider, ...clean } = (input.entry && typeof input.entry === 'object' ? input.entry : {}) as Record<string, unknown>;
      void _kind; void _draft; void _provider;
      const [entry] = checkEntries(kind, [clean]);
      if (!(await updateLexiconEntry(env.DB, kind, String(entry.id), entry))) throw new BatchError('Статья не найдена', 404);
      return Response.json({ ok: true }, { headers: noStore });
    }
    if (action === 'publish' || action === 'unpublish') return Response.json({ changed: await setLexiconStatus(env.DB, kind, ids, action === 'publish' ? 'published' : 'draft') }, { headers: noStore });
    if (action === 'check' || action === 'uncheck') return Response.json({ changed: await setLexiconChecked(env.DB, kind, ids, action === 'check') }, { headers: noStore });
    if (action === 'delete') return Response.json({ removed: await deleteLexiconEntries(env.DB, kind, ids) }, { headers: noStore });
    throw new BatchError('Неизвестное действие');
  } catch (error) { return failure(error); }
}
