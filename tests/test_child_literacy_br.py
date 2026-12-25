"""Literate Child Indicator: parsing rules, and checks on the interim against INEP's published figures (skipped until processed)."""

import json

import pytest

from pipeline.core.paths import INTERIM
from pipeline.sources import child_literacy as cl
from pipeline.sources.ideb import STATES

YEARS = [*cl.RESULTS.values(), *cl.GOALS.values()]
MUNI_HEAD = ("ANO", "CO_MUNICIPIO", "NO_TP_REDE", *YEARS, "PC_AVALIADOS_LP")
STATE_HEAD = ("ANO", "CD_UF", "NOME_UF", "REDE", *YEARS, "PC_AVALIADOS_LP")
PATH = (58, 64, 70, 75, 80)


def muni(code=3550308, network="MUNICIPAL", results=(38, 48, 53), goals=PATH, tested=85, year=2025):
    return (year, code, network, *results, *goals, tested)


def test_municipal_rows_blank_is_unknown_and_zero_is_a_result():
    note = ("Observação 1: municípios sem resultados", *[None] * (len(MUNI_HEAD) - 1))
    got = cl.by_municipality([("ANO DA AVALIAÇÃO",), MUNI_HEAD, muni(), muni(1200013, results=(None, 0, 69)), note])
    assert list(got) == ["1200013", "3550308"]
    assert got["3550308"] == {"2023": 38, "2024": 48, "2025": 53, "goals": dict(zip(cl.GOALS, PATH))}
    assert (got["1200013"]["2023"], got["1200013"]["2024"]) == (None, 0)


def test_goals_of_zero_are_a_blank():
    got = cl.by_municipality([MUNI_HEAD, muni(5101837, results=(None, None, 87), goals=(0,) * 5)])
    assert got["5101837"] == {"2023": None, "2024": None, "2025": 87, "goals": dict.fromkeys(cl.GOALS)}
    assert cl.by_municipality([MUNI_HEAD, muni(goals=(65, 69, 72, 75, 0))])["3550308"]["goals"]["2030"] is None


@pytest.mark.parametrize("rows", [
    [muni(), muni()], [muni(code=9950308)], [muni(network="PÚBLICA")], [muni(results=(38, 48, 101))], [muni(results=(38, 48, "-"))],
    [muni(goals=(58, 64, 70, 75, ">80%"))], [muni(tested=69)], [muni(year=2026)],
])
def test_an_unexpected_municipal_row_is_an_error(rows):
    with pytest.raises(ValueError):
        cl.by_municipality([MUNI_HEAD, *rows])


def test_state_rows_need_every_state_and_read_the_final_goal():
    rows = [STATE_HEAD, (2025, None, "Brasil", "PÚBLICA", 56, 59, 66, 67, 71, 74, 77, "> 80", 89)]
    rows += [(2025, int(c), f"{c}*", "PÚBLICA", 85, 85, 84, None, None, None, None, ">80", 96.1) for c in STATES.values()]
    got = cl.by_place(rows)
    assert len(got) == 28 and got["1"]["goals"] == {"2026": 67, "2027": 71, "2028": 74, "2029": 77, "2030": 80}
    assert got["23"]["goals"] == {"2026": None, "2027": None, "2028": None, "2029": None, "2030": 80}
    for bad in (rows[:-1], [*rows, rows[-1]], [*rows, (2025, 99, "Atlântida", *rows[-1][3:])]):
        with pytest.raises(ValueError):
            cl.by_place(bad)


def test_published_figures():
    """Brazil from INEP's leaflet (brasil_2025.pdf); the others read by hand from the two files."""
    path = INTERIM / "child_literacy.json"
    if not path.exists():
        pytest.skip("child_literacy is not processed")
    d = json.loads(path.read_text())
    d = d.get("data", d)
    brazil, places = d["published"]["1"], d["muni"]
    assert [brazil[y] for y in cl.RESULTS] == [56, 59, 66] and list(brazil["goals"].values()) == [67, 71, 74, 77, 80]
    assert d["published"]["53"]["2025"] == 65 and "5300108" not in places  # the Federal District has no municipal schools
    assert [places["3550308"][y] for y in cl.RESULTS] == [38, 48, 53] and list(places["3550308"]["goals"].values()) == list(PATH)
    assert [places["2211001"][y] for y in cl.RESULTS] == [48, 57, 81]
    assert [sum(m[y] is not None for m in places.values()) for y in cl.RESULTS] == [5324, 5323, 5485]
    no_goal = [c for c, m in places.items() if not any(m["goals"].values())]
    assert len(no_goal) == 46 and "5101837" in no_goal and all(places[c]["2023"] is places[c]["2024"] is None for c in no_goal)
    assert all(g is None or 0 < g <= 80 for m in places.values() for g in m["goals"].values())
