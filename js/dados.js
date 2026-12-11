// =====================================================================
// DADOS BASE
// - Estações de metrô: coordenadas reais (aproximadas).
// - Bairros: preço médio do m² e notas de segurança/qualidade são
//   ESTIMATIVAS INDICATIVAS para a demonstração. Substitua por fontes
//   oficiais (FipeZap, SSP-SP, GeoSampa) quando for evoluir o projeto.
// - Imóveis de demonstração: FICTÍCIOS, gerados automaticamente.
//   Imóveis reais: lista oficial da Caixa (js/imoveis_caixa.js, gerado por
//   scripts/importar_caixa.py). carregarImoveis() junta as fontes.
// =====================================================================

const LINHAS_METRO = {
  "1-Azul":     { cor: "#0455A1", estacoes: [
    ["Tucuruvi",-23.4800,-46.6035],["Parada Inglesa",-23.4878,-46.6087],["Jardim São Paulo",-23.4922,-46.6166],
    ["Santana",-23.5025,-46.6250],["Carandiru",-23.5090,-46.6248],["Portuguesa-Tietê",-23.5165,-46.6254],
    ["Armênia",-23.5254,-46.6290],["Tiradentes",-23.5310,-46.6320],["Luz",-23.5361,-46.6336],
    ["São Bento",-23.5441,-46.6339],["Sé",-23.5503,-46.6339],["Japão-Liberdade",-23.5555,-46.6358],
    ["São Joaquim",-23.5617,-46.6386],["Vergueiro",-23.5690,-46.6400],["Paraíso",-23.5755,-46.6407],
    ["Ana Rosa",-23.5813,-46.6385],["Vila Mariana",-23.5893,-46.6346],["Santa Cruz",-23.5990,-46.6367],
    ["Praça da Árvore",-23.6107,-46.6378],["Saúde",-23.6186,-46.6390],["São Judas",-23.6260,-46.6405],
    ["Conceição",-23.6355,-46.6412],["Jabaquara",-23.6461,-46.6413]]},
  "2-Verde":    { cor: "#007E5E", estacoes: [
    ["Vila Madalena",-23.5462,-46.6908],["Sumaré",-23.5507,-46.6776],["Clínicas",-23.5544,-46.6706],
    ["Consolação",-23.5577,-46.6608],["Trianon-Masp",-23.5614,-46.6559],["Brigadeiro",-23.5683,-46.6497],
    ["Paraíso",-23.5755,-46.6407],["Ana Rosa",-23.5813,-46.6385],["Chácara Klabin",-23.5926,-46.6293],
    ["Santos-Imigrantes",-23.5966,-46.6211],["Alto do Ipiranga",-23.6025,-46.6123],["Sacomã",-23.6013,-46.6025],
    ["Tamanduateí",-23.5937,-46.5895],["Vila Prudente",-23.5856,-46.5809]]},
  "3-Vermelha": { cor: "#EE372F", estacoes: [
    ["Palmeiras-Barra Funda",-23.5254,-46.6672],["Marechal Deodoro",-23.5338,-46.6564],["Santa Cecília",-23.5390,-46.6497],
    ["República",-23.5441,-46.6428],["Anhangabaú",-23.5477,-46.6393],["Sé",-23.5503,-46.6339],
    ["Pedro II",-23.5498,-46.6265],["Brás",-23.5474,-46.6155],["Bresser-Mooca",-23.5466,-46.6070],
    ["Belém",-23.5432,-46.5915],["Tatuapé",-23.5403,-46.5765],["Carrão",-23.5379,-46.5642],
    ["Penha",-23.5333,-46.5419],["Vila Matilde",-23.5317,-46.5310],["Guilhermina-Esperança",-23.5292,-46.5164],
    ["Patriarca",-23.5310,-46.5016],["Artur Alvim",-23.5404,-46.4846],["Corinthians-Itaquera",-23.5424,-46.4711]]},
  "4-Amarela":  { cor: "#FFD400", estacoes: [
    ["Luz",-23.5361,-46.6336],["República",-23.5441,-46.6428],["Higienópolis-Mackenzie",-23.5475,-46.6525],
    ["Paulista",-23.5554,-46.6620],["Oscar Freire",-23.5613,-46.6722],["Fradique Coutinho",-23.5664,-46.6842],
    ["Faria Lima",-23.5672,-46.6935],["Pinheiros",-23.5671,-46.7018],["Butantã",-23.5718,-46.7083],
    ["São Paulo-Morumbi",-23.5873,-46.7230],["Vila Sônia",-23.5992,-46.7363]]},
  "5-Lilás":    { cor: "#9B3894", estacoes: [
    ["Capão Redondo",-23.6595,-46.7681],["Campo Limpo",-23.6491,-46.7585],["Vila das Belezas",-23.6385,-46.7445],
    ["Giovanni Gronchi",-23.6435,-46.7343],["Santo Amaro",-23.6550,-46.7192],["Largo Treze",-23.6539,-46.7099],
    ["Adolfo Pinheiro",-23.6505,-46.7045],["Alto da Boa Vista",-23.6413,-46.6994],["Borba Gato",-23.6330,-46.6920],
    ["Brooklin",-23.6265,-46.6880],["Campo Belo",-23.6200,-46.6820],["Eucaliptos",-23.6098,-46.6680],
    ["Moema",-23.6020,-46.6625],["AACD-Servidor",-23.5978,-46.6522],["Hospital São Paulo",-23.5983,-46.6448],
    ["Santa Cruz",-23.5990,-46.6367],["Chácara Klabin",-23.5926,-46.6293]]},
};

