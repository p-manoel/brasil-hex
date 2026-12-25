"""Credit grades, formal jobs, budget amendments and the national indicators: the published figures and the built files."""

import json
from datetime import date

import pytest

from pipeline.build import outlook
from pipeline.core.paths import INTERIM, WEB_DATA
from pipeline.sources import amendments, bcb, capag, focus

NAMES = ("capag", "caged", "amendments", "bcb", "focus", "rtn", "ibge_econ")


@pytest.fixture(scope="module")
def raw():
    if not all((INTERIM / f"{n}.json").exists() for n in NAMES):
        pytest.skip("sources are not processed")
    return {n: json.loads((INTERIM / f"{n}.json").read_text())["data"] for n in NAMES}


@pytest.fixture(scope="module")
def web():
    names = ("world", "munis", "nation", "states", "cities", "outlook")
    if not all((WEB_DATA / f"{n}.json").exists() for n in names):
        pytest.skip("web/data is not built")
    d = {n: json.loads((WEB_DATA / f"{n}.json").read_text()) for n in names}
    d["at"] = {c["geoid"]: i for i, c in enumerate(d["world"]["counties"])}
    d["state"] = {s["abbr"]: s for s in d["states"]}
    d["city"] = {c["id"]: c for c in d["cities"]}
    return d


# --- reading the files

def test_no_grade_is_unknown_never_a_bad_grade():
    assert capag.grade("n.d.") is None and capag.grade("n.e.") is None and capag.grade("A+") == "A+" and capag.grade("D") == "D"


def test_cents_and_signs():
    assert amendments.cents("1.234,56") == 123456
    points, last = bcb.monthly([{"data": "31/10/2026", "valor": "0.40"}, {"data": "30/11/2026", "valor": "0.50"}, {"data": "31/12/2026", "valor": "0.60"}], date(2026, 12, 24), -1)
    assert points == [["2026-10", -0.4], ["2026-11", -0.5]] and last == "2026-11-30"  # nothing after the date the file was taken; a deficit is negative


# --- the published figures

def test_municipal_grades(raw, web):
    withheld = [published for published, _ in capag.WITHHELD.values()]
    want = {g: capag.PUBLISHED[g] - withheld.count(g) for g in capag.GRADES}
    assert want == {"C": 2274, "A": 1088, "B": 959, "A+": 418, "B+": 200, "D": 18}
    got = web["nation"]["nation"]["credit"]["town_halls"]["grades"]
    assert dict(zip(capag.GRADES, got)) == want
    assert sum(r["grade"] is not None for r in raw["capag"]["muni"].values()) == sum(want.values())


def test_figures_on_wrong_revenue_are_left_out(raw, web):
    muni, cols, at = raw["capag"]["muni"], web["munis"]["cols"], web["at"]
    assert len(capag.SHORT) == 29 and all(muni[c][k] is None for c in capag.SHORT for k in ("debt", "cash", "debt_brl", "revenue_brl"))
    assert all(cols[k][at[c]] is None for c in capag.SHORT for k in ("town_debt", "town_revenue", "cash_share"))
    assert {c for c, r in muni.items() if r["why"] == "withheld"} == set(capag.WITHHELD) and all(cols["credit_grade"][at[c]] is None for c in capag.WITHHELD)
    assert muni["2414407"]["grade"] == "B" and muni["2414407"]["spend"]  # Touros: the right revenue gives the same grade


def test_a_new_file_makes_the_withheld_grades_be_reviewed():
    rows = {c: {"grade": None, "why": None} for c in capag.SHORT} | {c: {"grade": "A+", "why": None} for c in capag.WITHHELD}
    with pytest.raises(ValueError, match="review WITHHELD"):
        capag.corrected(rows)


def test_state_grades(web):
    for uf, debt, grade in (("RJ", 2.2509, "D"), ("MG", 1.8370, "D"), ("SP", 1.4403, "B"), ("MT", 0.1190, "A+")):
        c = web["state"][uf]["credit"]
        assert (c["debt"], c["grade"]) == (pytest.approx(debt, abs=5e-5), grade), uf


