"""Growth of GDP, unemployment by state and cost of building by state (IBGE, SIDRA 5932, 4099 and 2296).

gdp           growth of the last four quarters over the four before, %
unemployment  share of the labour force without work in a calendar QUARTER, %, seasonal swings included. The Banco Central's national series is a moving
              quarter that ends every month: two different periods, never shown as one.
building      average cost of a square metre in reais (SINAPI), without land, design or the builder's profit, 13 months
"""

from __future__ import annotations

import json

from ..core.source import Source, SourceInfo

BASE = "https://apisidra.ibge.gov.br/values"
FILES = {"gdp": ("gdp_growth.json", f"{BASE}/t/5932/n1/all/v/6562/p/all/c11255/90707"),
         "unemployment": ("unemployment.json", f"{BASE}/t/4099/n1/all/n3/all/v/4099/p/all"),
         "building": ("building_cost.json", f"{BASE}/t/2296/n1/all/n3/all/v/48/p/last%2013")}
SINCE = "201601"
UNKNOWN = {"...", "..", "X", "-"}


def table(rows: list[dict], since: str = SINCE) -> dict[str, dict[str, float | None]]:
    """{territory code ("1" = Brazil): {period: value}}"""
    out: dict = {}
    for r in rows[1:]:
        if r["D3C"] >= since:
            out.setdefault(r["D1C"], {})[r["D3C"]] = None if r["V"] in UNKNOWN else float(r["V"])
    return out


class IbgeEcon(Source):
    info = SourceInfo(
        id="ibge_econ",
        title="PIB trimestral, desemprego e custo da construção",
        publisher="IBGE",
        homepage="https://sidra.ibge.gov.br/",
        license="Dados abertos do IBGE (citar a fonte)",
        description="Crescimento do PIB em quatro trimestres (Contas Nacionais), taxa de desemprego por estado e trimestre (PNAD Contínua) e custo médio do metro quadrado por estado (SINAPI).",
        used_for=["O país em 2027", "Desemprego por estado", "Custo da construção"],
    )
    info_en = {
        "title": "Quarterly GDP, unemployment and cost of building",
        "description": "GDP growth over four quarters (National Accounts), unemployment rate by state and quarter (PNAD Contínua) and average cost of a square metre by state (SINAPI).",
        "used_for": ["The country in 2027", "Unemployment by state", "Cost of building"],
    }

    def fetch(self, force=False):
        for name, url in FILES.values():
            self.download(url, name, force=force)

    def process(self):
        out = {k: table(json.loads((self.raw_dir / name).read_text())) for k, (name, _) in FILES.items()}
        if set(out["gdp"]) != {"1"} or any(len(out[k]) != 28 or any(max(v) != max(out[k]["1"]) for v in out[k].values()) for k in ("unemployment", "building")):
            raise ValueError("ibge_econ: expected Brazil and 27 states up to the same period")
        return {"vintage": "SIDRA, 2026", "_files": [name for name, _ in FILES.values()], **out}
