# O que torna um lugar perigoso em São Paulo?

Esta análise usa os dados reais da SSP-SP: **todos os boletins de ocorrência com localização** registrados na capital entre **31/10/2025 e 31/10/2026**. São 86.133 roubos, 240.750 furtos e 372 homicídios dolosos e latrocínios.

Ela foi feita para responder a uma pergunta: como saber se um lugar é perigoso quando há roubo em toda a cidade? A régua não pode ser "tem roubo ou não". Ela tem que ser **quanto a mais que o normal de São Paulo**.

Scripts: [`scripts/importar_criminalidade.py`](../scripts/importar_criminalidade.py) (grade e níveis) e [`scripts/analisar_distritos.py`](../scripts/analisar_distritos.py) (tabela dos 96 distritos).

---

## 1. Três formas de medir, e por que duas enganam

| Medida | Problema |
|---|---|
| **Total de crimes por distrito** | Distritos grandes e populosos (Grajaú, 385 mil hab.) parecem perigosos só por serem grandes. |
| **Crimes por habitante** (o "por 100 mil" dos jornais) | A Sé tem 24 mil moradores, mas centenas de milhares de pessoas passam por lá todo dia. Na Sé dá 72 roubos por mil moradores; em Moema, 12,8. O número infla regiões de passagem e não diz o risco de quem anda na rua. |
| **Crimes por área ao redor do ponto** ✅ | É o que importa para quem mora: quantos roubos acontecem a até 500 m de casa, no caminho para o metrô, a padaria e o ponto de ônibus. **É a medida usada no mapa.** |

## 2. A régua: o local típico de São Paulo

A cidade foi dividida em células de 250 m. Para cada célula, contei os roubos num raio de 500 m (cerca de 0,8 km²) em 12 meses.

- **Mediana da cidade: 54 roubos por ano.** É o "local típico": metade da cidade tem mais que isso, metade tem menos. Na prática, cerca de um roubo por semana perto de casa. **Esse é o normal de São Paulo.**
- A distribuição é muito concentrada:

| Quantos roubos (raio de 500 m, 12 meses) | Parcela da cidade |
|---|---|
| 2× a mediana (108+) | 16% dos locais |
| 4× a mediana (216+) | 4% |
| 8× a mediana (432+) | 1% |

Ou seja, roubo existe em toda parte, mas **o excesso de roubos se concentra em poucos lugares**. É isso que separa "São Paulo normal" de "lugar perigoso".

## 3. Bairros considerados seguros × bairros com mais crimes

Medido num ponto central de cada bairro, com raio de 500 m e 12 meses de dados:

| Local | Roubos (500 m) | × a mediana | Furtos (500 m) | Homicídios (1 km) | Nível no mapa |
|---|---:|---:|---:|---:|---|
| Alto de Pinheiros | 38 | 0,7× | 81 | 0 | 4 Seguro |
| Perdizes | 86 | 1,6× | 311 | 0 | 3 Atenção |
| Moema | 123 | 2,3× | 418 | 1 | 3 Atenção |
| Saúde | 147 | 2,7× | 417 | 0 | 3 Atenção |
| Itaim Bibi | 201 | 3,7× | 922 | 1 | 2 Perigoso |
| Vila Mariana | 229 | 4,2× | 795 | 2 | 2 Perigoso |
| Tatuapé (perto do metrô) | 271 | 5,0× | 1.554 | 0 | 2 Perigoso |
| Santo Amaro (largo) | 360 | 6,7× | 945 | 1 | 1 Muito perigoso |
| Largo de Pinheiros | 443 | 8,2× | 1.767 | 0 | 1 Muito perigoso |
| Av. Paulista / Consolação | 489 | 9,1× | 2.841 | 0 | 1 Muito perigoso |
| Sé | 818 | 15× | 2.570 | 10 | 1 Muito perigoso |
| República | 1.168 | 22× | 3.728 | 7 | 1 Muito perigoso |
| Jardim Ângela | 44 | 0,8× | 36 | 1 | 4 Seguro |
| Brasilândia | 42 | 0,8× | 106 | 5 | **2 Perigoso** (homicídios) |
| Capão Redondo (centro) | 114 | 2,1× | 146 | 1 | 3 Atenção |
| Cidade Tiradentes | 63 | 1,2× | 56 | 3 | 4 Seguro |

### O que os números mostram

