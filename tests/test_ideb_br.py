"""Ideb school scores: parsing rules, and checks on the built files against INEP's published figures (skipped until built)."""

import json

import pytest

from pipeline.core.paths import WEB_DATA
from pipeline.sources import ideb

HEAD = ("SG_UF", "CO_MUNICIPIO", "NO_MUNICIPIO", "REDE", "VL_OBSERVADO_2023", "VL_OBSERVADO_2025")


def test_municipal_rows_keep_the_public_network_and_unknown_is_not_zero():
    rows = [("Ministério da Educação",), HEAD, ("SP", 3550308, "São Paulo", "Estadual", 6, 6.5), ("SP", 3550308, "São Paulo", "Pública", 6, 6.2),
            ("SP", "3500105", "Adamantina", "Pública", 6, "-"), ("Fonte: MEC/Inep.", None, None, None, None, None)]
    assert ideb.by_municipality(rows) == {"3550308": 6.2, "3500105": None}
    with pytest.raises(ValueError):
        ideb.by_municipality([*rows, rows[3]])  # the same municipality twice
    with pytest.raises(ValueError):
        ideb.score(62)
    with pytest.raises(ValueError):
        ideb.score("")  # a blank cell is not INEP's "-"


def test_state_rows_ignore_footnote_marks_and_fall_back_to_state_schools():
    head = ("UF", "REDE", "VL_OBSERVADO_2025")
    codes = {"Acre": "12", "Bahia": "29"}
    rows = [head, ("Norte", "Pública", 9), ("Acre", "Total (4)", 7), ("Acre", "Pública (4)", 6.2), ("Acre", "Estadual", 6), ("Bahia", "Estadual", 3.8), ("Notas", None, None)]
    assert ideb.by_place(rows, codes) == {"12": 6.2, "29": 3.8}
    with pytest.raises(ValueError):
        ideb.by_place(rows[:-2], codes)  # Bahia is missing


@pytest.fixture(scope="module")
def web():
    names = ("world", "munis", "nation", "states", "cities")
    if not all((WEB_DATA / f"{n}.json").exists() for n in names):
        pytest.skip("web/data is not built")
    return {n: json.loads((WEB_DATA / f"{n}.json").read_text()) for n in names}


STAGES = ("early", "late", "high")


def test_published_scores(web):
    """Read by hand from INEP's 2025 files."""
    def at(o):
        return [o["ideb"][k] for k in STAGES]

    by = {s["abbr"]: at(s) for s in web["states"]}
    assert at(web["nation"]["nation"]) == [6.1, 5.0, 4.3]
    assert (by["PR"], by["CE"], by["DF"]) == ([6.9, 5.8, 5.1], [6.8, 5.6, 4.5], [6.0, 4.7, 3.6])
    codes = [c["geoid"] for c in web["world"]["counties"]]
    cols = web["munis"]["cols"]
    assert [cols[f"ideb_{k}"][codes.index("1100015")] for k in STAGES] == [5.7, 5.0, 4.5]  # Alta Floresta D'Oeste
    assert cols["ideb_early"][codes.index("3550308")] == 6.2  # São Paulo
    assert [sum(v is None for v in cols[f"ideb_{k}"]) for k in STAGES] == [93, 80, 143]
    assert all(v is None or 0 < v <= 10 for k in STAGES for v in cols[f"ideb_{k}"])


def test_a_city_is_the_weighted_mean_of_its_municipalities(web):
    codes = {c["geoid"]: i for i, c in enumerate(web["world"]["counties"])}
    cols = web["munis"]["cols"]
    cities = web["cities"] if isinstance(web["cities"], list) else web["cities"]["cities"]
    assert sum(len(c["counties"]) > 1 for c in cities) > 100
    for c in cities:
        for k in STAGES:
            got = [(cols[f"ideb_{k}"][codes[g]], cols["population"][codes[g]]) for g in c["counties"]]
            got = [(v, p) for v, p in got if v is not None]
            want = sum(v * p for v, p in got) / sum(p for _, p in got) if got else None
            assert c["ideb"][k] == (None if want is None else pytest.approx(want, abs=0.0501)), (c["name"], k)
