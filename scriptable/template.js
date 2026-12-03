// Kedai Rota para o app Scriptable (iPhone).
// O Atalho manda o texto da oferta e recebe de volta uma frase curta para a notificação.
// Arquivo gerado por tools/build-scriptable.mjs: para mudar o cálculo, mude o index.html.

// ===== SUAS METAS: edite aqui (use vírgula ou ponto) =====
const CONFIG = {
  comb: "6,00",     // combustível, R$ por litro
  kml: "11",        // consumo, km por litro
  desg: "0,25",     // desgaste, R$ por km
  minKm: "1,80",    // mínimo R$ por km
  minHora: "30",    // mínimo de lucro por hora
  minValor: "",     // valor mínimo da corrida (vazio = sem mínimo)
  maxIda: "",       // máximo de km até o passageiro (vazio = sem limite)
  vel: "25",        // velocidade média, para quando a oferta não mostra o tempo
};
// ==========================================================

/*__KR_CORE__*/

function reais(n, casas) {
  if (!isFinite(n)) return "–";
  const neg = n < 0, v = Math.abs(n).toFixed(casas);
  const [i, d] = v.split(".");
  const milhar = i.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return (neg ? "-" : "") + "R$ " + milhar + (d ? "," + d : "");
}

function frase(texto, config) {
  const d = KR.parseOffer(texto);
  const r = KR.evaluate(d, config);
  if (!r) return "⚪ Não consegui ler a oferta";
  const icone = { go: "🟢", maybe: "🟡", stop: "🔴" }[r.cls];
  let s = `${icone} ${r.title.toUpperCase()} · ${reais(r.porKm, 2)}/km · ${reais(r.porHora, 0)}/h`;
  if (r.cls !== "go") s += ` · vale a partir de ${reais(r.need, 2)}`;
  if (r.warns.length) s += " · confira no app";
  return s;
}

if (typeof Script !== "undefined") {
  const texto = (typeof args !== "undefined" && (args.shortcutParameter || (args.plainTexts && args.plainTexts[0]))) || "";
  const out = frase(String(texto), CONFIG);
  Script.setShortcutOutput(out);
  (async () => {
    if (config.runsInApp) { const a = new Alert(); a.message = out; a.addAction("OK"); await a.present(); }
    Script.complete();
  })();
} else if (typeof module !== "undefined") {
  module.exports = { frase, CONFIG, reais };
}
