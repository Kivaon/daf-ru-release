import { FEEDBACK_PER_DAY, FeedbackError, feedbackAdminMessage, feedbackUserMessage } from "../app/feedbackModel.ts";
import type { FeedbackInput, FeedbackPart, FeedbackRow, FeedbackTarget, FeedbackContext } from "../app/feedbackModel.ts";
import { MAIL_RECIPIENT, sendMail } from "./mailJobs.ts";
import type { MailConfig } from "./mailJobs.ts";

const MAX_ATTEMPTS = 8;
type Author = { userId: string; email: string; name: string };

/** Сохраняет отзыв; не больше FEEDBACK_PER_DAY в сутки на пользователя (проверка в самом INSERT, без гонки). */
export async function saveFeedback(db: D1Database, user: Author, input: FeedbackInput, now = new Date()) {
  const id = crypto.randomUUID(), since = new Date(now.getTime() - 86400000).toISOString();
  const result = await db.prepare(
    `INSERT INTO feedback (id,user_id,email,name,tractate,ref,part,quote,target_json,context_json,text,created_at,shot)
     SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM feedback WHERE user_id = ? AND created_at > ?) < ?`,
  ).bind(id, user.userId, user.email, user.name, input.tractate, input.ref, input.part, input.quote, JSON.stringify(input.target), JSON.stringify(input.context), input.text, now.toISOString(), input.shot || null, user.userId, since, FEEDBACK_PER_DAY).run();
  if (result.meta.changes !== 1) throw new FeedbackError("Сегодня отзывов уже достаточно. Попробуйте завтра.", 429);
  return id;
}

type Job = { shot?: string | null; id: string; email: string; name: string; tractate: string; ref: string; part: FeedbackPart; quote: string; target_json: string; context_json: string; text: string; admin_mail: string; user_mail: string; attempts: number };
const parse = <T,>(json: string, fallback: T): T => { try { return JSON.parse(json) as T; } catch { return fallback; } };

/** Одна запись за проход: письмо админу и письмо автору уходят независимо, каждое с повторами и без дублей. */
export async function deliverFeedbackMail(db: D1Database, config: MailConfig, siteOrigin: string, fetcher: typeof fetch = fetch) {
  if (!config.MAILJET_API_KEY || !config.MAILJET_SECRET_KEY) return;
  const now = Date.now();
  const job = await db.prepare("SELECT * FROM feedback WHERE (admin_mail='pending' OR user_mail='pending') AND next_at<=? ORDER BY created_at LIMIT 1").bind(now).first<Job>();
  if (!job) return;
  const lease = crypto.randomUUID();
  const claim = await db.prepare("UPDATE feedback SET lease=?,next_at=? WHERE id=? AND (admin_mail='pending' OR user_mail='pending') AND next_at<=?").bind(lease, now + 60000, job.id, now).run();
  if (claim.meta.changes !== 1) return;
  const row: FeedbackRow = { hasShot: Boolean(job.shot), id: job.id, email: job.email, name: job.name, tractate: job.tractate, ref: job.ref, part: job.part, quote: job.quote, text: job.text,
    target: parse<FeedbackTarget>(job.target_json, { kind: "text", label: "", commentRef: "", x: null, y: null, page: "", role: "", container: "", path: "", vx: null, vy: null }),
    context: parse<FeedbackContext>(job.context_json, { url: "", width: null, height: null, device: "desktop", theme: "", mode: "", agent: "" }) };
  const state = { admin: job.admin_mail, user: job.user_mail };
  let failure = "";
  for (const kind of ["admin", "user"] as const) {
    if (state[kind] !== "pending") continue;
    try {
      if (kind === "user" && !job.email.includes("@")) { state.user = "failed"; failure ||= "Нет адреса почты"; continue; }
      const message = kind === "admin" ? feedbackAdminMessage(row, siteOrigin) : feedbackUserMessage(row, siteOrigin);
      const picture = kind === "admin" && job.shot ? [{ ContentType: "image/jpeg", Filename: "otzyv.jpg", Base64Content: job.shot.slice(job.shot.indexOf(",") + 1) }] : [];
      await sendMail(config, `feedback:${kind}:${job.id}`, message.subject, message.body, fetcher, kind === "admin" ? MAIL_RECIPIENT : job.email, picture);
      state[kind] = "sent";
    } catch (error) { failure = error instanceof Error ? error.message.slice(0, 400) : "Ошибка отправки"; }
  }
  const pending = state.admin === "pending" || state.user === "pending", attempts = pending ? job.attempts + 1 : job.attempts;
  if (pending && attempts >= MAX_ATTEMPTS) { for (const kind of ["admin", "user"] as const) if (state[kind] === "pending") state[kind] = "failed"; }
  const stillPending = state.admin === "pending" || state.user === "pending";
  await db.prepare("UPDATE feedback SET admin_mail=?,user_mail=?,attempts=?,error=?,lease=NULL,next_at=? WHERE id=? AND lease=?")
    .bind(state.admin, state.user, attempts, failure || null, stillPending ? now + Math.min(86400000, 60000 * 2 ** Math.min(job.attempts, 10)) : 0, job.id, lease).run();
}

