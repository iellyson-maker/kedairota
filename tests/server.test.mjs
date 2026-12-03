// Testes da API (server.js). Rode com: npm test
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const server = createRequire(import.meta.url)("../server.js");
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
after(() => server.close());

const OFERTA = "UberX R$ 6,05 Est. de R$1,26/km 7 min (2.3 km) Rua A 4 minutos (2.5 km) Rua B";

test("health", async () => {
  const r = await fetch(base + "/health");
  assert.equal(r.status, 200); assert.equal(await r.text(), "ok");
});

test("GET /frase com a oferta real", async () => {
  const r = await fetch(base + "/frase?t=" + encodeURIComponent(OFERTA));
  assert.equal(await r.text(), "🔴 NÃO VALE · R$ 1,26/km · R$ 12/h · vale a partir de R$ 9,40");
});

test("POST /frase e metas pela URL", async () => {
  const r = await fetch(base + "/frase?minKm=1&minHora=10", { method: "POST", body: OFERTA });
  assert.match(await r.text(), /^🟢 VALE/);
});

test("texto vazio e rota errada", async () => {
  assert.equal(await (await fetch(base + "/frase")).text(), "⚪ Não consegui ler a oferta");
  assert.equal((await fetch(base + "/outra")).status, 404);
});
