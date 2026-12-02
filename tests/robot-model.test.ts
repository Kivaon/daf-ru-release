import assert from "node:assert/strict";
import test from "node:test";
import { readRobotResponse, robotTask } from "../app/robotModel.ts";
import type { Unit } from "../app/batchModel.ts";

const unit = (ref: string): Unit => ({ id: ref, boundary: false, parts: [{ ref, original: "אמר", rashi: [{ ref: `${ref}/r1`, original: "פירוש" }], tosafot: [] }] });
const good = (ref: string) => ({ ref, title: "Заголовок", explanation: "Объяснение", parts: [{ ref, translation: "Сказал" }], pages: [{ ref, rashi: [{ ref: `${ref}/r1`, translation: "Пояснение", explanation: "Смысл" }], tosafot: [] }] });

test("задание перечисляет статьи по порядку и просит JSON-массив", () => {
  const text = robotTask("Bekhorot", [unit("2a:1"), unit("2a:2")]);
  assert.match(text, /2 шт\./);
  assert.ok(text.indexOf("2a:1") < text.indexOf("2a:2"));
  assert.match(text, /JSON-массив/);
  assert.match(text, /Второзаконие → Дварим/); assert.match(text, /«а-», без «х»/); assert.match(text, /устойчивую русскую торанскую/); assert.match(text, /сын Йосефа/); assert.match(text, /Машиах бен Давид/);
});

test("каждая статья ответа проверяется отдельно", () => {
  const units = [unit("2a:1"), unit("2a:2"), unit("2a:3")];
  const bad = { ...good("2a:2"), title: undefined, pages: [{ ref: "2a:2", rashi: [{ ref: "2a:2/r1", translation: "", explanation: "" }], tosafot: [] }] };
  const results = readRobotResponse(units, [good("2a:1"), bad]);
  assert.deepEqual(results.map((r) => [r.ref, r.ok]), [["2a:1", true], ["2a:2", false], ["2a:3", false]]);
  assert.match((results[1] as { error: string }).error, /Не заполнено/);
  assert.match((results[2] as { error: string }).error, /нет в ответе/);
});

test("чужая и повторная статьи отклоняются, ответ не массив — ошибка", () => {
  const units = [unit("2a:1")];
  const results = readRobotResponse(units, [good("2a:1"), good("2a:1"), good("9b:9")]);
  assert.deepEqual(results.map((r) => r.ok), [true, false, false]);
  assert.throws(() => readRobotResponse(units, { title: "x" }), /массив/);
  assert.equal(readRobotResponse(units, { articles: [good("2a:1")] })[0].ok, true);
});
