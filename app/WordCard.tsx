"use client";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import LexiconEditor from "./LexiconEditor";
import type { LexHit } from "./lexicon";
import { hasAbbreviationMark, orderedEntries, senseAt } from "./lexicon";
import type { WordBox } from "./wordAtPoint";
import { richParts, withoutNiqqud } from "./richText";
import { letters } from "./vocalized";
import { isDraftReview, type Formula, type FormulaMatch } from "./formulas";
import { copyIconStyle, copyText, joinEntryText } from "./copyWord";

/** Видимый текст всей статьи карточки (без кнопок и подвала «В мою коллекцию»); закрытые «подробнее» не входят, как и на экране. */
function entryText(card: HTMLElement | null) {
  if (!card) return "";
  return joinEntryText([...card.children].filter((child) => !child.matches(".wordCardCopy, .wordCardClose, .wordCardFoot")).map((child) => {
    const clone = child.cloneNode(true) as HTMLElement;
    clone.querySelectorAll("button").forEach((button) => button.remove());
    const holder = document.createElement("div");
    holder.style.cssText = "position:fixed;left:-9999px;top:0;width:" + (child as HTMLElement).offsetWidth + "px";
    holder.appendChild(clone);
    document.body.appendChild(holder);
    const text = holder.innerText;
    holder.remove();
    return text;
  }));
}

/** Значок «скопировать статью» в углу карточки: родной для устройства (Apple или Material), без слов; после копирования — галочка. */
function CopyEntryButton({ getText }: { getText: () => string }) {
  const [done, setDone] = useState(false);
  const [style, setStyle] = useState<"apple" | "material">("material");
  useEffect(() => { setStyle(copyIconStyle(navigator.userAgent, navigator.platform)); }, []);
  useEffect(() => { if (!done) return; const timer = window.setTimeout(() => setDone(false), 1500); return () => window.clearTimeout(timer); }, [done]);
  const label = done ? "Статья скопирована" : "Скопировать статью";
  return <button type="button" className="wordCardCopy" aria-label={label} title={label} onClick={async () => { if (await copyText(getText())) setDone(true); }}>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={style === "apple" ? 1.6 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {done ? <path d="M5 12.5l4.5 4.5L19 7.5" />
        : style === "apple" ? <><rect x="8.5" y="8.5" width="11" height="11" rx="2.6" /><path d="M15.5 5.7V5.4A2.4 2.4 0 0 0 13.1 3H6.4A2.4 2.4 0 0 0 4 5.4v6.7a2.4 2.4 0 0 0 2.4 2.4h.1" /></>
        : <><rect x="9" y="9" width="11" height="11" rx="1.6" /><path d="M5 15V5.6A1.6 1.6 0 0 1 6.6 4H15" /></>}
    </svg>
  </button>;
}

/** Карандашик админа: правка словарной статьи в большом окне поверх страницы. */
type AdminTools = { onSaved: () => void };
function EditPencil({ entry, kind, admin }: { entry: unknown; kind: "word" | "abbr" | "term" | undefined; admin?: AdminTools }) {
  const [open, setOpen] = useState(false);
  if (!admin || !kind || !entry || typeof (entry as { id?: unknown }).id !== "string") return null;
  return <>
    <button type="button" className="entryEdit" aria-label="Править статью" title="Править статью" onClick={(event) => { event.preventDefault(); event.stopPropagation(); setOpen(true); }}>✎</button>
    {open && createPortal(<LexiconEditor entry={entry as { id: string }} kind={kind} onClose={() => setOpen(false)} onSaved={admin.onSaved} />, document.body)}
  </>;
}

/** Админ у слова без статьи: «Создать статью» открывает редактор с заготовкой; «Предложить перевод» заполняет поля по контексту. */
function CreateArticle({ word, context, admin }: { word: string; context?: string; admin: AdminTools }) {
  const [open, setOpen] = useState(false);
  const bare = letters(word);
  if (!bare) return null;
  const entry = { id: `new-${bare}-${Date.now().toString(36)}`, lemma: bare, pos: "", forms: [bare], ru: [] as string[] };
  return <>
    <button type="button" className="entryCreate" onClick={() => setOpen(true)}>Создать статью</button>
    {open && createPortal(<LexiconEditor create entry={entry} kind="word" suggest={{ word: bare, contexts: context ? [context.slice(0, 500)] : [] }} onClose={() => setOpen(false)} onSaved={admin.onSaved} />, document.body)}
  </>;
}

/** Текст статьи: иврит жирным, перевод в «ёлочках» курсивом. */
function Rich({ text }: { text: string }) {
  // точка в конце строки не нужна (многоточие остаётся)
  return <>{richParts(text.replace(/(?<![.…])\.\s*$/, "")).map((part, index) => part.kind === "he" ? <b key={index} lang="he" dir="rtl">{part.text}</b> : part.kind === "tr" ? <i key={index}>{part.text}</i> : <span key={index}>{part.text}</span>)}</>;
}


/** Допсведения короче этого порога показываются сразу, без ссылки «ещё». */
const SHORT_EXTRA = 90;

/** Ссылка «▸ ещё» / «▴ свернуть»: связана с последним словом строки неразрывным пробелом и не остаётся одна на строке. */
function MoreLink({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return <>{"\u00A0"}<span role="button" tabIndex={0} className={open ? "moreLink moreOpen" : "moreLink"} onClick={onToggle} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onToggle(); } }} aria-expanded={open} aria-label={open ? "Свернуть" : "Показать подробнее"}>{open ? "▲" : "▼"}</span></>;
}

