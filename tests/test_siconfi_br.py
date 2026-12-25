"""State and municipal taxes (Siconfi, DCA 2025): how accounts are read, and the built files against the published amounts."""

import json

import pytest

from pipeline.core.paths import INTERIM, WEB_DATA
from pipeline.core.corrections import corrected
from pipeline.sources.siconfi import GROSS, MISFILED, MUNICIPAL, OFF, STATE, TAXES, taxes

OWN = ("iptu", "iss", "itbi")


def line(account, column, value, code=1):
    return {"cod_conta": account, "coluna": column, "valor": value, "cod_ibge": code}


def test_a_tax_is_the_gross_amount_less_the_other_deductions():
    items = [line(TAXES, GROSS, 100.0), line(STATE["icms"], GROSS, 80.0), line(STATE["icms"], OFF, 30.0), line(STATE["icms"], "Transferências Constitucionais", 15.0),
             line(STATE["icms"], "Deduções - FUNDEB", 9.0), line(STATE["ipva"], GROSS, 20.0)]
    assert taxes(items, STATE) == {"icms": 50, "ipva": 20, "itcmd": 0, "gross": {"icms": 80, "ipva": 20, "itcmd": 0}}


def test_accounts_without_taxes_are_unknown_and_a_missing_line_is_zero():
    assert taxes([], MUNICIPAL) is None
    assert taxes([line("RO1.7.0.0.00.0.0", GROSS, 5.0)], MUNICIPAL) is None
    assert taxes([line(TAXES, GROSS, 7.0), line(MUNICIPAL["iss"], GROSS, 7.0)], MUNICIPAL)["iptu"] == 0
    assert taxes([line(TAXES, GROSS, 7.0)], MUNICIPAL) is None  # one sum, no breakdown


def test_accounts_filled_in_wrong():
    iss = [line(TAXES, GROSS, 9.0), line(STATE["icms"], GROSS, 9.0)]
    assert taxes(iss, MUNICIPAL, MISFILED)["iss"] == 9  # a town hall has no ICMS
    paid = [line(TAXES, GROSS, 9.0), line(MUNICIPAL["iptu"], GROSS, 9.0)]
    assert taxes([*paid, line(MUNICIPAL["iptu"], OFF, -2.0)], MUNICIPAL)["iptu"] == 7
    assert taxes([*paid, line(MUNICIPAL["iptu"], OFF, 9.0)], MUNICIPAL) is None  # all of it taken out again
    assert taxes([*paid, line(MUNICIPAL["itbi"], GROSS, -1.0)], MUNICIPAL) is None


def test_a_repeated_line_stops_the_reading():
    with pytest.raises(ValueError):
        taxes([line(TAXES, GROSS, 1.0), line(TAXES, GROSS, 1.0)], MUNICIPAL)


@pytest.fixture(scope="module")
def data():
    path = INTERIM / "siconfi.json"
    if not path.exists():
        pytest.skip("siconfi is not processed")
    return json.loads(path.read_text())["data"]


def test_the_published_gross_amounts(data):
    """R$ million, from the accounts on the Siconfi site and the state finance offices."""
    munis = {"3550308": (18_259.7, 39_528.0, 4_658.8), "2211001": (166.4, 517.7, 61.0)}  # São Paulo, Teresina
    for code, amounts in munis.items():
        for k, m in zip(OWN, amounts):
            assert data["muni"][code]["gross"][k] / 1e6 == pytest.approx(m, abs=0.06), (code, k)
    for uf, bn in {"SP": 238.06, "MG": 87.72, "RJ": 62.41, "RS": 53.95, "AP": 1.70}.items():
        assert data["state"][uf]["gross"]["icms"] / 1e9 == pytest.approx(bn, abs=0.006), uf


def test_collected_icms_adds_up_to_the_total_the_states_published(data):
    assert sum(s["icms"] for s in data["state"].values()) / 1e9 == pytest.approx(862.9, abs=0.1)  # Comsefaz, 2025
    mt = data["state"]["MT"]
    assert mt["gross"]["icms"] / 1e9 == pytest.approx(41.2, abs=0.05) and mt["icms"] / 1e9 == pytest.approx(26.0, abs=0.05)


