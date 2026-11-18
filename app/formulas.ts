/**
 * Статьи-формулы («מאי טעמא», «אי הכי»…): устойчивые сочетания, у которых своё значение в рассуждении.
 * Файлы public/lexicon/formulas-*.json. Формула находится по клику на слово: в строке, где стоит слово,
 * ищутся формы формул, и берутся те, в которые кликнутое слово входит.
 */
import { letters } from "./vocalized.ts";

export type FormulaExample = { at: string; he: string; ru: string };
export type Formula = {
  id: string;
  phrase: string;
  forms: string[];
  group: string;
  short: string;
  meaning: string;
  role: string;
  scheme: string;
  examples: FormulaExample[];
  contrast: string;
  see: string[];
  review: string;
  sources: string[];
};
export type FormulaFile = { v: 1; status: string; entries: Formula[] };

export const FORMULA_FILES = ["/lexicon/formulas-pilot.json", "/lexicon/formulas-002.json", "/lexicon/formulas-003.json", "/lexicon/formulas-004.json", "/lexicon/formulas-005.json", "/lexicon/formulas-006.json", "/lexicon/formulas-007.json", "/lexicon/formulas-008.json", "/lexicon/formulas-009.json", "/lexicon/formulas-010.json", "/lexicon/formulas-011.json", "/lexicon/formulas-012.json", "/lexicon/formulas-013.json"];

export function isFormulaFile(value: unknown): value is FormulaFile {
  if (!value || typeof value !== "object") return false;
  const file = value as { v?: unknown; entries?: unknown };
  return file.v === 1 && Array.isArray(file.entries) && file.entries.every((entry) => {
    const item = entry as Partial<Formula> | null;
    return !!item && typeof item.id === "string" && typeof item.phrase === "string" && Array.isArray(item.forms) && typeof item.meaning === "string";
  });
}

export function mergeFormulas(files: FormulaFile[]): Formula[] {
  const seen = new Set<string>();
  const out: Formula[] = [];
  for (const file of files) for (const entry of file.entries) if (!seen.has(entry.id)) { seen.add(entry.id); out.push(entry); }
  return out;
}

/** Слова строки без огласовок и знаков препинания. */
export function lineTokens(text: string): string[] {
  return text.split(/[\s־]+/).map(letters).filter(Boolean);
}

/** Однобуквенные приставки, допустимые у первого слова формы («ואמר רב», «דאמר רב»). */
const FIRST_PREFIXES = ["ו", "ד", "ה", "ש", "ל", "ב", "כ", "מ", "וד", "וש"];

function sameToken(token: string, form: string, first: boolean): boolean {
  if (token === form) return true;
  if (!first) return false;
  return FIRST_PREFIXES.some((prefix) => token === prefix + form);
}

export type FormulaMatch = { formula: Formula; form: string; start: number; length: number };

/**
 * Формулы строки, в чьи слова входит кликнутое слово. Самая длинная форма идёт первой;
 * при равенстве — по порядку в файле.
 */
export function formulasAround(line: string, clicked: string, formulas: Formula[]): FormulaMatch[] {
  const tokens = lineTokens(line);
  const target = letters(clicked);
  if (!target || tokens.length === 0) return [];
  const found: FormulaMatch[] = [];
  const seen = new Set<string>();
  for (const formula of formulas) {
    for (const form of formula.forms) {
      const parts = form.split(/\s+/).map(letters).filter(Boolean);
      if (parts.length === 0) continue;
      for (let start = 0; start + parts.length <= tokens.length; start++) {
        if (!parts.every((part, offset) => sameToken(tokens[start + offset], part, offset === 0))) continue;
        const covers = tokens.slice(start, start + parts.length).some((token) => token === target || FIRST_PREFIXES.some((prefix) => prefix + target === token || token === prefix + target));
        if (!covers || seen.has(formula.id)) continue;
        seen.add(formula.id);
        found.push({ formula, form, start, length: parts.length });
      }
    }
  }
  return found.sort((a, b) => b.length - a.length);
}

/**
 * Статус проверки: на рабочем сайте показываются только проверенные статьи, черновики — на тестовом
 * (localhost, адрес с ?terms=draft или флаг daf-draft-terms в браузере).
 */
export function isDraftReview(review: string | undefined): boolean {
  const value = (review ?? "").trim().toLowerCase();
  return value === "" || value.startsWith("чернов");
}

export function draftTermsVisible(host?: { hostname: string; search: string; storage?: { getItem(key: string): string | null } }): boolean {
  const place = host ?? (typeof window !== "undefined" ? { hostname: window.location.hostname, search: window.location.search, storage: safeStorage() } : null);
  if (!place) return false;
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(place.hostname) || place.hostname.endsWith(".localhost")) return true;
  if (/[?&]terms=draft(&|$)/.test(place.search)) return true;
  try { return place.storage?.getItem("daf-draft-terms") === "1"; } catch { return false; }
}

function safeStorage(): { getItem(key: string): string | null } | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

export function publishedFormulas(formulas: Formula[], showDraft: boolean): Formula[] {
  return showDraft ? formulas : formulas.filter((formula) => !isDraftReview(formula.review));
}

/**
 * Границы самой длинной формулы вокруг слова №index в списке слов (например, слов блока на листе PDF).
 * Возвращает номера слов [start, end] включительно; слова без букв не считаются.
 */
export function formulaSpanAt(words: string[], index: number, formulas: Formula[]): { start: number; end: number; formula: Formula } | null {
  const positions: number[] = [];
  const tokens: string[] = [];
  words.forEach((word, wordIndex) => { const token = letters(word); if (token) { positions.push(wordIndex); tokens.push(token); } });
  const clicked = positions.indexOf(index);
  if (clicked < 0) return null;
  let best: { start: number; end: number; formula: Formula } | null = null;
  for (const formula of formulas) {
    for (const form of formula.forms) {
      const parts = form.split(/\s+/).map(letters).filter(Boolean);
      if (parts.length === 0) continue;
      for (let start = Math.max(0, clicked - parts.length + 1); start <= clicked && start + parts.length <= tokens.length; start++) {
        if (!parts.every((part, offset) => sameToken(tokens[start + offset], part, offset === 0))) continue;
        if (!best || parts.length > best.end - best.start + 1) best = { start: positions[start], end: positions[start + parts.length - 1], formula };
      }
    }
  }
  return best;
}
