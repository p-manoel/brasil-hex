"""Native vegetation cleared each year (INPE, PRODES), in km², by municipality and by biome.

The files are the ones INPE's TerraBrasilis dashboard reads: seven maps that share no ground, one per biome, plus the Amazon's
grassland and savanna (`amazon_nf`), which the forest map leaves out. A municipality in two biomes appears in both files and
gets the sum. The Legal Amazon file covers the same ground as the Amazon, Cerrado and Pantanal files, so it is not read.

A year runs from 1 August of the year before to 31 July: 2025 is August 2024 to July 2025, in every biome. A clearing is
dated by the image that shows it, taken around the end date (for the Amazon in 2025, 12 July to 28 August).

These are mapped increments. The figure in the news for the Amazon is another one, the official rate: Legal Amazon, forest
only, patches above 6.25 ha, adjusted to 1 August (5,731 km² in 2025; the increment there is 5,257). Only the clearing of
primary vegetation counts, legal or not; regrowth cut again does not, and nothing is subtracted for land that recovers.

Zero and absence: each file names every municipality its map touches and lists only those with clearing in a year, so a
named municipality without a figure was mapped and nothing was found (patches under 1 ha are not mapped): 0. Together the files
name 5,570. Boa Esperança do Norte (5101837) is not among them: its land is still counted in the municipalities it left.
"""

from __future__ import annotations

import json
import math

from ..core.source import Source, SourceInfo
from ..core.store import load_interim
from ._resource_util import norm
from .ibge_localidades import IbgeLocalidades
from .inpe_fires import _states
from .sinesp import ALIASES, plain

BASE = "https://terrabrasilis.dpi.inpe.br/app/prodes/dashboard/deforestation/files"
BIOMES = ("amazon", "amazon_nf", "cerrado", "caatinga", "mata_atlantica", "pampa", "pantanal")
YEARS = [2021, 2022, 2023, 2024, 2025]  # the last year that every biome has
STATES = _states()  # normalised state name -> its two letters
NEWER = 2026  # Amazon forest and Cerrado only: kept by biome, never by municipality
MUNICIPALITIES = 5570
TOLERANCE = 0.5  # km²; the Pampa's municipalities fall 0.2 short of its state


def names(doc: dict, level: str) -> tuple[int, dict[int, str]]:
    """(number of a level of places, its places by number), from a file of names."""
    found = [x for x in doc["lois"] if x["name"] == level]
    if len(found) != 1:
        raise ValueError(f"prodes: {len(found)} lists of names for {level!r}")
    return found[0]["gid"], {x["gid"]: x["loiname"] for x in found[0]["loinames"]}


def code_of(name: str, codes: dict[tuple[str, str], str]) -> str:
    """"Açu_Rio Grande do Norte" -> 7-digit code. `codes` is keyed by (state, plain name)."""
    place, _, state = name.rpartition("_")
    uf, key = STATES.get(norm(state)), plain(place)
    code = codes.get((uf, key)) or codes.get((uf, ALIASES.get((uf, key))))
    if not code:
        raise ValueError(f"prodes: unknown municipality {name!r}")
    return code


def by_year(doc: dict, level: int, places: dict[int, str]) -> dict[int, dict[int, float]]:
    """Year -> place number -> km², for the years from YEARS[0] on. Older periods span two years or more."""
    out: dict[int, dict[int, float]] = {}
    for p in doc["periods"]:
        start, end = p["startDate"], p["endDate"]
        year = end["year"]
        if year < YEARS[0]:
            continue
        if year in out or (start["year"], start["month"], start["day"], end["month"], end["day"]) != (year - 1, 8, 1, 7, 31):
            raise ValueError(f"prodes: unexpected period {start} to {end}")
        out[year] = {}
        for f in p["features"]:
            if f["loi"] != level:
                continue
            gid, km2 = f["loiname"], math.fsum(a["area"] for a in f["areas"])
            if gid not in places or gid in out[year] or not 0 <= km2 < math.inf:
                raise ValueError(f"prodes: bad row for place {gid} in {year}")
            out[year][gid] = km2
    return out


def read_biome(doc: dict, name_doc: dict, codes: dict) -> tuple[set[str], dict[int, dict[str, float]]]:
    """(codes of every municipality on the map, year -> code -> km²). The municipalities must add up to the file's states."""
    level, places = names(name_doc, "mun")
    code = {gid: code_of(name, codes) for gid, name in places.items()}
    if len(set(code.values())) != len(code):
        raise ValueError("prodes: two names for one municipality")
    muni, states = by_year(doc, level, places), by_year(doc, *names(name_doc, "uf"))
    for year, rows in muni.items():
        got, want = math.fsum(rows.values()), math.fsum(states[year].values())
        if abs(got - want) > TOLERANCE:
            raise ValueError(f"prodes: {doc['name']} {year}: municipalities add up to {got:.2f} km², states to {want:.2f}")
    return set(code.values()), {year: {code[g]: v for g, v in rows.items()} for year, rows in muni.items()}


class Prodes(Source):
    info = SourceInfo(
        id="prodes",
        title="PRODES, supressão anual da vegetação nativa",
        publisher="INPE",
        homepage="https://terrabrasilis.dpi.inpe.br/",
        license="CC BY-SA 4.0",
        description="Área de vegetação nativa derrubada a cada ano, de agosto a julho, em todos os biomas, por município.",
        used_for=["Desmatamento por ano"],
    )
    info_en = {
        "title": "PRODES, native vegetation cleared each year",
        "description": "Area of native vegetation cleared each year, August to July, in every biome, by municipality.",
        "used_for": ["Clearing by year"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        for b in BIOMES:
            self.download(f"{BASE}/data/prodes_{b}.json", f"{b}.json", force=force, expect_binary=True)
            self.download(f"{BASE}/config/loinames/prodes_{b}.json", f"names_{b}.json", force=force, expect_binary=True)

    def process(self):
        codes = {(m["uf"], plain(m["name"])): c for c, m in load_interim("ibge_localidades")["muni"].items()}
        sums: dict[str, dict[int, float]] = {}
        biomes: dict[str, dict[str, float]] = {}
        for b in BIOMES:
            doc, name_doc = (json.loads((self.raw_dir / f).read_text(encoding="utf-8")) for f in (f"{b}.json", f"names_{b}.json"))
            mapped, years = read_biome(doc, name_doc, codes)
            if missing := set(YEARS) - set(years):
                raise ValueError(f"prodes: {b} has no {sorted(missing)}")
            for c in mapped:
                sums.setdefault(c, dict.fromkeys(YEARS, 0.0))
            for y in YEARS:
                for c, v in years[y].items():
                    sums[c][y] += v
            biomes[b] = {str(y): round(math.fsum(years[y].values()), 2) for y in (*YEARS, NEWER) if y in years}
        if len(sums) != MUNICIPALITIES:
            raise ValueError(f"prodes: the files name {len(sums)} municipalities, not {MUNICIPALITIES}")
        total = {str(y): round(math.fsum(m[y] for m in sums.values()), 2) for y in YEARS}
        cleared = sum(any(m.values()) for m in sums.values())
        print(f"    {YEARS[0]}-{YEARS[-1]}: {sum(total.values()):,.0f} km², {cleared:,} municipalities with clearing")
        return {"vintage": f"PRODES {YEARS[0]}-{YEARS[-1]}", "_files": [f for b in BIOMES for f in (f"{b}.json", f"names_{b}.json")], "years": YEARS,
                "muni": {c: {str(y): round(v, 2) for y, v in m.items()} for c, m in sorted(sums.items())}, "biomes": biomes, "total": total}
