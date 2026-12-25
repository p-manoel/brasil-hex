"""Credit grade of town halls and states (Capag, National Treasury), from the accounts of 2025.

The grade says whether the federal government would guarantee a loan to that government. It is a letter, so it cannot be added up or averaged.
None = no grade: "n.d." (the figures do not allow it), "n.e." (accounts too poor to be graded) or the publisher's own "#N/A" (Calçoene, AP).
It is never a bad grade; `why` keeps which of the three it is, or "withheld": the Treasury gave a grade that the map leaves out (WITHHELD).

SHORT: 29 town halls whose net current revenue in the file is under 60% of that in their own annual accounts and does not cover what they spent in the
year (in 26, not even the FPM and the FUNDEB the Treasury paid them). Their debt and revenue in reais and the two indicators divided by revenue are None.
A grade is kept only if the right revenue gives the same letter by the Treasury's own bands: debt A < 60% <= B < 100% <= C, spending A < 85% <= B < 95% <= C,
cash A >= 5% > B > 0 >= C (they give the published letter in all 4,971 town halls with the three indicators). Spending at C or no free cash makes
the grade C with any revenue, or D when the three are C. Each figure left out has a case in pipeline/data/audit_br.json.

The municipal file is a preview the Treasury says does not bind it: the official grade is worked out when a loan is requested.
Not in it: Brasília (the Federal District is graded as a state), Fernando de Noronha and Boa Esperança do Norte.

Indicators are fractions: debt / net current revenue; current spending / current revenue; (cash - bills due) / net current revenue.
Debt and revenue also come in whole reais: those can be added up.
"""

from __future__ import annotations

import csv
from collections import Counter

from ..core.source import Source, SourceInfo
from .ibge_localidades import IbgeLocalidades

YEAR = 2025  # of the accounts
POSITION = "2026-09-01"
TT = "https://www.tesourotransparente.gov.br/ckan/dataset"
MUNIS = (f"capag-municipios-{POSITION}.xlsx", f"{TT}/9ff93162-409e-48b5-91d9-cf645a47fdfc/resource/9dbb54de-508e-4c25-b10f-f887e214d660/download/capag-municipios-posicao-2026-set-1.xlsx")
STATES = ("capag-estados-2026.csv", f"{TT}/f04a675e-4e5a-4e88-98de-acc3e22bf778/resource/dc028412-ceaa-4f2a-94cb-fa02b620dcde/download/planilhacapag2026.csv")
MANUALS = (("metadados-municipios.pdf", f"{TT}/9ff93162-409e-48b5-91d9-cf645a47fdfc/resource/f3d005e7-97fb-4c9c-aefd-0d0288d54dfb/download/metadadoscapagmunicipios.pdf"),
           ("metadados-estados.pdf", f"{TT}/f04a675e-4e5a-4e88-98de-acc3e22bf778/resource/52163ec6-2b97-4861-a25f-447e4cfbb58c/download/metadados-estados.pdf"))

GRADES = ("A+", "A", "B+", "B", "C", "D")  # best to worst
PARTS = ("A", "B", "C")
NONE = {"n.d.", "n.e.", "#N/A"}
PUBLISHED = {"C": 2274, "A": 1096, "B": 963, "A+": 418, "B+": 200, "D": 20, "n.d.": 426, "n.e.": 170, "#N/A": 1}  # of the file of POSITION
SHORT = ("1501907", "1506104", "1507458", "1507953", "1600501", "1701002", "1701101", "1708304", "1718865", "1720002", "2409704", "2414407", "2706000", "2904803",
         "2906899", "2921450", "3135076", "3137700", "3515657", "3517604", "3523701", "3540200", "3547205", "3552551", "4204152", "4311981", "5200555", "5207808", "5212006")
WITHHELD = {  # town hall -> (published grade, the grade with the right figures or None: too close to a band, or the right figure is not known)
    "1501907": ("B", "A"), "1507953": ("D", "C"), "1701101": ("A", "B"), "2409704": ("A", "B"), "3540200": ("D", "C"), "4311981": ("B", "A"),
    "1507458": ("A", None), "2906899": ("B", None), "3137700": ("A", None), "5207808": ("B", None), "5212006": ("A", None),
    "1200385": ("A", "C"),  # Plácido de Castro (AC): its accounts have a revenue 3.5 times the right one, which made spending look low
    "4102505": ("A", "C"),  # Barbosa Ferraz (PR): the same, 3.1 times
    "4209508": ("A", None),  # Laurentino (SC): almost all spending of 2024 and 2025 is missing
}
CODE = "Código Município Completo"
HEAD = ["CAPAG", "Indicador 1", "Nota 1", "Indicador 2", "Nota 2", "Indicador 3", "Nota 3", "ICF"]


def grade(v, allowed=GRADES) -> str | None:
    if v in NONE:
        return None
    if v not in allowed:
        raise ValueError(f"capag: unexpected grade {v!r}")
    return v


def number(v) -> float | None:
    if v is None or v in NONE:
        return None
    if not isinstance(v, (int, float)):
        raise ValueError(f"capag: unexpected figure {v!r}")
    return round(v, 6)


