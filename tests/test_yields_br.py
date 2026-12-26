"""Municipal yields: national totals (docs/DATA_CONTRACTS.md) and the 18 test municipalities of docs/history/research/5_domain.md (2.5)."""

import json
from pathlib import Path

import pytest

WEB = Path(__file__).parent.parent / "web" / "data"
pytestmark = pytest.mark.skipif(not (WEB / "munis.json").exists(), reason="web/data not built")

# code: residents | food R$ m, rank | production, rank | gold R$ bn, rank | science | culture | GDP per head | income x 12 | gap | not insured %
CASES = {
    "3550308": ("São Paulo", 11451999, 62, 2213, 831857, 1, 1066.8, 1, 6725, 93824, 93156, 32560, 1.0, 26),
    "3304557": ("Rio de Janeiro", 6211223, 111, 1293, 336217, 2, 418.5, 2, 6377, 52275, 67372, 30184, 0.8, 30),
    "5300108": ("Brasília", 2817381, 2287, 13, 148655, 8, 365.7, 3, 2139, 18734, 129790, 35990, 1.3, 26),
    "1302603": ("Manaus", 2063689, 201, 653, 165719, 5, 127.6, 6, 1054, 6851, 61855, 15416, 1.5, 40),
    "3509502": ("Campinas", 1139047, 170, 821, 103590, 11, 92.0, 11, 1922, 7746, 80741, 32143, 0.9, 22),
    "3548906": ("São Carlos", 254857, 171, 818, 29889, 93, 18.4, 93, 1222, 1280, 72146, 27375, 1.0, 21),
    "5107925": ("Sorriso", 110635, 4271, 2, 12299, 261, 13.7, 129, 0, 444, 124271, 26101, 1.7, 24),
    "1505536": ("Parauapebas", 267836, 238, 533, 31419, 85, 26.4, 57, 6, 774, 98646, 15863, 2.3, 32),
    "3502507": ("Aparecida", 32569, 3, 5418, 2556, 1093, 1.4, 962, 0, 110, 42055, 17625, 0.9, 34),
    "2307304": ("Juazeiro do Norte", 286120, 32, 3280, 23457, 125, 6.5, 257, 98, 1313, 22569, 12263, 0.7, 47),
    "1500602": ("Altamira", 126279, 430, 231, 8361, 403, 3.9, 395, 19, 357, 30788, 14943, 0.8, 48),
    "4108304": ("Foz do Iguaçu", 285415, 121, 1192, 22553, 134, 17.0, 100, 248, 1516, 59469, 22929, 1.0, 29),
    "4110953": ("Itaipulândia", 11485, 149, 964, 1682, 1536, 0.6, 1835, 0, 55, 49349, 18667, 1.0, 22),
    "3146107": ("Ouro Preto", 74821, 31, 3352, 9291, 359, 6.8, 247, 433, 464, 90427, 19337, 1.7, 23),
    "4202008": ("Balneário Camboriú", 139155, 23, 3787, 12297, 262, 9.0, 193, 0, 1501, 64708, 43006, 0.5, 21),
    "3166600": ("Serra da Saudade", 833, 8, 4909, 29, 5568, 0.03, 5569, 0, 5, 30687, 16943, 0.7, 5),
    "3302700": ("Maricá", 197277, 17, 4197, 15050, 215, 134.1, 4, 0, 878, 679714, 20496, 12.1, 34),
    "1507300": ("São Félix do Xingu", 65418, 880, 80, 3408, 872, 2.4, 619, 0, 15, 35954, 11769, 1.1, 65),
}


@pytest.fixture(scope="module")
def data():
    world = json.loads((WEB / "world.json").read_text())
    munis = json.loads((WEB / "munis.json").read_text())
    return {c["geoid"]: i for i, c in enumerate(world["counties"])}, munis["cols"], munis, world


def rank(col, i):
    return 1 + sum(v > col[i] for v in col)


@pytest.mark.parametrize("code", CASES, ids=[c[0] for c in CASES.values()])
def test_municipality(data, code):
    index, m, _, world = data
    name, people, food, food_rank, prod, prod_rank, gold, gold_rank, sci, cult, per_head, income, gap, uninsured = CASES[code]
    i = index[code]
    assert world["counties"][i]["name"] == name
    assert m["population"][i] == people
    assert m["y_food"][i] / 1e6 == pytest.approx(food, abs=0.51) and rank(m["y_food"], i) == food_rank
    assert m["y_production"][i] == prod and rank(m["y_production"], i) == prod_rank
    assert m["y_gold"][i] / 1e9 == pytest.approx(gold, abs=0.051) and rank(m["y_gold"], i) == gold_rank
    assert m["y_culture"][i] == cult
    assert m["y_science"][i] == pytest.approx(sci, abs=max(1, 0.005 * sci))  # CAPES was recounted per person after the report
    assert m["gdp_pc"][i] == pytest.approx(per_head, abs=1)
    assert m["income_pc"][i] * 12 == pytest.approx(income, abs=1)
    assert m["gap"][i] == pytest.approx(gap, abs=0.056)
    assert round(100 * m["uninsured_workers"][i] / m["workers"][i]) == uninsured


