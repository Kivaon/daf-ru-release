#!/usr/bin/env python3
"""
Заголовки справочника Штейнзальца «Терминология Талмуда» (א–ת, 719 заголовков), присланные пользователем:
analysis/terms/source/steinsaltz-headings.md. Хранятся только названия терминов, без определений и объяснений
(они защищены авторским правом).

  python3 scripts/term-list.py && python3 scripts/term-steinsaltz.py

Что делает: по каждому заголовку строит шаблон поиска, считает встречи в корпусе (public/text), сопоставляет с уже
имеющимися терминами (analysis/terms/terms-list.csv), добавляет недостающие (группа определяется по ключевым словам,
автоматически) и пересобирает terms-list.csv, steinsaltz-headings.csv и TERMS.md.
Подстановки: «{שם}» — любое имя или титул мудреца (из «ר׳ פלוני»); «…» — части одного сочетания в одной реплике, не подряд;
слова с апострофом (сокращения, «א׳», «ר׳») в поиске не участвуют.
"""
import csv, glob, json, os, re
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = os.path.join(ROOT, "analysis", "terms", "source", "steinsaltz-headings.md")
NIQQUD = re.compile(r"[֑-ׇ]")
NOT_LETTERS = re.compile(r"[^א-ת]")
CYR = re.compile(r"[Ѐ-ӿ]")
PREFIX = "דוכלבמשה"
TITLES = {"רב", "רבי", "רבא", "רבה", "שמואל", "אביי", "ריש", "רבינא", "רבן", "רבין", "אבא", "אמי", "אסי", "יוחנן", "יהודה", "שמעון", "מאיר", "יוסי", "אליעזר", "עקיבא", "הונא", "נחמן", "חסדא", "פפא", "אשי", "זירא"}
def letters(word): return NOT_LETTERS.sub("", NIQQUD.sub("", word))

GROUPS = [  # (группа, ключевые слова) — порядок важен, первая подошедшая выигрывает
 ("Вопросы", ["מאי", "מנא", "מהו", "למה", "אמאי", "הכי", "היכי", "היכא", "מנין", "אלמה", "איבעיא", "בעי", "בעיא", "מנלן", "אהייא", "אימתי", "כיצד", "לאפוקי", "לאתויי", "למעוטי", "ממאי", "מהיכא"]),
 ("Возражения и доводы", ["אי", "אלא", "והא", "מיתיבי", "איתיביה", "קשיא", "תיובתא", "אתקפתא", "פירכא", "מפרך", "רמי", "ורמינהו", "פריך", "בורכא", "אטו", "אדרבא", "מתקיף", "תיקו", "פשיטא", "לימא", "נימא", "אילימא"]),
 ("Выводы и приёмы толкования", ["תלמוד", "יכול", "אין לי אלא", "קל", "הצד", "נאמר", "אל תקרי", "לרבות", "למעט", "מלמד", "שומע", "גזירה", "היקש", "אסמכתא", "מנין", "דרש", "קרא", "כתיב", "כתוב", "בנין", "דון", "ריבוי", "מיעוט", "גלי", "גמרינן"]),
 ("Разведение случаев и мнений", ["פליגי", "קמיפלגי", "פלוגתא", "אליבא", "סבר", "סבירא", "קסבר", "תנאי", "כולי עלמא", "חד אמר", "לישנא", "מחלוקת", "איכא בינייהו", "מאי בינייהו", "כאן", "הא ", "בדר׳", "כי פליגי", "לא פליגי", "פלוג"]),
 ("Введение речи и источники", ["אמר", "אמרי", "אמרינן", "תנא", "תני", "תניא", "תנן", "מתניתין", "מתניתא", "ברייתא", "בריתא", "מתני", "איתמר", "משמיה", "משום", "משמא", "שמעתא", "גמרא", "גמירי", "אתא לקמיה", "בדיק", "שלחו", "שמעתי", "שאל", "תנאי", "קתני", "דבי", "רבנן", "רבי", "רב", "חכמים", "מר", "אמורא", "מערבא"]),
 ("Галахические и храмовые обороты", ["הלכה", "הלכתא", "דאורייתא", "לכתחילה", "בדיעבד", "דיעבד", "גזירה", "דין", "דבר תורה", "חיישינן", "קיימא לן", "נקטינן", "מעשה", "עובדא", "קי״ל", "קיום"]),
]
def classify(tokens_text):
    for name, keys in GROUPS:
        for key in keys:
            if key in tokens_text or any(key == w for w in tokens_text.split()):
                return name
    return "Логические переходы и пояснения"

