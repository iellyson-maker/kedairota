// Gera scriptable/kedai-rota.js a partir do núcleo do index.html.
// Rode depois de mudar o núcleo: node tools/build-scriptable.mjs
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
export function build() {
  const html = readFileSync(new URL("index.html", root), "utf8");
  const core = html.match(/<script id="kr-core">([\s\S]*?)<\/script>/)[1].trim();
  const tpl = readFileSync(new URL("scriptable/template.js", root), "utf8");
  return tpl.replace("/*__KR_CORE__*/", () => core);
}
if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(new URL("scriptable/kedai-rota.js", root), build());
  console.log("scriptable/kedai-rota.js atualizado");
}
