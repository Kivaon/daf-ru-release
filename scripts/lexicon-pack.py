#!/usr/bin/env python3
"""
Пакет основ для составления словарных статей: основы по убыванию частоты (analysis/frequency/top-stems.csv),
их написания и огласовки (top-forms.csv) и по два коротких примера из текста (снимок public/text).

  python3 scripts/lexicon-pack.py --from 1 --to 40 --out analysis/lexicon/pack-001.json
"""
import argparse, csv, glob, json, os, re, random

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FREQ = os.path.join(ROOT, "analysis", "frequency")
NIQQUD = re.compile(r"[֑-ׇ]")
LETTERS = re.compile(r"[^א-ת]")

def letters(word):
    return LETTERS.sub("", NIQQUD.sub("", word))

def load_stems(first, last):
    rows = []
    with open(os.path.join(FREQ, "top-stems.csv"), encoding="utf-8") as handle:
        for row in csv.DictReader(handle):
            rank = int(row["ранг"])
            if first <= rank <= last:
                rows.append({"rank": rank, "stem": row["стем"], "count": int(row["встреч"]), "cum_pct": float(row["накопл_%"])})
    return rows

def load_forms():
    by_stem = {}
    with open(os.path.join(FREQ, "top-forms.csv"), encoding="utf-8") as handle:
        for row in csv.DictReader(handle):
            by_stem.setdefault(row["стем"], []).append({"form": row["написание"], "count": int(row["встреч"]), "vocalized": row["огласованные_формы"]})
    return by_stem

def segment_index():
    """слово без огласовок -> список (трактат, ref, число слов, текст) коротких реплик"""
    index = {}
    for path in sorted(glob.glob(os.path.join(ROOT, "public", "text", "*", "*.json"))):
        tractate = os.path.basename(os.path.dirname(path)).replace("_", " ")
        side = os.path.basename(path)[:-5]
        with open(path, encoding="utf-8") as handle:
            data = json.load(handle)
        for number, text in enumerate(data["segs"], 1):
            words = text.split()
            if not text or len(words) > 16 or len(words) < 4:
                continue
            for word in set(letters(w) for w in words):
                index.setdefault(word, []).append((tractate, f"{side}:{number}", len(words), text))
    return index

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--from", dest="first", type=int, default=1)
    parser.add_argument("--to", dest="last", type=int, default=40)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    random.seed(7)
    stems, forms, index = load_stems(args.first, args.last), load_forms(), segment_index()
    pack = []
    for item in stems:
        own = forms.get(item["stem"], [])[:12]
        examples, used = [], set()
        for form in own:
            pool = [row for row in index.get(letters(form["form"]), []) if row[0] not in used]
            if pool:
                tractate, ref, _, text = random.choice(pool)
                examples.append({"at": f"{tractate} {ref}", "text": text, "form": letters(form["form"])})
                used.add(tractate)
            if len(examples) >= 2:
                break
        pack.append({**item, "forms": [{"form": letters(f["form"]), "count": f["count"], "vocalized": f["vocalized"]} for f in own[:8]], "examples": examples})
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as handle:
        json.dump({"from": args.first, "to": args.last, "stems": pack}, handle, ensure_ascii=False, indent=1)
    print(f"основ: {len(pack)}, с примерами: {sum(1 for p in pack if p['examples'])}")

main()
