"""Gini index of household income per person, 2022 census (SIDRA 10301): 0 is everyone with the same income, 1 is one person with it all.

IBGE publishes it for Brazil and the states only. It cannot be added up or averaged, so cities and municipalities have none.
"""

from __future__ import annotations

import json

from ..core.source import Source, SourceInfo
from .sidra import url_of

FILE = "gini_uf.json"
PATH = "t/10301/n1/all/n3/all/v/13418/p/2022"


class CensusGini(Source):
    info = SourceInfo(
        id="census_gini",
        title="Censo 2022: índice de Gini da renda (SIDRA 10301)",
        publisher="IBGE",
        homepage="https://sidra.ibge.gov.br/tabela/10301",
        license="Dados abertos do IBGE (citar a fonte)",
        description="Desigualdade da renda domiciliar por pessoa no Brasil e nos estados. Vai de 0, todos com a mesma renda, a 1, tudo com uma pessoa só.",
        used_for=["Desigualdade de renda"],
    )
    info_en = {
        "title": "2022 census: Gini index of income (SIDRA 10301)",
        "description": "Inequality of household income per person in Brazil and the states. It runs from 0, everyone with the same income, to 1, all of it with one person.",
        "used_for": ["Income inequality"],
    }

    def fetch(self, force=False):
        self.download(url_of(PATH), FILE, force=force)

    def process(self):
        rows = json.loads((self.raw_dir / FILE).read_text(encoding="utf-8-sig"))
        got = {r["D1C"]: float(r["V"]) for r in rows}
        if len(got) != 28 or not all(0.3 < v < 0.8 for v in got.values()):
            raise ValueError(f"census_gini: unexpected table: {got}")
        return {"vintage": "Censo 2022", "_files": [FILE], "year": 2022, "published": got}
