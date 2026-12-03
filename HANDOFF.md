## Актуальная точка входа — 2026-10-12

Сначала читать [HANDOFF-NEXT.md](../../HANDOFF-NEXT.md): v80 опубликована; новый формат нумерации согласован, но ещё не реализован. Документ содержит проверенные результаты, ограничения и следующие шаги. Уточнение пользователя: вести описание в Markdown Codex, не менять раздел сайта «О проекте».

# DAF-RU — состояние сессии 2026-10-04

## Продолжение

Не создавать новый проект. Сначала читать PROJECT.md и SPEC.md, проверять git status и актуальную версию Sites. Сайт: https://daf-ru.mffkk78khq.chatgpt.site; project_id — в .openai/hosting.json.

Основная папка: /Users/kivaonmac/Documents/Codex/2026-09-22/referenced-chatgpt-conversation-this-is-an.
Текущий выпуск готовится в существующем checkout: /Users/kivaonmac/Documents/Codex/2026-10-03/referenced-chatgpt-conversation-this-is-an/work/daf-ru-parser-release.
Основа выпуска — опубликованная версия 67, commit 6a9392d7ceef3d14f1324999eae7c8122624b03b. У основной папки HEAD d3df54e: перед будущей публикацией сверить удалённую ветку; не откатывать опубликованные изменения.

## Сделано

- Сохранён выпущенный парсер типографских кавычек, не восстанавливающий потерянный текст.
- Включены изменения предыдущего аудита: идентичность tractate+ref, различение ошибки чтения и отсутствия статьи, инструкция локальной БД, typecheck, документация.
- Добавлена «Подготовить весь лист» для editor/admin: личная очередь, полный оригинал, Раши/Тосафот обеих сторон составной реплики, копирование задания, частичный JSON-импорт и ручная проверка.
- Автосохранение приватного черновика через 1,8 секунды без публикации, включая исходный незаконченный ответ. Закрытие ждёт сохранения; при несохранённых изменениях вкладка предупреждает перед уходом.
- «Сохранить и дальше» атомарно дополняет все части и открывает следующий незавершённый пункт. Готовые статьи пропускаются; пропуск и выбор пункта сохраняются. Доступ с другого устройства — под тем же аккаунтом.
- Непустые опубликованные поля и исторические комментарии сохраняются. Конфликт версий очереди, конкурентная правка статьи, разные сохранённые объяснения/переводы или изменение состава не перезаписываются молча.
- Миграция 0003 только создаёт editor_batches. Прямой AI API не подключён.

## Проверка

35 тестов проходят: refs/импорт, приватность, восстановление, обе стороны composite, переход, отсутствие частичной публикации и конфликты. Проверены настоящие Sefaria Bekhorot 2a (12 пунктов) и Avodah Zarah 11b:12–12a:1. Локальный браузер: вставка → публикация → следующий пункт; 1 из 12; сохранение и восстановление некорректного JSON. Исправлено пересечение стилей очереди с основной навигацией. Тестовые статьи записывались исключительно в локальную БД через локальный QA proxy, который не входит в исходники выпуска.

## Ограничения / следующий этап

Границы composite остаются эвристикой; редактор видит предупреждение и полный исходник. Очередь фиксирует снимок Sefaria на старте. Нужны эталоны mapping PDF, история правок/рецензирование и перенос строгой проверки refs/защиты конкуренции в старый API одиночного редактора. Не переписывать накопленные материалы для решения этих задач.

## Выпуск

Опубликована версия 68, статус succeeded, commit 5628db89901cdcd004908bc98b4a4283026a45cc. Typecheck и production build прошли. Основная папка синхронизирована по изменённым файлам без изменения Git HEAD. Этот локальный итог выпуска добавлен после публикации; исходный снимок версии 68 содержит предрелизную запись. Резервные копии заменённых локальных файлов находятся в work/before-batch-sync рядом с release checkout.

## 2026-10-05 — закрывающие скобки

По примеру пользователя добавлено suggestClosingBrackets: только предложение суффикса, без автоматического изменения ответа или дописывания текста. Кнопка доступна в пакетном и одиночном импорте, включая ранее сохранённые повреждённые черновики. Добавлены проверки недостающих pages/document, скобок внутри строк и отказов при обрыве текста/значений. Публикация этого изменения следует после проверок.

Выпущено: версия 69, succeeded, commit 7920896f9d606aed9cd45df13039c3a24245a4e8. 38 тестов, typecheck и сборка прошли. Исходники синхронизированы в основную папку; её Git HEAD не изменён.

## 2026-10-05 — автоматическое восстановление и диагностика

Кнопки восстановления убраны. readModelResponse автоматически применяет безопасный суффикс, затем UI валидирует данные. responseDiagnostics сообщает ошибки на русском с позицией, фрагментом, путём и ref. Пакетный редактор восстанавливает старый сырой черновик и сохраняет результат; повторное автосохранение не должно применять сырой ответ поверх ручных изменений. Одиночный импорт использует общий importDraft, сохраняет существующие поля частичного ответа и исторические комментарии. Раздельные сообщения о повторном/чужом ref и типе поля. 42 теста и typecheck прошли до финальной сборки.

Выпущено: версия 70, succeeded, commit 4f20f35e80a76c52f2d90d565cca068a9cbb1812. 42 теста, typecheck и production build прошли. Основная папка синхронизирована без изменения её Git HEAD.

Цвета статусов очереди: Готово — зелёный #23733b, Черновик — коричневый #80502e, Подготовить — чёрный #000. Меняется только цвет надписи, логика статусов прежняя.

Цвета опубликованы: версия 71, succeeded, commit 2ddb6a641943ab4e85c1e24fa64d60e83ddb484e. Сборка прошла.

По уточнению со скриншотом увеличен именно шрифт статусов очереди: 14px вместо 11px, font-weight 600, line-height 1.4; цвета сохранены.

Размер и жирность статусов опубликованы: версия 72, succeeded, commit 78e69d9d34cf8a281433677e6729d8cda2b5a71e. Сборка прошла.

## 2026-10-05 — Карта перевода

Добавлен отдельный экран /translation-map с 37 трактатами и 5374 кликабельными ячейками существующих сторон. Прямоугольники имеют рамки даже при нулевом прогрессе, номера только в шапке; оси sticky внутри двухмерной прокрутки. Левые и общие итоги, точные пропорции, подсказки ячеек, обновление статистики. Переход на пустой Брахот 2b проверен в браузере: автоматически открылся пакет из 19 реплик.

Denominator: 81574 подтверждённых refs в Sefaria Wikisource; глобальный объём неполон из-за Shekalim и Nazir 33b, честно показано в UI. 129 доступных сторон Назира сохранены. Для составной статьи готовность проверяется на обеих сторонах; единица карты — физический ref, а не уникальный unit_ref. Черновики всех редакторов объединены по ref, без выдачи личного текста. Неполные опубликованные строки тоже розовые. Открытие пустого пакета не считается работой.

Миграция 0004 schema-only проверена и применена локально. SQL-агрегаты защищены editor/admin, анонимный API 401, reader 403. 48 тестов прошли; typecheck прошёл. Браузер подтвердил sticky top/left, scrollWidth16700 и 5374 ссылки. Локальные тестовые данные не переносить в production. Email и Ready for review не добавлялись. Публикация после окончательной сборки.

Карта опубликована: версия 73, succeeded, commit 021a8cecf7e9900d0594b3f8d060cb830aad023f. Typecheck и production build прошли. Основная папка синхронизирована по изменённым файлам без изменения Git HEAD.

## Mailjet notifications (2026-10-06)
- Recipient and confirmed sender: pitronot@proton.me. Server-only MAILJET_API_KEY / MAILJET_SECRET_KEY in Sites secrets; never copy to source or browser.
- Both single and batch publication atomically register a mail_jobs record before article writes. Initial article snapshot and canonical sorted refs deduplicate first completion, including composite units. Private drafts do not enqueue.
- Completion uses the translation-map source requirements (Gemara and all source Rashi/Tosafot). Previously complete articles are suppressed; future edits do not resend. No review status added.
- Worker waitUntil processes one due job per page/API visit. Errors do not undo article saves. Retries have backoff and run on later visits, not an unattended timer; if the site is idle, retries wait. Mailjet CustomCampaign + DeduplicateCampaign protect retries from duplicate delivery.
- Admin-only /notifications sends one deduplicated connection-test email; /api/notifications GET reports recent job states/errors without secrets. Provider acceptance does not prove inbox delivery.
- Verification: 52 tests passed, typecheck passed, local migration applied. Production build and Mailjet connection-test result recorded below after publication.

Release confirmed: live version 74, commit 3fe2568b83c192b2514f7e67fe98fdb374968623, Sites env revision 2, deployment appgdep_6ac419a87ff08191bf2b3ebb8ee27fb4 succeeded. Build passed. Production admin /notifications test POST accepted by Mailjet; UI displayed acceptance. Inbox delivery awaits user's observation. No article was created for this test. Original checkout synchronized (18 files), backup in current task work/before-mailjet-sync.

Sender changed at user request to kivaon@gmail.com; both sender addresses confirmed by user. Recipient remains pitronot@proton.me. Test campaign connection-test-gmail-v2 permits one fresh test without replaying existing article notifications. Prior inbox delivery NOT confirmed: user only found activation messages.

## 2026-10-10 — phone smart-quote recovery

Release prepared from live v75 in work/daf-ru-quotes-release. Deferred Sefaria/geometry WIP remains in work/daf-ru-parser-release and is NOT included.

Root cause: old parser only opened smart strings with “ and closed with ”. The phone response opens two translation values with ”. Recovery ran but failed; readModelResponse then reported the original input at column 2. Existing parser now recognizes either glyph at token boundaries and preserves internal paired smart quotes, guillemets and ASCII escapes. Strict JSON still returns before recovery.

Batch paste and old-draft adoption normalize recovered raw once before autosave, so reopening does not reapply raw over manual edits. Single import also uses the same readModelResponse → parseModelResponse → importDraft path.

Verification: 55 tests pass, typecheck passes. Exact tests/fixtures/chullin-105b-phone.txt passes parsing, schema, draft save/reopen and changeBatch publication. Local browser with actual Sefaria Chullin 105b: pasted exact fixture into item 9, all fields populated, clicked Save and next; status Ready, 1/19, moved to item 10. GET /api/articles confirms exact title/translation and two Rashi, zero Tosafot. Single-ref database storage flattens parts into translation (existing behavior), while parsed response retains parts.length=1 and pages.length=1. QA used isolated local DB only.

Published v76, succeeded, commit e9ef95c61c767a5748a1932e96202172320a0dca. Production build passed.

## 2026-10-10 — combined copy/paste recovery
Existing recovery now composes BOM/fence cleanup, outside-string whitespace normalization, smart quotes and safe closing suffix. Existing diagnostics walker rejects duplicate fields before import and identifies invisible syntax characters with code/position. Batch recovery notice is generalized. 61 tests and typecheck pass, including original and damaged Chullin fixtures through schema, draft save/reopen and real changeBatch publication with isolated SQLite. No new browser run in this follow-up; prior v76 UI path remains unchanged apart from notification wording. Deferred geometry WIP excluded.

## 2026-10-11 — Sefaria, PDF и Nazir (подготовка выпуска)

Продолжено с опубликованной v77 (9e4143fbffb8f4cb352c1c6c1789f256244cb135). Новый checkout существующего Sites: work/daf-ru-release в задаче 2026-10-11. Соседний work/daf-ru был во время паузы оформлен как GitHub backup; не менять его remote/историю. Старый WIP сохранён в work/wip-preserved и исходной папке parser-release.

Исправления JSON v77 оставлены без изменений. Sefaria refs/полные тексты отделены от геометрии PDF; добавлен выбор любой реплики, PDF показывается при отсутствии Гемары и при ошибке получения источников. Ошибка текстового слоя не препятствует рендеру. Единый обработчик связей учитывает диапазоны через стороны, отклоняет неполный ответ. Исправлен Node JSON import attribute.

Nazir 33a: 2 реплики, 2 Раши к 33a:1, 1 Тосафот к 33a:2. Nazir 33b: подтверждённо нет Гемары. Печатные продолжения доступны отдельно по полным текстам и ссылкам на исходные статьи; 31b:3:1 пересекает 33a/33b. В список WIP добавлены проверенные вхождения 34a:4:1 на 33a, 31b:10:1 и 32a:9:1 на 33b. Связи нельзя выводить из номера печатной стороны. Указатель не претендует на охват всего корпуса. Пустая очередь не создаётся, 0/0 не становится готовностью. Source-only кэш требований карты до 2026-10-10T22:00Z перепроверяется.

Аудит текущей БД: 64 строки articles в 7 трактатах (старый список был 43), ожидаемые/фактические 150 Раши и 31 Тосафот. Пропущенных/посторонних refs, дублей и пустых обязательных полей не выявлено. Все 580 текстов комментариев на 20 проверенных страницах совпали между links и явными диапазонами texts Sefaria. Полная филологическая оценка переводов не выполнена; исторические оригиналы в articles отсутствуют, поэтому отсутствие смысловых сокращений не гарантируется. Отчёт и точные refs: outputs/DAF-RU-audit.md и DAF-RU-audit-refs.json в задаче 2026-10-11; снимки/скрипты — work/audit. Production articles не изменялись.

Браузер: реальный PDF 33b отображается; на 33a доступен выбор 33a:2 с полным Тосафот. В отдельном локальном QA proxy намеренно подставлен другой PDF: геометрия не сопоставляется, но источники, editor tools и очередь из двух статей доступны. QA proxy и локальная БД не входят в выпуск. Статус итоговых проверок/публикации — следующей записью.

Итоговая проверка перед публикацией: 67/67 тестов, typecheck и git diff --check проходят. Парсер/диагностика JSON не отличаются от v77. UI с отказавшей геометрией: Nazir 33a:2 → пакет → полный Tosafot on Nazir 33a:2:1 → JSON → «Сохранить и дальше» → 1/2 готово, следующий пункт. Это только local-source-qa в отдельной локальной БД. Production build и номер публикации записываются после завершения Sites.

Опубликована v78, succeeded, 2026-10-11. Commit: 0469bc4e9f4464ab36cf76d8d794caf6145de343. Deployment: appgdep_6acb73dc2cc481918220242998280ff4. Production build прошёл. Публичный доступ сохранён; env revision 2. Проверены 67 тестов, typecheck, UI импорта/сохранения при отказе геометрии и статистика 33a/33b. Существующие статьи не перезаписывались. Эта запись добавлена локально после публикации.

2026-10-12: добавлен общий нижний колонтитул © 2026 Pitronot Group · Версия 79 · Опубликовано 12.10.2026. Следующим выпускам обновлять номер/дату в app/layout.tsx.

Опубликована v79, succeeded, commit 6e0ef6dfedf2602126dceff76ab98045506b541a. Typecheck и production build прошли; footer подтверждён в HTML опубликованной страницы.

## v80 — printed location clarification and source refresh
Live v79 UI audit confirmed all six known Nazir 32b Tosafot printed on 33a/33b are present (32b:3,4,5,6,9:2,10). Semantic refs did not reveal physical locations. Source cards now show verified printed occurrences and direct PDF links; unknown locations are not guessed. Opening an existing single-article draft appends newly linked source comments while preserving saved translations. Existing database content is not changed. Typecheck and 69 tests pass.

## 2026-10-12 — подготовка v81: два адреса
Реализован согласованный формат и текст перехода без ссылки в карточках оригиналов и печатном указателе. Сверено изображение audit/nazir33b.png с началами комментариев Sefaria: правая колонка сверху вниз (входящее продолжение 31b:3:1, затем 31b:4:1 … 32a:3:1); левая колонка сверху вниз (32a:5:1 … 32b:10:1). Всего 26 вхождений; добавлен 32a:7:1 на позиции 15; 32b:3:1 = 22. Входящее продолжение считается первым. Для 33a номера пока неизвестны. Ни порядок JSON, ни семантическая нумерация не используются как физические номера. Реальные API Sefaria Index Rashi/Tosafot on Nazir проверены: schema Daf/Line/Comment, alt_structs только Chapters; физического указателя там нет. Переводы, refs, JSON recovery и AboutProject не изменены. 72 теста прошли; статус сборки/публикации записать после выпуска.

Выпуск подтверждён: v81, succeeded, commit c407bca0b34a8b77dec4def3aedc224c55e16b41, deployment appgdep_6acd1ede37b48191bdaef49a959b493b. 72 теста, typecheck, production build прошли. Локальный браузер Nazir 32b:3 подтвердил новую подпись и общую PDF-кнопку. Отдельная browser QA production и страниц 33a/33b не выполнена. Публичный доступ сохранён. Осталось расширить физический указатель за пределы 26 Тосафот Nazir 33b. Эта запись добавлена после публикации.

## 18.10.2026 — локально реализован индекс начал и новый формат (не опубликовано)
В существующем daf-ru-release добавлены commentary-starts.json и проверяемый импорт отчёта. 145 refs / 144 начала Назир 31a–34a; номера отдельно по типам, входящие продолжения не нумеруются. Двойной Tosafot 34a:4:2 / 34a:8:1 сохраняет оба refs с одним адресом 34a:6. Для Раши 31b/34a ordinal намеренно отсутствует до разбора остатков Викитекста. Старые ordinal в индексе вхождений удалены, пропущенный 31b:10:2 добавлен на 33b.
Подписи в карточках и редакторах: «на Назир 32b:3:1», при другой странице начала «(см. на стр.33b)». Продолжение на следующем листе не меняет адрес начала. Служебных надписей о непроверенном адресе нет. Полные тексты, ключи Sefaria, переводы, JSON recovery и «О проекте» не менялись. Подробности и ограничения: COMMENTARY-LOCATIONS.md в checkout.
Проверки: 73 теста, typecheck; локальный браузер Nazir 32b:3 подтвердил обе подписи Раши/Тосафот. Не проводилась новая визуальная сверка печатных страниц.
Sites get_site подтвердил опубликованную v81, commit c407bca0b34a8b77dec4def3aedc224c55e16b41. Автоматическая проверка разрешений отклонила передачу credential через stdin штатному site-workflow helper: approval required, sandbox_approval=false; подробная причина не дана. Network и отдельное разрешение на .git не сняли блокировку. Обход не предпринимался; open/save/deploy не выполнены. Footer остаётся v81, новые изменения только локальны и не закоммичены.
Следующее: разрешить штатную синхронизацию Sites, затем проверить актуальный head с сохранением этих изменений, обновить footer под фактический выпуск, build/save/deploy и проверить production. Далее разобрать остатки Раши 31b/34a и расширять физический индекс; не повторять уже выполненный прогон.

Итоговая production-сборка 18.10.2026 прошла; повторно 73/73 теста и git diff --check.

## 18.10.2026 (Claude Code) — разведка запасного пути и правила совместной работы
Коммит e6dc18d проверен (73 теста, typecheck, build). Публикация не выполнена: блокировка write_stdin в Codex сохраняется и в новом треде. Добавлены COLLABORATION.md (правила для Claude Code и Codex) и MIGRATION-CLOUDFLARE.md (находки и план переноса; вход через заголовки oai-authenticated-user-* работает только на Sites). Cloudflare не затрагивался, прод и БД не менялись. Следующее: выгрузка боевой БД силами Codex (задача в MIGRATION-CLOUDFLARE.md) и решение пользователя по запасному хостингу.

## 19.10.2026 (Claude Code) — подготовка переезда на Cloudflare
Добавлены адаптер входа Cloudflare Access (app/cfAccess.ts, chatgpt-auth.ts, маршруты signin/signout), wrangler.cloudflare.jsonc, сборка `build:cloudflare`, scripts/remap-user-ids.sql. На Sites ничего не меняется: 77 тестов, typecheck, обе сборки прошли. В Cloudflare ничего не создавалось, Sites v81 и БД не менялись. Следующее: шаги из MIGRATION-CLOUDFLARE.md (D1, выгрузка БД через Codex, Access, секреты, деплой на workers.dev). Не проверено вживую: проверка JWT на реальном Access и CPU ≤10 мс.

## 19.10.2026 (Claude Code) — D1 создана в Cloudflare
По явному разрешению пользователя: wrangler login (OAuth, аккаунт Kivaon@gmail.com), создана D1 `daf-ru` (регион WEUR, id 47d1d8c3-cbab-40fd-b5f2-ce52ce8d951b, вписан в wrangler.cloudflare.jsonc), применены миграции 0000–0005. База пуста: данных из Sites нет. Worker, Access, секреты не создавались. Следующее: выгрузка БД из Sites (Codex).

## 2026-10-19T00:08:14+03:00 — Codex: попытка штатной read-only выгрузки production D1
Sites project appgprj_6ab23ab53a348191af22a74097e2b628: get_site подтвердил v81 и public; сайт, данные и доступ не менялись. HEAD в начале 5d200d0, рабочая папка чистая. Штатный read_database_overview вернул DB и все пять таблиц: articles, users, editor_batches, translation_map_sources, mail_jobs. Пробное read_database_table_rows(articles, limit=1, offset=0) вернуло model_projection.truncated=true, truncated_values=2, omitted_columns=0, omitted_rows=0: длинные значения обрезаются уже при одной строке, поэтому эти результаты непригодны для полного SQL/JSON снимка. Среди доступных Sites tools нет отдельного экспорта, COUNT или произвольного SELECT.
2026-10-19T00:08:14+03:00: шаг проверки экспорта в Sites Settings через штатный UI остановлен отказом: Computer Use is not allowed to use the app 'com.openai.codex' for safety reasons. Повторных попыток и обходов не было; credential не запрашивались.
Каталог db-snapshot не создан; SQL/JSON файлы отсутствуют. Числа строк источника до/после, число уникальных (tractate, ref), INSERT-counts, SHA-256, общий размер и сверка пяти статей не получены; полнота и консистентность снимка не подтверждены. Значения users/mail_jobs не читались и не выводились. Следующий допустимый шаг: пользователь проверяет штатный экспорт в Sites Settings; если его нет — отдельное явное разрешение на добавление и публикацию временного админского маршрута полного чтения пяти таблиц с проверками полноты. Маршрут не добавлен, публикация не выполнялась. Код не менялся; тесты/сборки не запускались, коммит не создавался.

## 2026-10-19T00:15:07+03:00 — Codex: read-only выгрузка по TASK-db-export v2, частичный результат
Каталог вне репозитория: /Users/kivaonmac/Documents/Codex/2026-10-12/10-12-daf-ru/outputs/db-snapshot-20261019-0011. Sites v81 не менялась. Перечислены все строки штатными read_database_table_rows(limit=1) до next_offset=null: articles=64 (уникальных tractate/ref=64), users=4, mail_jobs=21, editor_batches=10, translation_map_sources=13. Это числа перечисления; независимый COUNT до/после недоступен. users/mail_jobs полностью сохранены в JSON и INSERT-only SQL с колонками в порядке db/schema.ts; INSERT-count=4/21, проверена обратная загрузка SQLite без потери значений. articles-registry.json/csv содержат 8 коротких полей, без недоступных length(). editor_batches обрезана в 10/10 строк, translation_map_sources в 4/13, они не выгружены. SQL SELECT/count/max/length/substr инструментом не поддерживаются, N не найден.
2026-10-19T00:15:07+03:00: публичный GET /api/articles после разрешения сети вернул HTTP 403 Forbidden; выгрузка статей остановлена, повторов, credential и обходов не было. Полная БД, согласованность снимка до/после и сверка 5 статей не подтверждены. Следующий шаг: забрать полные статьи по реестру из разрешённой пользовательской сессии; для длинных приватных таблиц нужен штатный экспорт или отдельно согласованный временный admin read-only маршрут. Код и production не менялись, тесты/сборка не требовались, коммит не создавался.
Общий размер файлов: 101638 байт. SHA-256:
- README.md: 320a2bd2501d105d851c188f4b19d44782502635ae8788cc97a484c015b58229
- SHA256SUMS: 1496626e7761baec22067503995f50d8ac1a2e23fa3ce8e98cd46c8c9dd8c7ec
- articles-registry.csv: 30241a9b2b7d181c714261000f12ff92d82f86de73b875d21fbde6f17a6ae9f0
- articles-registry.json: cd90f24a7481ed2dd521c4222873a960aba87782e08de4dd814b503a0ab90d03
- mail_jobs.json: 5efb70af556dbe82ea1c51b310a27c7e5a0f0e6e19de4f0a52c5444a90bcbbdd
- mail_jobs.sql: 0ee0e01c9280936686b1f0fa39a3e1267286a98334ad3c61f04b928d5aa95c26
- read-metadata.json: 69915493d4905e16f346134b291f13d895b29477d932f9718d549b3e34daee3b
- report.json: 44bccf3327a3872a813431e064178460013be476d5ad2271c1399abe593d4e6d
- users.json: 0beec93a5f067d3838ed23ef012bf6b944af14f1e99a4b711c08fd63db524f18
- users.sql: ca6a976e849d98f3a67a7fd3f704c4c4307b97502f3624bc2757066d573c5425

2026-10-19T00:15:59+03:00 — Codex: по явной просьбе пользователя повторно проверен один публичный GET /api/articles без credential. После выдачи сетевого разрешения ответ HTTP 403 Forbidden. Выгрузка статей не начата; дальнейших попыток/обходов нет, production и данные не менялись.

## 19.10.2026 (Claude Code) — данные загружены в D1 daf-ru
Статьи (64/64) получены с публичного /api/articles (Codex получил 403 из своей среды), метаданные сверены с реестром Codex, 150 Раши/31 Тосафот совпали с аудитом 11.10. По разрешению пользователя в D1 daf-ru загружены articles, users (4), mail_jobs (21, все sent) и выполнен scripts/remap-user-ids.sql (user_id → cf:<email>). НЕ перенесены: editor_batches (10) и translation_map_sources (13) — инструмент Sites обрезает длинные значения. Worker, Access и секреты ещё не созданы; Sites v81 не менялась.

## 19.10.2026 (Claude Code) — воркер задеплоен на workers.dev (тест)
Зарегистрирован поддомен kivaon.workers.dev (по просьбе пользователя), воркер daf-ru задеплоен: https://daf-ru.kivaon.workers.dev (версия 25fa72b8). Чтение проверено: /, /api/articles, статика — 200 за ~0,25–0,45 с; /admin, /translation-map, /notifications без входа → 307; /api/users → 403; ошибок лимита CPU (1102) нет на ~30 запросах. Точное CPU-время не измерено (wrangler tail событий не вернул). Вход пока не работает: в vars остались заглушки (DAFRU_ADMIN_EMAIL, CF_ACCESS_*), Access и секреты Mailjet не настроены. Sites v81 остаётся продом. Не перенесены editor_batches и translation_map_sources.

## 19.10.2026 (Claude Code) — Cloudflare Access подключён
Приложение Access защищает только daf-ru.kivaon.workers.dev/signin-with-chatgpt (политика MyPolicy: Allow, Everyone, One-time PIN). В wrangler.cloudflare.jsonc прописаны CF_ACCESS_TEAM_DOMAIN=daf-ru.cloudflareaccess.com и CF_ACCESS_AUD (не секреты). DAFRU_ADMIN_EMAIL хранится секретом воркера (не в репозитории). Деплой 7267b3f3. Проверено curl: /signin-with-chatgpt → 302 на страницу входа Access, чтение и /api/articles открыты (200), /admin без входа 307. НЕ проверено: реальный вход с OTP и признание пользователя сайтом (cookie CF_Authorization на всех путях). Секреты Mailjet не заданы (письма не уйдут).

## 19.10.2026 (Claude Code) — админ после входа через Access
Пользователь вошёл через Access под своей рабочей почтой и не получил роль admin: в базе админом был старый аккаунт с Apple-relay почтой, а рабочая почта числилась reader. Секрет DAFRU_ADMIN_EMAIL заменён, роль в D1 повышена до admin. Аккаунты с Apple-relay почтой (код One-time PIN на них, вероятно, не доходит) удаляются; старый admin-аккаунт указан автором статей — перед удалением решить, на кого перепривязать authorUserId.

## 20.10.2026 (Claude Code) — уборка пользователей в D1 daf-ru
По решению пользователя: аккаунты с Apple-relay почтой удалены; авторство всех 64 статей перепривязано на рабочий аккаунт пользователя (он же прежний админ, имя в базе исправлено), сирот нет. Остальные записи (mail_jobs, editor_batches) на пользователей не ссылались. translation_map_sources — кэш Sefaria, переносить не нужно. Не опубликовано в GitHub (последний push c243b7c).

