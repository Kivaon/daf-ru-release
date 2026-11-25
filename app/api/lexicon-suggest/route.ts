import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
import { peekIsAdmin } from '../../roles';
import { BatchError } from '../../../db/batchStore';
import { suggestEntry } from '../../lexiconSuggest';

const noStore = { 'cache-control': 'no-store' };
const failure = (error: unknown) => { console.error('Lexicon suggest failed', error instanceof Error ? error.message.slice(0, 200) : 'unknown'); return Response.json({ error: error instanceof Error ? error.message : 'Не удалось получить перевод' }, { status: error instanceof BatchError ? error.status : 502, headers: noStore }); };

/** «Предложить перевод» в редакторе словарной статьи: только админ; ничего не сохраняет, возвращает заполненные поля. */
export async function POST(request: Request) {
  try {
    const user = await getChatGPTUser();
    if (!user) throw new BatchError('Требуется вход', 401);
    if (!(await peekIsAdmin(user))) throw new BatchError('Раздел доступен только администратору', 403);
    const raw = await request.text();
    if (raw.length > 20_000) throw new BatchError('Запрос слишком большой');
    let input: { word?: unknown; contexts?: unknown; existing?: unknown };
    try { input = JSON.parse(raw); } catch { throw new BatchError('Некорректный запрос'); }
    const word = typeof input.word === 'string' ? input.word.trim() : '';
    if (!word || word.length > 40) throw new BatchError('Нужно слово (до 40 знаков)');
    const contexts = Array.isArray(input.contexts) ? input.contexts.filter((item): item is string => typeof item === 'string').slice(0, 6).map((item) => item.slice(0, 600)) : [];
    const existing = input.existing && typeof input.existing === 'object' ? (input.existing as Record<string, unknown>) : undefined;
    return Response.json({ entry: await suggestEntry(env as unknown as Record<string, unknown>, { word, contexts, existing }) }, { headers: noStore });
  } catch (error) { return failure(error); }
}
