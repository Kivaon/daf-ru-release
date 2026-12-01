"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

/**
 * Фильм «Как мне…?»: схематичный макет экрана (отдельно компьютер и телефон), курсор идёт по шагам, каждый шаг
 * «нажимает» на элемент макета и меняет его состояние; текст шага озвучивается голосом браузера и показывается
 * субтитром. Шаги собраны в главы; главы показаны в меню и подсвечиваются по ходу. Состояние макета = свёртка шагов
 * главы, поэтому в любую главу и шаг можно перейти напрямую. Элементы макета, на которые идёт курсор, помечены data-t.
 * Сценарий и пометки «проверить» — docs/HOWTO.md.
 */
export type Device = "desktop" | "mobile";
type Mode = "phrase" | "sheet";
type MockState = { tract: string; page: string; phrase: number; mode: Mode; menu: null | "tract" | "page" };
type Step = { say: string; target: string; click?: boolean; set?: Partial<MockState>; hold?: number; only?: Device };
type Chapter = { id: string; title: string; initial: MockState; steps: Step[] };

const TRACTATES = ["Бехорот", "Хулин", "Псахим"];
const PAGES = ["40б", "41а", "41б"];
const TRAVEL = 900;
const BASE: MockState = { tract: "Бехорот", page: "2а", phrase: 1, mode: "phrase", menu: null };

const CHAPTERS: Chapter[] = [
  {
    id: "address", title: "Адрес: трактат, лист, фраза", initial: BASE,
    steps: [
      { say: "Начнём с адреса. Нажмите на название трактата над листом.", target: "tr", click: true, set: { menu: "tract" } },
      { say: "Выберите нужный трактат из списка.", target: "tr-Хулин", click: true, set: { tract: "Хулин", page: "40а", menu: null } },
      { say: "Теперь лист. Нажмите на номер страницы.", target: "pg", click: true, set: { menu: "page" } },
      { say: "И выберите нужный лист.", target: "pg-41а", click: true, set: { page: "41а", phrase: 1, menu: null } },
      { say: "Чтобы выбрать фразу, просто нажмите на неё прямо на листе.", target: "ph3", click: true, set: { phrase: 3 } },
      { say: "Адрес выбранной фразы всегда виден в строке перевода: трактат, лист и номер фразы.", target: "addr", hold: 800 },
    ],
  },
  {
    id: "modes", title: "Режимы: «Фраза» и «Лист»", initial: { ...BASE, tract: "Хулин", page: "41а" },
    steps: [
      { say: "У перевода два режима. Сейчас включён режим «Фраза»: рядом с листом статья выбранной фразы.", target: "card", hold: 600 },
      { say: "К соседней фразе можно перейти стрелкой «вперёд».", target: "next", click: true, set: { phrase: 2 } },
      { say: "Или просто нажать на другую фразу на листе.", target: "ph4", click: true, set: { phrase: 4 } },
      { say: "Теперь переключимся на режим «Лист».", target: "mode-sheet", click: true, set: { mode: "sheet" } },
      { say: "Здесь перевод всего листа идёт подряд, фраза за фразой.", target: "tx", hold: 600 },
      { say: "Нажмите на фразу в тексте, и она подсветится на листе.", target: "sh2", click: true, set: { phrase: 2 } },
      { say: "Вернуться к одной фразе можно кнопкой «Фраза».", target: "mode-phrase", click: true, set: { mode: "phrase" } },
    ],
  },
];

/** Главы, которые ещё снимаются: показываются в меню серыми. */
const COMING = ["Листание и масштаб листа", "Словарь: узнать слово", "Вид: что показывать", "Экспорт и печать"];

function foldState(chapter: Chapter, steps: Step[], upTo: number, applied: boolean): MockState {
  let state = { ...chapter.initial };
  for (let k = 0; k < upTo; k++) state = { ...state, ...steps[k].set };
  if (applied && steps[upTo]?.set) state = { ...state, ...steps[upTo].set };
  return state;
}

function Bars({ n, w = [100, 92, 96, 70] }: { n: number; w?: number[] }) {
  return <>{Array.from({ length: n }, (_, k) => <i key={k} className="htBar" style={{ width: `${w[k % w.length]}%` }} />)}</>;
}

function Strip({ s, mobile }: { s: MockState; mobile: boolean }) {
  return (
    <div className="htStrip">
      <span className="htSel htTract" data-t="tr">{s.tract}<b>▾</b></span>
      <span className="htSel htPage" data-t="pg">{s.page}<b>▾</b></span>
      {!mobile && <span className="htSpacer" />}
      <span className="htIcon" />
      {s.menu === "tract" && <div className="htMenu htMenuTract">{TRACTATES.map((name) => <span key={name} data-t={`tr-${name}`} className={name === s.tract ? "on" : ""}>{name}</span>)}</div>}
      {s.menu === "page" && <div className="htMenu htMenuPage">{PAGES.map((name) => <span key={name} data-t={`pg-${name}`} className={name === s.page ? "on" : ""}>{name}</span>)}</div>}
    </div>
  );
}

