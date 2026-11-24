/**
 * Значки сайта из знака «раскрытая книга» (app/brandMark.ts): favicon.svg, favicon-32.png, favicon.ico, apple-touch-icon.png.
 *
 *   node --experimental-strip-types scripts/brand-icons.ts
 *
 * Пишет в public/. Повторный запуск перезаписывает эти четыре файла.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { GREEN, VIEW_BOX, brandMarkSvgBody } from "../app/brandMark.ts";

// sharp в проекте без типов: описываем нужное
const sharp = (await import("sharp")).default as unknown as (input: Buffer, options?: object) => { resize(width: number, height: number): { png(): { toBuffer(): Promise<Buffer> } } };
const publicDir = new URL("../public", import.meta.url).pathname;
const { x, y, width, height } = VIEW_BOX;

/** Квадрат size×size: зелёный фон (скруглённый или сплошной) и знак по центру с полями. */
function square(size: number, rounded: boolean): string {
  const pad = size * 0.1, box = size - pad * 2, scale = Math.min(box / width, box / height);
  const w = width * scale, h = height * scale, left = (size - w) / 2, top = (size - h) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" ${rounded ? `rx="${size * 0.2}"` : ""} fill="${GREEN}"/><svg x="${left}" y="${top}" width="${w}" height="${h}" viewBox="${x} ${y} ${width} ${height}">${brandMarkSvgBody()}</svg></svg>`;
}

const png = (svg: string, size: number) => sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png().toBuffer();

writeFileSync(join(publicDir, "favicon.svg"), square(512, true));
const small = await png(square(256, true), 32);
writeFileSync(join(publicDir, "favicon-32.png"), small);
writeFileSync(join(publicDir, "apple-touch-icon.png"), await png(square(512, false), 180));

// .ico с одним PNG внутри (32×32): понимают все браузеры, запрашивающие /favicon.ico
const header = Buffer.alloc(22);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4);
header[6] = 32; header[7] = 32; header.writeUInt16LE(1, 10); header.writeUInt16LE(32, 12);
header.writeUInt32LE(small.length, 14); header.writeUInt32LE(22, 18);
writeFileSync(join(publicDir, "favicon.ico"), Buffer.concat([header, small]));
console.log("favicon.svg, favicon-32.png, favicon.ico, apple-touch-icon.png → public/");