/** Статья-термин: значение сразу, роль, схема и примеры — под ссылкой «ещё» в конце последней строки. */
function TermBody({ formula, abbrs = [] }: { formula: Formula; abbrs?: WordEntryData[] }) {
  const [open, setOpen] = useState(false);
  const extraLength = (formula.role?.length ?? 0) + (formula.scheme?.length ?? 0) + (formula.contrast?.length ?? 0);
  const hasExtra = Boolean(formula.role || formula.scheme || formula.examples.length > 0 || formula.contrast);
  const direct = hasExtra && formula.examples.length === 0 && extraLength < SHORT_EXTRA;
  const shown = open || direct;
  const link = hasExtra && !direct ? <MoreLink open={open} onToggle={() => setOpen(!open)} /> : null;
  const hasMeaning = Boolean(formula.meaning && formula.meaning !== formula.short);
  return <>
    <p className="wordMain"><Rich text={formula.short} />{!hasMeaning && link}</p>
    {hasMeaning && <p className="wordMore"><Rich text={formula.meaning} />{link}</p>}
    {abbrs.length > 0 && <div className="omoList">{abbrs.slice(0, 3).map((other) => <p key={other.id} className="omoLine"><b lang="he" dir="rtl">{other.lemma}</b><i> сокращение</i></p>)}</div>}
    {shown && <div className="moreBox">
      {formula.role && <p className="formulaRole"><Rich text={formula.role} /></p>}
      {formula.scheme && <p className="formulaScheme"><small>Схема:</small> <Rich text={formula.scheme} /></p>}
      {formula.examples.slice(0, 2).map((example) => <p key={example.at} className="formulaExample"><b lang="he" dir="rtl">{example.he}</b><br /><i>{example.ru}</i> <small>{example.at}</small></p>)}
      {formula.contrast && <p className="formulaContrast"><small>Чем отличается:</small> <Rich text={formula.contrast} /></p>}
    </div>}
  </>;
}

function TermHead({ formula, admin }: { formula: Formula; admin?: AdminTools }) {
  return <>
    <b className="entryWord entryTerm" lang="he" dir="rtl">{formula.phrase}</b>
    {isDraftReview(formula.review) && <span className="entryDraft">черновик</span>}
    <EditPencil entry={formula} kind={(formula as { id?: string }).id ? "term" : undefined} admin={admin} />
  </>;
}

type WordEntryData = LexHit["entries"][number];

