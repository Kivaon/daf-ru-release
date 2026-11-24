/**
 * Покрытие словарём по всем масехтам и по всему Талмуду, плюс общий список непокрытых слов.
 *
 *   node --experimental-strip-types scripts/lexicon-stats.ts [сколько_слов_в_общем_списке=3000]
 *
 * Пишет в analysis/lexicon/: COVERAGE.md (таблица), coverage-by-tractate.csv, uncovered-global.csv.
 * Считает два варианта: «опубликовано» (то, что видят читатели) и «со всеми черновиками» (после проверки и публикации).
 * Совпадение слова со статьёй считает та же функция lookupWord (с приставками), что и на сайте.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildIndex, lookupWord, type Lexicon } from "../app/lexicon.ts";

const root = new URL("../public", import.meta.url).pathname;
const out = new URL("../analysis/lexicon", import.meta.url).pathname;
const topArg = Number(process.argv[2]) || 3000;

// Черновики — файлы, которые seed кладёт со статусом draft (DRAFT_WORD_FILES в lexicon-seed.ts)
const seedSource = readFileSync(new URL("./lexicon-seed.ts", import.meta.url), "utf8");
const draftFiles = new Set([...(seedSource.match(/DRAFT_WORD_FILES = \[([^\]]*)\]/)?.[1] ?? "").matchAll(/lexicon\/([^"]+)"/g)].map((m) => m[1]));
const files = readdirSync(join(root, "lexicon")).filter((f) => /^(core|abbr)-|^test\.json$/.test(f));
const load = (list: string[]) => buildIndex({ v: 1, status: "", entries: list.flatMap((f) => JSON.parse(readFileSync(join(root, "lexicon", f), "utf8")).entries) } as unknown as Lexicon);
const published = load(files.filter((f) => !draftFiles.has(f)));
const withDrafts = load(files);
const clean = (word: string) => word.replace(/[^א-ת"׳'״]/g, "");

type Row = { tractate: string; total: number; pub: number; all: number };
const rows: Row[] = [];
const globalCount = new Map<string, { n: number; tractates: Map<string, number> }>();
const cache = new Map<string, [boolean, boolean]>();
const check = (word: string): [boolean, boolean] => {
  let hit = cache.get(word);
  if (!hit) { hit = [lookupWord(published, word).entries.length > 0, lookupWord(withDrafts, word).entries.length > 0]; cache.set(word, hit); }
  return hit;
};

for (const tractate of readdirSync(join(root, "text")).filter((d) => !d.includes("."))) {
  const row: Row = { tractate, total: 0, pub: 0, all: 0 };
  for (const file of readdirSync(join(root, "text", tractate)).filter((f) => f.endsWith(".json"))) {
    const data = JSON.parse(readFileSync(join(root, "text", tractate, file), "utf8")) as { segs?: string[] };
    for (const segment of data.segs ?? []) for (const raw of String(segment).split(/\s+/)) {
      const word = clean(raw);
      if (!word) continue;
      row.total++;
      const [p, a] = check(word);
      if (p) row.pub++;
      if (a) row.all++;
      else {
        const g = globalCount.get(word) ?? { n: 0, tractates: new Map() };
        g.n++; g.tractates.set(tractate, (g.tractates.get(tractate) ?? 0) + 1);
        globalCount.set(word, g);
      }
    }
  }
  rows.push(row);
}

const sum = rows.reduce((s, r) => ({ total: s.total + r.total, pub: s.pub + r.pub, all: s.all + r.all }), { total: 0, pub: 0, all: 0 });
const pct = (n: number, t: number) => (100 * n / t).toFixed(1);
rows.sort((a, b) => a.all / a.total - b.all / b.total);

// Общий список непокрытых слов: сколько прибавит каждое слово ко всему Талмуду
const sorted = [...globalCount].sort((a, b) => b[1].n - a[1].n);
const grandGain = (k: number) => sorted.slice(0, k).reduce((s, [, g]) => s + g.n, 0);
const steps = [100, 300, 1000, 3000];

const md: string[] = [];
md.push(`# Покрытие словарём: по масехтам и по всему Талмуду`, ``, `Считает \`scripts/lexicon-stats.ts\` (то же сопоставление с приставками, что на сайте). «Опубликовано» — что видят читатели; «с черновиками» — после проверки и публикации черновиков.`, ``);
md.push(`**Весь Талмуд:** слов ${sum.total}; опубликовано ${pct(sum.pub, sum.total)}%; с черновиками ${pct(sum.all, sum.total)}%; не покрыто ${sum.total - sum.all} (${pct(sum.total - sum.all, sum.total)}%), разных написаний ${sorted.length}.`, ``);
md.push(`## Что даст общий пакет из самых частых непокрытых слов (по всему Талмуду)`, ``, `| слов в пакете | прибавка к покрытию Талмуда | итого |`, `|---|---|---|`);
for (const k of steps) md.push(`| ${k} | +${pct(grandGain(k), sum.total)}% | ${pct(sum.all + grandGain(k), sum.total)}% |`);
md.push(``, `## По масехтам (от наименее покрытых)`, ``, `| масехта | слов | опубликовано % | с черновиками % | не покрыто слов |`, `|---|---|---|---|---|`);
for (const r of rows) md.push(`| ${r.tractate} | ${r.total} | ${pct(r.pub, r.total)} | ${pct(r.all, r.total)} | ${r.total - r.all} |`);
writeFileSync(join(out, "COVERAGE.md"), md.join("\n") + "\n");
writeFileSync(join(out, "coverage-by-tractate.csv"), ["масехта,слов,опубликовано_%,с_черновиками_%,не_покрыто", ...rows.map((r) => `${r.tractate},${r.total},${pct(r.pub, r.total)},${pct(r.all, r.total)},${r.total - r.all}`)].join("\n") + "\n");
let cum = 0;
writeFileSync(join(out, "uncovered-global.csv"), ["ранг,слово,встреч,накопл_прибавка_%,масехт,где_чаще_всего", ...sorted.slice(0, topArg).map(([w, g], i) => { cum += g.n; const top = [...g.tractates].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, n]) => `${t} ${n}`).join("; "); return `${i + 1},${w},${g.n},${(100 * cum / sum.total).toFixed(2)},${g.tractates.size},${top}`; })].join("\n") + "\n");
console.log(md.slice(0, 9).join("\n"));
