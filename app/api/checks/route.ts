import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
import { peekCanEdit } from '../../roles';
import { BatchError } from '../../../db/batchStore';
import { applyIssue, checkList, getCheck, resolveIssue } from '../../../db/checkStore';
import { TRACTATES } from '../../talmudCatalog';

// Замечания проверки качества перевода: читают и решают по ним редакторы и админ. Отправка на проверку — только в /api/robot (админ).
const noStore = { headers: { 'cache-control': 'no-store' } };
async function editor() { const user = await getChatGPTUser(); if (!user) throw new BatchError('Требуется вход', 401); if (!(await peekCanEdit(user))) throw new BatchError('Замечания проверки доступны редакторам', 403); return user; }
const failure = (error: unknown) => { console.error('Checks request failed', error instanceof Error ? error.message : 'unknown'); return Response.json({ error: error instanceof Error ? error.message : 'Не удалось выполнить запрос' }, { status: error instanceof BatchError ? error.status : 500 }); };
const known = (tractate: string) => { if (!TRACTATES.some((item) => item.sefaria === tractate)) throw new BatchError('Неизвестный трактат'); return tractate; };
const REF = /^\d+[ab]:\d+$/;

export async function GET(request: Request) {
  try {
    await editor();
    const url = new URL(request.url), tractate = known(url.searchParams.get('tractate') || '');
    // без таблиц проверок (миграция не применена) режим выключен: пустой ответ, а не ошибка
    if (url.searchParams.has('list')) return Response.json({ items: await checkList(env.DB, tractate).catch(() => []) }, noStore);
    const ref = url.searchParams.get('ref') || '';
    if (!REF.test(ref)) throw new BatchError('Некорректная реплика');
    const info = await getCheck(env.DB, tractate, ref).catch(() => null);
    return Response.json({ check: info && { firstRef: info.firstRef, refs: info.refs, status: info.status, severity: info.severity, issues: info.issues, model: info.model, error: info.error, response: info.response, stale: info.stale } }, noStore);
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    await editor();
    let input: Record<string, unknown>;
    try { input = JSON.parse(await request.text()); } catch { throw new BatchError('Некорректный запрос'); }
    const tractate = known(typeof input.tractate === 'string' ? input.tractate : ''), ref = typeof input.ref === 'string' ? input.ref : '', issueId = Number(input.issueId);
    if (!REF.test(ref) || !Number.isInteger(issueId)) throw new BatchError('Некорректный запрос');
    if (input.action === 'apply') {
      const result = await applyIssue(env.DB, tractate, ref, issueId);
      if (!result.ok) throw new BatchError(result.error, 409);
      return Response.json({ ok: true, check: result.info && { severity: result.info.severity, issues: result.info.issues, stale: result.info.stale } }, noStore);
    }
    if (input.action === 'resolve') {
      const state = input.state;
      if (state !== 'rejected' && state !== 'manual' && state !== 'open') throw new BatchError('Некорректное решение');
      const info = await resolveIssue(env.DB, tractate, ref, issueId, state);
      if (!info) throw new BatchError('Замечание не найдено', 404);
      return Response.json({ ok: true, check: { severity: info.severity, issues: info.issues, stale: info.stale } }, noStore);
    }
    throw new BatchError('Неизвестное действие');
  } catch (error) { return failure(error); }
}