// Lista única de estações (sem duplicar baldeações)
const ESTACOES = (() => {
  const mapa = new Map();
  for (const [linha, { cor, estacoes }] of Object.entries(LINHAS_METRO)) {
    for (const [nome, lat, lng] of estacoes) {
      if (!mapa.has(nome)) mapa.set(nome, { nome, lat, lng, linhas: [], cores: [] });
      mapa.get(nome).linhas.push(linha);
      mapa.get(nome).cores.push(cor);
    }
  }
  return [...mapa.values()];
})();

// nome, lat, lng, preço médio m² (R$), segurança (0-10), qualidade/infra (0-10)
const BAIRROS = [
  ["Jardins",        -23.5667,-46.6667, 18000, 8, 9],
  ["Itaim Bibi",     -23.5850,-46.6780, 19000, 8, 9],
  ["Vila Olímpia",   -23.5960,-46.6850, 16000, 8, 9],
  ["Pinheiros",      -23.5670,-46.6950, 15000, 7, 9],
  ["Vila Madalena",  -23.5530,-46.6900, 14000, 7, 8],
  ["Moema",          -23.6000,-46.6650, 16000, 8, 9],
  ["Vila Mariana",   -23.5890,-46.6350, 13000, 8, 9],
  ["Perdizes",       -23.5380,-46.6780, 13000, 8, 8],
  ["Higienópolis",   -23.5450,-46.6550, 14000, 7, 8],
  ["Brooklin",       -23.6200,-46.6880, 13500, 7, 8],
  ["Campo Belo",     -23.6230,-46.6700, 12500, 8, 8],
  ["Aclimação",      -23.5720,-46.6300, 10500, 7, 7],
  ["Saúde",          -23.6180,-46.6370, 11000, 8, 8],
  ["Ipiranga",       -23.5900,-46.6080,  9000, 6, 7],
  ["Mooca",          -23.5560,-46.5950,  9500, 6, 7],
  ["Tatuapé",        -23.5400,-46.5750, 10000, 7, 8],
  ["Santana",        -23.5000,-46.6290,  9500, 7, 7],
  ["Tucuruvi",       -23.4800,-46.6050,  7500, 6, 6],
  ["Barra Funda",    -23.5260,-46.6650, 10500, 6, 7],
  ["Lapa",           -23.5220,-46.7030, 10500, 6, 7],
  ["Butantã",        -23.5720,-46.7150,  9000, 6, 7],
  ["Morumbi",        -23.6000,-46.7200,  8500, 5, 6],
  ["Santo Amaro",    -23.6550,-46.7100,  8500, 5, 6],
  ["Jabaquara",      -23.6450,-46.6450,  8000, 5, 6],
  ["Vila Prudente",  -23.5850,-46.5800,  8000, 5, 6],
  ["Bela Vista",     -23.5580,-46.6450, 10000, 4, 7],
  ["Liberdade",      -23.5580,-46.6340,  9500, 5, 7],
  ["Centro",         -23.5440,-46.6390,  8000, 3, 6],
  ["Penha",          -23.5300,-46.5420,  7000, 5, 5],
  ["Itaquera",       -23.5400,-46.4650,  5500, 4, 5],
  ["Campo Limpo",    -23.6420,-46.7600,  5500, 4, 4],
  ["Capão Redondo",  -23.6650,-46.7750,  4500, 3, 4],
].map(([nome, lat, lng, m2, seguranca, qualidade]) => ({ nome, lat, lng, m2, seguranca, qualidade }));

