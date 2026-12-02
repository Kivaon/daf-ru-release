import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { applyIssue, checkList, checkStates, getCheck, queueChecks, resolveIssue } from "../db/checkStore.ts";
import { checkTick, checkEnv } from "../app/checkEngine.ts";
import { buildCheckPrompt, readCheckResponse, severityOf } from "../app/checkModel.ts";
import { listLog } from "../db/robotRunStore.ts";
import type { BatchProvider, BatchResult } from "../app/robotProvider.ts";
import type { Unit } from "../app/batchModel.ts";

function database() {
  const sqlite = new DatabaseSync(":memory:");
  for (const file of readdirSync(new URL("../drizzle/", import.meta.url)).filter((name) => name.endsWith(".sql")).sort()) sqlite.exec(readFileSync(new URL(`../drizzle/${file}`, import.meta.url), "utf8").replaceAll("--> statement-breakpoint", ""));
  const prepare = (sql: string) => { let bindings: unknown[] = []; const statement = { bind(...v: unknown[]) { bindings = v; return statement; }, async first() { return sqlite.prepare(sql).get(...bindings as never[]) || null; }, async all() { return { results: sqlite.prepare(sql).all(...bindings as never[]) }; }, async run() { return { meta: { changes: Number(sqlite.prepare(sql).run(...bindings as never[]).changes) } }; } }; return statement; };
  let chain: Promise<unknown> = Promise.resolve(); // пакеты запросов идут по одному (как в D1), иначе параллельные вызовы вложили бы транзакции
  const db = { prepare, batch(statements: ReturnType<typeof prepare>[]) { const run = chain.then(async () => { sqlite.exec("BEGIN"); try { const result = []; for (const statement of statements) result.push(await statement.run()); sqlite.exec("COMMIT"); return result; } catch (error) { sqlite.exec("ROLLBACK"); throw error; } }); chain = run.catch(() => undefined); return run; } } as unknown as D1Database;
  return { db, sqlite };
}

const T0 = new Date("2026-11-26T12:00:00Z"), at = (seconds: number) => new Date(T0.getTime() + seconds * 1000);
const unitOf = (ref: string): Unit => ({ id: ref, boundary: false, parts: [{ ref, original: "חרש בידי שמים", rashi: [{ ref: `Rashi/${ref}`, original: "פירוש" }], tosafot: [] }] });
const load = async (_t: string, page: string) => [1, 2, 3, 4].map((n) => unitOf(`${page}:${n}`));
function addArticle(sqlite: DatabaseSync, ref: string, status = "draft", translation = "глухой от рождения", updated = "2026-11-25T10:00:00Z") {
  sqlite.prepare("INSERT INTO articles (tractate,ref,title,translation,explanation,rashi_json,tosafot_json,provider,author_user_id,created_at,updated_at,status) VALUES ('Arakhin',?,?,?,?,?,?,?,?,?,?,?)")
    .run(ref, "Заглавие", translation, "Объяснение текста", JSON.stringify([{ ref: `Rashi/${ref}`, translation: "Перевод Раши", explanation: "Объяснение Раши" }]), "[]", "РОБОТ", "robot", updated, updated, status);
}
/** Проверяющий: отвечает по таблице (по умолчанию «замечаний нет»), считает вызовы. */
function reviewer(answer: (prompt: string, index: number) => string = () => JSON.stringify({ verdict: "ok", issues: [] }), delayMs = 60_000) {
  const sent: { id: string; prompt: string }[][] = [];
  const provider: BatchProvider = {
    name: "fake", label: "проверяющий (тест)", dryRun: false,
    async submit(requests) { sent.push(requests); return `fake-${sent.length}`; },
    async status(_id, info) { const elapsed = info.now.getTime() - new Date(info.submittedAt).getTime(); return elapsed >= delayMs ? { state: "completed", done: info.total, total: info.total } : { state: "processing", done: 0, total: info.total }; },
    async results(id, requests) { const batch = Number(id.replace(/\D/g, "")) - 1; return requests.map((request, index): BatchResult => ({ id: request.id, text: answer(request.prompt, batch * 100 + index), inputTokens: 1000, outputTokens: 200 })); },
  };
  return { provider, sent };
}
const issue = (over: Record<string, unknown> = {}) => ({ field: "translation", ref: "2a:1", quote_original: "חרש בידי שמים", quote_translation: "глухой от рождения", problem: "Не «от рождения», а по воле Небес", suggestion: "глухой по воле Небес", severity: "critical", ...over });

