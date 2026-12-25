"""Rural credit, dropout, power cuts, crashes, violence against women and immigrants: how the files are read, and totals and places anyone can look up."""

import json
from collections import defaultdict
from pathlib import Path

import pytest

from pipeline.sources import aneel_outages, foreigners, inep_flow, prf, sicor, women_violence

WEB = Path(__file__).parent.parent / "web" / "data"


@pytest.fixture(scope="module")
def web():
    if not (WEB / "munis.json").exists():
        pytest.skip("web/data not built")
    out = {n: json.loads((WEB / f"{n}.json").read_text()) for n in ("world", "munis", "nation", "states", "cities")}
    out["at"] = {c["geoid"]: i for i, c in enumerate(out["world"]["counties"])}
    return out


def test_sicor_reads_both_decimal_marks_and_refuses_a_short_month():
    row = {"AnoEmissao": "2025", "MesEmissao": "01", "codMunicIbge": "1100015", "nomeUF": "RO", "cdPrograma": sicor.PRONAF, **{f"Vl{p}": "0" for p in sicor.PURPOSES}, **{f"Qtd{p}": "0" for p in sicor.PURPOSES}}
    into = defaultdict(lambda: dict.fromkeys(("total", "pronaf", "contracts"), 0))
    rows = [{**row, "VlCusteio": "10,50", "QtdCusteio": "1"}, {**row, "VlInvestimento": "1.25", "QtdInvestimento": "2", "cdPrograma": "0999"}, *[row] * 10_000]
    sicor.add_up(rows, 1, {"1100015"}, into)
    assert into["1100015"] == {"total": 1175, "pronaf": 1050, "contracts": 3}
    with pytest.raises(ValueError, match="only"):
        sicor.add_up([row], 1, {"1100015"}, into)
    with pytest.raises(ValueError, match="file of month"):
        sicor.add_up([row], 2, {"1100015"}, into)


def test_prf_counts_a_crash_once_and_refuses_an_unknown_place():
    row = {"id": "1", "data_inversa": "2025-01-01", "uf": "RO", "municipio": "ALTA FLORESTA", "mortos": "2", "feridos_graves": "1"}
    codes = {("RO", prf.plain("ALTA FLORESTA")): "1100015"}
    assert prf.add_up([row, {**row, "id": "2", "mortos": "0"}], codes) == {"1100015": {"crashes": 2, "deaths": 2, "serious": 2}}
    with pytest.raises(ValueError, match="repeated"):
        prf.add_up([row, row], codes)
    with pytest.raises(ValueError, match="unknown"):
        prf.add_up([{**row, "municipio": "X"}], codes)


def test_dropout_blank_is_unknown_and_zero_is_zero():
    assert inep_flow.percent("--") is None and inep_flow.percent(0) == 0
    with pytest.raises(ValueError, match="percentage"):
        inep_flow.percent(101)


def test_outages_weigh_by_customers():
    sets = [{"customers": 1, "hours": 10, "times": 2, "hours_all": 20}, {"customers": 3, "hours": 2, "times": 2, "hours_all": 4}]
    assert aneel_outages.mean(sets) == {"hours": 4, "times": 2, "hours_all": 8} and aneel_outages.mean([]) is None


def test_women_must_add_up():
    rows = [{"D1C": "1", "V": "5"}, {"D1C": "1100015", "V": "5"}]
    assert women_violence.women(rows) == {"1100015": 5}
    with pytest.raises(ValueError, match="add up"):
        women_violence.women([{"D1C": "1", "V": "6"}, rows[1]])


def test_a_foreigners_row_needs_both_kinds():
    with pytest.raises(ValueError, match="missing"):
        foreigners.read([{"D1C": "1", "D5C": "6832", "D6C": "6832", "D4C": "6832", "V": "5"}])


def test_national_totals(web):
    n = web["nation"]["nation"]
    assert n["crashes"] == {"year": 2025, "crashes": 72_529, "deaths": 6_043, "serious": 20_018}
    assert n["dropout"] == {"year": 2025, "secondary": 2.2, "primary": 0.5}  # INEP
    assert n["outages"]["hours"] == pytest.approx(9.30, abs=0.1) and n["outages"]["times"] == pytest.approx(4.66, abs=0.1)  # ANEEL's announcement
    extra = web["munis"]["extra"][0]["values"]
    assert n["rural_credit"]["total"] + extra["rural_credit"] == pytest.approx(361.72e9, abs=1e7)
    assert n["women"]["notified"] == 357_067 - 60  # those without a municipality
    assert n["women"]["women"] == 104_548_325 and n["foreigners"] == pytest.approx(1_009_341, abs=20)  # census; small cells are rounded


def test_places(web):
    m, at, states = web["munis"]["cols"], web["at"], {s["abbr"]: s for s in web["states"]}
    sp = at["3550308"]
    assert [m[k][sp] for k in ("crashes", "crash_deaths", "women", "women_violence", "foreigners", "dropout", "outage_hours")] == [316, 23, 6_065_304, 30_924, 195_799, 3, 6.83]
    assert max(states, key=lambda s: states[s]["outages"]["hours"]) == "AM" and min(states, key=lambda s: states[s]["outages"]["hours"]) == "DF"
    assert 0 in m["women_violence"] and None not in m["women_violence"] and 0 in m["crashes"] and None not in m["crashes"]
    city = next(c for c in web["cities"] if len(c["counties"]) > 3)
    assert city["crashes"]["crashes"] == sum(m["crashes"][at[g]] for g in city["counties"])
    rates = [m["dropout"][at[g]] for g in city["counties"]]
    assert min(rates) <= city["dropout"]["secondary"] <= max(rates)
