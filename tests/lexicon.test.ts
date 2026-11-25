import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildIndex, isLexicon, lookupWord, mergeLexicons, senseAt, type Lexicon } from '../app/lexicon.ts';
import { isVocalSide, letters, vocalFormsFor, type VocalSide } from '../app/vocalized.ts';
import { wordBounds } from '../app/wordAtPoint.ts';

const lexicon = JSON.parse(readFileSync(new URL('../public/lexicon/test.json', import.meta.url), 'utf8')) as Lexicon;
const index = buildIndex(lexicon);

test('the test dictionary file is well formed and its entries are unique and non-empty', () => {
  assert.ok(isLexicon(lexicon));
  const ids = new Set<string>();
  for (const entry of lexicon.entries) {
    assert.ok(!ids.has(entry.id), `повтор id ${entry.id}`);
    ids.add(entry.id);
    assert.ok(entry.ru.length > 0 && entry.ru.every((text) => text.trim()), entry.id);
    assert.ok(entry.forms.length > 0, entry.id);
    for (const form of entry.forms) assert.equal(form, letters(form), `${entry.id}: форма «${form}» должна быть без огласовок и знаков`);
    for (const sense of entry.ctx ?? []) assert.match(sense.at, /^[A-Za-z ]+ \d+[ab]:\d+$/, `${entry.id}: ${sense.at}`);
  }
});

test('malformed dictionaries are rejected', () => {
  assert.equal(isLexicon(null), false);
  assert.equal(isLexicon({ v: 2, status: 'x', entries: [] }), false);
  assert.equal(isLexicon({ v: 1, status: 'x', entries: [{ id: 'a', lemma: 'א', forms: [1], ru: ['x'] }] }), false);
  assert.equal(isLexicon({ v: 1, status: 'x', entries: [] }), true);
});

test('lookup finds exact forms, ignores niqqud and strips one prefix when needed', () => {
  assert.equal(lookupWord(index, 'הֶקְטֵר').entries[0].id, 'hektar');
  assert.equal(lookupWord(index, 'הקטר').via, null);
  const prefixed = lookupWord(index, 'וְאֵבָרִים');
  assert.equal(prefixed.entries[0].id, 'evarim');
  assert.equal(prefixed.via, 'ו + אברים');
  assert.equal(lookupWord(index, 'ולפניה').entries[0].id, 'lifnei');
  assert.equal(lookupWord(index, 'זזזזז').entries.length, 0);
  assert.equal(lookupWord(index, '').entries.length, 0);
});

test('a spelling that fits two entries returns both, so the card can show the candidates', () => {
  const ids = lookupWord(index, 'קרא').entries.map((entry) => entry.id).sort();
  assert.deepEqual(ids, ['kra-read', 'kra-verse']);
});

test('the meaning for a place is found only for the exact tractate and reply', () => {
  const entry = lookupWord(index, 'הקטר').entries[0];
  assert.match(senseAt(entry, 'Berakhot', '2a:5')!, /воскурение/);
  assert.equal(senseAt(entry, 'Bekhorot', '2a:5'), null);
  assert.equal(senseAt(entry, 'Berakhot', '2a:6'), null);
  assert.equal(senseAt(entry, 'Berakhot', undefined), null);
});

test('word boundaries: letters with niqqud form a word, punctuation and maqaf split it, inner quotes stay', () => {
  const text = 'הֶקְטֵר חֲלָבִים, אע"פ ר\' כל־דבר.';
  const at = (needle: string, shift = 1) => { const start = text.indexOf(needle) + shift; return wordBounds(text, start); };
  const slice = (b: { start: number; end: number } | null) => (b ? text.slice(b.start, b.end) : null);
  assert.equal(slice(at('הֶקְטֵר')), 'הֶקְטֵר');
  assert.equal(slice(at('חֲלָבִים')), 'חֲלָבִים');
  assert.equal(slice(at('אע"פ')), 'אע"פ');
  assert.equal(slice(at("ר'")), "ר'");
  assert.equal(slice(at('כל־דבר')), 'כל');
  assert.equal(slice(at('דבר')), 'דבר');
  assert.equal(slice(wordBounds(text, text.indexOf(','))), 'חֲלָבִים', 'запятая сразу после слова относится к слову слева');
  assert.equal(wordBounds('abc', 1), null);
  assert.equal(wordBounds('', 0), null);
});

