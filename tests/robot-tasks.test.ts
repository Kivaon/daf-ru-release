import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { cancelQueued, cancelQueuedByRefs, releaseByRefs, retryFailed, claimTask, claimedTask, createTask, MAX_ATTEMPTS, mapStates, queuedRefs, releaseClaimed, releaseTask, taskSummary } from "../db/robotTaskStore.ts";
import { findNextWork, type WorkCatalogItem, planPage, planPerek, planSelected, submitAnswers, submitTask, taskForSelection } from "../app/robotService.ts";
import { inPerek, packUnits, perekPages, type Perek } from "../app/robotPlan.ts";
import { botAuthorized } from "../app/robotAuth.ts";
import { emptyDraft, type Unit } from "../app/batchModel.ts";
import { robotTask, taskPartRefs } from "../app/robotModel.ts";
import { peekTask, toFirstRefs } from "../db/robotTaskStore.ts";

function database() {
  const sqlite = new DatabaseSync(":memory:");
  for (const file of readdirSync(new URL("../drizzle/", import.meta.url)).filter((name) => name.endsWith(".sql")).sort()) sqlite.exec(readFileSync(new URL(`../drizzle/${file}`, import.meta.url), "utf8").replaceAll("--> statement-breakpoint", ""));
  const prepare = (sql: string) => { let bindings: unknown[] = []; const statement = { bind(...v: unknown[]) { bindings = v; return statement; }, async first() { return sqlite.prepare(sql).get(...bindings as never[]) || null; }, async all() { return { results: sqlite.prepare(sql).all(...bindings as never[]) }; }, async run() { return { meta: { changes: Number(sqlite.prepare(sql).run(...bindings as never[]).changes) } }; } }; return statement; };
  const db = { prepare, async batch(statements: ReturnType<typeof prepare>[]) { sqlite.exec("BEGIN"); try { const result = []; for (const statement of statements) result.push(await statement.run()); sqlite.exec("COMMIT"); return result; } catch (error) { sqlite.exec("ROLLBACK"); throw error; } } } as unknown as D1Database;
  return { db, sqlite };
}
const unit = (text: string, ...refs: string[]): Unit => ({ id: refs.join("+"), boundary: refs.length > 1, parts: refs.map((ref) => ({ ref, original: text, rashi: [{ ref: `${ref}/r`, original: "פירוש" }], tosafot: [] })) });
const answer = (u: Unit, title = "Тема") => { const d = emptyDraft(u); return { ref: u.parts[0].ref, title, explanation: "Объяснение", parts: u.parts.map((p) => ({ ref: p.ref, translation: "Перевод" })), pages: u.parts.map((p) => ({ ref: p.ref, rashi: p.rashi.map((c) => ({ ref: c.ref, translation: "П", explanation: "О" })), tosafot: [] })), _: d && undefined }; };
const clean = (value: ReturnType<typeof answer>) => { const { _, ...rest } = value; void _; return rest; };

const perek: Perek = { n: 1, he: "הכל", en: "Chapter 1", start: "2a:1", end: "7b:14" };
const allPages = ["2a", "2b", "3a", "3b", "4a", "4b", "5a", "5b", "6a", "6b", "7a", "7b", "8a"];

test("границы перека: внутри стороны, стороны листа", () => {
  assert.equal(inPerek(perek, "7b:14"), true); assert.equal(inPerek(perek, "7b:15"), false); assert.equal(inPerek(perek, "2a:1"), true); assert.equal(inPerek(perek, "10a:1"), false);
  assert.deepEqual(perekPages(perek, allPages), allPages.slice(0, 12));
});

test("порции: по числу статей и по буквам; большая статья идёт одна", () => {
  const units = ["a", "b", "c", "d", "e"].map((x, i) => unit("א".repeat(100), `2a:${i + 1}`));
  assert.deepEqual(packUnits(units, { maxArticles: 3, maxChars: 99999 }).map((p) => p.length), [3, 2]);
  assert.deepEqual(packUnits(units, { maxArticles: 9, maxChars: 250 }).map((p) => p.length), [2, 2, 1]); // статья ≈105 букв: две влезают в 250, третья нет
  assert.deepEqual(packUnits(units, { maxArticles: 9, maxChars: 50 }).map((p) => p.length), [1, 1, 1, 1, 1]); // каждая больше лимита — идёт одна
});

