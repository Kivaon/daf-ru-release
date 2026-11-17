#!/usr/bin/env python3
"""Читаемый вид статей-формул для просмотра: public/lexicon/formulas-*.json → analysis/terms/pilot/PILOT.md"""
import glob, json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
lines = ["# Статьи-формулы (пилот и пакет 2, черновик)", "",
         "Тексты написаны для проекта по разбору корпуса и общему знанию терминологии; справочник Штейнзальца как источник текста не использовался. "
         "Примеры — реальные реплики из нашего текста (адрес указан), переводы черновые. Статус «спорно: сверить» — нужна проверка редактором.", ""]
for path in sorted(glob.glob(os.path.join(ROOT, "public", "lexicon", "formulas-*.json"))):
    data = json.load(open(path, encoding="utf-8"))
    for e in data["entries"]:
        lines += [f"## {e['phrase']} — {e['short']}", "", f"*Группа: {e['group']}. Статус: {e['review']}.*", "",
                  f"**Значение.** {e['meaning']}", "", f"**Что это сообщает в рассуждении.** {e['role']}", "", f"**Схема.** {e['scheme']}", "", "**Примеры из текста.**", ""]
        for x in e["examples"]:
            lines += [f"- {x['at']}: **{x['he']}**  ", f"  *{x['ru']}*", ""]
        lines += [f"**Чем отличается от похожих.** {e['contrast']}", "", f"**См. также.** {', '.join(e['see'])}", ""]
open(os.path.join(ROOT, "analysis", "terms", "pilot", "PILOT.md"), "w", encoding="utf-8").write("\n".join(lines))
print("готово")
