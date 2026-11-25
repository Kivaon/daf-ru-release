"use client";
import { useState } from "react";

type Entry = Record<string, unknown> & { id: string };
type Kind = "word" | "abbr" | "term";
const text = (value: unknown) => (typeof value === "string" ? value : "");
const list = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);
const split = (value: string) => value.split(/[,\n]/).map((item) => item.trim()).filter(Boolean);
const lines = (value: string) => value.split("\n").map((item) => item.trim()).filter(Boolean);

async function post(body: unknown) {
  const response = await fetch("/api/lexicon", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = (await response.json()) as { error?: string };
  if (!response.ok) throw new Error(data.error || "Не удалось сохранить");
}

/** Правка словарной статьи админом: большое окно с полями; сохранение, публикация и возврат в черновик. */
export type SuggestContext = { word: string; contexts: string[] };
export default function LexiconEditor({ entry, kind, onClose, onSaved, create, suggest }: { entry: Entry; kind: Kind; onClose: () => void; onSaved: () => void; /** новая статья: сохраняется добавлением, а не правкой */ create?: boolean; /** слово и контексты для кнопки «Предложить перевод» (только слова и сокращения) */ suggest?: SuggestContext }) {
  const isTerm = kind === "term";
  const [fields, setFields] = useState<Record<string, string>>((): Record<string, string> => isTerm ? {
    phrase: text(entry.phrase), forms: list(entry.forms).join("\n"), group: text(entry.group), short: text(entry.short), meaning: text(entry.meaning),
    role: text(entry.role), scheme: text(entry.scheme), contrast: text(entry.contrast), examples: JSON.stringify(entry.examples ?? [], null, 1),
  } : {
    lemma: text(entry.lemma), pos: text(entry.pos), lang: text(entry.lang), root: text(entry.root), forms: list(entry.forms).join(", "), ru: list(entry.ru).join("\n"), note: text(entry.note), expand: text(entry.expand),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const draft = create ? true : entry.draft === true;
  const [asking, setAsking] = useState(false);
  const set = (name: string, value: string) => setFields((current) => ({ ...current, [name]: value }));

  const build = (): Record<string, unknown> => {
    // служебные ключи ответа (kind, draft, provider) в статью не попадают; незнакомые поля статьи сохраняются
    const { kind: _kind, draft: _draft, provider: _provider, ...rest } = entry as Record<string, unknown>;
    void _kind; void _draft; void _provider;
    if (isTerm) {
      let examples: unknown;
      try { examples = JSON.parse(fields.examples || "[]"); } catch { throw new Error("Примеры: неверный JSON"); }
      if (!Array.isArray(examples)) throw new Error("Примеры должны быть списком");
      const next: Record<string, unknown> = { ...rest, phrase: fields.phrase.trim(), forms: split(fields.forms), group: fields.group.trim(), short: fields.short.trim(), meaning: fields.meaning.trim(), examples };
      for (const key of ["role", "scheme", "contrast"]) { if (fields[key].trim()) next[key] = fields[key].trim(); else delete next[key]; }
      return next;
    }
    const next: Record<string, unknown> = { ...rest, lemma: fields.lemma.trim(), pos: fields.pos.trim(), forms: split(fields.forms), ru: lines(fields.ru) };
    for (const key of ["lang", "root", "note", "expand"]) { if (fields[key].trim()) next[key] = fields[key].trim(); else delete next[key]; }
    return next;
  };
  const ask = async () => {
    if (!suggest) return;
    setAsking(true); setError("");
    try {
      const existing = create ? undefined : build();
      const response = await fetch("/api/lexicon-suggest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ word: suggest.word, contexts: suggest.contexts, existing }) });
      const data = (await response.json()) as { error?: string; entry?: Record<string, unknown> };
      if (!response.ok || !data.entry) throw new Error(data.error || "Не удалось получить перевод");
      const got = data.entry;
      setFields((current) => ({ ...current, lemma: text(got.lemma), pos: text(got.pos), lang: text(got.lang), root: text(got.root), forms: list(got.forms).join(", "), ru: list(got.ru).join("\n"), note: text(got.note) }));
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setAsking(false); }
  };
  const run = async (after?: "publish" | "unpublish") => {
    setBusy(true); setError("");
    try {
      if (create) await post({ action: "add", kind, entries: [build()] });
      else await post({ action: "update", kind, entry: build() });
      if (after) await post({ action: after, kind, ids: [entry.id] });
      onSaved(); onClose();
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  };
  const field = (name: string, label: string, rows = 1, hint?: string) => <label className="lexField"><span>{label}{hint && <small> — {hint}</small>}</span>{rows > 1 ? <textarea rows={rows} value={fields[name]} onChange={(event) => set(name, event.target.value)} /> : <input value={fields[name]} onChange={(event) => set(name, event.target.value)} />}</label>;

  return <div className="lexEditor" role="dialog" aria-label="Правка статьи словаря">
    <div className="lexEditorBox">
      <h3>{create ? "Новая статья" : "Правка статьи"} <small>{kind === "term" ? "термин" : kind === "abbr" ? "сокращение" : "слово"} · {entry.id} · {draft ? "черновик" : "опубликовано"}</small></h3>
      {isTerm ? <>
        {field("phrase", "Оборот")}{field("forms", "Написания", 3, "по одному в строке")}{field("group", "Группа")}{field("short", "Коротко", 2)}{field("meaning", "Значение", 3)}
        {field("role", "Роль", 3)}{field("scheme", "Схема", 2)}{field("contrast", "Чем отличается", 3)}{field("examples", "Примеры (JSON)", 8)}
      </> : <>
        {field("lemma", "Основа (лемма)")}{field("pos", "Часть речи")}{field("lang", "Язык", 1, "иврит, арам. или оба")}{field("root", "Корень", 1, "например ע־ב־ד")}{field("forms", "Формы", 2, "через запятую")}
        {field("ru", "Перевод", 5, "первое — главное, остальные списком")}{field("note", "Примечание", 3)}{field("expand", "Расшифровка", 1, "только для сокращений")}
      </>}
      {error && <p className="lexError" role="alert">{error}</p>}
      <div className="lexButtons">
        {suggest && !isTerm && <button disabled={busy || asking} className="lexSuggest" onClick={() => void ask()}>{asking ? "Думаю…" : "Предложить перевод"}</button>}
        <button disabled={busy || asking} onClick={() => void run()}>{create ? "Сохранить черновик" : "Сохранить"}</button>
        {draft ? <button disabled={busy} onClick={() => void run("publish")}>Сохранить и опубликовать</button> : <button disabled={busy} onClick={() => void run("unpublish")}>Сохранить и вернуть в черновик</button>}
        <button disabled={busy} className="lexCancel" onClick={onClose}>Отмена</button>
      </div>
    </div>
  </div>;
}
