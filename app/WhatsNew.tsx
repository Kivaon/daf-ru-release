"use client";
import { useEffect, useRef, useState } from "react";
import { coarsePointer } from "./doubleTap";
import HowToFilm, { type Device } from "./HowTo";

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

function DictionaryLesson({ touch }: { touch: boolean }) {
  return (
    <>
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
    </>
  );
}

function ModesLesson() {
  return (
    <>
          <p>Настройте показ под себя: что показывать (оригинал, объяснение, Раши, Тосфот, огласовки) (кнопка «Вид» рядом с названием листа). Два значка в полосе листа переключают режим: «Лист» — перевод всего листа, «Фраза» — статья выбранной фразы.</p>
          <div className="whatsNewFigure" aria-hidden="true">
            <span className="whatsNewTitleMock">Хулин <b>40а</b></span>
            <span className="whatsNewViewMock">{SLIDERS}<span>Вид</span></span>
          </div>
    </>
  );
}

/** Содержание и анимации «Как мне…?» пока в разработке: видны только после захода по адресу с ?howto. У остальных прежнее окно «Новое!». */
function howtoPreview(): boolean {
  try { return window.localStorage.getItem("daf-ru:howto") === "1"; } catch { return false; }
}
/** Только для проверки: ?howto=mobile / ?howto=desktop принудительно выбирает вариант (запоминается; ?howto=auto сбрасывает). */
function forcedDevice(): Device | null {
  try { const v = window.localStorage.getItem("daf-ru:howto-device"); return v === "mobile" || v === "desktop" ? v : null; } catch { return null; }
}
// Адрес с ?howto включает предпросмотр на этом устройстве, ?howto=0 выключает. Читаем при загрузке модуля: позже приложение переписывает адрес.
if (typeof window !== "undefined") {
  try {
    const flag = new URLSearchParams(window.location.search).get("howto");
    if (flag === "0") window.localStorage.removeItem("daf-ru:howto");
    else if (flag !== null) window.localStorage.setItem("daf-ru:howto", "1");
    if (flag === "mobile" || flag === "desktop") window.localStorage.setItem("daf-ru:howto-device", flag);
    else if (flag === "auto" || flag === "0") window.localStorage.removeItem("daf-ru:howto-device");
  } catch { /* хранилище недоступно: предпросмотр не включится */ }
}

export default function WhatsNew({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [touch, setTouch] = useState(false);
  const [preview, setPreview] = useState(false);
  const [device, setDevice] = useState<Device>("desktop");
  useEffect(() => { setTouch(coarsePointer()); setDevice(forcedDevice() ?? (coarsePointer() || window.innerWidth <= 640 ? "mobile" : "desktop")); setPreview(howtoPreview()); }, [open]);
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
        {!preview ? (
          <>
            <h2 id="whatsNewTitle">Новое на сайте!</h2>
            <section><h3><span className="whatsNewNumber">1</span> Словарь</h3><DictionaryLesson touch={touch} /></section>
            <section><h3><span className="whatsNewNumber">2</span> Вид</h3><ModesLesson /></section>
            <button type="button" className="whatsNewClose" onClick={close} autoFocus>Понятно</button>
          </>
        ) : (
          <>
            <div className="whatsNewTop">
              <h2 id="whatsNewTitle">Как мне…?</h2>
              <button type="button" className="whatsNewX" onClick={close} aria-label="Закрыть">×</button>
            </div>
            <HowToFilm device={device} />
            <button type="button" className="whatsNewClose" onClick={close}>Закрыть</button>
          </>
        )}
      </div>
    </dialog>
  );
}
