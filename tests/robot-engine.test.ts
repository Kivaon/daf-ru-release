import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { createTask, claimTask, mapStates, peekTask } from "../db/robotTaskStore.ts";
import { claimForBatch, limitsFromEnv, listLog, listRuns, nextWaveTasks, queuePaused, reserveBatch, runById, setQueuePaused } from "../db/robotRunStore.ts";
import { burstFromEnv, robotBusy, runBurst, runTick, startRun, stopRun } from "../app/robotEngine.ts";
import { taskForSelection } from "../app/robotService.ts";
import { anthropicProvider, mockAnswer, mockProvider, openaiProvider, providerFor, type BatchProvider } from "../app/robotProvider.ts";
import { robotTask } from "../app/robotModel.ts";
import type { Unit } from "../app/batchModel.ts";

function database() {
  const sqlite = new DatabaseSync(":memory:");
  for (const file of readdirSync(new URL("../drizzle/", import.meta.url)).filter((name) => name.endsWith(".sql")).sort()) sqlite.exec(readFileSync(new URL(`../drizzle/${file}`, import.meta.url), "utf8").replaceAll("--> statement-breakpoint", ""));
  const prepare = (sql: string) => { let bindings: unknown[] = []; const statement = { bind(...v: unknown[]) { bindings = v; return statement; }, async first() { return sqlite.prepare(sql).get(...bindings as never[]) || null; }, async all() { return { results: sqlite.prepare(sql).all(...bindings as never[]) }; }, async run() { return { meta: { changes: Number(sqlite.prepare(sql).run(...bindings as never[]).changes) } }; } }; return statement; };
  let chain: Promise<unknown> = Promise.resolve(); // пакеты запросов идут по одному (как в D1), иначе параллельные вызовы вложили бы транзакции
  const db = { prepare, batch(statements: ReturnType<typeof prepare>[]) { const run = chain.then(async () => { sqlite.exec("BEGIN"); try { const result = []; for (const statement of statements) result.push(await statement.run()); sqlite.exec("COMMIT"); return result; } catch (error) { sqlite.exec("ROLLBACK"); throw error; } }); chain = run.catch(() => undefined); return run; } } as unknown as D1Database;
  return { db, sqlite };
}
const unit = (ref: string): Unit => ({ id: ref, boundary: false, parts: [{ ref, original: "אמר", rashi: [{ ref: `${ref}/r`, original: "פירוש" }], tosafot: [] }] });
const refs = Array.from({ length: 12 }, (_, i) => `3a:${i + 1}`);
const units = refs.map(unit), load = async () => units;
const T0 = new Date("2026-11-22T12:00:00Z"), at = (seconds: number) => new Date(T0.getTime() + seconds * 1000);
// 6 заданий по 2 статьи
async function seed(db: D1Database) { for (let i = 0; i < 6; i++) await createTask(db, { tractate: "Arakhin", perek: 3, page: "3a", refs: [refs[i * 2], refs[i * 2 + 1]], taskText: robotTask("Arakhin", [units[i * 2], units[i * 2 + 1]]) }); }

test("запуск: задания перека переходят в запуск, ручной очереди они недоступны, на карте «ждёт отправки»", async () => {
  const { db } = database(); await seed(db);
  const created = await startRun(db, mockProvider(), { tractate: "Arakhin", perek: 3, waveSize: 2 }, T0.toISOString());
  assert.equal(created?.tasks, 6);
  assert.equal(await startRun(db, mockProvider(), { tractate: "Arakhin", perek: 3, waveSize: 2 }), null); // второй запуск того же перека нельзя
  assert.equal(await peekTask(db, "Arakhin", 3), null); // вручную взять нельзя
  assert.equal(await claimTask(db, "bot", T0), null); // боту тоже
  assert.match((await taskForSelection(db, load, "Arakhin", [], ["3a:1", "3a:2"])).reason!, /в запуске перека/); // и копированием по выделению
  const { states } = await mapStates(db, "Arakhin");
  assert.equal(states["3a:1"], "p");
});

