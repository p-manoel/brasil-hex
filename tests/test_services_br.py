"""Water and sewage, schools, nursery, favelas, mobile coverage and the city hall's rules: the published figures and the built files."""

import json

import pytest

from pipeline.build import services
from pipeline.core.paths import INTERIM, WEB_DATA
from pipeline.sources.sinisa import LOSS, SOLD, TREATED

NAMES = ("sinisa", "school_census", "census_city", "anatel", "city_rules")
NEW = "5101837"  # Boa Esperança do Norte
SUZANO, BH, SP, TERESINA, BELEM, SALVADOR = "3552502", "3106200", "3550308", "2211001", "1501402", "2927408"


@pytest.fixture(scope="module")
def raw():
    if not all((INTERIM / f"{n}.json").exists() for n in NAMES):
        pytest.skip("sources are not processed")
    return {n: json.loads((INTERIM / f"{n}.json").read_text())["data"] for n in NAMES}


@pytest.fixture(scope="module")
def web():
    names = ("world", "munis", "nation", "states", "cities", "services", "lenses")
    if not all((WEB_DATA / f"{n}.json").exists() for n in names):
        pytest.skip("web/data is not built")
    d = {n: json.loads((WEB_DATA / f"{n}.json").read_text()) for n in names}
    d["at"] = {c["geoid"]: i for i, c in enumerate(d["world"]["counties"])}
    d["city"] = {c["id"]: c for c in d["cities"]}
    d["share"] = lambda code, num, den: None if (x := d["munis"]["cols"][num][d["at"][code]]) is None else x / d["munis"]["cols"][den][d["at"][code]]
    return d


# --- the arithmetic

def test_ratio_adds_parts_and_skips_unknown():
    rows = [{"a": 1, "b": 10}, {"a": 30, "b": 90}, {"a": None, "b": 1000}, None]
    assert services.ratio(rows, "a", "b") == 0.31
    assert services.ratio([{"a": None, "b": 5}], "a", "b") is None and services.ratio([{"a": 0, "b": 5}], "a", "b") == 0


def test_no_answer_is_not_a_no():
    row = dict.fromkeys(services.LABELS, 0) | {"master_plan": None, "zoning": 1}
    text = services.rules_text(row)
    assert len(text) == 12 and text[list(services.LABELS).index("master_plan")] == "?" and text.count("1") == 1
    assert services.rules_text(None) is None


# --- the published figures

def test_known_places_match_the_ministry(web):
    m, at, share = web["services"]["munis"], web["at"], web["share"]
    assert m["water"][at[TERESINA]] == 0.9583 and m["sewer"][at[TERESINA]] == 0.5772 and m["sewer"][at[BELEM]] == 0.1825
    for code, num, den, want in ((TERESINA, "water_lost", "water_in", 0.1956), (SP, "water_lost", "water_in", 0.2826), (BELEM, "sewage_treated", "water_used", 0.0418),
                                 (SALVADOR, "sewage_treated", "water_used", 1.1265)):
        assert share(code, num, den) == pytest.approx(want, abs=6e-5), code


def test_implausible_and_exporting_places_have_no_loss(raw, web):
    assert web["share"](BH, "water_lost", "water_in") is None and web["share"](SUZANO, "water_lost", "water_in") is None
    assert web["services"]["munis"]["sold"][web["at"][SUZANO]] > 90
    for code, r in raw["sinisa"]["muni"].items():
        if r["water_lost"] is not None:
            assert LOSS[0] <= 100 * r["water_lost"] / r["water_in"] <= LOSS[1] and r["water_sold"] <= SOLD, code
        if r["sewage_treated"]:
            assert 100 * r["sewage_treated"] / r["water_used"] <= TREATED + 1e-6, code
        if r["sewer_network"] is False:
            assert r["sewage_treated"] == (0 if r["water_used"] else None), code  # without a volume there is nothing to weigh the zero by


def test_national_figures(web):
    br, econ = web["services"]["places"]["1"], web["nation"]["nation"]["services"]
    assert (br["schools"], br["enrol"], br["nursery"], br["favela"]) == (180_540, 46_018_380, 4_182_646, 16_390_790)
    assert sum(1 for x in web["services"]["munis"]["favela"] if x) == 656
    assert econ == {"water_lost": 0.3996, "sewage_treated": 0.5033, "full_time": 0.2408, "net_4g": 0.9374, "net_5g": 0.7378}


def test_totals_of_the_school_census(raw):
    rows = raw["school_census"]["muni"].values()
    assert sum(r["enrol"] for r in rows) == 46_018_380 and sum(r["enrol_public"] for r in rows) == 36_772_996


def test_5g_zero_is_a_measurement(web):
    col = web["munis"]["cols"]["net_5g"]
    assert None not in col and sum(x == 0 for x in col) > 2_500


# --- places

def test_a_city_adds_up_its_municipalities(web):
    m, at = web["services"]["munis"], web["at"]
    for cid, c in web["city"].items():
        p, idx = web["services"]["places"][cid], [at[g] for g in c["counties"]]
        for k in ("schools", "enrol", "favela", "no_internet"):
            assert p[k] == sum(m[k][i] for i in idx), (c["name"], k)
        cols = web["munis"]["cols"]
        assert c["services"]["full_time"] == pytest.approx(sum(cols["full_time_public"][i] for i in idx) / sum(cols["enrol_public"][i] for i in idx), abs=6e-5), c["name"]
        assert p["rules"] == m["rules"][at[cid]], c["name"]


def test_a_city_without_its_main_municipality_has_no_share(web):
    assert web["city"][BH]["services"]["water_lost"] is None and web["services"]["places"][BH]["covers"]["water_lost"] == [18, 23]
    assert web["services"]["places"][BELEM]["water"] is None


def test_the_new_municipality_is_in_the_totals_only(web):
    assert web["services"]["extra"][NEW]["schools"] == 7 and NEW not in web["at"]


def test_the_scale_of_sewage_treated_stops_at_all_of_it(web):
    lens = {x["id"]: x for x in web["lenses"]["lenses"]}
    assert lens["sewage_treated"]["domain"][1] <= 1 and "cap" not in lens["sewage_treated"]
    assert "120%" in lens["sewage_treated"]["note"] and "20%" in lens["water_loss"]["note"]
