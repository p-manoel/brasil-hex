"""cities.json: which cities exist, where their banners stand, and that each is the sum of its municipalities."""

import json
from pathlib import Path

import pytest

from pipeline.build.cities import shared_ranks

WEB = Path(__file__).parent.parent / "web" / "data"
pytestmark = pytest.mark.skipif(not (WEB / "cities.json").exists(), reason="web/data not built")


@pytest.fixture(scope="module")
def d():
    return {n: json.loads((WEB / f"{n}.json").read_text()) for n in ("cities", "world", "munis", "nation")}


def test_selection(d):
    cities = d["cities"]
    assert len(cities) == 467 and [c["population"] for c in cities] == sorted((c["population"] for c in cities), reverse=True)
    assert all(c["tier"] in ("1A", "1B", "1C", "2A", "2B", "2C", "3A", "3B") or c["population"] >= 100_000 for c in cities)
    assert [c["name"] for c in cities[:3]] == ["São Paulo", "Rio de Janeiro", "Belo Horizonte"]
    assert [c["name"] for c in cities if c["capital"]] == ["Brasília"] and sum(c["state_capital"] for c in cities) == 27
    assert sum(c["population"] for c in cities) / d["nation"]["nation"]["population"] == pytest.approx(0.703, abs=0.001)


def test_full_name_says_what_the_city_is_made_of(d):
    uf = {s["fips"]: s["abbr"] for s in d["world"]["states"]}
    name = {c["geoid"]: f"{c['name']}/{uf[c['geoid'][:2]]}" for c in d["world"]["counties"]}
    pop = {c["geoid"]: p for c, p in zip(d["world"]["counties"], d["munis"]["cols"]["population"])}
    for c in d["cities"]:
        others = sorted((g for g in c["counties"] if g != c["id"]), key=lambda g: (-pop[g], g))
        assert c["full"] == ", ".join(name[g] for g in [c["id"], *others][:3])
    full = {c["name"]: c["full"] for c in d["cities"]}
    assert full["Teresina"] == "Teresina/PI, Timon/MA" and full["Petrolina"] == "Petrolina/PE, Juazeiro/BA"
    assert sum(len(c["counties"]) > 1 for c in d["cities"]) == 165


def test_banners_and_footprints(d):
    owner, cells = d["world"]["owner"], [c["cell"] for c in d["cities"]]
    assert len(set(cells)) == len(cells) and all(owner[c] >= 0 for c in cells)
    seen = {}
    for c in d["cities"]:
        assert c["cell"] in c["footprint"] and all(owner[x] >= 0 for x in c["footprint"])
        for x in c["footprint"]:
            seen.setdefault(x, []).append(c["name"])
    assert sum(len(v) > 1 for v in seen.values()) <= 0.02 * len(seen)  # only a banner's own hex can sit in another city's area


def test_city_is_the_sum_of_its_members(d):
    index = {c["geoid"]: i for i, c in enumerate(d["world"]["counties"])}
    m = d["munis"]["cols"]
    members = [g for c in d["cities"] for g in c["counties"]]
    assert len(members) == len(set(members)) == sum(x is not None for x in m["cbsa"])
    for c in d["cities"]:
        idx = [index[g] for g in c["counties"]]
        assert all(m["cbsa"][i] == c["id"] for i in idx)
        assert c["population"] == sum(m["population"][i] for i in idx) and c["gdp"] == sum(m["gdp"][i] for i in idx)
        assert c["yields"]["faith"] == sum(m["y_faith"][i] for i in idx)
        assert c["informality"] == pytest.approx(sum(m["uninsured_workers"][i] for i in idx) / sum(m["workers"][i] for i in idx), abs=1e-4)


def test_shared_ranks():
    assert shared_ranks([5, 9, 5, None, 0, 1]) == [2, 1, 2, None, None, 4]
    assert shared_ranks([0.1, 0.0, -0.2], zero_ranks=True) == [1, 2, 3]


def test_ranks_peers_and_words(d):
    ids = {c["id"] for c in d["cities"]}
    value = {"population": lambda c: c["population"], "growth": lambda c: c["growth"], **{k: lambda c, k=k: c["yields"][k] for k in d["cities"][0]["yields"]}}
    for key, get in value.items():
        values = [get(c) for c in d["cities"]]
        for c, v in zip(d["cities"], values):  # equal values share a rank; none of something is no rank
            assert c["ranks"][key] == (None if v == 0 and key != "growth" else 1 + sum(o > v for o in values)), (c["name"], key)
    assert sum(c["ranks"]["science"] is None for c in d["cities"]) == 225
    assert all(len(c["peers"]) == 5 and c["id"] not in c["peers"] and set(c["peers"]) <= ids for c in d["cities"])
    text = "".join((WEB / f"{n}.json").read_text() for n in ("cities", "nation", "states", "lenses", "citizens", "districts", "munis", "munis_more"))
    for word in ("Civilization", "Civilopedia", "Eureka", "Theater Square", "Holy Site", "Encampment", "Government Plaza", "Commercial Hub", "NaN"):
        assert word not in text
