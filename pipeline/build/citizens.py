"""Citizens: each city's mix of people for the City View figures, from the 2022 census (IBGE SIDRA).

Rows: residents who work by occupation (10264), residents by age (9514), how people get to work (10332), adults 25+ by
education (10061) and religion of people aged 10+ (9537). Every count is a residence count summed over the city's
municipalities. Group keys are the figure keys of docs/ICONS.md; the icon is `c-<key>`.

Icon counts (`figures`) use largest-remainder rounding, so each row adds up exactly to its number of figures. Religion
has no figures and never takes part in `specialists`: it is a composition, not something a city is good at.

`specialists` lists the categories whose share is at least SPECIALIST_HIGH or at most SPECIALIST_LOW times the
national share (up to MAX_HIGH over-represented, strongest first, then up to MAX_LOW under-represented; categories
under MIN_SHARE in both the city and the nation, and under-represented ones below MIN_SHARE_LOW nationally, are skipped). `reliable` is false below RELIABLE_POP residents:
work, travel and schooling come from the census sample, whose error grows as cities get smaller.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np

from ..core.paths import WEB_DATA
from ..core.store import write_web
from .munibase import INTERIMS, base

REQUIRES = [*INTERIMS, "cities.json"]
PRODUCES = ["citizens.json"]

FIGURES = {"workforce": 20, "age": 10, "commute": 10, "education": 10}
SPECIALIST_HIGH, SPECIALIST_LOW, MIN_SHARE = 1.5, 0.67, 0.01
MIN_SHARE_LOW = 0.05  # national share from which being under-represented says something (most cities have no metro)
MAX_HIGH, MAX_LOW = 4, 2
RELIABLE_POP = 50_000

# row -> (SIDRA table in the interim, variable, [(key, pt, en, category codes)])
OCCUPATION = [
    ("manager", "Diretores e gerentes", "Directors & managers", ["12630"]),
    ("professional", "Profissionais das ciências e intelectuais", "Science & intellectual professionals", ["12631"]),
    ("technician", "Técnicos de nível médio", "Mid-level technicians", ["12632"]),
    ("clerk", "Apoio administrativo", "Administrative support", ["12633"]),
    ("service", "Serviços e vendas", "Services & sales", ["12634"]),
    ("farmer", "Agropecuária, florestas e pesca", "Farming, forestry & fishing", ["12635"]),
    ("builder", "Construção, mecânica e outros ofícios", "Construction, mechanics & crafts", ["12636"]),
    ("operator", "Operadores de máquinas e motoristas", "Machine operators & drivers", ["12637"]),
    ("elementary", "Ocupações elementares", "Elementary occupations", ["12638"]),
    ("military", "Forças Armadas, policiais e bombeiros militares", "Armed forces, military police & firefighters", ["12639"]),
]
TRANSPORT = [
    ("car", "Automóvel", "Car", ["79197"]),
    ("motorcycle", "Motocicleta", "Motorcycle", ["79195"]),
    ("bus", "Ônibus e BRT", "Bus & BRT", ["79208", "79209"]),
    ("rail", "Trem ou metrô", "Train or metro", ["79210"]),
    ("bicycle", "Bicicleta", "Bicycle", ["79194"]),
    ("walk", "A pé", "On foot", ["79193"]),
    ("van", "Van, perua e similares", "Van or minibus", ["79207"]),
    ("taxi", "Táxi, aplicativo e mototáxi", "Taxi, ride app & motorcycle taxi", ["79196", "79198"]),
    ("boat", "Barco", "Boat", ["79212", "79213"]),
    ("other", "Outros meios", "Other means", ["79211", "79214"]),
]
AGES = [
    ("child", "Crianças e adolescentes (0 a 14 anos)", "Children (0 to 14)", range(0, 15, 5)),
    ("young", "Jovens (15 a 29 anos)", "Young people (15 to 29)", range(15, 30, 5)),
    ("midlife", "Adultos (30 a 59 anos)", "Adults (30 to 59)", range(30, 60, 5)),
    ("elder", "Pessoas idosas (60 anos ou mais)", "Older people (60 and over)", range(60, 90, 5)),
]
EDUCATION = [
    ("edu0", "Sem instrução ou fundamental incompleto", "No schooling or primary incomplete", "edu_none"),
    ("edu1", "Fundamental completo ou médio incompleto", "Primary complete", "edu_basic"),
    ("edu2", "Médio completo ou superior incompleto", "Secondary complete", "edu_middle"),
    ("edu3", "Superior completo", "Degree", "degree"),
]
RELIGION = [  # fixed order, not a ranking
    ("catholic", "Católica apostólica romana", "Roman Catholic", "rel_catholic"),
    ("evangelical", "Evangélicas", "Evangelical / Protestant", "rel_evangelical"),
    ("spiritist", "Espírita", "Spiritist", "rel_spiritist"),
    ("afro", "Umbanda e candomblé", "Umbanda and Candomblé", "rel_afro"),
    ("other", "Outras religiões e tradições indígenas", "Other religions and Indigenous traditions", "rel_other"),
    ("none", "Sem religião", "No religion", "rel_none"),
    ("undeclared", "Não sabe ou não declarou", "Unknown or not declared", "rel_undeclared"),
]
ROWS = {
    "workforce": ("Moradores que trabalham, por ocupação", "Working residents by occupation", OCCUPATION, "SIDRA 10264"),
    "age": ("Moradores por idade", "Residents by age", AGES, "SIDRA 9514"),
    "commute": ("Como se vai ao trabalho", "How people get to work", TRANSPORT, "SIDRA 10332"),
    "education": ("Adultos de 25 anos ou mais, por escolaridade", "Adults aged 25 and over by education", EDUCATION, "SIDRA 10061"),
    "religion": ("Pessoas de 10 anos ou mais, por religião", "People aged 10 and over by religion", RELIGION, "SIDRA 9537"),
}
RANKED = [r for r in ROWS if r != "religion"]


def largest_remainder(values: dict[str, float], n: int) -> dict[str, int]:
    """Integer counts summing exactly to n, proportional to `values` (Hamilton's method).

    Ties in the remainders go to the larger value, then to the earlier key, so the result is deterministic.
    Negative values count as 0. All-zero input → all zeros.
    """
    keys = list(values)
    vals = [max(0.0, float(values[k] or 0)) for k in keys]
    total = sum(vals)
    if total <= 0 or n <= 0:
        return {k: 0 for k in keys}
    quotas = [v * n / total for v in vals]
    base_ = [math.floor(q) for q in quotas]
    left = n - sum(base_)
    order = sorted(range(len(keys)), key=lambda i: (-(quotas[i] - base_[i]), -vals[i], i))
    for i in order[:left]:
        base_[i] += 1
    return dict(zip(keys, base_))


def columns(b) -> dict[str, dict[str, np.ndarray]]:
    """row -> group key -> array over municipalities."""
    s, c = b.s, b.cols
    c.setdefault("rel_undeclared", s.col("religion", "140|12890") + s.col("religion", "140|2837"))
    return {
        "workforce": {k: sum(s.col("occup", f"4090|{x}") for x in codes) for k, _, _, codes in OCCUPATION},
        "age": {k: sum(c[f"age_{a}"] for a in ages) for k, _, _, ages in AGES},
        "commute": {k: sum(s.col("transport", f"13377|{x}") for x in codes) for k, _, _, codes in TRANSPORT},
        "education": {k: c[col] for k, _, _, col in EDUCATION},
        "religion": {k: c[col] for k, _, _, col in RELIGION},
    }


def row(b, cols: dict, name: str, idx) -> dict:
    counts = {k: int(np.nansum(v[idx])) for k, v in cols[name].items()}
    total = sum(counts.values())
    out = {"total": total, "counts": counts, "shares": {k: round(v / total, 4) for k, v in counts.items()}}
    if name in FIGURES:
        out["figures"] = largest_remainder(counts, FIGURES[name])
    if name == "workforce":
        out["undefined"] = int(np.nansum(b.s.col("occup", "4090|8498")[idx]))  # ill-defined occupations, outside the total
    if name == "age":
        out["median"], out["median_approx"] = b.mean("median_age", "population", idx, 1), len(idx) > 1
    if name == "education":
        out["bachelors_plus"] = round(counts["edu3"] / total, 4)
    return out


def specialists(r: dict, nat: dict) -> list[dict]:
    hi, lo = [], []
    for name in RANKED:
        a, b = r[name], nat[name]
        for k, n in a["counts"].items():
            s, ns = n / a["total"], b["counts"][k] / b["total"]
            if not ns or (s < MIN_SHARE and ns < MIN_SHARE):
                continue
            item = {"row": name, "key": k, "share": round(s, 3), "national": round(ns, 3), "ratio": round(s / ns, 2)}
            if s / ns >= SPECIALIST_HIGH:
                hi.append(item)
            elif s / ns <= SPECIALIST_LOW and ns >= MIN_SHARE_LOW:
                lo.append(item)
    hi.sort(key=lambda x: -x["ratio"])
    lo.sort(key=lambda x: x["ratio"])
    return hi[:MAX_HIGH] + lo[:MAX_LOW]


def build() -> None:
    b = base()
    cols = columns(b)
    cities = json.loads((WEB_DATA / "cities.json").read_text())
    national = {name: row(b, cols, name, list(range(len(b.codes)))) for name in ROWS}
    national["specialists"] = []
    out = {}
    for c in cities:
        idx = b.members[c["id"]]
        r = {name: row(b, cols, name, idx) for name in ROWS}
        out[c["id"]] = {**r, "specialists": specialists(r, national), "reliable": c["population"] >= RELIABLE_POP}
    write_web("citizens.json", {
        "version": 1, "vintage": "Censo 2022", "vintage_en": "2022 census", "year": 2022, "sources": ["sidra"],
        "figures": FIGURES,
        "rows": {k: v[0] for k, v in ROWS.items()}, "rows_en": {k: v[1] for k, v in ROWS.items()},
        "groups": {name: [{"key": g[0], "label": g[1], "label_en": g[2], **({"icon": f"c-{g[0]}"} if name in FIGURES else {}), "lines": ref} for g in groups]
                   for name, (_, _, groups, ref) in ROWS.items()},
        "rule": {
            "specialist_high": SPECIALIST_HIGH, "specialist_low": SPECIALIST_LOW, "min_share": MIN_SHARE, "min_share_low": MIN_SHARE_LOW, "max_high": MAX_HIGH, "max_low": MAX_LOW,
            "reliable_pop": RELIABLE_POP,
            "text": "As figuras são arredondadas pelo método dos maiores restos, para que cada linha feche exatamente. Um destaque é uma categoria com pelo menos 1,5 vez ou no "
            "máximo 0,67 vez a fatia nacional; categorias com menos de 1% aqui e no país ficam de fora, e só conta como abaixo do normal o que tem ao menos 5% no país. A religião não entra nos destaques. Trabalho, deslocamento e "
            "escolaridade vêm da amostra do Censo: em cidades com menos de 50 mil habitantes, a margem de erro é maior. O deslocamento conta só quem tem o trabalho principal fora do domicílio.",
            "text_en": "Figures are rounded with the largest-remainder method so each row adds up exactly. A highlight is a category with at least 1.5 times or at most 0.67 times "
            "the national share; categories under 1% both here and nationally are left out, and only those with at least 5% nationally can count as low. Religion is never a highlight. Work, travel and schooling come from the census "
            "sample: in cities under 50,000 residents the margin of error is larger. Travel counts only people whose main job is outside their home.",
        },
        "national": national, "cities": out,
    })


# ---------------------------------------------------------------------------------------------- check


def check(web_dir: Path) -> list[tuple[str, str]]:
    p = Path(web_dir) / "citizens.json"
    if not p.exists():
        return [("NOTE", "citizens.json: missing (optional, skipped)")]
    doc, out = json.loads(p.read_text()), []
    bad = lambda m: out.append(("FAIL", f"citizens.json: {m}"))  # noqa: E731
    for name, (_, _, groups, _) in ROWS.items():
        keys = [g[0] for g in groups]
        if [g["key"] for g in doc["groups"][name]] != keys:
            bad(f"groups.{name} keys differ from the contract")
        for cid, r in [("national", doc["national"]), *doc["cities"].items()]:
            v = r[name]
            if list(v["counts"]) != keys or sum(v["counts"].values()) != v["total"]:
                bad(f"{cid}: {name} counts do not match the groups or the total")
            if name in FIGURES and sum(v["figures"].values()) != FIGURES[name]:
                bad(f"{cid}: {name} figures must add up to {FIGURES[name]}")
    if "figures" in doc["national"]["religion"]:
        bad("religion must not have figures")
    cp = Path(web_dir) / "cities.json"
    if cp.exists() and {c["id"] for c in json.loads(cp.read_text())} != set(doc["cities"]):
        bad("city ids differ from cities.json")
    if not out:
        out.append(("PASS", f"citizens.json: {len(doc['cities'])} cities, {len(ROWS)} rows"))
    return out[:50]
