"""services.json: water, sewage and rubbish, schools, nursery, favelas and the rules of the city hall. Loaded with the first place panel.

`munis` has one array per column in world.counties order; `extra` the municipality that is not in the list; `places` the same keys for Brazil ("1"),
the states (by UF) and the cities (by id). What a lens reads is in munis.json, and those shares for places are the `services` block of economy().

Shares are 0..1 and null is unknown. Where a place adds up municipalities, numerator and denominator are added first. Exceptions:

- water and sewer networks of Brazil and the states are the ministry's own rows (see pipeline/sources/sinisa.py), and so is the census's nursery rate;
- a city whose main municipality is unknown, or where most residents live in unknown ones, has no share;
- rules do not add up: a city shows its main municipality's, and Brazil and the states count [yes, answered] for each rule.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from ..core.store import write_web
from ..sources.city_rules import LABELS
from ..sources.sinisa import SOLD
from .munibase import INTERIMS, base
from .yields import new_in

REQUIRES = list(INTERIMS)
PRODUCES = ["services.json"]
SOURCES = ["sinisa", "school_census", "census_city", "anatel", "city_rules"]
# share -> (source, numerator, denominator)
SHARES = {
    "water": ("sinisa", "water_served", "residents"), "sewer": ("sinisa", "sewer_served", "residents"), "dumped": ("sinisa", "waste_bad", "waste"),
    "nursery_home": ("census_city", "nursery_attend", "children_0_3"),
}
COUNTS = ("schools", "public_schools", "no_water", "no_power", "no_sewage", "no_internet", "enrol", "nursery", "nursery_full_time")
PUBLISHED = {"water": "water_served", "sewer": "sewer_served"}


def ratio(rows: list[dict | None], num: str, den: str) -> float | None:
    pairs = [(r[num], r[den]) for r in rows if r and r[num] is not None and r[den] is not None]
    total = sum(d for _, d in pairs)
    return round(sum(n for n, _ in pairs) / total, 4) if total else None


def rules_text(row: dict | None) -> str | None:
    """One character a rule, in the order of LABELS: 1 yes, 0 no, ? not answered."""
    return "".join("?" if row[k] is None else str(row[k]) for k in LABELS) if row else None


def one(data: dict, code: str) -> dict:
    """The figures of one municipality."""
    row = {name: d["muni"].get(code) for name, d in data.items()}
    water, schools, census = row["sinisa"] or {}, row["school_census"], row["census_city"]
    return {
        **{k: ratio([row[src]], num, den) for k, (src, num, den) in SHARES.items()},
        "network": None if water.get("sewer_network") is None else int(water["sewer_network"]),
        "sold": water.get("water_sold"),
        **{k: schools[k] if schools else None for k in COUNTS},
        "favela": census["favela"] if census else None,
        "rules": rules_text(row["city_rules"]),
    }


def group(b, data: dict, idx: list[int], place: str | None) -> dict:
    """The figures of a city (place None), a state or Brazil ("1")."""
    codes = [b.codes[i] for i in idx] + (new_in(place) if place else [])
    main = b.regic_city[idx[0]]
    pop = {b.codes[i]: float(b.cols["population"][i]) for i in idx}
    out = {}
    for k, (src, num, den) in SHARES.items():
        muni = data[src]["muni"]
        known = {c for c in codes if (r := muni.get(c)) and r[num] is not None and r[den] is not None}
        whole = place or main in known and sum(pop[c] for c in known) >= sum(pop.values()) / 2
        out[k] = ratio([muni.get(c) for c in codes], num, den) if whole else None
    core = one(data, main)
    if place:
        pub = data["sinisa"]["published"][place]
        out.update({k: round(pub[p] / 100, 4) for k, p in PUBLISHED.items()})
        out["nursery_home"] = round(data["census_city"]["published"][place]["nursery_rate"] / 100, 4)
    else:
        out.update(network=core["network"], sold=core["sold"])
    schools = [r for c in codes if (r := data["school_census"]["muni"].get(c))]
    out.update({k: sum(r[k] for r in schools) for k in COUNTS})
    out["favela"] = sum(r["favela"] for c in codes if (r := data["census_city"]["muni"].get(c)))
    if place:
        rows = [data["city_rules"]["muni"][c] for c in codes]
        out["rules"] = [[sum(r[k] == 1 for r in rows), sum(r[k] is not None for r in rows)] for k in LABELS]
    else:
        out["rules"] = core["rules"]
        if len(idx) > 1:  # how many municipalities are behind the two shares of the ministry's volumes
            out["covers"] = {k: [int((~np.isnan(b.cols[k][idx])).sum()), len(idx)] for k in ("water_lost", "sewage_treated")}
    return out


def build() -> None:
    b = base()
    data = {n: b.others[n] for n in SOURCES if n != "anatel"}
    if missing := [n for n, d in data.items() if d is None]:
        raise SystemExit(f"services: run `pipeline process {' '.join(missing)}` first")
    rows = [one(data, c) for c in b.codes]
    states: dict[str, list[int]] = {}
    for i, uf in enumerate(b.uf):
        states.setdefault(uf, []).append(i)
    places = {"1": group(b, data, list(range(len(b.codes))), "1"), **{uf: group(b, data, idx, b.codes[idx[0]][:2]) for uf, idx in sorted(states.items())},
              **{cid: group(b, data, idx, None) for cid, idx in sorted(b.members.items())}}
    write_web("services.json", {
        "version": 1, "sources": SOURCES, "years": {"water": data["sinisa"]["year"], "schools": data["school_census"]["year"], "census": data["census_city"]["year"],
                                                    "rules": data["city_rules"]["year"], "mobile": b.others["anatel"]["period"] if b.others["anatel"] else None},
        "sold_limit": SOLD, "rules": [{"key": k, "label": pt, "label_en": en} for k, (pt, en) in LABELS.items()],
        "munis": {k: [r[k] for r in rows] for k in rows[0]}, "extra": {c: one(data, c) for c in new_in("1")}, "places": places,
    })
    br = places["1"]
    print(f"    {len(rows):,} municipalities, {len(places)} places; Brazil: {br['schools']:,} schools, {br['enrol']:,} enrolments, {br['favela']:,} in favelas, "
          f"{br['dumped']:.1%} of the rubbish to dumps or controlled landfills")


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "services.json"
    if not path.exists():
        return [("NOTE", "services.json not built")]
    d, bad = json.loads(path.read_text()), []
    m, places, extra = d["munis"], d["places"], d["extra"]
    world = json.loads((Path(web_dir) / "world.json").read_text())
    if short := [k for k, v in m.items() if len(v) != len(world["counties"])]:
        bad.append(f"columns without a value for each municipality: {short}")
    if any(r is not None and (len(r) != len(d["rules"]) or set(r) - set("01?")) for r in m["rules"]):
        bad.append("rules must be one of 0, 1 or ? for each rule")
    for k in SHARES:
        if any(x is not None and not 0 <= x <= 1 for x in [*m[k], *(p[k] for p in places.values())]):
            bad.append(f"{k}: a share outside 0..1")
    if any(m["public_schools"][i] is not None and max(m[k][i] for k in COUNTS[2:6]) > m["public_schools"][i] for i in range(len(m["schools"]))):
        bad.append("more schools without water, power, sewage or internet than public schools")
    ufs = [s["abbr"] for s in world["states"]]
    for k in (*COUNTS, "favela"):
        total = sum(x or 0 for x in [*m[k], *(e[k] for e in extra.values())])
        if not places["1"][k] == total == sum(places[u][k] for u in ufs):
            bad.append(f"{k}: Brazil, the states and the municipalities do not add up")
    cities = {c["id"] for c in json.loads((Path(web_dir) / "cities.json").read_text())}
    if set(places) != {"1", *ufs, *cities}:
        bad.append("places must be Brazil, the 27 states and every city")
    return [("FAIL", f"services.json: {'; '.join(bad)}")] if bad else [("PASS", f"services.json: {len(m)} columns, {len(places)} places; Brazil = states = municipalities")]
