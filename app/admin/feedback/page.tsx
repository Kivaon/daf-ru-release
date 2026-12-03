import { redirect } from "next/navigation";
import { getChatGPTUser } from "../../chatgpt-auth";
import { registerAndGetRole } from "../../roles";
import FeedbackClient from "./FeedbackClient";

export const dynamic = "force-dynamic";
export default async function FeedbackPage() {
  const user = await getChatGPTUser();
  if (!user) redirect("/signin-with-chatgpt?return_to=%2Fadmin%2Ffeedback");
  if ((await registerAndGetRole(user)) !== "admin") redirect("/");
  return <FeedbackClient />;
}
