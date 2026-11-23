/**
 * Фоновое наполнение словаря моделью Anthropic через Message Batches (скидка 50%, до 24 часов, комп можно выключить).
 *
 *   node --experimental-strip-types scripts/lexicon-batch.ts dry    <пакет.json> [--size 20]          # только посчитать, без ключа и денег
 *   node --experimental-strip-types scripts/lexicon-batch.ts submit <пакет.json> [--size 20] [--model claude-sonnet-5-5]
 *   node --experimental-strip-types scripts/lexicon-batch.ts status <id>
 *   node --experimental-strip-types scripts/lexicon-batch.ts collect <id>                              # проверка и сохранение черновиков
 *
 * Ключ берётся из переменной ANTHROPIC_API_KEY (вводится самим пользователем). submit тратит деньги.
 * collect пишет public/lexicon/auto-<имя>.json (черновики; seed загружает их в базу как draft)
 * и строки «что проверить» в analysis/lexicon/REVIEW-QUEUE.csv.
 */
import Anthropic from "@anthropic-ai/sdk";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ENTRY_SCHEMA, batchCost, chunk, letters, readPack, systemPrompt, userPrompt, validateEntries } from "./lexiconBatchCore.ts";

const root = new URL("..", import.meta.url).pathname;
const jobsDir = join(root, "tmp", "lexicon-batch");
const [command, target, ...rest] = process.argv.slice(2);
const option = (name: string, fallback: string) => { const at = rest.indexOf(`--${name}`); return at >= 0 && rest[at + 1] ? rest[at + 1] : fallback; };

function samples(): Record<string, unknown>[] {
  const dir = join(root, "public", "lexicon"), picked: Record<string, unknown>[] = [];
  for (const file of ["core-010.json", "core-011.json", "core-012.json", "core-013.json"]) {
    if (!existsSync(join(dir, file))) continue;
    const entries = (JSON.parse(readFileSync(join(dir, file), "utf8")) as { entries: Record<string, unknown>[] }).entries;
    picked.push(...entries.filter((entry) => (entry.ru as string[]).length >= 2).slice(0, 3), ...entries.filter((entry) => (entry.ru as string[]).length === 1).slice(0, 2));
  }
  return picked;
}

function known(): { ids: Set<string>; lemmas: Set<string> } {
  const dir = join(root, "public", "lexicon"), ids = new Set<string>(), lemmas = new Set<string>();
  for (const file of readdirSync(dir).filter((name) => /^(core|abbr|auto)-.*\.json$|^test\.json$/.test(name))) {
    for (const entry of (JSON.parse(readFileSync(join(dir, file), "utf8")) as { entries: { id: string; lemma: string; pos?: string }[] }).entries) {
      ids.add(entry.id);
      if (entry.pos !== "сокращение") lemmas.add(letters(entry.lemma));
    }
  }
  return { ids, lemmas };
}

function plan(file: string) {
  const { name, words } = readPack(JSON.parse(readFileSync(file, "utf8")));
  const model = option("model", "claude-sonnet-5-5"), size = Number(option("size", "20"));
  const system = systemPrompt(samples());
  const requests = chunk(words, size).map((part, index) => ({
    custom_id: `${name}-${String(index + 1).padStart(3, "0")}`,
    words: part.map((word) => word.form),
    params: {
      model, max_tokens: 16000, system,
      output_config: { effort: "medium" as const, format: { type: "json_schema" as const, schema: ENTRY_SCHEMA as unknown as Record<string, unknown> } },
      messages: [{ role: "user" as const, content: userPrompt(name, part) }],
    },
  }));
  return { name, model, requests };
}

const client = () => { if (!process.env.ANTHROPIC_API_KEY) { console.error("Не задан ANTHROPIC_API_KEY (задайте в терминале: export ANTHROPIC_API_KEY=…)"); process.exit(1); } return new Anthropic(); };

