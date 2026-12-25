"""What governments spend on their own people: parsing rules, and the built files against the published figures (skipped until built)."""

import json

import pytest

from pipeline.build import payroll
from pipeline.core.paths import INTERIM, WEB_DATA
from pipeline.core.store import load_interim
from pipeline.sources import camara, dadosjusbr, elected_pay, munic, senado, siconfi_councils, siconfi_payroll as accounts


# --- the governments' accounts ---------------------------------------------------------------------------------------------

def line(code, value, column=accounts.COLUMN):
    return {"cod_ibge": 1, "coluna": column, "cod_conta": code, "valor": value}


BOOK = [line("TotalDespesas", 100.0), line("DO3.1.90.00.00.00", 60.0), line("DO3.1.90.11.00.00", 40.0), line("DO3.1.90.01.00.00", 15.0), line("DO3.1.90.16.00.00", 5.0),
        line("DI3.1.91.00.00.00", 9.0), line("DI3.1.91.13.00.00", 9.0), line("DO3.3.90.00.00.00", 20.0), line("DO3.3.90.46.00.00", 20.0)]


def test_a_line_missing_from_delivered_accounts_is_zero_and_no_accounts_is_unknown():
    row = accounts.accounts(BOOK)
    assert (row["payroll"], row["retired"], row["fixed"], row["variable"], row["food"], row["daily"]) == (60, 15, 40, 5, 20, 0)
    assert accounts.accounts([]) is None and accounts.accounts([line("TotalDespesas", 5.0)]) is None


def test_money_that_moves_inside_the_government_counts_once():
    """The accounts name these lines DI. The example once had them as DO, which hid that the total was not leaving them out."""
    assert accounts.accounts(BOOK)["spending"] == 91


def test_only_what_was_delivered_counts():
    assert accounts.accounts([*BOOK, line("DO3.1.90.00.00.00", 999.0, "Despesas Empenhadas")])["payroll"] == 60


def test_lines_that_do_not_add_up_stop_the_source():
    with pytest.raises(ValueError, match="do not add up"):
        accounts.accounts([line("DO3.1.90.00.00.00", 65.0) if x["cod_conta"] == "DO3.1.90.00.00.00" else x for x in BOOK])


def test_a_negative_line_is_unknown():
    book = [*BOOK[:-2], line("DO3.3.90.00.00.00", 17.0), line("DO3.3.90.46.00.00", 20.0), line("DO3.3.90.14.00.00", -3.0)]
    assert accounts.accounts(book)["daily"] is None


@pytest.mark.parametrize("change, federal, wrong", [({}, 50, False), ({}, None, False), ({}, 300, True), ({"fixed": 0}, 50, True), ({"payroll": 15}, 50, True)])
def test_accounts_that_cannot_be_right(change, federal, wrong):
    assert bool(accounts.doubt({**accounts.accounts(BOOK), **change}, federal)) == wrong


def test_a_branch_adds_up_its_bodies():
    rows = [{"coluna": "TOTAL (ÚLTIMOS 12 MESES) (a)", "cod_conta": "DespesaComPessoalBruta", "valor": v} for v in (3.0, 4.0)]
    assert accounts.branches(rows)["gross"] == 7 and accounts.branches([]) is None


def test_a_council_tries_every_form_and_an_empty_answer_is_not_a_failure(tmp_path, monkeypatch):
    asked, source = [], siconfi_councils.SiconfiCouncils()
    monkeypatch.setattr(siconfi_councils.SiconfiCouncils, "raw_dir", tmp_path)
    monkeypatch.setattr(source, "pages", lambda query, code: asked.append(query) or ([{"x": 1}] if "Simplificado" in query and "=S&" in query else []))
    assert source.report("1", False)["form"] == ["S", 2, "RGF Simplificado"] and len(asked) == 2
    assert source.report("1", False)["items"] and len(asked) == 2  # kept: not asked again
    monkeypatch.setattr(source, "pages", lambda query, code: [])
    assert source.report("2", False) == {"form": None, "items": []}

    def fails(query, code):
        raise ConnectionError
    monkeypatch.setattr(source, "pages", fails)
    with pytest.raises(ConnectionError):
        source.report("3", False)
    assert not (tmp_path / f"rgf{accounts.YEAR}" / "3.json.gz").exists()


