"""Testes da importação da lista da Caixa.  Rodar: python -m unittest discover tests"""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import importar_caixa as ic  # noqa: E402


def linha(desc="Apartamento, 49.70 de área total, 33.19 de área privativa, 0.00 de área do terreno,  2 qto(s), WC, 1 vaga(s) de garagem.",
          cidade="SAO PAULO ", numero=" 8787717524420 ", preco="165.322,00", avaliacao="270.000,00", desconto="38.77",
          financ="Não", endereco="RUA CANES, N. 68, APTO 916 ", bairro="VILA ANDRADE "):
    return [numero, "SP ", cidade, bairro, endereco, preco, avaliacao, desconto, financ, desc,
            "Licitação Aberta", "https://venda-imoveis.caixa.gov.br/sistema/detalhe-imovel.asp?hdnimovel=8787717524420"]


class TestNumeros(unittest.TestCase):
    def test_numero_brasileiro(self):
        self.assertEqual(ic.num_br("1.234.567,89"), 1234567.89)
        self.assertEqual(ic.num_br(" 319.294,46"), 319294.46)

    def test_numero_invalido_vira_zero(self):
        self.assertEqual(ic.num_br(""), 0.0)
        self.assertEqual(ic.num_br("abc"), 0.0)


class TestTexto(unittest.TestCase):
    def test_titulo_mantem_preposicoes_minusculas(self):
        self.assertEqual(ic.titulo("VILA DAS BELEZAS"), "Vila das Belezas")

    def test_limpar_endereco_extrai_rua_e_numero(self):
        self.assertEqual(ic.limpar_endereco("RUA SERRA DE SANTA MARTA, N. 436, SOBRADO L"), ("Rua Serra de Santa Marta", "436"))

    def test_limpar_endereco_sem_numero(self):
        self.assertEqual(ic.limpar_endereco("AVENIDA PAULISTA, APTO 3"), ("Avenida Paulista", ""))


class TestExtrair(unittest.TestCase):
    def setUp(self):
        self.l = [c.strip() for c in linha()]

    def test_campos_basicos(self):
        im = ic.extrair(self.l)
        self.assertEqual(im["tipo"], "Apartamento")
        self.assertEqual(im["preco"], 165322)
        self.assertEqual(im["avaliacao"], 270000)
        self.assertAlmostEqual(im["desconto"], 38.77)
        self.assertFalse(im["financiamento"])
        self.assertEqual(im["fonte"], "Caixa")

    def test_area_privativa_tem_prioridade(self):
        self.assertEqual(ic.extrair(self.l)["area"], 33)

    def test_area_cai_para_terreno_quando_outras_sao_zero(self):
        l = [c.strip() for c in linha(desc="Terreno, 0.00 de área total, 0.00 de área privativa, 42.00 de área do terreno.")]
        self.assertEqual(ic.extrair(l)["area"], 42)

    def test_quartos_e_vagas(self):
        im = ic.extrair(self.l)
        self.assertEqual(im["quartos"], 2)
        self.assertEqual(im["vagas"], 1)

    def test_sem_quartos_e_vagas_vira_zero(self):
        l = [c.strip() for c in linha(desc="Casa, 0.00 de área total, 64.20 de área privativa.")]
        im = ic.extrair(l)
        self.assertEqual((im["quartos"], im["vagas"]), (0, 0))

    def test_url_da_foto_usa_numero_com_13_digitos(self):
        l = [c.strip() for c in linha(numero="10217325")]
        self.assertEqual(ic.extrair(l)["fotos"], ["https://venda-imoveis.caixa.gov.br/fotos/F000001021732521.jpg"])


class TestLerCsv(unittest.TestCase):
    def test_filtra_so_a_capital_e_pula_cabecalho(self):
        conteudo = "\n".join([
            " Lista de Imóveis da Caixa;;Data de geração:;09/12/2026;;;;;;;",
            " N° do imóvel;UF;Cidade;Bairro;Endereço;Preço;Valor de avaliação;Desconto;Financiamento;Descrição;Modalidade de venda;Link de acesso",
            "",
            ";".join(linha()),
            ";".join(linha(cidade="ADAMANTINA ")),
        ])
        with tempfile.TemporaryDirectory() as d:
            csv = Path(d) / "lista.csv"
            csv.write_text(conteudo, encoding="latin-1")
            with mock.patch.object(ic, "CSV", csv):
                linhas = list(ic.ler_csv())
        self.assertEqual(len(linhas), 1)
        self.assertEqual(linhas[0][2], "SAO PAULO")


if __name__ == "__main__":
    unittest.main()
