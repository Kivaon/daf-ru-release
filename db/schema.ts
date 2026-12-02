import { integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const articles = sqliteTable("articles", {
  id: integer("id").primaryKey({ autoIncrement:true }),
  tractate: text("tractate").notNull(), ref: text("ref").notNull(),
  title: text("title").notNull(), translation: text("translation").notNull(), explanation: text("explanation").notNull(),
  unitRef: text("unit_ref"), partsJson: text("parts_json").notNull().default("[]"),
  rashiJson: text("rashi_json").notNull().default("[]"), tosafotJson: text("tosafot_json").notNull().default("[]"),
  provider: text("provider").notNull(), authorUserId: text("author_user_id").notNull(),
  // published — видна всем; draft — черновик робота, виден только админу
  status: text("status", { enum:["published","draft"] }).notNull().default("published"),
  createdAt: text("created_at").notNull(), updatedAt: text("updated_at").notNull(),
}, (table) => [uniqueIndex("articles_tractate_ref_unique").on(table.tractate, table.ref)]);

// Словарь: слова (word), сокращения (abbr) и статьи-термины (term). Тело статьи — JSON в том же виде, что в файлах public/lexicon.
export const lexiconEntries = sqliteTable("lexicon_entries", {
  kind: text("kind", { enum:["word","abbr","term"] }).notNull(), id: text("id").notNull(),
  payloadJson: text("payload_json").notNull(),
  status: text("status", { enum:["published","draft"] }).notNull().default("draft"),
  provider: text("provider").notNull().default("РОБОТ"), authorUserId: text("author_user_id").notNull().default("robot"),
  source: text("source").notNull().default(""),
  createdAt: text("created_at").notNull(), updatedAt: text("updated_at").notNull(),
}, (table) => [primaryKey({ columns:[table.kind, table.id] })]);

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement:true }),
  userId: text("user_id").notNull(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  role: text("role", { enum:["reader","commenter","editor","admin"] }).notNull().default("reader"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [uniqueIndex("users_user_id_unique").on(table.userId)]);

// Private editorial queues; never returned from the public articles API.
export const batches = sqliteTable('editor_batches', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  tractate: text('tractate').notNull(),
  page: text('page').notNull(),
  stateJson: text('state_json').notNull(),
  revision: integer('revision').notNull().default(0),
  writeToken: text('write_token').notNull().default(''),
  updatedAt: text('updated_at').notNull(),
}, table=>[uniqueIndex('editor_batches_owner_page').on(table.userId,table.tractate,table.page)]);

// Source-only completeness requirements. No editor or translation content.
export const mapSources = sqliteTable('translation_map_sources', {
  tractate: text('tractate').notNull(),
  page: text('page').notNull(),
  requirementsJson: text('requirements_json').notNull(),
  fetchedAt: text('fetched_at').notNull(),
}, table=>[uniqueIndex('translation_map_sources_page').on(table.tractate,table.page)]);

// Durable first-completion notifications, including the state before the first save.
export const mailJobs = sqliteTable('mail_jobs', {
 id:text('id').primaryKey(), tractate:text('tractate').notNull(), refsJson:text('refs_json').notNull(),
 beforeJson:text('before_json').notNull(), status:text('status').notNull().default('pending'),
 nextAt:integer('next_at').notNull().default(0), attempts:integer('attempts').notNull().default(0),
 lease:text('lease'), messageId:text('message_id'), error:text('error'), createdAt:text('created_at').notNull(),
});

// Welcome and role-change letters to users; one row per letter, PK makes queuing idempotent.
export const userMailJobs = sqliteTable('user_mail_jobs', {
 id:text('id').primaryKey(), userId:text('user_id').notNull(), email:text('email').notNull(), name:text('name').notNull(),
 kind:text('kind').notNull(), status:text('status').notNull().default('pending'),
 nextAt:integer('next_at').notNull().default(0), attempts:integer('attempts').notNull().default(0),
 lease:text('lease'), messageId:text('message_id'), error:text('error'), createdAt:text('created_at').notNull(),
});

// Очередь заданий Робота. Задание — порция статей одной стороны листа; статья занята, пока лежит в robot_task_units.
export const robotTasks = sqliteTable('robot_tasks', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tractate: text('tractate').notNull(), perek: integer('perek').notNull(), page: text('page').notNull(),
  refsJson: text('refs_json').notNull(), taskText: text('task_text').notNull(),
  // queued — ждёт бота; claimed — бот взял (аренда lease_until); done — все статьи сохранены; failed — исчерпаны попытки
  status: text('status', { enum: ['queued', 'claimed', 'done', 'failed'] }).notNull().default('queued'),
  attempts: integer('attempts').notNull().default(0),
  claimToken: text('claim_token'), leaseUntil: text('lease_until'), error: text('error'),
  // ref первой части статьи → refs всех её частей (заполняется при первом чтении карты из текста задания)
  partsJson: text('parts_json'),
  // запуск перека на сервере: run_id — задание принадлежит запуску (ручной работе недоступно), batch_id — отправлено провайдеру
  runId: integer('run_id'), batchId: integer('batch_id'),
  createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull(),
});
export const robotTaskUnits = sqliteTable('robot_task_units', {
  tractate: text('tractate').notNull(), firstRef: text('first_ref').notNull(), taskId: integer('task_id').notNull(),
}, (table) => [uniqueIndex('robot_task_units_ref').on(table.tractate, table.firstRef)]);

