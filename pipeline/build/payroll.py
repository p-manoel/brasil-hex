"""payroll.json: what governments spend on their own people. Loaded with the first place panel.

`munis` has the town halls' accounts, staff and the pay of elected offices, one array per column in world.counties order; `extra` the municipality that is not in
the list; `places` the sums for Brazil ("1"), the states (by UF) and the cities (by id). `states` and `nation` hold what belongs to bodies of a state or of
the Union and to no municipality: payroll by branch, courts, prosecutors, Congress, federal civil servants.

Reais are whole and null is unknown. A city whose main municipality is unknown has no accounts or no staff. `covers` = [municipalities known, all], and `population`
and `spending` are those of the known ones, to divide by. Pay does not add up: a city shows its main municipality's, Brazil and the states the median.
Only sums, counts, averages and values of an office are here. No names.
"""

from __future__ import annotations

import json
import statistics
from pathlib import Path

from ..core.store import load_interim, write_web
from ..sources.dadosjusbr import TYPES, YEARS
from ..sources.elected_pay import OFFICES
from ..sources.munic import TIES
from ..sources.siconfi import BRASILIA, NORONHA
from ..sources.siconfi_payroll import LINES, UNION
from .munibase import INTERIMS, base
from .yields import new_in

REQUIRES = [*INTERIMS, "siconfi_councils", "camara", "senado", "siape"]
PRODUCES = ["payroll.json"]
SOURCES = ["siconfi_payroll", "siconfi_councils", "munic", "elected_pay", "dadosjusbr", "camara", "senado", "siape"]
ACCOUNTS = ("spending", "payroll", *LINES)
STAFF = (*TIES, "total", "direct", "indirect")
PAY = tuple(OFFICES.values())
COUNCIL = ("active", "retired")  # payroll of the municipal council, from its own report
FULL = str(YEARS[0])  # the whole year: 2026 is still running
# group of bodies in Brazil -> which bodies of the source
GROUPS = {
    "state_courts": lambda i, x: x["branch"] == "Estadual",
    "state_prosecutors": lambda i, x: x["kind"] == "prosecutors" and x["uf"] not in (None, "DF"),
    "federal_courts": lambda i, x: x["branch"] == "Federal",
    "labour_courts": lambda i, x: x["branch"] == "Trabalho",
    "higher_courts": lambda i, x: x["branch"] == "Superior",
    "military_courts": lambda i, x: x["branch"] == "Militar",
    "union_prosecutors": lambda i, x: i in ("mpf", "mpt", "mpm", "mpdft"),
}


def town(data: dict, code: str) -> dict:
    """{accounts, staff, pay, council} of one town hall, each null when unknown."""
    pay = data["elected_pay"]["muni"].get(code) or dict.fromkeys(PAY)
    return {"accounts": data["siconfi_payroll"]["muni"].get(code), "staff": data["munic"]["muni"].get(code), "pay": pay, "council": data["siconfi_councils"]["muni"][code]}


def month(text: str) -> int:
    """'2026-10' -> 10. Every month is of 2026."""
    if not text.startswith("2026-"):
        raise ValueError(f"payroll: elected pay of {text}, not of 2026")
    return int(text[5:])


def columns(rows: list[dict]) -> dict:
    """The rows of `town` as columns."""
    cell = lambda r, part, k: r[part][k] if r[part] else None  # noqa: E731
    return {
        "accounts": {k: [cell(r, "accounts", k) for r in rows] for k in ACCOUNTS},
        "staff": {k: [cell(r, "staff", k) for r in rows] for k in STAFF},
        # [reais a month, month of 2026, 1 = the amount repeats or 0 = the median of months that vary]
        "pay": {k: [[p["pay"], month(p["month"]), int(p["exact"])] if (p := r["pay"][k]) and p["pay"] is not None else None for r in rows] for k in PAY},
        # filed: 1 = the council sent its report, 0 = the Treasury has none
        "council": {**{k: [r["council"]["pay"] and r["council"]["pay"][k] for r in rows] for k in COUNCIL}, "filed": [int(r["council"]["filed"]) for r in rows]},
    }