export type FeedbackStatus = "new" | "done" | "rejected";
export const FEEDBACK_STATUSES: readonly FeedbackStatus[] = ["new", "done", "rejected"];
export type FeedbackListItem = {
  id: string; name: string; email: string; tractate: string; ref: string; part: FeedbackPart; quote: string; target: FeedbackTarget; context: FeedbackContext;
  text: string; status: FeedbackStatus; createdAt: string; mail: { admin: string; user: string }; hasShot: boolean;
};
type ListRow = Job & { status: FeedbackStatus; created_at: string; has_shot: number };

/** Список для админа: новые сверху; status — одно из состояний или «all». Письма и адреса видны только админу. */
export async function listFeedback(db: D1Database, status: FeedbackStatus | "all", limit = 200) {
  const where = status === "all" ? "" : "WHERE status = ?";
  const query = db.prepare(`SELECT id,email,name,tractate,ref,part,quote,target_json,context_json,text,status,admin_mail,user_mail,created_at,shot IS NOT NULL AS has_shot FROM feedback ${where} ORDER BY created_at DESC LIMIT ?`);
  const rows = (await (status === "all" ? query.bind(limit) : query.bind(status, limit)).all<ListRow>()).results;
  const counts = Object.fromEntries((await db.prepare("SELECT status, COUNT(*) AS n FROM feedback GROUP BY status").all<{ status: string; n: number }>()).results.map((row) => [row.status, row.n])) as Record<string, number>;
  const items: FeedbackListItem[] = rows.map((row) => ({
    id: row.id, name: row.name, email: row.email, tractate: row.tractate, ref: row.ref, part: row.part, quote: row.quote,
    target: parse<FeedbackTarget>(row.target_json, { kind: "text", label: "", commentRef: "", x: null, y: null, page: "", role: "", container: "", path: "", vx: null, vy: null }),
    context: parse<FeedbackContext>(row.context_json, { url: "", width: null, height: null, device: "desktop", theme: "", mode: "", agent: "" }),
    text: row.text, status: row.status, createdAt: row.created_at, mail: { admin: row.admin_mail, user: row.user_mail }, hasShot: Boolean(row.has_shot),
  }));
  return { items, counts: { new: counts.new ?? 0, done: counts.done ?? 0, rejected: counts.rejected ?? 0 } };
}

export async function setFeedbackStatus(db: D1Database, id: string, status: FeedbackStatus) {
  const result = await db.prepare("UPDATE feedback SET status = ? WHERE id = ?").bind(status, id).run();
  return result.meta.changes === 1;
}

/** Снимок одного отзыва (data-URL) — только для админа, отдельным запросом, чтобы список оставался лёгким. */
export async function getFeedbackShot(db: D1Database, id: string) {
  const row = await db.prepare("SELECT shot FROM feedback WHERE id = ?").bind(id).first<{ shot: string | null }>();
  return row?.shot ?? null;
}
