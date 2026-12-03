#!/usr/bin/env python3
"""Озвучка фильма «Как мне…?» (app/data/howto.json -> public/howto/voice/<глава>-<шаг>.mp3).

Голос и чистка текста — те же, что у TBOX (BIN/TBOX/tbox_gen_speech.py, edge-tts): параметры голоса из
_config/tconfig.txt (DEFAULT_VOICE_RU, DEFAULT_TTS_RATE/PITCH/VOLUME), замены и числа словами из
_config/tbox_speech_voc_ru.txt, лишние знаки (кавычки, скобки, обратный слэш) не читаются. Из tconfig.txt
берутся только эти четыре ключа; остальное (секреты) не читается.

Знаки в тексте шага (поле say):
  |    пауза 0,6 с;  ||  пауза 1,2 с;  |||  пауза 1,8 с  (0,6 с на каждый знак)
  @    момент «нажатия» мыши в анимации (по умолчанию нажатие в начале шага); в речь не попадает.
Текст режется на куски по этим знакам, каждый озвучивается отдельно, между ними вставляется тишина;
итог — один mp3 на шаг, а время знака @ записывается в manifest.json (cue).

Запуск (из корня репозитория daf-ru-release):
  /Users/kivaonmac/Documents/AI_Lab/BIN/venv/bin/python scripts/howto-voice.py [--force]
Файлы с неизменившимся текстом и голосом пропускаются (public/howto/voice/manifest.json).
"""
from __future__ import annotations

import argparse
import asyncio
import re
import tempfile
import hashlib
import json
import sys
from pathlib import Path

AI_LAB = Path("/Users/kivaonmac/Documents/AI_Lab/BIN")
sys.path.insert(0, str(AI_LAB / "TBOX"))
import edge_tts  # noqa: E402
import tbox_gen_speech as tts  # noqa: E402  (только функции; main() не вызывается)

from pydub import AudioSegment  # noqa: E402

PAUSE_MS = 600
PAUSE_BETWEEN = 10.0
ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "app" / "data" / "howto.json"
OUT = ROOT / "public" / "howto" / "voice"
WANTED = ("DEFAULT_VOICE_RU", "DEFAULT_TTS_RATE", "DEFAULT_TTS_PITCH", "DEFAULT_TTS_VOLUME")


def read_voice_settings() -> dict[str, str]:
    found: dict[str, str] = {}
    for raw in (AI_LAB / "_config" / "tconfig.txt").read_text(encoding="utf-8").splitlines():
        line = raw.split("#", 1)[0].strip()
        if "=" not in line:
            continue
        key, value = line.split("=", 1)
        if key.strip() in WANTED:
            found[key.strip()] = value.strip()
    return found


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--pause", type=float, default=10.0, help="секунд между запросами к сервису (по умолчанию 10)")
    parser.add_argument("--force", action="store_true", help="озвучить заново, даже если текст не менялся")
    args = parser.parse_args()
    global PAUSE_BETWEEN
    PAUSE_BETWEEN = args.pause

    settings = read_voice_settings()
    voice = settings.get("DEFAULT_VOICE_RU", "ru-RU-DmitryNeural")
    rate = settings.get("DEFAULT_TTS_RATE", "+0%")
    pitch = settings.get("DEFAULT_TTS_PITCH", "+0Hz")
    volume = settings.get("DEFAULT_TTS_VOLUME", "+0%")
    print(f"Голос: {voice}, скорость {rate}, pitch {pitch}, громкость {volume}")

    voc = tts.load_voc(AI_LAB / "_config" / "tbox_speech_voc_ru.txt")
    tts.UNITS, tts.TENS, tts.HUNDREDS, tts.UNITS_FEM, tts.SCALES = tts.build_number_tables(voc)
    replacements = voc.get("replacements", {})

    OUT.mkdir(parents=True, exist_ok=True)
    tts.configure_audio_tools(require=True)
    manifest_path = OUT / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.is_file() else {}
    chapters = json.loads(SCRIPT.read_text(encoding="utf-8"))["chapters"]
    made = skipped = 0
    pending: list[tuple[dict, int, dict]] = [(chapter, index, step) for chapter in chapters for index, step in enumerate(chapter["steps"])]
    for round_number in range(1, 5):
        failed: list[tuple[dict, int, dict]] = []
        for chapter, index, step in pending:
            name = f"{chapter['id']}-{index}.mp3"
            fingerprint = hashlib.sha1(f"{voice}|{rate}|{pitch}|{volume}|{step['say']}".encode()).hexdigest()
            known = manifest.get(name)
            if not args.force and isinstance(known, dict) and known.get("hash") == fingerprint and (OUT / name).is_file():
                skipped += 1
                continue
            audio = AudioSegment.empty()
            cue: int | None = None
            try:
                for part in re.split(r"(\|+|@)", step["say"]):
                    if not part.strip():
                        continue
                    if part == "@":
                        cue = len(audio)
                    elif part.startswith("|"):
                        audio += AudioSegment.silent(duration=PAUSE_MS * len(part))
                    else:
                        spoken = tts.clean_text_for_tts(part, replacements=replacements, language="RU")
                        if spoken:
                            audio += await synthesize(spoken, voice, rate, pitch, volume)
            except RuntimeError as exc:
                print(f"  ✗ {name}: сервис отказал, вернусь к шагу позже ({str(exc)[:80]})")
                failed.append((chapter, index, step))
                continue
            audio.export(OUT / name, format="mp3", bitrate="96k")
            manifest[name] = {"hash": fingerprint, "ms": len(audio), **({"cue": cue} if cue is not None else {})}
            made += 1
            manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
            print(f"  ✓ {name}: {len(audio) / 1000:.1f} с  {step['say']}")
        pending = failed
        args.force = False
        if not pending:
            break
        print(f"Круг {round_number}: не озвучено {len(pending)}, пауза 20 с и ещё раз")
        await asyncio.sleep(20)
    print(f"Готово: озвучено {made}, пропущено {skipped}, не удалось {len(pending)}")


async def synthesize(text: str, voice: str, rate: str, pitch: str, volume: str) -> AudioSegment:
    """Один кусок текста -> AudioSegment. Сервис иногда обрывает соединение: повторяем 3 раза, дальше шаг откладывается."""
    last: Exception | None = None
    for attempt in range(3):
        try:
            with tempfile.TemporaryDirectory() as tmp:
                path = Path(tmp) / "part.mp3"
                await edge_tts.Communicate(text=text, voice=voice, rate=rate, pitch=pitch, volume=volume).save(str(path))
                if path.stat().st_size > 0:
                    await asyncio.sleep(PAUSE_BETWEEN)  # сервис ограничивает частоту запросов
                    return AudioSegment.from_mp3(path)
        except Exception as exc:  # noqa: BLE001
            last = exc
        await asyncio.sleep(3 + attempt * 3)
    raise RuntimeError(f"Не удалось озвучить: {text!r}: {last}")


if __name__ == "__main__":
    asyncio.run(main())
