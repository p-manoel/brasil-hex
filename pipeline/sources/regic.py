"""REGIC 2018: which city (population arrangement or lone municipality) each municipality belongs to, and its rank."""

from __future__ import annotations

import re

import openpyxl

from ..core.source import Source, SourceInfo

URL = (
    "https://geoftp.ibge.gov.br/organizacao_do_territorio/divisao_regional/regioes_de_influencia_das_cidades/"
    "Regioes_de_influencia_das_cidades_2018_Resultados_definitivos/base_tabular/"
    "REGIC2018_Municipios_Hierarquia_e_regiao.xlsx"
)
FILE = "REGIC2018_Municipios_Hierarquia_e_regiao.xlsx"


def city_name(arrangement: str) -> str:
    """"Arranjo Populacional de Petrolina/PE - Juazeiro/BA" -> "Petrolina - Juazeiro" (Brazilian side only)."""
    text = re.sub(r"^Arranjo Populacional (Internacional )?(de|do|da) ", "", arrangement.strip())
    names = []
    for part in text.split(" - "):
        name, _, country_or_uf = part.partition("/")
        if country_or_uf in ("", "Brasil") or len(country_or_uf) == 2:
            names.append(name)
    return " - ".join(names)


class Regic(Source):
    info = SourceInfo(
        id="regic",
        title="Regiões de Influência das Cidades (REGIC) 2018",
        publisher="IBGE",
        homepage="https://www.ibge.gov.br/geociencias/organizacao-do-territorio/redes-e-fluxos-geograficos.html",
        license="Dados abertos do IBGE (citar a fonte)",
        description="Cidades e seu nível na hierarquia urbana (de 1A, metrópole, a 5, centro local).",
        used_for=["Cidades e hierarquia urbana"],
    )
    info_en = {
        "title": "Regions of Influence of Cities (REGIC) 2018",
        "description": "City units and their level in the urban hierarchy (1A metropolis to 5 local centre).",
        "used_for": ["City units and tiers"],
    }

    def fetch(self, force=False):
        self.download(URL, FILE, force=force, expect_binary=True)

    def process(self):
        sheet = openpyxl.load_workbook(self.raw_dir / FILE, read_only=True).worksheets[0]
        rows = sheet.iter_rows(values_only=True)
        header = next(rows)
        muni = {}
        for values in rows:
            r = dict(zip(header, values))
            if not r["codmun"]:
                continue
            arrangement = r["Arranjo Populacional"]
            muni[str(r["codmun"])] = {
                "city": str(r["codcid"]),
                "city_name": city_name(arrangement) if arrangement else r["Município"],
                "tier": str(r["Hierarquia 3"]).split(" - ")[0],
            }
        return {"vintage": "REGIC 2018", "_files": [FILE], "muni": dict(sorted(muni.items()))}
