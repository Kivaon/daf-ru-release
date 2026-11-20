import { decodeWord, normalizeHebrew } from "./pdfCommentary.ts";

// «הדרן עלך …» (конец главы) и «… וסליקא לה מסכת …» (конец трактата) Sefaria держит
// последней репликой Гемары, но в печатном листе они набраны заголовком, крупнее
// основного текста. Отбор слов Гемары по высоте шрифта их теряет, а в сверке эти
// слова путаются с такими же словами начала следующей мишны («אלו מומין»). Поэтому
// строки заголовка берутся из PDF отдельно и отдаются реплике-формуле напрямую.
const HEADLINE_WORDS = new Set(["הדרן", "הדרנ", "וסליקא"]);
const MAX_EXTRA_HEIGHT = 8;
const MARKS = /[֑-ׇ]/g;
const MAX_FORMULA_WORDS = 30;

type PdfItem = { str: string; height: number; fontName: string; transform: number[] };

// Реплика Sefaria — формула конца главы или трактата (с огласовками и без).
export function isClosingFormula(text: string) {
  const plain = text.replace(MARKS, "").replace(/[׳'"״,.:;!?()\[\]–—-]/g, " ").replace(/\s+/g, " ").trim();
  return /^הדרן על[ךן](?: |$)/.test(plain) && plain.split(" ").length <= MAX_FORMULA_WORDS;
}

export function formulaWordCount(text: string) {
  return text.split(/\s+/).filter((word) => normalizeHebrew(word)).length;
}

// Строки PDF, составляющие печатный заголовок формулы: строка со словом «הדרן»/«וסליקא»
// и соседние строки того же шрифта и размера (заголовок может занимать две строки).
export function closingHeadlineItems<T extends PdfItem>(items: T[], gemaraHeight: number): Set<T> {
  const taller = items.filter((item) => item.height > gemaraHeight + .8 && item.height <= gemaraHeight + MAX_EXTRA_HEIGHT);
  const found = new Set<T>(taller.filter((item) => Array.from(item.str.matchAll(/\S+/g)).some((match) => HEADLINE_WORDS.has(normalizeHebrew(decodeWord(match[0]))))));
  let grown = found.size > 0;
  while (grown) {
    grown = false;
    for (const item of taller) {
      if (found.has(item)) continue;
      const near = [...found].some((seed) => item.fontName === seed.fontName && Math.abs(item.height - seed.height) < .5 && Math.abs(item.transform[5] - seed.transform[5]) <= seed.height * 2.2);
      if (near) { found.add(item); grown = true; }
    }
  }
  return found;
}
