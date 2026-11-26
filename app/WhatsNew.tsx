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

export default function WhatsNew({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [touch, setTouch] = useState(false);
  useEffect(() => { setTouch(coarsePointer()); }, [open]);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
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
            ? "Нажмите на нужное слово два раза подряд (двойной тап): откроется карточка слова."
            : "Наведите на нужное слово и нажмите правой кнопкой мыши или кликните двумя пальцами по трекпаду: откроется карточка слова."}</p>
          <div className="whatsNewFigure" aria-hidden="true">
            <span className="whatsNewWord" lang="he" dir="rtl">מִילָה</span>
            <span className="whatsNewGesture">{touch ? "двойной тап по слову" : "правая кнопка или два пальца"}</span>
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
