"""What a president governs with: legal powers and limits, ministries and their budget, laws in dispute, party positions and budget amendments. Each file is one
Almanac page (powers.json is two) and loads on demand, never with the map.

powers.json      what the president may do, what each act takes and where it stops; the laws that set the rules of government (hand-written)
ministries.json  the 39 ministers of state: duties, bodies that answer to them, this year's budget and its largest actions
acts.json        provisional measures and vetoes since 2019, how they ended and which still wait for Congress; who wrote the bills that became law
positions.json   how each party's deputies voted against what the government of 2023 to 2026 asked for, by subject
amendments.json  budget amendments by kind, subject and party of the author

Money is in whole reais, of the year named. Budget figures are [approved, in force, committed, paid]. Votes are [with the government, votes counted].
"""

from __future__ import annotations

import json
from collections import Counter, defaultdict
from datetime import date, timedelta
from pathlib import Path

from ..core.paths import ROOT
from ..core.store import load_interim, write_web

REQUIRES = ["congress_acts", "camara_authors", "camara_themes", "amendment_kinds", "federal_budget", "siorg"]
PRODUCES = ["powers.json", "ministries.json", "acts.json", "positions.json", "amendments.json"]
TEXTS = ROOT / "pipeline" / "data"
NEEDS = {"alone", "senate", "congress", "never"}
LISTED = 500  # a party needs this many counted votes in the contested roll calls of a subject to have a figure there
PARTY_YEARS = range(2024, 2027)  # the amendments of 2023 were written by the Congress before
SUBJECT_KINDS = ("direct", "individual", "state", "committee")
SUBJECTS = {
    "money": ("Contas públicas", "Public money"), "economy": ("Economia e consumo", "Economy and consumers"), "state": ("Administração pública", "Public service"),
    "work": ("Trabalho e benefícios", "Work and benefits"), "health": ("Saúde", "Health"), "school": ("Educação e cultura", "Education and culture"), "crime": ("Segurança", "Security"),
    "green": ("Meio ambiente", "Environment"), "farm": ("Agro e terra", "Farming and land"), "energy": ("Energia e minérios", "Energy and minerals"), "cities": ("Cidades e transporte", "Cities and transport"),
    "rights": ("Direitos humanos", "Human rights"), "foreign": ("Relações exteriores", "Foreign affairs"),
}
FUNCTIONS = {  # the budget's own areas, in the words of the site
    "Saúde": "Health", "Encargos especiais": "Transfers with no set purpose", "Urbanismo": "Streets and city works", "Assistência social": "Social assistance", "Educação": "Education",
    "Agricultura": "Farming", "Segurança pública": "Public security", "Desporto e lazer": "Sport and leisure", "Defesa nacional": "National defence", "Cultura": "Culture",
    "Comércio e serviços": "Trade and tourism", "Transporte": "Transport", "Gestão ambiental": "Environment", "Direitos da cidadania": "Citizens' rights", "Ciência e Tecnologia": "Science and technology",
    "Trabalho": "Labour", "Organização agrária": "Land reform", "Saneamento": "Water and sewage", "Habitação": "Housing", "Indústria": "Industry", "Comunicações": "Communications", "Energia": "Energy",
    "Administração": "Administration", "Essencial à justiça": "Public attorneys and defenders", "Judiciária": "Courts", "Legislativa": "Legislature", "Relações exteriores": "Foreign affairs",
    "Previdência social": "Social security",
}


def _texts(name: str) -> dict:
    return json.loads((TEXTS / name).read_text(encoding="utf-8"))


def recess(day: date) -> bool:
    """Congress sits from 2 February to 17 July and from 1 August to 22 December (Constitution, art. 57)."""
    return (day.month, day.day) < (2, 2) or (7, 18) <= (day.month, day.day) <= (7, 31) or (day.month, day.day) > (12, 22)


def expires(issued: str, days: int = 120) -> str:
    """Last day of a provisional measure: 60 days and an extension of 60, both suspended in the recess (art. 62). It counts the day of publication."""
    day = date.fromisoformat(issued)
    while True:
        days -= not recess(day)
        if not days:
            return day.isoformat()
        day += timedelta(1)