def council_import(tmp_path, monkeypatch, answers, fixed=None):
    """The import over a download of ours. answers: {code: [(body, active, retired), …]}, [] = no report."""
    def rows(who):
        return [{"instituicao": n, "cod_ibge": 1, "cod_conta": k, "coluna": "TOTAL (ÚLTIMOS 12 MESES) (a)", "conta": k, "valor": {"gross": a + r, "active": a, "retired": r}[x]}
                for n, a, r in who for k, x in accounts.RGF.items()]
    monkeypatch.setattr(siconfi_councils.SiconfiCouncils, "raw_dir", tmp_path)
    monkeypatch.setattr(siconfi_councils.SiconfiCouncils, "councils", lambda self: list(answers))
    monkeypatch.setattr(siconfi_councils, "corrected", lambda figure: (fixed or {}).get(figure, {}))
    (tmp_path / f"councils-{accounts.YEAR}.json").write_text(json.dumps({c: {"form": ["Q", 3, "RGF"] if v else None, "items": rows(v)} for c, v in answers.items()}))
    return siconfi_councils.SiconfiCouncils().process()


def test_the_audit_court_of_a_city_is_not_its_council(tmp_path, monkeypatch):
    noronha = {siconfi_councils.NORONHA: []}
    got = council_import(tmp_path, monkeypatch, {"3550308": [("Câmara de Vereadores de São Paulo - SP", 700, 200), ("Tribunal de Contas do Município de São Paulo - SP", 500, 0)], **noronha})
    assert got["muni"]["3550308"] == {"filed": True, "pay": {"gross": 900, "active": 700, "retired": 200}} and got["audit_court"] == {"3550308": 500}
    assert got["muni"][siconfi_councils.NORONHA] == {"filed": False, "pay": None}
    with pytest.raises(ValueError, match="another body"):
        council_import(tmp_path, monkeypatch, {"1": [("Prefeitura Municipal de Um", 700, 0)], **noronha})


def test_a_refused_council_report_is_still_a_filed_one(tmp_path, monkeypatch):
    got = council_import(tmp_path, monkeypatch, {"1": [("Câmara de Vereadores de Um", 9, 1)], "2": [("Câmara de Vereadores de Dois", 9, 90)], siconfi_councils.NORONHA: []},
                         {"council_payroll": {"1": {"value": None}}, "council_retired": {"2": {"value": None}}})["muni"]
    assert got["1"] == {"filed": True, "pay": None}
    assert got["2"]["pay"]["active"] == 9 and got["2"]["pay"]["retired"] is None


# --- judges and prosecutors --------------------------------------------------------------------------------------------------

def month(m, members=100, base=4_000_000.0, **kinds):
    kinds = kinds or {"grat_natalina": 1_000_000.0}
    return {"mes": m, "sumarios": {"membros_ativos": {"quantidade": members, "remuneracao_base": {"total": base}, "outras_remuneracoes": {"total": sum(kinds.values())}, "resumo_rubricas": kinds}}}


def test_a_month_with_impossible_amounts_is_dropped():
    row, _ = dadosjusbr.year("x", [month(1), month(2, terco_constitucional_ferias=280_000_000.0), month(3, base=9_000_000.0), {"mes": 4, "sumarios": None}])
    assert (row["months"], row["dropped"], row["member_months"], row["comparable"]) == ([1], [2, 3], 100, False)


def test_a_year_is_comparable_with_december_and_ten_months():
    assert dadosjusbr.year("x", [month(m) for m in range(3, 13)])[0]["comparable"]
    assert not dadosjusbr.year("x", [month(m) for m in range(4, 13)])[0]["comparable"]
    assert not dadosjusbr.year("x", [month(m) for m in range(1, 12)])[0]["comparable"]


def test_a_month_proven_wrong_is_dropped_whatever_its_amounts():
    row, good = dadosjusbr.year("x", [month(m) for m in range(1, 13)], (4, 9))
    assert row["dropped"] == [4, 9] and row["comparable"] and row["member_months"] == 1000 and set(good) == set(row["months"])


def test_a_small_body_is_left_out():
    assert dadosjusbr.year("x", [month(m, members=9, base=300_000.0) for m in range(1, 13)])[0] is None


