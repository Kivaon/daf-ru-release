import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { robotTask } from "../app/robotModel.ts";
import { mockAnswer } from "../app/robotProvider.ts";
import type { Unit } from "../app/batchModel.ts";

const unit = (ref: string): Unit => ({ id: ref, boundary: false, parts: [{ ref, original: "אמר", rashi: [{ ref: `${ref}/r`, original: "פירוש" }], tosafot: [] }] });
const taskText = robotTask("Arakhin", [unit("3a:1"), unit("3a:2")]);

function run(command: string, args: string[], env: Record<string, string>): Promise<{ code: number | null; out: string }> {
  return new Promise((resolve) => { const child = spawn(command, args, { env: { ...process.env, ...env } }); let out = ""; child.stdout.on("data", (c) => { out += c; }); child.stderr.on("data", (c) => { out += c; }); child.on("close", (code) => resolve({ code, out })); });
}

test("локальный бот: берёт задание, переводит через (поддельный) Codex, сдаёт ответ и пишет в журнал", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bot-test-"));
  // поддельный codex: читает задание из stdin, пишет ответ (в обёртке Markdown) в файл после -o
  const answer = mockAnswer(taskText, 1);
  const fake = join(dir, "codex");
  writeFileSync(fake, `#!/usr/bin/env node\nconst fs=require('fs');const a=process.argv;const out=a[a.indexOf('-o')+1];let s='';process.stdin.on('data',c=>s+=c).on('end',()=>{fs.writeFileSync(out,'Вот ответ:\\n\`\`\`json\\n'+${JSON.stringify(answer)}+'\\n\`\`\`');fs.writeFileSync(${JSON.stringify(join(dir, "args.json"))},JSON.stringify({args:a.slice(2),prompt:s.slice(0,200)}));});\n`);
  chmodSync(fake, 0o755);
  writeFileSync(join(dir, "bot.env"), "ROBOT_BOT_SECRET=test-secret\n");
  const seen: { path: string; auth: string | undefined; body: Record<string, unknown> }[] = [];
  let claims = 0;
  const server = createServer((request, response) => {
    let raw = ""; request.on("data", (c) => { raw += c; }); request.on("end", () => {
      const body = raw ? JSON.parse(raw) : {}; seen.push({ path: request.url ?? "", auth: request.headers.authorization, body });
      response.setHeader("content-type", "application/json");
      if (request.url === "/api/robot/bot/claim") response.end(JSON.stringify(claims++ === 0 ? { id: 5, token: "t", tractate: "Arakhin", page: "3a", refs: ["3a:1", "3a:2"], attempt: 1, task: taskText } : { empty: true }));
      else if (request.url === "/api/robot/bot/submit") response.end(JSON.stringify({ saved: 2, results: [{ ref: "3a:1", ok: true }, { ref: "3a:2", ok: true }] }));
      else response.end(JSON.stringify({ ok: true }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  try {
    const { code, out } = await run("node", ["scripts/robot-codex-bot.mjs", "--max", "3", "--sleep", "0", "--perek", "3", "--tractate", "Arakhin"], { ROBOT_BOT_ENV: join(dir, "bot.env"), ROBOT_BASE_URL: `http://127.0.0.1:${port}`, CODEX_BIN: fake });
    assert.equal(code, 0, out);
    assert.ok(seen.every((call) => call.auth === "Bearer test-secret"));
    const claim = seen.find((call) => call.path.endsWith("/claim"))!;
    assert.deepEqual([claim.body.tractate, claim.body.perek, claim.body.leaseMinutes], ["Arakhin", 3, 45]);
    const submit = seen.find((call) => call.path.endsWith("/submit"))!;
    assert.equal(submit.body.tractate, "Arakhin");
    assert.equal(Array.isArray(JSON.parse(submit.body.answer as string)), true); // обёртка Markdown снята
    assert.equal(seen.filter((call) => call.path.endsWith("/submit")).length, 1);
    const logs = seen.filter((call) => call.path.endsWith("/log")).map((call) => String(call.body.message));
    assert.ok(logs.some((line) => /взято задание № 5/.test(line)) && logs.some((line) => /принято статей 2/.test(line)) && logs.some((line) => /ждущих заданий больше нет/.test(line)));
    const used = JSON.parse(readFileSync(join(dir, "args.json"), "utf8")) as { args: string[]; prompt: string };
    assert.ok(used.args.includes("--json") && used.args.includes("read-only") && used.args.at(-1) === "-");
    assert.match(used.prompt, /ТОЛЬКО JSON-массивом/);
  } finally { server.close(); }
});

test("локальный бот: зависший Codex обрывается по таймауту и задание повторяется", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bot-test-"));
  const answer = mockAnswer(taskText, 1), flag = join(dir, "first");
  const fake = join(dir, "codex");
  // первый запуск «зависает» (ничего не пишет), второй отвечает
  writeFileSync(fake, `#!/usr/bin/env node\nconst fs=require('fs');const a=process.argv;const out=a[a.indexOf('-o')+1];let s='';process.stdin.on('data',c=>s+=c).on('end',()=>{if(!fs.existsSync(${JSON.stringify(flag)})){fs.writeFileSync(${JSON.stringify(flag)},'1');setTimeout(()=>{},60000);return;}fs.writeFileSync(out,${JSON.stringify(answer)});});\n`);
  chmodSync(fake, 0o755);
  writeFileSync(join(dir, "bot.env"), "ROBOT_BOT_SECRET=test-secret\n");
  const seen: { path: string; body: Record<string, unknown> }[] = [];
  let claims = 0;
  const server = createServer((request, response) => {
    let raw = ""; request.on("data", (c) => { raw += c; }); request.on("end", () => {
      seen.push({ path: request.url ?? "", body: raw ? JSON.parse(raw) : {} });
      response.setHeader("content-type", "application/json");
      if (request.url === "/api/robot/bot/claim") response.end(JSON.stringify(claims++ === 0 ? { id: 7, token: "t", tractate: "Arakhin", page: "3a", refs: ["3a:1", "3a:2"], attempt: 1, task: taskText } : { empty: true }));
      else if (request.url === "/api/robot/bot/submit") response.end(JSON.stringify({ saved: 2, results: [] }));
      else response.end("{}");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  try {
    const { code, out } = await run("node", ["scripts/robot-codex-bot.mjs", "--max", "2", "--sleep", "0", "--timeout", "0.03", "--retries", "1", "--no-probe"], { ROBOT_BOT_ENV: join(dir, "bot.env"), ROBOT_BASE_URL: `http://127.0.0.1:${port}`, CODEX_BIN: fake });
    assert.equal(code, 0, out);
    assert.match(out, /не ответил за .* мин, повтор 1\/1/);
    assert.match(out, /принято статей 2 · \d+ с, попыток 2/);
    assert.equal(seen.filter((call) => call.path.endsWith("/submit")).length, 1);
  } finally { server.close(); }
});

test("бот без секрета не запускается и не обращается к сайту", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bot-test-"));
  const { code, out } = await run("node", ["scripts/robot-codex-bot.mjs"], { ROBOT_BOT_ENV: join(dir, "нет-файла.env"), ROBOT_BOT_SECRET: "" });
  assert.equal(code, 2); assert.match(out, /ROBOT_BOT_SECRET/);
});

test("лимиты Codex читаются из файла сессии: берётся последнее событие, кредиты видны", async () => {
  const { limitsFromRollout } = await import("../scripts/robot-codex-bot.mjs");
  const event = (five: number, credits: boolean) => JSON.stringify({ payload: { type: "token_count", rate_limits: { primary: { used_percent: five, resets_at: 1795438087 }, secondary: { used_percent: 24 }, credits: { has_credits: credits, balance: "476.4" } } } });
  const got = limitsFromRollout([event(90, true), "мусор", event(100, true)].join("\n"));
  assert.deepEqual(got, { five: 100, week: 24, fiveResets: 1795438087, credits: "476.4" });
  assert.equal(limitsFromRollout("нет событий"), null);
  assert.equal(limitsFromRollout(event(10, false))?.credits, null);
});
