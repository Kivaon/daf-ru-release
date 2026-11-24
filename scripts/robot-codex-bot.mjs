#!/usr/bin/env node
// Локальный бот-переводчик: берёт задания у сайта, переводит их через Codex (ваша подписка ChatGPT, без API-ключа) и сдаёт ответы.
// Запуск:  node scripts/robot-codex-bot.mjs --perek 3 --tractate Arakhin --max 3
// Нужно: ~/.config/daf-ru/bot.env со строкой ROBOT_BOT_SECRET=… (создаётся командой из HANDOFF), вход в Codex через ChatGPT.
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const argv = process.argv.slice(2);
const option = (name, fallback) => { const i = argv.indexOf(`--${name}`); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : fallback; };
const maxTasks = Number(option("max", "1")), pause = Number(option("sleep", "3")), perek = option("perek") ? Number(option("perek")) : undefined, tractateOnly = option("tractate");
// --timeout N: минут на одну попытку Codex (по умолчанию 4), --retries N: повторов после таймаута (1), --debug: подробный разбор времени в ~/.config/daf-ru/bot-debug/
const attemptMs = Number(option("timeout", "4")) * 60 * 1000, retries = Number(option("retries", "1")), debug = argv.includes("--debug");
// --stop-at P: остановиться, когда использовано P% пятичасового лимита (по умолчанию 95; 0 — не проверять), чтобы Codex не уходил в оплаченные кредиты. --wait-reset: вместо остановки дождаться сброса окна и продолжить.
const stopAt = Number(option("stop-at", "95")), waitReset = argv.includes("--wait-reset");
const debugDir = join(homedir(), ".config", "daf-ru", "bot-debug");

