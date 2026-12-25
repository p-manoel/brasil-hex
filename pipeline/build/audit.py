"""Points of attention: public-money figures that looked odd, with what the review of each one found.

The review itself is `pipeline/data/audit_br.json`, written by hand: figures picked by written rules, investigated one by one, and read a second
time by someone who tried to refute them. This module checks its rules of wording, places each case on the map and writes `audit.json`:
- a status says what was proven and no more (STATUSES); only 5 may use the words in ACCUSING, and it needs the body's own document;
- 6 (suspicious) needs two pieces of evidence with links and the ordinary explanations that were tested; it speaks of a value or a payment, never a person;
- `refused` lists what an import left out for this case (REFUSED). The published value is text here, never a number, so nothing can add it back to
  a total, and check() fails if the map has a figure there after all;
- a figure that an import replaced is in pipeline/data/corrections_br.json with the official document that has the right one. The case it names gets `corrected`, and
  the build stops if the two disagree (`disagreements`);
- `misread`: the source has two amounts for one office and the map's reading may have picked the wrong one. The panel gives both, and nothing is held against the town;
- `geoids`: one case for several town halls with the same problem. It has no mark on the map, and the panel of each of them shows it, with its own figure (`each`);
- no name of a person, in any field.
"""

from __future__ import annotations

import json
import re
from collections import Counter
from functools import cache
from pathlib import Path

from ..core import corrections
from ..core.paths import ROOT, WEB_DATA
from ..core.store import load_interim, write_web
from ..sources._resource_util import UFS
from ..sources.capag import SHORT
from ..sources.siconfi_areas import COUNCIL as COUNCIL_AREA
from .cities import STATE_CAPITALS
from .resources import Places

REQUIRES = ["_world", "ibge_malhas", "ibge_sedes", "siconfi_payroll", "siconfi_councils", "siconfi_areas", "elected_pay", "capag", "cities.json", "world.json", "spending.json", "payroll.json"]
PRODUCES = ["audit.json"]
REVIEW = ROOT / "pipeline" / "data" / "audit_br.json"
FILES = [REVIEW, corrections.FILE]  # a change in the review alone must rebuild the register

STATUSES = [
    {"id": 1, "name": "Explicado", "name_en": "Explained", "color": "#6f8f7a",
     "description": "Há um motivo documentado. Fica registrado, sem aviso no mapa.",
     "description_en": "There is a documented reason. It stays on record, with no warning on the map."},
    {"id": 2, "name": "Erro de preenchimento comprovado", "name_en": "Filing error, proven", "color": "#3f86b8",
     "description": "Outra fonte oficial, ou o próprio arquivo, mostra que o valor está errado. O caso traz o certo, quando se sabe.",
     "description_en": "Another official source, or the file itself, shows that the figure is wrong. The case gives the right one, when it is known."},
    {"id": 6, "name": "Suspeito: há indícios de irregularidade", "name_en": "Suspicious: signs of irregularity", "color": "#d6417b",
     "description": "Pelo menos duas provas independentes apontam para mau uso, e as explicações comuns foram testadas e não servem. Nenhum órgão oficial confirmou, até onde achamos.",
     "description_en": "At least two independent pieces of evidence point to misuse, and the ordinary explanations were tested and do not fit. No official body has confirmed it, as far as we found."},
    {"id": 3, "name": "Acima de um limite legal", "name_en": "Over a legal limit", "color": "#d9822b",
     "description": "O valor publicado passa de um limite da lei. O caso diz qual, e o que o arquivo não mostra.",
     "description_en": "The published figure is over a limit in law. The case says which one, and what the file does not show."},
    {"id": 4, "name": "Sem explicação, vale conferir", "name_en": "Unexplained, worth checking", "color": "#a06cc4",
     "description": "Não achamos explicação. O caso diz onde procuramos.",
     "description_en": "We found no explanation. The case says where we looked."},
    {"id": 5, "name": "Achado de um órgão oficial", "name_en": "Finding by an official body", "color": "#b8322a",
     "description": "Tribunal de contas, controladoria, Ministério Público, polícia ou Justiça se manifestou. O caso diz quem, quando e em que fase está.",
     "description_en": "An audit court, comptroller, public prosecutor, police or court has spoken. The case says who, when and at what stage it is."},
]
SHORT_COUNCIL = 1.1  # a council's own payroll this many times what the town says it spent in all: a case has to say why
# Where a panel shows the case (web/js/ui/audit.js); None: only in the state's list and the Almanac.
SLOTS = ("areas", "taxes", "cash", "town", "council", "transfers", "works", "courts", "government", None)
TEXTS = ("place", "subject", "period", "published", "why", "checked")  # each with its `_en`
REFUSED = ("mayor", "deputy", "councillor", "payroll", "staff", "taxes", "areas", "area", "council_payroll", "council_retired", "grade", "revenue", "line", "months")  # `line`: one line of the accounts; `area`: one area of spending; `months`: months of a court
ACCUSING = re.compile(r"fraud|desvio de|desviad|desviar|\bcrim|corrup|peculat|lavagem de|embezzl|diver(?:t|sion)|misappropriat|launder", re.I)
OFFICIAL = re.compile(r"^https?://(?:[\w-]+\.)*(?:gov|jus|leg|mp|tc|def)\.br(?::\d+)?/")
NOTE = ("Valores de dinheiro público que passaram de um limite, fugiram do comum ou não batem com outra fonte, conferidos um a um. Casos já "
        "explicados não têm marca. A marca fica na sede do município; a de um órgão estadual, na capital.")
