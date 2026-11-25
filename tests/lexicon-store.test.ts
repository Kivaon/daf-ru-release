import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { addDraftEntries, deleteLexiconEntries, getLexiconEntry, listLexicon, readLexicon, setLexiconChecked, setLexiconStatus, updateLexiconEntry } from "../db/lexiconStore.ts";
import { seedStatements } from "../scripts/lexicon-seed.ts";

function database() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync(new URL("../drizzle/0008_lexicon_entries.sql", import.meta.url), "utf8").replace(/--> statement-breakpoint/g, ""));
  const prepare = (sql: string) => { let bindings: unknown[] = []; const statement = { bind(...v: unknown[]) { bindings = v; return statement; }, async first() { return sqlite.prepare(sql).get(...bindings as never[]) || null; }, async all() { return { results: sqlite.prepare(sql).all(...bindings as never[]) }; }, async run() { return { meta: { changes: Number(sqlite.prepare(sql).run(...bindings as never[]).changes) } }; } }; return statement; };
  const db = { prepare, async batch(statements: ReturnType<typeof prepare>[]) { sqlite.exec("BEGIN"); try { const result = []; for (const statement of statements) result.push(await statement.run()); sqlite.exec("COMMIT"); return result; } catch (error) { sqlite.exec("ROLLBACK"); throw error; } } } as unknown as D1Database;
  return { db, sqlite };
}
const word = (id: string) => ({ id, lemma: "מים", pos: "сущ.", forms: ["מים"], ru: ["вода"] });

test("перенос из файлов: все статьи на месте, повтор ничего не меняет и не затирает правки", async () => {
  const { db, sqlite } = database();
  const { statements, counts } = seedStatements();
  for (const sql of statements) sqlite.exec(sql);
  const total = (sqlite.prepare("SELECT COUNT(*) AS n FROM lexicon_entries").get() as { n: number }).n;
  assert.equal(total, counts.word + counts.abbr + counts.term);
  assert.ok(counts.word > 800 && counts.abbr > 700 && counts.term > 400);
  const first = (await listLexicon(db, { kind: "word" }))[0];
  assert.ok(await updateLexiconEntry(db, "word", first.id, { ...word(first.id), ru: ["исправлено"] }));
  for (const sql of statements) sqlite.exec(sql);
  assert.deepEqual((await getLexiconEntry(db, "word", first.id))?.payload.ru, ["исправлено"]);
  assert.equal((sqlite.prepare("SELECT COUNT(*) AS n FROM lexicon_entries").get() as { n: number }).n, total);
});

test("читатели получают только опубликованное, админ — всё с пометкой черновика", async () => {
  const { db } = database();
  await addDraftEntries(db, "word", [word("w1"), word("w2")]);
  await setLexiconStatus(db, "word", ["w1"], "published");
  const readers = await readLexicon(db, false), admin = await readLexicon(db, true);
  assert.deepEqual(readers.words.map((entry) => entry.id), ["w1"]);
  assert.equal(readers.words[0].draft, undefined);
  assert.deepEqual(admin.words.map((entry) => [entry.id, entry.draft ?? false]), [["w1", false], ["w2", true]]);
  assert.notEqual(readers.version, admin.version);
});

test("правка не публикует, добавление не затирает, удалять можно только черновики", async () => {
  const { db } = database();
  assert.equal(await addDraftEntries(db, "word", [word("w1")]), 1);
  assert.equal(await addDraftEntries(db, "word", [word("w1")]), 0);
  await updateLexiconEntry(db, "word", "w1", { ...word("w1"), ru: ["иначе"] });
  assert.equal((await getLexiconEntry(db, "word", "w1"))?.status, "draft");
  await setLexiconStatus(db, "word", ["w1"], "published");
  assert.equal(await deleteLexiconEntries(db, "word", ["w1"]), 0);
  await setLexiconStatus(db, "word", ["w1"], "draft");
  assert.equal(await deleteLexiconEntries(db, "word", ["w1"]), 1);
});

test("отметка «проверено» не зависит от статуса и не двигает время правки", async () => {
  const { db } = database();
  await addDraftEntries(db, "word", [word("w1"), word("w2")]);
  const before = (await listLexicon(db, { kind: "word" })).map((item) => item.updatedAt);
  assert.equal(await setLexiconChecked(db, "word", ["w1"], true, "2026-11-25"), 1);
  assert.equal((await getLexiconEntry(db, "word", "w1"))?.payload.checked, "2026-11-25");
  assert.equal((await getLexiconEntry(db, "word", "w1"))?.status, "draft");
  assert.equal((await getLexiconEntry(db, "word", "w2"))?.payload.checked, undefined);
  assert.deepEqual((await listLexicon(db, { kind: "word" })).map((item) => item.updatedAt), before);
  // публикация и правка отметку не сбрасывают
  await setLexiconStatus(db, "word", ["w1"], "published");
  await updateLexiconEntry(db, "word", "w1", { ...word("w1"), ru: ["вода; воды"], checked: "2026-11-25" });
  assert.equal((await getLexiconEntry(db, "word", "w1"))?.payload.checked, "2026-11-25");
  assert.equal(await setLexiconChecked(db, "word", ["w1", "w2"], false), 2);
  assert.equal((await getLexiconEntry(db, "word", "w1"))?.payload.checked, undefined);
  assert.equal(await setLexiconChecked(db, "word", [], true), 0);
});
