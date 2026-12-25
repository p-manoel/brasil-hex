"""Points of attention: the rules of wording, and the built file against the figures it is about (skipped until built)."""

import copy
import json
import os

import pytest

from pipeline import __main__ as cli
from pipeline.build import audit
from pipeline.core import corrections
from pipeline.core.paths import WEB_DATA

CASE = {"id": "x", "geoid": "3550308", "uf": "SP", "slot": "council", "rule": "cap", "status": 3, "refused": [], "money": None, "date": "2026-12-24",
        "links": [{"title": "Portal", "title_en": "Portal", "url": "https://exemplo.gov.br/"}], "official": None,
        **{k + s: "texto" for k in (*audit.TEXTS, "expected") for s in ("", "_en")}}
OFFICIAL = {"body": "Tribunal de Contas", "body_en": "Audit court", "date": "2026-05-01", "stage": "decisão, cabe recurso", "stage_en": "ruling, open to appeal",
            "url": "https://www.tce.sp.gov.br/processo/1"}


PROOF = {"text": "texto", "text_en": "text", "title": "Contas", "title_en": "Accounts", "url": "https://exemplo.gov.br/1"}
SUSPICIOUS = {"status": 6, "evidence": [PROOF, {**PROOF, "url": "https://exemplo.gov.br/2"}], "tested": [{"text": "texto", "text_en": "text"}], "unknown": "texto", "unknown_en": "text"}


def broken(**change):
    return audit.problems({**copy.deepcopy(CASE), **change}, {"cap"})


def test_a_sound_case_passes():
    assert broken() == []
    assert broken(status=5, official=OFFICIAL, why="O tribunal apontou desvio de recursos.") == []


@pytest.mark.parametrize("field,text", [("why", "Há indício de fraude."), ("why_en", "Signs of embezzlement."), ("checked", "Possível desvio de verba"),
                                        ("published_en", "a crime"), ("subject", "Corrupção"), ("why_en", "diversion of funds")])
def test_words_of_accusation_need_an_official_finding(field, text):
    assert any("without an official finding" in p for p in broken(**{field: text}))


def test_the_word_is_refused_in_the_title_of_a_source_too():
    assert broken(links=[{"title": "Investigação de fraude", "title_en": "Investigation", "url": "https://exemplo.gov.br/"}])


@pytest.mark.parametrize("change", [{"evidence": [PROOF]}, {"evidence": [PROOF, PROOF]}, {"evidence": [PROOF, {**PROOF, "url": ""}]}, {"tested": []}, {"unknown": ""},
                                    {"why": "Sinal de fraude."}])
def test_a_suspicious_case_needs_two_proofs_and_the_explanations_tested(change):
    assert broken(**SUSPICIOUS) == [] and broken(**{**SUSPICIOUS, **change})


@pytest.mark.parametrize("change", [
    {"status": 5}, {"official": OFFICIAL}, {"status": 5, "official": {**OFFICIAL, "url": "https://jornal.com.br/x"}},
    {"status": 5, "official": {**OFFICIAL, "stage": ""}}, {"status": 0}, {"why_en": ""}, {"expected": "", "expected_en": ""},
    {"links": []}, {"slot": "nowhere"}, {"rule": "other"}, {"refused": ["everything"]}])
def test_what_a_status_needs(change):
    assert broken(**change)


def test_one_case_can_be_of_several_town_halls():
    many = {"geoid": None, "uf": None, "geoids": ["3550308", "3304557"], "each": {g: {"place": "x", "published": "a", "published_en": "b"} for g in ("3550308", "3304557")}}
    assert broken(**many) == [] and broken(**{**many, "each": {}})
    assert broken(**{**many, "uf": "SP"}) and broken(**{**many, "geoids": ["3550308"]}) and broken(**{**many, "slot": None}) and broken(**{**many, "geoids": ["SP", "RJ"]})


def test_a_news_site_is_not_an_official_body():
    assert audit.OFFICIAL.match("https://portal.tcu.gov.br/x") and audit.OFFICIAL.match("https://www.mpmg.mp.br/x") and audit.OFFICIAL.match("https://www.tjsp.jus.br/x")
    assert not audit.OFFICIAL.match("https://g1.globo.com/tcu.gov.br/") and not audit.OFFICIAL.match("https://tcu.gov.br.example.com/")


# --- the review and the built file -----------------------------------------------------------------------------------------

PATH = WEB_DATA / "audit.json"
built = pytest.mark.skipif(not PATH.exists(), reason="audit.json not built")


@built
def test_the_built_file_follows_its_own_rules():
    assert [m for level, m in audit.check(WEB_DATA) if level == "FAIL"] == []


@built
def test_the_built_file_is_the_review():
    review, doc = json.loads(audit.REVIEW.read_text()), json.loads(PATH.read_text())
    assert {c["id"] for c in review["cases"]} == {c["id"] for c in doc["cases"]}
    for c in review["cases"]:
        got = next(x for x in doc["cases"] if x["id"] == c["id"])
        assert {k: got[k] for k in c} == c