def test_national_totals(data):
    _, m, _, _ = data
    total = {k: sum(m[f"y_{k}"]) for k in ("food", "production", "gold", "science", "culture", "faith")}
    assert total["food"] == pytest.approx(591.1e9, rel=1e-3)
    assert total["production"] == pytest.approx(17.23e6, rel=1e-3)
    assert total["gold"] == pytest.approx(10.94e12, rel=1e-3)
    assert (total["science"], total["culture"], total["faith"]) == (78977, 862564, 215537)
    assert sum(m["population"]) == 203080756 and sum(m["pop2010"]) == 190755799


def test_gap_flags(data):
    index, m, _, _ = data
    flagged = [i for i, r in enumerate(m["gap_reason"]) if r]
    assert len(flagged) == 306
    assert all(m["gap"][i] >= 1.99 for i in flagged) and {m["gap_reason"][i] for i in flagged} == {"farm", "industry", "offices"}
    assert m["gap_reason"][index["3302700"]] == "industry" and m["gap_reason"][index["3550308"]] is None


def test_shape_and_parts_of_a_whole(data):
    _, m, doc, world = data
    n = len(world["counties"])
    assert n == 5570 and all(len(v) == n for v in m.values())
    assert [f["key"] for f in doc["fields"]] == list(m)
    assert all(f["label"] and f["label_en"] and f["basis"] in ("residence", "workplace", "territory") for f in doc["fields"])
    for part, whole in (("uninsured_workers", "workers"), ("degree", "adults25"), ("literate", "pop15"), ("sewage", "households"),
                        ("internet", "net_homes"), ("commute_long", "commuters")):
        assert all(0 <= a <= b for a, b in zip(m[part], m[whole])), part
    rel = [k for k in m if k.startswith("rel_") and k != "rel_total"]
    assert all(sum(m[k][i] for k in rel) <= m["rel_total"][i] + 3 for i in range(n))  # sample estimates are rounded one by one
    assert all(world["owner"][c] == s for c, s in zip(m["cell"], m["state"]))


def test_hidden_values_are_null_never_zero(data):
    more = json.loads((WEB / "munis_more.json").read_text())["cols"]
    assert more["f_mining"].count(None) == 1713 and 0 in more["f_mining"]
    known = [v for v in more["f_mining"] if v is not None]
    assert sum(known) < 262_852  # Brazil's own figure (divisions 05-09): the municipal sum is a lower bound


def test_nation_and_states_are_sums(data):
    _, m, _, world = data
    nation = json.loads((WEB / "nation.json").read_text())
    states = json.loads((WEB / "states.json").read_text())
    assert [y["key"] for y in nation["yields"]] == ["food", "production", "gold", "science", "culture", "faith"]
    for k in ("food", "production", "gold", "science", "culture", "faith"):
        assert nation["nation"]["yields"][k] == sum(s["yields"][k] for s in states) == sum(m[f"y_{k}"])
        assert sorted(s["ranks"][k] for s in states) == list(range(1, 28))
    assert [s["fips"] for s in states] == [s["fips"] for s in world["states"]]
    assert sum(len(s["neighbors"]) for s in states) == 2 * 51
    assert all(i in states[j]["neighbors"] for i, s in enumerate(states) for j in s["neighbors"])
    assert nation["nation"]["informality"] == pytest.approx(sum(m["uninsured_workers"]) / sum(m["workers"]), abs=1e-4)


def test_nation_and_states_use_published_figures(data):
    """Formal jobs by sector and area come from IBGE's own rows, not from sums that miss withheld cells and big lagoons."""
    _, m, _, _ = data
    nation = json.loads((WEB / "nation.json").read_text())
    states = {s["abbr"]: s for s in json.loads((WEB / "states.json").read_text())}
    n = nation["nation"]
    assert n["formal_lower"] == [] and sum(n["formal_jobs"].values()) == n["formal_total"] == 54_211_264
    assert n["formal_jobs"]["mining"] == 262_852 and n["formal_jobs"]["public_admin"] == 8_743_662
    assert {k for s in states.values() for k in s["formal_lower"]} == {"mining", "electricity", "international"}
    assert n["area_km2"] == 8_510_417.8 and states["RS"]["area_km2"] == 281_707.2
    assert n["area_km2"] - sum(m["area_km2"]) == pytest.approx(13_086, abs=1)
    assert sum(s["area_km2"] for s in states.values()) == pytest.approx(n["area_km2"], abs=2)
    assert "lagoas" in nation["notes"]["area_km2"] and "lagoons" in nation["notes"]["area_km2_en"]


