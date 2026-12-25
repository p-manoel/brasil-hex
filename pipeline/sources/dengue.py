"""Probable dengue cases by municipality of residence (Ministry of Health, Sinan), one figure per year, from TabNet (see _tabnet.py).

Probable means every notified case except the discarded ones, confirmed in a laboratory or not. The year is the year of
notification. A municipality without a row had no probable case notified: 0, which cannot be told apart from cases that
nobody notified. The two years are kept apart because they differ so much: four times as many cases in 2024 as in 2025.
"""

from __future__ import annotations

from ..core.source import Source, SourceInfo
from . import _tabnet
from .ibge_localidades import IbgeLocalidades

YEARS = [2024, 2025]
FILE = "dengue_{}.html"


def by_year(tables: dict[str, dict[str, dict]]) -> dict[str, dict]:
    """{year: {code: {"cases": n}}} -> {code: {year: n}}; a place listed in one year only had no case in the other."""
    return {code: {y: rows.get(code, {"cases": 0})["cases"] for y, rows in tables.items()} for code in sorted(set().union(*tables.values()))}


class Dengue(Source):
    info = SourceInfo(
        id="dengue",
        title="Sinan: casos prováveis de dengue",
        publisher="Ministério da Saúde / DataSUS",
        homepage="https://datasus.saude.gov.br/informacoes-de-saude-tabnet/",
        license="Dados abertos do governo federal",
        description="Casos notificados de dengue, menos os descartados, pelo município em que a pessoa morava.",
        used_for=["Dengue"],
    )
    info_en = {
        "title": "Sinan: probable dengue cases",
        "description": "Notified dengue cases, except the discarded ones, by the municipality where the person lived.",
        "used_for": ["Dengue"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        for y in YEARS:
            form = _tabnet.body("Município_de_residência", _tabnet.NO_COLUMN, "Casos_Prováveis", f"dengbr{y % 100}.dbf")
            _tabnet.download(self.id, "sinannet/cnv/denguebbr.def", form, FILE.format(y), force=force)

    def process(self):
        muni, unplaced, total = {}, {}, {}
        for y in map(str, YEARS):
            muni[y], unknown, whole = _tabnet.add_up([self.raw_dir / FILE.format(y)], {"Casos Prováveis": "cases"})
            unplaced[y], total[y] = unknown["cases"], whole["cases"]
        return {
            "vintage": f"Sinan {YEARS[0]}-{YEARS[-1]}", "_files": [FILE.format(y) for y in YEARS], "years": YEARS,
            "muni": by_year(muni), "unplaced": unplaced, "total": total,
        }
