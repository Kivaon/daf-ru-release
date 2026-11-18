import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draftTermsVisible, isDraftReview, publishedFormulas, type Formula } from '../app/formulas.ts';

const make = (id: string, forms: string[], review: string): Formula => ({ id, phrase: forms[0], forms, group: 'g', short: 's', meaning: 'm', role: '', scheme: '', examples: [], contrast: '', see: [], review, sources: [] });

test('черновики видны только на тестовом адресе или по флагу', () => {
  const list = [make('a', ['מאי טעמא'], 'черновик'), make('b', ['אי הכי'], 'проверено')];
  assert.deepEqual(publishedFormulas(list, false).map((item) => item.id), ['b']);
  assert.equal(publishedFormulas(list, true).length, 2);
  assert.ok(isDraftReview('черновик') && isDraftReview('') && !isDraftReview('проверено'));
  assert.equal(draftTermsVisible({ hostname: 'localhost', search: '' }), true);
  assert.equal(draftTermsVisible({ hostname: 'daf-ru.kivaon.workers.dev', search: '' }), false);
  assert.equal(draftTermsVisible({ hostname: 'daf-ru.kivaon.workers.dev', search: '?terms=draft' }), true);
  assert.equal(draftTermsVisible({ hostname: 'daf-ru.kivaon.workers.dev', search: '', storage: { getItem: () => '1' } }), true);
});

import { cleanWord } from '../app/wordAtPoint.ts';

test('знаки препинания у кликнутого слова отбрасываются', () => {
  assert.equal(cleanWord('מעריכין.'), 'מעריכין');
  assert.equal(cleanWord('עלי:'), 'עלי');
  assert.equal(cleanWord('נדר)נ'), 'נדר');
  assert.equal(cleanWord('(ו)נדר,'), 'ו');
  assert.equal(cleanWord('אע"פ'), 'אע"פ');
  assert.equal(cleanWord('נֶ֫דֶר:'), 'נֶ֫דֶר');
  assert.equal(cleanWord("ר'"), "ר'");
  assert.equal(cleanWord('סד"א.'), 'סד"א');
});
