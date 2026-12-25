"""What the state governments run: parsing rules, and the built files against the published figures (skipped until built)."""

import json

import pytest

from pipeline.build.prisons import readable
from pipeline.build.state_gov import prison_row
from pipeline.core.paths import WEB_DATA
from pipeline.sources import cnj, estadic, mjsp_perfil


@pytest.mark.parametrize("text, before, want", [
    ("Sim, em 2022", None, "yes"), ("Não", None, "no"), ("Em elaboração", None, "preparing"), ("Recusa", None, None), ("Não informou", None, None),
    ("-", "Não", "no"), ("-", "Recusa", None), ("-", None, None),
])
def test_no_answer_is_never_no(text, before, want):
    assert estadic.answer(text, before) == want


def test_an_unknown_answer_stops_the_source():
    with pytest.raises(ValueError):
        estadic.answer("Talvez")


def test_prison_names():
    assert readable("PSMA 1 - PENITENCIÁRIA DE SEGURANÇA MÁXIMA 1") == "PSMA 1 - Penitenciária de Segurança Máxima 1"
    assert readable("CENTRO DE PROTEÇÃO AO APENADO") == "Centro de Proteção ao Apenado"
    assert readable("CADEIA PÚBLICA DE NATAL - Natal") == "Cadeia Pública de Natal - Natal"
    assert readable("Presídio de Igarassu") == "Presídio de Igarassu"


def test_a_prison_that_did_not_answer_is_left_out_of_the_working_share():
    row = {"held": 100, "places": 50, "pretrial": 10, "federal": False, "code": "2606804"}
    assert prison_row([{**row, "working": 20}, {**row, "working": None}])["working"] == [20, 100]
    assert prison_row([row | {"working": 0}, {**row, "working": 0, "pretrial": None}])["pretrial"] == [10, 100]


def web(name):
    path = WEB_DATA / f"{name}.json"
    if not path.exists():
        pytest.skip(f"{path.name} is not built")
    return json.loads(path.read_text())


@pytest.fixture(scope="module")
def gov():
    return web("state_gov")


def states(gov):
    return {k: v for k, v in gov["places"].items() if k != "1"}


def test_prisons_match_the_published_totals():
    doc, counties = web("prisons"), web("world")["counties"]
    assert doc["total"] == {"units": 1360, "held": 727_895, "places": 506_307}
    assert doc["unplaced"] == {"units": 2, "held": 396, "places": 313, "states": ["GO"]}
    for k in ("held", "places"):
        assert sum(m[k] for m in doc["munis"]) + doc["unplaced"][k] == doc["total"][k]
    assert sum(len(m["units"]) for m in doc["munis"]) == 1358 and sum(u[4] for m in doc["munis"] for u in m["units"]) == 5
    by_code = {counties[m["muni"]]["geoid"]: m for m in doc["munis"]}
    assert len(by_code) == len(doc["munis"]) and len(by_code["3304557"]["units"]) == 32
    assert [6152, 1226] in [u[1:3] for u in by_code["2607752"]["units"]]  # Igarassu prison, which stands in Itapissuma
    assert len({(m["x"], m["y"]) for m in doc["munis"]}) == len(doc["munis"])  # no circle hides another


def test_the_states_add_up_to_brazil(gov):
    br, rows = gov["places"]["1"], list(states(gov).values())
    assert len(rows) == 27
    for part, keys in {"police": mjsp_perfil.KEYS, "prisons": ("units", "held", "places"), "court": cnj.FIELDS}.items():
        for k in keys:
            assert sum(r[part][k] for r in rows) == br[part][k], (part, k)
    for k in ("pretrial", "working"):
        assert [sum(r["prisons"][k][i] for r in rows) for i in (0, 1)] == br["prisons"][k], k
    for k, (total, known) in br["staff"].items():
        values = [r["staff"][k] for r in rows if r["staff"][k] is not None]
        assert (sum(values), len(values)) == (total, known), k


def test_published_figures(gov):
    br, at = gov["places"]["1"], gov["places"]
    assert [br["police"][k] for k in mjsp_perfil.KEYS] == [411_817, 104_014, 71_487, 37_723]
    assert {k: br["staff"][k][0] for k in estadic.TIES} == estadic.PUBLISHED  # table 1 of the IBGE book
    assert br["staff"]["direct"][0] == sum(estadic.PUBLISHED.values()) - estadic.PUBLISHED["interns"]
    assert br["court"]["ruling_months"] == 16 and {u: s["court"]["ruling_months"] for u, s in states(gov).items()} == {u: m for u, m in cnj.RULING.items() if u != "BR"}
    assert round(100 * at["PE"]["prisons"]["held"] / at["PE"]["prisons"]["places"]) == 221
    assert at["RR"]["staff"]["indirect"] is None
    assert sum(s["police"]["cameras"] == 0 for s in states(gov).values()) == 16


def test_answers(gov):
    keys, years = [t["key"] for t in gov["tools"]], {t["key"]: t["year"] for t in gov["tools"]}
    assert len(keys) == 13 and all(len(s["tools"]) == 13 for s in states(gov).values())
    ro = dict(zip(keys, gov["places"]["RO"]["tools"]))
    assert all(ro[k] == "?" for k in keys if years[k] == 2023)  # Rondônia refused that survey
    assert gov["places"]["1"]["tools"][keys.index("cheap_meals")] == [18, 26]


def test_the_lens_repeats_the_figure_of_the_state(gov):
    munis, world = web("munis"), web("world")
    uf = {s["fips"]: s["abbr"] for s in world["states"]}
    for c, v in zip(world["counties"], munis["cols"]["prison_crowding"], strict=True):
        p = gov["places"][uf[c["geoid"][:2]]]["prisons"]
        assert v == round(100 * p["held"] / p["places"]), c["name"]
