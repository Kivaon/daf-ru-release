// Подготовка заданий по переку и приём ответа бота. Источники статей подаются снаружи (load), чтобы логику можно было проверять без сети.
import { createTask, createTaskId, detachFromQueued, finishTask, queuedRefs, settleRefs, taskById, tasksForRefs, type TaskRow } from "../db/robotTaskStore.ts";
import { saveRobotDraft, takenRefs } from "../db/robotStore.ts";
import { DEFAULT_LIMITS, inPerek, packUnits, pageOfRef, perekPages, type PackLimits, type Perek } from "./robotPlan.ts";
import { readRobotResponse, robotTask } from "./robotModel.ts";
import { parseModelResponse } from "./parseModelResponse.ts";
import type { Unit } from "./batchModel.ts";

export type LoadUnits = (tractate: string, page: string) => Promise<Unit[]>;
export const MAX_PAGES_PER_CALL = 6;

/** Статьи стороны, которые начинаются на ней и в переке, ещё не заняты (опубликованы, черновик, очередь). */
async function freeUnits(db: D1Database, load: LoadUnits, tractate: string, perek: Perek, page: string): Promise<{ free: Unit[]; total: number }> {
  const own = (await load(tractate, page)).filter((unit) => pageOfRef(unit.parts[0].ref) === page && inPerek(perek, unit.parts[0].ref));
  const taken = await takenRefs(db, tractate, own.flatMap((unit) => unit.parts.map((part) => part.ref)));
  const queued = await queuedRefs(db, tractate, own.map((unit) => unit.parts[0].ref));
  return { free: own.filter((unit) => !unit.parts.some((part) => taken.has(part.ref)) && !queued.has(unit.parts[0].ref)), total: own.length };
}

export type PlanResult = { tasks: number; articles: number; skipped: number; total: number; next: number | null };
/** Кладёт в очередь задания для сторон перека, начиная с индекса `from`; не больше MAX_PAGES_PER_CALL сторон за вызов. next — индекс для продолжения. */
export async function planPerek(db: D1Database, load: LoadUnits, tractate: string, perek: Perek, allPages: string[], from = 0, limits: PackLimits = DEFAULT_LIMITS): Promise<PlanResult> {
  const pages = perekPages(perek, allPages), end = Math.min(pages.length, from + MAX_PAGES_PER_CALL);
  const result: PlanResult = { tasks: 0, articles: 0, skipped: 0, total: 0, next: end < pages.length ? end : null };
  for (const page of pages.slice(from, end)) {
    const { free, total } = await freeUnits(db, load, tractate, perek, page);
    result.total += total; result.skipped += total - free.length;
    for (const pack of packUnits(free, limits)) {
      const created = await createTask(db, { tractate, perek: perek.n, page, refs: pack.map((unit) => unit.parts[0].ref), taskText: robotTask(tractate, pack) });
      if (created) { result.tasks++; result.articles += pack.length; } else result.skipped += pack.length;
    }
  }
  return result;
}

export type SubmitResult = { status: TaskRow['status']; results: { ref: string; ok: boolean; error?: string }[] };
/** Принимает ответ бота: годные статьи сохраняются черновиками РОБОТА, остаток возвращается в очередь с новым текстом задания. */
export async function submitTask(db: D1Database, load: LoadUnits, task: TaskRow, raw: string): Promise<SubmitResult> {
  const wanted = new Set(task.refs);
  const loaded = (await load(task.tractate, task.page)).filter((unit) => wanted.has(unit.parts[0].ref));
  const taken = await takenRefs(db, task.tractate, loaded.flatMap((unit) => unit.parts.map((part) => part.ref)));
  // уже опубликованное или оказавшееся черновиком пока задание ждало — не трогаем и не просим повторно
  const units = loaded.filter((unit) => !unit.parts.some((part) => taken.has(part.ref)));
  const results: SubmitResult['results'] = [];
  let remaining = units;
  try {
    const parsed = parseModelResponse(raw);
    const checked = readRobotResponse(units, parsed);
    const saved = new Set<string>();
    for (const item of checked) {
      if (!item.ok) { results.push({ ref: item.ref, ok: false, error: item.error }); continue; }
      const unit = units.find((candidate) => candidate.id === item.unitId)!;
      if (await saveRobotDraft(db, task.tractate, unit, item.draft)) { saved.add(unit.id); results.push({ ref: item.ref, ok: true }); }
      else results.push({ ref: item.ref, ok: false, error: 'Эта статья уже опубликована' });
    }
    remaining = units.filter((unit) => !saved.has(unit.id));
  } catch (error) {
    results.push({ ref: '', ok: false, error: error instanceof Error ? `Ответ не разобран: ${error.message}` : 'Ответ не разобран' });
  }
  const errors = results.filter((item) => !item.ok).map((item) => `${item.ref || 'ответ'}: ${item.error}`).join('; ');
  const status = await finishTask(db, task, { remaining: remaining.length ? { refs: remaining.map((unit) => unit.parts[0].ref), taskText: robotTask(task.tractate, remaining) } : null, error: errors.slice(0, 1000) });
  return { status, results };
}

