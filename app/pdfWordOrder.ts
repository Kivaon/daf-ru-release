// Pure helpers for ordering words read from the Vilna PDF text layer.

// pdf.js returns real-Hebrew items in logical (right-to-left) order, so the first
// token of such an item stands at its right edge. Glyph-coded items arrive in
// visual (left-to-right) order and keep their natural offsets.
export function tokenLeft(left:number,width:number,textLength:number,index:number,tokenLength:number,logicalRtl:boolean){
  return logicalRtl?left+width*(1-(index+tokenLength)/textLength):left+width*(index/textLength);
}

// Group words into visual rows by baseline (a bold lead-in word sits about a point
// off its line and must not fall into a neighbouring row), then read each row right
// to left. `line` becomes the row number so one row is drawn as one highlight.

type Box = { left: number; top: number; width: number; height: number; word: string };

/** Слово, к которому «прилипла» вторая одиночная буква сокращения («א» + «ר» → «א״ר»): первая буква справа (иврит читается справа налево). */
export function abbreviationMate(rect: Box, words: Array<Box>): { first: Box; second: Box } | null {
  const single = (word: string) => /^[א-ת]$/.test(word);
  if (!single(rect.word)) return null;
  let best: { first: Box; second: Box; gap: number } | null = null;
  for (const other of words) {
    if (other === rect || !single(other.word) || Math.abs(other.top - rect.top) > 2) continue;
    const [first, second] = other.left > rect.left ? [other, rect] : [rect, other];
    const gap = first.left - (second.left + second.width);
    if (gap < -1 || gap > 0.85 * Math.max(first.width, second.width)) continue;
    if (!best || gap < best.gap) best = { first, second, gap };
  }
  return best;
}

/** Буквы строки занимают часть «рамки» слова из PDF (рамка — это квадрат шрифта): доля её высоты от верха (0) до базовой линии (1). */
export const LETTER_TOP = .48, LETTER_BOTTOM = 1.04;
type Rect = { left: number; top: number; width: number; height: number };
export const letterBand = (box: Rect) => ({ top: box.top + box.height * LETTER_TOP, bottom: box.top + box.height * LETTER_BOTTOM });

type SplitBox = Box & { line: number; font: string };

/**
 * В текстовом слое слово иногда разорвано на куски («והשני» → «והש» + «י»: буква «נ» потеряна и на её месте щель).
 * Если по сверке с текстом Sefaria несколько соседних слов листа в одной строке — это одно слово Sefaria и щель между
 * ними не больше потерянной буквы, они сливаются в одну рамку; слово берётся из Sefaria (с кавычкой сокращения).
 * Возвращает: индекс слова листа → общая рамка (одна и та же для всех кусков).
 */
export function mergeSplitWords<W extends SplitBox>(pdfWords: W[], matches: Map<number, Set<number>>, sourceWords: Array<{ raw: string; norm: string }>): Map<number, W> {
  const merged = new Map<number, W>();
  const letters = (word: string) => word.normalize("NFD").replace(/[^א-ת]/g, "").length;
  for (const [sourceIndex, indexes] of matches) {
    if (indexes.size === 1) {
      // слово целиком, но без одной «נ» («נחמן» → «חמן»): слово берётся из Sefaria, рамка остаётся
      const index = [...indexes][0], found = pdfWords[index].word.normalize("NFD").replace(/[^א-ת]/g, ""), norm = sourceWords[sourceIndex].norm;
      if (found && found !== norm && norm.length === found.length + 1 && [...norm].some((letter, at) => letter === "נ" && norm.slice(0, at) + norm.slice(at + 1) === found)) merged.set(index, { ...pdfWords[index], word: sourceWords[sourceIndex].raw });
      continue;
    }
    const sorted = [...indexes].sort((a, b) => a - b);
    // кусок должен лежать вплотную к предыдущему: подряд идущие слова листа, одна строка, щель не больше буквы
    const chain: number[] = [sorted[0]];
    for (const index of sorted.slice(1)) {
      const previous = pdfWords[chain.at(-1)!], current = pdfWords[index];
      const gap = previous.left - (current.left + current.width);
      if (index === chain.at(-1)! + 1 && previous.line === current.line && gap >= -2 && gap <= previous.height * .75) chain.push(index);
      else break;
    }
    if (chain.length < 2) continue;
    const source = sourceWords[sourceIndex];
    const have = chain.reduce((sum, index) => sum + letters(pdfWords[index].word), 0), want = source.norm.length;
    if (have < want - 2 || have > want + 1) continue;
    const parts = chain.map((index) => pdfWords[index]);
    const left = Math.min(...parts.map((part) => part.left)), right = Math.max(...parts.map((part) => part.left + part.width));
    const box = { ...parts[0], left, width: right - left, word: source.raw };
    chain.forEach((index) => merged.set(index, box));
  }
  return merged;
}
