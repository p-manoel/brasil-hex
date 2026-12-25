"""Cost of the 513 seats of the Chamber of Deputies by state, one year, in whole reais. No names leave this file.

These are costs of the mandate. Only the salary is income of the deputy.
salary     by law, not observed: R$ 44,008.52 in January 2025 and 46,366.19 from February on, 13 a year, per SEAT (a substitute serves in the same seat).
allowance  "tabelaComparativa": the parliamentary allowance (cota) INCLUDING the air tickets the Chamber buys itself (SIGEPA) and the top-up of the
           housing aid. The invoice file (Ano-2025.csv, R$ 213.9 million) leaves those two out: that is the whole difference to R$ 264.1 million.
cabinet    "tabelaVerbaGabinete": pay of the deputies' staff, without their 13th salary, holidays and food aid, which the Chamber pays apart.
housing    aid paid to the deputies who do not use one of the Chamber's flats (its page lists each one). The flats have no published cost.
2026 runs to the day of the download, so only 2025 is a whole year.
"""

import csv
import html
import re
from collections import Counter

from ..core.source import Source, SourceInfo
from ._kept import get

YEARS = (2025, 2026)
SEATS = {"SP": 70, "MG": 53, "RJ": 46, "BA": 39, "RS": 31, "PR": 30, "PE": 25, "CE": 22, "MA": 18, "GO": 17, "PA": 17, "SC": 16, "PB": 12, "ES": 10,
         "PI": 10, "AL": 9, "AM": 8, "RN": 8, "AC": 8, "AP": 8, "DF": 8, "MT": 8, "MS": 8, "RO": 8, "RR": 8, "SE": 8, "TO": 8}
MONTHLY = 46_366.19
SALARY = {2025: 44_008.52 + 12 * MONTHLY, 2026: 13 * MONTHLY}
SITE = "https://www.camara.leg.br"
TABLE = SITE + "/transparencia/api/download/{table}.csv?legislatura=57&deputado=&ano={year}{more}&por=deputado&partido=&uf=&ordem=desc"
HOUSING = SITE + "/transparencia/gastos-parlamentares?legislatura=57&ano={year}&mes=&por=deputado&deputado=&uf=&partido="


def brl(text: str) -> float:
    return float(text.replace("R$", "").replace(".", "").replace(",", ".").strip())


def housing(page: str) -> tuple[Counter, Counter, Counter]:
    """(aid in reais, deputies in flats, deputies with aid) by state, checked against the totals the page states."""
    text = html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", re.sub(r"(?s)<(script|style).*?</\1>", " ", page))))
    a, b, c = (text.index(t) for t in ("OCUPAM IMÓVEL - ", "RECEBEM AUXÍLIO MORADIA - ", "COMPLEMENTAM COM A COTA PARLAMENTAR - "))
    flats = re.findall(r"\([^()]*-([A-Z]{2})\) \d+ dia", text[a:b])
    aid = re.findall(r"\([^()]*-([A-Z]{2})\) R\$ ([\d.]+,\d\d)", text[b:c])
    money = Counter()
    for uf, v in aid:
        money[uf] += brl(v)
    stated = [int(re.search(r" - (\d+)", text[i:])[1]) for i in (a, b)]
    total = brl(re.search(r"todos os deputados com auxílio-moradia: R\$ ([\d.]+,\d\d)", text)[1])
    if [len(flats), len(aid)] != stated or abs(sum(money.values()) - total) > 0.05:
        raise ValueError("camara: the housing lists do not add up to the page's totals")
    return money, Counter(flats), Counter(uf for uf, _ in aid)


class Camara(Source):
    info = SourceInfo(
        id="camara",
        title="Gastos dos deputados federais",
        publisher="Câmara dos Deputados",
        homepage="https://www.camara.leg.br/transparencia/gastos-parlamentares",
        license="Dados abertos do governo federal",
        description="Cota parlamentar, pagamento dos assessores (verba de gabinete) e auxílio-moradia, somados por estado. O salário é o valor da lei.",
        used_for=["Custo dos deputados federais por estado"],
    )
    info_en = {
        "title": "Spending of the federal deputies",
        "description": "Parliamentary allowance, pay of the cabinet staff and housing aid, added up by state. The salary is the amount set by law.",
        "used_for": ["Cost of the federal deputies by state"],
    }

    def files(self, y: int) -> dict[str, tuple[str, str]]:
        return {"allowance": (f"tabelaComparativa-{y}.csv", TABLE.format(table="tabelaComparativa", year=y, more="&mes=")),
                "cabinet": (f"tabelaVerbaGabinete-{y}.csv", TABLE.format(table="tabelaVerbaGabinete", year=y, more="")),
                "housing": (f"gastos-parlamentares-{y}.html", HOUSING.format(year=y))}

    def fetch(self, force=False):
        for y in YEARS:
            for name, url in self.files(y).values():
                get(self.id, url, name, force=force, wait=1)

    def year(self, y: int) -> dict[str, dict]:
        money = {}
        for key, column in (("allowance", "Valor"), ("cabinet", "Valor_Gasto")):
            money[key] = Counter()
            with open(self.raw_dir / self.files(y)[key][0], encoding="utf-8-sig", newline="") as f:
                for r in csv.DictReader(f, delimiter=";"):
                    money[key][r["UF"]] += brl(r[column])
            if unknown := set(money[key]) - set(SEATS):
                raise ValueError(f"camara: unknown state {unknown}")
        aid, flats, aided = housing((self.raw_dir / self.files(y)["housing"][0]).read_text(encoding="utf-8"))
        return {uf: {"seats": n, "salary": round(n * SALARY[y]), "allowance": round(money["allowance"][uf]), "cabinet": round(money["cabinet"][uf]),
                     "housing": round(aid[uf]), "aided": aided[uf], "flats": flats[uf]} for uf, n in SEATS.items()}

    def process(self):
        states = {str(y): self.year(y) for y in YEARS}
        return {"vintage": "Câmara, 2025-2026", "_files": [f for y in YEARS for f, _ in self.files(y).values()], "monthly": MONTHLY, "states": states}
