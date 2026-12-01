"use client";

import CheckPanel from "./CheckPanel";
import { BARS, EDGE, LEFT_PAGE, PAPER, RIGHT_PAGE, SPINE_CAP, STACK, STACK_STEP, VIEW_BOX } from "./brandMark";
import {sourceComments} from "./sefariaLinks";
import {boundaryFlags,clean,fetchCommentSnapshot,fetchSideSnapshot,flagsContinue,flagsOf,linksFromCommentSnapshot,type BoundaryFlags} from "./sefariaSnapshot";
import PrintedCommentary from "./PrintedCommentary";
import {commentaryLabel} from './printedSources';
import PrintedLocation from "./PrintedLocation";
import {includeSourceComments} from "./includeSourceComments";
import { readModelResponse } from "./responseDiagnostics";
import { emptyDraft, importDraft, mergeDraft, missingFields } from "./batchModel";
import type { Unit } from "./batchModel";
import { articleCacheKey, articleForSelection, LOADING_NOTE_DELAY_MS, readArticleResponse } from "./articleSelection";
import { coarsePointer, createTapTracker } from "./doubleTap";
import { createOpenGate } from "./openGate";
import { isOnlyWordUnderPointer } from "./selectionGuard";
import SettingsMenu from "./SettingsMenu";
import { DEFAULT_DICT, loadDict, saveDict, type DictSettings } from "./dictSettings";
import BatchEditor from "./BatchEditor";
import {editorLocation} from "./translationMapModel";
import AboutProject from "./AboutProject";
import PrintPage from "./PrintPage";
import ViewSettingsPanel from "./ViewSettingsPanel";
import LinkToggle from "./LinkToggle";
import ViewModeToggle from "./ViewModeToggle";
import { createPortal } from "react-dom";
import WhatsNew, { whatsNewSeen } from "./WhatsNew";
import PageFlow from "./PageFlow";
import { DEFAULT_VIEW, loadView, saveView, originalText, type ViewSettings } from "./viewSettings";
import { buildPageFlow, type FlowArticle } from "./pageFlowModel";
import { alignFromFile, loadWordsFile, type WordsFile } from "./vocalAlign";
import { isVocalSide, letters, vocalAvailable, vocalFormsFor, vocalizedSegment, type VocalSide } from "./vocalized";
import { buildIndex, isLexicon, lookupWord, mergeLexicons, orderedEntries, abbreviationsByExpansion, expansionKey, LEXICON_FILES, type LexEntry, type LexIndex, type Lexicon } from "./lexicon";
import { wordAtPoint, cleanWord, type WordBox } from "./wordAtPoint";
import WordCard from "./WordCard";
import { loadLexiconBundle, resetLexiconCache } from "./lexiconLoad";
import { FORMULA_FILES, formulasAround, formulasEqual, isFormulaFile, mergeFormulas, draftTermsVisible, publishedFormulas, type Formula, type FormulaFile } from "./formulas";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PdfDafViewer, DafSegment, BASE_ZOOM } from "./PdfDafViewer";
import { PanZoom, type PanZoomApi } from "./PanZoom";
import PencilIcon from "./PencilIcon";
import { CommentaryLink } from "./bekhorot2aCommentary";
import { TRACTATES, tractateBySefaria } from "./talmudCatalog";

