"use client";
import { useRef } from "react";
import { inPerek, pageOfRef, type Perek } from "../robotPlan";

export type RefState = "a" | "d" | "q" | "w" | "e";
export const STATES: { key: RefState | "n"; label: string }[] = [
  { key: "n", label: "не подготовлено" }, { key: "q", label: "задание готово" }, { key: "w", label: "в работе" },
  { key: "e", label: "ошибка" }, { key: "d", label: "черновик — ждёт вашего решения" }, { key: "a", label: "утверждено" },
];
export const stateLabel = (state: RefState | undefined) => STATES.find((item) => item.key === (state ?? "n"))!.label;
export const sheetHref = (tractate: string, page: string, ref?: string) => `/?tractate=${encodeURIComponent(tractate)}&daf=${page}${ref ? `&ref=${encodeURIComponent(ref)}` : ""}`;
const order = (a: string, b: string) => { const key = (page: string) => Number(page.slice(0, -1)) * 2 + (page.endsWith("b") ? 1 : 0); return key(a) - key(b); };
const chunk = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));

/** Карта: перек → стороны → реплики. Одно нажатие выделяет реплику (Shift — диапазон), двойное открывает лист в отдельном окне. */
export default function RobotMap({ tractate, perakim, pages, states, notes, perek, onPerek, highlight = [], selected, onSelect }: {
  tractate: string; perakim: Perek[]; pages: Record<string, string[]>; states: Record<string, RefState>; notes: Record<string, string>; perek: number; onPerek: (n: number) => void;
  highlight?: string[]; selected: Set<string>; onSelect: (next: Set<string>) => void;
}) {
  const last = useRef<{ ref: string; at: number } | null>(null), anchor = useRef<string | null>(null);
  const refsOf = (p: Perek) => Object.values(pages).flat().filter((ref) => inPerek(p, ref));
  const sel = perakim.find((p) => p.n === perek);
  const selPages = sel ? Object.keys(pages).filter((page) => pages[page].some((ref) => inPerek(sel, ref))).sort(order) : [];
  const click = (ref: string, pageRefs: string[], shift: boolean) => {
    const now = Date.now(), next = new Set(selected);
    if (last.current?.ref === ref && now - last.current.at < 400) {
      // двойное нажатие: вернуть выделение, как было до первого нажатия, и открыть лист
      if (next.has(ref)) next.delete(ref); else next.add(ref);
      onSelect(next); last.current = null;
      window.open(sheetHref(tractate, pageOfRef(ref), ref), "_blank", "noopener");
      return;
    }
    last.current = { ref, at: now };
    const from = anchor.current && pageRefs.includes(anchor.current) ? pageRefs.indexOf(anchor.current) : -1;
    if (shift && from >= 0) { const to = pageRefs.indexOf(ref); for (const item of pageRefs.slice(Math.min(from, to), Math.max(from, to) + 1)) next.add(item); }
    else if (next.has(ref)) next.delete(ref); else next.add(ref);
    anchor.current = ref; onSelect(next);
  };
  const toggleState = (refs: string[]) => { const next = new Set(selected); if (refs.every((ref) => next.has(ref))) refs.forEach((ref) => next.delete(ref)); else refs.forEach((ref) => next.add(ref)); onSelect(next); };
  return <div className="robotMap">
    <div className="robotLegend">{STATES.map((item) => <span key={item.key}><i className={`rs rs-${item.key}`} />{item.label}</span>)}
      <span><i className="rs rs-n cur" />точка — скопированное вами задание</span><span><i className="rs rs-n sel" />рамка — выделено</span></div>
    <p className="robotHint">Одно нажатие — выделить (Shift — диапазон), двойное — открыть лист в отдельном окне. Действие над выделенным появится ниже.</p>
    {perakim.map((p) => {
      const refs = refsOf(p), count = (key: RefState) => refs.filter((ref) => states[ref] === key).length;
      return <div key={p.n} className={`robotPerek${p.n === perek ? " sel" : ""}`} onClick={() => onPerek(p.n)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") onPerek(p.n); }}>
        <span>{p.n}. <bdi lang="he" dir="rtl">{p.he}</bdi> <small dir="ltr">{p.start}–{p.end}</small></span>
        <div className="robotBar">{STATES.filter((item) => item.key !== "n").map((item) => { const n = count(item.key as RefState); return n ? <div key={item.key} className={`rs-${item.key}`} title={`${item.label}: ${n}`} style={{ width: `${n / refs.length * 100}%` }} /> : null; })}</div>
        <span className="robotPerekCount">{count("a")} / {refs.length}</span>
      </div>;
    })}
    {sel && <div className="robotPages">{selPages.map((page) => {
      const refs = pages[page].filter((ref) => inPerek(sel, ref)), done = refs.filter((ref) => states[ref] === "a").length;
      return <div key={page} className={`robotTile${refs.some((ref) => highlight.includes(ref)) ? " cur" : ""}`}>
        <div className="robotTileHead">
          <a href={sheetHref(tractate, page)} target="_blank" rel="noopener" title={`Открыть лист ${page} в отдельном окне`}><b>{page}</b></a>
          <span className="robotChips">{(["d", "w", "q"] as const).map((key) => { const same = refs.filter((ref) => states[ref] === key); return same.length ? <span key={key} role="button" tabIndex={0} aria-pressed={same.every((ref) => selected.has(ref))} className={`rs rs-${key} robotChip${same.every((ref) => selected.has(ref)) ? " sel" : ""}`}
            title={`Выделить все «${stateLabel(key)}» на ${page}: ${same.length}`} aria-label={`Выделить все «${stateLabel(key)}» на ${page}`} onClick={() => toggleState(same)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggleState(same); } }}>✓</span> : null; })}</span>
          <small>{done}/{refs.length}</small>
        </div>
        <div className="robotSquares">{chunk(refs, 10).map((row, r) => <div className="rsRow" key={r}>{chunk(row, 5).map((group, g) => <span className="rsGroup" key={g}>{group.map((ref) =>
          <span key={ref} role="button" tabIndex={0} aria-pressed={selected.has(ref)} className={`rs rs-${states[ref] ?? "n"}${selected.has(ref) ? " sel" : ""}${highlight.includes(ref) ? " cur" : ""}`}
            title={`${ref} · ${stateLabel(states[ref])}${notes[ref] ? ` — ${notes[ref]}` : ""}`} aria-label={`${ref}: ${stateLabel(states[ref])}`}
            onClick={(event) => click(ref, refs, event.shiftKey)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); click(ref, refs, event.shiftKey); } }} />)}</span>)}</div>)}</div>
      </div>;
    })}</div>}
  </div>;
}
