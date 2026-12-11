"""
Processa os boletins de ocorrência da SSP-SP (SPDadosCriminais_<ano>.xlsx)
e gera js/criminalidade.js com:
  - uma grade de células de 250 m com a contagem de roubos, furtos e crimes
    graves (homicídio doloso e latrocínio) dos ÚLTIMOS 12 MESES na capital;
  - os limites dos níveis de segurança 1 a 5 e a explicação de cada nível.

CRITÉRIO (definido em docs/analise-seguranca.md):
  Roubo (crime com violência ou ameaça) é o que define o perigo do dia a dia; furto
  (sem violência) só acompanha o movimento de pessoas e é mostrado, mas não pesa no nível.
  Para qualquer ponto contam-se os roubos num raio de 500 m nos últimos 12 meses e
  compara-se com a MEDIANA da cidade (o local típico de São Paulo):
      1 Muito perigoso : 6× a mediana ou mais (≈ 1 roubo por dia nesse raio)
      2 Perigoso       : 3× a 6×
      3 Atenção        : 1,5× a 3×
      4 Seguro         : 0,5× a 1,5× (perto do normal da cidade)
      5 Muito seguro   : menos da metade da mediana
  Violência letal: com 4 ou mais homicídios dolosos/latrocínios num raio de 1 km em
  12 meses (os ~5% piores da cidade; ≈ 13 por 100 mil hab. numa área típica), o local
  fica no máximo no nível 2, mesmo com poucos roubos.
"""
import datetime as dt
import json
import math
import sys
import unicodedata
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
BRUTOS = RAIZ / "dados_brutos"
SAIDA = RAIZ / "js" / "criminalidade.js"

PASSO_M = 250
RAIO_M = 500
LAT0, LNG0 = -24.01, -46.83          # canto da grade (sudoeste da capital)
D_LAT = PASSO_M / 111_320
D_LNG = PASSO_M / (111_320 * math.cos(math.radians(23.55)))
LIMITES_CIDADE = (-24.01, -23.35, -46.83, -46.36)

# múltiplos da mediana de roubos (raio de 500 m) que separam os níveis 1|2|3|4|5
MULTIPLOS = (6, 3, 1.5, 0.5)
RAIO_GRAVES_M = 1000
HOMICIDIOS_ALERTA = 4


def categoria(natureza):
    """Classifica a NATUREZA_APURADA da SSP em roubos / furtos / graves (ou None)."""
    n = (natureza or "").upper()
    if "LATROC" in n or ("HOMIC" in n and "DOLOSO" in n):
        return "graves"
    if n.startswith("ROUBO"):
        return "roubos"
    if n.startswith("FURTO"):
        return "furtos"
    return None


def normalizar_coluna(nome):
    """Padroniza nomes de colunas, que mudam entre anos (ex.: CIRCUNCRIÇÃO x CIRCUNSCRICAO)."""
    s = unicodedata.normalize("NFD", str(nome)).encode("ascii", "ignore").decode().upper().strip()
    return s.replace("CIRCUNCRICAO", "CIRCUNSCRICAO").replace(" ", "_")


def celula(lat, lng):
    return math.floor((lat - LAT0) / D_LAT), math.floor((lng - LNG0) / D_LNG)


def centro(i, j):
    return LAT0 + (i + 0.5) * D_LAT, LNG0 + (j + 0.5) * D_LNG


def dist_m(lat1, lng1, lat2, lng2):
    r = math.pi / 180
    a = math.sin((lat2 - lat1) * r / 2) ** 2 + math.cos(lat1 * r) * math.cos(lat2 * r) * math.sin((lng2 - lng1) * r / 2) ** 2
    return 2 * 6_371_000 * math.asin(math.sqrt(a))


def crimes_no_raio(lat, lng, celulas, raio=RAIO_M):
    """Mesmo cálculo de crimesNoRaio() em js/logica.js."""
    i0, j0 = celula(lat, lng)
    alcance = math.ceil(raio / PASSO_M) + 1
    tot = [0, 0, 0]
    for i in range(i0 - alcance, i0 + alcance + 1):
        for j in range(j0 - alcance, j0 + alcance + 1):
            c = celulas.get((i, j))
            if not c:
                continue
            if dist_m(lat, lng, *centro(i, j)) > raio:
                continue
            tot[0] += c[0]; tot[1] += c[1]; tot[2] += c[2]
    return tot


def calcular_limites(roubos):
    """Mediana dos roubos em 500 m e cortes (decrescentes, em nº de roubos) dos níveis 1..4."""
    m = mediana(roubos)
    return m, [round(k * m) for k in MULTIPLOS]


def nivel(roubos, limites, graves_1km=0):
    n = 5
    for k, lim in enumerate(limites):
        if roubos >= lim:
            n = k + 1
            break
    if graves_1km >= HOMICIDIOS_ALERTA:
        n = min(n, 2)
    return n


