import assert from "node:assert/strict";
import test from "node:test";
import { batchCost, chunk, readPack, systemPrompt, userPrompt, validateEntries } from "../scripts/lexiconBatchCore.ts";

const entry = (over: Record<string, unknown> = {}) => ({ id: "ets", lemma: "עץ", pos: "сущ.", lang: "иврит", root: "", forms: ["עץ", "עצים"], ru: ["дерево"], note: "", doubt: "", ...over });
const taken = () => ({ ids: new Set<string>(["old"]), lemmas: new Set<string>(["מים"]) });

test("пакеты обоих видов приводятся к одному виду", () => {
  assert.equal(readPack({ tractate: "Bekhorot", words: [{ form: "מומא", count: 3, examples: [] }] }).words[0].form, "מומא");
  const stems = readPack({ from: 1, to: 2, stems: [{ stem: "אמר", count: 5, forms: [{ form: "אמר" }, { form: "ואמר" }], examples: [] }] });
  assert.deepEqual(stems.words[0].also, ["ואמר"]);
  assert.throws(() => readPack({}), /формат/);
});

test("запрос содержит слова и примеры, ответ режется на порции", () => {
  const text = userPrompt("Bekhorot", [{ form: "מומא", also: [], count: 49, examples: [{ at: "Bekhorot 2a:1", text: "בעל מום" }] }]);
  assert.match(text, /מומא/);
  assert.match(text, /Bekhorot 2a:1/);
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.match(systemPrompt([{ id: "x" }]), /Образцы готовых статей/);
});

test("проверка ответа: годные статьи принимаются, плохие отклоняются с причиной", () => {
  const result = validateEntries({ entries: [entry(), entry({ id: "ets", lemma: "גפן" }), entry({ id: "Bad Id", lemma: "אש" }), entry({ id: "mayim", lemma: "מים" }), entry({ id: "qq", lemma: "יד", ru: ['с "кавычкой"'] }), entry({ id: "old", lemma: "פה" })], }, taken());
  assert.deepEqual(result.ok.map((item) => item.id), ["ets", "ets-2", "old-2"], "повтор id получает суффикс");
  assert.deepEqual(result.rejected.map((item) => item.reason), ["id не латинский слаг", "такая лемма уже есть в словаре", "прямые кавычки в тексте"]);
  assert.equal(validateEntries({}, taken()).ok.length, 0);
});

test("цена Batch: половина списочной", () => {
  assert.equal(batchCost("claude-sonnet-5-5", 1_000_000, 1_000_000), 6);
  assert.equal(batchCost("неизвестная", 1, 1), null);
});
