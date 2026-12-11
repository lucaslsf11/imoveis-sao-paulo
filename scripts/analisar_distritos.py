"""
Análise da criminalidade por distrito (96 distritos oficiais de São Paulo).

Entradas:
  dados_brutos/ocorrencias_capital.csv        (gerado por importar_criminalidade.py)
  dados_brutos/externos/distritos-sp.geojson  (limites — GeoSampa, via github.com/codigourbano/distritos-sp)
  dados_brutos/externos/populacao_distritos.htm (população Censo 2022 — Prefeitura de SP)

Saída: dados_brutos/distritos_stats.json  (uma linha por distrito com contagens e taxas)
"""
import csv
import datetime as dt
import html
import json
import math
import re
import unicodedata
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
BRUTOS = RAIZ / "dados_brutos"
EXT = BRUTOS / "externos"


def chave_nome(s):
    s = unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().upper()
    return re.sub(r"[^A-Z]", "", s)


def carregar_populacao():
    t = (EXT / "populacao_distritos.htm").read_text(encoding="utf-8", errors="ignore")
    pop = {}
    for linha in re.findall(r"<tr.*?</tr>", t, re.S | re.I):
        cel = [html.unescape(re.sub("<[^>]+>", "", c)).strip() for c in re.findall(r"<t[dh].*?</t[dh]>", linha, re.S | re.I)]
        if len(cel) == 9 and re.fullmatch(r"[\d.]+", cel[8] or "x"):
            nome = cel[0]
            if nome.startswith(("Município", "Região", "Subprefeitura")):
                continue
            pop[chave_nome(nome)] = (nome, int(cel[8].replace(".", "")))
    return pop


def area_km2(anel):
    # área de um anel lon/lat em km² (projeção local equirretangular)
    lat0 = sum(p[1] for p in anel) / len(anel)
    kx, ky = 111.32 * math.cos(math.radians(lat0)), 110.57
    a = 0.0
    for (x1, y1), (x2, y2) in zip(anel, anel[1:] + anel[:1]):
        a += (x1 * kx) * (y2 * ky) - (x2 * kx) * (y1 * ky)
    return abs(a) / 2


def dentro(x, y, anel):
    d = False
    j = len(anel) - 1
    for i in range(len(anel)):
        xi, yi = anel[i]; xj, yj = anel[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            d = not d
        j = i
    return d


def carregar_distritos():
    gj = json.loads((EXT / "distritos-sp.geojson").read_text(encoding="utf-8"))
    pops = carregar_populacao()
    distritos = []
    for f in gj["features"]:
        nome_geo = f["properties"]["ds_nome"]
        poligonos = [[[tuple(p) for p in anel] for anel in pol] for pol in f["geometry"]["coordinates"]]
        externos = [pol[0] for pol in poligonos]
        xs = [p[0] for a in externos for p in a]; ys = [p[1] for a in externos for p in a]
        chave = chave_nome(nome_geo)
        nome, pop = pops.get(chave, (nome_geo.title(), None))
        distritos.append({
            "nome": nome, "subpref": f["properties"]["ds_subpref"].title(), "pop": pop,
            "area": sum(area_km2(a) for a in externos), "poligonos": poligonos,
            "bbox": (min(xs), min(ys), max(xs), max(ys)),
        })
    sem = [d["nome"] for d in distritos if d["pop"] is None]
    if sem:
        raise SystemExit(f"População não encontrada para: {sem}")
    return distritos


def localizar(lng, lat, distritos, cache, passo=0.0015):
    chave = (round(lng / passo), round(lat / passo))
    if chave in cache:
        return cache[chave]
    x, y = chave[0] * passo, chave[1] * passo
    achado = None
    for k, d in enumerate(distritos):
        b = d["bbox"]
        if not (b[0] <= x <= b[2] and b[1] <= y <= b[3]):
            continue
        for pol in d["poligonos"]:
            if dentro(x, y, pol[0]) and not any(dentro(x, y, buraco) for buraco in pol[1:]):
                achado = k
                break
        if achado is not None:
            break
    cache[chave] = achado
    return achado


GRUPO_LOCAL = {"Via Pública": "rua"}


def main():
    distritos = carregar_distritos()
    linhas = list(csv.DictReader(open(BRUTOS / "ocorrencias_capital.csv", encoding="utf-8")))
    fim = max(dt.date.fromisoformat(r["data"]) for r in linhas)
    inicio = fim - dt.timedelta(days=365)
    campos = ["homicidios", "roubos", "roubos_rua", "roubos_veiculo", "furtos"]
    for d in distritos:
        d.update({c: 0 for c in campos})
    cache, fora, locais = {}, 0, {}
    for r in linhas:
        if not (inicio < dt.date.fromisoformat(r["data"]) <= fim):
            continue
        k = localizar(float(r["lng"]), float(r["lat"]), distritos, cache)
        if k is None:
            fora += 1
            continue
        d, cat, nat, local = distritos[k], r["categoria"], r["natureza"], r["tipo_local"]
        locais[local] = locais.get(local, 0) + 1
        g = GRUPO_LOCAL.get(local)
        if cat == "graves":
            d["homicidios"] += 1
        elif cat == "roubos":
            d["roubos"] += 1
            if "VEÍC" in nat.upper() or "VEIC" in nat.upper():
                d["roubos_veiculo"] += 1
            if g == "rua":
                d["roubos_rua"] += 1
        elif cat == "furtos":
            d["furtos"] += 1
    saida = []
    for d in distritos:
        p, a = d["pop"], d["area"]
        saida.append({
            "nome": d["nome"], "subpref": d["subpref"], "populacao": p, "area_km2": round(a, 2),
            **{c: d[c] for c in campos},
            "homicidios_100mil": round(d["homicidios"] / p * 1e5, 1),
            "roubos_1000hab": round(d["roubos"] / p * 1e3, 1),
            "roubos_rua_km2": round(d["roubos_rua"] / a, 1)
        })
    (BRUTOS / "distritos_stats.json").write_text(json.dumps({
        "periodo": [inicio.isoformat(), fim.isoformat()], "fora_dos_distritos": fora,
        "tipos_de_local": dict(sorted(locais.items(), key=lambda x: -x[1])[:15]), "distritos": saida,
    }, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"OK: {len(saida)} distritos, período {inicio} → {fim}, {fora} ocorrências fora dos limites")


if __name__ == "__main__":
    main()
