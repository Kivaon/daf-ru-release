"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type Status = "new" | "done" | "rejected";
type Item = { hasShot: boolean; id: string; name: string; email: string; text: string; quote: string; place: string; link: string; status: Status; createdAt: string; context: { width: number | null; height: number | null; device: string }; mail: { admin: string; user: string } };
type Counts = Record<Status, number>;
const TABS: { key: Status | "all"; label: string }[] = [{ key: "new", label: "Новые" }, { key: "done", label: "Готово" }, { key: "rejected", label: "Отклонены" }, { key: "all", label: "Все" }];

export default function FeedbackClient() {
  const [tab, setTab] = useState<Status | "all">("new"), [items, setItems] = useState<Item[]>([]), [counts, setCounts] = useState<Counts>({ new: 0, done: 0, rejected: 0 }), [message, setMessage] = useState("Загружаем отзывы…");
  const latest = useRef(0), shown = useRef<Status | "all">("new");
  // ответ на устаревший запрос (вкладку уже сменили) не должен перезаписывать список
  const load = useCallback(async (status: Status | "all") => {
    const mine = ++latest.current;
    try {
      const response = await fetch(`/api/feedback?status=${status}`, { cache: "no-store" }), data = await response.json() as { error?: string; items: Item[]; counts: Counts };
      if (!response.ok) throw new Error(data.error);
      if (mine !== latest.current) return;
      setItems(data.items); setCounts(data.counts); setMessage(data.items.length ? "" : "Отзывов нет.");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : String(reason)); }
  }, []);
  useEffect(() => { shown.current = tab; void load(tab); }, [tab, load]);
  const mark = async (item: Item, status: Status) => {
    try {
      const response = await fetch("/api/feedback", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: item.id, status }) }), data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error);
      await load(shown.current);
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : String(reason)); }
  };
  return <main className="adminPage"><header><a href="/admin">← Пользователи</a><div><small>DAF-RU · ДОСТУП</small><h1>Отзывы</h1></div></header>
    <nav className="feedbackTabs" aria-label="Статус">{TABS.map((item) => <button key={item.key} type="button" className={item.key === tab ? "on" : ""} onClick={() => setTab(item.key)}>{item.label}{item.key !== "all" && counts[item.key] > 0 && <b>{counts[item.key]}</b>}</button>)}</nav>
    <section>{items.map((item) => <article key={item.id} className="feedbackRow">
      <div className="feedbackHead"><b>{item.name || item.email}</b>{item.name && item.name !== item.email && <span>{item.email}</span>}<small>{new Date(item.createdAt).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" })} · {item.context.width ?? "?"}×{item.context.height ?? "?"} {item.context.device === "phone" ? "телефон" : "компьютер"}</small></div>
      <p className="feedbackWhere"><a href={item.link} target="_blank" rel="noreferrer">{item.place}</a></p>
      {item.quote && <blockquote>{item.quote}</blockquote>}
      {item.hasShot && <a className="feedbackShot" href={`/api/feedback?shot=${item.id}`} target="_blank" rel="noreferrer"><img src={`/api/feedback?shot=${item.id}`} alt="Снимок места" loading="lazy" /></a>}
      <p className="feedbackText">{item.text}</p>
      <div className="adminActions">{item.status !== "done" && <button type="button" onClick={() => mark(item, "done")}>Готово</button>}{item.status !== "rejected" && <button type="button" className="revoke" onClick={() => mark(item, "rejected")}>Отклонить</button>}{item.status !== "new" && <button type="button" onClick={() => mark(item, "new")}>Вернуть</button>}{(item.mail.admin !== "sent" || item.mail.user !== "sent") && <small>письма: админу {item.mail.admin}, автору {item.mail.user}</small>}</div>
    </article>)}{message && <p className="adminMessage">{message}</p>}</section></main>;
}