## 2026-10-20T01:35:54+03:00 — Codex: Mailjet и остаток данных перед закрытием Sites
Локально исправлены ссылки в почтовых уведомлениях: origin из запроса вместо фиксированного Sites URL. Тестовая кампания стабильна на origin и отличается для нового размещения; ID реальных mail_jobs не менялись, sent не переигрываются. Добавлены регрессионные тесты ссылок, изоляции тестовых кампаний и ссылки в реальном payload. Проверки: 79/79 тестов, typecheck, build:cloudflare и git diff --check прошли. Код и эта запись подготовлены для одного локального коммита; GitHub push и публикации не выполнялись.
Mailjet: восстановлены подтверждённые сведения по HANDOFF/PROJECT, значения секретов не читались. Логин аккаунта, название API-ключа, точный исторический способ валидации отправителя и тариф не установлены. Инструкция пользователю с порядком самостоятельной установки ключей, reset/reuse, проверкой /notifications и официальными источниками: /Users/kivaonmac/Documents/Codex/2026-10-12/10-12-daf-ru/outputs/MAILJET-CLOUDFLARE-20261020.md (вне репозитория). Проверка runtime 10 мс CPU и 30 с waitUntil, cold-cache Sefaria, реальная отправка/доставка остаются невыполненными; риски и следующий отдельный этап описаны в инструкции. Cloudflare и Mailjet не изменялись.
translation_map_sources подтверждён как восстанавливаемый source-only кэш: db/translationMapStore.ts хранит только refs требований и fetched_at, app/api/translation-map POST пересоздаёт их через Sefaria; ручных переводов и личного материала нет, перенос не нужен.
Штатным read-only инструментом Sites перечислены все 10 editor_batches (next_offset=null); два владельца по точному совпадению с Sites users, обновления 05–12.10.2026, самое свежее 12.10.2026. Все state_json обрезаны: содержимое не сохранялось, оценка заполненности невозможна. Короткий реестр JSON/CSV, приватный отчёт о владельцах/страницах/ревизиях/времени и SHA256SUMS сохранены вне репозитория: /Users/kivaonmac/Documents/Codex/2026-10-12/10-12-daf-ru/outputs/db-snapshot-20261020-0134/. Почты, имена и ID пользователей в эту запись не включены. Sites v81 и данные не менялись. Перед закрытием Sites пользователь должен решить судьбу этих черновиков; перенос через аккаунты владельцев или временный admin-export требует отдельного решения и согласованной публикации.

## 20.10.2026 (Claude Code) — проверка и выкладка правок Mailjet от Codex
Коммит 2508329 (ссылки в письмах и тестовая кампания по origin) проверен: 79 тестов, typecheck. Воркер перевыложен (версия d9780935): чтение 200, /admin без входа 307, /api/notifications без входа 403. Секреты воркера: только DAFRU_ADMIN_EMAIL; MAILJET_API_KEY/MAILJET_SECRET_KEY ещё НЕ заданы (письма не уходят) — пользователь вводит их сам по MAILJET-CLOUDFLARE-20261020.md. Черновики: 10 штук в старом Sites (9 у основного аккаунта, 1 у редактора; самый объёмный — 125 ревизий), содержимое не перенесено.

## 21.10.2026 (Claude Code) — черновики редактора перенесены в D1 daf-ru
Пользователь выгрузил 9 своих черновиков со старого Sites (скрипт в консоли Safari под его входом) и по его просьбе они загружены в editor_batches под его аккаунтом: Bava Batra 175b, Bekhorot 2a, Berakhot 2a, Chullin 105b (125 ревизий), Nazir 31a/31b/32a, Pesachim 2a/2b. Проверено в D1: JSON валиден, длина state_json совпала с исходником по всем девяти. Пустая Pesachim 2b (rev 0), созданная на новом сайте 19.10, заменена старой (rev 10). Chullin 105b не влез в одну SQL-команду (лимит D1) и загружен частями. Не перенесён один пустой черновик другого редактора (rev 0, Bava Metzia 102a). Выгрузка осталась у пользователя в ~/Downloads (личные данные, в git не добавлять). Остаётся: ключи Mailjet (вводит пользователь), решение о закрытии старого Sites.

## 03.11.2026 (Claude Code) — вход по коду, Mailjet на новом сайте, письма пользователям
- Вход: в Zero Trust добавлен One-time PIN (раньше был только вход участников аккаунта, из-за чего новые пользователи получали «restricted to members of the account»); вход «Cloudflare» из приложения убран, срок сессии продлён до месяца. Регистрация нового пользователя проверена.
- Mailjet: оба секрета заданы пользователем (`wrangler secret put`), тестовое письмо с /notifications дошло, ссылка ведёт на новый сайт.
- Сверка данных старого и нового сайта через публичный API: 64 из 64 статей идентичны (все поля, кроме автора, которого API не отдаёт). Черновики: 9 личных перенесены и сверяются хешами скриптом в консоли Safari (результат — в записи пользователя); десятый (пробный, ревизия 0, другой пользователь) по решению пользователя не переносился.
- Новое (локально, коммит ниже, НЕ выложено): письма пользователям. Письмо 1 — при первой регистрации (читатель), письмо 2 — когда админ в «Пользователи» выдаёт право редактора (reader→editor). Таблица `user_mail_jobs` (миграция 0006: при применении существующие пользователи помечаются как уже получившие письмо 1), `db/userMail.ts`, хуки в `app/roles.ts`, `app/api/users/route.ts`, отправка в `worker/index.ts`. `sendMail` принимает адрес получателя (по умолчанию прежний). Тесты 82/82, typecheck и build:cloudflare прошли.
- Перед выкладкой: `npx wrangler d1 migrations apply daf-ru --remote --config wrangler.cloudflare.jsonc`, затем деплой; только с подтверждения пользователя. Известный риск: отправитель gmail.com, у Mailjet нет подписи домена — письма на Gmail могут попадать в спам.
- Не проверено: фактическая доставка писем 1 и 2 на реальные адреса; результат сверки 9 черновиков; закрытие старого Sites (после сверки).

## 03.11.2026 (Claude Code) — выкладка писем пользователям
По подтверждению пользователя: миграция 0006 применена к D1 daf-ru (3 существующих пользователя помечены как получившие письмо 1), Worker выложен, версия aabc715f. Проверено: / и /api/articles 200, /api/users и /api/notifications без входа 403, секреты на месте. Не проверено: фактическая отправка писем 1 и 2 (нужен новый пользователь и выдача права редактора).

## 03.11.2026 (Claude Code) — кнопка «Удалить» в админке (локально, не выложено)
`DELETE /api/users` + `db/userAdmin.ts`: удаляет пользователя и его черновики (editor_batches); админа и авторов опубликованных статей удалить нельзя (403/409); себя удалить нельзя. В админке рядом с правом редактора кнопка «Удалить» с подтверждением. Письмо 1 повторно не уходит: запись `welcome:<user_id>` в `user_mail_jobs` остаётся. Тесты 83/83, typecheck и build:cloudflare прошли. Не выложено, ждёт подтверждения.

## 03.11.2026 (Claude Code) — выкладка кнопки «Удалить»
По подтверждению пользователя Worker выложен, версия 127ef830. Проверено: / и /api/articles 200, /api/users и DELETE /api/users без входа 403, /admin без входа 307. Саму кнопку под админом не нажимали.

## 03.11.2026 (Claude Code) — выкладка текстов писем
По подтверждению пользователя Worker выложен, версия 3543203e: письмо 1 и письмо 2 в редакции пользователя, подпись «Команда DAF-RU». Проверено: / и /api/articles 200, /api/users без входа 403. Фактическая отправка писем не проверена (нужен новый пользователь и выдача права редактора).

## 03.11.2026 (Claude Code) — подсветка Раши/Тосафот на листе (локально, не выложено)
Жалоба: на Бехорот 46а из двух Раши к реплике подсвечен один. Причины в `app/PdfDafViewer.tsx` (поиск диббура по словам текстового слоя PDF): (1) слова текстовых блоков с настоящим ивритом (logical order, pdf.js) получали позиции слева направо, т. е. в обратном порядке; (2) слова сортировались по `round(y/5)`, и жирный диббур с базовой линией на 1 пт ниже попадал в соседнюю «строку». Из-за этого `מתני' יש בכור לנחלה` не находился в колонке Раши, а находился в тексте Гемары (подсветка зелёным на Гемаре). Исправление: `app/pdfWordOrder.ts` (`tokenLeft`, `readingOrder` — строки по базовой линии с допуском 3,5 пт, `line` = номер строки), для комментариев используется новый порядок. Раши: зелёный ярче (`.rashiPdfHighlight`). Проверка на Бехорот 46а по Sefaria: Раши найдено 24 из 24 (было 20); 5 комментариев, находившихся в Гемаре или в сносках, теперь в колонке Раши; Тосафот без изменений (5 из 6). Тесты 85/85. Остаётся: поиск диббура всё ещё идёт по всем словам листа — если диббур не найден в комментарии, он может подсветиться в Гемаре (там же есть эти слова); можно исключить уже сопоставленные слова Гемары. Проверить на других листах после выкладки.

## 03.11.2026 — наведение на дибур Раши/Тосафот подсвечивает реплику

- Наведение на дибур Раши/Тосафот на PDF (любой комментарий листа, не только выбранной реплики) временно подсвечивает реплику Гемары, к которой он привязан по данным Sefaria (`comment.base`); клик выбирает эту реплику. Комментарий, привязанный к нескольким репликам, подсвечивает все.
- Удалены `locateDiburInGemara` (поиск слов дибура внутри реплики), синяя метка и закрепление по клику.
- Курсор над зонами слов и диббуров не меняется (`cursor:default`).
- Не сделано: подсветка всего текста комментария; наведение на карточки справа.

## 03.11.2026 — поиск диббуров Раши/Тосафот по колонкам

- Причина жалоб (Бехорот 46а): диббуры искались среди всех слов листа, и около половины находились в тексте Гемары (Мишны) с теми же словами, а не в Раши/Тосафот.
- Теперь `app/pdfCommentary.ts`: слова берутся только из размерной полосы Раши/Тосафот (≥9,5 пт и меньше Гемары на 1,5 пт), читаются колонка за колонкой (`columnOrder`), а `findDiburim` собирает слово из 2–3 соседних кусков (нун в мелком шрифте теряется или заменяется пробелом), игнорирует нун при сравнении и допускает начало печатного диббура со 2-го/3-го слова Sefaria. Код нун `\u0017` добавлен в таблицу глифов.
- Проверка по данным Sefaria на листах Бехорот 45а–48б (скрипт не в репозитории): Раши найдено 198 из 201, Тосафот 34 из 36, все в полосе Раши/Тосафот.
- `readingOrder` удалён (заменён `columnOrder`).

## 03.11.2026 — крупные первые слова диббуров, сторона колонки, загрузка PDF

- Первые слова диббура Раши/Тосафот на листе набраны крупнее остальных (шрифт вне полосы комментариев): они не подсвечивались («אמר» в «אמר אמימר הלכתא…», «יש» в «יש בכור לנחלה»). Теперь `addOpeningWords` в `app/pdfCommentary.ts` добавляет их справа от найденного начала на той же строке; поиск допускает начало диббура со 2-го слова (и 3-го для длинных).
- `findCommentary`: сторона страницы каждого комментатора определяется по однозначным совпадениям и имеет приоритет; если на своей стороне не найдено — берётся общий поиск (внизу листа колонки шире Гемары).
- Проверка по данным Sefaria на листах Бехорот 45а–48б: Раши 199 из 201, Тосафот 34 из 36 (Тосафот: все крупные первые слова добавлены).
- Загрузка PDF: таймаут 20 с и один повтор в `fetchPdf`; прокси `/api/daf-pdf` кеширует ответ на стороне Cloudflare и отвечает 504, если шас.орг молчит 15 с. Причина «вечной загрузки» не воспроизведена; вероятно, редкий долгий ответ внешнего сервера.

## 03.11.2026 — жирный шрифт диббура, крупные диббуры, комментарии соседних листов

- Печатный диббур набран жирным шрифтом и заканчивается там, где кончается этот шрифт: `findDiburim` продлевает найденное до конца жирного куска (Sefaria цитирует короче: «הבא אחר נפלים» → печать «הבא אחר נפלים שיצא ראשו»). Поле `font` добавлено в слова.
- Диббуры Тосафот набраны крупным жирным шрифтом (выше Гемары, свой шрифт) — такие слова теперь входят в поток комментариев; найдено Раши 199/201, Тосафот 36/36 на листах Бехорот 45а–48б.
- Комментарии соседних листов, продолжение которых напечатано на этом листе (`findOverflow`: слова, не занятые комментариями листа; доля ≥ 80 %, не менее 3 слов диббура, печатных слов не больше, чем слов диббура + 1): при наведении подсказка у курсора «Раши/Тосафот · см. 46б», клик открывает тот лист. Комментарии берутся из `boundaries.previous/next` (`neighborComments`).
- Известное ограничение: совпадения коротких диббуров соседних листов отсеиваются нарочно (лучше без подсказки, чем с ложной).

## 03.11.2026 — зоны Раши/Тосафот по колонкам вместо сторон страницы

- Ошибка: диббур Раши «ובן ט' שיצא ראשו מת» находился в крупных жирных словах Тосафот («ואיידי… בן ט' שיצא ראשו מת»), и подсветка Раши (зелёная) ложилась на диббур Тосафот (терракотовый) — два цвета в одном диббуре.
- `splitColumns` (`app/pdfCommentary.ts`) делит слова комментариев на колонки; `labelColumns` определяет, чья колонка — по диббурам, найденным целиком; `findCommentary` ищет диббуры комментатора только в его и неразмеченных колонках, а в чужих — лишь целиком и только то, что не нашлось. Старое голосование по сторонам страницы удалено.
- Строка колонки не разрывается по пробелу (до 7 × 7 pt), если в нём стоят неискомые метки (сноски и т. п.): так диббур «הא מוקמינן ליה / לקמן דבהרשאה קמיירי» на 47б больше не теряется.
- Сопоставление терпит различие в написании с буквами י/ו («ליה» / «לה»).
- Проверка по Sefaria на 45а–48б: Раши 200/201, Тосафот 34/36 (не находятся «האב פטור» 48б, Тосафот 45а:11:1 и 46б:4:1 — последний напечатан на 46а).

## 03.11.2026 — оценка совпадения, пропуск слов, контекст комментария

- `findDiburim` (`app/pdfCommentary.ts`): слово диббура даёт оценку (1 — те же буквы, 0,7 — близкое написание), а не «да/нет». Слово, которого нет в печати, больше не обрывает цепочку: следующее ищется от того же места; цена непонятого слова — его доля в оценке (порог 58 % оценки, пропущено не больше 40 % слов).
- Из нескольких мест для диббура выбирается то, за которым в печати идёт текст самого комментария (первые 8 слов после диббура, из Sefaria). Это сняло почти все нарушения порядка: из ~35 до ~10 на листах 45а–48б.
- Порядок комментариев в Sefaria (`46a:2:3`) — вторичная проверка: диббур, выпавший из порядка, переносится на равноценное место между соседями, но никогда не отбрасывается; перенос только если оценка (с контекстом) не хуже текущей более чем на 0,1.
- Итог на 45а–48б: Раши 200/201, Тосафот 34/36, как и раньше; ожидаемый выигрыш — в правильном выборе места у коротких и повторяющихся диббуров.

## 03.11.2026 — выравнивание колонок с текстом Sefaria, наведение на любое слово комментария

- `app/pdfAlignment.ts`: колонки листа (слова из `splitColumns`) выравниваются с полным текстом Раши и Тосафот Sefaria (локальное выравнивание, слова с ошибками и разрывами терпятся). Колонка выравнивается несколько раз: лучший кусок забирается, остаток выравнивается снова, поэтому колонка, где Раши переходит в Тосафот, делится по месту стыка. Каждое слово получает комментатора и комментарий; слова между двумя словами комментария тоже ему принадлежат.
- `app/pdfLocate.ts` (`locateCommentary`): сочетание двух способов. Диббур, найденный целиком по словам (с учётом текста комментария), в приоритете; если по словам не найден — берётся начало комментария из выравнивания, но только если оно набрано своим (жирным) шрифтом; комментарии соседних листов — только последние/первые 3 каждого комментатора (`SPILL_COMMENTS`), диббур целиком или ≥ 6 выровненных слов. Результат: диббуры и «зоны» (слово → комментарий).
- `PdfDafViewer.tsx`: невидимые кнопки диббуров заменены слоем `.commentaryPad`, который по положению курсора находит слово зоны; наведение на любое слово комментария подсвечивает его диббур и (если реплика не выбрана) реплику; клик выбирает реплику; для комментария соседнего листа — подсказка «см. 46б» и переход. Курсор не меняется. Минус: слова комментариев больше не доступны с клавиатуры (раньше кнопки диббуров были фокусируемы).
- Проверка (Sefaria + PDF shas.org): Бехорот 45а–48б: 234/237 диббуров по словам + 1 по выравниванию, 2 нет (напечатаны на соседнем листе), покрытие слов зонами 99%. Эрувин 2а, 76б: 44/44; Зевахим 2а, 20б: 50/50; Сукка 2а, 3б: 51/51; Шаббат 12б: 32/32. Шаббат 2а: 5 комментариев Раши (3:1–3:5) не находятся — старый поиск находил их ложно внутри Тосафот. Время расчёта 0,4–1,2 с на лист (Node).
- Границы размерной полосы комментариев: от 9,5 pt до (Гемара − 1,0 pt); слова Гемарного шрифта от 11,8 pt в полосу не входят (Эрувин: Тосафот набран 12 pt).
- `PDF`: прокси `/api/daf-pdf` повторяет запрос к шас.орг один раз, клиент — до трёх раз с паузой.
- Не проверено: Рашбам вместо Раши (Бава Батра с 29-го листа): комментатор в Sefaria назван иначе, зон нет.

## 03.11.2026 — знак «מתני'/גמ'», переход на реплику другого листа, цвета

- Знак «מתני'» / «גמ'» в начале реплики (отдельное слово справа от диббура на той же строке) приклеивается к диббуру, который за ним следует, и красится в его цвет (`addOpeningWords`).
- Клик по комментарию, чья реплика на другом листе, открывает лист и выбирает эту реплику (`openComment` и `pendingBlock` в `HomeClient.tsx`, ранее только открывался лист).
- Цвета: Раши светлее (`rgba(0,184,92,.34)`), Тосафот — голубой (`rgba(52,132,214,.32)`); акценты Тосафот в правой панели (заголовок, рамка карточки, подпись) тоже голубые, чтобы цвета совпадали.
- В `findCommentary` то, что не нашлось в колонках своего комментатора, ищется и в чужих, если диббур найден целиком или за ним идёт собственный текст комментария (`context ≥ 0,5`); цитата того же места в чужом комментарии под это не подходит.
- Проверочный скрипт теперь считает положение слов тем же преобразованием `viewport.transform`, что и приложение, и отбрасывает слова вне страницы (без этого часть листов считалась неверно).
- Итог (Sefaria + PDF shas.org, листы Бехорот 45а–48б, Хулин 2а/12б/78а/78б, Эрувин 2а/76б, Зевахим 2а/20б, Шаббат 2а/12б/21б, Сукка 2а/3б, Бава Кама 2а/20б, Брахот 3б/20а): из 709 комментариев диббур найден у 695 (98 %). Не находятся в основном комментарии, напечатанные на соседнем листе, и совпадения только внутри цитат в Тосафот (Шаббат 2а, 3:x; Хулин 78б, 3:1, 3:2, 5:1, 9:2). Хулин 78б — страница, где Раши и Тосафот стоят рядом без Гемары между ними; её колонки сливаются в одну, это слабое место.

## 03.11.2026 — наведение на знак «גמ'/מתני'», обратная подсветка, закрытие рабочих потоков PDF

- Слова, приклеенные к диббуру (крупные первые слова и знак «גמ'» / «מתני'»), попадают в зоны комментария и выходят вперёд зон выравнивания (`locatedZones.unshift`), а над ними убираются кнопки реплики Гемары (`replyHits`): наведение на знак работает как наведение на комментарий или его диббур.
- Обратная симметрия: при наведении на реплику подсвечиваются диббуры её комментариев (`previewedRefs`), как при наведении на комментарий подсвечивается реплика.
- `PdfDafViewer.tsx`: после отрисовки листа (и при отмене) закрывается документ pdf.js (`loadingTask.destroy()`), раньше каждое открытие листа оставляло рабочий поток; в тестовом браузере при частой смене листов загрузка зависала на «Загружаем оригинальный PDF…». Что это та же причина, что и у зависания на боевом сайте, не подтверждено.

## 03.11.2026 — один вывод листа и нежная подсветка при наведении на реплику

- Лист рисовался дважды: сначала без текста Sefaria и комментариев (эффект запускался с пустыми `segments`), потом заново. Теперь `PdfDafViewer` получает `dataReady` и не начинает работу, пока текст и комментарии не загружены; всё это время закрыто сообщение «Загружаем лист и комментарии Sefaria…», затем «Размечаем лист…» с пояснением, что подсветка появится по окончании. Если Sefaria недоступна (`status === "error"`), лист рисуется без подсветки, как раньше.
- Диббуры, показанные временно (при наведении на реплику или комментарий), нежнее зафиксированных (класс `previewDibur`: прозрачность 0,2 против 0,42).
- Проверка в тестовом браузере (Бехорот 46а): один непрерывный экран ожидания, затем готовый лист; у выбранной реплики 6 диббуры `rgba(0,190,90,.42)`, при наведении на реплику 7 — `rgba(0,190,90,.2)` и `rgba(10,150,255,.2)`.

## 03.11.2026 — знак «גמ'/מתני'» из колонки комментариев больше не входит в подсветку реплики

- Причина: выравнивание Гемары с Sefaria искало первое слово реплики («גמ'», «מתני'») среди всех слов нужного размера и могло взять знак из колонки Раши/Тосафот; подсветка реплики (45б, реплика 2) тогда захватывала «גמ' סומקא» в колонке комментариев.
- Теперь слова, вошедшие в зоны комментариев (диббур вместе со знаком), убираются из слов реплики, а подсветка реплики пересчитывается без них (`PdfDafViewer.tsx`, после `locatedZones`). Прежнее исключение из кнопок реплики (`replyHits`) удалено как ненужное.
- Проверка: на боевом сайте (версия 36e16cb8) подсветка реплики 45б:2 накрывала знак на (156; 212); на новой сборке ни одна из 19 реплик 45б его не накрывает.

## 03.11.2026 — касание на телефоне: комментарий выбирает свою реплику

- Клик по слою комментариев (`.commentaryPad`) брал комментарий из состояния наведения (`hoveredComment`), а на сенсорном экране перед касанием нет движения указателя, поэтому касание комментария ничего не делало (касание реплики работало: у её слов свои кнопки). Теперь место берётся из самого клика (`zoneAt`).
- Проверка (имитация касания без предшествующего движения, Бехорот 46а): выбрана реплика 1, касание тела комментария реплики 6 — выбралась реплика 6.
- На сенсорном экране нет наведения, поэтому временные нежные подсветки (реплика → диббуры, комментарий → реплика) там не видны; касание сразу выбирает реплику.

## 03.11.2026 — при открытии листа показывается активная реплика

- `app/pdfScroll.ts` (`centerScroll`) и эффект в `PdfDafViewer.tsx`: когда лист открыт заново (старт, выбор листа, переход по комментарию соседнего листа, соседние листы), окно прокручивается так, что по горизонтали середина окна = середина зоны Гемары (все найденные реплики, а не комментарии рядом), а по вертикали видна активная реплика по центру; реплика выше окна показывается с начала. Масштаб читателя не меняется.
- Срабатывает один раз на лист (`centeredFor`, `readyUrl`), после того как лист нарисован с актуальными данными: `dataReady` теперь требует, чтобы сегменты принадлежали открытому листу (`segments[0].id` начинается с номера листа), иначе при смене листа лист один раз рисовался со старыми данными.
- Проверка: математика — тестами (`tests/pdf-scroll.test.ts`); в тестовом браузере раньше подтверждено срабатывание на старте (прокрутка менялась), а итоговый вариант (центр по зоне Гемары) в браузере не проверен: панель браузера была скрыта, и рисование листа стояло.

## 03.11.2026 — размер печати Раши/Тосафот читается с самого листа (Бехорот 4а/4б)

- Причина потери зоны Тосафот на 4б: размер комментариев считался постоянным (≥ 9,5 пт), а на ранних листах Бехорот Тосафот набран 9 пт (Раши 11 пт; 4а: Тосафот 635 слов по 9 пт). Слова Тосафот выпадали из потока, у них не было ни зон, ни диббуров.
- `app/pdfSizes.ts` (`commentarySizes`): размер считается комментариями, если почти все его слова (кроме шрифта Гемары) — слова Раши/Тосафот из Sefaria (порог 90 %; у Гемары до 86 %, у сносок до 60 %, у комментариев на проверенных листах 93–100 %); малые размеры в пределах пункта от комментарийного (жирные диббуры, на некоторых листах десятки подмножеств шрифта) берутся тоже. В потоке комментариев — объединение этих размеров и прежней полосы между сносками и Гемарой.
- Проверка по Sefaria + PDF shas.org: Бехорот 4а/4б/5а — 78 из 78 (было 69), 45а–48б — 235 из 237, Эрувин 44/44, Зевахим 50/50, Сукка 51/51, Бава Кама 65/65 (с учётом выравнивания), Шаббат 83/87, Хулин 115/121, Брахот 3б/20а 53/54; покрытие слов зонами 96–100 %.
- В браузере 4б не смотрел (панель была скрыта).

## 03.11.2026 — переход на другой лист по комментарию спрашивает подтверждение

- Клик (касание) по комментарию, напечатанному на этом листе, но относящемуся к реплике другого листа, больше не уводит с листа сразу: рядом с местом клика появляется карточка в стиле сайта (светлая, с зелёной/голубой верхней линией, как `.studyWaiting`): «ТОСАФОТ · К ЛИСТУ 46Б», диббур на иврите, пояснение «Этот комментарий напечатан здесь, но объясняет реплику на другом листе.», кнопки «Перейти к 46б» (открывает лист и выбирает реплику) и «Остаться». Закрывается кнопкой «Остаться», клавишей Esc и кликом по другому месту листа.
- Проверка в тестовом браузере (Бехорот 46а, комментарий «ואיידי…» к 46б): клик показал карточку без перехода; «Остаться» и Esc закрыли; «Перейти к 46б» открыл 46б с репликой 4.

## 03.11.2026 — широкие строки больше не склеивают колонки (Бехорот 45а, Тосафот)

- Причина: колонки собирались по перекрытию с уже растянутым краем. Первая строка листа 45а на всю ширину (131–516) растягивала колонку, и к ней присоединялись узкие строки обеих колонок. Порядок чтения перемешивал Раши и Тосафот, и короткий блок Тосафот (92 слова) выравнивался с чужими комментариями: при наведении на его строки «горели» разные реплики, диббур второго Тосафот не находился.
- `splitColumns` (`wideShare = .55`): строки шире 55 % ширины листа собираются в свои колонки отдельно от узких. Проверено: блок Тосафот на 45а теперь целиком принадлежит двум своим комментариям (4:1 — 53 слова, 11:1 — 32), оба диббура находятся.
- Статистика (Sefaria + PDF shas.org): Бехорот 45а–48б 236/237, 4а/4б/5а 78/78, Хулин 119/121, Эрувин 44/44, Зевахим 50/50, Шаббат 87/87, Сукка 51/51, Бава Кама 65/65, Брахот 53/54. Положение окна при открытии листа не менялось.
- Проверено на 45а: до этого 86 из 92 слов левого блока Тосафот получали метки Раши.

## 03.11.2026 — карточка перехода на другой лист: текст о продолжении

- Карточка (клик по комментарию другого листа) больше не показывает диббур; текст по центру: «Этот комментарий является продолжением, начало находится на предыдущем / следующем листе.» для соседних листов и «…на листе 78б.» для остальных (`app/pdfJump.ts`, `beginningPlace`). Кнопки «Перейти к …» и «Остаться» одной ширины (`flex: 1 1 0`) и с центрированным текстом.
- Проверено в тестовом браузере на Бехорот 46а: для 45б — «на предыдущем листе», для 46б — «на следующем листе»; кнопки по 111 px.

## 03.11.2026 — наведение работает и между словами и строками комментария

- Раньше отзывались только прямоугольники слов (±1 px), поэтому в промежутке между словами или строками подсветка гасла и мигала. `commentAreas` (`app/pdfCommentary.ts`) делает для каждого комментария и каждой его строки область от первого до последнего слова и от половины межстрочного пространства сверху до половины снизу (шаг строк — медиана по листу): строки одной колонки соприкасаются, область между словами внутри комментария. Слова одного комментария на одной строке дальше 30 pt друг от друга — отдельные области.
- Проверка в тестовом браузере (Бехорот 47б, движение курсора по вертикали с шагом 0,7 px): внутри колонок комментариев без комментария остаётся 0–3 % положений; вне колонок — как положено, пусто.

## 03.11.2026 — мобильная адаптация (только ширина ≤ 640 px)

