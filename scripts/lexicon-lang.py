#!/usr/bin/env python3
"""
Проставляет язык слова (поле lang: «иврит» / «арам.» / «оба») в файлах public/lexicon/core-*.json
и готовит SQL для базы (tmp/lexicon-lang/*.sql). Имена собственные язык не получают.

Правила: «арам.» — если в части речи сказано «арам.» (такая пометка убирается из pos, поле lang её заменяет),
если значение начинается с «(арам.)» без ивритского пояснения, либо слово в списке ARC ниже; «оба» — слова,
одинаковые в обоих языках (список BOTH); остальное — «иврит». Повторный запуск ничего не меняет.
  python3 scripts/lexicon-lang.py            # переписать файлы и собрать SQL
  python3 scripts/lexicon-lang.py --dry      # только счётчики
"""
import glob, json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LETTERS = re.compile(r"[^א-ת]")
ARC = set("""ליה הא מאי לה נמי הכי דלא להו האי אמרי דכתיב טעמא והא תניא תנא קאמר ואי הואי קתני מתני תנן גבי בעי דאי ודאי תימא
דלמא דריש הויין רחמנא תא בריה קמיה חדא פליגי בשלמא סיפא רישא מיהא אמינא סלקא מילי הוו לימא אתי דקא אילימא תרי דבי
פשיטא דילמא מילתא וכתיב תני בי למימר אידך קסבר נינהו איבעית אידי מיתיבי מיבעי איני בהו רמי בינייהו תרתי מנלן ומר דידיה
מתקיף דהא קמיפלגי בהא אבוה אליבא מרי הני מינה מיניה ביה היינו אתא הוי אתו קני אגב מכדי אימת קאמשמעלן מר רבנן ריש
דאורייתא עסקינן כולי דעתך ההוא קרא שנא דיעבד""".split())
BOTH = set("""לא רב הוא היא אתה אני כל אף אם או על מן עם בין עד גם כן אחר יד דם אלא בלא יהא תהא""".split())
# явные исправления: слово общее для языков или иврит, хотя в значении упомянут арамейский
FORCE = {"אמר": "оба", "בן": "иврит", "תרגום": "иврит", "שקל": "оба"}
def letters(s): return LETTERS.sub("", s)
def arc_marked(e):
    pos, ru0 = e.get("pos", ""), (e.get("ru") or [""])[0]
    if "арам" in pos: return True
    # «(арам.)» в значении — но не «арам. עבד — …» (там арамейский — пояснение к ивритскому слову)
    return bool(re.search(r"арам", ru0)) and not re.search(r"арам\.?:?\s*[א-ת]", ru0)
def lang_of(e):
    if e.get("pos", "").startswith("имя") or e.get("pos") == "сокращение": return None
    if letters(e["lemma"]) in FORCE: return FORCE[letters(e["lemma"])]
    if arc_marked(e) or letters(e["lemma"]) in ARC: return "арам."
    if letters(e["lemma"]) in BOTH: return "оба"
    return "иврит"
def clean_pos(pos):
    return re.sub(r"\s*\(арам\.?\)", "", pos).strip()
def main():
    dry = "--dry" in sys.argv
    counts = {"иврит": 0, "арам.": 0, "оба": 0, "без языка": 0}
    sql = []
    for path in sorted(glob.glob(os.path.join(ROOT, "public", "lexicon", "core-*.json"))):
        data = json.load(open(path, encoding="utf-8"))
        changed = False
        for e in data["entries"]:
            lang = lang_of(e)
            if lang is None: counts["без языка"] += 1; continue
            counts[lang] += 1
            pos = clean_pos(e.get("pos", ""))
            if e.get("lang") != lang or e.get("pos", "") != pos:
                # поле lang идёт сразу после pos
                items = list(e.items()); e.clear()
                for k, v in items:
                    if k == "lang": continue
                    e[k] = pos if k == "pos" else v
                    if k == "pos": e["lang"] = lang
                if "pos" not in e: e["lang"] = lang
                changed = True
            q = lambda s: "'" + s.replace("'", "''") + "'"
            sql.append(f"UPDATE lexicon_entries SET payload_json=json_set(json_set(payload_json,'$.lang',{q(lang)}),'$.pos',{q(pos)}) WHERE kind='word' AND id={q(e['id'])};")
        if changed and not dry:
            json.dump(data, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(counts)
    if not dry:
        out = os.path.join(ROOT, "tmp", "lexicon-lang"); os.makedirs(out, exist_ok=True)
        for old in glob.glob(os.path.join(out, "*.sql")): os.remove(old)
        for i in range(0, len(sql), 150):
            open(os.path.join(out, f"{i // 150 + 1:03d}.sql"), "w", encoding="utf-8").write("\n".join(sql[i:i + 150]) + "\n")
        print(f"SQL: {len(sql)} строк в {out}")
main()
