// Провайдер перевода пакетами (batch). Сейчас — имитация: отвечает заготовкой нужной формы, ничего не сохраняет в статьи.
// Настоящие провайдеры (OpenAI Batch, Anthropic Message Batches) подключаются тем же интерфейсом.
import { taskArticles } from "./robotModel.ts";

export type BatchRequest = { id: string; prompt: string };
export type BatchStatus = { state: "processing" | "completed" | "failed"; done: number; total: number; error?: string };
export type BatchResult = { id: string; text?: string; error?: string; inputTokens?: number; outputTokens?: number };
export interface BatchProvider {
  name: string;
  label: string;
  /** Имитация: ответы проверяются, но не сохраняются, а задания возвращаются в ручную очередь. */
  dryRun: boolean;
  /** system — постоянная часть запроса (редакционный стандарт): одинакова во всех запросах пакета, поэтому может кэшироваться провайдером. */
  submit(requests: BatchRequest[], system?: string): Promise<string>;
  status(batchId: string, info: { submittedAt: string; total: number; now: Date }): Promise<BatchStatus>;
  results(batchId: string, requests: BatchRequest[]): Promise<BatchResult[]>;
  /** Бесплатная проверка подключения (ключ и модель); бросает ошибку с понятным текстом. */
  check?(): Promise<string>;
}

const fill = (value: unknown): unknown => typeof value === "string" ? (value === "" ? "[имитация]" : value) : Array.isArray(value) ? value.map(fill) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, key === "ref" ? item : fill(item)])) : value;

/** Ответ-заготовка по тексту задания; каждое четвёртое задание получает неполный ответ, чтобы были видны ошибки и повторы. */
export function mockAnswer(prompt: string, number: number): string {
  const articles = taskArticles(prompt) ?? [];
  const answers: Record<string, unknown>[] = articles.map((article) => ({ ref: article.ref, ...(fill(article.template) as Record<string, unknown>) }));
  if (number % 4 === 0 && answers.length) delete answers[0].explanation;
  return JSON.stringify(answers);
}

export function mockProvider(options: { delayMs?: number } = {}): BatchProvider {
  const delay = options.delayMs ?? 60_000;
  return {
    name: "mock", label: "имитация (ответы проверяются, но не сохраняются)", dryRun: true,
    async check() { return "Сейчас включена имитация: проверять нечего. Настоящий провайдер включается секретом ROBOT_PROVIDER."; },
    async submit() { return `mock-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`; },
    async status(_id, info) {
      const elapsed = info.now.getTime() - new Date(info.submittedAt).getTime();
      if (elapsed >= delay) return { state: "completed", done: info.total, total: info.total };
      return { state: "processing", done: Math.floor(info.total * Math.max(0, elapsed) / delay), total: info.total };
    },
    async results(_id, requests) {
      return requests.map((request) => {
        const text = mockAnswer(request.prompt, Number(request.id.replace(/\D/g, "")) || 0);
        return { id: request.id, text, inputTokens: Math.ceil(request.prompt.length / 3), outputTokens: Math.ceil(text.length / 3) };
      });
    },
  };
}

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
const OPENAI = "https://api.openai.com/v1";

