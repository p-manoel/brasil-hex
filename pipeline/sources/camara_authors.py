"""Who presents bills and whose become law: bills presented to Congress from 2023 to 2026, by kind and by author, and how many were law on DAY.

Counted from the Chamber's file, so a bill born in the Senate only appears once it has reached the Chamber: the Senate's share that becomes law is of those.
The stage is the one of the last step. A bill that became law inside another one it was attached to is not counted as law.
"""

from __future__ import annotations

from collections import Counter

from ..core.source import Source, SourceInfo
from .camara_bills import DAY, CamaraBills
from .camara_votes import BASE, read

YEARS = (2023, 2024, 2025, 2026)
KINDS = ("PL", "PLP", "PEC")
LAW = "Transformado em Norma Jurídica"
AUTHORS = {"Órgão do Poder Executivo": "president", "Deputado(a)": "deputies", "Órgão do Poder Legislativo": "senate", "Órgão do Poder Judiciário": "courts",
           "MPU - Ministério Público da União": "courts", "DPU - Defensoria Pública da União": "courts"}


def count(bills, authors) -> dict:
    """Kind -> author -> [presented, became law]."""
    first = {}
    for a in authors:
        if a["ordemAssinatura"] in ("1", "") or a["idProposicao"] not in first:
            first[a["idProposicao"]] = AUTHORS.get(a["tipoAutor"], "others")
    out: dict[str, dict] = {k: {} for k in KINDS}
    for r in bills:
        if r["siglaTipo"] in KINDS:
            pair = out[r["siglaTipo"]].setdefault(first.get(r["id"], "others"), [0, 0])
            pair[0] += 1
            pair[1] += r["ultimoStatus_descricaoSituacao"] == LAW
    return out


class CamaraAuthors(Source):
    requires = ["camara_bills"]
    info = SourceInfo(
        id="camara_authors",
        title="Autores dos projetos apresentados ao Congresso",
        publisher="Câmara dos Deputados",
        homepage="https://dadosabertos.camara.leg.br/",
        license="Dados abertos",
        description="Quantos projetos o presidente, os deputados, o Senado e os tribunais apresentaram de 2023 a 2026, e quantos já eram lei em 24 de dezembro de 2026.",
        used_for=["Quem consegue aprovar leis"],
    )
    info_en = {
        "title": "Authors of the bills presented to Congress",
        "description": "How many bills the president, deputies, the Senate and the courts presented from 2023 to 2026, and how many were law on 24 December 2026.",
        "used_for": ["Who gets laws passed"],
    }

    def fetch(self, force=False):
        for y in YEARS:
            self.download(BASE.format("proposicoesAutores", y), f"proposicoesAutores-{y}.csv", force=force, expect_binary=True, resume=True)

    def process(self):
        bills, total = CamaraBills().raw_dir, {k: Counter() for k in KINDS}
        laws = {k: Counter() for k in KINDS}
        for y in YEARS:
            for kind, by in count(read(bills / f"proposicoes-{y}.csv"), read(self.raw_dir / f"proposicoesAutores-{y}.csv")).items():
                for who, (n, law) in by.items():
                    total[kind][who] += n
                    laws[kind][who] += law
        out = {k: {who: [n, laws[k][who]] for who, n in total[k].most_common()} for k in KINDS}
        print("    " + "; ".join(f"{k}: " + ", ".join(f"{w} {a} of {n}" for w, (n, a) in v.items()) for k, v in out.items()))
        return {"vintage": f"Câmara, {DAY}", "_files": [f"proposicoesAutores-{y}.csv" for y in YEARS], "day": DAY, "years": [YEARS[0], YEARS[-1]], "bills": out}