test("создание задания не допускает дублей статей", async () => {
  const { db, sqlite } = database();
  assert.equal(await createTask(db, { tractate: "Arakhin", perek: 1, page: "2a", refs: ["2a:1", "2a:2"], taskText: "T" }), true);
  assert.equal(await createTask(db, { tractate: "Arakhin", perek: 1, page: "2a", refs: ["2a:2", "2a:3"], taskText: "T2" }), false);
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_tasks").get() as { n: number }).n, 1);
  assert.deepEqual([...await queuedRefs(db, "Arakhin", ["2a:1", "2a:2", "2a:3"])].sort(), ["2a:1", "2a:2"]);
});

test("взятие задания: порядок, аренда, повторная выдача и исчерпание попыток", async () => {
  const { db, sqlite } = database();
  await createTask(db, { tractate: "Arakhin", perek: 1, page: "2a", refs: ["2a:1"], taskText: "A" });
  await createTask(db, { tractate: "Arakhin", perek: 1, page: "2a", refs: ["2a:2"], taskText: "B" });
  const t0 = new Date("2026-11-22T10:00:00Z");
  const first = await claimTask(db, "tok1", t0);
  assert.equal(first?.taskText, "A"); assert.equal(first?.attempts, 1);
  assert.equal((await claimTask(db, "tok2", t0))?.taskText, "B");
  assert.equal(await claimTask(db, "tok3", t0), null); // обе в аренде
  assert.equal((await claimedTask(db, first!.id, "tok1", t0.toISOString()))?.id, first!.id);
  assert.equal(await claimedTask(db, first!.id, "чужой", t0.toISOString()), null);
  let now = t0;
  for (let round = 2; round <= MAX_ATTEMPTS; round++) {
    now = new Date(now.getTime() + 16 * 60 * 1000);
    assert.equal((await claimTask(db, `a${round}`, now))?.attempts, round);
    assert.equal((await claimTask(db, `b${round}`, now))?.attempts, round);
  }
  now = new Date(now.getTime() + 16 * 60 * 1000);
  assert.equal(await claimTask(db, "late", now), null);
  assert.deepEqual(sqlite.prepare("SELECT status FROM robot_tasks").all().map((r) => (r as { status: string }).status), ["failed", "failed"]);
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_task_units").get() as { n: number }).n, 0);
  // освободившиеся статьи можно ставить в очередь снова
  assert.equal(await createTask(db, { tractate: "Arakhin", perek: 1, page: "2a", refs: ["2a:1"], taskText: "A2" }), true);
});

test("подготовка по переку: фильтры, без дублей при повторе, отмена", async () => {
  const { db, sqlite } = database();
  const pages: Record<string, Unit[]> = {
    "2a": [unit("אמר", "2a:1"), unit("אמר", "2a:2"), unit("אמר", "2a:3"), unit("אמר", "2a:4")],
    "7b": [unit("אמר", "7b:13"), unit("אמר", "7b:14"), unit("אמר", "7b:15")], // 7b:15 уже второй перек
    "8a": [unit("אמר", "8a:1")],
  };
  // составная статья началась на 2a, но видна и на 2b: на 2b не создаётся
  pages["2b"] = [unit("אמר", "2a:4", "2b:1"), unit("אמר", "2b:2")];
  const load = async (_t: string, page: string) => pages[page] ?? [];
  sqlite.exec("INSERT INTO articles (tractate,ref,title,translation,explanation,provider,author_user_id,created_at,updated_at,status) VALUES ('Arakhin','2a:2','Т','П','О','Редактор','u1','n','n','published')");
  const first = await planPerek(db, load, "Arakhin", perek, allPages, 0, { maxArticles: 3, maxChars: 99999 });
  // порции сквозные: остаток 2b:2 не создаётся отдельно, а добирается статьями 7b
  assert.equal(first.next, 1);
  const second = await planPerek(db, load, "Arakhin", perek, allPages, first.next!, { maxArticles: 3, maxChars: 99999 });
  assert.equal(second.next, null);
  const all = sqlite.prepare("SELECT page,refs_json FROM robot_tasks ORDER BY id").all().map((r) => ({ ...(r as object) }));
  assert.deepEqual(all, [{ page: "2a", refs_json: '["2a:1","2a:3","2a:4"]' }, { page: "2b", refs_json: '["2b:2","7b:13","7b:14"]' }]);
  const again = await planPerek(db, load, "Arakhin", perek, allPages, 0, { maxArticles: 3, maxChars: 99999 });
  assert.equal(again.tasks, 0);
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_tasks").get() as { n: number }).n, 2);
  assert.deepEqual((await taskSummary(db, "Arakhin")).map((r) => `${r.page}:${r.status}:${r.tasks}`), ["2a:queued:1", "2b:queued:1"]);
  assert.equal(await cancelQueued(db, "Arakhin", 1), 2);
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_task_units").get() as { n: number }).n, 0);
});

