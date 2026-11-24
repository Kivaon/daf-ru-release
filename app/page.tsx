import HomeClient from "./HomeClient";
import { chatGPTSignInPath, chatGPTSignOutPath, getChatGPTUser } from "./chatgpt-auth";
import { registerAndGetRole } from "./roles";
import { editorLocation } from "./translationMapModel";
import { tractateBySefaria } from "./talmudCatalog";
import type { Metadata } from "next";

const DESCRIPTION = "Учимся читать оригинальный лист: Гемара, русский перевод и Раши.";

// Заголовок ссылки в мессенджерах называет тот лист, который указан в адресе.
export async function generateMetadata({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const query = (await searchParams) ?? {};
  const flat = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (typeof value === "string") flat.set(key, value);
  const place = editorLocation(flat.toString());
  if (!place) return {};
  const title = `Daf-Ru — ${tractateBySefaria(place.tractate).ru} ${place.daf}${place.side === "a" ? "а" : "б"}`;
  return { title, description: DESCRIPTION, openGraph: { title, description: DESCRIPTION, images: ["/og.png"] }, twitter: { card: "summary_large_image", title, description: DESCRIPTION, images: ["/og.png"] } };
}

export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await getChatGPTUser();
  const role=await registerAndGetRole(user);
  return <HomeClient user={user?{name:user.displayName,email:user.email,role}:null} signInHref={chatGPTSignInPath("/")} signOutHref={chatGPTSignOutPath("/")} />;
}
