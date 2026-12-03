// Снимок места для отзыва: вырезка вокруг точки или выделения. PDF-лист режется прямо из его canvas (точно и быстро),
// остальное рисует html2canvas, который подгружается только при первом снимке. Любая неудача даёт "" — отзыв уйдёт без снимка.
import { FEEDBACK_MAX_SHOT } from "./feedbackModel";

type Box = { left: number; top: number; width: number; height: number };
const MAX_WIDTH = 900, TIMEOUT_MS = 7000;

const clampBox = (box: Box): Box => {
  const left = Math.max(0, Math.min(box.left, window.innerWidth - 40)), top = Math.max(0, Math.min(box.top, window.innerHeight - 40));
  return { left, top, width: Math.max(40, Math.min(box.width, window.innerWidth - left)), height: Math.max(40, Math.min(box.height, window.innerHeight - top)) };
};

/** Область снимка: выделение с полями или окно вокруг точки. */
export function shotRegion(point: { x: number; y: number }, selection: Box | null): Box {
  if (selection && selection.width > 0 && selection.height > 0) {
    const pad = 24, width = Math.min(Math.max(selection.width + pad * 2, 260), 760), height = Math.min(Math.max(selection.height + pad * 2, 120), 420);
    return clampBox({ left: selection.left - pad, top: selection.top - pad, width, height });
  }
  return clampBox({ left: point.x - 320, top: point.y - 140, width: 640, height: 280 });
}

function mark(context: CanvasRenderingContext2D, scale: number, region: Box, point: { x: number; y: number }, selection: Box | null) {
  context.lineWidth = Math.max(2, 2.5 * scale); context.strokeStyle = "#d4432c"; context.fillStyle = "rgba(212,67,44,.12)";
  if (selection && selection.width > 0) {
    const x = (selection.left - region.left) * scale, y = (selection.top - region.top) * scale, w = selection.width * scale, h = selection.height * scale;
    context.fillRect(x, y, w, h); context.strokeRect(x, y, w, h);
  } else {
    context.beginPath(); context.arc((point.x - region.left) * scale, (point.y - region.top) * scale, 14 * scale, 0, Math.PI * 2); context.fill(); context.stroke();
  }
}

/** JPEG в data-URL не больше FEEDBACK_MAX_SHOT знаков: сначала снижается качество, потом размер. */
function encode(source: HTMLCanvasElement): string {
  let canvas = source;
  for (const scale of [1, 0.8, 0.65, 0.5]) {
    if (scale !== 1) { const next = document.createElement("canvas"); next.width = Math.round(source.width * scale); next.height = Math.round(source.height * scale); next.getContext("2d")!.drawImage(source, 0, 0, next.width, next.height); canvas = next; }
    for (const quality of [0.72, 0.58]) { const url = canvas.toDataURL("image/jpeg", quality); if (url.length <= FEEDBACK_MAX_SHOT) return url; }
  }
  return "";
}

async function fromPdf(canvas: HTMLCanvasElement, region: Box, point: { x: number; y: number }, selection: Box | null) {
  const shown = canvas.getBoundingClientRect();
  const left = Math.max(region.left, shown.left), top = Math.max(region.top, shown.top), right = Math.min(region.left + region.width, shown.right), bottom = Math.min(region.top + region.height, shown.bottom);
  if (right - left < 20 || bottom - top < 20) return "";
  const k = canvas.width / shown.width, out = document.createElement("canvas"), scale = Math.min(1, MAX_WIDTH / ((right - left) * k)) * k;
  out.width = Math.round((right - left) * scale); out.height = Math.round((bottom - top) * scale);
  const context = out.getContext("2d")!;
  context.fillStyle = "#fff"; context.fillRect(0, 0, out.width, out.height);
  context.drawImage(canvas, (left - shown.left) * k, (top - shown.top) * k, (right - left) * k, (bottom - top) * k, 0, 0, out.width, out.height);
  mark(context, scale, { left, top, width: right - left, height: bottom - top }, point, selection);
  return encode(out);
}

async function fromPage(region: Box, point: { x: number; y: number }, selection: Box | null) {
  const { default: html2canvas } = await import("html2canvas");
  const shot = await html2canvas(document.documentElement, {
    x: region.left + window.scrollX, y: region.top + window.scrollY, width: region.width, height: region.height,
    windowWidth: window.innerWidth, windowHeight: window.innerHeight, scale: Math.min(1.5, MAX_WIDTH / region.width), backgroundColor: "#ffffff", logging: false, useCORS: true,
    ignoreElements: (element) => Boolean(element.closest?.("[data-feedback-ui]")),
  });
  // html2canvas оставляет на контексте масштаб: сбрасываем, иначе метка уедет
  const context = shot.getContext("2d")!;
  context.setTransform(1, 0, 0, 1, 0, 0);
  mark(context, shot.width / region.width, region, point, selection);
  return encode(shot);
}

export async function captureShot(target: Element | null, point: { x: number; y: number }, selection: Box | null): Promise<string> {
  try {
    const region = shotRegion(point, selection), pdf = target?.closest(".pdfStage")?.querySelector("canvas") ?? null;
    const work = pdf ? fromPdf(pdf, region, point, selection) : fromPage(region, point, selection);
    return await Promise.race([work, new Promise<string>((resolve) => window.setTimeout(() => resolve(""), TIMEOUT_MS))]);
  } catch { return ""; }
}
