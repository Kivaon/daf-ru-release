import { normalizeHebrew } from "./pdfCommentary.ts";

type Rect = { left: number; right: number; top: number; bottom: number };

/**
 * Правый клик и касание двумя пальцами на Mac сначала выделяют слово под курсором. Это выделение не должно
 * оставлять меню браузера. Меню остаётся, только если выделено что-то другое: фраза из нескольких слов
 * или слово не под курсором (человек хочет скопировать своё выделение).
 */
export function isOnlyWordUnderPointer(selectedText: string, rects: Rect[], point: { x: number; y: number }, word: string, slack = 2): boolean {
  const text = selectedText.trim();
  if (!text) return true;
  if (/\s/.test(text)) return false;
  const under = rects.some((rect) => point.x >= rect.left - slack && point.x <= rect.right + slack && point.y >= rect.top - slack && point.y <= rect.bottom + slack);
  const same = !!normalizeHebrew(text) && normalizeHebrew(text) === normalizeHebrew(word);
  return under || same;
}
