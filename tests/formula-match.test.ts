import test from "node:test";
import assert from "node:assert/strict";
import { formulasAround, isFormulaFile, mergeFormulas, type Formula } from "../app/formulas.ts";

const base = { group: "", short: "", meaning: "м", role: "", scheme: "", examples: [], contrast: "", see: [], review: "", sources: [] };
const mk = (id: string, forms: string[]): Formula => ({ ...base, id, phrase: forms[0], forms });
const taama = mk("mai-taama", ["מאי טעמא"]);
const amar = mk("amar-rav", ["אמר רב", "רב אמר"]);
const kml = mk("kml", ["קא משמע לן", 'קמ"ל']);

test("клик по любому слову формулы находит её", () => {
  const line = "אמר רבי יוחנן מאי טעמא דרבי";
  assert.deepEqual(formulasAround(line, "מאי", [taama]).map((m) => m.formula.id), ["mai-taama"]);
  assert.deepEqual(formulasAround(line, "טַעְמָא", [taama]).map((m) => m.formula.id), ["mai-taama"]);
});

test("слово вне формулы её не вызывает", () => {
  assert.deepEqual(formulasAround("אמר רבי יוחנן מאי טעמא דרבי", "יוחנן", [taama, amar]), []);
});

test("приставка у первого слова допускается", () => {
  assert.equal(formulasAround("כדאמר רב הונא", "דאמר", [amar]).length, 0);
  assert.equal(formulasAround("ואמר רב הונא", "רב", [amar]).length, 1);
  assert.equal(formulasAround("דאמר רב הונא", "דאמר", [amar]).length, 1);
});

test("сокращение и огласовки", () => {
  assert.equal(formulasAround("קמ״ל דלא", "קמ״ל", [kml]).length, 1);
  assert.equal(formulasAround("קָא מַשְׁמַע לַן דלא", "מַשְׁמַע", [kml]).length, 1);
});

test("длинная форма идёт первой", () => {
  const long = mk("long", ["אמר רב הונא"]);
  const ids = formulasAround("אמר רב הונא אמר", "רב", [amar, long]).map((m) => m.formula.id);
  assert.deepEqual(ids, ["long", "amar-rav"]);
});

test("формат файла и слияние", () => {
  assert.equal(isFormulaFile({ v: 1, status: "", entries: [taama] }), true);
  assert.equal(isFormulaFile({ v: 2, entries: [] }), false);
  assert.equal(mergeFormulas([{ v: 1, status: "", entries: [taama] }, { v: 1, status: "", entries: [taama, amar] }]).length, 2);
});