def ministries(texts: list[dict], register: dict, budget: dict) -> tuple[list[dict], dict]:
    """The rows of the page and the budgets they point to. Bodies of the Presidency share one budget, and so do Justice and Public Security."""
    rows, used = [], defaultdict(list)
    for t in texts:
        body, money = register[t["siorg"]], budget[t["budget"]]
        used[t["budget"]].append(t["id"])
        rows.append({
            "id": t["id"], "short": body["short"], "name": body["name"], "name_en": t["name_en"] or body["name"], "does": t["does"], "does_en": t["does_en"], "duties": t["duties"], "art": t["art"],
            "budget": t["budget"], "bodies": body["bodies"],
            "actions": sorted(({"name": a["name"], "name_en": a["name_en"], "fixed": a["fixed"], "money": money["actions"][a["code"]]} for a in t["actions"]), key=lambda a: -a["money"][1]),
        })
    return rows, {k: {"total": budget[k]["total"], "groups": budget[k]["groups"], "of": ids} for k, ids in used.items()}


def outcomes(rows: list[dict]) -> dict[str, dict[str, int]]:
    out: dict[str, Counter] = defaultdict(Counter)
    for r in rows:
        out[str(r["year"])][r["result"]] += 1
    return {y: dict(n) for y, n in sorted(out.items())}


def acts(d: dict, texts: dict, authors: dict) -> dict:
    def text(kind: str, row: dict):
        code = f"{row['number']}/{row['year']}"
        if code not in texts[kind]:
            raise ValueError(f"government: acts_br.json has no text for {kind} {code}, which waits in Congress")
        return texts[kind][code]

    waiting = {k: [r for r in d[k] if r["result"] == "open"] for k in ("measures", "vetoes")}
    for k, rows in waiting.items():
        if extra := set(texts[k]) - {f"{r['number']}/{r['year']}" for r in rows}:
            raise ValueError(f"government: acts_br.json has {k} that no longer wait: {sorted(extra)}")
    measures = [{**{k: r[k] for k in ("number", "year", "date", "credit", "money")}, "until": expires(r["date"]), "name": text("measures", r)[0], "name_en": text("measures", r)[1]} for r in waiting["measures"]]
    vetoes = [{**{k: r[k] for k in ("number", "year", "date", "total")}, "name": r["subject"].strip(), "name_en": text("vetoes", r)} for r in waiting["vetoes"]]
    return {
        "measures": {"rules": outcomes([r for r in d["measures"] if not r["credit"]]), "credits": outcomes([r for r in d["measures"] if r["credit"]]), "open": measures},
        "vetoes": {"years": outcomes(d["vetoes"]), "open": sorted(vetoes, key=lambda v: v["date"])},
        "authors": authors,
    }


def money_by(rows: list[list], keys: list) -> list[list]:
    """[[key, committed, paid]] of rows [key, committed, paid], added up, most money first."""
    total: dict = {k: [0, 0] for k in keys}
    for k, committed, paid in rows:
        total[k][0] += committed
        total[k][1] += paid
    return sorted(([k, *v] for k, v in total.items()), key=lambda r: (-r[1], str(r[0])))


def amendments(d: dict) -> dict:
    years = [str(y) for y in d["years"]]
    subjects = sorted({r[0] for r in d["subjects"]})
    if unnamed := set(subjects) - set(FUNCTIONS):
        raise ValueError(f"government: areas of the budget without an English name: {sorted(unnamed)}")
    by_kind = {(r[0], r[1]): r[2:] for r in d["subjects"]}
    parties = [r[1:] for r in d["parties"] if int(r[0]) in PARTY_YEARS]
    return {
        "years": years, "kinds": {y: {k: [c, p] for y2, k, c, p in d["kinds"] if y2 == y} for y in years}, "subject_year": d["subject_year"],
        "subjects": [{"name": s, "name_en": FUNCTIONS[s], "money": [c, p], "kinds": {k: by_kind[s, k][0] for k in SUBJECT_KINDS if (s, k) in by_kind}} for s, c, p in money_by([[r[0], *r[2:]] for r in d["subjects"]], subjects)],
        "party_years": [PARTY_YEARS[0], PARTY_YEARS[-1]], "parties": money_by(parties, list({r[0] for r in parties})),
    }


