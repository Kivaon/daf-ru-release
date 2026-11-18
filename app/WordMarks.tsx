"use client";
import { useEffect, useState } from "react";
import type { WordBox } from "./wordAtPoint";

/**
 * Метки на странице, пока открыта карточка: голубая подсветка всего оборота и янтарная — кликнутого слова.
 * Координаты экранные, поэтому при прокрутке и изменении окна метки убираются (карточка остаётся).
 */
export function WordMarks({ word, phrase }: { word: WordBox; phrase?: WordBox[] }) {
  const [alive, setAlive] = useState(true);
  useEffect(() => {
    setAlive(true);
    const off = () => setAlive(false);
    window.addEventListener("scroll", off, true);
    window.addEventListener("resize", off);
    window.addEventListener("wheel", off, { passive: true });
    return () => { window.removeEventListener("scroll", off, true); window.removeEventListener("resize", off); window.removeEventListener("wheel", off); };
  }, [word, phrase]);
  if (!alive) return null;
  const place = (box: WordBox) => ({ left: box.left, top: box.top, width: box.width, height: box.height });
  return <div className="wordMarks" aria-hidden="true">
    {phrase?.map((box, index) => <span key={index} className="markPhrase" style={place(box)} />)}
    <span className="markWord" style={place(word)} />
  </div>;
}