test("приём ответа: годные статьи — черновики, остаток возвращается в очередь, потом задание закрывается", async () => {
  const { db, sqlite } = database();
  const a = unit("אמר", "2a:1"), b = unit("אמר", "2a:2");
  const load = async () => [a, b];
  await createTask(db, { tractate: "Arakhin", perek: 1, page: "2a", refs: ["2a:1", "2a:2"], taskText: "T" });
  const task = (await claimTask(db, "tok"))!;
  const bad = { ...clean(answer(b)), title: "" };
  const first = await submitTask(db, load, task, JSON.stringify([clean(answer(a)), bad]));
  assert.equal(first.status, "queued");
  assert.deepEqual(first.results.map((r) => r.ok), [true, false]);
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM articles WHERE status='draft'").get() as { n: number }).n, 1);
  const row = sqlite.prepare("SELECT refs_json,task_text,status,error FROM robot_tasks").get() as Record<string, string>;
  assert.equal(row.refs_json, '["2a:2"]'); assert.ok(!row.task_text.includes('"ref":"2a:1"')); assert.match(row.error, /2a:2/);
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_task_units").get() as { n: number }).n, 1);
  assert.equal(await claimedTask(db, task.id, "tok"), null); // старый токен больше не действует
  const retry = (await claimTask(db, "tok2"))!;
  const second = await submitTask(db, load, retry, JSON.stringify([clean(answer(b))]));
  assert.equal(second.status, "done");
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_task_units").get() as { n: number }).n, 0);
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM articles WHERE status='draft'").get() as { n: number }).n, 2);
});

test("неразборчивый ответ не теряет задание и после исчерпания попыток даёт failed", async () => {
  const { db, sqlite } = database();
  const a = unit("אמר", "2a:1"), load = async () => [a];
  await createTask(db, { tractate: "Arakhin", perek: 1, page: "2a", refs: ["2a:1"], taskText: "T" });
  let status = "";
  for (let i = 1; i <= MAX_ATTEMPTS; i++) { const task = (await claimTask(db, `t${i}`))!; status = (await submitTask(db, load, task, "это не JSON")).status; }
  assert.equal(status, "failed");
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_task_units").get() as { n: number }).n, 0);
  assert.match((sqlite.prepare("SELECT error FROM robot_tasks").get() as { error: string }).error, /не разобран/);
});

test("секрет бота", async () => {
  assert.equal(await botAuthorized("Bearer abc", "abc"), true);
  assert.equal(await botAuthorized("Bearer abd", "abc"), false);
  assert.equal(await botAuthorized(null, "abc"), false);
  assert.equal(await botAuthorized("Bearer abc", ""), false);
});

test("выбор перека при взятии и возврат задания в очередь", async () => {
  const { db } = database();
  await createTask(db, { tractate: "Arakhin", perek: 1, page: "2a", refs: ["2a:1"], taskText: "P1" });
  await createTask(db, { tractate: "Arakhin", perek: 2, page: "7b", refs: ["7b:15"], taskText: "P2" });
  await createTask(db, { tractate: "Bekhorot", perek: 2, page: "7b", refs: ["7b:1"], taskText: "B2" });
  assert.equal((await claimTask(db, "t", new Date(), undefined, { tractate: "Arakhin", perek: 2 }))?.taskText, "P2");
  assert.equal((await claimTask(db, "t", new Date(), undefined, { tractate: "Bekhorot" }))?.taskText, "B2");
  const mine = (await claimTask(db, "mine", new Date(), undefined, { tractate: "Arakhin", perek: 1 }))!;
  assert.equal(await releaseTask(db, mine.id, "чужой"), false);
  assert.equal(await releaseTask(db, mine.id, "mine"), true);
  const again = (await claimTask(db, "next", new Date(), undefined, { tractate: "Arakhin", perek: 1 }))!;
  assert.equal(again.id, mine.id); assert.equal(again.attempts, 1); // возврат попытку не тратит
});