NOTE_EN = ("Public-money figures that passed a limit, were far from the usual or disagree with another source, checked one by one. Explained "
           "cases have no mark. The mark is at the municipality's seat; for a state body, at the state capital.")


def problems(case: dict, rules: set[str]) -> list[str]:
    """What is wrong with one case of the review; [] when nothing."""
    out = [f"no {k}{s}" for k in TEXTS for s in ("", "_en") if not str(case.get(k + s) or "").strip()]
    if case.get("status") not in range(1, 7):
        out.append("status is not 1 to 6")
    if case.get("slot") not in SLOTS:
        out.append(f"unknown slot {case.get('slot')}")
    if not set(case.get("refused") or []) <= set(REFUSED):
        out.append(f"unknown refused figure {case['refused']}")
    if case.get("geoids") is not None and (case.get("geoid") or case.get("uf") or not case.get("slot") or len(set(case["geoids"])) < 2 or not all(re.fullmatch(r"\d{7}", g) for g in case["geoids"])):
        out.append("a case of several town halls needs their codes and a slot, and no geoid or uf")
    if case.get("geoids") and (set(case.get("each") or {}) != set(case["geoids"]) or any(not all(x.get(k) for k in ("place", "published", "published_en")) for x in case["each"].values())):
        out.append("a case of several town halls needs what was published for each")
    if case.get("rule") not in rules:
        out.append(f"unknown rule {case.get('rule')}")
    if bool(case.get("expected")) != bool(case.get("expected_en")):
        out.append("expected in one language only")
    if case.get("status") in (2, 3) and not case.get("expected"):
        out.append("a filing error or a limit needs the expected figure")
    if case.get("misread") and not case.get("expected"):
        out.append("two published amounts need a note on which one fits the office")
    if not case.get("links") or any(not (x.get("title") and x.get("title_en") and str(x.get("url", "")).startswith("http")) for x in case.get("links") or []):
        out.append("a source without title or link")
    if case.get("status") == 6:
        proofs, tested = case.get("evidence") or [], case.get("tested") or []
        if len({x.get("url") for x in proofs if str(x.get("url", "")).startswith("http") and all(x.get(k) for k in ("text", "text_en", "title", "title_en"))}) < 2:
            out.append("a suspicious case needs two pieces of evidence with different links")
        if not tested or any(not (x.get("text") and x.get("text_en")) for x in tested):
            out.append("a suspicious case needs the ordinary explanations that were tested")
        if not (case.get("unknown") and case.get("unknown_en")):
            out.append("a suspicious case must say what is still unknown")
    o = case.get("official")
    if (case.get("status") == 5) != bool(o):
        out.append("status 5 and an official finding go together")
    if o and not (OFFICIAL.match(o.get("url", "")) and all(o.get(k) for k in ("body", "body_en", "date", "stage", "stage_en"))):
        out.append("an official finding needs the body, the date, the stage and the link to the body's own site")
    if case.get("status") != 5 and (m := ACCUSING.search(json.dumps(case, ensure_ascii=False))):
        out.append(f"the word '{m.group(0)}' without an official finding")
    return out


