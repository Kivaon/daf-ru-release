/**
 * Разметка текста словарной статьи: иврит — жирным, перевод в «ёлочках» — курсивом.
 * «ר״א אומר» — «рабби Элиэзер говорит»  →  [он: ר״א אומר] — [перевод: рабби Элиэзер говорит]
 * Обычный текст остаётся обычным; еврейские слова вне кавычек тоже выделяются жирным.
 */
export type RichPart = { kind: "he" | "tr" | "text"; text: string };

const HEBREW = /[֐-׿]/;
const CYRILLIC = /[Ѐ-ӿ]/;
const HEBREW_RUN = /([֐-׿]+(?:[\s'׳״"־.,]+[֐-׿]+)*)/;

export function richParts(text: string): RichPart[] {
  const parts: RichPart[] = [];
  const push = (kind: RichPart["kind"], value: string) => { if (value) parts.push({ kind, text: value }); };
  for (const chunk of text.split(/(«[^»]*»)/)) {
    if (!chunk) continue;
    if (chunk.startsWith("«") && chunk.endsWith("»")) {
      const inner = chunk.slice(1, -1);
      if (HEBREW.test(inner) && !CYRILLIC.test(inner)) push("he", inner);
      else if (CYRILLIC.test(inner) && !HEBREW.test(inner)) push("tr", inner);
      else push("text", chunk);
      continue;
    }
    for (const piece of chunk.split(HEBREW_RUN)) {
      if (!piece) continue;
      push(HEBREW.test(piece) ? "he" : "text", piece);
    }
  }
  return parts;
}

/** Слово без огласовок и знаков кантилляции. */
export const withoutNiqqud = (word: string) => word.replace(/[֑-ׇ]/g, "");