test("состояния реплик для карты", async () => {
  const { db, sqlite } = database();
  sqlite.exec("INSERT INTO articles (tractate,ref,title,translation,explanation,provider,author_user_id,created_at,updated_at,status) VALUES ('Arakhin','2a:1','Т','П','О','Р','u','n','n','published'),('Arakhin','2a:2','Т','П','О','РОБОТ','robot','n','n','draft'),('Bekhorot','2a:1','Т','П','О','Р','u','n','n','published')");
  await createTask(db, { tractate: "Arakhin", perek: 1, page: "2a", refs: ["2a:3"], taskText: "A" });
  await createTask(db, { tractate: "Arakhin", perek: 1, page: "2a", refs: ["2a:4"], taskText: "B" });
  await createTask(db, { tractate: "Arakhin", perek: 1, page: "2a", refs: ["2a:5"], taskText: "C" });
  await claimTask(db, "t1", new Date("2026-11-22T10:00:00Z"), undefined, { tractate: "Arakhin" }); // берёт 2a:3
  // 2a:5 исчерпывает попытки
  sqlite.exec("UPDATE robot_tasks SET status='failed',error='плохо' WHERE task_text='C'");
  sqlite.exec("DELETE FROM robot_task_units WHERE first_ref='2a:5'");
  const { states, notes } = await mapStates(db, "Arakhin");
  assert.deepEqual(states, { "2a:1": "a", "2a:2": "d", "2a:3": "w", "2a:4": "q", "2a:5": "e" });
  assert.match(notes["2a:5"], /плохо/);
});

test("возврат всех взятых заданий перека", async () => {
  const { db } = database();
  await createTask(db, { tractate: "Arakhin", perek: 1, page: "2a", refs: ["2a:1"], taskText: "A" });
  await createTask(db, { tractate: "Arakhin", perek: 2, page: "7b", refs: ["7b:15"], taskText: "B" });
  await claimTask(db, "t1"); await claimTask(db, "t2");
  assert.equal(await releaseClaimed(db, "Arakhin", 1), 1);
  assert.equal((await claimTask(db, "t3", new Date(), undefined, { tractate: "Arakhin", perek: 1 }))?.attempts, 1);
});

test("ручное задание по стороне: свободные статьи одним заданием, берётся по id", async () => {
  const { db, sqlite } = database();
  const units = ["2a:1", "2a:2", "2a:3", "2a:4"].map((ref) => unit("אמר", ref));
  const load = async () => units;
  sqlite.exec("INSERT INTO articles (tractate,ref,title,translation,explanation,provider,author_user_id,created_at,updated_at,status) VALUES ('Arakhin','2a:1','Т','П','О','Р','u','n','n','published')");
  await createTask(db, { tractate: "Arakhin", perek: 1, page: "2a", refs: ["2a:2"], taskText: "старое" });
  const id = await planPage(db, load, "Arakhin", [perek], "2a", 2);
  assert.ok(id);
  const task = await claimTask(db, "m", new Date(), undefined, { tractate: "Arakhin", id: id! });
  assert.deepEqual(task?.refs, ["2a:3", "2a:4"]); assert.equal(task?.perek, 1);
  assert.equal(await planPage(db, load, "Arakhin", [perek], "2a", 2), null); // больше свободных нет
});