// Запуски перека на сервере (волнами), пакеты у провайдера и журнал для экрана /robot.
export const robotRuns = sqliteTable('robot_runs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tractate: text('tractate').notNull(), perek: integer('perek').notNull(),
  status: text('status', { enum: ['active', 'stopping', 'queued', 'done', 'stopped'] }).notNull().default('active'),
  provider: text('provider').notNull(), waveSize: integer('wave_size').notNull(), totalTasks: integer('total_tasks').notNull().default(0),
  createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull(), finishedAt: text('finished_at'),
});
export const robotBatches = sqliteTable('robot_batches', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  runId: integer('run_id').notNull(), provider: text('provider').notNull(), providerBatchId: text('provider_batch_id').notNull(),
  status: text('status', { enum: ['submitting', 'submitted', 'processing', 'done', 'failed'] }).notNull().default('submitted'),
  taskIdsJson: text('task_ids_json').notNull(), requestsJson: text('requests_json').notNull(),
  submittedAt: text('submitted_at').notNull(), checkedAt: text('checked_at'), completedAt: text('completed_at'),
  doneCount: integer('done_count').notNull().default(0), totalCount: integer('total_count').notNull().default(0),
  okCount: integer('ok_count').notNull().default(0), failedCount: integer('failed_count').notNull().default(0),
  inputTokens: integer('input_tokens').notNull().default(0), outputTokens: integer('output_tokens').notNull().default(0),
  error: text('error'),
});
export const robotLog = sqliteTable('robot_log', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  at: text('at').notNull(), level: text('level', { enum: ['info', 'ok', 'error'] }).notNull(),
  runId: integer('run_id'), tractate: text('tractate'), perek: integer('perek'), message: text('message').notNull(),
});
export const articleChecks = sqliteTable('article_checks', {
  tractate: text('tractate').notNull(), ref: text('ref').notNull(), firstRef: text('first_ref').notNull(),
  status: text('status', { enum: ['queued', 'processing', 'done', 'failed'] }).notNull().default('queued'),
  severity: text('severity', { enum: ['none', 'minor', 'critical'] }).notNull().default('none'),
  issuesJson: text('issues_json').notNull().default('[]'), articleUpdatedAt: text('article_updated_at').notNull(),
  batchId: integer('batch_id'), model: text('model'), error: text('error'), responseText: text('response_text'),
  inputTokens: integer('input_tokens').notNull().default(0), outputTokens: integer('output_tokens').notNull().default(0),
  createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull(),
}, (table) => [primaryKey({ columns: [table.tractate, table.ref] })]);
export const checkBatches = sqliteTable('check_batches', {
  id: integer('id').primaryKey({ autoIncrement: true }), provider: text('provider').notNull(), providerBatchId: text('provider_batch_id').notNull().default(''),
  status: text('status').notNull().default('submitting'), tractate: text('tractate').notNull(), unitsJson: text('units_json').notNull(), requestsJson: text('requests_json').notNull(),
  submittedAt: text('submitted_at').notNull(), checkedAt: text('checked_at'), completedAt: text('completed_at'),
  doneCount: integer('done_count').notNull().default(0), totalCount: integer('total_count').notNull().default(0), error: text('error'),
});
export const robotSettings = sqliteTable('robot_settings', { key: text('key').primaryKey(), value: text('value').notNull() });

// Отзывы вошедших пользователей с привязкой к месту (указка). Письма админу и автору уходят из этой же строки.
export const feedback = sqliteTable('feedback', {
  id: text('id').primaryKey(), userId: text('user_id').notNull(), email: text('email').notNull(), name: text('name').notNull(),
  tractate: text('tractate').notNull().default(''), ref: text('ref').notNull().default(''),
  part: text('part').notNull().default('other'), quote: text('quote').notNull().default(''),
  targetJson: text('target_json').notNull().default('{}'), contextJson: text('context_json').notNull().default('{}'),
  text: text('text').notNull(), status: text('status', { enum: ['new', 'done', 'rejected'] }).notNull().default('new'),
  adminMail: text('admin_mail').notNull().default('pending'), userMail: text('user_mail').notNull().default('pending'),
  nextAt: integer('next_at').notNull().default(0), attempts: integer('attempts').notNull().default(0),
  lease: text('lease'), error: text('error'), createdAt: text('created_at').notNull(),
  // снимок места (JPEG в data-URL), не больше FEEDBACK_MAX_SHOT знаков
  shot: text('shot'),
});