/** Ручное задание: первые `count` свободных статей стороны (начиная с реплики fromRef, если задана) одним заданием (перек — по первой статье). Возвращает id или null, если свободных нет. */
export async function planPage(db: D1Database, load: LoadUnits, tractate: string, perakim: Perek[], page: string, count: number, fromRef?: string): Promise<number | null> {
  let own = (await load(tractate, page)).filter((unit) => pageOfRef(unit.parts[0].ref) === page);
  // начиная со статьи, в которую входит реплика fromRef (ранее идущие пропускаются)
  const start = fromRef ? own.findIndex((unit) => unit.parts.some((part) => part.ref === fromRef)) : -1;
  if (start > 0) own = own.slice(start);
  const taken = await takenRefs(db, tractate, own.flatMap((unit) => unit.parts.map((part) => part.ref)));
  const queued = await queuedRefs(db, tractate, own.map((unit) => unit.parts[0].ref));
  const chosen = own.filter((unit) => !unit.parts.some((part) => taken.has(part.ref)) && !queued.has(unit.parts[0].ref)).slice(0, count);
  if (!chosen.length) return null;
  const perek = perakim.find((item) => inPerek(item, chosen[0].parts[0].ref))?.n ?? 0;
  return createTaskId(db, { tractate, perek, page, refs: chosen.map((unit) => unit.parts[0].ref), taskText: robotTask(tractate, chosen) });
}

/** Подготовить задания для выбранных реплик (состояние «не подготовлено»): статьи, в которые они входят, по порциям. */
export async function planSelected(db: D1Database, load: LoadUnits, tractate: string, perakim: Perek[], refs: string[], limits: PackLimits = DEFAULT_LIMITS): Promise<{ tasks: number; articles: number; skipped: number }> {
  const result = { tasks: 0, articles: 0, skipped: 0 }, wanted = new Set(refs), seen = new Set<string>();
  const pages = [...new Set(refs.map(pageOfRef))];
  const chosen: Unit[] = [];
  for (const page of pages) for (const unit of await load(tractate, page)) {
    if (seen.has(unit.id) || !unit.parts.some((part) => wanted.has(part.ref))) continue;
    seen.add(unit.id); chosen.push(unit);
  }
  const taken = await takenRefs(db, tractate, chosen.flatMap((unit) => unit.parts.map((part) => part.ref)));
  const queued = await queuedRefs(db, tractate, chosen.map((unit) => unit.parts[0].ref));
  const free = chosen.filter((unit) => !unit.parts.some((part) => taken.has(part.ref)) && !queued.has(unit.parts[0].ref));
  result.skipped += chosen.length - free.length;
  const byPage = new Map<string, Unit[]>();
  for (const unit of free) { const page = pageOfRef(unit.parts[0].ref); byPage.set(page, [...(byPage.get(page) ?? []), unit]); }
  for (const [page, units] of byPage) for (const pack of packUnits(units, limits)) {
    const perek = perakim.find((item) => inPerek(item, pack[0].parts[0].ref))?.n ?? 0;
    if (await createTask(db, { tractate, perek, page, refs: pack.map((unit) => unit.parts[0].ref), taskText: robotTask(tractate, pack) })) { result.tasks++; result.articles += pack.length; } else result.skipped += pack.length;
  }
  return result;
}

