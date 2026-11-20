/**
 * Настройки словаря на компьютере (мышь, тачпад): чем открывается карточка слова. Хранятся в браузере читателя,
 * как настройки вида. На телефоне и планшете словарь всегда по быстрому двойному тапу, этой настройки там нет.
 * Alt/Option + клик по слову открывает карточку всегда, при любом выборе.
 */
export type DictOpen =
  /** Одиночный клик: карточка через 250 мс, если не пришёл второй клик и нет выделения. */
  | "click"
  /** Двойной клик по слову: карточка сразу, родное выделение слова остаётся. */
  | "double"
  /** Клик двумя пальцами по тачпаду (на Mac и Windows это «правый клик») и правая кнопка: карточка вместо меню браузера на слове. */
  | "twoFinger";
export type DictSettings = { open: DictOpen };

export const DICT_KEY = "daf-ru-dict-v1";
export const DICT_OPTIONS: readonly { value: DictOpen; label: string }[] = [
  { value: "twoFinger", label: "Клик двумя пальцами" },
  { value: "click", label: "Клик" },
  { value: "double", label: "Двойной клик" },
];
export const DEFAULT_DICT: DictSettings = { open: "twoFinger" };

export function normalizeDict(raw: unknown): DictSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...DEFAULT_DICT };
  const open = (raw as Record<string, unknown>).open;
  return DICT_OPTIONS.some((option) => option.value === open) ? { open: open as DictOpen } : { ...DEFAULT_DICT };
}

type ReadableStorage = Pick<Storage, "getItem"> | null | undefined;
type WritableStorage = Pick<Storage, "setItem"> | null | undefined;

export function loadDict(storage: ReadableStorage): DictSettings {
  try { return normalizeDict(JSON.parse(storage?.getItem(DICT_KEY) ?? "null")); } catch { return { ...DEFAULT_DICT }; }
}

export function saveDict(storage: WritableStorage, settings: DictSettings): void {
  try { storage?.setItem(DICT_KEY, JSON.stringify(normalizeDict(settings))); } catch { /* приватный режим или полное хранилище: настройки просто не запомнятся */ }
}
