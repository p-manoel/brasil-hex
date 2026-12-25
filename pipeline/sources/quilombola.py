"""Quilombola people in each municipality, 2022 census (SIDRA 9578): the first census to count them. "-" is IBGE's zero."""

from __future__ import annotations

import json

from ..core.source import Source, SourceInfo
from .sidra import url_of

FILE = "quilombola.json"
PATH = "t/9578/n1/all/n6/all/v/4709/p/2022/c2661/32776"


def read(rows: list[dict]) -> tuple[int, dict[str, int]]:
    """The published national total, and code -> people."""
    got = {r["D1C"]: 0 if r["V"] == "-" else int(r["V"]) for r in rows}
    brazil = got.pop("1")
    if sum(got.values()) != brazil:
        raise ValueError(f"quilombola: municipalities add up to {sum(got.values()):,}, not {brazil:,}")
    return brazil, got


class Quilombola(Source):
    info = SourceInfo(
        id="quilombola",
        title="Censo 2022: população quilombola (SIDRA 9578)",
        publisher="IBGE",
        homepage="https://sidra.ibge.gov.br/tabela/9578",
        license="Dados abertos do IBGE (citar a fonte)",
        description="Pessoas que se declararam quilombolas, dentro e fora dos territórios reconhecidos.",
        used_for=["População quilombola"],
    )
    info_en = {
        "title": "2022 census: Quilombola population (SIDRA 9578)",
        "description": "People who declared themselves Quilombola, inside and outside recognised territories.",
        "used_for": ["Quilombola population"],
    }

    def fetch(self, force=False):
        self.download(url_of(PATH), FILE, force=force)

    def process(self):
        brazil, muni = read(json.loads((self.raw_dir / FILE).read_text(encoding="utf-8-sig")))
        return {"vintage": "Censo 2022", "_files": [FILE], "year": 2022, "published": brazil, "muni": dict(sorted(muni.items()))}
