"use client";

import { useEffect, useRef } from "react";
import { DICT_OPTIONS, type DictSettings } from "./dictSettings";

type Props = { dict: DictSettings; onDictChange: (settings: DictSettings) => void };

/** Пункт меню «Настройки» и окно с настройками: зонами (сейчас «Словарь»; «Вид» остаётся отдельной кнопкой над текстом). */
export default function SettingsMenu({ dict, onDictChange }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const previousOverflow = useRef<string | null>(null);
  const restoreScroll = () => {
    if (previousOverflow.current !== null) {
      document.body.style.overflow = previousOverflow.current;
      previousOverflow.current = null;
    }
  };
  useEffect(() => restoreScroll, []);
  const open = () => {
    dialog.current?.showModal();
    previousOverflow.current = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  };

  return <>
    {/* класс aboutProjectButton: меню остаётся открытым, пока открыто окно (как у «О проекте») */}
    <button className="aboutProjectButton settingsButton" onClick={open} aria-haspopup="dialog">НАСТРОЙКИ</button>
    <dialog ref={dialog} className="aboutProjectDialog settingsDialog" aria-labelledby="settings-title" onClose={restoreScroll} onClick={event => {
      if (event.target === event.currentTarget) {
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) event.currentTarget.close();
      }
    }}>
      <header className="aboutProjectHeader">
        <div><span>Daf-Ru</span><h1 id="settings-title">Настройки</h1></div>
        <button autoFocus onClick={() => dialog.current?.close()} aria-label="Закрыть окно «Настройки»">×</button>
      </header>
      <div className="aboutProjectContent settingsContent">
        <section className="settingsZone" aria-labelledby="settings-dict">
          <h2 id="settings-dict">Словарь</h2>
          <p className="settingsLabel" id="settings-dict-open">Показывать статью (на компьютере)</p>
          <div className="settingsRadios" role="radiogroup" aria-labelledby="settings-dict-open">
            {DICT_OPTIONS.map((option) => <label key={option.value}>
              <input type="radio" name="dict-open" value={option.value} checked={dict.open === option.value} onChange={() => onDictChange({ open: option.value })} />
              {option.label}
            </label>)}
          </div>
        </section>
      </div>
    </dialog>
  </>;
}