@built
def test_every_refused_account_has_a_case():
    review = json.loads(audit.REVIEW.read_text())
    interim = audit.WEB_DATA.parent.parent / "data" / "interim" / "siconfi_payroll.json"
    if not interim.exists():
        pytest.skip("needs data/interim")
    raw = json.loads(interim.read_text())
    doubts = raw.get("data", raw)["doubts"]
    assert set(doubts) <= {c["geoid"] for c in review["cases"] if "payroll" in c["refused"]}


@built
def test_a_refused_value_never_comes_back_as_a_number():
    for c in json.loads(PATH.read_text())["cases"]:
        assert not audit.shown(c, WEB_DATA), c["id"]
        assert isinstance(c["published"], str)


def test_a_correction_and_its_case_must_agree():
    case = {"id": "x", "geoid": "3550308", "refused": []}
    entry = {"figure": "taxes", "geoid": "3550308", "place": "São Paulo/SP", "case": "x", "value": {"iptu": 1}, "why": "y", "source": "Audit court", "url": "https://exemplo.gov.br/"}
    assert audit.disagreements([case], [entry]) == [] and audit.disagreements([{**case, "refused": ["taxes"]}], [{**entry, "value": None}]) == []
    assert audit.disagreements([{**case, "refused": ["taxes"]}], [entry]) and audit.disagreements([case], [{**entry, "value": None}])
    assert audit.disagreements([case], [entry, entry]) and audit.disagreements([], [entry]) and audit.disagreements([case], [{**entry, "source": None}])


def test_pay_the_import_could_not_settle_is_listed_unless_a_case_tells_of_it():
    two = {"pay": None, "month": "2026-11", "seen": [1, 2], "why": "two"}
    pay = {"1": {"mayor": two, "deputy": {"pay": 5}}, "2": {"mayor": two}}
    got = audit.unsettled({"1": {"mayor": [1, 9, 4], "deputy": [5, 5, 1]}, "3": {"mayor": [3, 4, 2]}}, pay, [{"geoid": "2", "refused": ["mayor"]}])
    assert got == {"1": {"mayor": [1, 2, 1, "two"]}, "3": {"mayor": [3, 4, 2]}}


@built
def test_the_map_has_every_corrected_figure():
    """And nothing where the published figure is wrong and the right one is not known."""
    pay, cols = json.loads((WEB_DATA / "payroll.json").read_text())["munis"], json.loads((WEB_DATA / "munis.json").read_text())["cols"]
    areas = json.loads((WEB_DATA / "spending.json").read_text())["munis"]
    at = {c["geoid"]: i for i, c in enumerate(json.loads((WEB_DATA / "world.json").read_text())["counties"])}
    for x in corrections.entries():
        i, v, figure = at[x["geoid"]], x["value"], x["figure"]
        if figure == "areas":
            got, want = areas["all"][i], sum(v.values()) if v else None
        elif figure == corrections.COUNCIL:
            got, want = areas["01"][i], v
        elif figure == "taxes":
            got, want = [cols[k][i] for k in ("iptu", "iss", "itbi")], [v[k] for k in ("iptu", "iss", "itbi")] if v else [None] * 3
        elif figure == "payroll":
            got, want = [pay["accounts"][k][i] for k in ("payroll", "spending", "fixed")], [v.get(k) for k in ("payroll", "spending", "fixed")] if v else [None] * 3
        elif figure in corrections.LINES:
            got, want = pay["accounts"][figure][i], v
        elif figure in (corrections.COUNCIL_PAYROLL, corrections.COUNCIL_RETIRED):
            line = "active" if figure == corrections.COUNCIL_PAYROLL else "retired"
            got, want = pay["council"][line][i], v and v[line]
        elif figure == "staff":
            got, want = pay["staff"]["total"][i], v
        else:
            got, want = (pay["pay"][figure][i] or [None])[0], v
        assert got == want, (x["place"], figure)
    grades = {g for c in json.loads(PATH.read_text())["cases"] if "grade" in c["refused"] for g in c.get("geoids") or [c["geoid"]]}
    assert {"3540200", "1200385", "4102505", "1507953", "4209508"} <= grades and all(cols["credit_grade"][at[g]] is None for g in grades)


@built
def test_a_status_from_three_up_was_read_twice():
    for c in json.loads(audit.REVIEW.read_text())["cases"]:
        assert c["status"] < 3 or c.get("second_reading"), c["id"]


@built
def test_a_change_in_the_review_alone_rebuilds_the_register(tmp_path, monkeypatch):
    review = tmp_path / "audit_br.json"
    review.write_text("{}")
    monkeypatch.setattr(audit, "FILES", [review])
    os.utime(review, (0, 0))
    before = cli.is_stale(audit)
    os.utime(review, (4e9, 4e9))
    assert (before, cli.is_stale(audit)) == (False, True)
