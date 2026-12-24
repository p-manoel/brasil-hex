"""TSE elections: parsing rules, and checks on the built files against TSE's published totals (skipped until built)."""

import json

import pytest

from pipeline.core.paths import WEB_DATA
from pipeline.build.votes import PRODUCES
from pipeline.build.yields import PARTIES
from pipeline.sources import tse
from pipeline.sources import tse_votes as votes


def row(**k):
    return {"SG_UF": "SP", "CD_MUNICIPIO": "71072", "NM_MUNICIPIO": "SÃO PAULO", "NR_TURNO": "2", "DS_CARGO": "Presidente", **k}


def test_places_match_by_state_and_name_and_an_unknown_name_stops():
    codes = {("SP", "SAOPAULO"): "3550308", ("RN", "JANUARIOCICCO"): "2405306"}
    got = tse.places([row(CD_MUNICIPIO="071072"), row(), row(SG_UF="RN", CD_MUNICIPIO="17", NM_MUNICIPIO="BOA SAÚDE"), row(SG_UF="ZZ", NM_MUNICIPIO="LISBOA")], codes)
    assert got == {"71072": "3550308", "17": "2405306"}
    with pytest.raises(ValueError, match="unknown municipality"):
        tse.places([row(NM_MUNICIPIO="ATLÂNTIDA")], codes)


def test_runoff_adds_zones_and_keeps_votes_abroad_out_of_the_municipalities():
    ibge = {"71072": "3550308"}
    turnout = [row(QT_APTOS="10", QT_COMPARECIMENTO="8", QT_TOTAL_VOTOS_VALIDOS="7"), row(QT_APTOS="5", QT_COMPARECIMENTO="5", QT_TOTAL_VOTOS_VALIDOS="5"),
               row(NR_TURNO="1", QT_APTOS="99", QT_COMPARECIMENTO="99", QT_TOTAL_VOTOS_VALIDOS="99"),
               row(SG_UF="ZZ", CD_MUNICIPIO="1", QT_APTOS="3", QT_COMPARECIMENTO="2", QT_TOTAL_VOTOS_VALIDOS="2")]
    votes = [row(NR_CANDIDATO="13", QT_VOTOS_NOMINAIS_VALIDOS="4"), row(NR_CANDIDATO="13", QT_VOTOS_NOMINAIS_VALIDOS="1"), row(NR_CANDIDATO="22", QT_VOTOS_NOMINAIS_VALIDOS="7"),
             row(SG_UF="ZZ", CD_MUNICIPIO="1", NR_CANDIDATO="22", QT_VOTOS_NOMINAIS_VALIDOS="2")]
    muni, total = tse.runoff(turnout, votes, ibge)
    assert muni == {"3550308": {"voters": 15, "turnout": 13, "13": 5, "22": 7}}
    assert total == {"1": {"voters": 18, "turnout": 15, "13": 5, "22": 9}, "35": muni["3550308"]}
    with pytest.raises(ValueError, match="do not add up"):
        tse.runoff(turnout, votes[1:], ibge)


PLACE = {"71072": "3550308"}


def vote(office, sq, name, party, votes, result, date="04/10/2026", rnd="1", place="71072", uf="SP"):
    return [uf, rnd, office, place, sq, "10", name, party, str(votes), result, date]


def test_votes_add_zones_and_mark_only_the_elected():
    got = votes.tally([vote("Deputado Federal", "1", "ANA", "X", 4, "ELEITO POR QP"), vote("Deputado Federal", "1", "ANA", "X", 3, "ELEITO POR QP"),
                       vote("Deputado Federal", "2", "BIA", "X", 2, "SUPLENTE"), vote("Senador", "3", "CAIO", "Y", 9, "NÃO ELEITO"),
                       vote("Presidente", "4", "DUDA", "Y", 9, "ELEITO"), vote("Governador", "5", "EVA", "Y", 1, "ELEITO", rnd="2", uf="ZZ")], PLACE)
    assert got == {"people": [["Ana", "X", "fed", True], ["Bia", "X", "fed", False], ["Caio", "Y", "sen", False]],
                   "muni": {"3550308": {"fed": {0: 7, 1: 2}, "sen": {2: 9}}}}


