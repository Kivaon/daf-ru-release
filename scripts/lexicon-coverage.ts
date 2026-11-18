/**
 * Какую долю слов текста закрывают словарные файлы (public/lexicon): по top-forms.csv (первые 10 000 написаний).
 *   node --experimental-strip-types scripts/lexicon-coverage.ts [файл.json ...]
 */
import { readFileSync } from "node:fs";
import { buildIndex, lookupWord, mergeLexicons, type Lexicon } from "../app/lexicon.ts";

const files = process.argv.slice(2).length ? process.argv.slice(2) : ["public/lexicon/core-001.json", "public/lexicon/core-002.json", "public/lexicon/core-003.json", "public/lexicon/core-004.json", "public/lexicon/core-005.json", "public/lexicon/core-006.json", "public/lexicon/core-007.json", "public/lexicon/core-008.json", "public/lexicon/core-009.json", "public/lexicon/test.json"];
const lexicon = mergeLexicons(files.map((file) => JSON.parse(readFileSync(file, "utf8")) as Lexicon));
const index = buildIndex(lexicon);
const rows = readFileSync("analysis/frequency/top-forms.csv", "utf8").split("\n").slice(1).filter(Boolean);
const summary = JSON.parse(readFileSync("analysis/frequency/summary.json", "utf8")) as { words?: number; total_words?: number };
const total = summary.words ?? summary.total_words ?? 1855492;
let covered = 0, exact = 0, viaPrefix = 0, checked = 0;
for (const line of rows) {
  const cells = line.split(",");
  const word = cells[1], count = Number(cells[3]);
  if (!word || !Number.isFinite(count)) continue;
  checked += count;
  const hit = lookupWord(index, word);
  if (hit.entries.length) { covered += count; if (hit.via) viaPrefix += count; else exact += count; }
}
const pct = (value: number) => (100 * value / total).toFixed(1) + "%";
console.log(`статей: ${lexicon.entries.length}; слов текста (всего): ${total}`);
console.log(`покрыто: ${pct(covered)} (точная форма ${pct(exact)}, с приставкой ${pct(viaPrefix)}); просмотрено в top-forms: ${pct(checked)}`);