def group(b, data: dict, idx: list[int], place: str | None) -> dict:
    """The town halls of a city (place None), a state or Brazil ("1") added up."""
    codes = [b.codes[i] for i in idx] + (new_in(place) if place else [])
    pop = {b.codes[i]: int(b.cols["population"][i]) for i in idx}
    main, rows = b.regic_city[idx[0]], {c: town(data, c) for c in codes}
    out = {}
    for part, keys, need in (("accounts", ACCOUNTS, "payroll"), ("staff", STAFF, "total")):
        known = {c: r[part] for c, r in rows.items() if r[part] and r[part][need] is not None}
        if not known or not place and main not in known:
            out[part] = None
            continue
        # the municipality that is not in the list has no census population: it stays out of the sums that are divided by residents
        out[part] = {**{k: sum(r[k] or 0 for r in known.values()) for k in keys}, "covers": [len(known), len(codes)],
                     "population": sum(pop.get(c, 0) for c in known), "new": {need: sum(r[need] for c, r in known.items() if c not in pop)}}
        if part == "accounts":
            out[part]["new"]["active"] = sum(active(r) for c, r in known.items() if c not in pop)
    known = {c: r["council"]["pay"] for c, r in rows.items() if r["council"]["pay"]}
    out["council"] = {**{k: sum(r[k] or 0 for r in known.values()) for k in COUNCIL}, "covers": [len(known), len(set(codes) - {BRASILIA, NORONHA})], "filed": sum(r["council"]["filed"] for r in rows.values()),
                      "population": sum(pop.get(c, 0) for c in known), "new": sum(r["active"] for c, r in known.items() if c not in pop)} if known and (place or main in known) else None
    if place:
        paid = {k: [r["pay"][k]["pay"] for r in rows.values() if r["pay"][k] and r["pay"][k]["pay"] is not None] for k in PAY}
        out["pay"] = {k: [round(statistics.median(v)), len(v)] if v else None for k, v in paid.items()}
    else:
        out["pay"] = {k: v[0] for k, v in columns([rows[main]])["pay"].items()}
    return out


def active(row: dict) -> int:
    """Payroll of those who work: without pensions."""
    return row["payroll"] - row["retired"] - row["survivors"]


def body(x: dict) -> dict:
    """What a panel shows of one court or prosecutors' office."""
    return {"name": x["name"], "years": {y: r and {k: r[k] for k in ("months", "dropped", "members", "member_months", "base", "extras", "types", "comparable")} for y, r in x["years"].items()},
            "same": x["same"]}


def together(rows: list[dict]) -> dict:
    """Several bodies added up: averages come from the sums."""
    out = {"bodies": len(rows), "years": {}}
    for y in map(str, YEARS):
        some = [x["years"][y] for x in rows if x["years"][y]]
        out["years"][y] = {"bodies": len(some), **{k: sum(r[k] for r in some) for k in ("members", "member_months", "base", "extras")},
                           "types": {k: sum(r["types"][k] for r in some) for k in TYPES}} if some else None
    same = [x["same"] for x in rows if x["same"]]
    out["same"] = {"bodies": len(same), **{str(y): {k: sum(s[str(y)][k] for s in same) for k in ("member_months", "base", "extras")} for y in YEARS}} if same else None
    return out


def congress(data: dict, uf: str | None) -> dict:
    """{deputies{year}, senators{year, cabinet, homes}}: of a state, or of Brazil."""
    def add(rows: dict) -> dict:
        some = [rows[uf]] if uf else list(rows.values())
        return {k: sum(r[k] for r in some) for k in some[0]}
    chamber, senate = data["camara"], data["senado"]
    return {"deputies": {y: add(rows) for y, rows in chamber["states"].items()},
            "senators": {**{y: add(rows) for y, rows in senate["states"].items()}, "cabinet": add(senate["cabinets"]), "homes": add(senate["homes"])}}


def federal(rows: list[dict]) -> dict:
    return {k: sum(r[k] for r in rows) for k in rows[0]}


