// Локальный вход без Cloudflare Access: пробрасывает запросы на dev-сервер (порт 4597) от имени администратора dev@test.local. Только для проверки на своём компьютере.
// WebSocket (горячая перезагрузка Vite) тоже пробрасывается: без этого страница в цикле пытается переподключиться и грузит процессор.
import http from "node:http";
import net from "node:net";
const identity = { "oai-authenticated-user-id": "u1", "oai-authenticated-user-email": "dev@test.local" };
const server = http.createServer((req, res) => {
  const upstream = http.request({ host: "localhost", port: 4597, path: req.url, method: req.method, headers: { ...req.headers, host: "localhost:4597", ...identity } }, (r) => { res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res); });
  req.pipe(upstream); upstream.on("error", () => { res.statusCode = 502; res.end(); });
});
server.on("upgrade", (req, socket, head) => {
  const upstream = net.connect(4597, "localhost", () => {
    upstream.write(`${req.method} ${req.url} HTTP/1.1\r\n${Object.entries({ ...req.headers, host: "localhost:4597" }).map(([k, v]) => `${k}: ${v}`).join("\r\n")}\r\n\r\n`);
    if (head?.length) upstream.write(head);
    upstream.pipe(socket); socket.pipe(upstream);
  });
  upstream.on("error", () => socket.destroy()); socket.on("error", () => upstream.destroy());
});
server.listen(4598, () => console.log("Вход под админом: http://localhost:4598/robot"));
