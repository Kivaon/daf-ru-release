/**
 * Пакет слов для одной масехты: самые частые в ней слова, которых ещё нет в словаре (с учётом приставок).
 * Примеры берутся из той же масехты.
 *
 *   node --experimental-strip-types scripts/lexicon-pack-tractate.ts Bekhorot 100 analysis/lexicon/pack-bekhorot-001.json
 *
 * Слова, добавленные в словарь (в том числе черновики в core-*.json), в следующий пакет не попадают.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildIndex, lookupWord, type Lexicon } from "../app/lexicon.ts";

const [tractate, topArg, out] = process.argv.slice(2);
if (!tractate) { console.error("Укажите масехту: Bekhorot, Taanit…"); process.exit(1); }
const root = new URL("../public", import.meta.url).pathname;
const entries = readdirSync(join(root, "lexicon")).filter((f) => /^(core|abbr)-|^test\.json$/.test(f)).flatMap((f) => JSON.parse(readFileSync(join(root, "lexicon", f), "utf8")).entries);
const index = buildIndex({ v: 1, status: "", entries } as unknown as Lexicon);
const clean = (word: string) => word.replace(/[^א-ת"׳'״]/g, "");

const counts = new Map<string, number>(), examples = new Map<string, { at: string; text: string }[]>();
let total = 0, covered = 0;
for (const file of readdirSync(join(root, "text", tractate)).filter((f) => f.endsWith(".json")).sort()) {
  const data = JSON.parse(readFileSync(join(root, "text", tractate, file), "utf8")) as { segs?: string[] };
  (data.segs ?? []).forEach((segment, number) => {
    const words = String(segment).split(/\s+/);
    for (const raw of words) {
      const word = clean(raw);
      if (!word) continue;
      total++;
      if (lookupWord(index, word).entries.length) { covered++; continue; }
      counts.set(word, (counts.get(word) ?? 0) + 1);
      const list = examples.get(word) ?? [];
      if (list.length < 2 && words.length >= 4 && words.length <= 16) list.push({ at: `${tractate} ${file.replace(".json", "")}:${number + 1}`, text: String(segment) });
      examples.set(word, list);
    }
  });
}
const top = Number(topArg) || 100;
const sorted = [...counts].sort((a, b) => b[1] - a[1]).slice(0, top);
const gain = sorted.reduce((sum, [, n]) => sum + n, 0);
const pack = { tractate, coverageBefore: +(100 * covered / total).toFixed(1), gainIfAllAdded: +(100 * gain / total).toFixed(1), words: sorted.map(([form, count]) => ({ form, count, examples: examples.get(form) ?? [] })) };
if (out) writeFileSync(out, JSON.stringify(pack, null, 1));
console.log(`${tractate}: покрыто ${pack.coverageBefore}%, слов в пакете ${sorted.length}, прибавка +${pack.gainIfAllAdded}%`);