def mediana(xs):
    xs = sorted(xs)
    return xs[len(xs) // 2] if xs else 0


def ler_ocorrencias(arquivos):
    from python_calamine import CalamineWorkbook
    vistos = set()
    for arq in arquivos:
        wb = CalamineWorkbook.from_path(str(arq))
        for nome in wb.sheet_names:
            if nome.lower().startswith("campos"):
                continue
            print(f"  lendo {arq.name} / {nome}…", flush=True)
            linhas = wb.get_sheet_by_name(nome).iter_rows()
            cab = next(linhas)
            k = {normalizar_coluna(c): i for i, c in enumerate(cab)}
            for r in linhas:
                if r[k["NOME_MUNICIPIO_CIRCUNSCRICAO"]] != "S.PAULO":
                    continue
                cat = categoria(r[k["NATUREZA_APURADA"]])
                if not cat:
                    continue
                try:
                    lat, lng = float(r[k["LATITUDE"]]), float(r[k["LONGITUDE"]])
                except (TypeError, ValueError):
                    continue
                if not (LIMITES_CIDADE[0] <= lat <= LIMITES_CIDADE[1] and LIMITES_CIDADE[2] <= lng <= LIMITES_CIDADE[3]):
                    continue  # sem coordenada (0,0 = dado vedado) ou fora da capital
                data = r[k["DATA_OCORRENCIA_BO"]]
                if not isinstance(data, dt.date):
                    continue
                chave = (r[k["NUM_BO"]], r[k["ANO_BO"]], r[k["NOME_DELEGACIA"]], cat)
                if chave in vistos:
                    continue  # mesmo BO repetido em várias linhas
                vistos.add(chave)
                yield data, lat, lng, cat, r[k["NATUREZA_APURADA"]], r[k["DESCR_TIPOLOCAL"]]


def salvar_ocorrencias(ocorrencias):
    """Guarda as ocorrências da capital num CSV compacto (usado pela análise por distrito)."""
    import csv
    with open(BRUTOS / "ocorrencias_capital.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["data", "lat", "lng", "categoria", "natureza", "tipo_local"])
        for data, lat, lng, cat, nat, local in ocorrencias:
            w.writerow([data.isoformat(), f"{lat:.5f}", f"{lng:.5f}", cat, nat, local])


def main():
    ano = dt.date.today().year
    arquivos = [BRUTOS / f"SPDadosCriminais_{a}.xlsx" for a in (ano - 1, ano)]
    arquivos = [a for a in arquivos if a.exists()]
    if not arquivos:
        sys.exit("Nenhuma planilha da SSP em dados_brutos/. Rode scripts/atualizar_dados.py")

    ocorrencias = list(ler_ocorrencias(arquivos))
    salvar_ocorrencias(ocorrencias)
    fim = max(o[0] for o in ocorrencias)
    inicio = fim - dt.timedelta(days=365)
    idx = {"roubos": 0, "furtos": 1, "graves": 2}
    celulas, totais = {}, [0, 0, 0]
    for data, lat, lng, cat, *_ in ocorrencias:
        if not (inicio < data <= fim):
            continue
        c = celulas.setdefault(celula(lat, lng), [0, 0, 0])
        c[idx[cat]] += 1
        totais[idx[cat]] += 1
    print(f"  período {inicio} → {fim}: {totais[0]} roubos, {totais[1]} furtos, {totais[2]} graves em {len(celulas)} células")

    # distribuição da cidade: roubos em 500 m e homicídios em 1 km em cada célula com ocorrências
    pontos = [(crimes_no_raio(*centro(i, j), celulas), crimes_no_raio(*centro(i, j), celulas, RAIO_GRAVES_M)[2])
              for (i, j) in celulas]
    med, limites = calcular_limites([p[0] for p, _ in pontos])
    por_nivel = {n: [] for n in range(1, 6)}
    for p, g1 in pontos:
        por_nivel[nivel(p[0], limites, g1)].append(p)
    niveis = {
        n: {
            "roubos": mediana([p[0] for p in ps]),
            "furtos": mediana([p[1] for p in ps]),
            "graves": mediana([p[2] for p in ps]),
            "fracao": round(len(ps) / len(pontos), 3),
        }
        for n, ps in por_nivel.items()
    }

    dados = {
        "passo": [D_LAT, D_LNG], "passoM": PASSO_M, "origem": [LAT0, LNG0], "raioM": RAIO_M,
        "mediana": med, "multiplos": MULTIPLOS, "limites": limites, "niveis": niveis,
        "raioGravesM": RAIO_GRAVES_M, "homicidiosAlerta": HOMICIDIOS_ALERTA,
        "periodo": {"inicio": inicio.isoformat(), "fim": fim.isoformat()},
        "geradoEm": dt.datetime.now().isoformat(timespec="minutes"),
        "totais": {"roubos": totais[0], "furtos": totais[1], "graves": totais[2]},
        "celulas": {f"{i},{j}": c for (i, j), c in celulas.items()},
    }
    SAIDA.write_text("// Gerado por scripts/importar_criminalidade.py — não edite à mão.\n"
                     f"const CRIMES = {json.dumps(dados, separators=(',', ':'))};\n", encoding="utf-8")
    print(f"  mediana da cidade: {med} roubos/ano em 500 m; cortes dos níveis 1–4: {limites}")
    for n, v in niveis.items():
        print(f"  nível {n}: mediana {v['roubos']} roubos, {v['furtos']} furtos, {v['graves']} graves / ano em 500 m — {v['fracao']:.0%} dos locais")
    print(f"OK: {SAIDA.name} ({SAIDA.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
