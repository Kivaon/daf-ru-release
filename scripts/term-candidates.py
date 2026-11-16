#!/usr/bin/env python3
"""
Кандидаты в «термины и формулы»: устойчивые сочетания слов Гемары (снимок public/text), без имён мудрецов.

  python3 scripts/term-candidates.py [--min2 60] [--out analysis/terms/candidates.csv]

Метод: сочетания из 2–5 слов считаются внутри реплик (границы реплик не пересекаются); берутся те, что встречаются
не реже порога и не менее чем в 10 трактатах (так отсеиваются обороты одного трактата); сочетания с именами мудрецов
и цепочками «бар / бен» исключаются. Каждому сочетанию присваивается тип по ключевым словам (эвристика, не
окончательная) и указывается, какие слова уже есть в словаре (public/lexicon/core-*.json).
"""
import argparse, csv, glob, json, os, re
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NIQQUD = re.compile(r"[֑-ׇ]")
NOT_LETTERS = re.compile(r"[^א-ת]")
PREFIXES = "דוכלבמשה"

def letters(word):
    return NOT_LETTERS.sub("", NIQQUD.sub("", word))

# слова, которые делают сочетание «именем» или частью цепочки имён
NAME_WORDS = set("""רבי רב רבן רבא רבה מר בר בן בריה בי ריש לקיש גמליאל שמעון יהודה יוחנן יוסי מאיר אליעזר עקיבא יהושע
אלעזר נחמן הונא חסדא פפא אשי אביי רבינא כהנא זירא ששת יצחק יעקב אבא אחא אסי אמי חייא חנינא ירמיה עולא רמי חמא משה דוד
ישמעאל נתן לוי שמואל יוסף ישראל אברהם אהרן שאול יונתן ברוך חנה""".split())

def is_name_word(word):
    if word in NAME_WORDS:
        return True
    if len(word) > 2 and word[0] in PREFIXES and word[1:] in NAME_WORDS:
        return True
    return False

KINDS = [
    ("цитата Писания", ["דכתיב", "שנאמר", "כתיב", "אמר קרא", "דכתיב", "נאמר", "תלמוד לומר", "הכתוב", "קרא"]),
    ("источник (Мишна, барайта)", ["תנן", "תניא", "תנו", "דתנן", "דתניא", "מתניתין", "והתניא", "והתנן", "קתני", "דקתני", "תנא"]),
    ("введение речи", ["אמר", "אמרי", "קאמר", "אמרינן", "אומר", "אומרים", "אמרו", "קאמרת"]),
    ("вопрос", ["מאי", "מנא", "מנין", "למה", "אמאי", "היכי", "היכא", "מהו", "איבעיא", "מנלן", "כיצד", "מי"]),
    ("возражение, довод", ["והא", "מיתיבי", "קשיא", "אלא", "אי", "ואי", "הואיל", "כיון", "שמא", "דילמא", "דלמא", "אלמא", "פשיטא", "בשלמא", "תיובתא", "איני"]),
    ("вывод, аргумент", ["קל וחומר", "וחומר", "גזירה שוה", "היקש", "מה", "ומה", "הוא הדין", "שמע מינה", "מכלל", "לרבות", "למעט", "פרט"]),
    ("разведение мнений", ["פליגי", "קמיפלגי", "סבר", "קסבר", "אליבא", "תנאי", "דעת"]),
    ("случай, пример", ["כגון", "במאי עסקינן", "עסקינן", "הכא", "התם", "כאן", "היינו", "הני מילי", "ליכא", "איכא"]),
]
def kind_of(words):
    text = " ".join(words)
    for name, keys in KINDS:
        for key in keys:
            if (" " in key and key in text) or key in words or any(w[1:] == key for w in words if len(w) > 2 and w[0] in PREFIXES):
                return name
    return "прочее"

def lexicon_forms():
    forms = set()
    for path in sorted(glob.glob(os.path.join(ROOT, "public", "lexicon", "*.json"))):
        data = json.load(open(path, encoding="utf-8"))
        for entry in data.get("entries", []):
            for form in entry["forms"] + [entry["lemma"]]:
                forms.add(letters(form))
    return forms

def covered(word, forms):
    if word in forms:
        return True
    return len(word) > 2 and word[0] in PREFIXES and word[1:] in forms

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--min2", type=int, default=60)
    parser.add_argument("--out", default=os.path.join(ROOT, "analysis", "terms", "candidates.csv"))
    args = parser.parse_args()
    segments = []  # (tractate, ref, words)
    for path in sorted(glob.glob(os.path.join(ROOT, "public", "text", "*", "*.json"))):
        tractate = os.path.basename(os.path.dirname(path)).replace("_", " ")
        side = os.path.basename(path)[:-5]
        data = json.load(open(path, encoding="utf-8"))
        for number, text in enumerate(data["segs"], 1):
            words = [w for w in (letters(x) for x in text.split()) if w]
            if len(words) >= 2:
                segments.append((tractate, f"{side}:{number}", words, text))
    print("реплик:", len(segments))
    thresholds = {2: args.min2, 3: max(30, args.min2 // 2), 4: max(25, args.min2 // 3), 5: max(20, args.min2 // 4)}
    counts, tracts, example = {}, {}, {}
    frequent = set()
    for n in range(2, 6):
        counter, tr, ex = Counter(), defaultdict(set), {}
        for tractate, ref, words, text in segments:
            for i in range(len(words) - n + 1):
                gram = tuple(words[i:i + n])
                if n > 2 and gram[:-1] not in frequent:
                    continue
                counter[gram] += 1
                tr[gram].add(tractate)
                if gram not in ex or (len(text) < len(ex[gram][2]) and len(text) > 20):
                    ex[gram] = (tractate, ref, text)
        for gram, count in counter.items():
            if count >= thresholds[n]:
                counts[gram], tracts[gram], example[gram] = count, len(tr[gram]), ex[gram]
                frequent.add(gram)
        print(f"{n}-грамм частых: {sum(1 for g in counts if len(g) == n)}")
    forms = lexicon_forms()
    rows = []
    for gram, count in counts.items():
        if tracts[gram] < 10:
            continue
        if any(is_name_word(w) for w in gram):
            continue
        # сочетание, целиком входящее в более длинное сочетание той же частоты, не показываем (берём самое длинное)
        rows.append((gram, count))
    # убрать вложенные: если есть более длинное с ≥ 80% встреч — короткое поглощено
    longer = defaultdict(list)
    for gram, count in rows:
        for n in range(2, len(gram)):
            for i in range(len(gram) - n + 1):
                longer[gram[i:i + n]].append(count)
    final = []
    for gram, count in rows:
        if any(c >= 0.8 * count for c in longer.get(gram, [])):
            continue
        words = list(gram)
        known = sum(1 for w in words if covered(w, forms))
        tractate, ref, text = example[gram]
        final.append({
            "термин": " ".join(words), "слов": len(words), "встреч": count, "трактатов": tracts[gram],
            "тип": kind_of(words), "слов в словаре": f"{known}/{len(words)}",
            "пример": f"{tractate} {ref}", "текст примера": text[:140],
        })
    final.sort(key=lambda r: (-r["встреч"], r["термин"]))
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(final[0].keys()))
        writer.writeheader()
        writer.writerows(final)
    kinds = Counter(r["тип"] for r in final)
    print(f"кандидатов: {len(final)}")
    for kind, number in kinds.most_common():
        print(f"  {kind}: {number}")

main()
