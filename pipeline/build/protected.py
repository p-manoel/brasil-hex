"""Protected land: federal conservation units (ICMBio) and Indigenous Lands (FUNAI), as shares of each hex.

Units of one kind are merged before measuring, so overlaps count once. Everything is clipped to Brazil's land (the
municipal mesh), so marine units do not count. State and municipal conservation units are not included.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import shapely

from ..core import brgrid
from ..core.store import load_interim, write_web
from .resources import Places, muni_geometry

REQUIRES = ["_world", "ibge_malhas", "ibge_sedes", "icmbio_ucs", "funai_ti"]
PRODUCES = ["protected.json"]

KINDS = [
    {"id": "uc_integral", "name": "Unidade de conservação de proteção integral", "name_en": "Strict-protection conservation unit",
     "color": "#2e8b57"},
    {"id": "uc_sustentavel", "name": "Unidade de conservação de uso sustentável", "name_en": "Sustainable-use conservation unit",
     "color": "#8fbf6a"},
    {"id": "indigenous", "name": "Terra Indígena", "name_en": "Indigenous Land", "color": "#c9803f"},
]
NOTE = ("Unidades de conservação federais (ICMBio) e Terras Indígenas com limites estabelecidos (FUNAI). Unidades "
        "estaduais e municipais não entram; áreas marinhas não contam como terra.")
NOTE_EN = ("Federal conservation units (ICMBio) and Indigenous Lands with established limits (FUNAI). State and "
           "municipal units are not included; marine areas do not count as land.")


def project(geoms: np.ndarray) -> np.ndarray:
    return shapely.transform(geoms, lambda c: np.column_stack(brgrid.to_map(c[:, 0], c[:, 1])))


def hexagons(cells: np.ndarray) -> np.ndarray:
    cx, cy = brgrid.centers()
    a = np.radians(np.arange(6) * 60 + 30)
    ring = brgrid.RADIUS * np.column_stack([np.cos(a), np.sin(a)])
    return shapely.polygons(np.stack([ring + (cx[c], cy[c]) for c in cells]))


def build() -> None:
    places = Places()
    cells = np.flatnonzero(places.owner >= 0)
    hexes = hexagons(cells)
    places.tree  # loads the mesh
    munis = project(np.array(places.geoms, dtype=object))
    munis = shapely.make_valid(munis)
    tree = shapely.STRtree(munis)
    h, m = tree.query(hexes, predicate="intersects")
    pieces = shapely.intersection(hexes[h], munis[m])
    land = np.empty(len(cells), dtype=object)
    for k in range(len(cells)):
        land[k] = shapely.union_all(pieces[h == k])
    land_km2 = shapely.area(land)

    units = {k["id"]: [] for k in KINDS}
    for u in load_interim("icmbio_ucs")["units"]:
        kind = "uc_integral" if u["group"] == "Proteção Integral" else "uc_sustentavel"
        units[kind].append((u["name"], u["polys"]))
    for u in load_interim("funai_ti")["units"]:
        units["indigenous"].append((u["name"], u["polys"]))

    size = brgrid.GRID.size
    pct, items = {}, []
    for kind, rows in units.items():
        geoms = shapely.make_valid(project(np.array([muni_geometry(p) for _, p in rows], dtype=object)))
        utree = shapely.STRtree(geoms)
        i, j = utree.query(land, predicate="intersects")
        parts = shapely.intersection(land[i], geoms[j])
        areas = shapely.area(parts)
        share = np.zeros(size, int)
        for k in np.unique(i):
            merged = shapely.area(shapely.union_all(parts[i == k]))
            share[cells[k]] = min(100, round(100 * merged / land_km2[k])) if land_km2[k] > 0 else 0
        pct[kind] = share.tolist()
        for u, (name, _) in enumerate(rows):
            sel = j == u
            total = areas[sel].sum()
            if total >= 1:  # km2; marine-only units have no land
                items.append({"name": name, "kind": kind, "cell": int(cells[i[sel][areas[sel].argmax()]]),
                              "km2": int(round(total))})
    items.sort(key=lambda x: (x["kind"], -x["km2"], x["name"]))
    write_web("protected.json", {"version": 1, "sources": ["icmbio_ucs", "funai_ti"], "note": NOTE, "note_en": NOTE_EN,
                                 "kinds": KINDS, "pct": pct, "items": items})
    for k in KINDS:
        got = [x for x in items if x["kind"] == k["id"]]
        print(f"    {k['id']}: {len(got)} units on land, {sum(x['km2'] for x in got) / 1e3:.0f} thousand km2")


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "protected.json"
    if not path.exists():
        return [("NOTE", "protected.json not built")]
    d = json.loads(path.read_text())
    bad = [k for k, v in d["pct"].items() if len(v) != brgrid.GRID.size or min(v) < 0 or max(v) > 100]
    if bad:
        return [("FAIL", f"protected.json: bad pct arrays {bad}")]
    return [("PASS", f"protected.json: {len(d['items'])} units, {path.stat().st_size / 1e3:.0f} kB raw")]
