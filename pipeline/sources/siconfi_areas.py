"""What each town hall, state and the Union spent by area (health, schools…) in one year, from their own accounts (SICONFI), in whole reais.

Annex I-E of the annual accounts (DCA), column "Despesas Liquidadas", as in siconfi_payroll. The 28 areas are the "functions" every government in Brazil has to
use (Portaria MOG 42/1999). `all` is their sum: spending without money that moves inside the same government, which would count twice.
In every set of accounts delivered the areas add up to the total to the cent, and no area is written as zero. So an area that is missing is a true 0, with
one exception: COUNCIL. Every municipality has a council, so accounts without that area left the council out, and it is null. So is one that is smaller than
the payroll the council itself filed (corrections_br.json, "council").
An area with a negative amount is null. Without accounts, or when another official source shows that the total is wrong (see `doubt`), the row is null.
pipeline/data/corrections_br.json ("areas") has what replaces it: annex 2 of the town's fiscal report (RREO), the same areas, or a state audit court.
São Paulo and Rio de Janeiro have an audit court of their own, filed under the council: `audit_court` is that part.
"""

import json
import re

from ..core.corrections import COUNCIL as COUNCIL_BY_HAND
from ..core.corrections import corrected
from ..core.source import SourceInfo
from ._kept import bundle
from .ibge_localidades import IbgeLocalidades
from .siconfi import BRASILIA, NORONHA
from .siconfi_payroll import API, COLUMN, UNION, YEAR, SiconfiPayroll

AREAS = tuple(f"{n:02}" for n in range(1, 29))
COUNCIL = "01"
AREA, TOTAL = re.compile(r"(\d\d) - "), "Despesas Exceto Intraorçamentárias"
AUDIT_COURT, WITH_COURT = "01.032 - ", ("3550308", "3304557")
APART = 0.2  # how far the total may be from the one of the payroll's source


def wanted(x: dict) -> bool:
    return x["coluna"] == COLUMN and (x["conta"] == TOTAL or bool(AREA.match(x["conta"])) or x["conta"].startswith(AUDIT_COURT))


def areas(items: list[dict]) -> dict | None:
    """{all, 01…28} from annex I-E, or None without accounts. Exact reais: a negative amount is still there."""
    got = {}
    for x in items:
        if wanted(x):
            if x["conta"] in got:
                raise ValueError(f"siconfi_areas: {x['cod_ibge']} repeats {x['conta']}")
            got[x["conta"]] = x["valor"]
    if not got.get(TOTAL):
        return None
    row = dict.fromkeys(AREAS, 0.0) | {m[1]: v for k, v in got.items() if (m := AREA.match(k))}
    if set(row) != set(AREAS) or abs(sum(row.values()) - got[TOTAL]) > 1:
        raise ValueError(f"siconfi_areas: {items[0]['cod_ibge']}: the areas do not add up, so a missing one is not a zero")
    return {"all": got[TOTAL], **row}


def usable(row: dict, town: bool) -> dict:
    """Whole reais, and null where the accounts cannot be right."""
    out = {k: round(v) if v >= 0 else None for k, v in row.items()}
    if town and not out[COUNCIL]:
        out[COUNCIL] = None
    return out


def doubt(row: dict, spending: int | None) -> str | None:
    """Why the areas of a town hall cannot be right. spending: the total that the map uses for the payroll, which may come from another official source."""
    if spending is None:
        return "the accounts of the same year are not usable"
    if abs(row["all"] / spending - 1) > APART:
        return "the total is far from the one in another official source"
    return None


class SiconfiAreas(SiconfiPayroll):
    info = SourceInfo(
        id="siconfi_areas",
        title="Gasto por área de estados, municípios e União (Siconfi, DCA, anexo I-E)",
        publisher="Tesouro Nacional",
        homepage="https://siconfi.tesouro.gov.br/",
        license="ODbL",
        description="Quanto cada governo gastou em saúde, educação, câmara municipal e outras áreas, nas contas que entregou ao Tesouro.",
        used_for=["Gastos por área"],
    )
    info_en = {
        "title": "Spending by area of states, municipalities and the Union (Siconfi, DCA, annex I-E)",
        "description": "How much each government spent on health, education, the municipal council and other areas, in the accounts it sent to the National Treasury.",
        "used_for": ["Spending by area"],
    }
    requires = ["ibge_localidades", "siconfi_payroll"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        query = f"dca?an_exercicio={YEAR}&no_anexo=DCA-Anexo%20I-E"
        content = lambda: {c: [x for x in self.ask(query, c, self.raw_dir / f"dca{YEAR}-ie" / f"{c}.json.gz", force) if wanted(x)] for c in self.codes()}  # noqa: E731
        bundle(self.id, API + query + "&id_ente=<code>", f"areas-{YEAR}.json", content, "one answer per government; only the lines used", force=force)

    def process(self):
        from ..core.store import load_interim
        got = json.loads((self.raw_dir / f"areas-{YEAR}.json").read_text(encoding="utf-8"))
        if set(got) != set(self.codes()):
            raise ValueError("siconfi_areas: the download is not complete")
        ufs = {c[:2]: m["uf"] for c, m in IbgeLocalidades().rows().items()} | {UNION: UNION}
        paid, rows = load_interim("siconfi_payroll")["muni"], {c: areas(items) for c, items in got.items()}
        muni, doubts, negative = {BRASILIA: None}, {}, {}
        for c, row in rows.items():
            if len(c) != 7:
                continue
            if row and (why := doubt(row, (paid.get(c) or {}).get("spending"))):
                doubts[c], row = why, None
            muni[c] = row and usable(row, True)
            if row and (bad := [a for a in AREAS if row[a] < 0]):
                negative[c] = bad
        for c, x in corrected("areas").items():
            doubts.pop(c, None)
            negative.pop(c, None)
            muni[c] = x["value"] and usable({"all": sum(x["value"].values()), **dict.fromkeys(AREAS, 0), **x["value"]}, True)
            if not x["value"]:
                doubts[c] = x["why"]
        for c, x in corrected(COUNCIL_BY_HAND).items():
            muni[c][COUNCIL] = x["value"]
        state = {ufs[c]: usable(row, False) for c, row in rows.items() if len(c) <= 2 and row}
        if len(state) != 28:
            raise ValueError("siconfi_areas: a state or the Union without accounts")
        if muni.get(NORONHA):
            raise ValueError("siconfi_areas: Fernando de Noronha has accounts now")
        court = {c: round(next(x["valor"] for x in got[c] if x["conta"].startswith(AUDIT_COURT))) for c in WITH_COURT}
        return {"vintage": f"Tesouro Nacional, Siconfi, DCA {YEAR}", "_files": [f"areas-{YEAR}.json"], "year": YEAR, "areas": list(AREAS), "audit_court": court,
                "state": state, "muni": dict(sorted(muni.items())), "doubts": doubts, "negative": negative}
