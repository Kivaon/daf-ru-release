import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSuggestion, suggestEntry, suggestPrompt } from "../app/lexiconSuggest.ts";

const good = { lemma: "מעידו", pos: "глагол + суффикс", lang: "иврит", root: "ע־ו־ד", forms: ["מעידו"], ru: ["не принимают его свидетельство"], note: "«אין מעידו» — «не принимают»" };

test("промпт содержит слово, контексты и существующую статью", () => {
  const prompt = suggestPrompt({ word: "מעידו", contexts: ["אין מעידו אלא", "ב"], existing: { lemma: "מעידו" } });
  assert.ok(prompt.includes("Слово: מעידו") && prompt.includes("1. אין מעידו אלא") && prompt.includes("Сейчас в словаре"));
  assert.ok(!suggestPrompt({ word: "x", contexts: [] }).includes("Сейчас в словаре"));
});

test("ответ модели разбирается, обрамление кодом и текст вокруг не мешают", () => {
  const entry = parseSuggestion("Вот статья:\n```json\n" + JSON.stringify(good) + "\n```", "מעידו");
  assert.deepEqual(entry.forms, ["מעידו"]);
  assert.equal(entry.ru[0], "не принимают его свидетельство");
  assert.equal(entry.lang, "иврит");
});

test("слово всегда входит в формы, лишние кавычки в русском тексте убираются, у знака сокращения остаются", () => {
  const entry = parseSuggestion(JSON.stringify({ ...good, forms: [], ru: ['значит "так" и ר"ש'], lang: "неизвестно" }), "מעידו");
  assert.deepEqual(entry.forms, ["מעידו"]);
  assert.equal(entry.ru[0], "значит так и ר״ש");
  assert.equal(entry.lang, undefined);
});

test("плохие ответы отклоняются понятной ошибкой", () => {
  assert.throws(() => parseSuggestion("нет json", "מעידו"), /не вернула/);
  assert.throws(() => parseSuggestion("{не json}", "מעידו"), /JSON/);
  assert.throws(() => parseSuggestion(JSON.stringify({ ...good, ru: [] }), "מעידו"), /нет перевода/);
  assert.throws(() => parseSuggestion(JSON.stringify({ ...good, lemma: "abc" }), "מעידו"), /недопустимые/);
});

test("провайдер выбирается по секретам; ключ не попадает в ошибку", async () => {
  const calls: string[] = [];
  const ok = (body: unknown) => async (url: string) => { calls.push(url); return new Response(JSON.stringify(body), { status: 200 }); };
  const a = await suggestEntry({ ANTHROPIC_API_KEY: "k1" }, { word: "מעידו", contexts: [] }, ok({ content: [{ type: "text", text: JSON.stringify(good) }] }));
  assert.equal(a.lemma, "מעידו");
  const o = await suggestEntry({ OPENAI_API_KEY: "k2", ROBOT_OPENAI_MODEL: "m" }, { word: "מעידו", contexts: [] }, ok({ choices: [{ message: { content: JSON.stringify(good) } }] }));
  assert.equal(o.lemma, "מעידו");
  assert.ok(calls[0].includes("anthropic") && calls[1].includes("openai"));
  await assert.rejects(() => suggestEntry({}, { word: "x", contexts: [] }), /ключ/);
  const bad = async () => new Response(JSON.stringify({ error: { message: "bad key SECRET123 here" } }), { status: 401 });
  await assert.rejects(() => suggestEntry({ ANTHROPIC_API_KEY: "SECRET123" }, { word: "x", contexts: [] }, bad), (error: Error) => /401/.test(error.message) && !error.message.includes("SECRET123"));
});