/** Статья слова: значение жирным, примеры списком, примечание под ссылкой «ещё» (короткое — сразу), омографы строкой ниже. */
function WordArticle({ entry, others, hit, card, plain, headForm, admin }: { entry: WordEntryData; others: WordEntryData[]; hit: LexHit; card: WordCardData; plain: string; headForm: string; admin?: AdminTools }) {
  const abbrs = entry.pos === "сокращение" ? [] : card.abbrFor?.(entry.lemma) ?? [];
  const [open, setOpen] = useState(false);
  const here = senseAt(entry, card.tractate, card.ref);
  const [main, ...more] = entry.ru;
  // основа показывается только при настоящем изменении формы (не при одной приставке) и не в заголовке
  const abbreviation = entry.pos === "сокращение";
  const inflected = !abbreviation && !hit.via && letters(entry.lemma) !== letters(plain);
  // приставка перед сокращением («דס"ל» = ד + ס"ל) входит в расшифровку: «דסבירא ליה», а не «סבירא ליה»
  const abbrPrefix = abbreviation && hit.via && entry.expand && !/^\d/.test(entry.expand) ? hit.via.split(" + ")[0] : "";
  const expandShown = abbrPrefix + (entry.expand ?? "");
  // каждая приставка отдельно: «ול + שם» → ו-ל-שם
  const parsed = !abbreviation && hit.via ? (([prefix, ...rest]) => [...Array.from(prefix), ...rest])(hit.via.split(" + ")) : null;
  const note = entry.note ?? "";
  const direct = note.length > 0 && note.length < SHORT_EXTRA;
  const link = note && !direct ? <MoreLink open={open} onToggle={() => setOpen(!open)} /> : null;
  // ссылка — в конце последней видимой строки: «в этом месте», иначе последний пример, иначе перевод
  const onHere = Boolean(here), onList = !onHere && more.length > 0, onMain = !onHere && !onList;
  // значения с номером («1. …», «2. …») — отдельные блоки: номерная строка жирным, строки до следующего номера — её примеры
  const numbered = entry.ru.some((line, index) => index > 0 && /^\d+\.\s/.test(line));
  const blocks: { head: string; items: string[] }[] = [];
  if (numbered) for (const line of entry.ru) { if (/^\d+\.\s/.test(line) || blocks.length === 0) blocks.push({ head: line, items: [] }); else blocks[blocks.length - 1].items.push(line); }
  return <section className="wordEntry">
    <p className="entryHeadLine">
      <b className="entryWord" lang="he" dir="rtl">{headForm}</b>
      {abbreviation && entry.expand && <span className={expandShown.length > 20 ? "entryEq entryEqLong" : "entryEq"}>= {/^\d/.test(entry.expand) ? <span className="entryNum">{entry.expand}</span> : <span lang="he" dir="rtl">{expandShown}</span>}</span>}
      {!abbreviation && (entry.pos || entry.lang) && <i className="entryPos">{[entry.pos, entry.lang === "оба" ? "иврит/арам." : entry.lang].filter(Boolean).join(" · ")}</i>}
      {entry.root && <span className="entryRoot" lang="he" dir="rtl">{entry.root}</span>}
      <EditPencil entry={entry} kind={(entry as { kind?: "word" | "abbr" }).kind} admin={admin} />
    </p>
    {parsed && <p className="entryParse entryParts" dir="ltr">{parsed.map((part, index) => <Fragment key={index}>{index > 0 && <span className="entryPlus">-</span>}<span lang="he" dir="rtl">{part}</span></Fragment>)}</p>}
    {inflected && <p className="entryParse">форма от <span lang="he" dir="rtl">{entry.lemma}</span></p>}
    {numbered ? blocks.map((block, blockIndex) => {
      const last = blockIndex === blocks.length - 1;
      return <Fragment key={block.head}>
        <p className="wordMain wordSense">{block.head}{onMain && last && block.items.length === 0 && link}</p>
        {block.items.length > 0 && <ul className="exList">{block.items.map((meaning, index) => <li key={meaning}><Rich text={meaning} />{onList && last && index === block.items.length - 1 && link}</li>)}</ul>}
      </Fragment>;
    }) : <>
      {main && <p className="wordMain">{main}{onMain && link}</p>}
      {more.length > 0 && <ul className="exList">{more.map((meaning, index) => <li key={meaning}><Rich text={meaning} />{onList && index === more.length - 1 && link}</li>)}</ul>}
    </>}
    {here && <p className="wordHere"><small>В этом месте:</small> <Rich text={here} />{onHere && link}</p>}
    {note && (open || direct) && <p className="wordNote"><Rich text={note} /></p>}
    {abbrs.length > 0 && <div className="omoList">{abbrs.slice(0, 3).map((other) => <p key={other.id} className="omoLine"><b lang="he" dir="rtl">{other.lemma}</b><i> сокращение</i></p>)}</div>}
    {others.length > 0 && <div className="omoList">{others.map((other) => <p key={other.id} className="omoLine"><b lang="he" dir="rtl">{other.lemma}</b>{other.pos && <i> {other.pos}</i>}{other.ru[0] && <> — {other.ru[0]}</>}</p>)}</div>}
  </section>;
}

