"""States: the 26 states and the Federal District, each the sum of its municipalities, with ranks and a label anchor.

Ranks are among the 27 (1 = highest; equal values share a rank, zero has none). Formal jobs by sector, area, crops and herds
are IBGE's own state figures; everything else is summed. Biome and land-cover shares are means over the state's hexes. `energy` adds up the
power plants mapped in resources.json, so it is not the state's total capacity.

The label anchor is the state's "pole of inaccessibility" on the hex map (the hex farthest from the border, by hex
steps, or one nearly as deep that fits a bigger name), turned along the state's long axis
when that helps, and sized to fit the run of the state's own hexes through the anchor.
`size` assumes ~0.6 em per character; for very small states (DF) the 14 km minimum
can exceed the state, so the frontend should still clamp or hide those labels.
"""

from __future__ import annotations

import json
import math
from collections import Counter, deque

from ..core.hexgrid import HexGrid
from ..core.paths import WEB_DATA
from ..core.store import write_web
from .cities import RANK_KEYS, STATE_CAPITALS, shared_ranks
from .munibase import INTERIMS, base
from .yields import economy

REQUIRES = [*INTERIMS, "world.json", "resources.json"]
PRODUCES = ["states.json"]

MIN_LABEL_KM, MAX_LABEL_KM = 14.0, 110.0  # suggested font height range, map km

# Land borders between states (IBGE): 51 pairs. On the hex map a short border can vanish or a corner can touch.
BORDERS = {
    "AC": "AM RO", "AL": "BA PE SE", "AM": "MT PA RO RR", "AP": "PA", "BA": "ES GO MG PE PI SE TO", "CE": "PB PE PI RN",
    "DF": "GO MG", "ES": "MG RJ", "GO": "MG MS MT TO", "MA": "PA PI TO", "MG": "MS RJ SP", "MS": "MT PR SP", "MT": "PA RO TO",
    "PA": "RR TO", "PB": "PE RN", "PE": "PI", "PI": "TO", "PR": "SC SP", "RJ": "SP", "RS": "SC",
}


def neighbours() -> dict[str, set[str]]:
    out: dict[str, set[str]] = {}
    for a, bs in BORDERS.items():
        for b in bs.split():
            out.setdefault(a, set()).add(b)
            out.setdefault(b, set()).add(a)
    return out


def label_anchor(grid: HexGrid, owner: list[int], s: int, name: str) -> dict | None:
    """{x, y, angle, size} for state index `s`, or None if it owns no hex (e.g. DC).

    angle: degrees, clockwise on screen (y down), in (-90, 90]. size: suggested font height in map km.
    """
    cells = [i for i, o in enumerate(owner) if o == s]
    if not cells:
        return None
    # Multi-source BFS from the border hexes inward.
    dist = {}
    queue = deque()
    for c in cells:
        nb = grid.neighbours(c)
        if len(nb) < 6 or any(owner[n] != s for n in nb):
            dist[c] = 0
            queue.append(c)
    while queue:
        c = queue.popleft()
        for n in grid.neighbours(c):
            if owner[n] == s and n not in dist:
                dist[n] = dist[c] + 1
                queue.append(n)
    pts = {c: grid.center(*grid.col_row(c)) for c in cells}
    mx = sum(p[0] for p in pts.values()) / len(cells)
    my = sum(p[1] for p in pts.values()) / len(cells)

    # Principal axis of the hex centres. Labels stay horizontal unless tilting them
    # along a clearly elongated state (at most 45°) allows a much bigger name.
    sxx = sum((p[0] - mx) ** 2 for p in pts.values())
    syy = sum((p[1] - my) ** 2 for p in pts.values())
    sxy = sum((p[0] - mx) * (p[1] - my) for p in pts.values())
    theta = 0.5 * math.atan2(2 * sxy, sxx - syy)  # (-90°, 90°], clockwise on screen
    angles = [0.0] + ([theta] if 1 <= abs(math.degrees(theta)) <= 45 else [])
    step = grid.radius / 4

    def reach(x: float, y: float, ux: float, uy: float) -> float:
        """Distance (km) from (x, y) along (ux, uy) before leaving the state's hexes."""
        t = 0.0
        while True:
            c = grid.cell_at(x + (t + step) * ux, y + (t + step) * uy)
            if c < 0 or owner[c] != s:
                return t + step / 2
            t += step

    def fit(c: int, t: float) -> float:
        """Font height (km) for a label centred on hex c at angle t: ~0.6 em per character
        over 90% of the local run through c, and no taller than 80% of the local breadth.
        The run is then re-measured along the label's top and bottom edges (twice), so the
        whole box, not just its centre line, stays inside the state."""
        (x, y), ux, uy = pts[c], math.cos(t), math.sin(t)
        across = 2 * min(reach(x, y, -uy, ux), reach(x, y, uy, -ux))
        h, offsets = 0.8 * across, [0.0]
        for _ in range(3):
            along = min(
                2 * min(reach(x - o * uy, y + o * ux, ux, uy), reach(x - o * uy, y + o * ux, -ux, -uy))
                for o in offsets
            )
            h = min(h, 0.9 * along / (0.6 * max(len(name), 4)))
            offsets = [0.0, h / 2, -h / 2]
        return h

    # Candidates: the pole of inaccessibility and hexes nearly as deep; pick the one (and angle)
    # that fits the biggest label, a tilted label only if it is 25% bigger than a flat one.
    far = max(dist.values())
    best = None
    for c in cells:
        if dist[c] < far - 1:
            continue
        for t in angles:
            size = fit(c, t) / (1.25 if t else 1.0)
            score = (round(size), -math.hypot(pts[c][0] - mx, pts[c][1] - my))
            if best is None or score > best[0]:
                best = (score, c, t, size * (1.25 if t else 1.0))
    _, pole, angle, size = best
    px, py = pts[pole]
    return {
        "x": round(px, 1),
        "y": round(py, 1),
        "angle": round(math.degrees(angle), 1),
        "size": round(max(MIN_LABEL_KM, min(MAX_LABEL_KM, size)), 1),
    }


