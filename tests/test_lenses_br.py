"""Lens definitions and the hex-value formulas (docs/DATA_CONTRACTS.md, "lenses.json"). Needs a built web/data for the last tests."""

import itertools
import json
import math
from pathlib import Path

import pytest

from pipeline.build import lenses as L

FIXTURE = json.loads((Path(__file__).parent / "fixtures" / "lens_cases.json").read_text())
WEB = Path(__file__).parent.parent / "web" / "data"
IDS = ["density", "growth", "age", "race", "quilombola", "foreigners", "tier", "income", "gdp_pc", "gap", "informality", "unemployment", "bolsa_familia", "bolsa_jobs", "bpc", "pe_de_meia", "mcmv", "mcmv_pending", "transfers", "icms", "federal_money", "fiscal_return", "exports", "rural_credit", "poverty", "own_taxes",
       "federal_taxes", "town_payroll", "town_staff", "credit", "jobs_balance", "amendments", "degree", "literacy", "ideb", "child_literacy", "dropout", "full_time", "schools_offline", "internet", "mobile_5g", "sewage",
       "sewage_treated", "water_loss", "favela", "commute", "beds", "infant_mortality", "doctors", "dengue", "violent_deaths", "undetermined_deaths", "transport_deaths", "crashes", "women_violence", "outages", "prison_crowding", "judge_pay",
       "president", "turnout", "governor", "deputies", "gov_votes", "approval", "religion", "biome", "temperature", "rain", "future_heat", "future_rain", "defence", "natural", "farmland", "loss", "clearing",
       "fires", "floods", "royalties", "garimpo"]
S = L.SHARE
WORLD = {"owner": [0, 0, 0, -1, -2], "county": [0, 1, 2, -1, -1], "biome": [1, 2, 3, 0, 0], "cover": [1, 1, 0, 0, 0],
         "pct": {"forest": [60, 10, 0, 0, 0], "open": [5, 30, 0, 0, 0]}}
WEIGHTS = {"cells": [0, 1, 2], "start": [0, 2, 4, 5], "muni": [0, 1, 0, 1, 2], "people": [S, 13107, 0, 52428, S], "area": [S, 0, 0, S, S]}
MUNIS = {"cols": {"population": [100, 1000, None], "a": [10, 100, 5], "b": [20, None, 5], "zero": [0, 0, 0], "base": [80, 1000, 10],
                  "tier": [3, None, 4], "x": [1, 1, None], "y": [2, None, None]}}


def run(**calc):
    return L.hex_values({"calc": calc}, WORLD, WEIGHTS, MUNIS)


def near(got, want):
    assert len(got) == len(want)
    for g, w in zip(got, want):
        assert g is None if w is None else g == pytest.approx(w)


def test_every_kind_on_a_tiny_world():
    near(run(kind="ratio", num="a", den="population", k=1000), [100, 100, None, None, None])
    near(run(kind="ratio", num=["a", "b"], den="population"), [0.3, None, None, None, None])
    near(run(kind="ratio", num="a", den="zero"), [None] * 5)
    near(run(kind="mean", col="a", by="population"), [(100 * 10 + 200 * 100) / 300, 100, None, None, None])
    near(run(kind="density", col="population"), [300 / L.HEX_KM2, 800 / L.HEX_KM2, None, None, None])
    near(run(kind="change", col="population", base="base"), [300 / 280 - 1, 0, None, None, None])
    near(run(kind="largest", cols=["x", "y"]), [1, 0, None, None, None])
    near(run(kind="muni", col="tier"), [3, None, 4, None, None])
    empty = {**WEIGHTS, "people": [S, 13107, 0, 52428, 0]}  # nobody lives in the third hex
    near(L.hex_values({"calc": {"kind": "muni", "col": "tier", "peopled": True}}, WORLD, empty, MUNIS), [3, None, None, None, None])


