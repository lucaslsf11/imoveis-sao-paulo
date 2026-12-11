// =====================================================================
// APP: mapa, filtros e lista de resultados
// =====================================================================

const fmtBRL = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const bairroPorNome = Object.fromEntries(BAIRROS.map((b) => [b.nome, b]));
const $ = (id) => document.getElementById(id);
const PRECO_TETO = 1500000; // imóveis acima disso nunca aparecem

const TEM_CRIMES = typeof CRIMES !== "undefined";
const fmtInt = (n) => Math.round(n).toLocaleString("pt-BR");

const corNota = (n) => (n >= 75 ? "#1a9850" : n >= 60 ? "#66bd63" : n >= 45 ? "#f4a024" : "#d73027");

// ---------- mapa ----------
const mapa = L.map("mapa", { zoomControl: true }).setView([-23.57, -46.65], 12);
// Mapa base vetorial (OpenFreeMap) com ruas e avenidas em ROXO, para a linha
// Amarela do metrô não se confundir com as vias. Se falhar, usa o mapa padrão do OSM.
const ATRIBUICAO = '<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
(async () => {
  try {
    const estilo = await fetch("https://tiles.openfreemap.org/styles/bright").then((r) => r.json());
    pintarViasDeRoxo(estilo);
    L.maplibreGL({ style: estilo, attribution: ATRIBUICAO }).addTo(mapa);
  } catch (e) {
    console.warn("Mapa vetorial indisponível, usando o padrão do OSM", e);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', maxZoom: 19,
    }).addTo(mapa);
  }
})();

// Camada: linhas e estações de metrô (só as linhas de interesse)
const camadaMetro = L.layerGroup().addTo(mapa);
for (const nome of LINHAS_INTERESSE) {
  const { cor, estacoes } = LINHAS_METRO[nome];
  L.polyline(estacoes.map(([, lat, lng]) => [lat, lng]), { color: cor, weight: 5, opacity: 0.85 })
    .bindTooltip(`Linha ${nome}`).addTo(camadaMetro);
}
for (const e of ESTACOES.filter((e) => e.linhas.some((l) => LINHAS_INTERESSE.includes(l)))) {
  const linhas = e.linhas.filter((l) => LINHAS_INTERESSE.includes(l));
  L.circleMarker([e.lat, e.lng], { radius: 5, color: "#fff", weight: 2, fillColor: LINHAS_METRO[linhas[0]].cor, fillOpacity: 1 })
    .bindTooltip(`🚇 ${e.nome} (${linhas.join(", ")})`).addTo(camadaMetro);
}

// Camada: MAPA DE CALOR da criminalidade (dados da SSP-SP). Só pinta os locais com 3× ou mais
// os roubos de um local típico da cidade, ou com violência letal alta (ver pontosMapaDeCalor).
let camadaPerigo = L.layerGroup();
if (TEM_CRIMES) {
  const pontos = pontosMapaDeCalor(CRIMES);
  camadaPerigo = L.heatLayer(pontos, {
    max: 0.6, minOpacity: 0, maxZoom: 0, // maxZoom 0 = mesma intensidade em qualquer zoom
    gradient: { 0.15: "#fee08b", 0.4: "#fdae61", 0.65: "#f46d43", 0.85: "#d73027", 1: "#a50026" },
  });
  // o raio acompanha o zoom para a mancha cobrir sempre ~400 m no terreno
  const ajustarRaio = () => {
    const mPorPixel = 156543.03 * Math.cos((mapa.getCenter().lat * Math.PI) / 180) / 2 ** mapa.getZoom();
    const r = Math.max(6, Math.min(120, 330 / mPorPixel));
    camadaPerigo.setOptions({ radius: r, blur: r * 0.9 });
  };
  mapa.on("zoomend", ajustarRaio);
  ajustarRaio();
  camadaPerigo.addTo(mapa);

  // clique em qualquer ponto do mapa mostra a segurança daquele local
  mapa.on("click", (e) => {
    const a = avaliarLocal(e.latlng.lat, e.latlng.lng, CRIMES), n = a.nivel;
    L.popup().setLatLng(e.latlng).setContent(
      `<b>${n <= 2 ? "⚠ " : ""}${NIVEIS[n].nome}</b> (nível ${n} de 5)<br>` +
      `${fmtInt(a.roubos)} roubos em 500 m nos últimos 12 meses — <b>${fmtVezes(a.vezesMediana)} a média da cidade</b><br>` +
      `${fmtInt(a.furtos)} furtos · ${a.graves1km} homicídios/latrocínios em 1 km`).openOn(mapa);
  });
}

