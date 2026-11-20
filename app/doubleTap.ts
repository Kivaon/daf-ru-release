// На сенсорных экранах словарь открывается только быстрым двойным тапом по слову: одиночное касание
// слишком часто случайно (прокрутка, выбор реплики, выделение текста).
export const DOUBLE_TAP_MS = 350;
export const DOUBLE_TAP_PX = 30;

export type TapPoint = { t: number; x: number; y: number };

export function isDoubleTap(previous: TapPoint | null, now: TapPoint, ms = DOUBLE_TAP_MS, px = DOUBLE_TAP_PX) {
  return !!previous && now.t >= previous.t && now.t - previous.t <= ms && Math.hypot(now.x - previous.x, now.y - previous.y) <= px;
}

/** Запоминает последнее касание; `register` возвращает true на втором быстром касании рядом с первым и сбрасывает счёт (третье — снова первое). */
export function createTapTracker() {
  let last: TapPoint | null = null;
  return {
    register(now: TapPoint) {
      const hit = isDoubleTap(last, now);
      last = hit ? null : now;
      return hit;
    },
  };
}

/** Основной указатель — палец (телефон, планшет). На мыши и тачпаде поведение прежнее: одиночный клик. */
export function coarsePointer() {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
}