def test_area_weights():
    near(run(kind="ratio", num="a", den="base", w="area"), [10 / 80, 100 / 1000, 0.5, None, None])
    near(run(kind="density", col="population", w="area"), [100 / L.HEX_KM2, 1000 / L.HEX_KM2, None, None, None])
    near(run(kind="mean", col="a", by="population", w="area"), [10, 100, None, None, None])


def test_no_land_cover_is_unknown_but_biome_stays():
    near(run(kind="cell", path=["pct.forest", "pct.open"], k=0.01), [0.65, 0.4, None, None, None])
    near(run(kind="cell", path="biome"), [1, 2, 3, None, None])


def test_unknown_column_or_kind_is_an_error():
    with pytest.raises(KeyError):
        run(kind="density", col="nope")
    with pytest.raises(ValueError):
        run(kind="magic")


@pytest.mark.parametrize("case", FIXTURE["cases"], ids=lambda c: c["id"])
def test_fixture(case):
    near(L.hex_values(case, FIXTURE["world"], FIXTURE["weights"], FIXTURE["munis"]), case["expected"])


def test_fixture_covers_noronha():
    i = FIXTURE["noronha"]
    by = {c["id"]: c["expected"][i] for c in FIXTURE["cases"]}
    assert by["natural"] is None and by["loss"] is None and by["biome"] > 0 and by["density"] > 0


def test_domains():
    assert L.percentile_domain(list(range(101)), False) == [2, 98]
    assert L.percentile_domain([None, 0, 1, 10], True) == [1, 10] or L.percentile_domain([None, 0, 1, 10], True)[0] == 1
    assert L.centred_domain([-0.2, 0.31], 0, False) == [-0.31, 0.31]
    lo, hi = L.centred_domain([0.5, 4], 1, True)
    assert lo * hi == pytest.approx(1)


def _luma(h):
    c = [int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def test_sequential_ramps_only_get_lighter():
    for ramp in (L.BLUE, L.GOLD, L.GREEN, L.PURPLE, L.RED, L.TEAL, L.AGE):
        lum = [_luma(c) for c in ramp]
        assert lum == sorted(lum) and lum[-1] > 0.6


CVD = {  # Machado et al. 2009, full severity, linear RGB
    "none": [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    "deutan": [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    "protan": [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
}


def _oklab(h, m):
    c = [int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    r, g, b = (min(1, max(0, sum(a * x for a, x in zip(row, c)))) for row in m)
    p = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    q = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return (0.2104542553 * p + 0.793617785 * q - 0.0040720468 * s, 1.9779984951 * p - 2.428592205 * q + 0.4505937099 * s,
            0.0259040371 * p + 0.7827717662 * q - 0.808675766 * s)


@pytest.mark.parametrize("rows", [L.RACES, L.RELIGIONS, L.TIERS, L.PARTY_CATS], ids=["race", "religion", "tier", "party"])
def test_categories_can_be_told_apart_without_full_colour_vision(rows):
    for m in CVD.values():
        for a, b in itertools.combinations([_oklab(r[-1], m) for r in rows], 2):
            assert math.dist(a, b) >= 0.10


@pytest.mark.skipif(not (WEB / "lenses.json").exists(), reason="web/data not built")
def test_built_file():
    doc = json.loads((WEB / "lenses.json").read_text())
    assert [lens["id"] for lens in doc["lenses"]] == IDS
    assert all("values" not in lens and lens["icon"] == f"l-{lens['id']}" for lens in doc["lenses"])
    by = {lens["id"]: lens for lens in doc["lenses"]}
    assert by["race"]["higher_is"] == by["religion"]["higher_is"] == "neutral"
    assert by["fires"]["calc"]["w"] == "area" and None not in [
        v for v, o in zip(L.hex_values(by["fires"], *L.load_web()), L.load_web()[0]["owner"]) if o >= 0]
    assert not [m for lv, m in L.check(WEB) if lv == "FAIL"]