const legenda = L.control({ position: "bottomright" });
legenda.onAdd = () => {
  const d = L.DomUtil.create("div", "legenda");
  d.innerHTML = "<b>Nota do imóvel</b><br>" +
    [["#1a9850", "75+ ótimo"], ["#66bd63", "60–74 bom"], ["#f4a024", "45–59 médio"], ["#d73027", "< 45 fraco"]]
      .map(([c, t]) => `<i style="background:${c}"></i>${t}`).join("<br>") +
    `<br><b>Criminalidade</b><div class="barra-calor"></div><div class="barra-rotulos"><span>média</span><span>muito perigoso</span></div>`;
  return d;
};
legenda.addTo(mapa);

const camadaImoveis = L.layerGroup().addTo(mapa);
const marcadores = new Map();

// ---------- estado ----------
let IMOVEIS = [];
const FOTO_PADRAO = "data:image/svg+xml;utf8," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="260"><rect width="100%" height="100%" fill="#e4e7eb"/>' +
  '<text x="50%" y="50%" font-family="sans-serif" font-size="16" fill="#7b8794" text-anchor="middle">Sem foto disponível</text></svg>');
const fmtM2 = (v) => (v ? `${fmtBRL(v)}/m²` : "m² n/d");
const fmtArea = (a) => (a ? `${a} m²` : "área n/d");

function lerFiltros() {
  return {
    fonte: $("f-fonte").value,
    busca: $("f-busca").value.trim().toLowerCase(),
    precoMin: Number($("f-preco-min").value) || 0,
    precoMax: Math.min(Number($("f-preco-max").value), PRECO_TETO),
    tipo: $("f-tipo").value,
    quartos: Number($("f-quartos").value),
    bairro: $("f-bairro").value,
    metro: Number($("f-metro").value),
    segMin: Number($("f-seg").value),
    ordem: $("f-ordem").value,
    linhas: [...document.querySelectorAll(".f-linha:checked")].map((c) => c.value),
  };
}

// Estação mais próxima considerando só as linhas marcadas no filtro
function aplicarMetro(linhas) {
  for (const im of IMOVEIS) {
    Object.assign(im, melhorMetro(im.metroPorLinha, linhas));
    im.nota = calcularNota(im, bairroPorNome[im.bairro], im.nivelSeg);
  }
}
const fmtDist = (m) => (m === Infinity ? "" : ` ${m} m`);

function filtrar(f) {
  aplicarMetro(f.linhas);
  const lista = IMOVEIS.filter((im) => passaFiltros(im, f));
  const ordens = {
    nota: (a, b) => b.nota - a.nota,
    preco: (a, b) => a.preco - b.preco,
    m2: (a, b) => (a.precoM2 || Infinity) - (b.precoM2 || Infinity),
    metro: (a, b) => a.distanciaMetroM - b.distanciaMetroM,
    desconto: (a, b) => (b.desconto || 0) - (a.desconto || 0),
    seguranca: (a, b) => (b.nivelSeg || 0) - (a.nivelSeg || 0) || b.nota - a.nota,
  };
  return lista.sort(ordens[f.ordem]);
}

// ---------- painel de detalhes (fotos + informações + links) ----------
let fotoAtual = 0, imovelAberto = null;
const miniatura = (u) => u.replace("w=900", "w=160");