test("ответ проверяющего: замечания разбираются, мусор — ошибка, а не «замечаний нет»", () => {
  const ok = readCheckResponse({ verdict: "issues", issues: [issue(), issue({ severity: "minor", field: "nonsense" })] });
  assert.ok(ok.ok && ok.issues.length === 2 && ok.issues[0].state === "open" && ok.issues[1].field === "translation");
  assert.equal(severityOf(ok.ok ? ok.issues : []), "critical");
  assert.deepEqual(readCheckResponse({ verdict: "ok", issues: [] }), { ok: true, issues: [] });
  assert.equal(readCheckResponse({ verdict: "issues", issues: [] }).ok, false);
  assert.equal(readCheckResponse({ issues: [] }).ok, false);
  assert.equal(readCheckResponse([]).ok, false);
  assert.equal(readCheckResponse({ verdict: "issues", issues: [{ severity: "minor" }] }).ok, false);
  const closed = ok.ok ? ok.issues.map((item) => ({ ...item, state: "rejected" as const })) : [];
  assert.equal(severityOf(closed), "none");
});

test("задание проверки: оригинал и наша статья, формат ответа", () => {
  const prompt = buildCheckPrompt(unitOf("2a:1"), [{ ref: "2a:1", title: "Заглавие", translation: "глухой от рождения", explanation: "Объяснение", unit_ref: null, parts_json: "[]", rashi_json: JSON.stringify([{ ref: "Rashi/2a:1", translation: "Т", explanation: "О" }]), tosafot_json: "[]", updated_at: "x" }]);
  assert.match(prompt, /חרש בידי שמים/); assert.match(prompt, /глухой от рождения/); assert.match(prompt, /"verdict"/); assert.match(prompt, /Раши/);
  assert.match(prompt, /«а-», а не «ха-»/); assert.match(prompt, /Второзаконие → Дварим/); assert.match(prompt, /Моисей → Моше/);
});

test("очередь: проверяются только существующие статьи; повторно и идущие — пропускаются", async () => {
  const { db, sqlite } = database(); addArticle(sqlite, "2a:1"); addArticle(sqlite, "2a:2", "published");
  const first = await queueChecks(db, "Arakhin", ["2a:1", "2a:2", "2a:3"], { now: T0.toISOString() });
  assert.deepEqual(first, { queued: 2, skipped: 0, rest: 0 }); // 2a:3 статьи нет
  assert.deepEqual(await queueChecks(db, "Arakhin", ["2a:1"]), { queued: 0, skipped: 1, rest: 0 });
  assert.equal((await checkStates(db, "Arakhin"))["2a:1"].c, "k");
});

test("цикл: упаковано → обработка → результат с замечаниями; карта и список для перехода", async () => {
  const { db, sqlite } = database(); addArticle(sqlite, "2a:1"); addArticle(sqlite, "2a:2", "published"); addArticle(sqlite, "2a:3");
  await queueChecks(db, "Arakhin", ["2a:1", "2a:2", "2a:3"], { now: T0.toISOString() });
  const { provider, sent } = reviewer((_prompt, index) => index === 0 ? JSON.stringify({ verdict: "issues", issues: [issue()] }) : index === 1 ? JSON.stringify({ verdict: "ok", issues: [] }) : JSON.stringify({ verdict: "issues", issues: [issue({ severity: "minor" })] }));
  assert.deepEqual(await checkTick(db, { provider, load, now: T0 }), { submitted: 1, completed: 0, failed: 0 });
  assert.equal(sent[0].length, 3);
  assert.equal((await checkStates(db, "Arakhin"))["2a:1"].c, "g"); // обработка
  assert.deepEqual(await checkTick(db, { provider, load, now: at(30) }), { submitted: 0, completed: 0, failed: 0 }); // ещё идёт
  assert.deepEqual(await checkTick(db, { provider, load, now: at(61) }), { submitted: 0, completed: 1, failed: 0 });
  const states = await checkStates(db, "Arakhin");
  assert.deepEqual([states["2a:1"], states["2a:2"], states["2a:3"]], [{ c: "r", n: 1 }, { c: "c", n: 0 }, { c: "y", n: 1 }]);
  assert.deepEqual((await checkList(db, "Arakhin")).map((item) => [item.ref, item.severity]), [["2a:1", "critical"], ["2a:3", "minor"]]); // критические первыми
  assert.ok((await listLog(db)).some((row) => /замечаний 2 \(критических 1\)/.test(row.message)));
  assert.match((await getCheck(db, "Arakhin", "2a:1"))?.response ?? "", /"verdict":"issues"/); // полный ответ проверяющего сохранён
  assert.deepEqual(await checkTick(db, { provider, load, now: at(120) }), { submitted: 0, completed: 0, failed: 0 }); // результат принимается один раз
});