test("волны: отправка, ожидание, приём (имитация проверяет ответ и ничего не сохраняет), ошибки в журнале, завершение", async () => {
  const { db, sqlite } = database(); await seed(db);
  const provider = mockProvider({ delayMs: 60_000 });
  await startRun(db, provider, { tractate: "Arakhin", perek: 3, waveSize: 2 }, T0.toISOString());
  assert.deepEqual(await runTick(db, { provider, load, now: T0 }), { submitted: 1, completed: 0, finished: 0 });
  let states = (await mapStates(db, "Arakhin")).states;
  assert.deepEqual([states["3a:1"], states["3a:4"], states["3a:5"]], ["w", "w", "p"]); // первая волна мигает (w), остальные ждут (p)
  assert.deepEqual(await runTick(db, { provider, load, now: at(30) }), { submitted: 1, completed: 0, finished: 0 }); // первая ещё обрабатывается: медленный пакет не держит вторую волну
  assert.equal((await listRuns(db, ""))[0].inFlight, 4);
  assert.deepEqual(await runTick(db, { provider, load, now: at(40) }), { submitted: 0, completed: 0, finished: 0 }); // на запуск не больше двух пакетов
  // идём по времени: волны одна за другой
  let total = { submitted: 2, completed: 0, finished: 0 };
  for (let sec = 61; sec <= 61 * 8; sec += 61) { const r = await runTick(db, { provider, load, now: at(sec) }); total = { submitted: total.submitted + r.submitted, completed: total.completed + r.completed, finished: total.finished + r.finished }; }
  assert.deepEqual(total, { submitted: 3, completed: 3, finished: 1 });
  const run = (await listRuns(db, ""))[0];
  assert.equal(run.status, "done");
  // имитация: статьи не сохранены, задания снова в ручной очереди, ответ №4 — с ошибкой
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM articles").get() as { n: number }).n, 0);
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_tasks WHERE status='queued' AND run_id IS NULL").get() as { n: number }).n, 6);
  assert.equal((sqlite.prepare("SELECT attempts FROM robot_tasks ORDER BY id LIMIT 1").get() as { attempts: number }).attempts, 0); // попытки имитации не копятся
  const log = await listLog(db);
  assert.ok(log.some((row) => row.level === "error" && /explanation|объяснение/i.test(row.message) && /имитация/.test(row.message)));
  assert.ok(log.some((row) => row.level === "ok" && /ответ верный/.test(row.message)));
  assert.match(log.at(-1)!.message, /Запуск завершён/);
  assert.ok((sqlite.prepare("SELECT SUM(ok_count) ok FROM robot_batches").get() as { ok: number }).ok >= 4);
});

test("остановка: ждущие задания возвращаются в ручную очередь, отправленные дорабатывают", async () => {
  const { db, sqlite } = database(); await seed(db);
  const provider = mockProvider({ delayMs: 60_000 });
  await startRun(db, provider, { tractate: "Arakhin", perek: 3, waveSize: 2 }, T0.toISOString());
  await runTick(db, { provider, load, now: T0 });
  assert.equal(await stopRun(db, 1, at(10).toISOString()), true);
  assert.equal((sqlite.prepare("SELECT status FROM robot_runs").get() as { status: string }).status, "stopping");
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_tasks WHERE status='queued' AND run_id IS NULL").get() as { n: number }).n, 4);
  await runTick(db, { provider, load, now: at(70) }); // первая волна дошла
  await runTick(db, { provider, load, now: at(71) });
  assert.equal((sqlite.prepare("SELECT status FROM robot_runs").get() as { status: string }).status, "stopped");
  assert.equal((await mapStates(db, "Arakhin")).states["3a:5"], "q");
});

test("потолок одновременных пакетов: четвёртый запуск ждёт", async () => {
  const { db, sqlite } = database();
  for (let perek = 1; perek <= 4; perek++) await createTask(db, { tractate: "Arakhin", perek, page: "3a", refs: [refs[perek]], taskText: robotTask("Arakhin", [units[perek]]) });
  const provider = mockProvider({ delayMs: 60_000 });
  for (let perek = 1; perek <= 4; perek++) await startRun(db, provider, { tractate: "Arakhin", perek, waveSize: 5 }, T0.toISOString());
  const first = await runTick(db, { provider, load, now: T0 });
  assert.equal(first.submitted, 3);
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_batches").get() as { n: number }).n, 3);
  const accepted = await runTick(db, { provider, load, now: at(61) }); // пакеты приняты; новая волна уходит уже следующим вызовом (экономия внешних запросов)
  assert.equal(accepted.submitted, 0);
  const next = await runTick(db, { provider, load, now: at(122) }); // освободилось место — уходит четвёртый
  assert.equal(next.submitted, 1);
});

test("настоящий режим: ответы сохраняются черновиками, плохой ответ повторяется и после трёх попыток помечается ошибкой", async () => {
  const { db, sqlite } = database(); await seed(db);
  // провайдер без имитации: задание № 2 всегда возвращает мусор, остальные — верные ответы
  const real: BatchProvider = { ...mockProvider({ delayMs: 0 }), name: "fake-real", dryRun: false,
    async results(_id, requests) { return requests.map((request) => ({ id: request.id, text: request.id === "task-2" ? "это не JSON" : mockAnswer(request.prompt, 1), inputTokens: 10, outputTokens: 20 })); } };
  await startRun(db, real, { tractate: "Arakhin", perek: 3, waveSize: 10 }, T0.toISOString());
  for (let i = 0; i < 12; i++) await runTick(db, { provider: real, load, now: at(i * 10) });
  const statuses = sqlite.prepare("SELECT id,status,attempts FROM robot_tasks ORDER BY id").all().map((row) => `${(row as { id: number }).id}:${(row as { status: string }).status}`);
  assert.deepEqual(statuses, ["1:done", "2:failed", "3:done", "4:done", "5:done", "6:done"]);
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM articles WHERE status='draft'").get() as { n: number }).n, 10); // 5 заданий × 2 статьи
  const log = await listLog(db);
  assert.ok(log.some((row) => /Повтор 1\/3/.test(row.message)) && log.some((row) => /Попытки исчерпаны/.test(row.message)));
  assert.equal((await listRuns(db, ""))[0].status, "done");
  assert.equal((await mapStates(db, "Arakhin")).states["3a:3"], "e"); // неудавшееся задание видно на карте красным
});