export type WordCardData = {
  /** Слово как оно показано (с огласовками, если они были) или как прочитано с PDF. */
  word: string;
  box: WordBox;
  hit: LexHit;
  /** Огласованные формы слова из Dicta (если известны). */
  vocalForms: string[];
  /** Формулы строки, в которые входит кликнутое слово (самая длинная первой). */
  formulas?: FormulaMatch[];
  /** Дополнительные статьи слов (например, расшифровка сокращения из одного слова). */
  extraEntries?: LexHit["entries"];
  /** Сокращения, расшифровка которых совпадает с текстом (фраза термина или основа слова). */
  abbrFor?: (text: string) => LexHit["entries"];
  tractate: string;
  ref?: string;
  /** Текст реплики, в которой стоит слово: контекст для «Предложить перевод» у новой статьи. */
  context?: string;
  /** Откуда клик: подпись в карточке. */
  source: "text" | "pdf";
};

type Props = {
  card: WordCardData;
  loading: boolean;
  saved: boolean;
  /** Без обработчика кнопка «В мою коллекцию» не показывается (личный словарь пока выключен). */
  onSave?: (word: string) => void;
  onClose: () => void;
  /** Для админа: карандашик у статей (правка словаря); onSaved перечитывает словарь. */
  admin?: AdminTools;
};

// Куда пользователь в последний раз перетащил карточку: следующие карточки открываются там же
let draggedTo: { left: number; top: number } | null = null;