const EMPTY_SEGMENTS:DafSegment[]=[];
const EMPTY_COMMENTS:CommentaryLink[]=[];
const POSITION_KEY = "daf-ru-last-page";
// Личный словарь («Моя коллекция») пока не развиваем и не включаем: без плавающей кнопки «В словарь» и без значка в шапке.
const PERSONAL_DICTIONARY = false;
const dibur = (value: string) => {
  const bold = value.match(/<b[^>]*>([\s\S]*?)<\/b>/i)?.[1];
  const source = clean(bold || value);
  return (source.split(/\s[-–—]\s/)[0] || source).replace(/:$/, "").trim();
};
const serviceMatch = (value:string) => value.match(/^\s*((?:מתני|גמ)[׳']?)\s*/);
const boldService = (value:string) => { const match=serviceMatch(value); return match ? <><strong>{match[1]}</strong>{" "}{value.slice(match[0].length)}</> : value; };
const boldDibur = (text:string, opening:string) => { const at=text.indexOf(opening); return at>=0 ? <>{text.slice(0,at)}<strong>{opening}</strong>{text.slice(at+opening.length)}</> : text; };
const boldTranslationService = (value:string) => { const match=value.match(/^\s*(Гемара|Мишна)([.:])?\s*/i); return match ? <><strong>{match[1]}{match[2]||"."}</strong>{" "}{value.slice(match[0].length)}</> : value; };
const boldTranslatedDibur = (value:string) => { const quoted=value.match(/^\s*[«"](.+?)[»"]\s*([—–\-:]?)\s*/); if(quoted)return <><strong>{quoted[1]}</strong>{quoted[2]?` ${quoted[2]} `:" "}{value.slice(quoted[0].length)}</>; const opening=value.match(/^\s*(.+?)\s+([—–-])\s+/); return opening ? <><strong>{opening[1]}</strong>{` ${opening[2]} `}{value.slice(opening[0].length)}</> : value; };

type GeneratedComment = { ref:string; translation:string; explanation:string };
type GeneratedPart = { ref:string; translation:string };
type GeneratedPage = { ref:string; rashi:GeneratedComment[]; tosafot:GeneratedComment[] };
type GeneratedArticle = {
  tractate:string;
  ref:string;
  title:string;
  translation:string;
  explanation:string;
  rashi:GeneratedComment[];
  tosafot:GeneratedComment[];
  generatedAt:string;
  provider?:string;
  updatedAt?:string;
  unitRef?:string;
  parts?:GeneratedPart[];
  pages?:GeneratedPage[];
  /** Черновик РОБОТА: виден только админу, до «Разрешить» не публикуется */
  draft?:boolean;
};

type PageBundle = { pageKey:string; segments:DafSegment[]; comments:CommentaryLink[]; flags:BoundaryFlags };
type BoundaryState = { previous?:PageBundle; next?:PageBundle; joinsPrevious:boolean; joinsNext:boolean };
// Кеш ответов Sefaria на время сессии: переход на соседнюю сторону не запрашивает уже загруженное.
const sefariaCache=new Map<string,Promise<unknown>>();
function cachedSefaria<T>(key:string,make:()=>Promise<T>):Promise<T>{
  let hit=sefariaCache.get(key) as Promise<T>|undefined;
  if(!hit){hit=make();hit.catch(()=>sefariaCache.delete(key));sefariaCache.set(key,hit);if(sefariaCache.size>48)sefariaCache.delete(sefariaCache.keys().next().value as string);}
  return hit;
}
type TextBundle = Omit<PageBundle,"comments">;
const loadSideText=(sefaria:string,key:string)=>cachedSefaria(`t|${sefaria}|${key}`,async():Promise<TextBundle>=>{
  const ref=`${sefaria}.${key}`;
  // Снимок текста на нашем сервере: быстро и не зависит от Sefaria; нет файла — берём живой текст ниже.
  const snapshot=await fetchSideSnapshot(sefaria,key);
  if(snapshot){
    const fromSnapshot=snapshot.segs.map((text,index)=>({id:`${key}:${index+1}`,kind:/^(מתני|מַתְנִי)/.test(text)?"Мишна":"Гемара",text})).filter((item)=>item.text);
    if(fromSnapshot.length)return{pageKey:key,segments:fromSnapshot,flags:flagsOf(snapshot)};
  }
  const [textResponse,davidsonResponse]=await Promise.all([
    fetch(`https://www.sefaria.org/api/texts/${encodeURIComponent(ref)}/he/Wikisource_Talmud_Bavli?context=0&commentary=0`),
    fetch(`https://www.sefaria.org/api/texts/${encodeURIComponent(ref)}?context=0&commentary=0`),
  ]);
  if(!textResponse.ok)throw new Error("Sefaria не вернула текст листа");
  const data=await textResponse.json() as {he?:string[];error?:string};
  if(data.error||!Array.isArray(data.he)||!data.he.every(v=>typeof v==="string"))throw new Error("Sefaria не вернула полный текст листа");
  const davidson=davidsonResponse.ok?await davidsonResponse.json() as {he?:string[];text?:string[]}:{he:[],text:[]};
  const pageSegments=(data.he||[]).map((text,index)=>({id:`${key}:${index+1}`,kind:/^(מתני|מַתְנִי)/.test(clean(text))?"Мишна":"Гемара",text:clean(text)})).filter((item)=>item.text);
  return{pageKey:key,segments:pageSegments,flags:boundaryFlags(davidson.he||[],davidson.text||[])};
});
const loadSideLinks=(sefaria:string,key:string)=>cachedSefaria(`l|${sefaria}|${key}`,async():Promise<unknown>=>{
  // Снимок Раши и Тосафот на нашем сервере (в сотни раз легче полного списка links); нет файла — живой запрос к Sefaria.
  const snapshot=await fetchCommentSnapshot(sefaria,key);
  if(snapshot)return linksFromCommentSnapshot(snapshot);
  const response=await fetch(`https://www.sefaria.org/api/links/${encodeURIComponent(`${sefaria}.${key}`)}?with_text=1`);
  if(!response.ok)throw new Error("Не удалось получить комментарии Sefaria. Повторите загрузку.");
  return response.json();
});
const pageBefore = (daf:number, side:"a"|"b") => side === "b" ? `${daf}a` : daf > 2 ? `${daf-1}b` : null;
const pageAfter = (daf:number, side:"a"|"b", lastDaf:number, lastSide:"a"|"b") => {
  if(side === "a") return daf === lastDaf && lastSide === "a" ? null : `${daf}b`;
  return daf < lastDaf ? `${daf+1}a` : null;
};
const boundaryContinues = (left:PageBundle, right:PageBundle) => flagsContinue(left.flags,right.flags);

type SiteTool = {
  name:string;
  description:string;
  inputSchema:Record<string, unknown>;
  annotations?:Record<string, boolean>;
  execute:(input:Record<string, unknown>) => unknown | Promise<unknown>;
};

type ModelContext = { registerTool:(tool:SiteTool, options?:{signal?:AbortSignal})=>Promise<void> };
type UserRole = "guest"|"reader"|"editor"|"admin";

// Знак сайта — раскрытая книга; рисунок и размеры в app/brandMark.ts (оттуда же строятся значки вкладки и телефона).
function BrandPages() {
  return (
    <svg className="brandPages" viewBox={`${VIEW_BOX.x} ${VIEW_BOX.y} ${VIEW_BOX.width} ${VIEW_BOX.height}`} aria-hidden="true">
      {STACK.map(({ k, fill }) => (
        <g key={k} fill={fill} stroke={EDGE} strokeWidth={22} strokeLinejoin="round">
          <path transform={`translate(${-STACK_STEP.x * k} ${STACK_STEP.y * k})`} d={LEFT_PAGE} />
          <path transform={`translate(${STACK_STEP.x * k} ${STACK_STEP.y * k})`} d={RIGHT_PAGE} />
        </g>
      ))}
      <path d={SPINE_CAP} fill="#f3e0ad" stroke={EDGE} strokeWidth={22} strokeLinejoin="round" />
      <path d={LEFT_PAGE} fill={PAPER} stroke={EDGE} strokeWidth={26} strokeLinejoin="round" />
      <path d={RIGHT_PAGE} fill={PAPER} stroke={EDGE} strokeWidth={26} strokeLinejoin="round" />
      {BARS.map(([x1, x2, y, color], n) => <rect key={n} x={x1} y={y - 19} width={x2 - x1} height={38} rx={19} fill={color} />)}
    </svg>
  );
}

const shortRef=(ref:string)=>ref.replace(/^(\d+)([ab])/,(_,n:string,s:string)=>n+(s==="a"?"а":"б"));

export default function HomeClient({user,signInHref,signOutHref}:{user:{name:string;email:string;role:UserRole}|null;signInHref:string;signOutHref:string}) {
  const [tractateTitle, setTractateTitle] = useState("Bekhorot");
  const [daf, setDaf] = useState(2);
  const [side, setSide] = useState<"a" | "b">("a");
  const [restored, setRestored] = useState(false);
  const [prepareTarget,setPrepareTarget]=useState('');
  const [segments, setSegments] = useState<DafSegment[]>([]);
  const [comments, setComments] = useState<CommentaryLink[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [selectedBlock, setSelectedBlock] = useState("2a:3");
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const pendingBlock = useRef<string | null>(null);
  const [blockLocated, setBlockLocated] = useState(false);
  const [zoom, setZoom] = useState(BASE_ZOOM);
  const [dictionaryOpen, setDictionaryOpen] = useState(false);
  // phone layout (max-width 640px): the menu behind the burger, the sheet in a frame that is moved and enlarged with the fingers
  const [isMobile, setIsMobile] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [articlePopup, setArticlePopup] = useState(false);
  const [popupPos, setPopupPos] = useState({ x: 0, y: 0 });
  const popupRef = useRef<HTMLElement>(null);
  const popupDrag = useRef<{ x0: number; y0: number; px: number; py: number } | null>(null);
  const popupLive = useRef({ x: 0, y: 0 });
  // the "what is new" window opens once per version for a visitor who has not seen it
  useEffect(() => { if (!whatsNewSeen()) setWhatsNewOpen(true); }, []);
  const [menuOpen, setMenuOpen] = useState(false);
  const [headerHidden, setHeaderHidden] = useState(false);
  // нижняя шторка с переводом: основной вид на телефоне; прежний вид можно вернуть адресом ?sheet=0 (а ?sheet=1 снова включает шторку)
  // Правило: размер шторки меняет только жест читателя; положение и масштаб листа — только сам читатель (пальцем или кнопками над листом).
  type SheetState = "peek" | "half" | "full";
  const [sheetFlag, setSheetFlag] = useState(true);
  const [sheetState, setSheetState] = useState<SheetState>("peek");
  const [viewportH, setViewportH] = useState(800);
  const [stripBottom, setStripBottom] = useState(104);
  const replySwipe = useRef<{ x: number; y: number; t: number } | null>(null);
  const replySlide = useRef<{ dx: number } | null>(null);
  const slideDir = useRef<1 | -1 | 0>(0);
  const slidClick = useRef(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const swipeScroll = useRef(false);
  const studyRef = useRef<HTMLElement>(null);
  const sheetModeRef = useRef(false);
  const selSource = useRef<"pdf" | "text" | null>(null);
  const focusBlock = useRef<((blockId: string) => void) | null>(null);
  const linkFocus = useRef(false);
  const programmaticScrollUntil = useRef(0);
  const lastFollowed = useRef("");
  const slideEnter = useRef<{ dir: 1 | -1; from: string; to: string | null } | null>(null);
  const zoomTarget = useRef<((x: number, y: number) => { left: number; top: number; width: number; height: number } | null) | null>(null);
  const boxRef = useRef<{ left: number; top: number; width: number; height: number } | null>(null);
  const landedFor = useRef("");
  const sheetDrag = useRef<{ y0: number; v0: number; y: number; t: number; vel: number; moved: boolean } | null>(null);
  useEffect(() => {
    try {
      const flag = new URLSearchParams(window.location.search).get("sheet");
      if (flag === "1" || flag === "0") window.localStorage.setItem("daf-ru:sheet", flag);
      setSheetFlag(window.localStorage.getItem("daf-ru:sheet") !== "0");
    } catch { /* хранилище недоступно: шторка выключена */ }
    // Высота реально видимой области: на некоторых Android-браузерах (Xiaomi) innerHeight больше неё
    const resize = () => setViewportH(Math.round(Math.min(window.innerHeight, document.documentElement.clientHeight || window.innerHeight, window.visualViewport?.height || window.innerHeight)));
    resize();
    window.addEventListener("resize", resize);
    window.visualViewport?.addEventListener("resize", resize);
    return () => { window.removeEventListener("resize", resize); window.visualViewport?.removeEventListener("resize", resize); };
  }, []);
  const sheetMode = isMobile && sheetFlag;
  // свёрнутая шторка — одна строка реплики; развёрнутая занимает всё под главной полосой; лист виден под шторкой всё время
  // в развёрнутом виде шторка не доходит до верха: остаётся строка «трактат, страница, Вид» и узкая полоска листа (видно, что под шторкой есть лист)
  const visibleOf = (state: SheetState) => state === "peek" ? 58 : state === "half" ? Math.round(viewportH * 0.5) : viewportH - stripBottom - 14;
  const sheetVisible = visibleOf(sheetState);
  useEffect(() => {
    if (!sheetMode) return;
    const measure = () => { const top = document.querySelector<HTMLElement>(".dafViewport")?.getBoundingClientRect().top; if (top && Math.abs(top - stripBottom) > 1) setStripBottom(Math.round(top)); };
    const frame = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(frame);
  }, [sheetMode, viewportH, stripBottom]);
  const changeSheet = useCallback((next: SheetState) => setSheetState(next), []);
  useEffect(() => { sheetModeRef.current = sheetMode; }, [sheetMode]);
  useEffect(() => {
    if (!sheetMode) return;
    document.body.classList.add("sheetMode");
    return () => document.body.classList.remove("sheetMode");
  }, [sheetMode]);
  useEffect(() => {
    if (!sheetMode) return;
    document.documentElement.style.setProperty("--sheet-visible", `${sheetVisible}px`);
    return () => { document.documentElement.style.removeProperty("--sheet-visible"); };
  }, [sheetMode, sheetVisible]);
  const [words, setWords] = useState<string[]>([]);
  const [generatedArticle, setGeneratedArticle] = useState<GeneratedArticle | null>(null);
  const [articleLoad, setArticleLoad] = useState<{tractate:string;ref:string;status:"ready"|"error"}|null>(null);
  const [articleRetry, setArticleRetry] = useState(0);
  const articleCache = useRef(new Map<string, GeneratedArticle | null>());
  const studyTaps = useRef(createTapTracker());
  const panApi = useRef<PanZoomApi | null>(null);
  const [panPercent, setPanPercent] = useState(100);
  const studyGate = useRef(createOpenGate());
  // «Загружаем сохранённый разбор…» показывается только если ответ не пришёл за разумное время (иначе плашка мигает и сдвигает текст)
  const [loadingNote, setLoadingNote] = useState(false);
  // Настройки показа статьи (только экран, хранятся в браузере читателя).
  const [view, setView] = useState<ViewSettings>(DEFAULT_VIEW);
  const [viewLoaded, setViewLoaded] = useState(false);
  const [dict, setDict] = useState<DictSettings>(DEFAULT_DICT);
  const [dictLoaded, setDictLoaded] = useState(false);
  // Комментарии всех трёх сторон загружены (до этого статья уже показана).
  const [linksReady, setLinksReady] = useState(false);
  // Комментарии текущей стороны пришли (нужны, чтобы показать Раши и Тосафот к реплике).
  const [commentsReady, setCommentsReady] = useState(false);
  const [pageArticles, setPageArticles] = useState<{key:string;items:FlowArticle[];error:boolean}|null>(null);
  // Огласованный текст Гемары (Dicta) для текущей стороны листа; null — данных нет.
  const [vocal, setVocal] = useState<{key:string;data:VocalSide|null}|null>(null);
  // Слова Dicta трактата: сопоставляются с текстом Sefaria прямо здесь (текущая и соседние стороны листа).
  const [wordsFile, setWordsFile] = useState<{tractate:string;file:WordsFile|null}|null>(null);
  // Словарная статья по клику на слово: в статье, в сплошном тексте и на PDF (пока тестовый словарь).
  const [wordCard, setWordCard] = useState<{word:string;box:WordBox;ref?:string;source:"text"|"pdf";}|null>(null);
  const [lexIndex, setLexIndex] = useState<LexIndex|null>(null);
  const [formulaList, setFormulaList] = useState<Formula[]>([]);
  const abbreviationMap = useMemo(()=>lexIndex?abbreviationsByExpansion(lexIndex):new Map<string,LexEntry[]>(),[lexIndex]);
  const [draftTerms, setDraftTerms] = useState(false);
  useEffect(()=>{setDraftTerms(draftTermsVisible()||user?.role==="admin");},[user?.role]);
  const visibleFormulas = useMemo(()=>publishedFormulas(formulaList,draftTerms),[formulaList,draftTerms]);
  const [lexStatus, setLexStatus] = useState("");
  const lexRequested = useRef(false);
  const [siteToolsAvailable, setSiteToolsAvailable] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [draft, setDraft] = useState<GeneratedArticle | null>(null);
  const [editorMessage, setEditorMessage] = useState("");
  // the result of «Разобрать ответ» is shown under that button: the form is long, and on a phone the end of it is out of sight
  const [importMessage, setImportMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [landingEdge, setLandingEdge] = useState<"start"|"end">("start");
  const [boundaries, setBoundaries] = useState<BoundaryState>({joinsPrevious:false,joinsNext:false});
  const canEditArticles=user?.role==="editor"||user?.role==="admin";

  const tractate = useMemo(() => tractateBySefaria(tractateTitle), [tractateTitle]);
  const pageKey = `${daf}${side}`;
  const label = `${tractate.ru} ${daf}${side === "a" ? "а" : "б"}`;
  const pdfUrl = `/api/daf-pdf?masechta=${tractate.shas}&daf=${daf}&amud=${side}`;
  const isFirst = daf === 2 && side === "a";
  const isLast = daf === tractate.lastDaf && side === tractate.lastSide;

  useEffect(() => {
    try {
      const target=editorLocation(window.location.search);
      if(target){setTractateTitle(target.tractate);setDaf(target.daf);setSide(target.side);const wantedRef=new URLSearchParams(window.location.search).get("ref");const startRef=wantedRef&&wantedRef.startsWith(`${target.page}:`)&&/^\d+[ab]:\d+$/.test(wantedRef)?wantedRef:`${target.page}:1`;pendingBlock.current=startRef;setSelectedBlock(startRef);if(target.prepare)setPrepareTarget(`${target.tractate}|${target.page}`);}
      const saved = target?null:JSON.parse(localStorage.getItem(POSITION_KEY) || "null");
      if (saved && TRACTATES.some((item) => item.sefaria === saved.tractate)) {
        const item = tractateBySefaria(saved.tractate);
        if (Number.isInteger(saved.daf) && saved.daf >= 2 && saved.daf <= item.lastDaf && (saved.side === "a" || saved.side === "b")) {
          setTractateTitle(saved.tractate); setDaf(saved.daf); setSide(saved.daf === item.lastDaf && item.lastSide === "a" ? "a" : saved.side);
        }
      }
      setWords(JSON.parse(localStorage.getItem("havruta-dictionary") || "[]"));
    } catch { /* ignore invalid local state */ }
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored) return;
    localStorage.setItem(POSITION_KEY, JSON.stringify({ tractate:tractateTitle, daf, side, savedAt:new Date().toISOString() }));
  }, [restored, tractateTitle, daf, side]);

  // Адрес страницы повторяет текущее место: его можно скопировать из адресной строки и отправить.
  useEffect(() => {
    if (!restored) return;
    try {
      const params = new URLSearchParams(window.location.search);
      params.delete("prepare");
      params.set("tractate", tractateTitle);
      params.set("daf", `${daf}${side}`);
      if (selectedBlock.startsWith(`${daf}${side}:`)) params.set("ref", selectedBlock); else params.delete("ref");
      const next = `${window.location.pathname}?${params.toString()}${window.location.hash}`;
      if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(null, "", next);
    } catch { /* адрес не обновился — не страшно */ }
  }, [restored, tractateTitle, daf, side, selectedBlock]);

  useEffect(() => {
    if (!restored) return;
    const controller = new AbortController();
    (async () => {
      setStatus("loading"); setError(""); setSegments([]); setSelectedBlock(""); setBlockLocated(false); setComments([]); setLinksReady(false); setCommentsReady(false); setSelectedWord(null); setBoundaries({joinsPrevious:false,joinsNext:false});
      try {
        const sefaria=tractate.sefaria;
        const previousKey=pageBefore(daf,side),nextKey=pageAfter(daf,side,tractate.lastDaf,tractate.lastSide);
        // Всё нужное стартует сразу и параллельно: тексты трёх сторон и links трёх сторон.
        const currentText=loadSideText(sefaria,pageKey);
        const previousText=previousKey?loadSideText(sefaria,previousKey).catch(()=>undefined):Promise.resolve(undefined);
        const nextText=nextKey?loadSideText(sefaria,nextKey).catch(()=>undefined):Promise.resolve(undefined);
        const currentRaw=loadSideLinks(sefaria,pageKey);
        const previousRaw=previousKey?loadSideLinks(sefaria,previousKey).catch(()=>[]):Promise.resolve([]);
        const nextRaw=nextKey?loadSideLinks(sefaria,nextKey).catch(()=>[]):Promise.resolve([]);
        const current=await currentText;
        const idsOf=(bundle:TextBundle)=>bundle.segments.map(p=>p.id);
        const requested=new URLSearchParams(window.location.search).get("ref");
        const wanted=pendingBlock.current;pendingBlock.current=null;
        const preferred = landingEdge === "end" ? current.segments.at(-1)?.id : current.segments[0]?.id;
        const chosen=wanted&&current.segments.some(s=>s.id===wanted)?wanted:current.segments.some(s=>s.id===requested)?requested!:preferred||"";
        // Соседний текст нужен до показа, только если краевая реплика может продолжаться через границу листа.
        // Условия — необходимая часть boundaryContinues, проверяемая по одной текущей стороне; остальное догрузится фоном.
        const needPrevious=chosen!==""&&chosen===current.segments[0]?.id&&current.flags.firstOk&&current.flags.firstLower;
        const needNext=chosen!==""&&chosen===current.segments.at(-1)?.id&&current.flags.lastOk&&current.flags.lastOpen;
        const stitched=(previous:TextBundle|undefined,next:TextBundle|undefined):BoundaryState=>({previous:previous&&{...previous,comments:[]},next:next&&{...next,comments:[]},joinsPrevious:Boolean(previous&&boundaryContinues({...previous,comments:[]},{...current,comments:[]})),joinsNext:Boolean(next&&boundaryContinues({...current,comments:[]},{...next,comments:[]}))});
        const previousNow=needPrevious?await previousText:undefined, nextNow=needNext?await nextText:undefined;
        if (controller.signal.aborted) return;
        setSegments(current.segments);
        setBoundaries(stitched(previousNow,nextNow));
        setSelectedBlock(chosen);
        setStatus("ready");
        const fail=(reason:unknown)=>{ if (!controller.signal.aborted) { setStatus("error"); setError(reason instanceof Error ? reason.message : String(reason)); } };
        // Раши и Тосафот текущей стороны появляются сразу, как придут links, не дожидаясь соседей.
        void currentRaw.then(raw=>{ const own=sourceComments(raw,sefaria,idsOf(current)); if (controller.signal.aborted) return; setComments(own); setCommentsReady(true); }).catch(fail);
        const [previous,next]=await Promise.all([previousText,nextText]);
        if (controller.signal.aborted) return;
        setBoundaries(stitched(previous,next));
        // Фоновая волна: комментарии. Статья показана без них; Раши и Тосафот появляются, когда придут links.
        try {
          await currentRaw;
          const [previousComments,nextComments]=await Promise.all([
            previous?previousRaw.then(raw=>sourceComments(raw,sefaria,idsOf(previous))).catch(()=>[]):[],
            next?nextRaw.then(raw=>sourceComments(raw,sefaria,idsOf(next))).catch(()=>[]):[],
          ]);
          if (controller.signal.aborted) return;
          setBoundaries(old=>({...old,previous:old.previous&&{...old.previous,comments:previousComments},next:old.next&&{...old.next,comments:nextComments}}));
          setLinksReady(true);
        } catch (reason) { fail(reason); }
      } catch (reason) {
        if (!controller.signal.aborted) { setStatus("error"); setError(reason instanceof Error ? reason.message : String(reason)); }
      }
    })();
    return () => controller.abort();
  }, [restored, tractate, pageKey, landingEdge]);

  const move = (direction:-1|1) => {
    if (direction < 0) { if (isFirst) return; setLandingEdge("end"); if (side === "b") setSide("a"); else { setDaf((value) => value - 1); setSide("b"); } }
    else { if (isLast) return; setLandingEdge("start"); if (side === "a") setSide("b"); else { setDaf((value) => value + 1); setSide("a"); } }
  };
  const selectWord = useCallback((blockId:string, word:string) => { selSource.current = "pdf"; setSelectedBlock(blockId); setSelectedWord(word); }, []);
  const located = useCallback((locatedBlock?:string) => { setBlockLocated(true); }, []);
  const selectedRef = useRef(selectedBlock);
  selectedRef.current = selectedBlock;
  const selected = useMemo(() => segments.find((item) => item.id === selectedBlock), [segments, selectedBlock]);
  const flowMode = view.mode === "page" && view.translation && status === "ready" && !!selected;
  // новая реплика въезжает с той стороны, откуда её «потянули»
  useEffect(() => {
    const dir = slideDir.current;
    if (!dir) return;
    slideDir.current = 0;
    const el = bodyRef.current;
    if (!el) return;
    el.style.transition = "none"; el.style.transform = "";
    el.animate([{ translate: `${dir * 100}vw 0` }, { translate: "0 0" }], { duration: 260, easing: "ease-out" });
  }, [selectedBlock, pageKey]);
  // подвести перевод листа к выбранной реплике (по связке или после свайпа); собственную прокрутку читателя это не трогает
  const scrollToReply = () => {
    const item = document.querySelector<HTMLElement>(`.flowItem[data-ref="${CSS.escape(selectedBlock)}"]`);
    if (!item) return;
    programmaticScrollUntil.current = Date.now() + 900;
    item.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  // связка листа и перевода: выбор реплики в одном месте подстраивает другое (выключена — ничего само не двигается)
  useEffect(() => {
    const source = selSource.current;
    if (!source) return;
    selSource.current = null;
    if (!view.link) return;
    if (source === "pdf") { if (view.mode === "page" && view.translation) window.setTimeout(scrollToReply, 60); }
    else { linkFocus.current = true; focusBlock.current?.(selectedBlock); window.setTimeout(() => { linkFocus.current = false; }, 500); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBlock]);
  // при включённой связке прокрутка сплошного перевода в шторке подвигает лист к реплике у верхнего края; выбранная реплика при этом не меняется
  useEffect(() => {
    if (!sheetMode || !view.link || view.mode !== "page") return;
    const root = studyRef.current;
    if (!root) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (Date.now() < programmaticScrollUntil.current) return;
        const head = root.querySelector<HTMLElement>(".sheetHead");
        const edge = root.getBoundingClientRect().top + (head?.offsetHeight ?? 60) + 6;
        for (const item of root.querySelectorAll<HTMLElement>(".flowItem[data-ref]")) {
          if (item.getBoundingClientRect().bottom > edge) {
            // выделение статьи не меняется: за позицией обзора в переводе следует только лист
            const ref = item.dataset.ref;
            if (ref && ref !== lastFollowed.current) {
              lastFollowed.current = ref;
              linkFocus.current = true; focusBlock.current?.(ref);
              window.setTimeout(() => { linkFocus.current = false; }, 300);
            }
            break;
          }
        }
      });
    };
    root.addEventListener("scroll", onScroll, { passive: true });
    return () => { root.removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); };
  }, [sheetMode, view.link, view.mode]);
  // окно статьи можно двигать за любое место, кроме текста; положение запоминается; край окна всегда остаётся на экране
  useEffect(() => {
    try { const saved = JSON.parse(window.localStorage.getItem("daf-ru-article-popup") || "null"); if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) { setPopupPos({ x: saved.x, y: saved.y }); popupLive.current = { x: saved.x, y: saved.y }; } } catch { /* положение по умолчанию */ }
  }, []);
  const clampPopup = (x: number, y: number) => {
    const el = popupRef.current;
    if (!el) return { x, y };
    const rect = el.getBoundingClientRect(), baseLeft = rect.left - popupLive.current.x, baseTop = rect.top - popupLive.current.y;
    const left = Math.min(window.innerWidth - 80, Math.max(80 - rect.width, baseLeft + x)), top = Math.min(window.innerHeight - 44, Math.max(0, baseTop + y));
    return { x: left - baseLeft, y: top - baseTop };
  };
  useEffect(() => {
    if (!articlePopup) return;
    const timer = window.setTimeout(() => { const next = clampPopup(popupPos.x, popupPos.y); if (next.x !== popupPos.x || next.y !== popupPos.y) { popupLive.current = next; setPopupPos(next); } }, 0);
    return () => window.clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [articlePopup]);
  const ownText = (el: HTMLElement) => [...el.childNodes].some((node) => node.nodeType === 3 && (node.textContent || "").trim() !== "");
  const popupDown = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (event.button !== 0 || target.closest("button, a, input, select, textarea, label, [contenteditable]") || ownText(target)) return;
    popupDrag.current = { x0: event.clientX, y0: event.clientY, px: popupLive.current.x, py: popupLive.current.y };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* указатель уже снят */ }
  };
  const popupMove = (event: React.PointerEvent<HTMLElement>) => {
    const drag = popupDrag.current, el = popupRef.current;
    if (!drag || !el) return;
    const next = clampPopup(drag.px + event.clientX - drag.x0, drag.py + event.clientY - drag.y0);
    popupLive.current = next;
    el.style.transform = `translate(${next.x}px, ${next.y}px)`;
  };
  const popupUp = () => {
    if (!popupDrag.current) return;
    popupDrag.current = null;
    setPopupPos({ ...popupLive.current });
    try { window.localStorage.setItem("daf-ru-article-popup", JSON.stringify(popupLive.current)); } catch { /* не сохранилось — не страшно */ }
  };
  useEffect(() => { if (!flowMode) setArticlePopup(false); }, [flowMode]);
  useEffect(() => {
    if (!articlePopup) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setArticlePopup(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [articlePopup]);
  useEffect(() => {
    if (!swipeScroll.current) return;
    swipeScroll.current = false;
    if (sheetMode && view.mode === "page") window.setTimeout(() => scrollToReply(), 50);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBlock]);
  const linked = useMemo(() => comments.filter((item) => item.base === selectedBlock), [comments, selectedBlock]);
  const rashi = useMemo(() => linked.filter((item) => item.commentator === "Rashi"), [linked]);
  const tosafot = useMemo(() => linked.filter((item) => item.commentator === "Tosafot"), [linked]);
  const unitSegments = useMemo(() => {
    if(!selected) return [];
    const first=segments[0]?.id===selected.id, last=segments.at(-1)?.id===selected.id;
    if(first && boundaries.joinsPrevious && boundaries.previous?.segments.length) return [boundaries.previous.segments.at(-1)!,selected];
    if(last && boundaries.joinsNext && boundaries.next?.segments.length) return [selected,boundaries.next.segments[0]];
    return [selected];
  },[selected,segments,boundaries]);
  const isSpanningUnit=unitSegments.length===2;
  // В режиме «Весь лист» перевод Гемары выводится сплошным текстом выше, в карточке реплики его нет.
  const vocalKey=`${tractate.sefaria}|${pageKey}`;
  const vocalSide=vocal?.key===vocalKey?vocal.data:null;
  // Стороны, сопоставленные в приложении: своя и соседние (стыковочные реплики берут слова из обеих сторон).
  const wordsNow=wordsFile?.tractate===tractate.sefaria?wordsFile.file:null;
  // Оригинал с огласовками скрыт, пока не пришёл файл слов трактата (чтобы текст не «перескакивал»); если оригинал или огласовки выключены, ждать нечего.
  const wordsPending=view.original&&view.niqqud&&wordsFile?.tractate!==tractate.sefaria;
  const alignedSides=useMemo(()=>{
    const out:Record<string,VocalSide|null>={};
    if(!wordsNow)return out;
    const add=(key:string,list:DafSegment[])=>{if(list.length&&list[0].id.startsWith(`${key}:`))out[key]=alignFromFile(wordsNow,key,list.map((item)=>({id:item.id,text:item.text})));};
    add(pageKey,segments);
    if(boundaries.previous)add(boundaries.previous.pageKey,boundaries.previous.segments);
    if(boundaries.next)add(boundaries.next.pageKey,boundaries.next.segments);
    return out;
  },[wordsNow,pageKey,segments,boundaries]);
  const vocalOf=(id:string)=>{const key=id.split(":")[0];return alignedSides[key]??(key===pageKey?vocalSide:null);};
  const currentVocal=alignedSides[pageKey]??vocalSide;
  const showCardTranslation=view.translation&&view.mode==="reply";
  const cardHasContent=view.title||view.original||showCardTranslation||view.explanation;
  const unitRef=isSpanningUnit?`${tractate.sefaria} ${unitSegments[0].id}-${unitSegments[1].id}`:undefined;
  const commentsForRef = useCallback((ref:string) => {
    const key=ref.split(":")[0];
    const source=key===pageKey?comments:key===boundaries.previous?.pageKey?boundaries.previous.comments:key===boundaries.next?.pageKey?boundaries.next.comments:[];
    const linkedToPart=source.filter((item)=>item.base===ref);
    return {rashi:linkedToPart.filter((item)=>item.commentator==="Rashi"),tosafot:linkedToPart.filter((item)=>item.commentator==="Tosafot")};
  },[pageKey,comments,boundaries]);
  const unitPages = useMemo(() => unitSegments.map((part)=>({ref:part.id,...commentsForRef(part.id)})),[unitSegments,commentsForRef]);
  const savedArticle = tractate.sefaria === "Bekhorot" && selectedBlock === "2a:3";
  const activeGeneratedArticle = articleForSelection(generatedArticle, tractate.sefaria, selectedBlock);
  const currentArticleLoad = articleForSelection(articleLoad, tractate.sefaria, selectedBlock);
  const pageOptions = Array.from({length:tractate.lastDaf-1},(_,i)=>i+2).flatMap((number) => ["a","b"].filter((amud) => !(number===tractate.lastDaf&&tractate.lastSide==="a"&&amud==="b")).map((amud) => `${number}${amud}`));
  const nearbyStart = Math.max(2, Math.min(daf <= 3 ? 2 : daf - 1, Math.max(2, tractate.lastDaf - 2)));
  const nearbyPages = [nearbyStart,nearbyStart+1,nearbyStart+2].filter((number)=>number<=tractate.lastDaf).flatMap((number)=>["a","b"].filter((amud)=>!(number===tractate.lastDaf&&tractate.lastSide==="a"&&amud==="b")).map((amud)=>`${number}${amud}`));
  const neighborComments = useMemo(()=>[...(boundaries.previous?.comments??[]),...(boundaries.next?.comments??[])],[boundaries]);
  const openComment = (pageKey:string, blockId?:string) => { pendingBlock.current=blockId??null; choosePage(pageKey); };
  const choosePage = (value:string) => { setLandingEdge("start"); setDaf(Number(value.slice(0,-1))); setSide(value.endsWith("b")?"b":"a"); };
  const openUnitPart = (ref:string) => { const key=ref.split(":")[0]; setLandingEdge(key===boundaries.previous?.pageKey?"end":"start");setDaf(Number(key.slice(0,-1)));setSide(key.endsWith("b")?"b":"a"); };
  const selectedIndex=segments.findIndex((item)=>item.id===selectedBlock);
  const previousReply=selectedIndex>0?segments[selectedIndex-1]?.id:boundaries.previous?.segments.at(-1)?.id;
  const nextReply=selectedIndex>=0&&selectedIndex<segments.length-1?segments[selectedIndex+1]?.id:boundaries.next?.segments[0]?.id;
  const openReply=(ref:string|undefined,direction:"previous"|"next")=>{if(!ref)return;selSource.current="text";const key=ref.split(":")[0];if(key===pageKey){setSelectedBlock(ref);setSelectedWord(null);return;}setLandingEdge(direction==="previous"?"end":"start");setDaf(Number(key.slice(0,-1)));setSide(key.endsWith("b")?"b":"a");};
  // компьютер: PgUp/PgDn листают страницы, ↑/↓ переходят между фразами; свайп двумя пальцами у края листа листает страницы
  const [edgeHint, setEdgeHint] = useState<{ dir: 1 | -1; p: number; label: string; top: number; height: number; edge: number } | null>(null);
  const ru = (n: number, s: string) => `${n}${s === "a" ? "а" : "б"}`;
  const nextLabel = side === "a" ? ru(daf, "b") : ru(daf + 1, "a"), prevLabel = side === "b" ? ru(daf, "a") : ru(daf - 1, "b");
  const deskNav = useRef({ move, isFirst, isLast, openReply, previousReply, nextReply, sheetMode, nextLabel, prevLabel });
  deskNav.current = { move, isFirst, isLast, openReply, previousReply, nextReply, sheetMode, nextLabel, prevLabel };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const n = deskNav.current;
      if (n.sheetMode || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, select, textarea, [contenteditable], dialog, [role=dialog]") || document.querySelector("dialog[open]")) return;
      if (event.key === "PageDown" && !n.isLast) { event.preventDefault(); n.move(1); }
      else if (event.key === "PageUp" && !n.isFirst) { event.preventDefault(); n.move(-1); }
      else if (event.key === "ArrowDown" && n.nextReply) { event.preventDefault(); n.openReply(n.nextReply, "next"); }
      else if (event.key === "ArrowUp" && n.previousReply) { event.preventDefault(); n.openReply(n.previousReply, "previous"); }
    };
    // свайп двумя пальцами: по листу двигает его сам; если жест начался у края, дальнейшее «натяжение» листает страницу (с подсказкой у края)
    let last = 0, acc = 0, horizontal = false, edgeStart = false, done = false, hideTimer = 0;
    const THRESHOLD = 150;
    const onWheel = (event: WheelEvent) => {
      const n = deskNav.current;
      const view = event.target instanceof Element ? event.target.closest<HTMLElement>(".dafViewport") : null;
      if (!view || n.sheetMode || event.ctrlKey) return;
      const now = Date.now();
      const maxLeft = view.scrollWidth - view.clientWidth;
      if (now - last > 160) {
        acc = 0; done = false;
        horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY) * 1.5;
        edgeStart = horizontal && (event.deltaX > 0 ? view.scrollLeft >= maxLeft - 2 : view.scrollLeft <= 1);
      }
      last = now;
      if (!horizontal) return;
      // горизонтальный жест забираем целиком: иначе браузер уходит по истории
      event.preventDefault();
      const dir = event.deltaX > 0 ? 1 : -1;
      const atEdge = dir > 0 ? view.scrollLeft >= maxLeft - 2 : view.scrollLeft <= 1;
      if (!atEdge) { view.scrollLeft += event.deltaX; if (acc) { acc = 0; setEdgeHint(null); } return; }
      if (!edgeStart || done) return;
      if (acc && Math.sign(acc) !== dir) acc = 0;
      if ((dir > 0 && n.isLast) || (dir < 0 && n.isFirst)) return;
      acc += event.deltaX;
      const p = Math.min(1, Math.abs(acc) / THRESHOLD);
      const box = view.getBoundingClientRect();
      window.clearTimeout(hideTimer);
      if (p >= 1) {
        done = true; setEdgeHint(null);
        n.move(dir);
        return;
      }
      setEdgeHint({ dir, p, label: dir > 0 ? n.nextLabel : n.prevLabel, top: box.top, height: box.height, edge: dir > 0 ? box.right : box.left });
      hideTimer = window.setTimeout(() => setEdgeHint(null), 220);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("wheel", onWheel); window.clearTimeout(hideTimer); };
  }, []);

  useEffect(() => {
    if(!selected || status!=="ready") return;
    const controller=new AbortController();
    const identity={tractate:tractate.sefaria,ref:selectedBlock};
    const cacheKey=articleCacheKey(identity.tractate,identity.ref,articleRetry);
    const asArticle=(article:GeneratedArticle|null)=>article?{...article,...identity,generatedAt:article.updatedAt||article.generatedAt}:null;
    // Уже загруженный разбор этой реплики показывается сразу, свежий всё равно запрашивается и тихо заменяет его:
    // повторный выбор реплики не гасит карточку и не сдвигает перевод листа.
    const cached=articleCache.current.get(cacheKey);
    if(cached!==undefined){setGeneratedArticle(asArticle(cached));setArticleLoad({...identity,status:"ready"});}
    else{setGeneratedArticle(null);setArticleLoad(null);}
    fetch(`/api/articles?tractate=${encodeURIComponent(identity.tractate)}&ref=${encodeURIComponent(identity.ref)}`,{signal:controller.signal})
      .then((response)=>readArticleResponse<GeneratedArticle>(response,identity.ref))
      .then((article)=>{
        if(controller.signal.aborted)return;
        articleCache.current.set(cacheKey,article);
        setGeneratedArticle(asArticle(article));
        setArticleLoad({...identity,status:"ready"});
      })
      .catch(()=>{if(!controller.signal.aborted&&cached===undefined)setArticleLoad({...identity,status:"error"});});
    return ()=>controller.abort();
  },[selected,selectedBlock,tractate.sefaria,status,articleRetry]);
  const articleLoadSettled=Boolean(articleForSelection(articleLoad,tractate.sefaria,selectedBlock));
  useEffect(() => {
    if(articleLoadSettled){setLoadingNote(false);return;}
    const timer=window.setTimeout(()=>setLoadingNote(true),LOADING_NOTE_DELAY_MS);
    return ()=>window.clearTimeout(timer);
  },[articleLoadSettled,selectedBlock,tractate.sefaria]);
  // «Весь лист»: переводы всех реплик стороны. Только чтение; на выбранную реплику и редактор не влияет.
  const pageKeyForFlow=`${tractate.sefaria}|${pageKey}|${articleRetry}`;
  useEffect(() => {
    if(view.mode!=="page" || status!=="ready") return;
    const controller=new AbortController(), key=pageKeyForFlow;
    fetch(`/api/articles?tractate=${encodeURIComponent(tractate.sefaria)}&page=${encodeURIComponent(pageKey)}`,{signal:controller.signal})
      .then((response)=>{if(!response.ok)throw new Error("page articles");return response.json() as Promise<{articles?:FlowArticle[]}>;})
      .then((data)=>{if(!controller.signal.aborted)setPageArticles({key,items:Array.isArray(data.articles)?data.articles:[],error:false});})
      .catch(()=>{if(!controller.signal.aborted)setPageArticles({key,items:[],error:true});});
    return ()=>controller.abort();
  },[view.mode,status,tractate.sefaria,pageKey,pageKeyForFlow]);
  // Огласованный текст стороны листа: статический файл public/vocal/<Трактат>/<сторона>.json; нет файла — прежний текст.
  useEffect(() => {
    const controller=new AbortController(), key=`${tractate.sefaria}|${pageKey}`;
    fetch(`/vocal/${encodeURIComponent(tractate.sefaria)}/${pageKey}.json`,{signal:controller.signal})
      .then((response)=>response.ok?response.json():null)
      .catch(()=>null)
      .then((data)=>{if(!controller.signal.aborted)setVocal({key,data:isVocalSide(data)?data:null});});
    return ()=>controller.abort();
  },[tractate.sefaria,pageKey]);
  // Словарь подгружается при первом клике по слову; нет файла — карточка скажет, что слова в словаре нет.
  useEffect(() => {
    if(!wordCard || lexIndex || lexRequested.current) return;
    lexRequested.current=true;
    const fromFiles=()=>Promise.all(LEXICON_FILES.map((path)=>fetch(path).then((response)=>response.ok?response.json():null).catch(()=>null)))
      .then((files)=>{const ok=files.filter(isLexicon) as Lexicon[];if(ok.length){const merged=mergeLexicons(ok);setLexIndex(buildIndex(merged));setLexStatus(merged.status);}else{setLexIndex(new Map());setLexStatus("словарь не загружен");}});
    // словарь живёт в базе; если база не ответила — статические файлы
    loadLexiconBundle(draftTermsVisible()||user?.role==="admin").then((bundle)=>{if(bundle){setLexIndex(buildIndex(bundle.lexicon));setLexStatus(bundle.lexicon.status);}else return fromFiles();});
  },[wordCard,lexIndex]);
  // Статьи-формулы грузятся заранее (в простое), чтобы при первом клике по слову сразу знать границы оборота.
  useEffect(()=>{
    let live=true;
    const fromFiles=()=>Promise.all(FORMULA_FILES.map((path)=>fetch(path).then((response)=>response.ok?response.json():null).catch(()=>null)))
      .then((files)=>{if(live)setFormulaList(mergeFormulas(files.filter(isFormulaFile) as FormulaFile[]));});
    const load=()=>loadLexiconBundle(draftTermsVisible()||user?.role==="admin").then((bundle)=>{if(!live)return;if(bundle)setFormulaList(bundle.formulas);else return fromFiles();});
    const timer=window.setTimeout(load,800);
    return ()=>{live=false;window.clearTimeout(timer);};
  },[user?.role]);
  // после правки словаря админом: перечитать словарь и термины, карточка перерисуется сама
  const reloadLexicon=useCallback(()=>{resetLexiconCache();loadLexiconBundle(true).then((bundle)=>{if(bundle){setLexIndex(buildIndex(bundle.lexicon));setFormulaList(bundle.formulas);}});},[]);
  const openWordCard=useCallback((word:string,box:WordBox,ref:string|undefined,source:"text"|"pdf")=>setWordCard({word:cleanWord(word),box,ref,source}),[]);
  const closeWordCard=useCallback(()=>setWordCard(null),[]);
  const saveWordToCollection=(word:string)=>{const next=words.includes(word)?words:[word,...words];setWords(next);localStorage.setItem("havruta-dictionary",JSON.stringify(next));};
  // Клик по ивритскому слову в тексте страницы (оригинал, огласованный оригинал, комментарии, сплошной лист).
  const onStudyClick=(event:React.MouseEvent<HTMLElement>)=>{
    const target=event.target as HTMLElement;
    if(!target.closest('[lang="he"]')||target.closest("button, a, select, input, textarea"))return;
    // палец: словарь только по быстрому двойному тапу, выделение не трогаем (долгое нажатие клика не даёт);
    // мышь: Alt/Option+клик — всегда сразу; одиночный клик (если включён в «Настройках») открывает карточку через 250 мс,
    // если не пришёл второй клик, и не открывает при выделенном фрагменте (ни при клике, ни к моменту открытия)
    const touch=coarsePointer();
    if(touch&&!studyTaps.current.register({t:Date.now(),x:event.clientX,y:event.clientY}))return;
    const pick=wordAtPoint(event.clientX,event.clientY);
    if(!pick)return;
    const ref=target.closest<HTMLElement>("[data-ref]")?.dataset.ref;
    const open=()=>openWordCard(pick.word,pick.box,ref,"text");
    if(touch||event.altKey)open();
    else if(dict.open==="click")studyGate.current.click(open,()=>!window.getSelection()?.isCollapsed);
  };
  // слово под указателем, если это иврит в тексте страницы (не кнопка, не ссылка, не поле)
  const studyWordAt=(event:React.MouseEvent<HTMLElement>)=>{
    const target=event.target as HTMLElement;
    if(!target.closest('[lang="he"]')||target.closest("button, a, select, input, textarea"))return null;
    const pick=wordAtPoint(event.clientX,event.clientY);
    return pick?{pick,ref:target.closest<HTMLElement>("[data-ref]")?.dataset.ref}:null;
  };
  // двойной клик (если включён): карточка сразу; слово остаётся выделенным
  const onStudyDoubleClick=(event:React.MouseEvent<HTMLElement>)=>{
    if(coarsePointer()||dict.open!=="double")return;
    const found=studyWordAt(event);
    if(!found)return;
    studyGate.current.cancel();
    openWordCard(found.pick.word,found.pick.box,found.ref,"text");
  };
  // клик двумя пальцами по тачпаду / правая кнопка (если включено): карточка вместо меню браузера; при выделенном тексте меню остаётся
  const onStudyContextMenu=(event:React.MouseEvent<HTMLElement>)=>{
    if(coarsePointer()||dict.open!=="twoFinger")return;
    const found=studyWordAt(event);
    if(!found)return;
    // на Mac правый клик сам выделяет слово под курсором — это не мешает; меню браузера остаётся, только если выделено что-то другое (фраза)
    const selection=window.getSelection();
    if(selection&&!selection.isCollapsed){
      const rects=[...Array(selection.rangeCount).keys()].flatMap((index)=>[...selection.getRangeAt(index).getClientRects()]);
      if(!isOnlyWordUnderPointer(selection.toString(),rects,{x:event.clientX,y:event.clientY},found.pick.word))return;
    }
    event.preventDefault();
    studyGate.current.cancel();
    openWordCard(found.pick.word,found.pick.box,found.ref,"text");
  };
  useEffect(()=>{
    let live=true;
    loadWordsFile(tractate.sefaria).then((file)=>{if(live)setWordsFile({tractate:tractate.sefaria,file});});
    return ()=>{live=false;};
  },[tractate.sefaria]);
  useEffect(()=>{setView(loadView(window.localStorage));setViewLoaded(true);},[]);
  useEffect(()=>{if(viewLoaded)saveView(window.localStorage,view);},[view,viewLoaded]);
  useEffect(()=>{setDict(loadDict(window.localStorage));setDictLoaded(true);},[]);
  useEffect(()=>{if(dictLoaded)saveDict(window.localStorage,dict);},[dict,dictLoaded]);
  const flowSegments=useMemo(()=>segments.map((segment)=>({...segment,text:originalText(segment.text,{niqqud:view.niqqud},vocalizedSegment(alignedSides[segment.id.split(":")[0]]??(vocal?.key===`${tractate.sefaria}|${pageKey}`?vocal.data:null),segment.id,segment.text))})),[segments,alignedSides,vocal,view.niqqud,tractate.sefaria,pageKey]);
  const flowItems=useMemo(()=>buildPageFlow(flowSegments,pageArticles?.key===pageKeyForFlow?pageArticles.items:[],selectedBlock),[flowSegments,pageArticles,pageKeyForFlow,selectedBlock]);

  const emptyComment = (item:CommentaryLink):GeneratedComment => ({ref:item.ref,translation:"",explanation:""});
  const promptForAI = () => {
    if(!selected)return "";
    const instruction="Ты готовишь учебную статью Daf-Ru на русском языке. Используй только переданные оригиналы, не изменяй и не дополняй их. Дай точный, близкий к тексту перевод и короткое ясное объяснение. Для каждого комментария верни отдельный перевод и объяснение. Ответь ТОЛЬКО JSON без markdown.";
    if(!isSpanningUnit)return `${instruction}\nСхема: {"title":"...","translation":"...","explanation":"...","rashi":[{"ref":"...","translation":"...","explanation":"..."}],"tosafot":[{"ref":"...","translation":"...","explanation":"..."}]}\n\nТрактат: ${tractate.ru}\nРеплика: ${selectedBlock}\nГемара: ${selected.text}\nРаши: ${JSON.stringify(rashi.map(x=>({ref:x.ref,original:x.text})))}\nТосафот: ${JSON.stringify(tosafot.map(x=>({ref:x.ref,original:x.text})))}`;
    const sourcePages=unitPages.map((entry)=>({ref:entry.ref,rashi:entry.rashi.map(x=>({ref:x.ref,original:x.text})),tosafot:entry.tosafot.map(x=>({ref:x.ref,original:x.text}))}));
    return `${instruction}\nЭто одна реплика, физически рассечённая границей двух листов. Переведи её как единое целое, но верни отдельный перевод каждой части. Объяснение общее. Комментарии привязаны к соответствующей части Гемары независимо от того, на каком печатном листе они расположены.\nСхема: {"title":"...","parts":[{"ref":"${unitSegments[0].id}","translation":"..."},{"ref":"${unitSegments[1].id}","translation":"..."}],"explanation":"...","pages":[{"ref":"${unitSegments[0].id}","rashi":[],"tosafot":[]},{"ref":"${unitSegments[1].id}","rashi":[],"tosafot":[]}]}\n\nТрактат: ${tractate.ru}\nСоставная реплика: ${unitRef}\nЧасти Гемары: ${JSON.stringify(unitSegments.map(x=>({ref:x.id,original:x.text})))}\nКомментарии по страницам: ${JSON.stringify(sourcePages)}`;
  };
  const openEditor = () => {
    setImportMessage("");
    if(!canEditArticles || currentArticleLoad?.status!=="ready")return;
    const fresh:GeneratedArticle={tractate:tractate.sefaria,ref:selectedBlock,title:"",translation:"",explanation:"",rashi:rashi.map(emptyComment),tosafot:tosafot.map(emptyComment),generatedAt:new Date().toISOString(),provider:"ChatGPT"};
    if(isSpanningUnit){fresh.unitRef=unitRef;fresh.parts=unitSegments.map((part)=>({ref:part.id,translation:""}));fresh.pages=unitPages.map((entry)=>({ref:entry.ref,rashi:entry.rashi.map(emptyComment),tosafot:entry.tosafot.map(emptyComment)}));}
    const previous=activeGeneratedArticle;
    setDraft(previous ? {...previous,rashi:includeSourceComments(previous.rashi,fresh.rashi),tosafot:includeSourceComments(previous.tosafot,fresh.tosafot),...(fresh.pages?{pages:fresh.pages.map(page=>{const old=previous.pages?.find(p=>p.ref===page.ref);return {...page,rashi:includeSourceComments(old?.rashi||[],page.rashi),tosafot:includeSourceComments(old?.tosafot||[],page.tosafot)};})}:{})} : fresh);setImportText("");setEditorMessage("");setEditorOpen(true);
  };
  const copyPrompt = async () => { try { await navigator.clipboard.writeText(promptForAI()); setCopied(true);setEditorMessage("");window.setTimeout(()=>setCopied(false),1800); } catch { setEditorMessage("Браузер не разрешил копирование. Выделите задание вручную."); } };
  const parseImport = (text=importText) => { if(!draft)return;try {
    const response=readModelResponse(text);
    if(response.recoveredText)setImportText(response.recoveredText);
    const unit:Unit={id:unitRef||selectedBlock,boundary:isSpanningUnit,parts:unitSegments.map(part=>{const comments=unitPages.find(p=>p.ref===part.id);return {ref:part.id,original:part.text,rashi:(comments?.rashi||[]).map(c=>({ref:c.ref,original:c.text})),tosafot:(comments?.tosafot||[]).map(c=>({ref:c.ref,original:c.text}))};})};
    const previous=mergeDraft(emptyDraft(unit),{title:draft.title,explanation:draft.explanation,parts:draft.parts||[{ref:draft.ref,translation:draft.translation}],pages:draft.pages||[{ref:draft.ref,rashi:draft.rashi,tosafot:draft.tosafot}]});
    const imported=importDraft(unit,response.value,previous),current=imported.pages.find(p=>p.ref===draft.ref)!;
    const keep=(next:GeneratedComment[],old:GeneratedComment[])=>[...next,...old.filter(c=>!next.some(n=>n.ref===c.ref))];
    const pages=imported.pages.map(p=>{const old=draft.pages?.find(x=>x.ref===p.ref);return {...p,rashi:keep(p.rashi,old?.rashi||[]),tosafot:keep(p.tosafot,old?.tosafot||[])};});
    setDraft({...draft,title:imported.title,explanation:imported.explanation,translation:imported.parts.map(p=>p.translation).join(' '),...(isSpanningUnit?{parts:imported.parts,pages}:{}),rashi:keep(current.rashi,draft.rashi),tosafot:keep(current.tosafot,draft.tosafot)});
    const missing=missingFields(imported);setImportMessage((response.suffix?`Закрывающие скобки восстановлены: ${response.suffix}. `:'')+'Ответ разобран. Проверьте материал.'+(missing.length?` Не заполнено: ${missing.join('; ')}.`:''));
  } catch(reason) {setImportMessage(reason instanceof Error?reason.message:'Не удалось разобрать ответ.');} };

  const saveArticle = async () => { if(!draft)return; setSaving(true);setEditorMessage(""); try { const response=await fetch("/api/articles",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({...draft,tractate:draft.tractate,ref:draft.ref,asDraft:draft.draft===true})}); const data=await response.json() as {error?:string;article:GeneratedArticle}; if(!response.ok)throw new Error(data.error||"Ошибка сохранения"); setGeneratedArticle({...data.article,tractate:draft.tractate,generatedAt:data.article.updatedAt||draft.generatedAt,draft:draft.draft});setEditorOpen(false); } catch(reason){setEditorMessage(reason instanceof Error?reason.message:String(reason));} finally{setSaving(false);} };
  const robotAction=async(action:"approve"|"reject")=>{
    const article=activeGeneratedArticle; if(!article?.draft)return;
    if(action==="reject"&&!window.confirm("Отклонить черновик? Он будет удалён, а фраза вернётся в очередь заданий."))return;
    try{const response=await fetch("/api/robot",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action,tractate:article.tractate,ref:article.ref})});const data=await response.json() as {error?:string};if(!response.ok)throw new Error(data.error||"Не удалось выполнить действие");setGeneratedArticle(null);setArticleRetry(value=>value+1);}
    catch(reason){window.alert(reason instanceof Error?reason.message:String(reason));}
  };
  const openUsers=()=>{window.location.href="/admin";};
  useEffect(() => {
    if (!selected || status!=="ready" || !canEditArticles) return;
    const context = (document as Document & { modelContext?:ModelContext }).modelContext;
    if (typeof context?.registerTool !== "function") { setSiteToolsAvailable(false); return; }
    setSiteToolsAvailable(true);
    const controller = new AbortController();
    const register = async () => {
      await context.registerTool({
        name:"get_selected_talmud_fragment",
        description:"Получить выбранную сейчас реплику Талмуда и связанные с ней оригинальные комментарии Раши и Тосафот из проверенного корпуса Sefaria. Используйте перед созданием русской учебной статьи.",
        inputSchema:{type:"object",properties:{},additionalProperties:false},
        annotations:{readOnlyHint:true},
        execute:async () => ({
          task:"Создайте точный русский перевод и краткое учебное объяснение выбранной реплики. Затем обязательно вызовите show_generated_talmud_article, чтобы показать результат на странице. Не переписывайте и не исправляйте оригиналы: они будут показаны сайтом только из корпуса.",
          tractate:tractate.ru,
          sefariaTractate:tractate.sefaria,
          ref:selectedBlock,
          kind:selected.kind,
          original:selected.text,
          unitRef,
          parts:unitSegments.map((part)=>({ref:part.id,original:part.text})),
          pages:unitPages.map((page)=>({ref:page.ref,rashi:page.rashi.map((item)=>({ref:item.ref,original:item.text})),tosafot:page.tosafot.map((item)=>({ref:item.ref,original:item.text}))})),
          rashi:rashi.map((item)=>({ref:item.ref,original:item.text})),
          tosafot:tosafot.map((item)=>({ref:item.ref,original:item.text})),
          outputRules:{language:"ru",translation:"точный, близкий к оригиналу",explanation:"краткое и ясное",originals:"никогда не генерировать"},
        }),
      }, {signal:controller.signal});
      await context.registerTool({
        name:"show_generated_talmud_article",
        description:isSpanningUnit?`Показать в Daf-Ru единый разбор составной реплики ${unitRef}, разделив перевод строго на части ${unitSegments.map(x=>x.id).join(" и ")}.`:`Показать в Daf-Ru готовые русский перевод и объяснение только для текущей реплики ${selectedBlock}. Оригиналы не принимаются: страница сохраняет оригиналы Sefaria.`,
        inputSchema:isSpanningUnit?{
          type:"object",
          properties:{
            ref:{type:"string",const:selectedBlock},
            title:{type:"string"},
            parts:{type:"array",items:{type:"object",properties:{ref:{type:"string"},translation:{type:"string"}},required:["ref","translation"],additionalProperties:false}},
            explanation:{type:"string"},
            pages:{type:"array",items:{type:"object",properties:{ref:{type:"string"},rashi:{type:"array",items:{type:"object",properties:{ref:{type:"string"},translation:{type:"string"},explanation:{type:"string"}},required:["ref","translation","explanation"],additionalProperties:false}},tosafot:{type:"array",items:{type:"object",properties:{ref:{type:"string"},translation:{type:"string"},explanation:{type:"string"}},required:["ref","translation","explanation"],additionalProperties:false}}},required:["ref","rashi","tosafot"],additionalProperties:false}},
          },
          required:["ref","title","parts","explanation","pages"],additionalProperties:false,
        }:{
          type:"object",
          properties:{
            ref:{type:"string",const:selectedBlock,description:"Точный ref текущей реплики"},
            title:{type:"string",description:"Короткий русский заголовок"},
            translation:{type:"string",description:"Точный русский перевод реплики"},
            explanation:{type:"string",description:"Краткое ясное объяснение"},
            rashi:{type:"array",items:{type:"object",properties:{ref:{type:"string"},translation:{type:"string"},explanation:{type:"string"}},required:["ref","translation","explanation"],additionalProperties:false}},
            tosafot:{type:"array",items:{type:"object",properties:{ref:{type:"string"},translation:{type:"string"},explanation:{type:"string"}},required:["ref","translation","explanation"],additionalProperties:false}},
          },
          required:["ref","title","translation","explanation","rashi","tosafot"],
          additionalProperties:false,
        },
        annotations:{readOnlyHint:false,idempotentHint:true},
        execute:async (input) => {
          if (input.ref !== selectedBlock) throw new Error(`Ожидалась реплика ${selectedBlock}`);
          const toComments = (value:unknown, allowed:CommentaryLink[]) => Array.isArray(value) ? value.flatMap((entry) => {
            if (!entry || typeof entry !== "object") return [];
            const item = entry as Record<string, unknown>;
            const ref = String(item.ref || "");
            if (!allowed.some((comment)=>comment.ref===ref)) return [];
            return [{ref,translation:String(item.translation || ""),explanation:String(item.explanation || "")}];
          }) : [];
          if(isSpanningUnit){
            const receivedParts=Array.isArray(input.parts)?input.parts as GeneratedPart[]:[];
            const receivedPages=Array.isArray(input.pages)?input.pages as GeneratedPage[]:[];
            if(unitSegments.some((part)=>!receivedParts.some((item)=>item.ref===part.id)))throw new Error("AI должен вернуть отдельный перевод каждой части составной реплики");
            const currentPage=receivedPages.find((page)=>page.ref===selectedBlock);
            const article:GeneratedArticle={tractate:tractate.sefaria,ref:selectedBlock,title:String(input.title||"Разбор реплики"),translation:receivedParts.map(x=>x.translation).join(" "),explanation:String(input.explanation||""),unitRef,parts:receivedParts,pages:receivedPages,rashi:currentPage?.rashi||[],tosafot:currentPage?.tosafot||[],generatedAt:new Date().toISOString()};
            setGeneratedArticle(article);
            return {ok:true,shown:true,ref:selectedBlock,unitRef,message:"Составная статья показана. Перевод разделён по физической границе двух листов."};
          }
          const article:GeneratedArticle = {
            tractate:tractate.sefaria,
            ref:selectedBlock,
            title:String(input.title || "Разбор реплики"),
            translation:String(input.translation || ""),
            explanation:String(input.explanation || ""),
            rashi:toComments(input.rashi,rashi),
            tosafot:toComments(input.tosafot,tosafot),
            generatedAt:new Date().toISOString(),
          };
          setGeneratedArticle(article);
          return {ok:true,shown:true,ref:selectedBlock,message:"Статья показана справа в Daf-Ru. Оригиналы оставлены без изменений."};
        },
      }, {signal:controller.signal});
    };
    register().catch(() => setSiteToolsAvailable(false));
    return () => controller.abort();
  }, [blockLocated, selected, selectedBlock, tractate, rashi, tosafot, isSpanningUnit, unitRef, unitSegments, unitPages, canEditArticles]);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 640px)");
    const apply = () => setIsMobile(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
  // the header hides on scroll on phones: portrait (narrow) and landscape (touch screen, low height)
  useEffect(() => {
    const query = window.matchMedia("(max-width: 640px), (pointer: coarse) and (max-height: 500px)");
    let last = window.scrollY;
    const onScroll = () => {
      if (!query.matches) return;
      const now = window.scrollY;
      if (now > last + 8 && now > 90) setHeaderHidden(true);
      else if (now < last - 8 || now <= 90) setHeaderHidden(false);
      last = now;
    };
    const onChange = () => { if (!query.matches) setHeaderHidden(false); };
    onChange();
    query.addEventListener("change", onChange);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { query.removeEventListener("change", onChange); window.removeEventListener("scroll", onScroll); };
  }, []);
  // the "О проекте" window lives inside the menu, which therefore stays open until that window is closed
  useEffect(() => {
    if (!menuOpen) return;
    const closed = (event: Event) => { if (event.target instanceof HTMLDialogElement) setMenuOpen(false); };
    document.addEventListener("close", closed, true);
    return () => document.removeEventListener("close", closed, true);
  }, [menuOpen]);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setMenuOpen(false); };
    // a touch or a click anywhere outside the header closes the menu (the "О проекте" window is a part of it)
    const outside = (event: PointerEvent) => { const target = event.target as HTMLElement; if (!target.closest(".topbar") && !target.closest("dialog")) setMenuOpen(false); };
    window.addEventListener("keydown", close);
    window.addEventListener("pointerdown", outside);
    return () => { window.removeEventListener("keydown", close); window.removeEventListener("pointerdown", outside); };
  }, [menuOpen]);
  // листание реплик в шторке скольжением: перевод едет за пальцем (влево — следующая реплика, вправо — предыдущая),
  // затем уезжает, а новая реплика въезжает с другой стороны. У края экрана жест «назад» браузера не трогаем.
  const springBack = () => {
    const el = bodyRef.current;
    if (!el) return;
    el.style.transition = "transform .2s ease-out";
    el.style.transform = "";
    window.setTimeout(() => { el.style.transition = ""; }, 220);
  };
  // в режиме «Весь лист» все реплики страницы уже на экране, поэтому скольжение и боковые кнопки листают страницы; в режиме «По реплике» — реплики
  const pageTurn = view.mode === "page" && view.translation;
  const canTurn = (dir: 1 | -1) => pageTurn ? !(dir < 0 ? isFirst : isLast) : !!(dir > 0 ? nextReply : previousReply);
  const turnReply = (dir: 1 | -1) => {
    if (!canTurn(dir)) { springBack(); return; }
    const target = dir > 0 ? nextReply : previousReply;
    const el = bodyRef.current;
    slideDir.current = dir; swipeScroll.current = !pageTurn;
    if (el) { el.style.transition = "transform .18s ease-in"; el.style.transform = `translateX(${-dir * window.innerWidth}px)`; }
    window.setTimeout(() => { if (pageTurn) move(dir); else openReply(target, dir > 0 ? "next" : "previous"); }, el ? 180 : 0);
  };
  // «Весь лист»: боковые кнопки переходят к соседней фразе (реплике) перевода; перевод подводится к ней, а лист следует по связке
  const stepReply = (dir: 1 | -1) => {
    const target = dir > 0 ? nextReply : previousReply;
    if (!target) return;
    swipeScroll.current = true;
    openReply(target, dir > 0 ? "next" : "previous");
  };
  const replySwipeStart = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    replySlide.current = null;
    replySwipe.current = event.pointerType === "mouse" || event.clientX < 28 || event.clientX > window.innerWidth - 28 || target.closest("button, select, input, a, label, dialog, .sheetHead, .viewSettingsPanel, .pagePicker") ? null : { x: event.clientX, y: event.clientY, t: Date.now() };
  };
  const replySwipeMove = (event: React.PointerEvent<HTMLElement>) => {
    const start = replySwipe.current;
    if (!start) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (!replySlide.current) {
      if (Math.abs(dx) <= 10 || Math.abs(dx) <= Math.abs(dy) * 1.2) return;
      // выделение текста самого перевода не принимаем за свайп; выделение на листе не мешает
      const selection = window.getSelection();
      if (selection && !selection.isCollapsed && selection.anchorNode && studyRef.current?.contains(selection.anchorNode)) { replySwipe.current = null; return; }
      replySlide.current = { dx };
    }
    replySlide.current.dx = dx;
    const el = bodyRef.current;
    if (el) { el.style.transition = "none"; el.style.transform = `translateX(${dx}px)`; }
  };
  const replySwipeEnd = (event: React.PointerEvent<HTMLElement>) => {
    const start = replySwipe.current, sliding = replySlide.current;
    replySwipe.current = null; replySlide.current = null;
    if (!start) return;
    if (sliding) slidClick.current = true;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (Math.abs(dx) >= Math.max(60, window.innerWidth * 0.18) && Math.abs(dy) <= Math.abs(dx) * 0.55 && Date.now() - start.t < 900) turnReply(dx < 0 ? 1 : -1);
    else if (sliding) springBack();
  };
  const sheetDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button, select, input, label, a, dialog, .viewSettingsPanel, .pagePicker")) return;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* указатель уже снят: перетаскивание всё равно начнётся */ }
    sheetDrag.current = { y0: event.clientY, v0: sheetVisible, y: event.clientY, t: Date.now(), vel: 0, moved: false };
    studyRef.current?.classList.remove("sheetSnap");
  };
  const sheetMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = sheetDrag.current;
    if (!drag || !studyRef.current) return;
    const now = Date.now();
    drag.vel = (drag.y - event.clientY) / Math.max(1, now - drag.t); drag.y = event.clientY; drag.t = now;
    if (Math.abs(event.clientY - drag.y0) > 4) drag.moved = true;
    const visible = Math.min(visibleOf("full"), Math.max(visibleOf("peek"), drag.v0 + drag.y0 - event.clientY));
    studyRef.current.style.height = `${visible}px`;
  };
  const sheetUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = sheetDrag.current;
    sheetDrag.current = null;
    if (!drag || !studyRef.current) return;
    studyRef.current.classList.add("sheetSnap");
    const order: SheetState[] = ["peek", "half", "full"];
    let best: SheetState;
    if (!drag.moved) best = sheetState === "peek" ? "half" : sheetState === "half" ? "full" : "half";
    else if (Math.abs(drag.vel) > 0.5) best = order[Math.min(2, Math.max(0, order.indexOf(sheetState) + (drag.vel > 0 ? 1 : -1)))];
    else {
      const visible = drag.v0 + drag.y0 - event.clientY;
      best = order.reduce((a, b) => Math.abs(visibleOf(a) - visible) <= Math.abs(visibleOf(b) - visible) ? a : b);
    }
    studyRef.current.style.height = `${visibleOf(best)}px`;
    changeSheet(best);
  };
  const sheetViewer = (sheetZoom: number, onFocus?: (box: { left: number; top: number; width: number; height: number }) => void) => <PdfDafViewer zoom={sheetZoom} onFocus={onFocus} selectedBlock={selectedBlock} landingEdge={landingEdge} onSelect={selectWord} onBlockLocated={located} pdfUrl={pdfUrl} label={label} segments={status==="ready"?segments:EMPTY_SEGMENTS} commentary={status==="ready"&&commentsReady?comments:EMPTY_COMMENTS} neighborComments={status==="ready"&&linksReady?neighborComments:EMPTY_COMMENTS} onOpenPage={openComment} onWordClick={(hit)=>openWordCard(hit.word,hit.box,hit.blockId,"pdf")} openBy={dict} zoomTargetRef={zoomTarget} focusBlockRef={focusBlock} onZoom={isMobile?undefined:setZoom} dataReady={status==="error"||(status==="ready"&&commentsReady&&(segments.length===0||segments[0].id.startsWith(`${pageKey}:`)))}/>;

  // «Весь лист»: перевод листа сплошным текстом; статья выбранной реплики открывается двойным щелчком во всплывающем окне
  const pageFlowNode = <PageFlow label={label} items={flowItems} ready={pageArticles?.key===pageKeyForFlow} error={pageArticles?.key===pageKeyForFlow&&pageArticles.error} onSelect={(ref)=>{selSource.current="text";setSelectedBlock(ref)}} onOpen={(ref)=>{selSource.current="text";setSelectedBlock(ref);setArticlePopup(true)}}/>;
  const articleNodes = (status!=="ready"?<div className="studyWaiting"><span>{label}</span><h2>Получаем текст и комментарии Sefaria…</h2><p>{error||"PDF доступен независимо от загрузки текста. Геометрия не влияет на состав материалов."}</p></div>:!selected?<div className="analysisCard"><h2>На этой стороне нет фраз Гемары</h2><p>В выбранном источнике Sefaria текст Гемары отсутствует. Оригинальный PDF доступен слева; найденные продолжения комментариев показаны отдельно.</p></div>:<>
      {currentArticleLoad?.status==="error"?<div className="articleLoadNotice" role="alert">Не удалось загрузить сохранённый разбор. <button onClick={()=>setArticleRetry(value=>value+1)}>Повторить загрузку</button></div>:!currentArticleLoad&&loadingNote&&<p role="status">Загружаем сохранённый разбор…</p>}
      
      {activeGeneratedArticle?.draft&&user?.role==="admin"&&<div className="robotBanner" role="status"><b>Черновик РОБОТА</b><span>Не виден читателям и редакторам. Исправьте текст в обычном редакторе, затем разрешите.</span><button onClick={()=>void robotAction("approve")}>Разрешить</button><button className="robotReject" onClick={()=>void robotAction("reject")}>Отклонить</button></div>}
      {canEditArticles&&activeGeneratedArticle&&<CheckPanel tractate={tractate.sefaria} refId={selectedBlock} onOpen={(ref)=>{const key=ref.split(":")[0];if(key===pageKey){setSelectedBlock(ref);setSelectedWord(null);}else openComment(key,ref);}} onApplied={()=>setArticleRetry((n)=>n+1)} />}
      {cardHasContent&&<section className="analysisCard gemaraCard">{canEditArticles&&<button className="editArticleButton editIconButton" aria-label={activeGeneratedArticle?"Редактировать статью":"Создать статью"} title={activeGeneratedArticle?"Редактировать статью":"Создать статью"} disabled={currentArticleLoad?.status!=="ready"||!linksReady} onClick={openEditor}><PencilIcon/></button>}{view.title&&<div className="cardTitle"><span>{savedArticle?"01":"•"}</span><div><h2>{activeGeneratedArticle?.title || (savedArticle?"Почему необходимы оба случая?":currentArticleLoad?.status==="ready"?"Разбор пока не сохранён":"Разбор")}</h2></div></div>}{view.original&&<div className={`spanningOriginal ${isSpanningUnit?"isSpanning":""}`} style={wordsPending?{visibility:"hidden"}:undefined}>{unitSegments.map((part)=><div key={part.id} className={`hebrew spanningPart ${part.id===selectedBlock?"active":"inactive"}`} lang="he" dir="rtl" data-ref={part.id}><small>{part.id===selectedBlock?"НА ЭТОМ ЛИСТЕ":part.id.split(":")[0]===boundaries.previous?.pageKey?"ПРОШЛЫЙ ЛИСТ":"СЛЕДУЮЩИЙ ЛИСТ"}</small><span>{boldService(originalText(part.text,view,vocalizedSegment(vocalOf(part.id),part.id,part.text)))}</span>{part.id!==selectedBlock&&<button type="button" className="unitPartNavigation" lang="ru" dir="ltr" onClick={()=>openUnitPart(part.id)}>Перейти к листу {part.id.split(":")[0].replace("a","а").replace("b","б")}</button>}</div>)}</div>}{activeGeneratedArticle?<>{(showCardTranslation||view.explanation)&&<div className="rule"/>}{showCardTranslation&&<><h3>Точный перевод</h3>{activeGeneratedArticle.parts?.length?<div className="spanningTranslation">{activeGeneratedArticle.parts.map((part)=><div key={part.ref} className={`translationPart ${part.ref===selectedBlock?"active":"inactive"}`}><small>{part.ref}</small><span>{boldTranslationService(part.translation)}</span>{part.ref!==selectedBlock&&<button type="button" className="unitPartNavigation" onClick={()=>openUnitPart(part.ref)}>Перейти к листу {part.ref.split(":")[0].replace("a","а").replace("b","б")}</button>}</div>)}</div>:<p>{boldTranslationService(activeGeneratedArticle.translation)}</p>}</>}{view.explanation&&<div className="explanation"><span>Объяснение</span><p>{activeGeneratedArticle.explanation}</p></div>}</>:savedArticle?(showCardTranslation?<><div className="rule"/><h3>Точный перевод</h3><p>Они необходимы. Ведь если бы учили только о покупающем, я бы сказал: это потому, что он приводит её к святости. Но продающий, который выводит её из святости, — можно было бы сказать: оштрафуем его. Поэтому сообщается нам, что это не так.</p></>:null):currentArticleLoad?<div className="explanation"><span>Источник</span><p>Проверенный оригинал из Sefaria. Нажмите «Создать статью».</p></div>:<div className="explanation"><span>Разбор</span><p>Загружаем сохранённый разбор…</p></div>}</section>}
      {view.rashi&&rashi.length>0&&<><div className="commentaryHeading"><span>Раши к этой фразе</span><i>{rashi.length}</i></div>{rashi.map((item)=>{const article=activeGeneratedArticle?.rashi.find((entry)=>entry.ref===item.ref);return <section className="analysisCard sourceCommentCard rashiSourceCard" key={item.ref}><div className="commentMeta"><b>РАШИ</b><PrintedLocation tractate={tractate.sefaria} sourceRef={item.ref}/></div>{view.original&&<div className="hebrew" lang="he" dir="rtl">{boldDibur(item.text,item.dibur)}</div>}{article&&(view.translation||view.explanation)&&<>{view.original&&<div className="rule"/>}{view.translation&&<><h3>Точный перевод</h3><p>{boldTranslatedDibur(article.translation)}</p></>}{view.explanation&&<div className="explanation"><span>Объяснение</span><p>{article.explanation}</p></div>}</>}</section>})}</>}{view.tosafot&&tosafot.length>0&&<><div className="commentaryHeading tosafotHeading"><span>Тосафот к этой фразе</span><i>{tosafot.length}</i></div>{tosafot.map((item)=>{const article=activeGeneratedArticle?.tosafot.find((entry)=>entry.ref===item.ref);return <section className="analysisCard sourceCommentCard tosafotCard" key={item.ref}><div className="commentMeta"><b>ТОСАФОТ</b><PrintedLocation tractate={tractate.sefaria} sourceRef={item.ref}/></div>{view.original&&<div className="hebrew" lang="he" dir="rtl">{boldDibur(item.text,item.dibur)}</div>}{article&&(view.translation||view.explanation)&&<>{view.original&&<div className="rule"/>}{view.translation&&<><h3>Точный перевод</h3><p>{boldTranslatedDibur(article.translation)}</p></>}{view.explanation&&<div className="explanation"><span>Объяснение</span><p>{article.explanation}</p></div>}</>}</section>})}</>}{!commentsReady&&(view.rashi||view.tosafot)&&<div className="noCommentary">Загружаем комментарии Раши и Тосафот…</div>}{commentsReady&&linked.length===0&&(view.rashi||view.tosafot)&&<div className="noCommentary">Sefaria не связывает с этой фразой комментарии Раши или Тосафот.</div>}<div className="articleFooter"><strong>{tractate.ru} {isSpanningUnit?unitSegments.map((part)=>part.id).join(" + "):selectedBlock}</strong>{savedArticle&&!activeGeneratedArticle&&<div className="sourceBadge"><b>DAF-RU</b><span>редакционная версия</span><time>22.09.2026</time></div>}{activeGeneratedArticle&&<div className="sourceBadge aiBadge"><b>AI</b><span>{activeGeneratedArticle.provider||"AI"}</span><time>{new Date(activeGeneratedArticle.generatedAt).toLocaleString("ru-RU",{dateStyle:"short",timeStyle:"short"})}</time></div>}</div></>);
  return <main className={canEditArticles?"editorMode":"readerMode"}>
    {edgeHint&&createPortal(<div className={`edgeHint ${edgeHint.dir>0?"toRight":"toLeft"}`} aria-hidden="true" style={{top:edgeHint.top,height:edgeHint.height,...(edgeHint.dir>0?{left:edgeHint.edge-6-edgeHint.p*76}:{left:edgeHint.edge+6+edgeHint.p*76-82}),width:82,opacity:Math.min(1,edgeHint.p*2.2)}}><span>{edgeHint.dir>0?"":"← "}{edgeHint.label}{edgeHint.dir>0?" →":""}</span></div>,document.body)}
    <header className={`topbar${headerHidden&&!menuOpen?" topbarHidden":""}`}><a className="brand" href="/" aria-label="Обновить страницу" title="Обновить страницу" onClick={(event)=>{event.preventDefault();window.location.reload();}}><BrandPages /><span>Daf-Ru</span></a><div className="mobileActions"><button type="button" className="whatsNewButton" onClick={()=>setWhatsNewOpen(true)}>Новое!</button>{user?<><span className="mobileEmail" title={user.email}>{user.email}</span><a className="mobileIcon" href={signOutHref} target="_top" aria-label="Выйти"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4"/><path d="M16 8l4 4-4 4M20 12H9"/></svg></a></>:<a className="mobileIcon" href={signInHref} target="_top" aria-label="Войти"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4"/><path d="M10 8l-4 4 4 4M6 12h11"/></svg></a>}<button className="menuToggle" aria-label="Меню" aria-expanded={menuOpen} aria-controls="mainMenu" onClick={()=>setMenuOpen(v=>!v)}>{menuOpen?"✕":"☰"}</button></div><div className={`account${menuOpen?" open":""}`} id="mainMenu" onClick={(event)=>{const target=event.target as HTMLElement;if(target.closest(".aboutProjectButton"))return;if(target.closest("a,button"))setMenuOpen(false);}}>{user?<><span title={user.email}>{user.name}</span>{user.role==="admin"&&<button className="iconButton" onClick={openUsers}>Пользователи</button>}<a className="accountLink" href={signOutHref} target="_top">Выйти</a></>:<a className="signInButton" href={signInHref} target="_top">Войти</a>}{PERSONAL_DICTIONARY&&<button className="iconButton" onClick={()=>setDictionaryOpen(true)} aria-label="Открыть словарь">⌘ <span>Словарь</span>{words.length>0&&<b>{words.length}</b>}</button>}{canEditArticles&&<a className="mapNavLink" href="/translation-map">Карта перевода</a>}{user?.role==="admin"&&<a className="mapNavLink" href="/robot">Робот</a>}{!isMobile&&<SettingsMenu dict={dict} onDictChange={setDict}/>}<AboutProject /></div></header><WhatsNew open={whatsNewOpen} onClose={()=>setWhatsNewOpen(false)} />
    <section className="workspace"><aside className="sourcePane dafPane">
      <nav className="dafNavigation compactNavigation" aria-label="Навигация по Талмуду"><button disabled={isFirst} onClick={()=>move(-1)} aria-label="Предыдущая страница">←</button><label><select value={tractateTitle} aria-label="Трактат" onChange={(e)=>{setLandingEdge("start");setTractateTitle(e.target.value);setDaf(2);setSide("a");}}>{TRACTATES.map((item)=><option key={item.sefaria} value={item.sefaria}>{item.ru}</option>)}</select></label><label><select value={pageKey} aria-label="Страница" onChange={(e)=>choosePage(e.target.value)}>{pageOptions.map((value)=><option key={value} value={value}>{value.replace("a","а").replace("b","б")}</option>)}</select></label><button disabled={isLast} onClick={()=>move(1)} aria-label="Следующая страница">→</button>{!isMobile&&<nav className="nearbyPages" aria-label="Соседние страницы">{nearbyPages.map((value)=><button key={value} className={value===pageKey?"active":""} disabled={value===pageKey} onClick={()=>choosePage(value)}>{value.replace("a","а").replace("b","б")}</button>)}</nav>}{isMobile&&!sheetMode&&<div className="zoomControls"><button onClick={()=>isMobile?panApi.current?.zoomBy(1/1.25):setZoom(v=>Math.max(.6,v-.15))} aria-label="Уменьшить">−</button><button className="zoomValue" onClick={()=>{if(isMobile)panApi.current?.fit();}} aria-label={isMobile?"Показать лист по ширине":undefined} title={isMobile?"Показать лист по ширине":undefined} disabled={!isMobile}>{isMobile?panPercent:Math.round(zoom*100)}%</button><button onClick={()=>isMobile?panApi.current?.zoomBy(1.25):setZoom(v=>Math.min(1.8,v+.15))} aria-label="Увеличить">+</button></div>}{!isMobile&&<button type="button" className="zoomTarget" aria-label="Масштаб листа 150% и лист по центру" title="Масштаб листа 150% и лист по центру" onClick={()=>{setZoom(BASE_ZOOM);window.setTimeout(()=>focusBlock.current?.(selectedRef.current),80)}}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/></svg></button>}<span className="exportSlot"><PrintPage key={`${tractate.sefaria}-${pageKey}`} tractate={tractate.sefaria} label={label} segments={segments} context={[...(boundaries.previous?.segments||[]),...segments,...(boundaries.next?.segments||[])]} comments={[...(boundaries.previous?.comments||[]),...comments,...(boundaries.next?.comments||[])]} ready={status==="ready"} /></span><a className="originalPdfPrint" href={pdfUrl} target="_blank" rel="noopener noreferrer" aria-label="Открыть PDF оригинала страницы для печати" title="Печать оригинала страницы (PDF)"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9V3h12v6M6 18H3v-8h18v8h-3M6 14h12v7H6z"/><path d="M17 11h1"/></svg><span>PDF</span></a></nav>
      <div className="dafViewport">{sheetMode&&panPercent>101&&<button type="button" className="fitTarget" aria-label="Показать лист целиком" title="Показать лист целиком" onClick={()=>panApi.current?.fit()}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/></svg></button>}{isMobile?<PanZoom key={pdfUrl} apiRef={panApi} onScale={setPanPercent} onSwipe={sheetMode?(direction)=>{slideEnter.current={dir:direction,from:pdfUrl,to:null};move(direction)}:undefined} canSwipe={sheetMode?(direction)=>!(direction<0&&isFirst)&&!(direction>0&&isLast):undefined} enterFrom={(()=>{const e=slideEnter.current;if(!sheetMode||!e||e.from===pdfUrl)return 0;if(e.to===null)e.to=pdfUrl;return e.to===pdfUrl?e.dir:0;})()} inset={sheetMode?sheetVisible:0} doubleTapZoom={sheetMode?{ below: 200, to: 400, resolve: (x, y) => zoomTarget.current?.(x, y) ?? null }:undefined}>{(focus)=>sheetViewer(1.6,(box)=>{boxRef.current=box;if(!sheetModeRef.current||landedFor.current!==pdfUrl||linkFocus.current){landedFor.current=pdfUrl;focus(box)}})}</PanZoom>:sheetViewer(zoom)}</div>
    </aside><article ref={studyRef} className={`studyPane${sheetMode?" sheetSnap":""}`} data-sheet={sheetMode?sheetState:undefined} style={sheetMode?{top:"auto",height:sheetVisible}:undefined} onPointerDown={sheetMode?replySwipeStart:undefined} onPointerMove={sheetMode?replySwipeMove:undefined} onPointerUp={sheetMode?replySwipeEnd:undefined} onPointerCancel={sheetMode?()=>{replySwipe.current=null;if(replySlide.current){replySlide.current=null;springBack()}}:undefined} onClickCapture={sheetMode?(event)=>{if(slidClick.current){slidClick.current=false;event.stopPropagation();event.preventDefault()}}:undefined} onClick={onStudyClick} onDoubleClick={onStudyDoubleClick} onContextMenu={onStudyContextMenu}>{sheetMode&&<div className="sheetHead" onPointerDown={sheetDown} onPointerMove={sheetMove} onPointerUp={sheetUp} onPointerCancel={sheetUp}><div className="sheetGrab"/><div className="sheetNav"><div className="sheetTitle"><b>{tractate.ru} {selectedBlock}</b></div><div className="sheetBtns"><ViewModeToggle view={view} onChange={setView}/><LinkToggle on={view.link} onChange={(value)=>setView({...view,link:value})}/><ViewSettingsPanel view={view} onChange={setView} niqqudAvailable={vocalAvailable(currentVocal)}/></div></div></div>}{sheetMode&&sheetState!=="peek"&&<><button type="button" className="sideReply sideLeft" style={{bottom:sheetVisible/2,top:"auto"}} disabled={!previousReply} onClick={()=>pageTurn?stepReply(-1):turnReply(-1)} aria-label={pageTurn?"Предыдущая фраза":"Предыдущая фраза"}>‹</button><button type="button" className="sideReply sideRight" style={{bottom:sheetVisible/2,top:"auto"}} disabled={!nextReply} onClick={()=>pageTurn?stepReply(1):turnReply(1)} aria-label={pageTurn?"Следующая фраза":"Следующая фраза"}>›</button></>}<div className="studyContents" ref={bodyRef}>{!sheetMode&&<div className="studyNavigation"><div><span className="phraseNav"><button type="button" className="phraseStep" disabled={!previousReply} onClick={()=>openReply(previousReply,"previous")} aria-label="Предыдущая фраза" title="Предыдущая фраза">←<i>{previousReply?shortRef(previousReply):""}</i></button><label className="phraseTitle" title="Выбрать фразу"><span className="phraseBox"><em className="phraseGhost" aria-hidden="true"><u>{tractate.ru} </u>{tractate.lastDaf}б:88</em><em className="phraseText"><u>{tractate.ru} </u>{shortRef(selectedBlock)}</em></span>{status==="ready"&&segments.length>0&&<select aria-label="Фраза Sefaria" value={selectedBlock} onChange={e=>setSelectedBlock(e.target.value)}>{segments.map(s=><option key={s.id} value={s.id}>{shortRef(s.id)}</option>)}</select>}</label><button type="button" className="phraseStep" disabled={!nextReply} onClick={()=>openReply(nextReply,"next")} aria-label="Следующая фраза" title="Следующая фраза"><i>{nextReply?shortRef(nextReply):""}</i>→</button></span>{canEditArticles&&<BatchEditor key={`batch-${tractate.sefaria}-${pageKey}`} tractate={tractate.sefaria} page={pageKey} label={label} autoOpen={prepareTarget===`${tractate.sefaria}|${pageKey}`} ready={status==="ready"&&segments.length>0} onSaved={()=>setArticleRetry(value=>value+1)}/>}<span className="studyTools"><ViewModeToggle view={view} onChange={setView}/><LinkToggle on={view.link} onChange={(value)=>setView({...view,link:value})}/><ViewSettingsPanel view={view} onChange={setView} niqqudAvailable={vocalAvailable(currentVocal)}/></span></div></div>}
      <PrintedCommentary tractate={tractate.sefaria} page={pageKey}/>
      {flowMode?pageFlowNode:articleNodes}{flowMode&&articlePopup&&createPortal(<div className="articlePopupBackdrop" onClick={()=>setArticlePopup(false)}><section ref={popupRef} className="articlePopup" role="dialog" aria-label="Статья фразы" style={{transform:`translate(${popupPos.x}px, ${popupPos.y}px)`}} onPointerDown={popupDown} onPointerMove={popupMove} onPointerUp={popupUp} onPointerCancel={popupUp} onClick={(event)=>event.stopPropagation()}><header><b>{tractate.ru} {selectedBlock}</b><button type="button" className="articlePopupClose" aria-label="Закрыть" onClick={()=>setArticlePopup(false)}>×</button></header><div className="articlePopupBody">{articleNodes}</div></section></div>,document.body)}
    </div></article></section>
    {wordCard&&(()=>{
      const hit=lexIndex?lookupWord(lexIndex,wordCard.word):{letters:letters(wordCard.word),entries:[],via:null};
      const around=formulasAround(segments.find((item)=>item.id===wordCard.ref)?.text??"",wordCard.word,visibleFormulas);
      // сокращение: статья его расшифровки (термин или слово) идёт следом
      const abbr=orderedEntries(hit.entries,wordCard.word).find((entry)=>entry.pos==="сокращение"&&entry.expand);
      const expansion=abbr?.expand?.split("/")[0].trim();
      const termsFromExpansion=expansion?formulasEqual(expansion,visibleFormulas):[];
      const formulas=[...around,...termsFromExpansion.filter((match)=>!around.some((item)=>item.formula.id===match.formula.id))];
      const extraEntries=expansion&&lexIndex&&termsFromExpansion.length===0&&!/\s/.test(expansion)?lookupWord(lexIndex,expansion).entries.filter((entry)=>entry.pos!=="сокращение").slice(0,1):[];
      return <WordCard card={{word:wordCard.word,box:wordCard.box,ref:wordCard.ref,source:wordCard.source,tractate:tractate.sefaria,context:segments.find((item)=>item.id===wordCard.ref)?.text,hit,vocalForms:vocalFormsFor(currentVocal,letters(wordCard.word),wordCard.ref),formulas,extraEntries,abbrFor:(text:string)=>abbreviationMap.get(expansionKey(text))??[]}} loading={!lexIndex} saved={words.includes(wordCard.word)} onSave={PERSONAL_DICTIONARY?saveWordToCollection:undefined} onClose={closeWordCard} admin={user?.role==="admin"?{onSaved:reloadLexicon}:undefined}/>;
    })()}
    {dictionaryOpen&&<div className="drawerBackdrop" onClick={()=>setDictionaryOpen(false)}><aside className="drawer" onClick={(e)=>e.stopPropagation()}><div className="drawerHead"><div><small>ЛИЧНАЯ КОЛЛЕКЦИЯ</small><h2>Словарь</h2></div><button onClick={()=>setDictionaryOpen(false)}>×</button></div>{words.length?<div className="wordList">{words.map((word)=><div className="word" key={word}><span dir="rtl">{word}</span><small>{label}</small><button onClick={()=>{const next=words.filter((item)=>item!==word);setWords(next);localStorage.setItem("havruta-dictionary",JSON.stringify(next));}}>Удалить</button></div>)}</div>:<div className="empty"><b>Пока пусто</b><p>Выделите выражение и сохраните его.</p></div>}</aside></div>}
    {editorOpen&&draft&&<div className="editorBackdrop"><section className="articleEditor"><div className="editorHead"><div><small>{tractate.ru} · {draft.unitRef||selectedBlock}</small><h2>{"Черновик статьи"}</h2></div><button onClick={()=>setEditorOpen(false)}>×</button></div><div className="editorSteps"><button className={copied?"copied":""} onClick={copyPrompt}>{copied?"✓ Задание скопировано":"1. Скопировать задание для AI"}</button><select value={draft.provider||"ChatGPT"} onChange={(e)=>setDraft({...draft,provider:e.target.value})}><option>ChatGPT</option><option>Claude</option><option>Gemini</option><option>Другой AI</option></select></div><label className="wideField"><span>2. Вставьте JSON-ответ AI</span><textarea value={importText} onChange={(e)=>{setImportText(e.target.value);setImportMessage("");}} placeholder={draft.parts?.length?'{"title":"…","parts":[…],"pages":[…]}':'{"title":"…","translation":"…"}'}/><button onClick={()=>parseImport()}>Разобрать ответ</button></label>{importMessage&&<p className="editorMessage" role="alert">{importMessage}</p>}<div className="editorFields"><label><span>Заголовок</span><input value={draft.title} onChange={(e)=>setDraft({...draft,title:e.target.value})}/></label>{draft.parts?.length?draft.parts.map((part,index)=><label key={part.ref}><span>Точный перевод части {part.ref}</span><textarea value={part.translation} onChange={(e)=>setDraft({...draft,parts:draft.parts!.map((x,i)=>i===index?{...x,translation:e.target.value}:x)})}/></label>):<label><span>Точный перевод</span><textarea value={draft.translation} onChange={(e)=>setDraft({...draft,translation:e.target.value})}/></label>}<label><span>Краткое объяснение всей фразы</span><textarea value={draft.explanation} onChange={(e)=>setDraft({...draft,explanation:e.target.value})}/></label></div>{draft.pages?.length?draft.pages.map((page,pageIndex)=><div className="pageCommentEdits" key={page.ref}><h3>Комментарии на листе · {page.ref}</h3>{page.rashi.map((item,index)=><div className="commentEdit" key={item.ref}><b>Раши · {commentaryLabel(tractate.sefaria,item.ref)}</b><textarea placeholder="Перевод" value={item.translation} onChange={(e)=>setDraft({...draft,pages:draft.pages!.map((p,pi)=>pi===pageIndex?{...p,rashi:p.rashi.map((x,i)=>i===index?{...x,translation:e.target.value}:x)}:p)})}/><textarea placeholder="Объяснение" value={item.explanation} onChange={(e)=>setDraft({...draft,pages:draft.pages!.map((p,pi)=>pi===pageIndex?{...p,rashi:p.rashi.map((x,i)=>i===index?{...x,explanation:e.target.value}:x)}:p)})}/></div>)}{page.tosafot.map((item,index)=><div className="commentEdit" key={item.ref}><b>Тосафот · {commentaryLabel(tractate.sefaria,item.ref)}</b><textarea placeholder="Перевод" value={item.translation} onChange={(e)=>setDraft({...draft,pages:draft.pages!.map((p,pi)=>pi===pageIndex?{...p,tosafot:p.tosafot.map((x,i)=>i===index?{...x,translation:e.target.value}:x)}:p)})}/><textarea placeholder="Объяснение" value={item.explanation} onChange={(e)=>setDraft({...draft,pages:draft.pages!.map((p,pi)=>pi===pageIndex?{...p,tosafot:p.tosafot.map((x,i)=>i===index?{...x,explanation:e.target.value}:x)}:p)})}/></div>)}</div>):<>{draft.rashi.map((item,index)=><div className="commentEdit" key={item.ref}><b>Раши · {commentaryLabel(tractate.sefaria,item.ref)}</b><textarea placeholder="Перевод" value={item.translation} onChange={(e)=>setDraft({...draft,rashi:draft.rashi.map((x,i)=>i===index?{...x,translation:e.target.value}:x)})}/><textarea placeholder="Объяснение" value={item.explanation} onChange={(e)=>setDraft({...draft,rashi:draft.rashi.map((x,i)=>i===index?{...x,explanation:e.target.value}:x)})}/></div>)}{draft.tosafot.map((item,index)=><div className="commentEdit" key={item.ref}><b>Тосафот · {commentaryLabel(tractate.sefaria,item.ref)}</b><textarea placeholder="Перевод" value={item.translation} onChange={(e)=>setDraft({...draft,tosafot:draft.tosafot.map((x,i)=>i===index?{...x,translation:e.target.value}:x)})}/><textarea placeholder="Объяснение" value={item.explanation} onChange={(e)=>setDraft({...draft,tosafot:draft.tosafot.map((x,i)=>i===index?{...x,explanation:e.target.value}:x)})}/></div>)}</>}{editorMessage&&<p className="editorMessage">{editorMessage}</p>}<div className="editorActions"><button onClick={()=>setEditorOpen(false)}>Отмена</button><button className="primary" disabled={saving} onClick={saveArticle}>{saving?"Сохраняем…":"Сохранить статью"}</button></div></section></div>}
  </main>;
}
