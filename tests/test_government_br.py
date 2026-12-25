"""What a president governs with: the sources' counting rules and the files of pipeline/build/government.py."""

import json
from datetime import date

import pytest

from pipeline.build import government
from pipeline.core.paths import INTERIM, WEB_DATA
from pipeline.sources import amendment_kinds, camara_themes, siorg

built = pytest.mark.skipif(not (WEB_DATA / "ministries.json").exists(), reason="web/data not built")


def read(name: str):
    return json.loads((WEB_DATA / f"{name}.json").read_text())


def test_the_clock_of_a_measure_stops_in_the_recess():
    assert government.expires("2026-03-02") == "2026-06-29"  # 120 days with the day of publication, no recess
    assert government.expires("2026-12-22", 1) == "2026-12-22" and government.expires("2026-12-22", 2) == "2027-02-02"
    assert government.expires("2026-12-30", 1) == "2027-02-02"  # published in the recess: it starts when Congress is back
    assert [government.recess(date(2026, m, d)) for m, d in ((2, 1), (2, 2), (7, 17), (7, 18), (7, 31), (8, 1), (12, 22), (12, 23))] == [True, False, False, True, True, False, False, True]


@pytest.mark.skipif(not (INTERIM / "congress_acts.json").exists(), reason="needs data/interim")
def test_the_date_matches_the_measures_that_lapsed_over_a_summer_recess():
    from pipeline.core.store import load_interim
    gaps = []
    for m in load_interim("congress_acts")["measures"]:
        if m["result"] == "lapsed" and m["year"] in (2022, 2023, 2024, 2025) and "09-01" <= m["date"][5:] <= "12-22":
            gaps.append(abs((date.fromisoformat(m["decided"]) - date.fromisoformat(government.expires(m["date"]))).days))
    assert len(gaps) >= 30 and sum(g <= 1 for g in gaps) / len(gaps) >= 0.9


def test_a_roll_call_counts_in_each_of_its_subjects_and_only_if_contested():
    ballots = [("sim", "A"), ("sim", "A"), ("não", "B"), ("não", None)]
    out = camara_themes.count([("sim", {"farm", "green"}, ballots), ("sim", {"farm"}, [("sim", "A")] * 20 + [("não", "B")])])
    assert out["farm"] == out["green"] == {"votes": 1, "nation": [2, 4], "party": {"A": [2, 2], "B": [0, 1]}}
    assert out["health"]["votes"] == 0


def test_amendments_keep_no_author():
    row = {"Ano da Emenda": "2026", "Tipo de Emenda": "Emenda de Comissão", "Nome Função": "Saúde", "Valor Empenhado": "10,50", "Valor Pago": "2,00", "Nome do Autor da Emenda": "FULANA"}
    mine = {**row, "Tipo de Emenda": "Emenda Individual - Transferências Especiais"}
    out = amendment_kinds.add_up([row, mine, {**mine, "Nome do Autor da Emenda": "BELTRANO"}, {**row, "Ano da Emenda": "2015"}], {"FULANA": "X"})
    assert sorted(out["kinds"]) == [["2026", "committee", 10, 2], ["2026", "direct", 21, 4]]
    assert sorted(out["parties"], key=str) == [["2026", "X", 10, 2], ["2026", None, 10, 2]]  # a committee's has no party
    assert "FULANA" not in json.dumps(out)


def test_only_bodies_right_under_the_government_are_listed():
    base = "https://x/id/"
    unit = lambda c, parent, kind, name, nature="4": {"codigoUnidade": base + c, "codigoUnidadePai": base + parent, "codigoTipoUnidade": base + kind, "codigoNaturezaJuridica": base + nature, "nome": name, "sigla": name[:3]}  # noqa: E731
    out = siorg.structure([unit("1", "26", "orgao", "Ministério"), unit("2", "1", "entidade", "Agência"), unit("3", "1", "orgao", "Departamento"), unit("4", "9", "orgao", "Outro")])
    assert out == {"1": {"name": "Ministério", "short": "Min", "bodies": [["Agê", "Agência", "agency"]]}}


@built
def test_files_add_up():
    assert [level for level, _ in government.check(WEB_DATA)] == ["PASS"]


@built
def test_ministries_have_the_published_budget():
    d = read("ministries")
    of = {m["id"]: d["budgets"][m["budget"]]["total"] for m in d["ministries"]}
    assert round(of["saude"][3] / 1e9) == 248 and round(of["educacao"][3] / 1e9) == 229 and round(d["nation"]["total"][3] / 1e9) == 5468  # Portal da Transparência, 25 December 2026
    assert set(next(m for m in d["ministries"] if m["id"] == "seguranca")["duties"][0]) == {"name", "name_en"}


@built
def test_a_party_that_supports_the_government_differs_by_subject():
    rows = {s["id"]: s for s in read("positions")["subjects"]}
    assert all(s["party"]["PT"][0] / s["party"]["PT"][1] > 0.9 for s in rows.values())
    assert min(rows, key=lambda s: rows[s]["nation"][0] / rows[s]["nation"][1]) == "farm"


@built
def test_approval_is_the_state_s_everywhere():
    poll, world, cols = read("congress")["approval"], read("world"), read("munis")["cols"]
    states = [s["abbr"] for s in world["states"]]
    assert set(poll["states"]) == set(states) and poll["nation"] == [47, 45]
    assert all(v == poll["states"][states[s]] / 100 for v, s in zip(cols["approval"], cols["state"], strict=True))
