"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type ViewFlag, type ViewSettings } from "./viewSettings";

type Props = {
  view: ViewSettings;
  onChange: (view: ViewSettings) => void;
  /** Есть ли огласованный текст для этой стороны. Пока данные не подключены, переключатель недоступен. */
  niqqudAvailable: boolean;
};

// «Перевод» здесь нет: он показывается всегда (см. normalizeView).
const BLOCKS: { flag: Exclude<ViewFlag, "link" | "niqqud" | "translation">; label: string }[] = [
  { flag: "original", label: "Оригинал" },
  { flag: "title", label: "Заголовок" },
  { flag: "explanation", label: "Объяснение" },
  { flag: "rashi", label: "Раши" },
  { flag: "tosafot", label: "Тосафот" },
];

/** Кнопка «Вид» с выпадающей панелью настроек показа статьи. */
export default function ViewSettingsPanel({ view, onChange, niqqudAvailable }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<React.CSSProperties>({ visibility: "hidden" });
  // Панель выводится в body и ставится по кнопке: справа по краю кнопки, под ней, а если внизу не хватает места, то над ней.
  useLayoutEffect(() => {
    if (!open || !root.current || !panel.current) return;
    const b = root.current.getBoundingClientRect();
    const width = Math.min(300, window.innerWidth - 24);
    const height = panel.current.offsetHeight;
    const left = Math.max(12, Math.min(b.right - width, window.innerWidth - width - 12));
    const below = window.innerHeight - b.bottom - 8;
    const above = b.top - 8;
    const down = below >= height || below >= above;
    const room = Math.max(120, down ? below : above);
    setPos({ position: "fixed", left, right: "auto", width, maxHeight: room, overflow: "auto", zIndex: 60, ...(down ? { top: b.bottom + 6, bottom: "auto" } : { bottom: window.innerHeight - b.top + 6, top: "auto" }) });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("resize", close);
    return () => window.removeEventListener("resize", close);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { const t = event.target as Node; if (!root.current?.contains(t) && !panel.current?.contains(t)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape);
    return () => { window.removeEventListener("pointerdown", outside); window.removeEventListener("keydown", escape); };
  }, [open]);
  const set = (patch: Partial<ViewSettings>) => onChange({ ...view, ...patch });
  return <div className="viewSettings" ref={root}>
    <button type="button" className="viewSettingsButton" aria-expanded={open} aria-controls="viewSettingsPanel" onClick={() => setOpen((value) => !value)} title="Настройки показа статьи">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>
      <span>Вид</span>
    </button>
    {open && createPortal(<div className="viewSettingsPanel" id="viewSettingsPanel" ref={panel} style={pos} role="group" aria-label="Настройки показа">
      <div className="viewChips" role="group" aria-label="Показывать">
        {BLOCKS.map((block) => <button type="button" key={block.flag} className={view[block.flag] ? "on" : ""} aria-pressed={view[block.flag]} onClick={() => set({ [block.flag]: !view[block.flag] })}>{block.label}</button>)}
        <button type="button" className={view.niqqud && niqqudAvailable && view.original ? "on" : ""} aria-pressed={view.niqqud} disabled={!niqqudAvailable || !view.original} title={niqqudAvailable ? undefined : "Для этого листа нет огласованного текста"} onClick={() => set({ niqqud: !view.niqqud })}>Огласовки</button>
      </div>
    </div>, document.body)}
  </div>;
}