test('vocalized forms of a word are listed from the reply first and without punctuation', () => {
  const side = JSON.parse(readFileSync(new URL('../public/vocal/Berakhot/2a.json', import.meta.url), 'utf8')) as VocalSide;
  assert.ok(isVocalSide(side));
  const forms = vocalFormsFor(side, letters('אקרא'), '2a:8');
  assert.ok(forms.length >= 1);
  assert.equal(forms[0].normalize('NFC'), 'אַקְּרָא'.normalize('NFC'));
  assert.deepEqual(vocalFormsFor(side, 'זזזז', '2a:8'), []);
  assert.deepEqual(vocalFormsFor(null, letters('אקרא')), []);
  assert.deepEqual(vocalFormsFor({ ...side, use: 'plain' }, letters('אקרא')), []);
  for (const form of vocalFormsFor(side, letters('בערבין'))) assert.ok(!/[.,:()]/.test(form));
});

const coreFiles = ['core-001.json', 'core-002.json', 'core-003.json', 'core-004.json', 'core-005.json', 'core-006.json', 'core-007.json', 'abbr-001.json'].map((name) => JSON.parse(readFileSync(new URL(`../public/lexicon/${name}`, import.meta.url), 'utf8')) as Lexicon);
const core = mergeLexicons(coreFiles);

test('the core dictionary (by frequency) is well formed: forms without niqqud, senses and contexts in the right format', () => {
  const ids = new Set<string>();
  for (const file of coreFiles) assert.ok(isLexicon(file));
  assert.equal(core.entries.length, coreFiles.reduce((sum, file) => sum + file.entries.length, 0), 'id в файлах основного словаря не повторяются');
  for (const entry of core.entries) {
    assert.ok(!ids.has(entry.id), `повтор id ${entry.id}`);
    ids.add(entry.id);
    assert.ok(entry.ru.length > 0 && entry.ru.every((text) => text.trim()), entry.id);
    assert.ok(entry.forms.length > 0 && entry.forms.every((form) => form === letters(form) && form.length > 0), entry.id);
    for (const sense of entry.ctx ?? []) assert.match(sense.at, /^[A-Za-z ]+ \d+[ab]:\d+$/, `${entry.id}: ${sense.at}`);
  }
});

test('merged dictionaries keep the first entry of a repeated id and look words up in both', () => {
  const merged = mergeLexicons([core, lexicon]);
  assert.ok(merged.entries.length > core.entries.length);
  assert.ok(merged.entries.some((entry) => entry.id === 'amar') && merged.entries.some((entry) => entry.id === 'taama'));
  assert.equal(new Set(merged.entries.map((entry) => entry.id)).size, merged.entries.length);
  const idx = buildIndex(merged);
  assert.ok(lookupWord(idx, 'דאמר').entries.some((entry) => entry.id === 'amar'));
  assert.ok(lookupWord(idx, 'ולא').entries.some((entry) => entry.id === 'lo'), 'приставка ו снимается');
  assert.ok(lookupWord(idx, 'חלבים').entries.length > 0, 'слова пробного словаря сохраняются');
});

import { hasAbbreviationMark, orderedEntries } from '../app/lexicon.ts';

