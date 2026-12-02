// Отзыв с указкой: разбор и проверка запроса. Чистые функции без cloudflare:workers (тестируются в node).
import { TRACTATES } from "./talmudCatalog.ts";

export const FEEDBACK_PARTS = ["gemara", "translation", "explanation", "rashi", "tosafot", "pdf", "ui", "other"] as const;
export type FeedbackPart = (typeof FEEDBACK_PARTS)[number];
export const FEEDBACK_MAX_TEXT = 2000;
export const FEEDBACK_MAX_QUOTE = 300;
export const FEEDBACK_PER_DAY = 5;
/** Снимок места: JPEG в data-URL; больше этого размера отбрасывается, отзыв уходит без снимка. */
export const FEEDBACK_MAX_SHOT = 250_000;

export type FeedbackTarget = { kind: "text" | "pdf" | "ui"; label: string; commentRef: string; x: number | null; y: number | null; page: string; role: string; container: string; path: string; vx: number | null; vy: number | null };
export type FeedbackContext = { url: string; width: number | null; height: number | null; device: string; theme: string; mode: string; agent: string };
export type FeedbackInput = { shot: string; text: string; tractate: string; ref: string; part: FeedbackPart; quote: string; target: FeedbackTarget; context: FeedbackContext };

export class FeedbackError extends Error { status: number; constructor(message: string, status = 400) { super(message); this.status = status; } }

const REF = /^\d+[ab]:\d+$/;
const clip = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");
const unit = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? Math.min(1, Math.max(0, Math.round(value * 10000) / 10000)) : null);
const size = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? Math.min(20000, Math.max(0, Math.round(value))) : null);

