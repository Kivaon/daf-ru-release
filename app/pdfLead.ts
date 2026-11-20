// Сверка с Sefaria ставит первое слово мишны на ближайшее такое же слово из PDF. Если настоящее
// крупное первое слово главы чуть выше допуска по высоте и в общий поток не попало, ему
// достаётся чужое: жирный дибур комментария или слово колонтитула далеко над мишной.
// Такие слова отделены от основного текста разрывом больше полутора строк; для мишны они
// отбрасываются, и настоящее первое слово подбирается заново по геометрии.
const MAX_LEAD = 3;
const GAP_IN_LINES = 1.6;

type Box = { left: number; width: number; top: number; height: number };

// Начальное слово реплики не может стоять ниже её первой строки (иначе это чужое слово, например метка «מתני׳»
// следующей мишны внизу страницы).
export function belowFirstLine(candidate: Box, first: Box) {
  return candidate.top > first.top + first.height * .5;
}

// Слово стоит на первой строке реплики вплотную справа от её первого слова: это её собственное крупное начальное
// слово («מעשר» в начале главы). Его нельзя отдавать комментарию лишь потому, что рамки соседних слов Раши
// перекрывают его центр.
export function ownOpening(candidate: Box, first: Box, zoom: number) {
  const sameLine = Math.abs((candidate.top + candidate.height) - (first.top + first.height)) <= first.height * .6;
  const gap = candidate.left - (first.left + first.width);
  return sameLine && gap >= -2 * zoom && gap <= 120 * zoom;
}

export function stripStrayLead<T extends { top: number; height: number }>(words: T[]): T[] {
  if (words.length < 2) return words;
  const heights = words.slice(0, 8).map((word) => word.height).sort((a, b) => a - b);
  const line = heights[Math.floor(heights.length / 2)];
  let cut = 0;
  for (let i = 0; i < Math.min(MAX_LEAD, words.length - 1); i++) if (words[i + 1].top - words[i].top > line * GAP_IN_LINES) cut = i + 1;
  return cut ? words.slice(cut) : words;
}
