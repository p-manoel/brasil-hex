"""National indicators (Banco Central, SGS time series), one point a month since 2016.

A daily series keeps the last day known in each month. ASOF is part of the address, so a rebuild gives the same figures.
SGS 5793 and 5727 are borrowing needs: POSITIVE means a deficit. The site shows balances, so the sign is turned here (`SIGN`): negative = deficit, as in
the forecasts of focus.py.
"""

from __future__ import annotations

import json
from datetime import date

from ..core.source import Source, SourceInfo

ASOF = date(2026, 12, 24)
SERIES = {  # key -> (series, first year asked)
    "inflation": (13522, 2016), "unemployment": (24369, 2016), "gross_debt": (13762, 2016), "primary_balance": (5793, 2016), "nominal_balance": (5727, 2016),
    "formal_jobs": (28763, 2016), "minimum_wage": (1619, 2016), "policy_rate": (432, 2017), "dollar": (1, 2017), "reserves": (13982, 2017),
}
SIGN = {"primary_balance": -1, "nominal_balance": -1}
URL = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.{n}/dados?formato=json&dataInicial=01/01/{first}&dataFinal={asof:%d/%m/%Y}"


def monthly(rows: list[dict], asof: date, sign: int = 1) -> tuple[list, str]:
    """([["YYYY-MM", value], ...], date of the last figure): the last day known in each month, nothing after `asof`."""
    out, last = {}, None
    for r in rows:
        d, m, y = map(int, r["data"].split("/"))
        day = date(y, m, d)
        if day > asof:  # the policy rate is published ahead, up to the next meeting
            continue
        if last and day <= last:
            raise ValueError("bcb: dates out of order")
        value = float(r["valor"])
        out[f"{y}-{m:02d}"], last = (int(value) if value.is_integer() and abs(value) >= 1000 else value) * sign, day
    return [list(p) for p in out.items()], last.isoformat()


class Bcb(Source):
    info = SourceInfo(
        id="bcb",
        title="Indicadores nacionais (SGS)",
        publisher="Banco Central do Brasil",
        homepage="https://www3.bcb.gov.br/sgspub/",
        license="ODbL",
        description="Séries mensais desde 2016: inflação em 12 meses, desemprego, dívida bruta, resultados primário e nominal, empregos com carteira, salário mínimo, Selic, dólar e reservas.",
        used_for=["O país em 2027"],
    )
    info_en = {
        "title": "National indicators (SGS)",
        "description": "Monthly series since 2016: 12-month inflation, unemployment, gross debt, primary and overall balance, formal jobs, minimum wage, policy rate, dollar and reserves.",
        "used_for": ["The country in 2027"],
    }

    def fetch(self, force=False):
        for n, first in SERIES.values():
            self.download(URL.format(n=n, first=first, asof=ASOF), f"sgs_{n}.json", force=force)

    def points(self, key: str) -> tuple[list, str]:
        return monthly(json.loads((self.raw_dir / f"sgs_{SERIES[key][0]}.json").read_text()), ASOF, SIGN.get(key, 1))

    def process(self):
        series = {}
        for key in SERIES:
            points, last = self.points(key)
            series[key] = {"last": last, "points": points}
        return {"vintage": f"SGS, {ASOF:%d/%m/%Y}", "_files": [f"sgs_{n}.json" for n, _ in SERIES.values()], "asof": ASOF.isoformat(), "series": series}