- Шапка: строка 1 — логотип «דף» и кнопка ☰; всё остальное (имя, «Пользователи», «Выйти»/«Войти», «Словарь», «Карта перевода», «О ПРОЕКТЕ», новая ссылка «PDF листа для печати») — в выпадающем меню (`#mainMenu`, класс `open`; закрывается по выбору пункта и Esc; окно «О проекте» держит меню открытым до закрытия). Строка 2 — ← [трактат] [лист] →; масштаб и PDF в строке убраны (на телефоне лист занимает всю ширину). Шапка прячется при прокрутке вниз и возвращается при прокрутке вверх (`topbarHidden`).
- Лист: без внутренней прокрутки и фиксированной высоты, ширина 100 % (масштаб = ширина контейнера / 644, `fitZoom`), естественная высота, все свайпы двигают страницу. Кнопка «⛶ Читать» (плавающая на листе) открывает полноэкранный режим (`.readerOverlay`): свободное перемещение, масштаб −/+ (70–260 %, по умолчанию 130 %), «✕» закрывает; при открытии лист центрируется по зоне Гемары на активной реплике.
- Всё новое скрыто на ширине > 640 px; `HomeClient.tsx` — состояния `isMobile`, `menuOpen`, `reader`, `headerHidden`; `globals.css` — блок в конце файла. Правил ≤ 800/750/600 px прежние, они на ширине ≤ 640 перекрываются новым блоком.
- Проверка (Playwright, Chromium, iPhone 13, внешние файлы не менялись): шапка 154 → 52 px; окно листа 377 px с внутренней прокруткой → естественная высота без прокрутки; свайп по листу двигает страницу (352 px; на боевой версии двигалась только внутренняя прокрутка); меню, Esc, окно «О проекте», шапка при прокрутке, режим чтения (панорама, масштаб, закрытие) работают; нет горизонтальной прокрутки на 320/360/375/414/640 px; на 641 px прежняя вёрстка; десктоп 1280×800 до и после совпадает пиксель в пиксель.

## 03.11.2026 — мобильная версия: вход наверху, лист двигается только в рамке

- Шапка (≤ 640 px): до входа — значок «войти» и ☰; после входа — почта (обрезается многоточием), значок «выйти» и ☰. «Войти», «Выйти» и имя из меню убраны. В меню остались «Пользователи» (админ), «Словарь», «PDF листа для печати», «Карта перевода» (редактор), «О ПРОЕКТЕ».
- Концепция листа изменена: рамка фиксированной высоты (`clamp(300px, 56vh, 560px)`), внутри лист двигается одним пальцем и увеличивается щипком (`app/PanZoom.tsx`: CSS-transform, `touch-action: none` только в рамке); сама рамка и остальная страница не меняют размеров, страница прокручивается свайпом вне рамки. Кнопка «⛶ Читать», режим чтения и проценты масштаба удалены. Лист рисуется в масштабе 1,6, при открытии вписан по ширине, затем рамка сдвигается к активной реплике (`onFocus` в `PdfDafViewer`). Подсказка и карточка перехода рисуются в обратном масштабе (`--sheet-scale`), чтобы оставаться читаемыми.
- `PdfDafViewer`: координаты клика/наведения пересчитываются с учётом масштаба рамки (`zoneAt`), наведение мышью для касаний отключено; по касанию комментарий выбирает свою реплику, как и по клику.
- При правке попало под удар и было восстановлено центрирование при открытии листа на десктопе (его случайно удалил мой скрипт замены): десктоп 1280×800 до и после совпадает пиксель в пиксель.
- Проверка (Playwright, iPhone 13): шапка 52 px (вошедший: почта + значки в одной строке без переполнения); рамка 368×370; начальный масштаб 0,357 (весь лист по ширине), щипок → 0,975, перетаскивание сдвигает лист, страница не двигается (scrollY 0), свайп вне рамки прокручивает страницу на 301 px при неизменной рамке; касание комментария другой реплики выбирает её; нет горизонтальной прокрутки на 320–640 px; 641 px — прежняя вёрстка.

## 03.11.2026 — выбор реплики между стрелками, значок печати над листом (телефон)

- Подпись «Реплика Sefaria» убрана; выпадающий список реплик (`.replyPicker`) стоит между кнопками «Предыдущая / Следующая реплика» (компьютер и телефон; на телефоне в стрелках остаются только номера реплик).
- На телефоне значок печати PDF (`.sheetPrint`) — в правом верхнем углу рамки с листом; пункт «PDF листа для печати» из меню убран.

## 03.11.2026 — подписи и размер рамки

- Убраны подсказка «В рамке лист двигается…» (телефон) и строка «Лист: Shas.org / HebrewBooks · текст и связи: Sefaria» (телефон и компьютер). В подвале (`app/layout.tsx`) между «© 2026 Pitronot Group» и «Версия …» добавлено «Использованы материалы Sefaria» со ссылкой на https://www.sefaria.org (новая вкладка). Упоминание Shas.org / HebrewBooks (источник изображения листа) на сайте больше не выводится.
- Рамка листа на телефоне выше: `clamp(340px, 70vh, 680px)` (было 56 vh); под ней остаётся ~90 px экрана iPhone 13 для свайпа страницы. Проверено: свайп под рамкой прокручивает страницу на 298 px, свайп по рамке — нет.

## 04.11.2026 — одна шапка на всех ширинах, логотип обновляет страницу

- Шапка с ☰ теперь на компьютере тоже: снаружи слева «דף Daf-Ru», справа — до входа значок «войти», после входа почта + значок «выйти», затем ☰; в меню (выпадающая панель справа, 320 px; на телефоне на всю ширину) — «Пользователи» (админ), «Словарь», «Карта перевода» (редактор), «О ПРОЕКТЕ». Меню закрывается по выбору пункта, Esc и касанию/клику вне шапки; окно «О проекте» держит его открытым до закрытия. Скрытие шапки при прокрутке — только на телефоне. Высота шапки: 60 px (компьютер), 52 px (≤ 640).
- Логотип «דף Daf-Ru» — ссылка, которая обновляет страницу (`window.location.reload()`, подсказка «Обновить страницу»).
- Проверка (Playwright): компьютер 1280×800 и iPhone 13 — шапка в одну строку, меню, закрытие кликом вне, обновление по логотипу; на компьютере ниже шапки скриншот не изменился (отличается только правая часть шапки).

## 05.11.2026 — «Разобрать ответ»: кавычки „…“ и сообщение под кнопкой

- Причина «ничего не происходит» на телефоне: ответ ИИ не разбирался (внутри перевода стояла цитата в кавычках „…“, а сам ответ был в типографских “…”), а сообщение об ошибке выводилось в самом низу длинной формы, вне экрана.
- `recoverResponseSyntax` (`app/parseModelResponse.ts`): кавычки, открытые «нижней» „, закрываются “ или ” (русская и польская типографика), “…” и ”…“ работают как раньше; незакрытая „ по-прежнему ошибка, текст не угадывается. Пример из жизни (Менахот 42а:14, Тосафот) разбирается целиком: все поля, `tosafot[0].ref`, перевод с цитатой на месте.
- Результат «Разобрать ответ» (`importMessage`) выводится сразу под кнопкой и стирается при правке текста. Если типографские кавычки сопоставить не удалось, к сообщению добавлено пояснение.
- Пробовал и отказался: убирать лишние закрывающие скобки в конце ответа. В этом случае они были следствием «съехавшей» структуры, и вместе с ними пропал бы блок `tosafot`.
- Проверка: тесты (116); Playwright — редактор под тестовым пользователем (локальная база, заголовки `oai-authenticated-user-*`), вставка настоящего ответа: компьютер 1280×800 и iPhone-профиль Chromium — сообщение «Ответ разобран» под кнопкой, поля заполнены; для оборванного ответа — понятная ошибка под кнопкой. Настоящий WebKit (Safari) в этой среде запустить не удалось.

## 06.11.2026 — шапка прячется и на телефоне в горизонтальном положении
- Раньше скрытие шапки при прокрутке работало только при ширине ≤640 px; в горизонтальном положении телефон шире, и шапка оставалась.
- Теперь отдельное условие: `(max-width: 640px), (pointer: coarse) and (max-height: 500px)` (узкий экран или сенсорный экран малой высоты). Раскладка (`isMobile`, PanZoom) не менялась; на компьютере с мышью шапка по-прежнему закреплена.
- Проверено в Playwright (iPhone 13 landscape: вниз — скрыта, вверх — возвращается; десктоп 1280 — без изменений). Не выложено.

## 06.11.2026 — диагностическая панель `?debug=1`
- Открыть сайт с `?debug=1` (например `https://daf-ru.kivaon.workers.dev/?debug=1`): внизу появляется панель с текстом для копирования («Копировать»).
- Содержимое: устройство и браузер, размеры экрана, сеть, проверка современных функций (Array.at, structuredClone, dvh и др.), живые запросы (Sefaria текст/связи, PDF листа, статьи) со статусом и временем, состояние страницы, медленные/неудачные загрузки, ошибки с момента открытия (в т.ч. до запуска приложения: `app/debugBoot.ts`). Обновляется каждые 15 с.
- Без `?debug=1` ничего не добавляется (кроме крошечного скрипта-условия). Файлы: `app/DebugPanel.tsx`, `app/debugBoot.ts`, `app/layout.tsx`, `app/globals.css`.

## 08.11.2026 — разбор ответа: артефакты копирования из ChatGPT
- Из части страниц ChatGPT JSON копируется с «\» в конце каждой строки и «&#x20;» в начале (пробелы отступа). Разбор падал: «Название поля должно быть в двойных кавычках».
- `recoverResponseSyntax` (только при неудаче обычного разбора) убирает «\» в конце строки после структурного символа (`{ [ , ] } "`) и заменяет `&#x20;`/`&nbsp;` в начале строки пробелами. Тест в `tests/response-diagnostics.test.ts`. Не выложено.

## 16.11.2026 (Claude Code) — тестовая ветка `test-vocalized`: настройки показа и режим «Весь лист» (локально, не выложено)
- Ветка `test-vocalized` от `main` (84c3a96). Демо (Worker `daf-ru` на workers.dev и его D1) не менялось: ничего не выкладывалось, `git push` не делался. Рабочая копия `work/daf-ru` — устаревший бэкап от 20.10, актуален этот каталог.
- Панель «Вид» (кнопка рядом с печатью): режим «По реплике» / «Весь лист»; переключатели Оригинал, Заголовок, Перевод, Объяснение, Раши, Тосафот; готовые виды («Всё», «Только перевод», «Оригинал и перевод», «Без Раши и Тосафот»). Хранится в `localStorage` (`daf-ru-view-v1`), база не затрагивается; повреждённый набор заменяется значениями по умолчанию. Файлы: `app/viewSettings.ts`, `app/ViewSettingsPanel.tsx`, правки `app/HomeClient.tsx`, `app/globals.css`.
- «Весь лист» (вариант A): `app/PageFlow.tsx` + `app/pageFlowModel.ts` показывают переводы всех реплик стороны сплошным текстом, перевод выбранной реплики выделен, клик или Enter по куску выбирает реплику (и подсветку на PDF). Реплики без перевода показываются серым ивритским оригиналом с пометкой «нет перевода». В карточке выбранной реплики остаются заголовок, оригинал, объяснение, Раши и Тосафот; её перевод в карточке не дублируется. Составные реплики берут свою часть из `parts`.
- API: `GET /api/articles?tractate=…&page=2a` (только чтение) отдаёт переводы всех реплик стороны. Запрос по `ref` не менялся.
- Переключатель «Огласовки» пока недоступен («скоро»): данных Dicta в приложении ещё нет. Функция `originalText` в `app/viewSettings.ts` готова принять огласованный текст.
- Проверка: 126 тестов проходят (добавлено 9: `tests/view-settings.test.ts`, `tests/page-flow.test.ts`), `tsc --noEmit` чисто. Локально в браузере (локальная D1, загружен снимок 64 статей из `db-snapshot-20261019-0011`, только в `.wrangler/state`): Bekhorot 2a — сплошной текст «9 из 12 реплик», выбор по клику, виды «только перевод» и «только Раши», повреждённые настройки, панель на экране телефона 375 px. `eslint` по HomeClient даёт на одну ошибку больше исходной (чтение `localStorage` в эффекте, как в уже существующих местах).
- Не сделано: огласованный текст Dicta, словарь, режим для печати «в текущем виде».

