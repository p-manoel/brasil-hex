"""IBGE 2022 census: people living in favelas (SIDRA 9888) and small children in nursery or school (10057 and 10056).

Favelas: the "favelas e comunidades urbanas" IBGE mapped, the old "aglomerados subnormais". The table lists only the 656 municipalities
that have one. In the others IBGE mapped none, so `favela` is 0 there: the census covered the whole country.

Nursery: residents aged 0 to 3 who attended nursery or school, public or private, on 31 July 2022, over all residents of that age. It
counts where the child LIVES. The school census (source `school_census`) counts nursery places where the school IS, in 2025; the
two are different measures and are never divided by one another. Attendance comes from the sample questionnaire. SIDRA publishes the
number attending (10057) and the rate (10056), but not the sample's own number of children, which differs from the full count
of 9514 (nationally 33.88% published, 33.96% over the full count). So `children_0_3` is attendance divided by the published rate:
the municipality keeps its published rate, and cities and states can add up. Where nobody attends, the full count is used.
"-" is a true zero. Boa Esperança do Norte (5101837) was created after the census and has no row: unknown.
"""

from __future__ import annotations

import json

from ..core.source import Source, SourceInfo
from .sidra import parse_value

API = "https://apisidra.ibge.gov.br/values/t/"
LEVELS = "n1/all/n3/all/n6/all"
FILES = {
    "favela.json": f"9888/{LEVELS}/v/9612/p/2022",
    # c11798/95300 any level, c58/99749 aged 0 to 3, c2/6794 both sexes, c86/95251 all races
    "nursery.json": f"10057/{LEVELS}/v/13282/p/2022/c11798/95300/c58/99749/c2/6794/c86/95251",
    "age_0_3.json": f"9514/{LEVELS}/v/93/p/2022/c2/6794/c287/6557,6558,6559,6560/c286/113635",
    "nursery_rate.json": f"10056/{LEVELS}/v/3795/p/2022/c58/99749/c2/6794/c86/95251",
}
AGES = 4  # under 1, 1, 2 and 3


def by_place(rows: list[dict]) -> dict[str, list]:
    """Territory code ("1", state or municipality) -> its values, in the file's order. The first row is the header."""
    out: dict[str, list] = {}
    for r in rows[1:]:
        out.setdefault(r["D1C"], []).append(parse_value(r["V"])[0])
    return out


def single(rows: list[dict]) -> dict[str, float | None]:
    out = by_place(rows)
    if bad := [c for c, v in out.items() if len(v) != 1]:
        raise ValueError(f"places with more than one value: {bad[:5]}")
    return {c: v[0] for c, v in out.items()}


def children(rows: list[dict]) -> dict[str, int | None]:
    out = by_place(rows)
    if bad := [c for c, v in out.items() if len(v) != AGES]:
        raise ValueError(f"places without the four ages: {bad[:5]}")
    return {c: None if None in v else sum(v) for c, v in out.items()}


def sample_children(attend: int | None, rate: float | None, full_count: int | None) -> int | None:
    """Children aged 0 to 3 behind a published rate: attendance / rate. See the module comment."""
    if attend is None or rate is None:
        return None
    return round(attend / rate * 100) if attend and rate else full_count


class CensusCity(Source):
    info = SourceInfo(
        id="census_city",
        title="Censo 2022: favelas e crianças na creche (SIDRA 9888, 10057 e 9514)",
        publisher="IBGE",
        homepage="https://sidra.ibge.gov.br/pesquisa/censo-demografico/demografico-2022/inicial",
        license="Dados abertos do IBGE (citar a fonte)",
        description="Moradores de favelas e comunidades urbanas, e crianças de 0 a 3 anos que frequentavam creche ou escola, pública ou "
        "privada, contadas onde moram. Município sem favela mapeada pelo IBGE tem zero.",
        used_for=["Moradores de favelas", "Crianças na creche"],
    )
    info_en = {
        "title": "2022 census: favelas and children in nursery (SIDRA 9888, 10057 and 9514)",
        "description": "Residents of favelas and urban communities, and children aged 0 to 3 attending nursery or school, public or "
        "private, counted where they live. A municipality where IBGE mapped no favela has zero.",
        "used_for": ["People in favelas", "Children in nursery"],
    }

    def fetch(self, force=False):
        for name, path in FILES.items():
            self.download(API + path, name, force=force)

    def rows(self, name: str) -> list[dict]:
        return json.loads((self.raw_dir / name).read_text(encoding="utf-8-sig"))

    def process(self):
        favela, attend = single(self.rows("favela.json")), single(self.rows("nursery.json"))
        full, rate = children(self.rows("age_0_3.json")), single(self.rows("nursery_rate.json"))

        def place(c: str) -> dict:
            return {"favela": favela.get(c, 0), "children_0_3": sample_children(attend.get(c), rate.get(c), full[c]), "nursery_attend": attend.get(c)}

        muni = {c: place(c) for c in sorted(full) if len(c) == 7}
        published = {c: {**place(c), "nursery_rate": rate[c]} for c in sorted(full) if len(c) < 7}
        for k in ("favela", "nursery_attend"):
            total, v = sum(m[k] or 0 for m in muni.values()), published["1"][k]
            print(f"    {k}: {total:,} in {sum(bool(m[k]) for m in muni.values()):,} municipalities; Brazil {v:,}")
        got = 100 * sum(m["nursery_attend"] or 0 for m in muni.values()) / sum(m["children_0_3"] or 0 for m in muni.values())
        print(f"    nursery rate added up from municipalities {got:.2f}%, published {rate['1']}%")
        return {"vintage": "Censo 2022", "_files": list(FILES), "year": 2022, "muni": muni, "published": published}