test("лимит внешних запросов: результаты пакета принимаются по несколько заданий за вызов, итоги складываются, волна уходит позже", async () => {
  const { db, sqlite } = database(); await seed(db);
  const real: BatchProvider = { ...mockProvider({ delayMs: 0 }), name: "fake-real", dryRun: false,
    async results(_id, requests) { return requests.map((request) => ({ id: request.id, text: mockAnswer(request.prompt, 1), inputTokens: 10, outputTokens: 20 })); } };
  await startRun(db, real, { tractate: "Arakhin", perek: 3, waveSize: 6 }, T0.toISOString());
  await runTick(db, { provider: real, load, now: at(0), tasksPerTick: 2 }); // отправка
  const done = () => (sqlite.prepare("SELECT COUNT(*) n FROM robot_tasks WHERE status='done'").get() as { n: number }).n;
  await runTick(db, { provider: real, load, now: at(10), tasksPerTick: 2 });
  assert.equal(done(), 2); // принято только 2 из 6, пакет ещё открыт
  assert.equal((sqlite.prepare("SELECT status FROM robot_batches").get() as { status: string }).status, "submitted");
  await runTick(db, { provider: real, load, now: at(20), tasksPerTick: 2 });
  await runTick(db, { provider: real, load, now: at(30), tasksPerTick: 2 });
  await runTick(db, { provider: real, load, now: at(40), tasksPerTick: 2 }); // закрытие пакета
  assert.equal(done(), 6);
  const batch = sqlite.prepare("SELECT status,ok_count,failed_count,input_tokens,output_tokens FROM robot_batches").get() as Record<string, unknown>;
  assert.deepEqual({ ...batch }, { status: "done", ok_count: 6, failed_count: 0, input_tokens: 60, output_tokens: 120 });
  assert.ok((await listLog(db)).some((row) => /Пакет получен: принято заданий 6, с ошибками 0; токенов: 60 на входе, 120 на выходе/.test(row.message)));
});

test("нехватка внешних запросов при приёме не сжигает попытки задания и не останавливает запуск", async () => {
  const { db, sqlite } = database(); await seed(db);
  const real: BatchProvider = { ...mockProvider({ delayMs: 0 }), name: "fake-real", dryRun: false,
    async results(_id, requests) { return requests.map((request) => ({ id: request.id, text: mockAnswer(request.prompt, 1) })); } };
  await startRun(db, real, { tractate: "Arakhin", perek: 3, waveSize: 6 }, T0.toISOString());
  await runTick(db, { provider: real, load, now: at(0) });
  let exhausted = true;
  const flaky = async (tractate: string, page: string) => { if (exhausted) throw new Error("Too many subrequests by single Worker invocation."); void tractate; void page; return units; };
  await runTick(db, { provider: real, load: flaky, now: at(10) });
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_tasks WHERE status='claimed'").get() as { n: number }).n, 6); // всё ещё в пакете
  assert.equal((sqlite.prepare("SELECT MAX(attempts) a FROM robot_tasks").get() as { a: number }).a, 1); // попытка только первая
  exhausted = false;
  for (let i = 2; i < 8; i++) await runTick(db, { provider: real, load: flaky, now: at(i * 10) });
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_tasks WHERE status='done'").get() as { n: number }).n, 6);
  assert.equal((await listRuns(db, ""))[0].status, "done");
});

