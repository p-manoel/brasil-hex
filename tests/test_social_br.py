"""Bolsa Família, BPC, Pé-de-Meia, Minha Casa, Minha Vida and the Quilombola population: how the files are read, and totals and places anyone can look up."""

import json
from collections import Counter
from pathlib import Path

import pytest

from pipeline.sources import bpc, mcmv, pe_de_meia, quilombola

WEB = Path(__file__).parent.parent / "web" / "data"


@pytest.fixture(scope="module")
def web():
    if not (WEB / "munis.json").exists():
        pytest.skip("web/data not built")
    out = {n: json.loads((WEB / f"{n}.json").read_text()) for n in ("world", "munis", "nation", "states", "cities")}
    out["at"] = {c["geoid"]: i for i, c in enumerate(out["world"]["counties"])}
    return out


def test_bpc_groups_must_add_up():
    row = {"codigo_ibge": "110001", "bpc_ben_i": "3", "bpc_idoso_ben_i": "1", "bpc_pcd_ben_i": "2"}
    assert bpc.read([row], {"110001": "1100015"}) == {"1100015": {"people": 3, "elderly": 1, "disabled": 2}}
    with pytest.raises(ValueError, match="do not add up"):
        bpc.read([{**row, "bpc_ben_i": "4"}], {"110001": "1100015"})


def test_pe_de_meia_counts_a_pupil_once_and_keeps_no_name():
    def row(kind, period, value, town="0001"):
        return {"CÓDIGO MUNICÍPIO SIAFI": town, "VALOR PARCELA": value, "CÓDIGO TIPO INCENTIVO": kind, "PERÍODO INCENTIVO": period, "NOME BENEFICIÁRIO": "X"}

    rows = [row("02", pe_de_meia.CLASSES, "200,00"), row("02", "Março 2026", "200,00"), row("03", "Ano letivo 2025", "1000,00"), row("03", "Ano letivo 2025", "-1000,00"),
            row("02", pe_de_meia.CLASSES, "225,00", "0002")]
    assert pe_de_meia.add_up(rows) == (Counter({"0001": 1, "0002": 1}), Counter({"0001": 40000, "0002": 22500}))


def test_mcmv_leaves_out_cancelled_homes_and_undated_loans():
    codes = {"110001": "1100015"}
    homes = {"cod_ibge": "110.001", "cod_operacao": "1", "qtd_uh": "1.100", "qtd_uh_entregues": "1.000", "qtd_uh_vigentes": "60", "qtd_uh_distratadas": "40"}
    assert mcmv.subsidised([homes], codes) == ({"1100015": 1060}, {"1100015": 60})
    with pytest.raises(ValueError, match="do not add up"):
        mcmv.subsidised([{**homes, "qtd_uh": "1.101"}], codes)
    loans = [{"cod_ibge": "110001", "num_ano_financiamento": y, "qtd_uh_financiadas": "1.234"} for y in ("2009", "2008", "")]
    assert mcmv.financed([*loans, {**loans[0], "cod_ibge": ""}], codes) == {"1100015": 1234}


def test_quilombola_dash_is_zero_and_the_total_must_match():
    rows = [{"D1C": "1", "V": "5"}, {"D1C": "1100015", "V": "-"}, {"D1C": "1100023", "V": "5"}]
    assert quilombola.read(rows) == (5, {"1100015": 0, "1100023": 5})
    with pytest.raises(ValueError, match="add up"):
        quilombola.read([{"D1C": "1", "V": "6"}, *rows[1:]])


def test_national_totals(web):
    n = web["nation"]["nation"]
    s = n["social"]
    assert n["quilombola"] == 1_330_186  # IBGE, 2022 census
    assert (s["pdm_students"], s["mcmv_subsidised"], s["mcmv_pending"], s["mcmv_financed"]) == (3_460_534, 2_150_977, 397_084, 8_118_100)
    assert s["mcmv"] == s["mcmv_subsidised"] + s["mcmv_financed"]
    extra = next(e for e in web["munis"]["extra"] if e["geoid"] == "5101837")["values"]
    assert s["bpc"] + extra["bpc"] == 6_620_994 and s["bolsa_familias"] + extra["bolsa_familias"] == n["survey"]["bolsa_familias"]  # the ministry's files
    assert 2 < s["bolsa_people"] / s["bolsa_familias"] < 3


def test_places(web):
    m, at = web["munis"]["cols"], web["at"]
    sp = at["3550308"]
    assert (m["bolsa_people"][sp], m["bpc"][sp]) == (1_619_339, 285_413)  # the city's row in the ministry's service
    ratio = {s["abbr"]: s["social"]["bolsa_familias"] / s["formal_total"] for s in web["states"]}
    assert max(ratio, key=ratio.get) == "MA" and min(ratio, key=ratio.get) == "SC" and ratio["MA"] > 1
    city = next(c for c in web["cities"] if len(c["counties"]) > 3)
    assert city["social"]["mcmv"] == sum(m["mcmv"][at[g]] for g in city["counties"])
