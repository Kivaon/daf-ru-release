import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
import { peekIsAdmin } from '../../roles';
import { BatchError } from '../../../db/batchStore';
import { approveDraft, draftUnitRefs, listDrafts, rejectDraft, saveRobotDraft, takenRefs } from '../../../db/robotStore';
import { pageIdentity } from '../../batchSources';
import type { AssetFetcher } from '../../batchSources';
import { loadPageUnits } from '../../pageUnits';
import { readRobotResponse, robotTask } from '../../robotModel';
import { parseModelResponse } from '../../parseModelResponse';
import type { Unit } from '../../batchModel';

// Задания для ChatGPT и черновики РОБОТА — только админу.
const assetFetcher = (request: Request): AssetFetcher => { const binding = (env as unknown as { ASSETS?: { fetch: (request: Request) => Promise<Response> } }).ASSETS; return (path) => binding ? binding.fetch(new Request(new URL(path, request.url))) : fetch(new URL(path, request.url)); };
async function admin() { const user = await getChatGPTUser(); if (!user) throw new BatchError('Требуется вход', 401); if (!(await peekIsAdmin(user))) throw new BatchError('Раздел доступен только администратору', 403); return user; }
const failure = (error: unknown) => { console.error('Robot request failed', error instanceof Error ? error.message : 'unknown'); return Response.json({ error: error instanceof Error ? error.message : 'Не удалось выполнить запрос' }, { status: error instanceof BatchError ? error.status : 503, headers: { 'cache-control': 'no-store' } }); };
const noStore = { headers: { 'cache-control': 'no-store' } };

/** Статьи стороны листа, которых ещё нет ни в опубликованных, ни в черновиках. */
async function pendingUnits(request: Request, tractate: string, page: string): Promise<{ all: Unit[]; pending: Unit[] }> {
  const all = await loadPageUnits(env.DB, tractate, page, assetFetcher(request));
  const taken = await takenRefs(env.DB, tractate, all.flatMap((unit) => unit.parts.map((part) => part.ref)));
  return { all, pending: all.filter((unit) => !unit.parts.some((part) => taken.has(part.ref))) };
}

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
    const page = typeof input.page === 'string' ? input.page : '';
    pageIdentity(tractate, page);
    const { all, pending } = await pendingUnits(request, tractate, page);
    if (action === 'task') {
      const per = Math.max(1, Math.min(6, Number.isInteger(input.per) ? input.per as number : 2));
      const chosen = pending.slice(0, per);
      return Response.json({ task: chosen.length ? robotTask(tractate, chosen) : '', refs: chosen.map((unit) => unit.parts[0].ref), pending: pending.length, total: all.length }, noStore);
    }
    if (action === 'upload') {
      if (typeof input.raw !== 'string' || !input.raw.trim()) throw new BatchError('Вставьте ответ ChatGPT');
      let parsed: unknown;
      try { parsed = parseModelResponse(input.raw); } catch (error) { throw new BatchError(error instanceof Error ? `Ответ не разобран: ${error.message}` : 'Ответ не разобран'); }
      // проверяются все ещё не занятые статьи стороны: можно закачать любое подмножество
      const results = readRobotResponse(pending, parsed).filter((result) => result.ok || result.error !== 'Статьи нет в ответе');
      const saved = [];
      for (const result of results) {
        if (!result.ok) { saved.push({ ref: result.ref, ok: false, error: result.error }); continue; }
        const unit = pending.find((candidate) => candidate.id === result.unitId)!;
        const done = await saveRobotDraft(env.DB, tractate, unit, result.draft);
        saved.push(done ? { ref: result.ref, ok: true } : { ref: result.ref, ok: false, error: 'Эта статья уже опубликована' });
      }
      const after = await pendingUnits(request, tractate, page);
      return Response.json({ results: saved, pending: after.pending.length, total: all.length }, noStore);
    }
    throw new BatchError('Неизвестное действие');
  } catch (error) { return failure(error); }
}
