# 🏠 Imóveis em São Paulo

[![Testes](https://github.com/lucaslsf11/imoveis-sao-paulo/actions/workflows/testes.yml/badge.svg)](https://github.com/lucaslsf11/imoveis-sao-paulo/actions/workflows/testes.yml)
[![Atualizar dados](https://github.com/lucaslsf11/imoveis-sao-paulo/actions/workflows/atualizar-dados.yml/badge.svg)](https://github.com/lucaslsf11/imoveis-sao-paulo/actions/workflows/atualizar-dados.yml)

### 👉 [Abrir o mapa](https://lucaslsf11.github.io/imoveis-sao-paulo/)

Mapa interativo para encontrar **imóveis à venda na cidade de São Paulo** perto do metrô e em lugares realmente seguros, com até R$ 1,5 milhão.

![Captura de tela do mapa](docs/captura.jpg)

Os imóveis são **reais**: vêm da lista oficial de venda da **Caixa Econômica Federal** (leilões, licitações e venda direta). A segurança de cada ponto da cidade é calculada a partir dos **boletins de ocorrência da SSP-SP**, com os 12 meses mais recentes.

---

## ✨ O que dá para fazer

- **Ver cada imóvel no mapa**, com pin colorido pela nota (verde = ótimo, vermelho = fraco).
- **Filtrar** por:
  - preço (até R$ 1,5 milhão);
  - tipo, quartos e região;
  - distância até o metrô, considerando só as linhas **1-Azul, 2-Verde e 4-Amarela**;
  - nível de segurança (esconder lugares perigosos).
- **Abrir os detalhes** do imóvel:
  - foto, preço, valor de avaliação e desconto, quartos, vagas, área e modalidade de venda;
  - estação mais próxima e o bloco de segurança, que diz quantos roubos, furtos e homicídios houve ali perto e **por que** o lugar recebeu aquele nível.
- **Ir direto para a Caixa** e fazer proposta, ou buscar imóveis parecidos no QuintoAndar e no Google.
- **Mapa de calor da criminalidade**: pinta só os lugares realmente perigosos para os padrões de SP. Clique em qualquer ponto do mapa para ver o nível daquele local.
- Ruas em tons de roxo, para as linhas de metrô (inclusive a amarela) se destacarem.
- Painéis em modo escuro, com o mapa claro.

## 🛡️ Como a segurança é calculada

Roubo existe em toda São Paulo, então a pergunta certa é: **quanto a mais que o normal da cidade?**

Para cada ponto, contam-se os **roubos num raio de 500 m nos últimos 12 meses** e compara-se com a **mediana da cidade**, o local típico de SP (hoje, 54 roubos por ano).

| Nível | Regra | Parcela da cidade |
|---|---|---:|
| 🔴 1 Muito perigoso | 6× a mediana ou mais (quase 1 roubo por dia por perto) | 2% |
| 🟠 2 Perigoso | 3× a 6×, **ou** 4+ homicídios/latrocínios num raio de 1 km | 10% |
| 🟡 3 Atenção | 1,5× a 3× | 18% |
| 🟢 4 Seguro | 0,5× a 1,5× (normal da cidade) | 53% |
| 🟢 5 Muito seguro | menos da metade da mediana | 17% |

Furto (sem violência) aparece nos detalhes, mas não muda o nível. A análise completa, com a comparação entre bairros considerados seguros (Moema, Perdizes) e os com mais crimes (Sé, República, Paulista), está em **[docs/analise-seguranca.md](docs/analise-seguranca.md)**.

## 🚀 Como rodar

Precisa só de **Python 3** (o site é estático: HTML, CSS e JavaScript).

```bash
git clone https://github.com/lucaslsf11/imoveis-sao-paulo.git
cd imoveis-sao-paulo
python -m http.server 8765
```

Abra **http://localhost:8765** no navegador.

Os dados já processados (`js/imoveis_caixa.js` e `js/criminalidade.js`) estão no repositório, então o mapa funciona sem baixar nada.

## 🔄 Atualizar os dados

**Automático**, em duas partes:

- **Criminalidade (SSP-SP):** o GitHub Actions ([`atualizar-dados.yml`](.github/workflows/atualizar-dados.yml)) roda toda segunda-feira às 7h (Brasília), baixa as planilhas novas, roda os testes e publica. O site no GitHub Pages se atualiza sozinho. Para rodar na hora: aba **Actions → Atualizar dados → Run workflow**.
- **Imóveis (Caixa):** o site da Caixa recusa downloads vindos dos servidores do GitHub (HTTP 403). Por isso essa parte roda no computador, com `python scripts/atualizar_dados.py --pular-ssp --minimo-dias 7`, que só atualiza se a última atualização tiver uma semana ou mais, e depois é enviada com `git push`.

**Manual**, no seu computador:

```bash
pip install python-calamine     # leitor das planilhas da SSP
python scripts/atualizar_dados.py                  # ou: --minimo-dias 7 (só se passou 1 semana)
```

O script:

1. baixa a lista atual de imóveis da Caixa (SP) e localiza os endereços novos no mapa, via OpenStreetMap/Nominatim, com cache em `dados_brutos/geocache.json`;
2. verifica se a SSP-SP publicou planilhas novas (`SPDadosCriminais_<ano>.xlsx`, cerca de 150–200 MB cada) e só baixa se mudaram, retomando o download se a conexão cair;
3. recalcula a grade de criminalidade e os níveis dos últimos 12 meses;
4. grava a data da atualização, que aparece no topo do painel.

A Caixa muda a lista quase todo dia e a SSP publica os dados mensalmente, por isso **uma atualização por semana** é suficiente.

Para refazer a tabela por distrito (96 distritos, com população do Censo 2022):

```bash
python scripts/analisar_distritos.py
```

## 🧪 Testes

```bash
python -m unittest discover tests      # importação da Caixa e da SSP (Python)
node tests/rodar_testes_node.js        # lógica do mapa (JavaScript)
```

A lógica do mapa (filtros, nota, metrô, níveis de segurança, mapa de calor, cores das ruas) também pode ser testada no navegador: com o servidor ligado, abra **http://localhost:8765/tests/testes.html**. Os dois conjuntos rodam no GitHub Actions a cada envio ([`testes.yml`](.github/workflows/testes.yml)).

## 📁 Estrutura

```
index.html                 página do mapa
css/estilo.css             visual (painéis escuros, pins, legenda)
js/
  dados.js                 linhas e estações do metrô, regiões, links
  logica.js                regras puras: nota, filtros, segurança, mapa de calor
  app.js                   mapa (Leaflet + MapLibre), lista, detalhes
  imoveis_caixa.js         gerado: imóveis da Caixa com coordenadas
  criminalidade.js         gerado: grade de crimes de 250 m + níveis
  atualizacao.js           gerado: data da última atualização
scripts/
  atualizar_dados.py       atualização completa (semanal)
  importar_caixa.py        lê o CSV da Caixa e geocodifica
  importar_criminalidade.py  lê as planilhas da SSP e calcula os níveis
  analisar_distritos.py    estatísticas por distrito
tests/                     testes Python e página de testes JS
docs/analise-seguranca.md  análise completa do critério de segurança
.github/workflows/         testes a cada envio + atualização semanal
```

## 📚 Fontes de dados

| Dado | Fonte |
|---|---|
| Imóveis à venda | [Caixa — Lista de imóveis SP](https://venda-imoveis.caixa.gov.br/sistema/download-lista.asp) |
| Boletins de ocorrência | [SSP-SP — Transparência / SP Dados](https://www.ssp.sp.gov.br/estatistica/consultas) |
| Limites dos distritos | [GeoSampa](https://geosampa.prefeitura.sp.gov.br), via [codigourbano/distritos-sp](https://github.com/codigourbano/distritos-sp) |
| População por distrito | Prefeitura de SP — Censo 2022 (Infocidade) |
| Mapa base | [OpenFreeMap](https://openfreemap.org) / © [OpenStreetMap](https://www.openstreetmap.org/copyright) |
| Endereços → coordenadas | [Nominatim](https://nominatim.org) (OpenStreetMap) |

## ⚠️ Limitações

- **Disponibilidade.** Confira na página da Caixa se o imóvel ainda está à venda, e leia as condições do edital.
- **Foto.** A Caixa disponibiliza só uma foto por imóvel.
- **Imóveis sem dado de vaga ou mobília.** A lista nem sempre informa vagas e quase nunca diz se o imóvel é mobiliado; nesses casos o painel mostra "não consta".
- **Localização aproximada.** Alguns imóveis ficam no centro da rua ou do bairro, quando o endereço exato não foi encontrado; o painel indica a precisão.
- **Crimes não registrados.** A segurança só considera crimes com boletim de ocorrência e coordenadas. Veja as limitações em [docs/analise-seguranca.md](docs/analise-seguranca.md).
- **Dados de exemplo.** O filtro "Demonstração" mostra imóveis fictícios gerados para testar a interface.

---

Projeto pessoal, sem relação com a Caixa, a SSP-SP ou o QuintoAndar.