/** Пакеты OpenAI Batch API: файл запросов → пакет (окно 24 ч, дешевле обычного) → опрос → файл результатов. Ключ и модель — из секретов. */
export function openaiProvider(env: Record<string, unknown>, doFetch: Fetcher = (url, init) => fetch(url, init)): BatchProvider {
  const key = String(env.OPENAI_API_KEY ?? ""), model = String(env.ROBOT_OPENAI_MODEL ?? "");
  const headers = { authorization: `Bearer ${key}` };
  const api = async (path: string, init: RequestInit = {}): Promise<Response> => {
    const response = await doFetch(`${OPENAI}${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string> | undefined) } });
    if (!response.ok) {
      let detail = "";
      try { detail = ((await response.json()) as { error?: { message?: string } }).error?.message ?? ""; } catch { /* тело не JSON */ }
      throw new Error(`OpenAI ${response.status}${detail ? `: ${detail.replace(key, "***").slice(0, 300)}` : ""}`);
    }
    return response;
  };
  const batchInfo = async (id: string) => (await (await api(`/batches/${encodeURIComponent(id)}`)).json()) as { status: string; output_file_id?: string | null; error_file_id?: string | null; request_counts?: { total?: number; completed?: number; failed?: number }; errors?: { data?: { message?: string }[] } };
  return {
    name: "openai", label: `OpenAI Batch (${model || "модель не задана"})`, dryRun: false,
    async check() {
      if (!key || !model) throw new Error("не заданы секреты OPENAI_API_KEY и ROBOT_OPENAI_MODEL");
      await api(`/models/${encodeURIComponent(model)}`);
      return `Ключ работает, модель «${model}» доступна.`;
    },
    async submit(requests, system) {
      if (!key || !model) throw new Error("не заданы секреты OPENAI_API_KEY и ROBOT_OPENAI_MODEL");
      const jsonl = requests.map((request) => JSON.stringify({ custom_id: request.id, method: "POST", url: "/v1/chat/completions", body: { model, messages: [...(system ? [{ role: "system", content: system }] : []), { role: "user", content: request.prompt }] } })).join("\n");
      const form = new FormData();
      form.append("purpose", "batch");
      form.append("file", new Blob([jsonl], { type: "application/jsonl" }), "batch.jsonl");
      const file = (await (await api("/files", { method: "POST", body: form })).json()) as { id: string };
      const batch = (await (await api("/batches", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ input_file_id: file.id, endpoint: "/v1/chat/completions", completion_window: "24h" }) })).json()) as { id: string };
      return batch.id;
    },
    async status(id) {
      const info = await batchInfo(id), counts = info.request_counts ?? {}, total = counts.total ?? 0, done = (counts.completed ?? 0) + (counts.failed ?? 0);
      if (info.status === "completed" || ((info.status === "expired" || info.status === "cancelled") && info.output_file_id)) return { state: "completed", done: total, total };
      if (info.status === "failed" || info.status === "expired" || info.status === "cancelled") return { state: "failed", done, total, error: info.errors?.data?.[0]?.message ?? `пакет ${info.status}` };
      return { state: "processing", done, total };
    },
    async results(id, requests) {
      const info = await batchInfo(id), out = new Map<string, BatchResult>();
      const read = async (fileId: string | null | undefined) => {
        if (!fileId) return;
        for (const line of (await (await api(`/files/${encodeURIComponent(fileId)}/content`)).text()).split("\n").filter((item) => item.trim())) {
          try {
            const row = JSON.parse(line) as { custom_id: string; response?: { status_code?: number; body?: { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number }; error?: { message?: string } } }; error?: { message?: string } };
            const body = row.response?.body, text = body?.choices?.[0]?.message?.content;
            if (row.response?.status_code === 200 && text) out.set(row.custom_id, { id: row.custom_id, text, inputTokens: body?.usage?.prompt_tokens, outputTokens: body?.usage?.completion_tokens });
            else out.set(row.custom_id, { id: row.custom_id, error: row.error?.message ?? body?.error?.message ?? `код ${row.response?.status_code ?? "?"}` });
          } catch { /* строка не разобрана */ }
        }
      };
      await read(info.output_file_id); await read(info.error_file_id);
      return requests.map((request) => out.get(request.id) ?? { id: request.id, error: "провайдер не вернул ответ" });
    },
  };
}

const ANTHROPIC = "https://api.anthropic.com";

/** Пакеты Anthropic Message Batches API: запросы → пакет → опрос → результаты. Ключ и модель — из секретов; ROBOT_MAX_TOKENS — потолок ответа (по умолчанию 8192). */
export function anthropicProvider(env: Record<string, unknown>, doFetch: Fetcher = (url, init) => fetch(url, init)): BatchProvider {
  const key = String(env.ANTHROPIC_API_KEY ?? ""), model = String(env.ROBOT_ANTHROPIC_MODEL ?? "");
  const maxTokens = Number(env.ROBOT_MAX_TOKENS) > 0 ? Number(env.ROBOT_MAX_TOKENS) : 8192;
  const base = { "x-api-key": key, "anthropic-version": "2023-06-01" };
  const api = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const response = await doFetch(url, { ...init, headers: { ...base, ...(init.headers as Record<string, string> | undefined) } });
    if (!response.ok) {
      let detail = "";
      try { detail = ((await response.json()) as { error?: { message?: string } }).error?.message ?? ""; } catch { /* тело не JSON */ }
      throw new Error(`Anthropic ${response.status}${detail ? `: ${detail.replace(key, "***").slice(0, 300)}` : ""}`);
    }
    return response;
  };
  type Info = { processing_status: string; results_url?: string | null; request_counts?: { processing?: number; succeeded?: number; errored?: number; canceled?: number; expired?: number } };
  const info = async (id: string) => (await (await api(`${ANTHROPIC}/v1/messages/batches/${encodeURIComponent(id)}`)).json()) as Info;
  const total = (counts: NonNullable<Info["request_counts"]>) => (counts.processing ?? 0) + (counts.succeeded ?? 0) + (counts.errored ?? 0) + (counts.canceled ?? 0) + (counts.expired ?? 0);
  return {
    name: "anthropic", label: `Anthropic Batch (${model || "модель не задана"})`, dryRun: false,
    async check() {
      if (!key || !model) throw new Error("не заданы секреты ANTHROPIC_API_KEY и ROBOT_ANTHROPIC_MODEL");
      await api(`${ANTHROPIC}/v1/models/${encodeURIComponent(model)}`);
      return `Ключ работает, модель «${model}» доступна.`;
    },
    async submit(requests, system) {
      if (!key || !model) throw new Error("не заданы секреты ANTHROPIC_API_KEY и ROBOT_ANTHROPIC_MODEL");
      const body = { requests: requests.map((request) => ({ custom_id: request.id, params: { model, max_tokens: maxTokens, ...(system ? { system } : {}), messages: [{ role: "user", content: request.prompt }] } })) };
      const batch = (await (await api(`${ANTHROPIC}/v1/messages/batches`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json()) as { id: string };
      return batch.id;
    },
    async status(id) {
      const data = await info(id), counts = data.request_counts ?? {}, all = total(counts), done = all - (counts.processing ?? 0);
      if (data.processing_status === "ended") return { state: "completed", done: all, total: all };
      return { state: "processing", done, total: all };
    },
    async results(id, requests) {
      const data = await info(id), out = new Map<string, BatchResult>();
      if (data.results_url) {
        for (const line of (await (await api(data.results_url)).text()).split("\n").filter((item) => item.trim())) {
          try {
            const row = JSON.parse(line) as { custom_id: string; result?: { type?: string; message?: { content?: { type?: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number } }; error?: { error?: { message?: string }; message?: string } } };
            const result = row.result, text = (result?.message?.content ?? []).filter((part) => part.type === "text").map((part) => part.text ?? "").join("");
            if (result?.type === "succeeded" && text) out.set(row.custom_id, { id: row.custom_id, text, inputTokens: result.message?.usage?.input_tokens, outputTokens: result.message?.usage?.output_tokens });
            else out.set(row.custom_id, { id: row.custom_id, error: result?.error?.error?.message ?? result?.error?.message ?? `результат: ${result?.type ?? "нет"}` });
          } catch { /* строка не разобрана */ }
        }
      }
      return requests.map((request) => out.get(request.id) ?? { id: request.id, error: "провайдер не вернул ответ" });
    },
  };
}

/** Провайдер без настройки: любая отправка сообщает, чего не хватает (запуск остановится, а не уйдёт «в никуда»). */
const unconfigured = (reason: string): BatchProvider => ({ name: "unconfigured", label: `не настроен: ${reason}`, dryRun: false, async check() { throw new Error(reason); }, async submit() { throw new Error(reason); }, async status() { return { state: "failed", done: 0, total: 0, error: reason }; }, async results() { return []; } });

/** Провайдер по ROBOT_PROVIDER: «openai» (OPENAI_API_KEY, ROBOT_OPENAI_MODEL) или «anthropic» (ANTHROPIC_API_KEY, ROBOT_ANTHROPIC_MODEL), иначе имитация; ROBOT_MOCK_DELAY_MS — задержка имитации. */
export function providerFor(env: Record<string, unknown>, doFetch?: Fetcher): BatchProvider {
  if (env.ROBOT_PROVIDER === "openai") {
    if (!env.OPENAI_API_KEY) return unconfigured("не задан секрет OPENAI_API_KEY");
    if (!env.ROBOT_OPENAI_MODEL) return unconfigured("не задан секрет ROBOT_OPENAI_MODEL");
    return openaiProvider(env, doFetch);
  }
  if (env.ROBOT_PROVIDER === "anthropic") {
    if (!env.ANTHROPIC_API_KEY) return unconfigured("не задан секрет ANTHROPIC_API_KEY");
    if (!env.ROBOT_ANTHROPIC_MODEL) return unconfigured("не задан секрет ROBOT_ANTHROPIC_MODEL");
    return anthropicProvider(env, doFetch);
  }
  const delay = Number(env.ROBOT_MOCK_DELAY_MS);
  return mockProvider(Number.isFinite(delay) && delay >= 0 && env.ROBOT_MOCK_DELAY_MS !== undefined ? { delayMs: delay } : {});
}