function mostrarFoto(i) {
  const fotos = imovelAberto.fotos;
  fotoAtual = (i + fotos.length) % fotos.length;
  $("foto-principal").src = fotos[fotoAtual];
  $("foto-contador").textContent = `${fotoAtual + 1} / ${fotos.length}`;
  document.querySelectorAll("#miniaturas img").forEach((img, k) => img.classList.toggle("ativa", k === fotoAtual));
}

function abrirDetalhe(im) {
  imovelAberto = im;
  const b = bairroPorNome[im.bairro];
  const variasFotos = im.fotos.length > 1;
  $("miniaturas").innerHTML = variasFotos
    ? im.fotos.map((u, k) => `<img src="${miniatura(u)}" data-k="${k}" alt="Miniatura ${k + 1}" />`).join("") : "";
  $("miniaturas").hidden = !variasFotos;
  document.querySelectorAll(".nav-foto, #foto-contador").forEach((el) => (el.hidden = !variasFotos));
  document.querySelector(".selo-ilustrativa").hidden = !im.ficticio;
  mostrarFoto(0);

  const real = !im.ficticio;
  const linhasCaixa = real ? `
      <tr><td>Valor de avaliação</td><td>${fmtBRL(im.avaliacao)}${im.desconto > 0 ? ` <b class="desconto">−${im.desconto.toFixed(0)}%</b>` : ""}</td></tr>
      <tr><td>Modalidade</td><td>${im.modalidade}</td></tr>
      <tr><td>Aceita financiamento</td><td>${im.financiamento ? "Sim" : "Não"}</td></tr>
      <tr><td>Nº do imóvel (Caixa)</td><td>${im.numeroCaixa}</td></tr>
      <tr><td>Precisão do local no mapa</td><td>${im.precisaoLocal === "endereço" ? "endereço exato" : `aproximada (${im.precisaoLocal})`}</td></tr>` : "";
  $("detalhe-conteudo").innerHTML = `
    <div class="det-fonte ${real ? "real" : ""}">${real ? "✔ Anúncio real · Caixa Econômica Federal" : "Demonstração · imóvel fictício"}</div>
    <div class="det-topo">
      <div>
        <div class="det-preco">${fmtBRL(im.preco)}</div>
        <h2>${im.titulo}</h2>
        <div class="det-end">${im.endereco} · ${im.bairroExibicao}, São Paulo</div>
      </div>
      <div class="nota grande" style="background:${corNota(im.nota)}">${im.nota}</div>
    </div>
    <div class="det-caract">
      <div><span class="ico">🛏️</span><b>${im.quartos ? im.quartos : "—"}</b><small>${im.quartos ? (im.quartos > 1 ? "quartos" : "quarto") : "quartos não informados"}</small></div>
      <div><span class="ico">🚗</span><b>${im.vagas ? "Sim" : (real ? "—" : "Não")}</b><small>${im.vagas ? `${im.vagas} vaga(s) de garagem` : (real ? "vaga não consta" : "sem vaga")}</small></div>
      <div><span class="ico">🛋️</span><b>${im.mobiliado === true ? "Sim" : im.mobiliado === false ? "Não" : "—"}</b><small>${im.mobiliado == null ? "mobília não informada" : "mobiliado"}</small></div>
      <div><span class="ico">📐</span><b>${im.area || "—"}</b><small>${im.area ? "m²" : "área não informada"}</small></div>
    </div>
    ${blocoSeguranca(im)}
    <div class="det-chips"><span>🚇 ${im.estacao}${fmtDist(im.distanciaMetroM)}</span></div>
    <table class="det-tabela">
      ${linhasCaixa}
      <tr><td>Preço/m²</td><td>${fmtM2(im.precoM2)} <small>(média de ${b.nome}: ${fmtBRL(b.m2)})</small></td></tr>
      <tr><td>Linhas do metrô</td><td>${im.estacaoLinhas.join(", ") || "—"}</td></tr>
      <tr><td>Qualidade da região (${b.nome})</td><td>${b.qualidade}/10 <small>(estimativa)</small></td></tr>
    </table>
    ${real ? `<p class="det-desc">${im.descricao}</p>` : ""}
    <div class="det-links">
      ${im.anuncioUrl ? `<a class="botao primario" href="${im.anuncioUrl}" target="_blank" rel="noopener">Ver na Caixa e fazer proposta ↗</a>` : ""}
      <a class="botao ${im.anuncioUrl ? "" : "primario"}" href="${im.links.quintoAndar}" target="_blank" rel="noopener">Outros imóveis em ${b.nome} no QuintoAndar ↗</a>
      <a class="botao" href="${im.links.busca}" target="_blank" rel="noopener">Buscar imóveis parecidos no Google ↗</a>
    </div>
    <p class="aviso">${real
      ? "Dados da lista oficial da Caixa. Confira disponibilidade, edital e condições na página da Caixa antes de comprar. A segurança vem dos boletins de ocorrência da SSP-SP."
      : "Este imóvel é fictício (demonstração) e as fotos são ilustrativas."}</p>`;
  $("detalhe").hidden = false;
}

