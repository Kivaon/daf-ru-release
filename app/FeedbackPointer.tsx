"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { describeElement, pickAnchor } from "./feedbackAnchor";
import type { ElementInfo } from "./feedbackAnchor";
import { probePdf } from "./feedbackProbe";
import { captureShot } from "./feedbackShot";
import type { PickedAnchor } from "./feedbackAnchor";

type Draft = PickedAnchor & { info: ElementInfo; commentRef: string; quote: string; x: number; y: number; rect: { left: number; top: number; width: number; height: number } | null; fx: number | null; fy: number | null };
const UI = "[data-feedback-ui]";

/** Указка: кнопка в верхней полосе (для вошедших) и режим отметки места для отзыва. */
export default function FeedbackPointer({ tractate, selectedRef, mode }: { tractate: string; selectedRef: string; mode: string }) {
  const [active, setActive] = useState(false), [draft, setDraft] = useState<Draft | null>(null), [hover, setHover] = useState<Draft["rect"]>(null);
  const [shot, setShot] = useState<string>(""), [text, setText] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [sent, setSent] = useState(false);
  const props = useRef({ tractate, selectedRef, mode }); props.current = { tractate, selectedRef, mode };
  const draftOpen = useRef(false); draftOpen.current = Boolean(draft);
  const field = useRef<HTMLTextAreaElement>(null), shotJob = useRef<Promise<string> | null>(null), shotToken = useRef(0);

  const close = useCallback(() => { shotToken.current++; shotJob.current = null; setShot(""); setDraft(null); setText(""); setError(""); setHover(null); }, []);
  const stop = useCallback(() => { setActive(false); close(); }, [close]);

  const pick = useCallback((target: Element | null, event: { clientX: number; clientY: number }, quote: string) => {
    let anchor = pickAnchor(target, props.current.selectedRef), commentRef = "";
    const stage = target?.closest(".pdfStage")?.getBoundingClientRect();
    // на листе PDF зону называет сам лист: Гемара, Раши, Тосафот или другое место
    if (stage) {
      const found = probePdf(event.clientX, event.clientY);
      if (found) { anchor = { ...anchor, part: found.part, label: found.label, ref: /^\d+[ab]:\d+$/.test(found.ref) ? found.ref : anchor.ref }; commentRef = found.commentRef; quote = quote || found.quote; }
    }
    const box = target?.getBoundingClientRect();
    // на листе рамка не нужна: отмечается точка, а не весь лист
    const rect = stage ? { left: event.clientX - 14, top: event.clientY - 14, width: 28, height: 28 } : box ? { left: box.left, top: box.top, width: box.width, height: box.height } : null;
    const range = window.getSelection(), selected = quote && range && range.rangeCount ? range.getRangeAt(0).getBoundingClientRect() : null;
    const token = ++shotToken.current;
    setShot("pending");
    const job = captureShot(target, { x: event.clientX, y: event.clientY }, selected ? { left: selected.left, top: selected.top, width: selected.width, height: selected.height } : null);
    shotJob.current = job;
    void job.then((url) => { if (token === shotToken.current) setShot(url); });
    setDraft({ ...anchor, info: describeElement(target), commentRef, quote, x: event.clientX, y: event.clientY, rect, fx: stage ? (event.clientX - stage.left) / stage.width : null, fy: stage ? (event.clientY - stage.top) / stage.height : null });
  }, []);

  useEffect(() => {
    if (!active) return;
    document.body.classList.add("feedbackMode");
    const own = (event: Event) => (event.target as Element | null)?.closest?.(UI);
    // нажатия в режиме указки не доходят до остального интерфейса: слово, переход и выбор реплики не срабатывают
    const block = (event: Event) => { if (own(event)) return; event.stopPropagation(); event.preventDefault(); };
    const click = (event: MouseEvent) => {
      if (own(event)) return;
      event.stopPropagation(); event.preventDefault();
      if (draftOpen.current) return;
      const selection = window.getSelection(), quote = selection && !selection.isCollapsed ? selection.toString().replace(/\s+/g, " ").trim().slice(0, 300) : "";
      const node = quote ? selection!.anchorNode : null, base = quote && node ? (node.nodeType === 1 ? (node as Element) : node.parentElement) : null;
      pick(base ?? (event.target as Element), event, quote);
    };
    // выделение пальцем или мышью открывает окно сразу после отпускания
    const up = (event: PointerEvent) => {
      if (own(event) || draftOpen.current) return;
      window.setTimeout(() => {
        if (draftOpen.current) return;
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed || !selection.toString().trim()) return;
        const node = selection.anchorNode, base = node ? (node.nodeType === 1 ? (node as Element) : node.parentElement) : null;
        pick(base, event, selection.toString().replace(/\s+/g, " ").trim().slice(0, 300));
      }, 0);
    };
    let frame = 0;
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch" || own(event) || draftOpen.current) return;
      event.stopPropagation();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { const box = (document.elementFromPoint(event.clientX, event.clientY))?.getBoundingClientRect(); setHover(box ? { left: box.left, top: box.top, width: box.width, height: box.height } : null); });
    };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") stop(); };
    const names = ["click", "dblclick", "contextmenu", "auxclick"] as const;
    window.addEventListener("click", click, true);
    for (const name of names.slice(1)) window.addEventListener(name, block, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("keydown", key, true);
    return () => {
      document.body.classList.remove("feedbackMode"); cancelAnimationFrame(frame);
      window.removeEventListener("click", click, true);
      for (const name of names.slice(1)) window.removeEventListener(name, block, true);
      window.removeEventListener("pointerup", up, true); window.removeEventListener("pointermove", move, true); window.removeEventListener("keydown", key, true);
    };
  }, [active, pick, stop]);

  useEffect(() => { if (draft) field.current?.focus({ preventScroll: true }); }, [draft]);
  useEffect(() => { if (!sent) return; const id = window.setTimeout(() => setSent(false), 2500); return () => window.clearTimeout(id); }, [sent]);

  const send = async () => {
    if (!draft || busy || !text.trim()) return;
    setBusy(true); setError("");
    try {
      const phone = window.matchMedia("(pointer: coarse)").matches || window.innerWidth <= 800;
      const response = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
        shot: shot === "pending" ? await (shotJob.current ?? Promise.resolve("")) : shot, text, tractate: draft.ref ? props.current.tractate : "", ref: draft.ref, part: draft.part, quote: draft.quote,
        target: { kind: draft.kind, label: draft.label, commentRef: draft.commentRef, role: draft.info.role, container: draft.info.container, path: draft.info.path, vx: draft.x / window.innerWidth, vy: draft.y / window.innerHeight, x: draft.fx, y: draft.fy, page: draft.ref.split(":")[0] },
        context: { url: window.location.pathname + window.location.search, width: window.innerWidth, height: window.innerHeight, device: phone ? "phone" : "desktop", theme: window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light", mode: props.current.mode, agent: navigator.userAgent },
      }) });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Не удалось отправить");
      setSent(true); stop();
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } finally { setBusy(false); }
  };

  const width = typeof window === "undefined" ? 320 : Math.min(340, window.innerWidth - 16);
  const place = draft && typeof window !== "undefined" ? { left: Math.max(8, Math.min(draft.x + 12, window.innerWidth - width - 8)), top: Math.max(8, Math.min(draft.y + 12, window.innerHeight - 380)) } : null;
  const frame = draft?.rect ?? hover;
  return <>
    <button type="button" data-feedback-ui className={`feedbackToggle${active ? " on" : ""}`} aria-label="Указка: отметить место для отзыва" aria-pressed={active} title="Указка: отметить место для отзыва" onClick={() => (active ? stop() : setActive(true))}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 13v-8.5a1.5 1.5 0 0 1 3 0v7.5"/><path d="M11 11.5v-2a1.5 1.5 0 1 1 3 0v2.5"/><path d="M14 10.5a1.5 1.5 0 0 1 3 0v1.5"/><path d="M17 11.5a1.5 1.5 0 0 1 3 0v4.5a6 6 0 0 1-6 6h-2h.208a6 6 0 0 1-5.012-2.7a69.74 69.74 0 0 1-.196-.3c-.312-.479-1.407-2.388-3.286-5.728a1.5 1.5 0 0 1 .536-2.022a1.867 1.867 0 0 1 2.28.28l1.47 1.47"/></svg>
    </button>
    {typeof document !== "undefined" && (active || sent) && createPortal(<>
      {active && frame && <div data-feedback-ui className="feedbackFrame" style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }} />}
      {draft && place && <form data-feedback-ui className="feedbackBox" style={{ left: place.left, top: place.top, width }} role="dialog" aria-label="Отзыв" onSubmit={(event) => { event.preventDefault(); void send(); }}>
        {draft.quote && <blockquote>{draft.quote}</blockquote>}
        {shot === "pending" ? <div className="feedbackThumb waiting" aria-label="Готовим снимок" /> : shot ? <div className="feedbackThumb"><img src={shot} alt="Снимок места" /><button type="button" aria-label="Не прикладывать снимок" onClick={() => { shotToken.current++; setShot(""); }}>×</button></div> : null}
        <textarea ref={field} value={text} maxLength={2000} rows={4} aria-label="Текст отзыва" onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if ((event.metaKey || event.ctrlKey) && event.key === "Enter") { event.preventDefault(); void send(); } }} />
        {error && <p role="alert">{error}</p>}
        <div><button type="submit" disabled={busy || !text.trim()}>Отправить</button><button type="button" className="feedbackCancel" aria-label="Закрыть" onClick={close}>×</button></div>
      </form>}
      {sent && <div data-feedback-ui className="feedbackSent" role="status">Отправлено</div>}
    </>, document.body)}
  </>;
}
