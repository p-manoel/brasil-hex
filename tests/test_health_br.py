"""Health tables from TabNet: parsing rules, and the processed files against the publisher's totals (skipped until processed)."""

import json

import pytest

from pipeline.core.paths import INTERIM
from pipeline.sources import _tabnet, dengue, infant

TABLE = '''<PRE>
"Munic&iacute;pio de resid&ecirc;ncia";"Casos Prov&aacute;veis"
" MUNICIPIO IGNORADO - RO";1
"110001 ALTA FLORESTA D'OESTE";66
"110002 ARIQUEMES";-
"000000 Ignorado ou exterior";9
"Total";76
&
</PRE>'''
COLUMNS = {"Casos Prováveis": "cases"}


def test_table():
    rows, unknown, total = _tabnet.parse(TABLE, COLUMNS)
    assert rows == {"110001": {"cases": 66}, "110002": {"cases": 0}}
    assert unknown == {"cases": 10} and total == {"cases": 76}


@pytest.mark.parametrize("old, new", [
    ('"Total";76', '"Total";77'),  # does not add up
    ('"Total";76', ""),
    ('"110002 ARIQUEMES";-', '"ARIQUEMES";-'),  # a row without a code
    ('"110002 ARIQUEMES";-', '"110001 ALTA FLORESTA";-'),  # the same place twice
    (";66", ";x"),
    ("Casos", "Taxa"),
])
def test_a_table_that_changed_is_an_error(old, new):
    assert old in TABLE
    with pytest.raises(ValueError):
        _tabnet.parse(TABLE.replace(old, new), COLUMNS)


def test_error_page_and_unknown_code(tmp_path, monkeypatch):
    with pytest.raises(ValueError):
        _tabnet.parse("Exception EConvertError in module tabcgi.exe", COLUMNS)
    monkeypatch.setattr(_tabnet, "by_prefix6", lambda: {"110001": "1100015"})
    (tmp_path / "t.html").write_text(TABLE, encoding="latin-1")
    with pytest.raises(ValueError, match="110002"):
        _tabnet.add_up([tmp_path / "t.html"], COLUMNS)


def test_a_place_missing_from_one_table_has_zero():
    births = {"1100015": {"births": 20}, "1100023": {"births": 5}}
    assert infant.join(births, {"1100023": {"deaths": 1}}) == {"1100015": {"births": 20, "deaths": 0}, "1100023": {"births": 5, "deaths": 1}}
    with pytest.raises(ValueError):
        infant.join({}, {"1100023": {"deaths": 1}})
    assert dengue.by_year({"2024": {"1100023": {"cases": 7}}, "2025": {"1100015": {"cases": 2}}}) == {
        "1100015": {"2024": 0, "2025": 2}, "1100023": {"2024": 7, "2025": 0}}


def test_years_must_be_final():
    assert infant.final_until("<li>Dados finais dispon&iacute;veis at&eacute; 2025 e extra&iacute;dos em 12/11/2026.") == 2025
    with pytest.raises(ValueError):
        infant.final_until("<li>Dados preliminares")


def data(name):
    path = INTERIM / f"{name}.json"
    if not path.exists():
        pytest.skip(f"{name} is not processed")
    return json.loads(path.read_text())["data"]


def test_published_totals():
    """The totals TabNet prints under each table; São Paulo and Teresina read from the same pages."""
    sim, inf, doc, den = map(data, ("sim", "infant", "doctors", "dengue"))
    assert sim["total"]["transport"] == 35938 + 38253 + 38594
    assert inf["total"] == {"births": 7385291, "deaths": 91987}
    assert den["total"] == {"2024": 6564921, "2025": 1643215}
    assert doc["total"] == sum(m["doctors"] for m in doc["muni"].values()) == 627600
    for d in (sim, inf, den):
        for k, whole in d["total"].items():
            assert sum(m[k] for m in d["muni"].values()) + d["unplaced"][k] == whole, k
    assert [doc["muni"][c]["doctors"] for c in ("3550308", "2211001")] == [58851, 4036]
    assert "3166600" not in doc["muni"]  # Serra da Saudade: its doctor is counted elsewhere, so unknown and not 0


def test_an_answer_for_another_period_is_refused():
    page = "<b>Per&iacute;odo:</b> {}<PRE>"
    _tabnet.check_period("births_2025.html", page.format("2025"))
    _tabnet.check_period("doctors_2026-11.html", page.format("Nov/2026"))
    for name, period in (("births_2025.html", "2024"), ("doctors_2026-11.html", "Out/2026"), ("births_2025.html", "")):
        with pytest.raises(ValueError, match="not"):
            _tabnet.check_period(name, page.format(period))
