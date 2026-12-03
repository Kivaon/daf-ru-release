"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { CommentaryLink } from "./bekhorot2aCommentary";
import { setPdfProbe } from "./feedbackProbe";
import { abbreviationMate, LETTER_BOTTOM, LETTER_TOP, letterBand, mergeSplitWords, tokenLeft } from "./pdfWordOrder";
import { addOpeningWords as addDiburOpening, commentAreas, decodeWord, restoreDroppedNuns, editionWords, normalizeHebrew, sameEditionWord, splitColumns } from "./pdfCommentary";
import { locateCommentary } from "./pdfLocate";
import { beginningPlace, sheetLabel } from "./pdfJump";
import { centerScroll } from "./pdfScroll";
import { closingHeadlineItems, formulaWordCount, isClosingFormula } from "./pdfClosing";
import { belowFirstLine, ownOpening, stripStrayLead } from "./pdfLead";
import { coarsePointer, createTapTracker } from "./doubleTap";
import { createOpenGate } from "./openGate";
import { neighbourPdfs } from "./pdfNeighbours";
import { commentarySizes, sizeOf } from "./pdfSizes";
import { lineBoxAt } from "./pdfZoomTarget";
import { AUTHOR_RU, authorOfRef } from "./sefariaLinks";

const RENDER_ZOOM = 2.5;
/** Базовый масштаб листа на компьютере. */
export const BASE_ZOOM = 1.5;
const MAX_ZOOM = 2.5;

export type DafSegment = { id: string; kind: string; text: string };

type TextRect = { left: number; top: number; width: number; height: number };
type WordRect = TextRect & { word: string; line: number; font: string };
type LocatedBlock = { lines: TextRect[]; words: WordRect[]; own?: WordRect[] };
type PdfJsApi = { GlobalWorkerOptions: { workerSrc: string }; getDocument: (source: { data: Uint8Array }) => { promise: Promise<unknown>; destroy?: () => unknown } };

function loadPdfJs() {
  const host = window as typeof window & { pdfjsLib?: PdfJsApi };
  if (host.pdfjsLib) return Promise.resolve(host.pdfjsLib);
  return new Promise<PdfJsApi>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-pdfjs="true"]');
    const script = existing ?? document.createElement("script");
    const ready = () => host.pdfjsLib ? resolve(host.pdfjsLib) : reject(new Error("PDF.js не запустился"));
    script.addEventListener("load", ready, { once: true });
    script.addEventListener("error", () => reject(new Error("Не удалось загрузить PDF.js")), { once: true });
    if (!existing) { script.src = "/pdf.min.js?v=3"; script.dataset.pdfjs = "true"; document.head.appendChild(script); }
  });
}

// The highlight band of a line, as a share of the line's box (0 = its top, 1 = the baseline).
const HIGHLIGHT_TOP = LETTER_TOP, HIGHLIGHT_BOTTOM = LETTER_BOTTOM;

function lineRects(words: WordRect[]) {
  const rectangles: TextRect[] = [];
  Array.from(new Set(words.map((word) => word.line))).forEach((line) => {
    const row = words.filter((word) => word.line === line).sort((a, b) => a.left - b.left);
    let group: WordRect[] = [];
    const flush = () => {
      if (!group.length) return;
      const left = Math.min(...group.map((word) => word.left));
      const right = Math.max(...group.map((word) => word.left + word.width));
      const top = Math.min(...group.map((word) => word.top));
      const bottom = Math.max(...group.map((word) => word.top + word.height));
      const fullHeight = bottom - top;
      // The band reaches the baseline (and a hair below it for round letters), so ordinary letters are covered whole;
      // the tails of final letters (ן ך ף ץ) and the tops of tall ones (ל) stay outside, as the reader asked.
      rectangles.push({ left, top: top + fullHeight * HIGHLIGHT_TOP, width: right - left, height: fullHeight * (HIGHLIGHT_BOTTOM - HIGHLIGHT_TOP) });
      group = [];
    };
    row.forEach((word) => {
      const previous = group.at(-1);
      if (previous && word.left - (previous.left + previous.width) > Math.max(word.height * 1.8, 18)) flush();
      group.push(word);
    });
    flush();
  });
  return rectangles;
}

function alignSefariaToPdf(pdfWords: WordRect[], segments: DafSegment[], headlineWords: WordRect[] = []) {
  const sourceChars: Array<{ char: string; segment: number; word: number }> = [];
  const sourceWords: Array<{ raw: string; norm: string }> = [];
  segments.forEach((segment, segmentIndex) => {
    if (isClosingFormula(segment.text)) return; // заголовок «הדרן עלך …» отдаётся реплике напрямую, см. ниже
    // слово Sefaria с кавычкой сокращения (без огласовок и значков): для склейки разорванных слов листа
    segment.text.split(/\s+/).forEach((raw) => {
      const expanded = editionWords(raw);
      const clean = raw.normalize("NFD").replace(/[\u0591-\u05C7]/g, "").replace(/[^א-ת"״'׳]/g, "");
      expanded.forEach((word) => {
        const index = sourceWords.push({ raw: expanded.length > 1 ? word : clean, norm: word }) - 1;
        Array.from(word).forEach((char) => sourceChars.push({ char, segment: segmentIndex, word: index }));
      });
    });
  });
  const pdfChars: Array<{ char: string; word: number }> = [];
  pdfWords.forEach((word, wordIndex) => Array.from(normalizeHebrew(word.word)).forEach((char) => pdfChars.push({ char, word: wordIndex })));
  const m = sourceChars.length, n = pdfChars.length, width = n + 1;
  const costs = new Uint16Array((m + 1) * width);
  const path = new Uint8Array((m + 1) * width);
  for (let i = 1; i <= m; i++) { costs[i * width] = i; path[i * width] = 1; }
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    const index = i * width + j;
    const diagonal = costs[(i - 1) * width + j - 1] + (sourceChars[i - 1].char === pdfChars[j - 1].char ? 0 : 2);
    const deletion = costs[(i - 1) * width + j] + 1;
    const insertion = costs[index - 1] + 1;
    if (diagonal <= deletion && diagonal <= insertion) { costs[index] = diagonal; path[index] = 0; }
    else if (deletion <= insertion) { costs[index] = deletion; path[index] = 1; }
    else { costs[index] = insertion; path[index] = 2; }
  }
  let end = 0;
  for (let j = 1; j <= n; j++) if (costs[m * width + j] < costs[m * width + end]) end = j;
  const matchedWords = segments.map(() => new Set<number>());
  const sourceMatches = new Map<number, Set<number>>();
  const exact = segments.map(() => 0);
  const totals = segments.map(() => 0);
  sourceChars.forEach(({ segment }) => totals[segment]++);
  let i = m, j = end;
  while (i > 0) {
    const direction = path[i * width + j];
    if (direction === 0 && j > 0) {
      const source = sourceChars[i - 1], pdf = pdfChars[j - 1];
      matchedWords[source.segment].add(pdf.word);
      (sourceMatches.get(source.word) ?? sourceMatches.set(source.word, new Set()).get(source.word)!).add(pdf.word);
      if (source.char === pdf.char) exact[source.segment]++;
      i--; j--;
    } else if (direction === 1 || j === 0) i--;
    else j--;
  }
  const validationIndexes = totals.map((_, index) => index).filter((index) => totals[index] > 0);
  const validationExact = validationIndexes.map((index) => exact[index]);
  const validationTotals = validationIndexes.map((index) => totals[index]);
  const exactCharacters = validationExact.reduce((sum, value) => sum + value, 0);
  const totalCharacters = validationTotals.reduce((sum, value) => sum + value, 0);
  const overallRatio = exactCharacters / totalCharacters;
  // The page-wide score is only a wrong-page guard. Edition spelling and PDF
  // glyph damage can lower it even when individual replies align reliably.
  // Each interior reply is validated separately below at the stricter 70%.
  if (overallRatio < .45) {
    throw new Error(`Сверка текста Гемары: совпало только ${Math.round(overallRatio * 100)}% (${exactCharacters} из ${totalCharacters} букв). Вероятно, PDF не соответствует выбранному листу`);
  }
  const splitWords = mergeSplitWords(pdfWords, sourceMatches, sourceWords);
  const emitted = new Set<WordRect>();
  const blocks: Record<string, LocatedBlock> = {};
  const warnings: string[] = [];
  let previousEnd = -1;
  segments.forEach((segment, segmentIndex) => {
    if (isClosingFormula(segment.text)) return;
    let matched = [...matchedWords[segmentIndex]].sort((a, b) => a - b);
    // Sefaria often expands abbreviations printed on the Vilna page (for
    // example רבי versus ר׳). Page-wide validation already protects against
    // a wrong PDF; a local abbreviation must not disable a genuine reply.
    const requiredRatio = .15;
    const segmentRatio = exact[segmentIndex] / totals[segmentIndex];
    if (!matched.length || segmentRatio < requiredRatio) {
      warnings.push(`${segment.id}: подтверждено ${Math.round(segmentRatio * 100)}% текста, поэтому интерактивность отключена только для этой реплики`);
      return;
    }
    if (matched[0] <= previousEnd) matched = matched.filter((wordIndex) => wordIndex > previousEnd);
    if (!matched.length) { warnings.push(`${segment.id}: граница проходит внутри того же печатного слова, отдельная область не создана`); return; }
    const first = matched[0], last = matched.at(-1)!;
    previousEnd = last;
    const words = pdfWords.slice(first, last + 1).flatMap((word, offset) => {
      const joined = splitWords.get(first + offset);
      if (!joined) return [word];
      return emitted.has(joined) ? [] : (emitted.add(joined), [joined]);
    });
    const lines = lineRects(words);
    blocks[segment.id] = { words, lines };
  });
  // «הדרן עלך …» / «וסליקא לה מסכת …» — реплика Гемары, но печатается заголовком. Слова заголовка берутся
  // из PDF отдельно (в сверке они путались бы с повторяющим их началом следующей мишны) и достаются
  // формулам по порядку; последняя формула листа забирает остаток.
  const closing = segments.filter((segment) => isClosingFormula(segment.text));
  let cursor = 0;
  closing.forEach((segment, index) => {
    const words = headlineWords.slice(cursor, index === closing.length - 1 ? undefined : cursor + formulaWordCount(segment.text));
    cursor += words.length;
    if (!words.length) { warnings.push(`${segment.id}: заголовок формулы не найден в PDF, интерактивность отключена только для этой реплики`); return; }
    blocks[segment.id] = { words, lines: lineRects(words) };
  });
  return { blocks, warnings };
}

// Display words such as מתני׳ / גמ׳ and a Mishnah's oversized opening word can
// use another font in the Vilna PDF. Add only nearby, text-confirmed candidates
// after the main continuous alignment has established the semantic block.
// The sheet comes through our proxy from a third-party server; without a time
// limit a stalled answer leaves the page on "loading" forever.
async function fetchPdf(url: string) {
  let failure = "Сервер листов не ответил. Обновите страницу.";
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, attempt * 900));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(url, { cache: "force-cache", credentials: "same-origin", signal: controller.signal });
      if (response.ok) return response;
      failure = `PDF request failed: ${response.status}`;
    } catch { /* retry, then report */ } finally { clearTimeout(timer); }
  }
  throw new Error(failure);
}