function Sheet({ s }: { s: MockState }) {
  return (
    <>
      {[1, 2, 3, 4, 5].map((n) => (
        <div key={n} className={`htPhrase${s.phrase === n ? " on" : ""}`} data-t={`ph${n}`}><Bars n={3} w={n % 2 ? [100, 94, 70] : [96, 100, 58]} /></div>
      ))}
    </>
  );
}

function ModeIcons({ s }: { s: MockState }) {
  return (
    <>
      <span className={`htMode${s.mode === "sheet" ? " on" : ""}`} data-t="mode-sheet" title="Лист">≡</span>
      <span className={`htMode${s.mode === "phrase" ? " on" : ""}`} data-t="mode-phrase" title="Фраза">▭</span>
    </>
  );
}

/** Содержимое панели перевода: одна статья (режим «Фраза») или весь лист подряд (режим «Лист»). */
function Translation({ s }: { s: MockState }) {
  if (s.mode === "phrase") {
    return <div className="htCard" data-t="card"><span className="htTag">фраза {s.phrase}</span><i className="htTitle" /><Bars n={5} /><i className="htGap" /><Bars n={4} /></div>;
  }
  return (
    <div className="htCard htFlow" data-t="tx">
      {[1, 2, 3, 4, 5].map((n) => <div key={n} className={`htUnit${s.phrase === n ? " on" : ""}`} data-t={`sh${n}`}><span className="htNo">{n}</span><div><Bars n={2} w={n % 2 ? [100, 70] : [94, 60]} /></div></div>)}
    </div>
  );
}

function Mock({ device, s }: { device: Device; s: MockState }) {
  const address = `${s.tract} ${s.page}:${s.phrase}`;
  if (device === "mobile") {
    return (
      <div className="htScreen htMobile">
        <div className="htBar2"><span>Daf-Ru</span><em>Новое!</em></div>
        <Strip s={s} mobile />
        <div className="htPdf"><Sheet s={s} /></div>
        <div className="htDrawer">
          <div className="htGrab" />
          <div className="htDrawerHead"><b data-t="addr">{address}</b><ModeIcons s={s} /></div>
          <div className="htDrawerBody">
            <span className="htSide" data-t="prev">‹</span>
            <div className="htTextWrap"><Translation s={s} /></div>
            <span className="htSide" data-t="next">›</span>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="htScreen htDesktop">
      <div className="htBar2"><span>Daf-Ru</span><em>Новое!</em></div>
      <div className="htCols">
        <div className="htLeft">
          <Strip s={s} mobile={false} />
          <div className="htPdf"><Sheet s={s} /></div>
        </div>
        <div className="htRight">
          <div className="htAddrRow"><span className="htStep" data-t="prev">‹</span><b className="htAddr" data-t="addr">{address}</b><span className="htStep" data-t="next">›</span><ModeIcons s={s} /></div>
          <Translation s={s} />
        </div>
      </div>
    </div>
  );
}

const SIZE: Record<Device, { w: number; h: number }> = { desktop: { w: 620, h: 340 }, mobile: { w: 210, h: 400 } };

function russianVoice(): SpeechSynthesisVoice | null {
  try { return window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith("ru")) ?? null; } catch { return null; }
}
const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

