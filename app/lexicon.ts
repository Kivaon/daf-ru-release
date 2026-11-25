/**
 * Словарь слов для подсказки по клику. Пока это тестовый набор (public/lexicon/test.json):
 * черновик на слова трёх тестовых листов, не проверенный редактором. Поиск по формам идёт по
 * буквам без огласовок; если точной формы нет, снимаются приставки.
 */
import { letters } from "./vocalized.ts";

export type LexSense = { at: string; ru: string };
export type LexEntry = {
  id: string;
  /** Основа слова (иврит/арамейский), как заголовок статьи. */
  lemma: string;
  pos?: string;
  /** Язык слова: иврит, арамейский или общее для обоих. У имён собственных не указывается. */
  lang?: "иврит" | "арам." | "оба";
  /** Корень (если есть), через дефис: «א־מ־ר». */
  root?: string;
  /** Написания без огласовок, которые ведут к этой статье. */
  forms: string[];
  ru: string[];
  note?: string;
  /** Для сокращений: полная запись, например «סלקא דעתך אמינא» (показывается как «= …»). */
  expand?: string;
  /** Значение в конкретном месте: at = «Трактат ref», например «Berakhot 2a:5». */
  ctx?: LexSense[];
};
/** Файлы словаря по порядку важности: основной (по частоте) раньше пробного. */
export const LEXICON_FILES = ["/lexicon/core-001.json", "/lexicon/core-002.json", "/lexicon/core-003.json", "/lexicon/core-004.json", "/lexicon/core-005.json", "/lexicon/core-006.json", "/lexicon/core-007.json", "/lexicon/core-008.json", "/lexicon/core-009.json", "/lexicon/test.json", "/lexicon/abbr-001.json", "/lexicon/abbr-002.json"];
export type Lexicon = { v: 1; status: string; entries: LexEntry[] };
export type LexIndex = Map<string, LexEntry[]>;
export type LexHit = { letters: string; entries: LexEntry[]; via: string | null };

export function isLexicon(value: unknown): value is Lexicon {
  if (!value || typeof value !== "object") return false;
  const lexicon = value as Partial<Lexicon>;
  return lexicon.v === 1 && typeof lexicon.status === "string" && Array.isArray(lexicon.entries)
    && lexicon.entries.every((entry) => !!entry && typeof entry.id === "string" && typeof entry.lemma === "string"
      && Array.isArray(entry.forms) && entry.forms.every((form) => typeof form === "string")
      && Array.isArray(entry.ru) && entry.ru.every((text) => typeof text === "string"));
}

/** Несколько файлов словаря как один: при повторе id побеждает файл, стоящий раньше в списке. */
export function mergeLexicons(files: Lexicon[]): Lexicon {
  const seen = new Set<string>();
  const entries: LexEntry[] = [];
  for (const file of files) for (const entry of file.entries) if (!seen.has(entry.id)) { seen.add(entry.id); entries.push(entry); }
  return { v: 1, status: files.map((file) => file.status).filter(Boolean).join(" · "), entries };
}

export function buildIndex(lexicon: Lexicon): LexIndex {
  const index: LexIndex = new Map();
  for (const entry of lexicon.entries) {
    for (const key of new Set([...entry.forms, entry.lemma].map(letters).filter(Boolean))) {
      const list = index.get(key) ?? [];
      if (!list.includes(entry)) list.push(entry);
      index.set(key, list);
    }
  }
  return index;
}

/** Одно- и двухбуквенные приставки, которые снимаются, если слова нет в таблице как есть. */
// Сначала короткие приставки: «ושמים» — это «ו» + «שמים» (небо), а не «וש» + «מים» (и что-то про воду)
const PREFIXES = ["ד", "ו", "ה", "ב", "כ", "ל", "מ", "ש", "וב", "ול", "ומ", "וש", "וה", "וד", "וכ"];

const ABBREVIATION_PREFIX_LETTERS = "ודהשלבכמ";

/** Номера (по буквам слова) тех букв, у которых в записи стоит точка сина (U+05C2). */
function sinDotPositions(word: string): Set<number> {
  const result = new Set<number>();
  let position = -1;
  for (const char of word) {
    if (/[\u05D0-\u05EA]/.test(char)) position++;
    else if (char === "\u05C2" && position >= 0) result.add(position);
  }
  return result;
}

