"use client";
import { useRef } from "react";
import { inPerek, pageOfRef, type Perek } from "../robotPlan";

export type RefState = "a" | "d" | "q" | "w" | "e" | "p";
export type RunInfo = { id: number; tractate: string; perek: number; status: "active" | "stopping" | "queued" | "done" | "stopped"; totalTasks: number; remaining: number; inFlight: number; okTasks: number; failedTasks: number };
export const STATES: { key: RefState | "n"; label: string }[] = [
  { key: "n", label: "не подготовлено" }, { key: "q", label: "задание готово" }, { key: "p", label: "ждёт отправки (сервер)" }, { key: "w", label: "обрабатывается (мигает)" },
  { key: "e", label: "ошибка" }, { key: "d", label: "черновик — ждёт вашего решения" }, { key: "a", label: "утверждено" },
];
export type CheckCode = "k" | "g" | "r" | "y" | "c" | "f";
export type CheckState = Record<string, { c: CheckCode; n: number }>;
/** Проверка качества перевода вторым ИИ — уголок клетки: тёмно-синий — упаковано, он же мигает — идёт; после проверки красный — критические, жёлтый — замечания, белый — чисто. */
export const CHECKS: { key: CheckCode; label: string }[] = [
  { key: "k", label: "проверка: упаковано (тёмный уголок)" }, { key: "g", label: "проверка идёт (уголок мигает)" }, { key: "r", label: "критические замечания (красный уголок)" },
  { key: "y", label: "есть замечания (жёлтый уголок)" }, { key: "c", label: "проверено, замечаний нет (белый уголок)" }, { key: "f", label: "проверка не удалась (штриховой уголок)" },
];
export const checkLabel = (code: CheckCode | undefined) => CHECKS.find((item) => item.key === code)?.label ?? "";
export const stateLabel = (state: RefState | undefined) => STATES.find((item) => item.key === (state ?? "n"))!.label;
export const sheetHref = (tractate: string, page: string, ref?: string) => `/?tractate=${encodeURIComponent(tractate)}&daf=${page}${ref ? `&ref=${encodeURIComponent(ref)}` : ""}`;
const order = (a: string, b: string) => { const key = (page: string) => Number(page.slice(0, -1)) * 2 + (page.endsWith("b") ? 1 : 0); return key(a) - key(b); };
const chunk = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));

