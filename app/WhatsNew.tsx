"use client";
import { useEffect, useRef, useState } from "react";
import { coarsePointer } from "./doubleTap";

/** Меняйте версию, когда в окне появилась новость: окно покажется снова один раз. */
export const WHATS_NEW_VERSION = "2026-11-27";
const STORAGE_KEY = "daf-ru:whats-new";

export function whatsNewSeen(): boolean {
  try { return window.localStorage.getItem(STORAGE_KEY) === WHATS_NEW_VERSION; } catch { return false; }
}
function markSeen() {
  try { window.localStorage.setItem(STORAGE_KEY, WHATS_NEW_VERSION); } catch { /* хранилище недоступно: окно просто покажется снова */ }
}

const SLIDERS = <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>;


type Card = { word: string; pos: string; root: string; from: string; meaning: string };

/** Одна сцена: курсор наезжает на слово, тап, появляется словарная карточка. Весь цикл (12 с) общий для обеих сцен. */
function Scene({ n, left, top, width, height, card, cardLeft, cardTop }: { n: 1 | 2; left: number; top: number; width: number; height: number; card: Card; cardLeft: number; cardTop: number }) {
  return (
    <>
      <span className={`whatsNewRing s${n}`} style={{ left: `${left - width / 2}%`, top: `${top - height / 2}%`, width: `${width}%`, height: `${height}%` }} />
      <div className={`whatsNewCard s${n}`} style={{ left: `${cardLeft}%`, top: `${cardTop}%` }}>
        <div className="wcHead"><span className="wcWord" lang="he" dir="rtl">{card.word}</span><span className="wcPos">{card.pos}</span><span className="wcRoot" lang="he" dir="rtl">{card.root}</span></div>
        <div className="wcLine">форма от <b lang="he" dir="rtl">{card.from}</b></div>
        <div className="wcMeaning">{card.meaning}</div>
      </div>
      <svg className={`whatsNewCursor s${n}`} style={{ left: `${left}%`, top: `${top}%` }} width="26" height="30" viewBox="0 0 26 30" aria-hidden="true">
        <path d="M2 2v22l6-5.5 4.4 9.5 4-1.9-4.3-9.2H21z" fill="#fff" stroke="#1b1b1b" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    </>
  );
}

/** Трекпад, по которому щёлкают двумя пальцами. */
function TrackpadAnimation() {
  return (
    <div className="whatsNewGestureBox">
      <div className="whatsNewPad"><span className="whatsNewFinger f1" /><span className="whatsNewFinger f2" /></div>
      <div><b>Клик двумя пальцами</b><small>или правая кнопка мыши</small></div>
    </div>
  );
}

/** Палец, который дважды касается экрана. */
function TapAnimation() {
  return (
    <div className="whatsNewGestureBox">
      <div className="whatsNewPad whatsNewScreen"><span className="whatsNewFinger tap" /></div>
      <div><b>Двойной тап</b><small>два быстрых касания по слову</small></div>
    </div>
  );
}

export default function WhatsNew({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [touch, setTouch] = useState(false);
  useEffect(() => { setTouch(coarsePointer()); }, [open]);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) { element.showModal(); requestAnimationFrame(() => element.querySelector(".whatsNewBody")?.scrollTo(0, 0)); }
    if (!open && element.open) element.close();
  }, [open]);
  const close = () => { markSeen(); onClose(); };
  return (
    <dialog ref={dialog} className="whatsNew" aria-labelledby="whatsNewTitle" onClose={close} onClick={(event) => { if (event.target === dialog.current) close(); }}>
      <div className="whatsNewBody">
        <h2 id="whatsNewTitle">Новое на сайте!</h2>
        <section>
          <h3><span className="whatsNewNumber">1</span> Словарь</h3>
          <p>{touch
            ? "Нажмите на нужное слово два раза подряд (двойной тап): откроется карточка слова. Это работает и на листе (PDF), и в тексте статьи."
            : "Наведите на нужное слово и нажмите правой кнопкой мыши или кликните двумя пальцами по трекпаду: откроется карточка слова. Это работает и на листе (PDF), и в тексте статьи."}</p>
          <div className="whatsNewDemo" aria-hidden="true">
            <div className="whatsNewShots">
              <figure>
                <div className="whatsNewShot">
                  <img src="/whatsnew/sheet.jpg" alt="" width="924" height="215" />
                  <Scene n={1} left={57.5} top={44.7} width={10} height={13} cardLeft={12} cardTop={58} card={{ word: "הַכֵּלִים", pos: "сущ. · иврит", root: "כ־ל־י", from: "כלים", meaning: "сосуды; предметы; одежда (мн. от כלי)" }} />
                </div>
                <figcaption>На листе (PDF)</figcaption>
              </figure>
              <figure>
                <div className="whatsNewShot">
                  <img src="/whatsnew/article.png" alt="" width="760" height="215" />
                  <Scene n={2} left={74} top={26} width={14} height={22} cardLeft={8} cardTop={46} card={{ word: "לְמַעֲשֵׂר", pos: "сущ. · иврит", root: "ע־ש־ר", from: "מעשר", meaning: "десятина (отделяемая часть урожая)" }} />
                </div>
                <figcaption>В тексте статьи</figcaption>
              </figure>
            </div>
            {touch ? <TapAnimation /> : <TrackpadAnimation />}
          </div>
        </section>
        <section>
          <h3><span className="whatsNewNumber">2</span> Вид</h3>
          <p>Настройте показ под себя: что показывать (оригинал, объяснение, Раши, Тосафот, огласовки) (кнопка «Вид» рядом с названием листа). Два значка в полосе листа переключают режим: «Лист» — перевод всего листа, «Фраза» — статья выбранной фразы.</p>
          <div className="whatsNewFigure" aria-hidden="true">
            <span className="whatsNewTitleMock">Хулин <b>40а</b></span>
            <span className="whatsNewViewMock">{SLIDERS}<span>Вид</span></span>
          </div>
        </section>
        <button type="button" className="whatsNewClose" onClick={close} autoFocus>Понятно</button>
      </div>
    </dialog>
  );
}
