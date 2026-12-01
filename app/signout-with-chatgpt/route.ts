// Вне Sites выход выполняет Cloudflare Access; после выхода возвращаем читателя на сайт, а не на страницу daf-ru.cloudflareaccess.com.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const back = url.searchParams.get("return_to") ?? "/";
  const path = back.startsWith("/") && !back.startsWith("//") ? back : "/";
  const logout = new URL("/cdn-cgi/access/logout", url.origin);
  logout.searchParams.set("returnTo", new URL(path, url.origin).toString());
  return Response.redirect(logout.toString(), 302);
}