test("два вызова одновременно: каждое задание пакета принимается один раз (без двойного учёта и ложных ошибок)", async () => {
  const { db, sqlite } = database(); await seed(db);
  const real: BatchProvider = { ...mockProvider({ delayMs: 0 }), name: "fake-real", dryRun: false,
    async results(_id, requests) { return requests.map((request) => ({ id: request.id, text: mockAnswer(request.prompt, 1), inputTokens: 10, outputTokens: 20 })); } };
  await startRun(db, real, { tractate: "Arakhin", perek: 3, waveSize: 6 }, T0.toISOString());
  await runTick(db, { provider: real, load, now: at(0) });
  for (let i = 1; i <= 6; i++) await Promise.all([runTick(db, { provider: real, load, now: at(i * 10), tasksPerTick: 6 }), runTick(db, { provider: real, load, now: at(i * 10), tasksPerTick: 6 }), runTick(db, { provider: real, load, now: at(i * 10), tasksPerTick: 6 })]);
  assert.deepEqual(sqlite.prepare("SELECT status,attempts FROM robot_tasks ORDER BY id").all().map((row) => `${(row as { status: string }).status}:${(row as { attempts: number }).attempts}`), Array(6).fill("done:1"));
  const batch = sqlite.prepare("SELECT ok_count,failed_count,input_tokens FROM robot_batches").get() as Record<string, number>;
  assert.deepEqual({ ...batch }, { ok_count: 6, failed_count: 0, input_tokens: 60 });
  assert.equal((await listLog(db)).filter((row) => /принято$/.test(row.message)).length, 6); // по одной строке на задание
});

test("пробный запуск: в запуск берутся только первые N заданий по порядку листов", async () => {
  const { db, sqlite } = database(); await seed(db);
  const created = await startRun(db, mockProvider(), { tractate: "Arakhin", perek: 3, waveSize: 10, limit: 2 }, T0.toISOString());
  assert.equal(created?.tasks, 2);
  assert.deepEqual(sqlite.prepare("SELECT id FROM robot_tasks WHERE run_id IS NOT NULL ORDER BY id").all().map((row) => (row as { id: number }).id), [1, 2]);
  assert.equal((await peekTask(db, "Arakhin", 3))?.id, 3); // остальные остаются в ручной очереди
});

test("OpenAI Batch: файл запросов, пакет, опрос, результаты", async () => {
  const calls: { method: string; url: string; auth: string | null; body?: unknown }[] = [];
  let polls = 0;
  const fake = async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET", headers = init.headers as Record<string, string>;
    calls.push({ method, url, auth: headers.authorization, body: init.body });
    const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
    if (url.endsWith("/files") && method === "POST") return json({ id: "file-in" });
    if (url.endsWith("/batches") && method === "POST") return json({ id: "batch-1" });
    if (url.endsWith("/batches/batch-1")) { polls++; return polls === 1 ? json({ status: "in_progress", request_counts: { total: 2, completed: 1, failed: 0 } }) : json({ status: "completed", output_file_id: "file-out", error_file_id: null, request_counts: { total: 2, completed: 2, failed: 0 } }); }
    if (url.endsWith("/files/file-out/content")) return new Response([
      JSON.stringify({ custom_id: "task-1", response: { status_code: 200, body: { choices: [{ message: { content: "[1]" } }], usage: { prompt_tokens: 100, completion_tokens: 200 } } } }),
      JSON.stringify({ custom_id: "task-2", response: { status_code: 400, body: { error: { message: "слишком длинный запрос" } } } }),
    ].join("\n"));
    return json({ error: { message: "нет такого" } }, 404);
  };
  const provider = openaiProvider({ OPENAI_API_KEY: "sk-test", ROBOT_OPENAI_MODEL: "model-x" }, fake);
  const id = await provider.submit([{ id: "task-1", prompt: "A" }, { id: "task-2", prompt: "B" }]);
  assert.equal(id, "batch-1");
  assert.ok(calls.every((call) => call.auth === "Bearer sk-test"));
  const form = calls[0].body as FormData;
  const lines = (await (form.get("file") as Blob).text()).split("\n").map((line) => JSON.parse(line));
  assert.deepEqual([lines[0].custom_id, lines[0].url, lines[0].body.model, lines[0].body.messages[0].content], ["task-1", "/v1/chat/completions", "model-x", "A"]);
  assert.equal(lines[0].body.messages.length, 1); // без system — только задание
  await provider.submit([{ id: "task-1", prompt: "A" }], "СТАНДАРТ");
  const withSystem = JSON.parse((await ((calls.filter((call) => call.url.endsWith("/files")).at(-1)!.body as FormData).get("file") as Blob).text()));
  assert.deepEqual(withSystem.body.messages.map((m: { role: string }) => m.role), ["system", "user"]);
  assert.equal(withSystem.body.messages[0].content, "СТАНДАРТ");
  assert.deepEqual(await provider.status(id, { submittedAt: "", total: 2, now: new Date() }), { state: "processing", done: 1, total: 2 });
  assert.equal((await provider.status(id, { submittedAt: "", total: 2, now: new Date() })).state, "completed");
  const results = await provider.results(id, [{ id: "task-1", prompt: "A" }, { id: "task-2", prompt: "B" }, { id: "task-3", prompt: "C" }]);
  assert.deepEqual(results.map((r) => [r.id, r.text ?? r.error, r.inputTokens]), [["task-1", "[1]", 100], ["task-2", "слишком длинный запрос", undefined], ["task-3", "провайдер не вернул ответ", undefined]]);
});

