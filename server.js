// Kedai Rota API: recebe o texto da oferta e devolve a frase para a notificação do Atalho.
// Sem dependências. Rode com: node server.js
// GET  /frase?t=<texto>   (metas opcionais: &minKm=1,8&minHora=30&comb=6&kml=11&desg=0,25&minValor=&maxIda=&vel=25)
// POST /frase             (corpo = texto da oferta, metas opcionais na URL)
// GET  /health
"use strict";
const http = require("node:http");
const { frase, CONFIG } = require("./scriptable/kedai-rota.js");

const KEYS = Object.keys(CONFIG);
const MAX = 8 * 1024;

function metas(params) {
  const c = { ...CONFIG };
  for (const k of KEYS) if (params.has(k)) c[k] = String(params.get(k)).slice(0, 12);
  return c;
}

function send(res, code, body) {
  res.writeHead(code, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url, "http://x"); } catch { return send(res, 400, "URL inválida"); }
  if (url.pathname === "/health") return send(res, 200, "ok");
  if (url.pathname !== "/frase") return send(res, 404, "Use /frase?t=<texto da oferta>");

  if (req.method === "GET") return send(res, 200, frase(String(url.searchParams.get("t") || "").slice(0, MAX), metas(url.searchParams)));
  if (req.method !== "POST") return send(res, 405, "Use GET ou POST");

  let body = "", big = false;
  req.setEncoding("utf8");
  req.on("data", (c) => { if (big) return; body += c; if (body.length > MAX) { big = true; send(res, 413, "Texto grande demais"); req.destroy(); } });
  req.on("end", () => { if (!big) send(res, 200, frase(body, metas(url.searchParams))); });
});

// O texto da oferta tem endereços: não registramos nada dele nos logs.
if (require.main === module) {
  const port = Number(process.env.PORT) || 10000;
  server.listen(port, () => console.log(`Kedai Rota API na porta ${port}`));
}
module.exports = server;
