"""Foreign residents and naturalised Brazilians in each municipality, 2022 census (SIDRA 10157). "-" is IBGE's zero.

The census asks nationality in a sample of homes, so small numbers are rough: a town with a few immigrants can show none. Nobody who arrived after
the census is in it.
"""

from __future__ import annotations

import json

from ..core.source import Source, SourceInfo
from .sidra import parse_value, url_of

FILE = "nationality.json"
KINDS = {"6832": "naturalised", "6833": "foreign"}
PATH = f"t/10157/n1/all/n3/all/n6/all/v/93/p/2022/c2/6794/c302/{','.join(KINDS)}"


def read(rows: list[dict]) -> tuple[dict[str, dict], dict[str, dict]]:
    """The published rows of Brazil ("1") and the states (two digits), and those of the municipalities: place -> {naturalised, foreign}."""
    got: dict[str, dict] = {}
    for r in rows:
        kind = next(r[k] for k in ("D4C", "D5C", "D6C") if r.get(k) in KINDS)
        got.setdefault(r["D1C"], {})[KINDS[kind]] = parse_value(r["V"])[0]
    if odd := sorted(k for k, v in got.items() if len(v) != len(KINDS)):
        raise ValueError(f"foreigners: a kind is missing in {odd[:5]}")
    return {k: v for k, v in got.items() if len(k) < 7}, {k: v for k, v in got.items() if len(k) == 7}


class Foreigners(Source):
    info = SourceInfo(
        id="foreigners",
        title="Censo 2022: estrangeiros e naturalizados (SIDRA 10157)",
        publisher="IBGE",
        homepage="https://sidra.ibge.gov.br/tabela/10157",
        license="Dados abertos do IBGE (citar a fonte)",
        description="Moradores estrangeiros e brasileiros naturalizados, por município.",
        used_for=["Imigrantes"],
    )
    info_en = {
        "title": "2022 census: foreigners and naturalised Brazilians (SIDRA 10157)",
        "description": "Foreign residents and naturalised Brazilians, by municipality.",
        "used_for": ["Immigrants"],
    }

    def fetch(self, force=False):
        self.download(url_of(PATH), FILE, force=force)

    def process(self):
        published, muni = read(json.loads((self.raw_dir / FILE).read_text(encoding="utf-8-sig")))
        added = sum(v or 0 for m in muni.values() for v in m.values())
        print(f"    {sum(published['1'].values()):,} people published for Brazil; the {len(muni):,} municipalities add up to {added:,}")
        if len(muni) < 5570 or abs(added / sum(published["1"].values()) - 1) > 0.01:
            raise ValueError("foreigners: the municipalities do not add up to Brazil's figure")
        return {"vintage": "Censo 2022", "_files": [FILE], "year": 2022, "published": published, "muni": dict(sorted(muni.items()))}