test("выбор провайдера: без ключа и модели запуск не уходит «в никуда»", async () => {
  assert.equal(providerFor({}).name, "mock");
  assert.match(providerFor({ ROBOT_PROVIDER: "openai" }).label, /OPENAI_API_KEY/);
  assert.match(providerFor({ ROBOT_PROVIDER: "openai", OPENAI_API_KEY: "k" }).label, /ROBOT_OPENAI_MODEL/);
  assert.equal(providerFor({ ROBOT_PROVIDER: "openai", OPENAI_API_KEY: "k", ROBOT_OPENAI_MODEL: "m" }).name, "openai");
  await assert.rejects(() => providerFor({ ROBOT_PROVIDER: "openai" }).submit([]), /OPENAI_API_KEY/);
});

test("Anthropic Message Batches: запросы, пакет, опрос, результаты", async () => {
  const calls: { method: string; url: string; headers: Record<string, string>; body?: string }[] = [];
  let polls = 0;
  const fake = async (url: string, init: RequestInit = {}) => {
    calls.push({ method: init.method ?? "GET", url, headers: init.headers as Record<string, string>, body: init.body as string | undefined });
    const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
    if (url.endsWith("/v1/messages/batches") && init.method === "POST") return json({ id: "msgbatch_1" });
    if (url.endsWith("/v1/messages/batches/msgbatch_1")) { polls++; return polls === 1 ? json({ processing_status: "in_progress", request_counts: { processing: 1, succeeded: 1 } }) : json({ processing_status: "ended", results_url: "https://api.anthropic.com/v1/messages/batches/msgbatch_1/results", request_counts: { processing: 0, succeeded: 1, errored: 1 } }); }
    if (url.endsWith("/results")) return new Response([
      JSON.stringify({ custom_id: "task-1", result: { type: "succeeded", message: { content: [{ type: "text", text: "[1]" }], usage: { input_tokens: 100, output_tokens: 200 } } } }),
      JSON.stringify({ custom_id: "task-2", result: { type: "errored", error: { error: { message: "перегрузка" } } } }),
    ].join("\n"));
    return json({ error: { message: "нет такого" } }, 404);
  };
  const provider = anthropicProvider({ ANTHROPIC_API_KEY: "sk-ant-test", ROBOT_ANTHROPIC_MODEL: "model-y", ROBOT_MAX_TOKENS: "4000" }, fake);
  const id = await provider.submit([{ id: "task-1", prompt: "A" }, { id: "task-2", prompt: "B" }]);
  assert.equal(id, "msgbatch_1");
  assert.ok(calls.every((call) => call.headers["x-api-key"] === "sk-ant-test" && call.headers["anthropic-version"] === "2023-06-01"));
  const sent = JSON.parse(calls[0].body!);
  assert.deepEqual([sent.requests[0].custom_id, sent.requests[0].params.model, sent.requests[0].params.max_tokens, sent.requests[0].params.messages[0].content], ["task-1", "model-y", 4000, "A"]);
  assert.deepEqual(await provider.status(id, { submittedAt: "", total: 2, now: new Date() }), { state: "processing", done: 1, total: 2 });
  assert.equal((await provider.status(id, { submittedAt: "", total: 2, now: new Date() })).state, "completed");
  const results = await provider.results(id, [{ id: "task-1", prompt: "A" }, { id: "task-2", prompt: "B" }]);
  assert.deepEqual(results.map((r) => [r.id, r.text ?? r.error, r.inputTokens]), [["task-1", "[1]", 100], ["task-2", "перегрузка", undefined]]);
  assert.match(providerFor({ ROBOT_PROVIDER: "anthropic" }).label, /ANTHROPIC_API_KEY/);
  assert.equal(providerFor({ ROBOT_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "k", ROBOT_ANTHROPIC_MODEL: "m" }).name, "anthropic");
});

test("проверка подключения: ключ и модель, понятные ошибки, без траты денег", async () => {
  const seen: string[] = [];
  const fake = async (url: string) => { seen.push(url); return url.endsWith("/models/good") ? new Response("{}") : new Response(JSON.stringify({ error: { message: "The model does not exist" } }), { status: 404 }); };
  assert.match(await openaiProvider({ OPENAI_API_KEY: "k", ROBOT_OPENAI_MODEL: "good" }, fake).check!(), /модель «good» доступна/);
  await assert.rejects(() => openaiProvider({ OPENAI_API_KEY: "k", ROBOT_OPENAI_MODEL: "bad" }, fake).check!(), /404.*does not exist/);
  await assert.rejects(() => openaiProvider({ ROBOT_OPENAI_MODEL: "good" }, fake).check!(), /OPENAI_API_KEY/);
  assert.ok(seen.every((url) => url.includes("/models/"))); // только чтение справочника моделей
  assert.match(await mockProvider().check!(), /имитация/);
});