def test_nothing_is_negative_and_the_federal_district_is_counted_once(data):
    rows = [*data["state"].values(), *(m for m in data["muni"].values() if m)]
    assert all(0 <= v <= r["gross"][k] for r in rows for k, v in r.items() if k != "gross")
    assert len(data["state"]) == 27 and data["muni"]["5300108"]["iss"] > 3e9 and set(data["state"]["DF"]) == {"icms", "ipva", "itcmd", "gross"}
    assert data["muni"]["2605459"] is None  # Fernando de Noronha has no accounts


def test_town_halls_that_filled_the_accounts_in_wrong(data):
    """The bimonthly report (RREO) of Poços de Caldas has ISS of R$ 108,258,724: its annual accounts have it on the line of ICMS."""
    assert data["muni"]["3151800"]["iss"] == pytest.approx(108_258_724, rel=1e-3)
    assert data["muni"]["2505279"] is None  # a negative amount
    for code, x in corrected("taxes").items():
        assert data["muni"][code] == (x["value"] and {**x["value"], "gross": x["value"]}), x["place"]


@pytest.fixture(scope="module")
def web(data):
    names = ("world", "munis", "nation", "states", "cities")
    if not all((WEB_DATA / f"{n}.json").exists() for n in names):
        pytest.skip("web/data is not built")
    world, munis, nation, states, cities = (json.loads((WEB_DATA / f"{n}.json").read_text()) for n in names)
    return {"at": {c["geoid"]: i for i, c in enumerate(world["counties"])}, "munis": munis, "nation": nation["nation"], "states": states, "cities": cities}


def test_columns_carry_the_source_and_keep_the_unknown(web, data):
    cols, at = web["munis"]["cols"], web["at"]
    for code, i in at.items():
        row = data["muni"].get(code)
        assert [cols[k][i] for k in OWN] == [row and row[k] for k in OWN], code


def test_totals_add_up_municipalities_and_say_how_many(web):
    cols, n = web["munis"]["cols"], web["nation"]["taxes"]["municipal"]
    for k in OWN:
        assert n[k] == sum(x or 0 for x in cols[k]) == sum(s["taxes"]["municipal"][k] or 0 for s in web["states"])
    known = sum(x is not None for x in cols["iptu"])
    assert n["covers"] == [known, 5570] and n["population"] == sum(p for p, x in zip(cols["population"], cols["iptu"]) if x is not None)
    assert known > 5300


def test_state_taxes_are_the_states_own(web, data):
    for s in web["states"]:
        assert s["taxes"]["state"] == {k: data["state"][s["abbr"]][k] for k in STATE}
    assert web["nation"]["taxes"]["state"]["icms"] == sum(s["icms"] for s in data["state"].values())
    cols = web["munis"]["cols"]
    for i, s in enumerate(web["states"]):  # one value per state, on every municipality of it
        values = {x for x, j in zip(cols["icms_pc"], cols["state"]) if j == i}
        assert len(values) == 1 and values.pop() == pytest.approx(s["taxes"]["state"]["icms"] / s["population"], abs=0.51)  # whole reais
    assert all(c["taxes"]["state"] is None for c in web["cities"])


def test_a_city_without_the_accounts_of_its_main_municipality_is_unknown(web):
    cols, at = web["munis"]["cols"], web["at"]
    for c in web["cities"]:
        t, members = c["taxes"]["municipal"], [at[g] for g in c["counties"]]
        assert t["covers"] == [sum(cols["iptu"][i] is not None for i in members), len(members)], c["name"]
        if cols["iptu"][at[c["id"]]] is None:
            assert t["iptu"] is None and t["iss"] is None and t["itbi"] is None, c["name"]
        else:
            assert t["iss"] == sum(cols["iss"][i] or 0 for i in members), c["name"]
