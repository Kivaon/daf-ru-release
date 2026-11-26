-- Тестовые данные для локальной проверки режима «проверка качества»: админ dev@test.local и 12 статей Брахот 2a (без токенов и без затрат).
INSERT OR IGNORE INTO users (user_id,email,name,role,created_at,updated_at) VALUES ('u1','dev@test.local','Dev','admin','2026-11-26','2026-11-26');
UPDATE users SET role='admin' WHERE user_id='u1';
DELETE FROM article_checks WHERE tractate='Berakhot';
DELETE FROM articles WHERE tractate='Berakhot' AND provider='РОБОТ' AND ref LIKE '2a:%';
INSERT INTO articles (tractate,ref,title,translation,explanation,rashi_json,tosafot_json,provider,author_user_id,created_at,updated_at,status) VALUES
('Berakhot','2a:1','Глухой и платёж','Глухой от рождения платит иначе, чем здоровый.','Объяснение первой статьи.','[]','[]','РОБОТ','robot','2026-11-25','2026-11-25','draft'),
('Berakhot','2a:2','Вторая','Перевод второй статьи.','Объяснение второй статьи.','[]','[]','РОБОТ','robot','2026-11-25','2026-11-25','published'),
('Berakhot','2a:3','Третья','Перевод третьей статьи.','Объяснение третьей статьи.','[]','[]','РОБОТ','robot','2026-11-25','2026-11-25','draft'),
('Berakhot','2a:4','Четвёртая','Перевод четвёртой статьи.','Объяснение четвёртой статьи.','[]','[]','РОБОТ','robot','2026-11-25','2026-11-25','published'),
('Berakhot','2a:5','Пятая','Перевод пятой статьи.','Объяснение пятой статьи.','[]','[]','РОБОТ','robot','2026-11-25','2026-11-25','draft'),
('Berakhot','2a:6','Шестая','Перевод шестой статьи.','Объяснение шестой статьи.','[]','[]','РОБОТ','robot','2026-11-25','2026-11-25','published'),
('Berakhot','2a:7','Седьмая','Перевод седьмой статьи.','Объяснение седьмой статьи.','[]','[]','РОБОТ','robot','2026-11-25','2026-11-25','draft'),
('Berakhot','2a:8','Восьмая','Перевод восьмой статьи.','Объяснение восьмой статьи.','[]','[]','РОБОТ','robot','2026-11-25','2026-11-25','published'),
('Berakhot','2a:9','Девятая','Перевод девятой статьи.','Объяснение девятой статьи.','[]','[]','РОБОТ','robot','2026-11-25','2026-11-25','draft'),
('Berakhot','2a:10','Десятая','Перевод десятой статьи.','Объяснение десятой статьи.','[]','[]','РОБОТ','robot','2026-11-25','2026-11-25','published'),
('Berakhot','2a:11','Одиннадцатая','Перевод одиннадцатой статьи.','Объяснение одиннадцатой статьи.','[]','[]','РОБОТ','robot','2026-11-25','2026-11-25','draft'),
('Berakhot','2a:12','Двенадцатая','Перевод двенадцатой статьи.','Объяснение двенадцатой статьи.','[]','[]','РОБОТ','robot','2026-11-25','2026-11-25','published');
-- три статьи уже проверены (критическое, чисто, мелкое), остальные девять можно отправить на проверку самому
INSERT INTO article_checks (tractate,ref,first_ref,status,severity,issues_json,article_updated_at,model,created_at,updated_at) VALUES
('Berakhot','2a:1','2a:1','done','critical','[{"id":1,"field":"translation","ref":"2a:1","quoteOriginal":"חרש בידי שמים","quoteTranslation":"Глухой от рождения","problem":"Не «от рождения», а по воле Небес: важна причина глухоты, а не срок.","suggestion":"Глухой по воле Небес","severity":"critical","state":"open"},{"id":2,"field":"explanation","ref":"","quoteOriginal":"","quoteTranslation":"Объяснение первой статьи.","problem":"Не названа трудность (Бава Кама).","suggestion":"","severity":"minor","state":"open"}]','2026-11-25','тестовые данные','2026-11-26','2026-11-26'),
('Berakhot','2a:2','2a:2','done','none','[]','2026-11-25','тестовые данные','2026-11-26','2026-11-26'),
('Berakhot','2a:3','2a:3','done','minor','[{"id":1,"field":"explanation","ref":"","quoteOriginal":"","quoteTranslation":"","problem":"Мелкая неточность: объяснение можно дополнить.","suggestion":"","severity":"minor","state":"open"}]','2026-11-25','тестовые данные','2026-11-26','2026-11-26');