def test_party_votes_include_the_party_line_and_keep_appeals_apart():
    row_ = lambda office, own, legend, appeal: ["SP", "1", office, "71072", "X", str(own), str(legend), str(appeal)]  # noqa: E731
    got = votes.party_tally([row_("Deputado Federal", 5, 2, 0), row_("Deputado Federal", 1, 0, 3), row_("Senador", 9, 0, 0)], PLACE)
    assert got == {"muni": {"3550308": {"fed": {"X": 8}}}, "annulled": {"fed": 3}}


def test_the_last_mayor_and_council_elected_win():
    m = lambda name, date, result="ELEITO", rnd="1", n=5: vote("Prefeito", name, name, "X", n, result, date, rnd)  # noqa: E731
    c = lambda name, date, result, n: vote("Vereador", name, name, "X", n, result, date)  # noqa: E731
    mayors, councils = votes.municipal([
        m("ANA", "06/10/2024", "2º TURNO"), m("ANA", "27/10/2024", rnd="2"), m("ZÉ DA SILVA", "12/04/2026", n=4), m("BIA", "12/04/2026", "NÃO ELEITO", n=3),
        m("GIL", "20/05/2026", "NÃO ELEITO"),  # a vote that elected nobody
        c("EVA", "06/10/2024", "ELEITO POR QP", 2), c("IVO", "06/10/2024", "ELEITO POR MÉDIA", 6), c("LIA", "06/10/2024", "SUPLENTE", 9)], PLACE)
    assert mayors == {"3550308": {"date": "2026-04-12", "round": 1, "votes": [["Zé da Silva", "X", 4, True], ["Bia", "X", 3, False]]}}
    assert councils == {"3550308": {"date": "2024-10-06", "elected": [["Ivo", "X", 6], ["Eva", "X", 2]]}}
    assert [tse.person(n) for n in ("JHC", "DR. FURLAN", "ELMANO DE FREITAS", "DA LUZ", "ANA-MARIA")] == ["JHC", "Dr. Furlan", "Elmano de Freitas", "Da Luz", "Ana-Maria"]


@pytest.fixture(scope="module")
def web():
    names = ("world", "munis", "nation", "states", "cities")
    if not all((WEB_DATA / f"{n}.json").exists() for n in names):
        pytest.skip("web/data is not built")
    return {n: json.loads((WEB_DATA / f"{n}.json").read_text()) for n in names}


KEYS = ("voters", "turnout", "pres_13", "pres_22")


def flat(e):
    return [e["voters"], e["turnout"], e["votes"]["13"], e["votes"]["22"]]


def test_published_totals(web):
    """Read from TSE's results site (resultados.tse.jus.br), a different system from the open data files."""
    assert flat(web["nation"]["nation"]["election"]) == [158_745_502, 128_236_074, 64_256_232, 59_826_041]
    assert flat(next(s for s in web["states"] if s["abbr"] == "SP")["election"]) == [34_123_591, 27_364_389, 12_119_274, 14_139_178]


def test_states_and_cities_add_up_their_municipalities(web):
    codes = [c["geoid"] for c in web["world"]["counties"]]
    at = {c: i for i, c in enumerate(codes)}
    cols = web["munis"]["cols"]
    extra = web["munis"]["extra"][0]["values"]
    assert not any(v is None for k in KEYS for v in cols[k])
    for s in web["states"]:
        new = [extra[k] if s["abbr"] == "MT" else 0 for k in KEYS]
        assert flat(s["election"]) == [sum(v for v, c in zip(cols[k], codes) if c[:2] == s["fips"]) + x for k, x in zip(KEYS, new)], s["abbr"]
    for c in web["cities"]:
        assert flat(c["election"]) == [sum(cols[k][at[g]] for g in c["counties"]) for k in KEYS], c["name"]
    assert all(a + b <= t <= v for v, t, a, b in zip(*(cols[k] for k in KEYS)))


