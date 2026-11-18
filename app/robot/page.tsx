import { redirect } from "next/navigation";
import { getChatGPTUser } from "../chatgpt-auth";
import { registerAndGetRole } from "../roles";
import { TRACTATES } from "../talmudCatalog";
import { pagesFor } from "../translationMapModel";
import RobotClient from "./RobotClient";

export const dynamic = "force-dynamic";
export default async function RobotPage() {
  const user = await getChatGPTUser();
  if (!user) redirect("/signin-with-chatgpt?return_to=%2Frobot");
  if ((await registerAndGetRole(user)) !== "admin") redirect("/");
  return <RobotClient catalog={TRACTATES.map((t) => ({ name: t.sefaria, label: t.ru, pages: pagesFor(t) }))} />;
}
