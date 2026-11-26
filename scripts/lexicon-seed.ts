/**
 * Заготовка SQL для переноса словаря из файлов public/lexicon в таблицу lexicon_entries.
 * Повторный запуск безопасен: готовые строки не перезаписываются (ON CONFLICT DO NOTHING), правки в базе не теряются.
 *
 *   node --experimental-strip-types scripts/lexicon-seed.ts [папка-вывода]     (по умолчанию tmp/lexicon-seed)
 *
 * Слова и сокращения переносятся как опубликованные (так они показываются сейчас); термины с пометкой «черновик» — как черновики.
 * Дальше SQL-файлы применяются по порядку: локально — `npm run lexicon:seed:local`, на проде — только с подтверждения пользователя.
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDraftReview } from "../app/formulas.ts";
import { FORMULA_FILES } from "../app/formulas.ts";
import { LEXICON_FILES } from "../app/lexicon.ts";

type Kind = "word" | "abbr" | "term";
/** Пакеты слов, ещё не проверенные: переносятся как черновики (после проверки — уже в базе, файлы остаются источником и копией). */
const DRAFT_WORD_FILES = ["/lexicon/core-010.json", "/lexicon/core-011.json", "/lexicon/core-012.json", "/lexicon/core-013.json", "/lexicon/core-bekhorot-001.json", "/lexicon/core-bekhorot-002.json", "/lexicon/core-bekhorot-003.json", "/lexicon/core-taanit-001.json", "/lexicon/core-megillah-001.json", "/lexicon/core-avodah-zarah-001.json", "/lexicon/core-moed-katan-001.json", "/lexicon/core-shabbat-001.json", "/lexicon/core-berakhot-001.json", "/lexicon/core-chagigah-001.json", "/lexicon/core-sanhedrin-001.json", "/lexicon/core-rosh-hashanah-001.json", "/lexicon/core-yoma-001.json", "/lexicon/core-sukkah-001.json", "/lexicon/core-beitzah-001.json", "/lexicon/core-yevamot-001.json", "/lexicon/core-global-001.json", "/lexicon/core-global-002.json", "/lexicon/core-global-003.json", "/lexicon/core-global-004.json", "/lexicon/core-global-005.json", "/lexicon/core-global-006.json", "/lexicon/core-global-007.json", "/lexicon/core-global-008.json", "/lexicon/core-global-009.json", "/lexicon/core-global-010.json", "/lexicon/core-global-011.json", "/lexicon/core-global-012.json", "/lexicon/core-global-013.json", "/lexicon/core-global-014.json", "/lexicon/core-global-015.json", "/lexicon/core-global-016.json", "/lexicon/core-global-017.json", "/lexicon/core-global-018.json", "/lexicon/core-global-019.json", "/lexicon/core-global-020.json", "/lexicon/core-global-021.json", "/lexicon/core-global-022.json", "/lexicon/core-global-023.json", "/lexicon/core-global-024.json", "/lexicon/core-global-025.json", "/lexicon/core-global-026.json", "/lexicon/core-global-027.json", "/lexicon/core-global-028.json", "/lexicon/core-global-029.json", "/lexicon/core-global-030.json", "/lexicon/core-global-031.json", "/lexicon/core-global-032.json", "/lexicon/core-global-033.json", "/lexicon/core-global-034.json", "/lexicon/core-global-035.json", "/lexicon/core-global-036.json", "/lexicon/core-global-037.json", "/lexicon/core-global-038.json", "/lexicon/core-global-039.json", "/lexicon/core-global-040.json", "/lexicon/core-global-041.json", "/lexicon/core-global-042.json", "/lexicon/core-global-043.json", "/lexicon/core-global-044.json", "/lexicon/core-global-045.json", "/lexicon/core-global-046.json", "/lexicon/core-global-047.json", "/lexicon/core-taanit-002.json", "/lexicon/core-avodah-zarah-002.json", "/lexicon/abbr-draft-001.json"];
const quote = (value: string) => `'${value.replace(/'/g, "''")}'`;

export function seedStatements(): { statements: string[]; counts: Record<Kind, number> } {
  const root = new URL("../public", import.meta.url).pathname;
  const counts: Record<Kind, number> = { word: 0, abbr: 0, term: 0 };
  const seen = new Set<string>();
  const now = new Date().toISOString();
  const statements: string[] = [];
  const add = (kind: Kind, entry: { id: string; review?: string }, source: string, forced?: "draft") => {
    const key = `${kind}|${entry.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    counts[kind]++;
    const status = forced ?? (kind === "term" && isDraftReview(entry.review) ? "draft" : "published");
    statements.push(`INSERT INTO lexicon_entries (kind,id,payload_json,status,provider,author_user_id,source,created_at,updated_at) VALUES (${quote(kind)},${quote(entry.id)},${quote(JSON.stringify(entry))},${quote(status)},'РОБОТ','robot',${quote(source)},${quote(now)},${quote(now)}) ON CONFLICT(kind,id) DO NOTHING;`);
  };
  for (const path of LEXICON_FILES) {
    const file = JSON.parse(readFileSync(join(root, path), "utf8")) as { entries: { id: string }[] };
    const kind: Kind = path.includes("/abbr-") ? "abbr" : "word";
    for (const entry of file.entries) add(kind, entry, path.replace("/lexicon/", ""));
  }
  // Новые пакеты слов идут в базу черновиками: читателям скрыты, пока админ не опубликует (✎ → «Сохранить и опубликовать»)
  // Пакеты, написанные моделью через Batch (scripts/lexicon-batch.ts collect): public/lexicon/auto-*.json — тоже черновики
  const autoFiles = readdirSync(join(root, "lexicon")).filter((name) => /^auto-.*\.json$/.test(name)).sort().map((name) => `/lexicon/${name}`);
  for (const path of [...DRAFT_WORD_FILES, ...autoFiles]) {
    const file = JSON.parse(readFileSync(join(root, path), "utf8")) as { entries: { id: string }[] };
    for (const entry of file.entries) add(path.includes("/abbr-") ? "abbr" : "word", entry, path.replace("/lexicon/", ""), "draft");
  }
  for (const path of FORMULA_FILES) {
    const file = JSON.parse(readFileSync(join(root, path), "utf8")) as { entries: { id: string; review?: string }[] };
    for (const entry of file.entries) add("term", entry, path.replace("/lexicon/", ""));
  }
  return { statements, counts };
}

if (process.argv[1] && process.argv[1].endsWith("lexicon-seed.ts")) {
  const out = process.argv[2] ?? "tmp/lexicon-seed";
  const { statements, counts } = seedStatements();
  mkdirSync(out, { recursive: true });
  for (const name of readdirSync(out)) if (name.endsWith(".sql")) rmSync(join(out, name));
  const chunk = 150;
  for (let index = 0; index * chunk < statements.length; index++) writeFileSync(join(out, `${String(index + 1).padStart(3, "0")}.sql`), statements.slice(index * chunk, (index + 1) * chunk).join("\n") + "\n");
  console.log(`слов: ${counts.word}, сокращений: ${counts.abbr}, терминов: ${counts.term}; файлов SQL: ${Math.ceil(statements.length / chunk)} в ${out}`);
}
