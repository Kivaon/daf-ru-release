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

import { mergeSplitWords } from '../app/pdfWordOrder.ts';
const piece = (word: string, left: number, width: number, line = 5) => ({ word, left, top: 100, width, height: 20.5, line, font: 'f' });
test('слово, разорванное потерянной буквой («והש» + «י» → «והשני»), склеивается по сверке с Sefaria', () => {
  const words = [piece('אף', 449.7, 17), piece('הש', 417, 14.5), piece('י', 402.5, 7.2), piece('טמא', 362.6, 27.3)];
  const source = [{ raw: 'אף', norm: 'אף' }, { raw: 'השני', norm: 'השני' }, { raw: 'טמא', norm: 'טמא' }];
  const merged = mergeSplitWords(words, new Map([[0, new Set([0])], [1, new Set([1, 2])], [2, new Set([3])]]), source);
  assert.equal(merged.get(1), merged.get(2));
  assert.equal(merged.get(1)?.word, 'השני');
  assert.equal(merged.get(1)?.left, 402.5); assert.ok(Math.abs((merged.get(1)?.width ?? 0) - 29) < 1e-9);
  assert.equal(merged.get(0), undefined);
});
test('куски разных строк или с большой щелью не склеиваются', () => {
  const source = [{ raw: 'השני', norm: 'השני' }];
  assert.equal(mergeSplitWords([piece('הש', 417, 14.5), piece('י', 402.5, 7.2, 6)], new Map([[0, new Set([0, 1])]]), source).size, 0);
  assert.equal(mergeSplitWords([piece('הש', 417, 14.5), piece('י', 350, 7.2)], new Map([[0, new Set([0, 1])]]), source).size, 0);
});
test('слово без одной «נ» («חמן» вместо «נחמן») берётся из Sefaria; другое слово не подменяется', () => {
  const pieceWords = [piece('חמן', 546.6, 22.1), piece('בר', 500, 15)];
  const merged = mergeSplitWords(pieceWords, new Map([[0, new Set([0])], [1, new Set([1])]]), [{ raw: 'נחמן', norm: 'נחמן' }, { raw: 'בן', norm: 'בן' }]);
  assert.equal(merged.get(0)?.word, 'נחמן'); assert.equal(merged.get(0)?.left, 546.6);
  assert.equal(merged.get(1), undefined);
});