## 16.11.2026 (Claude Code) — огласованный оригинал на 3 листах (тестовая ветка `test-vocalized`, не выложено)
- Листы: Berakhot 2a, Bekhorot 2a, Pesachim 2a. Источник огласовок: Dicta, `Talmud-Bavli-with-Nikud`, коммит 8772e90, вариант «малэ», CC BY-SA. Нумерация реплик и границы: Sefaria, версия Wikisource Talmud Bavli (CC-BY-SA).
- Правило: текст и огласовки Гемары берутся из Dicta, Sefaria даёт refs и границы. Слово Sefaria без пары (метки «גמ׳/מתני׳») остаётся без огласовок; ссылки на источники в скобках — как у Sefaria; сокращения (אע"פ, קמ"ל, ר') разворачиваются словами Dicta; короткие замены (עובד כוכבים → נָכְרִי) идут по Dicta и записываются в журнал. Сторона с долей совпадения ниже 98% помечается `use:"plain"` и показывается без огласовок. На трёх листах совпадение 100%.
- `scripts/build-vocalized.py` собирает `public/vocal/<Трактат>/<сторона>.json` (≈10 КБ на сторону) и журнал расхождений; Sefaria-тексты скрипту подаются заранее (у скриптов Sefaria блокирует доступ, тексты взяты через браузер). `public/vocal/ATTRIBUTION.txt` — авторство и лицензии.
- `app/vocalized.ts`: подпись реплики (FNV-1a по буквам) сверяется с живым текстом Sefaria; не совпала, нет файла или сторона `plain` — прежний текст. Переключатель «Огласовки» в панели «Вид» включён там, где есть данные, иначе недоступен («нет данных»). В карточке выбранной реплики и в сплошном тексте листа показывается огласованный оригинал; под ним подпись «Огласовки: Dicta … CC BY-SA».
- Проверка: 134 теста (8 новых, `tests/vocalized.test.ts`: воспроизведение каждой реплики, подписи, известные слова, сокращения), `tsc` чисто. В браузере: огласовки на трёх листах, выключение переключателя, лист без данных (Pesachim 2b: текст без огласовок, переключатель недоступен).
- Не сделано: задание для AI (`promptForAI`) и пакетный редактор по-прежнему получают текст без огласовок; печать; клик по слову и словарь; Раши и Тосафот без огласовок. Составные реплики через границу листа берут огласовки только для текущей стороны.

## 16.11.2026 (Claude Code) — клик по слову и словарная карточка (тестовая ветка `test-vocalized`, не выложено)
- Клик по ивритскому слову открывает карточку: слово (с огласовками, если они показаны), основа, часть речи, значения по-русски, «В этом месте» (значение для конкретной реплики), примечание, «＋ В мою коллекцию» (существующая личная коллекция). Закрытие: Esc, ×, клик вне карточки. На узком экране карточка снизу.
- Где работает: оригинал реплики в статье (с огласовками и без), оригиналы Раши и Тосафот в статье, ивритский оригинал реплики без перевода в сплошном тексте листа, PDF. На PDF клик по слову выбранной реплики или комментария, привязанного к ней, открывает карточку; клик по слову другой реплики выбирает реплику, как раньше; Alt/Option-клик по любому слову листа открывает карточку, не меняя выбор. Для слов с PDF (только буквы) в карточке показываются огласованные формы из Dicta.
- Как устроено: `app/wordAtPoint.ts` (слово под точкой клика по тексту страницы, без обёртывания слов), `app/WordCard.tsx`, `app/lexicon.ts` (индекс форм по буквам без огласовок, снятие приставки, кандидаты), `app/vocalized.ts` (`vocalFormsFor`), `PdfDafViewer` (`onWordClick`, слова всей страницы из текстового слоя, `openWord`).
- Словарь пока тестовый: `public/lexicon/test.json`, 35 статей-черновиков на слова трёх листов, **не проверены редактором** (в карточке подпись). Нет разбора морфологии: поиск по точной форме и по форме без одной приставки.
- Проверка: 141 тест (7 новых, `tests/lexicon.test.ts`), `tsc` чисто. В браузере: клик в оригинале статьи, в оригинале Раши, без огласовок, в сплошном листе (реплика без перевода), на PDF (слово выбранной реплики, слово Раши, Alt-клик по другой реплике, обычный клик в другой реплике выбирает её). `eslint` по HomeClient и PdfDafViewer даёт на одну ошибку больше (setState в эффекте при загрузке словаря).
- Не сделано: клик по русским словам перевода (термины, пока не нужны); значения «по контексту» кроме нескольких заданных вручную; разбор форм; настоящий словарь.

## 16.11.2026 — решения по объёму (по слову пользователя)
- Русский текст не получает словарных реакций: ни подсветки ивритского слова по русскому, ни подсказок к русским терминам. Остаётся как реализовано: клик по переводу реплики в режиме «Весь лист» (или по реплике в статье) выбирает реплику целиком, выделяя её перевод и её оригинал на PDF.
- Словарь работает только в направлении иврит/арамейский → русский (клик по ивритскому слову).
- Карточка слова: перевод первым и крупно, грамматика мельче и после него; основной вариант A, режимы «Кратко»/«Учёба» как настройка (формат ещё обсуждается).

## 16.11.2026 (Claude Code) — частотный анализ огласованного Талмуда Dicta (тестовая ветка, не выложено)
- `scripts/frequency-analysis.py` по 37 трактатам Dicta (вариант «малэ», коммит 8772e90, CC BY-SA, Meila и Meilah совпадают, считаются один раз): 5 350 сторон, 1 855 492 слова, 91 375 разных написаний (35 594 из них встречаются один раз, это 1,9% текста), 112 050 огласованных форм. Результаты в `analysis/frequency/`: `summary.md/json`, `top-forms.csv` (5 000 форм, 2 примера для первых 3 000), `top-stems.csv`, `top-ngrams.csv` (кандидаты в формулы), `per-tractate.csv`; `all-forms.csv.gz` не в git (воспроизводится скриптом).
- Покрытие текста самыми частыми: написаний 100 → 30,8%, 1 000 → 60,8%, 3 000 → 73,9%, 5 000 → 79,4%, 20 000 → 91,8%. Основ (грубая оценка: снята одна цепочка приставок, остаток должен быть в корпусе и встречаться сам не реже 30% от отнесённых форм; суффиксы и спряжение не разбираются, возможны ложные слияния вроде «דיין» с «דין», «שמאי» с «מאי»): 54 870; 1 000 → 70,3%, 3 000 → 83,8%, 5 000 → 88,7%, 10 000 → 93,8%.
- Огласовки неоднозначны у 15,7% написаний, но они составляют 67,6% слов текста (частые слова: אמר, לא, כל…): в частотном ядре выбор огласовки по контексту важен.
- Сочетания: `top-ngrams.csv` (например, «קא משמע לן» 1 469, «מאי טעמא» 2 213, «תנו רבנן» 1 982, «אמר רב» 8 893).
- Проверка: `python3 -m unittest scripts/test_frequency_analysis.py` (7 проверок), `npm test` 141. Тексты Sefaria для анализа не нужны, ref и сопоставление не используются; морфология накладывается поверх: записи по формам и основам, поля разбора добавляются без пересчёта частот.

## 16.11.2026 (Claude Code) — огласовки: сопоставление в приложении и стыковочные реплики (тестовая ветка `test-vocalized`, не выложено)
- Слова Dicta по трактатам лежат в `public/vocal/words/<Трактат>.json` (пока Berakhot, Bekhorot, Pesachim; собирает `scripts/build-vocal-words.py`; 0,7–1,4 МБ каждый, после gzip 114–233 КБ). Приложение (`app/vocalAlign.ts`) само сопоставляет их с живым текстом Sefaria тех же сторон и с теми же правилами, что `scripts/build-vocalized.py` (eq/var/ab/sub/sef/dic/cite, порог 98%). Результат стороны кэшируется в памяти (ключ: издание данных и подписи реплик), файл трактата грузится один раз за страницу. Ранее собранные по сторонам файлы `public/vocal/<Трактат>/<сторона>.json` остаются запасным вариантом и эталоном для тестов.
- Стыковочные реплики (в начале и в конце стороны): сопоставляются текущая и обе соседние стороны (те же загруженные пакеты Sefaria, которые приложение уже использует для составных реплик), огласованы обе части. Проверено: Pesachim 3a:14 + 3b:1 (конец стороны 3а и начало стороны 3б), обе части с огласовками.
- Проверка на живом Sefaria по всем сторонам трёх трактатов, 484 стороны: огласовки на 482 (Berakhot 125/125, Bekhorot 117/119, Pesachim 240/240), среднее совпадение слов 99,65–99,88%, среднее время сопоставления 2,3–7,3 мс на сторону, максимум 25,7 мс (Berakhot 52b), общий прогон 111 с (в основном сеть). Две стороны ниже порога и показываются без огласовок: Bekhorot 58b (97,1%: у Sefaria числа буквами ב' ג' ד', у Dicta словами) и Bekhorot 32b (97,4%: сокращения вроде דב"ש, מ"ט, אפי' в нескольких подряд местах). Правила сокращений можно расширить: сейчас раскрываются только сокращения из первых букв слов.
- Тесты: 150 (новые `tests/vocal-align.test.ts`: сопоставление в приложении воспроизводит готовые файлы трёх листов слово в слово, синтетические случаи, кэш), `tsc` чисто. Данные на остальные 34 трактата не собирались: для этого достаточно `scripts/build-vocal-words.py` по скачанным файлам Dicta (≈28,6 МБ до сжатия).

## 16.11.2026 (Claude Code) — огласовки на все трактаты каталога, загрузка при каждом открытии (тестовая ветка `test-vocalized`, не выложено)
- Файлы слов Dicta собраны для 36 трактатов каталога (нет только Shekalim, у Dicta его нет): `public/vocal/words/<Имя_в_Sefaria>.json`, всего 32 МБ до сжатия, 4,9 МБ после gzip; самые большие Shabbat (1,97 МБ, 314 КБ gzip), Sanhedrin (292 КБ), Bava Batra (236 КБ), Chullin (234 КБ). `scripts/build-vocal-words.py` принимает пары «Имя_у_Dicta=Имя в Sefaria»; названия по каталогу проверяет тест.
- Загрузка без постоянного кэша: файл трактата берётся при каждом открытии страницы (дальше обычный кэш браузера), сопоставление считается заново, результат запоминается только в памяти открытой страницы. Ожидание файла ограничено 6 с, оригинал в карточке скрыт (место занято), пока файл не пришёл или не отказал, чтобы текст не «перескакивал» с огласовками.
- Проверка на живом Sefaria: выборка 6 сторон по каждому из 36 трактатов (216 сторон): огласовано 213, без огласовок 3 (Shabbat 157b 88,2%, Megillah 2a 97,9%, Sanhedrin 113b 96,8%, причина — расхождения изданий), сбоев загрузки нет, максимум сопоставления 11,5 мс. Shabbat 2a открывается с огласовками, файл слов грузится параллельно трём запросам к Sefaria (их длительность 0,5–1,3 с).
- Dicta во время работы сайта не вызывается вообще: данные скопированы один раз в приложение. Вариант хранить слова в D1 (по строке на сторону) возможен, но нужен только если важно уменьшить передачу (несколько КБ вместо 114–314 КБ на трактат).
- Тесты: 151.

## 16.11.2026 (Claude Code) — ветка `work-vocalized-settings`: огласовки и панель «Вид» без словаря (готово к решению о слиянии, не выложено)
- Ветка создана от `main` (84c3a96) отдельной рабочей копией `work/daf-ru-release-work`; в неё перенесены только два коммита тестовой ветки: панель «Вид» с режимом «Весь лист» и огласованный оригинал Гемары на трёх листах. Словарь, клик по слову, частотный анализ в неё не входят (остаются в `test-vocalized`).
- Что получит читатель: панель «Вид» (режим «По реплике» / «Весь лист»; оригинал, заголовок, перевод, объяснение, Раши, Тосафот; готовые виды; настройки хранятся в браузере) и огласованный оригинал на Berakhot 2a, Bekhorot 2a, Pesachim 2a с подписью Dicta (CC BY-SA); на остальных листах показывается прежний текст, переключатель «Огласовки» там недоступен. База и задание для AI не менялись; добавлен только читающий запрос `GET /api/articles?tractate=…&page=…`.
- Проверка в этой ветке: 134 теста, `tsc` чисто, `npm run build:cloudflare` проходит, в браузере (локальная D1, порт 3112): огласовки, панель, «Весь лист» (10 из 12 реплик переведено), клик по ивриту не открывает карточку.
- Слияние в `main`, `git push` и выкладка на Worker не выполнялись.

## 16.11.2026 (Claude Code) — подвал: авторство Dicta внизу страницы (в `main`, не выложено)
- Ветка `work-vocalized-settings` слита в `main` перемоткой по слову пользователя (`git push` и выкладка не выполнялись).
- Подвал (`app/layout.tsx`, `.siteFooter`) теперь четыре строки по центру: «Daf-Ru — проект Pitronot Group, 2026»; «Версия 81 · Опубликовано 12.10.2026»; «Использованы материалы Sefaria»; «Огласовки: Dicta — Израильский центр анализа текстов, лицензия CC BY-SA» (ссылки на Sefaria и dicta.org.il). Подпись Dicta убрана из карточки реплики. Первую строку заменил на предложенную формулировку вместо «© 2026 Pitronot Group»; при каждом выпуске по-прежнему обновлять номер версии и дату в `app/layout.tsx`.

## 16.11.2026 (Claude Code) — подвал: «учебный проект», объединённая строка источников; выкладка по слову пользователя
- Подвал стал трёхстрочным: «Daf-Ru — учебный проект Pitronot Group, 2026»; «Версия 81 · Опубликовано 12.10.2026»; «Использованы материалы: Sefaria и Dicta (огласовки; лицензия CC BY-SA)» (ссылки на sefaria.org, dicta.org.il и страницу лицензии CC BY-SA 4.0; номер версии 4.0 в репозитории Dicta не указан, взят как наиболее вероятный).

## 16.11.2026 (Claude Code) — выкладка: огласовки на 3 листах, панель «Вид», новый подвал (по слову пользователя)
- По явному «да, выкладываем» выполнены `npm run build:cloudflare`, `npx wrangler deploy --config dist/server/wrangler.json` (Worker `daf-ru`, https://daf-ru.kivaon.workers.dev), версия **d60971bd-3a18-43b0-9988-496c150605cc** (до неё последняя была 60e4470a-d5c4-4525-9394-c8814216a221 от 08.11 00:08 +0200, совпадает с коммитом 84c3a96). Миграции D1 не требовались (`No migrations to apply`). Откат: `npx wrangler rollback` на 60e4470a (версии кода и статические файлы вернутся, база не менялась).
- Проверено на живом сайте: `/` 200; `/api/articles` по реплике 200, по стороне листа (`page=2a`) 200, с неверной стороной 400; `/vocal/Berakhot/2a.json`, `/vocal/Bekhorot/2a.json`, `ATTRIBUTION.txt` 200; `/api/users` без входа 403, `/admin` и `/translation-map` 307; в подвале новый текст.
- `git push origin main`: c243b7c..07fffff. В `origin/main` ушли и ранние коммиты (мобильная версия, письма, подсветка Раши/Тосафот и др.), которые уже были выложены на Worker, но не отправлены на GitHub.
- В выкладку не входят: словарь, клик по слову, частотный анализ (ветка `test-vocalized`).

## 16.11.2026 (Claude Code) — ускорение загрузки листа: ветка `perf-pdf-prefetch` (не в main, не выложено)
- Причина жалобы «9–10 сек» (на живом сайте): критический путь = JS → 9 параллельных запросов к Sefaria (тяжёлые `links/<сторона>?with_text=1`, 3–14 с, у следующей стороны дольше всего) → только потом PDF и pdf.js → ~1,8 с расчёта на клиенте. Огласовки добавляют миллисекунды (сопоставление 2–12 мс, файл слов 114–314 КБ gz идёт параллельно).
- Сделано: PDF листа и pdf.js (и воркер) запрашиваются сразу при монтировании, параллельно с Sefaria; байты PDF кешируются в памяти (до 6 файлов); через 1,5 с после готовности префетчатся PDF соседних сторон (`app/pdfNeighbours.ts`, `tests/pdf-prefetch.test.ts`). Кеш PDF на сервере и в браузере уже был (`/api/daf-pdf`: cacheEverything + max-age 86400).
- Не сделано (обсудить): отложить `links` соседних сторон (вторая волна; тексты соседей для стыковочных реплик лёгкие, 0,4–0,6 с, остаются в первой волне); показать оригинал сразу без огласовок и подменить после загрузки файла слов; измерения у пользователя через `?debug=1`.
- Проверка: `tsc` чисто, 137 тестов. Слияние, `git push`, выкладка не выполнялись.

## 16.11.2026 (Claude Code) — первый показ листа: статья не ждёт комментарии и соседей (ветка `perf-pdf-prefetch`)
- `app/HomeClient.tsx`: загрузка разбита на волны. Статья показывается, как только пришёл текст текущей стороны (раньше — после всех девяти запросов, включая тяжёлые `links?with_text=1` трёх сторон). Комментарии Раши и Тосафот текущей стороны появляются сразу по приходу links (пока их нет — строка «Загружаем комментарии…»); links соседних сторон идут фоном.
- Стыковка: текст соседней стороны нужен до показа только если краевая реплика может продолжаться через границу (необходимое условие `boundaryContinues`, проверяется по Davidson текущей стороны: первая реплика — английский с маленькой буквы; последняя — предложение не закончено). Иначе соседние тексты догружаются фоном и границы пересчитываются.
- PDF ждёт все links (`linksReady`), как и раньше: разметка комментариев в нём зависит от комментариев соседних сторон. «Создать статью» заблокирована, пока не пришли все links.
- Кеш ответов Sefaria в памяти (до 48 записей): раньше при переходе на соседнюю сторону все 9 запросов шли заново. Запросы больше не отменяются при смене листа (они пригодятся как кеш).
- Замеры на холодных листах (локально, Sefaria без кеша): статья 1,9 с (было 6–10 с); PDF с разметкой 6,9 с (ждёт links, у Sefaria на холодной стороне до 4–12 с). Огласовки в этой ветке не затронуты (ветка `vocal-all-tractates` отдельная).
- `tsc` чисто, 137 тестов. Слияние, `git push`, выкладка не выполнялись.

## 16.11.2026 (Claude Code) — разметка PDF не ждёт links соседних сторон (ветка `perf-pdf-prefetch`)
- `app/PdfDafViewer.tsx`: выравнивание Гемары по PDF (около 1 с) не зависит от комментариев, поэтому его результат хранится (`alignCache`, ключ — url, масштаб, ссылка на `segments`). Когда позже приходят комментарии соседних сторон, лист размечается заново из этого результата; завеса «Размечаем лист…» при этом не показывается второй раз (`drawnKey`).
- `app/HomeClient.tsx`: PDF стартует, когда пришли комментарии текущей стороны (`commentsReady`); `neighborComments` передаются после `linksReady` (до этого — постоянная пустая константа, чтобы не было лишних перерисовок).
- Замер локально, холодная сторона (Bekhorot 35b; links соседей 11–12 с): статья 0,6 с, PDF размечен и подсвечен 2,5 с (раньше ждал ~12 с), завеса показана один раз.
- Остаётся: подсветка комментариев, напечатанных на листе, но относящихся к соседней стороне, появляется только когда придут links соседей. `tsc` чисто, 137 тестов; слияния, push и выкладки не было.

## 16.11.2026 (Claude Code) — выкладка ускорения загрузки листа (по слову пользователя «Слить и выложить»)
- Ветка `perf-pdf-prefetch` слита в `main` перемоткой (50c5c76), `npm run build:cloudflare`, `npx wrangler deploy --config dist/server/wrangler.json`: версия **f5f13def-fefb-4663-927c-228daa235ae4** (предыдущая d60971bd-3a18-43b0-9988-496c150605cc, откат: `npx wrangler rollback`). Миграции D1 не требовались. `git push` не выполнялся.
- Проверено на живом сайте: `/` 200, `/api/articles` 200, `/vocal/Bekhorot/2a.json` 200, `/api/users` 403, `/admin` 307, подвал на месте.
- Замер на живом сайте (холодный лист Bekhorot 41b): links 3,6–6,4 с, но статья показана на 17,5 с из-за одного запроса Sefaria `texts/Bekhorot.41b/he/Wikisource_Talmud_Bavli` (14,7 с, остальные тексты 0,7–2 с). Это задержка Sefaria на холодной стороне, не очередь у нас. Следующий возможный шаг: собственный кеш текстов Sefaria на Worker (Cache API/D1) и прогрев соседних сторон.

## 16.11.2026 (Claude Code) — снимок текстов Sefaria (ветка `snapshot-texts`, не в main, не выложено)
- Зачем: на живом сайте один запрос Sefaria к тексту холодной стороны шёл 14,7 с и задерживал показ статьи. Теперь текст стороны берётся с нашего сервера.
- `public/text/<Трактат>/<сторона>.json`: 5 332 стороны, 36 трактатов (Shekalim в Sefaria как Бавли нет, он и раньше не открывался), версия Sefaria «Wikisource Talmud Bavli» (CC BY-SA), собрано 16.11.2026. В файле очищенные реплики с исходными номерами Sefaria и 4 признака «реплика продолжается через границу листа». Текстов Davidson (CC BY-NC) в снимке нет, только эти признаки; проверено, что они дают то же решение, что прежняя проверка по текстам (тест `tests/sefaria-snapshot.test.ts`).
- Размер: около 17–25 МБ, около 4,5 МБ в сжатом виде; в выкладке 5 363 файла (лимит Cloudflare 20 000).
- `app/sefariaSnapshot.ts` (чистые функции, загрузка файла с таймаутом 4 с), `app/HomeClient.tsx`: `loadSideText` сначала берёт снимок, при отсутствии файла, ошибке или повреждении — прежний путь через Sefaria. `links` (Раши, Тосафот) по-прежнему идут у Sefaria.
- Сборка: `scripts/snapshot-collector/` (сборщик в браузере, потому что Sefaria блокирует скрипты) и `scripts/build-text-snapshot.ts`. Сверка с живой Sefaria на 14 сторонах разных трактатов: текст и признаки совпали во всех.
- Замер локально (Menachot 61a): статья за 0,3 с, ни одного запроса к Sefaria за текстом. Ограничение замеров: в фоновой вкладке панели PDF не дорисовывается, вкладку нужно выводить на передний план.
- `tsc` чисто, 141 тест. Слияние, push и выкладка не выполнялись.
- Риск: если Sefaria изменит текст, а снимок устареет, индексы реплик могут разойтись с `links`; обновлять снимок сборщиком.

## 16.11.2026 (Claude Code) — выкладка снимка текстов (по слову пользователя «Слить и выложить»)
- `snapshot-texts` слита в `main` перемоткой (f9369ce), `npm run build:cloudflare`, `npx wrangler deploy --config dist/server/wrangler.json`: версия **406ac663-ff1e-45bf-b20b-4fab77838f28** (предыдущая f5f13def-fefb-4663-927c-228daa235ae4; до неё d60971bd-3a18-43b0-9988-496c150605cc). Откат: `npx wrangler rollback`. Миграции D1 не требовались. `git push` не выполнялся.
- Проверено на живом сайте: `/`, `/api/articles`, `/text/...json` — 200; `/api/users` 403; `/admin` 307.
- Замер на живом сайте (холодный лист Sanhedrin 77b): статья за 0,5 с, запросов к Sefaria за текстом 0 (3 файла снимка). PDF с разметкой 11,7 с: ждёт `links` текущей стороны, который Sefaria отдавала 10,2 с. Следующий кандидат на ускорение: комментарии Раши/Тосафот (облегчённые запросы `Rashi_on_*`, снимок или кеш на Worker).

## 16.11.2026 (Claude Code) — снимок комментариев Раши и Тосафот (ветка `snapshot-comments`, не в main, не выложено)
- Причина: на живом сайте PDF с разметкой ждал `links` текущей стороны (10,2 с на холодном листе), а полный список links весит 0,3–1,6 МБ, хотя нужны только Раши и Тосафот (1–8 КБ).
- `public/comments/<Трактат>/<сторона>.json`: 5 332 стороны, 141 155 записей (название, ссылка, привязка, текст). Около 13,7 МБ в сжатом виде; в выкладке станет 10 696 файлов, 94 МБ (лимит Cloudflare 20 000 файлов). Собрано 16.11.2026 через 8 вкладок браузера (сборщик `scripts/snapshot-collector/collector-links.*`, сборка `scripts/build-comment-snapshot.ts`, без пропусков: по каждой стороне прежний разбор `sourceComments` отрабатывает без ошибок).
- `app/sefariaSnapshot.ts` (форматы, загрузка с таймаутом 4 с), `app/HomeClient.tsx`: `loadSideLinks` сначала берёт снимок и восстанавливает из него записи в том виде, в каком их отдаёт Sefaria, дальше работает прежний `sourceComments` без изменений; нет файла или он повреждён — прежний живой запрос. Тесты: результат `sourceComments` по снимку совпадает с результатом по полному списку.
- Сверка с живой Sefaria на 6 сторонах (Gittin, Niddah, Menachot, Sanhedrin, Bava Batra, Shabbat): записи совпали полностью (ещё 2 проверки не удались из-за сбоя запроса, не из-за различий).
- Замер локально (Gittin 33a): ни одного запроса к Sefaria; лист размечен за 2,9 с (из них около 2,5 с — гидрация dev-сервера), карточки Раши и подсветка на месте.
- `tsc` чисто, 143 теста, `npm run build:cloudflare` проходит. Слияние, push и выкладка не выполнялись.
- Риск: после правок Раши/Тосафот в Sefaria снимок устареет; пересобирать сборщиком. Остальные комментаторы (не Раши и Тосафот) приложение и раньше не показывало.

## 16.11.2026 (Claude Code) — выкладка снимка комментариев (по слову пользователя «Слить и выложить»)
- `snapshot-comments` слита в `main` перемоткой (13389c0), сборка и `npx wrangler deploy --config dist/server/wrangler.json`: версия **f518ee5d-d98c-49f4-af7f-6e0024a63e24** (предыдущая 406ac663-ff1e-45bf-b20b-4fab77838f28, до неё f5f13def, d60971bd). Откат: `npx wrangler rollback`. Миграции D1 не требовались. `git push` не выполнялся. В выкладке 10 696 файлов (94 МБ).
- Проверено на живом сайте: `/`, `/api/articles`, `/text/...`, `/comments/...` — 200; `/api/users` 403; `/admin` 307.
- Замер на живом сайте (Kiddushin 44b, холодный): запросов к Sefaria 0; тексты, комментарии и PDF пришли за 0,5–1,2 с; PDF размечен и подсвечен на 6,9 с (в iframe панели браузера, замер с повышенной погрешностью). Остаток — клиентский расчёт разметки PDF (pdf.js, выравнивание, около 1–2 с на локальных замерах): следующий кандидат на ускорение (вынос в Web Worker, лёгкая первая разметка).

## 16.11.2026 (Claude Code) — разметка PDF: главный тормоз найден и ускорен (ветка `perf-pdf-profile`, не в main, не выложено)
- Профиль разметки одного листа (локально, Kiddushin 44b; 908 слов в колонках Раши/Тосафот, 32 своих и 12 соседних комментариев): ожидание pdf.js и файла PDF около 1,1 с (сеть), разбор PDF 0,05 с, выравнивание Гемары 0,02 с, **`alignColumns` (выравнивание колонок Раши и Тосафот с текстом комментариев) 1,1–1,2 с**, остальное (поиск диббуров, переполнение, отрисовка) около 0,1 с. То есть раньше «выравнивание ~1 с» относилось к `alignColumns`, а не к Гемаре.
- Причина: в таблице локального выравнивания (слов колонки × слов комментариев, около сотен тысяч клеток, до 8 раундов на колонку и комментатора) в каждой клетке заново вычислялись признаки слов (регулярные выражения, таблица счётчиков букв).
- Исправление (`app/pdfAlignment.ts`): признаки слова (длина, слово без נ/ן, скелет, набор букв) считаются один раз на слово; быстрый отсев по набору букв даёт тот же вердикт, что прежняя проверка «похожи ли слова». Результат выравнивания тот же: тест `tests/pdf-alignment.test.ts` сравнивает с копией прежней реализации на 40 случайных наборах слов (совпадают оценка и все соответствия).
- Замер после правки: `alignColumns` 150–210 мс вместо 1,1–1,2 с; от старта разметки до отрисовки листа около 0,42 с (на листе, где PDF уже на месте).
- `tsc` чисто, 144 теста. Слияние, push и выкладка не выполнялись. Временные метки времени из кода убраны.

## 16.11.2026 (Claude Code) — выкладка ускорения выравнивания колонок (по слову пользователя «Слить и выложить»)
- `perf-pdf-profile` слита в `main` перемоткой (90a1406), сборка и `npx wrangler deploy --config dist/server/wrangler.json`: версия **40c174bf-cfee-4df5-984a-434fe5b55913** (предыдущая f518ee5d-d98c-49f4-af7f-6e0024a63e24; ранее 406ac663, f5f13def, d60971bd). Откат: `npx wrangler rollback`. Миграции D1 не требовались. `git push` не выполнялся.
- Проверено на живом сайте: `/`, `/api/articles`, `/text/...`, `/comments/...` — 200; `/api/users` 403; `/admin` 307.
- Замер на живом сайте (холодные листы, окно панели браузера): Kiddushin 50a — статья 0,5 с, PDF размечен 2,1 с (было 6,9 с); Shabbat 120b — статья 0,6 с, PDF 5,4 с (вероятно, холодный файл PDF у Shas.org); запросов к Sefaria 0.

## 16.11.2026 (Claude Code) — ветка `vocal-all-tractates`: огласовки на все трактаты каталога без словаря (готова к решению о слиянии, не выложено)
- Ветка от `main` (b0bbd89): сопоставление слов Dicta с живым текстом Sefaria в приложении (`app/vocalAlign.ts`), 36 файлов слов (`public/vocal/words/`, 32 МБ до сжатия, 4,9 МБ после), `scripts/build-vocal-words.py`, тесты (`tests/vocal-align.test.ts`), правки `app/HomeClient.tsx` (свою и соседние стороны сопоставляет приложение; стыковочные реплики огласованы в обеих частях; оригинал в карточке скрыт до прихода файла, ожидание не дольше 6 с). Словарь, клик по слову и частотный анализ в неё не входят.
- Проверка: 144 теста, `tsc` чисто, `npm run build:cloudflare` проходит (клиентская часть 47 МБ, из них слова 32 МБ). В браузере на ветке: Pesachim 3a:14 + 3b:1 (конец и начало стороны), обе части с огласовками; Shabbat 2a (самый тяжёлый файл, 2 МБ) огласован. Проверки на живом Sefaria (484 стороны трёх трактатов и выборка 216 сторон по всем трактатам) описаны выше в записях по `test-vocalized`: огласовано 482/484 и 213/216.
- Слияние в `main`, `git push` и выкладка не выполнялись.

## 16.11.2026 (Claude Code) — слияние `vocal-all-tractates` в `main` (по слову пользователя «Слить огласовки»; не выложено)
- Ветка огласовок на все трактаты слита в `main` (`app/vocalAlign.ts`, 36 файлов слов `public/vocal/words/`, сопоставление с текстом Sefaria в приложении). Конфликт был только в `app/HomeClient.tsx` (ветка шла от прежнего `main`, до ускорения загрузки): изменения огласовок перенесены на новую загрузку (текст из снимка `public/text`, комментарии из `public/comments`) без изменения логики.
- Согласование с ускорением: оригинал с огласовками скрыт, пока не пришёл файл слов трактата, только если включены «Оригинал» и «Огласовки» (`wordsPending`); при выключенных ждать нечего. Файл слов идёт параллельно с остальным и не блокирует показ статьи.
- Проверка: `tsc` чисто, 154 теста, `npm run build:cloudflare` проходит. В браузере (локально): огласовки есть на Gittin 33a (101 знак), Kiddushin 50a (35), Bekhorot 2a (96), оригинал виден через 0,3–1,1 с.
- Выкладка на Worker и `git push` не выполнялись: в выкладке станет заметно больше файлов и веса (слова около 32 МБ, около 5 МБ в сжатом виде).

## 16.11.2026 (Claude Code) — выкладка огласовок на все трактаты (по слову пользователя «Да, выложить»)
- `main` (d380480): `npm run build:cloudflare`, `npx wrangler deploy --config dist/server/wrangler.json`: версия **69df9795-0282-4876-b179-eb398eace344** (предыдущая 40c174bf-cfee-4df5-984a-434fe5b55913; ранее f518ee5d, 406ac663, f5f13def, d60971bd). Откат: `npx wrangler rollback`. Миграции D1 не требовались. `git push` не выполнялся.
- Проверено на живом сайте: `/`, `/api/articles`, `/vocal/words/Gittin.json` (166 КБ сжатый), `/text/...`, `/comments/...` — 200; `/api/users` 403; `/admin` 307.
- Замер на живом сайте (холодные листы, окно панели): Yevamot 60a — огласованный оригинал виден через 1,1 с (66 знаков огласовок), PDF 1,9 с; Chullin 40b — 0,7 с (131), PDF 1,8 с; запросов к Sefaria 0; файл слов 248–265 КБ.

## 16.11.2026 (Claude Code) — `main` слит в `test-vocalized` (по слову пользователя «да»)
- В тестовую ветку влиты ускорение загрузки, снимки текстов и комментариев, ускорение разметки PDF и огласовки на все трактаты (всё это уже в `main`, на Worker и в GitHub). Словарь, клик по слову (карточка слова, `onWordClick` в PDF, `data-ref` на частях оригинала) и частотный анализ остаются только в `test-vocalized`.
- Конфликты: `app/HomeClient.tsx` (трёхстороннее объединение: основа — `vocal-all-tractates`, взята загрузка из `main`, добавлены только изменения словаря), `app/vocalized.ts` (версия `main` + функция `vocalFormsFor`), `app/PageFlow.tsx` (с `data-ref`), `app/globals.css` (стили карточки слова; прежние `.vocalCredit` удалены, подпись Dicta теперь в подвале), `HANDOFF.md`.
- Проверка: `tsc` чисто, 161 тест. В браузере (сервер пользователя :3111, ветка `test-vocalized`): Bekhorot 2a — огласовки (96 знаков), оригинал виден через 1,7 с, запросов к Sefaria 0, клик по слову открывает карточку слова. Не выкладывалось и не отправлялось.

## 16.11.2026 (Claude Code) — карточка реплики не пишет «Разбор пока не сохранён» и «Создать статью», пока статья ещё загружается (в `main`, не выложено)
- Жалоба: на листе (Zevachim 29a:5) в карточке на первые секунды стояло «Разбор» и блок «Источник — Проверенный оригинал из Sefaria. Нажмите «Создать статью»», а через секунду заголовок менялся на «Разбор пока не сохранён» (а для реплики с сохранённой статьёй карточка сначала показывала «нет статьи», потом подменялась на статью). Причина: после ускорения карточка появляется до ответа `/api/articles`, а заглушка «нет статьи» рисовалась всегда, пока статьи нет.
- Исправление (`app/HomeClient.tsx`): заглушка «Источник…» показывается только после ответа API (`currentArticleLoad`); до этого — нейтральная строка «Загружаем сохранённый разбор…». `tsc` чисто, 154 теста. Выкладка и `git push` не выполнялись.

## 16.11.2026 (Claude Code) — «Вид»: перевод отключить нельзя (по слову пользователя «Исправить и выложить»)
- Из панели «Вид» убран флажок «Перевод»; `normalizeView` (`app/viewSettings.ts`) всегда ставит `translation: true`, в том числе для старых сохранённых в браузере наборов с `translation:false`. Готовые виды не менялись (в них перевод и так включён). Тест: `tests/view-settings.test.ts`. 155 тестов, `tsc` чисто.
- В эту выкладку вошло и исправление заглушки «нет статьи» при загрузке (63fc1af).
- Выкладка: версия **8dad9269-d951-490d-989b-db104a65de4f** (предыдущая 69df9795-0282-4876-b179-eb398eace344). Откат: `npx wrangler rollback`. Миграции D1 не требовались; `git push` не выполнялся. Проверено на живом сайте: `/`, `/api/articles`, `/text/...` 200, `/api/users` 403, `/admin` 307; в панели «Вид» флажка «Перевод» нет, сохранённый в браузере набор с `translation:false` исправляется на `true`.

## 16.11.2026 (Claude Code) — «Подготовка листа» читает текст и комментарии из снимков, а не у Sefaria (в `main`, не выложено)
- Жалоба: в окне «Подготовка листа» (Бехорот 2б) — «Sefaria временно недоступна. Повторите подготовку.». Причина: пакет готовится на сервере (`app/api/batches/route.ts` → `loadBundle` в `app/batchSources.ts`), а Sefaria с сервера отвечает отказом (`!response.ok`); при этом в браузере Sefaria отвечает 200 (проверено), а в тот же момент у самой Sefaria страница талмуда висела на «טוען מידע…» (скриншот пользователя). Чтение листа на сайте от Sefaria больше не зависит (снимки), а подготовка листа зависела.
- Исправление: `loadBundle(tractate, page, assets)` сначала берёт снимок текста и комментариев Раши/Тосафот из статических файлов сайта (`public/text`, `public/comments`; в маршруте — через `env.ASSETS`, при его отсутствии — `fetch` к собственному адресу), стык листов определяется по признакам снимка (`flags`, `continues`); нет снимка или он повреждён — прежний путь через Sefaria. Тест в `tests/batch.test.ts` (нет обращений к Sefaria, ссылки, Раши, стык). 156 тестов, `tsc` чисто, `npm run build:cloudflare` проходит.
- Не проверено в бою: сквозной запуск «Подготовить весь лист» под редактором (нужен вход и binding `ASSETS` на Worker). Выкладка и `git push` не выполнялись.
- Выкладка (по слову пользователя «Да, выложить»): версия **9b7e143a-1e2d-4eee-9981-d0731b024b63** (предыдущая 8dad9269-d951-490d-989b-db104a65de4f). Откат: `npx wrangler rollback`. Миграции D1 не требовались; `git push` не выполнялся. Проверено: `/`, `/api/articles`, `/text/...`, `/comments/...` 200; `/api/users` 403; `/admin` 307; `POST /api/batches` без входа 401. Сквозной запуск «Подготовить весь лист» под редактором не проверялся (нужен вход).

## 16.11.2026 (Claude Code) — без плавающей кнопки «＋ В словарь» и без значка личного словаря (по слову пользователя; в `main`, не выложено)
- По выделению еврейского слова больше не появляется «＋ В словарь»; из шапки убран значок «Словарь». Личный словарь («Моя коллекция») пока не развиваем и не включаем: флаг `PERSONAL_DICTIONARY=false` в `app/HomeClient.tsx` (код и ящик остаются, включить — сменить флаг). Добавлять слова в личный словарь можно будет из словарной статьи, когда вернёмся к вопросу.
- В `test-vocalized` кнопка «＋ В мою коллекцию» в карточке слова тоже скрыта (`onSave` не передаётся, пока `PERSONAL_DICTIONARY=false`); клик по слову и словарная карточка работают как раньше.

## 16.11.2026 (Claude Code) — пилот словаря по частоте: пакет 001 (основы 1–40), 41 статья (только `test-vocalized`)
- Конвейер: `scripts/lexicon-pack.py --from 1 --to 40 --out analysis/lexicon/pack-001.json` собирает пакет по `analysis/frequency/top-stems.csv`: основа, частые написания с огласовками и по два коротких примера из снимка текста (`public/text`). Статьи пишутся в чате по пакету; формат тот же, что у `public/lexicon/test.json` (id, lemma, pos, forms, ru, note, ctx).
- Результат: `public/lexicon/core-001.json`, 41 статья (40 основ + «ההוא» и «משמע» как смежные), только иврит/арамейский → русский, омонимы разведены (напр. «שמאי» не входит в «מאי», «מאמר» не входит в «אמר», «ולא» берётся через снятие приставки). Файл — черновик, не проверен редактором; `status` в файле это говорит.
- Приложение: `app/lexicon.ts` — `mergeLexicons`, `LEXICON_FILES` (основной файл раньше пробного, при повторе id побеждает первый); `HomeClient` грузит оба файла. Тесты `tests/lexicon.test.ts`: формат основного словаря, слияние, снятие приставки. 165 тестов, `tsc` чисто.
- Покрытие (`scripts/lexicon-coverage.ts`, по первым 10 000 написаниям): основной словарь закрывает 26,6% слов текста (точная форма 23,0%, через приставку 3,5%); вместе с пробным — 28,1%; пробный отдельно — 1,8%.
- Проверено в браузере (сервер :3111): клик по «אומר» открывает статью с примером «В этом месте»; кнопки «В мою коллекцию» нет. Не выкладывалось и не отправлялось в GitHub.
- Дальше: пакеты 002+ (основы 41–140, затем по 50), формулы из `top-ngrams.csv` отдельным слоем, правка редактором (приоритет: קטר → воскурение).

## 17.11.2026 (Claude Code) — карточка слова: правки по замечаниям пользователя (только `test-vocalized`)
- Огласовка пишется в той же строке в скобках сразу после слова: «אומר (אוֹמֵר)»; подпись «Огласовка (Dicta):» убрана (авторство Dicta указано в подвале сайта).
- Слово не повторяется: под ним сразу часть речи (и корень, и «разбор: ד + אמר» при снятии приставки); основа показывается («основа …») только если не совпадает с кликнутым словом. Несколько статей под одним написанием остаются отдельными блоками (омонимы: את, על, רב, שמע «слышал» и «Шма»).
- Основной перевод — жирным, без отступа и без маркеров; остальные значения обычным текстом без отступа.
- Примеры: иврит жирным, перевод в «ёлочках» курсивом (`app/richText.ts`, функция `richParts`, тест `tests/rich-text.test.ts`); так же размечаются «В этом месте», дополнительные значения и примечание.
- Корень: поле `root` в статье (`app/lexicon.ts`), выводится после части речи («глагол · корень א־מ־ר»); заполнено у 15 статей пакета 001 (אמר, אומר, שמע, משמע, תניא, בית, יום, בן, רבי, רב, רבנן, רבא, אחד, כל, יהודה); у служебных слов корня нет. 169 тестов, `tsc` чисто.
- Не проверено глазами: на сервере пользователя :3111 после правок страница отдаёт 500 («Network connection lost» в runner-worker vinext) — dev-серверу, судя по всему, нужен перезапуск (`npm run dev`); перезапустить его мне не разрешили.

## 17.11.2026 (Claude Code) — словарь: пакет 002 (основы 41–140), 104 статьи (только `test-vocalized`)
- `scripts/lexicon-pack.py --from 41 --to 140 --out analysis/lexicon/pack-002.json` → статьи `public/lexicon/core-002.json` (104 статьи: имена мудрецов, служебные слова, формулы диалога «קאמר», «קתני», «תנן», «תניא», «הכי», «התם», «הכא», «איכא», числительные, сущ. «דבר», «דין», «תורה», «מקום» и др.). Формат с полем `root` (корень) там, где он есть; примеры «в этом месте» взяты из пакета и переведены. Статус в файле — «черновик, не проверен редактором».
- Подключено: `LEXICON_FILES` в `app/lexicon.ts` (core-001, core-002, test); тест формата основного словаря идёт по обоим файлам, id и формы без огласовок проверяются, повторов id нет; единственное пересечение форм («ואם») убрано.
- Покрытие (`scripts/lexicon-coverage.ts`, по первым 10 000 написаниям): 145 основных статей закрывают 42,3% слов текста (точная форма 39,1%, через приставку 3,3%); пакет 001 давал 26,6%.
- Нужно проверить редактору в первую очередь: имена мудрецов (какой именно Йоси/Элазар/Рабба), «אי», «כי», «שאני», «הרי», «קא», «מר», «ה» (Имя Божье), «אחר»/«אחת»/«שני» (омонимы). 169 тестов, `tsc` чисто. Не выкладывалось и не отправлялось в GitHub.
- Дальше: пакет 003 (основы 141–240), затем формулы из `top-ngrams.csv` отдельным слоем.

## 17.11.2026 (Claude Code) — словарь: пакет 003 (основы 141–240), 105 статей (только `test-vocalized`)
- `scripts/lexicon-pack.py --from 141 --to 240 --out analysis/lexicon/pack-003.json` → `public/lexicon/core-003.json` (105 статей: имена (Йосеф, Аши, Акива, Папа, Хисда, Реш Лакиш, Гамлиэль, Хия, Ханина, Ишмаэль, Натан…), служебные и диалоговые формулы («מהו», «גבי», «היכי», «היינו», «בשלמא», «מנין», «מאי שנא», «דלמא», «יכול», «תימא», «תא שמע», «רישא/סיפא», «כגון»), числительные, храмовые и галахические термины («חטאת», «עולה», «תרומה», «טומאה», «מועד», «רשות», «הלכה»)). Статус в файле — «черновик, не проверен редактором».
- Мелкие артефакты основ разведены: «למה» без «שלמה» (Шломо), «דריש» (толкует) отдельно от «ריש», «יין» без «דיין» и «הויין», «שכן» отдельно от «משכן», «ועד» и «וכל» оставлены на снятие приставки; добавлены смежные «ודאי», «דיין», «הויין», «מוכן», «דומה», «רישא».
- Подключено: `LEXICON_FILES` (core-001, core-002, core-003, test), тест формата по всем файлам, `scripts/lexicon-coverage.ts`. Повторов id и форм между статьями нет, смешения латиницы и кириллицы нет. 169 тестов, `tsc` чисто.
- Покрытие (по первым 10 000 написаниям): 250 основных статей закрывают 50,1% слов текста (точная форма 46,8%, через приставку 3,3%); пакеты 001–002 давали 42,3%, пакет 001 — 26,6%.
- Редактору в первую очередь: «אשר/כאשר», «עלי» (на мне / Эли), «שכן», «מועד» (вол-мועד и праздник), «ראשון» (ришоним), «מותר» (разрешено / остаток), «אית», «הן», «שנא», «פי» и имена (какой именно Хия, Ханина, Ицхак, Аба). Не выкладывалось и не отправлялось в GitHub.
- Дальше: пакет 004 (основы 241–340) либо формулы из `top-ngrams.csv` отдельным слоем.

## 17.11.2026 (Claude Code) — словарь: пакет 004 (основы 241–340), 98 статей (только `test-vocalized`)
- `scripts/lexicon-pack.py --from 241 --to 340 --out analysis/lexicon/pack-004.json` → `public/lexicon/core-004.json` (98 статей: диалоговые формулы «אילימא», «לימא», «איתמר», «אמרינן», «עסקינן», «פשיטא», «הואיל», «שמא», «דילמא», «מנא», «היכא», «השתא», «סלקא», «דקא», «לית/ליכא»; храмовые и галахические термины «מזבח», «קדשים», «מקדש», «קרבן», «אשם», «פסול/כשר», «ספק», «נזיר», «עדים», «יחיד», «שור»; имена Гилель, Леви, Равина, Яаков, Моше; артефакты основ разведены: «מנה / ממנה / שמנה», «מיהא» и «יהא», «דעתך», «מצוה / מצות»; «בכל», «ועל», «ואת», «ורב», «רישא» оставлены на снятие приставки или на прежние статьи).
- Подключено: `LEXICON_FILES` (core-001…004, test), тест формата по всем файлам, `scripts/lexicon-coverage.ts`. Повторов id и форм нет, смешения латиницы и кириллицы нет. 169 тестов, `tsc` чисто.
- Покрытие (по первым 10 000 написаниям): 348 основных статей закрывают 54,9% слов текста (точная форма 51,7%, через приставку 3,2%); после пакета 003 было 50,1%, 002 — 42,3%, 001 — 26,6%. Рост на 100 основ упал с 15,7 до 8 и 4,8 пункта.
- Редактору в первую очередь: «עם» (с / народ), «שם» (имя / там), «בא», «בת» (дочь / мера), «מנא», «מידי», «גב», «שוה», «מועד/מקדש/קדשים» (контекст), «דבי», «הבא», «זרה», «מת». Не выкладывалось и не отправлялось в GitHub.
- Дальше: формулы (`top-ngrams.csv`) отдельным слоем; затем пакеты 005+ (рост каждого пакета уже около 4–5 пунктов).

## 17.11.2026 (Claude Code) — карточка слова: без строки статусов, голубая гамма; словарь: пакет 005 (основы 341–440), 96 статей (только `test-vocalized`)
- Карточка слова: убрана нижняя строка со статусами файлов («Основа словаря по частоте…», «Тестовый черновик…»), которая повторялась по числу файлов; пропс `status` и его передача удалены. Цвета карточки сдвинуты в голубое (фон `#f1f7fc`, рамка `#b6cfe6`, подсветка «В этом месте» `#dcebf8`, акценты `#2f6a9a`). Кнопка «В мою коллекцию» остаётся скрытой (`PERSONAL_DICTIONARY=false`).
- Пакет 005: `scripts/lexicon-pack.py --from 341 --to 440 --out analysis/lexicon/pack-005.json` → `public/lexicon/core-005.json`, 96 статей (формулы «כיצד», «הניחא», «איבעית אימא», «קסבר», «בעינן», «מיתיבי», «נפקא מינה»; термины «גט», «שבועה», «שחיטה», «חולין», «הקדש», «בכור», «דאורייתא», «רוב», «הכתוב», «חצר»; числительные; имена Зейра, Аха, Шешет, Уля, Йирмеяу, Аси). Подключён в `LEXICON_FILES`, тест формата по всем файлам; повторов id и форм нет, смешения алфавитов нет. 169 тестов, `tsc` чисто.
- Покрытие (по первым 10 000 написаниям): 444 основные статьи закрывают 58,5% слов текста (точная форма 55,2%, через приставку 3,3%); пакеты 001–004 давали 26,6 / 42,3 / 50,1 / 54,9%.
- Замечание по среде: dev-сервер пользователя (:3111) после моих правок несколько раз возвращал 500 «Network connection lost» (runner-worker vinext); помогает перезапуск `npm run dev`.
- Не выкладывалось и не отправлялось в GitHub.

## 17.11.2026 (Claude Code) — словарь: пакет 006 (основы 441–540), 100 статей (только `test-vocalized`)
- `scripts/lexicon-pack.py --from 441 --to 540 --out analysis/lexicon/pack-006.json` → `public/lexicon/core-006.json`, 100 статей: диалоговые формулы («מכלל», «מיבעי», «מנלן», «איבעיא», «מתקיף», «קמיפלגי», «אלמא», «אליבא», «אנן», «לרבות», «להלן», «וחומר»), галахические и храмовые термины («שלמים», «מנחה», «כרת», «מום», «קדשי», «ביאה», «שטר», «קרקע», «בעלים», «ולד», «שכר», «שבועה»), имена (Кахана, Ами, Хама, Мари, Давид), числительные и местоименные формы («בהו», «עמו», «עליהן», «לפניו», «דידיה»). Артефакты основ разведены (напр. «ומר» — формула «מר סבר… ומר סבר», «קרי» — читает/выделение).
- Подключено: `LEXICON_FILES` (core-001…006, test), тест формата по всем файлам, `scripts/lexicon-coverage.ts`. Повторов id и форм нет, смешения алфавитов нет; 169 тестов, `tsc` чисто.
- Покрытие (по первым 10 000 написаниям): 544 основные статьи закрывают 61,2% слов текста (точная форма 58,1%, через приставку 3,1%); пакеты 001–005 давали 26,6 / 42,3 / 50,1 / 54,9 / 58,5%; прирост пакета 006 — 2,7 пункта.
- Редактору в первую очередь: «מני», «רמי» (бросил/Рами), «בור» (яма/невежда), «זכר» (самец/память), «עולם», «בקר» (скот/утро), «חיה», «קרי», «שמו / לשמו», «מחנה», имена (Ами, Хама, Мари, Кахана). Не выкладывалось и не отправлялось в GitHub.

## 17.11.2026 (Claude Code) — подготовка к формулам: список терминов (только `test-vocalized`)
- Решение пользователя: к формулам нужно подготовиться; нужны (1) список терминов, (2) очень толковые объяснения. Штейнзальц по-русски защищён авторским правом (русский Талмуд — издание 1990-х), ивр. и англ. текст Штейнзальца на Sefaria — CC BY-NC (издание Давидсона); разрешение у Koren/Центра Штейнзальца — возможный путь.
- Свободные источники для объяснений (проверено поиском, лицензию конкретных сканов перед использованием смотреть по записи): Бахер «Die exegetische Terminologie…» (1899/1905, нем., общественное достояние, HathiTrust), Мильцинер «Introduction to the Talmud» (1894, англ., первое издание), Хаес «Мево ха-Талмуд» (иврит, Sefaria/Univ. of Utah), Еврейская энциклопедия Брокгауза и Ефрона (рус., Викитека), Википедия (CC BY-SA). Не использовать без разрешения: справочник Штейнзальца, Practical Talmud Dictionary Франка, словарь Соколова.
- Сделано: `scripts/term-candidates.py` (устойчивые сочетания Гемары по снимку текста: 1472 кандидата в `analysis/terms/candidates.csv` с типом, числом встреч и трактатов, пометкой слов, уже имеющихся в словаре); `scripts/term-list.py` — рабочий список из 201 термина, отобранный по кандидатам и по классическому перечню (`analysis/terms/terms-list.csv`, `analysis/terms/TERMS.md`), 7 групп: введение речи и источники, вопросы, возражения и доводы, выводы и приёмы толкования, разведение случаев и мнений, логические переходы, галахические и храмовые обороты. Для каждого — рабочая пометка значения, число реплик и трактатов, пример из текста.
- Редкие в корпусе, но классические: «בנין אב» (13 реплик), «דבר הלמד מענינו» (4), «ריבה/מיעט הכתוב» (12/4), «מצוה הבאה בעבירה» (5), «דבר שבחובה» (6).
- Дальше: сверка с оглавлениями Бахера, Мильцинера, Хаеса; объяснения (рус.) по свободным источникам; формат `public/lexicon/formulas-*.json`. Не выкладывалось и не отправлялось в GitHub.
- Замечание пользователя: в списке не хватает конструкций, которые у Штейнзальца дают логическую информацию в рассуждениях (например, различие «אמר רב» и «רב אמר»). Источник — «Talmudic Terminology» в его Reference Guide (около 75 страниц, защищено авторским правом; поиском объяснения именно этого различия у него найти не удалось). Добавлены две группы по общему знанию (помечены «сверить»): «Порядок слов и атрибуция» (27 терминов: «אמר רב / רב אמר», «אמר שמואל / שמואל אמר», цепочки «אמר רב יהודה אמר רב», «משמיה», «איתמר», «גופא», «אמר מר», «לישנא אחרינא», «ה״ק», «מדקתני / מדסיפא / מדרישא» и др.) и «Логические маркеры рассуждения» (32: «תיפוק ליה», «אצטריך ליה», «מסתברא», «תיקו», «מי סברת», «ממאי», «ולטעמיך», «לאפוקי / לאתויי», «אגב», «מכדי», «כמאן», «אימור», «לא סגי» и др.). Всего 260 терминов в 9 группах.
- Данные корпуса: «אמר רב» — 7 663 реплики, «רב אמר» — 349 (в 22 раза реже: согласуется с гипотезой, что «имя — сказал» чаще подчёркивает автора или противопоставление); «אמר שמואל» 1 255 / «שמואל אמר» 459; «אמר רבי יוחנן» 720 / «רבי יוחנן אמר» 378. Правило не подтверждено источником, требует сверки.
- Предложено пользователю: прислать только заголовки (список терминов) из главы «Talmudic Terminology» своего издания — названия терминов не защищены, их можно добавить в список и объяснить своими словами.
- Присланы заголовки справочника Штейнзальца «Терминология Талмуда», часть 1 (א–ב, 151 заголовок; пользователь прислал полный текст раздела, но в проект занесены только названия терминов: определения и объяснения защищены авторским правом и не сохраняются). `scripts/term-steinsaltz.py` (словарик `HEADINGS_1`, подстановки «{שם}» — любое имя/титул, «…» — части сочетания в одной реплике) добавляет столбец «штейнзальц» в `analysis/terms/terms-list.csv`, пишет `analysis/terms/steinsaltz-headings.csv` (все заголовки: число реплик, трактатов, был ли термин в списке) и пересобирает `TERMS.md`. Итог: 27 заголовков уже были в списке, 124 добавлены; всего 384 термина (151 с пометкой «ч.1»). Пять заголовков — из Иерусалимского Талмуда («אית תנאי תני», «אמר ר׳ פלוני ותני כן», «אתא חמי», «בעון מימר», «בעיא דא מילתא»): в нашем корпусе только Вавилонский Талмуд, помечены как таковые.
- Порядок пересборки списка: `python3 scripts/term-list.py` (базовые группы) → `python3 scripts/term-steinsaltz.py` (добавляет заголовки; повторный запуск без первого шага даст дубли).
- Следующие части присылаются по буквам (ч.2 и далее): добавлять словарик `HEADINGS_2` и т. д.
- Пользователь прислал полный перечень заголовков справочника Штейнзальца «Терминология Талмуда» (א–ת, 719 заголовков, файл `analysis/terms/source/steinsaltz-headings.md`; только названия терминов, определения в проект не заносятся). `scripts/term-steinsaltz.py` читает этот файл, строит шаблоны поиска (подстановки «{שם}» вместо «ר׳ פלוני», «…» — части сочетания в одной реплике, варианты в скобках, одиночные буквы-приставки отбрасываются), считает встречи в корпусе, сопоставляет с уже имевшимися терминами и пересобирает `terms-list.csv`, `steinsaltz-headings.csv`, `TERMS.md`. Итог: 876 терминов в списке; из 719 заголовков 91 уже был, 616 добавлено (группа определена автоматически по ключевым словам, нужен просмотр); 67 заголовков не найдены в корпусе (иерусалимские формы и редкие длинные обороты, напр. «אית תניי תני», «אתא חמי», «בעון מימר»). Порядок пересборки: `python3 scripts/term-list.py && python3 scripts/term-steinsaltz.py`.

## 17.11.2026 (Claude Code) — пилот статей-формул (10 терминов), только `test-vocalized`
- По слову пользователя («Да, пилот из 10») написаны 10 статей-формул: «מאי טעמא», «אי הכי», «לא קשיא», «מאי לאו», «אמר קרא», «קא משמע לן», «פשיטא», «איבעית אימא», «שמע מינה», «אמר רב / רב אמר» (последняя помечена «спорно: сверить»). Файл `public/lexicon/formulas-pilot.json` (в приложение пока не подключён), читаемый вид `analysis/terms/pilot/PILOT.md` (`scripts/formulas-md.py`).
- Формат статьи: фраза, формы поиска, группа, краткое значение, значение, «что это сообщает в рассуждении», схема, примеры из нашего корпуса (адрес, иврит, черновой перевод), «чем отличается от похожих», «см. также», источники, статус. Тексты — мои, по разбору корпуса и общему знанию; текст справочника Штейнзальца не использовался и не копировался.
- Тест `tests/formulas.test.ts`: все поля заполнены, id не повторяются, каждый пример действительно есть в корпусе по указанному адресу (сравнение по буквам), у каждого есть перевод, формы встречаются в примерах. 172 теста, `tsc` чисто.
- Данные по «אמר רב / רב אמר»: «אמר רב» — около 6 800 реплик, из них 29% с двумя и более «אמר X»; «רב אמר» — 287 реплик, в 72% из них есть ещё одно «X אמר» (параллельное мнение другого мудреца). Гипотеза о роли порядка слов не подтверждена источником.
- Далее: правки шаблона по замечаниям пользователя, затем пакеты по 20–25 терминов; подключение в приложение (привязка к словам, показ в карточке).

## 17.11.2026 (Claude Code) — пилот формул, редакция 2 (с учётом справочника Штейнзальца)
- Пользователь прислал справочник Штейнзальца (буквы א–ת, 715 статей) для личной сверки. Хранится локально в `BIN/_private/steinsaltz/` (в AI_Lab, исключено через `.git/info/exclude`, в git и на сервер не попадает). Сравнительная таблица — `analysis/terms/pilot/COMPARE.private.html` (тоже исключена из git).
- Все 10 статей пилота переписаны моими словами с учётом оттенков употребления, которых мне не хватало: производные формы «אי הכי» (אפילו… נמי, היינו דקתני, אדתני… ליפלוג), «מאי טעמא דר׳ פלוני» и цепочка «כמאן? → כי האי תנא → מאי טעמא», оттенки «לא קשיא / הא לא קשיא», два положения «שמע מינה», «שמע מינה תרתי», родственные формы «קא משמע לן» (אגב אורחיה, רישא… סיפא רבותא), два значения «פשיטא».
- «אמר רב / רב אמר»: справочник и корпус согласуются (глагол первым — неоспоримое положение; имя первым — будет оспорено). Подано как тенденция; статус «сверить с первоисточником (Бахер)».
- Формулировки справочника не копировались. Тесты (172) проходят.

## 17.11.2026 (Claude Code) — формулы в карточке слова; пакет формул 2 (24 термина)
- `app/formulas.ts` + блок «Формула» в карточке слова (`WordCard.tsx`, `HomeClient.tsx`, стили `.formula*`): при клике на слово ищутся формулы строки (по `data-ref` → сегмент), в которые входит слово; самая длинная идёт первой, остальные свёрнуты; подробности (роль, схема, примеры) под «Подробнее». Приставки у первого слова формулы допускаются. Проверено в браузере на Niddah 27a:12 (клик по «טעמא» → «מאי טעמא»).
- `public/lexicon/formulas-002.json`: 24 статьи (מנא הני מילי, מאי שנא, הכי נמי, אלא מעתה, תיובתא, קסבר, איתמר, תא שמע, מהו דתימא, לא צריכא, הוה אמינא, תנו רבנן, ורמינהו, מאי איריא, אי נמי, אלמא, מכלל, תלמוד לומר, איכא דאמרי, בשלמא, אמאי, מתקיף לה, מכדי, אלא לאו). Примеры подобраны скриптом из корпуса, переводы мои, черновые: **нужна вычитка** (особенно примеры с неполной фразой). `FORMULA_FILES` содержит оба файла; тест `tests/formulas.test.ts` читает все `formulas-*.json`.
- Тесты 178, `tsc` чисто. Не выложено, не отправлено.

## 17.11.2026 (Claude Code) — словарный пакет 007 (основы 541–640), сверка формул с Мильзинером
- `public/lexicon/core-007.json`: 101 статья по основам 541–640 (`analysis/lexicon/pack-007.json`), подключён в `LEXICON_FILES`, тесты и `scripts/lexicon-coverage.ts`. Покрытие текста 61,2% → **63,6%** (672 статьи). Черновик, не проверен редактором; общие слова и несколько имён (рав Ада, рабби Авагу) — проверить.
- Формулы: сверка 26 из 34 статей с Мильзинером (Introduction to the Talmud, 1894, ч. III) — `analysis/terms/pilot/SOURCES-CHECK.md`; в поле «источники» каждой статьи указан результат. Бахера не сверял (распознанный текст слишком испорчен).

## Пакет формул 3 (черновик)
- `public/lexicon/formulas-003.json`: 24 статьи (מנא לן, היכי דמי, אימא, מאי איכא למימר, הא מני, אילימא, איבעיא להו, תיקו, אמר מר, מסתברא, דיקא נמי, ממאי, מי סברת, הכא במאי עסקינן, דלמא, ליחוש, מאי נפקא מינה, עד כאן לא קאמר, אדרבה, וכי תימא, הני מילי, לאפוקי, סלקא דעתך, מיתיבי).
- Примеры подобраны скриптом из корпуса; переводы мои, черновые. Файл подключён в `FORMULA_FILES`.

## Вычитка пакетов 2–3 по контексту (EVIDENCE.md)
- `analysis/terms/pilot/EVIDENCE.md`: 16 мест Талмуда с полным контекстом из корпуса и моим рабочим переводом, чтобы можно было проверить значение формулы.
- Исправлены переводы в `formulas-002.json` и `formulas-003.json` (оборванные фразы достроены, «сит» — мера длины, «הכי נמי» в Bava Metzia — вопрос). Два примера заменены: ela-maata (теперь Bava Kamma 111a:12) и hachi-nami (теперь Bava Kamma 71b:18).

## Все термины (пакеты 4–13)
- `public/lexicon/formulas-004…013.json`: ещё ~280 статей-формул по семействам заголовков Штейнзальца; у каждой статьи поле `covers` перечисляет закрытые заголовки. Всего в слое 337 статей, подключены в `FORMULA_FILES`.
- `analysis/terms/pilot/COVERAGE.md`: таблица «заголовок Штейнзальца → статья проекта» (687 из 714 уникальных заголовков закрыты; 27 без статьи с причиной: Йерушалми, нет в корпусе, слишком общие).
- Примеры подобраны скриптом из корпуса Бавли, переводы мои, черновые (`review: черновик`); проверка по контексту выборочная (EVIDENCE.md — для пакетов 2–3).
- Тест `formulas.test.ts`: поле `see` необязательно.
- Плотность: ~13% слов строки дают блок «Формула» при клике, одновременно не больше 4.

## 2026-11-18 — Claude Code: черновики РОБОТА и экран заданий для ChatGPT (не развёрнуто)
- Миграция `drizzle/0007_robot_drafts.sql`: `articles.status` ('published' по умолчанию | 'draft'). **На проде не применена** (`wrangler d1 migrations apply daf-ru --remote --config wrangler.cloudflare.jsonc` — только с подтверждения пользователя, затем деплой). Локально применена (`npm run db:local`).
- Черновик = строка `articles` со `status='draft'`, `provider='РОБОТ'`, `author_user_id='robot'`. Читателям и редакторам не отдаётся (`/api/articles` фильтрует; карта перевода, пакетный редактор, почтовые задания считают только опубликованное). Опубликованный текст черновик не затирает; пакетная публикация редактором поверх черновика делает статью опубликованной.
- `app/robotModel.ts` — задание на несколько статей (`robotTask`) и построчная проверка ответа (`readRobotResponse`, тот же `importDraft`); `db/robotStore.ts` — сохранение, список, разрешить (ставит письмо в очередь), отклонить; `app/pageUnits.ts` — единицы стороны листа (вынесено из `api/batches`); `app/api/robot/route.ts` — только админ (`peekIsAdmin`); экран `/robot` (`app/robot/`), пункт «Робот» в меню админа.
- В обычном виде статьи админ видит плашку «Черновик РОБОТА» с «Разрешить / Отклонить»; правка админом сохраняется как черновик (`asDraft`) до «Разрешить».
- Глоссарий в задания сознательно не включён (покрытие словаря 66%, не проверен).
- Тесты: 200 проходят (`robot-model`, `robot-store`). **Не проверено вживую:** вход админом и весь цикл «задание → ответ → закачка → разрешить» (локально нет входа Cloudflare Access).
- Словарь: пакеты 008 и 009 (`core-008/009.json`), покрытие по top-forms 66,5%.

## 2026-11-18 — Claude Code: словарь в базе (не развёрнуто)
- Миграция `drizzle/0008_lexicon_entries.sql`: таблица `lexicon_entries` (kind word|abbr|term, id, payload_json — статья как в файлах, status published|draft, provider/author РОБОТ, source). **На проде не применена.** Локально применена и заполнена: `npm run db:local && npm run lexicon:seed:local` (867 слов, 774 сокращения, 463 термина; повторный запуск ничего не затирает).
- Слова и сокращения перенесены как опубликованные (как показываются сейчас); термины с пометкой «черновик» — как черновики (читателям скрыты, как и раньше).
- `GET /api/lexicon`: читателям опубликованное одним ответом (ETag, кэш 5 мин), админу и на localhost с `?drafts=1` — всё, у черновиков `draft:true`. `?list=1`/`?entry=` и POST (`add` — только черновики, `update`, `publish`/`unpublish`, `delete` черновиков) — только админ; формат проверяют `isLexicon`/`isFormulaFile`.
- Клиент (`app/lexiconLoad.ts`, `HomeClient`) берёт словарь и термины одним запросом `/api/lexicon`; если он не ответил — прежние статические файлы `public/lexicon/*` (остаются как резерв и источник для повторного переноса). Админ на проде видит черновики терминов.
- Проверено: тесты 203, tsc, в браузере клик по слову работает через API (один запрос вместо ~30 файлов). **Не сделано:** экран админа для правки словарных статей и «разрешить»; задания для ChatGPT по словарю; перенос на прод.

## 2026-11-18 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя)
- Ветка `test-vocalized` (86 коммитов поверх origin/main) развёрнута: Worker `daf-ru`, версия `d6faf7f3-2fc1-4867-b43e-3c2d1eb8ec9d`, https://daf-ru.kivaon.workers.dev. В GitHub ветка не отправлялась.
- Порядок: тесты 204 и typecheck → `build:cloudflare` → копия боевой D1 (`~/Documents/daf-ru-backup/db-2026-11-18.sql`, вне репозитория) → миграции 0007, 0008 на боевой D1 → перенос словаря (867 слов и 774 сокращения опубликованы, 462 термина — черновики, 1 опубликован) → `wrangler deploy`.
- Проверено снаружи: главная 200, `/api/lexicon` 200 (1641 слово/сокращение, 1 термин), `/api/articles` 200, `/api/robot` и `/robot` без входа закрыты, запрос с поддельными заголовками `oai-authenticated-user-*` прав не даёт (401).
- Откат: `npx wrangler rollback --config dist/server/wrangler.json` (колонка `articles.status` и таблица `lexicon_entries` прежней версии не мешают).
- **Не проверено:** реальный вход админом через Access (OTP) и работа «Робота», карандашика словаря и «Разрешить» под ним.

## 2026-11-20 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): подсветка формулы «הדרן עלך» и крупного первого слова мишны
- Коммит `43c9294` (ветка `test-vocalized`, в GitHub не отправлялась). Worker `daf-ru`, версия **fc09e33c-7d6f-43e0-8f5f-a04442c84f0d** (предыдущая d6faf7f3-2fc1-4867-b43e-3c2d1eb8ec9d). Только клиентский код, миграций нет.
- Что: заголовок конца главы/трактата («הדרן עלך …», крупнее Гемары) берётся из PDF отдельно и отдаётся реплике-формуле (`app/pdfClosing.ts`); у мишны отбрасываются чужие ведущие слова, крупное первое слово главы защищено от фильтра зон комментариев, «начальное слово» не может стоять ниже первой строки (`app/pdfLead.ts`, правки в `PdfDafViewer.tsx`).
- Проверено локально в браузере на 15 листах Бехорот (концы и начала глав): все реплики размечены, предупреждений нет; 215 тестов, `tsc`, `build:cloudflare`. Снаружи: `/` 200, `/api/lexicon` 200, `/api/articles?tractate=…&ref=…` 200, `/robot` без входа 307.
- Не проверено: другие трактаты; подсветка на проде глазами.
- Откат: `npx wrangler rollback --config dist/server/wrangler.json`.

## 2026-11-20 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): выбор реплики не прокручивает перевод, плашка загрузки не мигает
- Коммит `96dc663` (ветка `test-vocalized`, в GitHub не отправлялась). Worker `daf-ru`, версия **55175a17-bb57-43f9-93d3-a56cf47d448a** (предыдущая fc09e33c-7d6f-43e0-8f5f-a04442c84f0d). Только клиентский код, миграций нет.
- `PageFlow`: убран `scrollIntoView` при смене выбранной реплики; ни PDF, ни перевод сами не прокручиваются (в «Весь лист» клик по PDF раньше сдвигал страницу к переводу).
- Разбор реплики кэшируется (`articleCacheKey`), кэш показывается сразу, свежий запрос тихо заменяет; «Загружаем сохранённый разбор…» — только если ответа нет дольше 400 мс (`LOADING_NOTE_DELAY_MS`). Ошибка с «Повторить» осталась.
- Проверено локально в браузере (Бехорот 53а, оба режима): прокрутка не меняется, плашка не мигает; 217 тестов, `tsc`, `build:cloudflare`. Снаружи: `/`, `/api/lexicon`, `/api/articles` (ref и page) — 200.
- Не проверено: выделение фразы мышью в тексте, телефон (`PanZoom`), широкая раскладка с отдельной прокруткой панели.
- Откат: `npx wrangler rollback --config dist/server/wrangler.json`.

## 2026-11-20 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): словарь по двойному тапу, отложенное открытие мышью, значок «скопировать статью»
- Коммит `8dcdfb6` (ветка `test-vocalized`, в GitHub не отправлялась). Worker `daf-ru`, версия **d8952cb2-575b-4917-a969-1f61a8a8acf6** (предыдущая 55175a17-bb57-43f9-93d3-a56cf47d448a). Только клиентский код, миграций нет.
- Сенсорные экраны (`pointer: coarse`): карточка слова только по быстрому двойному тапу (350 мс, 30 px; PDF, текст страницы, слова комментариев выбранной реплики), выделение не трогаем; `touch-action: manipulation` на `.studyPane`. Мышь: клик открывает карточку через 250 мс, второй клик и выделенный фрагмент (при клике и к моменту открытия) отменяют, Alt+клик — сразу (`app/openGate.ts`, `app/doubleTap.ts`).
- Карточка: значок «скопировать статью» (стиль Apple/Material по устройству, галочка 1,5 с) копирует всю видимую статью без кнопок и подвала (`app/copyWord.ts`). Карточка прижимается к низу только на сенсорных экранах (в узком окне с мышью её можно перетаскивать).
- Проверено: 227 тестов, `tsc`, `build:cloudflare`; в браузере (компьютер 1280×800, эмуляция телефона): задержка, двойной клик, выделение, двойной тап, копирование. Снаружи: `/`, `/api/lexicon`, `/api/articles` (ref, page) — 200.
- Не проверено: настоящий iPhone/Android (двойной тап, системная панель выделения, вид значка), нативный двойной клик мышью с настоящим выделением.
- Откат: `npx wrangler rollback --config dist/server/wrangler.json`.

## 2026-11-20 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): карточка слова двигается на телефоне и без статьи
- Коммит `871a4e3` (ветка `test-vocalized`, в GitHub не отправлялась). Worker `daf-ru`, версия **fc1181de-d7f2-413c-bab0-dd1b3093ed7f** (предыдущая d8952cb2-575b-4917-a969-1f61a8a8acf6). Только клиентский код, миграций нет.
- Убрана «шторка» внизу на сенсорных экранах (`@media(max-width:640px) and (pointer:coarse)`): карточка встаёт у слова и перетаскивается за заголовок (`touch-action:none` на `.entryHeadLine`). У карточки без статьи («слова в словаре нет», «Загружаем словарь…») захват — её единственная строка `.wordCardEmpty`.
- Проверено: 227 тестов, `tsc`, `build:cloudflare`; в браузере (компьютер 1280×800 и эмуляция телефона 375×812, перетаскивание мышью). Снаружи: `/`, `/api/lexicon`, `/api/articles` (ref, page) — 200.
- Не проверено: живое касание на iPhone/Android (прокрутка страницы под пальцем при перетаскивании, перекрытие слова карточкой).
- Откат: `npx wrangler rollback --config dist/server/wrangler.json`.

## 2026-11-20 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): меню «Настройки», способ открыть словарь на компьютере
- Коммит `259b420` (ветка `test-vocalized`, в GitHub не отправлялась). Worker `daf-ru`, версия **84641911-1fc3-414b-aa8d-8f0a814b2b24** (предыдущая fc1181de-d7f2-413c-bab0-dd1b3093ed7f). Только клиентский код, миграций нет.
- Меню → «НАСТРОЙКИ» (окно по образцу «О проекте», `app/SettingsMenu.tsx`) → зона «Словарь» → «Показывать статью (на компьютере)»: радиокнопки в строку «Клик двумя пальцами» (по умолчанию, слева), «Клик», «Двойной клик»; выбор хранится в браузере (`daf-ru-dict-v1`, `app/dictSettings.ts`). На телефоне и планшете настройки нет: только быстрый двойной тап. Alt/Option+клик по слову открывает карточку всегда.
- «Клик двумя пальцами» (и правая кнопка): карточка вместо меню браузера на слове; на Mac правый клик сам выделяет слово под курсором — это не мешает, меню остаётся только при выделенной фразе или чужом слове (`app/selectionGuard.ts`). «Двойной клик»: карточка сразу, родное выделение остаётся. «Клик»: через 250 мс, как раньше.
- ВАЖНО: по умолчанию на компьютере теперь НЕ одиночный клик, а клик двумя пальцами (решение пользователя). Кому нужен прежний режим — «Настройки» → «Клик».
- Проверено: 236 тестов, `tsc`, `build:cloudflare`; в браузере (компьютер 1280×800, эмуляция телефона): все три режима в тексте и PDF, сохранение после перезагрузки. Снаружи: `/`, `/api/lexicon`, `/api/articles` (ref, page) — 200; в боевом скрипте есть «Показывать статью (на компьютере)».
- Не проверено: живой трекпад Mac/Windows (клик двумя пальцами, выделение слова правым кликом), двойной клик живой мышью, настоящий телефон.
- Откат: `npx wrangler rollback --config dist/server/wrangler.json`.

## 2026-11-20 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): дизайн полосы над листом, карандаши вместо кнопок редактирования
- Коммит `6732cb9` (ветка `test-vocalized`, в GitHub не отправлялась). Worker `daf-ru`, версия **8a506248-1bc8-4a7b-932f-08560cc8fb4a** (предыдущая 84641911-1fc3-414b-aa8d-8f0a814b2b24). Только клиентский код, миграций нет.
- Компьютер: в полосе над листом слева стрелки, трактат, страница; справа блок «− % +» и «PDF». Телефон: полоса в одну строку (стрелки 30 px, трактат, страница 68 px, «− % +», печать), печать вместо плавающей кнопки на листе (`.sheetPrint` удалена). Масштаб листа на телефоне кнопками (`PanZoom`: `apiRef` с `zoomBy`/`fit`, `onScale`; 100% — лист по ширине рамки; касание по «%» возвращает к 100%). На ширине до 340 px полоса переносится.
- Для редакторов и админа: строка над текстом — «Вид», затем карандаш «Подготовить весь лист» (`BatchEditor`, класс `editIconButton`), затем экспорт. Нижняя кнопка «Создать статью/Редактировать» заменена карандашом в углу карточки статьи (`PencilIcon`). «Робот» в меню без изменений.
- Проверено: 236 тестов, `tsc`, `build:cloudflare`; в браузере (компьютер 1280×800, эмуляция телефона 375 и 360) с временным локальным флагом редактора (удалён, в коде его нет). Снаружи: `/`, `/api/lexicon`, `/api/articles` (ref, page) — 200; боевой `HomeClient-BkK9bCGY.js` совпадает с локальной сборкой.
- Не проверено: настоящий телефон (касания «− % +»), вид редакторских значков под настоящим входом редактора.
- Откат: `npx wrangler rollback --config dist/server/wrangler.json`.

## 2026-11-21 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): подсветка дибуров Тосафот/Раши (Рош ха-Шана и др.), низ полосы подсветки
- Коммит `8fc29db` (ветка `test-vocalized`, в GitHub не отправлялась). Worker `daf-ru`, версия **540d4baf-38dd-4bf0-8da0-643c7dce3124** (предыдущая 8a506248-1bc8-4a7b-932f-08560cc8fb4a). Только клиентский код, миграций нет.
- Причина «все Тосафот подсвечиваются неверно» на Рош ха-Шана: в Sefaria Тосафот этого трактата (и ещё ~14: Сукка, Менахот, Бава Батра, Бейца, Хагига, Моэд Катан, Нида, Швуот, Таанит, Макот, Орайот; частично Мегила, Кидушин) без `<b>` и без « - » после дибура, дибур отделён **точкой** («дибур. текст»). `sefariaLinks.sourceComments` брал дибур до « - », то есть весь комментарий (у Рош ха-Шана 2а:5:1 — 536 слов) → подсвечивалась вся колонка. В Бехорот у Тосафот тире (501 из 503), поэтому там всё работало. Статистика по снимкам: Раши тире 98%, Тосафот тире ~74%, только точка ~23%, без разделителя ~2%, `<b>` <0,1%. В документации Sefaria (developers.sefaria.org) спецификации дибура нет, формат зависит от трактата.
- Исправление 1: `diburOf` (в `sefariaLinks.ts`): без `<b>` и без тире дибур — до первой точки, не длиннее 12 слов.
- Причина «первый Раши не подсвечивается»: в первой (растянутой по ширине) жирной строке дибура точки выбрасывались как «не слова», щели между словами превышали порог и строка рвалась на фрагменты в разных колонках (`ראשי`, `שנים`, `למלכים` в трёх колонках) → дибур из нескольких слов не находился. Исправление 2: точки и двоеточия — «заполнители» в `splitColumns` (`makeMarks` в `PdfDafViewer.tsx`); соседние слова одного не-основного (жирного) шрифта склеиваются при зазоре до 1,8×порога (`BOLD_GAP_FACTOR` в `pdfCommentary.ts`).
- Исправление 3 (по просьбе): низ полосы подсветки Гемары/Раши/Тосафот до базовой линии (`HIGHLIGHT_TOP=.48`, `HIGHLIGHT_BOTTOM=1.04`, было 0,94): обычные буквы закрыты целиком, хвосты конечных букв и верх «ל» вне полосы.
- Проверено: 242 теста (новый `dibur-extraction`, в т. ч. на настоящем снимке Рош ха-Шана 2а), `tsc`, `build:cloudflare`; обход 18 листов (Рош ха-Шана 2а/2б/3а/10а, Сукка 2а/3а, Менахот 2а, Бейца 2а, Бава Батра 2а/3а, Швуот 2а, Бехорот 2а/31а/53а, Брахот 2а, Гитин 2а/3а, Йевамот 2а/3а): комментарии найдены везде, кроме одного (`Berakhot 2a:9:1`, дибур «ואי בעית אימא»), блоков >25 слов нет, Бехорот без изменений. На проде: Рош ха-Шана 2а, реплика 1: Тосафот 2 фрагмента (было 35 строк), Раши 2 (первый найден).
- Не проверено: остальные ~1500 листов других трактатов (обход выборочный); у части комментариев в начале «כו׳» (7885 записей) и скобки-вставки (1510) — возможны частичные совпадения.
- Откат: `npx wrangler rollback --config dist/server/wrangler.json`.

## 2026-11-22 — Claude Code: этап A автоматизации Робота — очередь заданий по переку (не выложено, не закоммичено)
- Миграция `drizzle/0009_robot_tasks.sql` (`robot_tasks`, `robot_task_units`); локально применена, **на проде нет** (только после «да» и копии D1).
- `app/data/perakim.json` (снимок глав Sefaria, `scripts/refresh-perakim.py`; Шекалим пуст), `app/robotPlan.ts` (границы перека, порции по числу статей ≤3 и буквам ≤6000), `db/robotTaskStore.ts` (создание без дублей, взятие с арендой 15 мин, до 3 попыток), `app/robotService.ts` (подготовка по переку, приём ответа: годные — черновики РОБОТА, остаток возвращается в очередь с новым текстом).
- API: `/api/robot` (админ) — действия `plan` (по `perek`, порциями по 6 сторон, продолжение `from`), `cancel`, `queue`; `/api/robot/bot` (бот) — `claim` и `submit`, вход по `Authorization: Bearer ROBOT_BOT_SECRET` (секрет через `wrangler secret put`, не задан). Сайт закрыт Access: для `/api/robot/bot` нужен service token или исключение Access — решить перед этапом B.
- Тесты 250, `tsc`, `build:cloudflare` — проходят. UI для `plan` пока нет (этап C). Вживую не проверено.

## 2026-11-22 — Claude Code: «Конвейер» на /robot и вход для Custom GPT (не выложено, не закоммичено)
- `/robot`: блок «Конвейер по переку» (`app/robot/Pipeline.tsx`): подготовка заданий по переку (лимиты: статей ≤12, букв ≤30000), сводка по перекам, «Взять задание и скопировать» (аренда 60 мин), «Вставить ответ из буфера и сохранить», автоматически следующее, «Вернуть в очередь». API: `/api/robot` действия `claim`, `submit`, `release`, `plan` с лимитами. Трактат выбирается сверху (по умолчанию Арахин).
- Для Custom GPT: `/api/robot/bot/claim` и `/api/robot/bot/submit` (`app/robotBotHandler.ts`), `answer` можно слать готовым JSON-массивом. Схема Actions и инструкция — в заметках сессии (`custom-gpt-openapi.yaml`, `custom-gpt-instructions.md`).
- Тесты 251, tsc, сборка проходят. **Не проверено вживую:** экран `/robot` под админом (нет входа Access локально), буфер обмена, работа GPT с Actions. Для боевого теста нужны: миграция 0009 на боевую D1 (с копией), деплой, `wrangler secret put ROBOT_BOT_SECRET`, исключение Access для `/api/robot/bot*`.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): очередь заданий Робота, «Конвейер», вход для Custom GPT
- Worker `daf-ru`, версия `73eb1b48-87fe-4056-b3cd-29ed5e6a5176`. Порядок: тесты 251, tsc, `build:cloudflare` → копия боевой D1 (`~/Documents/daf-ru-backup/db-2026-11-22.sql`, вне репозитория) → миграция 0009 на боевой D1 → `wrangler deploy`. Код не закоммичен.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307 (на вход), `/api/robot` 401; `POST /api/robot/bot/claim` без секрета → 503 «Бот не настроен» (ответ приложения, т.е. запрос до Worker доходит без Access — исключение Access, судя по этому, не нужно).
- Откат: `npx wrangler rollback --config dist/server/wrangler.json` (таблицы `robot_tasks`, `robot_task_units` прежней версии не мешают).
- **Не проверено:** вход админом и экран «Конвейер», GPT с Actions. Секрет `ROBOT_BOT_SECRET` ещё не задан (вход бота закрыт).

## 2026-11-22 — Claude Code: карта «перек → сторона → реплика» на /robot (не выложено, не закоммичено)
- `app/robot/RobotMap.tsx` вместо таблицы в «Конвейере»: полосы по переку (6 состояний: не подготовлено / задание готово / в работе / ошибка / черновик / утверждено), плитки сторон со счётчиком, квадраты реплик (refs из `source-index.json`). Нажатие на сторону и на реплику открывает лист в отдельном окне (`/?tractate=…&daf=…&ref=…`); подсказка с состоянием и причиной ошибки.
- API `/api/robot` `queue` теперь отдаёт `pages` и `states`/`notes` (`mapStates` в `db/robotTaskStore.ts`). Ограничение: пока задание ждёт или у бота, помечается только первая реплика составной статьи (в `robot_task_units` хранится первый ref).
- Тесты 252, tsc, сборка проходят. Вживую под админом не проверено.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): карта «перек → сторона → реплика» на /robot
- Версия Worker `e6113f90-abc5-4923-a008-936420fe9974`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не проверено: экран под админом.

