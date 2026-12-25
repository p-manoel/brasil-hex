"""Votes with the government, the Congress of 2027 and the list of bills (pipeline/build/power.py and its three sources)."""

import json

import pytest

from pipeline.build import power as P
from pipeline.core.paths import WEB_DATA as WEB
from pipeline.sources import _votes as V

built = pytest.mark.skipif(not (WEB / "congress.json").exists(), reason="web/data not built")


@pytest.fixture(scope="module")
def d():
    return json.loads((WEB / "congress.json").read_text())


@pytest.fixture(scope="module")
def bills():
    return json.loads((WEB / "bills.json").read_text())


def test_a_tenth_of_the_votes_makes_a_roll_call_contested():
    assert V.contested(90, 10) and V.contested(10, 90) and not V.contested(91, 9) and not V.contested(0, 0)


def test_absence_is_not_a_vote_and_abstention_is_not_support():
    ballots = [("sim", "A", "SP"), ("não", "B", "SP"), ("abstenção", "B", "RJ"), ("obstrução", None, "RJ"), ("ausente", "A", "RJ"), ("", "A", "SP")]
    t = V.tally([("sim", ballots), ("não", [("não", "A", "SP")] * 20)])
    assert t["all"]["votes"] == 2 and t["contested"]["votes"] == 1
    assert t["all"]["nation"] == [21, 24] and t["contested"]["nation"] == [1, 4]
    assert t["contested"]["party"] == {"A": [1, 1], "B": [0, 2]} and t["contested"]["uf"] == {"SP": [1, 2], "RJ": [0, 2]}


def test_one_spelling_per_party():
    assert V.party("PCDOB") == V.party("PC do B") == "PCdoB" and V.party("S/Partido") is None and V.party("PL") == "PL"


def test_a_bill_without_a_summary_stops_the_build():
    b = {"house": "camara", "kind": "PL", "number": 1, "year": 2020, "id": "9", "last": "2026-12-01"}
    t = {**{k: b[k] for k in ("house", "kind", "number", "year")}, "group": "x", "passed": None, "name": "a", "name_en": "b"}
    assert P.bills([b], [t])[0]["majority"] == "simple"
    for selected, texts in (([b], []), ([], [t])):
        with pytest.raises(ValueError, match="one summary per bill"):
            P.bills(selected, texts)


def test_a_council_with_one_name_is_not_a_council():
    mayors = {c: {"votes": [["M", "A", 5, 1], ["N", "B", 4, 0]]} for c in "123"}
    councils = {"1": {"elected": [["x", "A", 1], ["y", "A", 1], ["z", "B", 1]]}, "2": {"elected": [["x", "B", 1], ["y", "B", 1]]}, "3": {"elected": [["x", "A", 1]]}}
    assert P.own_party(mayors, councils) == {"councils": 2, "councillors": 5, "both": 2, "median": 0.333, "majority": 1, "none": 1}


@built
def test_the_congress_of_2027(d):
    dep, sen = dict(map(tuple, d["seats"]["camara"])), dict(map(tuple, d["seats"]["senado"]))
    assert sum(dep.values()) == 513 and [dep[p] for p in ("PL", "PT", "UNIÃO", "PSD", "PP", "REPUBLICANOS", "MDB")] == [121, 70, 46, 43, 41, 41, 36]
    assert sum(sen.values()) == 81 and [sen[p] for p in ("PL", "PT", "MDB", "PP", None)] == [29, 10, 8, 6, 1]
    assert d["majorities"] == {"absolute": [513 // 2 + 1, 81 // 2 + 1], "three_fifths": [-(-513 * 3 // 5), -(-81 * 3 // 5)], "two_thirds": [-(-513 * 2 // 3), -(-81 * 2 // 3)]}
    names = {x[0] for s in d["states"].values() for x in s["senado"]}
    assert {"Cheila Moreira", "Alex Diniz", "Luis Felipe Cunha"} <= names and not {"Omar Aziz", "Cleitinho", "Sergio Moro"} & names
    assert [x[0] for s in d["states"].values() for x in s["senado"] if x[3]] == ["Deltan Dallagnol"]


@built
def test_votes_with_the_government(d):
    share = lambda x: round(100 * x[0] / x[1], 1)  # noqa: E731
    c, s = d["votes"]["camara"], d["votes"]["senado"]
    assert (c["nation"]["all"]["votes"], c["nation"]["contested"]["votes"]) == (914, 710)
    assert (share(c["nation"]["all"]["count"]), share(c["nation"]["contested"]["count"])) == (70.7, 64.1)
    assert {p: share(c["party"][p]["contested"]) for p in ("PT", "PL", "NOVO")} == {"PT": 97.3, "PL": 16.9, "NOVO": 8.1}
    assert {u: share(c["uf"][u]["contested"]) for u in ("PI", "BA", "SC")} == {"PI": 89.4, "BA": 82.9, "SC": 32.1}
    assert (s["nation"]["all"]["votes"], share(s["nation"]["all"]["count"]), share(s["nation"]["contested"]["count"])) == (158, 77.2, 56.1) and "party" not in s
    munis, world = (json.loads((WEB / f"{n}.json").read_text()) for n in ("munis", "world"))
    for value, state in zip(munis["cols"]["gov_votes"], munis["cols"]["state"]):  # the lens shows the same figure
        assert value == pytest.approx(share(c["uf"][world["states"][state]["abbr"]]["contested"]) / 100, abs=6e-4)


@built
def test_assemblies_and_councils_match_the_votes_files(d):
    files = {uf: json.loads((WEB / f"votes-{uf.lower()}.json").read_text()) for uf in d["states"]}
    assert sum(n for _, n in d["assemblies"].values()) == 1059
    for uf, (own, seats) in d["assemblies"].items():
        rows = files[uf]["state"]["loc_parties"]
        assert sum(r[2] for r in rows) == seats and own in {r[2] for r in rows}
    assert [d["assemblies"][u] for u in ("PI", "SC", "MG", "SP")] == [[13, 30], [16, 40], [4, 77], [6, 94]]
    councils = [len(m["council"]["elected"]) for f in files.values() for m in f["munis"].values() if m.get("council") and len(m["council"]["elected"]) > 1]
    assert (len(councils), sum(councils)) == (d["councils"]["councils"], d["councils"]["councillors"])


@built
def test_the_list_of_bills(bills):
    rows = bills["bills"]
    assert len(rows) == 52 and {b["house"]: sum(x["house"] == b["house"] for x in rows) for b in rows} == {"camara": 36, "senado": 16}
    assert all(b["majority"] == P.MAJORITY[b["kind"]] and (b["house"] == "senado" or b["year"] >= 2015) and b["name"] and b["name_en"] for b in rows)
