// Мышь: одиночный клик открывает словарь не сразу, а через OPEN_DELAY_MS — если за это время пришёл второй клик
// (двойной клик выделяет слово), карточка не открывается. Так «гуляние» кликами и выделением по тексту не мигает словарём.
export const OPEN_DELAY_MS = 250;

type Timer = ReturnType<typeof setTimeout>;

export function createOpenGate(delay = OPEN_DELAY_MS, schedule: (fn: () => void, ms: number) => Timer = setTimeout, clear: (timer: Timer) => void = clearTimeout) {
  let timer: Timer | null = null;
  return {
    /**
     * Клик по слову. Второй клик, пока первый ждёт, отменяет открытие. `blocked` — в момент клика и в момент
     * срабатывания таймера (например, есть выделенный фрагмент: карточку не открываем).
     */
    click(open: () => void, blocked?: () => boolean) {
      if (timer !== null) { clear(timer); timer = null; return; }
      if (blocked?.()) return;
      timer = schedule(() => { timer = null; if (blocked?.()) return; open(); }, delay);
    },
    cancel() { if (timer !== null) { clear(timer); timer = null; } },
    get pending() { return timer !== null; },
  };
}
