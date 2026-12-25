"""Air routes: passengers between pairs of cities, from ANAC's airport pairs.

Airports of one city count together (Guarulhos and Congonhas are both São Paulo), and each route adds up both directions.
A passenger who changes planes counts once on each leg, so a route is traffic between two places, not where a journey
begins and ends. Flights inside one city, and airports that ANAC's list does not place, are left out and counted.
"""

from __future__ import annotations

import json
from collections import defaultdict
from pathlib import Path

from ..core.paths import WEB_DATA
from ..core.store import load_interim, write_web
from .resources import Places

REQUIRES = ["_world", "ibge_malhas", "ibge_sedes", "anac_airports", "cities.json", "world.json"]
PRODUCES = ["flights.json"]

MIN_PASSENGERS = 1_000  # a year, both ways: below this the pairs are charter and training flights
NOTE = ("Passageiros de voos domésticos em 2025 (ANAC), somando os dois sentidos. Quem faz conexão conta em cada trecho, então a "
        "linha mostra o movimento entre duas cidades, não a viagem completa. Voos internacionais não entram.")
NOTE_EN = ("Passengers on domestic flights in 2025 (ANAC), both directions added up. A connecting passenger counts on each leg, so a "
           "line shows traffic between two cities, not the full journey. International flights are not included.")


def build() -> None:
    places = Places()
    data = load_interim("anac_airports")
    cities = {c["id"]: c for c in json.loads((WEB_DATA / "cities.json").read_text())}
    names = {c["geoid"]: c["name"] for c in json.loads((WEB_DATA / "world.json").read_text())["counties"]}
    where, nodes = {}, {}  # airport -> node id; node id -> its place
    for a in data["airports"]:
        pos = places.site(a["lon"], a["lat"]) if a["lat"] is not None else None
        if not pos:
            continue
        city = cities.get(pos["cbsa"])
        key = city["id"] if city else pos["county"]
        where[a["icao"]] = key
        nodes.setdefault(key, {
            "id": key, "name": city["name"] if city else names.get(pos["county"], a["city"]), "state": pos["state"],
            "x": city["x"] if city else pos["x"], "y": city["y"] if city else pos["y"], "cell": city["cell"] if city else pos["cell"],
            "cbsa": pos["cbsa"], "county": pos["county"]})
    pairs = defaultdict(lambda: {"passengers": 0, "flights": 0, "airports": []})
    left_out = {"same_city": 0, "unplaced": 0, "small": 0}
    for r in data["routes"]:
        a, b = where.get(r["a"]), where.get(r["b"])
        if a is None or b is None:
            left_out["unplaced"] += r["passengers"]
        elif a == b:
            left_out["same_city"] += r["passengers"]
        else:
            p = pairs[tuple(sorted((a, b)))]
            p["passengers"] += r["passengers"]
            p["flights"] += r["flights"]
            p["airports"].append([r["a"], r["b"], r["passengers"]])
    kept = {}
    for key, p in pairs.items():
        if p["passengers"] >= MIN_PASSENGERS:
            kept[key] = p
        else:
            left_out["small"] += p["passengers"]
    used = sorted({k for key in kept for k in key})
    at = {k: i for i, k in enumerate(used)}
    routes = [[at[a], at[b], p["passengers"], p["flights"], sorted(p["airports"], key=lambda x: -x[2])]
              for (a, b), p in sorted(kept.items(), key=lambda kv: (-kv[1]["passengers"], kv[0]))]
    seen = {code for r in routes for leg in r[4] for code in leg[:2]}
    total = sum(r["passengers"] for r in data["routes"])
    write_web("flights.json", {
        "version": 1, "sources": ["anac_airports"], "year": data["year"], "total": total, "left_out": left_out,
        "note": NOTE, "note_en": NOTE_EN, "nodes": [nodes[k] for k in used],
        "airports": {a["icao"]: a["name"] for a in data["airports"] if a["icao"] in seen}, "routes": routes})
    top = routes[0]
    print(f"    {len(routes)} routes between {len(used)} places, {sum(r[2] for r in routes) / total:.1%} of {total:,} passengers; "
          f"left out {left_out}; first {nodes[used[top[0]]]['name']}–{nodes[used[top[1]]]['name']} {top[2]:,}")


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "flights.json"
    if not path.exists():
        return [("NOTE", "flights.json not built")]
    d = json.loads(path.read_text())
    n, bad = len(d["nodes"]), []
    if any(not (0 <= a < n and 0 <= b < n and a != b and p >= MIN_PASSENGERS and f >= 0) for a, b, p, f, _ in d["routes"]):
        bad.append("a route has a bad end or value")
    # 0 flights: every passenger of the pair stayed aboard a flight that stopped on the way
    if any(p != sum(leg[2] for leg in legs) for _, _, p, _, legs in d["routes"]):
        bad.append("a route differs from the sum of its airport pairs")
    if sum(r[2] for r in d["routes"]) + sum(d["left_out"].values()) != d["total"]:
        bad.append("routes and what was left out do not add up to the total")
    if len({tuple(sorted(r[:2])) for r in d["routes"]}) != len(d["routes"]):
        bad.append("a pair appears twice")
    if bad:
        return [("FAIL", f"flights.json: {'; '.join(bad)}")]
    return [("PASS", f"flights.json: {len(d['routes'])} routes, {d['total']:,} passengers with what was left out")]
