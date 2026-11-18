import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draftTermsVisible, formulaSpanAt, isDraftReview, publishedFormulas, type Formula } from '../app/formulas.ts';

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

test('границы оборота в списке слов блока: слово внутри, самая длинная форма, другие слова не задеты', () => {
  const formulas = [make('x', ['קא משמע לן'], 'черновик'), make('y', ['משמע'], 'черновик')];
  const words = ['הא', 'קא', 'משמע', 'לן', 'דאפילו'];
  const span = formulaSpanAt(words, 2, formulas);
  assert.deepEqual(span && [span.start, span.end, span.formula.id], [1, 3, 'x']);
  assert.equal(formulaSpanAt(words, 4, formulas), null);
  assert.equal(formulaSpanAt(words, 0, formulas), null);
});
