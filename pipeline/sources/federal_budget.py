"""The federal budget of the year by ministry, body and action (Portal da Transparência), in whole reais.

Four figures travel together, always in this order: [approved by Congress, in force after changes, committed, paid]. The year is still running on DAY, so
"paid" grows until 31 December and part of what is committed is paid in the next year.

The file has one line per budget unit, action and type of expense. Lines of Congress, the courts and the public prosecutors appear only where the ministries
run part of them, so the total is the executive's and not the whole budget law.
"""

from __future__ import annotations

import csv
import io
import zipfile
from collections import defaultdict

from ..core.source import Source, SourceInfo
from .amendments import cents

YEAR, DAY = 2026, "2026-12-25"
URL = f"https://portaldatransparencia.gov.br/download-de-dados/orcamento-despesa/{YEAR}"
MONEY = ("ORÇAMENTO INICIAL (R$)", "ORÇAMENTO ATUALIZADO (R$)", "ORÇAMENTO EMPENHADO (R$)", "ORÇAMENTO REALIZADO (R$)")
GROUPS = {"1": "staff", "2": "debt", "6": "debt", "3": "running", "4": "investment", "5": "lending", "9": "reserve"}
DIRECT = " - Unidades com vínculo direto"


def tidy(sums: dict) -> dict:
    """Cents -> reais, without the lines that are zero in all four figures."""
    out = {k: [round(c / 100) for c in v] for k, v in sums.items()}
    return {k: v for k, v in out.items() if any(v)}


def add_up(rows) -> dict:
    """Top body code -> its name, its four figures, and the same four by type of expense, by body under it and by action."""
    out: dict[str, dict] = {}
    for r in rows:
        code = r["CÓDIGO ÓRGÃO SUPERIOR"]
        o = out.setdefault(code, {"name": r["NOME ÓRGÃO SUPERIOR"], "total": [0] * 4, **{k: defaultdict(lambda: [0] * 4) for k in ("groups", "bodies", "actions")}, "titles": {}})
        line = [cents(r[m]) for m in MONEY]
        action = r["CÓDIGO AÇÃO"]
        o["titles"].setdefault(action, r["NOME AÇÃO"].strip())
        targets = (o["total"], o["groups"][GROUPS[r["CÓDIGO GRUPO DE DESPESA"]]], o["bodies"][r["NOME ÓRGÃO SUBORDINADO"].replace(DIRECT, "").strip()], o["actions"][action])
        for t in targets:
            for i, c in enumerate(line):
                t[i] += c
    for o in out.values():
        o["total"] = [round(c / 100) for c in o["total"]]
        for k in ("groups", "bodies", "actions"):
            o[k] = tidy(o[k])
        o["titles"] = {k: t for k, t in o["titles"].items() if k in o["actions"]}
    return out


class FederalBudget(Source):
    info = SourceInfo(
        id="federal_budget",
        title=f"Orçamento da despesa federal {YEAR}, por órgão e ação",
        publisher="Portal da Transparência (Controladoria-Geral da União)",
        homepage="https://portaldatransparencia.gov.br/orcamento",
        license="Dados abertos",
        description=f"Quanto cada ministério tinha no orçamento de {YEAR}, quanto foi mudado, reservado e pago até 25 de dezembro de {YEAR}.",
        used_for=["Orçamento dos ministérios"],
    )
    info_en = {
        "title": f"Federal spending budget {YEAR}, by body and action",
        "description": f"How much each ministry had in the {YEAR} budget, and how much was changed, committed and paid by 25 December {YEAR}.",
        "used_for": ["Budget of the ministries"],
    }

    def fetch(self, force=False):
        self.download(URL, f"orcamento-{YEAR}.zip", force=force, expect_binary=True)

    def process(self):
        name = f"orcamento-{YEAR}.zip"
        with zipfile.ZipFile(self.raw_dir / name) as z, z.open(f"{YEAR}_OrcamentoDespesa.csv") as f:
            rows = list(csv.DictReader(io.TextIOWrapper(f, "latin-1"), delimiter=";"))
        if {r["EXERCÍCIO"] for r in rows} != {str(YEAR)}:
            raise ValueError("federal_budget: more than one year in the file")
        bodies = add_up(rows)
        print(f"    {len(rows)} lines, {len(bodies)} top bodies, R$ {sum(b['total'][3] for b in bodies.values()) / 1e9:,.1f} bn paid")
        return {"vintage": f"{YEAR}, até {DAY}", "_files": [name], "year": YEAR, "day": DAY, "bodies": bodies}
