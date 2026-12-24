"""IBGE SIDRA: Brazil's and the states' own published rows, for what the municipal tables cannot add up to.

- Formal jobs (9528): the municipal table (source `sidra`) hides small cells, so its sum falls short of the published
  figure (by 2% overall, much more in a few divisions). Districts compare a city with the country, and the national and
  state panels show jobs by sector, so both need the published rows.
- Area (4714): the official area of a state includes big lagoons that belong to no municipality (Lagoa dos Patos, Lagoa Mirim).
- Crops and herds (5457, 3939): the published totals include Boa Esperança do Norte, which the 2022 municipal list lacks.
"""

from __future__ import annotations

import json

from ..core.source import Source, SourceInfo
from .sidra import parse_table, url_of

FILE = "cempre_br.json"
PATH = "t/9528/n1/all/v/708/p/2024/c12762/all"
SECTIONS = "116830,116880,116910,117296,117307,117329,117363,117484,117543,117555,117608,117666,117673,117714,117774,117788,117810,117838,117861,117888,117892"
CROPS, HERDS = "40124,40122,40106,40139,40102,40127,40112", "2670,32794,32796"
# interim key -> (raw file, path): the row of Brazil ("1") and of each state (two-digit code)
LEVELS = {
    "sections": ("cempre_uf.json", f"t/9528/n1/all/n3/all/v/708/p/2024/c12762/117897,{SECTIONS}"),
    "area": ("area_uf.json", "t/4714/n1/all/n3/all/v/6318/p/2022"),
    "crops": ("pam_uf.json", f"t/5457/n1/all/n3/all/v/214/p/2025/c782/{CROPS}"),
    "crop_value": ("pam_value_uf.json", "t/5457/n1/all/n3/all/v/215/p/2025/c782/0"),
    "herds": ("ppm_uf.json", f"t/3939/n1/all/n3/all/v/105/p/2025/c79/{HERDS}"),
}


class SidraBr(Source):
    info = SourceInfo(
        id="sidra_br",
        title="Totais do Brasil e dos estados (SIDRA 9528, 4714, 5457 e 3939)",
        publisher="IBGE",
        homepage="https://sidra.ibge.gov.br/",
        license="Dados abertos do IBGE (citar a fonte)",
        description="Valores publicados pelo IBGE para o país e os estados: empregos formais por atividade (CEMPRE 2024), sem a perda "
        "causada pelo sigilo dos municípios pequenos; área territorial oficial (2022), com as grandes lagoas; lavouras e rebanhos (2025).",
        used_for=["Totais do Brasil e dos estados", "Distritos das cidades"],
    )
    info_en = {
        "title": "Totals for Brazil and the states (SIDRA 9528, 4714, 5457 and 3939)",
        "description": "Figures IBGE publishes for the country and the states: formal jobs by activity (CEMPRE 2024), without the loss "
        "caused by confidentiality in small municipalities; official land area (2022), big lagoons included; crops and herds (2025).",
        "used_for": ["National and state totals", "City districts"],
    }

    def fetch(self, force=False):
        self.download(url_of(PATH), FILE, force=force)
        for file, path in LEVELS.values():
            self.download(url_of(path), file, force=force)

    def _rows(self, file) -> dict[str, dict]:
        """Territory code -> {category: value}."""
        out: dict = {}
        parse_table(json.loads((self.raw_dir / file).read_text(encoding="utf-8-sig")), out, {})
        return {code: {k.split("|")[1]: v for k, v in row.items()} for code, row in out.items()}

    def process(self):
        out = {"vintage": "CEMPRE 2024; Censo 2022; PAM, PPM 2025", "_files": [FILE, *(f for f, _ in LEVELS.values())],
               "jobs": self._rows(FILE)["1"]}
        for key, (file, _) in LEVELS.items():
            rows = self._rows(file)
            out[key] = {c: r["-"] for c, r in rows.items()} if key in ("area", "crop_value") else rows
        return out
