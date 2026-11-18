"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { LexHit } from "./lexicon";
import { senseAt } from "./lexicon";
import type { WordBox } from "./wordAtPoint";
import { richParts, withoutNiqqud } from "./richText";
import { isDraftReview, type Formula, type FormulaMatch } from "./formulas";

/** Текст статьи: иврит жирным, перевод в «ёлочках» курсивом. */
function Rich({ text }: { text: string }) {
  return <>{richParts(text).map((part, index) => part.kind === "he" ? <b key={index} lang="he" dir="rtl">{part.text}</b> : part.kind === "tr" ? <i key={index}>{part.text}</i> : <span key={index}>{part.text}</span>)}</>;
}


/** Статья-термин: заголовок — оборот целиком; значение сразу, роль, схема и примеры — под «Подробнее». */
function TermBody({ formula }: { formula: Formula }) {
  const more = formula.role || formula.scheme || formula.examples.length > 0 || formula.contrast;
  return <>
    <p className="wordMain"><Rich text={formula.short} /></p>
    {formula.meaning && formula.meaning !== formula.short && <p className="wordMore"><Rich text={formula.meaning} /></p>}
    {more && <details className="formulaDetails">
      <summary>Подробнее</summary>
      {formula.role && <p className="formulaRole"><Rich text={formula.role} /></p>}
      {formula.scheme && <p className="formulaScheme"><small>Схема:</small> <Rich text={formula.scheme} /></p>}
      {formula.examples.slice(0, 2).map((example) => <p key={example.at} className="formulaExample"><b lang="he" dir="rtl">{example.he}</b><br /><i>{example.ru}</i> <small>{example.at}</small></p>)}
      {formula.contrast && <p className="formulaContrast"><small>Чем отличается:</small> <Rich text={formula.contrast} /></p>}
    </details>}
  </>;
}

function TermHead({ formula }: { formula: Formula }) {
  return <>
    <b className="entryWord entryTerm" lang="he" dir="rtl">{formula.phrase}</b>
    {isDraftReview(formula.review) && <span className="entryDraft">черновик</span>}
  </>;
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
  tractate: string;
  ref?: string;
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
};

/** Карточка слова: словарная статья по клику, рядом со словом (на телефоне — внизу). */
export default function WordCard({ card, loading, saved, onSave, onClose }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    const margin = 10, width = node.offsetWidth, height = node.offsetHeight;
    const wide = window.innerWidth;
    let left = card.box.left + card.box.width / 2 - width / 2;
    left = Math.max(margin, Math.min(left, wide - width - margin));
    let top = card.box.top + card.box.height + 8;
    if (top + height > window.innerHeight - margin) top = Math.max(margin, card.box.top - height - 8);
    setPlace({ left, top });
  }, [card, loading]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    const outside = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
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
  const headForm = vocal[0] ?? plain;
  return <div ref={root} className="wordCard" role="dialog" aria-label={`Слово ${plain}`} style={place ? { left: place.left, top: place.top } : { left: -9999, top: 0 }}>
    <button type="button" className="wordCardClose" onClick={onClose} aria-label="Закрыть">×</button>
    {loading ? <p className="wordCardEmpty">Загружаем словарь…</p>
      : hit.entries.length === 0 && terms.length === 0 ? <p className="wordCardEmpty"><b className="entryWord" lang="he" dir="rtl">{headForm}</b> — в тестовом словаре этого слова пока нет.</p>
      : hit.entries.length > 0 && <>
        {(() => {
          const [entry, ...others] = hit.entries;
          const here = senseAt(entry, card.tractate, card.ref);
          const [main, ...more] = entry.ru;
          // основа показывается только при настоящем изменении формы (не при одной приставке) и не в заголовке
          const inflected = !hit.via && withoutNiqqud(entry.lemma) !== plain;
          const parsed = hit.via ? hit.via.split(" + ") : null;
          return <>
            <section key={entry.id} className="wordEntry">
              <p className="entryHeadLine">
                <b className="entryWord" lang="he" dir="rtl">{headForm}</b>
                {entry.pos && <i className="entryPos">{entry.pos}</i>}
                {entry.root && <span className="entryRoot" lang="he" dir="rtl">{entry.root}</span>}
              </p>
              {parsed && <p className="entryParse"><span lang="he" dir="rtl">{parsed[0]}</span> + <span lang="he" dir="rtl">{parsed.slice(1).join(" + ")}</span></p>}
              {inflected && <p className="entryParse">форма от <span lang="he" dir="rtl">{entry.lemma}</span></p>}
              {main && <p className="wordMain">{main}</p>}
              {more.length > 0 && <ul className="exList">{more.map((meaning) => <li key={meaning}><Rich text={meaning} /></li>)}</ul>}
              {here && <p className="wordHere"><small>В этом месте:</small> <Rich text={here} /></p>}
              {entry.note && <details className="formulaDetails"><summary>Подробнее</summary><p className="wordNote"><Rich text={entry.note} /></p></details>}
              {others.length > 0 && <div className="omoList">{others.map((other) => <p key={other.id} className="omoLine"><b lang="he" dir="rtl">{other.lemma}</b>{other.pos && <i> {other.pos}</i>}{other.ru[0] && <> — {other.ru[0]}</>}</p>)}</div>}
            </section>
          </>;
        })()}
      </>}
    {!loading && terms.map((match, index) => index === 0
      ? <section key={match.formula.id} className="wordEntry termEntry">
          <p className="entryHeadLine"><TermHead formula={match.formula} /></p>
          <TermBody formula={match.formula} />
        </section>
      : <details key={match.formula.id} className="wordEntry termEntry formulaMore">
          <summary className="entryHeadLine"><TermHead formula={match.formula} /><span className="entryShort">{match.formula.short}</span></summary>
          <TermBody formula={match.formula} />
        </details>)}
    {onSave && <div className="wordCardFoot"><button type="button" disabled={saved} onClick={() => onSave(card.word)}>{saved ? "В коллекции" : "＋ В мою коллекцию"}</button></div>}
  </div>;
}
