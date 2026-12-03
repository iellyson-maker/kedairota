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

/* ===================== Núcleo (sem DOM; testado em tests/core.test.mjs) ===================== */
var KR = (function(){
  "use strict";

  /* Número brasileiro ou americano: "1.234,56" "14,80" "14.80" "1,3" "0.500" */
  function num(v){
    if(v==null) return NaN;
    if(typeof v === "number") return v;
    var s = String(v).trim().replace(/[^\d,.\-]/g,"").replace(/[.,]+$/,"");
    if(!s) return NaN;
    var lc = s.lastIndexOf(","), ld = s.lastIndexOf(".");
    if(lc>=0 && ld>=0){
      var dec = lc>ld ? "," : ".", th = dec==="," ? "." : ",";
      s = s.split(th).join("").replace(dec,".");
    } else if(lc>=0){
      s = s.split(",").length>2 ? s.split(",").join("") : s.replace(",",".");
    } else if(ld>=0 && s.split(".").length>2){
      s = s.split(".").join("");
    }
    return parseFloat(s);
  }

  function normalize(raw){
    return String(raw||"")
      .replace(/[   ]/g," ")
      .replace(/R\s+\$/g,"R$")
      .replace(/\b(?:RS|R5|R\$\$)\s?(?=\d)/g,"R$ ")          /* erros comuns do OCR */
      .replace(/(\d)\s?[kK][mM][sS]?\b/g,"$1 km")
      .replace(/(\d)\s?[kK][nN]\b/g,"$1 km")
      .replace(/[ \t]+/g," ");
  }

  var LETTER = /[a-zà-úA-ZÀ-Ú]/;
  function prevOk(t, i){ var c = t.charAt(i-1); return !(c && /[\d.,]/.test(c)); }
  function nextOk(t, i){ var c = t.charAt(i); return !(c && (LETTER.test(c) || c==="/" || c==="²")); }

  function moneyTokens(t){
    var re = /(\+\s?)?R\$\s?(\d+(?:[.,]\d+)*)/g, out = [], m;
    while((m = re.exec(t))){
      var end = m.index + m[0].length;
      var after = t.slice(end, end+16).toLowerCase();
      var before = t.slice(Math.max(0, m.index-24), m.index).toLowerCase();
      var perUnit = /^\s*(?:\/|por\s)\s*(?:km|quil|min|h\b|hr|hora)/.test(after);
      var extra = !!m[1] || /(inclui|din[âa]mic|promo|b[ôo]nus|gorjeta|extra|incentivo)/.test(before.slice(-14))
                  || /^\s*(?:de\s)?(?:din[âa]mic|extra|b[ôo]nus|promo|incentivo|gorjeta)/.test(after);
      out.push({v:num(m[2]), at:m.index, perUnit:perUnit, extra:extra});
    }
    return out;
  }

  /* Tempo: "4 min", "16 minutos", "1 h 5 min", "1h05", "1 h" */
  function timeTokens(t){
    var re = /(\d{1,2})\s?(?:h|hr|hrs|horas?)(?![a-zà-ú])(?:\s?e?\s?(\d{1,2})\s?min(?:utos?)?(?![a-zà-ú])|(\d{2})(?!\d))?|(\d{1,3})\s?min(?:utos?)?(?![a-zà-ú])/gi;
    var out = [], m;
    while((m = re.exec(t))){
      if(!prevOk(t, m.index)) continue;
      var v = m[4]!=null ? parseInt(m[4],10) : parseInt(m[1],10)*60 + parseInt(m[2]||m[3]||"0",10);
      out.push({v:v, at:m.index, end:m.index+m[0].length, kind:"min"});
    }
    return out;
  }

  /* Distância: "7,9 km", "1.3km", "800 m", "800 metros" */
  function distTokens(t){
    var re = /(\d{1,4}(?:[.,]\d{1,3})?)\s?(km|quil[ôo]metros?|metros?|m)/gi;
    var out = [], m;
    while((m = re.exec(t))){
      var end = m.index + m[0].length;
      if(!prevOk(t, m.index) || !nextOk(t, end)) continue;
      var n = num(m[1]), unit = m[2].toLowerCase();
      if(unit==="m" || unit.indexOf("metro")===0 && unit.indexOf("quil")!==0) n = n/1000;
      out.push({v:n, at:m.index, end:end, kind:"km"});
    }
    return out;
  }

  var PICK_AFTER = /^[\s()·•|\-,]*(?:de\s)?(?:dist[âa]ncia|away|at[ée] (?:o|a) (?:passageir|embarque|busca|cliente))/i;
  var PICK_BEFORE = /(embarque|buscar|busca|at[ée] (?:o|a) passageir|retirada|pickup|chegada)[^\d]*$/i;
  var TRIP_BEFORE = /(viagem|trip|corrida|destino|percurso|trajeto|entrega)[^\d]*$/i;

  function parseOffer(raw){
    var t = normalize(raw);
    var out = {valor:NaN, kmIda:NaN, minIda:NaN, kmC:NaN, minC:NaN, paradas:0, categoria:"", nota:NaN, dinamica:false, exclusivo:false, bonusPct:0};

    /* Valor: primeiro R$ que não seja por km/min nem adicional */
    var money = moneyTokens(t);
    var main = money.filter(function(x){ return !x.perUnit && !x.extra && x.v>0; })[0]
            || money.filter(function(x){ return !x.perUnit && x.v>0; })[0];
    if(main) out.valor = main.v;

    /* Junta tempo e distância vizinhos em pares: "4 min (1,3 km)", "1,2 km · 4 min" */
    var toks = timeTokens(t).concat(distTokens(t)).sort(function(a,b){ return a.at-b.at; });
    var items = [];
    for(var i=0;i<toks.length;i++){
      var a = toks[i], b = toks[i+1];
      if(b && a.kind!==b.kind && /^[\s()·•|\-,]{0,6}$/.test(t.slice(a.end, b.at))){
        var it = {at:a.at, end:b.end}; it[a.kind]=a.v; it[b.kind]=b.v; items.push(it); i++;
      } else {
        var one = {at:a.at, end:a.end}; one[a.kind]=a.v; items.push(one);
      }
    }
    /* Rótulo de cada item pelo texto em volta */
    for(var j=0;j<items.length;j++){
      var prevEnd = j>0 ? items[j-1].end : 0;
      var before = t.slice(Math.max(prevEnd, items[j].at-30), items[j].at);
      var nextAt = j<items.length-1 ? items[j+1].at : t.length;
      var after = t.slice(items[j].end, Math.min(nextAt, items[j].end+30));
      if(PICK_AFTER.test(after) || PICK_BEFORE.test(before)) items[j].lab = "ida";
      else if(TRIP_BEFORE.test(before)) items[j].lab = "c";
    }
    /* Para cada campo: rótulo manda; sem rótulo, o primeiro é a busca e o seguinte a corrida */
    ["km","min"].forEach(function(f){
      var list = items.filter(function(x){ return x[f]!=null && isFinite(x[f]); });
      var slot = {ida:NaN, c:NaN};
      list.forEach(function(x){ if(x.lab && !isFinite(slot[x.lab])) { slot[x.lab]=x[f]; x["used_"+f]=1; } });
      var rest = list.filter(function(x){ return !x["used_"+f]; });
      if(rest.length){
        if(!isFinite(slot.ida) && !isFinite(slot.c)){
          if(rest.length===1) slot.c = rest[0][f];
          else { slot.ida = rest[0][f]; slot.c = rest[1][f]; }
        } else if(!isFinite(slot.c)) slot.c = rest[0][f];
        else if(!isFinite(slot.ida) && rest.length && rest[0].at < (list.filter(function(x){return x.lab==="c";})[0]||{at:Infinity}).at) slot.ida = rest[0][f];
      }
      if(f==="km"){ out.kmIda=slot.ida; out.kmC=slot.c; } else { out.minIda=slot.ida; out.minC=slot.c; }
    });

    var low = t.toLowerCase();
    var mp = low.match(/(\d+)\s*paradas?/) || low.match(/\+\s*(\d+)\s*parada/);
    out.paradas = mp ? parseInt(mp[1],10) : (/\bparada\b/.test(low) ? 1 : 0);
    var mc = low.match(/\b(uber\s?x|comfort|confort|black|flash|moto|juntos|99\s?pop|pop|top|priorit[áa]ri[ao]|prioridade|envios?|entrega)\b/);
    if(mc) out.categoria = mc[1].replace(/\s+/g,"").replace(/^uberx$/,"UberX").replace(/^./, function(c){ return c.toUpperCase(); });
    var mn = t.match(/(?:★|⭐|☆)\s?([1-5][.,]\d{1,2})|(?:^|[^\d.,])([1-5][.,]\d{1,2})\s?(?:★|⭐|☆|estrelas?)/);
    if(mn) out.nota = num(mn[1]||mn[2]);
    out.dinamica = /din[âa]mic|surge/.test(low);
    out.exclusivo = /\bexclusiv[oa]\b/.test(low);
    var mb = low.match(/\+\s?(\d{1,2})\s?%\s*(?:de\s)?ganhos/);
    out.bonusPct = mb ? parseInt(mb[1],10) : 0;
    return out;
  }

  /* Custo por km: combustível/consumo + desgaste */
  function custoKm(c){
    var comb=num(c.comb), kml=num(c.kml), desg=num(c.desg);
    return (isFinite(comb) && kml>0 ? comb/kml : 0) + (isFinite(desg) ? desg : 0);
  }

  function evaluate(o, c){
    var valor=num(o.valor), kmC=num(o.kmC);
    if(!(valor>0) || !(kmC>0)) return null;
    var vel = num(c.vel); if(!(vel>0)) vel = 25;
    var warns = [];
    var kmIda = num(o.kmIda), minIda = num(o.minIda), minC = num(o.minC);
    var kmIdaKnown = kmIda>=0;
    if(!kmIdaKnown){ kmIda = 0; warns.push("Sem a distância até o passageiro: considerei 0 km."); }
    if(!(minC>0)){ minC = kmC/vel*60; warns.push("Tempo da corrida estimado em "+Math.round(minC)+" min (média de "+vel+" km/h)."); }
    if(!(minIda>=0)){ minIda = kmIda/vel*60; if(kmIda>0) warns.push("Tempo até o passageiro estimado."); }
    var kmVolta = o.volta ? kmC : 0, minVolta = o.volta ? minC : 0;

    var ck = custoKm(c);
    var kmTot = kmIda + kmC + kmVolta, minTot = minIda + minC + minVolta;
    var custo = ck*kmTot, lucro = valor - custo, porKm = valor/kmTot;
    var porHora = minTot>0 ? lucro/(minTot/60) : NaN;

    var minKm=num(c.minKm), minHora=num(c.minHora), minValor=num(c.minValor), maxIda=num(c.maxIda);
    var checks = [];
    if(isFinite(minKm) && minKm>0) checks.push({k:"km", ok:porKm>=minKm, ratio:porKm/minKm, label:"por km", val:porKm, goal:minKm, money:true});
    if(isFinite(minHora) && minHora>0 && isFinite(porHora)) checks.push({k:"hora", ok:porHora>=minHora, ratio:porHora/minHora, label:"lucro/hora", val:porHora, goal:minHora, money:true});
    if(isFinite(minValor) && minValor>0) checks.push({k:"valor", ok:valor>=minValor, ratio:valor/minValor, label:"valor", val:valor, goal:minValor, money:true});
    if(isFinite(maxIda) && maxIda>0 && kmIdaKnown) checks.push({k:"ida", ok:kmIda<=maxIda, ratio:kmIda>0 ? maxIda/kmIda : 1, label:"busca", val:kmIda, goal:maxIda, money:false});
    var fails = checks.filter(function(x){ return !x.ok; });

    /* Quanto a corrida teria que pagar para bater as metas de dinheiro */
    var need = Math.max(
      custo + 0.01,
      isFinite(minKm) && minKm>0 ? minKm*kmTot : 0,
      isFinite(minHora) && minHora>0 ? custo + minHora*minTot/60 : 0,
      isFinite(minValor) && minValor>0 ? minValor : 0
    );
    need = Math.ceil(need*10 - 1e-9)/10;

    var cls;
    if(lucro<=0) cls = "stop";
    else if(!fails.length) cls = "go";
    else if(fails.length===1 && fails[0].ratio>=0.8) cls = "maybe";
    else cls = "stop";
    var title = cls==="go" ? "Vale" : cls==="maybe" ? "Talvez" : "Não vale";

    return {cls:cls, title:title, valor:valor, kmTot:kmTot, minTot:minTot, kmIda:kmIda, kmC:kmC, kmVolta:kmVolta,
      custo:custo, custoKm:ck, lucro:lucro, porKm:porKm, porHora:porHora, checks:checks, fails:fails,
      need:need, warns:warns, minC:minC, minIda:minIda};
  }

  function sameDay(a, b){ var x=new Date(a), y=new Date(b); return x.getFullYear()===y.getFullYear() && x.getMonth()===y.getMonth() && x.getDate()===y.getDate(); }

  function daySummary(hist, now){
    var acc = (hist||[]).filter(function(h){ return h.dec==="ok" && sameDay(h.t, now); });
    var seen = (hist||[]).filter(function(h){ return sameDay(h.t, now); });
    var s = {n:acc.length, bruto:0, lucro:0, km:0, min:0, vistas:seen.length};
    acc.forEach(function(h){ s.bruto+=+h.valor||0; s.lucro+=+h.lucro||0; s.km+=+h.km||0; s.min+=+h.min||0; });
    s.porHora = s.min>0 ? s.lucro/(s.min/60) : NaN;
    return s;
  }

  return {num:num, normalize:normalize, parseOffer:parseOffer, custoKm:custoKm, evaluate:evaluate, daySummary:daySummary, sameDay:sameDay};
})();
if(typeof module!=="undefined") module.exports = KR;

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
