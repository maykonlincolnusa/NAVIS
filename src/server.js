import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { vesselModel } from "./config/vessel.js";
import { NavisPlatform } from "./platform/navisPlatform.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, "../public");
const platform = new NavisPlatform(vesselModel);
const port = Number(process.env.PORT || 3030);
const clients = new Set();

platform.on("update", (snapshot) => {
  const payload = `event: state\ndata: ${JSON.stringify(snapshot)}\n\n`;
  for (const response of clients) response.write(payload);
});
platform.startSimulation();

const mimeTypes = {
  ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

function json(response, status, body) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  response.end(JSON.stringify(body));
}

async function body(request) {
  let raw = "";
  for await (const chunk of request) {
    raw += chunk;
    if (raw.length > 20_000) throw new Error("Corpo da requisição excede 20 KB.");
  }
  return raw ? JSON.parse(raw) : {};
}

async function api(request, response, url) {
  if (request.method === "GET" && url.pathname === "/api/state") return json(response, 200, platform.snapshot());
  if (request.method === "GET" && url.pathname === "/api/assets") return json(response, 200, { vessel: vesselModel.vessel, assets: platform.registry.list() });
  if (request.method === "GET" && url.pathname === "/api/health") return json(response, 200, platform.snapshot().health);
  if (request.method === "GET" && url.pathname === "/api/alarms") return json(response, 200, platform.snapshot().alarms);
  if (request.method === "GET" && url.pathname === "/api/operational") return json(response, 200, platform.snapshot().operational);
  if (request.method === "GET" && url.pathname === "/api/events") return json(response, 200, { events: platform.events.list(Number(url.searchParams.get("limit") || 100)) });
  if (request.method === "GET" && url.pathname === "/api/stream") {
    response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
    response.write(`event: state\ndata: ${JSON.stringify(platform.snapshot())}\n\n`);
    clients.add(response);
    request.on("close", () => clients.delete(response));
    return;
  }
  if (request.method === "POST" && url.pathname === "/api/simulator/scenario") {
    const input = await body(request);
    return json(response, 200, platform.setScenario(input.scenario));
  }
  if (request.method === "POST" && url.pathname === "/api/simulator/mode") {
    const input = await body(request);
    return json(response, 200, platform.setMode(input.mode));
  }
  const alarm = url.pathname.match(/^\/api\/alarms\/([^/]+)\/ack$/);
  if (request.method === "POST" && alarm) {
    const input = await body(request);
    const acknowledged = platform.acknowledgeAlarm(decodeURIComponent(alarm[1]), input.by || "operator");
    return acknowledged ? json(response, 200, acknowledged) : json(response, 404, { error: "Alarme não encontrado ou já normalizado." });
  }
  return json(response, 404, { error: "Rota de API não encontrada." });
}

async function staticFile(response, pathname) {
  const requested = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const target = path.resolve(publicDir, requested);
  if (!target.startsWith(`${publicDir}${path.sep}`) && target !== path.join(publicDir, "index.html")) return json(response, 403, { error: "Acesso negado." });
  try {
    const content = await readFile(target);
    response.writeHead(200, { "content-type": mimeTypes[path.extname(target)] || "application/octet-stream" });
    response.end(content);
  } catch {
    json(response, 404, { error: "Arquivo não encontrado." });
  }
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  try {
    if (url.pathname.startsWith("/api/")) await api(request, response, url);
    else if (request.method === "GET") await staticFile(response, url.pathname);
    else json(response, 405, { error: "Método não permitido." });
  } catch (error) {
    json(response, 400, { error: error.message || "Requisição inválida." });
  }
});

server.listen(port, () => console.log(`NAVIS Edge em http://localhost:${port}`));

function shutdown() {
  platform.stopSimulation();
  for (const client of clients) client.end();
  server.close();
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
