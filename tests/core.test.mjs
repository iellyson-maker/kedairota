// Testes do núcleo do Kedai Rota. Rode com: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const src = html.match(/<script id="kr-core">([\s\S]*?)<\/script>/)[1];
const KR = new Function(src + "\nreturn KR;")();
const P = KR.parseOffer;
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} != ${b}`);

test("num: formatos brasileiro e americano", () => {
  near(KR.num("14,80"), 14.8, "vírgula");
  near(KR.num("14.80"), 14.8, "ponto");
  near(KR.num("1.234,56"), 1234.56, "milhar BR");
  near(KR.num("1,234.56"), 1234.56, "milhar US");
  near(KR.num("0.500"), 0.5, "0.500 não vira 500");
  near(KR.num("R$ 14,80."), 14.8, "ponto final");
  assert.ok(Number.isNaN(KR.num("")), "vazio");
});

test("Uber clássico", () => {
  const d = P("R$ 14,80  4 min (1,3 km) de distância  Viagem de 16 min (7,9 km)");
  assert.deepEqual([d.valor, d.minIda, d.kmIda, d.minC, d.kmC], [14.8, 4, 1.3, 16, 7.9]);
});

test("Uber em linhas, ponto decimal e NBSP", () => {
  const d = P("UberX\nR$ 18,25\n★ 4,92\n6 min (2.4 km) away\nViagem de 22 min (11.6 km)\nRua A, Centro");
  assert.deepEqual([d.valor, d.minIda, d.kmIda, d.minC, d.kmC], [18.25, 6, 2.4, 22, 11.6]);
  assert.equal(d.categoria, "UberX");
  near(d.nota, 4.92, "nota");
});

test("busca em metros", () => {
  const d = P("R$ 9,90 2 min (800 m) de distância Viagem de 12 min (5,1 km)");
  near(d.kmIda, 0.8, "800 m");
  near(d.kmC, 5.1, "corrida");
});

test("valor sem centavos e viagem longa com horas", () => {
  const d = P("R$ 85 Viagem de 1 h 5 min (45,2 km) 8 min (3 km) de distância");
  assert.equal(d.valor, 85);
  assert.equal(d.minC, 65); near(d.kmC, 45.2, "km");
  assert.equal(d.minIda, 8); near(d.kmIda, 3, "ida");
});

test("99: ignora R$/km e adicionais", () => {
  const d = P("99Pop R$ 1,85/km R$ 12,30 Embarque 1,2 km · 4 min Viagem 6,4 km · 15 min +R$ 2,00 dinâmica");
  assert.equal(d.valor, 12.3);
  assert.deepEqual([d.kmIda, d.minIda, d.kmC, d.minC], [1.2, 4, 6.4, 15]);
  assert.equal(d.dinamica, true);
});

test("99: números soltos sem rótulo, na ordem", () => {
  const d = P("R$ 12,30\n3 min\n1,1 km\n15 min\n6,4 km");
  assert.deepEqual([d.minIda, d.kmIda, d.minC, d.kmC], [3, 1.1, 15, 6.4]);
});

test("só a corrida, sem busca", () => {
  const d = P("R$ 20,00 Viagem de 18 min (9 km)");
  assert.ok(Number.isNaN(d.kmIda));
  assert.deepEqual([d.kmC, d.minC], [9, 18]);
});

test("OCR: RS no lugar de R$, kms, paradas", () => {
  const d = P("RS 22,40 5 min (2 kms) de distância Viagem de 25 min (13 kms) 1 parada");
  assert.equal(d.valor, 22.4);
  assert.deepEqual([d.kmIda, d.kmC], [2, 13]);
  assert.equal(d.paradas, 1);
});

const CFG = { comb: "6,00", kml: "11", desg: "0,25", minKm: "1,80", minHora: "30", vel: "25" };

test("custo por km", () => near(KR.custoKm(CFG), 6 / 11 + 0.25, "custo"));

test("veredito: vale", () => {
  const r = KR.evaluate({ valor: 25, kmIda: 1, minIda: 3, kmC: 9, minC: 18 }, CFG);
  assert.equal(r.cls, "go");
  near(r.kmTot, 10, "km total");
  near(r.porKm, 2.5, "R$/km");
});

test("veredito: prejuízo", () => {
  const r = KR.evaluate({ valor: 5, kmIda: 3, kmC: 5, minC: 10 }, CFG);
  assert.equal(r.cls, "stop");
  assert.ok(r.lucro < 0);
  assert.ok(r.need > r.custo, "valor necessário cobre o custo");
});

test("veredito: valor necessário bate as metas", () => {
  const o = { valor: 10, kmIda: 2, minIda: 5, kmC: 8, minC: 20 };
  const r = KR.evaluate(o, CFG);
  assert.notEqual(r.cls, "go");
  const r2 = KR.evaluate({ ...o, valor: r.need }, CFG);
  assert.equal(r2.cls, "go", "pagando o valor sugerido vira Vale");
});

test("sem tempo: estima pela velocidade e avisa (não infla R$/hora)", () => {
  const r = KR.evaluate({ valor: 20, kmIda: 2, minIda: 5, kmC: 10 }, CFG);
  near(r.minC, 24, "10 km a 25 km/h");
  assert.ok(r.warns.length >= 1);
});

test("sem busca: avisa que considerou 0 km", () => {
  const r = KR.evaluate({ valor: 20, kmC: 10, minC: 20 }, CFG);
  assert.ok(r.warns.some(w => /passageiro/.test(w)));
});

test("volta vazia dobra o km sem receita", () => {
  const a = KR.evaluate({ valor: 40, kmIda: 0, minIda: 0, kmC: 20, minC: 30 }, CFG);
  const b = KR.evaluate({ valor: 40, kmIda: 0, minIda: 0, kmC: 20, minC: 30, volta: true }, CFG);
  near(b.kmTot, 40, "km com volta");
  assert.ok(b.lucro < a.lucro);
});

test("limite de busca e valor mínimo", () => {
  const c = { ...CFG, maxIda: "3", minValor: "8" };
  const r = KR.evaluate({ valor: 30, kmIda: 5, minIda: 8, kmC: 10, minC: 20 }, c);
  assert.ok(r.fails.some(f => f.k === "ida"));
  const r2 = KR.evaluate({ valor: 7, kmIda: 0.5, minIda: 1, kmC: 2, minC: 5 }, c);
  assert.ok(r2.fails.some(f => f.k === "valor"));
});

test("resumo do dia conta só aceitas de hoje", () => {
  const now = Date.now(), ontem = now - 86400000 * 2;
  const h = [
    { t: now, dec: "ok", valor: 20, lucro: 12, km: 10, min: 30 },
    { t: now, dec: "no", valor: 8, lucro: 1, km: 6, min: 15 },
    { t: ontem, dec: "ok", valor: 50, lucro: 30, km: 20, min: 40 },
  ];
  const s = KR.daySummary(h, now);
  assert.equal(s.n, 1); assert.equal(s.bruto, 20); assert.equal(s.vistas, 2);
  near(s.porHora, 24, "lucro/h");
});

test("nota do passageiro não confunde com o valor", () => {
  const d = P("UberX R$ 14,80 ★ 4,92 4 min (1,3 km) de distância Viagem de 16 min (7,9 km)");
  near(d.nota, 4.92, "nota");
  const e = P("R$ 14,80 4,85 ★ Viagem de 16 min (7,9 km)");
  near(e.nota, 4.85, "nota depois");
});

test("oferta real Uber (Valinhos): pares sem rótulo, R$/km da Uber ignorado", () => {
  const t = `08:29 VIVO Valinhos
