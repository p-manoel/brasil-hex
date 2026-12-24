"""Districts: the CNAE map covers every division once, the thresholds hold, and known cities get sensible districts."""

import json
from collections import Counter
from pathlib import Path

import numpy as np
import pytest

from pipeline.build import districts as D

WEB = Path(__file__).parent.parent / "web" / "data"
built = pytest.mark.skipif(not (WEB / "districts.json").exists(), reason="web/data not built")
INTERIM = WEB.parent.parent / "data" / "interim"
needs_sources = pytest.mark.skipif(not all((INTERIM / f"{n}.json").exists() for n in ("sidra", "sidra_br")), reason="sources not downloaded")
CODES = "campus industry commerce business logistics harbor airfield culture leisure sanctuary garrison civic health agro mine utilities homes".split()


@pytest.fixture(scope="module")
def doc():
    return json.loads((WEB / "districts.json").read_text())


@pytest.fixture(scope="module")
def city(doc):
    names = {c["name"]: c["id"] for c in json.loads((WEB / "cities.json").read_text())}
    return lambda name: doc["cities"][names[name]]


def test_every_division_is_mapped_once():
    codes = [c for d in D.CATALOG for c in d["naics"]]
    assert D.IDS == CODES and len(codes) == len(set(codes)) == len(D.CNAE) == 87 + 5
    # Outsourced labour is recorded at the contractor's address, so it earns no city a district.
    assert {"77", "78", "80", "81"} <= set(D.BY_ID["homes"]["naics"]) and D.BY_ID["business"]["naics"] == "64 65 66 68 69 70 71 73 74 75 82".split()
    assert {x for xs in D.CUT.values() for x in xs} <= set(codes)


@built
def test_national_shares_add_up_to_one(doc):
    assert sum(doc["national"]["shares"].values()) == pytest.approx(1, abs=1e-3)
    assert doc["national"]["emp"] == 54211264


@built
def test_thresholds_and_order(doc):
    rule = doc["rule"]
    for r in doc["cities"].values():
        ds = r["districts"]
        assert len(ds) <= 4 and "homes" not in [d["id"] for d in ds]
        ranked = [d for d in ds if d["basis"] == "workplace"]
        assert [d["strength"] for d in ranked] == sorted((d["strength"] for d in ranked), reverse=True)
        assert ds[: len(ranked)] == ranked  # the garrison counts residents, so it comes last
        for d in ranked:
            if d["via"] == "broad":
                floor = rule["min_lq_local"] if d["id"] in rule["local"] else rule["min_lq"]
                assert d["lq"] >= floor - 0.005 and d["emp"] >= 500 and d["share"] >= 0.0099
            else:
                assert d["id"] not in rule["local"] and d["lq"] >= 2.995 and d["emp"] >= 300 and d["share"] >= 0.0049
            assert (d["lower_bound"] or d["approx"]) == (d["suppressed"] > 0) and not (d["lower_bound"] and d["approx"])


def test_a_withheld_class_makes_the_rest_approximate():
    """52 without a withheld 52.3 may be too high (approx); a withheld 52 is a lower bound; both together are approx."""
    nan = float("nan")
    j = object.__new__(D.Jobs)
    j.v = {"52": np.array([100.0, nan, 100.0]), "52.3": np.array([nan, 7.0, 30.0]), "52.4": np.array([10.0, 0.0, 0.0])}
    assert j.city("52", [2]) == (70.0, set(), set())
    assert j.city("52", [0, 2]) == (160.0, set(), {0})
    assert D.flags(*j.city("52", [1, 2])[1:]) == {"suppressed": 1, "lower_bound": True, "approx": False}
    assert D.flags(*j.city("52", [0, 1, 2])[1:]) == {"suppressed": 2, "lower_bound": False, "approx": True}


@built
def test_approximate_districts(doc, city):
    logistics = next(d for d in city("Campinas")["districts"] if d["id"] == "logistics")
    assert logistics["approx"] and not logistics["lower_bound"]
    flagged = [d for r in doc["cities"].values() for d in r["districts"] if d["approx"]]
    assert 65 <= len(flagged) <= 80 and {d["id"] for d in flagged} <= {"logistics", "civic"}  # the districts with a class cut out
    assert "aproximado" in doc["rule"]["text"] and "approximate" in doc["rule"]["text_en"]


@built
@needs_sources
def test_garrison_caveat_matches_the_source():
    tables = json.loads((WEB.parent.parent / "data" / "interim" / "sidra.json").read_text())["data"]["tables"]
    br = json.loads((WEB.parent.parent / "data" / "interim" / "sidra_br.json").read_text())["data"]["jobs"]
    key = D.CODES["84.22"]
    rows = next(t["muni"] for n, t in tables.items() if n.startswith("cempre_div_") and f"708|{key}" in t["muni"]["5300108"])
    share = {c: round(100 * rows[c][f"708|{key}"] / br[key]) for c in ("5300108", "3304557")}
    assert share == {"5300108": 63, "3304557": 36} and all("63%" in t and "36%" in t for t in D.CAVEATS["garrison"])


@built
def test_known_cities(city):
    ids = lambda n: [d["id"] for d in city(n)["districts"]]  # noqa: E731
    assert ids("São Paulo") == ["business", "campus"]
    assert ids("Manaus") == ["industry", "harbor", "garrison"]
    assert ids("Campinas")[0] == "campus" and "airfield" in ids("Campinas")
    assert ids("São Carlos") == ["industry", "campus", "agro"]
    assert ids("Parauapebas")[0] == "mine" and city("Parauapebas")["districts"][0]["lq"] == pytest.approx(21, abs=1)
    assert ids("Ouro Preto")[0] == "mine" and ids("Santos")[0] == "harbor" and ids("Foz do Iguaçu")[0] == "leisure"
    assert ids("Sorriso")[0] == "agro" and "business" not in ids("Sorriso") and "sanctuary" in ids("Guaratinguetá") and "mine" in ids("Macaé")
    assert ids("Belo Horizonte") == ids("Cuiabá") == [] and city("Cuiabá")["badge"] is None


@built
def test_close_to_the_domain_report(doc):
    """Report 4.4 used all occupied people (v707); this uses salaried jobs (v708), so counts move a little."""
    n = Counter(len(r["districts"]) for r in doc["cities"].values())
    for k, want in {0: 12, 1: 156, 2: 184, 3: 95, 4: 20}.items():
        assert abs(n[k] - want) <= 10
    by = Counter(d["id"] for r in doc["cities"].values() for d in r["districts"])
    assert by["industry"] == by.most_common(1)[0][1] and by["garrison"] == 52


@built
def test_check_and_bilingual(doc):
    assert not [m for lv, m in D.check(WEB) if lv == "FAIL"]
    for d in doc["catalog"]:
        assert d["name"] and d["name_en"] and d["description"] and d["description_en"] and d["icon"] == f"d-{d['id']}"
    for r in doc["cities"].values():
        assert not r["badge"] or (r["badge"]["label_en"] and r["badge"]["text_en"])


@built
@needs_sources
def test_culture_note_matches_the_source():
    j = json.loads((WEB.parent.parent / "data" / "interim" / "sidra_br.json").read_text())["data"]["jobs"]
    art, sport = j[D.CODES["90"]] + j[D.CODES["91"]], j[D.CODES["92"]] + j[D.CODES["93"]]
    assert sport / (art + sport) == pytest.approx(0.9, abs=0.01)
