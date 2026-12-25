"""BPC, the monthly minimum wage paid to poor elderly and disabled people (MDS), one month. Codes have six digits.

The ministry publishes it a month or two after Bolsa Família: a month not out yet is a column of zeros, which is refused. The money of a whole year is
already inside the INSS benefits (inss.py), so only the people are kept.
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from .ibge_localidades import IbgeLocalidades, by_prefix6

MONTH = "202609"
FIELDS = {"people": "bpc_ben_i", "elderly": "bpc_idoso_ben_i", "disabled": "bpc_pcd_ben_i"}
URL = f"https://aplicacoes.mds.gov.br/sagi/servicos/misocial?q=*:*&fq=anomes_s:{MONTH}&wt=csv&rows=6000&fl=codigo_ibge,{','.join(FIELDS.values())}"
FILE = f"bpc_{MONTH}.csv"


def read(rows, codes: dict[str, str]) -> dict[str, dict[str, int]]:
    out = {}
    for r in rows:
        code = codes[r["codigo_ibge"].strip()]
        if code in out:
            raise ValueError(f"bpc: {code} appears twice")
        out[code] = {k: int(r[f]) for k, f in FIELDS.items()}
        if out[code]["people"] != out[code]["elderly"] + out[code]["disabled"]:
            raise ValueError(f"bpc: {code}: the two groups do not add up to the total: {out[code]}")
    return out


class Bpc(Source):
    info = SourceInfo(
        id="bpc",
        title="Benefício de Prestação Continuada (BPC) por município",
        publisher="Ministério do Desenvolvimento e Assistência Social (MDS)",
        homepage="https://aplicacoes.mds.gov.br/sagi/",
        license="Dados abertos do governo federal",
        description="Idosos e pessoas com deficiência de baixa renda que recebem um salário mínimo por mês sem ter contribuído para a previdência.",
        used_for=["Benefícios sociais"],
    )
    info_en = {
        "title": "Continuous Cash Benefit (BPC) by municipality",
        "description": "Low-income elderly and disabled people who receive one minimum wage a month without having paid into social security.",
        "used_for": ["Social benefits"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        self.download(URL, FILE, force=force)

    def process(self):
        with open(self.raw_dir / FILE, newline="", encoding="utf-8-sig") as f:
            muni = read(csv.DictReader(f), by_prefix6())
        total = sum(m["people"] for m in muni.values())
        if len(muni) < 5570 or not 5e6 < total < 9e6:
            raise ValueError(f"bpc: unexpected content: {len(muni)} municipalities, {total:,} people")
        return {"vintage": f"MDS, {MONTH[4:]}/{MONTH[:4]}", "_files": [FILE], "month": f"{MONTH[:4]}-{MONTH[4:]}", "muni": dict(sorted(muni.items()))}
