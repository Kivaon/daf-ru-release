import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getChatGPTUser } from "../chatgpt-auth";
import { registerAndGetRole } from "../roles";
import LexiconWorkbench from "../LexiconWorkbench";

export const dynamic = "force-dynamic";
export default async function SlovarPage() {
  // на локальной разработке страница открывается без входа (как чтение черновиков в /api/lexicon); правки всё равно требуют админа
  const host = ((await headers()).get("host") ?? "").split(":")[0];
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(host)) {
    const user = await getChatGPTUser();
    if (!user) redirect("/signin-with-chatgpt?return_to=%2Fslovar");
    if ((await registerAndGetRole(user)) !== "admin") redirect("/");
  }
  return <LexiconWorkbench />;
}
