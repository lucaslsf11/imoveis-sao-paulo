// =====================================================================
// LÓGICA PURA (sem mapa / sem tela) — coberta pelos testes em tests/
// =====================================================================

// ---------- nota do imóvel (0-100) ----------
const PESOS = { seguranca: 0.35, metro: 0.30, precoM2: 0.20, qualidade: 0.15 };

// nivel: nível de segurança 1 (muito perigoso) a 5 (muito seguro); regiao: { m2, qualidade }
function calcularNota(im, regiao, nivel) {
  const seg = nivel ? (nivel - 1) / 4 : 0.5;
  const qual = regiao.qualidade / 10;
  // 1.0 até 400 m do metrô, cai linearmente até 0 em 2,5 km
  const metro = Math.max(0, Math.min(1, 1 - (im.distanciaMetroM - 400) / 2100));
  // abaixo da média da região = bom negócio (0.75x → 1.0 ; 1.25x → 0.0)
  const preco = im.precoM2 ? Math.max(0, Math.min(1, (1.25 - im.precoM2 / regiao.m2) / 0.5)) : 0.5;
  return Math.round(100 * (PESOS.seguranca * seg + PESOS.metro * metro + PESOS.precoM2 * preco + PESOS.qualidade * qual));
}

// ---------- metrô ----------
// metroPorLinha: { "1-Azul": { estacao, linhas, distanciaM }, ... } ; linhas: linhas marcadas no filtro
function melhorMetro(metroPorLinha, linhas) {
  const opcoes = linhas.map((l) => metroPorLinha[l]).filter(Boolean);
  const melhor = opcoes.sort((a, b) => a.distanciaM - b.distanciaM)[0];
  if (!melhor) return { estacao: "—", estacaoLinhas: [], distanciaMetroM: Infinity };
  return { estacao: melhor.estacao, estacaoLinhas: melhor.linhas.filter((l) => linhas.includes(l)), distanciaMetroM: melhor.distanciaM };
}

// ---------- criminalidade ----------
// Mesmo cálculo de scripts/importar_criminalidade.py (os testes garantem que batem)
// Soma os crimes das células da grade cujo centro está a até `raio` metros do ponto
function crimesNoRaio(lat, lng, grade, raio = grade.raioM) {
  const [dLat, dLng] = grade.passo, [lat0, lng0] = grade.origem;
  const i0 = Math.floor((lat - lat0) / dLat), j0 = Math.floor((lng - lng0) / dLng);
  const alcance = Math.ceil(raio / grade.passoM) + 1;
  const total = { roubos: 0, furtos: 0, graves: 0 };
  for (let i = i0 - alcance; i <= i0 + alcance; i++) {
    for (let j = j0 - alcance; j <= j0 + alcance; j++) {
      const c = grade.celulas[`${i},${j}`];
      if (!c) continue;
      const cLat = lat0 + (i + 0.5) * dLat, cLng = lng0 + (j + 0.5) * dLng;
      if (distanciaKm(lat, lng, cLat, cLng) * 1000 > raio) continue;
      total.roubos += c[0]; total.furtos += c[1]; total.graves += c[2];
    }
  }
  return total;
}

// limites: nº de roubos em 500 m que separam os níveis, em ordem decrescente [n1, n2, n3, n4]
function nivelPorIndice(roubos, limites) {
  for (let k = 0; k < limites.length; k++) if (roubos >= limites[k]) return k + 1;
  return 5;
}

// Segurança de um ponto (mesmo critério de scripts/importar_criminalidade.py):
// roubos em 500 m comparados à mediana da cidade; homicídios em 1 km rebaixam para no máximo nível 2.
function avaliarLocal(lat, lng, grade) {
  const c = crimesNoRaio(lat, lng, grade);
  const graves1km = crimesNoRaio(lat, lng, grade, grade.raioGravesM).graves;
  let nivel = nivelPorIndice(c.roubos, grade.limites), motivo = "roubos";
  if (graves1km >= grade.homicidiosAlerta && nivel > 2) { nivel = 2; motivo = "homicidios"; }
  return { ...c, graves1km, vezesMediana: c.roubos / grade.mediana, nivel, motivo };
}