test("сбой отправки волны: запуск останавливается, задания возвращаются в ручную очередь, в журнале подсказка про баланс", async () => {
  const { db, sqlite } = database(); await seed(db);
  const broken: BatchProvider = { ...mockProvider(), name: "broken", dryRun: false, async submit() { throw new Error("OpenAI 400: Billing hard limit has been reached"); } };
  await startRun(db, broken, { tractate: "Arakhin", perek: 3, waveSize: 2, limit: 3 }, T0.toISOString());
  await runTick(db, { provider: broken, load, now: at(1) });
  assert.equal((sqlite.prepare("SELECT status FROM robot_runs").get() as { status: string }).status, "stopped");
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_tasks WHERE run_id IS NOT NULL").get() as { n: number }).n, 0);
  assert.equal((await mapStates(db, "Arakhin")).states["3a:1"], "q"); // снова готовы к ручной работе
  assert.match((await listLog(db)).at(-1)!.message, /Billing hard limit.*Billing на сайте провайдера/);
});

test("самоисцеление: задания остановленного запуска освобождаются при очередном тике", async () => {
  const { db, sqlite } = database(); await seed(db);
  await startRun(db, mockProvider(), { tractate: "Arakhin", perek: 3, waveSize: 2 }, T0.toISOString());
  sqlite.exec("UPDATE robot_runs SET status='stopped'"); // запуск остановлен, а задания «застряли»
  assert.equal((await mapStates(db, "Arakhin")).states["3a:1"], "p");
  assert.deepEqual(await runTick(db, { provider: mockProvider(), load, now: at(180) }), { submitted: 0, completed: 0, finished: 0 }); // простой: проход почти ничего не делает
  assert.equal((await mapStates(db, "Arakhin")).states["3a:1"], "p"); // а самоисцеление идёт раз в 10 минут
  await runTick(db, { provider: mockProvider(), load, now: at(600) });
  assert.equal((await mapStates(db, "Arakhin")).states["3a:1"], "q");
});

// ——— очередь переков ———
const refs4 = Array.from({ length: 4 }, (_, i) => `4a:${i + 1}`);
const units4 = refs4.map(unit), loadBoth = async (_t: string, page: string) => (page === "4a" ? units4 : units);
async function seedBoth(db: D1Database) {
  await seed(db);
  for (let i = 0; i < 2; i++) await createTask(db, { tractate: "Arakhin", perek: 4, page: "4a", refs: [refs4[i * 2], refs4[i * 2 + 1]], taskText: robotTask("Arakhin", [units4[i * 2], units4[i * 2 + 1]]) });
}
const one = { runBatches: 2, maxBatches: 3, activeRuns: 1 };
const runsOf = (sqlite: DatabaseSync) => (sqlite.prepare("SELECT perek,status FROM robot_runs ORDER BY id").all() as { perek: number; status: string }[]).map((row) => ({ perek: row.perek, status: row.status }));

test("очередь переков: второй перек ждёт, пока первый не закончится, потом начинается сам; в журнале итог со скоростью", async () => {
  const { db, sqlite } = database(); await seedBoth(db);
  const provider = mockProvider({ delayMs: 60_000 });
  const first = await startRun(db, provider, { tractate: "Arakhin", perek: 3, waveSize: 2 }, T0.toISOString(), one);
  const second = await startRun(db, provider, { tractate: "Arakhin", perek: 4, waveSize: 2 }, T0.toISOString(), one);
  assert.equal(first?.queued, false); assert.equal(second?.queued, true);
  assert.deepEqual(runsOf(sqlite), [{ perek: 3, status: "active" }, { perek: 4, status: "queued" }]);
  assert.equal((await mapStates(db, "Arakhin")).states["4a:1"], "p"); // ждёт отправки
  assert.equal(await startRun(db, provider, { tractate: "Arakhin", perek: 4, waveSize: 2 }, T0.toISOString(), one), null); // повторно перек не ставится
  let sec = 0;
  for (; sec <= 61 * 12 && runsOf(sqlite)[0].status !== "done"; sec += 61) {
    await runTick(db, { provider, load: loadBoth, now: at(sec), limits: one });
    assert.equal(runsOf(sqlite)[1].status === "queued" || runsOf(sqlite)[0].status === "done", true, "второй не должен идти параллельно"); // пока первый идёт, второй в очереди
  }
  assert.equal(runsOf(sqlite)[0].status, "done");
  await runTick(db, { provider, load: loadBoth, now: at(sec + 61), limits: one });
  assert.equal(runsOf(sqlite)[1].status, "active"); // очередь двинулась сама
  for (let more = sec + 122; more <= sec + 61 * 14 && runsOf(sqlite)[1].status !== "done"; more += 61) await runTick(db, { provider, load: loadBoth, now: at(more), limits: one });
  assert.equal(runsOf(sqlite)[1].status, "done");
  const log = await listLog(db);
  assert.ok(log.some((row) => /В очередь: перек 4/.test(row.message)));
  assert.ok(log.some((row) => /Очередь: начат перек 4/.test(row.message)));
  assert.ok(log.some((row) => /Запуск завершён: перек 3 — принято заданий \d+.*заданий\/мин/.test(row.message)));
});