export function parseFeedback(raw: unknown): FeedbackInput {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new FeedbackError("Некорректный запрос");
  const input = raw as Record<string, unknown>;
  // текст отзыва сохраняет переносы строк, остальные поля — одной строкой
  const text = typeof input.text === "string" ? input.text.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, FEEDBACK_MAX_TEXT) : "";
  if (!text) throw new FeedbackError("Напишите текст отзыва");
  const tractate = clip(input.tractate, 60), ref = clip(input.ref, 20);
  if (tractate && !TRACTATES.some((item) => item.sefaria === tractate)) throw new FeedbackError("Неизвестный трактат");
  if (ref && (!tractate || !REF.test(ref))) throw new FeedbackError("Некорректная реплика");
  const part = FEEDBACK_PARTS.find((item) => item === input.part) ?? "other";
  const target = input.target && typeof input.target === "object" ? (input.target as Record<string, unknown>) : {};
  const context = input.context && typeof input.context === "object" ? (input.context as Record<string, unknown>) : {};
  const commentRef = clip(target.commentRef, 120);
  const shot = typeof input.shot === "string" && input.shot.length <= FEEDBACK_MAX_SHOT && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(input.shot) ? input.shot : "";
  return {
    shot, text, tractate, ref, part, quote: clip(input.quote, FEEDBACK_MAX_QUOTE),
    target: { kind: target.kind === "pdf" || target.kind === "ui" ? target.kind : "text", label: clip(target.label, 200), commentRef: /^[\w .:'-]*$/.test(commentRef) ? commentRef : "", x: unit(target.x), y: unit(target.y), page: clip(target.page, 10), role: clip(target.role, 40), container: clip(target.container, 80), path: clip(target.path, 200), vx: unit(target.vx), vy: unit(target.vy) },
    context: { url: clip(context.url, 500), width: size(context.width), height: size(context.height), device: context.device === "phone" ? "phone" : "desktop", theme: clip(context.theme, 20), mode: clip(context.mode, 30), agent: clip(context.agent, 200) },
  };
}

const PART_RU: Record<FeedbackPart, string> = { gemara: "Гемара", translation: "перевод", explanation: "объяснение", rashi: "Раши", tosafot: "Тосафот", pdf: "PDF листа", ui: "интерфейс", other: "другое" };
const tractateRu = (key: string) => TRACTATES.find((item) => item.sefaria === key)?.ru || key;

/** Ссылка на место отзыва: открывается на нужном листе и реплике. */
export function feedbackLink(origin: string, tractate: string, ref: string) {
  const url = new URL("/", new URL(origin).origin);
  if (tractate) { url.searchParams.set("tractate", tractate); if (ref) { url.searchParams.set("daf", ref.split(":")[0]); url.searchParams.set("ref", ref); } }
  return url.href;
}

export type FeedbackRow = { hasShot?: boolean; id: string; email: string; name: string; tractate: string; ref: string; part: FeedbackPart; quote: string; target: FeedbackTarget; context: FeedbackContext; text: string };

export const feedbackPlace = (row: Pick<FeedbackRow, "tractate" | "ref" | "part" | "target">) => {
  const where = row.tractate ? `${tractateRu(row.tractate)}${row.ref ? ` ${row.ref}` : ""}` : "";
  const part = PART_RU[row.part], t = row.target;
  // для элемента интерфейса: «кнопка «55а» в «Соседние страницы»», а не одна подпись
  const label = t.label.toLowerCase() === part.toLowerCase() ? "" : t.role && t.label ? `${t.role} «${t.label}»${t.container ? ` в «${t.container}»` : ""}` : t.label;
  return [where, part, label].filter(Boolean).join(" · ") || "без привязки к месту";
};

/** Письмо админу: что, где, от кого и в каком окне. */
export function feedbackAdminMessage(row: FeedbackRow, origin: string) {
  const c = row.context, t = row.target;
  const lines = [
    `Отзыв от ${row.name || row.email} <${row.email}>`, "", row.text, "",
    `Место: ${feedbackPlace(row)}`,
    ...(row.quote ? [`Цитата: «${row.quote}»`] : []),
    ...(t.commentRef ? [`Комментарий: ${t.commentRef}`] : []),
    ...(t.role || t.path ? [`Элемент: ${[t.role, t.label && `«${t.label}»`].filter(Boolean).join(" ")}${t.container ? `, в блоке «${t.container}»` : ""}`] : []),
    ...(t.path ? [`Путь в разметке: ${t.path}`] : []),
    ...(typeof t.vx === "number" && typeof t.vy === "number" ? [`Положение в окне: ${t.vy < 0.33 ? "вверху" : t.vy > 0.66 ? "внизу" : "посередине"} ${t.vx < 0.33 ? "слева" : t.vx > 0.66 ? "справа" : "по центру"} (x ${Math.round(t.vx * 100)}%, y ${Math.round(t.vy * 100)}%)`] : []),
    ...(typeof t.x === "number" && typeof t.y === "number" ? [`Точка на листе${t.page ? ` ${t.page}` : ""}: x ${Math.round(t.x * 100)}%, y ${Math.round(t.y * 100)}%`] : []),
    ...(row.hasShot ? ["Снимок места: во вложении"] : []),
    `Ссылка: ${feedbackLink(origin, row.tractate, row.ref)}`,
    `Окно: ${c.width ?? "?"}×${c.height ?? "?"}, ${c.device === "phone" ? "телефон" : "компьютер"}${c.theme ? `, тема ${c.theme}` : ""}${c.mode ? `, режим ${c.mode}` : ""}`,
    ...(c.url ? [`Адрес страницы: ${c.url}`] : []), ...(c.agent ? [`Браузер: ${c.agent}`] : []), "",
  ];
  return { subject: `DAF-RU: отзыв — ${feedbackPlace(row)}`.slice(0, 200), body: lines.join("\n") };
}

/** Письмо автору: его собственный текст и благодарность. */
export function feedbackUserMessage(row: FeedbackRow, origin: string) {
  const clean = row.name.trim(), greeting = clean && !clean.includes("@") ? `Здравствуйте, ${clean}!` : "Здравствуйте!";
  return {
    subject: "DAF-RU — мы получили Ваш отзыв",
    body: `${greeting}\n\nМы получили Ваш отзыв.\n\nМесто: ${feedbackPlace(row)}\n${row.quote ? `Цитата: «${row.quote}»\n` : ""}Ссылка: ${feedbackLink(origin, row.tractate, row.ref)}\n\n${row.text}\n\nСпасибо за Ваш отзыв и помощь в развитии проекта!\n\nКоманда DAF-RU\n`,
  };
}