UberX Exclusivo
R$ 6,05
Est. de R$1,26/km
★ 4,89 (74)
+10% de ganhos Uber Pro
7 min (2.3 km)
Avenida Rosa Belmiro Ramos, Santa Elisa, Valinhos
4 minutos (2.5 km)
R. Vitório Baron, 156, Jardim das Figueiras, Valinhos
Aceitar`;
  const d = P(t);
  assert.deepEqual([d.valor, d.minIda, d.kmIda, d.minC, d.kmC], [6.05, 7, 2.3, 4, 2.5]);
  assert.equal(d.categoria, "UberX");
  near(d.nota, 4.89, "nota");
  assert.equal(d.exclusivo, true);
  assert.equal(d.bonusPct, 10);
  const r = KR.evaluate(d, CFG);
  near(Math.round(r.porKm * 100) / 100, 1.26, "bate com o 'Est. de R$1,26/km' da Uber");
  assert.equal(r.cls, "stop");
});

test("Scriptable: arquivo gerado está em dia e monta a frase", async () => {
  const { build } = await import("../tools/build-scriptable.mjs");
  const file = new URL("../scriptable/kedai-rota.js", import.meta.url);
  assert.equal(readFileSync(file, "utf8"), build(), "rode: node tools/build-scriptable.mjs");
  const mod = { exports: {} };
  new Function("module", readFileSync(file, "utf8"))(mod);
  const { frase, CONFIG: C, reais } = mod.exports;
  assert.equal(reais(1234.5, 2), "R$ 1.234,50");
  const ruim = frase("UberX R$ 6,05 Est. de R$1,26/km 7 min (2.3 km) Rua A 4 minutos (2.5 km) Rua B", C);
  assert.equal(ruim, "🔴 NÃO VALE · R$ 1,26/km · R$ 12/h · vale a partir de R$ 9,40");
  const boa = frase("R$ 25,00 3 min (1 km) de distância Viagem de 18 min (9 km)", C);
  assert.match(boa, /^🟢 VALE · R\$ 2,50\/km · R\$ \d+\/h$/);
  assert.equal(frase("nada aqui", C), "⚪ Não consegui ler a oferta");
});