def test_extras_keep_their_types():
    row, _ = dadosjusbr.year("x", [month(1, grat_natalina=5.0, opaco=7.0, pae=1.0)])
    assert row["extras"] == 13 and (row["types"]["thirteenth"], row["types"]["unidentified"], row["types"]["arrears"]) == (5, 7, 1)
    with pytest.raises(ValueError, match="new type"):
        dadosjusbr.year("x", [month(1, novidade=5.0)])


# --- elected offices, staff, Congress --------------------------------------------------------------------------------------------

def test_the_normal_month_ignores_a_high_one():
    steady = {f"2026-{m:02}": [20_000.0] for m in range(5, 11)}
    assert elected_pay.usual("mayor", {**steady, "2026-07": [40_000.0]}) == {"pay": 20_000, "month": "2026-10", "exact": True}


def test_months_that_vary_give_a_median_or_nothing():
    near = {f"2026-{m:02}": [20_000.0 + 100 * m] for m in range(5, 11)}
    assert elected_pay.usual("mayor", near) == {"pay": 20_750, "month": "2026-10", "exact": False}
    assert elected_pay.usual("mayor", {f"2026-{m:02}": [5_000.0 * m] for m in range(5, 11)}) is None


def test_one_month_is_enough_only_for_a_council():
    assert elected_pay.usual("councillor", {"2026-10": [9_000.0] * 6 + [4_000.0]})["pay"] == 9_000
    assert elected_pay.usual("mayor", {"2026-10": [9_000.0]}) is None


def test_presidents_substitutes_and_other_payments_are_left_out():
    row = {"ibge": "1", "mandato": "vereador", "cargo": "VEREADOR", "situacao": "", "bruto": "9000", "liquido": "7000", "nome": "", "orgao": "camara", "fonte": ""}
    rows = [{**row, "competencia": f"2026-{m:02}", **x} for m in range(5, 11) for x in ({}, {"cargo": "VEREADOR PRESIDENTE", "bruto": "13000"}, {"cargo": "VEREADOR SUPLENTE", "bruto": "50"}, {"situacao": "13º SALARIO", "bruto": "4500"})]
    got = elected_pay.offices(rows)["1"]
    assert got["councillor"]["pay"] == 9_000 and got["mayor"] is None
    assert elected_pay.offices([{**x, "bruto": "90000"} for x in rows])["1"]["councillor"]["why"] == "high"  # above the ceiling


MONTHS = [f"2026-{m:02}" for m in range(6, 12)]


def paid(gross, name="ANA LIMA", office="prefeito", body="prefeitura", **x):
    return {"ibge": "1", "mandato": office, "cargo": office.upper(), "situacao": "", "bruto": str(gross), "liquido": "1", "nome": name, "orgao": body, "fonte": "", **x}


def office_pay(rows, office="mayor", elected=None, months=MONTHS):
    return elected_pay.offices([{**r, "competencia": m} for m in months for r in rows], elected)["1"][office]


def test_the_council_page_does_not_count_for_the_town_hall():
    assert office_pay([paid(19.76, body="camara"), paid(19_760)])["pay"] == 19_760
    assert office_pay([paid(19_760, body="camara")])["pay"] == 19_760  # the only page there is


def test_of_two_people_as_mayor_the_elected_one_counts():
    two = [paid(20_000, "Ána Lima"), paid(5_000, "RUI REIS")]
    assert office_pay(two, elected={"1": [("2024-10-06", "ANA LIMA")]})["pay"] == 20_000
    assert office_pay(two, elected={"1": [("2024-10-06", "ANA LIMA"), ("2026-03-01", "RUI REIS")]})["pay"] == 5_000  # a by-election
    assert office_pay(two) == {"pay": None, "month": "2026-11", "seen": [5_000, 20_000], "why": "two"}


def test_the_mayor_listed_as_deputy_does_not_count():
    assert office_pay([paid(25_000, office="vice-prefeito"), paid(13_000, "RUI REIS", "vice-prefeito")], "deputy", {"1": [("2024-10-06", "ANA LIMA")]})["pay"] == 13_000


def test_one_person_with_two_amounts_is_in_doubt():
    got = office_pay([paid(20_791.17, situacao="Licença"), paid(32_949.23)], elected={"1": [("2024-10-06", "ANA LIMA")]})
    assert got["pay"] is None and got["seen"] == [20_791, 32_949] and got["why"] == "two"