def parse_headings():
    heads = []
    for line in open(SOURCE, encoding="utf-8"):
        m = re.match(r"^\d+\.\s+(.*\S)\s*$", line)
        if m:
            heads.append(m.group(1))
    return heads

def build_patterns(raw):
    """Список вариантов шаблона: основной и варианты из скобок (напр. «אזדא לטעמיה (אזדו לטעמייהו)»)."""
    text = NIQQUD.sub("", CYR.sub("", raw)).replace("...", "…")
    text = re.sub(r"\(\s*\)", "", text)
    inner = re.findall(r"\(([^)]*)\)", text)
    main = re.sub(r"\([^)]*\)", " ", text)
    variants = []
    if letters(main):
        variants.append(main)
    for group in inner:
        if len(letters(group)) > 2 and "'" not in group and "״" not in group and '"' not in group and "׳" not in group:
            if not letters(main):
                variants.append(group)
            else:
                # вариант в скобках заменяет основной целиком только если выглядит как отдельное выражение (≥ 2 слов или ≥ 5 букв)
                if len(group.split()) >= 2 or len(letters(group)) >= 5:
                    variants.append(group)
    out = []
    for variant in variants or [text]:
        variant = variant.split(",")[0]
        variant = re.sub(r"[?!:;]", " ", variant)
        variant = re.sub(r"(ר׳|רב|ר')\s+(פלוני|אלמוני)", " {שם} ", variant)
        variant = re.sub(r"(פלוני|אלמוני)", " {שם} ", variant)
        parts = []
        for chunk in variant.split("…"):
            seq = []
            for word in chunk.split():
                if word == "{שם}":
                    if not seq or seq[-1] != "{שם}": seq.append("{שם}")
                    continue
                if "׳" in word or "'" in word or '"' in word or "״" in word:
                    continue
                w = letters(word)
                if len(w) >= 2: seq.append(w)   # одиночные буквы — это приставки-заглушки («ב…», «ד…»)
            if seq: parts.append(seq)
        if parts and parts not in out:
            out.append(parts)
    return out or [[]]

def eq(word, token):
    if token == "{שם}":
        return word in TITLES or (len(word) > 2 and word[0] in PREFIX and word[1:] in TITLES)
    return word == token or (len(word) > 2 and word[0] in PREFIX and word[1:] == token)

def key_of(parts): return " ".join(" ".join(p) for p in parts)