def shown(case: dict, web_dir: Path) -> bool:
    """Whether the map has a figure that the case calls refused."""
    fields = set(case.get("refused") or []) - {"line", "area", "months"}
    if not fields:
        return False
    munis, pay = _munis(web_dir)
    at = [munis["geoid"].get(g) for g in case.get("geoids") or [case["geoid"]]]
    col = {"grade": lambda: munis["grade"], "revenue": lambda: munis["revenue"], "payroll": lambda: pay["accounts"]["payroll"], "staff": lambda: pay["staff"]["total"], "taxes": lambda: munis["iptu"], "areas": lambda: munis["areas"], "council_payroll": lambda: pay["council"]["active"], "council_retired": lambda: pay["council"]["retired"]}
    return any((col[f]() if f in col else pay["pay"][f])[i] is not None for f in fields for i in at if i is not None)


@cache
def _munis(web_dir: Path) -> tuple[dict, dict]:
    cols, world = json.loads((web_dir / "munis.json").read_text())["cols"], json.loads((web_dir / "world.json").read_text())
    return {"geoid": {c["geoid"]: i for i, c in enumerate(world["counties"])}, "iptu": cols["iptu"], "grade": cols["credit_grade"], "revenue": cols["town_revenue"],
            "areas": json.loads((web_dir / "spending.json").read_text())["munis"]["all"]}, json.loads((web_dir / "payroll.json").read_text())["munis"]


def disagreements(cases: list[dict], entries: list[dict]) -> list[str]:
    """Corrections whose case does not exist, or still says the figure was left out, or does not say it. One figure of a town may be corrected once."""
    by, out = {c["id"]: c for c in cases}, [f"{k[1]} {k[0]}: corrected twice" for k, n in Counter((x["figure"], x["geoid"]) for x in entries).items() if n > 1]
    for x in entries:
        case, figure = by.get(x["case"]), "line" if x["figure"] in corrections.LINES else "area" if x["figure"] == corrections.COUNCIL else x["figure"]
        if x["figure"] not in corrections.FIGURES or not case or x["geoid"] not in (case.get("geoids") or [case["geoid"]]):
            out.append(f"{x['place']} {x['figure']}: no case {x['case']} of that town")
        elif (x["value"] is None) != (figure in case["refused"]):
            out.append(f"{x['case']}: {figure} is {'left out' if x['value'] is None else 'corrected'}, and the case does not say so")
        if x["value"] is not None and not (x["source"] and str(x["url"]).startswith("http")):
            out.append(f"{x['place']} {x['figure']}: a value without its source")
    return out


def unsettled(review: dict, pay: dict, cases: list[dict]) -> dict:
    """{municipality: {office: [lowest, highest, months, why?]}}: the review's list, without the offices that have a value now and with the ones
    the import could not settle ("two" amounts, or a "page" that does not show the pay), unless a case tells of it."""
    told = {(c["geoid"], f) for c in cases for f in c["refused"]}
    out = {g: {o: v for o, v in row.items() if not (pay.get(g, {}).get(o) or {}).get("pay")} for g, row in review.items()}
    for g, row in pay.items():
        for office, p in row.items():
            if p and p["pay"] is None:
                out.setdefault(g, {}).pop(office, None)
                if (g, office) not in told:
                    out[g][office] = [p["seen"][0], p["seen"][-1], 1, p["why"]]
    return {g: row for g, row in sorted(out.items()) if row}


