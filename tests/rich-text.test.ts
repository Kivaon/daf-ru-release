import { test } from 'node:test';
import assert from 'node:assert/strict';
import { richParts, withoutNiqqud } from '../app/richText.ts';

test('иврит в «ёлочках» выделяется жирным, перевод курсивом, обычный текст остаётся', () => {
  assert.deepEqual(richParts('«ר״א אומר» — «рабби Элиэзер говорит»'), [
    { kind: 'he', text: 'ר״א אומר' }, { kind: 'text', text: ' — ' }, { kind: 'tr', text: 'рабби Элиэзер говорит' },
  ]);
});

test('еврейские слова вне кавычек тоже жирные, а русские части остаются обычными', () => {
  assert.deepEqual(richParts('האומר — говорящий (ивр.)'), [
    { kind: 'he', text: 'האומר' }, { kind: 'text', text: ' — говорящий (ивр.)' },
  ]);
  assert.deepEqual(richParts('просто текст'), [{ kind: 'text', text: 'просто текст' }]);
  assert.deepEqual(richParts(''), []);
});

test('смешанное содержимое «ёлочек» не теряется', () => {
  assert.deepEqual(richParts('«ב־בית — в доме»'), [{ kind: 'text', text: '«ב־בית — в доме»' }]);
});

test('огласовки и знаки кантилляции снимаются', () => {
  assert.equal(withoutNiqqud('אוֹמֵר'), 'אומר');
  assert.equal(withoutNiqqud('אומר'), 'אומר');
});