// The sheet is requested as soon as its page is opened, in parallel with the Sefaria texts (not after them),
// and kept in memory for the next visit; the neighbouring sheets are fetched in idle time.
const pdfFiles = new Map<string, Promise<ArrayBuffer>>();
function pdfFile(url: string): Promise<ArrayBuffer> {
  let bytes = pdfFiles.get(url);
  if (!bytes) {
    bytes = fetchPdf(url).then((response) => response.arrayBuffer());
    bytes.catch(() => pdfFiles.delete(url));
    pdfFiles.set(url, bytes);
    if (pdfFiles.size > 6) pdfFiles.delete(pdfFiles.keys().next().value as string);
  }
  return bytes;
}
let pdfWorkerWarmed = false;

const asBlocks = (found: Record<string, WordRect[]>) => Object.fromEntries(Object.entries(found).map(([ref, words]) => [ref, { words, lines: lineRects(words) }])) as Record<string, LocatedBlock>;

function addOpeningWords(blocks:Record<string,LocatedBlock>, candidates:WordRect[], segments:DafSegment[], zoom:number) {
  const result={...blocks};
  segments.forEach((segment) => {
    const block=result[segment.id];
    if(!block?.words.length) return;
    const openings=editionWords(segment.text).slice(0,2);
    // Первое слово мишны сверка могла поставить на чужое такое же слово далеко над текстом (дибур комментария, колонтитул)
    const bodyWords=segment.kind==="Мишна"?stripStrayLead(block.words):block.words;
    const current=bodyWords.slice(0,4).map((word)=>normalizeHebrew(word.word));
    const additions:WordRect[]=[], own:WordRect[]=[];
    let retainedWords=bodyWords;
    openings.forEach((opening) => {
      if(current.includes(opening)) return;
      let best:WordRect|undefined, bestDistance=Infinity;
      candidates.forEach((candidate) => {
        if(opening!==normalizeHebrew(candidate.word)||belowFirstLine(candidate,bodyWords[0])) return;
        const distance=Math.min(...bodyWords.slice(0,5).map((word)=>Math.hypot(candidate.left-word.left,candidate.top-word.top)));
        if(distance<bestDistance){best=candidate;bestDistance=distance;}
      });
      if(best&&bestDistance<150*zoom){additions.push(best);if(!["מתני","גמ"].includes(normalizeHebrew(best.word))&&ownOpening(best,bodyWords[0],zoom))own.push(best);}
    });
    // On Vilna pages the first word of a Mishnah is sometimes a decorative,
    // oversized heading whose PDF glyph encoding cannot be decoded as Hebrew.
    // Its geometry is nevertheless reliable: it is the nearest large word
    // immediately above the first regular line in the central Gemara column.
    if(segment.kind==="Мишна"){
      const regularHeight=bodyWords.slice(0,8).reduce((sum,word)=>sum+word.height,0)/Math.min(8,bodyWords.length);
      const blockTop=Math.min(...bodyWords.slice(0,8).map((word)=>word.top));
      const oversized=candidates
        .filter((candidate)=>candidate.height>regularHeight*1.35&&candidate.top<blockTop&&blockTop-candidate.top<145*zoom&&blockTop-(candidate.top+candidate.height)<regularHeight*2)
        .sort((first,second)=>(blockTop-(first.top+first.height))-(blockTop-(second.top+second.height)))[0];
      if(oversized){
        additions.unshift(oversized);
        retainedWords=bodyWords.filter((word)=>word.top>=oversized.top+oversized.height*.9);
      }
    }
    if(additions.length||bodyWords!==block.words){const words=[...additions,...retainedWords].filter((word,index,array)=>array.findIndex((other)=>other.left===word.left&&other.top===word.top&&other.word===word.word)===index);result[segment.id]={words,lines:lineRects(words),own};}
  });
  return result;
}

export type PdfWordHit = { word: string; blockId?: string; box: TextRect };

// Рашбам печатается в своей колонке рядом с Раши (Псахим с 99б): при поиске по листу он отдельный «комментатор».
const ownColumn = <T extends { commentator: string; ref: string }>(comment: T): T => /^Rashbam on /.test(comment.ref) ? { ...comment, commentator: "Rashbam" } : comment;

