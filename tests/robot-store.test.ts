import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { approveDraft, approveDrafts, draftGroups, draftUnitRefs, listDrafts, rejectDraft, rejectDrafts, saveRobotDraft } from "../db/robotStore.ts";
import { articleRows } from "../db/batchStore.ts";
import { emptyDraft, type Unit } from "../app/batchModel.ts";

function database() {
  const sqlite = new DatabaseSync(":memory:");
  for (const file of ["0000_amused_newton_destine", "0001_spanning_articles", "0002_user_roles", "0003_editor_batches", "0004_flashy_zaladane", "0005_amazing_pet_avengers", "0007_robot_drafts"]) sqlite.exec(readFileSync(new URL(`../drizzle/${file}.sql`, import.meta.url), "utf8"));
  const prepare = (sql: string) => { let bindings: unknown[] = []; const statement = { bind(...v: unknown[]) { bindings = v; return statement; }, async first() { return sqlite.prepare(sql).get(...bindings as never[]) || null; }, async all() { return { results: sqlite.prepare(sql).all(...bindings as never[]) }; }, async run() { return { meta: { changes: Number(sqlite.prepare(sql).run(...bindings as never[]).changes) } }; } }; return statement; };
  const db = { prepare, async batch(statements: ReturnType<typeof prepare>[]) { sqlite.exec("BEGIN"); try { const result = []; for (const statement of statements) result.push(await statement.run()); sqlite.exec("COMMIT"); return result; } catch (error) { sqlite.exec("ROLLBACK"); throw error; } } } as unknown as D1Database;
  return { db, sqlite };
}
const unit = (...refs: string[]): Unit => ({ id: refs.join("+"), boundary: refs.length > 1, parts: refs.map((ref) => ({ ref, original: "אמר", rashi: [{ ref: `${ref}/r`, original: "פירוש" }], tosafot: [] })) });
const filled = (u: Unit) => { const d = emptyDraft(u); d.title = "Тема"; d.explanation = "Объяснение"; d.parts.forEach((p) => { p.translation = "Перевод"; }); d.pages.forEach((p) => p.rashi.forEach((c) => { c.translation = "П"; c.explanation = "О"; })); return d; };

test("черновик робота не виден как опубликованный и подписан РОБОТОМ", async () => {
  const { db, sqlite } = database(), u = unit("2a:1");
  assert.equal(await saveRobotDraft(db, "Bekhorot", u, filled(u)), true);
  assert.deepEqual((await articleRows(db, "Bekhorot", ["2a:1"])), []);
  const row = sqlite.prepare("SELECT status,provider,author_user_id FROM articles").get() as Record<string, string>;
  assert.deepEqual({ ...row }, { status: "draft", provider: "РОБОТ", author_user_id: "robot" });
  assert.equal((await listDrafts(db)).length, 1);
});

test("опубликованный текст черновиком не затирается", async () => {
  const { db, sqlite } = database(), u = unit("2a:1");
  sqlite.exec("INSERT INTO articles (tractate,ref,title,translation,explanation,provider,author_user_id,created_at,updated_at,status) VALUES ('Bekhorot','2a:1','Моё','Мой','Мо','Редактор','u1','n','n','published')");
  assert.equal(await saveRobotDraft(db, "Bekhorot", u, filled(u)), false);
  assert.equal((sqlite.prepare("SELECT title FROM articles").get() as { title: string }).title, "Моё");
});

test("повторная закачка обновляет черновик, а составная статья хранится обеими сторонами", async () => {
  const { db, sqlite } = database(), u = unit("2a:9", "2b:1");
  await saveRobotDraft(db, "Bekhorot", u, filled(u));
  const second = filled(u); second.title = "Новая";
  await saveRobotDraft(db, "Bekhorot", u, second);
  assert.equal((sqlite.prepare("SELECT COUNT(*) AS n FROM articles WHERE status='draft'").get() as { n: number }).n, 2);
  assert.equal((sqlite.prepare("SELECT title FROM articles WHERE ref='2b:1'").get() as { title: string }).title, "Новая");
  assert.equal((await listDrafts(db)).length, 1);
  assert.deepEqual(await draftUnitRefs(db, "Bekhorot", "2a:9"), ["2a:9", "2b:1"]);
});

test("разрешить публикует все части и ставит письмо в очередь; отклонить удаляет", async () => {
  const { db, sqlite } = database(), u = unit("2a:9", "2b:1"), v = unit("2a:2");
  await saveRobotDraft(db, "Bekhorot", u, filled(u));
  await saveRobotDraft(db, "Bekhorot", v, filled(v));
  assert.equal(await approveDraft(db, "Bekhorot", await draftUnitRefs(db, "Bekhorot", "2a:9")), true);
  assert.equal((await articleRows(db, "Bekhorot", ["2a:9", "2b:1"])).length, 2);
  assert.equal((sqlite.prepare("SELECT COUNT(*) AS n FROM mail_jobs").get() as { n: number }).n, 1);
  assert.equal(await rejectDraft(db, "Bekhorot", ["2a:2"]), 1);
  assert.equal((await listDrafts(db)).length, 0);
  assert.equal(await rejectDraft(db, "Bekhorot", ["2a:9"]), 0, "опубликованное отклонением не удаляется");
});

test("массовое утверждение: сотни статей несколькими запросами, составные целиком, письма по одному на статью, остаток сообщается", async () => {
  const { db, sqlite } = database();
  const singles = Array.from({ length: 45 }, (_, i) => unit(`3a:${i + 1}`)), composite = unit("4a:9", "4b:1");
  for (const u of [...singles, composite]) await saveRobotDraft(db, "Bekhorot", u, filled(u));
  const refs = [...singles.map((u) => u.parts[0].ref), "4a:9"]; // составную достаточно назвать по первой части
  assert.equal((await draftGroups(db, "Bekhorot", refs)).length, 46);
  const result = await approveDrafts(db, "Bekhorot", refs);
  assert.deepEqual(result, { done: 47, rest: 0 }); // 45 одиночных + 2 части составной
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM articles WHERE status='published'").get() as { n: number }).n, 47);
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM mail_jobs").get() as { n: number }).n, 46);
  assert.deepEqual(await approveDrafts(db, "Bekhorot", refs), { done: 0, rest: 0 }); // повтор ничего не меняет
});

test("массовое отклонение удаляет только черновики, опубликованное не трогает", async () => {
  const { db, sqlite } = database(), a = unit("5a:1"), b = unit("5a:2", "5b:1"), c = unit("5a:5");
  for (const u of [a, b, c]) await saveRobotDraft(db, "Bekhorot", u, filled(u));
  await approveDrafts(db, "Bekhorot", ["5a:5"]);
  assert.equal(await rejectDrafts(db, "Bekhorot", ["5a:1", "5a:2", "5a:5"]), 3); // одиночная + две части составной; опубликованная осталась
  assert.deepEqual(sqlite.prepare("SELECT ref,status FROM articles").all().map((row) => `${(row as { ref: string }).ref}:${(row as { status: string }).status}`), ["5a:5:published"]);
});
