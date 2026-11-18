// Словарь целиком одним запросом из базы (/api/lexicon). Нет ответа — вызывающий берёт статические файлы как раньше.
import { isFormulaFile, type Formula } from "./formulas";
import { isLexicon, type Lexicon } from "./lexicon";

export type LexiconBundle = { lexicon: Lexicon; formulas: Formula[] };
const cache = new Map<boolean, Promise<LexiconBundle | null>>();

/** Забыть загруженное (после правки словаря админом). */
export function resetLexiconCache() { cache.clear(); }

export function loadLexiconBundle(drafts: boolean): Promise<LexiconBundle | null> {
  const cached = cache.get(drafts);
  if (cached) return cached;
  const request = fetch(`/api/lexicon${drafts ? "?drafts=1" : ""}`)
    .then((response) => (response.ok ? (response.json() as Promise<{ words?: unknown[]; terms?: unknown[] } | null>) : null))
    .then((data) => {
      if (!data || !Array.isArray(data.words) || !Array.isArray(data.terms)) return null;
      const lexicon = { v: 1, status: "словарь из базы", entries: data.words };
      // «черновик» у термина определяется статусом в базе, а не старым полем review
      const terms = (data.terms as { draft?: boolean; review?: string }[]).map((term) => ({ ...term, review: term.draft ? "черновик" : term.review && !/^чернов/i.test(term.review) ? term.review : "проверено" }));
      if (!isLexicon(lexicon) || !isFormulaFile({ v: 1, entries: terms })) return null;
      return { lexicon, formulas: terms as unknown as Formula[] };
    })
    .catch(() => null);
  cache.set(drafts, request);
  // неудачу не запоминаем: следующий вызов попробует снова
  void request.then((bundle) => { if (!bundle) cache.delete(drafts); });
  return request;
}
