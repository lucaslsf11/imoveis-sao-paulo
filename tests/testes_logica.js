// Testes da lógica do mapa (js/dados.js e js/logica.js).
// Rodar: abra http://localhost:8765/tests/testes.html com o servidor do projeto ligado.

const resultados = [];
function teste(nome, fn) {
  try { fn(); resultados.push({ nome, ok: true }); }
  catch (e) { resultados.push({ nome, ok: false, erro: e.message }); }
}
function igual(obtido, esperado, msg = "") {
  const a = JSON.stringify(obtido), b = JSON.stringify(esperado);
  if (a !== b) throw new Error(`${msg} esperado ${b}, obtido ${a}`);
}
function perto(obtido, esperado, tolerancia, msg = "") {
  if (Math.abs(obtido - esperado) > tolerancia) throw new Error(`${msg} esperado ~${esperado}, obtido ${obtido}`);
}

// ---------- distância e metrô ----------
teste("distância Sé → Paulista é ~2,9 km", () => {
  perto(distanciaKm(-23.5503, -46.6339, -23.5554, -46.6620), 2.9, 0.3);
});

teste("metrô considera só as linhas Azul, Verde e Amarela", () => {
  igual(LINHAS_INTERESSE, ["1-Azul", "2-Verde", "4-Amarela"]);
  const m = metroPorLinha(-23.5503, -46.6339); // Praça da Sé
  igual(Object.keys(m), LINHAS_INTERESSE);
  igual(m["1-Azul"].estacao, "Sé");
  if (m["1-Azul"].distanciaM > 50) throw new Error("Sé deveria estar a menos de 50 m");
});

teste("melhorMetro escolhe a estação mais próxima entre as linhas marcadas", () => {
  const por = {
    "1-Azul": { estacao: "A", linhas: ["1-Azul"], distanciaM: 900 },
    "2-Verde": { estacao: "V", linhas: ["2-Verde", "1-Azul"], distanciaM: 300 },
    "4-Amarela": { estacao: "M", linhas: ["4-Amarela"], distanciaM: 600 },
  };
  igual(melhorMetro(por, LINHAS_INTERESSE).estacao, "V");
  igual(melhorMetro(por, ["1-Azul", "4-Amarela"]).estacao, "M");
  igual(melhorMetro(por, ["2-Verde"]).estacaoLinhas, ["2-Verde"], "só mostra as linhas marcadas;");
});

teste("melhorMetro sem linhas marcadas devolve distância infinita", () => {
  igual(melhorMetro({}, []).distanciaMetroM, Infinity);
});

// ---------- nota ----------
teste("nota fica entre 0 e 100 e sobe com segurança e metrô", () => {
  const regiao = { m2: 10000, qualidade: 8 };
  const base = { distanciaMetroM: 300, precoM2: 9000 };
  const seguro = calcularNota(base, regiao, 5), perigoso = calcularNota(base, regiao, 1);
  if (!(seguro > perigoso)) throw new Error("nível 5 deveria ter nota maior que nível 1");
  const longe = calcularNota({ ...base, distanciaMetroM: 3000 }, regiao, 5);
  if (!(seguro > longe)) throw new Error("perto do metrô deveria ter nota maior");
  for (const n of [seguro, perigoso, longe]) if (n < 0 || n > 100) throw new Error(`nota fora da faixa: ${n}`);
});

// ---------- criminalidade (mesmos casos de tests/test_importar_criminalidade.py) ----------
const GRADE = {
  passo: [250 / 111320, 250 / (111320 * Math.cos((23.55 * Math.PI) / 180))],
  passoM: 250, origem: [-24.01, -46.83], raioM: 500,
  limites: [90, 70, 40, 15], mediana: 15, raioGravesM: 1000, homicidiosAlerta: 4,
  celulas: { "200,120": [1, 0, 0], "201,120": [2, 0, 0], "200,122": [4, 0, 0], "203,120": [100, 0, 0] },
};
const centro = (i, j) => [GRADE.origem[0] + (i + 0.5) * GRADE.passo[0], GRADE.origem[1] + (j + 0.5) * GRADE.passo[1]];

teste("crimesNoRaio soma até 500 m e ignora o que está mais longe (igual ao Python)", () => {
  igual(crimesNoRaio(...centro(200, 120), GRADE), { roubos: 7, furtos: 0, graves: 0 });
});

teste("nivelPorIndice segue os limites", () => {
  const L = GRADE.limites;
  igual([95, 90, 89, 40, 15, 3].map((x) => nivelPorIndice(x, L)), [1, 1, 2, 3, 4, 5]);
});

teste("avaliarLocal compara roubos com a mediana e rebaixa por homicídios", () => {
  const a = avaliarLocal(...centro(200, 120), GRADE);
  igual([a.roubos, a.nivel, a.motivo], [7, 5, "roubos"]);
  perto(a.vezesMediana, 7 / 15, 1e-9);
  const g = { ...GRADE, celulas: { ...GRADE.celulas, "202,121": [0, 0, 4] } }; // 4 homicídios a ~600 m
  const b = avaliarLocal(...centro(200, 120), g);
  igual([b.graves1km, b.nivel, b.motivo], [4, 2, "homicidios"]);
});