def test_councillors_have_no_floor_and_mayors_do():
    assert office_pay([paid(1_320, f"P{i}", "vereador", "camara") for i in "ABCDE"], "councillor")["pay"] == 1_320
    assert office_pay([paid(401.19)]) == {"pay": None, "month": "2026-11", "seen": [401.19], "why": "low"}
    assert office_pay([paid(47_106)])["why"] == "high"


def test_a_column_that_is_not_the_pay():
    odd = [paid(1_212.78, f"P{i}", "vereador", "camara", liquido="0.0", fonte="https://x/(inline:item/transparencia-folha-de-pagamento-sintetico-1)") for i in "ABCDE"]
    assert office_pay(odd, "councillor") == {"pay": None, "month": "2026-11", "seen": [1_213], "why": "page"}


def test_two_groups_of_councillors():
    plain = [paid(4_500, p, "vereador", "camara") for p in "ABCD"]
    assert office_pay([*plain, *(paid(5_625, p, "vereador", "camara", cargo="VEREADOR 1º SECRETARIO") for p in "EFGH")], "councillor")["pay"] == 4_500
    assert office_pay([*plain, *(paid(5_625, p, "vereador", "camara") for p in "EFGH")], "councillor")["seen"] == [4_500, 5_625]


def test_councils_without_names_keep_their_value():
    assert office_pay([paid(3_600, "", "vereador", "camara") for _ in range(6)] + [paid(4_680, "", "vereador", "camara")], "councillor")["pay"] == 3_600


def test_staff_not_answered_is_unknown():
    row = {**{f"MREH01{i}": v for i, v in enumerate((30, 0, 10, 0, 20, 60), 1)}, "MREH02": "Não", **{f"MREH03{i}": "-" for i in range(1, 7)}}
    assert munic.staff(row)["total"] == 60 and munic.staff(row)["indirect"] == 0
    half = munic.staff({**row, "MREH02": "Sim"})
    assert (half["total"], half["direct"], half["indirect"]) == (None, 60, None)
    assert munic.staff({**row, "MREH016": "Recusa"}) is None


def test_seats():
    assert sum(camara.SEATS.values()) == 513 and camara.brl("R$ 1.234,50") == 1234.5 and senado.key("Astronauta Márcio") == "ASTRONAUTAMARCIO"


# --- the built files -----------------------------------------------------------------------------------------------------------------

def web(name):
    path = WEB_DATA / f"{name}.json"
    if not path.exists():
        pytest.skip(f"{path.name} is not built")
    return json.loads(path.read_text())


@pytest.fixture(scope="module")
def built():
    doc, world = web("payroll"), web("world")
    return doc, {c["geoid"]: i for i, c in enumerate(world["counties"])}


SP, TERESINA, SERRA = "3550308", "2211001", "3166600"


def test_published_figures(built):
    d, at = built
    m = d["munis"]
    assert [round(m["accounts"]["payroll"][at[c]] / 1e6, p) for c, p in ((SP, 0), (TERESINA, 0), (SERRA, 2))] == [34_966, 2_500, 11.06]
    assert [round(m["accounts"]["food"][at[c]] / 1e6, 2) for c in (TERESINA, SP)] == [60.12, 1_645.42]
    assert [m["staff"]["total"][at[c]] for c in (TERESINA, SP, SERRA)] == [23_598, 150_396, 198]
    assert [round(d["states"][u]["accounts"]["payroll"] / 1e9, 2) for u in ("SP", "RS")] == [143.35, 41.13] and round(d["nation"]["accounts"]["payroll"] / 1e9, 2) == 399.79
    court = d["states"]["SP"]["court"]["years"]["2025"]
    assert [round(court[k] / court["member_months"]) for k in ("base", "extras")] == [39_120, 109_491]
    assert round(d["nation"]["congress"]["senators"]["2025"]["allowance"] / 1e6, 1) == 37.2
    assert [round(d["nation"]["federal"][k] / 1e6, 1) for k in ("base", "indemnities")] == [7_715.9, 706.0]


def test_brasilia_and_noronha_have_no_town_hall(built):
    d, at = built
    for code in ("5300108", "2605459"):
        assert all(v[at[code]] is None for part in ("accounts", "staff") for v in d["munis"][part].values()), code
    assert d["places"]["DF"]["accounts"] is None and d["states"]["DF"]["accounts"]["branches"]["courts"] is None


