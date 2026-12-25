"""Federal taxes (Receita Federal, 2025): the published totals and the built files."""

import json

import pytest

from pipeline.core.paths import INTERIM, WEB_DATA

PARTS = {"prev", "ir", "cofins_pis", "csll", "ipi", "import", "iof", "other"}


@pytest.fixture(scope="module")
def data():
    path = INTERIM / "receita.json"
    if not path.exists():
        pytest.skip("receita is not processed")
    return json.loads(path.read_text())["data"]


@pytest.fixture(scope="module")
def web(data):
    names = ("world", "munis", "nation", "states", "cities")
    if not all((WEB_DATA / f"{n}.json").exists() for n in names):
        pytest.skip("web/data is not built")
    world, munis, nation, states, cities = (json.loads((WEB_DATA / f"{n}.json").read_text()) for n in names)
    return {"at": {c["geoid"]: i for i, c in enumerate(world["counties"])}, "munis": munis, "nation": nation["nation"], "states": states, "cities": cities}


def test_every_municipality_has_a_row(data):
    assert len(data["muni"]) == 5571 and all(0 <= r["prev"] <= r["total"] for r in data["muni"].values())


def test_total_against_the_official_report(data):
    """December 2025 report: R$ 2,886,875 million in all, of which 123,612 collected by other agencies, which the municipal file leaves out."""
    total = sum(r["total"] for r in data["muni"].values()) + data["abroad"]["total"]
    assert total / 1e6 == pytest.approx(2_886_875 - 123_612, rel=0.002)


def test_most_is_recorded_at_two_addresses(data):
    total = sum(r["total"] for r in data["muni"].values())
    share = {g: data["muni"][g]["total"] / total for g in ("5300108", "3550308", "3534401")}
    assert share["5300108"] == pytest.approx(0.219, abs=0.002) and share["3550308"] == pytest.approx(0.202, abs=0.002) and share["3534401"] == pytest.approx(0.020, abs=0.002)


def test_places_add_up_municipalities(web, data):
    cols, at, extra = web["munis"]["cols"], web["at"], web["munis"]["extra"][0]
    assert all(cols["federal_tax"][i] == data["muni"][g]["total"] for g, i in at.items())
    total = sum(cols["federal_tax"])
    assert web["nation"]["taxes"]["federal"]["total"] == total == sum(s["taxes"]["federal"]["total"] for s in web["states"])
    assert total + extra["values"]["federal_tax"] == sum(r["total"] for r in data["muni"].values())
    for c in web["cities"]:
        assert c["taxes"]["federal"] == {"total": sum(cols["federal_tax"][at[g]] for g in c["counties"]), "parts": None}, c["name"]


def test_the_parts_of_a_state_make_its_total(web, data):
    for o in (web["nation"], *web["states"]):
        f = o["taxes"]["federal"]
        assert set(f["parts"]) == PARTS and sum(f["parts"].values()) == f["total"] and min(f["parts"].values()) >= 0
    assert web["nation"]["taxes"]["federal"]["parts"]["ir"] == sum(s["ir"] for s in data["state"].values())
