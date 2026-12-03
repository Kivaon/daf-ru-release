"use client";

import { useEffect, useRef } from "react";

export default function AboutProject() {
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
    <button className="aboutProjectButton" onClick={open} aria-haspopup="dialog">О ПРОЕКТЕ</button>
    <dialog ref={dialog} className="aboutProjectDialog" aria-labelledby="about-project-title" onClose={restoreScroll} onClick={event => {
      if (event.target === event.currentTarget) {
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) event.currentTarget.close();
      }
    }}>
      <header className="aboutProjectHeader">
        <div><span>Daf-Ru</span><h1 id="about-project-title">О проекте</h1></div>
        <button autoFocus onClick={() => dialog.current?.close()} aria-label="Закрыть окно «О проекте»">×</button>
      </header>
      <div className="aboutProjectContent">
        <section className="aboutProjectIntro"><h2>Что такое Daf-Ru</h2>
          <p>Daf-Ru — база знаний для изучающих Талмуд. Она помогает русскоязычным ученикам разобраться с текстом Гемары и комментариями Раши, Тосфот, чтобы полноценно изучать Гемару с преподавателем или хаврутой.</p>
        </section>
        <p className="aboutProjectLead">Daf-Ru не заменяет изучение Гемары. Он помогает к нему подготовиться.</p>
        <div className="aboutProjectColumns">
        <section><h2>Какую проблему мы решаем</h2>
          <p>Человек, свободно владеющий языком Гемары, ещё до углублённого разбора может прочитать текст и получить общее представление: о чём идёт речь, какой вопрос задаётся, что отвечает Гемара и к чему относятся комментарии.</p>
          <p>У иноязычного ученика этот предварительный этап часто отсутствует. Возникает разрыв понимания контекста: значительная часть усилий уходит на преодоление языкового барьера и попытку разобраться, о чём вообще идёт речь.</p>
        </section>
        <section><h2>Возможность самостоятельной подготовки</h2>
          <p>Daf-Ru поможет пройти нужный участок Гемары и получить связное представление о тексте, контексте и ходе обсуждения. К преподавателю или хавруте он приходит уже понимая, где находится в сугие и что обсуждается.</p>
          <p>Это даёт основу для самого изучения — вопросов, анализа, сопоставления мнений и углубления в текст.</p>
        </section>
        </div>
        <section className="aboutProjectMaterials"><h2>Что содержит база</h2>
          <ul><li>Оригинальный текст Гемары</li><li>Точный перевод на русский язык</li><li>Краткое объяснение, контекст и логику обсуждения</li><li>Связанные с выбранным фрагментом комментарии Раши, Тосфот и другие комментарии</li><li>Перевод и краткое пояснение каждого комментария</li></ul>
          <p>Пользователь выбирает нужное место в тексте и получает связанные с ним материалы. Оригинал всегда остаётся перед глазами.</p>
        </section>
        <footer className="aboutProjectFooter">
          <p>Предварительное понимание текста и контекста — основа для дальнейшего изучения с преподавателем или в хавруте.</p>
          <div className="aboutProjectContact"><span>Связаться с нами</span><a href="mailto:info@daf-ru.com">info@daf-ru.com</a></div>
          <div className="aboutProjectSite">
            <p>Daf-Ru — учебный проект Pitronot Group, 2026</p>
            <p>Версия 1.0 · Опубликовано <time dateTime="2026-12-01">01.12.2026</time></p>
            <p>Использованы материалы: <a href="https://www.sefaria.org" target="_blank" rel="noopener noreferrer">Sefaria</a> и <a href="https://dicta.org.il" target="_blank" rel="noopener noreferrer">Dicta</a> (огласовки; лицензия <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA</a>)</p>
          </div>
        </footer>
      </div>
    </dialog>
  </>;
}
