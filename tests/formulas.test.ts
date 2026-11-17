import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

type Example = { at: string; he: string; ru: string };
type Formula = { id: string; phrase: string; forms: string[]; group: string; short: string; meaning: string; role: string; scheme: string; examples: Example[]; contrast: string; see: string[]; review: string; sources: string[] };
type Formulas = { v: number; status: string; entries: Formula[] };

const names = readdirSync(new URL('../public/lexicon/', import.meta.url)).filter((name) => /^formulas-.*\.json$/.test(name)).sort();
const files = names.map((name) => JSON.parse(readFileSync(new URL(`../public/lexicon/${name}`, import.meta.url), 'utf8')) as Formulas);
const file: Formulas = { v: 1, status: '', entries: files.flatMap((item) => item.entries) };
const letters = (value: string) => value.replace(/[֑-ׇ]/g, '').replace(/[^א-ת]/g, '');

function segmentAt(at: string): string {
  const match = at.match(/^([A-Za-z ]+) (\d+[ab]):(\d+)$/);
  assert.ok(match, `адрес примера «${at}»`);
  const data = JSON.parse(readFileSync(new URL(`../public/text/${match[1].replace(/ /g, '_')}/${match[2]}.json`, import.meta.url), 'utf8')) as { segs: string[] };
  return data.segs[Number(match[3]) - 1] ?? '';
}

test('пилотные статьи-формулы заполнены полностью, id не повторяются', () => {
  assert.ok(files.length >= 1 && files.every((item) => item.v === 1));
  const ids = new Set<string>();
  for (const entry of file.entries) {
    assert.ok(!ids.has(entry.id), `повтор id ${entry.id}`);
    ids.add(entry.id);
    for (const field of ['phrase', 'group', 'short', 'meaning', 'role', 'scheme', 'contrast', 'review'] as const) assert.ok(entry[field].trim(), `${entry.id}: пустое поле ${field}`);
    assert.ok(entry.forms.length > 0 && entry.examples.length > 0 && entry.see.length > 0 && entry.sources.length > 0, entry.id);
  }
});

test('каждый пример действительно есть в тексте корпуса по указанному адресу и переведён', () => {
  for (const entry of file.entries) for (const example of entry.examples) {
    assert.ok(example.ru.trim(), `${entry.id}: нет перевода у ${example.at}`);
    assert.ok(letters(segmentAt(example.at)).includes(letters(example.he)), `${entry.id}: текста «${example.he.slice(0, 30)}…» нет в ${example.at}`);
  }
});

test('формы формулы встречаются хотя бы в одном из её примеров', () => {
  for (const entry of file.entries) {
    const all = entry.examples.map((example) => letters(example.he)).join(' ');
    assert.ok(entry.forms.some((form) => all.includes(letters(form))), `${entry.id}: ни одна форма не найдена в примерах`);
  }
});