1. **Bairros "seguros" de São Paulo não têm zero roubo.** Moema e Perdizes ficam entre 1,5 e 2,5× a mediana. A diferença para os lugares realmente perigosos é de **escala**: o centro tem 15 a 22× a mediana, quase 10 vezes mais roubos que Moema.
2. **Roubo é um crime de movimento.** Os picos ficam onde há muita gente, comércio, terminais e estações: Centro, Paulista, Largo de Pinheiros, Largo 13 de Santo Amaro, Brás. Quase todos (96%) os roubos registrados acontecem na **via pública**.
3. **A periferia tem outro tipo de risco.** Na periferia há menos roubos por km², mas a violência é mais grave:
   - **Proporção de crime violento.** Em Moema há 4,4 furtos para cada roubo; no Jardim Ângela, 0,7; no Capão Redondo, 0,9. Na periferia, quando há crime, ele é proporcionalmente mais violento.
   - **Roubo de veículos.** Jardim Ângela teve 408 roubos de veículo e Capão Redondo 233, contra 20 em Moema.
   - **Homicídios.** Concentram-se em pontos da periferia (Brasilândia, Cidade Tiradentes, Vila Maria) e no Centro (Sé, Brás, Pari).
4. **Homicídio é raro em São Paulo.** A taxa da cidade ficou em **3,2 por 100 mil habitantes** em 12 meses, muito abaixo do patamar de 10 por 100 mil usado como referência de violência epidêmica. Por isso o homicídio não define sozinho o nível, mas entra como alerta quando se concentra.
5. **Furto não define perigo.** Furto é sem violência (celular puxado do bolso, bicicleta). Ele acompanha o movimento: a Paulista tem 2.841 furtos e quase nenhum homicídio. Por isso o furto aparece no detalhe do imóvel, mas não muda o nível.

## 4. O critério final, aplicado no mapa

**Conta-se o número de roubos num raio de 500 m em 12 meses e compara-se com a mediana da cidade (54).**

| Nível | Regra | Na prática | Parcela da cidade |
|---|---|---|---:|
| 1 Muito perigoso | 6× a mediana ou mais (324+ roubos/ano) | quase **1 roubo por dia** perto de casa | 2% |
| 2 Perigoso | 3× a 6× (162–323) **ou** 4+ homicídios/latrocínios em 1 km | risco claramente acima do normal | 10% |
| 3 Atenção | 1,5× a 3× (81–161) | um pouco acima do normal; típico de bairro de classe média com comércio | 18% |
| 4 Seguro | 0,5× a 1,5× (27–80) | dentro do normal de São Paulo | 53% |
| 5 Muito seguro | menos de 0,5× (menos de 27) | os mais tranquilos da cidade | 17% |

**Regra dos homicídios.** Com 4 ou mais homicídios dolosos ou latrocínios num raio de 1 km em 12 meses, o local fica no máximo no nível 2, mesmo com poucos roubos. Isso pega os ~5% de locais com mais violência letal. Numa área com a densidade típica da cidade, 4 homicídios em 1 km equivalem a cerca de 13 por 100 mil habitantes, acima do patamar de 10 por 100 mil.

**Mapa de calor.** Só pinta os níveis 1 e 2. A cor começa em 3× a mediana e chega ao vermelho mais escuro em 12×; locais em alerta de homicídio aparecem em laranja. O resto da cidade fica sem cor, porque está dentro do normal de São Paulo.

**Atualização.** Os números (mediana e cortes) são recalculados toda semana com os 12 meses mais recentes. Os cortes são **múltiplos da mediana**, então se a cidade inteira melhorar ou piorar, a régua acompanha.

## 5. Limitações

- **Boletins não registrados.** Só entram crimes com boletim de ocorrência e com coordenadas. Muitos roubos não são registrados, e a taxa de registro pode variar entre bairros.
- **Precisão da localização.** O ponto do boletim é aproximado; algumas ocorrências caem no endereço da delegacia.
- **Hora do dia.** O nível não diferencia dia e noite. A Paulista às 14h é diferente da Paulista às 3h.
- **Casas e apartamentos.** Roubos dentro de casas ou apartamentos quase não aparecem com localização na base pública, então o índice mede principalmente **a rua**.
- **População dos distritos.** A tabela por distrito usa a população do Censo 2022 (Prefeitura de SP) e os limites oficiais dos 96 distritos (GeoSampa).
