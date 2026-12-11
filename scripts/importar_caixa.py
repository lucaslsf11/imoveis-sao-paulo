"""
Importa a lista oficial de imóveis da Caixa (estado de SP), filtra a cidade
de São Paulo, converte endereços em coordenadas (OpenStreetMap/Nominatim)
e gera js/imoveis_caixa.js para o mapa.

Uso:
  1) Baixe a lista: https://venda-imoveis.caixa.gov.br/listaweb/Lista_imoveis_SP.csv
     e salve em dados_brutos/Lista_imoveis_SP.csv
  2) python scripts/importar_caixa.py

As coordenadas ficam em cache (dados_brutos/geocache.json): rodar de novo
com uma lista atualizada só consulta os endereços novos.
"""
import csv, json, re, sys, time, unicodedata, urllib.parse, urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
CSV = RAIZ / "dados_brutos" / "Lista_imoveis_SP.csv"
CACHE = RAIZ / "dados_brutos" / "geocache.json"
SAIDA = RAIZ / "js" / "imoveis_caixa.js"
UA = "mapa-imoveis-sp/0.1 (projeto pessoal)"

# Caixa usa área da cidade de SP; descarta resultados fora deste retângulo
LIMITES = (-24.01, -23.35, -46.83, -46.36)  # lat_min, lat_max, lng_min, lng_max


def num_br(s):
    s = s.strip().replace(".", "").replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return 0.0


def titulo(s):
    s = s.strip().lower()
    return " ".join(p if p in ("de", "da", "do", "dos", "das", "e") else p.capitalize() for p in s.split())


def limpar_endereco(end):
    # "RUA X, N. 436, APTO 12 BL 2" -> ("Rua X", "436")
    partes = [p.strip() for p in end.split(",")]
    rua = partes[0]
    numero = ""
    for p in partes[1:]:
        m = re.match(r"N\.?\s*(\d+)", p, re.I)
        if m:
            numero = m.group(1)
            break
    return titulo(rua), numero


def geocodificar(params, cache):
    chave = json.dumps(params, sort_keys=True, ensure_ascii=False)
    if chave in cache:
        return cache[chave]
    q = urllib.parse.urlencode({**params, "format": "json", "limit": 1, "countrycodes": "br"})
    req = urllib.request.Request(f"https://nominatim.openstreetmap.org/search?{q}", headers={"User-Agent": UA})
    resultado = None
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            dados = json.load(r)
        if dados:
            lat, lng = float(dados[0]["lat"]), float(dados[0]["lon"])
            if LIMITES[0] <= lat <= LIMITES[1] and LIMITES[2] <= lng <= LIMITES[3]:
                resultado = [lat, lng]
    except Exception as e:
        print("  erro:", e, file=sys.stderr)
        time.sleep(5)
        return None  # não grava no cache: tenta de novo na próxima execução
    cache[chave] = resultado
    time.sleep(1.1)  # política do Nominatim: no máximo 1 requisição/segundo
    return resultado


def ler_csv():
    with open(CSV, encoding="latin-1", newline="") as f:
        linhas = list(csv.reader(f, delimiter=";"))
    cab = next(i for i, l in enumerate(linhas) if l and "imóvel" in l[0].lower() and "N" in l[0])
    for l in linhas[cab + 1:]:
        if len(l) < 12 or l[2].strip() != "SAO PAULO":
            continue
        yield [c.strip() for c in l]


def extrair(l):
    numero, uf, cidade, bairro, endereco, preco, avaliacao, desconto, financ, desc, modalidade, link = l[:12]
    tipo = desc.split(",")[0].strip() or "Imóvel"
    area = 0.0
    for padrao in (r"([\d.]+) de área privativa", r"([\d.]+) de área total", r"([\d.]+) de área do terreno"):
        m = re.search(padrao, desc)
        if m and float(m.group(1)) > 0:
            area = float(m.group(1))
            break
    quartos = re.search(r"(\d+) qto", desc)
    vagas = re.search(r"(\d+) vaga", desc)
    return {
        "id": numero,
        "fonte": "Caixa",
        "tipo": tipo,
        "bairroOriginal": titulo(bairro),
        "endereco": titulo(endereco),
        "preco": round(num_br(preco)),
        "avaliacao": round(num_br(avaliacao)),
        "desconto": float(desconto or 0),
        "financiamento": financ.lower().startswith("s"),
        "descricao": desc,
        "modalidade": modalidade,
        "area": round(area),
        "quartos": int(quartos.group(1)) if quartos else 0,
        "vagas": int(vagas.group(1)) if vagas else 0,
        "anuncioUrl": link,
        "fotos": [f"https://venda-imoveis.caixa.gov.br/fotos/F{numero.zfill(13)}21.jpg"],
    }


def main():
    cache = json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else {}
    imoveis = [extrair(l) for l in ler_csv()]
    print(f"{len(imoveis)} imóveis na cidade de São Paulo")

    saida = []
    for i, im in enumerate(imoveis, 1):
        rua, numero = limpar_endereco(im["endereco"])
        coord, precisao = None, None
        if numero:
            coord = geocodificar({"street": f"{numero} {rua}", "city": "São Paulo", "state": "SP"}, cache)
            precisao = "endereço"
        if not coord:
            coord = geocodificar({"street": rua, "city": "São Paulo", "state": "SP"}, cache)
            precisao = "rua"
        if not coord:
            coord = geocodificar({"q": f"{im['bairroOriginal']}, São Paulo, SP"}, cache)
            precisao = "bairro"
        if i % 25 == 0:
            CACHE.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
            print(f"  {i}/{len(imoveis)}")
        if not coord:
            continue
        im["lat"], im["lng"] = coord
        im["precisaoLocal"] = precisao
        saida.append(im)

    CACHE.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
    SAIDA.write_text(
        "// Gerado por scripts/importar_caixa.py — não edite à mão.\n"
        f"const IMOVEIS_CAIXA = {json.dumps(saida, ensure_ascii=False)};\n",
        encoding="utf-8",
    )
    sem = len(imoveis) - len(saida)
    print(f"OK: {len(saida)} imóveis com coordenadas gravados em {SAIDA.name} ({sem} sem localização)")


if __name__ == "__main__":
    main()
