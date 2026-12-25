"""Police and health-service deaths: parsing rules, and checks on the built files (skipped until built)."""

import json

import pytest

from pipeline.core.paths import INTERIM, WEB_DATA
from pipeline.sources import _tabnet, sim, sinesp

HEAD = ("uf", "municipio", "evento", "data_referencia", "total_vitima", "total", "abrangencia")


def test_police_rows_are_added_up_by_place_and_state():
    muni, state = sinesp.tally([
        HEAD,
        ("SP", "SÃO PAULO", "Homicídio doloso", "2025-01-01", 3, None, "Estadual"),
        ("SP", "São Paulo", "Homicídio doloso", "2025-02-01", 2, None, "Estadual"),
        ("SP", "SÃO PAULO", "Suicídio", "2025-02-01", 9, None, "Estadual"),
        ("SP", "NÃO INFORMADO", "Roubo de carga", "2025-01-01", None, 7, "Estadual"),
        ("SP", "NÃO INFORMADO", "Roubo de carga", "2025-01-01", None, None, "Polícia Federal"),
        ("MS", "NÃO INFORMADO", "Roubo de carga", "2025-01-01", None, 4, "Estadual"),
        ("MS", "NÃO INFORMADO", "Roubo de carga", "2025-02-01", None, None, "Estadual"),
    ])
    assert muni == {("SP", "SAOPAULO", "homicide"): 5}
    assert state == {("SP", "cargo_robbery"): 7, ("MS", "cargo_robbery"): None}  # a blank month is unknown, not zero


def test_a_killing_without_a_figure_is_an_error():
    with pytest.raises(ValueError):
        sinesp.tally([HEAD, ("SP", "SANTOS", "Feminicídio", "2025-01-01", None, None, "Estadual")])


TABLE = '''<PRE>
"Munic&iacute;pio";"V01-V99";"X85-Y09 Agress&otilde;es";"Y10-Y34 Eventos";"Total"
"110001 ALTA FLORESTA";1;2;-;3
"0 MUNICIPIO IGNORADO - RO";-;1;4;5
"Total";1;3;4;8
</PRE>'''


def test_health_table():
    rows, unknown, total = _tabnet.parse(TABLE, sim.GROUPS)
    assert rows == {"110001": {"assault": 2, "undetermined": 0, "transport": 1}}
    assert unknown == {"assault": 1, "undetermined": 4, "transport": 0} and total == {"assault": 3, "undetermined": 4, "transport": 1}
    with pytest.raises(ValueError):
        _tabnet.parse(TABLE.replace('"Total";1;3', '"Total";1;4'), sim.GROUPS)


@pytest.fixture(scope="module")
def web():
    paths = [WEB_DATA / f"{n}.json" for n in ("world", "munis", "nation", "states", "cities")]
    if not all(p.exists() for p in paths):
        pytest.skip("web/data is not built")
    world, munis, nation, states, cities = (json.loads(p.read_text()) for p in paths)
    return {"codes": [c["geoid"] for c in world["counties"]], "cols": munis["cols"], "nation": nation["nation"], "states": states,
            "cities": cities if isinstance(cities, list) else cities["cities"]}


KEYS = ("violent_deaths", "attempted_killings", "undetermined_deaths")


def test_every_place_is_the_sum_of_its_municipalities(web):
    at = {c: i for i, c in enumerate(web["codes"])}
    for k in KEYS:
        col = web["cols"][k]
        assert len(col) == 5570 and None not in col
        assert web["nation"]["safety"][k] == sum(col)
        for n, s in enumerate(web["states"]):
            assert s["safety"][k] == sum(v for v, m in zip(col, web["cols"]["state"]) if m == n), (s["abbr"], k)
        for c in web["cities"]:
            assert c["safety"][k] == sum(col[at[g]] for g in c["counties"]), (c["name"], k)


def test_known_totals(web):
    assert [web["nation"]["safety"][k] for k in KEYS] == [113427, 116889, 49496]
    sp = web["codes"].index("3550308")
    assert [web["cols"][k][sp] for k in KEYS] == [1392 + 152 + 135 + 86, 2081 + 404, 7439]


def test_state_only_crimes(web):
    by = {s["abbr"]: s for s in web["states"]}
    assert by["MS"]["crime"]["cargo_robbery"] is None  # left blank for two months
    assert web["nation"]["crime"]["vehicle_robbery"]["n"] == sum(s["crime"]["vehicle_robbery"]["n"] for s in web["states"]) == 104543
    assert web["nation"]["crime"]["rape"]["n"] == 83599
    people = web["nation"]["population"] - by["MS"]["population"]
    assert web["nation"]["crime"]["cargo_robbery"]["rate"] == pytest.approx(web["nation"]["crime"]["cargo_robbery"]["n"] / people * 1e5, abs=0.005)
    assert "crime" not in web["cities"][0]


def test_nothing_is_lost_between_the_files_and_the_map():
    if not all((INTERIM / f"{n}.json").exists() for n in ("sim", "sinesp")):
        pytest.skip("sources not processed")
    health = json.loads((INTERIM / "sim.json").read_text())["data"]
    for k, whole in health["total"].items():
        assert sum(m[k] for m in health["muni"].values()) + health["unplaced"][k] == whole
    police = json.loads((INTERIM / "sinesp.json").read_text())["data"]
    assert len(police["muni"]) == 5570 and sum(police["unplaced"].values()) < 50
