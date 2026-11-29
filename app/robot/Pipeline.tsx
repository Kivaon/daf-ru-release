"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import RobotMap, { STATES, sheetHref, stateLabel, type CheckState, type RefState, type RunInfo } from "./RobotMap";
import RobotLog, { type LogEntry } from "./RobotLog";
import { inPerek } from "../robotPlan";

type Perek = { n: number; he: string; en: string; start: string; end: string };
type Copied = { id: number; perek: number; page: string; refs: string[]; text: string };
type AnswerData = { results: Outcome[]; saved: number; closed: number; shrunk: number };
type Outcome = { ref: string; ok: boolean; error?: string };

async function call<T>(body: unknown): Promise<T> {
  const response = await fetch("/api/robot", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "Не удалось выполнить запрос");
  return data;
}
const refPage = (ref: string) => ref.split(":")[0];
const pageKey = (page: string) => Number(page.slice(0, -1)) * 2 + (page.endsWith("b") ? 1 : 0);

/** Робот: карта, общее «Задание» (из очереди перека или вручную по стороне), общий «Ответ». Одобрение черновиков — на листе или кнопкой стороны. */
const WAVE = 10; // заданий в одной волне запуска перека
const PACK_KEY = "daf-ru-robot-pack", ARTICLE_OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10, 12], CHAR_OPTIONS = [3000, 6000, 9000, 12000, 20000];
export default function Pipeline({ tractate, onTractate, labels = {}, initialPerek }: { tractate: string; onTractate: (name: string) => void; labels?: Record<string, string>; initialPerek?: number }) {
  const [perakim, setPerakim] = useState<Perek[]>([]);
  const [runs, setRuns] = useState<RunInfo[]>([]);
  const [queuePaused, setQueuePaused] = useState(false);
  const [picks, setPicks] = useState<Set<number>>(new Set());
  const [provider, setProvider] = useState<{ name: string; label: string; dryRun: boolean } | null>(null);
  const [logRows, setLogRows] = useState<LogEntry[]>([]);
  const [ask, setAsk] = useState<{ text: string; yes: () => void } | null>(null); // подтверждение прямо на странице (системные окна Safari могут быть заблокированы)
  const [runLimit, setRunLimit] = useState(0); // 0 — весь перек; N — пробный запуск: первые N заданий
  const [kick, setKick] = useState(0); // толчок: опросить сервер сейчас
  const logSince = useRef(0), wasActive = useRef(false);
  const [pages, setPages] = useState<Record<string, string[]>>({});
  const [states, setStates] = useState<Record<string, RefState>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [checks, setChecks] = useState<CheckState>({});
  const [checksReady, setChecksReady] = useState(false);
  const [perek, setPerek] = useState(1);
  // размер задания запоминается в браузере: по умолчанию 5 статей и 9000 букв источников (так переводилось без ошибок)
  const [maxArticles, setMaxArticles] = useState(5);
  const [maxChars, setMaxChars] = useState(9000);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PACK_KEY) || "null") as { maxArticles?: number; maxChars?: number } | null;
      if (saved && ARTICLE_OPTIONS.includes(saved.maxArticles ?? 0)) setMaxArticles(saved.maxArticles!);
      if (saved && CHAR_OPTIONS.includes(saved.maxChars ?? 0)) setMaxChars(saved.maxChars!);
    } catch { /* хранилище недоступно — остаются значения по умолчанию */ }
  }, []);
  const savePack = (next: { maxArticles: number; maxChars: number }) => { try { localStorage.setItem(PACK_KEY, JSON.stringify(next)); } catch { /* не страшно */ } };
  const [queueTask, setQueueTask] = useState<Copied | null>(null); // очередное ждущее задание перека (показывается сразу)
  const [upcoming, setUpcoming] = useState<Copied | null>(null); // задание после очередного: подгружено заранее, чтобы положить в буфер в момент вставки ответа
  const [custom, setCustom] = useState<Copied | null>(null); // задание, собранное по выделению или вручную
  const [manualPage, setManualPage] = useState("");
  const [manualFrom, setManualFrom] = useState("");
  const [manualCount, setManualCount] = useState(3);
  const [manual, setManual] = useState("");
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [linksByPerek, setLinksByPerek] = useState<Record<number, string[][]>>({});
  const [linksNote, setLinksNote] = useState("");
  const card = useRef<HTMLDivElement>(null);
  const pendingPerek = useRef<number | null>(initialPerek ?? null); // перек, на который перейти после смены трактата
  const [jump, setJump] = useState<"loading" | "none" | { tractate: string; label: string; perek: Perek }>("none");
  const shown = custom ?? queueTask;

  const reload = useCallback(async () => {
    try {
      const data = await call<{ perakim: Perek[]; pages: Record<string, string[]>; states: Record<string, RefState>; notes: Record<string, string>; checks?: CheckState }>({ action: "queue", tractate });
      setPerakim(data.perakim); setPages(data.pages); setStates(data.states); setNotes(data.notes); setChecks(data.checks ?? {}); setChecksReady(data.checks !== undefined);
      const wanted = pendingPerek.current; pendingPerek.current = null;
      setPerek((n) => wanted && data.perakim.some((p) => p.n === wanted) ? wanted : data.perakim.some((p) => p.n === n) ? n : data.perakim[0]?.n ?? 1);
      setManualPage((page) => page in data.pages ? page : Object.keys(data.pages).sort((a, b) => pageKey(a) - pageKey(b))[0] ?? "");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Ошибка"); }
  }, [tractate]);
  useEffect(() => { setCustom(null); setQueueTask(null); setOutcomes([]); setSelected(new Set()); void reload(); }, [reload]);
  useEffect(() => { setCustom(null); }, [perek]);
  // ход работы сервера: запуски и журнал; пока что-то идёт — каждые 5 с, иначе реже (заодно это «тик» движка при открытом экране)
  const polls = useRef(0);
  useEffect(() => {
    let stopped = false, timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const data = await call<{ provider: { name: string; label: string; dryRun: boolean }; runs: RunInfo[]; queue?: { paused: boolean }; log: LogEntry[] }>({ action: "monitor", tractate, sinceLogId: logSince.current });
        if (stopped) return;
        setProvider(data.provider); setRuns(data.runs); setQueuePaused(Boolean(data.queue?.paused));
        if (data.log.length) { logSince.current = data.log[data.log.length - 1].id; setLogRows((prev) => [...prev, ...data.log].slice(-500)); }
        const active = data.runs.some((item) => item.status === "active" || item.status === "stopping" || item.status === "queued");
        polls.current++;
        if (data.log.length || active !== wasActive.current || (active && polls.current % 6 === 0)) void reload(); // карта обновляется по событиям журнала и изредка, а не при каждом опросе: каждое обновление читает сотни строк базы
        wasActive.current = active;
        timer = setTimeout(() => void poll(), active ? 10000 : 60000);
      } catch { if (!stopped) timer = setTimeout(() => void poll(), 60000); }
    };
    void poll();
    return () => { stopped = true; clearTimeout(timer); };
  }, [tractate, reload, kick]);
  // следующее за очередным: загружается заранее (текст уже на странице, когда нажмут ⌘V)
  useEffect(() => {
    if (!queueTask) { setUpcoming(null); return; }
    let cancelled = false;
    void call<{ task: Copied | null }>({ action: "next", tractate, perek, after: queueTask.refs[0] }).then((data) => { if (!cancelled) setUpcoming(data.task && data.task.id !== queueTask.id ? data.task : null); }, () => { if (!cancelled) setUpcoming(null); });
    return () => { cancelled = true; };
  }, [queueTask?.id, tractate, perek]);
  // очередное задание перека показывается сразу и обновляется после каждого изменения очереди
  useEffect(() => {
    let cancelled = false;
    void call<{ task: Copied | null }>({ action: "next", tractate, perek }).then((data) => { if (!cancelled) setQueueTask(data.task); }, () => { if (!cancelled) setQueueTask(null); });
    return () => { cancelled = true; };
  }, [tractate, perek, states]);
  // сцепленные фразы выбранного перека (фраза на двух листах): подгружаются отдельно и не задерживают карту
  useEffect(() => { setLinksByPerek({}); }, [tractate]);
  useEffect(() => { let live = true; if (!(perek in linksByPerek)) call<{ links: string[][]; problem?: string }>({ action: "links", tractate, perek }).then((data) => { if (!live) return; setLinksByPerek((all) => ({ ...all, [perek]: data.links })); setLinksNote(data.problem ? `Сцепки показаны не полностью: ${data.problem}` : ""); }).catch((error) => { if (live) setLinksNote(`Сцепки не загрузились: ${error instanceof Error ? error.message : "ошибка"}`); }); return () => { live = false; }; }, [tractate, perek, linksByPerek]);

  const run = async (work: () => Promise<void>) => { setBusy(true); setMessage(""); try { await work(); } catch (error) { setMessage(error instanceof Error ? error.message : "Ошибка"); } finally { setBusy(false); } };
  const [flash, setFlash] = useState(false);
  const [saved, setSaved] = useState(false); // кнопка «Вставить и сохранить» на 2 с становится зелёной с галочкой
  const [autoNote, setAutoNote] = useState(""); // что само положилось в буфер после сохранения
  /** Запись в буфер в момент клика: обещание текста отдаётся браузеру сразу, поэтому «жест пользователя» не теряется, пока идёт запрос к серверу. */
  const pendingKeyup = useRef<(() => void) | null>(null); // запись в буфер, отложенная до отпускания клавиши (Safari не считает событие вставки жестом)
  const clipError = useRef(""); // причина последнего отказа записи в буфер (для пометки на экране)
  /** Немедленная запись: современный способ, затем старый (скрытое поле + copy) — Safari принимает его в обработчике клавиши. */
  const writeNow = (text: string): Promise<boolean> => {
    const legacy = () => { try { const area = document.createElement("textarea"); area.value = text; area.style.position = "fixed"; area.style.opacity = "0"; document.body.appendChild(area); area.select(); const done = document.execCommand("copy"); area.remove(); return done; } catch { return false; } };
    try { return navigator.clipboard.writeText(text).then(() => true, (error: unknown) => { if (legacy()) return true; clipError.current = error instanceof Error && error.name ? error.name : "отказ браузера"; return false; }); }
    catch (error) { if (legacy()) return Promise.resolve(true); clipError.current = error instanceof Error && error.name ? error.name : "отказ браузера"; return Promise.resolve(false); }
  };
  const writeClipboard = (text: string | Promise<string>): Promise<boolean> => {
    const promise = Promise.resolve(text);
    clipError.current = "";
    const fail = (error: unknown) => { clipError.current = error instanceof Error && error.name ? error.name : "отказ браузера"; return false; };
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) return navigator.clipboard.write([new ClipboardItem({ "text/plain": promise.then((value) => new Blob([value], { type: "text/plain" })) })]).then(() => true, fail);
    } catch (error) { fail(error); }
    return promise.then((value) => navigator.clipboard.writeText(value)).then(() => true, fail);
  };
  const copyCard = () => { if (!shown) return; void writeClipboard(shown.text).then((ok) => { if (ok) { setFlash(true); setTimeout(() => setFlash(false), 1800); setMessage(`Задание № ${shown.id} скопировано.`); } else setMessage("Браузер не дал записать в буфер: откройте «Показать текст» и скопируйте вручную."); }); };

  const plan = () => run(async () => {
    let from: number | null = 0, tasks = 0, articles = 0, skipped = 0;
    while (from !== null) {
      const part: { tasks: number; articles: number; skipped: number; next: number | null } = await call({ action: "plan", tractate, perek, from, maxArticles, maxChars });
      tasks += part.tasks; articles += part.articles; skipped += part.skipped; from = part.next;
      setMessage(`Готовим задания… создано ${tasks}`);
    }
    setMessage(tasks ? `Создано заданий: ${tasks} (статей ${articles}). Уже занятых пропущено: ${skipped}.` : `Новых заданий нет: всё уже в очереди, переведено или в черновиках (пропущено ${skipped}).`);
    await reload();
  });
  /** ▶ у перека: сводка и подтверждение на странице, затем подготовка недостающих заданий и запуск на сервере. */
  const startPerek = (p: Perek) => {
    if (busy) { setMessage("Подождите: сейчас выполняется другая операция."); return; }
    setPerek(p.n); setAsk(null); setMessage(`Готовим сводку по переку ${p.n}…`);
    void run(async () => {
      const pre = await call<{ need: number; queuedTasks: number; queuedChars: number; running: boolean; provider: { label: string; dryRun: boolean } }>({ action: "runPreview", tractate, perek: p.n });
      if (pre.running) { setMessage("Для этого перека запуск уже идёт или он стоит в очереди."); return; }
      if (!pre.need && !pre.queuedTasks) { setMessage("В этом переке нечего запускать."); return; }
      setMessage("");
      setAsk({
        text: `Запустить перек ${p.n} на сервере?\nПровайдер: ${pre.provider.label}.\nРеплик без перевода: ${pre.need}. Заданий уже в очереди: ${pre.queuedTasks} (≈ ${Math.round(pre.queuedChars / 3000)} тыс. токенов на входе).\nНедостающие задания подготовятся сами (статей в задании ≤ ${maxArticles}, букв источников ≤ ${maxChars}); отправка волнами по ${WAVE} заданий.${runLimit ? `\nПРОБНЫЙ ЗАПУСК: уйдут только первые ${runLimit} заданий.` : ""}`,
        yes: () => { setAsk(null); void run(async () => {
          if (pre.need > 0) { let from: number | null = 0; while (from !== null) { const part: { next: number | null } = await call({ action: "plan", tractate, perek: p.n, from, maxArticles, maxChars }); from = part.next; setMessage("Готовим задания…"); } }
          const started = await call<{ runId: number; tasks: number; queued?: boolean }>({ action: "runStart", tractate, perek: p.n, waveSize: WAVE, limit: runLimit || undefined });
          setMessage(started.queued ? `Перек ${p.n} поставлен в очередь: заданий ${started.tasks}. Он начнётся, когда закончится идущий.` : `Запущено заданий: ${started.tasks}. Ход — в логе внизу.`);
          await reload(); setKick((n) => n + 1);
        }); },
      });
    });
  };
  /** Очередь переков: выбранные флажками переки идут по одному, по возрастанию номера. */
  const startQueue = () => {
    if (busy) { setMessage("Подождите: сейчас выполняется другая операция."); return; }
    const chosenPerakim = [...picks].sort((a, b) => a - b);
    if (!chosenPerakim.length) return;
    setAsk(null); setMessage(`Готовим сводку по перекам ${chosenPerakim.join(", ")}…`);
    void run(async () => {
      const lines: string[] = [], todo: { n: number; need: number }[] = [];
      for (const n of chosenPerakim) {
        const pre = await call<{ need: number; queuedTasks: number; running: boolean }>({ action: "runPreview", tractate, perek: n });
        if (pre.running) lines.push(`перек ${n}: уже идёт или в очереди, пропущен`);
        else if (!pre.need && !pre.queuedTasks) lines.push(`перек ${n}: нечего запускать, пропущен`);
        else { todo.push({ n, need: pre.need }); lines.push(`перек ${n}: реплик без перевода ${pre.need}, заданий в очереди ${pre.queuedTasks}`); }
      }
      setMessage("");
      if (!todo.length) { setMessage(lines.join("; ") || "Нечего ставить в очередь."); return; }
      setAsk({
        text: `Поставить в очередь переки: ${todo.map((item) => item.n).join(" → ")}?\nОни пойдут по одному, по возрастанию номера; следующий начнётся, когда закончится предыдущий. Недостающие задания подготовятся сами: статей в задании ≤ ${maxArticles}, букв источников ≤ ${maxChars}.\n${lines.join("\n")}\nПровайдер: ${provider?.label ?? "?"}.`,
        yes: () => { setAsk(null); void run(async () => {
          let first = 0, queuedCount = 0;
          for (const item of todo) {
            if (item.need > 0) { let from: number | null = 0; while (from !== null) { const part: { next: number | null } = await call({ action: "plan", tractate, perek: item.n, from, maxArticles, maxChars }); from = part.next; setMessage(`Готовим задания перека ${item.n}…`); } }
            const started = await call<{ tasks: number; queued?: boolean }>({ action: "runStart", tractate, perek: item.n, waveSize: WAVE });
            if (started.queued) queuedCount++; else first = item.n;
          }
          setPicks(new Set());
          setMessage(`Переков в очереди: ${todo.length}${first ? ` (перек ${first} уже идёт, остальные ждут)` : ` (ждут: ${queuedCount})`}. Ход — в логе внизу.`);
          await reload(); setKick((n) => n + 1);
        }); },
      });
    });
  };
  const queueAction = (action: "queuePause" | "queueResume" | "queueStop", text: string) => run(async () => {
    if (action === "queueStop" && !window.confirm("Снять с очереди все ещё не начатые переки? Их задания вернутся в ручную очередь; идущий перек дорабатывает.")) return;
    await call({ action, tractate });
    setMessage(text); await reload(); setKick((n) => n + 1);
  });
  const stopPerek = (runId: number) => {
    setAsk({ text: "Остановить запуск?\nЕщё не отправленные задания вернутся в ручную очередь, уже отправленные доработают.", yes: () => { setAsk(null); void run(async () => {
      await call({ action: "runStop", runId });
      setMessage("Запуск останавливается: ждём, пока доработают отправленные задания."); await reload(); setKick((n) => n + 1);
    }); } });
  };
  const checkProvider = () => run(async () => {
    const data = await call<{ ok: boolean; message: string }>({ action: "providerCheck", tractate });
    setMessage(data.ok ? data.message : `Подключение не работает: ${data.message}`);
  });
  const cancel = () => run(async () => {
    if (!window.confirm("Убрать из очереди все ждущие задания этого перека? Взятые и готовые не затрагиваются.")) return;
    const data = await call<{ cancelled: number }>({ action: "cancel", tractate, perek });
    setMessage(`Убрано заданий: ${data.cancelled}.`); await reload();
  });
  const releaseAll = () => run(async () => {
    if (!window.confirm("Вернуть в очередь все взятые задания этого перека? Если ответ по какому-то ещё готовится, его сохранение не пройдёт.")) return;
    const data = await call<{ released: number }>({ action: "releaseAll", tractate, perek });
    setMessage(`Возвращено в очередь: ${data.released}.`); await reload();
  });
  /** Получить задание (следующее ждущее, по выделению или по стороне вручную) и сразу положить в буфер. */
  const copyNext = (body: Record<string, unknown>) => {
    setBusy(true); setMessage("");
    let task: Copied | null = null, failure = "", regrouped = false;
    const text = (async () => {
      try {
        const data = await call<{ task: Copied | null; reason?: string; regrouped?: boolean }>({ tractate, ...body });
        if (!data.task) throw new Error(data.reason ?? "Заданий нет.");
        task = data.task; regrouped = !!data.regrouped; return data.task.text;
      } catch (error) { failure = error instanceof Error ? error.message : "Ошибка"; throw error; }
    })();
    const stuck = new Promise<boolean>((resolve) => setTimeout(() => { clipError.current = "нет ответа от браузера"; resolve(false); }, 8000));
    void Promise.race([writeClipboard(text), stuck]).then(async (ok) => {
      if (task) { setCustom(task); setMessage(ok ? `Задание № ${task.id} (${task.page}) скопировано в буфер.${regrouped ? " Выбранные статьи собраны в одно задание, прежние ждущие задания сокращены." : ""} Вставьте его в ChatGPT.` : `Задание № ${task.id} получено, но браузер не дал записать в буфер: нажмите «Скопировать» у карточки.`); card.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }
      else setMessage(failure || "Не удалось получить задание.");
      await reload(); setBusy(false);
    });
  };
  const chosen = [...selected].sort((a, b) => pageKey(refPage(a)) - pageKey(refPage(b)) || Number(a.split(":")[1]) - Number(b.split(":")[1]));
  const groups = new Map<RefState | "n", string[]>();
  for (const ref of chosen) { const key = states[ref] ?? "n"; groups.set(key, [...(groups.get(key) ?? []), ref]); }
  const apply = (op: string, ok: (data: Record<string, number>) => string, confirm?: string) => run(async () => {
    if (confirm && !window.confirm(confirm)) return;
    let data = await call<Record<string, number>>({ action: "apply", op, tractate, refs: chosen });
    // утверждение идёт частями (предел статей за вызов): повторяем, пока что-то подвигается, а остаток не кончился
    for (let total = data.done; op === "approve" && data.rest > 0;) {
      const next = await call<Record<string, number>>({ action: "apply", op, tractate, refs: chosen });
      total += next.done; data = { ...next, done: total };
      if (!next.done) break;
    }
    setSelected(new Set()); setMessage(ok(data)); await reload();
  });
  /** Отправить выбранные статьи на проверку качества (второй ИИ): упаковка в очередь, дальше их ведёт сервер. */
  const sendCheck = (force: boolean) => run(async () => {
    const data = await call<{ queued: number; skipped: number; rest: number; provider: string }>({ action: "checkQueue", tractate, refs: chosen, force });
    setSelected(new Set());
    setMessage(`На проверку поставлено статей: ${data.queued}${data.skipped ? ` (уже проверены или идут: ${data.skipped})` : ""}${data.rest ? `; осталось ${data.rest}: выделите их и нажмите ещё раз` : ""}. Проверяет: ${data.provider}.`);
    await reload();
  });
  const checkButtons = (list: string[]) => !checksReady ? null : <>{" "}<button disabled={busy} onClick={() => void sendCheck(false)} title="Второй ИИ сверит перевод с оригиналом и покажет замечания; текст статей он не меняет">Отправить на проверку</button>
    {list.some((ref) => checks[ref]?.c === "c" || checks[ref]?.c === "y" || checks[ref]?.c === "r") && <>{" "}<button disabled={busy} onClick={() => void sendCheck(true)} title="Повторить проверку уже проверенных статей">Проверить заново</button></>}</>;
  const copySelected = () => copyNext({ action: "apply", op: "copy", refs: chosen });
  /** Сохранить ответ и (если есть) положить в буфер следующее задание. preset — следующее задание, подгруженное заранее: оно пишется в буфер синхронно в момент нажатия (так Safari разрешает), не дожидаясь сервера. Карта обновляется сразу после сохранения, а не после записи в буфер. */
  const answerFlow = (readAnswer: () => Promise<string>, preset: Copied | null = null, deferWrite = false) => {
    setBusy(true); setMessage(""); setAutoNote("Сохраняем ответ…");
    const presetWrite: Promise<boolean> | null = (() => {
      if (!preset) return null;
      clipError.current = "";
      if (!deferWrite) return writeNow(preset.text);
      // при ⌘V запись откладывается до отпускания клавиши (это жест, который Safari принимает); на случай, если keyup не придёт — через 2 с
      return new Promise<boolean>((resolve) => {
        const run = () => { if (pendingKeyup.current !== run) return; pendingKeyup.current = null; void writeNow(preset.text).then(resolve); };
        pendingKeyup.current = run; setTimeout(run, 2000);
      });
    })();
    let data: AnswerData | null = null, next: Copied | null = null, failure = "", note = "", nextError = "", answerText = "";
    const text = (async () => {
      try {
        answerText = await readAnswer();
        data = await call<AnswerData>({ action: "answer", tractate, answer: answerText });
        setOutcomes(data.results); setManual("");
        void reload(); // карта и очередь обновляются сразу, независимо от буфера
        if (!data.saved) throw new Error(""); // ничего не сохранено
        setAutoNote(`Сохранено статей: ${data.saved}. Ищем следующее задание…`);
        let following: { task: Copied | null };
        try { following = await call<{ task: Copied | null }>({ action: "next", tractate, perek, after: undefined }); }
        catch (error) { nextError = error instanceof Error ? error.message : "ошибка запроса"; throw error; }
        if (!following.task) { note = " Больше подготовленных заданий в этом переке нет."; throw new Error(""); }
        next = following.task; setQueueTask(following.task); setCustom(null);
        setAutoNote(`Следующее задание № ${following.task.id} найдено, копируем в буфер…`); return following.task.text;
      } catch (error) { if (!data) failure = error instanceof Error ? error.message : "Ошибка"; throw error; }
    })();
    // запись в буфер: заранее подгруженное задание уже записано; иначе — по готовности (обещанием), с тайм-аутом
    const clipboard: Promise<boolean> = presetWrite
      ? text.then(async () => (next && preset && next.id === preset.id ? presetWrite : writeClipboard(next!.text)), async () => { if (data && !data.saved && answerText) void navigator.clipboard.writeText(answerText).catch(() => undefined); return false; })
      : writeClipboard(text);
    const timeout = new Promise<boolean>((resolve) => setTimeout(() => { clipError.current = "нет ответа от браузера"; resolve(false); }, 8000));
    void Promise.race([clipboard, timeout]).then(async (ok) => {
      if (!data) { setAutoNote(""); setMessage(failure); }
      else {
        const failed = data.results.filter((item) => !item.ok).length;
        let line = `Сохранено статей: ${data.saved}${failed ? `, с ошибками: ${failed}` : ""}. Черновики ждут вашего решения (синие квадраты).${note}`;
        if (data.saved) { setSaved(true); setTimeout(() => setSaved(false), 2000); }
        if (next) setAutoNote(ok ? `Автоматически загружено следующее задание № ${next.id} (${next.page}: ${next.refs.join(", ")})` : `Следующее задание № ${next.id} получено, но в буфер не записалось (${clipError.current || "отказ браузера"}): нажмите «Скопировать» у карточки`);
        else if (note) setAutoNote(note.trim());
        else if (nextError) setAutoNote(`Следующее задание не загрузилось: ${nextError}`);
        else if (!data.saved) setAutoNote(preset ? `Ничего не сохранено. В буфере сейчас следующее задание № ${preset.id}: скопируйте ответ из ChatGPT заново и вставьте.` : "Ничего не сохранено: буфер не тронут, исправьте ответ.");
        if (next) line += ok ? ` Следующее задание № ${next.id} (${next.page}) уже в буфере.` : ` Следующее задание № ${next.id} получено, но в буфер записать не удалось: нажмите «Скопировать».`;
        setMessage(line);
      }
      await reload(); setBusy(false);
    });
  };
  const flowRef = useRef(answerFlow); flowRef.current = answerFlow;
  const busyRef = useRef(busy); busyRef.current = busy;
  const upcomingRef = useRef(upcoming); upcomingRef.current = upcoming;
  useEffect(() => {
    // ⌘V на странице (не в поле ввода): ответ берётся из события вставки — браузер ничего не спрашивает
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]") || busyRef.current) return;
      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (!text.trim()) return;
      event.preventDefault();
      flowRef.current(async () => text, upcomingRef.current, true);
    };
    const onKeyUp = (event: KeyboardEvent) => { if (pendingKeyup.current && ["v", "V", "Meta", "Control"].includes(event.key)) pendingKeyup.current(); };
    document.addEventListener("paste", onPaste);
    document.addEventListener("keyup", onKeyUp);
    return () => { document.removeEventListener("paste", onPaste); document.removeEventListener("keyup", onKeyUp); };
  }, []);
  const readClipboard = async () => {
    let text = "";
    try { text = await navigator.clipboard.readText(); } catch { throw new Error("Браузер не дал прочитать буфер: вставьте ответ в поле ниже."); }
    if (!text.trim()) throw new Error("Буфер пуст: сначала скопируйте ответ ChatGPT.");
    return text;
  };
  // что с текущим перекам: есть ли очередь, неподготовленные реплики, взятые исполнителем, или работы больше нет
  const selPerek = perakim.find((p) => p.n === perek);
  const perekRefs = selPerek ? Object.values(pages).flat().filter((ref) => inPerek(selPerek, ref)) : [];
  const need = perekRefs.filter((ref) => !states[ref] || states[ref] === "e").length;
  const taken = perekRefs.filter((ref) => states[ref] === "w").length;
  const queued = perekRefs.filter((ref) => states[ref] === "q").length;
  const needJump = !!selPerek && perekRefs.length > 0 && need === 0 && taken === 0 && queued === 0 && !shown && chosen.length === 0;
  useEffect(() => {
    if (!needJump) { setJump("none"); return; }
    let cancelled = false;
    setJump("loading");
    void call<{ found: { tractate: string; label: string; perek: Perek } | null }>({ action: "nextWork", tractate, perek }).then((data) => { if (!cancelled) setJump(data.found ?? "none"); }, () => { if (!cancelled) setJump("none"); });
    return () => { cancelled = true; };
  }, [needJump, tractate, perek]);
  const go = (name: string, n: number) => { setSelected(new Set()); if (name === tractate) setPerek(n); else { pendingPerek.current = n; onTractate(name); } };
  const controls = (
    <div className="robotControls">
      <label>Перек <select value={perek} onChange={(event) => setPerek(Number(event.target.value))}>{perakim.map((p) => <option key={p.n} value={p.n}>{p.n}. {p.he} ({p.start}–{p.end})</option>)}</select></label>
      <label>Статей в задании ≤ <select value={maxArticles} onChange={(event) => { const n = Number(event.target.value); setMaxArticles(n); savePack({ maxArticles: n, maxChars }); }}>{ARTICLE_OPTIONS.map((n) => <option key={n}>{n}</option>)}</select></label>
      <label>Букв источников ≤ <select value={maxChars} onChange={(event) => { const n = Number(event.target.value); setMaxChars(n); savePack({ maxArticles, maxChars: n }); }}>{CHAR_OPTIONS.map((n) => <option key={n}>{n}</option>)}</select></label>
      <button disabled={busy} onClick={() => void plan()}>Подготовить задания</button>
      <button disabled={busy} onClick={() => void cancel()}>Убрать ждущие</button>
      <button disabled={busy} onClick={() => void releaseAll()}>Вернуть взятые в очередь</button>
    </div>
  );
  const pageList = Object.keys(pages).sort((a, b) => pageKey(a) - pageKey(b));

  const short = (refs: string[]) => refs.length > 6 ? `${refs.slice(0, 6).join(", ")} и ещё ${refs.length - 6}` : refs.join(", ");
  // фраза на двух листах — одна статья: считаем статьи, а не половинки
  const groupOf = new Map<string, string>(Object.values(linksByPerek).flat().flatMap((group) => group.map((ref) => [ref, group.join("+")] as const)));
  const articleCount = (list: string[]) => new Set(list.map((ref) => groupOf.get(ref) ?? ref)).size;
  function renderActions() {
    if (groups.size > 1) return <>
      <p><b>Выбраны реплики в разных состояниях.</b> Действие можно применить только к одному состоянию. Оставить только:</p>
      <p>{STATES.filter((item) => groups.has(item.key)).map((item) => <span key={item.key}><button disabled={busy} onClick={() => setSelected(new Set(groups.get(item.key)))}><i className={`rs rs-${item.key}`} /> {stateLabel(item.key === "n" ? undefined : item.key)} ({groups.get(item.key)!.length})</button>{" "}</span>)}
        {chosen.every((ref) => states[ref] === "a" || states[ref] === "d") && checkButtons(chosen)}{" "}<button disabled={busy} onClick={() => setSelected(new Set())}>Снять выделение</button></p></>;
    const [[kind, refs]] = [...groups.entries()];
    const verb: Record<string, () => React.ReactNode> = {
      n: () => <><button disabled={busy} onClick={() => copySelected()}>Скопировать задание</button>{" "}<button disabled={busy} onClick={() => void apply("prepare", (d) => d.tasks ? `Создано заданий: ${d.tasks} (статей ${d.articles}). Пропущено: ${d.skipped}.` : `Новых заданий нет (пропущено ${d.skipped}).`)}>Только поставить в очередь</button></>,
      q: () => <><button disabled={busy} onClick={() => copySelected()}>Скопировать задание</button>{" "}<button disabled={busy} onClick={() => void apply("unqueue", (d) => `Убрано заданий из очереди: ${d.tasks}.`, "Убрать из очереди задания, в которые входят выбранные реплики? Задание убирается целиком, реплики станут «не подготовлено».")}>Убрать из очереди</button></>,
      p: () => <span className="robotHint">Ждёт отправки сервером. Остановите запуск (■ у перека), чтобы вернуть реплики в ручную очередь.</span>,
      w: () => <button disabled={busy} onClick={() => void apply("release", (d) => d.tasks ? `Возвращено в очередь заданий: ${d.tasks}.` : "Эти задания обрабатывает сервер (пакет у провайдера): дождитесь результата или остановите запуск (■ у перека).")}>Вернуть в очередь</button>,
      e: () => <button disabled={busy} onClick={() => void apply("retry", (d) => `Поставлено на повтор заданий: ${d.tasks}.`)}>Повторить (поставить в очередь)</button>,
      d: () => <><button disabled={busy} onClick={() => void apply("approve", (d) => `Опубликовано реплик: ${d.done}.${d.rest ? ` Осталось статей: ${d.rest}; выделите их и нажмите ещё раз.` : ""}`, `Утвердить и опубликовать статей: ${articleCount(refs)}? Статьи станут видны всем читателям сайта, письмо о готовой статье уйдёт.`)}>Утвердить и опубликовать</button>{" "}
        <button disabled={busy} onClick={() => void apply("reject", (d) => `Черновиков удалено: ${d.done}. Реплики снова «не подготовлено».`, `Отклонить черновиков: ${articleCount(refs)}? Они будут удалены, реплики вернутся в «не подготовлено».`)}>Отклонить и удалить черновик</button></>,
      a: () => <span className="robotHint">Уже опубликовано. Правка — на листе (двойное нажатие).</span>,
    };
    return <>
      <p>Выбрано статей: <b>{articleCount(refs)}</b>{articleCount(refs) !== refs.length ? ` (реплик ${refs.length})` : ""}: {short(refs)} — {stateLabel(kind === "n" ? undefined : kind as RefState)}.</p>
      <p>{verb[kind]()}{(kind === "a" || kind === "d") && checkButtons(refs)}{" "}{refs.length === 1 && <a href={sheetHref(tractate, refPage(refs[0]), refs[0])} target="_blank" rel="noopener">Открыть на листе</a>}{" "}<button disabled={busy} onClick={() => setSelected(new Set())}>Снять выделение</button></p></>;
  }
  return <section className="robotPipeline">
    {message && <p className="robotMessage" role="status">{message}</p>}
    {ask && <div className="robotAsk" role="alertdialog"><pre>{ask.text}</pre><button onClick={ask.yes}>Да, продолжить</button> <button onClick={() => setAsk(null)}>Отмена</button></div>}
    <p className="robotHint">▶ у перека запускает: <select value={runLimit} onChange={(event) => setRunLimit(Number(event.target.value))}><option value={0}>весь перек</option><option value={3}>пробно: первые 3 задания</option><option value={10}>пробно: первые 10 заданий</option><option value={20}>пробно: первые 20 заданий</option></select>{provider && <> · провайдер: {provider.label} <button disabled={busy} onClick={() => void checkProvider()}>Проверить подключение</button></>}</p>
    {provider?.dryRun && <p className="robotSim"><b>Режим имитации.</b> Кнопка ▶ у перека запускает сервер «понарошку»: волны отправляются и принимаются, точки мигают, лог идёт, но ответы лишь проверяются и не сохраняются, а задания возвращаются в ручную очередь. Настоящий перевод включится после подключения провайдера.</p>}
    {linksNote && <p className="robotHint" role="status">{linksNote}</p>}
    {(runs.some((item) => item.status === "queued") || queuePaused || picks.size > 0) && <div className="robotQueue" role="status">
      {picks.size > 0 && <span>Выбрано переков: <b>{[...picks].sort((a, b) => a - b).join(", ")}</b> <button disabled={busy} onClick={startQueue}>Поставить в очередь</button> <button disabled={busy} onClick={() => setPicks(new Set())}>Снять выбор</button></span>}
      {(runs.some((item) => item.status === "queued") || queuePaused) && <span>Очередь: <b>{runs.filter((item) => item.status === "queued").sort((a, b) => a.id - b.id).map((item) => `${labels[item.tractate] ?? item.tractate} ${item.perek}`).join(" → ") || "пуста"}</b>{queuePaused ? " — на паузе" : ""}{" "}
        {queuePaused ? <button disabled={busy} onClick={() => void queueAction("queueResume", "Очередь продолжена.")}>Продолжить очередь</button> : <button disabled={busy} onClick={() => void queueAction("queuePause", "Очередь на паузе: идущий перек дорабатывает, следующий не начнётся.")}>Пауза</button>}{" "}
        {runs.some((item) => item.status === "queued") && <button disabled={busy} onClick={() => void queueAction("queueStop", "Очередь очищена.")}>Очистить очередь</button>}</span>}
    </div>}
    {perakim.length > 0 && <RobotMap tractate={tractate} perakim={perakim} pages={pages} states={states} notes={notes} perek={perek} onPerek={setPerek} runs={runs} onRun={startPerek} onStop={stopPerek} busy={busy} highlight={shown?.refs ?? []} selected={selected} onSelect={setSelected} links={Object.values(linksByPerek).flat()} checks={checks} picks={picks} onPick={(n) => setPicks((prev) => { const next = new Set(prev); if (next.has(n)) next.delete(n); else next.add(n); return next; })} />}
    {chosen.length > 0 && <div className="robotActions">{renderActions()}</div>}

    <div className="robotStep" ref={card}>
      <h2>1. Задание для ChatGPT</h2>
      {chosen.length > 0
        ? <p>Выделено реплик: <b>{chosen.length}</b>. Действие над ними — в панели под картой («Скопировать задание»). Чтобы вернуться к очереди, <button disabled={busy} onClick={() => setSelected(new Set())}>снимите выделение</button></p>
        : shown
          ? <div className="robotCurrent">
            <p><b>Задание № {shown.id}</b> · сторона {shown.page} · реплики <b>{shown.refs.join(", ")}</b> <small>({custom ? "собрано по вашему выбору" : "очередное в этом переке"}; на карте — точки)</small></p>
            <p><button className={flash ? "robotFlash" : undefined} onClick={copyCard}>{flash ? "Скопировано ✓" : "Скопировать"}</button>{" "}
              {custom && <button disabled={busy} onClick={() => setCustom(null)}>К очереди</button>}</p>
            <details><summary>Показать текст</summary><textarea className="robotArea" readOnly value={shown.text} /></details>
          </div>
          : !selPerek || queued > 0 ? <p className="robotHint">Загружаем…</p>
          : need > 0 ? <><p>В этом переке ещё есть неподготовленные реплики ({need}), а заданий в очереди нет. Подготовьте их или выделите реплики на карте:</p>{controls}</>
          : taken > 0 ? <><p>Остальное сейчас у бота или GPT ({taken} реплик). Подождите ответа; если исполнитель завис, верните задания в очередь.</p><p><button disabled={busy} onClick={() => void releaseAll()}>Вернуть взятые в очередь</button></p></>
          : <><p>В этом переке работы больше нет: все реплики в черновиках или утверждены.</p>
            {jump === "loading" ? <p className="robotHint">Ищем ближайший перек с работой…</p>
              : jump === "none" ? <p className="robotHint">Работы больше нет ни в одном трактате.</p>
              : <p><button disabled={busy} onClick={() => go(jump.tractate, jump.perek.n)}>Перейти: {jump.label}, перек {jump.perek.n} ({jump.perek.start}–{jump.perek.end})</button></p>}</>}
      {shown && chosen.length === 0 && <details><summary>Подготовка заданий</summary>{controls}</details>}
      <details><summary>Вручную по стороне листа</summary>
        <div className="robotControls" style={{ marginTop: 8 }}>
          <label>Сторона <select value={manualPage} onChange={(event) => { setManualPage(event.target.value); setManualFrom(""); }}>{pageList.map((page) => <option key={page}>{page}</option>)}</select></label>
          <label>Начиная с реплики <select value={manualFrom} onChange={(event) => setManualFrom(event.target.value)}><option value="">первой свободной</option>{(pages[manualPage] ?? []).map((ref) => <option key={ref} value={ref}>{ref} · {stateLabel(states[ref])}</option>)}</select></label>
          <label>Статей <select value={manualCount} onChange={(event) => setManualCount(Number(event.target.value))}>{[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => <option key={n}>{n}</option>)}</select></label>
          <button disabled={busy || !manualPage} onClick={() => copyNext({ action: "next", page: manualPage, count: manualCount, from: manualFrom || undefined })}>Сформировать и скопировать</button>
        </div>
        <p className="robotHint">Берутся свободные статьи (не в очереди, не в черновиках и не опубликованные), начиная с выбранной реплики; если на стороне их не хватает, добираются со следующей.</p>
      </details>
    </div>

    <div className="robotStep">
      <h2>2. Ответ</h2>
      <p className="robotHint">Статьи определяются по ссылкам в самом ответе, задание не нужно. Опубликованное и уже существующие черновики не затираются.</p>
      <p><button className={saved ? "robotFlash" : undefined} disabled={busy} onClick={() => answerFlow(readClipboard)}>{busy ? "Сохраняем…" : saved ? "Сохранено ✓" : "Вставить из буфера и сохранить"}</button> <small>или нажмите ⌘V (Ctrl+V)</small>{autoNote && <span className="robotAutoNote"> {autoNote}</span>}</p>
      <details><summary>Или вставить вручную</summary>
        <textarea className="robotArea" value={manual} onChange={(event) => setManual(event.target.value)} placeholder="Ответ ChatGPT целиком (JSON-массив)" />
        <p><button disabled={busy || !manual.trim()} onClick={() => answerFlow(async () => manual)}>Сохранить ответ из поля</button></p></details>
      {outcomes.length > 0 && <ul className="robotOutcomes">{outcomes.map((item, index) => <li key={`${item.ref}-${index}`} className={item.ok ? "ok" : "bad"}><b>{item.ref || "ответ"}</b> {item.ok ? "принята" : item.error}</li>)}</ul>}
      <p className="robotHint">После сохранения следующее задание из очереди само попадает в буфер (если заданий больше нет, будет сообщение). Принятые статьи — синие квадраты. Выделите их и нажмите «Утвердить и опубликовать» или откройте лист двойным нажатием, чтобы прочитать и поправить.</p>
    </div>
    <RobotLog rows={logRows} labelOf={(name) => labels[name] ?? name} />
  </section>;
}