export default function HowToFilm({ device }: { device: Device }) {
  const [ci, setCi] = useState(0);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [continuous, setContinuous] = useState(true);
  const [voice, setVoice] = useState(true);
  const [applied, setApplied] = useState(false);
  const [scale, setScale] = useState(1);
  const [cursor, setCursor] = useState({ x: 8, y: 8 });
  const [tap, setTap] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const size = SIZE[device];
  const chapter = CHAPTERS[ci];
  const steps = useMemo(() => chapter.steps.filter((step) => !step.only || step.only === device), [chapter, device]);
  const step = steps[Math.min(i, steps.length - 1)];
  const state = useMemo(() => foldState(chapter, steps, i, applied), [chapter, steps, i, applied]);

  useLayoutEffect(() => {
    const element = wrap.current;
    if (!element) return;
    const fit = () => setScale(Math.min(1, element.clientWidth / size.w));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, [size.w]);

  useEffect(() => { setI(0); setApplied(false); }, [device]);
  useEffect(() => { if (canSpeak()) window.speechSynthesis.getVoices(); }, []);
  useEffect(() => () => { if (canSpeak()) window.speechSynthesis.cancel(); }, []);

  const place = useCallback((target: string) => {
    const box = stage.current;
    const element = box?.querySelector<HTMLElement>(`[data-t="${target}"]`);
    if (!box || !element) return;
    const a = box.getBoundingClientRect(), b = element.getBoundingClientRect();
    setCursor({ x: (b.left + b.width / 2 - a.left) / scale, y: (b.top + b.height / 2 - a.top) / scale });
  }, [scale]);

  const advance = useCallback(() => {
    if (i < steps.length - 1) { setI(i + 1); return; }
    if (continuous && ci < CHAPTERS.length - 1) { setCi(ci + 1); setI(0); return; }
    setPlaying(false);
  }, [i, steps.length, continuous, ci]);

  // Один шаг: курсор идёт к элементу, «нажатие», голос; дальше — когда прошло и время хода, и озвучка.
  useEffect(() => {
    setApplied(false);
    const timers: number[] = [];
    timers.push(window.setTimeout(() => place(step.target), 30));
    if (!playing) {
      if (canSpeak()) window.speechSynthesis.cancel();
      return () => timers.forEach(window.clearTimeout);
    }
    let moveDone = false, speechDone = false;
    const next = () => { if (moveDone && speechDone) advance(); };
    if (step.click) timers.push(window.setTimeout(() => { setTap((n) => n + 1); setApplied(true); }, TRAVEL));
    timers.push(window.setTimeout(() => { moveDone = true; next(); }, TRAVEL + (step.hold ?? 500)));
    if (voice && canSpeak()) {
      const speech = new SpeechSynthesisUtterance(step.say);
      speech.lang = "ru-RU";
      const chosen = russianVoice();
      if (chosen) speech.voice = chosen;
      speech.onend = () => { speechDone = true; next(); };
      speech.onerror = () => { speechDone = true; next(); };
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(speech);
    } else {
      timers.push(window.setTimeout(() => { speechDone = true; next(); }, Math.max(1800, step.say.length * 60)));
    }
    return () => { timers.forEach(window.clearTimeout); if (canSpeak()) window.speechSynthesis.cancel(); };
  }, [ci, i, playing, voice, device, step, place, advance]);

  const playFrom = (chapterIndex: number, all: boolean) => { setCi(chapterIndex); setI(0); setContinuous(all); setPlaying(true); };
  const total = CHAPTERS.reduce((sum, c) => sum + c.steps.length, 0);
  void total;

  return (
    <div className="htFilm">
      <div className="htPlayer">
        <div className="htWrap" ref={wrap} style={{ height: size.h * scale }}>
          <div className={`htStage ${device}`} ref={stage} style={{ width: size.w, height: size.h, transform: `scale(${scale})` }} aria-hidden="true">
            <Mock device={device} s={state} />
            <span className="htCursor" style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }}>
              <svg width="24" height="28" viewBox="0 0 26 30"><path d="M2 2v22l6-5.5 4.4 9.5 4-1.9-4.3-9.2H21z" fill="#fff" stroke="#1b1b1b" strokeWidth="2" strokeLinejoin="round" /></svg>
              <u key={tap} className={tap ? "htTap" : ""} />
            </span>
          </div>
        </div>
        <p className="htCaption" aria-live="polite"><span className="htNum">{i + 1}</span>{step.say}</p>
        <div className="htControls">
          <button type="button" className="htPrimary" onClick={() => (playing ? setPlaying(false) : playFrom(ci, true))}>{playing ? "❚❚ Пауза" : "▶ Играть подряд"}</button>
          <button type="button" onClick={() => playFrom(ci, false)} disabled={playing && !continuous}>Только эту главу</button>
          <button type="button" className={`htVoice${voice ? " on" : ""}`} onClick={() => setVoice((v) => !v)} aria-pressed={voice} aria-label={voice ? "Выключить голос" : "Включить голос"} title={voice ? "Голос включён" : "Голос выключен"}>{voice ? "🔊" : "🔇"}</button>
        </div>
      </div>
      <ol className="htChapters" aria-label="Главы">
        {CHAPTERS.map((item, index) => (
          <li key={item.id} className={index === ci ? "on" : ""}>
            <button type="button" onClick={() => playFrom(index, continuous)} aria-current={index === ci}>
              <span className="htChNum">{index + 1}</span><span className="htChTitle">{item.title}</span>
              {index === ci && <span className="htChProgress">{Math.min(i + 1, steps.length)} / {steps.length}</span>}
            </button>
          </li>
        ))}
        {COMING.map((title, index) => (
          <li key={title} className="soon"><button type="button" disabled><span className="htChNum">{CHAPTERS.length + index + 1}</span><span className="htChTitle">{title}</span><span className="htChProgress">готовится</span></button></li>
        ))}
      </ol>
    </div>
  );
}