export type AnswerResult = { results: { ref: string; ok: boolean; error?: string }[]; saved: number; closed: number; shrunk: number };
/** Приём ответа без задания: статьи находятся по ref в самом ответе. Опубликованное и уже существующие черновики не затираются (отклоните черновик, чтобы перевести заново). Принятые статьи убираются из очереди. */
export async function submitAnswers(db: D1Database, load: LoadUnits, tractate: string, raw: string): Promise<AnswerResult> {
  const out: AnswerResult = { results: [], saved: 0, closed: 0, shrunk: 0 };
  let parsed: unknown;
  try { parsed = parseModelResponse(raw); } catch (error) { out.results.push({ ref: '', ok: false, error: error instanceof Error ? `Ответ не разобран: ${error.message}` : 'Ответ не разобран' }); return out; }
  const items = Array.isArray(parsed) ? parsed : parsed && typeof parsed === 'object' && Array.isArray((parsed as { articles?: unknown }).articles) ? (parsed as { articles: unknown[] }).articles : null;
  if (!items) { out.results.push({ ref: '', ok: false, error: 'Ожидается JSON-массив статей' }); return out; }
  const refOf = (item: unknown) => item && typeof item === 'object' && typeof (item as { ref?: unknown }).ref === 'string' ? (item as { ref: string }).ref : '';
  const pages = [...new Set(items.map(refOf).filter((ref) => /^\d+[ab]:\d+$/.test(ref)).map(pageOfRef))];
  const units = new Map<string, Unit>();
  for (const page of pages) { try { for (const unit of await load(tractate, page)) units.set(unit.id, unit); } catch (error) { out.results.push({ ref: page, ok: false, error: error instanceof Error ? error.message : 'Лист не загружен' }); } }
  const all = [...units.values()], taken = await takenRefs(db, tractate, all.flatMap((unit) => unit.parts.map((part) => part.ref)));
  const free = all.filter((unit) => !unit.parts.some((part) => taken.has(part.ref)));
  const busy = new Set(all.filter((unit) => unit.parts.some((part) => taken.has(part.ref))).flatMap((unit) => unit.parts.map((part) => part.ref)));
  const savedFirst: string[] = [];
  for (const item of readRobotResponse(free, parsed).filter((result) => result.ok || result.error !== 'Статьи нет в ответе')) {
    if (!item.ok) {
      const already = busy.has(item.ref) || all.some((unit) => unit.parts.some((part) => part.ref === item.ref) && !free.includes(unit));
      out.results.push({ ref: item.ref, ok: false, error: already ? 'Статья уже есть (опубликована или в черновиках). Чтобы перевести заново, отклоните черновик.' : item.error });
      continue;
    }
    const unit = units.get(item.unitId)!;
    if (await saveRobotDraft(db, tractate, unit, item.draft)) { out.saved++; savedFirst.push(unit.parts[0].ref); out.results.push({ ref: item.ref, ok: true }); }
    else out.results.push({ ref: item.ref, ok: false, error: 'Эта статья уже опубликована' });
  }
  const settled = await settleRefs(db, tractate, savedFirst, async (task, remaining) => {
    const left = (await load(task.tractate, task.page)).filter((unit) => remaining.includes(unit.parts[0].ref));
    return robotTask(task.tractate, left);
  });
  return { ...out, ...settled };
}

export const MAX_COPY_ARTICLES = 12;
/** «Скопировать задание» по выделению: задание ровно из выбранных статей. Если такое задание уже есть в очереди — оно же; иначе статьи вынимаются из прежних ждущих заданий (те сокращаются) и собираются в новое. */
export async function taskForSelection(db: D1Database, load: LoadUnits, tractate: string, perakim: Perek[], refs: string[]): Promise<{ task: TaskRow | null; reason?: string; regrouped: boolean }> {
  const wanted = new Set(refs), seen = new Set<string>(), chosen: Unit[] = [];
  for (const page of [...new Set(refs.map(pageOfRef))]) for (const unit of await load(tractate, page)) {
    if (seen.has(unit.id) || !unit.parts.some((part) => wanted.has(part.ref))) continue;
    seen.add(unit.id); chosen.push(unit);
  }
  if (!chosen.length) return { task: null, reason: 'Не удалось найти статьи выбранных реплик.', regrouped: false };
  if (chosen.length > MAX_COPY_ARTICLES) return { task: null, reason: `Выбрано статей: ${chosen.length}. В одно задание можно не больше ${MAX_COPY_ARTICLES}.`, regrouped: false };
  const taken = await takenRefs(db, tractate, chosen.flatMap((unit) => unit.parts.map((part) => part.ref)));
  if (chosen.some((unit) => unit.parts.some((part) => taken.has(part.ref)))) return { task: null, reason: 'Среди выбранных есть уже сделанные статьи (черновики или опубликованные).', regrouped: false };
  const firstRefs = chosen.map((unit) => unit.parts[0].ref);
  const same = (await tasksForRefs(db, tractate, firstRefs, 'queued')).find((task) => task.refs.length === firstRefs.length && firstRefs.every((ref) => task.refs.includes(ref)));
  if (same) return { task: same, regrouped: false };
  const claimed = await tasksForRefs(db, tractate, firstRefs, 'claimed');
  if (claimed.length) return { task: null, reason: 'Часть выбранных статей сейчас у бота или GPT. Верните их в очередь и повторите.', regrouped: false };
  await detachFromQueued(db, tractate, firstRefs, async (task, remaining) => robotTask(task.tractate, (await load(task.tractate, task.page)).filter((unit) => remaining.includes(unit.parts[0].ref))));
  const perek = perakim.find((item) => inPerek(item, firstRefs[0]))?.n ?? 0;
  const id = await createTaskId(db, { tractate, perek, page: pageOfRef(firstRefs[0]), refs: firstRefs, taskText: robotTask(tractate, chosen) });
  const task = id === null ? null : await taskById(db, id);
  return { task, reason: task ? undefined : 'Не удалось собрать задание.', regrouped: true };
}
