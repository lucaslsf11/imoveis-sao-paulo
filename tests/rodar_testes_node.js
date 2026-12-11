// Roda os testes de tests/testes_logica.js no Node (sem navegador), para o GitHub Actions.
// Uso: node tests/rodar_testes_node.js
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const raiz = path.join(__dirname, "..");
const saida = { innerHTML: "" };
const contexto = vm.createContext({ console, window: {}, document: { getElementById: () => saida } });

// mesma ordem de tests/testes.html; os scripts compartilham o escopo global, como no navegador
for (const arquivo of ["js/criminalidade.js", "js/dados.js", "js/logica.js", "tests/testes_logica.js"]) {
  vm.runInContext(fs.readFileSync(path.join(raiz, arquivo), "utf8"), contexto, { filename: arquivo });
}

const { total, falhas } = contexto.window.RESULTADO_TESTES;
for (const f of falhas) console.error(`✘ ${f.nome} — ${f.erro}`);
console.log(`${total - falhas.length} de ${total} testes de JavaScript passaram`);
process.exit(falhas.length ? 1 : 0);
