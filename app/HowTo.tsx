"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

/**
 * Плеер «Как мне…?»: схематичный макет экрана (отдельно компьютер и телефон), курсор идёт по шагам,
 * каждый шаг может «нажать» на элемент макета и изменить его состояние. Состояние = свёртка шагов, поэтому
 * по точкам можно прыгать вперёд и назад. Элементы макета, на которые идёт курсор, помечены data-t.
 */
export type MockState = { tract: string; page: string; phrase: number; menu: null | "tract" | "page" };
type Step = { caption: string; target: string; click?: boolean; set?: Partial<MockState>; ms?: number };
export type Device = "desktop" | "mobile";

const INITIAL: MockState = { tract: "Бехорот", page: "2а", phrase: 1, menu: null };
const TRACTATES = ["Бехорот", "Хулин", "Псахим"];
const PAGES = ["40б", "41а", "41б"];
const TRAVEL = 900;

const ADDRESS_STEPS: Step[] = [
  { caption: "Трактат: нажмите на его название над листом", target: "tr", click: true, set: { menu: "tract" } },
  { caption: "Выберите трактат из списка", target: "tr-Хулин", click: true, set: { tract: "Хулин", page: "40а", menu: null } },
  { caption: "Лист: нажмите на номер страницы", target: "pg", click: true, set: { menu: "page" } },
  { caption: "Выберите нужный лист", target: "pg-41а", click: true, set: { page: "41а", phrase: 1, menu: null } },
  { caption: "Фраза: нажмите на фразу прямо на листе", target: "ph3", click: true, set: { phrase: 3 } },
  { caption: "Адрес выбранной фразы виден в строке перевода", target: "addr", ms: 2400 },
];

function foldState(steps: Step[], upTo: number, applied: boolean): MockState {
  let state = { ...INITIAL };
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
          <div className="htDrawerHead"><b data-t="addr">{address}</b><span className="htIcon" /><span className="htIcon" /></div>
          <div className="htText"><Bars n={4} /></div>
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
          <div className="htAddrRow"><span className="htStep">‹</span><b className="htAddr" data-t="addr">{address}</b><span className="htStep">›</span><span className="htIcon" /></div>
          <div className="htCard"><i className="htTitle" /><Bars n={5} /><i className="htGap" /><Bars n={4} /></div>
        </div>
      </div>
    </div>
  );
}

const SIZE: Record<Device, { w: number; h: number }> = { desktop: { w: 620, h: 340 }, mobile: { w: 210, h: 400 } };

function Player({ steps, device }: { steps: Step[]; device: Device }) {
  const [i, setI] = useState(0);
  const [applied, setApplied] = useState(false);
  const [paused, setPaused] = useState(false);
  const [scale, setScale] = useState(1);
  const [cursor, setCursor] = useState<{ x: number; y: number }>({ x: 8, y: 8 });
  const [tap, setTap] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const size = SIZE[device];
  const state = useMemo(() => foldState(steps, i, applied), [steps, i, applied]);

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

  useEffect(() => {
    if (paused) return;
    const step = steps[i];
    const timers: number[] = [];
    setApplied(false);
    const place = () => {
      const box = stage.current;
      const target = box?.querySelector<HTMLElement>(`[data-t="${step.target}"]`);
      if (!box || !target) return;
      const a = box.getBoundingClientRect(), b = target.getBoundingClientRect();
      setCursor({ x: (b.left + b.width / 2 - a.left) / scale, y: (b.top + b.height / 2 - a.top) / scale });
    };
    timers.push(window.setTimeout(place, 30));
    if (step.click) timers.push(window.setTimeout(() => { setTap((n) => n + 1); setApplied(true); }, TRAVEL));
    timers.push(window.setTimeout(() => setI((k) => (k + 1) % steps.length), TRAVEL + (step.ms ?? 1500)));
    return () => timers.forEach(window.clearTimeout);
  }, [i, paused, steps, scale, device]);

  const jump = (k: number) => { setApplied(false); setI(k); };
  return (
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
      <p className="htCaption" aria-live="polite"><span className="htNum">{i + 1}</span>{steps[i].caption}</p>
      <div className="htControls">
        <button type="button" onClick={() => setPaused((v) => !v)} aria-label={paused ? "Продолжить" : "Пауза"}>{paused ? "▶" : "❚❚"}</button>
        <div className="htDots">{steps.map((_, k) => <button key={k} type="button" className={k === i ? "on" : ""} onClick={() => jump(k)} aria-label={`Шаг ${k + 1}`} />)}</div>
        <button type="button" onClick={() => jump(0)} aria-label="Сначала">↺</button>
      </div>
    </div>
  );
}

export const HOWTO_LESSONS: Record<string, { steps: Step[] }> = {
  address: { steps: ADDRESS_STEPS },
};

export default function HowToLesson({ id, device }: { id: string; device: Device }) {
  const lesson = HOWTO_LESSONS[id];
  if (!lesson) return null;
  return <Player steps={lesson.steps} device={device} />;
}
