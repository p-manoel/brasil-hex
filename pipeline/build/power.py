"""Who a president, a governor or a mayor has to negotiate with. Loaded on demand, never with the map.

congress.json  the Congress that sits from 1 February 2027, seat by seat; how deputies and senators voted against what the government of 2023 to 2026
               asked for; how many seats governors' and mayors' own parties hold. The seats of each assembly and council are in votes-<uf>.json.
bills.json     bills ready to be voted, chosen by a written rule (pipeline/sources/camara_bills.py), with hand-written summaries.

Parties are those of election day; for the 27 senators who stay, of the day of the download. Counts are [with the government, votes counted].
"""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from statistics import median

from ..core.paths import ROOT
from ..core.store import load_interim, write_web
from ..sources._votes import YEARS, party


REQUIRES = ["camara_votes", "senado_votes", "camara_bills", "tse_votes", "tse", "approval_poll"]
PRODUCES = ["congress.json", "bills.json"]
TEXTS = ROOT / "pipeline" / "data" / "bills_br.json"
CHECKED = "2026-12-24"
KEY = "contested"
LISTED = 1000  # a party needs this many counted votes in the Chamber to have a line of its own
SEATS = {"camara": 513, "senado": 81}
MAJORITIES = {"absolute": [257, 41], "three_fifths": [308, 49], "two_thirds": [342, 54]}
MAJORITY = {"PEC": "three_fifths", "PLP": "absolute", "PL": "simple", "PDL": "simple"}
# Senators with a term to 2031 who were elected governor in 2026, and the first substitute who takes the seat (party: Agência Senado, 25 October 2026).
SWAPS = {"AM": ("Omar Aziz", "Cheila Moreira", "PT"), "MG": ("Cleitinho", "Alex Diniz", "PL"), "PR": ("Sergio Moro", "Luis Felipe Cunha", "PL")}
PENDING = {("PR", "Deltan Dallagnol")}  # elected; the electoral court had not decided on the candidacy on CHECKED


def add(pairs) -> list[int]:
    return [sum(x) for x in zip(*pairs, strict=True)]


def alignment(years: dict) -> dict:
    """The four years added up, for the country and by state; `party` only for those with LISTED votes."""
    out = {"years": {y: {k: {"votes": d[k]["votes"], "count": d[k]["nation"]} for k in ("all", KEY)} | {"roll_calls": d["roll_calls"], "guided": d["guided"]} for y, d in years.items()}}
    for group in ("party", "uf"):
        names = sorted({n for d in years.values() for n in d["all"][group]})
        out[group] = {n: {k: add([d[k][group].get(n, [0, 0]) for d in years.values()]) for k in ("all", KEY)} for n in names}
    out["party"] = {p: v for p, v in out["party"].items() if v["all"][1] >= LISTED}
    out["nation"] = {k: {"votes": sum(d[k]["votes"] for d in years.values()), "count": add([d[k]["nation"] for d in years.values()])} for k in ("all", KEY)}
    return out


def senators(staying: list[dict], states: dict) -> dict[str, list]:
    """UF -> [[name, party or null, last year, 1 if the seat is under dispute]] of the Senate of 2027."""
    out: dict[str, list] = {uf: [] for uf in states}
    for s in staying:
        name, who = s["name"], s["party"]
        if s["uf"] in SWAPS:
            left, name, who = SWAPS[s["uf"]]
            if left != s["name"]:
                raise ValueError(f"power: {s['uf']}'s senator to 2031 is {s['name']}, not {left}")
        out[s["uf"]].append([name, who, 2031, 0])
    for uf, s in states.items():
        out[uf] += [[name, party(who), 2035, int((uf, name) in PENDING)] for name, who, office, elected in s["people"] if office == "sen" and elected]
    if any(len(v) != 3 for v in out.values()):
        raise ValueError("power: not three senators per state")
    return out


def ranked(names) -> list[list]:
    """[[party or null, seats]], most seats first, then by name."""
    return [[p, n] for p, n in sorted(Counter(names).items(), key=lambda x: (-x[1], x[0] or "~"))]


def own_party(mayors: dict, councils: dict) -> dict:
    """How much of the council the party of the elected mayor holds. A council with one name in the file is a by-election, not a council."""
    whole = {c: [e[1] for e in x["elected"]] for c, x in councils.items() if len(x["elected"]) > 1}
    shares = [whole[c].count(next(v[1] for v in m["votes"] if v[3])) / len(whole[c]) for c, m in mayors.items() if c in whole]
    return {"councils": len(whole), "councillors": sum(map(len, whole.values())), "both": len(shares), "median": round(median(shares), 3),
            "majority": sum(s > 0.5 for s in shares), "none": sum(s == 0 for s in shares)}


