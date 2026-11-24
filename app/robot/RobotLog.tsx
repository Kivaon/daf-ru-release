"use client";
import { useEffect, useRef, useState } from "react";

export type LogEntry = { id: number; at: string; level: "info" | "ok" | "error"; runId: number | null; tractate: string | null; perek: number | null; message: string };
const time = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** Журнал хода перевода: чтение. Свернуть, только ошибки, очистить экран (в базе остаётся), скопировать, не прыгать при чтении. */
export default function RobotLog({ rows, labelOf }: { rows: LogEntry[]; labelOf: (name: string) => string }) {
  const [open, setOpen] = useState(true);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [clearedUpTo, setClearedUpTo] = useState(0);
  const [stick, setStick] = useState(true);
  const body = useRef<HTMLDivElement>(null);
  const shown = rows.filter((row) => row.id > clearedUpTo && (!onlyErrors || row.level === "error"));
  useEffect(() => { if (stick && body.current) body.current.scrollTop = body.current.scrollHeight; }, [shown.length, stick, open]);
  const where = (row: LogEntry) => row.tractate ? `${labelOf(row.tractate)}${row.perek ? `, перек ${row.perek}` : ""}: ` : "";
  const copy = () => { const text = shown.map((row) => `${time(row.at)} ${where(row)}${row.message}`).join("\n"); void navigator.clipboard.writeText(text).catch(() => undefined); };
  return <section className="robotLog">
    <div className="robotLogHead">
      <b>Лог</b>
      <button onClick={() => setOpen(!open)}>{open ? "Свернуть" : `Развернуть (${shown.length})`}</button>
      <label><input type="checkbox" checked={onlyErrors} onChange={(event) => setOnlyErrors(event.target.checked)} /> только ошибки</label>
      <button onClick={() => setClearedUpTo(rows.at(-1)?.id ?? 0)}>Очистить экран</button>
      <button onClick={copy}>Скопировать</button>
      {!stick && <button onClick={() => setStick(true)}>К последнему ↓</button>}
    </div>
    {open && <div className="robotLogBody" ref={body} onScroll={(event) => { const el = event.currentTarget; setStick(el.scrollHeight - el.scrollTop - el.clientHeight < 24); }}>
      {shown.length === 0 ? <span className="t">Пока пусто. Запустите перек кнопкой ▶ у перека.</span> : shown.map((row) => <div key={row.id} className={row.level}><span className="t">{time(row.at)}</span> {where(row)}{row.message}</div>)}
    </div>}
  </section>;
}
