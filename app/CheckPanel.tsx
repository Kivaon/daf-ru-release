"use client";
import { useCallback, useEffect, useState } from "react";

type Issue = { id: number; field: "translation" | "explanation" | "rashi" | "tosafot"; ref: string; quoteOriginal: string; quoteTranslation: string; problem: string; suggestion: string; severity: "critical" | "minor"; state: "open" | "accepted" | "rejected" | "manual" };
type Check = { firstRef: string; refs: string[]; status: string; severity: "none" | "minor" | "critical"; issues: Issue[]; model: string | null; error: string | null; response: string | null; stale: boolean };
type Item = { ref: string; severity: "minor" | "critical"; open: number };
const FIELD = { translation: "Перевод", explanation: "Объяснение", rashi: "Раши", tosafot: "Тосафот" };
const STATE = { open: "", accepted: "правка принята", rejected: "отклонено", manual: "исправлено вручную" };

/** Замечания проверки качества перевода к выбранной статье: принять правку, отклонить, «исправлю сам», перейти к следующей. Только для редакторов. */
export default function CheckPanel({ tractate, refId, onOpen, onApplied }: { tractate: string; refId: string; onOpen: (ref: string) => void; onApplied: () => void }) {
  const [check, setCheck] = useState<Check | null | undefined>(undefined);
  const [items, setItems] = useState<Item[]>([]);
  const [message, setMessage] = useState(""), [busy, setBusy] = useState(false), [showClosed, setShowClosed] = useState(false), [showRaw, setShowRaw] = useState(false);
  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/checks?tractate=${encodeURIComponent(tractate)}&ref=${encodeURIComponent(refId)}`, { cache: "no-store" });
      setCheck(response.ok ? ((await response.json()) as { check: Check | null }).check : null);
    } catch { setCheck(null); }
  }, [tractate, refId]);
  const loadList = useCallback(async () => {
    try { const response = await fetch(`/api/checks?tractate=${encodeURIComponent(tractate)}&list=1`, { cache: "no-store" }); if (response.ok) setItems(((await response.json()) as { items: Item[] }).items); } catch { /* список не обязателен */ }
  }, [tractate]);
  useEffect(() => { setCheck(undefined); setMessage(""); setShowClosed(false); setShowRaw(false); void load(); }, [load]);
  useEffect(() => { void loadList(); }, [loadList]);
  const running = check?.status === "queued" || check?.status === "processing";
  useEffect(() => { if (!running) return; const timer = setInterval(() => { void load(); void loadList(); }, 15000); return () => clearInterval(timer); }, [running, load, loadList]);

  const act = async (body: Record<string, unknown>) => {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/checks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tractate, ref: refId, ...body }) });
      const data = (await response.json()) as { error?: string; check?: Partial<Check> };
      if (!response.ok) throw new Error(data.error ?? "Не удалось выполнить");
      setCheck((prev) => (prev ? { ...prev, ...data.check } : prev));
      if (body.action === "apply") onApplied();
      await loadList();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Ошибка"); } finally { setBusy(false); }
  };
  const critical = items.filter((item) => item.severity === "critical").length;
  const here = check?.firstRef ?? refId;
  const next = items.find((item, index) => index > items.findIndex((other) => other.ref === here) && item.ref !== here) ?? items.find((item) => item.ref !== here);
  const nav = items.length > 0 && <div className="checkNav"><span>Статей с замечаниями в трактате: <b>{items.length}</b>{critical ? ` (критических ${critical})` : ""}</span>{next && <button type="button" onClick={() => onOpen(next.ref)}>Следующая с замечанием →</button>}</div>;
  if (!check) return nav ? <section className="checkPanel">{nav}</section> : null;

  const open = check.issues.filter((issue) => issue.state === "open"), closed = check.issues.filter((issue) => issue.state !== "open");
  const head = running ? "Проверка качества: идёт…" : check.status === "failed" ? "Проверка качества не удалась" : check.stale ? "Проверка качества: статья изменена после проверки" : open.length ? `Проверка качества: замечаний ${open.length}${open.some((issue) => issue.severity === "critical") ? " (есть критические)" : ""}` : "Проверка качества: замечаний нет";
  const tone = running ? "run" : check.status === "failed" || check.stale ? "stale" : open.some((issue) => issue.severity === "critical") ? "critical" : open.length ? "minor" : "clean";
  const card = (issue: Issue) => <div key={issue.id} className={`checkIssue ${issue.severity}${issue.state !== "open" ? " closed" : ""}`}>
    <div className="checkIssueHead"><b>{issue.severity === "critical" ? "Критическое" : "Замечание"}</b><span>{FIELD[issue.field]}{issue.ref ? ` · ${issue.ref}` : ""}</span>{issue.state !== "open" && <em>{STATE[issue.state]}</em>}</div>
    <p>{issue.problem}</p>
    {issue.quoteOriginal && <p className="checkQuote"><small>Оригинал</small> <bdi lang="he" dir="rtl">{issue.quoteOriginal}</bdi></p>}
    {issue.quoteTranslation && <p className="checkQuote"><small>Сейчас</small> {issue.quoteTranslation}</p>}
    {issue.suggestion && <p className="checkQuote suggest"><small>Предложение</small> {issue.suggestion}</p>}
    <div className="checkActions">{issue.state === "open"
      ? <>{issue.suggestion && issue.quoteTranslation && !check.stale && <button type="button" className="primary" disabled={busy} onClick={() => void act({ action: "apply", issueId: issue.id })}>Принять правку</button>}
        <button type="button" disabled={busy} onClick={() => void act({ action: "resolve", issueId: issue.id, state: "rejected" })}>Отклонить</button>
        <button type="button" disabled={busy} onClick={() => void act({ action: "resolve", issueId: issue.id, state: "manual" })}>Исправлю сам</button></>
      : <button type="button" disabled={busy} onClick={() => void act({ action: "resolve", issueId: issue.id, state: "open" })}>Вернуть</button>}</div>
  </div>;
  return <section className={`checkPanel ${tone}`} aria-label="Проверка качества перевода">
    <div className="checkHead"><b>{head}</b>{check.model && <small>{check.model}</small>}</div>
    {check.status === "failed" && check.error && <p className="checkHint">{check.error}</p>}
    {check.stale && <p className="checkHint">Текст правился после проверки, поэтому замечания могут быть неактуальны. Отправьте статью на проверку заново на странице Робота.</p>}
    {message && <p className="checkHint err" role="alert">{message}</p>}
    {!running && check.status === "done" && open.map(card)}
    {!running && closed.length > 0 && <p><button type="button" className="checkLink" onClick={() => setShowClosed((value) => !value)}>{showClosed ? "Скрыть закрытые" : `Закрытые замечания: ${closed.length}`}</button></p>}
    {showClosed && closed.map(card)}
    {check.response && !running && <p><button type="button" className="checkLink" onClick={() => setShowRaw((value) => !value)}>{showRaw ? "Скрыть ответ проверяющего" : "Полный ответ проверяющего"}</button></p>}
    {showRaw && check.response && <pre className="checkRaw">{check.response}</pre>}
    {nav}
  </section>;
}