def build() -> None:
    review, places = json.loads(REVIEW.read_text()), Places()
    rules = {r["id"] for r in review["rules"]}
    bad = [f"{c['id']}: {'; '.join(p)}" for c in review["cases"] if (p := problems(c, rules))]
    ids = Counter(c["id"] for c in review["cases"])
    bad += [f"{i}: repeated" for i, n in ids.items() if n > 1]
    if missing := sorted(set(load_interim("siconfi_payroll")["doubts"]) - {c["geoid"] for c in review["cases"] if "payroll" in (c.get("refused") or [])}):
        bad.append(f"payroll refused without a case: {', '.join(missing)}")
    areas = load_interim("siconfi_areas")
    for figure, codes in (("areas", areas["doubts"]), ("area", areas["negative"])):
        if missing := sorted(set(codes) - {g for c in review["cases"] if figure in (c.get("refused") or []) for g in c.get("geoids") or [c["geoid"]]}):
            bad.append(f"spending by area refused without a case ({figure}): {', '.join(missing)}")
    refused = lambda k: {g for c in review["cases"] if k in (c.get("refused") or []) for g in c.get("geoids") or [c["geoid"]]}  # noqa: E731
    councils, spent = load_interim("siconfi_councils")["muni"], load_interim("siconfi_areas")["muni"]
    told = {g for c in review["cases"] if c["rule"] == "council_payroll" for g in c.get("geoids") or [c["geoid"]]}
    if missing := sorted(c for c, r in councils.items() if c not in told and r["pay"] and spent.get(c) and spent[c][COUNCIL_AREA] and r["pay"]["active"] > SHORT_COUNCIL * spent[c][COUNCIL_AREA]):
        bad.append(f"the council spends less than its own payroll, the map shows both and no case says so: {', '.join(missing)}")
    capag = load_interim("capag")["muni"]
    if missing := sorted({c for c, r in capag.items() if r["why"] == "withheld"} - refused("grade")) + sorted(set(SHORT) - refused("revenue")):
        bad.append(f"credit grade or revenue left out without a case: {', '.join(missing)}")
    entries, pay = corrections.entries(), load_interim("elected_pay")["muni"]
    bad += disagreements(review["cases"], entries)
    loose = unsettled(review["unsettled"], pay, review["cases"])
    bad += [f"{g} {o}: pay outside the limits without a case" for g, row in loose.items() for o, v in row.items() if v[3:] and v[3] not in ("two", "page")]
    if bad:
        raise ValueError("audit_br.json:\n  " + "\n  ".join(bad))
    cases, capital = [], {UFS[code[:2]]: code for code in STATE_CAPITALS.values()}
    for c in sorted(review["cases"], key=lambda c: (c["geoid"] or "", c["uf"] or "", c["id"])):
        at = c["geoid"] or capital.get(c["uf"])
        fixed = sorted({x["figure"] for x in entries if x["case"] == c["id"] and x["value"] is not None})
        cases.append({**c, "cell": places.people_cell(at) if at else None, **({"corrected": fixed} if fixed else {})})
    by_rule = Counter(c["rule"] for c in cases)
    write_web("audit.json", {
        "version": 1, "sources": review["sources"], "date": review["date"], "note": NOTE, "note_en": NOTE_EN, "statuses": STATUSES,
        "rules": [{**r, "not_investigated": max(0, r["found"] - r.get("investigated", by_rule[r["id"]]))} for r in review["rules"]],
        "cases": cases, "unsettled": {"munis": loose}})
    n = Counter(c["status"] for c in cases)
    print(f"    {len(cases)} cases: " + ", ".join(f"{s['name_en']} {n[s['id']]}" for s in STATUSES))


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "audit.json"
    if not path.exists():
        return [("NOTE", "audit.json not built")]
    d = json.loads(path.read_text())
    owner, rules = json.loads((Path(web_dir) / "world.json").read_text())["owner"], {r["id"] for r in d["rules"]}
    bad = [f"{c['id']}: {'; '.join(p)}" for c in d["cases"] if (p := problems(c, rules))]
    bad += [f"{c['id']}: not on land" for c in d["cases"] if c["cell"] is not None and owner[c["cell"]] < 0]
    bad += [f"{c['id']}: refused, but the map shows a figure" for c in d["cases"] if shown(c, Path(web_dir))]
    if bad:
        return [("FAIL", f"audit.json: {len(bad)} cases break the rules: {' | '.join(bad[:5])}")]
    return [("PASS", f"audit.json: {len(d['cases'])} cases, {sum(r['not_investigated'] for r in d['rules'])} figures not investigated")]
