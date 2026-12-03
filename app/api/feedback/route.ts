import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { canComment, registerAndGetRole } from "../../roles";
import { FeedbackError, feedbackLink, feedbackPlace, parseFeedback } from "../../feedbackModel";
import { FEEDBACK_STATUSES, getFeedbackShot, listFeedback, saveFeedback, setFeedbackStatus } from "../../../db/feedbackStore";
import type { FeedbackStatus } from "../../../db/feedbackStore";

// Отзыв с указкой: пишут комментаторы, редакторы и админ. Письма админу и автору уходят из очереди в worker/index.ts.
export async function POST(request: Request) {
  try {
    const user = await getChatGPTUser();
    if (!user) throw new FeedbackError("Чтобы оставить отзыв, войдите", 401);
    if (!canComment(await registerAndGetRole(user))) throw new FeedbackError("Писать вопросы могут комментаторы. Попросите администратора открыть доступ.", 403);
    const raw = await request.text();
    if (raw.length > 300_000) throw new FeedbackError("Запрос слишком большой", 413);
    let body: unknown;
    try { body = JSON.parse(raw); } catch { throw new FeedbackError("Некорректный запрос"); }
    await saveFeedback(env.DB, { userId: user.userId, email: user.email, name: user.displayName }, parseFeedback(body));
    return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (!(error instanceof FeedbackError)) console.error("Feedback failed", error instanceof Error ? error.message.slice(0, 200) : "unknown");
    return Response.json({ error: error instanceof FeedbackError ? error.message : "Не удалось отправить отзыв. Повторите попытку." }, { status: error instanceof FeedbackError ? error.status : 503 });
  }
}

const noStore = { "cache-control": "no-store" };
async function admin() {
  const user = await getChatGPTUser();
  if (!user) throw new FeedbackError("Требуется вход", 401);
  if ((await registerAndGetRole(user)) !== "admin") throw new FeedbackError("Недостаточно прав", 403);
}
const failure = (error: unknown) => {
  if (!(error instanceof FeedbackError)) console.error("Feedback admin failed", error instanceof Error ? error.message.slice(0, 200) : "unknown");
  return Response.json({ error: error instanceof FeedbackError ? error.message : "Не удалось выполнить запрос." }, { status: error instanceof FeedbackError ? error.status : 503 });
};

// Список отзывов: только админ. ?status=new|done|rejected|all
export async function GET(request: Request) {
  try {
    await admin();
    const shotId = new URL(request.url).searchParams.get("shot");
    if (shotId) {
      const shot = await getFeedbackShot(env.DB, shotId);
      if (!shot) throw new FeedbackError("Снимка нет", 404);
      const binary = atob(shot.slice(shot.indexOf(",") + 1)), bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return new Response(bytes, { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600" } });
    }
    const wanted = new URL(request.url).searchParams.get("status") || "new";
    const status = wanted === "all" ? "all" : FEEDBACK_STATUSES.find((item) => item === wanted);
    if (!status) throw new FeedbackError("Неизвестный статус");
    const { items, counts } = await listFeedback(env.DB, status);
    const origin = new URL(request.url).origin;
    return Response.json({ counts, items: items.map((item) => {
      const link = new URL(feedbackLink(origin, item.tractate, item.ref));
      return { ...item, place: feedbackPlace(item), link: link.pathname + link.search };
    }) }, { headers: noStore });
  } catch (error) { return failure(error); }
}

export async function PATCH(request: Request) {
  try {
    await admin();
    let body: { id?: unknown; status?: unknown };
    try { body = JSON.parse(await request.text()); } catch { throw new FeedbackError("Некорректный запрос"); }
    const status = FEEDBACK_STATUSES.find((item): item is FeedbackStatus => item === body.status);
    if (typeof body.id !== "string" || !status) throw new FeedbackError("Некорректные данные");
    if (!(await setFeedbackStatus(env.DB, body.id, status))) throw new FeedbackError("Отзыв не найден", 404);
    return Response.json({ ok: true, id: body.id, status }, { headers: noStore });
  } catch (error) { return failure(error); }
}
