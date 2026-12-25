"""Clearing of native vegetation (PRODES): parsing rules, and checks on the interim against the figures INPE published."""

import copy
import json

import pytest

from pipeline.core.paths import INTERIM
from pipeline.sources import prodes

CODES = {("RN", "ASSU"): "2400208", ("RN", "NATAL"): "2408102", ("CE", "SOBRAL"): "2312908"}
NAMES = {"lois": [{"gid": 1, "name": "uf", "loinames": [{"gid": 10, "loiname": "Rio Grande do Norte"}, {"gid": 11, "loiname": "Ceará"}]},
                  {"gid": 2, "name": "mun", "loinames": [{"gid": 20, "loiname": "Açu_Rio Grande do Norte"},
                                                         {"gid": 21, "loiname": "Natal_Rio Grande do Norte"},
                                                         {"gid": 22, "loiname": "Sobral_Ceará"}]}]}


def period(year, *rows, first=None):
    return {"startDate": {"year": first or year - 1, "month": 8, "day": 1}, "endDate": {"year": year, "month": 7, "day": 31},
            "features": [{"loi": level, "loiname": gid, "areas": [{"type": 1, "area": a}]} for level, gid, a in rows]}


DOC = {"name": "TEST", "periods": [period(2022, (1, 10, 3.5), (1, 11, 1), (2, 20, 3.5), (2, 22, 1), (3, 99, 2)), period(2020, first=2018)]}


def broken(change):
    doc, names = copy.deepcopy(DOC), copy.deepcopy(NAMES)
    change(doc, names)
    return doc, names


def test_rows_become_codes_and_a_mapped_place_without_a_row_is_known():
    mapped, years = prodes.read_biome(DOC, NAMES, CODES)
    assert mapped == {"2400208", "2408102", "2312908"}  # Natal was mapped: no row means 0
    assert years == {2022: {"2400208": 3.5, "2312908": 1}}  # Açu is Assú; the two-year period is left out


@pytest.mark.parametrize("change", [
    lambda d, n: d["periods"][0]["features"][2]["areas"][0].update(area=9),  # does not add up to the states
    lambda d, n: d["periods"][0]["features"][2].update(loiname=77),  # a number without a name
    lambda d, n: d["periods"][0]["startDate"].update(month=1),  # another calendar
    lambda d, n: d["periods"].append(d["periods"][0]),  # the same year twice
    lambda d, n: n["lois"][1]["loinames"][0].update(loiname="Atlântida_Ceará"),  # unknown municipality
    lambda d, n: n["lois"][1]["loinames"][0].update(loiname="Natal_Rio Grande do Norte"),  # one municipality named twice
])
def test_a_surprise_in_the_files_stops_the_run(change):
    with pytest.raises(ValueError):
        prodes.read_biome(*broken(change), CODES)


@pytest.fixture(scope="module")
def data():
    path = INTERIM / "prodes.json"
    if not path.exists():
        pytest.skip("data/interim/prodes.json is not built")
    return json.loads(path.read_text())["data"]


def test_published_totals(data):
    """INPE's technical notes: Cerrado, Pantanal, Mata Atlântica and Amazon non-forest. The press gives 402, 305 and 2,289 km² for 2025."""
    b = data["biomes"]
    assert (b["cerrado"]["2024"], b["cerrado"]["2025"], b["cerrado"]["2026"]) == (8174.17, 7235.27, 5516.69)
    assert (b["pantanal"]["2024"], b["pantanal"]["2025"]) == (842.44, 291.21)
    assert (b["mata_atlantica"]["2023"], b["mata_atlantica"]["2024"], b["amazon_nf"]["2024"]) == (765.17, 475.18, 554.04)
    assert [round(b[k]["2025"]) for k in ("mata_atlantica", "pampa")] == [402, 305] and int(b["caatinga"]["2025"]) == 2289
    assert round(sum(v["2025"] for k, v in b.items() if k != "amazon_nf"), -2) == 15600  # "15.6 thousand km² in all biomes"
    assert set(b) == set(prodes.BIOMES) and [k for k in b if "2026" in b[k]] == ["amazon", "cerrado"]


def test_municipalities(data):
    muni, years = data["muni"], [str(y) for y in data["years"]]
    assert len(muni) == 5570 and "5101837" not in muni and list(muni) == sorted(muni)
    assert all(list(m) == years and min(m.values()) >= 0 for m in muni.values())
    for y in years:
        assert sum(m[y] for m in muni.values()) == pytest.approx(data["total"][y], abs=0.5)
        assert sum(b[y] for b in data["biomes"].values()) == pytest.approx(data["total"][y], abs=0.05)
    assert sum(data["total"].values()) == pytest.approx(116824.7, abs=0.1)
    # The note on the Pantanal lists 15 municipalities. Corumbá and Ladário lie wholly or almost wholly in it.
    assert (muni["5003207"]["2025"], muni["5005202"]["2025"]) == (166.01, 4.25)
