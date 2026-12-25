"""Health, road deaths, federal funds, children who can read and clearing: the built files against their sources (skipped until built)."""

import json

import pytest

from pipeline.core.paths import INTERIM, WEB_DATA

SUMS = {  # column -> (interim, key of its total)
    "transport_deaths": ("sim", "transport"), "births": ("infant", "births"), "infant_deaths": ("infant", "deaths"), "doctors": ("doctors", None),
    "dengue_2024": ("dengue", "2024"), "dengue_2025": ("dengue", "2025"), "fpm": ("transfers", "fpm"), "fundeb": ("transfers", "fundeb"),
}


def shape(o: dict) -> dict:
    return {"transport_deaths": o["safety"]["transport_deaths"], **{k: o["health"][k] for k in ("births", "infant_deaths", "doctors")},
            **{f"dengue_{y}": n for y, n in o["health"]["dengue"].items()}, "fpm": o["transfers"]["fpm"], "fundeb": o["transfers"]["fundeb"]}


@pytest.fixture(scope="module")
def web():
    paths = [WEB_DATA / f"{n}.json" for n in ("world", "munis", "nation", "states", "cities")]
    if not all(p.exists() for p in paths):
        pytest.skip("web/data is not built")
    world, munis, nation, states, cities = (json.loads(p.read_text()) for p in paths)
    return {"at": {c["geoid"]: i for i, c in enumerate(world["counties"])}, "munis": munis, "nation": nation["nation"], "states": states, "cities": cities}


@pytest.mark.parametrize("key", SUMS)
def test_brazil_and_the_states_add_up_municipalities(web, key):
    total = sum(x or 0 for x in web["munis"]["cols"][key])
    assert shape(web["nation"])[key] == total == sum(shape(s)[key] or 0 for s in web["states"])


@pytest.mark.parametrize("key", SUMS)
def test_nothing_is_lost_from_the_source(web, key):
    name, field = SUMS[key]
    path = INTERIM / f"{name}.json"
    if not path.exists():
        pytest.skip(f"{name} is not processed")
    doc = json.loads(path.read_text())
    doc = doc.get("data", doc)
    total = doc["total"][field] if field else doc["total"]
    apart = (web["munis"]["extra"][0]["values"][key] or 0) + (doc.get("unplaced") or {}).get(field, 0)
    assert sum(x or 0 for x in web["munis"]["cols"][key]) + apart == total


def test_a_joined_city_equals_its_members(web):
    cols, at = web["munis"]["cols"], web["at"]
    teresina = next(c for c in web["cities"] if c["id"] == "2211001")
    assert teresina["counties"] == ["2112209", "2211001"]
    for key, value in shape(teresina).items():
        assert value == sum(cols[key][at[g]] for g in teresina["counties"]), key
    assert teresina["clearing"]["km2"] == pytest.approx(sum(cols["cleared"][at[g]] for g in teresina["counties"]), abs=0.1)


def test_unknown_is_not_zero(web):
    cols, i, noronha = web["munis"]["cols"], web["at"]["5300108"], web["at"]["2605459"]
    assert cols["fundeb"][i] is None and cols["child_literacy"][i] is None and cols["fpm"][noronha] is None
    assert cols["doctors"].count(None) == 82 and 0 not in cols["doctors"]
    brasilia = next(c for c in web["cities"] if c["id"] == "5300108")
    assert brasilia["transfers"]["fundeb"] is None and brasilia["transfers"]["fpm"] > 0  # not the neighbours' Fundeb alone
    assert brasilia["child_literacy"]["value"] is None


def test_published_figures(web):
    n = web["nation"]
    assert n["child_literacy"] == {"year": 2025, "value": 66, "goal_2030": 80}  # INEP's leaflet
    assert n["transfers"]["fpm"] + 12_805_598 == pytest.approx(198_040.4e6, abs=0.1e6)  # Treasury bulletin; Boa Esperança do Norte apart
    assert n["clearing"]["km2"] == pytest.approx(116_825, abs=3)
    assert 1000 * n["health"]["infant_deaths"] / n["health"]["births"] == pytest.approx(12.45, abs=0.01)