export function lookupWord(index: LexIndex, word: string): LexHit {
  const key = letters(word);
  // слово со знаком сокращения («ור"ש», «דר׳», «ובפ"ק»): до трёх приставок, остаток — только статья-сокращение
  if (hasAbbreviationMark(word) && key) {
    const own = index.get(key);
    if (own?.some((entry) => entry.pos === "сокращение")) return { letters: key, entries: own, via: null };
    // остаток из одной буквы допустим только для буквы с апострофом («דר׳» = ד + ר׳), не для «ה"ג»
    const geresh = /[׳']$/.test(word.trim()) && !/["״]/.test(word);
    for (let size = 1; size <= 3 && size < key.length; size++) {
      const prefix = key.slice(0, size);
      if (![...prefix].every((letter) => ABBREVIATION_PREFIX_LETTERS.includes(letter))) break;
      const rest = key.slice(size);
      if (rest.length < 2 && !geresh) continue;
      const found = index.get(rest)?.filter((entry) => entry.pos === "сокращение");
      if (found && found.length > 0) return { letters: key, entries: found, via: `${prefix} + ${rest}` };
    }
    // знак сокращения нельзя отбрасывать: «וא"ת» — не «ו» + «את». Нет такого сокращения — значит, статьи нет.
    return { letters: key, entries: [], via: null };
  }
  const exact = index.get(key);
  if (exact) return { letters: key, entries: exact, via: null };
  const sinAt = sinDotPositions(word);
  for (const prefix of PREFIXES) {
    if (key.length - prefix.length < 2 || !key.startsWith(prefix)) continue;
    // приставка «ש» («который») пишется с шином; буква с точкой сина («וְשָׂמִים») — часть корня, а не приставка
    if (prefix.endsWith("ש") && sinAt.has(prefix.length - 1)) continue;
    // без знака сокращения «דנו» — это «ד» + «נו», а не «ד» + сокращение נ"ו (56): сокращения после приставки ищутся только у слова со знаком
    const found = index.get(key.slice(prefix.length))?.filter((entry) => entry.pos !== "сокращение");
    if (found?.length) return { letters: key, entries: found, via: `${prefix} + ${key.slice(prefix.length)}` };
  }
  return { letters: key, entries: [], via: null };
}

/** Знак сокращения в самом кликнутом слове: «סד"א», «ר'», «אע״פ». */
export function hasAbbreviationMark(word: string): boolean {
  return /[\u05D0-\u05EA]["״'׳]/.test(word);
}

/** Статьи слова: у слова со знаком сокращения сначала сокращения, иначе — после обычных слов. */
export function orderedEntries(entries: LexEntry[], word: string): LexEntry[] {
  const abbreviation = (entry: LexEntry) => entry.pos === "сокращение";
  const first = hasAbbreviationMark(word);
  return [...entries].sort((a, b) => Number(abbreviation(b)) * (first ? 1 : -1) - Number(abbreviation(a)) * (first ? 1 : -1));
}

/** Значение статьи для конкретного места; ищется точное совпадение «Трактат ref». */
export function senseAt(entry: LexEntry, tractate: string, ref: string | undefined): string | null {
  if (!ref) return null;
  return entry.ctx?.find((item) => item.at === `${tractate} ${ref}`)?.ru ?? null;
}

/** Расшифровка в виде ключа: буквы слов без огласовок через пробел. */
export const expansionKey = (text: string): string => text.split(/[\s/]+/).map(letters).filter(Boolean).join(" ");

/** Все сокращения словаря, сгруппированные по расшифровке («סלקא דעתך אמינא» → [סד"א]). Для связи «сокращение — статья расшифровки». */
export function abbreviationsByExpansion(index: LexIndex): Map<string, LexEntry[]> {
  const result = new Map<string, LexEntry[]>();
  const seen = new Set<string>();
  for (const list of index.values()) for (const entry of list) {
    if (entry.pos !== "сокращение" || !entry.expand || seen.has(entry.id)) continue;
    seen.add(entry.id);
    // расшифровка «А / Б» даёт две записи ключа: каждая ведёт к сокращению
    for (const part of entry.expand.split("/")) {
      const key = expansionKey(part);
      if (key) result.set(key, [...(result.get(key) ?? []), entry]);
    }
  }
  return result;
}