async function main() {
  if (command === "dry" || command === "submit") {
    if (!target) throw new Error("Укажите файл пакета");
    const { name, model, requests } = plan(target);
    const chars = requests.reduce((sum, request) => sum + request.params.system.length + String(request.params.messages[0].content).length, 0);
    const inputTokens = Math.round(chars / 2.5), outputTokens = requests.length * 9000;
    console.log(`пакет ${name}: запросов ${requests.length}, слов ${requests.reduce((sum, request) => sum + request.words.length, 0)}, модель ${model}`);
    console.log(`оценка: вход ≈ ${inputTokens} ток., выход ≈ ${outputTokens} ток. (с «размышлением»), стоимость ≈ $${batchCost(model, inputTokens, outputTokens) ?? "?"} (Batch, −50%)`);
    if (command === "dry") return;
    const batch = await client().messages.batches.create({ requests: requests.map(({ custom_id, params }) => ({ custom_id, params })) });
    mkdirSync(jobsDir, { recursive: true });
    writeFileSync(join(jobsDir, `${batch.id}.json`), JSON.stringify({ id: batch.id, name, model, createdAt: new Date().toISOString(), words: Object.fromEntries(requests.map((request) => [request.custom_id, request.words])) }, null, 1));
    console.log(`Отправлено. Номер задания: ${batch.id}\nМожно выключать компьютер. Завтра: status ${batch.id}, потом collect ${batch.id}`);
    return;
  }
  if (command === "status") {
    const batch = await client().messages.batches.retrieve(target!);
    console.log(batch.processing_status, JSON.stringify(batch.request_counts));
    return;
  }
  if (command === "collect") {
    const job = JSON.parse(readFileSync(join(jobsDir, `${target}.json`), "utf8")) as { name: string; model: string };
    const api = client();
    const batch = await api.messages.batches.retrieve(target!);
    if (batch.processing_status !== "ended") { console.log(`Ещё не готово: ${batch.processing_status} ${JSON.stringify(batch.request_counts)}`); return; }
    const taken = known(), accepted: ReturnType<typeof validateEntries>["ok"] = [], problems: string[] = [];
    let input = 0, output = 0;
    for await (const item of await api.messages.batches.results(target!)) {
      if (item.result.type !== "succeeded") { problems.push(`${item.custom_id}: ${item.result.type}`); continue; }
      const message = item.result.message;
      input += message.usage.input_tokens; output += message.usage.output_tokens;
      const block = message.content.find((part) => part.type === "text");
      if (message.stop_reason === "refusal" || !block || block.type !== "text") { problems.push(`${item.custom_id}: нет текста (${message.stop_reason})`); continue; }
      let parsed: unknown;
      try { parsed = JSON.parse(block.text); } catch { problems.push(`${item.custom_id}: ответ не JSON`); continue; }
      const { ok, rejected } = validateEntries(parsed, taken);
      accepted.push(...ok);
      for (const bad of rejected) problems.push(`${item.custom_id}/${bad.id}: ${bad.reason}`);
    }
    const out = join(root, "public", "lexicon", `auto-${job.name}.json`);
    const entries = accepted.map(({ doubt, root: rootLetters, note, lang, ...entry }) => ({ ...entry, ...(lang ? { lang } : {}), ...(rootLetters ? { root: rootLetters } : {}), ...(note ? { note } : {}) }));
    writeFileSync(out, JSON.stringify({ v: 1, status: `Черновик, написан ${job.model} через Batch, не проверен человеком (${job.name})`, entries }, null, 1));
    const queue = accepted.filter((entry) => entry.doubt);
    if (queue.length) appendFileSync(join(root, "analysis", "lexicon", "REVIEW-QUEUE.csv"), queue.map((entry) => [`auto:${job.name}`, entry.id, entry.lemma, `"${entry.doubt.replace(/"/g, "'")}"`, "с"].join(",")).join("\n") + "\n");
    console.log(`принято статей: ${accepted.length}, с сомнением (в очередь): ${queue.length}, проблем: ${problems.length}`);
    console.log(`токенов: вход ${input}, выход ${output}; стоимость ≈ $${batchCost(job.model, input, output) ?? "?"} (Batch)`);
    if (problems.length) console.log("Проблемы:\n" + problems.slice(0, 30).join("\n"));
    console.log(`Файл: ${out}\nДальше: npm run lexicon:seed:local (проверить локально), затем загрузка в боевую базу.`);
    return;
  }
  console.log("Команды: dry | submit | status | collect (см. шапку файла)");
}
main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exit(1); });