def main():
    segments, index = [], defaultdict(set)
    for path in sorted(glob.glob(os.path.join(ROOT, "public", "text", "*", "*.json"))):
        tractate = os.path.basename(os.path.dirname(path)).replace("_", " ")
        side = os.path.basename(path)[:-5]
        data = json.load(open(path, encoding="utf-8"))
        for number, text in enumerate(data["segs"], 1):
            words = [w for w in (letters(x) for x in text.split()) if w]
            if words:
                n = len(segments)
                segments.append((tractate, f"{side}:{number}", words, text))
                for w in set(words):
                    index[w].add(n)
                    if len(w) > 2 and w[0] in PREFIX: index[w[1:]].add(n)
    terms_path = os.path.join(ROOT, "analysis", "terms", "terms-list.csv")
    existing = list(csv.DictReader(open(terms_path, encoding="utf-8")))
    ex_keys = {}
    for r in existing:
        parts = [[letters(w) for w in p.split() if letters(w)] for p in re.sub(r"\([^)]*\)", " ", r["термин"]).split("…") if p.strip()]
        ex_keys[key_of(parts)] = r
        r.setdefault("штейнзальц", "")
    heads, new_rows, seen_new = [], [], set()
    for raw in parse_headings():
        variants = [v for v in build_patterns(raw) if v] or [[]]
        parts = variants[0]
        count, tracts, example, found = 0, set(), None, set()
        for variant in variants:
            words = [t for seq in variant for t in seq if t != "{שם}"]
            if not words:
                continue
            rare = min(words, key=lambda w: len(index.get(w, ())))
            for n in sorted(index.get(rare, ())):
                if n in found:
                    continue
                tractate, ref, ws, text = segments[n]
                start, ok = 0, True
                for seq in variant:
                    hit = None
                    for i in range(start, len(ws) - len(seq) + 1):
                        if all(eq(ws[i + j], seq[j]) for j in range(len(seq))):
                            hit = i; break
                    if hit is None:
                        ok = False; break
                    start = hit + len(seq)
                if ok:
                    found.add(n); count += 1; tracts.add(tractate)
                    if example is None or (25 < len(text) < len(example[2])):
                        example = (tractate, ref, text)
        words = [t for seq in parts for t in seq if t != "{שם}"]
        k = key_of(parts)
        known = k in ex_keys
        shown = NIQQUD.sub("", raw)
        shown = CYR.sub("", shown).strip()
        heads.append({"№": len(heads) + 1, "заголовок": raw, "шаблон поиска": k, "реплик": count, "трактатов": len(tracts),
                      "был в списке": "да" if known else "нет",
                      "примечание": "" if count else ("нет в корпусе Вавилонского Талмуда (иерусалимская или редкая форма)" if words else "шаблон без слов"),
                      "пример": f"{example[0]} {example[1]}" if example else ""})
        if known:
            ex_keys[k]["штейнзальц"] = "да"
        elif k and k not in seen_new:
            seen_new.add(k)
            new_rows.append({"тип": classify(shown.replace("…", " ")) + " (из справочника Штейнзальца, группа определена автоматически)", "термин": shown, "значение (рабочее)": "",
                             "реплик": count, "трактатов": len(tracts), "штейнзальц": "да",
                             "пример": f"{example[0]} {example[1]}" if example else "", "текст примера": example[2][:150] if example else ""})
    fields = ["тип", "термин", "значение (рабочее)", "реплик", "трактатов", "штейнзальц", "пример", "текст примера"]
    with open(terms_path, "w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields, extrasaction="ignore")
        writer.writeheader(); writer.writerows(existing); writer.writerows(new_rows)
    with open(os.path.join(ROOT, "analysis", "terms", "steinsaltz-headings.csv"), "w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(heads[0].keys()))
        writer.writeheader(); writer.writerows(heads)
    groups = {}
    for r in existing + new_rows:
        groups.setdefault(r["тип"], []).append(r)
    total = len(existing) + len(new_rows)
    lines = ["# Список терминов и формул Талмуда (рабочий)", "",
             f"Всего терминов: {total}. «Реплик» — число реплик Гемары в снимке (81 тыс.), где термин встречается; «Штейнзальц» — заголовок есть в справочнике "
             "«Терминология Талмуда» (719 заголовков; определения в проект не заносятся, они защищены авторским правом). Группы терминов из справочника определены автоматически и требуют просмотра.", ""]
    for kind, items in groups.items():
        lines += [f"## {kind} ({len(items)})", "", "| Термин | Значение (рабочее) | Реплик | Трактатов | Штейнзальц |", "|---|---|---:|---:|:-:|"]
        for r in sorted(items, key=lambda x: -int(x["реплик"])):
            lines.append(f'| {r["термин"]} | {r.get("значение (рабочее)", "")} | {r["реплик"]} | {r["трактатов"]} | {r.get("штейнзальц", "")} |')
        lines.append("")
    lines += ["## Что дальше", "",
              "1. Просмотреть автоматическое распределение по группам и нулевые строки (иерусалимские и редкие формы).",
              "2. Сверить с терминологическими разделами свободных источников (Бахер, Мильцинер, Хаес, Еврейская энциклопедия Брокгауза и Ефрона).",
              "3. Для каждого термина написать русское объяснение (определение, когда встречается, пример из нашего текста) своими словами; чужие объяснения не копируются.",
              "4. Формат статьи формулы: фраза, перевод, объяснение, варианты написания, примеры (`public/lexicon/formulas-*.json`).", ""]
    open(os.path.join(ROOT, "analysis", "terms", "TERMS.md"), "w", encoding="utf-8").write("\n".join(lines))
    zero = [h for h in heads if h["реплик"] == 0]
    print(f"заголовков: {len(heads)}; уже были: {sum(1 for h in heads if h['был в списке']=='да')}; добавлено новых строк: {len(new_rows)}; нулевых: {len(zero)}")
    print("всего терминов в списке:", total)
    for kind, items in groups.items(): print(f"  {kind[:60]}: {len(items)}")

main()