/** Карточка слова: словарная статья по клику, рядом со словом (на телефоне — внизу). */
export default function WordCard({ card, loading, saved, onSave, onClose, admin }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  // Карточку можно перетащить за заголовок статьи; новое слово открывается там, куда её сдвинули в последний раз
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const cardKey = `${card.word}|${card.ref ?? ""}|${Math.round(card.box.left)}|${Math.round(card.box.top)}`;
  useEffect(() => { setOffset({ x: 0, y: 0 }); }, [cardKey]);
  const dragStart = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !place) return;
    const target = event.target as HTMLElement;
    // захват — заголовок статьи; у карточки без статьи («слова в словаре нет», «Загружаем…») — её единственная строка
    if (!target.closest(".entryHeadLine, .wordCardEmpty") || target.closest(".wordCardClose") || target.closest(".entryEdit")) return;
    drag.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y, moved: false };
    root.current?.setPointerCapture(event.pointerId);
  };
  const dragMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = drag.current, node = root.current;
    if (!state || !node || !place) return;
    const dx = event.clientX - state.x, dy = event.clientY - state.y;
    if (!state.moved && Math.hypot(dx, dy) < 4) return;
    state.moved = true;
    const margin = 4;
    const left = Math.max(margin, Math.min(place.left + state.ox + dx, window.innerWidth - node.offsetWidth - margin));
    const top = Math.max(margin, Math.min(place.top + state.oy + dy, window.innerHeight - node.offsetHeight - margin));
    setOffset({ x: left - place.left, y: top - place.top });
    draggedTo = { left, top };
  };
  const dragEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    drag.current = null;
    if (root.current?.hasPointerCapture(event.pointerId)) root.current.releasePointerCapture(event.pointerId);
    if (state?.moved) { suppressClick.current = true; window.setTimeout(() => { suppressClick.current = false; }, 0); }
  };
  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    const margin = 10, width = node.offsetWidth, height = node.offsetHeight;
    const wide = window.innerWidth;
    let left = card.box.left + card.box.width / 2 - width / 2;
    left = Math.max(margin, Math.min(left, wide - width - margin));
    let top = card.box.top + card.box.height + 8;
    if (top + height > window.innerHeight - margin) top = Math.max(margin, card.box.top - height - 8);
    if (draggedTo) {
      // новая статья встаёт туда, куда сдвинули прошлую (в пределах окна)
      left = Math.max(4, Math.min(draggedTo.left, wide - width - 4));
      top = Math.max(4, Math.min(draggedTo.top, window.innerHeight - height - 4));
    }
    setPlace({ left, top });
  }, [card, loading]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    const outside = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest(".lexEditor")) return;
      if (!root.current?.contains(target as Node)) onClose();
    };
    window.addEventListener("keydown", escape);
    // следующий тик: клик, который открыл карточку, её не закрывает
    const timer = window.setTimeout(() => window.addEventListener("pointerdown", outside), 0);
    return () => { window.removeEventListener("keydown", escape); window.clearTimeout(timer); window.removeEventListener("pointerdown", outside); };
  }, [onClose, card]);
  const { hit } = card;
  // Слово без огласовок, а огласовка — в скобках сразу после него (из текста, по которому кликнули, и из Dicta).
  const plain = withoutNiqqud(card.word);
  const vocal = [...new Set([card.word, ...card.vocalForms].filter((form) => form !== plain && form !== ""))];
  const terms = card.formulas ?? [];
  const entries = orderedEntries(hit.entries, card.word);
  // сокращение, которое уже показано как главная статья, второй раз под термином не повторяем
  const view: WordCardData = { ...card, abbrFor: (text: string) => (card.abbrFor?.(text) ?? []).filter((abbr) => !entries.some((entry) => entry.id === abbr.id)) };
  const headForm = vocal[0] ?? plain;
  return <div ref={root} className="wordCard" role="dialog" aria-label={`Слово ${plain}`} style={place ? { left: place.left + offset.x, top: place.top + offset.y } : { left: -9999, top: 0 }} onPointerDown={dragStart} onPointerMove={dragMove} onPointerUp={dragEnd} onPointerCancel={dragEnd} onClickCapture={(event) => { if (suppressClick.current) { event.preventDefault(); event.stopPropagation(); } }}>
    <CopyEntryButton getText={() => entryText(root.current)} />
    <button type="button" className="wordCardClose" onClick={onClose} aria-label="Закрыть">×</button>
    {loading ? <p className="wordCardEmpty">Загружаем словарь…</p>
      : hit.entries.length === 0 && terms.length === 0 ? <><p className="wordCardEmpty"><b className="entryWord" lang="he" dir="rtl">{headForm}</b> — {hasAbbreviationMark(card.word) ? "такого сокращения в словаре пока нет." : "в тестовом словаре этого слова пока нет."}</p>{admin && <CreateArticle word={card.word} context={card.context} admin={admin} />}</>
      : hit.entries.length > 0 && <WordArticle entry={entries[0]} others={entries.slice(1)} hit={hit} card={view} plain={plain} headForm={headForm} admin={admin} />}
    {!loading && (card.extraEntries ?? []).map((extra) => <WordArticle key={extra.id} entry={extra} others={[]} hit={{ ...hit, via: null }} card={view} plain={withoutNiqqud(extra.lemma)} headForm={extra.lemma} admin={admin} />)}
    {!loading && terms.map((match, index) => index === 0
      ? <section key={match.formula.id} className="wordEntry termEntry">
          <p className="entryHeadLine"><TermHead formula={match.formula} admin={admin} /></p>
          <TermBody formula={match.formula} abbrs={view.abbrFor?.(match.formula.phrase) ?? []} />
        </section>
      : <details key={match.formula.id} className="wordEntry termEntry formulaMore">
          <summary className="entryHeadLine"><TermHead formula={match.formula} admin={admin} /><span className="entryShort">{match.formula.short}</span></summary>
          <TermBody formula={match.formula} abbrs={view.abbrFor?.(match.formula.phrase) ?? []} />
        </details>)}
    {onSave && <div className="wordCardFoot"><button type="button" disabled={saved} onClick={() => onSave(card.word)}>{saved ? "В коллекции" : "＋ В мою коллекцию"}</button></div>}
  </div>;
}
