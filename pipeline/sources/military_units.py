"""Army, Navy and Air Force units by municipality, from the Ministry of Defence's list of units in its sports programme for children (Profesp, 2020).

It is the only list with every unit's town that was found on the ministry's site, and it is PARTIAL: only units that hosted the programme are on it. A
municipality without one may still have a barracks, so a missing municipality is "none on the list", never "no military presence". The PDF has no codes and
some slips, so its 218 units were matched to municipalities once, in pipeline/data/military_br.json, which also says where a name is a district or was corrected.
"""

from __future__ import annotations

import json
from collections import Counter, defaultdict
from pathlib import Path

from ..core.source import Source, SourceInfo

YEAR = 2020
FILE = "omnoprofespem.pdf"
URL = f"https://www.gov.br/defesa/pt-br/arquivos/programas_sociais/profesp/{FILE}"
LIST = Path(__file__).parent.parent / "data" / "military_br.json"
FORCES = ("navy", "army", "air")


class MilitaryUnits(Source):
    info = SourceInfo(
        id="military_units",
        title="Organizações militares no Programa Forças no Esporte",
        publisher="Ministério da Defesa",
        homepage="https://www.gov.br/defesa/pt-br/assuntos/programas-sociais/programa-forcas-no-esporte",
        license="Dados abertos do governo federal",
        description=f"Lista de {YEAR} com 218 unidades da Marinha, do Exército e da Aeronáutica e a cidade de cada uma. É parcial: só entram as que participavam do programa.",
        used_for=["Unidades militares"],
    )
    info_en = {
        "title": "Military units in the Forces in Sport programme",
        "description": f"{YEAR} list of 218 Navy, Army and Air Force units with the town of each. It is partial: only those taking part in the programme are on it.",
        "used_for": ["Military units"],
    }

    def fetch(self, force=False):
        self.download(URL, FILE, force=force, expect_binary=True)

    def process(self):
        units = json.loads(LIST.read_text(encoding="utf-8"))["units"]
        muni = defaultdict(Counter)
        for u in units:
            muni[u["muni"]][u["force"]] += 1
        if len(units) != 218:
            raise ValueError(f"military_units: {len(units)} units, the PDF has 218")
        return {"vintage": f"Ministério da Defesa, {YEAR}", "_files": [FILE], "year": YEAR, "muni": {c: {f: n[f] for f in FORCES} for c, n in sorted(muni.items())}}
