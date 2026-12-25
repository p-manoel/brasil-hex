"""Bolsa Família money paid in each municipality over one calendar year (MDS), in whole reais. bolsa.py has the families of the latest month.

A municipality without one of the twelve months is an error, except the one installed during 2025.
"""

from __future__ import annotations

import csv
from collections import defaultdict

from ..core.source import Source, SourceInfo
from .ibge_localidades import IbgeLocalidades, by_prefix6

YEAR = 2025
FILE = f"misocial_{YEAR}.csv"
VALUE = "valor_repassado_bolsa_familia_s"
URL = f"https://aplicacoes.mds.gov.br/sagi/servicos/misocial?q=*:*&fq=anomes_s:%5B{YEAR}01%20TO%20{YEAR}12%5D&wt=csv&rows=80000&fl=anomes_s,codigo_ibge,{VALUE}"


def add_up(rows, codes: dict[str, str]) -> dict[str, dict[str, float]]:
    """IBGE code -> {month: reais}. A month without a value is left out."""
    out: dict = defaultdict(dict)
    for r in rows:
        code, value = codes.get(r["codigo_ibge"].strip()), r[VALUE].strip()
        if code and value:
            if r["anomes_s"] in out[code]:
                raise ValueError(f"bolsa_paid: {code} repeats {r['anomes_s']}")
            out[code][r["anomes_s"]] = float(value)
    return out


class BolsaPaid(Source):
    info = SourceInfo(
        id="bolsa_paid",
        title=f"Bolsa Família: valor pago em {YEAR} por município",
        publisher="Ministério do Desenvolvimento e Assistência Social (MDS)",
        homepage="https://aplicacoes.mds.gov.br/sagi/",
        license="Dados abertos do governo federal",
        description=f"Dinheiro do Bolsa Família pago às famílias de cada município, soma dos doze meses de {YEAR}.",
        used_for=["Dinheiro federal recebido", "Saldo com a União"],
    )
    info_en = {
        "title": f"Bolsa Família: amount paid in {YEAR} by municipality",
        "description": f"Bolsa Família money paid to the families of each municipality, the twelve months of {YEAR} added up.",
        "used_for": ["Federal money received", "Balance with the federal government"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        self.download(URL, FILE, force=force)

    def process(self):
        with open(self.raw_dir / FILE, newline="", encoding="utf-8-sig") as f:
            got = add_up(csv.DictReader(f), by_prefix6())
        short = [c for c in IbgeLocalidades().rows() if len(got.get(c, {})) != 12]
        if set(short) - {"5101837"}:
            raise ValueError(f"bolsa_paid: municipalities without twelve months: {short[:5]} ({len(short)})")
        return {"vintage": f"MDS, {YEAR}", "_files": [FILE], "year": YEAR, "muni": {c: round(sum(v.values())) for c, v in sorted(got.items())}}
