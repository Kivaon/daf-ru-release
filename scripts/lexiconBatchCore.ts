// Чистые части пакетной подготовки словаря: разбор пакета слов, запрос к модели, проверка ответа. Без сети и без ключа.

export type PackWord = { form: string; also: string[]; count: number; examples: { at: string; text: string }[] };
export type BatchEntry = { id: string; lemma: string; pos: string; lang: string; root: string; forms: string[]; ru: string[]; note: string; doubt: string };

const HEBREW = /^[א-ת]+$/;
export const letters = (value: string) => value.replace(/[^א-ת]/g, "");

/** Пакет по масехте ({words}) или глобальный пакет основ ({stems}) приводится к одному виду. */
export function readPack(raw: unknown): { name: string; words: PackWord[] } {
  const pack = raw as { tractate?: string; words?: { form: string; count: number; examples?: { at: string; text: string }[] }[]; stems?: { stem: string; count: number; forms?: { form: string }[]; examples?: { at: string; text: string }[] }[]; from?: number; to?: number };
  if (Array.isArray(pack.words)) return { name: pack.tractate ?? "pack", words: pack.words.map((word) => ({ form: word.form, also: [], count: word.count, examples: word.examples ?? [] })) };
  if (Array.isArray(pack.stems)) return { name: `stems-${pack.from}-${pack.to}`, words: pack.stems.map((stem) => ({ form: stem.stem, also: (stem.forms ?? []).map((form) => form.form).filter((form) => form !== stem.stem).slice(0, 6), count: stem.count, examples: stem.examples ?? [] })) };
  throw new Error("Неизвестный формат пакета: ждём поле words или stems");
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += size) out.push(items.slice(index, index + size));
  return out;
}

export const ENTRY_SCHEMA = {
  type: "object",
  properties: {
    entries: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" }, lemma: { type: "string" }, pos: { type: "string" }, lang: { type: "string", enum: ["иврит", "арам.", "оба", ""] }, root: { type: "string" },
          forms: { type: "array", items: { type: "string" } }, ru: { type: "array", items: { type: "string" } },
          note: { type: "string" }, doubt: { type: "string" },
        },
        required: ["id", "lemma", "pos", "lang", "root", "forms", "ru", "note", "doubt"],
        additionalProperties: false,
      },
    },
  },
  required: ["entries"],
  additionalProperties: false,
} as const;

export function systemPrompt(samples: Record<string, unknown>[]): string {
  return `Ты составляешь черновики словарных статей для русскоязычного приложения, в котором читают Вавилонский Талмуд (иврит и арамейский, текст без огласовок). Статьи проверит человек, но пиши так, чтобы проверка была короткой.

Правила:
1. На каждое слово из запроса — одна статья об основе (лемме), без приставок. Слова одной основы из запроса объединяй в одну статью. В forms перечисли написания из запроса и обычные родственные формы, без огласовок.
2. lemma — только ивритские буквы, без огласовок и знаков. pos — часть речи по-русски («сущ.», «глагол», «прил.», «предлог», «союз», «числительное», «имя», «наречие»); язык не пиши в pos. lang — язык слова: «иврит», «арам.» (арамейский: Вавилонский Талмуд) или «оба» (слово одинаково в обоих языках); для имён собственных lang оставь пустой строкой. root — корень с дефисами между буквами («ע־ב־ד») или пустая строка.
3. ru — список значений: первое — главное, остальные — другие значения и омографы (разные слова, пишущиеся одинаково; для таких слов дай каждое значение отдельной строкой). Приставки и суффиксы поясняй в скобках («его сын (בן + его)»). Не выдумывай значения: если не уверен, дай осторожный перевод и отметь это в doubt.
4. note — одна короткая цитата из примеров запроса: ивритский фрагмент и перевод в русских кавычках-ёлочках: «…» — «…». Не придумывай цитат, которых нет в запросе. Если подходящего примера нет, оставь пустую строку.
5. Не используй прямые двойные кавычки внутри текста (для сокращений пиши ״); русские кавычки только «ёлочки». Не копируй толкования Штейнзальца и других комментаторов: формулируй своими словами.
6. doubt — что человеку проверить (омографы, неясный контекст, редкое значение); если сомнений нет — пустая строка.
7. id — короткий уникальный латинский слаг без пробелов.

Образцы готовых статей (формат и стиль; поле doubt в них опущено):
${JSON.stringify(samples, null, 1)}`;
}