test("действия над выбранными репликами: подготовить, убрать, вернуть, повторить", async () => {
  const { db, sqlite } = database();
  const units = ["2a:1", "2a:2", "2a:3", "2a:4", "2a:5"].map((ref) => unit("אמר", ref));
  const load = async () => units;
  const made = await planSelected(db, load, "Arakhin", [perek], ["2a:2", "2a:3", "2a:5"], { maxArticles: 2, maxChars: 99999 });
  assert.deepEqual(made, { tasks: 2, articles: 3, skipped: 0 });
  assert.equal((await planSelected(db, load, "Arakhin", [perek], ["2a:2"])).skipped, 1); // уже в очереди
  assert.equal(await cancelQueuedByRefs(db, "Arakhin", ["2a:5"]), 1);
  assert.deepEqual([...await queuedRefs(db, "Arakhin", ["2a:2", "2a:3", "2a:5"])].sort(), ["2a:2", "2a:3"]);
  const claimed = (await claimTask(db, "t", new Date(), undefined, { tractate: "Arakhin" }))!;
  assert.equal(await releaseByRefs(db, "Arakhin", ["2a:3"]), 1);
  assert.equal((await claimTask(db, "t2", new Date(), undefined, { id: claimed.id }))?.attempts, 1);
  sqlite.exec("UPDATE robot_tasks SET status='failed',error='плохо'"); sqlite.exec("DELETE FROM robot_task_units");
  assert.equal(await retryFailed(db, "Arakhin", ["2a:2"]), 1);
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_tasks WHERE status='queued'").get() as { n: number }).n, 1);
});

test("составная статья в очереди: все части получают состояние, выбор любой части находит задание", async () => {
  const { db, sqlite } = database();
  const composite = unit("אמר", "2b:18", "3a:1"), single = unit("אמר", "3a:2");
  assert.deepEqual(taskPartRefs(robotTask("Arakhin", [composite, single])), { "2b:18": ["2b:18", "3a:1"], "3a:2": ["3a:2"] });
  await createTask(db, { tractate: "Arakhin", perek: 1, page: "2b", refs: ["2b:18", "3a:2"], taskText: robotTask("Arakhin", [composite, single]) });
  const { states } = await mapStates(db, "Arakhin");
  assert.deepEqual(states, { "2b:18": "q", "3a:1": "q", "3a:2": "q" });
  assert.equal((sqlite.prepare("SELECT parts_json FROM robot_tasks").get() as { parts_json: string }).parts_json.includes("3a:1"), true); // запомнено
  assert.deepEqual((await toFirstRefs(db, "Arakhin", ["3a:1"])).sort(), ["2b:18", "3a:1"]);
  assert.equal(await cancelQueuedByRefs(db, "Arakhin", await toFirstRefs(db, "Arakhin", ["3a:1"])), 1);
});

test("ответ без задания: статьи находятся по ref, чужое и существующее не затирается, очередь чистится", async () => {
  const { db, sqlite } = database();
  const a = unit("אמר", "3a:5"), b = unit("אמר", "3a:6"), c = unit("אמר", "3a:7"), comp = unit("אמר", "3a:8", "3a:9"), load = async () => [a, b, c, comp];
  sqlite.exec("INSERT INTO articles (tractate,ref,title,translation,explanation,provider,author_user_id,created_at,updated_at,status) VALUES ('Arakhin','3a:7','Моё','П','О','Р','u','n','n','published')");
  await createTask(db, { tractate: "Arakhin", perek: 1, page: "3a", refs: ["3a:5", "3a:6"], taskText: robotTask("Arakhin", [a, b]) });
  await createTask(db, { tractate: "Arakhin", perek: 1, page: "3a", refs: ["3a:8"], taskText: robotTask("Arakhin", [comp]) });
  const raw = JSON.stringify([clean(answer(a)), clean(answer(c)), clean(answer(comp)), { ref: "9z:99", title: "x" }]);
  const result = await submitAnswers(db, load, "Arakhin", raw);
  assert.deepEqual(result.results.map((r) => `${r.ref}:${r.ok}`), ["3a:5:true", "3a:7:false", "3a:8:true", "9z:99:false"]);
  assert.match(result.results[1].error!, /уже есть/);
  assert.equal(result.saved, 2); assert.equal(result.closed, 1); assert.equal(result.shrunk, 1);
  assert.equal((sqlite.prepare("SELECT title FROM articles WHERE ref='3a:7'").get() as { title: string }).title, "Моё");
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM articles WHERE status='draft'").get() as { n: number }).n, 3); // 3a:5 и обе части 3a:8–9
  const rest = sqlite.prepare("SELECT refs_json,task_text,status FROM robot_tasks WHERE status='queued'").get() as { refs_json: string; task_text: string; status: string };
  assert.equal(rest.refs_json, '["3a:6"]'); assert.ok(!rest.task_text.includes('"ref":"3a:5"'));
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_task_units").get() as { n: number }).n, 1);
  // повтор того же ответа: всё уже есть, ничего не меняется
  const again = await submitAnswers(db, load, "Arakhin", JSON.stringify([clean(answer(a))]));
  assert.equal(again.saved, 0); assert.match(again.results[0].error!, /уже есть/);
  assert.equal((await submitAnswers(db, load, "Arakhin", "не JSON")).results[0].ok, false);
});