def test_a_city_adds_up_its_municipalities_or_is_unknown(built):
    d, at = built
    several = [c for c in web("cities") if len(c["counties"]) > 1]
    for c in several:
        for part, key in (("accounts", "payroll"), ("staff", "total")):
            got, col = d["places"][c["id"]][part], d["munis"][part][key]
            known = [col[at[g]] for g in c["counties"] if col[at[g]] is not None]
            if col[at[c["id"]]] is None:
                assert got is None, c["name"]
            else:
                assert got[key] == sum(known) and got["covers"] == [len(known), len(c["counties"])], c["name"]


def test_lens_columns_follow_the_detail_file(built):
    d, _ = built
    cols, states = web("munis")["cols"], [s["abbr"] for s in web("world")["states"]]
    a = d["munis"]["accounts"]
    for got, *parts in zip(cols["town_payroll"], a["payroll"], a["retired"], a["survivors"]):
        assert (got is None) == (parts[0] is None) and (got is None or abs(got - payroll.active(dict(zip(("payroll", "retired", "survivors"), parts)))) <= 500)
    assert cols["town_staff"] == d["munis"]["staff"]["total"]
    for i, uf in enumerate(states):
        year = d["states"][uf]["court"]["years"]["2025"]
        want = {round((year["base"] + year["extras"]) / year["member_months"])} if year["comparable"] else {None}
        assert {x for x, s in zip(cols["judge_pay"], cols["state"]) if s == i} == want, uf
    assert [uf for uf in states if not d["states"][uf]["court"]["years"]["2025"]["comparable"]] == ["RR", "PI"]


def test_no_name_or_document_number_leaves_the_raw_files():
    text = (WEB_DATA / "payroll.json").read_text() if (WEB_DATA / "payroll.json").exists() else pytest.skip("payroll.json is not built")
    names = {x["name"] for s in json.loads(text)["states"].values() for x in (s["court"], s["prosecutors"])}
    assert all(n.startswith(("Tribunal", "Ministério")) for n in names)
    for source in ("elected_pay", "munic", "camara", "senado", "siape", "dadosjusbr", "siconfi_payroll"):
        path = INTERIM / f"{source}.json"
        if path.exists():
            assert not any(k in path.read_text().lower() for k in ('"nome"', '"cpf"', '"matricula"', '"servidor"')), source


def test_an_impossible_staff_answer_is_unknown():
    from pipeline.sources.munic import staff
    row = {f"MREH01{i}": v for i, v in enumerate((2, 2, 1, 0, 0, 5), 1)} | {"MREH02": "Não"}
    assert staff(row) is None
    assert staff({**row, "MREH011": 97, "MREH016": 100})["total"] == 100


def test_every_court_month_with_a_proven_error_is_out_of_the_averages():
    if not (INTERIM / "dadosjusbr.json").exists():
        pytest.skip("dadosjusbr not processed")
    bodies = load_interim("dadosjusbr")["bodies"]
    for (body, year), months in dadosjusbr.WRONG.items():
        row = bodies[body]["years"][str(year)]
        assert set(months) == set(row["dropped"]) and not set(months) & set(row["months"]), (body, year)
    assert [b for b, x in bodies.items() for y, r in x["years"].items() if r and r["dropped"] and (b, int(y)) not in dadosjusbr.WRONG] == []


def test_councils_match_their_own_reports():
    """The totals of the published reports (RGF, annex 1, 12 months to December 2025), without the municipal audit court in São Paulo."""
    if not (WEB_DATA / "payroll.json").exists():
        pytest.skip("payroll not built")
    d, codes = json.loads((WEB_DATA / "payroll.json").read_text()), [c["geoid"] for c in json.loads((WEB_DATA / "world.json").read_text())["counties"]]
    council = d["munis"]["council"]
    for code, millions in (("2211001", 114.82), ("3166600", 1.03), ("3550308", 919.74)):
        i = codes.index(code)
        assert round((council["active"][i] + council["retired"][i]) / 1e6, 2) == pytest.approx(millions, abs=0.011), code
    brazil, known = d["places"]["1"]["council"], sum(a is not None for a in council["active"])
    assert brazil["filed"] == 5_493 and brazil["covers"] == [5_481, 5_569] and known == 5_480  # Boa Esperança do Norte is in `extra`
