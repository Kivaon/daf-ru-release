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
