// Что под указкой: часть листа и подпись элемента. Чистые функции над DOM-элементом, без React.
import type { FeedbackPart } from "./feedbackModel.ts";

export type PickedAnchor = { part: FeedbackPart; kind: "text" | "pdf" | "ui"; label: string; ref: string };

const clean = (value: string | null | undefined, max: number) => (value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const REF = /^\d+[ab]:\d+$/;

/** Подпись элемента интерфейса: aria-label, title или короткий текст ближайшего управляющего элемента. */
export function labelOf(element: Element | null): string {
  const holder = element?.closest("button,a,select,label,summary,[role=button],[role=dialog],[aria-label],h1,h2,h3,h4,header,nav");
  if (!holder) return "";
  return clean(holder.getAttribute("aria-label") || holder.getAttribute("title") || holder.textContent, 80);
}

/** Часть листа по предкам элемента; ref берётся из ближайшего data-ref, иначе остаётся выбранная реплика. */
export function pickAnchor(element: Element | null, selectedRef: string): PickedAnchor {
  const near = element?.closest<HTMLElement>("[data-ref]")?.dataset.ref ?? "";
  const ref = REF.test(near) ? near : REF.test(selectedRef) ? selectedRef : "";
  if (!element) return { part: "other", kind: "ui", label: "", ref: "" };
  if (element.closest(".pdfStage")) return { part: "pdf", kind: "pdf", label: "Лист PDF", ref };
  if (element.closest(".rashiSourceCard")) return { part: "rashi", kind: "text", label: "Раши", ref };
  if (element.closest(".tosafotCard")) return { part: "tosafot", kind: "text", label: "Тосафот", ref };
  if (element.closest(".translationPart,.spanningTranslation")) return { part: "translation", kind: "text", label: "Перевод", ref };
  if (element.closest(".explanation")) return { part: "explanation", kind: "text", label: "Объяснение", ref };
  if (element.closest(".hebrew,.spanningOriginal,.phraseBox")) return { part: "gemara", kind: "text", label: "Оригинал", ref };
  if (element.closest(".studyPane")) return { part: "other", kind: "text", label: labelOf(element), ref };
  return { part: "ui", kind: "ui", label: labelOf(element), ref: "" };
}
