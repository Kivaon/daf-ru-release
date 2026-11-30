export type ZoomRect = { left: number; top: number; width: number; height: number };

const keyOf = (word: ZoomRect) => `${Math.round(word.left)}:${Math.round(word.top)}`;
const distance = (word: ZoomRect, x: number, y: number) => {
  const dx = x < word.left ? word.left - x : x > word.left + word.width ? x - word.left - word.width : 0;
  const dy = y < word.top ? word.top - y : y > word.top + word.height ? y - word.top - word.height : 0;
  return Math.hypot(dx, dy * 1.5);
};
const extent = (part: ZoomRect[]): ZoomRect => {
  const left = Math.min(...part.map((word) => word.left)), right = Math.max(...part.map((word) => word.left + word.width));
  const top = Math.min(...part.map((word) => word.top)), bottom = Math.max(...part.map((word) => word.top + word.height));
  return { left, top, width: right - left, height: bottom - top };
};

/**
 * Строка листа, на которую нажали.
 * Слово из колонки Раши или Тосафот: строка этой колонки (колонки уже разделены по листу, поэтому соседняя колонка не присоединяется).
 * Слово Гемары: слова того же размера печати в той же строке, идущие подряд. Колонка Гемары не прямоугольная (она то расширяется,
 * то сужается вокруг комментариев), так что у каждой строки своя ширина.
 * Рядом со словом нет — null.
 */
export function lineBoxAt(words: ZoomRect[], columns: ZoomRect[][], x: number, y: number): ZoomRect | null {
  let best: ZoomRect | null = null, bestDistance = Infinity;
  for (const word of words) {
    const d = distance(word, x, y);
    if (d < bestDistance) { bestDistance = d; best = word; }
  }
  if (!best || bestDistance > Math.max(24, best.height * 1.5)) return null;
  const size = best.height, middle = best.top + size / 2, key = keyOf(best);
  const sameRow = (word: ZoomRect) => Math.abs(word.top + word.height / 2 - middle) < size * 0.6;
  const column = columns.find((words) => words.some((word) => keyOf(word) === key));
  if (column) return extent(column.filter(sameRow));
  const inColumns = new Set(columns.flatMap((words) => words.map(keyOf)));
  const row = words
    .filter((word) => sameRow(word) && word.height > size * 0.88 && word.height < size * 1.14 && !inColumns.has(keyOf(word)))
    .sort((a, b) => a.left - b.left);
  const index = row.indexOf(best), allowed = size * 3;
  let first = index, last = index;
  while (first > 0 && row[first].left - (row[first - 1].left + row[first - 1].width) <= allowed) first--;
  while (last < row.length - 1 && row[last + 1].left - (row[last].left + row[last].width) <= allowed) last++;
  return extent(row.slice(first, last + 1));
}
