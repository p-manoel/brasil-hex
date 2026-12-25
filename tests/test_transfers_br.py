"""FPM and FUNDEB by municipality: parsing rules, and checks on the built interim (skipped until built)."""

import json

import pytest

from pipeline.core.paths import INTERIM
from pipeline.sources import transfers

CAUC = ['"Data da Pesquisa: 24/12/2026"', '"UF";"Nome do Ente Federado";"Código IBGE";"Código SIAFI";"Região"',
        '"SP";"São Paulo";"3550308";"7107";"SE"']


def table(amounts, code="7107", uf="SP"):
    rows = [f"{code};Nome;{uf};Nome - {uf};{m}; 9,99 ;{a}" for m, a in enumerate(amounts, 1)]
    return ["COD_MUN;Município;UF;Município - UF;Mês;2024;2025", *rows, ";;;;;;"]


def test_amounts():
    assert [transfers.cents(s) for s in (" 1.234,56 ", " (0,10)", " -   ", "0,00")] == [123456, -10, None, 0]
    for bad in ("", "12", "1,234.56", "n.d."):
        with pytest.raises(ValueError):
            transfers.cents(bad)


def test_codes_come_from_the_cauc_file_and_brasilia_is_added():
    assert transfers.siafi_codes(CAUC) == {"9701": ("5300108", "DF"), "7107": ("3550308", "SP")}
    with pytest.raises(ValueError):
        transfers.siafi_codes([*CAUC, CAUC[-1]])


def test_a_year_is_twelve_months_or_unknown():
    codes = transfers.siafi_codes(CAUC)

    def year(*args):
        return transfers.by_municipality(table(*args), codes, 2025)

    assert year(["1,50"] * 12) == {"3550308": 1800}
    assert year(["0,00"] * 12) == {"3550308": 0}  # a published zero is a measurement
    assert year([" - "] * 12) == {"3550308": None}
    for bad in (["1,50"] * 11, ["1,50"] * 11 + ["-"]):  # a missing month, a month without a figure
        with pytest.raises(ValueError):
            year(bad)
    for code, uf in (("9999", "SP"), ("7107", "RJ")):  # an unknown code, a code of another state
        with pytest.raises(ValueError):
            year(["1,50"] * 12, code, uf)


def test_built_interim():
    path = INTERIM / "transfers.json"
    if not path.exists():
        pytest.skip("data/interim/transfers.json is not built")
    d = json.loads(path.read_text())["data"]
    muni, total = d["muni"], d["total"]
    assert d["year"] == 2025 and len(muni) == 5570 and list(muni) == sorted(muni)
    for k in ("fpm", "fundeb"):
        assert total[k] == sum(m[k] or 0 for m in muni.values())
    assert round(total["fpm"] / 1e6, 1) == 198040.4  # the Treasury's bulletin of December 2025
    assert {c for c, m in muni.items() if m["fundeb"] is None} == {"5300108", "5101837"}
    assert all(m["fpm"] > 0 for m in muni.values()) and "2605459" not in muni
    # Each municipality's own 2025 accounts (SICONFI, DCA I-C), net of deductions
    assert muni["2211001"] == {"fpm": round(1300407902.53 - 231537220.72), "fundeb": round(484772058.20 + 179760618.58)}  # Teresina
    assert muni["3550308"] == {"fpm": round(728228425.40 - 129660843.45), "fundeb": round(8065438177.73 + 117028677.98 - 648058.98 - 46694.81)}