## 2026-11-22 — Claude Code: экран Робота пересобран, палитра, ручной режим как задание очереди (не выложено)
- `/robot`: карта → «1. Задание» (из очереди перека; «Вручную по стороне листа» свёрнуто и создаёт обычное задание очереди одной стороны, `claim` с `page`/`count`) → «2. Ответ» (общий). Список черновиков убран: черновик читают и разрешают/отклоняют на листе; на плитке стороны кнопка «Разрешить все (N)» (`approvePage`). Старые действия `task`/`upload` удалены.
- Палитра по слову пользователя: серый — не подготовлено; белый с янтарным контуром — задание готово; янтарь — в работе; красный с ✕ — ошибка; синий — черновик; зелёный — утверждено.
- Взятое задание обводится на карте; новое возвращает прежнее; «Вернуть взятые в очередь» (`releaseAll`).
- Тесты 254, tsc, сборка проходят. Вживую под админом не проверено; не выложено.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): пересобранный экран Робота
- Версия Worker `d28eefef-525a-432e-a66a-bede61f5e38e`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не проверено: экран под админом.

## 2026-11-22 — Claude Code: выбор реплик на карте и действия над выбранным (не выложено)
- Карта: одно нажатие выделяет реплику (Shift — диапазон, «выделить все» на плитке), двойное открывает лист в отдельном окне; 10 реплик в ряду, увеличенный просвет после пятой. Рамка — выделено; точка — реплика текущего задания (в легенде).
- Панель действий под картой по состоянию выделенного: не подготовлено → «Подготовить задание»; задание готово → «Взять задание и скопировать» / «Убрать из очереди»; в работе → «Вернуть в очередь»; ошибка → «Повторить»; черновик → «Утвердить и опубликовать» / «Отклонить и удалить черновик»; утверждено — без действия. Смешанные состояния: сообщение и кнопки «Оставить только …». «Разрешить все» на плитке убрано.
- API `/api/robot` действие `apply` (`op`: prepare, unqueue, take, release, retry, approve, reject); `planSelected`, `cancelQueuedByRefs`, `releaseByRefs`, `retryFailed`, `tasksForRefs`.
- Тесты 255, tsc, сборка проходят. Вживую под админом не проверено; не выложено.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): выбор реплик на карте и панель действий
- Версия Worker `b1c27132-0fcc-4628-a5f0-0f4a0bc4f786`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не проверено: экран под админом.

