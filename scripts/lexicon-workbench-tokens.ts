/**
 * Частоты слов по всему Талмуду для рабочего места словаря (/slovar).
 *
 *   node --experimental-strip-types scripts/lexicon-workbench-tokens.ts
 *
 * Пишет public/lexicon-ws/tokens.json: {tractates, total, tokens:[[слово, всего, "масехта:сколько,…"]]},
 * слова от частых к редким. Слово очищается так же, как в scripts/lexicon-stats.ts (остаются буквы и знаки сокращения).
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../public", import.meta.url).pathname;
const clean = (word: string) => word.replace(/[^א-ת"׳'״]/g, "");
const tractates = readdirSync(join(root, "text")).filter((d) => !d.includes(".")).sort();
const counts = new Map<string, { n: number; per: Map<number, number> }>();
let total = 0;
tractates.forEach((tractate, index) => {
  for (const file of readdirSync(join(root, "text", tractate)).filter((f) => f.endsWith(".json"))) {
    const data = JSON.parse(readFileSync(join(root, "text", tractate, file), "utf8")) as { segs?: string[] };
    for (const segment of data.segs ?? []) for (const raw of String(segment).split(/\s+/)) {
      const word = clean(raw);
      if (!word) continue;
      total++;
      const entry = counts.get(word) ?? { n: 0, per: new Map() };
      entry.n++; entry.per.set(index, (entry.per.get(index) ?? 0) + 1);
      counts.set(word, entry);
    }
  }
});
const tokens = [...counts].sort((a, b) => b[1].n - a[1].n || (a[0] < b[0] ? -1 : 1)).map(([word, c]) => [word, c.n, [...c.per].map(([i, n]) => `${i}:${n}`).join(",")]);
mkdirSync(join(root, "lexicon-ws"), { recursive: true });
writeFileSync(join(root, "lexicon-ws", "tokens.json"), JSON.stringify({ v: 1, tractates, total, tokens }));
console.log(`слов ${total}, разных написаний ${tokens.length}, масехт ${tractates.length}`);