def bills(selected: list[dict], texts: list[dict]) -> list[dict]:
    by = {(t["house"], t["kind"], t["number"], t["year"]): t for t in texts}
    keys = [(b["house"], b["kind"], b["number"], b["year"]) for b in selected]
    if set(keys) != set(by):
        raise ValueError(f"power: {TEXTS.name} must have one summary per bill of the list; missing {sorted(set(keys) - set(by))}, extra {sorted(set(by) - set(keys))}")
    out = []
    for key, b in zip(keys, selected):
        t = by[key]
        url = f"https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao={b['id']}" if b["house"] == "camara" else None
        out.append({**{k: b[k] for k in ("house", "kind", "number", "year", "last")}, "group": t["group"], "passed": t["passed"], "majority": MAJORITY[b["kind"]], "name": t["name"], "name_en": t["name_en"], "url": url})
    return out


def build() -> None:
    chamber, senate, listed, votes, tse, poll = (load_interim(n) for n in REQUIRES)
    states = votes["states"]
    sen = senators(senate["senators"], states)
    elected = {o: {uf: [party(p) for _, p, office, won in s["people"] if office == o and won] for uf, s in states.items()} for o in ("fed", "loc")}
    governor = {uf: party(g["party"]) for uf, g in tse["governors"].items()}
    out = {
        "version": 1, "sources": ["camara_votes", "senado_votes", "tse_votes", "tse", "approval_poll"], "years": list(YEARS), "checked": CHECKED, "listed": LISTED, "majorities": MAJORITIES,
        "seats": {"camara": ranked(p for v in elected["fed"].values() for p in v), "senado": ranked(s[1] for v in sen.values() for s in v)},
        "states": {uf: {"camara": ranked(elected["fed"][uf]), "senado": sen[uf]} for uf in sorted(states)},
        "votes": {"camara": alignment(chamber["years"]), "senado": alignment(senate["years"])},
        "assemblies": {uf: [elected["loc"][uf].count(governor[uf]), len(elected["loc"][uf])] for uf in sorted(states)},
        "councils": own_party(votes["mayors"], votes["councils"]),
        "approval": {k: poll[k] for k in ("poll", "start", "end", "interviews", "margin", "url", "nation", "states")},
    }
    del out["votes"]["senado"]["party"]  # too few votes to compare parties
    write_web("congress.json", out)
    texts = json.loads(TEXTS.read_text(encoding="utf-8"))
    rows = bills(listed["bills"] + senate["bills"], texts["bills"])
    write_web("bills.json", {"version": 1, "sources": ["camara_bills", "senado_votes"], "day": listed["day"], "majorities": MAJORITIES, "groups": texts["groups"], "bills": rows})
    n = out["votes"]["camara"]["nation"]
    print(f"    Chamber {n['all']['count'][0] / n['all']['count'][1]:.1%} of {n['all']['votes']} roll calls, {n[KEY]['count'][0] / n[KEY]['count'][1]:.1%} of {n[KEY]['votes']} contested; {len(rows)} bills")


def check(web_dir: Path) -> list[tuple[str, str]]:
    paths = [Path(web_dir) / n for n in PRODUCES]
    if not all(p.exists() for p in paths):
        return [("NOTE", "congress.json or bills.json not built")]
    d, b = (json.loads(p.read_text()) for p in paths)
    bad = []
    for house, total in SEATS.items():
        if sum(n for _, n in d["seats"][house]) != total:
            bad.append(f"{house}: not {total} seats")
    for house, names in (("camara", lambda s: s["camara"]), ("senado", lambda s: ranked(x[1] for x in s["senado"]))):
        count: Counter = Counter()
        for s in d["states"].values():
            count.update(dict(map(tuple, names(s))))
        if count != Counter(dict(map(tuple, d["seats"][house]))):
            bad.append(f"{house}: the states do not add up to the country")
    for house, v in d["votes"].items():
        for k in ("all", KEY):
            whole = v["nation"][k]["count"]
            if add([s[k] for s in v["uf"].values()]) != whole or add([y[k]["count"] for y in v["years"].values()]) != whole:
                bad.append(f"{house}, {k}: states or years do not add up to the country")
            if any(not 0 <= a <= n for a, n in [whole, *(s[k] for s in v["uf"].values())]):
                bad.append(f"{house}, {k}: more votes with the government than votes")
    nation = json.loads((Path(web_dir) / "nation.json").read_text()).get("congress")
    if nation and Counter({party(p): n for p, n, _ in nation["fed"] if n}) != Counter(dict(map(tuple, d["seats"]["camara"]))):
        bad.append("the Chamber differs from nation.congress")
    groups = {g["id"] for g in b["groups"]}
    if {x["group"] for x in b["bills"]} != groups or any(x["majority"] != MAJORITY[x["kind"]] or x["last"] > b["day"] for x in b["bills"]):
        bad.append("bills: unknown group, wrong majority or a step after the day of the list")
    if bad:
        return [("FAIL", f"congress.json, bills.json: {'; '.join(bad[:4])}")]
    return [("PASS", f"congress.json, bills.json: 513 + 81 seats, {d['votes']['camara']['nation']['all']['votes']} roll calls, {len(b['bills'])} bills")]