## 2026-11-22 — Claude Code: части составных статей на карте, плотнее плитки (не выложено)
- Причина «3a:1 не подготовлен»: у ждущего/взятого задания в `robot_task_units` стоит только первая часть составной статьи (2b:18+3a:1), остальные части оставались серыми. Теперь `activeParts` читает части из текста задания (`taskPartRefs`), запоминает в новой колонке `robot_tasks.parts_json` (миграция `0010_robot_task_parts.sql`, **на проде не применена**) и красит все части; выбор любой части находит своё задание (`toFirstRefs`).
- Убрана кнопка «выделить все». Плитки уже (14-пиксельные квадраты, колонка от 192 px), страница шире (1320 px): 5 сторон в ряду.
- Тесты 256, tsc, сборка проходят; не выложено.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): части составных статей на карте, плитки по 5 в ряд
- Версия Worker `8b5d2eed-25d5-4930-a4cb-820c05d691ea`. Порядок: тесты 256, tsc, сборка → копия боевой D1 (`~/Documents/daf-ru-backup/db-2026-11-22b.sql`, вне репозитория) → миграция 0010 на боевую D1 → `wrangler deploy`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не проверено: экран под админом.
- Откат: `npx wrangler rollback --config dist/server/wrangler.json` (колонка `robot_tasks.parts_json` прежней версии не мешает).

## 2026-11-22 — Claude Code: ответ не принимался при устаревшем токене, сообщения вне экрана (не выложено)
- Причина: задание № 73 (3a:5–7) вернули в очередь (`queued`, попыток 0), а карточка «текущее задание» осталась; сдача шла со старым токеном → 409, сообщение выводилось вверху страницы и не было видно.
- Админ теперь может сдать ответ на ещё не сданное задание и при устаревшем токене (`openTask`); `finishTask` сравнивает токен через `IS`. После «Вернуть в очередь»/«Убрать»/«Повторить» карточка текущего задания закрывается с пояснением. Сообщение закреплено вверху окна (sticky).
- Тесты 257, tsc, сборка проходят; не выложено. Миграций нет.
- Плитки сторон: фиксированная ширина 190 px (по ширине 10 квадратов), отступ справа равен левому; колонок столько, сколько влезает (на 1320 px — 6).

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): приём ответа при устаревшем токене, закреплённые сообщения, ровные плитки
- Версия Worker `252f426e-fdb3-4d33-8afa-6647568ad6a3`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не проверено: экран под админом (в том числе взятие задания для 3a:2–4: на данных прода и в тестах работает, причина сбоя на экране не воспроизведена).

## 2026-11-22 — Claude Code: ответ принимается по ссылкам статей, задание — только текст (не выложено)
- По слову пользователя («какая разница, какие были задания, если есть ответ по статье?»): `submitAnswers` — статьи находятся по `ref` в самом ответе, без задания и токена; существующие черновики и опубликованное не затираются; принятые статьи убираются из очередей (`settleRefs`: опустевшее задание закрывается, у остальных сокращается список и текст).
- Админ: «Скопировать задание» (`next`, `apply`/`copy`) ничего не берёт и не блокирует; следующее — после уже скопированного (`peekTask`). Карточки «текущего задания», токена и аренды в интерфейсе нет. На карте точка — последнее скопированное вами задание. Удалены `openTask`, админские `claim/submit/release`.
- Бот/GPT: `/api/robot/bot/submit` тоже по ссылкам (нужны `tractate` и `answer`); `claim` с арендой остаётся для раздачи работы без дублей. Схема и инструкции для GPT обновлены в заметках сессии; добавлена памятка `chatgpt-batch-brief.md`.
- Тесты 258, tsc, сборка проходят; не выложено. Миграций нет.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): ответ по ссылкам статей, задание — только текст
- Версия Worker `b0a39017-4f16-4869-9cd4-c85b7659315b`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401, бот-вход без секрета 503. Не проверено: экран и приём ответа под админом.
- Подпись «ОБЪЯСНЕНИЕ» наезжала на текст: колонка подписи была фиксированные 80 px (`.explanation`), а в широком шрифте слово шире. Теперь `minmax(80px,max-content)`. Шрифт Inter нигде не подключён (нет @font-face), используется системный. Не выложено.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): подпись «Объяснение» не наезжает на текст
- Версия Worker `c17670b4-9c30-4e41-813f-571649425fc5`. Только CSS. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.

## 2026-11-22 — Claude Code: буфер обмена в один клик, «Скопировать» с откликом, ручной режим «начиная с реплики» (не выложено)
- Причина «не работает» и «не копирует следующее»: запись в буфер шла после ответа сервера, когда браузер уже не считал это действием пользователя. Теперь `writeClipboard` отдаёт браузеру обещание текста (ClipboardItem) прямо в момент клика; после «Вставить из буфера и сохранить» следующее задание само кладётся в буфер (галочка по умолчанию).
- «Скопировать ещё раз» → «Скопировать» (кнопка становится зелёной «Скопировано ✓» на 1,8 с); «Скопировать следующее задание» → «Следующее задание». Вручную по стороне: поле «Начиная с реплики» (с состоянием каждой), `planPage(…, fromRef)`, `next` принимает `from`.
- Тесты 259, tsc, сборка проходят. Не проверено в браузере (Safari/Chrome ведут себя по-разному); не выложено; миграций нет.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): буфер обмена в один клик, «Начиная с реплики»
- Версия Worker `f2c58792-8952-4c31-906a-2e23c9eee3fc`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не проверено: копирование в буфер и экран под админом.

## 2026-11-22 — Claude Code: «Скопировать задание» по выделению берёт ровно выбранные статьи (не выложено)
- Раньше кнопка копировала целиком первое найденное ждущее задание: выбор поперёк заданий (например 4 реплики при заданиях по 3) молча терял часть. Теперь `taskForSelection`: если такое задание уже есть — оно же; иначе выбранные статьи вынимаются из прежних ждущих заданий (`detachFromQueued`: опустевшие удаляются, остальные сокращаются с новым текстом) и собираются в новое задание (до 12 статей). Нельзя: среди выбранных есть черновики/опубликованные, или часть у бота (`claimed`).
- Версия до выкладки f2c58792 на этой кнопке ещё и «брала» задание (статус «в работе») и не писала в буфер — это уже исправлено выкладкой.
- Тесты 260, tsc, сборка проходят; не выложено; миграций нет.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): «Скопировать задание» по выделению
- Версия Worker `73f04823-6558-4834-904d-4bcfb14f1351`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не проверено: копирование и перенарезка очереди под админом.

## 2026-11-22 — Claude Code: «птички» выбора по состоянию в шапке плитки стороны (не выложено)
- В шапке плитки между номером стороны и счётчиком — до трёх значков с ✓: синий (черновики), оранжевый (в работе), бело-оранжевый (задание готово); показываются, если такие реплики на стороне есть. Нажатие выделяет все реплики этого состояния на стороне (повторное снимает). Выделение накапливается по сторонам и переков, действие над выделенным общее (панель под картой).
- Тесты 260, tsc, сборка проходят; не выложено; миграций нет.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): «птички» выбора по состоянию на плитках сторон
- Версия Worker `5db25481-d106-48df-ae31-8a5d5b224713`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не проверено: экран под админом.

## 2026-11-22 — Claude Code: «Следующее задание» — по порядку листов и с подписью, откуда оно (не выложено, не закоммичено)
- Кнопка называлась «Первое задание перека», хотя брала ближайшее ждущее; «следующее» считалось по номеру задания (после перенарезки порядок прыгал). Теперь `peekTask` идёт по порядку листов после последней скопированной реплики (`after` — ref), по кругу; на кнопке подпись «Следующее задание (с 4b:17)».
- Тесты 260, tsc, сборка проходят; не выложено; миграций нет.

## 2026-11-22 — Claude Code: порции сквозь стороны (не выложено, не закоммичено)
- Остаток стороны (например 7a:21) оставался отдельным заданием из одной статьи: порции собирались по каждой стороне отдельно. Теперь `planPerek` собирает порции по всему перек сквозно: неполный остаток откладывается и добирается статьями следующих сторон (`next` возвращает индекс стороны для продолжения; окно расширяется, пока остаток не соберётся); `planSelected` и ручное задание (`planPage`, до 3 следующих сторон) тоже. Задание может охватывать несколько сторон (`page` — сторона первой статьи); текст оставшихся статей пересобирается по всем их сторонам (`rebuildText`).
- Уже созданные задания не меняются: чтобы пересобрать, «Убрать ждущие» → «Подготовить задания».
- Тесты 260, tsc, сборка проходят; не выложено; миграций нет.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): сквозные порции, «Следующее задание» по порядку листов
- Версия Worker `f84bee26-0ee4-4748-9c83-2a816f5b7366`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не проверено: нарезка и кнопка под админом.
- Не закоммичено (коммит 86cfc80 содержит предыдущее состояние).

## 2026-11-22 — Claude Code (словарь): пакеты 010–012 в боевой базе как черновики
- Коммит 1e81445: `core-010/011/012.json`, `pack-010/011/012.json`, `analysis/lexicon/REVIEW-QUEUE.csv` (очередь на проверку, 51 строка, пополняется каждым пакетом), `scripts/lexicon-seed.ts` (`DRAFT_WORD_FILES` — новые пакеты идут в базу черновиками).
- В боевую D1 добавлено 300 слов со статусом `draft` (`wrangler d1 execute … --file tmp/lexicon-seed/*.sql`, только INSERT … DO NOTHING; опубликованное не менялось). Код не выкладывался. Читателям словарь прежний: 1641 статья.
- Покрытие по top-forms (с учётом черновиков): 69,8%. Публикует админ через ✎ → «Сохранить и опубликовать».

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): карта Робота — соседние переки и сцепленные фразы
- Версия Worker `1d8646aa-fa44-46e9-9989-32d7e1110a29`, коммит efa3d3a. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- На плитке листа показываются все реплики листа: реплики соседних переков приглушены (со своим состоянием), выделить их можно только в своём переке (двойное нажатие открывает лист). Фраза на двух листах — цепочка на обеих половинках, выделяется только парой; перек считает её один раз (у Арахина, перек 2: 188 статей вместо 192 квадратов); подпись выбора: «Выбрано статей: N (реплик M)».
- Новое действие `links` в `/api/robot` (только админ): группы сцепленных реплик перека, считаются при выборе перека и кэшируются в окне.
- Проверено вживую локально (админ через прокси с заголовками): пары 8b/9a, 10a/10b, 12a/12b, 13a/13b; выделение парой; приглушённые квадраты на 7b. Снаружи на проде: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` без входа 401, с поддельным заголовком 401. Не проверено: экран под настоящим входом админа.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): значок сцепки тёмно-серый на всех состояниях
- Версия Worker `b8baf61d-1c6a-46ae-b78e-1d32680e7f23`, коммит 3e371f8 (один файл, `app/globals.css`). Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено локально (зелёная, синяя, серая пары) и снаружи на проде: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` без входа 401. Не проверено: экран под настоящим входом админа.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): сцепки из базы, голубой «черновик»
- Версия Worker `24fda830-ab8d-4e60-8be2-aef5c9746e1e`, коммит 49f0ecb. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Действие `links` (`/api/robot`) сначала берёт сцепки из сохранённых статей (`unit_ref`), затем добавляет найденные по границам в источниках; если чтение источников упало — под картой строка «Сцепки показаны не полностью: …». Причина, по которой в переке 1 Арахина цепочек не было видно на проде, не установлена (локально источники читались); при повторе строка под картой назовёт её.
- «Черновик» теперь голубой `#85B7EB` (был `#378ADD`), птичка выбора тёмно-синяя.
- Снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` без входа 401. Не проверено: экран под настоящим входом админа.

## 2026-11-22 — Claude Code: логика кнопок «Задание» упрощена (не выложено, не закоммичено)
- Два источника задания: очередь, подготовленная по переку, или выделенные на карте реплики. Без выделения активна «Следующее задание (с …)»; с выделением вместо неё подсказка и кнопка «снимите выделение», а «Скопировать задание» в панели действий (для «не подготовлено» оно создаёт задание из выбранных и копирует; рядом «Только поставить в очередь»; для «задание готово» — перенарезка по выделению).
- Автокопирование следующего задания после сохранения ответа включено всегда (галочка убрана); если заданий больше нет — сообщение «Больше подготовленных заданий в этом переке нет», буфер не трогается. Блок «Вручную по стороне листа» убран (заменён выделением).
- Тесты 261, tsc, сборка проходят; не выложено; миграций нет.
- Поправка по замечаниям пользователя: очередное задание перека показывается сразу при загрузке (карточка с номером, стороной, репликами, «Скопировать», «Показать текст», «Показать другое задание»); отдельной кнопки «Следующее задание (с …)» нет (она путала: «с 9b:11» была реквизитом реплики внутри того же задания и зацикливалась). Выделение/ручной режим собирают своё задание («К очереди» возвращает к очередному). Блок «Вручную по стороне листа» возвращён. Тесты 267, tsc, сборка проходят; не выложено.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): очередное задание сразу на экране, упрощённые кнопки «Задание»
- Версия Worker `06fa6a9c-e4f1-4570-a88f-75db8024c606` (собрано поверх коммита d86e182 другой сессии). Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не проверено: экран под админом. Не закоммичено.

## 2026-11-22 — Claude Code: когда в переке нет ждущих заданий — три сценария и переход к ближайшему перeку с работой (не выложено, не закоммичено)
- Кнопки подготовки («Подготовить задания», «Убрать ждущие», «Вернуть взятые», лимиты) убраны с верха страницы: если задания в очереди есть — они в свёрнутом блоке «Подготовка заданий» под карточкой; если очередь пуста — **А** (есть реплики «не подготовлено»/«ошибка») те же кнопки раскрыты; **у бота** (остальное «в работе») — «Вернуть взятые в очередь»; **Б** (всё в черновиках/утверждено) — ссылка «Перейти: Трактат, перек N (…)».
- `nextWork` (`/api/robot`, `findNextWork`): ближайший перек с работой (реплики не в черновиках и не утверждены): дальше в этом трактате → следующие трактаты по списку → по кругу с начала; переход переключает трактат и перек.
- Тесты 268, tsc, сборка проходят; не выложено; миграций нет.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): сценарии «нет ждущих заданий» и переход к ближайшему перeку с работой
- Версия Worker `94a47d2f-f0d5-4975-8aea-eb65b18b86f0`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не проверено: экран и переход под админом. Не закоммичено.
- Кнопка «Показать другое задание» убрана (избыточна; нужное место выбирается выделением на карте). Не выложено.
- «Вставить из буфера и сохранить»: кнопка меняется («Сохраняем…» → зелёная «Сохранено ✓» на 2 с), справа остаётся пометка «Автоматически загружено следующее задание № N (…)» (или что заданий больше нет). Лишняя кнопка «Вставить» — подтверждение чтения буфера самим браузером (Safari), убрать нельзя; обход: ⌘V (Ctrl+V) на странице вне поля ввода сохраняет ответ сразу из события вставки; на кнопке и в подсказке указаны обе комбинации. Не выложено.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): кнопка вставки с галочкой, автозагрузка следующего задания с пометкой, ⌘V / Ctrl+V, без «Показать другое задание»
- Версия Worker `860b5493-9cc1-446c-8161-299daefd8127`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не проверено: вставка и запись в буфер в Safari под админом. Не закоммичено.

## 2026-11-22 — Claude Code: после сохранения ответа всегда пишется, что с буфером и следующим заданием (не выложено)
- Жалоба: по ⌘V порция сохранилась, а следующее задание в буфер не легло, и страница молчала. Причины могли быть две (запись в буфер отклонена Safari; запрос следующего задания упал) — обе не выводились. Теперь пометка справа от кнопки есть всегда: «Автоматически загружено…», «получено, но в буфер не записалось (причина браузера): нажмите «Скопировать»», «Следующее задание не загрузилось: …», «Больше подготовленных заданий нет», «Ничего не сохранено: буфер не тронут». Карточка уже переключена на следующее задание (его можно скопировать кнопкой).
- Тесты 268, tsc, сборка проходят; не выложено; миграций нет.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): пометка о буфере и следующем задании после сохранения ответа
- Версия Worker `61cfd338-1e1f-461e-8912-8438c8b2f6b0`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не проверено: запись в буфер в Safari под админом (причина будет видна в пометке). Не закоммичено.
- Убран поясняющий абзац про подтверждение чтения буфера под кнопкой «Вставить из буфера и сохранить» (по просьбе пользователя); подпись «или нажмите ⌘V (Ctrl+V)» остаётся. Не выложено.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): убран абзац про подтверждение чтения буфера
- Версия Worker `57f0cb72-4f65-46f3-8e2d-f2b1e2acd96c` (проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401). Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`. Не закоммичено.