// ---------- utilidades ----------
function distanciaKm(lat1, lng1, lat2, lng2) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Linhas consideradas na distância até o metrô (as outras não interessam)
const LINHAS_INTERESSE = ["1-Azul", "2-Verde", "4-Amarela"];

// Estação mais próxima de cada linha de interesse: { "1-Azul": { estacao, linhas, distanciaM }, ... }
function metroPorLinha(lat, lng) {
  const res = {};
  for (const linha of LINHAS_INTERESSE) {
    let melhor = null, dist = Infinity;
    for (const e of ESTACOES) {
      if (!e.linhas.includes(linha)) continue;
      const d = distanciaKm(lat, lng, e.lat, e.lng);
      if (d < dist) { dist = d; melhor = e; }
    }
    res[linha] = { estacao: melhor.nome, linhas: melhor.linhas, distanciaM: Math.round(dist * 1000) };
  }
  return res;
}

function estacaoMaisProxima(lat, lng) {
  let melhor = null, dist = Infinity;
  for (const e of ESTACOES) {
    const d = distanciaKm(lat, lng, e.lat, e.lng);
    if (d < dist) { dist = d; melhor = e; }
  }
  return { estacao: melhor, distanciaM: Math.round(dist * 1000) };
}

// Gerador pseudoaleatório com semente (os mesmos imóveis a cada carregamento)
function rng(semente) {
  return () => { semente = (semente * 1664525 + 1013904223) % 4294967296; return semente / 4294967296; };
}

// ---------- fotos ilustrativas (Unsplash, licença gratuita) ----------
const U = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=70`;
const FOTOS = {
  fachadaCasa: ["1570129477492-45c003edd2be","1600596542815-ffad4c1539a9","1598228723793-52759bba239c",
    "1580587771525-78b9dba3b914","1568605114967-8130f3a36994","1583608205776-bfd35f0d9f83",
    "1523217582562-09d0def993a6","1512917774080-9991f1c4c750","1605276374104-dee2a0ed3cd6"].map(U),
  fachadaPredio: ["1515263487990-61b07816b324","1612637968894-660373e23b03","1580041065738-e72023775cdc",
    "1619542402915-dcaf30e4e2a1","1479839672679-a46483c0e7c8","1545324418-cc1a3fa10c00",
    "1580216643062-cf460548a66a","1594484208280-efa00f96fc21","1624204386084-dd8c05e32226"].map(U),
  interior: ["1522708323590-d24dbb6b0267","1586023492125-27b2c045efd7","1484154218962-a197022b5858",
    "1493809842364-78817add7ffb","1502672260266-1c1ef2d93688","1583847268964-b28dc8f51f92",
    "1564078516393-cf04bd966897","1613575831056-0acd5da8f085","1585128792020-803d29415281",
    "1560448204-e02f11c3d0e2","1628592102751-ba83b0314276","1512918728675-ed5a9ecdebfd"].map(U),
};

// ---------- links para portais ----------
const slug = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
const SLUG_QUINTOANDAR = { "Jardins": "jardim-paulista" }; // exceções de nome no portal

function linksDoImovel(im) {
  const qa = SLUG_QUINTOANDAR[im.bairro] || slug(im.bairro);
  const termo = `${im.tipo.toLowerCase()} ${im.quartos} quartos à venda ${im.bairro} São Paulo`;
  return {
    quintoAndar: `https://www.quintoandar.com.br/comprar/imovel/${qa}-sao-paulo-sp-brasil`,
    busca: `https://www.google.com/search?q=${encodeURIComponent(termo)}`,
  };
}