test("очередь: перек из очереди можно снять, его задания вернутся в ручную очередь; ждущие задания очереди не «лечатся»", async () => {
  const { db, sqlite } = database(); await seedBoth(db);
  const provider = mockProvider({ delayMs: 60_000 });
  await startRun(db, provider, { tractate: "Arakhin", perek: 3, waveSize: 2 }, T0.toISOString(), one);
  const queued = await startRun(db, provider, { tractate: "Arakhin", perek: 4, waveSize: 2 }, T0.toISOString(), one);
  await runTick(db, { provider, load: loadBoth, now: at(10), limits: one });
  await runTick(db, { provider, load: loadBoth, now: at(10 * 60), limits: one }); // «лечение» не трогает задания очереди
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_tasks WHERE run_id=?").get(queued!.run.id) as { n: number }).n, 2);
  assert.equal(await stopRun(db, queued!.run.id, at(20).toISOString()), true);
  assert.equal(runsOf(sqlite)[1].status, "stopped");
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_tasks WHERE perek=4 AND run_id IS NULL AND status='queued'").get() as { n: number }).n, 2);
  assert.equal(await stopRun(db, queued!.run.id), false); // повторно нельзя
});

test("очередь: ручная остановка идущего перека ставит очередь на паузу; «продолжить» запускает следующий", async () => {
  const { db, sqlite } = database(); await seedBoth(db);
  const provider = mockProvider({ delayMs: 60_000 });
  const first = await startRun(db, provider, { tractate: "Arakhin", perek: 3, waveSize: 2 }, T0.toISOString(), one);
  await startRun(db, provider, { tractate: "Arakhin", perek: 4, waveSize: 2 }, T0.toISOString(), one);
  assert.equal(await queuePaused(db), false);
  assert.equal(await stopRun(db, first!.run.id, at(5).toISOString()), true);
  assert.equal(await queuePaused(db), true);
  for (let sec = 10; sec <= 61 * 3; sec += 61) await runTick(db, { provider, load: loadBoth, now: at(sec), limits: one });
  assert.deepEqual(runsOf(sqlite).map((run) => run.status), ["stopped", "queued"]); // на паузе следующий не начался
  await setQueuePaused(db, false);
  await runTick(db, { provider, load: loadBoth, now: at(61 * 4), limits: one });
  assert.equal(runsOf(sqlite)[1].status, "active");
});

test("пределы параллельности берутся из секретов, неверные значения заменяются стандартными", () => {
  assert.deepEqual(limitsFromEnv({}), { runBatches: 2, maxBatches: 3, activeRuns: 1 });
  assert.deepEqual(limitsFromEnv({ ROBOT_RUN_BATCHES: "3", ROBOT_MAX_BATCHES: "4", ROBOT_ACTIVE_RUNS: "2" }), { runBatches: 3, maxBatches: 4, activeRuns: 2 });
  assert.deepEqual(limitsFromEnv({ ROBOT_RUN_BATCHES: "x", ROBOT_MAX_BATCHES: "0", ROBOT_ACTIVE_RUNS: "99" }), { runBatches: 2, maxBatches: 3, activeRuns: 1 });
  assert.equal(limitsFromEnv({ ROBOT_RUN_BATCHES: "5", ROBOT_MAX_BATCHES: "3" }).maxBatches, 5); // общий потолок не меньше, чем на запуск
});

test("пакетов на запуск и всего столько, сколько разрешено секретами", async () => {
  const { db, sqlite } = database(); await seed(db);
  const provider = mockProvider({ delayMs: 600_000 });
  await startRun(db, provider, { tractate: "Arakhin", perek: 3, waveSize: 1 }, T0.toISOString());
  const open = () => (sqlite.prepare("SELECT COUNT(*) n FROM robot_batches WHERE status IN ('submitting','submitted','processing')").get() as { n: number }).n;
  for (let i = 0; i < 6; i++) await runTick(db, { provider, load, now: at(i * 61), limits: { runBatches: 3, maxBatches: 4, activeRuns: 1 } });
  assert.equal(open(), 3); // три пакета на запуск (общий потолок 4 не достигнут)
  const second = database(); await seed(second.db);
  await startRun(second.db, provider, { tractate: "Arakhin", perek: 3, waveSize: 1 }, T0.toISOString());
  for (let i = 0; i < 6; i++) await runTick(second.db, { provider, load, now: at(i * 61) }); // по умолчанию — два
  assert.equal((second.sqlite.prepare("SELECT COUNT(*) n FROM robot_batches WHERE status IN ('submitting','submitted','processing')").get() as { n: number }).n, 2);
});

