"""
Atualiza TODOS os dados do mapa (rodado toda semana pela tarefa agendada):

  Uso: python scripts/atualizar_dados.py [--minimo-dias 7] [--pular-caixa] [--pular-ssp]
  (no computador: --pular-ssp; no GitHub Actions: --pular-caixa)

  1) Imóveis: baixa a lista atual da Caixa (SP) e reimporta
     (endereços novos são geocodificados; os antigos vêm do cache).
  2) Criminalidade: baixa as planilhas de boletins de ocorrência da SSP-SP
     (ano atual e anterior) SÓ se mudaram desde o último download, e
     recalcula os níveis de segurança dos últimos 12 meses.
  3) Grava js/atualizacao.js com a data de cada atualização (aparece no app).

Uso:  python scripts/atualizar_dados.py
"""
import datetime as dt
import json
import sys
import time
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
BRUTOS = RAIZ / "dados_brutos"
META = BRUTOS / "downloads.json"
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) mapa-imoveis-sp/0.1"}

URL_CAIXA = "https://venda-imoveis.caixa.gov.br/listaweb/Lista_imoveis_SP.csv"
URL_SSP = "https://www.ssp.sp.gov.br/assets/estatistica/transparencia/spDados/SPDadosCriminais_{ano}.xlsx"

sys.path.insert(0, str(Path(__file__).resolve().parent))


def cabecalhos(url):
    req = urllib.request.Request(url, method="HEAD", headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return {"tamanho": r.headers.get("Content-Length"), "modificado": r.headers.get("Last-Modified")}


def baixar(url, destino, tentativas=40, tamanho=None):
    """Baixa para um arquivo .parcial e retoma de onde parou se a conexão cair
    (o servidor da SSP costuma derrubar downloads longos)."""
    tmp = destino.with_suffix(destino.suffix + ".parcial")
    if tmp.exists() and not tamanho:
        tmp.unlink()
    for t in range(1, tentativas + 1):
        ja = tmp.stat().st_size if tmp.exists() else 0
        if tamanho and ja >= int(tamanho):
            break
        try:
            cab = dict(UA, **({"Range": f"bytes={ja}-"} if ja else {}))
            req = urllib.request.Request(url, headers=cab)
            with urllib.request.urlopen(req, timeout=60) as r:
                modo = "ab" if ja and r.status == 206 else "wb"
                with open(tmp, modo) as f:
                    while bloco := r.read(1 << 20):
                        f.write(bloco)
            if not tamanho:
                break
        except Exception as e:
            print(f"  conexão caiu ({t}/{tentativas}), retomando: {e}")
            time.sleep(3)
    else:
        raise RuntimeError(f"não foi possível baixar {url}")
    if tamanho and tmp.stat().st_size != int(tamanho):
        raise RuntimeError(f"download incompleto: {url}")
    tmp.replace(destino)


def ler_status():
    """Datas da última atualização, guardadas em js/atualizacao.js (que vai junto no Git)."""
    arq = RAIZ / "js" / "atualizacao.js"
    if not arq.exists():
        return {}
    texto = arq.read_text(encoding="utf-8")
    try:
        return json.loads(texto[texto.index("{"):texto.rindex("}") + 1])
    except ValueError:
        return {}


def dias_desde_ultima_atualizacao(agora=None):
    """Dias desde a última verificação, lida de js/atualizacao.js (que vai junto no Git).
    Sem registro, devolve None (precisa atualizar)."""
    try:
        ultima = dt.datetime.fromisoformat(ler_status()["verificado"])
    except (ValueError, KeyError):
        return None
    return ((agora or dt.datetime.now()) - ultima).total_seconds() / 86400


def main():
    # --minimo-dias N: só atualiza se a última atualização tiver N dias ou mais
    if "--minimo-dias" in sys.argv:
        minimo = float(sys.argv[sys.argv.index("--minimo-dias") + 1])
        dias = dias_desde_ultima_atualizacao()
        if dias is not None and dias < minimo:
            print(f"NADA A FAZER: dados atualizados há {dias:.1f} dias (mínimo {minimo:g}).")
            return
    BRUTOS.mkdir(exist_ok=True)
    meta = json.loads(META.read_text(encoding="utf-8")) if META.exists() else {}
    agora = dt.datetime.now().isoformat(timespec="minutes")
    status = ler_status()

    # ---------- 1) imóveis da Caixa ----------
    # --pular-caixa: o site da Caixa recusa servidores de fora (ex.: GitHub Actions)
    if "--pular-caixa" in sys.argv:
        print("== Imóveis (Caixa): pulado ==")
    else:
        print("== Imóveis (Caixa) ==")
        baixar(URL_CAIXA, BRUTOS / "Lista_imoveis_SP.csv")
        import importar_caixa
        importar_caixa.main()
        status["imoveis"] = agora

    # ---------- 2) criminalidade (SSP-SP) ----------
    # --pular-ssp: a criminalidade é atualizada pelo GitHub Actions (workflow atualizar-dados)
    if "--pular-ssp" in sys.argv:
        print("== Criminalidade (SSP-SP): pulado ==")
    else:
        atualizar_criminalidade(meta, status, agora)

    # A data em js/atualizacao.js é da tarefa local (imóveis). O GitHub Actions (--pular-caixa)
    # não mexe nela; a data dos crimes fica dentro de js/criminalidade.js (geradoEm).
    if "--pular-caixa" not in sys.argv:
        status["verificado"] = agora
        (BRUTOS / "status.json").write_text(json.dumps(status), encoding="utf-8")
        (RAIZ / "js" / "atualizacao.js").write_text(
            f"// Gerado por scripts/atualizar_dados.py\nconst ATUALIZACAO = {json.dumps(status)};\n", encoding="utf-8")
    print("Atualização concluída:", status)


def atualizar_criminalidade(meta, status, agora):
    print("== Criminalidade (SSP-SP) ==")
    ano = dt.date.today().year
    mudou, disponiveis = False, 0
    for a in (ano - 1, ano):
        url = URL_SSP.format(ano=a)
        destino = BRUTOS / f"SPDadosCriminais_{a}.xlsx"
        try:
            cab = cabecalhos(url)
        except Exception as e:
            print(f"  {a}: indisponível ({e})")
            continue
        disponiveis += 1
        if destino.exists() and meta.get(url) == cab:
            print(f"  {a}: sem mudanças desde o último download")
            continue
        print(f"  {a}: baixando ({int(cab['tamanho'] or 0) / 1e6:.0f} MB)…")
        baixar(url, destino, tamanho=cab["tamanho"])
        meta[url] = cab
        mudou = True
    META.write_text(json.dumps(meta, indent=1), encoding="utf-8")
    if not disponiveis:
        raise RuntimeError("site da SSP-SP indisponível (nenhuma planilha respondeu)")

    saida_crimes = RAIZ / "js" / "criminalidade.js"
    if mudou or not saida_crimes.exists():
        import importar_criminalidade
        importar_criminalidade.main()
        status["crimes"] = agora
    else:
        print("  níveis de segurança mantidos (dados da SSP não mudaram)")


if __name__ == "__main__":
    main()
