import { test } from 'node:test';
import assert from 'node:assert/strict';
import { richParts } from '../app/richText.ts';

const he = (text: string) => richParts(text).filter((part) => part.kind === 'he').map((part) => part.text);

test('«…» и «?» остаются внутри ивритского отрезка', () => {
  assert.deepEqual(he('как «למעוטי …»'), ['למעוטי …']);
  assert.deepEqual(he('и למעוטי … в тексте'), ['למעוטי …']);
  assert.deepEqual(he('вопрос מאי? дальше'), ['מאי?']);
  assert.deepEqual(he('схема … אמר רב'), ['… אמר רב']);
});

test('конец русского предложения не затягивается в иврит', () => {
  assert.deepEqual(he('сказал אמר רב.'), ['אמר רב']);
  assert.deepEqual(he('«אילימא א׳ … לא, אלא ב׳» — перевод'), ['אילימא א׳ … לא, אלא ב׳']);
});

test('цитата с русским и ивритом внутри делится по языкам', () => {
  const parts = richParts('«ты утверждаешь א׳, из чего видно?»');
  assert.ok(parts.some((part) => part.kind === 'he' && part.text.includes('א׳')));
  assert.ok(parts.some((part) => part.kind === 'text' && part.text.includes('ты утверждаешь')));
});