// ——— проходы внутри минуты ———
test("проходы внутри минуты: пакет, готовый через 25 секунд, принимается и следующая волна уходит в ту же минуту", async () => {
  const { db } = database(); await seed(db);
  const provider = mockProvider({ delayMs: 25_000 });
  await startRun(db, provider, { tractate: "Arakhin", perek: 3, waveSize: 2 }, T0.toISOString());
  let clock = T0.getTime(); const passAt: number[] = [];
  const passes = await runBurst(async (now) => { passAt.push((now!.getTime() - T0.getTime()) / 1000); await runTick(db, { provider, load, now }); }, () => robotBusy(db),
    { passes: 6, intervalMs: 10_000, sleep: async (ms) => { clock += ms; }, clock: () => new Date(clock) });
  assert.equal(passes, 6); assert.deepEqual(passAt, [0, 10, 20, 30, 40, 50]);
  const log = await listLog(db);
  assert.equal(log.filter((row) => /Волна: отправлено/.test(row.message)).length, 3); // две волны сразу (два слота) и третья после приёма первой — всё внутри одной минуты
  assert.equal(log.filter((row) => /Пакет получен/.test(row.message)).length >= 1, true);
  // по одному проходу в минуту: за те же две минуты уходит одна волна (второй проход только принимает результат)
  const single = database(); await seed(single.db);
  await startRun(single.db, provider, { tractate: "Arakhin", perek: 3, waveSize: 2 }, T0.toISOString());
  await runTick(single.db, { provider, load, now: at(0) }); await runTick(single.db, { provider, load, now: at(60) });
  assert.equal((await listLog(single.db)).filter((row) => /Волна: отправлено/.test(row.message)).length, 1);
});

test("проходы внутри минуты: без работы проход один; ошибка прохода не останавливает остальные; настройки из секретов", async () => {
  const { db } = database();
  let calls = 0, slept = 0;
  assert.equal(await runBurst(async () => { calls++; }, () => robotBusy(db), { passes: 5, sleep: async () => { slept++; } }), 1); // ни запусков, ни пакетов
  assert.deepEqual([calls, slept], [1, 0]);
  let n = 0;
  assert.equal(await runBurst(async () => { n++; if (n === 2) throw new Error("сбой"); }, async () => true, { passes: 4, sleep: async () => undefined }), 4);
  assert.equal(n, 4);
  assert.deepEqual(burstFromEnv({}), { passes: 5, intervalMs: 10_000 });
  assert.deepEqual(burstFromEnv({ ROBOT_BURST_PASSES: "1", ROBOT_BURST_SECONDS: "20" }), { passes: 1, intervalMs: 20_000 });
  assert.deepEqual(burstFromEnv({ ROBOT_BURST_PASSES: "99", ROBOT_BURST_SECONDS: "1" }), { passes: 5, intervalMs: 10_000 });
});

test("пакет, зависший на отправке, снимается через три минуты, задания возвращаются, запуск идёт дальше и завершается", async () => {
  const { db, sqlite } = database(); await seed(db);
  const provider = mockProvider({ delayMs: 30_000 });
  const created = await startRun(db, provider, { tractate: "Arakhin", perek: 3, waveSize: 2 }, T0.toISOString());
  // имитация оборванного вызова: пакет зарезервирован и задания взяты, но отправка так и не состоялась
  const run = (await runById(db, created!.run.id))!, wave = await nextWaveTasks(db, run.id, 2);
  const batchId = (await reserveBatch(db, run, wave.map((task) => task.id), wave.map((task) => ({ id: `task-${task.id}`, prompt: task.taskText })), T0.toISOString()))!;
  await claimForBatch(db, batchId, run.id, wave.map((task) => task.id), T0.toISOString());
  await runTick(db, { provider, load, now: at(60) }); // ещё не зависший: ждём
  assert.equal((sqlite.prepare("SELECT status FROM robot_batches WHERE id=?").get(batchId) as { status: string }).status, "submitting");
  await runTick(db, { provider, load, now: at(200) }); // больше трёх минут: снят
  assert.equal((sqlite.prepare("SELECT status FROM robot_batches WHERE id=?").get(batchId) as { status: string }).status, "failed");
  assert.equal((sqlite.prepare("SELECT COUNT(*) n FROM robot_tasks WHERE run_id=? AND status='claimed' AND batch_id=?").get(run.id, batchId) as { n: number }).n, 0);
  assert.ok((await listLog(db)).some((row) => /завис на отправке/.test(row.message)));
  for (let sec = 260; sec <= 260 + 61 * 14 && (await runById(db, run.id))!.status !== "done"; sec += 61) await runTick(db, { provider, load, now: at(sec) });
  assert.equal((await runById(db, run.id))!.status, "done"); // запуск не повис навсегда
});
