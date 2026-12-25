"""Prisons on the map: one mark per municipality with its units, prisoners and places.

The register gives a municipality, not an address that can be drawn, so the mark stands on the municipality's most populated hex and
the units share it. A prison counts where it stands: its prisoners come from the whole state and are also census residents there, so
nothing here is divided by the municipality's population. The state's own figures are in state_gov.json.
"""

from __future__ import annotations

import json
import re
from collections import defaultdict
from pathlib import Path

from ..core.store import load_interim, write_web
from .resources import Places

REQUIRES = ["_world", "ibge_malhas", "ibge_sedes", "sisdepen", "cities.json", "world.json"]
PRODUCES = ["prisons.json"]

NOTE = ("Presídios do SISDEPEN, com os números que cada unidade declarou. Vaga é a capacidade declarada. Quem cumpre prisão domiciliar não entra. "
        "Cada marca fica no município, não no endereço, e as cinco penitenciárias federais estão incluídas. O preso conta onde está preso, e não onde morava.")
NOTE_EN = ("Prisons in SISDEPEN, with the figures each one declared. Places are the declared capacity. People under house arrest are left out. "
           "Each mark stands on the municipality, not on the address, and the five federal prisons are included. Prisoners count where they are held, not where they lived.")
SMALL = {"de", "do", "da", "dos", "das", "e", "em", "no", "na", "nos", "nas", "à", "às", "ao", "aos", "a", "o", "com", "para", "por"}
ACRONYM = re.compile(r"[IVX]+|[^AEIOUÁÉÍÓÚÂÊÔÃÕ\d]+|PM|ASP|APAC|UPA|CPP|CDP|CIR|CIS")


def readable(name: str) -> str:
    """A name typed in capitals as a name; one typed with small letters stays as the prison wrote it."""
    parts = name.split(" - ")
    if name != name.upper():  # "PENITENCIÁRIA ESTADUAL ... - Nísia Floresta": only the part in capitals changes
        return " - ".join(readable(p) if " " in p and p == p.upper() else p for p in parts) if len(parts) > 1 else name
    ends = {parts[0], parts[-1]} if len(parts) > 1 else set()  # "CPFCI - CENTRO PRISIONAL ...", "... DE MARINGÁ - CPIM"

    def word(w: str, k: int) -> str:
        bare = w.strip("().,\"'")
        if not bare or ACRONYM.fullmatch(bare) or any(c.isdigit() for c in bare):
            return w
        return w.lower() if k and bare.lower() in SMALL else re.sub(r"[^\W\d_]+", lambda m: m[0].capitalize(), w)

    return " - ".join(p if p in ends and re.fullmatch(r"\S{1,8}( \d+)?", p) else " ".join(word(w, k) for k, w in enumerate(p.split())) for p in parts)


def at_seat(places: Places, code: str) -> dict:
    """The municipality's seat, so that neighbours in one hex do not cover each other. A seat that the hexes leave in the sea moves
    towards the middle of the municipality's hex, just far enough to stand on it."""
    cell, (x, y) = places.people_cell(code), places.xy(*places.seats[code])
    cx, cy = float(places.cx[cell]), float(places.cy[cell])
    near = ((cx + (x - cx) * t / 20, cy + (y - cy) * t / 20) for t in range(20, -1, -1))
    return places.at_cell(cell, code, *next(p for p in near if places.cell_at(round(p[0], 1), round(p[1], 1)) == cell))


def build() -> None:
    places, data = Places(), load_interim("sisdepen")
    by_muni = defaultdict(list)
    lost = []
    for p in data["prisons"]:
        (by_muni[p["code"]] if p["code"] else lost).append(p)
    out = []
    for code, units in by_muni.items():
        units.sort(key=lambda p: (-p["held"], p["name"]))
        pos = at_seat(places, code)
        out.append({"muni": places.index[code], "held": sum(p["held"] for p in units), "places": sum(p["places"] for p in units),
                    "x": pos["x"], "y": pos["y"], "cell": pos["cell"],
                    "units": [[readable(p["name"]), p["held"], p["places"], p["sex"], int(p["federal"])] for p in units]})
    out.sort(key=lambda t: (-t["held"], t["muni"]))
    total = lambda rows: {"units": len(rows), "held": sum(p["held"] for p in rows), "places": sum(p["places"] for p in rows)}  # noqa: E731
    write_web("prisons.json", {
        "version": 1, "sources": ["sisdepen"], "date": data["date"], "note": NOTE, "note_en": NOTE_EN, "total": total(data["prisons"]),
        "unplaced": {**total(lost), "states": sorted({p["uf"] for p in lost})}, "unit_fields": ["name", "held", "places", "sex", "federal"], "munis": out})
    print(f"    {len(data['prisons'])} prisons in {len(out)} municipalities; {len(lost)} without a municipality in {sorted({p['uf'] for p in lost})}")


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "prisons.json"
    if not path.exists():
        return [("NOTE", "prisons.json not built")]
    d, bad = json.loads(path.read_text()), []
    for k, at in (("units", None), ("held", 1), ("places", 2)):
        drawn = sum(len(m["units"]) if at is None else sum(u[at] for u in m["units"]) for m in d["munis"])
        if drawn + d["unplaced"][k] != d["total"][k]:
            bad.append(f"{k}: the marks and the prisons without a municipality do not add up to the total")
        if at and any(m[k] != sum(u[at] for u in m["units"]) for m in d["munis"]):
            bad.append(f"{k}: a mark differs from its prisons")
    if len({m["muni"] for m in d["munis"]}) != len(d["munis"]):
        bad.append("a municipality has two marks")
    if bad:
        return [("FAIL", f"prisons.json: {'; '.join(bad)}")]
    return [("PASS", f"prisons.json: {d['total']['units']:,} prisons, {d['total']['held']:,} prisoners for {d['total']['places']:,} places")]