function seloSeguranca(n) {
  if (!n) return "";
  return `<span class="selo-seg n${n}">${n <= 2 ? "⚠ " : ""}${NIVEIS[n].nome}</span>`;
}

function fmtVezes(x) {
  return x < 0.95 ? `${Math.round(x * 100)}% d` : `${x.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}×`;
}

function blocoSeguranca(im) {
  if (!im.nivelSeg) return `<div class="seg-bloco"><b>Segurança:</b> dados da SSP-SP ainda não carregados.</div>`;
  const n = im.nivelSeg, c = im.crimes, med = CRIMES.mediana;
  const vezes = `${fmtVezes(c.vezesMediana)}${c.vezesMediana < 0.95 ? "a" : ""} média`;
  const porque = c.motivo === "homicidios"
    ? `Tem poucos roubos (${vezes} da cidade), mas registrou <b>${c.graves1km} homicídios ou latrocínios num raio de 1 km</b> em 12 meses — violência letal entre as 5% mais altas de São Paulo.`
    : {
      1: `Tem <b>${vezes}</b> de roubos de um local típico de São Paulo (${med}/ano): quase 1 roubo por dia a até 500 m. É dos ~2% de locais mais perigosos da cidade.`,
      2: `Tem <b>${vezes}</b> de roubos de um local típico de São Paulo (${med}/ano). Risco claramente acima do normal da cidade.`,
      3: `Tem <b>${vezes}</b> de roubos de um local típico de São Paulo (${med}/ano): um pouco acima do normal. Comum em bairros de classe média com comércio.`,
      4: `Tem <b>${vezes}</b> de roubos de um local típico de São Paulo (${med}/ano): dentro do normal da cidade.`,
      5: `Tem <b>${vezes}</b> de roubos de um local típico de São Paulo (${med}/ano): menos da metade. Dos locais mais tranquilos da cidade.`,
    }[n];
  return `<div class="seg-bloco n${n}">
      <div class="seg-topo">${seloSeguranca(n)}<span class="seg-nivel">nível ${n} de 5</span></div>
      <div class="seg-numeros">
        <div><b>${fmtInt(c.roubos)}</b><small>roubos (500 m)</small></div>
        <div><b>${fmtInt(c.furtos)}</b><small>furtos (500 m)</small></div>
        <div><b>${c.graves1km}</b><small>homicídios e latrocínios (1 km)</small></div>
      </div>
      <p>${porque}</p>
      <p class="seg-nota">Últimos 12 meses, boletins de ocorrência da SSP-SP. Furto (sem violência) aparece, mas não muda o nível.</p>
    </div>`;
}

function fecharDetalhe() { $("detalhe").hidden = true; imovelAberto = null; }

function iconePin(im) {
  return L.divIcon({
    className: "", iconSize: [30, 30], iconAnchor: [15, 30],
    html: `<div class="pin ${im.ficticio ? "demo" : ""} ${im.nivelSeg && im.nivelSeg <= 2 ? "perigo" : ""}" style="background:${corNota(im.nota)}"><span>${im.nota}</span></div>`,
  });
}

