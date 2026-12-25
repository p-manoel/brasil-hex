"""Live births (SINASC) and deaths under one year of age (SIM), three years added up, from TabNet (see _tabnet.py).

Both are counted where the mother (births) or the child (deaths) lived. They are the counts as registered: the ministry's own
mortality rates for the states correct for deaths and births that were never registered, and come out a little higher. A
municipality with births and no row among the deaths had none registered: 0. In most municipalities a rate rests on fewer
than ten deaths in three years.
"""

from __future__ import annotations

import html
import re

from ..core.source import Source, SourceInfo
from . import _tabnet
from .ibge_localidades import IbgeLocalidades

YEARS = [2023, 2024, 2025]
TABLES = {  # key: (definition, measure, database, file)
    "births": ("sinasc/cnv/nvbr.def", "Nascim_p/resid.mãe", "nvbr{}.dbf", "births_{}.html"),
    "deaths": ("sim/cnv/inf10br.def", "Óbitos_p/Residênc", "infbr{}.dbf", "deaths_{}.html"),
}


def final_until(text: str) -> int:
    """Last year the page's own note calls final; later ones are preliminary."""
    if not (m := re.search(r"Dados finais disponíveis até (\d{4})", html.unescape(text))):
        raise ValueError("infant: the table no longer says which years are final")
    return int(m[1])


def join(births: dict[str, dict], deaths: dict[str, dict]) -> dict[str, dict]:
    if odd := sorted(deaths.keys() - births.keys()):
        raise ValueError(f"infant: deaths but no births in {odd}")
    return {code: {**n, "deaths": deaths.get(code, {"deaths": 0})["deaths"]} for code, n in births.items()}


class Infant(Source):
    info = SourceInfo(
        id="infant",
        title="Nascidos vivos (SINASC) e óbitos infantis (SIM)",
        publisher="Ministério da Saúde / DataSUS",
        homepage="https://datasus.saude.gov.br/informacoes-de-saude-tabnet/",
        license="Dados abertos do governo federal",
        description="Nascidos vivos e mortes antes de um ano de idade, pelo município em que a mãe ou a criança morava.",
        used_for=["Mortalidade infantil"],
    )
    info_en = {
        "title": "Live births (SINASC) and infant deaths (SIM)",
        "description": "Live births and deaths before one year of age, by the municipality where the mother or the child lived.",
        "used_for": ["Infant mortality"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        for definition, measure, dbf, file in TABLES.values():
            for y in YEARS:
                form = _tabnet.body("Município", _tabnet.NO_COLUMN, measure, dbf.format(y % 100))
                _tabnet.download(self.id, definition, form, file.format(y), force=force)

    def process(self):
        parts, files = {}, []
        for key, (_, measure, _, file) in TABLES.items():
            names = [file.format(y) for y in YEARS]
            for name in names:
                if final_until((self.raw_dir / name).read_text(encoding="latin-1")) < YEARS[-1]:
                    raise ValueError(f"infant: {YEARS[-1]} is still preliminary in {name}")
            parts[key] = _tabnet.add_up([self.raw_dir / n for n in names], {measure.replace("_", " "): key})
            files += names
        (births, *b), (deaths, *d) = parts["births"], parts["deaths"]
        return {
            "vintage": f"SINASC / SIM {YEARS[0]}-{YEARS[-1]}", "_files": files, "years": YEARS,
            "muni": join(births, deaths), "unplaced": b[0] | d[0], "total": b[1] | d[1],
        }