def percent(text: str) -> float:
    """'225,09%' -> 2.2509"""
    return round(float(text.rstrip("%").replace(".", "").replace(",", ".")) / 100, 6)


def _below(rows: list, what: str) -> tuple[list, list]:
    """(header row, the rows under it)."""
    at = next((i for i, r in enumerate(rows) if r[0] == CODE), None)
    if at is None:
        raise ValueError(f"capag: no header in {what}")
    return list(rows[at]), [r for r in rows[at + 1:] if r[0] is not None]


def municipalities(preview, base) -> dict[str, dict]:
    """IBGE code -> grade, why, debt, spend, cash (fractions), debt_brl, revenue_brl. `preview` and `base` are the rows of the two sheets."""
    head, rows = _below(list(preview), "the preview")
    if head[3:11] != HEAD:
        raise ValueError(f"capag: unexpected header {head}")
    out = {}
    for r in rows:
        code = str(r[0])
        if code in out or len(code) != 7:
            raise ValueError(f"capag: bad or repeated code {code}")
        for part in (r[5], r[7], r[9]):
            grade(part, PARTS)
        out[code] = {"grade": grade(r[3]), "why": r[3] if r[3] in NONE else None, "debt": number(r[4]), "spend": number(r[6]), "cash": number(r[8]),
                     "debt_brl": None, "revenue_brl": None}
    head, rows = _below(list(base), "the accounts")
    if tuple(head[3:5]) != (f"{YEAR} - Dívida Consolidada", f"{YEAR} - Receita Corrente Líquida"):
        raise ValueError(f"capag: unexpected header {head[:7]}")
    whole = lambda v: round(v) if isinstance(v, (int, float)) else None  # noqa: E731
    for r in rows:
        if str(r[0]) in out:
            out[str(r[0])].update(debt_brl=whole(r[3]), revenue_brl=whole(r[4]))
    return out


def corrected(muni: dict[str, dict]) -> dict[str, dict]:
    """`muni` without the figures that rest on wrong accounts: SHORT and WITHHELD."""
    out = {c: dict(r) for c, r in muni.items()}
    for c in SHORT:
        out[c].update(debt=None, cash=None, debt_brl=None, revenue_brl=None)
    for c, (published, _) in WITHHELD.items():
        if out[c]["grade"] != published:
            raise ValueError(f"capag: {c} is graded {out[c]['grade']} now, not {published}: review WITHHELD")
        out[c].update(grade=None, why="withheld")
    return out


def states(lines) -> dict[str, dict]:
    rows = [r for r in csv.reader(lines, delimiter=";") if r and r[0]]
    if rows[0][0] != "UF" or len(rows[0]) != 10 or len(rows) != 28:
        raise ValueError("capag: unexpected layout of the state file")
    return {r[0]: {"grade": grade(r[7]), "debt": percent(r[1]), "spend": percent(r[3]), "cash": percent(r[5])} for r in sorted(rows[1:])}


class Capag(Source):
    info = SourceInfo(
        id="capag",
        title="Capacidade de pagamento de municípios e estados (Capag)",
        publisher="Tesouro Nacional",
        homepage="https://www.tesourotransparente.gov.br/temas/estados-e-municipios/capacidade-de-pagamento-capag",
        license="ODbL",
        description="Nota de crédito, de A+ a D, que o Tesouro Nacional dá às contas de 2025 de cada prefeitura e governo estadual, com os três indicadores que a formam. A dos municípios é uma prévia, que não obriga o Tesouro.",
        used_for=["Nota de crédito", "Dívida e receita das prefeituras"],
    )
    info_en = {
        "title": "Ability to pay of municipalities and states (Capag)",
        "description": "Credit grade, A+ to D, that the National Treasury gives to the 2025 accounts of each town hall and state government, with the three indicators behind it. The municipal one is a preview that does not bind the Treasury.",
        "used_for": ["Credit grade", "Debt and revenue of town halls"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        for name, url in (MUNIS, STATES, *MANUALS):
            self.download(url, name, force=force, expect_binary=True)

    def process(self):
        import openpyxl

        book = openpyxl.load_workbook(self.raw_dir / MUNIS[0], read_only=True, data_only=True)
        sheet = lambda name, width: book[name].iter_rows(values_only=True, max_col=width)  # noqa: E731
        muni = municipalities(sheet("Prévia da CAPAG", 16), sheet(f"CAPAG Ano Base {YEAR}", 7))
        if unknown := set(muni) - set(IbgeLocalidades().rows()):
            raise ValueError(f"capag: unknown codes {sorted(unknown)[:5]}")
        got = Counter(r["grade"] or r["why"] for r in muni.values())
        if dict(got) != PUBLISHED:
            raise ValueError(f"capag: the grades changed: {dict(got)}")
        state = states((self.raw_dir / STATES[0]).read_text(encoding="utf-8-sig").splitlines())
        return {"vintage": f"Tesouro Nacional, {YEAR}", "_files": [MUNIS[0], STATES[0], MANUALS[0][0], MANUALS[1][0]], "year": YEAR, "position": POSITION,
                "grades": list(GRADES), "muni": dict(sorted(corrected(muni).items())), "state": state}
