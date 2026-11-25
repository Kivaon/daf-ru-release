/**
 * «Предложить перевод» для словарной статьи: админ нажимает кнопку в редакторе, модель по слову и контекстам из текста
 * заполняет поля статьи. Ничего не сохраняется само: результат только подставляется в редактор.
 * Провайдер выбирается секретами Worker: ANTHROPIC_API_KEY (модель из LEXICON_SUGGEST_MODEL, по умолчанию claude-sonnet-5-5)
 * или OPENAI_API_KEY (модель ROBOT_OPENAI_MODEL). Ключи вводит только владелец через wrangler secret put.
 */
import { letters } from "./vocalized.ts";

export type SuggestInput = { word: string; contexts: string[]; existing?: Record<string, unknown> };
export type Suggestion = { lemma: string; pos: string; lang?: string; root?: string; forms: string[]; ru: string[]; note?: string };
type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

const HEBREW_LETTERS = /^[א-ת"׳'״֑-ׇ -]+$/;

export function suggestPrompt(input: SuggestInput): string {
  const contexts = input.contexts.slice(0, 5).map((text, index) => `${index + 1}. ${text}`).join("\n");
  return [
    "Ты составляешь словарную статью для русскоязычного читателя Талмуда (Вавилонского). Слово встречается в тексте листа без огласовок.",
    `Слово: ${input.word}`,
    contexts ? `Контексты из текста (слово стоит внутри фразы):\n${contexts}` : "Контекстов нет: опирайся только на слово.",
    input.existing ? `Сейчас в словаре о нём написано: ${JSON.stringify(input.existing)}. Проверь, верно ли это, и предложи исправленный вариант.` : "",
    "Ответь только одним JSON-объектом без пояснений и без обрамления кодом, с полями:",
    '{"lemma": основа слова без огласовок (для слова с приставкой или суффиксом — само это написание), "pos": часть речи по-русски («сущ.», «глагол», «прич.», «прил.», «предлог + сущ.», «имя» и т.д.), "lang": "иврит" или "арам." или "оба" (у имён собственных поле не нужно), "root": корень через дефис («א־מ־ר»), если есть, "forms": [написания без огласовок, которые ведут к этой статье, обязательно включая само слово], "ru": [главное значение первым, затем остальные], "note": одно короткое примечание с примером из контекста в «ёлочках»}',
    "Правила: значение должно подходить ко всем данным контекстам; если смысл зависит от контекста, перечисли значения. Если не уверен, так и скажи в note словом «неуверенно» и объясни, в чём сомнение. Пиши по-русски без латиницы; прямых двойных кавычек в русском тексте не используй, только «ёлочки»; вложенных «ёлочек» не делай.",
  ].filter(Boolean).join("\n\n");
}

/** Из ответа модели достаёт JSON-объект и проверяет его по тем же правилам, что и статьи словаря. */
export function parseSuggestion(raw: string, word: string): Suggestion {
  const start = raw.indexOf("{"), end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Модель не вернула статью");
  let data: Record<string, unknown>;
  try { data = JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>; } catch { throw new Error("Ответ модели не разобрался как JSON"); }
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  // прямые кавычки в русском тексте не допускаются: между ивритскими буквами это знак сокращения («ר"ש»), иначе просто убираем
  const russian = (value: string) => value.replace(/"/g, (_match, offset: number, whole: string) => (/[א-ת]/.test(whole[offset - 1] ?? "") && /[א-ת]/.test(whole[offset + 1] ?? "") ? "״" : "")).replace(/\s+/g, " ").trim();
  const lemma = text(data.lemma) || word;
  const forms = [...new Set([...(Array.isArray(data.forms) ? data.forms.map(text) : []), word].filter((form) => form && HEBREW_LETTERS.test(form)))];
  const ru = (Array.isArray(data.ru) ? data.ru.map((item) => russian(text(item))) : []).filter(Boolean);
  if (!HEBREW_LETTERS.test(lemma)) throw new Error("В основе слова недопустимые символы");
  if (!ru.length) throw new Error("В ответе нет перевода");
  if (!forms.some((form) => letters(form) === letters(word))) forms.push(word);
  const lang = text(data.lang);
  const suggestion: Suggestion = { lemma, pos: text(data.pos), forms, ru };
  if (["иврит", "арам.", "оба"].includes(lang)) suggestion.lang = lang;
  if (text(data.root)) suggestion.root = text(data.root);
  const note = russian(text(data.note));
  if (note) suggestion.note = note;
  return suggestion;
}

async function failure(response: Response, key: string, who: string): Promise<never> {
  let detail = "";
  try { const body = (await response.json()) as { error?: { message?: string } | string }; detail = typeof body.error === "string" ? body.error : body.error?.message ?? ""; } catch { /* тело не JSON */ }
  throw new Error(`${who} ${response.status}${detail ? `: ${detail.split(key).join("***").slice(0, 300)}` : ""}`);
}

export async function suggestEntry(env: Record<string, unknown>, input: SuggestInput, doFetch: Fetcher = (url, init) => fetch(url, init)): Promise<Suggestion> {
  const prompt = suggestPrompt(input);
  const anthropicKey = String(env.ANTHROPIC_API_KEY ?? ""), openaiKey = String(env.OPENAI_API_KEY ?? "");
  let text = "";
  if (anthropicKey) {
    const model = String(env.LEXICON_SUGGEST_MODEL ?? "") || "claude-sonnet-5-5";
    const response = await doFetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": anthropicKey, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify({ model, max_tokens: 1500, messages: [{ role: "user", content: prompt }] }) });
    if (!response.ok) await failure(response, anthropicKey, "Anthropic");
    const body = (await response.json()) as { content?: { type?: string; text?: string }[] };
    text = (body.content ?? []).filter((part) => part.type === "text").map((part) => part.text ?? "").join("");
  } else if (openaiKey) {
    const model = String(env.ROBOT_OPENAI_MODEL ?? "");
    if (!model) throw new Error("Не задана модель ROBOT_OPENAI_MODEL");
    const response = await doFetch("https://api.openai.com/v1/chat/completions", { method: "POST", headers: { authorization: `Bearer ${openaiKey}`, "content-type": "application/json" }, body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }] }) });
    if (!response.ok) await failure(response, openaiKey, "OpenAI");
    const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    text = body.choices?.[0]?.message?.content ?? "";
  } else throw new Error("Не задан ключ модели: секрет ANTHROPIC_API_KEY или OPENAI_API_KEY");
  return parseSuggestion(text, input.word);
}