export function PdfDafViewer({ zoom: zoomProp, selectedBlock, landingEdge = "start", onSelect, onBlockLocated, pdfUrl = "/bekhorot-2a.pdf", label = "Бехорот 2а", segments = [], commentary = [], neighborComments = [], onOpenPage, dataReady = true, onFocus, onWordClick, openBy = { open: "twoFinger" }, zoomTargetRef, focusBlockRef, onZoom, slideNav }: {
  zoom: number; selectedBlock: string; onSelect: (blockId: string, word: string) => void; onBlockLocated: (blockId?: string) => void;
  landingEdge?: "start"|"end";
  pdfUrl?: string; label?: string; segments?: DafSegment[]; commentary?: CommentaryLink[];
  neighborComments?: CommentaryLink[]; onOpenPage?: (pageKey: string, blockId?: string) => void;
  // false while the text and the comments of the sheet are still being fetched: the sheet is then not drawn yet,
  // so that it appears once, already marked
  dataReady?: boolean;
  // inside a frame that moves the sheet itself the view is not scrolled: the frame is told where the active reply is
  onFocus?: (box: TextRect) => void;
  // a click on a word of the selected reply (or of a comment linked to it), or an Alt/Option-click on any word, asks for its dictionary entry
  onWordClick?: (hit: PdfWordHit) => void;
  // how the dictionary is opened with a mouse or a trackpad (settings); on a touch screen it is always a quick double tap
  openBy?: { open: "click" | "double" | "twoFinger" };
  // кадру, который приближает лист двойным касанием, сообщается строка под пальцем (ширина строки Гемары в этом месте или колонки комментария)
  zoomTargetRef?: MutableRefObject<((x: number, y: number) => TextRect | null) | null>;
  // связка: выбор реплики внизу подстраивает лист (подвинуть к реплике, масштаб не менять)
  focusBlockRef?: MutableRefObject<((blockId: string) => void) | null>;
  // жест масштабирования двумя пальцами (на тачпаде) над листом меняет масштаб листа, а не страницы; значение — новый масштаб листа
  onZoom?: (zoom: number) => void;
  // компьютер: листание страниц свайпом двумя пальцами у края листа, с показом уходящего и приходящего листа
  slideNav?: { canTurn: (dir: 1 | -1) => boolean; urlFor: (dir: 1 | -1) => string; onTurn: (dir: 1 | -1) => void };
}) {
  // на компьютере лист рисуется один раз в высоком разрешении, а масштаб (zoomProp) меняет только размер показа: перерисовки после жеста нет
  const zoom = onZoom ? RENDER_ZOOM : zoomProp;
  const shown = onZoom ? zoomProp / zoom : 1;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const centeredFor = useRef("");
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);
  // The alignment of the Gemara with the sheet (about a second) does not depend on the comments: when only the comments of
  // the neighbouring sheets arrive later, the sheet is marked again from this kept result.
  const alignCache = useRef<{ pdfUrl: string; zoom: number; segments: DafSegment[]; alignment: ReturnType<typeof alignSefariaToPdf> } | null>(null);
  // the sheet already drawn (url and zoom): drawing it again with more comments must not blink the loading veil
  const drawnKey = useRef("");
  const [size, setSize] = useState({ width: 644, height: 993 });
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [readyUrl, setReadyUrl] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [alignmentWarning, setAlignmentWarning] = useState("");
  const [blocks, setBlocks] = useState<Record<string, LocatedBlock>>({});
  const [pageWords, setPageWords] = useState<WordRect[]>([]);
  const [columnWords, setColumnWords] = useState<WordRect[][]>([]);
  const [commentaryBlocks, setCommentaryBlocks] = useState<Record<string, LocatedBlock>>({});
  const [commentaryZones, setCommentaryZones] = useState<Array<TextRect & { ref: string }>>([]);
  const [hoveredBlock, setHoveredBlock] = useState<string | null>(null);
  const [hoveredComment, setHoveredComment] = useState<string | null>(null);
  const [pageTip, setPageTip] = useState<{ x: number; y: number; text: string } | null>(null);
  // a comment printed on this sheet but belonging to another one: asked about before the sheet is left
  const [jump, setJump] = useState<{ x: number; y: number; scale: number; comment: CommentaryLink } | null>(null);

  // Not waiting for the Sefaria texts: the sheet, the PDF.js script and its worker start downloading at once.
  useEffect(() => {
    void loadPdfJs().catch(() => undefined);
    void pdfFile(pdfUrl).catch(() => undefined);
    if (!pdfWorkerWarmed) { pdfWorkerWarmed = true; void fetch("/pdf.worker.min.js?v=3", { cache: "force-cache" }).catch(() => undefined); }
  }, [pdfUrl]);
  useEffect(() => {
    if (!dataReady) { drawnKey.current = ""; setStatus("loading"); return; }
    let cancelled = false;
    // every opened document starts its own worker thread; it is closed as soon as the
    // sheet is drawn (or abandoned), otherwise the workers pile up while pages are turned
    let loadingTask: { destroy?: () => unknown } | undefined;
    async function renderPdf() {
      try {
        if (drawnKey.current !== `${pdfUrl}|${zoom}`) { setStatus("loading"); setErrorMessage(""); setAlignmentWarning(""); }
        const [pdfjsApi, bytes] = await Promise.all([loadPdfJs(), pdfFile(pdfUrl)]);
        pdfjsApi.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js?v=3";
        // PDF.js hands the buffer over to its worker, so each document gets a copy of the kept one
        const task0 = pdfjsApi.getDocument({ data: new Uint8Array(bytes.slice(0)) });
        loadingTask = task0;
        const pdf = await task0.promise as {
          getPage: (pageNumber: number) => Promise<{
            getViewport: (options: { scale: number }) => { width: number; height: number; transform: number[] };
            getTextContent: () => Promise<{ items: Array<Record<string, unknown>>; styles: Record<string, { fontFamily?: string }> }>;
            render: (options: Record<string, unknown>) => { promise: Promise<void>; cancel: () => void };
          }>;
        };
        const page = await pdf.getPage(1);
        const viewport = page.getViewport({ scale: zoom });
        let textLayerError = "";
        const textContent = await page.getTextContent().catch(() => {textLayerError = "Не удалось прочитать текстовый слой PDF. Используйте выбор фразы Sefaria."; return {items:[] as Array<Record<string,unknown>>,styles:{}};});
        const items = textContent.items.filter((item): item is typeof item & { str: string; transform: number[]; width: number; height: number; fontName: string } => "str" in item && "fontName" in item);
        try {
          const api = pdfjsApi as unknown as { OPS?: Record<string, number> };
          const getOps = (page as unknown as { getOperatorList?: () => Promise<{ fnArray: number[]; argsArray: unknown[][] }> }).getOperatorList;
          if (api.OPS && getOps) {
            const list = await getOps.call(page), ops: Array<{ font: string; text: string }> = [];
            let font = "";
            list.fnArray.forEach((fn, i) => {
              if (fn === api.OPS!.setFont) font = String(list.argsArray[i][0]);
              else if (fn === api.OPS!.showText) ops.push({ font, text: (list.argsArray[i][0] as Array<{ unicode?: string } | null>).map((glyph) => glyph?.unicode ?? "").join("") });
            });
            restoreDroppedNuns(items, ops);
          }
        } catch { /* без восстановления буквы текст читается как раньше */ }
        const [a, b, c, d, e, f] = viewport.transform;
        const toViewport = (x: number, y: number) => ({ x: a * x + c * y + e, y: b * x + d * y + f });
        const isOnPage = (item: typeof items[number]) => {
          const first = toViewport(item.transform[4], item.transform[5]);
          const second = toViewport(item.transform[4] + item.width, item.transform[5] + item.height);
          const top = Math.min(first.y, second.y), bottom = Math.max(first.y, second.y);
          return bottom > 0 && top < viewport.height;
        };
        const makeTokens = (filter: (item: typeof items[number]) => boolean) => items
          .filter(filter)
          .flatMap((item) => {
            const p1 = toViewport(item.transform[4], item.transform[5]);
            const p2 = toViewport(item.transform[4] + item.width, item.transform[5] + item.height);
            const left = Math.min(p1.x, p2.x), top = Math.min(p1.y, p2.y), width = Math.abs(p2.x - p1.x), height = Math.abs(p2.y - p1.y);
            return Array.from(item.str.matchAll(/\S+/g)).map((match) => ({
              left: tokenLeft(left, width, item.str.length, match.index ?? 0, match[0].length, /[א-ת]/.test(item.str)), top,
              width: Math.max(2, width * (match[0].length / item.str.length)), height,
              word: decodeWord(match[0]), line: Math.round(item.transform[5] / 5), font: item.fontName,
            }));
          });
        const makeWords = (filter: (item: typeof items[number]) => boolean) => makeTokens(filter)
          .filter((word) => normalizeHebrew(word.word))
          .sort((first, second) => second.line - first.line || second.left - first.left);
        // Точки и двоеточия в строках комментария не ищутся, но оставляют щель между словами («ארבעה ראשי שנים. למלכים.»): без них строка
        // рвётся на фрагменты по порогу щели, и дибур из нескольких слов оказывается в разных колонках. Они работают как «заполнители».
        const makeMarks = (filter: (item: typeof items[number]) => boolean) => makeTokens(filter).filter((word) => /^[.:;,׃]+$/.test(word.word));
        // The Vilna Gemara column is not rectangular: it widens and narrows around
        // Rashi and Tosafot. Identify its typeface first, then retain its real geometry.
        const gemaraFontScores = new Map<string, number>();
        items.forEach((item) => {
          if (!isOnPage(item) || item.height < 11.5) return;
          const hebrewLength = normalizeHebrew(decodeWord(item.str)).length;
          if (hebrewLength) gemaraFontScores.set(item.fontName, (gemaraFontScores.get(item.fontName) ?? 0) + hebrewLength);
        });
        const gemaraFont = [...gemaraFontScores].sort((first, second) => second[1] - first[1])[0]?.[0];

        const gemaraHeights = items
          .filter((item) => item.fontName === gemaraFont && isOnPage(item))
          .map((item) => item.height)
          .sort((first, second) => first - second);
        let gemaraHeight = gemaraHeights[Math.floor(gemaraHeights.length / 2)]||13.7;
        // Rank actual size groups against Sefaria, not the longest printed commentary.
        if(segments.length){const source=new Set(segments.flatMap(s=>editionWords(s.text)).filter(w=>w.length>=3));let best=-1;
         for(const height of new Set(items.filter(isOnPage).filter(i=>i.height>=10).map(i=>Math.round(i.height*10)/10))){
          const words=makeWords(i=>isOnPage(i)&&Math.abs(i.height-height)<.3).map(w=>normalizeHebrew(w.word));const matched=new Set(words.filter(w=>source.has(w)));const score=matched.size/(source.size||1)*matched.size/Math.max(words.length,1);
          if(score>best){best=score;gemaraHeight=height;}
         }
        }
        // A Vilna line can cross several embedded PDF font subsets when the
        // Gemara column widens or narrows around Rashi/Tosafot. Those subsets
        // have different fontName values but the same printed letter height.
        // Following only the most frequent font loses precisely the words at
        // such bends, so collect the complete printed Gemara size instead.
        // «הדרן עלך … וסליקא לה מסכת …» набрано заголовком и крупнее Гемары, но Sefaria считает его её последней репликой:
        // строки заголовка берутся отдельно, не участвуют в общей сверке и не служат «начальными словами» мишны
        const headlineItems = closingHeadlineItems(items.filter(isOnPage), gemaraHeight);
        const headlineWords = makeWords((item) => headlineItems.has(item));
        const pdfWords = makeWords((item) => isOnPage(item) && !headlineItems.has(item) && Math.abs(item.height - gemaraHeight) <= .8);
        const openingCandidates = makeWords((item) => item.transform[4] > 55 && item.transform[4] < 550 && isOnPage(item) && item.height >= 10.5 && !headlineItems.has(item));
        // Rashi and Tosafot share one print size, between the Gemara (largest) and
        // the footnotes. Searching the whole page lets a dibur match the identical
        // words of the Gemara itself, so only that size band is searched.
        // Diburim are also set in a larger bold face (taller than the Gemara, in a
        // font of its own); those words belong to the commentary stream too.
        // The size of Rashi and Tosafot differs from sheet to sheet, so it is read from the sheet itself: the sizes
        // whose words are nearly all words of the comments (see pdfSizes.ts).
        const sizes = commentarySizes(items.filter(isOnPage).flatMap((item) => Array.from(item.str.matchAll(/\S+/g)).map((match) => ({ word: decodeWord(match[0]), height: item.height, font: item.fontName }))), [...commentary, ...neighborComments], gemaraFont);
        // (the sizes read from the sheet, and also the usual band between the notes and the Gemara)
        const isCommentarySize = (item: typeof items[number]) => (item.fontName !== gemaraFont && sizes.has(sizeOf(item.height))) || (item.height >= 9.5 && item.height < gemaraHeight - 1 && !(item.height >= 11.8 && item.fontName === gemaraFont));
        const isCommentaryText = (item: typeof items[number]) => isOnPage(item) && (isCommentarySize(item) || (item.height > gemaraHeight + .4 && item.height < gemaraHeight + 4.5 && item.fontName !== gemaraFont));
        const commentaryColumns = splitColumns(makeWords(isCommentaryText), 3.5 * zoom, 7 * zoom, [...makeWords((item) => isOnPage(item) && item.height < 9.5 && !isCommentarySize(item)), ...makeMarks(isCommentaryText)]);
        let locatedBlocks: Record<string, LocatedBlock> = {}, locatedCommentary: Record<string, LocatedBlock> = {}, locatedZones: Array<TextRect & { ref: string }> = [], mappingError = "", mappingNotice = "";
        try {
          const kept = alignCache.current;
          const alignment = !segments.length ? { blocks: {}, warnings: [] } as ReturnType<typeof alignSefariaToPdf>
            : kept && kept.pdfUrl === pdfUrl && kept.zoom === zoom && kept.segments === segments ? kept.alignment : alignSefariaToPdf(pdfWords, segments, headlineWords);
          if (segments.length) alignCache.current = { pdfUrl, zoom, segments, alignment };
          locatedBlocks = addOpeningWords(alignment.blocks, openingCandidates, segments, zoom);
          mappingNotice = alignment.warnings.join(" · ");
          const located = locateCommentary(commentaryColumns, commentary.map(ownColumn), neighborComments.map(ownColumn));
          const opened = addDiburOpening(located.diburs, makeWords((item) => isOnPage(item)), zoom);
          locatedCommentary = asBlocks(opened);
          located.zones.forEach((ref, word) => locatedZones.push({ ref, left: word.left, top: word.top, width: word.width, height: word.height }));
          // the large first words and the "גמ'" / "מתני'" sign belong to their dibur too
          // (in front, so that they win over the alignment, which may give them to the comment before)
          locatedZones.unshift(...Object.entries(opened).flatMap(([ref, words]) => words.filter((word) => !located.zones.has(word as never)).map((word) => ({ ref, left: word.left, top: word.top, width: word.width, height: word.height }))));
          // a sign or a large first word that belongs to a comment's dibur is not part of the reply, even if its letters
          // are those of the reply's own first word ("גמ'" / "מתני'"): the reply is marked without it and it answers to the comment
          const inZone = (word: WordRect) => { const x = word.left + word.width / 2, y = word.top + word.height / 2; return locatedZones.some((zone) => x >= zone.left && x <= zone.left + zone.width && y >= zone.top && y <= zone.top + zone.height); };
          locatedBlocks = Object.fromEntries(Object.entries(locatedBlocks).map(([id, block]) => { const words = block.words.filter((word) => block.own?.includes(word) || !inZone(word)); return [id, words.length === block.words.length ? block : { words, lines: lineRects(words) }]; }));
        } catch (reason) {
          mappingError = reason instanceof Error ? reason.message : String(reason);
        }
        if (cancelled || !canvasRef.current) return;
        const canvas = canvasRef.current;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * ratio); canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${viewport.width}px`; canvas.style.height = `${viewport.height}px`;
        setSize({ width: viewport.width, height: viewport.height }); setPageWords(makeWords((item) => isOnPage(item))); setColumnWords(commentaryColumns); setBlocks(locatedBlocks); setCommentaryBlocks(locatedCommentary); setCommentaryZones(commentAreas(locatedZones, 3.5 * zoom, 30 * zoom));
        renderTaskRef.current?.cancel();
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("Canvas unavailable");
        const task = page.render({ canvas, canvasContext: context, viewport, transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0] });
        renderTaskRef.current = task; await task.promise;
        void loadingTask?.destroy?.(); loadingTask = undefined;
        if (!cancelled) { drawnKey.current = `${pdfUrl}|${zoom}`; setStatus("ready"); setReadyUrl(pdfUrl); setAlignmentWarning(textLayerError || mappingError || mappingNotice); if (!mappingError) { const available=Object.keys(locatedBlocks); onBlockLocated(locatedBlocks[selectedBlock] ? selectedBlock : (landingEdge==="end" ? available.at(-1) : available[0])); } }
      } catch (error) {
        if (!cancelled && (error as { name?: string }).name !== "RenderingCancelledException") {
          console.error("PDF rendering failed", error); setErrorMessage(error instanceof Error ? error.message : String(error)); setStatus("error");
        }
      }
    }
    renderPdf();
    return () => { cancelled = true; renderTaskRef.current?.cancel(); void loadingTask?.destroy?.(); };
  }, [zoom, onBlockLocated, pdfUrl, segments, commentary, neighborComments, landingEdge, dataReady]);

  const selected = blocks[selectedBlock];
  const linkedComments = commentary.filter((comment) => comment.base === selectedBlock);
  const allComments = [...commentary, ...neighborComments];
  const neighborRefs = new Set(neighborComments.map((comment) => comment.ref));
  const commentBases = allComments.reduce<Record<string, string[]>>((result, comment) => { (result[comment.ref] ??= []).push(comment.base); return result; }, {});
  const uniqueComments = allComments.filter((comment, index, all) => all.findIndex((other) => other.ref === comment.ref) === index);
  const linkedRefs = new Set(linkedComments.map((comment) => comment.ref));
  // pointing at a reply also shows the diburim of its comments, as pointing at a comment shows its reply
  const previewedRefs = new Set(commentary.filter((comment) => hoveredBlock && comment.base === hoveredBlock).map((comment) => comment.ref));
  const hoveredBases = hoveredComment ? commentBases[hoveredComment] ?? [] : [];
  const previews = [
    ...(hoveredBlock && hoveredBlock !== selectedBlock ? [blocks[hoveredBlock]] : []),
    ...hoveredBases.filter((base) => base !== selectedBlock).map((base) => blocks[base]),
  ].filter(Boolean);
  useEffect(() => {
    if (!jump) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setJump(null); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [jump]);
  // dictionary click: the word's box is given in screen coordinates (inside a frame that enlarges the sheet it is scaled)
  const openWord = (rect: WordRect, blockId?: string) => {
    const stage = stageRef.current;
    if (!stage || !onWordClick) return;
    const box = stage.getBoundingClientRect(), scale = box.width / (stage.offsetWidth || box.width) || 1;
    // В текстовом слое листа кавычка сокращения теряется: «א״ר» приходит как две одиночные буквы «א» и «ר» с просветом
    // в ширину кавычки. Две одиночные буквы вплотную в одной строке читаются как сокращение с кавычкой.
    const mate = abbreviationMate(rect, blockId ? blocks[blockId]?.words ?? [] : []);
    const part = mate ? { word: `${mate.first.word}"${mate.second.word}`, left: mate.second.left, width: mate.first.left + mate.first.width - mate.second.left } : { word: rect.word, left: rect.left, width: rect.width };
    onWordClick({ word: part.word, blockId, box: { left: box.left + part.left * scale, top: box.top + rect.top * scale, width: part.width * scale, height: rect.height * scale } });
  };
  // finger: the dictionary opens only on a quick double tap (every tap is counted, also the one that selects a reply);
  // mouse: a click opens it after 250 ms unless a second click follows (a double click); Alt/Option opens at once
  const taps = useRef(createTapTracker());
  const gate = useRef(createOpenGate());
  const tapped = (event: { clientX: number; clientY: number }) => coarsePointer() && taps.current.register({ t: Date.now(), x: event.clientX, y: event.clientY });
  const askOpen = (event: { altKey: boolean }, doubleTap: boolean, open: () => void) => {
    if (event.altKey || (coarsePointer() && doubleTap)) open();
    else if (!coarsePointer() && openBy.open === "click") gate.current.click(open);
  };
  // Масштаб листа жестом на тачпаде: размер показа меняется сразу, без перерисовки; точка под курсором остаётся под курсором.
  // Через 0,15 с без движения новый масштаб сообщается наружу (кнопка «150%» и сохранение).
  const scaledLines = (list: TextRect[]) => shown === 1 ? list : list.map((line) => ({ left: line.left * shown, top: line.top * shown, width: line.width * shown, height: line.height * shown }));
  const zoomApi = useRef<{ to: (value: number, line?: TextRect | null, at?: { x: number; y: number }) => void } | null>(null);
  const zoomNow = useRef(zoomProp);
  zoomNow.current = zoomProp;
  const renderNow = useRef(zoom);
  renderNow.current = zoom;
  const sizeNow = useRef(size);
  sizeNow.current = size;
  useEffect(() => {
    if (!onZoom) return;
    const stage = stageRef.current, view = stage?.parentElement, inner = stage?.firstElementChild as HTMLElement | null | undefined;
    if (!stage || !view || !inner) return;
    const MIN = 0.6, MAX = 2.5;
    type Gesture = { z0: number; z: number; ox: number; oy: number; cx: number; cy: number; timer: number };
    let g: Gesture | null = null;
    const begin = (x: number, y: number): Gesture => {
      if (!g) {
        const stageBox = stage.getBoundingClientRect(), viewBox = view.getBoundingClientRect();
        g = { z0: zoomNow.current, z: zoomNow.current, ox: x - stageBox.left, oy: y - stageBox.top, cx: x - viewBox.left, cy: y - viewBox.top, timer: 0 };
      }
      return g;
    };
    const commit = () => {
      if (!g) return;
      const z = Math.round(g.z * 100) / 100;
      window.clearTimeout(g.timer);
      g = null;
      onZoom(z);
    };
    const setZoomLive = (gesture: Gesture, value: number) => {
      const z = Math.min(MAX, Math.max(MIN, value));
      gesture.z = z; zoomNow.current = z;
      const k = z / renderNow.current, box = sizeNow.current;
      stage.style.width = `${box.width * k}px`; stage.style.height = `${box.height * k}px`;
      inner.style.transform = `scale(${k})`;
      const stageBox = stage.getBoundingClientRect(), viewBox = view.getBoundingClientRect();
      const left = stageBox.left - viewBox.left + view.scrollLeft, top = stageBox.top - viewBox.top + view.scrollTop, ratio = z / gesture.z0;
      view.scrollLeft = left + gesture.ox * ratio - gesture.cx;
      view.scrollTop = top + gesture.oy * ratio - gesture.cy;
      window.clearTimeout(gesture.timer);
      gesture.timer = window.setTimeout(commit, 150);
    };
    // двойной щелчок: сразу нужный масштаб; строка (если есть) ставится по центру, иначе точка под курсором остаётся под курсором
    zoomApi.current = {
      to: (value, line, at) => {
        const z = Math.min(MAX, Math.max(MIN, value)), z0 = zoomNow.current, k = z / renderNow.current, box = sizeNow.current;
        const before = stage.getBoundingClientRect();
        stage.style.width = `${box.width * k}px`; stage.style.height = `${box.height * k}px`;
        inner.style.transform = `scale(${k})`;
        const stageBox = stage.getBoundingClientRect(), viewBox = view.getBoundingClientRect();
        const left = stageBox.left - viewBox.left + view.scrollLeft, top = stageBox.top - viewBox.top + view.scrollTop;
        if (line) {
          view.scrollLeft = left + (line.left + line.width / 2) * k - viewBox.width / 2;
          view.scrollTop = top + (line.top + line.height / 2) * k - viewBox.height * 0.4;
        } else if (at) {
          view.scrollLeft = left + (at.x - before.left) * (z / z0) - (at.x - viewBox.left);
          view.scrollTop = top + (at.y - before.top) * (z / z0) - (at.y - viewBox.top);
        }
        zoomNow.current = z;
        if (g) { window.clearTimeout((g as Gesture).timer); g = null; }
        onZoom(Math.round(z * 100) / 100);
      },
    };
    // Chrome, Edge, Firefox: щипок на тачпаде приходит как колесо с зажатым Ctrl
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      const gesture = begin(event.clientX, event.clientY);
      setZoomLive(gesture, gesture.z * Math.exp(-event.deltaY * 0.01));
    };
    // Safari: собственные события жеста
    const gestureStart = (event: Event) => { event.preventDefault(); const e = event as unknown as { clientX: number; clientY: number }; begin(e.clientX, e.clientY); };
    const gestureChange = (event: Event) => { event.preventDefault(); const e = event as unknown as { clientX: number; clientY: number; scale: number }; const gesture = begin(e.clientX, e.clientY); setZoomLive(gesture, gesture.z0 * e.scale); };
    const gestureEnd = (event: Event) => { event.preventDefault(); commit(); };
    view.addEventListener("wheel", wheel, { passive: false });
    view.addEventListener("gesturestart", gestureStart);
    view.addEventListener("gesturechange", gestureChange);
    view.addEventListener("gestureend", gestureEnd);
    return () => {
      view.removeEventListener("wheel", wheel);
      view.removeEventListener("gesturestart", gestureStart);
      view.removeEventListener("gesturechange", gestureChange);
      view.removeEventListener("gestureend", gestureEnd);
      zoomApi.current = null;
      if (g) window.clearTimeout((g as Gesture).timer);
    };
  }, [onZoom]);
  useEffect(() => {
    if (!focusBlockRef) return;
    focusBlockRef.current = (blockId) => {
      const lines = blocks[blockId]?.lines ?? [];
      if (!lines.length) return;
      if (onFocus) {
        const left = Math.min(...lines.map((line) => line.left)), top = Math.min(...lines.map((line) => line.top));
        onFocus({ left, top, width: Math.max(...lines.map((line) => line.left + line.width)) - left, height: Math.max(...lines.map((line) => line.top + line.height)) - top });
        return;
      }
      const stage = stageRef.current, view = stage?.parentElement;
      if (!stage || !view) return;
      const stageBox = stage.getBoundingClientRect(), viewBox = view.getBoundingClientRect();
      const offsetTop = stageBox.top - viewBox.top + view.scrollTop, offsetLeft = stageBox.left - viewBox.left + view.scrollLeft;
      view.scrollTo({ ...centerScroll({ left: offsetLeft, top: offsetTop, width: stage.offsetWidth }, scaledLines(lines), scaledLines(Object.values(blocks).flatMap((block) => block.lines)), { width: view.clientWidth, height: view.clientHeight }), behavior: "smooth" });
    };
    return () => { focusBlockRef.current = null; };
  }, [blocks, onFocus, focusBlockRef]);
  useEffect(() => {
    if (!zoomTargetRef) return;
    zoomTargetRef.current = (x, y) => lineBoxAt(pageWords, columnWords, x, y);
    return () => { zoomTargetRef.current = null; };
  }, [pageWords, columnWords, zoomTargetRef]);
  // двойной щелчок по листу (и по словам тоже): приблизить до ширины этой строки (в этом месте, плюс по 10% с боков), точка под курсором на месте или вернуть базовый масштаб, если лист уже приближен;
  // если двойной щелчок занят словарём в настройках, остаётся словарь
  const zoomByDoubleClick = (event: React.MouseEvent<HTMLElement>) => {
    if (coarsePointer() || !onZoom || openBy.open === "double") return;
    const api = zoomApi.current, view = stageRef.current?.parentElement;
    if (!api || !view) return;
    if (zoomNow.current > BASE_ZOOM + 0.02) { api.to(BASE_ZOOM, null, { x: event.clientX, y: event.clientY }); return; }
    const at = zoneAt(event), line = lineBoxAt(pageWords, columnWords, at.x, at.y);
    const target = line ? Math.min(MAX_ZOOM, Math.max(BASE_ZOOM * 1.15, (view.clientWidth - 16) * zoom / (line.width * 1.2))) : MAX_ZOOM;
    api.to(target, null, { x: event.clientX, y: event.clientY }); // точка листа под курсором остаётся под курсором
  };
  const wordAt = (x: number, y: number) => pageWords.find((word) => x >= word.left - 1 && x <= word.left + word.width + 1 && y >= word.top - 1 && y <= word.top + word.height + 1);
  const zoneAt = (event: { clientX: number; clientY: number; currentTarget: HTMLElement }) => {
    const box = event.currentTarget.getBoundingClientRect();
    // inside a frame that enlarges the sheet the screen and the sheet are not the same size
    const scale = box.width / (event.currentTarget.offsetWidth || box.width) || 1;
    const x = (event.clientX - box.left) / scale, y = (event.clientY - box.top) / scale;
    return { x, y, scale, zone: commentaryZones.find((rect) => x >= rect.left - 1 && x <= rect.left + rect.width + 1 && y >= rect.top - 1 && y <= rect.top + rect.height + 1) };
  };
  // «Указка» для отзывов спрашивает у листа, что находится под точкой: реплика Гемары, Раши, Тосафот или другое место листа.
  useEffect(() => {
    setPdfProbe((clientX, clientY) => {
      const pad = stageRef.current?.querySelector<HTMLElement>(".commentaryPad");
      if (!pad) return null;
      const at = zoneAt({ clientX, clientY, currentTarget: pad }), word = wordAt(at.x, at.y)?.word ?? "";
      const comment = at.zone ? allComments.find((item) => item.ref === at.zone!.ref) : undefined;
      if (comment) return { part: comment.commentator === "Rashi" ? "rashi" : "tosafot", ref: comment.base, commentRef: comment.ref, label: comment.commentator === "Rashi" ? "Раши" : "Тосафот", quote: word };
      const hit = Object.entries(blocks).find(([, block]) => block.words.some((item) => at.x >= item.left - 1 && at.x <= item.left + item.width + 1 && at.y >= item.top - 1 && at.y <= item.top + item.height + 1));
      return hit ? { part: "gemara", ref: hit[0], commentRef: "", label: "Оригинал", quote: word } : { part: "pdf", ref: "", commentRef: "", label: "Лист PDF", quote: word };
    });
    return () => setPdfProbe(null);
  });
  // A sheet that has just been opened is shown with the active reply in the middle of the view,
  // not at the place where the previous sheet was left (in a frame that moves the sheet, the frame is told).
  useEffect(() => {
    if (status !== "ready" || readyUrl !== pdfUrl || centeredFor.current === pdfUrl || !stageRef.current) return;
    const lines = blocks[selectedBlock]?.lines ?? [];
    centeredFor.current = pdfUrl;
    if (onFocus) {
      if (!lines.length) return;
      const left = Math.min(...lines.map((line) => line.left)), top = Math.min(...lines.map((line) => line.top));
      onFocus({ left, top, width: Math.max(...lines.map((line) => line.left + line.width)) - left, height: Math.max(...lines.map((line) => line.top + line.height)) - top });
      return;
    }
    const stage = stageRef.current, view = stage.parentElement;
    if (!view) return;
    requestAnimationFrame(() => {
      const stageBox = stage.getBoundingClientRect(), viewBox = view.getBoundingClientRect();
      const offsetTop = stageBox.top - viewBox.top + view.scrollTop, offsetLeft = stageBox.left - viewBox.left + view.scrollLeft;
      const smooth = smoothLanding.current === pdfUrl;
      smoothLanding.current = null;
      const goal = centerScroll({ left: offsetLeft, top: offsetTop, width: stage.offsetWidth }, scaledLines(lines), scaledLines(Object.values(blocks).flatMap((block) => block.lines)), { width: view.clientWidth, height: view.clientHeight });
      landingCache.current.set(`${pdfUrl}|${landingEdge}|${shown}`, { left: goal.left, top: goal.top });
      view.scrollTo(smooth ? { left: goal.left, top: goal.top, behavior: "smooth" } : { left: goal.left, top: goal.top });
    });
  }, [status, readyUrl, blocks, selectedBlock, pdfUrl, onFocus]);
  // Once the sheet is drawn, the next and the previous sheets are fetched in the background: turning the page is then instant.
  useEffect(() => {
    if (status !== "ready" || readyUrl !== pdfUrl) return;
    const timer = window.setTimeout(() => { for (const url of neighbourPdfs(pdfUrl)) void pdfFile(url).catch(() => undefined); }, 1500);
    return () => window.clearTimeout(timer);
  }, [status, readyUrl, pdfUrl]);
  // Скольжение страниц: жест двумя пальцами по листу двигает его сам; если жест начался у края, дальнейшее движение уводит лист
  // и вводит соседний (лист-соседний рисуется заранее из кэша PDF). Отпустили далеко — страница листается, близко — лист возвращается.
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const slideRef = useRef(slideNav);
  slideRef.current = slideNav;
  // куда садилась страница прошлый раз (ключ: адрес | край посадки | масштаб показа): по этому предсказывается положение при скольжении
  const landingCache = useRef(new Map<string, { left: number; top: number }>());
  const smoothLanding = useRef<string | null>(null);
  const slideWait = useRef<{ url: string; overlay: HTMLDivElement; animEnd: number } | null>(null);
  useEffect(() => {
    const view = stageRef.current?.parentElement;
    if (!view) return;
    const GAP = 14, BG = "#d8d5cd";
    let last = 0, acc = 0, horizontal = false, busy = false, timer = 0;
    let live: { dir: 1 | -1; overlay: HTMLDivElement; track: HTMLDivElement; w: number; target: { left: number; top: number } } | null = null;
    const removeOverlay = (overlay: HTMLDivElement, fade: boolean) => {
      if (!fade) { overlay.remove(); return; }
      overlay.style.transition = "opacity .22s ease"; overlay.style.opacity = "0";
      window.setTimeout(() => overlay.remove(), 260);
    };
    const snapshot = (w: number, h: number, ratio: number) => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
      canvas.style.cssText = `position:absolute;top:0;width:${w}px;height:${h}px`;
      const ctx = canvas.getContext("2d");
      if (ctx) { ctx.fillStyle = BG; ctx.fillRect(0, 0, canvas.width, canvas.height); }
      return canvas;
    };
    const begin = (dir: 1 | -1) => {
      const nav = slideRef.current, src = canvasRef.current;
      if (!nav || !src) return null;
      const box = view.getBoundingClientRect(), sheet = src.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const overlay = document.createElement("div");
      overlay.style.cssText = `position:fixed;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;overflow:hidden;z-index:30;pointer-events:none;border-radius:8px;background:${BG};box-shadow:inset 0 1px 8px rgba(41,46,42,.1)`;
      const track = document.createElement("div");
      track.style.cssText = "position:absolute;inset:0;will-change:transform";
      const cur = snapshot(box.width, box.height, ratio), nei = snapshot(box.width, box.height, ratio);
      const place = { x: sheet.left - box.left, y: sheet.top - box.top, w: sheet.width, h: sheet.height };
      // где соседний лист откроется: вперёд в начале, назад в конце (как посадка на первую или последнюю фразу)
      const maxL = Math.max(0, view.scrollWidth - view.clientWidth), maxT = Math.max(0, view.scrollHeight - view.clientHeight);
      const known = landingCache.current.get(`${nav.urlFor(dir)}|${dir > 0 ? "start" : "end"}|${shownRef.current}`);
      const target = { left: Math.min(maxL, known?.left ?? maxL / 2), top: Math.min(maxT, known?.top ?? (dir > 0 ? 0 : maxT * 0.65)) };
      const neiPlace = { ...place, x: place.x + view.scrollLeft - target.left, y: place.y + view.scrollTop - target.top };
      cur.style.left = "0"; nei.style.left = `${dir * (box.width + GAP)}px`;
      const cctx = cur.getContext("2d");
      cctx?.drawImage(src, place.x * ratio, place.y * ratio, place.w * ratio, place.h * ratio);
      track.appendChild(cur); track.appendChild(nei); overlay.appendChild(track); document.body.appendChild(overlay);
      // соседний лист: страница 1 PDF из кэша, в тех же размерах и на том же месте
      void (async () => {
        try {
          const api = await loadPdfJs();
          api.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js?v=3";
          const bytes = await pdfFile(nav.urlFor(dir));
          const task = api.getDocument({ data: new Uint8Array(bytes.slice(0)) });
          const pdf = await task.promise as { getPage: (n: number) => Promise<{ getViewport: (o: { scale: number }) => { width: number; height: number }; render: (o: unknown) => { promise: Promise<unknown> } }>; destroy?: () => unknown };
          const page = await pdf.getPage(1);
          const scale = place.w * ratio / page.getViewport({ scale: 1 }).width;
          const vp = page.getViewport({ scale });
          const tmp = document.createElement("canvas");
          tmp.width = Math.floor(vp.width); tmp.height = Math.floor(vp.height);
          const tctx = tmp.getContext("2d", { alpha: false });
          if (!tctx) return;
          await page.render({ canvas: tmp, canvasContext: tctx, viewport: vp }).promise;
          nei.getContext("2d")?.drawImage(tmp, neiPlace.x * ratio, neiPlace.y * ratio, neiPlace.w * ratio, neiPlace.h * ratio);
          void pdf.destroy?.();
        } catch { /* соседний лист не нарисовался: скользит пустой фон */ }
      })();
      return { dir, overlay, track, w: box.width, target };
    };
    const setOffset = (d: number) => { if (live) live.track.style.transform = `translateX(${-live.dir * d}px)`; };
    const finish = () => {
      if (!live) return;
      const l = live, nav = slideRef.current, far = Math.max(110, l.w * 0.25);
      live = null;
      busy = true;
      l.track.style.transition = "transform .22s cubic-bezier(.2,.8,.2,1)";
      if (Math.abs(acc) >= far && nav && nav.canTurn(l.dir)) {
        l.track.style.transform = `translateX(${-l.dir * (l.w + GAP)}px)`;
        // загрузка новой страницы начинается сразу, вместе со скольжением, а не после него
        slideWait.current = { url: nav.urlFor(l.dir), overlay: l.overlay, animEnd: Date.now() + 230 };
        // под оверлеем лист уже стоит в предсказанном положении; точное положение подгонится плавно, когда разметка будет готова
        view.scrollTo(l.target.left, l.target.top);
        smoothLanding.current = nav.urlFor(l.dir);
        nav.onTurn(l.dir);
        window.setTimeout(() => { busy = false; }, 230);
        // страница не открылась (например, быстрый второй жест): оверлей всё равно уходит
        window.setTimeout(() => { if (slideWait.current?.overlay === l.overlay) { slideWait.current = null; removeOverlay(l.overlay, true); } }, 2500);
      } else {
        l.track.style.transform = "translateX(0)";
        window.setTimeout(() => { removeOverlay(l.overlay, false); busy = false; }, 230);
      }
      acc = 0;
    };
    const onWheel = (event: WheelEvent) => {
      if (!slideRef.current || event.ctrlKey) return;
      if (busy) { event.preventDefault(); return; }
      const now = Date.now();
      const maxLeft = view.scrollWidth - view.clientWidth;
      if (now - last > 160) {
        acc = 0;
        horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY) * 1.5;
      }
      last = now;
      if (!horizontal) return;
      // горизонтальный жест забираем целиком: иначе браузер уходит по истории
      event.preventDefault();
      const dir: 1 | -1 = event.deltaX > 0 ? 1 : -1;
      let dx = event.deltaX;
      if (!live) {
        // лист двигается, пока есть куда; как только дошёл до края, остаток того же жеста сразу тянет страницу
        const before = view.scrollLeft;
        view.scrollLeft = before + dx;
        const nowEdge = dir > 0 ? view.scrollLeft >= maxLeft - 2 : view.scrollLeft <= 1;
        dx -= view.scrollLeft - before;
        if (!nowEdge || Math.abs(dx) < 0.5 || !slideRef.current.canTurn(dir)) return;
        live = begin(dir); acc = 0;
        if (!live) return;
      }
      acc += dx;
      // потянули назад — лист возвращается к краю, соседний уходит
      if (Math.sign(acc) !== live.dir) acc = 0;
      acc = Math.sign(acc) * Math.min(Math.abs(acc), live.w + GAP);
      setOffset(Math.abs(acc));
      window.clearTimeout(timer);
      timer = window.setTimeout(finish, 140);
    };
    view.addEventListener("wheel", onWheel, { passive: false });
    return () => { view.removeEventListener("wheel", onWheel); window.clearTimeout(timer); live?.overlay.remove(); };
  }, []);
  // новая страница нарисована: оверлей скольжения плавно уходит
  useEffect(() => {
    const wait = slideWait.current;
    if (!wait || status !== "ready" || readyUrl !== wait.url) return;
    slideWait.current = null;
    // скольжение дорисовано; если лист готов раньше, ждём конец анимации
    window.setTimeout(() => {
      wait.overlay.style.transition = "opacity .16s ease"; wait.overlay.style.opacity = "0";
      window.setTimeout(() => wait.overlay.remove(), 200);
    }, Math.max(0, wait.animEnd - Date.now()));
  }, [status, readyUrl]);
  const tractateLabel=label.replace(/\s+\d+[аб]$/,"");
  return <div ref={stageRef} className="pdfStage" style={{ width: size.width * shown, height: size.height * shown }}><div className="pdfScale" style={{ width: size.width, height: size.height, transform: shown === 1 ? undefined : `scale(${shown})` }}>
    <canvas ref={canvasRef} aria-label={`Оригинальный PDF, ${label}`} />
    {status === "loading" && <div className="pdfStatus"><div>{dataReady ? "Размечаем лист…" : "Загружаем лист и комментарии Sefaria…"}<small>Подсветка фраз и комментариев появится, когда загрузка закончится.</small></div></div>}
    {status === "error" && <div className="pdfStatus error">Не удалось открыть PDF.<small>{errorMessage}</small><a href={pdfUrl}>Открыть оригинал</a></div>}
    {status === "ready" && alignmentWarning && <div className="alignmentWarning">{tractateLabel} · {Object.keys(blocks).length ? "Лист размечен частично: " : "Лист открыт, интерактивная разметка отключена: "}{alignmentWarning}</div>}
    {status === "ready" && <div className="pdfInteraction" aria-label="Интерактивный слой оригинального листа" data-active-comment={hoveredComment ?? ""} onDoubleClick={zoomByDoubleClick}>
      {selected?.lines.map((rect, index) => <span key={`selected-${index}`} className="textHighlight selectedHighlight" style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }} />)}
      {previews.flatMap((block, blockIndex) => block.lines.map((rect, index) => <span key={`preview-${blockIndex}-${index}`} className="textHighlight hoverHighlight" style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }} />))}
      {uniqueComments.filter((comment) => linkedRefs.has(comment.ref) || previewedRefs.has(comment.ref) || comment.ref === hoveredComment).flatMap((comment) => (commentaryBlocks[comment.ref]?.lines ?? []).map((rect, index) => <span key={`${comment.ref}-${index}`} className={`textHighlight commentaryHighlight ${comment.commentator === "Rashi" ? "rashiPdfHighlight" : "tosafotPdfHighlight"}${linkedRefs.has(comment.ref) ? "" : " previewDibur"}`} style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }} />))}
      <div className="commentaryPad" onPointerMove={(event) => {
        if (event.pointerType === "touch") return;
        const { zone, x, y } = zoneAt(event);
        setHoveredComment(zone?.ref ?? null);
        const comment = zone ? allComments.find((item) => item.ref === zone.ref) : undefined;
        if (zone && comment && neighborRefs.has(zone.ref)) setPageTip({ x: x + 12, y: y + 16, text: `${AUTHOR_RU[authorOfRef(comment.ref)]} · см. ${comment.base.split(":")[0].replace(/a$/, "а").replace(/b$/, "б")}` });
        else setPageTip(null);
      }} onPointerLeave={() => { setHoveredComment(null); setPageTip(null); }} onClick={(event) => {
        // the place is taken from the click itself: a finger moves nothing before it touches
        const at = zoneAt(event), ref = at.zone?.ref;
        // a word of a comment linked to the selected reply (or any word with Alt/Option) opens its dictionary entry
        const hitWord = onWordClick ? wordAt(at.x, at.y) : undefined;
        const double = tapped(event);
        if (hitWord && (event.altKey || (ref && linkedRefs.has(ref)))) { setJump(null); askOpen(event, double, () => openWord(hitWord)); return; }
        if (!ref) return;
        setJump(null);
        if (neighborRefs.has(ref)) { const comment = allComments.find((item) => item.ref === ref); const at = zoneAt(event); if (comment) setJump({ x: at.x, y: at.y, scale: at.scale, comment }); return; }
        const bases = commentBases[ref] ?? [];
        const target = bases.includes(selectedBlock) ? undefined : bases.find((base) => blocks[base]);
        if (target) onSelect(target, "");
      }} onDoubleClick={(event) => {
        // double click (if enabled in the settings) opens the word under the pointer at once
        if (coarsePointer() || openBy.open !== "double" || !onWordClick) return;
        const at = zoneAt(event), hitWord = wordAt(at.x, at.y);
        if (hitWord) { gate.current.cancel(); openWord(hitWord); }
      }} onContextMenu={(event) => {
        // a two-finger click on a trackpad / the right button (if enabled) opens the word instead of the browser menu
        if (coarsePointer() || openBy.open !== "twoFinger" || !onWordClick) return;
        const at = zoneAt(event), hitWord = wordAt(at.x, at.y);
        if (hitWord) { event.preventDefault(); gate.current.cancel(); openWord(hitWord); }
      }} />
      {pageTip && <div className="pageTip" style={{ left: pageTip.x, top: pageTip.y }}>{pageTip.text}</div>}
      {jump && (() => {
        const { comment } = jump, pageKey = comment.base.split(":")[0], sheet = sheetLabel(pageKey);
        const who = AUTHOR_RU[authorOfRef(comment.ref)];
        const here = new URL(pdfUrl, "http://x").searchParams;
        const where = beginningPlace(pageKey, `${here.get("daf")}${here.get("amud")}`);
        return <div className={`jumpNote ${comment.commentator === "Rashi" ? "jumpRashi" : "jumpTosafot"}`} role="dialog" aria-label={`${who}: комментарий, начало ${where}`} style={{ left: Math.max(8, Math.min(jump.x, size.width - 268)), top: Math.max(8, Math.min(jump.y + 14, size.height - 170)) }}>
          <small>{who} · лист {sheet}</small>
          <p>Этот комментарий является продолжением, начало находится {where}.</p>
          <div className="jumpActions"><button className="jumpGo" onClick={() => { setJump(null); onOpenPage?.(pageKey, comment.base); }}>Перейти к {sheet}</button><button className="jumpStay" onClick={() => setJump(null)}>Остаться</button></div>
        </div>;
      })()}
      {Object.entries(blocks).flatMap(([blockId, block]) => block.words.map((rect, index) => <button key={`${blockId}-${index}`} className="wordHit" style={{ left: rect.left, top: letterBand(rect).top, width: rect.width, height: letterBand(rect).bottom - letterBand(rect).top }} onPointerEnter={() => setHoveredBlock(blockId)} onPointerLeave={() => setHoveredBlock(null)} onFocus={() => setHoveredBlock(blockId)} onBlur={() => setHoveredBlock(null)} onClick={(event) => { const double = tapped(event); if (onWordClick && (blockId === selectedBlock || event.altKey)) { askOpen(event, double, () => openWord(rect, blockId)); return; } if (blockId !== selectedBlock) onSelect(blockId, rect.word); }} onDoubleClick={() => { if (!coarsePointer() && openBy.open === "double" && onWordClick) { gate.current.cancel(); openWord(rect, blockId); } }} onContextMenu={(event) => { if (!coarsePointer() && openBy.open === "twoFinger" && onWordClick) { event.preventDefault(); gate.current.cancel(); openWord(rect, blockId); } }} aria-label={`Слово ${rect.word}; фраза ${label} ${blockId}`} />))}
    </div>}
  </div></div>;
}
