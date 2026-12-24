"""Writes tests/fixtures/lens_cases.json: lens definitions, reduced inputs and the values lenses.hex_values gives.

Run `.venv/bin/python -m tests.make_lens_fixture` after a full build. tests/test_lenses_br.py and
tests/js/lensEngine.test.mjs both check their engine against this file.
"""

import json
from pathlib import Path

from pipeline.build.lenses import hex_values, load_web

OUT = Path(__file__).parent / "fixtures" / "lens_cases.json"
PICK = ["density", "growth", "age", "race", "tier", "gdp_pc", "gap", "informality", "beds", "governor", "religion", "biome", "natural", "loss", "fires"]
NORONHA = "2605459"


def reduce(world: dict, weights: dict, munis: dict, lenses: list[dict]) -> dict:
    """About 200 land hexes (every 79th, Noronha, ten without residents) and 10 others, with only the columns used."""
    slot = {c: h for h, c in enumerate(weights["cells"])}
    people = lambda h: sum(weights["people"][weights["start"][h]:weights["start"][h + 1]])  # noqa: E731
    empty = [c for c, h in slot.items() if not people(h)][::271][:10]
    noronha = munis["cols"]["cell"][next(i for i, c in enumerate(world["counties"]) if c["geoid"] == NORONHA)]
    land = sorted({*weights["cells"][::79], noronha, *empty})
    cells = sorted([*land, *[i for i, o in enumerate(world["owner"]) if o < 0][::2600][:10]])
    used = sorted({m for c in land for m in weights["muni"][weights["start"][slot[c]]:weights["start"][slot[c] + 1]]} | {world["county"][c] for c in land})
    new = {m: i for i, m in enumerate(used)}

    start, pairs = [0], {"muni": [], "people": [], "area": []}
    for c in land:
        for k in range(weights["start"][slot[c]], weights["start"][slot[c] + 1]):
            pairs["muni"].append(new[weights["muni"][k]])
            pairs["people"].append(weights["people"][k])
            pairs["area"].append(weights["area"][k])
        start.append(len(pairs["muni"]))
    paths = {p for lens in lenses for p in _list(lens["calc"].get("path", []))}
    keys = {k for lens in lenses for f in ("num", "den", "col", "by", "base", "cols") for k in _list(lens["calc"].get(f, []))}
    return {
        "world": {
            "owner": [world["owner"][c] for c in cells], "county": [new.get(world["county"][c], -1) for c in cells],
            "biome": [world["biome"][c] for c in cells], "cover": [world["cover"][c] for c in cells],
            "pct": {p[4:]: [world["pct"][p[4:]][c] for c in cells] for p in sorted(paths) if p.startswith("pct.")},
        },
        "weights": {"cells": [cells.index(c) for c in land], "start": start, **pairs},
        "munis": {"cols": {k: [munis["cols"][k][m] for m in used] for k in sorted(keys)}},
        "noronha": cells.index(noronha),
    }


def _list(x):
    return x if isinstance(x, list) else [x]


def main() -> None:
    web = load_web()
    doc = json.loads((Path("web/data") / "lenses.json").read_text())
    lenses = [lens for lens in doc["lenses"] if lens["id"] in PICK]
    small = reduce(*web, lenses)
    # One made-up case per null rule: municipalities 0, 3, 6, ... are unknown.
    munis = small["munis"]["cols"]
    munis["holes"] = [None if i % 3 == 0 else v for i, v in enumerate(munis["population"])]
    calcs = [(lens["id"], lens["calc"]) for lens in lenses] + [
        ("holes_ratio", {"kind": "ratio", "num": "holes", "den": ["population", "area_km2"], "k": 2}),
        ("holes_mean", {"kind": "mean", "col": "holes", "by": "population"}),
        ("holes_density", {"kind": "density", "col": "holes"}),
        ("area_ratio", {"kind": "ratio", "num": "gdp", "den": "area_km2", "w": "area"}),
        ("area_mean", {"kind": "mean", "col": "holes", "by": "area_km2", "w": "area"}),
        ("area_density", {"kind": "density", "col": "holes", "w": "area"}),
        ("holes_largest", {"kind": "largest", "cols": ["holes", "rel_catholic"]}),
    ]
    args = small["world"], small["weights"], small["munis"]
    cases = [{"id": i, "calc": c, "expected": hex_values({"calc": c}, *args)} for i, c in calcs]
    text = json.dumps({**small, "cases": cases}, separators=(",", ":"))
    OUT.write_text(text + "\n")
    print(f"{len(cases)} cases, {len(small['weights']['cells'])} land hexes, {len(munis['population'])} municipalities, {len(text) / 1e3:.0f} kB → {OUT}")


if __name__ == "__main__":
    main()