## 2026-11-22 — Claude Code: пометка после сохранения ответа идёт по шагам, запись в буфер с тайм-аутом (не выложено)
- После ⌘V порция сохранилась, а пометки о следующем задании не было (в базе следующее задание № 164 в очереди есть; код сохранения по собранному прод-файлу корректен). Теперь пометка справа от кнопки меняется по шагам: «Сохраняем ответ…» → «Сохранено статей: N. Ищем следующее задание…» → «Следующее задание № … найдено, копируем в буфер…» → итог; если браузер не отвечает на запись в буфер 8 секунд — «не записалось (нет ответа от браузера)». По тому, на каком шаге остановится пометка, видно, где проблема.
- Тесты 268, tsc, сборка проходят; не выложено; миграций нет.

## 2026-11-22 — Claude Code: ⌘V сохраняет ответ и сразу кладёт следующее задание в буфер, карта обновляется независимо от буфера (не выложено)
- Данные в базе были верны (11a:13–17 сохранены, задание № 163 закрыто), но на экране карта и карточка остались старыми: обновление страницы было привязано к ожиданию записи в буфер, а в Safari оно зависало. Теперь `reload()` вызывается сразу после ответа сервера; запись в буфер не блокирует интерфейс (тайм-аут 8 секунд).
- Следующее за очередным задание подгружается заранее (`upcoming`); при ⌘V оно записывается в буфер синхронно в момент нажатия (`navigator.clipboard.writeText`), ответ берётся из события вставки. Если ответ не принят — пометка сообщает, что в буфере сейчас следующее задание. Кнопка «Вставить из буфера» по-прежнему читает буфер сама (Safari спрашивает «Вставить») и пишет следующее обещанием.
- Тесты 268, tsc, сборка проходят; не выложено; миграций нет.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): ⌘V сохраняет ответ и сразу кладёт следующее задание в буфер, карта обновляется независимо от буфера
- Версия Worker `edd481aa-51f7-48ae-bffe-4b76cd7460db`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не проверено: запись в буфер в Safari под админом. Не закоммичено.

## 2026-11-22 — Claude Code: запись следующего задания в буфер при ⌘V — по отпусканию клавиши (не выложено)
- По пометке пользователя: «в буфер не записалось (NotAllowedError)» — Safari не считает событие `paste` жестом пользователя для записи в буфер. Теперь при ⌘V ответ берётся из события вставки, а запись заранее подгруженного следующего задания (`upcoming`) выполняется в обработчике `keyup` (Safari принимает клавиатурные события) через `writeNow`: `navigator.clipboard.writeText`, затем запасной путь — скрытое поле и `execCommand('copy')`; если keyup не придёт — через 2 с.
- Тесты 268, tsc, сборка проходят; не выложено; миграций нет. Не проверено в Safari.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): запись следующего задания в буфер по отпусканию клавиши при ⌘V
- Версия Worker `34694a80-b1fb-48b8-b575-7a54f9bd2a11`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не проверено: запись в буфер в Safari под админом. Не закоммичено.

## 2026-11-22 — Claude Code (словарь): пакеты по масехтам в боевой базе как черновики
- Коммит 6dbdaf6: `core-013`, `core-bekhorot-001…003`, `core-taanit-001`, `core-megillah-001`, `core-avodah-zarah-001`, `core-moed-katan-001` (+ их `pack-*.json`), `scripts/lexicon-pack-tractate.ts` (пакет слов по масехте: самые частые непокрытые, примеры из той же масехты), `scripts/lexicon-batch.ts` + `lexiconBatchCore.ts` (фоновое наполнение через Anthropic Message Batches: `dry` / `submit` / `status` / `collect`; ключ — переменная `ANTHROPIC_API_KEY`, пока не использовалось), зависимость `@anthropic-ai/sdk`, `analysis/lexicon/REVIEW-QUEUE.csv` (очередь на проверку, ~150 строк).
- В боевую D1 добавлены слова со статусом `draft` (всего 1007 черновиков слов; 867 слов и 774 сокращения опубликованы без изменений; 462 термина — черновики). Вставка `INSERT … DO NOTHING`, код не выкладывался. Читателям словарь прежний: 1641 статья.
- Покрытие всего корпуса с учётом черновиков 77,7% (было 74,4%): Бехорот 84,2%, Таанит 75,1%, Мегила 77,8%, Авода Зара 76,7%, Моэд Катан 78,4%.
- Следующее: Шаббат, Берахот, Хагига и др. по `scripts/lexicon-pack-tractate.ts`; проверка очереди; публикация админом через ✎.

## 2026-11-22 — Claude Code: запуск перека на сервере волнами (имитация провайдера), ▶/■, мигающие точки, лог (не выложено, не закоммичено)
- По слову пользователя: мониторинг на странице «Робот», ▶ у перека («подготовить и отправить» с подтверждением), волны по 10 заданий, параллельно разные переки и трактаты (потолок 3 одновременных пакета), лог внизу под ручным управлением.
- Миграция `drizzle/0011_robot_runs.sql` (**на проде не применена**): `robot_tasks.run_id/batch_id`, таблицы `robot_runs`, `robot_batches`, `robot_log`. Задание «в запуске» (`run_id`) недоступно ручной очереди, боту и копированию по выделению; на карте новое состояние «ждёт отправки (сервер)» (штриховка), у отправленных (в пакете) мигает точка.
- Движок `app/robotEngine.ts` (`startRun`, `stopRun`, `runTick`): волна → пакет у провайдера → проверка ответа теми же правилами → повторы до 3 раз → завершение; интерфейс провайдера `app/robotProvider.ts`. **Сейчас только имитация** (`mock`, задержка 60 с, `ROBOT_MOCK_DELAY_MS`): ответы проверяются, но НЕ сохраняются, задания возвращаются в ручную очередь, каждое четвёртое получает ошибку (видно в логе). Настоящие провайдеры (OpenAI Batch, Anthropic) подключаются тем же интерфейсом.
- «Тик» движка: Cron `* * * * *` (`worker/index.ts` `scheduled`, `wrangler.cloudflare.jsonc` `triggers.crons`) и действие `monitor` при открытом экране (5 с при активных запусках). API: `monitor`, `runPreview`, `runStart`, `runStop`.
- Экран: `RobotMap` (▶/■/✓ у перека, состояние `p`), `RobotLog` (свернуть, только ошибки, очистить экран, скопировать, пауза прокрутки), баннер «Режим имитации».
- Тесты 272, tsc, сборка проходят; не выложено; вживую не проверено.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): запуск перека на сервере (имитация), ▶/■, мигающие точки, лог, Cron
- Версия Worker `2fbd44d7-8719-4ff9-b9cc-9cc53842c482`, расписание `* * * * *`. Порядок: тесты 272, tsc, сборка → копия боевой D1 (`~/Documents/daf-ru-backup/db-2026-11-22c.sql`, вне репозитория) → миграция 0011 → `wrangler deploy`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не проверено: экран под админом, ▶ на реальном переке, срабатывание Cron. Режим имитации: ответы не сохраняются.
- Откат: `npx wrangler rollback --config dist/server/wrangler.json` (новые колонки и таблицы прежней версии не мешают; Cron вернётся к прежнему расписанию вместе с версией).
- Не закоммичено.

## 2026-11-22 — Claude Code: подключение OpenAI Batch и пробный запуск (не выложено, не закоммичено)
- `openaiProvider` (`app/robotProvider.ts`): JSONL запросов (`/v1/chat/completions`, роль user = текст задания) → файл → пакет (окно 24 ч) → опрос (`request_counts`) → скачивание результатов; ошибки строк, токены (usage) идут в лог; ключ в сообщениях маскируется. Включается секретами Cloudflare: `ROBOT_PROVIDER=openai`, `OPENAI_API_KEY`, `ROBOT_OPENAI_MODEL`; без ключа или модели провайдер «не настроен»: запуск останавливается с понятной записью в логе, а не уходит «в никуда». Без `ROBOT_PROVIDER` остаётся имитация.
- «Пробный запуск»: список «▶ запускает: весь перек / первые 3 / 10 / 20 заданий» над картой; `runStart` принимает `limit` (первые N по порядку листов, остальные остаются в ручной очереди).
- Настоящий режим сохраняет ответы черновиками (как ручная вставка), плохой ответ повторяется до 3 раз, затем «ошибка» (красный квадрат); проверено тестами на подмене провайдера и подмене `fetch`.
- Не проверено: реальные запросы к OpenAI (нет ключа), актуальные имена моделей и тарифы Batch, поддержка выбранной моделью Batch. Тесты 276, tsc, сборка проходят; не выложено; миграций нет.

## 2026-11-22 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): подключение OpenAI Batch и пробный запуск
- Версия Worker `cd3d7745-2e42-4ee2-b560-71bf67997d73`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Режим по умолчанию — имитация (секрет `ROBOT_PROVIDER` не задан). Не закоммичено.

## 2026-11-22 — Claude Code: подключение Anthropic Message Batches (не выложено); инцидент с ключом
- Пользователь по ошибке создал в Cloudflare секрет, у которого **именем** стал API-ключ Anthropic (`sk-ant-…`); имя попало и в вывод `wrangler secret list` в сессии. Секрет удалён из воркера; **ключ нужно отозвать на стороне Anthropic и выпустить новый** (пользователю сообщено). Впредь вывод имён секретов маскировать.
- `anthropicProvider` (`app/robotProvider.ts`): `POST /v1/messages/batches` (`custom_id`, `params.model`, `params.max_tokens`, роль user), опрос `processing_status`/`request_counts`, результаты по `results_url` (JSONL); включается `ROBOT_PROVIDER=anthropic` + секреты `ANTHROPIC_API_KEY`, `ROBOT_ANTHROPIC_MODEL`, необязательно `ROBOT_MAX_TOKENS` (по умолчанию 8192). Проверено тестом на подмене `fetch`; реальных запросов не было. Тесты 277, tsc, сборка проходят; не выложено; миграций нет.
- Выкладывать с `--keep-vars`, чтобы не стереть переменные из панели Cloudflare (`ROBOT_PROVIDER`, `ROBOT_OPENAI_MODEL`, `OPENAI_API_KEY` добавлены как переменные).
- Кнопка «Проверить подключение» (действие `providerCheck`): бесплатный запрос справочника моделей у провайдера (`GET /v1/models/{модель}`) — подтверждает, что ключ работает и модель существует; ошибки с понятным текстом. Тесты 278, tsc, сборка проходят; не выложено. Секреты на воркере на 23.11: `OPENAI_API_KEY` (Secret, добавлен 22.11 21:58), переменные `ROBOT_OPENAI_MODEL`, `ROBOT_PROVIDER`.

## 2026-11-23 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): «Проверить подключение», подключение Anthropic
- Версия Worker `2ee40765-612a-418d-91a0-d1a84a3013f4`, выложено с `--keep-vars` (переменные из панели сохранены; секреты на месте: `OPENAI_API_KEY` и прежние). Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не проверено: кнопка и подключение к OpenAI под админом. Не закоммичено.

## 2026-11-23 — Claude Code: ▶ у перека не нажимался — отклик и подтверждение на странице (не выложено)
- Жалоба: ▶ не реагирует (сообщение «Ключ работает» оставалось, значит обработчик не вызывался). Возможные причины не подтверждены: Safari мог блокировать системное окно `confirm`; операция с буфером без тайм-аута (`copyNext`) могла навсегда оставить `busy=true`, и кнопки молча не отвечали. Исправлено: подтверждение запуска/остановки показывается на странице (`robotAsk`) вместо `window.confirm`; ▶/■ не отключаются общим `busy`, нажатие сразу пишет «Готовим сводку…»; запись в буфер в `copyNext` с тайм-аутом 8 с.
- Тесты 278, tsc, сборка проходят; не выложено; миграций нет.

## 2026-11-23 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): ▶/■ с подтверждением на странице, тайм-аут буфера
- Версия Worker `e8156808-d601-44da-976d-47cc0ed25992`, выложено с `--keep-vars`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не проверено: ▶ под админом. Не закоммичено.
- Лимит Cloudflare «Too many subrequests by single Worker invocation» (50 внешних запросов на вызов, бесплатный план) виден в пометке про сцепки на большом переке (Сукка, перек 1 — 38 сторон). Для подготовки заданий окно сторон за один вызов уменьшено с 6 до 3 (`MAX_PAGES_PER_CALL`), чтобы ▶ на большом переке не упиралась в лимит. Пометка про сцепки (код другой сессии) на больших перэках остаётся неполной — только значки цепочек. Не выложено.

## 2026-11-23 — Claude Code: первый настоящий запуск остановился (OpenAI «Billing hard limit has been reached»); задания «застревали» (не выложено)
- По журналу прода: запуск № 2 (Сукка, перек 1, openai, пробно 3 задания) остановился через секунду: `OpenAI 400: Billing hard limit has been reached` — на аккаунте OpenAI исчерпан жёсткий лимит расходов или нулевой баланс API (кредиты, купленные внутри ChatGPT, API не тратятся). Деньги не списывались, пакет не создан.
- Ошибка у нас: при остановке из-за сбоя отправки задания оставались с `run_id` (на карте «ждёт отправки», ручной работе недоступны). Исправлено: при сбое задания возвращаются в ручную очередь, в журнале подсказка про баланс/лимит; плюс самоисцеление в `runTick` (задания остановленных и завершённых запусков освобождаются). Окно подготовки 3 стороны за вызов.
- Тесты 280, tsc, сборка проходят; не выложено; миграций нет.

## 2026-11-23 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): задания не застревают после остановки запуска, подсказка про баланс
- Версия Worker `f213d938-d1df-4945-8f1a-1d9435119125`, `--keep-vars`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Проверено снаружи: `/` 200, `/api/lexicon` 200, `/robot` 307, `/api/robot` 401. Не закоммичено. Настоящий запуск по-прежнему упирается в Billing у OpenAI (баланс/лимит расходов на стороне пользователя).

## 2026-11-23 — Claude Code: локальный бот-переводчик через Codex (подписка ChatGPT), без API (не выложено, не закоммичено)
- Причина: купленные ₪64 — кредиты ChatGPT (для Codex/Work), баланс API у OpenAI нулевой (`Billing hard limit has been reached`). Codex CLI встроен в ChatGPT.app (`/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex`, вход «Logged in using ChatGPT»); проверено: `codex exec --ephemeral --skip-git-repo-check --sandbox read-only -C <пустая папка> -o <файл> -` отвечает (пробный запрос ≈ 3,2 тыс. токенов).
- `scripts/robot-codex-bot.mjs`: цикл `claim` → `codex exec` (prompt из stdin) → снятие обёртки ```json → `submit` (сервер проверяет и сохраняет черновики) → запись в журнал /robot («Бот: …»). Параметры `--tractate`, `--perek`, `--max N`, `--sleep S`. Секрет и адрес: `~/.config/daf-ru/bot.env` (`ROBOT_BOT_SECRET=…`, необязательно `ROBOT_BASE_URL`, `CODEX_BIN`, `CODEX_MODEL`). При исчерпании лимита Codex останавливается с записью в журнале; при сбое задание возвращается по истечении аренды (45 мин).
- Сервер (`app/robotBotHandler.ts`): `claim` принимает `tractate`, `perek`, `leaseMinutes`; новое действие `log` (`/api/robot/bot/log`). Взятые ботом задания на карте «обрабатывается» (мигает точка).
- Создать секрет на сервере и файл у себя (значение не печатается):  `mkdir -p ~/.config/daf-ru && umask 077 && S=$(openssl rand -hex 32) && printf 'ROBOT_BOT_SECRET=%s\n' "$S" > ~/.config/daf-ru/bot.env && cd <проект> && printf '%s' "$S" | npx wrangler secret put ROBOT_BOT_SECRET --config dist/server/wrangler.json; unset S`
- Тесты 282 (бот проверен на подмене сервера и Codex), tsc, сборка проходят; не выложено; миграций нет.

## 2026-11-23 — ВЫЛОЖЕНО на прод (Claude Code, по прямой просьбе пользователя): серверная часть для локального бота (claim по перeку, действие log)
- Версия Worker `fa83694d-bb54-47c3-80ee-53716f0be449`; `--keep-vars`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`.
- Бот-вход без секрета отвечает 503 (секрет `ROBOT_BOT_SECRET` создаёт пользователь командой из записи выше). Не закоммичено.

## Бот Codex: таймаут, повтор, --debug (2026-11-23, не закоммичено)
- `scripts/robot-codex-bot.mjs`: `--timeout N` (минут на попытку, по умолчанию 4), `--retries N` (повторов после таймаута, по умолчанию 1), `--debug` (Codex с `--json`; подробности по заданию в `~/.config/daf-ru/bot-debug/task-<id>.log`: размер задания, события и stderr с метками времени).
- В журнал каждой успешной строки добавлено время: «принято статей 3 · 45 с, попыток 2».
- Повод: выбросы по 6–7 минут строго раз в 10 минут на перек 5 Arakhin. Причина не установлена.
- Тест: `tests/robot-codex-bot.test.ts` (зависший Codex → повтор).
- Бот: остаток лимита Codex читается из файла сессии (`~/.codex/sessions/…/rollout-*<thread>.jsonl`, событие token_count → rate_limits.primary/secondary.used_percent), файл после чтения удаляется. В журнал: «лимит использовано: 5ч X%, неделя Y% (за задание: +a, +b)» и токены. Перед первым заданием один короткий пробный запуск (отключается `--no-probe`). `--ephemeral` убран (иначе файла сессии нет).
- Бот: `--stop-at P` (по умолчанию 95): не брать новые задания, когда использовано P% пятичасового лимита (Codex при 100% не падает, а уходит в оплаченные кредиты); `--wait-reset` — дождаться сброса окна и продолжить. В журнал добавлен остаток кредитов (если подключены). 23.11 на перек 7 при 100% лимита ушло ≈24 кредита из 500.

## Робот: приём пакета по частям (2026-11-23, не выложено)
- Повод: первая проба OpenAI Batch (gpt-6.2-sol, перек 1 Sukkah): пакет из 10 заданий вернулся за 2,5 мин, но приём упёрся в лимит 50 внешних запросов одного вызова Worker (бесплатный тариф): принято 8, два задания и отправка следующей волны упали с «Too many subrequests», запуск остановился.
- Исправление (`app/robotEngine.ts`, `db/robotRunStore.ts`): за вызов принимается не больше `ROBOT_TICK_TASKS` заданий (по умолчанию 5); итоги пакета накапливаются (`addBatchProgress`) и пакет закрывается, когда принято всё (`closeBatch`); загрузка листов кэшируется на вызов; нехватка запросов не сжигает попытки задания и не останавливает запуск; волна уходит отдельным вызовом после приёма; Cron теперь каждую минуту (`wrangler.cloudflare.jsonc`).
- Для платного тарифа Workers (лимит 1000): `ROBOT_TICK_TASKS=40` в переменных.
- Тесты: 286 проходят.
- Статистика пробы: 10 заданий (30 статей) = 11 791 токен на входе, 15 623 на выходе → ≈390 входных и ≈520 выходных токенов на статью (без накладных расходов Codex).