test('сокращения: находятся по слову с кавычкой и с приставкой, у слова со знаком сокращения идут первыми', () => {
  const abbr = JSON.parse(readFileSync(new URL('../public/lexicon/abbr-001.json', import.meta.url), 'utf8')) as Lexicon;
  assert.ok(isLexicon(abbr) && abbr.entries.every((entry) => entry.pos === 'сокращение' && entry.expand));
  const all = buildIndex(mergeLexicons([core, abbr]));
  const sada = lookupWord(all, 'סד"א');
  assert.equal(sada.entries[0].expand, 'סלקא דעתך אמינא');
  const prefixed = lookupWord(all, 'ור"ש');
  assert.equal(prefixed.via, 'ו + רש');
  assert.equal(prefixed.entries.find((entry) => entry.pos === 'сокращение')?.expand, 'רבי שמעון');
  assert.ok(hasAbbreviationMark('סד"א') && hasAbbreviationMark("ר'") && hasAbbreviationMark('אע״פ') && !hasAbbreviationMark('אמר'));
  const al = lookupWord(all, 'א"ל').entries;
  assert.ok(al.length >= 2, 'слово «אל» и сокращение א"ל');
  assert.equal(orderedEntries(al, 'א"ל')[0].pos, 'сокращение');
  assert.notEqual(orderedEntries(al, 'אל')[0].pos, 'сокращение');
});

import { abbreviationsByExpansion, expansionKey } from '../app/lexicon.ts';
import { formulasEqual, type Formula } from '../app/formulas.ts';

const abbrFiles = ['abbr-001.json', 'abbr-002.json'].map((name) => JSON.parse(readFileSync(new URL(`../public/lexicon/${name}`, import.meta.url), 'utf8')) as Lexicon);
const everything = buildIndex(mergeLexicons([core, ...abbrFiles]));

test('сокращения второй части: приставки (до трёх), одна буква с апострофом, цифры и главы', () => {
  assert.ok(abbrFiles.every((file) => isLexicon(file) && file.entries.every((entry) => entry.pos === 'сокращение' && entry.expand)));
  const ids = new Set(abbrFiles.flatMap((file) => file.entries.map((entry) => entry.id)));
  assert.equal(ids.size, abbrFiles.reduce((sum, file) => sum + file.entries.length, 0));
  assert.equal(lookupWord(everything, 'ור"ת').entries[0].expand, 'רבינו תם');
  assert.equal(lookupWord(everything, 'דאפי\'').via, 'ד + אפי');
  assert.equal(lookupWord(everything, 'דבפ"ק').entries[0].expand, 'פרק קמא');
  assert.equal(lookupWord(everything, 'דר׳').entries[0].expand, 'רבי');
  assert.equal(lookupWord(everything, 'ה"ג').entries[0].expand, 'הכי גרסינן', '«ה"ג» — не «ה» + «ג׳»');
  assert.ok((lookupWord(everything, 'כ"א').entries.find((entry) => entry.pos === 'сокращение')?.ru[0].length ?? 0) > 0);
  assert.ok(lookupWord(everything, 'פ"ב').entries.some((entry) => entry.expand === 'פרק ב'));
});

test('сокращение связано со своей расшифровкой', () => {
  const byExpansion = abbreviationsByExpansion(everything);
  assert.ok((byExpansion.get(expansionKey('סלקא דעתך אמינא')) ?? []).some((entry) => entry.lemma === 'סד"א'));
  const term = { id: 't', phrase: 'סלקא דעתך אמינא', forms: ['סלקא דעתך אמינא'], group: 'g', short: 's', meaning: 'm', role: '', scheme: '', examples: [], contrast: '', see: [], review: 'черновик', sources: [] } as Formula;
  assert.equal(formulasEqual('סלקא דעתך אמינא', [term]).length, 1);
  assert.equal(formulasEqual('אמר מר', [term]).length, 0);
});

