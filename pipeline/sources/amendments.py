"""Budget amendments paid to town halls and state governments (Portal da Transparência), in whole reais: money members of Congress steer in the federal budget.

Counted for a municipality: payments whose beneficiary is, by legal nature, the municipality itself or a municipal public fund. Payments to companies,
non-profits and state bodies located there are not. `state` adds up state governments, their funds and bodies: it is also what reaches the Federal
District, which has no town hall. The file names every beneficiary, individuals included: it is read inside the zip and only sums leave this module.

Only one year is used. Earlier years do not compare: in 2024, R$ 19.3 bn went to the books as paid to a company controlled by the federal government
(the bank that passes the money on), against 0.15 bn in 2025, so the town halls that got it cannot be told.

The file has names, no IBGE code: all are matched, 9 of them through ALIAS and the rest of the odd ones through the list of receita.py. The file covers every
payment, so a municipality without a row received zero. Brasília and Fernando de Noronha have no town hall: unknown, not zero.
"""

from __future__ import annotations

import csv
import io
import zipfile
from collections import Counter

from ..core.source import Source, SourceInfo
from .ibge_localidades import IbgeLocalidades, by_name, fold
from .receita import ALIAS as OTHER_NAMES

YEAR = 2025
ARCHIVE = ("EmendasParlamentares.zip", "https://portaldatransparencia.gov.br/download-de-dados/emendas-parlamentares/UNICO")
MEMBER = "EmendasParlamentares_PorFavorecido.csv"
MUNICIPAL = {"Município", "Fundo Público da Administração Direta Municipal"}
STATE = {"Fundo Público da Administração Direta Estadual ou do Distrito Federal", "Estado ou Distrito Federal",
         "Órgão Público do Poder Executivo Estadual ou do Distrito Federal"}
NO_TOWN_HALL = {"5300108", "2605459"}
BILLIONS = 32.55  # paid to town halls in YEAR, as the file adds up on 24 Dec 2026

ALIAS = {
    ("SP", "EMBU"): "Embu das Artes", ("RN", "AÇU"): "Assú", ("RN", "PRESIDENTE JUSCELINO"): "Serra Caiada", ("CE", "ITAPAGÉ"): "Itapajé",
    ("PB", "SERIDÓ"): "São Vicente do Seridó", ("MG", "BARÃO DE MONTE ALTO"): "Barão do Monte Alto", ("SP", "SÃO LUÍS DO PARAITINGA"): "São Luiz do Paraitinga",
    ("RN", "AUGUSTO SEVERO"): "Campo Grande", ("MG", "SÃO THOMÉ DAS LETRAS"): "São Tomé das Letras",
}


def cents(text: str) -> int:
    """'1.234,56' -> 123456"""
    whole, comma, part = text.partition(",")
    if not (comma and len(part) == 2 and part.isdigit() and whole.lstrip("-").replace(".", "").isdigit()):
        raise ValueError(f"amendments: unexpected amount {text!r}")
    return int(whole.replace(".", "") + part)


def finder(codes: dict[tuple[str, str], str]):
    """(state, name in the file) -> IBGE code; an unknown name is an error."""
    alias = {(uf, fold(a)): fold(b) for (uf, a), b in {**OTHER_NAMES, **ALIAS}.items()}
    memo: dict = {}

    def find(uf: str, name: str) -> str:
        if (uf, name) not in memo:
            key = fold(name)
            memo[uf, name] = codes.get((uf, key)) or codes.get((uf, alias.get((uf, key), "")))
            if memo[uf, name] is None:
                raise ValueError(f"amendments: cannot place {name!r} ({uf})")
        return memo[uf, name]

    return find


def add_up(rows, find, year: int) -> tuple[Counter, Counter]:
    """(IBGE code -> cents, state -> cents of the state government) of one year."""
    muni, state = Counter(), Counter()
    for r in rows:
        if r["Ano/Mês"][:4] != str(year):
            continue
        if r["Natureza Jurídica"] in MUNICIPAL:
            muni[find(r["UF Favorecido"], r["Município Favorecido"])] += cents(r["Valor Recebido"])
        elif r["Natureza Jurídica"] in STATE:
            state[r["UF Favorecido"]] += cents(r["Valor Recebido"])
    return muni, state


class Amendments(Source):
    info = SourceInfo(
        id="amendments",
        title="Emendas parlamentares por favorecido",
        publisher="Portal da Transparência (CGU)",
        homepage="https://portaldatransparencia.gov.br/emendas",
        license="Dados abertos do governo federal",
        description="Dinheiro que deputados e senadores destinaram no orçamento federal e que foi pago em 2025 a prefeituras, fundos municipais e governos estaduais. O site usa só somas, sem nomes de favorecidos.",
        used_for=["Emendas parlamentares"],
    )
    info_en = {
        "title": "Budget amendments by beneficiary",
        "description": "Money that members of Congress steered in the federal budget and that was paid in 2025 to town halls, municipal funds and state governments. The site uses sums only, with no beneficiary's name.",
        "used_for": ["Budget amendments"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        self.download(ARCHIVE[1], ARCHIVE[0], force=force, expect_binary=True)

    def process(self):
        with zipfile.ZipFile(self.raw_dir / ARCHIVE[0]) as z, z.open(MEMBER) as raw:
            muni, state = add_up(csv.DictReader(io.TextIOWrapper(raw, "latin-1", newline=""), delimiter=";"), finder(by_name()), YEAR)
        if abs(sum(muni.values()) / 1e11 - BILLIONS) > 0.01 or NO_TOWN_HALL & set(muni) or min(muni.values()) < 0:
            raise ValueError(f"amendments: town halls add up to {sum(muni.values()) / 1e11:.2f} bn, expected {BILLIONS}")
        known = IbgeLocalidades().rows()
        ufs = sorted({r["uf"] for r in known.values()})
        return {"vintage": f"Portal da Transparência, {YEAR}", "_files": [ARCHIVE[0]], "year": YEAR,
                "muni": {c: None if c in NO_TOWN_HALL else round(muni[c] / 100) for c in known}, "state": {u: round(state[u] / 100) for u in ufs}}
