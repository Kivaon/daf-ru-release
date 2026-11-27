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


/** Курсор над словом и кольцо вокруг него; координаты в процентах картинки. */
function WordPointer({ left, top, width, height }: { left: number; top: number; width: number; height: number }) {
  return (
    <>
      <span className="whatsNewRing" style={{ left: `${left - width / 2}%`, top: `${top - height / 2}%`, width: `${width}%`, height: `${height}%` }} />
      <svg className="whatsNewCursor" style={{ left: `${left}%`, top: `${top}%` }} width="26" height="30" viewBox="0 0 26 30" aria-hidden="true">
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
                  <WordPointer left={57.5} top={44.7} width={10} height={13} />
                </div>
                <figcaption>На листе (PDF)</figcaption>
              </figure>
              <figure>
                <div className="whatsNewShot">
                  <img src="/whatsnew/article.png" alt="" width="760" height="215" />
                  <WordPointer left={74} top={26} width={14} height={22} />
                </div>
                <figcaption>В тексте статьи</figcaption>
              </figure>
            </div>
            {touch ? <TapAnimation /> : <TrackpadAnimation />}
          </div>
        </section>
        <section>
          <h3><span className="whatsNewNumber">2</span> Вид</h3>
          <p>Настройте показ под себя: режим «По реплике» или «Весь лист», что показывать (оригинал, объяснение, Раши, Тосафот, огласовки) и готовые виды. Кнопка «Вид» находится над статьёй.</p>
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
