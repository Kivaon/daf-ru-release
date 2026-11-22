// Переки и порции для заданий Робота: чистые функции без базы и сети.
import { refOrder } from "./batchSources.ts";
import type { Unit } from "./batchModel.ts";

export type Perek = { n: number; he: string; en: string; start: string; end: string };
export type PackLimits = { maxArticles: number; maxChars: number };
export const DEFAULT_LIMITS: PackLimits = { maxArticles: 3, maxChars: 6000 };

export const pageOfRef = (ref: string) => ref.split(":")[0];
/** Ref (например «7b:14») лежит внутри перека. */
export const inPerek = (perek: Perek, ref: string) => refOrder(ref, perek.start) >= 0 && refOrder(ref, perek.end) <= 0;
/** Стороны листа, которые перек задевает (границы перека могут проходить внутри стороны). */
export function perekPages(perek: Perek, allPages: string[]): string[] {
  const first = allPages.indexOf(pageOfRef(perek.start)), last = allPages.indexOf(pageOfRef(perek.end));
  return first < 0 || last < first ? [] : allPages.slice(first, last + 1);
}
/** Размер источников статьи в буквах: оригинал Гемары и всех Раши/Тосафот. */
export const unitChars = (unit: Unit) => unit.parts.reduce((sum, part) => sum + part.original.length + [...part.rashi, ...part.tosafot].reduce((s, c) => s + c.original.length, 0), 0);

/** Делит статьи (по порядку) на порции: не больше maxArticles и, пока это возможно, не больше maxChars. Слишком большая статья идёт одна. */
export function packUnits(units: Unit[], limits: PackLimits = DEFAULT_LIMITS): Unit[][] {
  const packs: Unit[][] = [];
  let current: Unit[] = [], size = 0;
  for (const unit of units) {
    const chars = unitChars(unit);
    if (current.length && (current.length >= limits.maxArticles || size + chars > limits.maxChars)) { packs.push(current); current = []; size = 0; }
    current.push(unit); size += chars;
  }
  if (current.length) packs.push(current);
  return packs;
}

/** Группы сцепленных реплик: фраза, перешедшая с листа на лист, — одна статья из нескольких реплик (по порядку). */
export function linkGroups(units: Unit[]): string[][] {
  const seen = new Set<string>(), groups: string[][] = [];
  for (const unit of units) {
    if (unit.parts.length < 2) continue;
    const refs = unit.parts.map((part) => part.ref), key = refs.join("+");
    if (!seen.has(key)) { seen.add(key); groups.push(refs); }
  }
  return groups;
}

/** Группы сцепленных реплик по сохранённым статьям (одинаковый unit_ref), по порядку; повторы не нужны. */
export function savedLinkGroups(rows: { unit_ref: string | null; ref: string }[]): string[][] {
  const byUnit = new Map<string, string[]>();
  for (const row of rows) if (row.unit_ref) byUnit.set(row.unit_ref, [...(byUnit.get(row.unit_ref) ?? []), row.ref]);
  return [...byUnit.values()].filter((refs) => refs.length > 1).map((refs) => [...refs].sort(refOrder));
}
/** Объединение групп без повторов (ключ — реплики по порядку). */
export function mergeLinkGroups(...lists: string[][][]): string[][] {
  const seen = new Set<string>(), out: string[][] = [];
  for (const group of lists.flat()) { const key = group.join("+"); if (!seen.has(key)) { seen.add(key); out.push(group); } }
  return out;
}
