// Semantic associations come only from Sefaria. PDF geometry is optional.
export function sourceText(value: unknown): string {
  return Array.isArray(value) ? value.map(sourceText).join(' ') : typeof value === 'string'
    ? value.replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').trim() : '';
}
const anchorPattern = /^(\d+[ab])(?::(\d+))?(?:-(?:(\d+[ab])(?::(\d+))?|(\d+)))?$/;
const order = (page: string, index: number) => {
  const m = page.match(/^(\d+)([ab])$/);
  return m ? (Number(m[1]) * 2 + (m[2] === 'b' ? 1 : 0)) * 100000 + index : NaN;
};
export function anchorIncludes(anchor: string, tractate: string, ref: string) {
  if (!anchor.startsWith(tractate + ' ')) return false;
  const m = anchor.slice(tractate.length + 1).match(anchorPattern);
  const r = ref.match(/^(\d+[ab]):(\d+)$/);
  if (!m || !r) return false;
  const start = order(m[1], Number(m[2] || 0));
  const end = order(m[3] || m[1], Number(m[4] || m[5] || (m[3] ? 99999 : m[2]) || 99999));
  const n = order(r[1], Number(r[2]));
  return n >= start && n <= end;
}
const MAX_DIBUR_WORDS = 12;
/**
 * Начало комментария, которое напечатано жирным («дибур»). Sefaria помечает его по-разному: жирным <b>, тире « - » после него
 * (Раши и Тосфот почти всех трактатов) или только точкой «дибур. текст» (Тосфот Рош а-Шана, Сукка, Менахот, Бава Батра и др.).
 * Без жирного и без тире дибур — до первой точки в первых словах, но не длиннее MAX_DIBUR_WORDS слов; иначе «дибуром» стал бы
 * весь комментарий, и подсвечивалась бы вся колонка.
 */
export function diburOf(he: unknown, text: string): string {
  const bold = typeof he === 'string' ? he.match(/<b[^>]*>([\s\S]*?)<\/b>/i)?.[1] : undefined;
  const plain = sourceText(bold || text);
  let head = plain.split(/\s[-–—]\s/)[0];
  if (!bold && head === plain) {
    const words = plain.split(/\s+/).filter(Boolean);
    const limit = Math.min(words.length, MAX_DIBUR_WORDS);
    let end = limit;
    for (let index = 0; index < limit; index++) if (/\.$/.test(words[index])) { end = index + 1; break; }
    head = words.slice(0, end).join(' ');
  }
  return head.replace(/[:.]$/, '').trim();
}

export type CommentAuthor = 'Rashi' | 'Rashbam' | 'Tosafot';
/** Чей комментарий, по началу ссылки Sefaria («Rashbam on Bava Batra 29b:1:1»). */
export const authorOfRef = (ref: string): CommentAuthor => /^Rashbam on /.test(ref) ? 'Rashbam' : /^Tosafot on /.test(ref) ? 'Tosafot' : 'Rashi';
export const AUTHOR_RU: Record<CommentAuthor, string> = {Rashi: 'Раши', Rashbam: 'Рашбам', Tosafot: 'Тосфот'};
/** Заголовок блока «к этой фразе» для комментариев на месте Раши: «Раши», «Рашбам» или оба. */
export const slotHeading = (refs: string[]) => [...new Set(refs.map(authorOfRef))].sort((x, y) => ['Rashi', 'Rashbam'].indexOf(x) - ['Rashi', 'Rashbam'].indexOf(y)).map(a => AUTHOR_RU[a]).join(' и ') || 'Раши';

export function sourceComments(links: unknown, tractate: string, refs: string[]) {
  if (!Array.isArray(links)) throw new Error('Sefaria не вернула список комментариев');
  return links.flatMap((raw: unknown) => {
    if (!raw || typeof raw !== 'object') throw new Error('Неполный ответ связей Sefaria');
    const link = raw as Record<string, unknown>;
    const commentator = (link.collectiveTitle as {en?: string})?.en;
    if (commentator !== 'Rashi' && commentator !== 'Rashbam' && commentator !== 'Tosafot') return [];
    const text = sourceText(link.he), ref = sourceText(link.ref || link.sourceRef), anchor = String(link.anchorRef || '');
    // Sefaria сама отдаёт пустой еврейский текст (he: []): в источнике отрывок пуст, переводить и показывать нечего.
    // Это известный пробел данных, а не неполный ответ; пустая строка и отсутствие he по-прежнему ошибка.
    const knownEmpty = !text && ref && Array.isArray(link.he) && link.he.every((part) => sourceText(part) === '');
    if (knownEmpty) return [];
    if (!text || !ref) throw new Error('Sefaria не вернула полный текст комментария ' + ref);
    if (!anchor.startsWith(tractate + ' ') || !anchor.slice(tractate.length + 1).match(anchorPattern)) {
      throw new Error('Не удалось определить привязку комментария Sefaria: ' + ref);
    }
    const dibur = diburOf(link.he, text);
    // Рашбам (Бава Батра с 29а, Псахим с 99б) стоит на листе там, где обычно Раши: он занимает место «Раши»,
    // а подпись (author) остаётся его собственной.
    const author = commentator as CommentAuthor, slot: 'Rashi' | 'Tosafot' = commentator === 'Tosafot' ? 'Tosafot' : 'Rashi';
    return refs.filter(base => anchorIncludes(anchor, tractate, base)).map(base => ({base, commentator: slot, author, ref, text, dibur}));
  }).filter((item, index, all) => all.findIndex(x => x.base === item.base && x.ref === item.ref) === index);
}