ENERGY_NOTE = "Soma só as usinas mostradas no mapa como recursos, cada uma acima do limite do seu tipo. Não é a capacidade total do estado."
ENERGY_NOTE_EN = "Adds up only the power plants shown on the map as resources, each above its type's threshold. It is not the state's total capacity."


def land_shares(world: dict, cells: list[int]) -> dict | None:
    """Mean of each world `pct` column (0..100) over the cells with land-cover data (cover != 0), as 0..1 fractions."""
    cells = [i for i in cells if world["cover"][i]]
    return {k: round(sum(v[i] for i in cells) / len(cells) / 100, 3) for k, v in world["pct"].items()} if cells else None


def energy_by_state() -> dict[str, dict] | None:
    """abbr -> {unit, total, by_type, sites, note} summed from resources.json items of every MW type
    (states without a mapped site get zeros under "", the default row); None if resources.json is not built."""
    path = WEB_DATA / "resources.json"
    if not path.exists():
        return None
    res = json.loads(path.read_text())
    mw_types = [t["id"] for t in res["types"] if t["unit"] == "MW"]
    mw: dict[str, dict] = {"": dict.fromkeys(mw_types, 0)}
    sites: dict[str, dict] = {"": dict.fromkeys(mw_types, 0)}
    for it in res["items"]:
        if it["type"] in mw_types and it.get("state"):
            mw.setdefault(it["state"], dict.fromkeys(mw_types, 0))[it["type"]] += it["value"] or 0
            sites.setdefault(it["state"], dict.fromkeys(mw_types, 0))[it["type"]] += 1
    out = {}
    for abbr, row in mw.items():
        by_type = {k: round(v) for k, v in row.items()}
        out[abbr] = {"unit": "MW", "total": sum(by_type.values()), "by_type": by_type, "sites": sites[abbr],
                     "note": ENERGY_NOTE, "note_en": ENERGY_NOTE_EN}
    return out


def add_ranks(states: list[dict]) -> None:
    """ranks: 1 = highest of the 27; see shared_ranks."""
    def value(s, key):
        if key == "gdp_per_capita":
            return s["gdp"] / s["population"]
        return s[key] if key in ("population", "gdp", "growth") else s["yields"][key]

    for s in states:
        s["ranks"] = {}
    for key in RANK_KEYS:
        for s, r in zip(states, shared_ranks([value(s, key) for s in states], zero_ranks=key == "growth")):
            s["ranks"][key] = r


def build() -> None:
    b = base()
    world, owner = b.world, b.world["owner"]
    web = json.loads((WEB_DATA / "world.json").read_text())
    biome_keys = [x["key"] for x in web["tables"]["biome"]]
    energy = energy_by_state()
    if energy is None:
        print("    NOTE resources.json not built yet: energy left null (rebuild later)")
    near = neighbours()
    order = [m["abbr"] for m in web["states"]]
    states = []
    for i, m in enumerate(web["states"]):
        idx = [k for k in range(len(b.codes)) if b.state[k] == i]
        cells = [c for c, o in enumerate(owner) if o == i]
        biomes = Counter(world["biome"][c] for c in cells)
        capital = STATE_CAPITALS[m["fips"]]
        states.append({
            "fips": m["fips"], "abbr": m["abbr"], "name": m["name"], "region": m["region"],
            "capital": capital, "capital_cell": b.cell[b.index[capital]],
            "neighbors": sorted(order.index(a) for a in near[m["abbr"]]),
            "counties": len(idx), "cells": len(cells),
            **economy(b, idx, m["fips"]),
            "governor": (b.others["tse"] or {"governors": {}})["governors"].get(m["abbr"]),
            "biomes": {biome_keys[k]: round(n / len(cells), 3) for k, n in sorted(biomes.items(), key=lambda x: -x[1]) if k},
            "land": land_shares(world, cells),
            "energy": (energy.get(m["abbr"]) or energy[""]) if energy is not None else None,
            "ranks": {},
            "label": label_anchor(b.grid, owner, i, m["name"]),
        })
    add_ranks(states)
    write_web("states.json", states)
    print(f"    {len(states)} states; {sum(len(s['neighbors']) for s in states) // 2} land borders")
