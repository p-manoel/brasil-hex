"""What the state government runs: its staff, its rules and services, the police, the prisons and the state court.

These belong to the state, not to a municipality, so they are the exception to "totals add up municipalities": Brazil is the sum of the
27 states. The Federal District is one of the 27 and is counted once. Loaded with the first state panel, not with the map.
Unknown is null: `staff.indirect` of Roraima, `staff.interns` of Minas Gerais, "?" in `tools`.
"""

from __future__ import annotations

import json
from pathlib import Path

from ..core.store import load_interim, write_web
from ..sources.estadic import TIES, TOOLS

REQUIRES = ["sisdepen", "estadic", "cnj", "mjsp_perfil"]
PRODUCES = ["state_gov.json"]
MARK = {"yes": "1", "no": "0", "preparing": "p", None: "?"}
COURT = ("pending", "new", "closed", "cost", "judges", "staff")


def prison_row(prisons: list[dict]) -> dict:
    """`pretrial` and `working`: [people, people held in the prisons that answered the question]."""

    def known(key):
        rows = [p for p in prisons if p[key] is not None]
        return [sum(p[key] for p in rows), sum(p["held"] for p in rows)]

    return {"units": len(prisons), "held": sum(p["held"] for p in prisons), "places": sum(p["places"] for p in prisons),
            "pretrial": known("pretrial"), "working": known("working"),
            "federal": sum(p["federal"] for p in prisons), "unplaced": sum(p["code"] is None for p in prisons)}


def staff_row(s: dict) -> dict:
    return {"direct": s["direct"]["staff"], **{k: s["direct"][k] for k in TIES}, "indirect": s["indirect"]["staff"]}


def total(rows: list[dict], key: str):
    """[sum of the known values, how many states are in it]."""
    known = [r[key] for r in rows if r[key] is not None]
    return [sum(known), len(known)]


def build() -> None:
    prisons, estadic, cnj, police = (load_interim(n) for n in REQUIRES)
    places = {}
    for uf, s in estadic["states"].items():
        places[uf] = {"staff": staff_row(s), "tools": "".join(MARK[s["tools"][k]] for k in TOOLS), "police": police["states"][uf],
                      "prisons": prison_row([p for p in prisons["prisons"] if p["uf"] == uf]), "court": cnj["states"][uf]}
    rows = list(places.values())
    places["1"] = {
        "staff": {k: total([r["staff"] for r in rows], k) for k in rows[0]["staff"]},
        "tools": [[sum(r["tools"][i] == "1" for r in rows), sum(r["tools"][i] != "?" for r in rows)] for i in range(len(TOOLS))],
        "police": police["nation"], "prisons": prison_row(prisons["prisons"]), "court": cnj["nation"]}
    write_web("state_gov.json", {
        "version": 1, "sources": ["estadic", "mjsp_perfil", "sisdepen", "cnj"],
        "years": {"staff": estadic["year"], "police": police["year"], "prisons": prisons["date"], "court": cnj["year"]},
        "tools": [{"key": k, "year": y, "label": pt, "label_en": en} for k, (y, _, pt, en, _) in TOOLS.items()], "places": places})
    br = places["1"]
    print(f"    {len(rows)} states; staff {br['staff']['direct'][0]:,} + {br['staff']['indirect'][0]:,} indirect ({br['staff']['indirect'][1]} states)")


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "state_gov.json"
    if not path.exists():
        return [("NOTE", "state_gov.json not built")]
    d, bad = json.loads(path.read_text()), []
    br, rows = d["places"]["1"], [p for k, p in d["places"].items() if k != "1"]
    if len(rows) != 27:
        bad.append("must hold Brazil and 27 states")
    for block, keys, slack in (("police", br["police"], 0), ("prisons", ("units", "held", "places", "federal", "unplaced"), 0), ("court", COURT, 27)):
        for k in keys:
            if abs(sum(r[block][k] for r in rows) - br[block][k]) > slack:
                bad.append(f"{block}.{k}: the states do not add up to Brazil")
    for k, (value, covers) in br["staff"].items():
        known = [r["staff"][k] for r in rows if r["staff"][k] is not None]
        if (value, covers) != (sum(known), len(known)):
            bad.append(f"staff.{k}: the states do not add up to Brazil")
    for i, (yes, known) in enumerate(br["tools"]):
        if yes != sum(r["tools"][i] == "1" for r in rows) or known != sum(r["tools"][i] != "?" for r in rows):
            bad.append(f"{d['tools'][i]['key']}: the answers do not add up")
    if bad:
        return [("FAIL", f"state_gov.json: {'; '.join(bad[:4])}")]
    return [("PASS", f"state_gov.json: 27 states, {len(d['tools'])} rules and services")]