export function userPrompt(name: string, words: PackWord[]): string {
  const lines = words.map((word) => {
    const examples = word.examples.slice(0, 2).map((example) => `   · [${example.at}] ${example.text.slice(0, 220)}`).join("\n");
    return `- ${word.form}${word.also.length ? ` (также: ${word.also.join(", ")})` : ""} — встреч: ${word.count}\n${examples}`;
  });
  return `Источник слов: ${name}. Составь статьи для слов ниже (одна статья на основу).\n\n${lines.join("\n")}`;
}

/** Проверка ответа модели: возвращает годные статьи и причины отказа. */
export function validateEntries(raw: unknown, taken: { ids: Set<string>; lemmas: Set<string> }): { ok: BatchEntry[]; rejected: { id: string; reason: string }[] } {
  const ok: BatchEntry[] = [], rejected: { id: string; reason: string }[] = [];
  const list = raw && typeof raw === "object" && Array.isArray((raw as { entries?: unknown }).entries) ? (raw as { entries: unknown[] }).entries : null;
  if (!list) return { ok, rejected: [{ id: "?", reason: "в ответе нет списка entries" }] };
  for (const item of list) {
    const entry = item as Partial<BatchEntry>;
    const id = typeof entry.id === "string" ? entry.id : "?";
    const fail = (reason: string) => rejected.push({ id, reason });
    if (typeof entry.id !== "string" || !/^[a-z][a-z0-9-]{1,40}$/.test(entry.id)) { fail("id не латинский слаг"); continue; }
    if (typeof entry.lemma !== "string" || !HEBREW.test(entry.lemma)) { fail("лемма не из ивритских букв"); continue; }
    if (!Array.isArray(entry.forms) || !entry.forms.length || !entry.forms.every((form) => typeof form === "string" && HEBREW.test(letters(form)))) { fail("формы пусты или не ивритские"); continue; }
    if (!Array.isArray(entry.ru) || !entry.ru.length || !entry.ru.every((text) => typeof text === "string" && text.trim())) { fail("нет перевода"); continue; }
    if (entry.ru.some((text) => /["]/.test(text)) || (entry.note ?? "").includes('"')) { fail("прямые кавычки в тексте"); continue; }
    if (taken.lemmas.has(entry.lemma)) { fail("такая лемма уже есть в словаре"); continue; }
    let finalId = entry.id;
    for (let n = 2; taken.ids.has(finalId); n++) finalId = `${entry.id}-${n}`;
    taken.ids.add(finalId);
    taken.lemmas.add(entry.lemma);
    ok.push({ id: finalId, lemma: entry.lemma, pos: String(entry.pos ?? ""), lang: ["иврит", "арам.", "оба"].includes(String(entry.lang)) ? String(entry.lang) : "", root: String(entry.root ?? ""), forms: [...new Set(entry.forms.map(letters))], ru: entry.ru.map((text) => text.trim()), note: String(entry.note ?? "").trim(), doubt: String(entry.doubt ?? "").trim() });
  }
  return { ok, rejected };
}

/** Цена по списку (за 1 млн токенов), с учётом скидки Batch: ×0,5. */
export const PRICES: Record<string, { input: number; output: number }> = {
  "claude-sonnet-5-5": { input: 2, output: 10 }, "claude-opus-5-5": { input: 4, output: 20 }, "claude-haiku-5-5": { input: 0.1, output: 0.5 },
};
export const batchCost = (model: string, input: number, output: number): number | null => {
  const price = PRICES[model];
  return price ? +((input * price.input + output * price.output) / 1e6 * 0.5).toFixed(3) : null;
};
