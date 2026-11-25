"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import LexiconEditor from "./LexiconEditor";
import { buildIndex, hasAbbreviationMark, lookupWord, type LexEntry, type LexIndex } from "./lexicon";
import { matchesQuery, searchFields, type SearchFields } from "./lexiconSearch";
import { GROUPS, THEME_NAMES, groupOf, themeOf } from "./lexiconThemes";
import { TRACTATES } from "./talmudCatalog";
import { letters } from "./vocalized";

type Kind = "word" | "abbr" | "term";
type Status = "draft" | "published";
type Row = { kind: Kind; id: string; payload: Record<string, unknown>; status: Status; provider: string; source: string; updatedAt: string };
type TokensFile = { tractates: string[]; total: number; tokens: [string, number, string][] };
type Item = { key: string; search: SearchFields; checked: string; row: Row; entry: LexEntry; lemma: string; senses: string; group: string; theme: string };
type Hit = { token: string; n: number; per: string; form: string; prefixed: boolean };
type Ctx = { folder: string; daf: string; seg: number; left: string; word: string; right: string; form: string };

const clean = (word: string) => word.replace(/[^א-ת"׳'״]/g, "");
const trRu = (folder: string) => TRACTATES.find((tractate) => tractate.sefaria === folder.replace(/_/g, " "))?.ru ?? folder;
const strings = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);
const sourceLabel = (source: string) => source.replace(/^core-/, "").replace(/\.json$/, "") || "—";
const dafNames = (folder: string): string[] => {
  const tractate = TRACTATES.find((item) => item.sefaria === folder.replace(/_/g, " "));
  if (!tractate) return [];
  const out: string[] = [];
  for (let daf = 2; daf <= tractate.lastDaf; daf++) for (const side of ["a", "b"]) { if (daf === tractate.lastDaf && side === "b" && tractate.lastSide === "a") continue; out.push(`${daf}${side}`); }
  return out;
};
const dafCache = new Map<string, string[] | null>();
async function getDaf(folder: string, daf: string): Promise<string[] | null> {
  const key = `${folder}/${daf}`;
  if (dafCache.has(key)) return dafCache.get(key) ?? null;
  try {
    const response = await fetch(`/text/${folder}/${daf}.json`);
    if (!response.ok) { dafCache.set(key, null); return null; }
    const data = (await response.json()) as { segs?: unknown[] };
    const segs = Array.isArray(data.segs) ? data.segs.map(String) : [];
    dafCache.set(key, segs);
    return segs;
  } catch { return null; }
}
const parsePer = (per: string): [number, number][] => per.split(",").filter(Boolean).map((part) => { const [index, count] = part.split(":"); return [Number(index), Number(count)]; });

async function post(body: unknown) {
  const response = await fetch("/api/lexicon", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = (await response.json().catch(() => ({}))) as { error?: string; changed?: number; removed?: number };
  if (!response.ok) throw new Error(data.error || "Не удалось выполнить");
  return data;
}

/** Контексты слова: ищутся по листам прямо в тексте, подгружаются порциями. */
function Contexts({ isTerm, hits, tractates, frequent, onLoaded }: { isTerm: boolean; hits: Hit[]; tractates: string[]; frequent: boolean; onLoaded?: (texts: string[]) => void }) {
  const [tractate, setTractate] = useState("");
  const [form, setForm] = useState("");
  const [diverse, setDiverse] = useState(true);
  const [perDaf, setPerDaf] = useState(frequent ? 1 : 3);
  const [width, setWidth] = useState(8);
  const [state, setState] = useState<{ items: Ctx[]; done: boolean; loading: boolean }>({ items: [], done: false, loading: true });
  const scan = useRef({ id: 0, ti: 0, di: 0, seen: new Set<string>(), order: [] as string[], map: new Map<string, string>() });

  const forms = useMemo(() => [...new Set(hits.map((hit) => hit.form))], [hits]);
  const trOptions = useMemo(() => {
    const sums = new Map<number, number>();
    for (const hit of hits) for (const [index, count] of parsePer(hit.per)) sums.set(index, (sums.get(index) ?? 0) + count);
    return [...sums].sort((a, b) => b[1] - a[1]).map(([index, count]) => ({ folder: tractates[index], count }));
  }, [hits, tractates]);

  const load = useCallback(async (reset: boolean) => {
    const s = scan.current;
    if (reset) {
      s.id++; s.ti = 0; s.di = 0; s.seen = new Set();
      const sums = new Map<string, number>();
      s.map = new Map();
      for (const hit of hits) {
        if (form && hit.form !== form) continue;
        s.map.set(hit.token, hit.form);
        for (const [index, count] of parsePer(hit.per)) sums.set(tractates[index], (sums.get(tractates[index]) ?? 0) + count);
      }
      s.order = tractate ? [tractate] : [...sums].sort((a, b) => b[1] - a[1]).map(([folder]) => folder);
      setState({ items: [], done: false, loading: true });
    } else setState((previous) => ({ ...previous, loading: true }));
    const id = s.id;
    const found: Ctx[] = [];
    while (found.length < 30 && s.ti < s.order.length) {
      const folder = s.order[s.ti];
      const dafs = dafNames(folder);
      if (s.di >= dafs.length) { s.ti++; s.di = 0; continue; }
      const batch = dafs.slice(s.di, s.di + 8);
      s.di += batch.length;
      const loaded = await Promise.all(batch.map((daf) => getDaf(folder, daf)));
      if (id !== s.id) return;
      batch.forEach((daf, k) => {
        const segs = loaded[k];
        if (!segs) return;
        let inDaf = 0;
        segs.forEach((segment, seg) => {
          const words = segment.split(/\s+/).filter(Boolean);
          words.forEach((raw, j) => {
            const tok = clean(raw);
            const matched = s.map.get(tok);
            if (!matched || inDaf >= perDaf) return;
            const key = `${words[j - 1] ?? ""}|${words[j + 1] ?? ""}|${tok}`;
            if (diverse && s.seen.has(key)) return;
            s.seen.add(key); inDaf++;
            found.push({ folder, daf, seg, left: words.slice(Math.max(0, j - width), j).join(" "), word: raw, right: words.slice(j + 1, j + 1 + width).join(" "), form: matched });
          });
        });
      });
    }
    if (id !== s.id) return;
    setState((previous) => ({ items: reset ? found : [...previous.items, ...found], done: s.ti >= s.order.length, loading: false }));
  }, [hits, tractates, tractate, form, diverse, perDaf, width]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(true); }, [load]);
  // первые найденные контексты нужны кнопке «Предложить перевод»
  useEffect(() => { onLoaded?.(state.items.slice(0, 5).map((ctx) => `${ctx.left} ${ctx.word} ${ctx.right}`)); }, [state.items, onLoaded]);

  return <section className="lwBlock">
    <h3>Контексты</h3>
    {frequent && <p className="lwHint">Очень частое слово: показываем разные окружения и не больше {perDaf} с листа. Выберите масехту или форму, чтобы сузить поиск.</p>}
    <div className="lwCtxBar">
      <label>Масехта <select value={tractate} onChange={(event) => setTractate(event.target.value)}><option value="">все по частоте</option>{trOptions.map((option) => <option key={option.folder} value={option.folder}>{trRu(option.folder)} ({option.count})</option>)}</select></label>
      <label>Форма <select value={form} onChange={(event) => setForm(event.target.value)}><option value="">все</option>{forms.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
      <label>С листа <input type="number" min={1} max={20} value={perDaf} onChange={(event) => setPerDaf(Math.max(1, Math.min(20, Number(event.target.value) || 1)))} /></label>
      <label>Слов вокруг <input type="number" min={3} max={30} value={width} onChange={(event) => setWidth(Math.max(3, Math.min(30, Number(event.target.value) || 8)))} /></label>
      <label className="lwCheck"><input type="checkbox" checked={diverse} onChange={(event) => setDiverse(event.target.checked)} /> разные окружения</label>
    </div>
    <ol className="lwCtxList">
      {state.items.map((ctx, index) => {
        const tractateInfo = TRACTATES.find((t) => t.sefaria === ctx.folder.replace(/_/g, " "));
        const href = `/?tractate=${encodeURIComponent(tractateInfo?.sefaria ?? ctx.folder)}&daf=${ctx.daf}&ref=${ctx.daf}:${ctx.seg + 1}`;
        return <li key={`${ctx.folder}-${ctx.daf}-${ctx.seg}-${index}`}>
          <a className="lwRef" href={href} target="_blank" rel="noreferrer">{trRu(ctx.folder)} {ctx.daf}:{ctx.seg + 1}</a>
          <p dir="rtl" lang="he">{ctx.left} <mark>{ctx.word}</mark> {ctx.right}</p>
        </li>;
      })}
    </ol>
    {state.loading && <p className="lwHint">Ищем в тексте…</p>}
    {!state.loading && state.items.length === 0 && <p className="lwHint">Контекстов не найдено{isTerm ? ": для терминов-оборотов поиск по тексту не делается" : "."}</p>}
    {!state.loading && !state.done && state.items.length > 0 && <button className="lwMore" onClick={() => void load(false)}>Показать ещё</button>}
    {!state.loading && state.done && state.items.length > 0 && <p className="lwHint">Это все найденные контексты при выбранных настройках.</p>}
  </section>;
}

export default function LexiconWorkbench() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [tokensFile, setTokensFile] = useState<TokensFile | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState("");
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"" | Status>("");
  const [kind, setKind] = useState<"" | Kind>("");
  const [group, setGroup] = useState("");
  const [theme, setTheme] = useState("");
  const [source, setSource] = useState("");
  const [listMode, setListMode] = useState<"entries" | "missing">("entries");
  const [missingWord, setMissingWord] = useState("");
  const [creating, setCreating] = useState<{ entry: Record<string, unknown>; kind: Kind } | null>(null);
  const [ctxTexts, setCtxTexts] = useState<string[]>([]);
  const [review, setReview] = useState<"" | "yes" | "no">("");
  const [sort, setSort] = useState<"freq" | "alpha" | "updated" | "rare">("freq");
  const [hideFrequent, setHideFrequent] = useState(false);
  const [freqLimit, setFreqLimit] = useState(2000);
  const [onlyUnseen, setOnlyUnseen] = useState(false);
  const signature = [query, status, kind, group, theme, source, review, sort, hideFrequent, freqLimit, onlyUnseen].join("|");
  const [shownState, setShownState] = useState({ signature: "", count: 200 });
  const shown = shownState.signature === signature ? shownState.count : 200;
  const setShown = (update: (value: number) => number) => setShownState({ signature, count: update(shown) });

  const reload = useCallback(async () => {
    try {
      const response = await fetch("/api/lexicon?workbench=1", { cache: "no-store" });
      const data = (await response.json()) as { rows?: Row[]; error?: string };
      if (!response.ok || !data.rows) throw new Error(data.error || "Не удалось загрузить словарь");
      setRows(data.rows); setError("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => {
    void reload();
    fetch("/lexicon-ws/tokens.json").then((response) => (response.ok ? (response.json() as Promise<TokensFile>) : Promise.reject(new Error("Нет файла частот слов: запустите scripts/lexicon-workbench-tokens.ts")))).then((data) => setTokensFile(data)).catch((reason) => setError(reason instanceof Error ? reason.message : String(reason)));
  }, [reload]);

  const model = useMemo(() => {
    if (!rows || !tokensFile) return null;
    const items: Item[] = rows.map((row) => {
      const payload = row.payload;
      const entry = { ...payload, id: row.id } as unknown as LexEntry;
      const lemma = String(payload.lemma ?? payload.phrase ?? row.id);
      const ru = row.kind === "term" ? [String(payload.short ?? ""), String(payload.meaning ?? "")].filter(Boolean) : strings(payload.ru);
      const input = { kind: row.kind, pos: String(payload.pos ?? ""), ru, note: String(payload.note ?? payload.role ?? "") };
      return { key: `${row.kind}/${row.id}`, search: searchFields(`${lemma} ${row.id} ${ru.join(" ")} ${strings(payload.forms).join(" ")} ${payload.root ?? ""} ${payload.note ?? ""}`, [lemma, ...strings(payload.forms)]), checked: typeof payload.checked === "string" ? payload.checked : "", row, entry, lemma, senses: ru.join("; "), group: groupOf(input), theme: themeOf(input) };
    });
    const words = items.filter((item) => item.row.kind !== "term");
    const keyOf = new Map<LexEntry, string>(words.map((item) => [item.entry, item.key]));
    const all: LexIndex = buildIndex({ v: 1, status: "", entries: words.map((item) => item.entry) });
    const pub: LexIndex = buildIndex({ v: 1, status: "", entries: words.filter((item) => item.row.status === "published").map((item) => item.entry) });
    const hits = new Map<string, Hit[]>();
    const totals = new Map<string, number>();
    let covAll = 0, covPub = 0;
    const missing: { token: string; n: number; per: string }[] = [];
    for (const [token, n, per] of tokensFile.tokens) {
      const found = lookupWord(all, token);
      if (found.entries.length) {
        covAll += n;
        const form = found.via ? found.via.split(" + ")[1] : found.letters;
        for (const entry of found.entries) {
          const key = keyOf.get(entry);
          if (!key) continue;
          // у сокращения и обычного слова одни и те же буквы («ל״א» и «לא»): в тексте сокращение — только слово со знаком сокращения
          if (entry.pos === "сокращение" && !hasAbbreviationMark(token)) continue;
          (hits.get(key) ?? hits.set(key, []).get(key)!).push({ token, n, per, form, prefixed: Boolean(found.via) });
          totals.set(key, (totals.get(key) ?? 0) + n);
        }
      }
      else if (missing.length < 3000 && letters(token).length >= 2) missing.push({ token, n, per });
      if (lookupWord(pub, token).entries.length) covPub += n;
    }
    const ranked = words.map((item) => item.key).sort((a, b) => (totals.get(b) ?? 0) - (totals.get(a) ?? 0));
    const rank = new Map(ranked.map((key, index) => [key, index + 1]));
    return { missing, checkedCount: items.filter((item) => item.checked).length, items, byKey: new Map(items.map((item) => [item.key, item])), all, hits, totals, rank, covAll, covPub, wordCount: words.length };
  }, [rows, tokensFile]);

  const total = (item: Item) => (item.row.kind === "term" ? -1 : model?.totals.get(item.key) ?? 0);
  const sources = useMemo(() => { const map = new Map<string, number>(); for (const row of rows ?? []) map.set(row.source, (map.get(row.source) ?? 0) + 1); return [...map].sort((a, b) => b[1] - a[1]); }, [rows]);

  // всё, кроме группы и тематики: от этого считаются числа в боковой панели
  const base = useMemo(() => {
    if (!model) return [];
    return model.items.filter((item) => {
      if (status && item.row.status !== status) return false;
      if (kind && item.row.kind !== kind) return false;
      if (source && item.row.source !== source) return false;
      if (review === "yes" && !item.checked) return false;
      if (review === "no" && item.checked) return false;
      if (!matchesQuery(item.search, query)) return false;
      if (hideFrequent && total(item) > freqLimit) return false;
      if (onlyUnseen && total(item) !== 0) return false;
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, query, status, kind, source, review, hideFrequent, freqLimit, onlyUnseen]);

  const groupCounts = useMemo(() => { const map = new Map<string, number>(); for (const item of base) map.set(item.group, (map.get(item.group) ?? 0) + 1); return map; }, [base]);
  const themeCounts = useMemo(() => { const map = new Map<string, number>(); for (const item of base) if (!group || item.group === group) map.set(item.theme, (map.get(item.theme) ?? 0) + 1); return map; }, [base, group]);
  const list = useMemo(() => {
    const out = base.filter((item) => (!group || item.group === group) && (!theme || item.theme === theme));
    const by = { freq: (a: Item, b: Item) => total(b) - total(a), rare: (a: Item, b: Item) => total(a) - total(b), alpha: (a: Item, b: Item) => a.lemma.localeCompare(b.lemma, "he"), updated: (a: Item, b: Item) => b.row.updatedAt.localeCompare(a.row.updatedAt) }[sort];
    return out.sort(by);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, group, theme, sort, model]);

  const item = model && selected ? model.byKey.get(selected) : undefined;
  const drafts = useMemo(() => (rows ?? []).filter((row) => row.status === "draft"), [rows]);
  const visibleDrafts = useMemo(() => list.filter((entry) => entry.row.status === "draft"), [list]);

  const publishRows = async (targets: { kind: Kind; id: string }[], action: "publish" | "unpublish", label: string) => {
    if (!targets.length || !window.confirm(label)) return;
    setBusy(true); setMessage("");
    try {
      for (const k of ["word", "abbr", "term"] as Kind[]) {
        const ids = targets.filter((target) => target.kind === k).map((target) => target.id);
        for (let start = 0; start < ids.length; start += 500) await post({ kind: k, action, ids: ids.slice(start, start + 500) });
      }
      setMessage(action === "publish" ? `Опубликовано статей: ${targets.length}.` : `Возвращено в черновики: ${targets.length}.`);
      await reload();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  };
  const markChecked = async (targets: Item[], checked: boolean, confirmText?: string, advance?: boolean) => {
    if (!targets.length || (confirmText && !window.confirm(confirmText))) return;
    setBusy(true); setMessage("");
    try {
      for (const k of ["word", "abbr", "term"] as Kind[]) {
        const ids = targets.filter((target) => target.row.kind === k).map((target) => target.row.id);
        for (let start = 0; start < ids.length; start += 500) await post({ kind: k, action: checked ? "check" : "uncheck", ids: ids.slice(start, start + 500) });
      }
      // после «проверено» переходим к следующей непроверенной статье списка
      if (advance && checked) {
        const at = list.findIndex((entry) => entry.key === targets[0].key);
        const next = list.slice(at + 1).find((entry) => !entry.checked && entry.key !== targets[0].key);
        if (next) { setSelected(next.key); setEditing(false); }
      }
      setMessage(checked ? `Отмечено проверенными: ${targets.length}.` : `Отметка снята: ${targets.length}.`);
      await reload();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  };
  const removeDraft = async (target: Item) => {
    if (!window.confirm(`Удалить черновик «${target.lemma}» из базы? Это нельзя отменить.`)) return;
    setBusy(true);
    try { await post({ kind: target.row.kind, action: "delete", ids: [target.row.id] }); setSelected(""); setMessage("Черновик удалён."); await reload(); }
    catch (reason) { setMessage(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  };

  const pct = (n: number) => (model && tokensFile ? (100 * n / tokensFile.total).toFixed(1) : "—");
  const perTractate = useMemo(() => {
    if (!model || !item || !tokensFile) return [];
    const sums = new Map<number, number>();
    for (const hit of model.hits.get(item.key) ?? []) for (const [index, count] of parsePer(hit.per)) sums.set(index, (sums.get(index) ?? 0) + count);
    return [...sums].sort((a, b) => b[1] - a[1]).map(([index, count]) => ({ folder: tokensFile.tractates[index], count }));
  }, [model, item, tokensFile]);
  const formStats = useMemo(() => {
    if (!model || !item || item.row.kind === "term") return [];
    const byForm = new Map<string, { n: number; prefixed: number }>();
    for (const hit of model.hits.get(item.key) ?? []) { const row = byForm.get(hit.form) ?? { n: 0, prefixed: 0 }; row.n += hit.n; if (hit.prefixed) row.prefixed += hit.n; byForm.set(hit.form, row); }
    const own = [...new Set([item.lemma, ...strings(item.entry.forms)].map(letters).filter(Boolean))];
    const rowsOut = own.map((form) => ({ form, n: byForm.get(form)?.n ?? 0, prefixed: byForm.get(form)?.prefixed ?? 0, shared: (model.all.get(form) ?? []).filter((other) => other !== item.entry).map((other) => other.lemma) }));
    return rowsOut.sort((a, b) => b.n - a.n);
  }, [model, item]);

  if (error && !rows) return <main className="lw"><p className="lwError">{error}</p></main>;
  if (!model || !tokensFile) return <main className="lw"><p className="lwHint">Загружаем словарь и частоты слов…</p></main>;
  const itemTotal = item ? total(item) : 0;

  return <main className="lw">
    <header className="lwHead">
      <div><a href="/admin">← В админку</a><h1>Словарь: рабочее место</h1></div>
      <div className="lwStats">
        <span><b>{rows?.length}</b> статей</span>
        <span><b>{(rows?.length ?? 0) - drafts.length}</b> опубликовано</span>
        <span><b>{drafts.length}</b> черновиков</span>
        <span title="отметка «проверено» не зависит от статуса"><b>{model.checkedCount}</b> проверено</span>
        <span title="доля слов Талмуда, для которых есть опубликованная статья">покрытие читателей <b>{pct(model.covPub)}%</b></span>
        <span title="если опубликовать все черновики">со всеми черновиками <b>{pct(model.covAll)}%</b></span>
      </div>
      <div className="lwHeadButtons">
        <button disabled={busy || !drafts.length} onClick={() => void publishRows(drafts.map((row) => ({ kind: row.kind, id: row.id })), "publish", `Опубликовать ВСЕ черновики (${drafts.length})? Читатели сразу увидят их на сайте.`)}>Опубликовать все черновики ({drafts.length})</button>
        <button disabled={busy || !list.some((entry) => !entry.checked)} onClick={() => void markChecked(list.filter((entry) => !entry.checked), true, `Отметить проверенными все видимые непроверенные статьи (${list.filter((entry) => !entry.checked).length})?`)}>Отметить проверенными видимые ({list.filter((entry) => !entry.checked).length})</button>
        <button disabled={busy || !visibleDrafts.length} onClick={() => void publishRows(visibleDrafts.map((entry) => ({ kind: entry.row.kind, id: entry.row.id })), "publish", `Опубликовать черновики, которые сейчас видны в списке (${visibleDrafts.length})?`)}>Опубликовать видимые ({visibleDrafts.length})</button>
      </div>
    </header>
    {(message || error) && <p className="lwMessage" role="status">{message || error}</p>}
    <div className="lwBody">
      <aside className="lwNav">
        <input className="lwSearch" placeholder="Поиск: слово, перевод, id" value={query} onChange={(event) => setQuery(event.target.value)} />
        <div className="lwSelects">
          <select value={status} onChange={(event) => setStatus(event.target.value as "" | Status)}><option value="">любой статус</option><option value="draft">черновики</option><option value="published">опубликовано</option></select>
          <select value={kind} onChange={(event) => setKind(event.target.value as "" | Kind)}><option value="">слова, сокращения, термины</option><option value="word">слова</option><option value="abbr">сокращения</option><option value="term">термины</option></select>
          <select value={review} onChange={(event) => setReview(event.target.value as "" | "yes" | "no")}><option value="">проверка: любая</option><option value="no">не проверено</option><option value="yes">проверено</option></select>
          <select value={source} onChange={(event) => setSource(event.target.value)}><option value="">все пакеты</option>{sources.map(([name, count]) => <option key={name} value={name}>{sourceLabel(name)} ({count})</option>)}</select>
        </div>
        <label className="lwCheck"><input type="checkbox" checked={hideFrequent} onChange={(event) => setHideFrequent(event.target.checked)} /> скрыть очень частые (больше <input className="lwNum" type="number" min={10} value={freqLimit} onChange={(event) => setFreqLimit(Math.max(10, Number(event.target.value) || 2000))} /> встреч)</label>
        <label className="lwCheck"><input type="checkbox" checked={onlyUnseen} onChange={(event) => setOnlyUnseen(event.target.checked)} /> только без встреч в тексте</label>
        {listMode === "missing" ? <p className="lwHint">Режим «Без статьи»: самые частые слова Талмуда, для которых в словаре нет статьи. Выберите слово, чтобы увидеть контексты и создать статью.</p> : <>
        <h2>Группа</h2>
        <ul className="lwFacets">
          <li><button className={!group ? "on" : ""} onClick={() => { setGroup(""); setTheme(""); }}>Все <span>{base.length}</span></button></li>
          {GROUPS.filter((name) => groupCounts.get(name)).map((name) => <li key={name}><button className={group === name ? "on" : ""} onClick={() => { setGroup(name); setTheme(""); }}>{name} <span>{groupCounts.get(name)}</span></button></li>)}
        </ul>
        <h2>Тематика{group ? ` · ${group.toLowerCase()}` : ""}</h2>
        <ul className="lwFacets">
          <li><button className={!theme ? "on" : ""} onClick={() => setTheme("")}>Все <span>{[...themeCounts.values()].reduce((a, b) => a + b, 0)}</span></button></li>
          {THEME_NAMES.filter((name) => themeCounts.get(name)).map((name) => <li key={name}><button className={theme === name ? "on" : ""} onClick={() => setTheme(name)}>{name} <span>{themeCounts.get(name)}</span></button></li>)}
        </ul>
        </>}
      </aside>

      <section className="lwList">
        <div className="lwModes"><button className={listMode === "entries" ? "on" : ""} onClick={() => setListMode("entries")}>Статьи</button><button className={listMode === "missing" ? "on" : ""} onClick={() => setListMode("missing")}>Без статьи ({model.missing.length})</button></div>
        {listMode === "missing" ? <ul>
          {model.missing.filter((entry) => matchesQuery(searchFields(entry.token, [entry.token]), query)).slice(0, shown).map((entry) => <li key={entry.token}><button className={entry.token === missingWord ? "on" : ""} onClick={() => { setMissingWord(entry.token); setSelected(""); }}>
            <b dir="rtl" lang="he">{entry.token}</b><span className="lwSense">нет статьи</span><span className="lwMeta">{entry.n}</span>
          </button></li>)}
        </ul> : <>
        <div className="lwListBar"><span>{list.length} статей</span><select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}><option value="freq">сначала частые</option><option value="rare">сначала редкие</option><option value="alpha">по алфавиту</option><option value="updated">по дате правки</option></select></div>
        <ul>
          {list.slice(0, shown).map((entry) => <li key={entry.key}><button className={entry.key === selected ? "on" : ""} onClick={() => { setSelected(entry.key); setEditing(false); }}>
            <b dir="rtl" lang="he">{entry.lemma}</b><span className="lwSense">{entry.senses.slice(0, 70)}</span>
            <span className="lwMeta"><i className={entry.row.status === "draft" ? "draft" : "pub"}>{entry.row.status === "draft" ? "черн." : "опубл."}</i>{entry.checked && <i className="ok" title={`проверено ${entry.checked}`}>✓</i>}{entry.row.kind === "term" ? "" : ` ${total(entry)}`}</span>
          </button></li>)}
        </ul>
        {list.length > shown && <button className="lwMore" onClick={() => setShown((value) => value + 300)}>Показать ещё ({list.length - shown})</button>}
        </>}
      </section>

      <section className="lwDetail">
        {listMode === "missing" ? (() => {
          const entry = model.missing.find((candidate) => candidate.token === missingWord);
          if (!entry) return <p className="lwHint">Выберите слово слева. Здесь будут контексты из текста и кнопка «Создать статью».</p>;
          const abbr = hasAbbreviationMark(entry.token);
          const per = parsePer(entry.per).sort((a, b) => b[1] - a[1]);
          return <>
            <div className="lwTitle"><h2 dir="rtl" lang="he">{entry.token}</h2><span className="lwBadge unchecked">нет статьи</span></div>
            <p className="lwSub">{entry.n} встреч в Талмуде · {per.length} масехт{abbr ? " · со знаком сокращения" : ""}</p>
            <div className="lwActions"><button className="lwOk" disabled={busy} onClick={() => setCreating({ kind: abbr ? "abbr" : "word", entry: { id: `new-${letters(entry.token)}-${Date.now().toString(36)}`, lemma: entry.token, pos: abbr ? "сокращение" : "", forms: [entry.token], ru: [] } })}>Создать статью</button></div>
            <section className="lwBlock"><h3>По масехтам</h3><div className="lwBars">{per.slice(0, 12).map(([index, count]) => <div key={index}><span>{trRu(tokensFile.tractates[index])}</span><i style={{ width: `${Math.max(2, 100 * count / per[0][1])}%` }} /><em>{count}</em></div>)}</div></section>
            <Contexts key={entry.token} isTerm={false} onLoaded={setCtxTexts} hits={[{ token: entry.token, n: entry.n, per: entry.per, form: entry.token, prefixed: false }]} tractates={tokensFile.tractates} frequent={entry.n > freqLimit} />
          </>;
        })() : !item ? <p className="lwHint">Выберите статью слева. Здесь будут сама статья, статистика и контексты из текста.</p> : <>
          <div className="lwTitle"><h2 dir="rtl" lang="he">{item.lemma}</h2><span className={`lwBadge ${item.row.status}`}>{item.row.status === "draft" ? "черновик" : "опубликовано"}</span><span className={`lwBadge ${item.checked ? "checked" : "unchecked"}`}>{item.checked ? `проверено ${item.checked}` : "не проверено"}</span></div>
          <p className="lwSub">{item.row.kind === "term" ? "термин" : item.row.kind === "abbr" ? "сокращение" : "слово"} · {String(item.row.payload.pos ?? "")} {item.row.payload.lang ? `· ${String(item.row.payload.lang)}` : ""} {item.row.payload.root ? `· корень ${String(item.row.payload.root)}` : ""}</p>
          <p className="lwSub">Группа: {item.group} · тематика: {item.theme} · пакет {sourceLabel(item.row.source)} · {item.row.provider || "—"} · правка {item.row.updatedAt.slice(0, 10)} · id {item.row.id}</p>
          <div className="lwActions">
            <button disabled={busy} onClick={() => setEditing(true)}>Править</button>
            {item.row.status === "draft" ? <button disabled={busy} onClick={() => void publishRows([{ kind: item.row.kind, id: item.row.id }], "publish", `Опубликовать «${item.lemma}»?`)}>Опубликовать</button> : <button disabled={busy} onClick={() => void publishRows([{ kind: item.row.kind, id: item.row.id }], "unpublish", `Вернуть «${item.lemma}» в черновики? Читатели перестанут её видеть.`)}>Вернуть в черновик</button>}
            {item.checked ? <button disabled={busy} onClick={() => void markChecked([item], false)}>Снять отметку «проверено»</button> : <button disabled={busy} className="lwOk" onClick={() => void markChecked([item], true, undefined, true)}>Проверено, дальше</button>}
            {item.row.status === "draft" && <button disabled={busy} className="lwDanger" onClick={() => void removeDraft(item)}>Удалить черновик</button>}
          </div>
          <section className="lwBlock lwArticle">
            <h3>Статья</h3>
            <ul>{(item.row.kind === "term" ? [String(item.row.payload.short ?? ""), String(item.row.payload.meaning ?? "")].filter(Boolean) : strings(item.row.payload.ru)).map((sense, index) => <li key={index}>{sense}</li>)}</ul>
            {item.row.payload.expand ? <p>= <span dir="rtl" lang="he">{String(item.row.payload.expand)}</span></p> : null}
            {item.row.payload.note ? <p className="lwNote">{String(item.row.payload.note)}</p> : null}
            {Array.isArray(item.row.payload.ctx) && item.row.payload.ctx.length > 0 ? <ul className="lwCtxSense">{(item.row.payload.ctx as { at: string; ru: string }[]).map((sense) => <li key={sense.at}><b>{sense.at}</b> — {sense.ru}</li>)}</ul> : null}
          </section>
          {item.row.kind === "term" ? <p className="lwHint">Для терминов-оборотов статистика и контексты не считаются: оборот ищется на листе по своим написаниям.</p> : <>
            <section className="lwBlock">
              <h3>Статистика</h3>
              <div className="lwNumbers">
                <div><b>{itemTotal}</b><span>встреч в Талмуде</span></div>
                <div><b>{pct(itemTotal)}%</b><span>доля всех слов</span></div>
                <div><b>{model.rank.get(item.key)}</b><span>место по частоте из {model.wordCount}</span></div>
                <div><b>{perTractate.length}</b><span>масехт, где встречается</span></div>
              </div>
              {itemTotal === 0 && <p className="lwWarn">В тексте нет ни одной формы этой статьи: проверьте написания.</p>}
              <h4>Формы</h4>
              <table className="lwForms"><tbody>
                {formStats.map((row) => <tr key={row.form}><td dir="rtl" lang="he">{row.form}</td><td>{row.n}</td><td>{row.prefixed ? `с приставкой ${row.prefixed}` : ""}</td><td className="lwWarn">{row.n === 0 ? "нет в тексте" : ""}{row.shared.length ? ` общая с: ${row.shared.slice(0, 3).join(", ")}` : ""}</td></tr>)}
              </tbody></table>
              <h4>По масехтам</h4>
              <div className="lwBars">
                {perTractate.slice(0, 12).map((entry) => <div key={entry.folder}><span>{trRu(entry.folder)}</span><i style={{ width: `${Math.max(2, 100 * entry.count / perTractate[0].count)}%` }} /><em>{entry.count}</em></div>)}
              </div>
            </section>
            <Contexts key={item.key} isTerm={false} onLoaded={setCtxTexts} hits={model.hits.get(item.key) ?? []} tractates={tokensFile.tractates} frequent={itemTotal > freqLimit} />
          </>}
        </>}
      </section>
    </div>
    {creating && <LexiconEditor create entry={creating.entry as { id: string }} kind={creating.kind} suggest={{ word: String(creating.entry.lemma), contexts: ctxTexts }} onClose={() => setCreating(null)} onSaved={() => { setMissingWord(""); void reload(); }} />}
    {editing && item && <LexiconEditor suggest={item.row.kind === "term" ? undefined : { word: item.lemma, contexts: ctxTexts }} entry={{ ...item.row.payload, id: item.row.id, kind: item.row.kind, draft: item.row.status === "draft", provider: item.row.provider }} kind={item.row.kind} onClose={() => setEditing(false)} onSaved={() => void reload()} />}
  </main>;
}