const NIVEIS = {
  1: { nome: "Muito perigoso", cor: "#d73027" },
  2: { nome: "Perigoso",       cor: "#fc8d59" },
  3: { nome: "Atenção",        cor: "#e3b341" },
  4: { nome: "Seguro",         cor: "#91cf60" },
  5: { nome: "Muito seguro",   cor: "#1a9850" },
};

// Pontos [lat, lng, intensidade 0..1] para o mapa de calor. Só aparece o que é perigoso
// de verdade para os padrões de SP: a cor começa em 3× a mediana de roubos da cidade
// (nível 2) e satura em 12×. Locais com violência letal alta (nível 2 por homicídios)
// entram com intensidade média mesmo com poucos roubos.
const CALOR_INICIO = 3, CALOR_MAXIMO = 12;
function pontosMapaDeCalor(grade) {
  const [lat0, lng0] = grade.origem, [dLat, dLng] = grade.passo;
  const pontos = [];
  for (const chave of Object.keys(grade.celulas)) {
    const [i, j] = chave.split(",").map(Number);
    const lat = lat0 + (i + 0.5) * dLat, lng = lng0 + (j + 0.5) * dLng;
    const a = avaliarLocal(lat, lng, grade);
    let v = Math.min(1, (a.vezesMediana - CALOR_INICIO) / (CALOR_MAXIMO - CALOR_INICIO));
    if (a.motivo === "homicidios") v = Math.max(v, 0.4);
    if (v > 0) pontos.push([lat, lng, v]);
  }
  return pontos;
}

// ---------- cores das vias no mapa ----------
const CORES_VIAS = {
  rua: "#efe9fa",        // ruas pequenas: roxo bem claro
  avenida: "#cdb8ef",    // avenidas secundárias/terciárias: roxo claro
  principal: "#b197e3",  // avenidas principais e troncais: roxo médio
  expressa: "#9a7fd6",   // vias expressas (marginais, rodovias): roxo um pouco mais forte
  contorno: "#a493c9",   // borda das vias
};

function classeDaVia(idCamada) {
  if (/minor|service|street/.test(idCamada)) return "rua";
  if (/secondary|tertiary/.test(idCamada)) return "avenida";
  if (/motorway/.test(idCamada)) return "expressa";
  if (/primary|trunk|link/.test(idCamada)) return "principal";
  return null;
}

// Troca as cores das vias (amarelo/laranja) de um estilo MapLibre por tons de roxo
function pintarViasDeRoxo(estilo) {
  for (const camada of estilo.layers) {
    if (camada.type !== "line" || !/^(highway|bridge|tunnel)[-_]/.test(camada.id)) continue;
    if (/path|rail|pier|area/.test(camada.id)) continue;
    const classe = classeDaVia(camada.id);
    if (!classe) continue;
    camada.paint = camada.paint || {};
    camada.paint["line-color"] = /casing/.test(camada.id) ? CORES_VIAS.contorno : CORES_VIAS[classe];
  }
  return estilo;
}

// ---------- filtros ----------
function passaFiltros(im, f) {
  if (f.fonte && im.fonte !== f.fonte) return false;
  if (im.preco < f.precoMin || im.preco > f.precoMax) return false;
  if (f.tipo && im.tipo !== f.tipo) return false;
  if (im.quartos < f.quartos) return false;
  if (f.bairro && im.bairro !== f.bairro) return false;
  if (f.metro < 3000 && f.linhas.length && im.distanciaMetroM > f.metro) return false;
  if (f.segMin && (!im.nivelSeg || im.nivelSeg < f.segMin)) return false;
  if (f.busca && !`${im.titulo} ${im.bairro} ${im.bairroExibicao} ${im.endereco} ${im.estacao}`.toLowerCase().includes(f.busca)) return false;
  return true;
}
