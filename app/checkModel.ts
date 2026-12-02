// Проверка качества перевода вторым ИИ: задание, разбор ответа, замечания.
// Замечания хранятся отдельно от статьи; проверяющий текст статьи не меняет.
import type { SavedRow, Unit } from "./batchModel.ts";

export type CheckField = "translation" | "explanation" | "rashi" | "tosafot";
export type IssueState = "open" | "accepted" | "rejected" | "manual";
export type CheckIssue = {
  id: number; field: CheckField; ref: string; quoteOriginal: string; quoteTranslation: string;
  problem: string; suggestion: string; severity: "critical" | "minor"; state: IssueState;
};
export type Severity = "none" | "minor" | "critical";

/** Принятое написание имён и названий книг (церковная форма → торанический вариант). Вставляется в задание проверяющему. */
export const NAME_RULES: [string, string][] = [
  ["Бытие", "Берешит"], ["Исход (книга)", "Шмот"], ["Левит (книга)", "Ваикра"], ["Числа (книга)", "Бемидбар"], ["Второзаконие", "Дварим"],
  ["Пятикнижие", "Хумаш"], ["Библия, Ветхий Завет", "Танах"], ["Притчи (книга)", "Мишлей"], ["Песнь песней", "Шир а-Ширим"],
  ["Исаия, Исайя", "Йешаягу"], ["Иеремия", "Йермиягу"], ["Иезекииль", "Йехезкель"], ["Моисей", "Моше"], ["Даниил", "Даниэль"],
  ["Самуил", "Шмуэль"], ["Осия", "Ошея"], ["Иисус Навин", "Йегошуа бен Нун"], ["Иосиф", "Йосеф"], ["Сион", "Цион"], ["Сифре", "Сифри"],
  ["Вениамин", "Биньямин"], ["Малахия", "Малахи"], ["Ной", "Ноах"], ["Иоиль", "Йоэль"], ["Ездра", "Эзра"], ["Аввакум", "Хавакук"],
  ["Софония", "Цфания"], ["Фараон", "Паро"], ["Захария", "Зехария"], ["Иерусалим", "Йерушалаим"], ["Авраам", "Авраѓам"],
];
const nameRules = () => NAME_RULES.map(([from, to]) => `${from} → ${to}`).join("; ");

const FIELDS: CheckField[] = ["translation", "explanation", "rashi", "tosafot"];
export const MAX_ISSUES = 8;
const clip = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

type Comment = { ref?: string; translation?: string; explanation?: string };
const comments = (raw: string): Comment[] => { try { const value = JSON.parse(raw || "[]"); return Array.isArray(value) ? value : []; } catch { return []; } };

