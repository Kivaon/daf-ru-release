// Знак сайта: раскрытая книга. Один источник для шапки (BrandPages в HomeClient.tsx) и для значков (scripts/brand-icons.ts).
// Золотой контур и торцы листов, тёмно-зелёный текст Гемары в обрамлении золотых комментариев.
// Левый и правый лист разные: слева широкая колонка Гемары и узкие поля, справа узкая колонка и внизу две колонки комментариев.
export const INK = "#1b3f39", GOLD = "#a97f2b", EDGE = "#d9a85a", PAPER = "#f9f3de", GREEN = "#153d35";
export const VIEW_BOX = { x: 140, y: 160, width: 1720, height: 1330 };

export const LEFT_PAGE = "M295 205C560 160 860 175 1000 272V1310C860 1225 600 1200 295 1255Z";
export const RIGHT_PAGE = "M1705 205C1440 160 1140 175 1000 272V1310C1140 1225 1400 1200 1705 1255Z";
export const SPINE_CAP = "M870 1325C920 1420 1080 1420 1130 1325Z";
/** Торцы листов позади: смещение (наружу, вниз) и заливка. */
export const STACK = [{ k: 2, fill: "#f1dfae" }, { k: 1, fill: "#f6ebc6" }] as const;
export const STACK_STEP = { x: 65, y: 55 };

export type Bar = [x1: number, x2: number, y: number, color: string];
const Y = (n: number) => 363 + 69 * n;
const three = (n: number, a: [number, number], c: [number, number], r: [number, number]): Bar[] => [[a[0], a[1], Y(n), GOLD], [c[0], c[1], Y(n), INK], [r[0], r[1], Y(n), GOLD]];

export const BARS: Bar[] = [
  // левый лист
  [381, 710, Y(0), GOLD], [752, 928, Y(0), GOLD], [381, 710, Y(1), GOLD], [752, 928, Y(1), GOLD],
  ...[2, 3, 4, 5, 6, 7, 8].flatMap((n) => three(n, [381, 476], [503, 767], [790, 928])),
  ...three(9, [381, 476], [503, 712], [790, 928]),
  [381, 752, Y(10), GOLD], [793, 928, Y(10), GOLD], [381, 752, Y(11), GOLD], [793, 866, Y(11), GOLD],
  // правый лист
  [1073, 1620, Y(0), GOLD],
  [1073, 1330, Y(1), GOLD], [1371, 1620, Y(1), GOLD],
  ...[2, 3, 4, 5, 6, 7].flatMap((n) => three(n, [1073, 1213], [1240, 1450], [1477, 1620])),
  ...three(8, [1073, 1213], [1240, 1410], [1477, 1620]),
  [1073, 1330, Y(9), GOLD], [1371, 1620, Y(9), GOLD], [1073, 1330, Y(10), GOLD], [1371, 1560, Y(10), GOLD],
  [1073, 1445, Y(11), GOLD], [1484, 1557, Y(11), GOLD],
];

/** Знак как строка SVG (для значков и проверок); в шапке то же самое рисует компонент. */
export function brandMarkSvgBody(): string {
  const stack = STACK.map(({ k, fill }) =>
    `<g fill="${fill}" stroke="${EDGE}" stroke-width="22" stroke-linejoin="round"><path transform="translate(${-STACK_STEP.x * k} ${STACK_STEP.y * k})" d="${LEFT_PAGE}"/><path transform="translate(${STACK_STEP.x * k} ${STACK_STEP.y * k})" d="${RIGHT_PAGE}"/></g>`).join("");
  const bars = BARS.map(([x1, x2, y, color]) => `<rect x="${x1}" y="${y - 19}" width="${x2 - x1}" height="38" rx="19" fill="${color}"/>`).join("");
  return `${stack}<path d="${SPINE_CAP}" fill="#f3e0ad" stroke="${EDGE}" stroke-width="22" stroke-linejoin="round"/><path d="${LEFT_PAGE}" fill="${PAPER}" stroke="${EDGE}" stroke-width="26" stroke-linejoin="round"/><path d="${RIGHT_PAGE}" fill="${PAPER}" stroke="${EDGE}" stroke-width="26" stroke-linejoin="round"/>${bars}`;
}