@pytest.fixture(scope="module")
def files():
    if not all((WEB_DATA / n).exists() for n in PRODUCES):
        pytest.skip("web/data is not built")
    return {d["uf"]: d for d in (json.loads((WEB_DATA / n).read_text()) for n in PRODUCES)}


def test_everybody_elected_is_there(web, files):
    """513 deputies, 54 senators, 1,059 in the state assemblies: the seats the constitution sets. Mayors: all but Brasília, Noronha and 13 with nobody elected."""
    assert sum(len(f["state"]["fed"][1]) for f in files.values()) == 513
    assert sum(len(f["state"]["loc"][1]) for f in files.values()) == 1059
    assert (len(files["SP"]["state"]["fed"][1]), len(files["SP"]["state"]["loc"][1]), len(files["AC"]["state"]["fed"][1])) == (70, 94, 8)
    assert all(sum(f["people"][i][2] for i, _ in f["state"]["sen"][1]) == 2 for f in files.values())
    munis = {c: m for f in files.values() for c, m in f["munis"].items()}
    codes = {c["geoid"] for c in web["world"]["counties"]}
    none = {c for c in codes if "mayor" not in munis[c]}
    assert set(munis) == codes | {"5101837"} and {"5300108", "2605459"} <= none and len(none) == 15
    assert munis["4303103"]["mayor"]["date"] == "2026-04-12" and len(munis["3550308"]["council"]["elected"]) == 55
    c = web["nation"]["congress"]
    assert (sum(x[1] for x in c["fed"]), sum(x[1] for x in c["sen"])) == (513, 54)
    for s in web["states"]:
        f = files[s["abbr"]]
        i = f["state"].get("gov2", f["state"]["gov1"])[1][0][0]
        assert f["people"][i] == [s["governor"]["name"], s["governor"]["party"], 1]


def test_published_race_totals(files):
    """Valid votes read from TSE's results site, race by race."""
    assert files["AC"]["state"]["gov2"][0] == 411_743 and files["AC"]["state"]["sen"][0] == 730_058
    assert files["AC"]["state"]["fed"][0] == 448_322 + 14_163  # candidates + party line


def test_cities_add_up_their_municipalities(web, files):
    several = [c for c in web["cities"] if len(c["counties"]) > 1]
    munis = {c: (u, m) for u, f in files.items() for c, m in f["munis"].items()}
    assert {c for f in files.values() for c in f["cities"]} == {c["id"] for c in several}
    for c in several:
        x = files[c["states"][0]]["cities"][c["id"]]
        for race in ("pres1", "fed", *(("gov1", "sen", "loc") if len(c["states"]) == 1 else ())):
            assert x[race][0] == sum(munis[g][1][race][0] for g in c["counties"]), (c["name"], race)
        assert len(c["states"]) == 1 or not {"gov1", "sen", "loc"} & set(x)


def test_party_lens_columns_match_the_files(web, files):
    cols, names = web["munis"]["cols"], [p for p, _ in PARTIES]
    munis = {c: m for f in files.values() for c, m in f["munis"].items()}
    for i, c in enumerate(web["world"]["counties"]):
        m = munis[c["geoid"]]
        party, n = m["fed_parties"][0]
        ties = {p if p in names else "OUTROS" for p, v in m["fed_parties"] if v == n}
        assert names[cols["fed_lead"][i]] in ties and cols["fed_share"][i] == round(100 * n / m["fed"][0]), c["name"]


def test_only_public_columns_of_the_candidate_register_are_stored():
    f = tse.Tse().raw_dir / "governors.csv"
    if not f.exists():
        pytest.skip("not downloaded")
    assert f.read_text(encoding="latin-1").splitlines()[0].split(";") == tse.KEEP
    assert not any(k.startswith(("NR_CPF", "DS_EMAIL", "DT_NASC", "NR_TITULO")) for k in tse.KEEP)
