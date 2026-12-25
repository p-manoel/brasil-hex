"""Market forecasts for the years ahead (Banco Central, Focus survey): the median of the banks and consultancies asked, on the latest day.

They are opinions of the market, neither facts nor the opinion of the map: the screen says so, with the date. A year no longer asked is None (the policy
rate of a year whose last meeting has passed). Balances: negative = deficit.
"""

from __future__ import annotations

import json

from ..core.source import Source, SourceInfo

YEARS = list(range(2026, 2031))
SINCE = "2026-12-10"
URL = ("https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais?"
       f"$filter=Data%20ge%20'{SINCE}'%20and%20baseCalculo%20eq%200&$format=json&$top=20000")
INDICATORS = {"inflation": "IPCA", "policy_rate": "Selic", "gdp": "PIB Total", "dollar": "Câmbio", "unemployment": "Taxa de desocupação",
              "gross_debt": "Dívida bruta do governo geral", "primary_balance": "Resultado primário", "nominal_balance": "Resultado nominal"}


def medians(rows: list[dict], years=YEARS) -> dict:
    """{date, years, median: {key: [one per year]}, asked: {key: [how many answered]}} of the latest day."""
    day = max(r["Data"] for r in rows)
    got = {(r["Indicador"], int(r["DataReferencia"])): r for r in rows if r["Data"] == day and r["IndicadorDetalhe"] is None and r["baseCalculo"] == 0}
    pick = lambda field: {k: [got.get((name, y), {}).get(field) for y in years] for k, name in INDICATORS.items()}  # noqa: E731
    out = {"date": day, "years": list(years), "median": pick("Mediana"), "asked": pick("numeroRespondentes")}
    if any(v is None for values in out["median"].values() for v in values[1:]):
        raise ValueError("focus: a forecast is missing")
    return out


class Focus(Source):
    info = SourceInfo(
        id="focus",
        title="Boletim Focus: expectativas de mercado",
        publisher="Banco Central do Brasil",
        homepage="https://www.bcb.gov.br/publicacoes/focus",
        license="ODbL",
        description="Mediana do que bancos e consultorias esperam para cada ano, de 2026 a 2030, na data mais recente. É a opinião do mercado, não um fato.",
        used_for=["O país em 2027"],
    )
    info_en = {
        "title": "Focus survey: market expectations",
        "description": "Median of what banks and consultancies expect for each year, 2026 to 2030, on the latest date. It is the market's opinion, not a fact.",
        "used_for": ["The country in 2027"],
    }

    def fetch(self, force=False):
        self.download(URL, "anuais.json", force=force)

    def process(self):
        out = medians(json.loads((self.raw_dir / "anuais.json").read_text())["value"])
        y, m, d = out["date"].split("-")
        return {"vintage": f"Focus, {d}/{m}/{y}", "_files": ["anuais.json"], **out}
