"""Deaths from external causes by municipality of residence (Ministry of Health, SIM), from the TabNet table builder.

The table lists only municipalities with at least one such death in the year. Codes have six digits; deaths whose
municipality is unknown come in one "MUNICIPIO IGNORADO" row per state and are counted apart.
"""

from __future__ import annotations

import html
import re
from urllib.parse import quote

from ..core import fetch
from ..core.source import Source, SourceInfo
from .ibge_localidades import IbgeLocalidades, by_prefix6

YEARS = [2023, 2024, 2025]  # 2026 is still preliminary
URL = "http://tabnet.datasus.gov.br/cgi/tabcgi.exe?sim/cnv/ext10br.def"
FORM = {"Linha": "Município", "Coluna": "Grande_Grupo_CID10", "Incremento": "Óbitos_p/Residênc", "Arquivos": "extbr{yy}.dbf",
        "SGrande_Grupo_CID10": "TODAS_AS_CATEGORIAS__", "formato": "prn", "mostre": "Mostra"}
GROUPS = {"X85-Y09": "assault", "Y10-Y34": "undetermined"}  # ICD-10 blocks


def body(year: int) -> str:
    def enc(s):
        return quote(s, encoding="latin-1", safe="")

    return "&".join(f"{enc(k)}={enc(v.format(yy=year % 100))}" for k, v in FORM.items())


def parse(text: str) -> tuple[dict[str, dict], dict, dict]:
    """(rows by six-digit code, deaths of unknown municipality, the table's own total)."""
    lines = re.findall(r'^"[^\n]*;[^\n]*$', html.unescape(text), re.M)
    if not lines:
        raise ValueError("sim: no table in the answer")
    split = [[c.strip().strip('"') for c in line.split(";")] for line in lines]
    at = {key: next(i for i, c in enumerate(split[0]) if c.startswith(block)) for block, key in GROUPS.items()}
    rows, unknown, total = {}, dict.fromkeys(at, 0), None
    for cells in split[1:]:
        n = {k: 0 if cells[i] == "-" else int(cells[i]) for k, i in at.items()}
        if m := re.match(r"(\d{6}) ", cells[0]):
            rows[m[1]] = n
        elif cells[0].strip() == "Total":
            total = n
        elif "IGNORADO" in cells[0].upper():
            unknown = {k: v + n[k] for k, v in unknown.items()}
        else:
            raise ValueError(f"sim: unexpected row {cells[0]!r}")
    for k in at:
        if total is None or sum(r[k] for r in rows.values()) + unknown[k] != total[k]:
            raise ValueError(f"sim: rows do not add up to the table's total ({k})")
    return rows, unknown, total


class Sim(Source):
    info = SourceInfo(
        id="sim",
        title="Sistema de Informações sobre Mortalidade (SIM): causas externas",
        publisher="Ministério da Saúde / DataSUS",
        homepage="https://datasus.saude.gov.br/informacoes-de-saude-tabnet/",
        license="Dados abertos do governo federal",
        description="Mortes por agressão e por causa externa de intenção indeterminada, pelo município em que a vítima morava.",
        used_for=["Mortes de intenção indeterminada"],
    )
    info_en = {
        "title": "Mortality Information System (SIM): external causes",
        "description": "Deaths by assault and from external causes of undetermined intent, by the municipality where the victim lived.",
        "used_for": ["Deaths of undetermined intent"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        for y in YEARS:
            fetch.download_post(self.id, URL, body(y), f"external_causes_{y}.html", force=force)

    def process(self):
        codes, muni, unplaced, total = by_prefix6(), {}, dict.fromkeys(GROUPS.values(), 0), dict.fromkeys(GROUPS.values(), 0)
        files = [f"external_causes_{y}.html" for y in YEARS]
        for f in files:
            rows, unknown, whole = parse((self.raw_dir / f).read_text(encoding="latin-1"))
            for six, n in rows.items():
                if six not in codes:
                    print(f"    ! unknown municipality code {six!r}, left out")
                    continue
                old = muni.setdefault(codes[six], dict.fromkeys(n, 0))
                muni[codes[six]] = {k: old[k] + v for k, v in n.items()}
            unplaced = {k: v + unknown[k] for k, v in unplaced.items()}
            total = {k: v + whole[k] for k, v in total.items()}
        return {"vintage": f"SIM {YEARS[0]}-{YEARS[-1]}", "_files": files, "years": YEARS, "muni": dict(sorted(muni.items())), "unplaced": unplaced, "total": total}
