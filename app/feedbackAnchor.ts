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

export type ElementInfo = { role: string; name: string; container: string; path: string };
const ROLE_BY_TAG: Record<string, string> = { button: "кнопка", a: "ссылка", select: "список выбора", input: "поле ввода", textarea: "поле ввода", summary: "раскрывающийся блок", h1: "заголовок", h2: "заголовок", h3: "заголовок", h4: "заголовок", label: "подпись", canvas: "изображение листа", img: "изображение" };
const classes = (element: Element) => [...element.classList].filter((name) => /^[A-Za-z][A-Za-z0-9_-]{1,30}$/.test(name) && !/\d{3,}/.test(name)).slice(0, 2).map((name) => `.${name}`).join("");
const brief = (element: Element) => `${element.tagName.toLowerCase()}${classes(element)}`;

/** Что за элемент: вид (кнопка, ссылка…), подпись, блок, в котором он стоит, и короткий путь в разметке. */
export function describeElement(element: Element | null): ElementInfo {
  if (!element) return { role: "", name: "", container: "", path: "" };
  const holder = element.closest("button,a,select,input,textarea,summary,[role=button],h1,h2,h3,h4,label") ?? element;
  const tag = holder.tagName.toLowerCase(), explicit = holder.getAttribute("role");
  const role = explicit === "button" ? "кнопка" : ROLE_BY_TAG[tag] ?? "элемент";
  const selected = tag === "select" ? (holder as unknown as HTMLSelectElement).selectedOptions?.[0]?.textContent : "";
  const name = clean(holder.getAttribute("aria-label") || holder.getAttribute("title") || selected || holder.textContent, 80);
  let container = "";
  for (let node = holder.parentElement; node && !container; node = node.parentElement) {
    const label = node.getAttribute("aria-label");
    if (label) container = clean(label, 80);
    else if (/^(nav|header|aside|section|article|dialog|main)$/i.test(node.tagName)) container = classes(node) ? brief(node) : node.tagName.toLowerCase();
  }
  const chain: string[] = [];
  for (let node: Element | null = holder; node && chain.length < 4 && node.tagName !== "BODY"; node = node.parentElement) chain.unshift(brief(node));
  return { role, name, container, path: chain.join(" > ").slice(0, 200) };
}
