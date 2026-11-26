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

/**
 * Зона клика по слову: полоса его букв, расширенная вверх и вниз до середины зазора до ближайших полос букв
 * в той же колонке (другие слова с пересекающимся по горизонтали положением). Зоны соседних строк не перекрываются
 * и не оставляют дыр. У крайней строки колонки (соседа нет) зона выходит за полосу не больше чем на долю высоты.
 */
export function wordHitZones<T extends Rect>(words: T[], page: Rect[]): Map<T, { top: number; height: number }> {
  const bands = page.map((box) => ({ box, ...letterBand(box) }));
  const zones = new Map<T, { top: number; height: number }>();
  for (const word of words) {
    const band = letterBand(word);
    const reach = word.height * .3;
    let above = band.top - reach, below = band.bottom + reach;
    for (const other of bands) {
      if (other.box === word) continue;
      const overlap = Math.min(word.left + word.width, other.box.left + other.box.width) - Math.max(word.left, other.box.left);
      if (overlap < Math.min(word.width, other.box.width) * .3) continue;
      if (other.bottom <= band.top + .5) above = Math.max(above, (other.bottom + band.top) / 2);
      else if (other.top >= band.bottom - .5) below = Math.min(below, (band.bottom + other.top) / 2);
    }
    zones.set(word, { top: above, height: below - above });
  }
  return zones;
}
