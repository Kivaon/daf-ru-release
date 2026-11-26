import test from 'node:test';
import assert from 'node:assert/strict';
import { abbreviationMate } from '../app/pdfWordOrder.ts';

const box = (word: string, left: number, top = 100, width = 7.6) => ({ word, left, top, width, height: 20.5 });

test('две одиночные буквы вплотную в одной строке — сокращение: «א» справа, «ר» слева', () => {
  const aleph = box('א', 384.3), resh = box('ר', 370.1, 100, 8), words = [box('במים', 399.5, 100, 30), aleph, resh, box('פדת', 338.1, 100, 24)];
  const fromAleph = abbreviationMate(aleph, words), fromResh = abbreviationMate(resh, words);
  assert.equal(fromAleph?.first.word, 'א'); assert.equal(fromAleph?.second.word, 'ר');
  assert.deepEqual([fromResh?.first.word, fromResh?.second.word], ['א', 'ר']);
});
test('буквы далеко друг от друга, в разных строках или не одиночные — не склеиваются', () => {
  assert.equal(abbreviationMate(box('ת', 566.3), [box('ת', 566.3), box('א', 551.1 - 4)]), null); // просвет в целую букву (потерянная «נ»)
  assert.equal(abbreviationMate(box('א', 384.3), [box('א', 384.3), box('ר', 370.1, 120)]), null);
  assert.equal(abbreviationMate(box('אר', 384.3), [box('אר', 384.3), box('ר', 370.1)]), null);
});

import { letterBand } from '../app/pdfWordOrder.ts';
test('зона клика равна полосе букв (как подсветка): соседние строки не перекрываются', () => {
  const a = { left: 0, top: 0, width: 30, height: 20.5 }, b = { left: 0, top: 17.8, width: 30, height: 20.5 };
  assert.ok(letterBand(a).bottom <= letterBand(b).top + 3); // допуск: полоса лежит в нижней половине рамки
  assert.ok(letterBand(a).top > a.top && letterBand(a).bottom > a.top + a.height * .99);
});
