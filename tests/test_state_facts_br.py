"""Federal money, exports, poverty, mining, defence and the projected climate: the totals that the publishers print, and places anyone can look up."""

import json
from pathlib import Path

import pytest

from pipeline.build import exports as E
from pipeline.build.lenses import DEFENCE_CATS

WEB = Path(__file__).parent.parent / "web" / "data"
pytestmark = pytest.mark.skipif(not (WEB / "exports.json").exists(), reason="web/data not built")
ITAITUBA, CANAA, PARAUAPEBAS, PARANAGUA, FOZ, MANAUS = "1503606", "1502152", "1505536", "4118204", "4108304", "1302603"


@pytest.fixture(scope="module")
def web():
    out = {n: json.loads((WEB / f"{n}.json").read_text()) for n in ("world", "munis", "munis_more", "nation", "states", "cities", "exports", "lenses")}
    out["at"] = {c["geoid"]: i for i, c in enumerate(out["world"]["counties"])}
    out["br"], out["state"] = out["nation"]["nation"], {s["abbr"]: s for s in out["states"]}
    return out


def test_mining_totals(web):
    m, br, at = web["munis"]["cols"], web["br"]["mining"], web["at"]
    assert (br["royalties"], sum(1 for x in m["royalties"] if x)) == (7_910_068_480, 2851)  # ANM, 2025
    assert br["garimpo_ha"] == pytest.approx(445_987, abs=1) and br["mined_ha"] == pytest.approx(243_866, abs=1)  # MapBiomas 11, 2025
    assert m["royalties"].index(max(m["royalties"])) == at[CANAA] and m["garimpo_ha"].index(max(m["garimpo_ha"])) == at[ITAITUBA]


def test_federal_money(web):
    f, m = web["br"]["fiscal"], web["munis"]["cols"]
    assert f["inss_paid"] == 876_903_257_908 and f["bolsa_paid"] == pytest.approx(159.54e9, rel=1e-4)  # the publishers' own totals
    assert f["received"] == f["federal_town"] + f["inss_paid"] + f["bolsa_paid"] + f["state_gov"]
    assert f["state_gov"] == sum(s["fiscal"]["state_gov"] for s in web["states"])
    assert f["federal_town"] > web["br"]["transfers"]["fpm"] and f["paid"] == web["br"]["taxes"]["federal"]["total"]
    for abbr, s in web["state"].items():
        mine = {m["fiscal_return"][i] for i, o in enumerate(m["state"]) if web["states"][o]["abbr"] == abbr}
        assert mine == {round(s["fiscal"]["received"] / s["fiscal"]["paid"], 2)}, abbr
    back = {a: s["fiscal"]["received"] / s["fiscal"]["paid"] for a, s in web["state"].items()}
    assert min(back, key=back.get) == "DF" and back["SP"] < 0.5 < 3 < back["MA"]
    assert "state_gov" not in web["cities"][0]["fiscal"]  # no city has its state's money


def test_exports(web):
    x, br, m = web["exports"], web["br"]["exports"], web["munis"]["cols"]["exports"]
    assert br["exports"] + br["unplaced"] == 348_278_462_500  # MDIC's own total for 2025
    assert x["places"]["1"]["total"] == br["exports"] and sum(1 for v in m if v) == len(x["munis"]) == 2485
    assert x["munis"][PARAUAPEBAS]["products"][0][0] == "2601" and x["products"]["2601"]["name"].startswith("Minérios de ferro")
    assert x["countries"][x["places"]["1"]["countries"][0][0]]["name"] == "China"
    assert all(m[web["at"][code]] == row["total"] for code, row in x["munis"].items())
    assert E.check(WEB)[0][0] == "PASS"


def test_a_place_adds_up_its_municipalities():
    a = {"total": 10, "products": {"0101": 6, "0202": 4}, "countries": {"1": 10}}
    b = {"total": 5, "products": {"0202": 5}, "countries": {"2": 5}}
    assert E.group([a, b]) == {"total": 15, "goods": 2, "buyers": 2, "products": [["0202", 9], ["0101", 6]], "countries": [["1", 10], ["2", 5]]}
    assert E.group([]) == {"total": 0, "goods": 0, "buyers": 0, "products": [], "countries": []}


def test_poverty(web):
    p = web["br"]["poverty"]
    # IBGE, table 10296: 21,081,892 + 37,359,033 + 5,771,024 of 202,044,547. Its municipal rows are perturbed and miss that by a few dozen people.
    assert p["poor"] == pytest.approx(64_211_949, abs=200) and p["very_poor"] == pytest.approx(26_852_916, abs=200) and p["income_base"] == pytest.approx(202_044_547, abs=200)
    assert p["gini"] == 0.542 and all(0.4 < s["poverty"]["gini"] < 0.6 for s in web["states"])
    assert all(c["poverty"]["gini"] is None for c in web["cities"])


def test_defence(web):
    d, m, more, at = web["br"]["defence"], web["munis"]["cols"], web["munis_more"]["cols"], web["at"]
    assert (d["border"], d["twin"], d["units"]) == (588, 33, 218) and d["by_force"] == {"navy": 53, "army": 132, "air": 33}
    assert sum(s["defence"]["border"] > 0 for s in web["states"]) == 11
    ids = [c[0] for c in DEFENCE_CATS]
    assert ids[m["defence"][at[FOZ]]] == "twin" and ids[m["defence"][at[MANAUS]]] == "unit" and ids[m["defence"][at[PARANAGUA]]] in ("none", "unit")
    assert all((cat >= 2) == bool(b) for cat, b in zip(m["defence"], more["border"]))


def test_projected_climate(web):
    c = web["br"]["climate_future"]
    assert c["years"] == [2041, 2060] and 1.5 < c["temp"] < 2.5 and c["warm"] > c["temp"]
    assert all(0.5 <= x["climate_future"]["agree"] <= 1 for x in web["states"])
    assert web["state"]["RS"]["climate_future"]["rain"] > 0 > web["state"]["AM"]["climate_future"]["rain"]
