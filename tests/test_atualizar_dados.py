import datetime as dt
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import atualizar_dados as ad  # noqa: E402


class TestIntervalo(unittest.TestCase):
    def test_conta_dias_desde_a_ultima_verificacao(self):
        dias = ad.dias_desde_ultima_atualizacao()
        if dias is None:
            self.skipTest("sem js/atualizacao.js")
        texto = (ad.RAIZ / "js" / "atualizacao.js").read_text(encoding="utf-8")
        ultima = dt.datetime.fromisoformat(texto.split('"verificado": "')[1].split('"')[0])
        self.assertAlmostEqual(ad.dias_desde_ultima_atualizacao(ultima + dt.timedelta(days=8)), 8, places=3)
        self.assertAlmostEqual(ad.dias_desde_ultima_atualizacao(ultima + dt.timedelta(hours=12)), 0.5, places=3)


if __name__ == "__main__":
    unittest.main()
