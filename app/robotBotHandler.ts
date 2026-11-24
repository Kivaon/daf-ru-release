import { env } from 'cloudflare:workers';
import { claimTask } from '../db/robotTaskStore';
import { logEvent } from '../db/robotRunStore';
import { loadPageUnits } from './pageUnits';
import { submitAnswers } from './robotService';
import { botAuthorized } from './robotAuth';
import type { AssetFetcher } from './batchSources';

// Вход для бота-переводчика и Custom GPT. Не использует вход пользователя: проверяется общий секрет ROBOT_BOT_SECRET (`wrangler secret put`).
// Если сайт закрыт Cloudflare Access, для этого пути нужен service token или исключение Access — см. HANDOFF.
const noStore = { headers: { 'cache-control': 'no-store' } };
const assetFetcher = (request: Request): AssetFetcher => { const binding = (env as unknown as { ASSETS?: { fetch: (request: Request) => Promise<Response> } }).ASSETS; return (path) => binding ? binding.fetch(new Request(new URL(path, request.url))) : fetch(new URL(path, request.url)); };
const fail = (message: string, status: number) => Response.json({ error: message }, { status, ...noStore });

/** forced — действие задано адресом (/bot/claim, /bot/submit, для Custom GPT); иначе берётся из поля action. */
export async function handleBot(request: Request, forced?: 'claim' | 'submit' | 'log') {
  const secret = String((env as unknown as Record<string, unknown>).ROBOT_BOT_SECRET || '');
  if (!secret) return fail('Бот не настроен', 503);
  if (!(await botAuthorized(request.headers.get('authorization'), secret))) return fail('Нет доступа', 401);
  try {
    const raw = await request.text();
    if (raw.length > 2_000_000) return fail('Запрос слишком большой', 413);
    let input: Record<string, unknown>;
    try { input = raw.trim() ? JSON.parse(raw) : {}; } catch { return fail('Некорректный запрос', 400); }
    const action = forced ?? input.action;
    if (action === 'claim') {
      // необязательно: tractate и perek — брать задания только этого перека; leaseMinutes — срок аренды (до 60)
      const token = crypto.randomUUID();
      const tractate = typeof input.tractate === 'string' ? input.tractate : undefined, perek = Number.isInteger(input.perek) ? input.perek as number : undefined;
      const lease = Number.isInteger(input.leaseMinutes) ? Math.max(5, Math.min(60, input.leaseMinutes as number)) : 15;
      const task = await claimTask(env.DB, token, new Date(), lease * 60 * 1000, { tractate, perek });
      if (!task) return Response.json({ empty: true }, noStore);
      return Response.json({ id: task.id, token, tractate: task.tractate, page: task.page, refs: task.refs, attempt: task.attempts, leaseUntil: task.leaseUntil, task: task.taskText }, noStore);
    }
    if (action === 'submit') {
      // ответ принимается по ссылкам статей, токен не нужен (id и token необязательны); принятые статьи выходят из очереди
      const answer = typeof input.answer === 'string' ? input.answer : input.answer && typeof input.answer === 'object' ? JSON.stringify(input.answer) : '';
      if (!answer) return fail('Некорректный запрос', 400);
      const load = (tractate: string, page: string) => loadPageUnits(env.DB, tractate, page, assetFetcher(request));
      const tractate = typeof input.tractate === 'string' ? input.tractate : '';
      if (!tractate) return fail('Укажите трактат (tractate)', 400);
      return Response.json(await submitAnswers(env.DB, load, tractate, answer), noStore);
    }
    if (action === 'log') {
      // запись в журнал экрана /robot от локального бота
      const message = typeof input.message === 'string' ? input.message.trim() : '';
      if (!message) return fail('Пустая запись', 400);
      const level = input.level === 'error' || input.level === 'ok' ? input.level : 'info';
      await logEvent(env.DB, level, message, { tractate: typeof input.tractate === 'string' ? input.tractate : null, perek: Number.isInteger(input.perek) ? input.perek as number : null });
      return Response.json({ ok: true }, noStore);
    }
    return fail('Неизвестное действие', 400);
  } catch (error) { console.error('Robot bot request failed', error instanceof Error ? error.message : 'unknown'); return fail('Не удалось выполнить запрос', 503); }
}
