import data from './data/perakim.json';
import { TRACTATES } from './talmudCatalog.ts';
import { pagesFor } from './translationMapModel.ts';
import type { Perek } from './robotPlan.ts';
export const perakimIndex = data as unknown as { fetchedAt: string; tractates: Record<string, Perek[]> };
export const perakimOf = (tractate: string): Perek[] => perakimIndex.tractates[tractate] ?? [];
export function perekOf(tractate: string, n: unknown): { perek: Perek; pages: string[] } {
  const t = TRACTATES.find((item) => item.sefaria === tractate), perek = perakimOf(tractate).find((item) => item.n === n);
  if (!t || !perek) throw new Error('Неизвестный трактат или перек');
  return { perek, pages: pagesFor(t) };
}