test("следующее задание без взятия: по порядку листов, по кругу после уже скопированного", async () => {
  const { db } = database();
  // номера заданий не совпадают с порядком листов (как после перенарезки)
  for (const [text, ref] of [["T5", "2a:5"], ["T1", "2a:1"], ["T9", "2b:2"]]) await createTask(db, { tractate: "Arakhin", perek: 1, page: ref.split(":")[0], refs: [ref], taskText: text });
  assert.equal((await peekTask(db, "Arakhin", 1))?.taskText, "T1");
  assert.equal((await peekTask(db, "Arakhin", 1, "2a:1"))?.taskText, "T5");
  assert.equal((await peekTask(db, "Arakhin", 1, "2a:5"))?.taskText, "T9");
  assert.equal((await peekTask(db, "Arakhin", 1, "2b:2"))?.taskText, "T1"); // круг
  assert.equal(await peekTask(db, "Arakhin", 2), null);
});

test("ручное задание с указанной реплики", async () => {
  const { db } = database();
  const units = ["2a:1", "2a:2", "2a:3", "2a:4", "2a:5"].map((ref) => unit("אמר", ref)), load = async () => units;
  const id = await planPage(db, load, "Arakhin", [perek], "2a", 2, "2a:3");
  const task = (await claimTask(db, "m", new Date(), undefined, { id: id! }))!;
  assert.deepEqual(task.refs, ["2a:3", "2a:4"]);
});

test("копирование по выделению: ровно выбранные статьи, очередь перенарезается", async () => {
  const { db, sqlite } = database();
  const units = ["2a:1", "2a:2", "2a:3", "2a:4", "2a:5", "2a:6"].map((ref) => unit("אמר", ref)), load = async () => units;
  await createTask(db, { tractate: "Arakhin", perek: 1, page: "2a", refs: ["2a:1", "2a:2", "2a:3"], taskText: robotTask("Arakhin", units.slice(0, 3)) });
  await createTask(db, { tractate: "Arakhin", perek: 1, page: "2a", refs: ["2a:4", "2a:5", "2a:6"], taskText: robotTask("Arakhin", units.slice(3)) });
  // выбрано 4 статьи поперёк двух заданий
  const made = await taskForSelection(db, load, "Arakhin", [perek], ["2a:2", "2a:3", "2a:4", "2a:5"]);
  assert.equal(made.regrouped, true); assert.deepEqual(made.task?.refs, ["2a:2", "2a:3", "2a:4", "2a:5"]);
  assert.ok(made.task!.taskText.includes('"ref":"2a:5"') && !made.task!.taskText.includes('"ref":"2a:1"'));
  const rest = sqlite.prepare("SELECT refs_json FROM robot_tasks WHERE id<>? ORDER BY id").all(made.task!.id).map((r) => (r as { refs_json: string }).refs_json);
  assert.deepEqual(rest, ['["2a:1"]', '["2a:6"]']);
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_task_units").get() as { n: number }).n, 6); // каждая статья ровно в одном задании
  // то же выделение ещё раз: уже готовое задание, ничего не меняется
  const again = await taskForSelection(db, load, "Arakhin", [perek], ["2a:2", "2a:3", "2a:4", "2a:5"]);
  assert.equal(again.regrouped, false); assert.equal(again.task?.id, made.task!.id);
  // нельзя: статья уже сделана / слишком много
  sqlite.exec("INSERT INTO articles (tractate,ref,title,translation,explanation,provider,author_user_id,created_at,updated_at,status) VALUES ('Arakhin','2a:1','Т','П','О','Р','u','n','n','draft')");
  assert.match((await taskForSelection(db, load, "Arakhin", [perek], ["2a:1"])).reason!, /уже сделанные/);
});

