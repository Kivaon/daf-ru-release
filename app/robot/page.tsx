import { redirect } from "next/navigation";
import { getChatGPTUser } from "../chatgpt-auth";
import { registerAndGetRole } from "../roles";
import { TRACTATES } from "../talmudCatalog";
import { pagesFor } from "../translationMapModel";
import { env } from "cloudflare:workers";
import RobotClient from "./RobotClient";

export const dynamic = "force-dynamic";
export default async function RobotPage() {
  const user = await getChatGPTUser();
  if (!user) redirect("/signin-with-chatgpt?return_to=%2Frobot");
  if ((await registerAndGetRole(user)) !== "admin") redirect("/");
  // Открываемся там, где Робот работал последним (журнал → запуски), а не на фиксированном трактате.
  let last: { tractate: string; perek: number | null } | null = null;
  try {
    last = await env.DB.prepare("SELECT tractate, perek FROM robot_log WHERE tractate IS NOT NULL ORDER BY id DESC LIMIT 1").first<{ tractate: string; perek: number | null }>()
      ?? await env.DB.prepare("SELECT tractate, perek FROM robot_runs ORDER BY id DESC LIMIT 1").first<{ tractate: string; perek: number | null }>();
  } catch { /* без истории откроем трактат по умолчанию */ }
  const known = last && TRACTATES.some((t) => t.sefaria === last!.tractate) ? last : null;
  return <RobotClient catalog={TRACTATES.map((t) => ({ name: t.sefaria, label: t.ru, pages: pagesFor(t) }))} initialTractate={known?.tractate} initialPerek={known?.perek ?? undefined} />;
}
