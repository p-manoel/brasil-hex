"""The federal government's budget by year (National Treasury, RTN), in R$ million at the prices of each year.

`discretionary` is the part of spending the government can choose each year (row 4.4.2). The rest is set by law: pensions, staff, other mandatory spending
and `controlled`, spending the law obliges but whose schedule the executive manages (Bolsa Família, health, education floors). BPC is part of `other_mandatory`.
Central government only (Treasury, social security, Banco Central), without interest on the debt.
"""

from __future__ import annotations

from ..core.source import Source, SourceInfo

FIRST = 2016
FILE = ("seriehistoricaout26.xlsx", "https://www.tesourotransparente.gov.br/ckan/dataset/ab56485b-9c40-4efb-8563-9ce3e1973c4b/resource/527ccdb1-3059-42f3-bf23-b5e3ab4c6dc6/download/seriehistoricaout26.xlsx")
SHEET, UNIT = "2.1", "R$ Milhões - Valores Correntes"
ROWS = {"revenue": "1. RECEITA TOTAL", "shared": "2. TRANSF. POR REPARTIÇÃO", "net_revenue": "3. RECEITA LÍQUIDA", "spending": "4. DESPESA TOTAL", "pensions": "4.1 ",
        "staff": "4.2 ", "other_mandatory": "4.3 ", "bpc": "4.3.05", "controlled": "4.4.1", "discretionary": "4.4.2", "primary": "5. RESULTADO PRIMÁRIO"}
SPENDING = ("pensions", "staff", "other_mandatory", "controlled", "discretionary")  # add up to "spending"


def budget(rows: list, first: int = FIRST) -> dict[str, dict[str, float]]:
    """{key: {year: R$ million}} for whole years."""
    if not any(r[0] == UNIT for r in rows[:5]):
        raise ValueError("rtn: unexpected unit")
    head = next(r for r in rows if r[0] == "Discriminação")
    at = {str(int(y)): i for i, y in enumerate(head) if isinstance(y, (int, float)) and y >= first}
    out = {}
    for key, start in ROWS.items():
        hits = [r for r in rows if isinstance(r[0], str) and r[0].startswith(start)]
        if len(hits) != 1:
            raise ValueError(f"rtn: {len(hits)} rows start with {start!r}")
        out[key] = {y: round(hits[0][i], 1) for y, i in at.items()}
    for y in at:
        if abs(sum(out[k][y] for k in SPENDING) - out["spending"][y]) > 1 or abs(out["revenue"][y] - out["shared"][y] - out["net_revenue"][y]) > 1:
            raise ValueError(f"rtn: the parts of {y} do not add up")
    return out


class Rtn(Source):
    info = SourceInfo(
        id="rtn",
        title="Resultado do Tesouro Nacional: série histórica",
        publisher="Tesouro Nacional",
        homepage="https://www.tesourotransparente.gov.br/publicacoes/boletim-resultado-do-tesouro-nacional-rtn",
        license="ODbL",
        description="Receitas e despesas do governo federal por ano, sem os juros da dívida, com a parte dos gastos que o governo pode escolher (discricionários).",
        used_for=["O país em 2027"],
    )
    info_en = {
        "title": "National Treasury result: historical series",
        "description": "Revenue and spending of the federal government by year, without interest on the debt, with the part of spending the government can choose (discretionary).",
        "used_for": ["The country in 2027"],
    }

    def fetch(self, force=False):
        self.download(FILE[1], FILE[0], force=force, expect_binary=True)

    def process(self):
        import openpyxl

        out = budget(list(openpyxl.load_workbook(self.raw_dir / FILE[0], read_only=True, data_only=True)[SHEET].iter_rows(values_only=True)))
        year = max(out["spending"])
        return {"vintage": f"Tesouro Nacional, {year}", "_files": [FILE[0]], "year": int(year), "millions": out}
