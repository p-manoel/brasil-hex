"""Comex Stat: foreign-trade tonnage that left or arrived by sea, per customs unit (for port sizes)."""

from __future__ import annotations

import json
import time
from collections import Counter

from ..core.source import Source, SourceInfo
from ._resource_util import request_to

YEAR = 2025
API = "https://api-comexstat.mdic.gov.br/general?language=pt"


class Comex(Source):
    info = SourceInfo(
        id="comex",
        title="Comex Stat, comércio exterior por unidade da Receita",
        publisher="MDIC",
        homepage="https://comexstat.mdic.gov.br/",
        license="Dados abertos",
        description=f"Peso líquido das exportações e importações de {YEAR} por via marítima, pela unidade da Receita Federal que fez o "
        "despacho. Só comércio exterior, sem cabotagem.",
        used_for=["Carga dos portos"],
    )
    info_en = {
        "title": "Comex Stat, foreign trade by customs unit",
        "description": f"Net weight of {YEAR} exports and imports carried by sea, by the customs unit that cleared them. "
        "Foreign trade only (no coastal shipping).",
        "used_for": ["Port tonnage"],
    }

    def fetch(self, force=False):
        for flow in ("export", "import"):
            body = {"flow": flow, "monthDetail": False, "period": {"from": f"{YEAR}-01", "to": f"{YEAR}-12"},
                    "filters": [], "details": ["urf", "via"], "metrics": ["metricKG"]}
            fresh = not (self.raw_dir / f"{flow}_{YEAR}.json").exists()
            request_to(self, API, f"{flow}_{YEAR}.json", body=body, force=force)
            if fresh:
                time.sleep(12)  # the API rate-limits bursts

    def process(self):
        tons, units = {}, {}
        for flow in ("export", "import"):
            unit = Counter()
            for r in json.loads((self.raw_dir / f"{flow}_{YEAR}.json").read_text())["data"]["list"]:
                if r["via"] == "MARITIMA":
                    code, _, name = r["urf"].partition(" - ")
                    units[code.strip()] = name.strip()
                    unit[code.strip()] += int(r["metricKG"]) / 1000
            tons[flow] = {k: round(v) for k, v in sorted(unit.items())}
        return {"vintage": f"Comex Stat {YEAR}", "_files": [f"export_{YEAR}.json", f"import_{YEAR}.json"],
                "year": YEAR, "units": dict(sorted(units.items())), **tons}
