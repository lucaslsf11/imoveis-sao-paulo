"""Testes do cálculo de segurança.  Rodar: python -m unittest discover tests"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import importar_criminalidade as ic  # noqa: E402


class TestCategoria(unittest.TestCase):
    def test_roubos(self):
        for n in ("ROUBO - OUTROS", "ROUBO DE VEÍCULO", "ROUBO DE CARGA"):
            self.assertEqual(ic.categoria(n), "roubos", n)

    def test_furtos(self):
        for n in ("FURTO - OUTROS", "FURTO DE VEÍCULO"):
            self.assertEqual(ic.categoria(n), "furtos", n)

    def test_graves(self):
        self.assertEqual(ic.categoria("HOMICÍDIO DOLOSO"), "graves")
        self.assertEqual(ic.categoria("LATROCÍNIO"), "graves")

    def test_ignora_outros_tipos(self):
        for n in ("HOMICÍDIO CULPOSO POR ACIDENTE DE TRÂNSITO", "ESTUPRO", "", None):
            self.assertIsNone(ic.categoria(n), n)


class TestColunas(unittest.TestCase):
    def test_nomes_de_2025_e_2026_ficam_iguais(self):
        self.assertEqual(ic.normalizar_coluna("NOME_MUNICIPIO_CIRCUNCRIÇÃO"), "NOME_MUNICIPIO_CIRCUNSCRICAO")
        self.assertEqual(ic.normalizar_coluna("NOME_MUNICIPIO_CIRCUNSCRICAO"), "NOME_MUNICIPIO_CIRCUNSCRICAO")
        self.assertEqual(ic.normalizar_coluna("COD IBGE"), "COD_IBGE")


class TestGrade(unittest.TestCase):
    def test_centro_da_celula_cai_na_propria_celula(self):
        lat, lng = -23.5505, -46.6333  # Praça da Sé
        i, j = ic.celula(lat, lng)
        self.assertEqual(ic.celula(*ic.centro(i, j)), (i, j))

    def test_celulas_tem_cerca_de_250_m(self):
        a = ic.centro(100, 100)
        self.assertAlmostEqual(ic.dist_m(*a, *ic.centro(101, 100)), 250, delta=2)
        self.assertAlmostEqual(ic.dist_m(*a, *ic.centro(100, 101)), 250, delta=5)

    def test_raio_de_500_m_inclui_vizinhas_e_exclui_longe(self):
        i, j = 200, 120
        celulas = {(i, j): [1, 0, 0], (i + 1, j): [2, 0, 0], (i, j + 2): [4, 0, 0], (i + 3, j): [100, 0, 0]}
        tot = ic.crimes_no_raio(*ic.centro(i, j), celulas)
        self.assertEqual(tot, [7, 0, 0])  # 0 m + 250 m + 500 m entram; 750 m fica fora


class TestNiveis(unittest.TestCase):
    def test_limites_sao_multiplos_da_mediana(self):
        med, limites = ic.calcular_limites([10, 20, 50, 80, 400])
        self.assertEqual(med, 50)
        self.assertEqual(limites, [300, 150, 75, 25])

    def test_nivel_por_roubos(self):
        limites = [300, 150, 75, 25]
        self.assertEqual([ic.nivel(x, limites) for x in (400, 300, 299, 150, 75, 25, 24)], [1, 1, 2, 2, 3, 4, 5])

    def test_homicidios_rebaixam_para_nivel_2(self):
        limites = [300, 150, 75, 25]
        self.assertEqual(ic.nivel(10, limites, graves_1km=ic.HOMICIDIOS_ALERTA), 2)
        self.assertEqual(ic.nivel(10, limites, graves_1km=ic.HOMICIDIOS_ALERTA - 1), 5)
        self.assertEqual(ic.nivel(400, limites, graves_1km=9), 1, "não melhora quem já é nível 1")


if __name__ == "__main__":
    unittest.main()