const envFile = process.env.ROBOT_BOT_ENV || join(homedir(), ".config", "daf-ru", "bot.env");
const fileEnv = {};
if (existsSync(envFile)) for (const line of readFileSync(envFile, "utf8").split("\n")) { const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/); if (m) fileEnv[m[1]] = m[2].replace(/^["']|["']$/g, ""); }
const config = (name, fallback = "") => process.env[name] ?? fileEnv[name] ?? fallback;
const secret = config("ROBOT_BOT_SECRET"), base = config("ROBOT_BASE_URL", "https://daf-ru.com").replace(/\/$/, "");
const codex = config("CODEX_BIN", "/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex"), model = config("CODEX_MODEL");
if (!secret) { console.error(`Нет ROBOT_BOT_SECRET: создайте файл ${envFile} (см. инструкцию в HANDOFF).`); process.exit(2); }
if (!existsSync(codex)) { console.error(`Не найден Codex: ${codex}. Задайте CODEX_BIN.`); process.exit(2); }

const stamp = () => new Date().toLocaleTimeString("ru-RU");
async function api(path, body) {
  const response = await fetch(`${base}${path}`, { method: "POST", headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
  const text = await response.text();
  let data; try { data = JSON.parse(text); } catch { data = { error: text.slice(0, 200) }; }
  if (!response.ok) throw new Error(`${path}: ${response.status} ${data.error ?? ""}`.trim());
  return data;
}
async function note(level, message, where = {}) { console.log(`${stamp()} [${level}] ${message}`); try { await api("/api/robot/bot/log", { level, message: `Бот: ${message}`, ...where }); } catch { /* журнал на сайте необязателен */ } }

const PREFIX = "Ты переводчик учебных материалов. Работай без инструментов: не запускай команды, не читай и не пиши файлы. Выполни задание ниже и ответь ТОЛЬКО JSON-массивом, без Markdown и без пояснений до или после.\n\n";
/** Убирает обёртку ```json … ``` и всё вне внешнего массива. */
export function cleanAnswer(text) {
  let t = String(text ?? "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  const start = t.indexOf("["), end = t.lastIndexOf("]");
  return start >= 0 && end > start ? t.slice(start, end + 1) : t;
}
class LimitError extends Error {}
/** Остаток лимита Codex: берём из файла сессии (rollout), который Codex пишет сам; файл после чтения удаляем. */
function sessionFile(threadId) {
  if (!threadId) return "";
  const root = join(homedir(), ".codex", "sessions");
  for (const offset of [0, 1]) {
    const day = new Date(Date.now() - offset * 86400000), pad = (n) => String(n).padStart(2, "0");
    const dir = join(root, String(day.getFullYear()), pad(day.getMonth() + 1), pad(day.getDate()));
    try { const name = readdirSync(dir).find((file) => file.endsWith(`${threadId}.jsonl`)); if (name) return join(dir, name); } catch { /* нет папки */ }
  }
  return "";
}
export function limitsFromRollout(text) {
  let found = null;
  for (const line of String(text).split("\n")) {
    if (!line.includes('"rate_limits"')) continue;
    try { const limits = JSON.parse(line)?.payload?.rate_limits; if (limits?.primary) found = limits; } catch { /* битая строка */ }
  }
  return found ? { five: found.primary.used_percent, week: found.secondary?.used_percent, fiveResets: found.primary.resets_at, credits: found.credits?.has_credits ? found.credits.balance : null } : null;
}
function readLimits(threadId) {
  const file = sessionFile(threadId); if (!file) return null;
  try { return limitsFromRollout(readFileSync(file, "utf8")); } catch { return null; } finally { try { rmSync(file, { force: true }); } catch { /* ок */ } }
}
const pct = (value) => (typeof value === "number" ? `${Math.round(value * 10) / 10}%` : "?");
let lastLimits = null;
function limitsNote(limits) {
  if (!limits) return "";
  const diff = lastLimits && typeof limits.five === "number" ? ` (за задание: 5ч ${limits.five - lastLimits.five >= 0 ? "+" : ""}${Math.round((limits.five - lastLimits.five) * 10) / 10}, нед ${Math.round(((limits.week ?? 0) - (lastLimits.week ?? 0)) * 10) / 10 >= 0 ? "+" : ""}${Math.round(((limits.week ?? 0) - (lastLimits.week ?? 0)) * 10) / 10})` : "";
  lastLimits = limits;
  return ` · лимит использовано: 5ч ${pct(limits.five)}, неделя ${pct(limits.week)}${diff}${limits.credits ? `, кредитов на счёте ${Math.round(Number(limits.credits) * 10) / 10}` : ""}`;
}

/** true — можно продолжать; false — остановиться (лимит окна исчерпан). */
async function limitGate(limits, where) {
  if (!stopAt || !limits || typeof limits.five !== "number" || limits.five < stopAt) return true;
  const resetAt = (limits.fiveResets ?? 0) * 1000, when = resetAt ? new Date(resetAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }) : "через несколько часов";
  if (!waitReset || !resetAt) { await note("error", `остановлен: использовано ${pct(limits.five)} пятичасового лимита Codex (порог ${stopAt}%), чтобы не расходовать кредиты. Окно сбросится около ${when}.`, where); return false; }
  await note("info", `порог ${stopAt}% достигнут, жду сброса окна около ${when}`, where);
  await new Promise((resolve) => setTimeout(resolve, Math.max(60000, resetAt - Date.now() + 60000)));
  lastLimits = null; return true;
}
class TimeoutError extends Error {}
/** Одна попытка Codex. dbg — функция записи подробностей (в режиме --debug). */
function translate(task, dbg = () => {}) {
  const dir = mkdtempSync(join(tmpdir(), "daf-ru-bot-")), out = join(dir, "answer.txt");
  const args = ["exec", "--skip-git-repo-check", "--sandbox", "read-only", "-C", dir, "-o", out, "--json", ...(model ? ["-m", model] : []), "-"];
  return new Promise((resolve, reject) => {
    const t0 = Date.now(), since = () => `+${((Date.now() - t0) / 1000).toFixed(1)}s`;
    const child = spawn(codex, args, { stdio: ["pipe", "pipe", "pipe"] });
    let stderr = "", firstOut = false;
    child.stderr.on("data", (chunk) => { stderr = (stderr + chunk).slice(-4000); if (debug) dbg(`${since()} stderr: ${String(chunk).trim().slice(0, 500)}`); });
    let threadId = "", usage = null, buffer = "";
    child.stdout.on("data", (chunk) => {
      buffer += chunk; const lines = buffer.split("\n"); buffer = lines.pop() ?? "";
      for (const line of lines.filter(Boolean)) {
        let event = null; try { event = JSON.parse(line); } catch { /* не JSON */ }
        if (event?.type === "thread.started") threadId = event.thread_id ?? "";
        if (event?.type === "turn.completed") usage = event.usage ?? null;
        if (debug) { const type = event?.type ?? line.slice(0, 60); dbg(`${since()} ${firstOut ? "событие" : "первое событие"}: ${type}`); firstOut = true; }
      }
    });
    const timer = setTimeout(() => { child.kill("SIGKILL"); reject(new TimeoutError(`Codex не ответил за ${Math.round(attemptMs / 60000)} мин`)); }, attemptMs);
    child.on("error", (error) => { clearTimeout(timer); reject(error); });
    child.on("close", (code) => {
      clearTimeout(timer);
      try {
        const text = existsSync(out) ? readFileSync(out, "utf8") : "";
        if (code !== 0 || !text.trim()) throw (/usage limit|rate limit|try again|quota/i.test(stderr) ? new LimitError(`Лимит Codex: ${stderr.trim().split("\n").slice(-2).join(" ").slice(0, 200)}`) : new Error(`Codex завершился с кодом ${code}: ${stderr.trim().split("\n").slice(-2).join(" ").slice(0, 200)}`));
        resolve({ text: cleanAnswer(text), threadId, usage });
      } catch (error) { reject(error); } finally { rmSync(dir, { recursive: true, force: true }); }
    });
    child.stdin.end(PREFIX + task);
  });
}

async function main() {
  let done = 0, limited = false;
  if (!argv.includes("--no-probe")) {
    try { const probe = await translate("Ответь одним словом: ок. Это проверка связи, перевод не нужен.\n[]"); const base = readLimits(probe.threadId); if (base) { await note("info", `лимит Codex до начала${limitsNote(base).replace(" · лимит использовано:", "")}`, { tractate: tractateOnly, perek }); if (!(await limitGate(base, { tractate: tractateOnly, perek }))) return; } } catch { /* не критично */ }
  }
  await note("info", `запущен: до ${maxTasks} заданий${perek ? `, перек ${perek}` : ""}${tractateOnly ? `, ${tractateOnly}` : ""}`, { tractate: tractateOnly, perek });
  for (let i = 0; i < maxTasks; i++) {
    if (lastLimits && !(await limitGate(lastLimits, { tractate: tractateOnly, perek }))) break;
    const claim = await api("/api/robot/bot/claim", { tractate: tractateOnly, perek, leaseMinutes: 45 });
    if (claim.empty) { await note("info", "ждущих заданий больше нет", { tractate: tractateOnly, perek }); break; }
    const where = { tractate: claim.tractate };
    const label = `задание № ${claim.id} (${claim.page}: ${claim.refs[0]}${claim.refs.length > 1 ? "…" : ""})`;
    await note("info", `взято ${label}, перевод через Codex…`, where);
    let answer, spent = 0, attempts = 0, usage = null, limitText = "";
    const dbgFile = debug ? join(debugDir, `task-${claim.id}.log`) : "";
    if (debug) mkdirSync(debugDir, { recursive: true });
    const dbg = (line) => { if (dbgFile) appendFileSync(dbgFile, `${stamp()} ${line}\n`); };
    dbg(`задание ${claim.id}, статей ${claim.refs.length}, символов в задании ${claim.task.length}`);
    for (let attempt = 0; attempt <= retries; attempt++) {
      attempts = attempt + 1; const started = Date.now();
      dbg(`попытка ${attempts}`);
      try { const got = await translate(claim.task, dbg); answer = got.text; usage = got.usage; limitText = limitsNote(readLimits(got.threadId)); spent += Date.now() - started; break; }
      catch (error) {
        spent += Date.now() - started;
        if (error instanceof TimeoutError && attempt < retries) { await note("warn", `${label}: ${error.message}, повтор ${attempt + 1}/${retries}`, where); continue; }
        await note("error", `${label}: ${error.message}`, where);
        if (error instanceof LimitError) { await note("error", "остановлен: исчерпан лимит Codex. Продолжите позже (лимит сбрасывается каждые 5 часов).", where); limited = true; }
        break;
      }
    }
    if (limited) break;
    if (answer === undefined) continue; // задание вернётся в очередь по истечении аренды
    dbg(`готово за ${(spent / 1000).toFixed(1)} с, ответ ${answer.length} символов`);
    const result = await api("/api/robot/bot/submit", { tractate: claim.tractate, answer });
    const bad = (result.results ?? []).filter((item) => !item.ok);
    if (bad.length) await note("error", `${label}: принято ${result.saved ?? 0}, ошибки: ${bad.map((item) => `${item.ref || "ответ"}: ${item.error}`).join("; ").slice(0, 400)}`, where);
    else await note("ok", `${label}: принято статей ${result.saved ?? 0} · ${Math.round(spent / 1000)} с${attempts > 1 ? `, попыток ${attempts}` : ""}${usage ? ` · токенов ${usage.input_tokens}+${usage.output_tokens}` : ""}${limitText}`, where);
    done++;
    if (i < maxTasks - 1 && pause > 0) await new Promise((resolve) => setTimeout(resolve, pause * 1000));
  }
  await note("info", `завершён: сдано заданий ${done}`, { tractate: tractateOnly, perek });
}
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) main().catch(async (error) => { console.error(`${stamp()} [error] ${error.message}`); process.exit(1); });