def build() -> None:
    b = base()
    data = {n: b.others.get(n) or load_interim(n) for n in SOURCES}
    if missing := [n for n, d in data.items() if d is None]:
        raise SystemExit(f"payroll: run `pipeline process {' '.join(missing)}` first")
    states: dict[str, list[int]] = {}
    for i, uf in enumerate(b.uf):
        states.setdefault(uf, []).append(i)
    bodies, accounts, siape = data["dadosjusbr"]["bodies"], data["siconfi_payroll"]["state"], data["siape"]["states"]
    prosecutors = {x["uf"]: x for x in bodies.values() if x["kind"] == "prosecutors" and x["uf"]}
    doc = {
        "version": 1, "sources": SOURCES,
        "years": {"accounts": data["siconfi_payroll"]["year"], "staff": data["munic"]["year"], "council": data["siconfi_councils"]["year"], "courts": list(YEARS), "federal": data["siape"]["month"], "cabinet": data["senado"]["month"]},
        "monthly": data["camara"]["monthly"], "types": list(TYPES),
        "munis": columns([town(data, c) for c in b.codes]), "extra": {c: {k: {n: v[0] for n, v in part.items()} for k, part in columns([town(data, c)]).items()} for c in new_in("1")},
        "places": {"1": group(b, data, list(range(len(b.codes))), "1"), **{uf: group(b, data, idx, b.codes[idx[0]][:2]) for uf, idx in sorted(states.items())},
                   **{cid: group(b, data, idx, None) for cid, idx in sorted(b.members.items())}},
        "states": {uf: {"accounts": accounts[uf], "court": body(bodies["tjdft" if uf == "DF" else f"tj{uf.lower()}"]), "prosecutors": body(prosecutors[uf]),
                        "congress": congress(data, uf), "federal": siape[uf]} for uf in sorted(states)},
        "nation": {"accounts": accounts[UNION], "states": {k: sum(accounts[u][k] for u in states) for k in ("payroll", "retired", "survivors", "spending")},
                   "groups": {g: together([x for i, x in bodies.items() if test(i, x)]) for g, test in GROUPS.items()},
                   "congress": congress(data, None), "federal": federal(list(siape.values())), "federal_unplaced": siape["none"]["people"]},
    }
    write_web("payroll.json", doc)
    p, n = doc["places"]["1"], doc["nation"]["groups"]["state_courts"]["years"][FULL]
    print(f"    town halls: payroll R$ {p['accounts']['payroll'] / 1e9:.1f} bn in {p['accounts']['covers'][0]:,}, {p['staff']['total']:,} staff in {p['staff']['covers'][0]:,}; "
          f"judges of the state courts in {FULL}: R$ {n['base'] / n['member_months']:,.0f} + {n['extras'] / n['member_months']:,.0f} a month")


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "payroll.json"
    if not path.exists():
        return [("NOTE", "payroll.json not built")]
    text = path.read_text()
    d, bad = json.loads(text), []
    m, places, extra, n = d["munis"], d["places"], d["extra"], d["nation"]
    world = json.loads((Path(web_dir) / "world.json").read_text())
    ufs = [s["abbr"] for s in world["states"]]
    if short := [k for part in m.values() for k, v in part.items() if len(v) != len(world["counties"])]:
        bad.append(f"columns without a value for each municipality: {short}")
    for part, keys in (("accounts", ACCOUNTS), ("staff", STAFF)):
        for k in keys:
            total = sum(x or 0 for i, x in enumerate(m[part][k]) if part == "accounts" or m["staff"]["total"][i] is not None) + sum(e[part][k] or 0 for e in extra.values())
            if not places["1"][part][k] == total == sum(places[u][part][k] for u in ufs if places[u][part]):
                bad.append(f"{part}.{k}: Brazil, the states and the municipalities do not add up")
    for k in COUNCIL:
        total = sum(x or 0 for x in m["council"][k]) + sum(e["council"][k] or 0 for e in extra.values())
        if not places["1"]["council"][k] == total == sum(places[u]["council"][k] for u in ufs if places[u]["council"]):
            bad.append(f"council.{k}: Brazil, the states and the municipalities do not add up")
    if any((a is None and r is not None) or (a is not None and not f) for a, r, f in zip(*(m["council"][k] for k in (*COUNCIL, "filed")))):
        bad.append("a council's payroll without its report, or pensions without the rest")
    if any(None not in t and sum(t[:-1]) != t[-1] for t in zip(*(m["staff"][k] for k in (*TIES, "total")))):
        bad.append("the ties of the staff do not add up to the total")
    if any(p is not None and not ((1 if k == "councillor" else 1_621) <= p[0] <= 46_367 and 1 <= p[1] <= 12 and p[2] in (0, 1)) for k, v in m["pay"].items() for p in v):
        bad.append("pay of an elected office above the ceiling, or of a mayor or deputy below the minimum wage")
    at = {c["geoid"]: i for i, c in enumerate(world["counties"])}
    if any(v[at["5300108"]] is not None for part in ("accounts", "staff") for v in m[part].values()) or m["council"]["active"][at["5300108"]] is not None:
        bad.append("Brasília has no town hall: the Federal District is in the states")
    if set(d["states"]) != set(ufs):
        bad.append("states must be the 27")
    for uf, s in d["states"].items():
        for who in ("court", "prosecutors"):
            for y, r in s[who]["years"].items():
                if r and abs(sum(r["types"].values()) - r["extras"]) > 10:
                    bad.append(f"{uf} {who} {y}: the types do not add up to the extras")
                if r and r["members"] < 10:
                    bad.append(f"{uf} {who} {y}: fewer than 10 members")
    if d["states"]["RR"]["court"]["years"][FULL]["comparable"]:
        bad.append("Roraima's court is wrong from January to October 2025 and must not be compared")
    for house, seats in (("deputies", 513), ("senators", 81)):
        for y in map(str, YEARS):
            if not sum(s["congress"][house][y]["seats"] for s in d["states"].values()) == n["congress"][house][y]["seats"] == seats:
                bad.append(f"{house} {y}: not {seats} seats")
    if n["federal"]["people"] != sum(s["federal"]["people"] for s in d["states"].values()) + n["federal_unplaced"]:
        bad.append("federal staff: the states do not add up")
    if set(places) != {"1", *ufs, *(c["id"] for c in json.loads((Path(web_dir) / "cities.json").read_text()))}:
        bad.append("places must be Brazil, the 27 states and every city")
    return [("FAIL", f"payroll.json: {'; '.join(bad)}")] if bad else [("PASS", f"payroll.json: {len(places)} places, 27 states; Brazil = states = municipalities, {places['1']['accounts']['covers'][0]:,} town halls with accounts")]
