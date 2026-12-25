"""Rural credit contracted in one calendar year, by municipality (Central Bank, SICOR): all of it, and Pronaf, the family-farming programme.

The table has one row per municipality, month, programme, source of funds and activity. The four purposes (running costs, investment, selling and
processing) are added up. It is the value of the contracts signed, not the money already released, and it counts where the project is. The service
answers an error when asked for more than a few months at once, so the months come one by one.
"""

from __future__ import annotations

import csv
from collections import defaultdict
from urllib.parse import quote

from ..core.source import Source, SourceInfo
from ..core.store import load_interim
from .ibge_localidades import IbgeLocalidades

YEAR = 2025
PRONAF = "0001"
PURPOSES = ("Custeio", "Investimento", "Comercializacao", "Industrializacao")
FILES = [f"sicor_{YEAR}-{m:02d}.csv" for m in range(1, 13)]
API = "https://olinda.bcb.gov.br/olinda/servico/SICOR/versao/v2/odata/CusteioInvestimentoComercialIndustrialSemFiltros"
FIELDS = ["codMunicIbge", "nomeUF", "MesEmissao", "AnoEmissao", "cdPrograma", *(f"Vl{p}" for p in PURPOSES), *(f"Qtd{p}" for p in PURPOSES)]


def url(month: int) -> str:
    where = quote(f"AnoEmissao eq '{YEAR}' and MesEmissao eq '{month:02d}'")
    return f"{API}?$filter={where}&$select={','.join(FIELDS)}&$format=text/csv"


def money(text: str) -> float:
    """The service writes the decimal mark as a point in some answers and as a comma in others."""
    return float(text.replace(",", "."))


def add_up(rows, month: int, codes, into: dict[str, dict]) -> None:
    """Adds a month's rows to code -> {total, pronaf, contracts} (money in cents)."""
    n = 0
    for n, r in enumerate(rows, 1):
        if (r["AnoEmissao"], r["MesEmissao"]) != (str(YEAR), f"{month:02d}"):
            raise ValueError(f"sicor: a row of {r['MesEmissao']}/{r['AnoEmissao']} in the file of month {month}")
        if (code := r["codMunicIbge"]) not in codes:
            raise ValueError(f"sicor: unknown municipality code {code!r} ({r['nomeUF']})")
        cents = sum(round(money(r[f"Vl{p}"]) * 100) for p in PURPOSES)
        into[code]["total"] += cents
        into[code]["contracts"] += sum(int(r[f"Qtd{p}"]) for p in PURPOSES)
        if r["cdPrograma"] == PRONAF:
            into[code]["pronaf"] += cents
    if n < 10_000:
        raise ValueError(f"sicor: only {n} rows in month {month}")


class Sicor(Source):
    info = SourceInfo(
        id="sicor",
        title="Crédito rural contratado por município (SICOR)",
        publisher="Banco Central do Brasil",
        homepage="https://dadosabertos.bcb.gov.br/dataset/matrizdadoscreditorural",
        license="ODbL",
        description="Valor dos contratos de crédito rural assinados no ano, no total e no Pronaf, o programa da agricultura familiar.",
        used_for=["Crédito rural"],
    )
    info_en = {
        "title": "Rural credit contracted by municipality (SICOR)",
        "description": "Value of the rural credit contracts signed in the year, in total and under Pronaf, the family-farming programme.",
        "used_for": ["Rural credit"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        for m, name in enumerate(FILES, 1):
            self.download(url(m), name, force=force)

    def process(self):
        codes, muni = load_interim("ibge_localidades")["muni"], defaultdict(lambda: dict.fromkeys(("total", "pronaf", "contracts"), 0))
        for m, name in enumerate(FILES, 1):
            with open(self.raw_dir / name, newline="", encoding="utf-8-sig") as f:
                add_up(csv.DictReader(f), m, codes, muni)
        out = {c: {"total": round(v["total"] / 100), "pronaf": round(v["pronaf"] / 100), "contracts": v["contracts"]} for c, v in sorted(muni.items())}
        print(f"    R$ {sum(v['total'] for v in out.values()) / 1e9:.2f} bn in {len(out):,} municipalities, R$ {sum(v['pronaf'] for v in out.values()) / 1e9:.2f} bn of it Pronaf")
        return {"vintage": f"SICOR, {YEAR}", "_files": FILES, "year": YEAR, "muni": out}
