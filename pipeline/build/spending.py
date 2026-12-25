"""spending.json: what governments spend by area. Loaded with the first place panel.

`munis` has one array per area in world.counties order, and `all`, the sum of the areas; `extra` the municipality that is not in the list; `places` the sums for
Brazil ("1"), the states (by UF) and the cities (by id); `states` the state governments and `union` the Union, which belong to no municipality.
Areas are the ids of AREAS in pipeline/sources/siconfi_areas.py; web/js/ui/spending.js has their names.

Whole reais, null is unknown. A sum leaves unknown areas out: `council` = {all, population} of the municipalities whose council is known, to divide by,
because about one in sixty accounts leaves the council out. `new` = the part of the municipality that has no census population, or null. A city whose main municipality is unknown has null. `covers` = [municipalities known, all].
"""

from __future__ import annotations

import json
from pathlib import Path

from ..core.store import load_interim, write_web
from ..sources.siconfi_areas import AREAS, COUNCIL
from ..sources.siconfi_payroll import UNION
from .munibase import base
from .yields import new_in

REQUIRES = ["_world", "siconfi_areas"]
PRODUCES = ["spending.json"]
KEYS = ("all", *AREAS)


def group(rows: dict, codes: list[str], pop: dict, main: str | None) -> dict | None:
    """The town halls of a city, a state or Brazil added up. main: a city's main municipality."""
    known = {c: rows[c] for c in codes if rows.get(c)}
    if not known or main and main not in known:
        return None
    with_council = [c for c in known if known[c][COUNCIL] is not None]
    # the municipality that is not in the list has no census population: it stays out of the sums that are divided by residents
    return {**{k: sum(r[k] or 0 for r in known.values()) for k in KEYS}, "covers": [len(known), len(codes)], "population": sum(pop.get(c, 0) for c in known),
            "new": {k: sum(r[k] or 0 for r in outside) for k in KEYS} if (outside := [r for c, r in known.items() if c not in pop]) else None,
            "council": {"covers": len(with_council), "all": sum(known[c]["all"] for c in with_council), "population": sum(pop.get(c, 0) for c in with_council)}}


def build() -> None:
    b, data = base(), load_interim("siconfi_areas")
    rows, pop = data["muni"], {c: int(b.cols["population"][i]) for i, c in enumerate(b.codes)}
    states: dict[str, list[int]] = {}
    for i, uf in enumerate(b.uf):
        states.setdefault(uf, []).append(i)
    codes = lambda idx, place=None: [b.codes[i] for i in idx] + (new_in(place) if place else [])  # noqa: E731
    doc = {
        "version": 1, "sources": ["siconfi_areas"], "year": data["year"], "areas": list(AREAS), "audit_court": data["audit_court"],
        "munis": {k: [rows[c][k] if rows.get(c) else None for c in b.codes] for k in KEYS}, "extra": {c: rows.get(c) for c in new_in("1")},
        "places": {"1": group(rows, codes(range(len(b.codes)), "1"), pop, None), **{uf: group(rows, codes(idx, b.codes[idx[0]][:2]), pop, None) for uf, idx in sorted(states.items())},
                   **{cid: group(rows, codes(idx), pop, b.regic_city[idx[0]]) for cid, idx in sorted(b.members.items())}},
        "states": {uf: data["state"][uf] for uf in sorted(states)}, "union": data["state"][UNION],
    }
    write_web("spending.json", doc)
    p = doc["places"]["1"]
    print(f"    town halls: R$ {p['all'] / 1e9:.1f} bn in {p['covers'][0]:,}; health {p['10'] / p['all']:.0%}, schools {p['12'] / p['all']:.0%}, councils R$ {p[COUNCIL] / 1e9:.1f} bn in {p['council']['covers']:,}")


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "spending.json"
    if not path.exists():
        return [("NOTE", "spending.json not built")]
    d, bad = json.loads(path.read_text()), []
    world = json.loads((Path(web_dir) / "world.json").read_text())
    m, places, ufs = d["munis"], d["places"], [s["abbr"] for s in world["states"]]
    if short := [k for k in KEYS if len(m[k]) != len(world["counties"])]:
        bad.append(f"columns without a value for each municipality: {short}")
    for k in KEYS:
        total = sum(x or 0 for x in m[k]) + sum(e[k] or 0 for e in d["extra"].values() if e)
        if not places["1"][k] == total == sum(places[u][k] for u in ufs if places[u]):
            bad.append(f"{k}: Brazil, the states and the municipalities do not add up")
    whole = [*zip(*(m[k] for k in KEYS)), *(tuple(s[k] for k in KEYS) for s in [*d["states"].values(), d["union"]])]
    if any(r[0] is not None and None not in r[1:] and abs(sum(r[1:]) - r[0]) > 28 for r in whole):
        bad.append("the areas do not add up to the total")
    if any(x is not None and x < 0 for r in whole for x in r) or any(x == 0 for x in m[COUNCIL]):
        bad.append("a negative amount, or a council that spent nothing")
    if m["all"][next(i for i, c in enumerate(world["counties"]) if c["geoid"] == "5300108")] is not None or places["DF"]:
        bad.append("Brasília has no town hall: the Federal District is in the states")
    if set(d["states"]) != set(ufs) or set(places) != {"1", *ufs, *(c["id"] for c in json.loads((Path(web_dir) / "cities.json").read_text()))}:
        bad.append("places must be Brazil, the 27 states and every city")
    return [("FAIL", f"spending.json: {'; '.join(bad)}")] if bad else [("PASS", f"spending.json: {len(places)} places; Brazil = states = municipalities, {places['1']['covers'][0]:,} town halls with spending by area")]