// ---------- fonte 1: imóveis de demonstração (fictícios) ----------
function gerarImoveisDemo() {
  const r = rng(42);
  const ruas = ["Rua das Flores","Av. Brasil","Rua Augusta","Rua dos Pinheiros","Rua Harmonia","Av. Paulista",
    "Rua Bela Cintra","Rua Tabapuã","Rua Domingos de Morais","Rua Cardeal Arcoverde","Rua Tuiuti","Rua Voluntários da Pátria"];
  const imoveis = [];
  let id = 1;
  for (const b of BAIRROS) {
    const qtd = 8 + Math.floor(r() * 8);
    for (let i = 0; i < qtd; i++) {
      const lat = b.lat + (r() - 0.5) * 0.022;
      const lng = b.lng + (r() - 0.5) * 0.022;
      const tipo = r() < 0.35 ? "Casa" : "Apartamento";
      const area = Math.round(tipo === "Casa" ? 90 + r() * 260 : 35 + r() * 160);
      const m2 = Math.round(b.m2 * (0.75 + r() * 0.5));
      const quartos = Math.max(1, Math.min(5, Math.round(area / 45)));
      const metro = metroPorLinha(lat, lng);
      const fachadas = tipo === "Casa" ? FOTOS.fachadaCasa : FOTOS.fachadaPredio;
      const pick = (arr, n) => arr[(id * 7 + n * 5) % arr.length];
      const fotos = [pick(fachadas, 0), pick(FOTOS.interior, 0), pick(FOTOS.interior, 1), pick(FOTOS.interior, 2), pick(FOTOS.interior, 3)];
      imoveis.push({
        fotos,
        anuncioUrl: null, // com dados reais: link direto do anúncio
        id: `demo-${id++}`,
        titulo: `${tipo} ${quartos} quarto${quartos > 1 ? "s" : ""} — ${b.nome}`,
        tipo, bairro: b.nome, bairroExibicao: b.nome, lat, lng, area, quartos,
        vagas: Math.floor(r() * 3) + (tipo === "Casa" ? 1 : 0),
        endereco: `${ruas[Math.floor(r() * ruas.length)]}, ${Math.floor(r() * 2000) + 1}`,
        preco: Math.round((area * m2) / 1000) * 1000,
        precoM2: m2,
        metroPorLinha: metro,
        mobiliado: r() < 0.3,
        fonte: "Demonstração", ficticio: true,
      });
      imoveis[imoveis.length - 1].links = linksDoImovel(imoveis[imoveis.length - 1]);
    }
  }
  return imoveis;
}

// ---------- fonte 2: imóveis reais da Caixa ----------
function bairroMaisProximo(lat, lng) {
  let melhor = BAIRROS[0], dist = Infinity;
  for (const b of BAIRROS) {
    const d = distanciaKm(lat, lng, b.lat, b.lng);
    if (d < dist) { dist = d; melhor = b; }
  }
  return melhor;
}

function prepararImoveisCaixa() {
  if (typeof IMOVEIS_CAIXA === "undefined") return [];
  return IMOVEIS_CAIXA.map((c) => {
    const regiao = bairroMaisProximo(c.lat, c.lng);
    const qtd = c.quartos ? ` ${c.quartos} quarto${c.quartos > 1 ? "s" : ""}` : "";
    return {
      ...c,
      id: `caixa-${c.id}`,
      numeroCaixa: c.id,
      titulo: `${c.tipo}${qtd} — ${c.bairroOriginal}`,
      bairro: regiao.nome,            // região de referência (notas de segurança/qualidade/m²)
      bairroExibicao: c.bairroOriginal,
      precoM2: c.area > 0 ? Math.round(c.preco / c.area) : null,
      metroPorLinha: metroPorLinha(c.lat, c.lng),
      mobiliado: null, // a lista da Caixa não informa
      links: linksDoImovel({ ...c, bairro: regiao.nome }),
      ficticio: false,
    };
  });
}

// Ponto único de carga de dados: junta todas as fontes
async function carregarImoveis() {
  return [...prepararImoveisCaixa(), ...gerarImoveisDemo()];
}