test('знак сокращения не отбрасывается: неизвестное сокращение не превращается в обычное слово', () => {
  const small = buildIndex({ v: 1, status: 't', entries: [
    { id: 'et', lemma: 'את', pos: 'частица', forms: ['את'], ru: ['знак прямого дополнения'] },
    { id: 'ab', lemma: 'ר"ת', pos: 'сокращение', forms: ['רת'], expand: 'רבינו תם', ru: ['рабейну Там'] },
  ] });
  assert.equal(lookupWord(small, 'וא"ת').entries.length, 0, 'не «ו» + «את»');
  assert.equal(lookupWord(small, 'ואת').entries[0].id, 'et', 'без знака приставка снимается как раньше');
  assert.equal(lookupWord(small, 'ור"ת').via, 'ו + רת');
  assert.equal(lookupWord(small, "ר'").entries.length, 0);
});

test('сокращения-цифры: в расшифровке гематрия, в значении число и пропись', () => {
  const all = [...abbrFiles.flatMap((file) => file.entries)];
  const twelve = all.find((entry) => entry.lemma === 'י"ב')!;
  assert.equal(twelve.expand, '10 + 2');
  assert.equal(twelve.ru[0], '12 (двенадцать)');
  const big = all.find((entry) => entry.lemma === 'תכ"ד')!;
  assert.equal(big.expand, '400 + 20 + 4');
  assert.equal(big.ru[0], '424 (четыреста двадцать четыре)');
  assert.ok(all.filter((entry) => /^\d/.test(entry.expand ?? '')).every((entry) => /^\d+ \([а-я ]+\)$/.test(entry.ru[0])));
});

test('буква с точкой сина не считается приставкой «ש» (וְשָׂמִים ≠ ו + ש + מים)', () => {
  const idx = buildIndex({ entries: [{ id: 'm', lemma: 'מים', pos: 'сущ.', forms: [], ru: ['вода'] }] } as unknown as Lexicon);
  assert.equal(lookupWord(idx, 'ושמים').via, 'וש + מים');
  assert.equal(lookupWord(idx, 'וְשָׂמִים').via, null);
});

test('короткая приставка предпочтительнее длинной («ושמים» = ו + שמים, не וש + מים)', () => {
  const idx = buildIndex({ entries: [
    { id: 'm', lemma: 'מים', pos: 'сущ.', forms: [], ru: ['вода'] },
    { id: 's', lemma: 'שמים', pos: 'сущ.', forms: [], ru: ['небо'] },
  ] } as unknown as Lexicon);
  assert.equal(lookupWord(idx, 'ושמים').via, 'ו + שמים');
});

test('слово без знака сокращения не превращается в приставку + сокращение («דנו» не «ד» + נ"ו = 56)', () => {
  const abbr = abbrFiles.flatMap((file) => file.entries);
  const all = buildIndex({ v: 1, status: '', entries: abbr });
  assert.ok(abbr.some((entry) => entry.lemma === 'נ"ו'));
  assert.equal(lookupWord(all, 'דנו').entries.length, 0);
  assert.equal(lookupWord(all, 'ונ"ו').entries[0]?.pos, 'сокращение');
});

import { matchesQuery, searchFields } from '../app/lexiconSearch.ts';

test('поиск по словарю одинаково находит слово с огласовками и без них', () => {
  const entry = searchFields('מעידו מעיד + ו не принимают его свидетельство אַתְּ', ['מעידו', 'מעידו']);
  assert.ok(matchesQuery(entry, 'מעידו'));
  assert.ok(matchesQuery(entry, 'מְעִידוֹ'));
  assert.ok(matchesQuery(entry, 'свидетельство'));
  assert.ok(matchesQuery(entry, 'את'), 'в тексте статьи стоит «אַתְּ» с огласовками');
  assert.ok(matchesQuery(entry, ''));
  assert.ok(!matchesQuery(entry, 'מעידות'));
  const abbr = searchFields('ל"א другая версия', ['ל"א']);
  assert.ok(matchesQuery(abbr, 'ל״א') && matchesQuery(abbr, 'ל"א') && matchesQuery(abbr, 'לא'));
  // короткий запрос не находит слова, где эти буквы просто внутри
  assert.ok(!matchesQuery(searchFields('слово', ['אלא']), 'לא'));
});