/** Текст задания: оригинал (Гемара, Раши, Тосафот) и наша статья; ответ — только JSON с замечаниями. */
export function buildCheckPrompt(unit: Unit, rows: SavedRow[]): string {
  const first = rows[0];
  const original = unit.parts.map((part) => [
    `[${part.ref}] Гемара: ${part.original}`,
    ...part.rashi.map((item) => `[${item.ref}] Раши: ${item.original}`),
    ...part.tosafot.map((item) => `[${item.ref}] Тосафот: ${item.original}`),
  ].join("\n")).join("\n\n");
  const rashi = rows.flatMap((row) => comments(row.rashi_json)), tosafot = rows.flatMap((row) => comments(row.tosafot_json));
  const side = (title: string, list: Comment[]) => list.length ? `${title}:\n${list.map((item) => `[${item.ref ?? ""}] перевод: ${item.translation ?? ""}\nобъяснение: ${item.explanation ?? ""}`).join("\n")}\n` : "";
  return `Ты — строгий проверяющий русских переводов Талмуда. Ниже оригинал и статья, которую подготовил другой переводчик. Найди ошибки по существу.

Что проверять:
1. Верность перевода: каждая фраза и термин переданы по значению оригинала (не по созвучию и не по похожему, но иному понятию).
2. Полнота объяснения: названы вопрос или трудность, откуда она возникает, и ход ответа; без этого ответы повисают в воздухе.
3. Ничего не выдумано и не пропущено; странности текста не пересказаны механически без пометки.
4. Раши и Тосафот переданы верно и привязаны к своим словам.
5. Артикль иврита передаётся как «а-», а не «ха-»: «а-Шем», «а-Кадош», «а-Гадоль». Каждое «ха-» (и «Ха-») в тексте — замечание «minor»: в suggestion дай то же слово с «а-». Исключение — названия трактатов («Рош ха-Шана»).
6. Имена и названия книг даны в принятом торанском написании, не в церковном. Соответствия: ${nameRules()}. Любая церковная форма (в любом падеже) — замечание «minor»: в suggestion то же слово в принятой форме. Совпадения по звучанию с другим смыслом (динар, ивритское слово «илья» — плач) не считай.
Остальной стиль и мелкие предпочтения замечаниями не считай.

Тяжесть: «critical» — искажён смысл, термин или вывод, пропущен ключевой шаг рассуждения; «minor» — неточность, не меняющая смысла.

Ответь только JSON без пояснений, не больше ${MAX_ISSUES} самых важных замечаний:
{"verdict":"ok"|"issues","issues":[{"field":"translation|explanation|rashi|tosafot","ref":"ref комментария или реплики","quote_original":"фраза оригинала","quote_translation":"точная цитата из нашего текста","problem":"в чём ошибка","suggestion":"как исправить (готовая формулировка)","severity":"critical|minor"}]}
Если ошибок нет: {"verdict":"ok","issues":[]}

=== ОРИГИНАЛ ===
${original}

=== СТАТЬЯ ===
Заголовок: ${first?.title ?? ""}
Перевод: ${first?.translation ?? ""}
Объяснение: ${first?.explanation ?? ""}
${side("Раши", rashi)}${side("Тосафот", tosafot)}`;
}

/** Ответ проверяющего → замечания. Некорректный ответ — ошибка, а не «замечаний нет». */
export function readCheckResponse(value: unknown): { ok: true; issues: CheckIssue[] } | { ok: false; error: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, error: "ответ не объект JSON" };
  const body = value as { verdict?: unknown; issues?: unknown };
  if (!Array.isArray(body.issues)) return { ok: false, error: "нет списка issues" };
  if (body.verdict !== "ok" && body.verdict !== "issues") return { ok: false, error: "verdict должен быть ok или issues" };
  const issues: CheckIssue[] = [];
  for (const raw of body.issues.slice(0, MAX_ISSUES)) {
    if (!raw || typeof raw !== "object") return { ok: false, error: "замечание не объект" };
    const item = raw as Record<string, unknown>, problem = clip(item.problem, 800);
    if (!problem) return { ok: false, error: "у замечания нет описания (problem)" };
    issues.push({
      id: issues.length + 1,
      field: FIELDS.includes(item.field as CheckField) ? item.field as CheckField : "translation",
      ref: clip(item.ref, 80), quoteOriginal: clip(item.quote_original, 600), quoteTranslation: clip(item.quote_translation, 600),
      problem, suggestion: clip(item.suggestion, 800), severity: item.severity === "critical" ? "critical" : "minor", state: "open",
    });
  }
  if (body.verdict === "issues" && !issues.length) return { ok: false, error: "verdict=issues без замечаний" };
  return { ok: true, issues };
}

/** Тяжесть по открытым замечаниям: закрытые (принятые, отклонённые, исправленные вручную) не считаются. */
export function severityOf(issues: CheckIssue[]): Severity {
  const open = issues.filter((issue) => issue.state === "open");
  return open.some((issue) => issue.severity === "critical") ? "critical" : open.length ? "minor" : "none";
}

/** Код клетки карты: k — упаковано, g — обработка, r — критические, y — замечания, c — чисто, f — проверка не удалась. */
export type CheckCode = "k" | "g" | "r" | "y" | "c" | "f";
export const checkCode = (status: string, severity: Severity): CheckCode =>
  status === "queued" ? "k" : status === "processing" ? "g" : status === "failed" ? "f" : severity === "critical" ? "r" : severity === "minor" ? "y" : "c";
