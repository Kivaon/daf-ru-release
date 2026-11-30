import { test } from "node:test";
import assert from "node:assert/strict";
import { lineBoxAt, type ZoomRect } from "../app/pdfZoomTarget.ts";

const word = (left: number, top: number, width = 40, height = 22): ZoomRect => ({ left, top, width, height });
// строка Гемары (крупная печать) посередине; Раши (мельче) слева и Тосафот справа на той же высоте, просветы между колонками малы
const gemara = [word(300, 100), word(345, 100), word(390, 100), word(435, 100)];
const rashi = [word(240, 102, 28, 18), word(272, 102, 28, 18)]; // вплотную к Гемаре (просвет меньше слова)
const tosafot = [word(480, 102, 28, 18), word(512, 102, 28, 18), word(544, 102, 28, 18)];
const all = [...gemara, ...rashi, ...tosafot];
const columns = [tosafot, rashi];

test("строка Гемары берётся по её словам, а не вместе с колонками комментариев", () => {
  const box = lineBoxAt(all, columns, 400, 110)!;
  assert.equal(box.left, 300);
  assert.equal(box.left + box.width, 475);
});

test("нажатие на Раши даёт ширину колонки Раши", () => {
  const box = lineBoxAt(all, columns, 255, 110)!;
  assert.equal(box.left, 240);
  assert.equal(box.left + box.width, 300);
});

test("нажатие на Тосафот даёт ширину колонки Тосафот", () => {
  const box = lineBoxAt(all, columns, 530, 110)!;
  assert.equal(box.left, 480);
  assert.equal(box.left + box.width, 572);
});

test("узкая строка Гемары у вставки комментария короче полной", () => {
  const narrow = [word(380, 130), word(425, 130)];
  const box = lineBoxAt([...all, ...narrow], columns, 400, 140)!;
  assert.equal(box.width, 85);
});

test("нажатие далеко от слов ничего не находит", () => {
  assert.equal(lineBoxAt(all, columns, 900, 600), null);
});
