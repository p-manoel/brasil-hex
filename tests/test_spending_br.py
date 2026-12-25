"""Spending by area: what counts as zero, what counts as unknown, and the totals."""

import json

import pytest

from pipeline.build import spending
from pipeline.core.corrections import corrected
from pipeline.core.paths import WEB_DATA
from pipeline.sources import siconfi_areas as source


def items(**areas):
    rows = [(source.TOTAL, sum(areas.values())), ("Despesas Intraorçamentárias", 5.0), *((f"{k[1:]} - x", v) for k, v in areas.items()), ("10.301 - Atenção Básica", 1.0)]
    return [{"coluna": "Despesas Liquidadas", "conta": k, "valor": v, "cod_ibge": 1} for k, v in rows] + [{"coluna": "Despesas Pagas", "conta": source.TOTAL, "valor": 1.0, "cod_ibge": 1}]


def test_a_missing_area_is_zero_and_a_missing_council_is_unknown():
    row = source.usable(source.areas(items(_10=30.0, _12=70.0)), True)
    assert row["all"] == 100 and row["10"] == 30 and row["17"] == 0 and row["01"] is None
    assert source.usable(source.areas(items(_10=30.0)), False)["01"] == 0  # a government that is not a town hall
    assert source.areas([]) is None


def test_a_negative_area_is_unknown_and_areas_must_add_up():
    assert source.usable(source.areas(items(_10=30.0, _28=-2.0)), True)["28"] is None
    broken = items(_10=30.0)
    broken[0]["valor"] = 90.0
    with pytest.raises(ValueError, match="do not add up"):
        source.areas(broken)


def test_a_total_far_from_the_other_official_source_is_refused():
    assert source.doubt({"all": 119.0}, 70) and source.doubt({"all": 100.0}, None)
    assert source.doubt({"all": 110.0}, 100) is None


@pytest.fixture(scope="module")
def built():
    path = WEB_DATA / "spending.json"
    if not path.exists():
        pytest.skip("spending.json is not built")
    return json.loads(path.read_text()), {c["geoid"]: i for i, c in enumerate(json.loads((WEB_DATA / "world.json").read_text())["counties"])}


def test_published_figures(built):
    d, at = built
    council = d["munis"][source.COUNCIL]
    assert [round(council[at[c]] / 1e6, 2) for c in ("2211001", "3166600", "3550308")] == [133.95, 1.27, 1321.5]
    assert round(d["audit_court"]["3550308"] / 1e6, 1) == 406.8


def test_corrections_reach_the_map_and_a_city_adds_up(built):
    d, at = built
    for code, x in corrected("areas").items():
        got = d["munis"]["all"][at[code]]
        assert got == (sum(x["value"].values()) if x["value"] else None), x["place"]
    for c in json.loads((WEB_DATA / "cities.json").read_text()):
        p, idx = d["places"][c["id"]], [at[g] for g in c["counties"]]
        if p is None:
            assert d["munis"]["all"][at[c["id"]]] is None
        else:
            assert all(p[k] == sum(d["munis"][k][i] or 0 for i in idx) for k in spending.KEYS) and p["covers"][1] == len(idx)


def test_the_total_agrees_with_the_one_beside_the_payroll(built):
    """Two annexes of the same accounts. They may differ where a town files its own contributions differently."""
    d, _ = built
    other = json.loads((WEB_DATA / "payroll.json").read_text())["munis"]["accounts"]["spending"]
    pairs = [(a, b) for a, b in zip(d["munis"]["all"], other) if a and b]
    assert len(pairs) > 5_400 and sum(abs(a / b - 1) < 0.001 for a, b in pairs) > 0.95 * len(pairs)
    assert abs(sum(a for a, _ in pairs) / sum(b for _, b in pairs) - 1) < 0.005