## 2026-11-23 — ВЫЛОЖЕНО на прод (по просьбе пользователя): приём пакета по частям, Cron раз в минуту
- Версия Worker `cf80465f-1e26-4fb0-8b14-ec0dd08518ba`; `--keep-vars`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`. Не закоммичено.

## 2026-11-23 — ВЫЛОЖЕНО на прод (по просьбе пользователя): защита от двойного приёма пакета
- Версия Worker `ceba63f1-fd7f-4c69-bcd1-784931772391`; `--keep-vars`. Миграций нет. Откат: `npx wrangler rollback --config dist/server/wrangler.json`. Не закоммичено.
- Причина: Cron и открытый экран `/robot` принимали один пакет параллельно → дубли строк журнала, ложные «ошибки», задания № 412 и № 491 ложно стали `failed` (статьи при этом сохранены). Исправление: `lockForSettle` / `unlockSettle` (`db/robotRunStore.ts`), `requeueTask` только для `claimed`. Тест на гонку (`tests/robot-engine.test.ts`). Данные: № 412 и № 491 вручную переведены в `done` (все их статьи — черновики).

## 2026-11-23 — ВЫЛОЖЕНО на прод (по просьбе пользователя): массовое утверждение и отклонение пачками
- Причина: «Утвердить» на ~500 статей делало по 2 запроса на статью и упиралось в лимит 50 внешних запросов Worker. Теперь `approveDrafts` / `rejectDrafts` / `draftGroups` (`db/robotStore.ts`): пачки по 20 статей, до 500 статей за вызов, остаток сообщается («выделите и нажмите ещё раз»). Тесты 289.
- Миграций нет; `--keep-vars`. Откат: `npx wrangler rollback --config dist/server/wrangler.json`. Не закоммичено.

## 2026-11-23 — ВЫЛОЖЕНО на прод (по просьбе пользователя): выделение по состоянию на весь перек
- `app/robot/RobotMap.tsx`: в строке каждого перека (между полосой и счётчиком) чипы ✓ «черновик / в работе / готово к переводу» (те же d/w/q, что в шапке листа): одно нажатие выделяет все реплики этого состояния во всём переке, повторное снимает; из другого перека — переход в него и замена выделения. `app/globals.css`: колонка чипов в сетке строки перека.
- Миграций нет; `--keep-vars`. Откат: `npx wrangler rollback --config dist/server/wrangler.json`. Не закоммичено.

## 2026-11-23 — Лимит чтения D1 исчерпан (бесплатный тариф, 5 млн строк в сутки); исправления готовы, НЕ выложены
- Инсайты D1 за сутки (`npx wrangler d1 insights daf-ru --timePeriod 1d`): очередь писем `SELECT * FROM mail_jobs WHERE status='pending' AND next_at<=? ORDER BY created_at LIMIT 1` — 12 млн строк (12 266 запусков × ≈976 строк: индекса нет, а `deliverMail` вызывается на КАЖДЫЙ запрос `/api/*`, включая опрос экрана Робота); `SELECT ref,status FROM articles WHERE tractate=?` — 2,5 млн (карта Робота при каждом опросе); остальное — вместе <2 млн.
- Исправления в коде: (1) `worker/index.ts`: письма не доставляются на запросах `/api/robot*`, их доставляет Cron раз в минуту; (2) `app/robot/Pipeline.tsx`: опрос 10 с вместо 5 с, карта перечитывается по событиям журнала и раз в 6 опросов; (3) миграция `drizzle/0012_mail_jobs_index.sql` (индекс `idx_mail_jobs_due`) — применить после сброса лимита (полночь UTC) или после перехода на платный тариф; перед миграцией копия D1.
- ВЫЛОЖЕНО (по просьбе пользователя): версия Worker `c5056e25-102c-4072-8b0f-03435aefb9ab`, `--keep-vars` (правки письма/опроса; миграция `0012_mail_jobs_index` ещё НЕ применена — нужна после сброса лимита D1 или перехода на платный тариф; перед ней копия D1). Откат: `npx wrangler rollback --config dist/server/wrangler.json`. Не закоммичено.
- 2026-11-23 18:07: пользователь оформил Workers Paid ($5/мес): сайт и `/api/lexicon` снова отвечают 200. Копия D1: `~/Documents/daf-ru-backup/db-2026-11-23.sql` (20 МБ, вне репозитория). Миграция `0012_mail_jobs_index` ПРИМЕНЕНА на проде (индекс очереди писем; в `mail_jobs` 1316 строк, 825 в ожидании). Лимит запросов на вызов теперь 1000: можно поднять `DEFAULT_TICK_TASKS` (5) и `BULK_UNITS` (500) в `app/robotEngine.ts` / `db/robotStore.ts` или задать переменную `ROBOT_TICK_TASKS`.
- ВЫЛОЖЕНО (по просьбе пользователя): порция приёма пакета `DEFAULT_TICK_TASKS` 5 → 40 (платный Workers, лимит 1000 запросов на вызов). Версия — см. вывод деплоя ниже в этой записи; миграций нет, `--keep-vars`. Откат: `npx wrangler rollback --config dist/server/wrangler.json`. При возврате на бесплатный тариф задать переменную `ROBOT_TICK_TASKS=5`. Не закоммичено.

## Письма пачками (2026-11-23, не выложено)
- `db/mailDelivery.ts`: за проход разбирается до `MAIL_BATCH=150` ждущих заданий очереди писем; все готовые статьи уходят ОДНИМ письмом (`digestMail`: «DAF-RU: готово статей: N — масехты», внутри по масехтам и листам, у листа своя ссылка); одна статья — прежнее письмо. Неготовые откладываются на сутки, уже готовые до утверждения подавляются, как раньше; запись результатов — пачками по 50 запросов. Тест в `tests/mail.test.ts` (5 статей: 4 готовы → одно письмо, 1 ждёт). Миграций нет.
- Простой Cron: `runTick` в начале проверяет, есть ли открытые запуски и пакеты в обработке; если нет — выходит (самоисцеление — раз в 10 минут), `deliverMail` при пустой очереди делает один поиск по индексу `idx_mail_jobs_due`. Не выложено.
- ВЫЛОЖЕНО (по просьбе пользователя): письма пачками + быстрый выход Cron при простое. Версия Worker `1b4e4e24-d79d-4321-84c5-5edfe222a88c`; миграций нет, `--keep-vars`. Откат: `npx wrangler rollback --config dist/server/wrangler.json`. Не закоммичено.
- Письма: не чаще одной пачки в час (`MAIL_MIN_INTERVAL_MS`, `deliverMail(…, {minIntervalMs})`; время последней отправки — `MAX(next_at)` среди `status='sent'`, при отправке `next_at` = момент отправки). Повод: суточный лимит бесплатного Mailjet — 200 писем (подтверждено статистикой: 200 доставлено, дальше 429). Тесты 291. НЕ выложено — ждёт «выложить».
- ВЫЛОЖЕНО (по просьбе пользователя): письма не чаще одной пачки в час. Версия Worker `d9618553-1db1-4ca2-8abe-b943587cf613`; миграций нет, `--keep-vars`. Откат: `npx wrangler rollback --config dist/server/wrangler.json`. Не закоммичено.

- Версия Worker `abca64f4-6fdf-485a-b23d-86cfd3460fed`: адрес главной страницы повторяет место (`?tractate=&daf=&ref=`, `history.replaceState` в `HomeClient.tsx`). Миграций нет. Деплой: `build:cloudflare` → `npx wrangler deploy`. Код не закоммичен.

- Версия Worker `c4bba294-0ce2-4eb2-a9e1-1956488cbc90`: заголовок и превью ссылки строятся по адресу (`generateMetadata` в `app/page.tsx`), общий заголовок «Daf-Ru — Талмуд на русском», `metadataBase` = daf-ru.com. Миграций нет. Код не закоммичен.

- Версия Worker `3406d3f0-da83-4b32-aa39-93d4b6ddeb88`: новый знак в шапке (`BrandPages` в `HomeClient.tsx`, раскрытая книга, золотой контур, два слоя страниц). Миграций нет. Код не закоммичен.

## 2026-11-24 — Claude Code: язык слова, домен daf-ru.com, почта домена, знак и значки, пакеты слов по масехтам (всё ВЫЛОЖЕНО по прямым просьбам пользователя)
- **Язык слова** (`lang`: «иврит» / «арам.» / «оба»; у имён и сокращений нет): карточка слова, редактор, пакеты. Коммит `9e241be`. Каждый новый пакет слов пишется с `lang`.
- **Домен `https://daf-ru.com`** (`www` → корень 301). Worker `daf-ru` привязан как Custom Domain; Cloudflare Access защищает только путь `signin-with-chatgpt`. Старый адрес `daf-ru.kivaon.workers.dev` тоже отвечает. Ссылки в письмах всегда на `daf-ru.com` (`SITE_ORIGIN` в `worker/index.ts`).
- **Почта домена**: приём — Cloudflare Email Routing (`info@daf-ru.com` пересылается в ящик пользователя); отправка — Mailjet (домен `daf-ru.com` и отправитель `info@daf-ru.com` подтверждены; в DNS одна запись SPF `include:spf.mailjet.com include:_spf.mx.cloudflare.net`, DKIM `mailjet._domainkey`). Сайт шлёт от `Команда DAF-RU <info@daf-ru.com>` на `info@daf-ru.com` (`db/mailJobs.ts`). В Gmail настроено «Отправлять как» через `in-v3.mailjet.com:587`. Ключи Mailjet — только секреты Worker и самого пользователя, в чат не присылать.
- **Переменные Worker**: `ROBOT_PROVIDER=openai` и `ROBOT_OPENAI_MODEL` лежат в `wrangler.cloudflare.jsonc` (раньше слетали при выкладке, Робот молча уходил в имитацию). Секреты (`OPENAI_API_KEY`, `MAILJET_*`, `ROBOT_BOT_SECRET`, `DAFRU_ADMIN_EMAIL`) выкладка не стирает.
- **Робот**: массовое утверждение до 1500 реплик за запрос и автоповтор в интерфейсе (`app/api/robot/route.ts`, `app/robot/Pipeline.tsx`); перек 8 и 9 Арахина прошли по-настоящему (запуски №14 и №15, провайдер openai); весь Арахин: 1165 статей Робота + 18 редактора, опубликованы. Коммит `e424d5d` (Cron-движок, журнал, письма пачками).
- **Знак и значки**: `app/brandMark.ts` — единый источник рисунка «раскрытая книга» (реальные пропорции листа ≈1,47:1, левый и правый лист разные); `scripts/brand-icons.ts` пересоздаёт `public/favicon.svg`, `favicon-32.png`, `favicon.ico`, `apple-touch-icon.png`. Цвета шапки и меню в тон книги (`#f9f3de`, `#e8dcb8`). Коммиты `4af2daf`, `0e82e7d`. Не проверено на настоящем телефоне и в живой вкладке Safari.
- **Пакеты слов** (черновики в боевой D1, статус `draft`, источник `core-<масехта>-001.json`): Шаббат 89, Берахот 90, Хагига 83, Санхедрин 94, Рош а-Шана 82, Йома 90, Сукка 82, Беца 91. Читателям не видны, пока админ не опубликует через ✎. Как делать: `node --experimental-strip-types scripts/lexicon-pack-tractate.ts <Масехта> 100 analysis/lexicon/pack-<имя>-001.json` → написать `public/lexicon/core-<имя>-001.json` (с `lang`, ключи `id/lemma/pos/lang/root/forms/ru/note`, без прямых кавычек), добавить в `DRAFT_WORD_FILES` в `scripts/lexicon-seed.ts`, строки сомнений в `analysis/lexicon/REVIEW-QUEUE.csv`, `npm test`, `npm run lexicon:seed:local`. В прод — INSERT … ON CONFLICT DO NOTHING только по строкам нового файла (`wrangler d1 execute daf-ru --remote --config wrangler.cloudflare.jsonc --file …`), код при этом не выкладывается.
- **Следующее**: Йевамот, Ктубот, Недарим и др.; проверка очереди `REVIEW-QUEUE.csv`; публикация словаря админом.

- Версия Worker `bda97f8d-1e51-427e-bc10-50885177d98a`: `/robot` открывается на трактате и переке последней записи журнала Робота (`robot_log`, затем `robot_runs`), иначе Арахин. Миграций нет. Код не закоммичен.

- Версия Worker `e3ef5b61-f352-455b-a50e-0a617d179bab`: на запуск до двух пакетов одновременно (`RUN_BATCHES=2`, общий потолок 3), медленный пакет OpenAI не держит следующую волну. Тесты 291. Миграций нет. Код не закоммичен.

- Версия Worker `9ef2846b-b611-4332-8538-c697f213937b`: отключены `workers_dev` и `preview_urls` (сайт только на daf-ru.com). Миграций нет. Код не закоммичен.

- Версия Worker `20e24e21-9bb8-41c2-a130-c308325d76e7`: пустые комментарии Sefaria (`he: []`) пропускаются (`sefariaLinks.ts`), "[]" в снимках не становится текстом (`sefariaSnapshot.ts`). В снимках 105 пустых записей (25 трактатов), все пусты и в Sefaria. Пять готовых заданий (Робот №440, 441, 811, 911, 1394) содержали «[]» как комментарий — статьи стоит перепроверить. Миграций нет. Код не закоммичен.

- Версия Worker `d6c0efcd-e787-44ba-8be9-f5d22a289abe`: исправлена перезапись `ref` в адресе (ссылка на не первую реплику листа открывала первую); режим проверки качества выложен ТОЛЬКО как заглушка (без миграций 0013/0014 он выключен: `checkTick` молча выходит, `/api/checks` отдаёт пусто, кнопки на карте скрыты). Код не закоммичен.

## Проверка качества перевода вторым ИИ (26.11.2026, НЕ выложено)
- Схема состояний на карте Робота: цвет клетки — материал (синяя — черновик, зелёная — опубликовано), проверка — уголок клетки: тёмно-синий — упаковано (`k`), он же мигает — обработка (`g`); после проверки красный — критические (`r`), жёлтый — замечания (`y`), белый — чисто (`c`); штриховой тёмно-синий — проверка не удалась (`f`). Публикация проверку не сбрасывает; правка текста после проверки делает её устаревшей (сравнение `articles.updated_at` и `article_checks.article_updated_at`).
- Код: `app/checkModel.ts` (задание, разбор ответа, тяжесть), `db/checkStore.ts` (очередь, состояния, замечания, «принять правку» — замена цитаты ровно один раз, составные статьи правятся вручную), `app/checkEngine.ts` (`checkTick`: пакеты до 15 статей, не больше 2 пакетов, Cron каждую минуту и экран /robot), `app/api/checks/route.ts` (редакторы и админ: читать замечания, принять/отклонить/«исправлю сам», список «следующая с замечанием»), `app/CheckPanel.tsx` (панель на листе), действие `checkQueue` в `/api/robot` (только админ; при имитации отказ), `checks` в ответе `queue`. Миграция `drizzle/0013_article_checks.sql` (`article_checks`, `check_batches`) — на проде НЕ применена.
- Секреты (необязательные): `ROBOT_CHECK_PROVIDER` и `ROBOT_CHECK_MODEL` заменяют провайдера и модель перевода для проверок (лучше другая или более сильная модель). Без них проверяет та же модель, что переводит.
- Выкладка: тесты 313, tsc → `build:cloudflare` → копия боевой D1 вне репозитория → миграция 0013 на боевую D1 → `npx wrangler deploy`. Деньги тратятся только когда админ нажимает «Отправить на проверку».
- Не сделано: точки у листов с замечаниями в выпадающем списке листов (есть счётчик и «Следующая с замечанием» на панели); отдельная страница-список; замечания читателей отдельной формой; пробный прогон на 100–200 статьях.

- Локальный стенд проверки: `scripts/dev-checks/start.sh` (база с тестовыми данными, dev-сервер :4597, вход под админом dev@test.local на :4598, тестовый проверяющий `ROBOT_CHECK_PROVIDER=mock` без затрат; `.dev.vars` в .gitignore). Остановка: `pkill -f "vinext dev -p 4597"; pkill -f dev-checks/proxy.mjs`.

- Дополнение: полный ответ проверяющего хранится (`article_checks.response_text`, до 20 000 знаков, миграция `0014_check_response.sql`, на проде не применена) и показывается в панели замечаний кнопкой «Полный ответ проверяющего», в том числе для неразобранных ответов. Исправлена ошибка выложенной версии `abca64f4` и новее: при открытии ссылки с `ref` не на первую реплику листа адрес перезаписывался на `:1` (`HomeClient.tsx`, восстановление позиции); исправление НЕ выложено.

- Сверка перед выкладкой (26.11.2026, сессия продолжения): в test-vocalized нет коммитов, которых нет в ветке robot-proverka-statey (общий предок f9d0d8b), деплой из этой папки ничего не потеряет. Тесты 316 из 316, tsc чисто. Стенд запущен один раз, карта /robot (Брахот) и легенда уголков отображаются, стенд остановлен. Выкладка не делалась — ждёт явного «выложить».

- ВЫЛОЖЕНО 26.11.2026: версия Worker `6d17d6ef-5d8c-424c-a940-38faa4adef7f`. Порядок: тесты 316, tsc, копия боевой D1 (`~/Documents/daf-ru-backups/daf-ru-before-checks-20261126-1519.sql`, вне репозитория) → миграции 0013 и 0014 на боевую D1 → `build:cloudflare` → `npx wrangler deploy --config dist/server/wrangler.json` (не wrangler.cloudflare.jsonc: у него нет assets.directory). Секреты ROBOT_CHECK_PROVIDER/ROBOT_CHECK_MODEL не заданы — проверяет модель перевода (gpt-6.2-sol).

- 28.11.2026: проверяющий отмечает «ха-» вместо «а-» (minor; названия трактатов исключены). Выложено версией `6b82014a`, затем, после вливания test-vocalized (8 новых коммитов: окно «Новое», pdf, словарь; конфликт только в globals.css, оставлены оба блока), перевыложено версией `cbe1d01a` (тесты 319, tsc). Перед каждым деплоем из этой папки заново проверять `git log robot-proverka-statey..test-vocalized`.

## Очередь переков и пределы параллельности (29.11.2026, НЕ выложено)
- Переки идут по одному: `ROBOT_ACTIVE_RUNS` (по умолчанию 1). Новый запуск перека, когда уже что-то идёт или ждёт, получает статус `queued` («в очереди №N») и стартует сам, когда предыдущий закончится (`promoteNextRun` в `runTick`, в том же проходе, первая волна уйдёт в следующем). Снять перек с очереди — ■ у строки; «Пауза», «Продолжить очередь», «Очистить очередь» — панель над картой. Ручная остановка идущего перека и сбой отправки волны ставят очередь на паузу (следующий сам не начнётся). Новая постановка в очередь снимает паузу.
- UI: флажки у строк переков, кнопка «Поставить в очередь» (порядок по номеру; недостающие задания готовятся сами; диалог подтверждения); `/api/robot`: действия `queuePause`, `queueResume`, `queueStop`, `runStart` возвращает `queued`, `monitor` отдаёт `queue.paused`.
- Пределы параллельности без выкладки (секреты Worker): `ROBOT_RUN_BATCHES` (пакетов на запуск, по умолчанию 2), `ROBOT_MAX_BATCHES` (всего, по умолчанию 3, не меньше предыдущего), `ROBOT_ACTIVE_RUNS` (1). В журнале при завершении перека итоговая строка: принято заданий, с ошибками, пакетов, минут, заданий/мин, токены. Заготовка проб на Бейце: перек 1 — 2/3, перек 2 — 3/4, перек 3 — 4/6; при `token_limit_exceeded`, непринятых пакетах или росте очереди «взято, но не принято» вернуться на шаг; лимит очереди пакетов OpenAI смотреть в Limits → Batch queue limit.
- Миграция `drizzle/0015_robot_queue.sql` (`robot_settings`) на боевой D1 НЕ применена; до неё пауза очереди недоступна (чтение молча даёт «нет паузы»). Порядок выкладки: тесты, tsc → копия D1 → миграция 0015 → `build:cloudflare` → `npx wrangler deploy`. Тесты 324.

- ВЫЛОЖЕНО 29.11.2026: версия Worker `053ed833-157a-498d-8c7a-8bdb53490a85`. Порядок: тесты 324, tsc, копия боевой D1 (`~/Documents/daf-ru-backups/daf-ru-before-queue-20261129-0033.sql`, 57 МБ, вне репозитория) → миграция 0015 на боевую D1 → `build:cloudflare` → `npx wrangler deploy --config dist/server/wrangler.json`. Секреты пределов не заданы: действуют значения по умолчанию (2 / 3 / 1). Идущих и ждущих запусков на момент выкладки не было.

- ВЫЛОЖЕНО 29.11.2026: версия Worker `73e798aa-0021-49fc-9ec7-8c7a961cf730` (коммит `fb9a398`): в строке перека «N / M» (статьи) и «идёт a/b зад.» (задания) показываются вместе. Миграций нет. Идущих и ждущих запусков на момент выкладки не было.

- ВЫЛОЖЕНО 29.11.2026: версия Worker `b414eeaf-ca9e-41a3-8ee9-f693abbbc0be` (коммиты `a576e0d`, `777d31a`). Cron-проход повторяется внутри минуты (`runBurst`, по умолчанию 5 проходов по 10 с, пока есть работа; на проход не больше 20 заданий; секреты `ROBOT_BURST_PASSES` 1–6 и `ROBOT_BURST_SECONDS` 5–30, `ROBOT_BURST_PASSES=1` возвращает один проход в минуту). Проверено в бою через `wrangler tail`: cron 12:19:32 шёл 47,8 с, CPU 106 мс, ошибок нет, при закрытом экране `/robot`. Размер задания на `/robot` запоминается в браузере (по умолчанию 5 статей и 9000 букв). Миграций нет. Выложено при идущем запуске (Авода Зара 2) и очереди из шести переков: запуски не прерывались. Если проходы вызовут проблемы: `ROBOT_BURST_PASSES=1` или `npx wrangler rollback`.

- 29.11.2026 (НЕ выложено): очередь встала в 12:27 — пакет №301 запуска 49 остался в статусе `submitting` с 11:58:29 (вызов прервался между резервом пакета и отправкой, гонка двух одновременных проходов: Cron и экран /robot), занимал один из двух слотов запуска (скорость перека была вдвое ниже) и не давал запуску завершиться, а очереди двинуться. Починено вручную в боевой D1 (пакет 301 без заданий и без номера у провайдера → `failed`), перек 49 завершился, очередь пошла. В коде: `runTick` снимает пакет в `submitting` дольше 3 минут (`STUCK_SUBMIT_MS`), задания возвращаются в очередь запуска, в журнале «Пакет завис на отправке…»; итоговая строка перека считает минуты до последнего принятого пакета. Тест добавлен, тесты 327. Код закоммичен, не выложен.

- ВЫЛОЖЕНО 29.11.2026: версия Worker `a9cbb1d0-dfce-4284-ab3b-ec9235cb5185` (коммит `805665f`): снятие пакета, зависшего на отправке дольше 3 минут. Миграций нет; выложено при идущем запуске (Авода Зара, перек 3), без прерывания.

## Указка для отзывов (02.12.2026, ВЫЛОЖЕНО)
- Работа идёт в отдельном каталоге `work/daf-ru-rights` (ветка `rights` от `test-vocalized`), основная папка с чужими правками не тронута. `node_modules` — символическая ссылка на `daf-ru-release/node_modules`.
- Кнопка-указка (значок «палец») в верхней полосе, только для вошедших (любая роль, особых прав нет). Режим: нажатия (`click`, `dblclick`, `contextmenu`, `auxclick`) не доходят до остального интерфейса, прокрутка и масштаб работают; Esc, повторное нажатие кнопки или отправка выключают режим. Выделенный текст идёт цитатой, иначе отмечается элемент или точка. На PDF зону называет лист (`app/feedbackProbe.ts`, регистрируется в `PdfDafViewer`): Гемара, Раши, Тосафот, другое; точка хранится долями листа.
- Код: `app/FeedbackPointer.tsx`, `app/feedbackAnchor.ts`, `app/feedbackProbe.ts`, `app/feedbackModel.ts` (разбор и письма), `db/feedbackStore.ts` (сохранение, лимит 5 в сутки, очередь писем), `app/api/feedback/route.ts`, миграция `drizzle/0016_feedback.sql` (на боевую D1 НЕ применена), доставка подключена в `worker/index.ts`. Письма: админу (`info@daf-ru.com`) и автору (с фразой «Спасибо за Ваш отзыв и помощь в развитии проекта!»).
- Проверено: тесты 337, tsc; локальный стенд `scripts/dev-checks/start.sh` (локальная D1, вход под dev@test.local), компьютер и телефон-эмуляция: кнопка, перехват нажатия на «Отклонить», отправка, строки в `feedback` (оригинал, Раши, элемент интерфейса). Письма локально не уходят (нет ключей Mailjet). НЕ проверено: настоящий телефон (выделение пальцем, щипок), реальная доставка Mailjet, боевая база.
- Список отзывов для админа: `/admin/feedback` (ссылка «Отзывы» на `/admin`): вкладки Новые / Готово / Отклонены / Все со счётчиками, место ссылкой на реплику, цитата, текст, кнопки Готово / Отклонить / Вернуть, состояние писем. `GET` и `PATCH /api/feedback` — только админ (гость 401, читатель 403). Проверено на стенде в браузере и тестами (338); читателем в браузере не входил.
- ВЫЛОЖЕНО 02.12.2026: версия Worker `394a5f19-b22f-4a18-bf78-ed12547efa79`. Собрано из ветки `rights-deploy` (= то, что уже было на проде, коммит `51aee70`, плюс коммит указки); шесть более новых коммитов «Как мне…?» (`9e05fa8`…`0526266`) на прод НЕ попали. Порядок: тесты 338, tsc, копия боевой D1 (`~/Documents/daf-ru-backups/daf-ru-before-feedback-20261202-1450.sql`, вне репозитория), миграция 0016 на боевую D1, `build:cloudflare`, `npx wrangler deploy --config dist/server/wrangler.json`. Проверено: `/`, `/api/lexicon`, статья, ссылка `/admin/feedback` ведёт на вход, гость получает 401 на `/api/feedback`, боевой `HomeClient-DaR19Prg.js` совпадает со сборкой и содержит указку. Письма Mailjet на живом сайте и вход админом не проверялись.

## Статусы пользователей, снимки в отзывах (02.12.2026, ВЫЛОЖЕНО)

- Версия Worker `fbbfc341-2b80-4d1a-9474-3fb7e190134b`; боевой адрес `https://daf-ru.com` (`workers.dev` отключён). Предыдущая версия `394a5f19-b22f-4a18-bf78-ed12547efa79`.
- Статусы по нарастанию: гость < зарегистрированный (`reader`, автоматически) < комментатор (`commenter`, даёт админ) < редактор (`editor`) < админ (секрет `DAFRU_ADMIN_EMAIL`). Порядок и подписи — `app/roleModel.ts`; указка и `POST /api/feedback` — с комментатора; в `/admin` у пользователя выбор статуса; письмо комментатору (`user_mail_jobs.kind='commenter'`) уходит при повышении.
- Миграции на боевой D1: `0017_feedback_shot` (поле `shot`), `0018_commenter_role` (все `reader` → `commenter`; после неё: 1 админ, 5 редакторов, 2 комментатора). Копия до миграций: `~/Documents/daf-ru-backups/daf-ru-before-roles-20261202-1653.sql`.
- Отзывы: снимок места (html2canvas 1.4.1 для интерфейса, вырезка из canvas для PDF) уходит вложением админу и виден в `/admin/feedback`; описание элемента (роль, блок, путь, положение).
- Не проверено вживую: Mailjet с вложением и письмо комментатору, телефон, вход отдельным пользователем.
- Собрано из ветки `rights-deploy` (коммит `63e21e2`); «Как мне…?» на проде нет.
- Откат: `npx wrangler rollback --config dist/server/wrangler.json`; роли вернуть из копии (reader были все, кроме 5 редакторов и админа, у остальных 2 — см. копию).

## Подпись «Объяснение / DAF-RU» (03.12.2026, ВЫЛОЖЕНО)

- Версия Worker `a1cd947a-8bbc-4784-b189-64c7da250114`; предыдущая `fbbfc341-2b80-4d1a-9474-3fb7e190134b`.
- Собрано из `rights-deploy`: cherry-pick `3573081` из `test-vocalized` (коммит `61007ee`), только `app/HomeClient.tsx` и `app/globals.css`. «Как мне…?» и ветка `prod-merge` на прод не попали.
- Тесты 343, tsc чисто. Миграций нет. Копия боевой D1 до выкладки: `~/Documents/daf-ru-backups/daf-ru-before-signature-20261203-0226.sql` (вне репозитория).
- Проверено: `/` и `/api/lexicon` 200, `/admin/feedback` без входа 307, гостевой `POST /api/feedback` 401, боевой `HomeClient-DXleaAiF.js` побайтно равен сборке. Вид подписи на компьютере и телефоне глазами не смотрели.
- Откат: `npx wrangler rollback --config dist/server/wrangler.json`.

## Сведение веток, линия прода (03.12.2026, ВЫЛОЖЕНО)

- Версия Worker `bb96e724-db4f-482a-b455-5d91f33f466e` (`--message "prod-merge 3013fbb"`), боевой адрес `https://daf-ru.com`. Предыдущая: `a1cd947a`.
- Линия прода — `test-vocalized`. Ветка `prod-merge` (3013fbb) = `test-vocalized@896abb8` + `rights-deploy@03038be`: статусы (reader < commenter < editor < admin), указка, снимки, подпись «Объяснение», «Как мне…?» (за `?howto`), Рашбам (Бава Батра 29а–176б, Псахим 99б–121б).
- Причина: 02.12 выкладки из разных веток затирали друг друга (fbbfc341 → c855907d → a1cd947a). Правило: перед выкладкой сверять `wrangler deployments list` с последней записью здесь, выкладывать только из линии прода, в `--message` писать хеш коммита; миграции данных — после выкладки кода, который их понимает.
- Конфликты слияния: `app/HomeClient.tsx` (взята строка test-vocalized), `app/globals.css` (оба блока). Новых миграций нет (0017, 0018 уже на проде).
- Роли на момент выкладки: 1 админ, 2 редактора, 5 комментаторов (статусы назначал админ в `/admin` 03.12 00:33 UTC; письма комментатору и редактору отправлены).
- Проверено: `npm test` 344/344, `tsc`, стенд (админка, указка, лист Бава Батра 29а), живой сайт: `/`, `/api/lexicon`, `/api/articles`, клиентская сборка совпадает с `dist`.
- Не проверено вживую: текст «Рашбам» на странице, вход под каждым статусом, телефон.
- Откат: `npx wrangler rollback --config dist/server/wrangler.json` (из `daf-ru-merge`).

- 03.12.2026: ПРИМЕНЕНА замена церковных имён и названий книг в боевой D1: 5479 статей, 8487 замен (Второзаконие→Дварим, Исход→Шмот, Левит→Ваикра, Числа→Бемидбар, Бытие→Берешит, Притчи→Мишлей, Моисей→Моше, Исайя/Исаия→Йешаягу, Иеремия→Йермиягу и др.; склоняемые имена — с падежом: Иосифа→Йосефа, Самуила→Шмуэля, Даниила→Даниэля, Сиона→Циона). Только строки «высокая» из согласованного списка; `updated_at` НЕ менялся (проверки остаются актуальными). Копия до замены: `~/Documents/daf-ru-backups/daf-ru-before-names-20261203-0016.sql`. Скрипты и списки — в папке заметок сессии (church-names-apply.py, church-names-changes-*.csv). Не заменено: Мессия/Машиах (вручную, 220 мест), «Моисеева», «проверить»-слова (313), две части с «Исход из Египта». Правила написания (namingRules.ts) — в задании Робота и проверяющего (в коде; на проде задание Робота ещё старое, пока не выложено).

- 03.12.2026 (вторая замена, применена в боевой D1): 1177 замен в 778 статьях. Синедрион→Сангедрин (с падежами), гафтара/хафтара→афтара, «I/II Царей N»→«Мелахим 1/2, N», синодальные «1–4 Царств»→«Шмуэль 1/2» и «Мелахим 1/2», «I/II Шмуэля N» (результат первой замены)→«Шмуэль 1/2, N», «Судей N»→«Шофтим N». Вставки «в русской Библии — … Царств» удалены. Копия до замены: `~/Documents/daf-ru-backups/daf-ru-before-names2-20261203-0027.sql`. Скрипт: church-step2.py в папке заметок. Не заменено: Паралипоменон (номер книги в тексте неизвестен, 38 мест, вручную), «книга Царей» без номера (~42 статьи), Машиах (220 мест). `updated_at` не менялся.

- 03.12.2026 (третья замена, применена в боевой D1): Сангедрин→Санхедрин (с падежами), Мелахим→Млахим: 817 замен в 476 статьях. Копия до: `~/Documents/daf-ru-backups/daf-ru-before-names3-20261203-0032.sql`. Таблица `namingRules.ts` дополнена (Санхедрин, афтара, Диврей а-ямим, Млахим, Шмуэль 1/2, Шофтим). Форматы книг: «Млахим 1, 8:59», «Шмуэль 2, 12:4». Задание Роботу с этими правилами — в коде, не выложено.

- 03.12.2026 (четвёртая замена, применена в боевой D1): Соломон (все падежи)→Шломо, туммим→тумим, Зехария→Зхария, Ханна→Хана (с падежами), Шеол→Шэоль (с падежами): 621 замена в 266 статьях. Копия до: `~/Documents/daf-ru-backups/daf-ru-before-names4-*.sql`. Не заменено вручную: «Соломонова» (прилагательное, 1 место). Таблица `namingRules.ts` обновлена; задание Роботу с правилами — в коде, не выложено.

- 03.12.2026 (пятая замена, применена в боевой D1): Зехарья (все падежи)→Зхарья: 87 замен в 50 статьях. Копия до: `~/Documents/daf-ru-backups/daf-ru-before-names5-*.sql`.

- 03.12.2026: редакционный стандарт DAF-RU (`app/editorialStandard.ts`, версия 1.0 от ChatGPT + раздел 26 «Уточнения редактора», главнее таблиц) уходит ПОСТОЯННЫМ системным сообщением (`provider.submit(requests, system)`) в Роботе-Переводе и в Роботе-Проверке (OpenAI: role system; Anthropic: поле system). Одинаков во всех запросах, поэтому подходит для кэширования промптов (порог 1024 токенов превышен; эффект смотреть по `cached_tokens` в ответах пакета). НЕ выложено. Расхождения вставленного текста с уже принятым решены в пользу редактора: Йермиягу (не Ирмиягу), Шмуэль 1, 9:17 (не «Шмуэль I»), Зхария. Открытые вопросы: Б-г/Г-сподь/Ашем (раздел 4) против «Бог/Господь» в 63 тыс. готовых статей; Йеошуа (книга) и Йегошуа бен Нун (имя).

- 03.12.2026: решение редактора — «Йеошуа» для всех (книга, Иисус Навин, мудрецы): «Иисус Навин»→«Йеошуа бен Нун». В боевой D1 заменено «Йегошуа»→«Йеошуа» (38 статей, 51 замена; копия до: `~/Documents/daf-ru-backups/daf-ru-before-names7-*.sql`). Решение редактора: Бог→Б-г, Господь→Г-сподь, Всевышний→Вс-вышний (со склонениями; чужие боги строчными не меняются) — стандарт содержит это, но замена в боевой D1 (9129 замен, 4095 статей) ещё НЕ применена, ждёт явного разрешения. Список по «священник/первосвященник» (4967 мест): priest-places-2026-12-03.csv.

- 03.12.2026 (шестая замена, применена в боевой D1): Господь→Г-сподь, Бог→Б-г, Боже→Б-же, Всевышний→Вс-вышний (все падежи, только с заглавной буквы; чужие боги строчными «бог/боги» не менялись): 9129 замен в 4095 статьях. Копия до: `~/Documents/daf-ru-backups/daf-ru-before-names6-20261203-0110.sql`. Не заменено: «господа» строчными (4), «Божественный» и др. производные. Не сделано: священник/первосвященник→коэн/коэн гадоль (ждёт решения; список priest-places-2026-12-03.csv, 38 мест «чужой культ?»).

- 03.12.2026 (девятая замена, применена в боевой D1): остатки падежных форм имён (Исаии/Исайи→Йешаягу, Иеремии→Йермиягу, Захарии→Зхарии, Осии→Ошеи, Иезекииля→Йехезкеля, Бытия→Берешит, Софонии→Цфании и др.) + Навуходоносор→Невухаднецар, Самсон→Шимшон, Иерихон→Йерихо, Хроники/Паралипоменон→Диврей а-Ямим, сокращения Исх./Лев./Чис./Быт./Втор./Ис./Суд.→Шмот/Ваикра/Бемидбар/Берешит/Дварим/Йешаягу/Шофтим (только перед номером): 1993 замены в 1221 статье по ВСЕЙ базе (не только по одному трактату). Копия до: `~/Documents/daf-ru-backups/daf-ru-before-names9-20261203-0303.sql`. Решения: Иов оставляем, Ошея и Цфания остаются; Скиния→Мишкан вручную (список skiniya-places-2026-12-03.csv, 797 мест); «Цар.» и «Пс.» (синодальная нумерация) вручную. Урок: поиск форм по падежам — искать основу слова, а не только именительный падеж.

- 03.12.2026 (десятая замена, применена в боевой D1): «Тосафот»→«Тосфот» (20 512 мест, 14 431 статья; «Тосафаа» и «Тосафта» не тронуты). Копия до замены: ~/Documents/daf-ru-backups/daf-ru-before-names10-2026-12-03-0339.sql. updated_at не менялся.