test("решения редактора: отклонить и «исправлю сам» закрывают замечание; все закрыты — статья «чисто»", async () => {
  const { db, sqlite } = database(); addArticle(sqlite, "2a:1");
  await queueChecks(db, "Arakhin", ["2a:1"], { now: T0.toISOString() });
  const { provider } = reviewer(() => JSON.stringify({ verdict: "issues", issues: [issue(), issue({ severity: "minor", quote_translation: "Объяснение" })] }));
  await checkTick(db, { provider, load, now: T0 }); await checkTick(db, { provider, load, now: at(61) });
  let info = await resolveIssue(db, "Arakhin", "2a:1", 1, "rejected");
  assert.equal(info?.severity, "minor"); // критическое закрыто, осталось мелкое
  info = await resolveIssue(db, "Arakhin", "2a:1", 2, "manual");
  assert.equal(info?.severity, "none");
  assert.equal((await checkStates(db, "Arakhin"))["2a:1"].c, "c");
  info = await resolveIssue(db, "Arakhin", "2a:1", 1, "open"); // можно вернуть
  assert.equal(info?.severity, "critical");
  assert.equal(await resolveIssue(db, "Arakhin", "2a:1", 99, "rejected"), null);
});

test("«принять правку»: цитата заменяется один раз, статья меняется, проверка остаётся актуальной", async () => {
  const { db, sqlite } = database(); addArticle(sqlite, "2a:1", "published");
  await queueChecks(db, "Arakhin", ["2a:1"], { now: T0.toISOString() });
  const { provider } = reviewer(() => JSON.stringify({ verdict: "issues", issues: [issue(), issue({ quote_translation: "нет такой цитаты" }), issue({ field: "rashi", ref: "Rashi/2a:1", quote_translation: "Перевод Раши", suggestion: "Точный перевод Раши" })] }));
  await checkTick(db, { provider, load, now: T0 }); await checkTick(db, { provider, load, now: at(61) });
  const done = await applyIssue(db, "Arakhin", "2a:1", 1, at(100).toISOString());
  assert.equal(done.ok, true);
  assert.equal((sqlite.prepare("SELECT translation FROM articles WHERE ref='2a:1'").get() as { translation: string }).translation, "глухой по воле Небес");
  assert.equal((sqlite.prepare("SELECT status FROM articles WHERE ref='2a:1'").get() as { status: string }).status, "published"); // статус не меняется
  assert.equal((await checkStates(db, "Arakhin"))["2a:1"].c, "r"); // остались два открытых, проверка не устарела
  const missing = await applyIssue(db, "Arakhin", "2a:1", 2);
  assert.equal(missing.ok, false);
  const rashi = await applyIssue(db, "Arakhin", "2a:1", 3, at(101).toISOString());
  assert.equal(rashi.ok, true);
  assert.match((sqlite.prepare("SELECT rashi_json FROM articles WHERE ref='2a:1'").get() as { rashi_json: string }).rashi_json, /Точный перевод Раши/);
});

