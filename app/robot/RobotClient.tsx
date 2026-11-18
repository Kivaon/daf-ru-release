"use client";
import { useCallback, useEffect, useState } from "react";

type Catalog = { name: string; label: string; pages: string[] }[];
type Draft = { tractate: string; ref: string; unitRef: string | null; title: string; updatedAt: string };
type Outcome = { ref: string; ok: boolean; error?: string };

async function call<T>(body: unknown): Promise<T> {
  const response = await fetch("/api/robot", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "Не удалось выполнить запрос");
  return data;
}
const pageOf = (ref: string) => ref.split(":")[0];

export default function RobotClient({ catalog }: { catalog: Catalog }) {
  const [tractate, setTractate] = useState(catalog.find((t) => t.name === "Bekhorot")?.name ?? catalog[0].name);
  const [page, setPage] = useState("2a");
  const [per, setPer] = useState(2);
  const [task, setTask] = useState("");
  const [refs, setRefs] = useState<string[]>([]);
  const [counts, setCounts] = useState<{ pending: number; total: number } | null>(null);
  const [answer, setAnswer] = useState("");
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const pages = catalog.find((t) => t.name === tractate)?.pages ?? [];

  const loadDrafts = useCallback(async () => {
    const response = await fetch("/api/robot", { cache: "no-store" });
    const data = (await response.json()) as { drafts?: Draft[]; error?: string };
    if (response.ok) setDrafts(data.drafts ?? []);
  }, []);
  const loadTask = useCallback(async () => {
    setBusy(true); setMessage("");
    try {
      const data = await call<{ task: string; refs: string[]; pending: number; total: number }>({ action: "task", tractate, page, per });
      setTask(data.task); setRefs(data.refs); setCounts({ pending: data.pending, total: data.total });
      if (!data.task) setMessage("На этой стороне всё занято: опубликовано или лежит в черновиках.");
    } catch (error) { setTask(""); setMessage(error instanceof Error ? error.message : "Ошибка"); }
    finally { setBusy(false); }
  }, [tractate, page, per]);
  useEffect(() => { void loadTask(); }, [loadTask]);
  useEffect(() => { void loadDrafts(); }, [loadDrafts]);
  useEffect(() => { if (!pages.includes(page)) setPage(pages[0]); }, [pages, page]);

  const copy = async () => { try { await navigator.clipboard.writeText(task); setMessage("Задание скопировано."); } catch { setMessage("Не удалось скопировать: выделите текст и скопируйте вручную."); } };
  const upload = async () => {
    setBusy(true); setMessage("");
    try {
      const data = await call<{ results: Outcome[]; pending: number; total: number }>({ action: "upload", tractate, page, raw: answer });
      setOutcomes(data.results);
      const failed = data.results.filter((item) => !item.ok).length;
      setMessage(failed ? `Принято ${data.results.length - failed}, отклонено ${failed}. Исправьте ответ или возьмите новое задание.` : `Принято ${data.results.length}. Ниже следующее задание.`);
      if (!failed) setAnswer("");
      await Promise.all([loadDrafts(), loadTask()]);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Ошибка"); }
    finally { setBusy(false); }
  };
  const act = async (draft: Draft, action: "approve" | "reject") => {
    if (action === "reject" && !window.confirm("Отклонить черновик? Он будет удалён, а реплика вернётся в очередь заданий.")) return;
    setBusy(true);
    try { await call({ action, tractate: draft.tractate, ref: draft.ref }); await Promise.all([loadDrafts(), loadTask()]); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Ошибка"); }
    finally { setBusy(false); }
  };
  const here = drafts.filter((draft) => draft.tractate === tractate && pageOf(draft.ref) === page);
  const approveAllHere = async () => {
    if (!window.confirm(`Разрешить все черновики этой стороны (${here.length})? Они станут видны всем.`)) return;
    setBusy(true);
    try { for (const draft of here) await call({ action: "approve", tractate: draft.tractate, ref: draft.ref }); await Promise.all([loadDrafts(), loadTask()]); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Ошибка"); }
    finally { setBusy(false); }
  };

  return <main className="robotPage">
    <p><a href="/">← К листу</a></p>
    <h1>Робот: задания для ChatGPT</h1>
    <div className="robotControls">
      <label>Трактат <select value={tractate} onChange={(event) => setTractate(event.target.value)}>{catalog.map((t) => <option key={t.name} value={t.name}>{t.label}</option>)}</select></label>
      <label>Сторона <select value={page} onChange={(event) => setPage(event.target.value)}>{pages.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label>Статей в задании <select value={per} onChange={(event) => setPer(Number(event.target.value))}>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}</select></label>
      {counts && <span className="robotCount">Без перевода: {counts.pending} из {counts.total}</span>}
    </div>
    {message && <p className="robotMessage" role="status">{message}</p>}
    <h2>1. Задание {refs.length > 0 && <small>({refs.join(", ")})</small>}</h2>
    <textarea className="robotArea" readOnly value={task} placeholder={busy ? "Формируем задание…" : "Нет задания"} />
    <p><button disabled={!task || busy} onClick={() => void copy()}>Скопировать задание</button></p>
    <h2>2. Ответ ChatGPT</h2>
    <textarea className="robotArea" value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="Вставьте сюда ответ целиком (JSON-массив)" />
    <p><button disabled={!answer.trim() || busy} onClick={() => void upload()}>Закачать как черновики РОБОТА</button></p>
    {outcomes.length > 0 && <ul className="robotOutcomes">{outcomes.map((item, index) => <li key={`${item.ref}-${index}`} className={item.ok ? "ok" : "bad"}><b>{item.ref || "?"}</b> {item.ok ? "принята" : item.error}</li>)}</ul>}
    <h2>3. Черновики на проверку {drafts.length > 0 && <small>({drafts.length})</small>}</h2>
    {here.length > 1 && <p><button disabled={busy} onClick={() => void approveAllHere()}>Разрешить все на {page} ({here.length})</button></p>}
    {drafts.length === 0 ? <p>Черновиков нет.</p> : <table className="robotDrafts"><tbody>{drafts.map((draft) => <tr key={`${draft.tractate}-${draft.ref}`}>
      <td>{catalog.find((t) => t.name === draft.tractate)?.label ?? draft.tractate} {draft.unitRef ? draft.unitRef.replace(`${draft.tractate} `, "") : draft.ref}</td>
      <td>{draft.title}</td>
      <td><a href={`/?tractate=${encodeURIComponent(draft.tractate)}&daf=${pageOf(draft.ref)}&ref=${encodeURIComponent(draft.ref)}`}>Открыть и править</a></td>
      <td><button disabled={busy} onClick={() => void act(draft, "approve")}>Разрешить</button> <button disabled={busy} onClick={() => void act(draft, "reject")}>Отклонить</button></td>
    </tr>)}</tbody></table>}
  </main>;
}
