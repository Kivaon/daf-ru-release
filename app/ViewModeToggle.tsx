"use client";
import { type ViewSettings } from "./viewSettings";

const ICON = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, "aria-hidden": true } as const;

/** Два значка в полосе листа: «Лист» (перевод всего листа) и «Фраза» (статья выбранной фразы). Без надписей, смысл в подсказке. */
export default function ViewModeToggle({ view, onChange }: { view: ViewSettings; onChange: (view: ViewSettings) => void }) {
  const page = view.mode === "page";
  const pageHint = "Лист: перевод всего листа сплошным текстом; статья фразы открывается двойным щелчком";
  const replyHint = "Фраза: статья выбранной фразы";
  return <div className="viewModeToggle" role="radiogroup" aria-label="Режим показа">
    <button type="button" role="radio" aria-checked={page} className={page ? "on" : ""} aria-label={pageHint} title={pageHint} onClick={() => onChange({ ...view, mode: "page" })}>
      <svg {...ICON}><rect x="3" y="2.5" width="16" height="5" rx="1.8" /><rect x="3" y="9.5" width="16" height="5" rx="1.8" /><rect x="3" y="16.5" width="16" height="5" rx="1.8" /></svg>
    </button>
    <button type="button" role="radio" aria-checked={!page} className={!page ? "on" : ""} aria-label={replyHint} title={replyHint} onClick={() => onChange({ ...view, mode: "reply" })}>
      <svg {...ICON}><rect x="2" y="2.5" width="16" height="5" rx="1.8" /><rect x="6" y="9.5" width="16" height="5" rx="1.8" fill="currentColor" /><rect x="2" y="16.5" width="16" height="5" rx="1.8" /></svg>
    </button>
  </div>;
}