def test_new_municipality_travels_with_its_values(data):
    """Boa Esperança do Norte is in no column; its own rows are in `extra` and in the totals of Brazil and Mato Grosso."""
    _, m, doc, _ = data
    more = json.loads((WEB / "munis_more.json").read_text())["cols"]
    nation = json.loads((WEB / "nation.json").read_text())["nation"]
    mt = next(s for s in json.loads((WEB / "states.json").read_text()) if s["abbr"] == "MT")
    e = doc["extra"][0]
    v = e["values"]
    assert (v["bolsa_familias"], v["crop_soy"], v["crop_maize"], v["herd_cattle"]) == (125, 972_000, 1_344_000, 51_001)
    assert "demais dados" not in e["note"] and "other data" not in e["note_en"]
    cols = {**m, **more}
    assert [v.pop(f"ideb_{k}") for k in ("early", "late", "high")] == [6.7, 5.0, 4.5]  # scores: in no total
    assert [v.pop(k) for k in ("voters", "turnout", "pres_13", "pres_22")] == [4325, 3331, 945, 2353]  # in Mato Grosso's and Brazil's votes, not in `survey`
    assert [v.pop(k) for k in ("fed_lead", "fed_share", "gov_lead", "gov_share")] == [6, 33, 6, 72]  # its own leaders: in no total
    new = ("transport_deaths", "births", "infant_deaths", "doctors", "dengue_2024", "dengue_2025", "fpm", "fundeb", "child_literacy")
    assert [v.pop(k) for k in new] == [None, 18, 0, 15, None, 2, 12_805_598, None, 87]  # in no total either
    assert [v.pop(k) for k in ("iptu", "iss", "itbi", "federal_tax", "icms_pc")] == [207_134, 2_455_778, 6_848_738, 12_681_417, None]  # nor these
    assert [v.pop(k) for k in ("credit_grade", "town_debt", "town_revenue", "spend_share", "cash_share", "jobs_net", "amendments")] == [None] * 5 + [93, 309_366]  # in jobs_balance and amendments
    assert [v.pop(k) for k in ("temp", "warm", "cold", "rain")] == [23.7, 31.9, 12.9, 1817]  # its own seat
    assert [v.pop(k) for k in ("enrol_public", "full_time_public", "net_4g", "net_5g")] == [1735, 1, None, None]  # schools: in the national share; Anatel has no row for it
    assert [v.pop(k) for k in ("water_in", "water_lost", "water_used", "sewage_treated")] == [269.7, 27.73, 231.23, 0]  # the nation has the ministry's row
    assert v.pop("prison_crowding") is None and v.pop("gov_votes") is None and v.pop("judge_pay") is None and v.pop("approval") is None  # figures of the state
    assert [v.pop(k) for k in ("favela", "labour_force", "unemployed", "floods", "public_schools", "schools_offline")] == [None] * 4 + [7, 0]  # schools: in the national share
    assert v.pop("town_staff") == 115  # in payroll.json's totals
    assert [v.pop(k) for k in ("federal_town", "bolsa_paid", "future_temp", "future_warm", "future_rain", "future_dry", "future_agree")] == [13_365_973, 48_405, 2.32, 3.36, -1.4, None, 0.71]
    nothing = ("royalties", "garimpo_ha", "mined_ha", "inss_paid", "federal_money", "fiscal_return", "exports", "poor", "very_poor", "income_base", "border", "border_line", "twin", "units", "defence")
    assert not any(v.pop(k) for k in nothing)  # no source has a row for it
    assert [v.pop(k) for k in ("bolsa_people", "bpc")] == [422, 41]  # in the social totals
    social = ("pdm_students", "pdm_paid", "mcmv_subsidised", "mcmv_pending", "mcmv", "quilombola", "formal_total", "age_15")
    assert [v.pop(k) for k in social] == [None] * len(social)  # no row in those files
    everyday = ("rural_credit", "pronaf", "dropout", "dropout_primary", "crashes", "crash_deaths", "crash_serious", "outage_hours", "outage_times", "outage_hours_all", "women_violence", "women", "femicides", "foreigners")
    assert [v.pop(k) for k in everyday] == [146_040_368, 2_763_135, 0, 0.2] + [None] * 10  # credit and dropout have a row of its own, in no total
    v.pop("town_payroll")  # its first accounts, if it sent any: in payroll.json's totals
    for key, x in v.items():
        assert nation["survey"][key] == pytest.approx(sum(y or 0 for y in cols[key]) + x, rel=1e-4), key
        here = sum(y or 0 for y, s in zip(cols[key], m["state"]) if s == [w["abbr"] for w in data[3]["states"]].index("MT"))
        assert mt["survey"][key] == pytest.approx(here + x, rel=1e-3), key
    assert nation["survey"]["crop_beans"] == 2_939_827


def test_commuters_text_says_only_what_the_table_says(data):
    f = next(f for f in data[2]["fields"] if f["key"] == "commuters")
    assert "três dias" not in f["description"] and "three days" not in f["description_en"] and "fora do domicílio" in f["description"]


def test_science_text_does_not_promise_distinct_people():
    y = next(y for y in json.loads((WEB / "nation.json").read_text())["yields"] if y["key"] == "science")
    assert "conta nos dois" in y["description"] and "counts in both" in y["description_en"]