teste("mapa de calor só pinta a partir de 3× a mediana e satura em 12×", () => {
  const g = { ...GRADE, mediana: 10, celulas: { "200,120": [200, 0, 0], "260,160": [20, 0, 0], "300,200": [60, 0, 0] } };
  const pts = pontosMapaDeCalor(g);
  igual(pts.length, 2, "2× a mediana não aparece;");
  igual(pts.map((p) => +p[2].toFixed(3)).sort(), [0.333, 1]);
});

teste("dados reais da SSP carregados têm 4 limites decrescentes", () => {
  if (typeof CRIMES === "undefined") return; // sem dados ainda: pula
  igual(CRIMES.limites.length, 4);
  for (let k = 1; k < 4; k++) if (!(CRIMES.limites[k - 1] >= CRIMES.limites[k])) throw new Error("limites fora de ordem");
});

// ---------- filtros ----------
const FILTRO = { fonte: "", busca: "", precoMin: 0, precoMax: 1500000, tipo: "", quartos: 0, bairro: "", metro: 3000, segMin: 0, linhas: LINHAS_INTERESSE };
const IMOVEL = { fonte: "Caixa", preco: 400000, tipo: "Apartamento", quartos: 2, bairro: "Saúde", bairroExibicao: "Saúde",
  distanciaMetroM: 700, nivelSeg: 3, titulo: "Apartamento 2 quartos", endereco: "Rua X", estacao: "Saúde" };

teste("filtro de preço respeita o teto de R$ 1,5 milhão", () => {
  igual(passaFiltros(IMOVEL, FILTRO), true);
  igual(passaFiltros({ ...IMOVEL, preco: 1600000 }, FILTRO), false);
});

teste("filtro de distância do metrô", () => {
  igual(passaFiltros(IMOVEL, { ...FILTRO, metro: 800 }), true);
  igual(passaFiltros(IMOVEL, { ...FILTRO, metro: 500 }), false);
  igual(passaFiltros(IMOVEL, { ...FILTRO, metro: 500, linhas: [] }), true, "sem linhas marcadas não filtra;");
});

teste("filtro de segurança mínima", () => {
  igual(passaFiltros(IMOVEL, { ...FILTRO, segMin: 3 }), true);
  igual(passaFiltros(IMOVEL, { ...FILTRO, segMin: 4 }), false);
  igual(passaFiltros({ ...IMOVEL, nivelSeg: undefined }, { ...FILTRO, segMin: 2 }), false);
});

teste("filtros de tipo, quartos e busca", () => {
  igual(passaFiltros(IMOVEL, { ...FILTRO, tipo: "Casa" }), false);
  igual(passaFiltros(IMOVEL, { ...FILTRO, quartos: 3 }), false);
  igual(passaFiltros(IMOVEL, { ...FILTRO, busca: "saúde" }), true);
  igual(passaFiltros(IMOVEL, { ...FILTRO, busca: "pinheiros" }), false);
});

// ---------- vias roxas ----------
teste("ruas e avenidas amarelas viram roxas no estilo do mapa", () => {
  const estilo = { layers: [
    { id: "highway-minor", type: "line", paint: { "line-color": "#fff" } },
    { id: "highway-primary", type: "line", paint: { "line-color": "#fea" } },
    { id: "highway-motorway-casing", type: "line", paint: { "line-color": "#e9ac77" } },
    { id: "bridge-secondary-tertiary", type: "line", paint: { "line-color": "#fea" } },
    { id: "highway-path", type: "line", paint: { "line-color": "#cba" } },
    { id: "water", type: "fill", paint: { "fill-color": "#a0c8f0" } },
  ] };
  pintarViasDeRoxo(estilo);
  const cor = (id) => estilo.layers.find((l) => l.id === id).paint["line-color"] || estilo.layers.find((l) => l.id === id).paint["fill-color"];
  igual(cor("highway-minor"), CORES_VIAS.rua);
  igual(cor("highway-primary"), CORES_VIAS.principal);
  igual(cor("highway-motorway-casing"), CORES_VIAS.contorno);
  igual(cor("bridge-secondary-tertiary"), CORES_VIAS.avenida);
  igual(cor("highway-path"), "#cba", "trilhas não mudam;");
  igual(cor("water"), "#a0c8f0", "água não muda;");
});

// ---------- links ----------
teste("link do QuintoAndar usa o nome do bairro sem acento", () => {
  igual(linksDoImovel({ bairro: "Saúde", tipo: "Casa", quartos: 2 }).quintoAndar,
    "https://www.quintoandar.com.br/comprar/imovel/saude-sao-paulo-sp-brasil");
  igual(linksDoImovel({ bairro: "Jardins", tipo: "Casa", quartos: 2 }).quintoAndar,
    "https://www.quintoandar.com.br/comprar/imovel/jardim-paulista-sao-paulo-sp-brasil");
});

// ---------- resultado ----------
window.RESULTADO_TESTES = { total: resultados.length, falhas: resultados.filter((r) => !r.ok) };
document.getElementById("resultado").innerHTML =
  `<h2>${resultados.filter((r) => r.ok).length} de ${resultados.length} testes passaram</h2>` +
  resultados.map((r) => `<div class="${r.ok ? "ok" : "falha"}">${r.ok ? "✔" : "✘"} ${r.nome}${r.ok ? "" : ` — ${r.erro}`}</div>`).join("");