function render() {
  const f = lerFiltros();
  $("v-metro").textContent = f.metro >= 3000 ? "sem limite" : `${f.metro} m`;
  $("v-preco").textContent = `até ${fmtBRL(f.precoMax)}`;

  const resultado = filtrar(f);
  camadaImoveis.clearLayers();
  marcadores.clear();

  for (const im of resultado) {
    const m = L.marker([im.lat, im.lng], { icon: iconePin(im) })
      .bindTooltip(`${fmtBRL(im.preco)} · ${im.tipo} ${fmtArea(im.area)}` +
        (im.nivelSeg ? `<br>${im.nivelSeg <= 2 ? "⚠ " : ""}Segurança: ${NIVEIS[im.nivelSeg].nome}` : ""), { direction: "top", offset: [0, -28] });
    m.on("click", () => destacar(im.id, false));
    m.addTo(camadaImoveis);
    marcadores.set(im.id, m);
  }

  $("contador").textContent = `${resultado.length} imóvel(is) encontrado(s)`;
  $("lista").innerHTML = resultado.map((im) => `
    <li data-id="${im.id}">
      <img class="thumb" src="${miniatura(im.fotos[0])}" alt="" loading="lazy" />
      <div class="info">
        <div class="preco">${fmtBRL(im.preco)} <span class="nota-mini" style="background:${corNota(im.nota)}">${im.nota}</span>
          ${im.desconto > 0 ? `<span class="desconto">−${im.desconto.toFixed(0)}%</span>` : ""}</div>
        <div class="titulo">${im.titulo} ${seloSeguranca(im.nivelSeg)}</div>
        <div class="det">${fmtArea(im.area)}${im.quartos ? ` · ${im.quartos} qto` : ""}${im.vagas ? ` · ${im.vagas} vaga` : ""} · ${fmtM2(im.precoM2)} · 🚇 ${im.estacao}${fmtDist(im.distanciaMetroM)}</div>
      </div>
    </li>`).join("");
}

function destacar(id, centralizar = true) {
  document.querySelectorAll("#lista li").forEach((li) => li.classList.toggle("ativo", li.dataset.id === id));
  const li = document.querySelector(`#lista li[data-id="${id}"]`);
  if (li && !centralizar) li.scrollIntoView({ block: "nearest", behavior: "smooth" });
  const m = marcadores.get(id);
  if (m && centralizar) mapa.setView(m.getLatLng(), Math.max(mapa.getZoom(), 15));
  const im = IMOVEIS.find((x) => x.id === id);
  if (im) abrirDetalhe(im);
}

// ---------- eventos ----------
$("lista").addEventListener("click", (e) => {
  const li = e.target.closest("li");
  if (li) destacar(li.dataset.id);
});
// foto que não carrega (ex.: imóvel sem foto na Caixa) → imagem padrão
document.addEventListener("error", (e) => {
  if (e.target.tagName === "IMG" && e.target.src !== FOTO_PADRAO) e.target.src = FOTO_PADRAO;
}, true);
$("fechar-detalhe").addEventListener("click", fecharDetalhe);
$("foto-ant").addEventListener("click", () => mostrarFoto(fotoAtual - 1));
$("foto-prox").addEventListener("click", () => mostrarFoto(fotoAtual + 1));
$("miniaturas").addEventListener("click", (e) => { if (e.target.dataset.k) mostrarFoto(Number(e.target.dataset.k)); });
document.addEventListener("keydown", (e) => {
  if (!imovelAberto) return;
  if (e.key === "Escape") fecharDetalhe();
  if (e.key === "ArrowLeft") mostrarFoto(fotoAtual - 1);
  if (e.key === "ArrowRight") mostrarFoto(fotoAtual + 1);
});
document.querySelectorAll(".filtros input, .filtros select").forEach((el) => {
  if (el.type === "checkbox") return;
  el.addEventListener("input", render);
});
$("f-bairro").addEventListener("change", () => {
  const b = bairroPorNome[$("f-bairro").value];
  if (b) mapa.setView([b.lat, b.lng], 14);
});
$("limpar").addEventListener("click", () => {
  ["f-busca", "f-preco-min", "f-tipo", "f-bairro"].forEach((id) => ($(id).value = ""));
  $("f-preco-max").value = PRECO_TETO;
  document.querySelectorAll(".f-linha").forEach((c) => (c.checked = true));
  $("f-quartos").value = "0"; $("f-metro").value = 3000; $("f-seg").value = "0"; $("f-ordem").value = "nota";
  mapa.setView([-23.57, -46.65], 12);
  render();
});
$("c-metro").addEventListener("change", (e) => (e.target.checked ? camadaMetro.addTo(mapa) : camadaMetro.remove()));
$("c-perigo").addEventListener("change", (e) => (e.target.checked ? camadaPerigo.addTo(mapa) : camadaPerigo.remove()));
document.querySelectorAll(".f-linha").forEach((c) => c.addEventListener("change", render));

