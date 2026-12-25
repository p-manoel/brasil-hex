"""Climate normals: the built files against WorldClim's interim and against known places (skipped until built)."""

import json

import pytest

from pipeline.core.paths import INTERIM, WEB_DATA

KEYS = ("temp", "warm", "cold", "rain")


@pytest.fixture(scope="module")
def web():
    paths = {n: WEB_DATA / f"{n}.json" for n in ("world", "munis", "nation", "states", "cities")}
    if not all(p.exists() for p in paths.values()):
        pytest.skip("web/data is not built")
    return {n: json.loads(p.read_text()) for n, p in paths.items()}


@pytest.fixture(scope="module")
def interim():
    path = INTERIM / "worldclim.json"
    if not path.exists():
        pytest.skip("worldclim is not processed")
    doc = json.loads(path.read_text())
    return doc.get("data", doc)


def test_land_hexes_have_a_climate_and_the_sea_has_none(web):
    w = web["world"]
    for key in ("temp", "rain"):
        assert all((v is not None) == (o >= 0) for v, o in zip(w["climate"][key], w["owner"]))


def test_known_places(web):
    """INMET 1961-1990 and 1991-2020 normals agree within these margins: a wrong layer, unit or row would not."""
    at = {c["geoid"]: i for i, c in enumerate(web["world"]["counties"])}
    cols = web["munis"]["cols"]
    for code, temp, rain in (("1302603", 27, 2300), ("5300108", 21, 1500), ("4106902", 17.3, 1550), ("2211001", 27.5, 1350), ("4314902", 19.8, 1400)):
        assert cols["temp"][at[code]] == pytest.approx(temp, abs=1) and cols["rain"][at[code]] == pytest.approx(rain, rel=0.15), code
    assert cols["rain"][at["2503100"]] < 450  # Cabaceiras (PB), among the driest towns of the country
    assert all(a < b < c for a, b, c in zip(cols["cold"], cols["temp"], cols["warm"]))


def test_a_city_is_its_seat_and_a_state_its_land(web, interim):
    at = {c["geoid"]: i for i, c in enumerate(web["world"]["counties"])}
    for c in web["cities"]:
        assert {k: c["climate"][k] for k in KEYS} == {k: web["munis"]["cols"][k][at[c["id"]]] for k in KEYS}, c["name"]
    owner = web["world"]["owner"]
    for i, s in enumerate(web["states"]):
        v = [x for x, o in zip(interim["cells"]["rain"], owner) if o == i]
        assert s["climate"]["rain"] == pytest.approx(sum(v) / len(v), abs=0.51), s["abbr"]
    v = [x for x, o in zip(interim["cells"]["temp"], owner) if o >= 0]
    assert web["nation"]["nation"]["climate"]["temp"] == pytest.approx(sum(v) / len(v), abs=0.051)
