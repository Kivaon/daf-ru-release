// Задания для ChatGPT и разбор его ответа: несколько статей в одном задании, каждая проверяется отдельно.
import { NAMING_RULES_TEXT } from "./namingRules.ts";
import { emptyDraft, importDraft, missingFields, readiness, type Draft, type Unit } from "./batchModel.ts";

/** Задание на несколько статей. Ответ — JSON-массив: по одному объекту на статью, в каждом ref первой части. */
export function robotTask(tractate: string, units: Unit[]): string {
  const articles = units.map((unit) => ({ ref: unit.parts[0].ref, sources: unit.parts, template: emptyDraft(unit) }));
  return `Подготовь учебные статьи DAF-RU на русском: ${units.length} шт. Оригиналы не изменяй и не дополняй. Точный близкий перевод; отдельное краткое объяснение. Для каждого Раши и Тосафот — свой перевод и объяснение. Составную реплику разбери целиком, сохрани перевод каждой части и комментарии обеих сторон под их refs. Заполни все поля шаблона каждой статьи. ${NAMING_RULES_TEXT} Верни только JSON-массив, без Markdown и без пояснений: по одному объекту на статью, в том же порядке; в каждом объекте поле ref равно ref первой части статьи; не добавляй original.\nТрактат: ${tractate}\nСтатьи:\n${JSON.stringify(articles)}\nСхема одной статьи (все refs точно из источников):\n{"ref":"…","title":"…","explanation":"…","parts":[{"ref":"…","translation":"…"}],"pages":[{"ref":"…","rashi":[{"ref":"…","translation":"…","explanation":"…"}],"tosafot":[]}]}`;
}

export type RobotResult =
  | { ok: true; unitId: string; ref: string; draft: Draft }
  | { ok: false; unitId: string; ref: string; error: string };

/** Каждая статья ответа проверяется отдельно: одна неудачная не отбрасывает остальные. */
export function readRobotResponse(units: Unit[], raw: unknown): RobotResult[] {
  const items = Array.isArray(raw) ? raw : raw && typeof raw === "object" && Array.isArray((raw as { articles?: unknown }).articles) ? (raw as { articles: unknown[] }).articles : null;
  if (!items) throw new Error("Ожидается JSON-массив статей");
  const results: RobotResult[] = [], seen = new Set<string>();
  for (const item of items) {
    const ref = item && typeof item === "object" && typeof (item as { ref?: unknown }).ref === "string" ? (item as { ref: string }).ref : "";
    const unit = units.find((candidate) => candidate.parts.some((part) => part.ref === ref));
    if (!unit) { results.push({ ok: false, unitId: "", ref, error: ref ? `Статья ${ref} не входит в это задание` : "У статьи нет ref" }); continue; }
    if (seen.has(unit.id)) { results.push({ ok: false, unitId: unit.id, ref, error: "Статья повторяется в ответе" }); continue; }
    seen.add(unit.id);
    try {
      const draft = importDraft(unit, item, emptyDraft(unit));
      if (!readiness(draft).complete) results.push({ ok: false, unitId: unit.id, ref, error: `Не заполнено: ${missingFields(draft).join(", ")}` });
      else results.push({ ok: true, unitId: unit.id, ref, draft });
    } catch (error) {
      results.push({ ok: false, unitId: unit.id, ref, error: error instanceof Error ? error.message : "Неверный формат статьи" });
    }
  }
  for (const unit of units) if (!seen.has(unit.id)) results.push({ ok: false, unitId: unit.id, ref: unit.parts[0].ref, error: "Статьи нет в ответе" });
  return results;
}

export type TaskArticle = { ref: string; sources: { ref: string }[]; template: Record<string, unknown> };
/** Статьи задания, прочитанные из его текста: ref первой части, источники и пустой шаблон ответа. */
export function taskArticles(taskText: string): TaskArticle[] | null {
  const start = taskText.indexOf("Статьи:\n"), end = taskText.indexOf("\nСхема одной статьи");
  if (start < 0 || end < start) return null;
  try { return JSON.parse(taskText.slice(start + "Статьи:\n".length, end)) as TaskArticle[]; } catch { return null; }
}

/** Части каждой статьи задания (ref первой части → refs всех частей), прочитанные из текста задания. Нужны карте: у составной статьи в очереди значится только первая часть. */
export function taskPartRefs(taskText: string): Record<string, string[]> | null {
  const articles = taskArticles(taskText);
  return articles ? Object.fromEntries(articles.map((article) => [article.ref, article.sources.map((part) => part.ref)])) : null;
}
