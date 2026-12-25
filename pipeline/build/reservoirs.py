"""Reservoirs of the national power grid: level on the latest day and a year before.

Only a reservoir with storage gets a percentage. A run-of-river plant keeps its level nearly constant, so its useful volume
swings between empty and full within a day and says nothing about drought: it keeps its level in metres.
"""

from __future__ import annotations

import json
from pathlib import Path

from ..core.store import load_interim, write_web
from .resources import Places

REQUIRES = ["_world", "ibge_malhas", "ibge_sedes", "ons_reservoirs", "cities.json"]
PRODUCES = ["reservoirs.json"]

NOTE = ("Volume útil dos reservatórios de hidrelétricas (ONS): 0% é o nível mínimo de operação, não o fundo do lago; numa cheia passa de "
        "100%, e abaixo do mínimo fica negativo. Usinas a fio d'água mantêm o nível quase constante e aparecem só com a cota em metros.")
NOTE_EN = ("Useful volume of hydroelectric reservoirs (ONS): 0% is the lowest operating level, not the bottom of the lake; a flood takes "
           "it past 100%, and below the minimum it turns negative. Run-of-river plants hold their level nearly constant, so only their "
           "level in metres is shown.")


def build() -> None:
    places, data = Places(), load_interim("ons_reservoirs")
    out = []
    for r in data["reservoirs"]:
        pos = places.site(r["lon"], r["lat"], rings=3)
        if not pos or (r["level_m"] is None and r["pct"] is None):
            continue
        full = r["storage"]
        out.append({"id": r["id"], "name": r["name"], "river": r["river"], "storage": full, "pct": r["pct"] if full else None,
                    "pct_before": round(r["pct_before"], 2) if full and r["pct_before"] is not None else None, "level_m": r["level_m"],
                    "useful_hm3": r["useful_hm3"] if full else None, **pos})
    out.sort(key=lambda r: (not r["storage"], -(r["useful_hm3"] or 0), r["name"]))
    write_web("reservoirs.json", {
        "version": 1, "sources": ["ons_reservoirs"], "date": data["date"], "date_before": data["date_before"], "note": NOTE,
        "note_en": NOTE_EN, "stored_energy": data["stored_energy"], "unplaced": len(data["unplaced"]), "reservoirs": out})
    print(f"    {len(out)} reservoirs on {data['date']}, {sum(r['storage'] for r in out)} with storage")


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "reservoirs.json"
    if not path.exists():
        return [("NOTE", "reservoirs.json not built")]
    d = json.loads(path.read_text())
    bad = []
    if any(not r["storage"] and (r["pct"] is not None or r["pct_before"] is not None) for r in d["reservoirs"]):
        bad.append("a run-of-river plant carries a percentage")
    if any(r["pct"] is not None and not -60 <= r["pct"] <= 140 for r in d["reservoirs"]):
        bad.append("a storage percentage is out of range")
    if len({r["id"] for r in d["reservoirs"]}) != len(d["reservoirs"]):
        bad.append("duplicate ids")
    if not all(0 <= v <= 110 for v in d["stored_energy"].values()) or "SIN" not in d["stored_energy"]:
        bad.append("stored energy out of range")
    if bad:
        return [("FAIL", f"reservoirs.json: {'; '.join(bad)}")]
    return [("PASS", f"reservoirs.json: {len(d['reservoirs'])} reservoirs on {d['date']}")]