test("порции по 4 идут сквозь стороны: остаток стороны добирается следующей", async () => {
  const { db, sqlite } = database();
  const pages: Record<string, Unit[]> = { "2a": ["2a:1", "2a:2", "2a:3", "2a:4", "2a:5"].map((ref) => unit("אמר", ref)), "2b": ["2b:1", "2b:2", "2b:3", "2b:4"].map((ref) => unit("אמר", ref)) };
  const load = async (_t: string, page: string) => pages[page] ?? [];
  const limits = { maxArticles: 4, maxChars: 99999 };
  let next: number | null = 0;
  while (next !== null) next = (await planPerek(db, load, "Arakhin", perek, allPages, next, limits)).next;
  assert.deepEqual(sqlite.prepare("SELECT page,refs_json FROM robot_tasks ORDER BY id").all().map((r) => `${(r as { page: string }).page} ${(r as { refs_json: string }).refs_json}`),
    ['2a ["2a:1","2a:2","2a:3","2a:4"]', '2a ["2a:5","2b:1","2b:2","2b:3"]', '2b ["2b:4"]']);
  // ответ по статье следующей стороны сокращает задание, начатое на предыдущей
  const result = await submitAnswers(db, load, "Arakhin", JSON.stringify([clean(answer(pages["2b"][0]))]));
  assert.equal(result.saved, 1); assert.equal(result.shrunk, 1);
  const task = sqlite.prepare("SELECT refs_json,task_text FROM robot_tasks WHERE refs_json LIKE '%2a:5%'").get() as { refs_json: string; task_text: string };
  assert.equal(task.refs_json, '["2a:5","2b:2","2b:3"]'); assert.ok(!task.task_text.includes('"ref":"2b:1"') && task.task_text.includes('"ref":"2b:3"'));
  // ручное задание на 4 статьи с 2a:5 добирает следующую сторону
  const { db: db2 } = database();
  const id = await planPage(db2, load, "Arakhin", [perek], "2a", 4, "2a:5");
  assert.deepEqual((await claimTask(db2, "m", new Date(), undefined, { id: id! }))?.refs, ["2a:5", "2b:1", "2b:2", "2b:3"]);
});

test("ближайший перек с работой: дальше в трактате, в следующих трактатах, по кругу", async () => {
  const { db, sqlite } = database();
  const p = (n: number, start: string, end: string): Perek => ({ n, he: "", en: "", start, end });
  const catalog: WorkCatalogItem[] = [
    { name: "Arakhin", label: "Арахин", perakim: [p(1, "2a:1", "2a:2"), p(2, "2b:1", "2b:2")], pages: { "2a": ["2a:1", "2a:2"], "2b": ["2b:1", "2b:2"] } },
    { name: "Bekhorot", label: "Бехорот", perakim: [p(1, "2a:1", "2a:1")], pages: { "2a": ["2a:1"] } },
  ];
  const add = (tractate: string, ref: string, status: string) => sqlite.exec(`INSERT INTO articles (tractate,ref,title,translation,explanation,provider,author_user_id,created_at,updated_at,status) VALUES ('${tractate}','${ref}','Т','П','О','Р','u','n','n','${status}')`);
  add("Arakhin", "2a:1", "published"); add("Arakhin", "2a:2", "published"); add("Arakhin", "2b:1", "draft");
  assert.equal((await findNextWork(db, catalog, "Arakhin", 1))?.perek.n, 2); // 2b:2 ещё не сделана
  add("Arakhin", "2b:2", "draft");
  const next = await findNextWork(db, catalog, "Arakhin", 1);
  assert.deepEqual([next?.tractate, next?.label, next?.perek.n], ["Bekhorot", "Бехорот", 1]); // дальше по списку трактатов
  add("Bekhorot", "2a:1", "draft");
  assert.equal(await findNextWork(db, catalog, "Arakhin", 2), null); // работы нигде нет
  sqlite.exec("DELETE FROM articles WHERE tractate='Arakhin' AND ref='2a:1'");
  const wrapped = await findNextWork(db, catalog, "Bekhorot", 1);
  assert.deepEqual([wrapped?.tractate, wrapped?.perek.n], ["Arakhin", 1]); // по кругу с начала списка
});
