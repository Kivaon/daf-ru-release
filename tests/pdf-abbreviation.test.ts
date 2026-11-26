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

import { wordHitZones, letterBand } from '../app/pdfWordOrder.ts';
test('зоны клика соседних строк стыкуются по середине зазора и не перекрываются', () => {
  const row = (top: number) => ({ word: 'x', left: 100, top, width: 30, height: 20.5 });
  const a = row(0), b = row(17.8), c = row(35.6);
  const zones = wordHitZones([a, b, c], [a, b, c]);
  const za = zones.get(a)!, zb = zones.get(b)!, zc = zones.get(c)!;
  assert.ok(Math.abs(za.top + za.height - zb.top) < 1e-9 && Math.abs(zb.top + zb.height - zc.top) < 1e-9);
  const band = letterBand(b);
  assert.ok(zb.top <= band.top && zb.top + zb.height >= band.bottom); // зона не уже полосы букв
  assert.ok(za.top >= a.top && za.top < letterBand(a).top); // у верхней строки соседа нет — выход за полосу ограничен
});