def build() -> None:
    measures, authors, themes, money, budget, register = (load_interim(n) for n in REQUIRES)
    write_web("powers.json", {"version": 1, "sources": ["congress_acts"], **{k: v for k, v in _texts("powers_br.json").items() if k != "about"}})
    rows, budgets = ministries(_texts("ministries_br.json")["ministries"], register["bodies"], budget["bodies"])
    everything = [sum(b["total"][i] for b in budget["bodies"].values()) for i in range(4)]
    debt = sum(b["groups"].get("debt", [0] * 4)[3] for b in budget["bodies"].values())
    write_web("ministries.json", {"version": 1, "sources": ["federal_budget", "siorg"], "year": int(budget["year"]), "day": budget["day"], "nation": {"total": everything, "debt": debt}, "budgets": budgets, "ministries": rows})
    write_web("acts.json", {"version": 1, "sources": ["congress_acts", "camara_authors"], "day": measures["day"], **acts(measures, _texts("acts_br.json"), {k: authors[k] for k in ("years", "bills")})})
    subjects = [{"id": s, "name": SUBJECTS[s][0], "name_en": SUBJECTS[s][1], **{k: themes["subjects"][s][k] for k in ("votes", "nation")},
                 "party": {p: v for p, v in themes["subjects"][s]["party"].items() if v[1] >= LISTED}} for s in SUBJECTS]
    write_web("positions.json", {"version": 1, "sources": ["camara_themes", "camara_votes"], "years": [2023, 2026], "listed": LISTED, "subjects": subjects})
    write_web("amendments.json", {"version": 1, "sources": ["amendment_kinds", "camara_votes"], **amendments(money)})
    print(f"    {len(rows)} ministries, R$ {everything[3] / 1e9:,.0f} bn paid; {sum(r['result'] == 'open' for r in measures['measures'])} measures and "
          f"{sum(r['result'] == 'open' for r in measures['vetoes'])} vetoes waiting; {len(subjects)} subjects")


def check(web_dir: Path) -> list[tuple[str, str]]:
    paths = [Path(web_dir) / n for n in PRODUCES]
    if not all(p.exists() for p in paths):
        return [("NOTE", f"{', '.join(p.name for p in paths if not p.exists())} not built")]
    powers, mins, act, positions, money = (json.loads(p.read_text()) for p in paths)
    bad, ids = [], {m["id"] for m in mins["ministries"]}
    if {p["group"] for p in powers["powers"]} != {g["id"] for g in powers["groups"]} or {p["needs"] for p in powers["powers"]} != NEEDS:
        bad.append("powers: unknown group or need")
    if any(set(law["ministries"]) - ids for law in powers["laws"]):
        bad.append("laws: unknown ministry")
    if len(ids) != 39 or sorted(i for b in mins["budgets"].values() for i in b["of"]) != sorted(ids):
        bad.append("ministries: not 39, or one without a budget")
    for code, b in mins["budgets"].items():
        if any(abs(sum(g[i] for g in b["groups"].values()) - b["total"][i]) > 5 for i in range(4)):
            bad.append(f"ministries: the groups of {code} do not add up to its budget")
        if any(a["money"][1] > b["total"][1] for m in mins["ministries"] if m["budget"] == code for a in m["actions"]):
            bad.append(f"ministries: an action larger than the budget {code}")
    for k, rows in (("rules", act["measures"]["rules"]), ("credits", act["measures"]["credits"])):
        if sum(y.get("open", 0) for y in rows.values()) != sum(m["credit"] == (k == "credits") for m in act["measures"]["open"]):
            bad.append(f"measures: the list of {k} waiting differs from the count")
    if sum(y.get("open", 0) for y in act["vetoes"]["years"].values()) != len(act["vetoes"]["open"]):
        bad.append("vetoes: the list differs from the count")
    if any(m["until"] < act["day"] for m in act["measures"]["open"]):
        bad.append("measures: one that has already lapsed is listed as waiting")
    for s in positions["subjects"]:
        if any(not 0 <= a <= n for a, n in [s["nation"], *s["party"].values()]) or sum(n for _, n in s["party"].values()) > s["nation"][1]:
            bad.append(f"positions: votes of {s['id']} do not add up")
    year = money["kinds"][str(money["subject_year"])]
    if any(abs(sum(s["money"][i] for s in money["subjects"]) - sum(k[i] for k in year.values())) > 60 for i in (0, 1)):  # rounded to the real one by one
        bad.append("amendments: subjects do not add up to the year")
    own = sum(money["kinds"][y][k][0] for y in money["years"] if int(y) >= money["party_years"][0] for k in ("direct", "individual"))
    if abs(sum(p[1] for p in money["parties"]) - own) > 60:
        bad.append("amendments: parties do not add up to the individual amendments")
    if bad:
        return [("FAIL", f"{', '.join(PRODUCES)}: {'; '.join(bad[:4])}")]
    return [("PASS", f"{', '.join(PRODUCES)}: {len(powers['powers'])} powers, {len(powers['laws'])} laws, {len(ids)} ministries, {len(act['measures']['open'])} measures and {len(act['vetoes']['open'])} vetoes waiting")]
