"""Municipalities of the border strip (IBGE, 2024): the 150 km along the land border where the Constitution (art. 20, § 2) and Law 6,634 of 1979 set special rules.

share  part of the municipality's area inside the strip, 0..1
line   the municipality touches the border itself
twin   its seat is a twin city: a town joined to one across the border, on the government's list
Every other municipality is outside the strip.
"""

from __future__ import annotations

import re
import zipfile
from html import unescape

from ..core.source import Source, SourceInfo

YEAR = 2024
FILE = f"Mun_Faixa_de_Fronteira_Cidades_Gemeas_{YEAR}.ods"
URL = f"https://geoftp.ibge.gov.br/organizacao_do_territorio/estrutura_territorial/municipios_da_faixa_de_fronteira/{YEAR}/{FILE}"
COLUMNS = ["CD_MUN", "TOCA_LIM", "PORC_INT", "CID_GEMEA"]


def table(xml: str) -> list[list[str]]:
    """Rows of an OpenDocument sheet's XML as text, repeated cells unfolded."""
    out = []
    for row in re.findall(r"<table:table-row.*?</table:table-row>", xml, re.S):
        cells = []
        for attrs, body in re.findall(r"<table:table-cell((?:\s[^>]*?)?)(?:/>|>(.*?)</table:table-cell>)", row, re.S):
            times = re.search(r'number-columns-repeated="(\d+)"', attrs)
            cells += [unescape(re.sub(r"<[^>]+>", "", body)).strip()] * min(int(times[1]) if times else 1, 50)
        out.append(cells)
    return out


def strip(rows: list[list[str]]) -> dict[str, dict]:
    at = [rows[0].index(c) for c in COLUMNS]
    out = {}
    for r in rows[1:]:
        r = r + [""] * len(rows[0])
        code, line, share, twin = (r[i] for i in at)
        if re.fullmatch(r"\d{7}", code):
            out[code] = {"share": round(float(share.replace(",", ".")) / 100, 5), "line": line.upper() == "SIM", "twin": bool(twin)}
    return out


class IbgeBorder(Source):
    info = SourceInfo(
        id="ibge_border",
        title="Municípios da faixa de fronteira e cidades gêmeas",
        publisher="IBGE",
        homepage="https://www.ibge.gov.br/geociencias/organizacao-do-territorio/estrutura-territorial/24073-municipios-da-faixa-de-fronteira.html",
        license="Dados abertos do IBGE (citar a fonte)",
        description=f"Municípios com terras a até 150 km da fronteira terrestre em {YEAR}, os que tocam a linha de fronteira e as cidades gêmeas, coladas a uma cidade do país vizinho.",
        used_for=["Faixa de fronteira"],
    )
    info_en = {
        "title": "Municipalities of the border strip and twin cities",
        "description": f"Municipalities with land within 150 km of the land border in {YEAR}, those that touch the border line, and the twin cities, joined to a town of the neighbouring country.",
        "used_for": ["Border strip"],
    }

    def fetch(self, force=False):
        self.download(URL, FILE, force=force, expect_binary=True)

    def process(self):
        with zipfile.ZipFile(self.raw_dir / FILE) as z:
            muni = strip(table(z.read("content.xml").decode()))
        if not 580 <= len(muni) <= 600 or not 30 <= sum(m["twin"] for m in muni.values()) <= 40:
            raise ValueError(f"ibge_border: {len(muni)} municipalities, {sum(m['twin'] for m in muni.values())} twin cities")
        return {"vintage": f"IBGE, {YEAR}", "_files": [FILE], "year": YEAR, "muni": dict(sorted(muni.items()))}