// ---------- inicialização ----------
(async () => {
  for (const b of [...BAIRROS].sort((a, b) => a.nome.localeCompare(b.nome))) {
    $("f-bairro").insertAdjacentHTML("beforeend", `<option>${b.nome}</option>`);
  }
  IMOVEIS = await carregarImoveis();
  if (TEM_CRIMES) {
    for (const im of IMOVEIS) {
      im.crimes = avaliarLocal(im.lat, im.lng, CRIMES);
      im.nivelSeg = im.crimes.nivel;
    }
    const fmtData = (d) => d.split("-").reverse().join("/");
    const lim = CRIMES.limites, pct = (n) => `${Math.round(CRIMES.niveis[n].fracao * 100)}% da cidade`;
    const faixa = {
      1: `${fmtInt(lim[0])}+ roubos/ano (6× a média ou mais)`,
      2: `${fmtInt(lim[1])}–${fmtInt(lim[0] - 1)} roubos (3× a 6×) ou ${CRIMES.homicidiosAlerta}+ homicídios em 1 km`,
      3: `${fmtInt(lim[2])}–${fmtInt(lim[1] - 1)} roubos (1,5× a 3×)`,
      4: `${fmtInt(lim[3])}–${fmtInt(lim[2] - 1)} roubos (perto da média)`,
      5: `menos de ${fmtInt(lim[3])} roubos (metade da média)`,
    };
    $("seg-explica").innerHTML =
      `<li class="fonte-dados">Conta os <b>roubos</b> num raio de 500 m em 12 meses e compara com o local típico de SP (mediana: ${CRIMES.mediana} roubos/ano). Roubo é o crime com violência ou ameaça; furto não entra no nível.</li>` +
      [1, 2, 3, 4, 5].map((n) => `<li>${seloSeguranca(n)} <span>${faixa[n]} · ${pct(n)}</span></li>`).join("") +
      `<li class="fonte-dados">O mapa de calor só pinta os níveis 1 e 2. Análise completa em docs/analise-seguranca.md.</li>` +
      `<li class="fonte-dados">Fonte: boletins de ocorrência da SSP-SP, ${fmtData(CRIMES.periodo.inicio)} a ${fmtData(CRIMES.periodo.fim)}.</li>`;
  }
  {
    const d = (s) => (s ? new Date(s).toLocaleDateString("pt-BR") : "—");
    const imoveis = typeof ATUALIZACAO !== "undefined" ? ATUALIZACAO.imoveis : null;
    const crimes = TEM_CRIMES ? CRIMES.geradoEm || (typeof ATUALIZACAO !== "undefined" && ATUALIZACAO.crimes) : null;
    $("atualizado").textContent = `Dados atualizados: imóveis ${d(imoveis)} · crimes ${d(crimes)}`;
  }

  // tipos de imóvel a partir dos dados
  const tipos = [...new Set(IMOVEIS.map((im) => im.tipo))].sort();
  $("f-tipo").innerHTML = `<option value="">Todos</option>` + tipos.map((t) => `<option>${t}</option>`).join("");

  // sem dados da Caixa ainda → mostra a demonstração
  const temCaixa = IMOVEIS.some((im) => im.fonte === "Caixa");
  $("f-fonte").value = temCaixa ? "Caixa" : "Demonstração";
  render();
})();
