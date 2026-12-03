"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, type MutableRefObject, type ReactNode } from "react";

type Box = { left: number; top: number; width: number; height: number };
type View = { x: number; y: number; scale: number };
/** Управление листом снаружи (кнопки «−», «+» и «%» в полосе над листом). 100% — лист по ширине рамки. */
export type PanZoomApi = { zoomBy: (factor: number) => void; fit: () => void; fitBox: (box: Box) => void; showBox: (box: Box) => void; getView: () => View; setView: (view: View) => void };

// A frame in which its content is moved with one finger and enlarged by pinching.
// The frame never changes size and nothing outside it moves, so the rest of the page is
// scrolled by swiping outside the frame. The content is placed with a CSS transform;
// `--sheet-scale` tells the content the scale, so that small notes can be drawn at a
// readable size.
export function PanZoom({ children, apiRef, onScale, onSwipe, canSwipe, enterFrom = 0, inset = 0, doubleTapZoom }: { children: (focus: (box: Box) => void) => ReactNode; apiRef?: MutableRefObject<PanZoomApi | null>; onScale?: (percent: number) => void; onSwipe?: (direction: 1 | -1) => void; canSwipe?: (direction: 1 | -1) => boolean; enterFrom?: 1 | -1 | 0; inset?: number; doubleTapZoom?: { below: number; to: number; resolve?: (x: number, y: number) => Box | null } }) {
  const frame = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const view = useRef<View>({ x: 0, y: 0, scale: 1 });
  const touched = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ distance: number; midX: number; midY: number; start: View } | null>(null);
  const moved = useRef(false);
  const user = useRef(false);
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
  const lastTap = useRef<{ x: number; y: number; t: number } | null>(null);
  const slide = useRef<{ dx: number } | null>(null);
  const insetRef = useRef(0);
  const doubleTapRef = useRef(false);
  doubleTapRef.current = !!doubleTapZoom;
  insetRef.current = inset;

  const limits = useCallback(() => {
    const f = frame.current, c = content.current;
    if (!f || !c) return { fit: 1, max: 1.4, width: 1, height: 1, frameW: 1, frameH: 1 };
    const width = c.offsetWidth || 1, height = c.offsetHeight || 1;
    const fit = f.clientWidth / width;
    return { fit, max: doubleTapRef.current ? Math.max(fit * 5, 1.8) : Math.max(fit * 2.5, 1.4), width, height, frameW: f.clientWidth, frameH: Math.max(1, f.clientHeight - insetRef.current) };
  }, []);

  const apply = useCallback((next: View) => {
    const c = content.current;
    if (!c) return;
    const { fit, max, width, height, frameW, frameH } = limits();
    const scale = Math.min(max, Math.max(fit, next.scale));
    const shown = { w: width * scale, h: height * scale };
    const x = shown.w <= frameW ? (frameW - shown.w) / 2 : Math.min(0, Math.max(frameW - shown.w, next.x));
    const y = shown.h <= frameH ? (frameH - shown.h) / 2 : Math.min(0, Math.max(frameH - shown.h, next.y));
    view.current = { x, y, scale };
    c.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    c.style.setProperty("--sheet-scale", String(scale));
    onScale?.(Math.round(scale / fit * 100));
  }, [limits, onScale]);

  // the whole width of the sheet at first; kept so until the reader has moved it
  useEffect(() => {
    const f = frame.current, c = content.current;
    if (!f || !c) return;
    const refit = () => { if (!user.current) apply({ x: 0, y: 0, scale: limits().fit }); else apply(view.current); };
    refit();
    const observer = new ResizeObserver(refit);
    observer.observe(f); observer.observe(c);
    return () => observer.disconnect();
  }, [apply, limits]);

  // шторка закрывает нижнюю часть рамки: лист продолжается под ней и прокручивается так, чтобы нижний край можно было поднять над шторкой
  useEffect(() => { if (user.current) apply(view.current); else apply({ x: 0, y: 0, scale: limits().fit }); }, [inset, apply, limits]);

  const focus = useCallback((box: Box) => {
    const { frameH } = limits();
    const scale = view.current.scale;
    const tall = box.height * scale >= frameH - 24;
    apply({ x: view.current.x, y: tall ? -box.top * scale + 12 : frameH / 2 - (box.top + box.height / 2) * scale, scale });
  }, [apply, limits]);

  useImperativeHandle(apiRef as MutableRefObject<PanZoomApi | null> | undefined, () => ({
    // вокруг центра рамки: то, что в центре, остаётся в центре
    zoomBy(factor: number) {
      const { frameW, frameH } = limits();
      const now = view.current, scale = now.scale * factor, ratio = scale / now.scale, cx = frameW / 2, cy = frameH / 2;
      user.current = true;
      apply({ scale, x: cx - (cx - now.x) * ratio, y: cy - (cy - now.y) * ratio });
    },
    fit() { user.current = false; apply({ x: 0, y: 0, scale: limits().fit }); },
    // «линза»: рамка целиком занята этим фрагментом листа по ширине
    fitBox(box: Box) {
      const { fit, max, frameW, frameH } = limits();
      const scale = Math.min(max, Math.max(fit, (frameW - 24) / Math.max(1, box.width)));
      const tall = box.height * scale >= frameH - 24;
      user.current = true;
      apply({ scale, x: frameW / 2 - (box.left + box.width / 2) * scale, y: tall ? -box.top * scale + 12 : frameH / 2 - (box.top + box.height / 2) * scale });
    },
    // подвинуть к фрагменту, масштаб не менять
    showBox(box: Box) { user.current = true; focus(box); },
    getView() { return { ...view.current }; },
    setView(next: View) { user.current = true; apply(next); },
  }), [apply, limits, focus]);

  // страница едет за пальцем (скольжение): рамка и лист остаются на месте, меняется только смещение
  const offset = (dx: number) => {
    const c = content.current;
    if (!c) return;
    c.style.transition = "none";
    c.style.boxShadow = "0 0 24px rgba(0,0,0,.35)";
    c.style.transform = `translate(${view.current.x + dx}px, ${view.current.y}px) scale(${view.current.scale})`;
  };
  const settle = (animate: boolean) => {
    const c = content.current;
    if (!c) return;
    c.style.transition = animate ? "transform .22s ease-out" : "none";
    c.style.transform = `translate(${view.current.x}px, ${view.current.y}px) scale(${view.current.scale})`;
    window.setTimeout(() => { c.style.transition = ""; c.style.boxShadow = ""; }, 240);
  };

  const pinch = () => {
    const [a, b] = [...touched.current.values()];
    return { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2 };
  };

  return <div ref={frame} className="panZoom"
    onPointerDown={(event) => {
      touched.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      moved.current = false;
      swipe.current = touched.current.size === 1 ? { x: event.clientX, y: event.clientY, t: Date.now() } : null;
      if (touched.current.size === 2) gesture.current = { ...pinch(), start: { ...view.current } };
    }}
    onPointerMove={(event) => {
      const last = touched.current.get(event.pointerId);
      if (!last) return;
      if (touched.current.size === 1) {
        if (slide.current) {
          const s = swipe.current;
          if (s) { slide.current.dx = event.clientX - s.x; offset(slide.current.dx); }
          return;
        }
        const dx = event.clientX - last.x, dy = event.clientY - last.y;
        if (!moved.current && Math.hypot(dx, dy) < 6) return;
        // на 100% в ширину горизонтальное движение листает страницы: лист едет за пальцем (у края экрана — жест «назад» браузера, его не трогаем)
        const s = swipe.current;
        if (!moved.current && onSwipe && s && s.x >= 28 && s.x <= window.innerWidth - 28 && view.current.scale <= limits().fit * 1.03 && Math.abs(event.clientX - s.x) > Math.abs(event.clientY - s.y) * 1.2) {
          slide.current = { dx: event.clientX - s.x }; moved.current = true; offset(slide.current.dx);
          return;
        }
        moved.current = true; user.current = true;
        touched.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        apply({ ...view.current, x: view.current.x + dx, y: view.current.y + dy });
      } else if (gesture.current) {
        touched.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        const now = pinch(), start = gesture.current.start, box = frame.current!.getBoundingClientRect();
        const scale = start.scale * now.distance / gesture.current.distance;
        const ratio = Math.min(Math.max(scale, limits().fit), limits().max) / start.scale;
        // the point under the fingers stays under them
        const fromX = gesture.current.midX - box.left, fromY = gesture.current.midY - box.top;
        moved.current = true; user.current = true;
        apply({ scale: start.scale * ratio, x: now.midX - box.left - (fromX - start.x) * ratio, y: now.midY - box.top - (fromY - start.y) * ratio });
      }
    }}
    onPointerUp={(event) => {
      if (slide.current) {
        const dx = slide.current.dx, dir: 1 | -1 = dx < 0 ? 1 : -1, { frameW } = limits(), c = content.current;
        slide.current = null; swipe.current = null; touched.current.delete(event.pointerId); gesture.current = null;
        if (c && Math.abs(dx) >= Math.max(70, frameW * 0.22) && (canSwipe?.(dir) ?? true)) {
          // страница уезжает, после чего открывается соседняя и въезжает с другой стороны
          c.style.transition = "transform .2s ease-in";
          c.style.transform = `translate(${view.current.x - dir * frameW * 1.05}px, ${view.current.y}px) scale(${view.current.scale})`;
          window.setTimeout(() => onSwipe?.(dir), 200);
        } else settle(true);
        return;
      }
      const wasPinch = gesture.current !== null;
      touched.current.delete(event.pointerId); gesture.current = null;
      // после сведения пальцев лист у 100% «прилипает» по ширине
      if (wasPinch && view.current.scale <= limits().fit * 1.12) { user.current = false; apply({ x: 0, y: view.current.y, scale: limits().fit }); }
      const start = swipe.current;
      swipe.current = null;
      const swiped = false;
      // двойное касание на мелком масштабе приближает до читабельного (в обратную сторону — жестами или кнопкой «По ширине»)
      if (doubleTapZoom && start && !wasPinch && !swiped && !moved.current && Date.now() - start.t < 400) {
        const now = Date.now(), prev = lastTap.current;
        if (prev && now - prev.t < 350 && Math.hypot(event.clientX - prev.x, event.clientY - prev.y) < 30) {
          lastTap.current = null;
          const { fit, max, frameW, frameH } = limits();
          if (view.current.scale < fit * doubleTapZoom.below / 100) {
            const box = frame.current!.getBoundingClientRect(), px = event.clientX - box.left, py = event.clientY - box.top;
            const c = content.current;
            if (c) { c.style.transition = "transform .25s ease"; window.setTimeout(() => { c.style.transition = ""; }, 280); }
            user.current = true; moved.current = true; // второе касание не должно открыть словарь
            // строка (или колонка комментария), на которую нажали, по ширине рамки; вне текста — общий читабельный масштаб
            const line = doubleTapZoom.resolve?.((px - view.current.x) / view.current.scale, (py - view.current.y) / view.current.scale);
            if (line) {
              // по 10% запаса слева и справа от строки
              const target = Math.min(max, Math.max(fit * 2.2, (frameW - 16) / Math.max(1, line.width * 1.2)));
              apply({ scale: target, x: frameW / 2 - (line.left + line.width / 2) * target, y: frameH * 0.4 - (line.top + line.height / 2) * target });
            } else {
              const target = Math.min(max, fit * doubleTapZoom.to / 100), ratio = target / view.current.scale;
              apply({ scale: target, x: frameW / 2 - (px - view.current.x) * ratio, y: frameH * 0.4 - (py - view.current.y) * ratio });
            }
          }
        } else lastTap.current = { x: event.clientX, y: event.clientY, t: now };
      }
    }}
    onPointerCancel={(event) => { touched.current.delete(event.pointerId); gesture.current = null; swipe.current = null; if (slide.current) { slide.current = null; settle(true); } }}
    // a drag that ends over a word is not a tap on it
    onClickCapture={(event) => { if (moved.current) { event.stopPropagation(); event.preventDefault(); moved.current = false; } }}>
    <div ref={content} className="panZoomContent" style={enterFrom ? ({ animation: "panEnter .26s ease-out both", "--enter": `${enterFrom * 100}vw` } as React.CSSProperties) : undefined}>{children(focus)}</div>
  </div>;
}
