"use client";

/** Связка листа и перевода: включена — выбор реплики вверху подстраивает перевод внизу и наоборот; выключена — ничего само не двигается. */
export default function LinkToggle({ on, onChange }: { on: boolean; onChange: (value: boolean) => void }) {
  const label = on ? "Связка включена: выбор реплики подстраивает лист и перевод друг под друга" : "Связка выключена: лист и перевод двигаются независимо";
  return (
    <button type="button" className={`linkToggle${on ? " on" : ""}`} aria-pressed={on} aria-label={label} title={label} onClick={() => onChange(!on)}>
      {on
        ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>
        : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9.5 14.5a4 4 0 0 0 5.2.4l3-3a4 4 0 0 0-5.7-5.7l-1 1" opacity=".55"/><path d="M14.5 9.5a4 4 0 0 0-5.2-.4l-3 3a4 4 0 0 0 5.7 5.7l1-1" opacity=".55"/><path d="M4 4l16 16"/></svg>}
    </button>
  );
}
