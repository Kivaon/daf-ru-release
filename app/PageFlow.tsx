"use client";
import { useRef } from "react";
import { flowProgress, type FlowItem } from "./pageFlowModel";
import { coarsePointer, createTapTracker } from "./doubleTap";

type Props = {
  label: string;
  items: FlowItem[];
  /** false, пока данные листа ещё загружаются. */
  ready: boolean;
  error?: boolean;
  onSelect: (ref: string) => void;
  /** Двойной щелчок (на сенсорном экране двойной тап) по фразе: открыть статью этой реплики. */
  onOpen?: (ref: string) => void;
};

/** Перевод всей стороны листа сплошным текстом; перевод выбранной реплики выделен. */
export default function PageFlow({ label, items, ready, error, onSelect, onOpen }: Props) {
  const taps = useRef(createTapTracker());
  // Выбор реплики (в PDF, в тексте, кнопками) никогда не прокручивает перевод: куда смотреть, решает читатель.
  const progress = flowProgress(items);
  return <section className="pageFlow" aria-label={`Перевод листа ${label}`}>
    <div className="pageFlowHead"><span>{label}</span><b>Перевод листа</b>{ready && !error && progress.total > 0 && <i>{progress.done} из {progress.total} реплик</i>}</div>
    {error ? <p className="pageFlowNote" role="alert">Не удалось загрузить переводы листа.</p>
      : !ready ? <p className="pageFlowNote" role="status">Загружаем переводы листа…</p>
      : <p className="pageFlowText">{items.map((item) => {
        const pick = () => onSelect(item.ref);
        // на сенсорном экране двойной щелчок не приходит, поэтому два быстрых касания считаются здесь
        const tapped = (event: React.MouseEvent) => { pick(); if (onOpen && coarsePointer() && taps.current.register({ t: Date.now(), x: event.clientX, y: event.clientY })) onOpen(item.ref); };
        const key = (event: React.KeyboardEvent) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); pick(); } };
        return <span key={item.ref} data-ref={item.ref} role="button" tabIndex={0} aria-pressed={item.selected} aria-label={`Реплика ${item.number}`} className={`flowItem${item.selected ? " selected" : ""}${item.translation === null ? " untranslated" : ""}`} onClick={tapped} onDoubleClick={() => { if (onOpen) { pick(); onOpen(item.ref); } }} onMouseDown={(event) => { if (event.detail > 1) event.preventDefault(); }} onKeyDown={key}>
          <sup>{item.number}</sup>
          {item.translation ?? <>
            <bdi lang="he" dir="rtl" className="flowOriginal">{item.original}</bdi> <small>нет перевода</small>
          </>}{" "}
        </span>;
      })}</p>}
  </section>;
}
