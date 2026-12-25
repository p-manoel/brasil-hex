"""Crashes on federal highways recorded by the highway police (PRF), one row per crash, one year.

The municipality is a name without a code, and is where the crash happened, not where the victims lived. State and municipal roads are not in it, so a
municipality without a federal highway has none. The PRF keeps correcting the file: its yearly balance counted 72,483 crashes and 6,044 deaths.
"""

from __future__ import annotations

import csv
import io
import zipfile

from ..core.source import Source, SourceInfo
from ..core.store import load_interim
from .ibge_localidades import IbgeLocalidades
from .sinesp import ALIASES, plain

YEAR = 2025
FILE = f"datatran{YEAR}.zip"
URL = "https://drive.google.com/uc?export=download&id=1-G3MdmHBt6CprDwcW99xxC4BZ2DU5ryR"  # linked from the PRF's open data page
NAMES = ALIASES | {  # spelled otherwise by the PRF, or renamed since
    ("BA", "MUQUEMDESAOFRANCISCO"): "MUQUEMDOSAOFRANCISCO", ("BA", "SANTATERESINHA"): "SANTATEREZINHA", ("PE", "BELEMDESAOFRANCISCO"): "BELEMDOSAOFRANCISCO",
    ("RN", "AUGUSTOSEVERO"): "CAMPOGRANDE", ("TO", "FORTALEZADOTABOCAO"): "TABOCAO",
}
COUNTS = {"deaths": "mortos", "serious": "feridos_graves"}


def add_up(rows, codes: dict[tuple[str, str], str]) -> dict[str, dict]:
    """code -> {crashes, deaths, serious}."""
    out, seen, unknown = {}, set(), set()
    for r in rows:
        if not r["data_inversa"].startswith(f"{YEAR}-") or r["id"] in seen:
            raise ValueError(f"prf: crash {r['id']} is repeated or of another year ({r['data_inversa']})")
        seen.add(r["id"])
        key = (r["uf"], plain(r["municipio"]))
        code = codes.get(key) or codes.get((key[0], NAMES.get(key)))
        if not code:
            unknown.add(key)
            continue
        place = out.setdefault(code, {"crashes": 0, **dict.fromkeys(COUNTS, 0)})
        place["crashes"] += 1
        for k, c in COUNTS.items():
            place[k] += int(r[c])
    if unknown:
        raise ValueError(f"prf: unknown municipalities {sorted(unknown)}")
    return dict(sorted(out.items()))


class Prf(Source):
    info = SourceInfo(
        id="prf",
        title="Acidentes em rodovias federais",
        publisher="Polícia Rodoviária Federal",
        homepage="https://www.gov.br/prf/pt-br/acesso-a-informacao/dados-abertos/dados-abertos-da-prf",
        license="Dados abertos do governo federal",
        description="Acidentes, mortos e feridos graves registrados pela PRF nas rodovias federais, pelo município em que aconteceram.",
        used_for=["Acidentes em rodovias federais"],
    )
    info_en = {
        "title": "Crashes on federal highways",
        "description": "Crashes, deaths and serious injuries recorded by the federal highway police, by the municipality where they happened.",
        "used_for": ["Crashes on federal highways"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        self.download(URL, FILE, force=force, expect_binary=True)

    def process(self):
        codes = {(m["uf"], plain(m["name"])): c for c, m in load_interim("ibge_localidades")["muni"].items()}
        with zipfile.ZipFile(self.raw_dir / FILE) as z, z.open(f"datatran{YEAR}.csv") as f:
            muni = add_up(csv.DictReader(io.TextIOWrapper(f, encoding="latin-1", newline=""), delimiter=";"), codes)
        total = {k: sum(m[k] for m in muni.values()) for k in ("crashes", *COUNTS)}
        print(f"    {total} in {len(muni):,} municipalities")
        return {"vintage": f"PRF, {YEAR}", "_files": [FILE], "year": YEAR, "total": total, "muni": muni}