test("правка статьи после проверки делает проверку устаревшей, а публикация — нет", async () => {
  const { db, sqlite } = database(); addArticle(sqlite, "2a:1");
  await queueChecks(db, "Arakhin", ["2a:1"], { now: T0.toISOString() });
  const { provider } = reviewer(() => JSON.stringify({ verdict: "ok", issues: [] }));
  await checkTick(db, { provider, load, now: T0 }); await checkTick(db, { provider, load, now: at(61) });
  sqlite.prepare("UPDATE articles SET status='published' WHERE ref='2a:1'").run(); // публикация
  assert.equal((await checkStates(db, "Arakhin"))["2a:1"].c, "c");
  sqlite.prepare("UPDATE articles SET translation='другой текст',updated_at='2026-11-26T13:00:00Z' WHERE ref='2a:1'").run(); // правка редактора
  assert.equal((await checkStates(db, "Arakhin"))["2a:1"], undefined);
  assert.equal((await getCheck(db, "Arakhin", "2a:1"))?.stale, true);
  assert.equal((await applyIssue(db, "Arakhin", "2a:1", 1)).ok, false);
  assert.equal((await queueChecks(db, "Arakhin", ["2a:1"])).queued, 1); // можно проверить заново
});

test("плохой ответ проверяющего — «проверка не удалась», повтор возвращает в очередь", async () => {
  const { db, sqlite } = database(); addArticle(sqlite, "2a:1"); addArticle(sqlite, "2a:2");
  await queueChecks(db, "Arakhin", ["2a:1", "2a:2"], { now: T0.toISOString() });
  const { provider } = reviewer((_prompt, index) => index === 0 ? "это не JSON" : JSON.stringify({ verdict: "ok", issues: [] }));
  await checkTick(db, { provider, load, now: T0 });
  assert.deepEqual(await checkTick(db, { provider, load, now: at(61) }), { submitted: 0, completed: 1, failed: 1 });
  const states = await checkStates(db, "Arakhin");
  assert.deepEqual([states["2a:1"].c, states["2a:2"].c], ["f", "c"]);
  assert.equal((await getCheck(db, "Arakhin", "2a:1"))?.response, "это не JSON"); // и неразобранный ответ виден целиком
  assert.equal((await queueChecks(db, "Arakhin", ["2a:1"])).queued, 1);
  assert.equal((await checkStates(db, "Arakhin"))["2a:1"].c, "k");
});

test("имитация проверок не делает, пустая очередь ничего не читает, потолок пакетов", async () => {
  const { db, sqlite } = database();
  const none = reviewer();
  assert.deepEqual(await checkTick(db, { provider: none.provider, load, now: T0 }), { submitted: 0, completed: 0, failed: 0 });
  for (let n = 1; n <= 40; n++) addArticle(sqlite, `${n + 1}a:1`);
  await queueChecks(db, "Arakhin", Array.from({ length: 40 }, (_, n) => `${n + 2}a:1`), { now: T0.toISOString() });
  assert.deepEqual(await checkTick(db, { provider: { ...none.provider, dryRun: true }, load, now: T0 }), { submitted: 0, completed: 0, failed: 0 });
  for (let i = 0; i < 4; i++) await checkTick(db, { provider: none.provider, load, now: T0 });
  assert.equal(none.sent.length, 2); // не больше двух пакетов одновременно
  assert.equal(none.sent[0].length, 15);
});

test("провайдер проверок: своя модель и свой провайдер из секретов", () => {
  assert.deepEqual(checkEnv({ ROBOT_PROVIDER: "openai", ROBOT_OPENAI_MODEL: "a" }), { ROBOT_PROVIDER: "openai", ROBOT_OPENAI_MODEL: "a" });
  const env = checkEnv({ ROBOT_PROVIDER: "openai", ROBOT_OPENAI_MODEL: "a", ROBOT_CHECK_PROVIDER: "anthropic", ROBOT_CHECK_MODEL: "b" });
  assert.equal(env.ROBOT_PROVIDER, "anthropic"); assert.equal(env.ROBOT_ANTHROPIC_MODEL, "b"); assert.equal(env.ROBOT_OPENAI_MODEL, "b");
});
