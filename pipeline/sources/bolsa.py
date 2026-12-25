"""Bolsa Família families and CadÚnico registrations (MDS), one month. Codes have six digits."""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from .ibge_localidades import IbgeLocalidades, by_prefix6

MONTH = "202611"
FIELDS = "codigo_ibge,qtd_pessoas_beneficiarias_bolsa_familia_i,qtd_familias_beneficiarias_bolsa_familia_s,valor_repassado_bolsa_familia_s,cadun_qtd_familias_cadastradas_i"
URL = (
    "https://aplicacoes.mds.gov.br/sagi/servicos/misocial"
    f"?q=*:*&fq=anomes_s:{MONTH}&wt=csv&rows=6000&fl={FIELDS}"
)
FILE = f"bolsa_{MONTH}.csv"


def count(text: str) -> int | None:
    text = (text or "").strip()
    return int(float(text)) if text else None


class Bolsa(Source):
    info = SourceInfo(
        id="bolsa",
        title="Bolsa Família e CadÚnico por município",
        publisher="Ministério do Desenvolvimento e Assistência Social (MDS)",
        homepage="https://aplicacoes.mds.gov.br/sagi/",
        license="Dados abertos do governo federal",
        description="Famílias que recebem o Bolsa Família e famílias inscritas no CadÚnico.",
        used_for=["Bolsa Família"],
    )
    info_en = {
        "title": "Bolsa Família and CadÚnico by municipality",
        "description": "Families receiving Bolsa Família and families registered in CadÚnico.",
        "used_for": ["Bolsa Família"],
    }

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        self.download(URL, FILE, force=force)

    def process(self):
        codes = by_prefix6()
        muni = {}
        with open(self.raw_dir / FILE, newline="", encoding="utf-8-sig") as f:
            for r in csv.DictReader(f):
                code = codes.get(r["codigo_ibge"].strip())
                if not code:
                    print(f"    ! unknown municipality code {r['codigo_ibge']!r}, left out")
                    continue
                muni[code] = {
                    "families": count(r["qtd_familias_beneficiarias_bolsa_familia_s"]),
                    "people": count(r["qtd_pessoas_beneficiarias_bolsa_familia_i"]),
                    "registered": count(r["cadun_qtd_familias_cadastradas_i"]),
                }
        return {"vintage": f"MDS, {MONTH[4:]}/{MONTH[:4]}", "_files": [FILE], "muni": dict(sorted(muni.items()))}
