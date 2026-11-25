/**
 * Поиск по словарю: слово находится и с огласовками, и без них, с любыми кавычками знака сокращения.
 * «מְעִידוֹ» находит «מעידו», «ל״א» находит «ל"א», а «מעידו» находит статью, где в тексте стоит «מְעִידוֹ».
 */
import { letters } from "./vocalized.ts";

/** Приведение к виду для сравнения: без огласовок и знаков кантилляции, одинаковые кавычки, строчные буквы. */
export function normalizeForSearch(text: string): string {
  return text.replace(/[֑-ׇ]/g, "").replace(/[״“”„]/g, '"').replace(/[׳‘’′]/g, "'").toLowerCase();
}

/** Всё, что нужно для проверки статьи: общий текст и еврейские слова (основа, формы) голыми буквами. */
export type SearchFields = { text: string; hebrew: string[] };
export function searchFields(text: string, hebrewForms: string[]): SearchFields {
  return { text: normalizeForSearch(text), hebrew: hebrewForms.map(letters).filter(Boolean) };
}

/** Подходит ли статья запросу: подстрока в тексте или слово, начинающееся с букв запроса (короткие слова — только целиком). */
export function matchesQuery(fields: SearchFields, query: string): boolean {
  const needle = normalizeForSearch(query.trim());
  if (!needle) return true;
  if (fields.text.includes(needle)) return true;
  const bare = letters(query);
  if (!bare) return false;
  return fields.hebrew.some((word) => (bare.length >= 3 ? word.startsWith(bare) : word === bare));
}