def test_jobs_equal_the_published_stock(raw, web):
    """The twelve monthly balances against the change in the stock the Banco Central republishes; 2,932 jobs have no municipality."""
    stock = dict(raw["bcb"]["series"]["formal_jobs"]["points"])
    n = web["nation"]["nation"]["jobs_balance"]
    assert stock["2026-10"] == 48_374_598 and n["net"] == stock["2026-10"] - stock["2025-10"] == 707_587
    assert n["unplaced"] == 2932 and sum(s["jobs_balance"]["net"] for s in web["states"]) + 2932 == n["net"]
    assert min(web["states"], key=lambda s: s["jobs_balance"]["net"])["abbr"] == "RS" and web["state"]["RS"]["jobs_balance"]["net"] == -247


def test_amendments(raw, web):
    n, col = web["nation"]["nation"]["amendments"], web["munis"]["cols"]["amendments"]
    assert n["year"] == 2025 and n["town_halls"] / 1e9 == pytest.approx(32.55, abs=0.005)
    assert sum(x or 0 for x in col) == pytest.approx(n["town_halls"], abs=3000)  # the 309,366 of 5101837 are only in munis.extra, as with its transfers
    assert [web["world"]["counties"][i]["geoid"] for i, x in enumerate(col) if x is None] == ["2605459", "5300108"]  # neither has a town hall
    assert web["state"]["DF"]["amendments"]["town_halls"] is None and web["state"]["DF"]["amendments"]["state"] == 199_487_326


def test_indicators_and_forecasts(web):
    by = {r["key"]: r for r in web["outlook"]["indicators"]}
    assert {k: by[k]["value"] for k in ("policy_rate", "inflation", "unemployment", "gross_debt")} == {"policy_rate": 13.75, "inflation": 4.82, "unemployment": 5.1, "gross_debt": 83.28}
    assert web["outlook"]["forecast_date"] == "2026-12-18"
    assert [round(by[k]["forecast"][0], 2) for k in ("inflation", "policy_rate", "gdp")] == [5.38, 12.75, 0.6]
    assert by["primary_balance"]["value"] < 0 and by["nominal_balance"]["value"] < 0 and by["primary_balance"]["forecast"][0] < 0  # one sign for both sources


def test_federal_budget(web):
    b = web["outlook"]["budget"]
    at = {k: v[-1] / 1000 for k, v in b["millions"].items()}
    assert b["year"] == b["years"][-1] == 2025
    assert (at["revenue"], at["spending"], at["discretionary"]) == (pytest.approx(2902.3, abs=0.05), pytest.approx(2394.2, abs=0.05), pytest.approx(204.9, abs=0.05))


# --- places

def test_a_city_shows_its_core_grade_and_the_debt_of_all(raw, web):
    sp, muni = web["city"]["3550308"], raw["capag"]["muni"]
    assert len(sp["counties"]) == 37 and sp["credit"]["grade"] == muni["3550308"]["grade"] == "B"
    known = [muni[c] for c in sp["counties"] if muni[c]["revenue_brl"]]
    assert sp["credit"]["town_halls"]["covers"] == [len(known), 37]
    assert sp["credit"]["town_halls"]["debt"] == pytest.approx(sum(r["debt_brl"] for r in known), abs=40)


def test_brasilia_has_the_federal_districts_grade(web):
    df = web["state"]["DF"]["credit"]["grade"]
    assert df == "C" and web["city"]["5300108"]["credit"]["grade"] == df
    assert capag.GRADES[web["munis"]["cols"]["credit_grade"][web["at"]["5300108"]]] == df
    assert web["city"]["5300108"]["amendments"]["town_halls"] is None  # it has no town hall: its neighbours' money is not shown as its own


def test_periods_are_written_in_words():
    assert outlook.period("moving quarter", "2026-10-31") == ("trimestre de agosto a outubro de 2026", "August to October 2026")
    assert outlook.period("moving quarter", "2026-01-31")[0] == "trimestre de novembro a janeiro de 2026"
    assert outlook.period("4 quarters", "2026-03") == ("quatro trimestres até o 3º de 2026", "four quarters up to Q3 2026")


def test_forecasts_need_every_year():
    rows = [{"Indicador": "x"}]
    with pytest.raises(Exception):
        focus.medians(rows)
