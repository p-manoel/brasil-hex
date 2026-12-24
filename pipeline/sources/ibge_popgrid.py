import re

import pyogrio

from ..core.source import Source, SourceInfo

URL = (
    "https://geoftp.ibge.gov.br/recortes_para_fins_estatisticos/grade_estatistica/censo_2022/grade_5km/BR5KM_20251002.zip"
)
FILE = "BR5KM_20251002.zip"


class IbgePopgrid(Source):
    info = SourceInfo(
        id="ibge_popgrid",
        title="Grade Estatística do Censo 2022, células de 5 km",
        publisher="IBGE",
        homepage="https://www.ibge.gov.br/geociencias/organizacao-do-territorio/estrutura-territorial/27385-grade-estatistica.html",
        license="Dados abertos do IBGE (citar a fonte)",
        description="Moradores por célula de 5 km. Diz em que parte de cada município as pessoas vivem, para que os dados "
        "municipais caiam nos hexágonos certos. A grade soma 203.002.064 pessoas, 99,96% do Censo.",
        used_for=["Pesos por população", "Densidade"],
    )
    info_en = {
        "title": "Censo 2022 statistical grid, 5 km cells",
        "description": "Residents per 5 km cell. It tells where in each municipality people live, so municipal figures land on "
        "the right hexes. The grid adds up to 203,002,064 people, 99.96% of the census.",
        "used_for": ["Population weights", "Density"],
    }

    def fetch(self, force=False):
        self.download(URL, FILE, force=force, expect_binary=True)

    def process(self):
        """Populated cells only: e, n = lower-left corner in km of IBGE Albers (brgrid.IBGE_ALBERS)."""
        d = pyogrio.read_dataframe(f"/vsizip/{self.raw_dir / FILE}/BR5KM.shp", read_geometry=False)
        e, n, pop = [], [], []
        for name, total in sorted(zip(d["nome_5KM"], d["TOTAL"])):
            if total > 0:
                m = re.fullmatch(r"5KME(\d+)N(\d+)", name)
                e.append(int(m[1]))
                n.append(int(m[2]))
                pop.append(int(total))
        return {"vintage": "Censo 2022", "_files": [FILE], "cell_km": 5, "e": e, "n": n, "pop": pop}