const chain = <svg className="chain" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2" width="9" height="5" rx="2.5" /><rect x="5.5" y="9" width="9" height="5" rx="2.5" /></svg>;
/** Карта: перек → стороны → реплики. Одно нажатие выделяет реплику (Shift — диапазон), двойное открывает лист в отдельном окне. */
export default function RobotMap({ tractate, perakim, pages, states, notes, perek, onPerek, highlight = [], selected, onSelect, links = [], runs = [], onRun, onStop, busy = false, checks = {}, picks, onPick }: {
  tractate: string; perakim: Perek[]; pages: Record<string, string[]>; states: Record<string, RefState>; notes: Record<string, string>; perek: number; onPerek: (n: number) => void;
  highlight?: string[]; selected: Set<string>; onSelect: (next: Set<string>) => void;
  /** Фразы на двух листах: группы реплик, которые выделяются и переводятся вместе. */
  links?: string[][];
  /** Запуски переков на сервере: ▶ запускает, ■ останавливает. */
  runs?: RunInfo[]; onRun?: (p: Perek) => void; onStop?: (runId: number) => void; busy?: boolean;
  /** Проверка качества перевода по репликам (только опубликованные и черновики). */
  checks?: CheckState;
  /** Переки, выбранные флажками для постановки в очередь. */
  picks?: Set<number>; onPick?: (n: number) => void;
}) {
  const last = useRef<{ ref: string; at: number } | null>(null), anchor = useRef<string | null>(null);
  const partners = new Map<string, string[]>(), second = new Set<string>();
  for (const group of links) { group.forEach((ref, index) => { partners.set(ref, group); if (index > 0) second.add(ref); }); }
  /** Реплика вместе со всеми, с кем она сцеплена (выделяются только парой). */
  const withPartners = (refs: string[]) => [...new Set(refs.flatMap((ref) => partners.get(ref) ?? [ref]))];
  // перек считает сцепленную фразу один раз (по первой половинке)
  const refsOf = (p: Perek) => Object.values(pages).flat().filter((ref) => inPerek(p, ref) && !second.has(ref));
  const sel = perakim.find((p) => p.n === perek);
  const selPages = sel ? Object.keys(pages).filter((page) => pages[page].some((ref) => inPerek(sel, ref))).sort(order) : [];
  const click = (ref: string, pageRefs: string[], shift: boolean) => {
    const now = Date.now(), next = new Set(selected), group = withPartners([ref]);
    const flip = () => { if (next.has(ref)) group.forEach((item) => next.delete(item)); else group.forEach((item) => next.add(item)); };
    if (last.current?.ref === ref && now - last.current.at < 400) {
      // двойное нажатие: вернуть выделение, как было до первого нажатия, и открыть лист
      if (inPerek(sel!, ref)) flip();
      onSelect(next); last.current = null;
      window.open(sheetHref(tractate, pageOfRef(ref), ref), "_blank", "noopener");
      return;
    }
    last.current = { ref, at: now };
    // реплики соседних переков показаны приглушённо: выделяются в своём переке, здесь только лист по двойному нажатию
    if (!inPerek(sel!, ref)) return;
    const from = anchor.current && pageRefs.includes(anchor.current) ? pageRefs.indexOf(anchor.current) : -1;
    if (shift && from >= 0) { const to = pageRefs.indexOf(ref); for (const item of withPartners(pageRefs.slice(Math.min(from, to), Math.max(from, to) + 1))) next.add(item); }
    else flip();
    anchor.current = ref; onSelect(next);
  };
  const toggleState = (list: string[]) => { const refs = withPartners(list), next = new Set(selected); if (refs.every((ref) => next.has(ref))) refs.forEach((ref) => next.delete(ref)); else refs.forEach((ref) => next.add(ref)); onSelect(next); };
  /** Выделить все реплики одного состояния во всём переке (из строки перека). Из другого перека: переходим в него, прежнее выделение заменяется. */
  const toggleWhole = (p: Perek, list: string[]) => {
    const refs = withPartners(list);
    if (p.n !== perek) { onPerek(p.n); onSelect(new Set(refs)); return; }
    const next = new Set(selected);
    if (refs.every((ref) => next.has(ref))) refs.forEach((ref) => next.delete(ref)); else refs.forEach((ref) => next.add(ref));
    onSelect(next);
  };
  return <div className="robotMap">
    <div className="robotLegend">{STATES.map((item) => <span key={item.key}><i className={`rs rs-${item.key}`} />{item.label}</span>)}
      <span><i className="rs rs-n cur" />точка — скопированное вами задание</span>{CHECKS.map((item) => <span key={`c${item.key}`}><i className={`rs rs-d ck ck-${item.key}`} />{item.label}</span>)}<span><i className="rs rs-n sel" />рамка — выделено</span><span><i className="rs rs-n">{chain}</i>цепочка — одна фраза на двух листах (выделяется вместе)</span><span><i className="rs rs-a out" />бледный — реплика соседнего перека</span></div>
    <p className="robotHint">Одно нажатие — выделить (Shift — диапазон), двойное — открыть лист в отдельном окне. Действие над выделенным появится ниже.</p>
    {perakim.map((p) => {
      const refs = refsOf(p), count = (key: RefState) => refs.filter((ref) => states[ref] === key).length;
      const run = runs.find((item) => item.tractate === tractate && item.perek === p.n && (item.status === "active" || item.status === "stopping" || item.status === "queued"));
      const queuePlace = run?.status === "queued" ? runs.filter((item) => item.status === "queued").sort((a, b) => a.id - b.id).findIndex((item) => item.id === run.id) + 1 : 0;
      const work = refs.some((ref) => !states[ref] || states[ref] === "e" || states[ref] === "q");
      return <div key={p.n} className={`robotPerek${p.n === perek ? " sel" : ""}`} onClick={() => onPerek(p.n)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") onPerek(p.n); }}>
        <span>{onPick && work && !run && <input type="checkbox" className="robotPick" checked={picks?.has(p.n) ?? false} aria-label={`Выбрать перек ${p.n} для очереди`} title="Выбрать для очереди переков" onClick={(event) => event.stopPropagation()} onChange={() => onPick(p.n)} />}{p.n}. <bdi lang="he" dir="rtl">{p.he}</bdi> <small dir="ltr">{p.start}–{p.end}</small></span>
        <div className="robotBar">{STATES.filter((item) => item.key !== "n").map((item) => { const n = count(item.key as RefState); return n ? <div key={item.key} className={`rs-${item.key}`} title={`${item.label}: ${n}`} style={{ width: `${n / refs.length * 100}%` }} /> : null; })}</div>
        <span className="robotChips" onClick={(event) => event.stopPropagation()}>{(["d", "w", "q"] as const).map((key) => { const same = refs.filter((ref) => states[ref] === key); return same.length ? <span key={key} role="button" tabIndex={0} aria-pressed={p.n === perek && withPartners(same).every((ref) => selected.has(ref))} className={`rs rs-${key} robotChip${p.n === perek && withPartners(same).every((ref) => selected.has(ref)) ? " sel" : ""}`}
          title={`Выделить все «${stateLabel(key)}» во всём переке ${p.n}: ${same.length}`} aria-label={`Выделить все «${stateLabel(key)}» в переке ${p.n}`} onClick={() => toggleWhole(p, same)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggleWhole(p, same); } }}>✓</span> : null; })}{(["r", "y"] as const).map((key) => { const same = refs.filter((ref) => checks[ref]?.c === key); return same.length ? <span key={`k${key}`} role="button" tabIndex={0} className={`rs robotChip ck-chip ck-chip-${key}`}
          title={`Выделить все статьи «${checkLabel(key)}» во всём переке ${p.n}: ${same.length}`} aria-label={`Выделить все «${checkLabel(key)}» в переке ${p.n}`} onClick={() => toggleWhole(p, same)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggleWhole(p, same); } }}>{key === "r" ? "!" : "?"}</span> : null; })}</span>
        <span className="robotPerekCount"><span title="Опубликовано статей / всего статей в переке (составная фраза считается одной)">{count("a")} / {refs.length}</span>{run && <small title="Заданий обработано / всего в запуске (в одном задании до пяти статей)">{run.status === "queued" ? `в очереди №${queuePlace}` : `идёт ${run.okTasks + run.failedTasks}/${run.totalTasks} зад.`}</small>}</span>
        {run
          ? <button type="button" className="robotPlay run" disabled={run.status === "stopping"} title={run.status === "stopping" ? "Останавливается: дорабатывают отправленные задания" : run.status === "queued" ? "Снять перек с очереди" : "Остановить запуск перека"} onClick={(event) => { event.stopPropagation(); onStop?.(run.id); }}>{run.status === "stopping" ? "…" : "■"}</button>
          : work
            ? <button type="button" className="robotPlay" title="Подготовить задания и отправить перек на перевод (сервер)" onClick={(event) => { event.stopPropagation(); onRun?.(p); }}>▶</button>
            : <span className="robotPlay done" title="В этом переке работы больше нет">✓</span>}
      </div>;
    })}
    {sel && <div className="robotPages">{selPages.map((page) => {
      const all = pages[page], refs = all.filter((ref) => inPerek(sel, ref)), done = refs.filter((ref) => states[ref] === "a").length;
      return <div key={page} className={`robotTile${refs.some((ref) => highlight.includes(ref)) ? " cur" : ""}`}>
        <div className="robotTileHead">
          <a href={sheetHref(tractate, page)} target="_blank" rel="noopener" title={`Открыть лист ${page} в отдельном окне`}><b>{page}</b></a>
          <span className="robotChips">{(["d", "w", "q"] as const).map((key) => { const same = refs.filter((ref) => states[ref] === key); return same.length ? <span key={key} role="button" tabIndex={0} aria-pressed={same.every((ref) => selected.has(ref))} className={`rs rs-${key} robotChip${same.every((ref) => selected.has(ref)) ? " sel" : ""}`}
            title={`Выделить все «${stateLabel(key)}» на ${page}: ${same.length}`} aria-label={`Выделить все «${stateLabel(key)}» на ${page}`} onClick={() => toggleState(same)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggleState(same); } }}>✓</span> : null; })}</span>
          <small>{done}/{refs.length}</small>
        </div>
        <div className="robotSquares">{chunk(all, 10).map((row, r) => <div className="rsRow" key={r}>{chunk(row, 5).map((group, g) => <span className="rsGroup" key={g}>{group.map((ref) =>
          <span key={ref} role="button" tabIndex={0} aria-pressed={selected.has(ref)} className={`rs rs-${states[ref] ?? "n"}${checks[ref] && (states[ref] === "a" || states[ref] === "d") ? ` ck ck-${checks[ref].c}` : ""}${selected.has(ref) ? " sel" : ""}${highlight.includes(ref) ? " cur" : ""}${inPerek(sel, ref) ? "" : " out"}`}
            title={`${ref} · ${stateLabel(states[ref])}${checks[ref] && (states[ref] === "a" || states[ref] === "d") ? ` · ${checkLabel(checks[ref].c)}${checks[ref].n ? `: ${checks[ref].n}` : ""}` : ""}${inPerek(sel, ref) ? "" : " (соседний перек)"}${partners.has(ref) ? ` · сцеплена с ${partners.get(ref)!.filter((item) => item !== ref).join(", ")}` : ""}${notes[ref] ? ` — ${notes[ref]}` : ""}`} aria-label={`${ref}: ${stateLabel(states[ref])}`}
            onClick={(event) => click(ref, refs, event.shiftKey)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); click(ref, refs, event.shiftKey); } }}>{partners.has(ref) ? chain : null}</span>)}</span>)}</div>)}</div>
      </div>;
    })}</div>}
  </div>;
}
