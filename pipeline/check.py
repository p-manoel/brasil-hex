"""Validate web/data/*.json against the Brazil contract (docs/DATA_CONTRACTS.md).

    .venv/bin/python -m pipeline check

1. contracts   each file's shape, per-cell lengths, value ranges and references (city ids, IBGE codes, source ids,
               icon and motif ids of docs/ICONS.md), Portuguese text with an English sibling, forbidden words.
2. exit checks weights add up to 65535, census population over the hexes, states = nation = sum of municipalities,
               the six yield totals, 27 states with hexes, gzip budgets (warn only).
3. builders    any module in pipeline/build/ may define check(web_dir) -> [(level, message)] for the files it writes.

Every line is PASS, NOTE, WARN or FAIL; the exit code is 1 if anything FAILed. A missing optional file is a NOTE.
"""

from __future__ import annotations

import gzip
import json
import math
import re
from collections import Counter
from pathlib import Path

from .build.votes import DEPUTIES, PRODUCES, RACES
from .core import brgrid
from .core.paths import ROOT, WEB_DATA
from .sources.capag import GRADES

REQUIRED = ["world", "weights", "munis", "cities", "states", "nation", "lenses", "sources"]
VOTES = [n.removesuffix(".json") for n in PRODUCES]  # one file per state
OPTIONAL = [*VOTES, "munis_more", "citizens", "districts", "infrastructure", "protected", "resources", "wonders", "flights", "reservoirs", "disasters", "works", "prisons", "outlook", "services", "spending", "payroll", "state_gov", "congress", "bills", "powers", "ministries", "acts", "positions", "amendments", "audit", "exports"]
ICONS_DOC = ROOT / "docs" / "ICONS.md"

N_MUNIS, N_STATES, N_CITIES, SHARE = 5570, 27, 467, 65535
NOT_A_MUNI = "5101837"  # Boa Esperança do Norte: only in munis.extra
NORONHA, BRASILIA = "2605459", "5300108"
CENSUS_2022, CENSUS_2010 = 203_080_756, 190_755_799
YIELD_KEYS = ["food", "production", "gold", "science", "culture", "faith"]
# (expected national total, tolerance): the rounded ones are quoted to their last digit
YIELD_TOTALS = {"food": (591.1e9, 0.05e9), "production": (17.23e6, 0.005e6), "gold": (10.94e12, 0.005e12),
                "science": (78_977, 0), "culture": (862_564, 0), "faith": (215_537, 0)}
INDUSTRY_KEYS = ("agriculture mining manufacturing electricity water construction trade transport accommodation information "
                 "finance real_estate professional admin public_admin education health arts other domestic international "
                 "undefined").split()
SECTOR_KEYS = ["agro", "industry", "services", "public"]
RANK_KEYS = ["population", "gdp", "gdp_per_capita", "growth", *YIELD_KEYS]
ECON_KEYS = ("population pop2010 growth growth_years yields workers jobs formal_jobs formal_total income_pc unemployment "
             "informality tenure_rented gdp gdp_year gdp_by_sector gdp_sector_year gap area_km2 degree_pct sewage_pct internet_pct safety health ideb child_literacy transfers taxes credit jobs_balance amendments clearing mining climate climate_future fiscal exports poverty defence social quilombola rural_credit dropout outages crashes women foreigners election services").split()
RATES = ["unemployment", "informality", "tenure_rented", "degree_pct", "sewage_pct", "internet_pct"]
TIERS = ["1A", "1B", "1C", "2A", "2B", "2C", "3A", "3B"]
MUNI_KEYS = ("cell state cbsa region tier population area_km2 pop2010 median_age income_pc gdp gdp_pc gap gap_reason workers "
             "uninsured_workers bolsa_familias households adults25 degree pop15 literate internet sewage commuters commute_long "
             "beds violent_deaths attempted_killings undetermined_deaths transport_deaths births infant_deaths doctors dengue_2024 dengue_2025 fpm fundeb iptu iss itbi federal_tax icms_pc prison_crowding gov_votes approval labour_force unemployed favela public_schools schools_offline floods judge_pay town_payroll town_staff credit_grade town_debt town_revenue spend_share cash_share jobs_net amendments "
             "water_in water_lost water_used sewage_treated enrol_public full_time_public net_4g net_5g child_literacy child_literacy_goal cleared royalties garimpo_ha mined_ha federal_town inss_paid bolsa_paid federal_money fiscal_return exports bolsa_people bpc pdm_students pdm_paid mcmv mcmv_subsidised mcmv_pending quilombola formal_total age_15 women women_violence femicides foreigners rural_credit pronaf dropout dropout_primary outage_hours outage_times outage_hours_all crashes crash_deaths crash_serious poor very_poor income_base units defence future_temp future_warm future_rain future_dry future_agree temp warm cold rain ideb_early ideb_late ideb_high voters turnout pres_13 pres_22 fed_lead fed_share gov_lead gov_share race_white race_black race_mixed race_asian race_indigenous rel_catholic rel_evangelical rel_spiritist rel_afro "
             "rel_other rel_none rel_total y_food y_production y_gold y_science y_culture y_faith").split()
TEXT_COLS = {"cbsa", "region", "gap_reason", "tier"}  # may hold strings (unless a lens reads them)
SIGNED = {"jobs_net", "cash_share", "future_rain", "future_dry"}  # jobs lost, bills larger than the cash in hand, and less rain
PARTS = [("degree", "adults25"), ("literate", "pop15"), ("sewage", "households"), ("uninsured_workers", "workers"),
         ("commute_long", "commuters"), ("turnout", "voters"), ("infant_deaths", "births"), ("water_lost", "water_in"), ("full_time_public", "enrol_public"), ("net_5g", "net_4g"), ("net_4g", "population"), ("poor", "income_base"), ("very_poor", "poor"), ("bolsa_people", "population"), ("bpc", "population"), ("quilombola", "population"), ("mcmv_subsidised", "mcmv"), ("mcmv_pending", "mcmv_subsidised"), ("women", "population"), ("foreigners", "population"), ("pronaf", "rural_credit"), ("femicides", "violent_deaths"), ("unemployed", "labour_force"), ("favela", "population"), ("schools_offline", "public_schools"), ("outage_hours", "outage_hours_all")]
OVER_ONE = {"sewage_treated": 1.2}  # a share that can pass 100%: sewers also take in rain and well water
LENS_IDS = ("density growth age race tier income gdp_pc gap informality unemployment bolsa_familia bolsa_jobs bpc pe_de_meia mcmv mcmv_pending quilombola foreigners rural_credit dropout crashes women_violence outages transfers icms own_taxes federal_taxes town_payroll town_staff credit jobs_balance amendments degree literacy ideb child_literacy full_time schools_offline internet mobile_5g sewage sewage_treated water_loss favela commute "
            "beds infant_mortality doctors dengue violent_deaths undetermined_deaths transport_deaths prison_crowding judge_pay president turnout governor deputies gov_votes approval religion biome temperature rain natural farmland loss clearing fires floods royalties garimpo federal_money fiscal_return exports poverty future_heat future_rain defence").split()
LENS_FORMATS = {"int", "brl", "pct", "float", "minutes", "years", "celsius", "category"}
CALC_KINDS = {"ratio", "mean", "density", "change", "largest", "muni", "cell"}
PCT_KEYS = ["forest", "open", "pasture", "crop", "mosaic", "wetland", "developed", "bare", "plantation", "loss"]
COVER_KEYS = "none rainforest woodland mosaic scrub grassland pasture cropland wetland urban bare savanna plantation".split()
BIOME_KEYS = "none amazonia cerrado caatinga mata_atlantica pampa pantanal".split()
STATE_FIPS = "11 12 13 14 15 16 17 21 22 23 24 25 26 27 28 29 31 32 33 35 41 42 43 50 51 52 53".split()
DISTRICT_IDS = ("campus industry commerce business logistics harbor airfield culture leisure sanctuary garrison civic health "
                "agro mine utilities homes").split()
CITIZEN_ROWS = ["workforce", "age", "commute", "education", "religion"]
CITIZEN_KEYS = {"workforce": "manager professional technician clerk service farmer builder operator elementary military".split(),
                "age": "child young midlife elder".split(),
                "commute": "car motorcycle bus rail bicycle walk van taxi boat other home".split(),
                "education": "edu0 edu1 edu2 edu3".split()}
PROTECTED_KINDS = ["uc_integral", "uc_sustentavel", "indigenous"]
WONDER_KINDS = {"natural", "world", "landmark"}
NOT_ADDITIVE = {"oil", "gas"}  # summary value is null, as it is for a type whose items all have a null value

FORBIDDEN = re.compile(r"\b(?:Civ|Civilization|Civilopedia|Eureka)\b|(?i:theater square|holy site|encampment|government plaza|commercial hub)")
COLOR = re.compile(r"^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?([0-9a-fA-F]{2})?$")

# gzip budgets in KB (targets set before the build, docs/history; world, weights, munis and states + nation + lenses are knowingly above them)
BUDGETS = {"world": 320, "weights": 230, "munis": 330, "cities": 200, "munis_more": 750}
VOTES_BUDGET = 300
GROUP_BUDGETS = {("states", "nation", "lenses"): 40, ("infrastructure", "resources", "wonders", "districts", "sources"): 450}
LENS_NULL_WARN = 0.05


class Report:
    """Collects PASS/WARN/FAIL/NOTE lines and prints them as they come."""

    def __init__(self, quiet: bool = False):
        self.lines: list[tuple[str, str]] = []
        self.quiet = quiet

    def _add(self, level: str, msg: str) -> None:
        self.lines.append((level, msg))
        if not self.quiet:
            print(f"  {level:4}  {msg}")

    def ok(self, msg):
        self._add("PASS", msg)

    def warn(self, msg):
        self._add("WARN", msg)

    def fail(self, msg):
        self._add("FAIL", msg)

    def note(self, msg):
        self._add("NOTE", msg)

    def section(self, title):
        if not self.quiet:
            print(f"\n[{title}]")

    def count(self, level: str) -> int:
        return sum(1 for lv, _ in self.lines if lv == level)

    @property
    def failed(self) -> bool:
        return self.count("FAIL") > 0


class Bag:
    """Problems of one file, grouped by kind so that 5,570 equal errors make one line."""

    def __init__(self):
        self.items: dict[str, list] = {}

    def add(self, what: str, example=None) -> None:
        self.items.setdefault(what, []).append(example)

    def need(self, obj, keys, what: str, example=None) -> bool:
        if not isinstance(obj, dict):
            self.add(f"{what}: not an object", example)
            return False
        missing = [k for k in keys if k not in obj]
        if missing:
            self.add(f"{what}: missing {', '.join(missing)}", example)
        return not missing

    def report(self, r: Report, name: str, summary: str) -> None:
        for what, ex in self.items.items():
            seen = [str(e) for e in ex if e is not None]
            r.fail(f"{name}: {what}" + (f" [{len(ex)}: {', '.join(seen[:5])}{' …' if len(seen) > 5 else ''}]" if seen else ""))
        if not self.items:
            r.ok(f"{name}: {summary}")


def is_int(v) -> bool:
    return isinstance(v, int) and not isinstance(v, bool)


def is_num(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def num_or_none(v) -> bool:
    return v is None or is_num(v)


class Ctx:
    """The loaded documents and the references other files are checked against. Missing parts are None."""

    def __init__(self, docs: dict):
        self.docs = docs
        w = docs.get("world") if isinstance(docs.get("world"), dict) else {}
        self.world = w
        self.n = brgrid.GRID.size
        self.owner = w.get("owner") if isinstance(w.get("owner"), list) and len(w["owner"]) == self.n else None
        self.codes = [c.get("geoid") for c in w.get("counties", [])] or None
        self.abbrs = [s.get("abbr") for s in w.get("states", [])] or None
        cities = docs.get("cities")
        self.cities = [c for c in cities if isinstance(c, dict)] if isinstance(cities, list) else None
        self.city_ids = {c.get("id") for c in self.cities} if self.cities is not None else None
        src = docs.get("sources")
        self.source_ids = {s.get("id") for s in src if isinstance(s, dict)} if isinstance(src, list) else None
        self.icons = set(re.findall(r"^- `([a-z0-9_-]+)` —", ICONS_DOC.read_text(encoding="utf-8"), re.M))
        self.cols: dict = {}
        for name in ("munis", "munis_more"):
            d = docs.get(name)
            if isinstance(d, dict) and isinstance(d.get("cols"), dict):
                self.cols.update({k: v for k, v in d["cols"].items() if isinstance(v, list) and len(v) == N_MUNIS})

    def land(self, cell) -> bool:
        return is_int(cell) and 0 <= cell < self.n and (self.owner is None or self.owner[cell] >= 0)


# ---------------------------------------------------------------- map files


def _cells(bag: Bag, what: str, arr, n: int, lo=None, hi=None) -> bool:
    """A per-cell array: length n, every value an int within [lo, hi]."""
    if not isinstance(arr, list) or len(arr) != n:
        bag.add(f"{what}: expected {n} values", len(arr) if isinstance(arr, list) else type(arr).__name__)
        return False
    bad = [i for i, v in enumerate(arr) if not is_int(v) or (lo is not None and v < lo) or (hi is not None and v > hi)]
    for i in bad:
        bag.add(f"{what}: values not integers in [{lo}, {hi}]", f"cell {i}={arr[i]!r}")
    return not bad


def check_world(r: Report, ctx: Ctx, w) -> None:
    bag, n = Bag(), ctx.n
    keys = ["version", "gridId", "grid", "width", "height", "margin", "projection", "owner", "county", "elev", "elev_max",
            "elev_range", "water", "relief", "biome", "cover", "features", "pct", "tables", "states", "counties", "rivers"]
    if not bag.need(w, keys, "top level"):
        return bag.report(r, "world.json", "")
    if w["version"] != 3:
        bag.add("version is not 3", w["version"])
    if w["gridId"] != brgrid.GRID_ID or w["grid"] != brgrid.GRID.to_dict():
        bag.add("gridId/grid differ from pipeline/core/brgrid.py", w["gridId"])
    if (w["width"], w["height"], w["margin"]) != (brgrid.WIDTH, brgrid.HEIGHT, brgrid.MARGIN):
        bag.add("width/height/margin differ from brgrid.py")
    bag.need(w["projection"], ["proj4", "min_x", "max_y", "margin"], "projection")

    states, counties = w["states"], w["counties"]
    if [s.get("fips") for s in states] != STATE_FIPS:
        bag.add("states must be the 27 IBGE codes in order")
    for s in states:
        bag.need(s, ["fips", "abbr", "name", "region"], "states entry", s.get("abbr"))
    codes = [c.get("geoid") for c in counties]
    if len(codes) != N_MUNIS or codes != sorted(set(codes)) or not all(isinstance(c, str) and re.fullmatch(r"\d{7}", c) for c in codes):
        bag.add(f"counties must be {N_MUNIS} distinct 7-digit codes, sorted", len(codes))
    if NOT_A_MUNI in codes:
        bag.add(f"{NOT_A_MUNI} belongs in munis.extra, not in counties")

    ok = all([
        _cells(bag, "owner", w["owner"], n, -2, N_STATES - 1), _cells(bag, "county", w["county"], n, -1, N_MUNIS - 1),
        _cells(bag, "elev", w["elev"], n), _cells(bag, "elev_max", w["elev_max"], n),
        _cells(bag, "elev_range", w["elev_range"], n, 0), _cells(bag, "water", w["water"], n, 0, 3),
        _cells(bag, "relief", w["relief"], n, 0, 3), _cells(bag, "biome", w["biome"], n, 0, 6),
        _cells(bag, "cover", w["cover"], n, 0, len(COVER_KEYS) - 1), _cells(bag, "features", w["features"], n, 0, 1023),
    ])
    if bag.need(w["pct"], PCT_KEYS, "pct"):
        ok = all([_cells(bag, f"pct.{k}", w["pct"][k], n, 0, 100) for k in PCT_KEYS]) and ok
    if bag.need(w, ["climate"], "top level") and bag.need(w["climate"], ["temp", "rain"], "climate"):
        for key, lo, hi in (("temp", 5, 32), ("rain", 200, 5000)):
            col = w["climate"][key]
            if len(col) != n or any((v is None) != (o < 0) or v is not None and not lo <= v <= hi for v, o in zip(col, w["owner"])):
                bag.add(f"climate.{key}: a number in [{lo}, {hi}] on land, null elsewhere")
    if ok and any(o >= 0 and not 0 <= hi <= 3100 for o, hi in zip(w["owner"], w["elev_max"])):  # Pico da Neblina is 2,995 m
        bag.add("elev_max above Brazil's highest point on a land hex")
    if ok and len(codes) == N_MUNIS:
        for i, (o, c, wt, b) in enumerate(zip(w["owner"], w["county"], w["water"], w["biome"])):
            if o >= 0 and (wt != 0 or b == 0 or c < 0 or STATE_FIPS.index(codes[c][:2]) != o):
                bag.add("land hex with water, no biome, or a municipality of another state", i)
            elif o < 0 and (b or w["cover"][i] or c >= 0):
                bag.add("non-land hex with a biome, cover or municipality", i)
        if NORONHA in codes and w["county"].count(codes.index(NORONHA)) != 1:
            bag.add("Fernando de Noronha must have exactly one hex")

    want = {"water": ["land", "ocean", "coast", "lake"], "relief": ["flat", "hills", "mountains", "peaks"],
            "cover": COVER_KEYS, "biome": BIOME_KEYS, "features": None}
    if bag.need(w["tables"], list(want), "tables"):
        for name, keys_ in want.items():
            rows = w["tables"][name]
            for row in rows:
                if bag.need(row, ["id", "key", "name", "name_en", "color", "rule", "rule_en"], f"tables.{name}", row.get("key")):
                    if not COLOR.match(str(row["color"])) or not row["name"] or not row["name_en"]:
                        bag.add(f"tables.{name}: bad color or empty name", row["key"])
            if keys_ and [x.get("key") for x in rows] != keys_:
                bag.add(f"tables.{name}: keys differ from the contract")
    for rv in w["rivers"]:
        pts = rv.get("pts")
        if not (rv.get("name") and is_int(rv.get("rank")) and isinstance(pts, list) and len(pts) >= 4 and len(pts) % 2 == 0
                and all(is_num(v) for v in pts)):
            bag.add("malformed river", rv.get("name"))
        elif any(not 0 <= x <= brgrid.WIDTH for x in pts[::2]) or any(not 0 <= y <= brgrid.HEIGHT for y in pts[1::2]):
            bag.add("river outside the map", rv.get("name"))
    land = sum(1 for o in w["owner"] if is_int(o) and o >= 0)
    bag.report(r, "world.json", f"{brgrid.GRID.cols}×{brgrid.GRID.rows} grid, {land:,} land hexes, {len(codes):,} municipalities, {len(w['rivers'])} river lines")


def check_weights(r: Report, ctx: Ctx, doc) -> None:
    bag = Bag()
    if not bag.need(doc, ["version", "gridId", "cells", "start", "muni", "area", "people"], "top level"):
        return bag.report(r, "weights.json", "")
    cells, start, muni = doc["cells"], doc["start"], doc["muni"]
    if doc["version"] != 1 or doc["gridId"] != brgrid.GRID_ID:
        bag.add("version or gridId wrong")
    if cells != sorted(set(cells)) or not all(ctx.land(c) for c in cells):
        bag.add("cells must be distinct sorted land hexes")
    if len(start) != len(cells) + 1 or start[0] != 0 or start[-1] != len(muni) or any(a >= b for a, b in zip(start, start[1:])):
        bag.add("start must rise from 0 to the number of pairs, one step per cell")
    if not len(muni) == len(doc["area"]) == len(doc["people"]):
        bag.add("muni, area and people differ in length")
    elif not all(is_int(m) and 0 <= m < N_MUNIS for m in muni):
        bag.add("muni index out of range")
    else:
        for col in ("area", "people"):
            total = [0] * N_MUNIS
            for m, v in zip(muni, doc[col]):
                if not is_int(v) or not 0 <= v <= SHARE:
                    bag.add(f"{col}: not a uint16", v)
                    break
                total[m] += v
            for i, t in enumerate(total):
                if t != SHARE:
                    bag.add(f"{col}: municipality weights do not add up to {SHARE}", ctx.codes[i] if ctx.codes else i)
    if ctx.owner:
        lost = sum(1 for o in ctx.owner if o >= 0) - len(cells)
        if lost:
            r.warn(f"weights.json: {lost} land hexes have no municipality pair")
    bag.report(r, "weights.json", f"{len(muni):,} pairs; every municipality adds up to {SHARE} by area and by people")


# ---------------------------------------------------------------- municipalities


def check_munis(r: Report, ctx: Ctx, doc, name: str) -> None:
    bag = Bag()
    top = ["version", "vintage", "fields", "cols"] + (["extra"] if name == "munis.json" else [])
    if not bag.need(doc, top, "top level"):
        return bag.report(r, name, "")
    cols, fields = doc["cols"], doc["fields"]
    described = {f.get("key") for f in fields}
    for f in fields:
        k = f.get("key")
        if not bag.need(f, ["key", "label", "label_en", "format", "unit", "year", "basis", "agg", "source", "description",
                            "description_en"], "field", k):
            continue
        if f["basis"] not in ("residence", "workplace", "territory", None) or f["agg"] not in ("sum", "mean", "none"):
            bag.add("field: bad basis or agg", k)
        if ctx.source_ids is not None and f["source"] is not None and f["source"] not in ctx.source_ids:
            bag.add("field: source not in sources.json", f"{k}={f['source']}")
        if k not in cols:
            bag.add("field without a column", k)
    for k, v in cols.items():
        if not isinstance(v, list) or len(v) != N_MUNIS:
            bag.add(f"column must have {N_MUNIS} values", k)
            continue
        if k in TEXT_COLS:
            continue
        if any(not num_or_none(x) for x in v):
            bag.add("column has a value that is neither a finite number nor null", k)
        elif not (k.startswith("va_") or k in SIGNED) and any(x is not None and x < 0 for x in v):  # IBGE value added can be negative
            bag.add("negative value", k)
    undescribed = sorted(set(cols) - described - {"cell", "state", "cbsa", "region", "tier", "gap_reason"})
    if undescribed:
        bag.add("columns without a field description", ", ".join(undescribed[:12]))
    if name == "munis.json":
        _check_muni_keys(r, ctx, bag, cols)
        for e in doc["extra"]:
            if bag.need(e, ["geoid", "name", "state", "parents", "note", "note_en"], "extra", e.get("geoid")):
                if ctx.codes and not set(e["parents"]) <= set(ctx.codes):
                    bag.add("extra: unknown parent", e["geoid"])
        if NOT_A_MUNI not in [e.get("geoid") for e in doc["extra"]]:
            bag.add(f"extra must list {NOT_A_MUNI}")
    bag.report(r, name, f"{len(cols)} columns × {N_MUNIS:,} municipalities")


def _check_muni_keys(r: Report, ctx: Ctx, bag: Bag, cols: dict) -> None:
    missing = [k for k in MUNI_KEYS if k not in cols]
    if missing:
        bag.add("missing fixed columns", ", ".join(missing))
    full = {k: v for k, v in cols.items() if isinstance(v, list) and len(v) == N_MUNIS}
    codes = ctx.codes if ctx.codes and len(ctx.codes) == N_MUNIS else None
    for i, c in enumerate(full.get("cell", [])):
        if not ctx.land(c):
            bag.add("cell is not a land hex", i)
    for i, s in enumerate(full.get("state", [])):
        if codes and s != STATE_FIPS.index(codes[i][:2]):
            bag.add("state index does not match the code", codes[i])
    if ctx.city_ids is not None:
        for c in full.get("cbsa", []):
            if c is not None and c not in ctx.city_ids:
                bag.add("cbsa is not a city id", c)
    if any(not is_num(v) or v <= 0 for v in full.get("population", [])):
        bag.add("every municipality has a positive population")
    for part, whole in PARTS:
        if part in full and whole in full:
            over = sum(1 for a, b in zip(full[part], full[whole]) if is_num(a) and is_num(b) and a > b * 1.01 + 1)
            if over:
                r.warn(f"munis.json: {part} exceeds {whole} in {over} municipalities")


# ---------------------------------------------------------------- nation, states, cities


def check_taxes(bag, who: str, t) -> None:
    ok = isinstance(t, dict) and set(t) == {"year", "state", "municipal", "federal"} and set(t["municipal"]) == {"iptu", "iss", "itbi", "covers", "population"} \
        and set(t["federal"]) == {"total", "parts"} and (t["state"] is None or set(t["state"]) == {"icms", "ipva", "itcmd"})
    if not ok:
        return bag.add("taxes must be {year, state{icms, ipva, itcmd}|null, municipal{iptu, iss, itbi, covers, population}, federal{total, parts}}", who)
    n, of = t["municipal"]["covers"]
    if not 0 <= n <= of:
        bag.add("taxes.municipal.covers must be [with accounts, all]", who)
    parts = t["federal"]["parts"]
    if parts is not None and (sum(parts.values()) != t["federal"]["total"] or min(parts.values()) < 0):
        bag.add("taxes.federal.parts must be positive and add up to total", who)


def check_cash(bag, who: str, o) -> None:
    """credit, jobs_balance, amendments and, for Brazil and the states, pulse."""
    c, j, a, p = o["credit"], o["jobs_balance"], o["amendments"], o.get("pulse")
    if not (isinstance(c, dict) and set(c) == {"year", "grade", "debt", "spend", "cash", "town_halls"} and c["grade"] in (None, *GRADES) and all(num_or_none(c[k]) for k in ("debt", "spend", "cash"))):
        return bag.add(f"credit must be {{year, grade ({', '.join(GRADES)} or null), debt, spend, cash, town_halls}}", who)
    if c["grade"] is None and (c["spend"] is not None or c["cash"] is not None):
        bag.add("credit: spending and cash are published only with a grade", who)
    t = c["town_halls"]
    if not (t["covers"][0] <= t["covers"][1] and (t["debt"] is None) == (t["covers"][0] == 0) and sum(t.get("grades", [])) <= t["covers"][1]):
        bag.add("credit.town_halls must be {debt, revenue, covers [known, all], grades?}", who)
    if not (set(j) >= {"months", "net", "by"} and set(j["by"]) == {"farm", "industry", "construction", "trade", "services"} and abs(sum(j["by"].values()) - j["net"]) <= 100):
        bag.add("jobs_balance must be {months, net, by sector}, the sectors adding up to net but for the few jobs without one", who)
    if not (set(a) >= {"year", "town_halls", "population"} and num_or_none(a["town_halls"]) and (a["town_halls"] or 0) >= 0 and a["population"] <= o["population"]):
        bag.add("amendments must be {year, town_halls, population, state?}", who)
    if ("state" in a) != (p is not None) or p is not None and not (0 < p["unemployment"] < 30 and 1000 < p["building"] < 5000):
        bag.add("pulse must give unemployment (%) and the cost of building (R$/m²) of Brazil and each state", who)


def _econ(bag: Bag, o, who) -> bool:
    """The economic shape shared by the nation, the states and the cities."""
    if not bag.need(o, ECON_KEYS, "economy", who):
        return False
    for k, keys in (("yields", YIELD_KEYS), ("jobs", INDUSTRY_KEYS), ("formal_jobs", INDUSTRY_KEYS[:-1]), ("gdp_by_sector", SECTOR_KEYS)):
        v = o[k]
        if not isinstance(v, dict) or set(v) != set(keys) or not all(num_or_none(x) for x in v.values()):
            bag.add(f"{k} must have exactly its contract keys, number or null", who)
    for k in ("population", "pop2010", "workers", "formal_total", "income_pc", "gdp", "area_km2", "growth"):
        if not num_or_none(o[k]):
            bag.add(f"{k} is not a number or null", who)
    for k in RATES:
        if o[k] is not None and not (is_num(o[k]) and 0 <= o[k] <= 1):
            bag.add(f"{k} is not a 0..1 rate", who)
    if o["growth_years"] != [2010, 2022] or o["gdp_year"] != 2023 or o["gdp_sector_year"] != 2021:
        bag.add("growth_years/gdp_year/gdp_sector_year differ from [2010, 2022]/2023/2021", who)
    if is_num(o["growth"]) and is_num(o["population"]) and is_num(o["pop2010"]) and o["pop2010"]:
        if abs(o["growth"] - (o["population"] / o["pop2010"] - 1)) > 1e-3:
            bag.add("growth does not match population and pop2010", who)
    i = o["ideb"]
    if not (isinstance(i, dict) and set(i) == {"year", "early", "late", "high"} and all(i[k] is None or is_num(i[k]) and 0 <= i[k] <= 10 for k in ("early", "late", "high"))):
        bag.add("ideb must be {year, early, late, high}, scores 0..10 or null", who)
    h, c, t, d = o["health"], o["child_literacy"], o["transfers"], o["clearing"]
    if not (isinstance(h, dict) and set(h) == {"years", "births", "infant_deaths", "doctors", "dengue"} and set(h["dengue"]) == {"2024", "2025"}
            and all(num_or_none(x) for x in (h["births"], h["infant_deaths"], h["doctors"], *h["dengue"].values()))):
        bag.add("health must be {years, births, infant_deaths, doctors, dengue{2024, 2025}}", who)
    if not (isinstance(c, dict) and set(c) == {"year", "value", "goal_2030"} and all(c[k] is None or is_num(c[k]) and 0 <= c[k] <= 100 for k in ("value", "goal_2030"))):
        bag.add("child_literacy must be {year, value, goal_2030}, percentages 0..100 or null", who)
    if not (isinstance(t, dict) and set(t) == {"year", "fpm", "fundeb", "fundeb_population"} and all(num_or_none(t[k]) for k in ("fpm", "fundeb", "fundeb_population"))):
        bag.add("transfers must be {year, fpm, fundeb, fundeb_population}", who)
    check_taxes(bag, who, o["taxes"])
    check_cash(bag, who, o)
    if not (isinstance(d, dict) and set(d) == {"years", "km2", "by_year"} and num_or_none(d["km2"]) and abs(sum(d["by_year"].values()) - (d["km2"] or 0)) < 1):
        bag.add("clearing must be {years, km2, by_year}, the years adding up to km2", who)
    k = o["climate"]
    if not (isinstance(k, dict) and set(k) == {"years", "temp", "warm", "cold", "rain"} and all(num_or_none(k[x]) for x in ("temp", "warm", "cold", "rain"))
            and (k["temp"] is None or k["cold"] < k["temp"] < k["warm"])):
        bag.add("climate must be {years, temp, warm, cold, rain}, cold < temp < warm", who)
    s = o["services"]
    if not (isinstance(s, dict) and set(s) == {"water_lost", "sewage_treated", "full_time", "net_4g", "net_5g"}
            and all(x is None or is_num(x) and 0 <= x <= OVER_ONE.get(i, 1) for i, x in s.items())):
        bag.add("services must be {water_lost, sewage_treated, full_time, net_4g, net_5g}, shares or null", who)
    e = o["election"]
    if not (isinstance(e, dict) and set(e) == {"year", "voters", "turnout", "votes"} and set(e["votes"]) == {"13", "22"}):
        bag.add("election must be {year, voters, turnout, votes{13, 22}}", who)
    elif e["turnout"] is not None and not sum(e["votes"].values()) <= e["turnout"] <= e["voters"]:
        bag.add("election: votes <= turnout <= voters", who)
    g = o["gap"]
    if not (isinstance(g, dict) and is_num(g.get("ratio")) and isinstance(g.get("flag"), bool)
            and g.get("reason") in (("farm", "industry", "offices") if g.get("flag") else (None,))
            and (g["flag"] == (g["ratio"] >= 2.0) or abs(g["ratio"] - 2.0) < 0.01)):
        bag.add("gap must be {ratio, flag (ratio >= 2), reason}", who)
    return True


def _check_ranks(bag: Bag, rows: list, who: str) -> None:
    """Per key, rank = 1 + how many values are larger (equal values share it); null where the value is null, or zero except growth."""
    def value(o, k):
        if k == "gdp_per_capita":
            return o["gdp"] / o["population"] if is_num(o.get("gdp")) and o.get("population") else None
        return o.get(k) if k in ("population", "gdp", "growth") else (o.get("yields") or {}).get(k)

    if any(not isinstance(o.get("ranks"), dict) or set(o["ranks"]) != set(RANK_KEYS) for o in rows):
        bag.add(f"ranks must have exactly {RANK_KEYS}", who)
        return
    for k in RANK_KEYS:
        pairs = [(o["ranks"][k], value(o, k)) for o in rows]
        none = [v is None or (v == 0 and k != "growth") for _, v in pairs]
        if any((rk is None) != n for (rk, _), n in zip(pairs, none)):
            bag.add("rank and value disagree on null", k)
            continue
        have = [p for p, n in zip(pairs, none) if not n]
        if any(rk != 1 + sum(o > v for _, o in have) for rk, v in have):
            bag.add("rank order does not follow the value", k)


def check_nation(r: Report, ctx: Ctx, doc) -> None:
    bag = Bag()
    if not bag.need(doc, ["vintage", "year", "gdp_vintage", "nation", "yields", "industries", "industries_en"], "top level"):
        return bag.report(r, "nation.json", "")
    _econ(bag, doc["nation"], "nation")
    if [y.get("key") for y in doc["yields"]] != YIELD_KEYS:
        bag.add(f"yields must be {YIELD_KEYS} in order")
    for y in doc["yields"]:
        if bag.need(y, ["key", "icon", "emoji", "label", "label_en", "color", "unit", "description", "description_en"], "yield", y.get("key")):
            if y["icon"] != f"y-{y['key']}" or not COLOR.match(str(y["color"])):
                bag.add("yield: icon must be y-<key> and color #hex", y["key"])
    for k in ("industries", "industries_en"):
        if set(doc[k]) != set(INDUSTRY_KEYS):
            bag.add(f"{k} must have the CNAE section keys")
    bag.report(r, "nation.json", f"{doc['vintage']}, {len(doc['yields'])} yields")


def check_states(r: Report, ctx: Ctx, doc) -> None:
    bag = Bag()
    if not isinstance(doc, list) or [s.get("fips") for s in doc] != STATE_FIPS:
        bag.add("expected the 27 states in world order")
        return bag.report(r, "states.json", "")
    cells = Counter(o for o in ctx.owner or [] if o >= 0)
    keys = ["fips", "abbr", "name", "region", "capital", "capital_cell", "neighbors", "cells", "biomes", "land", "energy",
            "label", "ranks"]
    for i, s in enumerate(doc):
        who = s.get("abbr")
        if not (bag.need(s, keys, "state", who) and _econ(bag, s, who)):
            continue
        _elected(bag, s.get("governor"), f"{who} governor")
        if ctx.abbrs and who != ctx.abbrs[i]:
            bag.add("abbr differs from world.json", who)
        if not (isinstance(s["capital"], str) and s["capital"][:2] == s["fips"] and (not ctx.codes or s["capital"] in ctx.codes)):
            bag.add("capital is not a municipality of the state", who)
        if not ctx.land(s["capital_cell"]):
            bag.add("capital_cell is not a land hex", who)
        if ctx.owner and s["cells"] != cells[i]:
            bag.add("cells differs from the hexes the state owns", who)
        if not all(is_int(j) and 0 <= j < N_STATES and j != i and i in doc[j].get("neighbors", []) for j in s["neighbors"]):
            bag.add("neighbors must be symmetric state indices", who)
        for k, allowed in (("biomes", BIOME_KEYS[1:]), ("land", PCT_KEYS)):
            v = s[k]
            if not (isinstance(v, dict) and set(v) <= set(allowed) and all(is_num(x) and 0 <= x <= 1 for x in v.values())):
                bag.add(f"{k} must be {{key: 0..1 share}}", who)
        e = s["energy"]
        if e is not None and bag.need(e, ["unit", "total", "by_type", "sites", "note", "note_en"], "energy", who):
            if e["unit"] != "MW" or set(e["by_type"]) != set(e["sites"]) or abs(e["total"] - sum(e["by_type"].values())) > 1:
                bag.add("energy: unit, keys or total inconsistent", who)
        lab = s["label"]
        if lab is not None and not all(is_num(lab.get(k)) for k in ("x", "y", "angle", "size")):
            bag.add("label must be {x, y, angle, size}", who)
    _check_ranks(bag, doc, "states")
    bag.report(r, "states.json", f"{len(doc)} states, ranks in order")


def check_cities(r: Report, ctx: Ctx, doc) -> None:
    bag = Bag()
    if not isinstance(doc, list) or len(doc) != N_CITIES:
        bag.add(f"expected {N_CITIES} cities", len(doc) if isinstance(doc, list) else type(doc).__name__)
    rows = ctx.cities or []
    ids = [c.get("id") for c in rows]
    if len(set(ids)) != len(ids):
        bag.add("duplicate ids")
    pops = [c.get("population") or 0 for c in rows]
    if pops != sorted(pops, reverse=True):
        bag.add("not sorted by population, descending")
    keys = ["id", "name", "full", "states", "capital", "state_capital", "tier", "tier_name", "x", "y", "cell", "footprint",
            "counties", "ranks", "peers"]
    members = Counter()
    for c in rows:
        who = c.get("name")
        if not (bag.need(c, keys, "city", who) and _econ(bag, c, who)):
            continue
        if not (isinstance(c["id"], str) and c["id"].isdigit()):
            bag.add("id must be a string of digits", c["id"])
        if c["capital"] != (c["id"] == BRASILIA) or not isinstance(c["state_capital"], bool):
            bag.add("capital is Brasília only; state_capital is a boolean", who)
        if c["tier"] not in TIERS and c["population"] < 100_000:
            bag.add("neither tier 1A-3B nor 100,000 residents", who)
        if not c["states"] or (ctx.abbrs and not set(c["states"]) <= set(ctx.abbrs)):
            bag.add("states must be state abbreviations", who)
        if not (is_num(c["x"]) and is_num(c["y"]) and 0 <= c["x"] <= brgrid.WIDTH and 0 <= c["y"] <= brgrid.HEIGHT):
            bag.add("x/y outside the map", who)
        fp = c["footprint"]
        if not ctx.land(c["cell"]) or fp != sorted(set(fp)) or c["cell"] not in fp or not all(ctx.land(v) for v in fp):
            bag.add("cell/footprint must be land hexes, footprint sorted and holding the cell", who)
        members.update(c["counties"])
        if not c["counties"] or (ctx.codes and not set(c["counties"]) <= set(ctx.codes)):
            bag.add("counties must be municipality codes", who)
        if c["full"].count("/") != min(3, len(c["counties"])) or not c["full"].startswith(f"{who}/"):
            bag.add("full must name the main municipality and up to two others", who)
        peers = c["peers"]
        if not (len(peers) == 5 == len(set(peers)) and c["id"] not in peers and set(peers) <= ctx.city_ids):
            bag.add("peers must be 5 other city ids", who)
    for code, k in members.items():
        if k > 1:
            bag.add("municipality in two cities", code)
    cbsa = ctx.cols.get("cbsa")
    if cbsa and ctx.codes:
        mine = {code: c["id"] for c in rows for code in c.get("counties", [])}
        for code, v in zip(ctx.codes, cbsa):
            if mine.get(code) != v:
                bag.add("munis.cbsa and city counties disagree", code)
    _check_ranks(bag, [c for c in rows if "population" in c], "cities")
    shared = [n for n, k in Counter(c.get("cell") for c in rows).items() if k > 1]
    if shared:
        r.warn(f"cities.json: {len(shared)} hexes hold more than one city")
    bag.report(r, "cities.json", f"{len(rows)} cities, {sum(len(c.get('footprint', [])) for c in rows):,} footprint hexes")


# ---------------------------------------------------------------- lenses


def _calc_columns(calc: dict) -> list:
    return [k for f in ("num", "den", "col", "by", "base", "cols") if f in calc
            for k in (calc[f] if isinstance(calc[f], list) else [calc[f]])]


def check_lenses(r: Report, ctx: Ctx, doc) -> None:
    bag = Bag()
    if not bag.need(doc, ["vintage", "groups", "lenses"], "top level"):
        return bag.report(r, "lenses.json", "")
    groups = {g.get("id") for g in doc["groups"]}
    for g in doc["groups"]:
        bag.need(g, ["id", "name", "name_en"], "group", g.get("id"))
    ids = [x.get("id") for x in doc["lenses"]]
    if len(set(ids)) != len(ids):
        bag.add("duplicate lens ids")
    for i in LENS_IDS:
        if i not in ids:
            bag.add("contract lens missing", i)
    eager = (ctx.docs.get("munis") or {}).get("cols")
    keys = ["id", "group", "name", "name_en", "icon", "emoji", "unit", "unit_en", "format", "scale", "domain", "ramp",
            "higher_is", "source", "description", "description_en", "calc"]
    good = []
    for lens in doc["lenses"]:
        who = lens.get("id")
        if not bag.need(lens, keys, "lens", who):
            continue
        calc, d = lens["calc"], lens["domain"]
        if "values" in lens:
            bag.add("lenses.json holds definitions only, no values", who)
        if lens["group"] not in groups:
            bag.add("unknown group", who)
        if lens["icon"] != f"l-{who}" or lens["icon"] not in ctx.icons:
            bag.add("icon must be l-<id> from docs/ICONS.md", who)
        if lens["format"] not in LENS_FORMATS or lens["scale"] not in ("log", "linear") or lens["higher_is"] not in ("good", "bad", "neutral"):
            bag.add("bad format, scale or higher_is", who)
        if not (len(d) == 2 and all(is_num(v) for v in d) and d[0] < d[1]) or (lens["scale"] == "log" and d[0] <= 0):
            bag.add("domain must be [lo, hi], lo < hi (lo > 0 on a log scale)", who)
        if len(lens["ramp"]) < 2 or not all(COLOR.match(str(c)) for c in lens["ramp"]):
            bag.add("ramp must be 2 or more #hex colours", who)
        if ctx.source_ids is not None and lens["source"] not in ctx.source_ids:
            bag.add("source not in sources.json", f"{who}={lens['source']}")
        if lens["format"] == "category":
            cats = lens.get("categories") or []
            if len(cats) < 2 or not all({"id", "name", "name_en", "color"} <= c.keys() for c in cats):
                bag.add("category lens needs categories {id, name, name_en, color}", who)
            elif [c["color"] for c in cats] != lens["ramp"] or d != [0, len(cats) - 1]:
                bag.add("ramp/domain must follow the categories", who)
        if calc.get("kind") not in CALC_KINDS:
            bag.add("unknown calc kind", who)
        elif calc["kind"] == "cell":
            paths = calc["path"] if isinstance(calc["path"], list) else [calc["path"]]
            if all(p == "biome" or (p.startswith("pct.") and p[4:] in PCT_KEYS) or p in ("climate.temp", "climate.rain") or p in ctx.world for p in paths):
                good.append(lens)
            else:
                bag.add("calc: unknown world.json column", f"{who}: {paths}")
        elif eager is not None:
            missing = [k for k in [*_calc_columns(calc), *([lens["strength"]] if "strength" in lens else [])] if k not in eager]
            if missing:
                bag.add("calc: column not in munis.json", f"{who}: {', '.join(missing)}")
            elif any(isinstance(v, str) for k in _calc_columns(calc) for v in eager[k]):
                bag.add("calc: column holds text, which the lens engine reads as unknown", who)
            else:
                good.append(lens)
    bag.report(r, "lenses.json", f"{len(doc['lenses'])} lenses in {len(groups)} groups")
    _lens_values(r, ctx, good)


def _lens_values(r: Report, ctx: Ctx, lenses: list) -> None:
    """Compute each lens with the Python twin of the browser engine and check what comes out."""
    docs = {k: ctx.docs.get(k) for k in ("world", "weights", "munis")}
    if not (lenses and ctx.owner and all(isinstance(v, dict) for v in docs.values())):
        return
    from .build.lenses import hex_values

    land = [i for i, o in enumerate(ctx.owner) if o >= 0]
    bag, sparse = Bag(), []
    for lens in lenses:
        who = lens["id"]
        try:
            vals = hex_values(lens, docs["world"], docs["weights"], docs["munis"])
        except Exception as exc:
            bag.add("cannot be computed", f"{who}: {type(exc).__name__}: {exc}")
            continue
        known = [v for v in vals if v is not None]
        if len(vals) != ctx.n or any(v is not None and ctx.owner[i] < 0 for i, v in enumerate(vals)):
            bag.add("values must cover every cell and be null outside land", who)
        if lens["format"] == "category" and any(v != int(v) or not 0 <= v < len(lens.get("categories", [])) for v in known):
            bag.add("value outside the categories", who)
        if lens["format"] == "pct" and lens["calc"]["kind"] != "change" and any(not -1e-6 <= v <= OVER_ONE.get(who, 1.0101) for v in known):
            bag.add("pct values outside 0..1", who)
        share = sum(1 for i in land if vals[i] is None) / len(land)
        if share > LENS_NULL_WARN:
            sparse.append(f"{who} {share:.0%}")
    if sparse:
        r.warn(f"lenses over {LENS_NULL_WARN:.0%} unknown on land hexes: {', '.join(sparse)}")
    bag.report(r, "lens values", f"{len(lenses)} lenses computed on {len(land):,} land hexes")


# ---------------------------------------------------------------- lazy files and layers


def check_citizens(r: Report, ctx: Ctx, doc) -> None:
    bag = Bag()
    if not bag.need(doc, ["version", "vintage", "sources", "figures", "rows", "groups", "national", "cities"], "top level"):
        return bag.report(r, "citizens.json", "")
    groups = {}
    for row in CITIZEN_ROWS:
        g = doc["groups"].get(row)
        if not g:
            bag.add("row missing from groups", row)
            continue
        groups[row] = [x.get("key") for x in g]
        for x in g:
            bag.need(x, ["key", "label", "label_en"], "group", x.get("key"))
            if row in CITIZEN_KEYS and x.get("icon") != f"c-{x.get('key')}":
                bag.add("icon must be c-<key>", x.get("key"))
        if row in CITIZEN_KEYS and not set(groups[row]) <= set(CITIZEN_KEYS[row]):
            bag.add("unknown figure key (docs/ICONS.md)", row)
    for extra in set(doc["groups"]) - set(CITIZEN_ROWS):
        bag.add("row not in the contract", extra)
    if "religion" in doc["figures"]:
        bag.add("the religion row has no figures")
    if ctx.city_ids is not None and set(doc["cities"]) != ctx.city_ids:
        bag.add("cities must be exactly the city ids", len(set(doc["cities"]) ^ ctx.city_ids))
    for who, city in [("national", doc["national"]), *doc["cities"].items()]:
        if city is None:
            continue
        for row, keys in groups.items():
            v = city.get(row)
            if v is None or not bag.need(v, ["total", "counts", "shares"], row, who):
                continue
            if set(v["counts"]) != set(keys) or not all(is_num(x) and x >= 0 for x in v["counts"].values()):
                bag.add(f"{row}: counts must cover the row's groups", who)
            if not all(is_num(x) and 0 <= x <= 1 for x in v["shares"].values()) or sum(v["shares"].values()) > 1.02:
                bag.add(f"{row}: shares must be 0..1 and add up to at most 1", who)
            n = doc["figures"].get(row)
            if n and v["total"] and sum((v.get("figures") or {}).values()) != n:
                bag.add(f"{row}: figures do not add up to {n}", who)
        if any(s.get("row") == "religion" for s in city.get("specialists") or []):
            bag.add("religion has no specialists or ranking", who)
    bag.report(r, "citizens.json", f"{len(doc['cities'])} cities")


def check_districts(r: Report, ctx: Ctx, doc) -> None:
    bag = Bag()
    if not bag.need(doc, ["version", "vintage", "sources", "rule", "catalog", "industries", "national", "cities"], "top level"):
        return bag.report(r, "districts.json", "")
    if [d.get("id") for d in doc["catalog"]] != DISTRICT_IDS:
        bag.add("catalog must be the 17 contract ids in order")
    for d in doc["catalog"]:
        bag.need(d, ["id", "name", "name_en", "icon", "naics", "description", "description_en"], "catalog", d.get("id"))
        if d.get("icon") != f"d-{d.get('id')}" or d.get("icon") not in ctx.icons:
            bag.add("icon must be d-<id>", d.get("id"))
    if "counties" in doc:
        bag.add("the counties map is omitted by contract")
    if ctx.city_ids is not None and set(doc["cities"]) != ctx.city_ids:
        bag.add("cities must be exactly the city ids", len(set(doc["cities"]) ^ ctx.city_ids))
    infra, ports = ctx.docs.get("infrastructure"), None
    if infra:
        ports = {p.get("cell") for p in infra.get("ports", [])}
        ports |= {j for c in list(ports) if is_int(c) for j in brgrid.GRID.neighbours(c)}
    feet = {c.get("id"): set(c.get("footprint", [])) for c in ctx.cities or []}
    for cid, row in doc["cities"].items():
        if row is None:
            continue
        ds = row.get("districts", [])
        if len(ds) > 4 or any(d.get("id") not in DISTRICT_IDS[:-1] for d in ds):
            bag.add("at most 4 known districts per city, never homes", cid)
        if ports is not None and any(d.get("id") == "harbor" for d in ds) and not feet.get(cid, set()) & ports:
            bag.add("harbor without a port in the footprint or one hex away", cid)
    bag.report(r, "districts.json", f"{len(doc['cities'])} cities, {len(doc['catalog'])} district types")


def _place_refs(bag: Bag, ctx: Ctx, s: dict, what: str) -> None:
    who = s.get("id") or s.get("name")
    if s.get("county") is not None and ctx.codes and s["county"] not in ctx.codes:
        bag.add(f"{what}: unknown county", who)
    if s.get("state") is not None and ctx.abbrs and s["state"] not in ctx.abbrs:
        bag.add(f"{what}: unknown state", who)
    if s.get("cbsa") is not None and ctx.city_ids is not None and s["cbsa"] not in ctx.city_ids:
        bag.add(f"{what}: cbsa is not a city id", who)


def check_infrastructure(r: Report, ctx: Ctx, doc) -> None:
    bag = Bag()
    keys = ["version", "vintage", "sources", "road_classes", "roads", "state_road_classes", "state_roads", "rail", "waterways", "power_lines", "ports", "airports"]
    if not bag.need(doc, keys, "top level"):
        return bag.report(r, "infrastructure.json", "")
    if [c.get("id") for c in doc["road_classes"]] != ["br"]:
        bag.add("road_classes must be the single class br")
    for key, width in (("roads", 3), ("state_roads", 3), ("rail", 3), ("waterways", 2), ("power_lines", 3)):
        for link in doc[key]:
            if not (len(link) >= width and is_int(link[0]) and is_int(link[1]) and 0 <= link[0] < link[1] < ctx.n
                    and link[1] in brgrid.GRID.neighbours(link[0])):
                bag.add(f"{key}: not a link between neighbouring hexes (a < b)", link[:3])
    if both := {tuple(x[:2]) for x in doc["roads"]} & {tuple(x[:2]) for x in doc["state_roads"]}:
        bag.add("state_roads repeats a link of a federal highway", next(iter(both)))
    for link in doc["power_lines"]:
        if len(link) > 2 and not (is_num(link[2]) and 0 < link[2] <= 1000):
            bag.add("power_lines: third value is the voltage in kV", link)
    for key, value in (("ports", "tons"), ("airports", "enplanements")):
        for s in doc[key]:
            if not bag.need(s, ["id", "name", "x", "y", "cell", "county", "state", "cbsa", value], key, s.get("id")):
                continue
            if not ctx.land(s["cell"]) or not num_or_none(s[value]) or (s[value] or 0) < 0:
                bag.add(f"{key}: cell must be land and {value} a non-negative number or null", s["id"])
            _place_refs(bag, ctx, s, key)
    bag.report(r, "infrastructure.json", f"{len(doc['roads']):,} road, {len(doc['state_roads']):,} state road, {len(doc['rail']):,} rail, {len(doc['waterways']):,} waterway, "
               f"{len(doc['power_lines']):,} power links; {len(doc['ports'])} ports, {len(doc['airports'])} airports")


def check_protected(r: Report, ctx: Ctx, doc) -> None:
    bag = Bag()
    if not bag.need(doc, ["version", "sources", "kinds", "pct", "items"], "top level"):
        return bag.report(r, "protected.json", "")
    if [k.get("id") for k in doc["kinds"]] != PROTECTED_KINDS:
        bag.add(f"kinds must be {PROTECTED_KINDS}")
    for k in doc["kinds"]:
        bag.need(k, ["id", "name", "name_en", "color"], "kind", k.get("id"))
    if set(doc["pct"]) != set(PROTECTED_KINDS):
        bag.add("pct needs one array per kind")
    for k, arr in doc["pct"].items():
        if _cells(bag, f"pct.{k}", arr, ctx.n, 0, 100) and ctx.owner and any(v and ctx.owner[i] < 0 for i, v in enumerate(arr)):
            bag.add("protected share outside land", k)
    for it in doc["items"]:
        if not (it.get("name") and it.get("kind") in PROTECTED_KINDS and ctx.land(it.get("cell")) and is_num(it.get("km2")) and it["km2"] >= 0):
            bag.add("item needs name, kind, a land cell and km2", it.get("name"))
    bag.report(r, "protected.json", f"{len(doc['items'])} protected areas")


def check_resources(r: Report, ctx: Ctx, doc) -> None:
    bag = Bag()
    if not bag.need(doc, ["types", "items", "summary"], "top level"):
        return bag.report(r, "resources.json", "")
    types = {}
    for t in doc["types"]:
        tid = t.get("id")
        if not bag.need(t, ["id", "name", "name_en", "category", "class", "emoji", "icon", "color", "unit", "description",
                            "description_en", "source"], "type", tid):
            continue
        types[tid] = t
        if t["icon"] != f"r-{tid}" or t["icon"] not in ctx.icons:
            bag.add("type: id must be an r- icon of docs/ICONS.md and icon r-<id>", tid)
        if t["category"] not in ("energy", "mineral", "agri") or t["class"] not in ("bonus", "luxury", "strategic") or not COLOR.match(str(t["color"])):
            bag.add("type: bad category, class or color", tid)
        if ctx.source_ids is not None and t["source"] not in ctx.source_ids:
            bag.add("type: source not in sources.json", t["source"])
    count, total, known, st_count = Counter(), Counter(), Counter(), Counter()
    for it in doc["items"]:
        if not bag.need(it, ["type", "name", "x", "y", "cell", "value", "detail", "detail_en", "state", "cbsa"], "item", it.get("name")):
            continue
        t = it["type"]
        if t not in types:
            bag.add("item of unknown type", t)
        # oil and gas fields may stand on the sea
        at_sea = t in ("oil", "gas") and ctx.owner and is_int(it["cell"]) and 0 <= it["cell"] < ctx.n and ctx.owner[it["cell"]] == -1
        if not ((ctx.land(it["cell"]) or at_sea) and is_num(it["x"]) and is_num(it["y"]) and num_or_none(it["value"])
                and 0 <= it["x"] <= brgrid.WIDTH and 0 <= it["y"] <= brgrid.HEIGHT):
            bag.add("item: cell must be land (or sea for oil and gas), x/y on the map, value a number or null", it["name"])
        if it.get("source") is not None and ctx.source_ids is not None and it["source"] not in ctx.source_ids:
            bag.add("item: source not in sources.json", it["source"])
        _place_refs(bag, ctx, it, "item")
        count[t] += 1
        if is_num(it["value"]):
            total[t] += it["value"]
            known[t] += 1
        if it["state"]:
            st_count[it["state"], t] += 1
    s = doc["summary"]
    if bag.need(s, ["note", "note_en", "national", "states"], "summary"):
        for t in types:
            row = s["national"].get(t, {})
            want = None if t in NOT_ADDITIVE or (count[t] and not known[t]) else total[t]
            got = row.get("value")
            if row.get("count") != count[t] or (want is None) != (got is None) or (want is not None and abs(got - want) > 1):
                bag.add("summary.national does not match the items", t)
        if {(a, t): v.get("count") for a, rows in s["states"].items() for t, v in rows.items()} != dict(st_count):
            bag.add("summary.states does not match the items")
    bag.report(r, "resources.json", f"{len(types)} types, {len(doc['items'])} items")


def _elected(bag: Bag, o, who) -> None:
    """A governor: {name, party}. Null = not in TSE's file."""
    if o is not None and not (isinstance(o, dict) and set(o) == {"name", "party"} and all(isinstance(v, str) and v for v in o.values())):
        bag.add("must be {name, party} or null", who)


def _race(bag: Bag, race, people: int, who) -> None:
    """[valid votes, [[person, votes], ...]], most votes first; the people listed never exceed the total."""
    valid, rows = race
    votes = [v for _, v in rows]
    if votes != sorted(votes, reverse=True) or not all(isinstance(v, int) and v > 0 for v in votes) or sum(votes) > valid:
        bag.add("race: votes out of order or above the total", who)
    if not all(isinstance(i, int) and 0 <= i < people for i, _ in rows):
        bag.add("race: unknown person", who)


def check_votes(r: Report, ctx: Ctx, doc, name: str) -> None:
    bag = Bag()
    if not bag.need(doc, ["version", "vintage", "vintage_en", "uf", "state", "cities", "munis", "people"], "top level"):
        return bag.report(r, name, "")
    people, state = doc["people"], doc["state"]
    if name != f"votes-{doc['uf'].lower()}.json":
        bag.add("uf does not match the file name", doc["uf"])
    if not all(len(p) == 3 and p[0] and p[1] and p[2] in (0, 1) for p in people):
        bag.add("people must be [name, party, elected 0/1]")
    for who, x in [("state", state), *doc["cities"].items(), *doc["munis"].items()]:
        for k in RACES:
            if k in x:
                _race(bag, x[k], len(people), f"{who} {k}")
        for k in DEPUTIES:
            if f"{k}_parties" in x and sum(p[1] for p in x[f"{k}_parties"]) > x[k][0]:
                bag.add("party votes above the total", f"{who} {k}")
    for code, x in doc["munis"].items():
        if ctx.codes and code not in ctx.codes and code != NOT_A_MUNI:
            bag.add("unknown municipality", code)
        if "mayor" in x and sum(v[3] for v in x["mayor"]["votes"]) != 1:
            bag.add("mayor: exactly one elected", code)
    if ctx.city_ids is not None and not set(doc["cities"]) <= set(ctx.city_ids):
        bag.add("unknown city")
    for k in ("gov1", "sen"):  # a state's total is the sum of its municipalities
        if state[k][0] != sum(x[k][0] for x in doc["munis"].values()):
            bag.add("state total differs from its municipalities", k)
    for k in DEPUTIES:
        if len(state[k][1]) != sum(p[2] for p in state[f"{k}_parties"]) or state[k][0] != sum(x[k][0] for x in doc["munis"].values()):
            bag.add("deputies: seats or votes do not add up", k)
    bag.report(r, name, f"{len(doc['munis'])} municipalities, {len(state['fed'][1])} federal and {len(state['loc'][1])} state deputies")


def check_wonders(r: Report, ctx: Ctx, doc) -> None:
    bag = Bag()
    if not bag.need(doc, ["version", "vintage", "sources", "wonders"], "top level"):
        return bag.report(r, "wonders.json", "")
    seen = Counter(w.get("id") for w in doc["wonders"])
    for w in doc["wonders"]:
        who = w.get("id")
        if not bag.need(w, ["id", "name", "kind", "motif", "x", "y", "cell", "county", "state", "cbsa", "curated"], "wonder", who):
            continue
        if seen[who] > 1:
            bag.add("duplicate id", who)
        if w["kind"] not in WONDER_KINDS or w["motif"] not in ctx.icons:
            bag.add("kind must be natural|world|landmark and motif an id of docs/ICONS.md", who)
        if w["motif"] == "university" and w["kind"] != "landmark":
            bag.add("universities are landmarks", who)
        if not (ctx.land(w["cell"]) and is_num(w["x"]) and is_num(w["y"]) and all(ctx.land(c) for c in w.get("cells") or [])):
            bag.add("cell/cells must be land hexes, x/y numbers", who)
        _place_refs(bag, ctx, w, "wonder")
    bag.report(r, "wonders.json", f"{len(doc['wonders'])} wonders")


def check_sources(r: Report, ctx: Ctx, doc) -> None:
    bag = Bag()
    if not isinstance(doc, list):
        bag.add("expected a list")
        return bag.report(r, "sources.json", "")
    keys = ["id", "title", "publisher", "homepage", "license", "description", "used_for", "vintage", "files"]
    for s in doc:
        who = s.get("id")
        if not bag.need(s, keys, "source", who):
            continue
        if not str(s["license"]).strip():
            bag.add("source without a licence", who)
        if not (s.get("title_en") and s.get("description_en") and s.get("used_for_en")):
            bag.add("source text needs Portuguese with English siblings; no info_en in pipeline/sources", who)
        for f in s["files"]:
            if not (bag.need(f, ["file", "url", "retrieved", "sha256", "bytes"], "file", who)
                    and re.fullmatch(r"[0-9a-f]{64}", str(f["sha256"]))):
                bag.add("file entry needs url, date, sha256 and bytes", who)
        if not s["files"]:
            r.warn(f"sources.json {who}: no files cited (not fetched or processed yet?)")
    ids = [s.get("id") for s in doc]
    if len(set(ids)) != len(ids):
        bag.add("duplicate ids")
    bag.report(r, "sources.json", f"{len(doc)} sources, {sum(len(s.get('files', [])) for s in doc)} files")


# The event layers: totals are tied together by the check() of each builder; here, shapes and references.
def _event_top(bag: Bag, ctx: Ctx, doc, keys) -> bool:
    ok = bag.need(doc, ["version", "sources", "note", "note_en", *keys], "top level")
    for s in (doc.get("sources") or []) if isinstance(doc, dict) else []:
        if ctx.source_ids is not None and s not in ctx.source_ids:
            bag.add("source not in sources.json", s)
    return ok


def _on_map(ctx: Ctx, x, y, cell) -> bool:
    return is_num(x) and is_num(y) and 0 <= x <= brgrid.WIDTH and 0 <= y <= brgrid.HEIGHT and ctx.land(cell)


def check_flights(r: Report, ctx: Ctx, doc) -> None:
    bag = Bag()
    if not _event_top(bag, ctx, doc, ["year", "total", "left_out", "nodes", "airports", "routes"]):
        return bag.report(r, "flights.json", "")
    for n in doc["nodes"]:
        if not (bag.need(n, ["id", "name", "state", "x", "y", "cell", "cbsa", "county"], "node", n.get("name")) and _on_map(ctx, n["x"], n["y"], n["cell"])):
            bag.add("node needs a place on land", n.get("name"))
        _place_refs(bag, ctx, n, "node")
    for t in doc["routes"]:
        if not (len(t) == 5 and all(is_int(v) for v in t[:4]) and t[4] and all(len(leg) == 3 and is_int(leg[2]) for leg in t[4])):
            bag.add("route must be [node, node, passengers, flights, airport pairs]", t[:2])
    if [t[2] for t in doc["routes"]] != sorted((t[2] for t in doc["routes"]), reverse=True):
        bag.add("routes must come busiest first")
    bag.report(r, "flights.json", f"{len(doc['routes'])} routes between {len(doc['nodes'])} places")


def check_reservoirs(r: Report, ctx: Ctx, doc) -> None:
    bag = Bag()
    if not _event_top(bag, ctx, doc, ["date", "date_before", "stored_energy", "unplaced", "reservoirs"]):
        return bag.report(r, "reservoirs.json", "")
    for v in doc["reservoirs"]:
        if not (bag.need(v, ["id", "name", "river", "storage", "pct", "pct_before", "level_m", "useful_hm3", "x", "y", "cell", "county", "state", "cbsa"], "reservoir", v.get("name"))
                and _on_map(ctx, v["x"], v["y"], v["cell"]) and isinstance(v["storage"], bool)
                and all(num_or_none(v[k]) for k in ("pct", "pct_before", "level_m", "useful_hm3"))):
            bag.add("reservoir needs a place on land and numbers or null", v.get("name"))
        _place_refs(bag, ctx, v, "reservoir")
    bag.report(r, "reservoirs.json", f"{len(doc['reservoirs'])} reservoirs, {sum(v['pct'] is not None for v in doc['reservoirs'])} with a percentage")


def check_disasters(r: Report, ctx: Ctx, doc) -> None:
    bag = Bag()
    if not _event_top(bag, ctx, doc, ["years", "min_deaths", "min_displaced", "drought_note", "drought_note_en", "groups", "types", "by_year", "without_record", "events", "munis"]):
        return bag.report(r, "disasters.json", "")
    groups = {g.get("id") for g in doc["groups"]}
    for g in doc["groups"]:
        if not (bag.need(g, ["id", "name", "name_en", "color", "records", "deaths", "displaced"], "group", g.get("id")) and COLOR.match(str(g["color"]))):
            bag.add("group needs a color", g.get("id"))
    for t in doc["types"]:
        if not (bag.need(t, ["name", "name_en", "group"], "type", t.get("name")) and t["group"] in groups):
            bag.add("type of unknown group", t.get("name"))
    bag.need(doc["munis"], ["records", "deaths", "displaced", "floods", "drought_years"], "munis")
    for e in doc["events"]:
        if not (len(e) == 6 and ctx.land(e[1]) and re.fullmatch(r"\d{4}-\d\d-\d\d", str(e[2])) and 0 <= e[3] < len(doc["types"])):
            bag.add("event must be [municipality, land cell, date, type, deaths, displaced]", e[:3])
    bag.report(r, "disasters.json", f"{len(doc['events'])} large events, {doc['without_record']} municipalities without a record")


def check_works(r: Report, ctx: Ctx, doc) -> None:
    bag = Bag()
    if not _event_top(bag, ctx, doc, ["date", "situations", "kinds", "agencies", "states", "munis", "fields", "items"]):
        return bag.report(r, "works.json", "")
    for t in doc["situations"] + doc["kinds"]:
        bag.need(t, ["id", "name", "name_en"], "situation or kind", t.get("id"))
    if ctx.abbrs and set(doc["states"]) != set(ctx.abbrs):
        bag.add("states must be the 27 federal units")
    n_munis = len(ctx.codes or [])
    for t in doc["items"]:
        w = dict(zip(doc["fields"], t))
        if len(t) != len(doc["fields"]) or not (_on_map(ctx, w["x"], w["y"], w["cell"]) and 0 <= w["muni"] < n_munis and 0 <= w["situation"] < len(doc["situations"])
                                                and 0 <= w["kind"] < len(doc["kinds"]) and 0 <= w["agency"] < len(doc["agencies"]) and num_or_none(w["value"])
                                                and (w["done"] is None or 0 <= w["done"] <= 100)):
            bag.add("work with a bad place, reference or number", w.get("name") or w.get("contract"))
    bag.report(r, "works.json", f"{len(doc['items'])} stalled or unfinished works on the map")


def check_prisons(r: Report, ctx: Ctx, doc) -> None:
    """The shape only: pipeline/build/prisons.py checks that the numbers add up."""
    bag = Bag()
    if not _event_top(bag, ctx, doc, ["date", "total", "unplaced", "unit_fields", "munis"]):
        return bag.report(r, "prisons.json", "")
    for m in doc["munis"]:
        if not (bag.need(m, ["muni", "held", "places", "x", "y", "cell", "units"], "municipality", m.get("muni")) and _on_map(ctx, m["x"], m["y"], m["cell"])
                and 0 <= m["muni"] < len(ctx.codes or []) and m["units"]):
            bag.add("municipality needs a place on land and at least one prison", m.get("muni"))
        elif any(len(u) != len(doc["unit_fields"]) or not (u[0] and is_int(u[1]) and is_int(u[2]) and u[1] >= 0 < u[2] and u[3] in ("m", "f", "mf")) for u in m["units"]):
            bag.add("prison must be [name, held, places > 0, m|f|mf, federal]", m["muni"])
    if [m["held"] for m in doc["munis"]] != sorted((m["held"] for m in doc["munis"]), reverse=True):
        bag.add("municipalities must come most prisoners first")
    bag.report(r, "prisons.json", f"{doc['total']['units']} prisons in {len(doc['munis'])} municipalities")


def check_state_gov(r: Report, ctx: Ctx, doc) -> None:
    """The shape only: pipeline/build/state_gov.py checks that the numbers add up."""
    bag = Bag()
    if not bag.need(doc, ["version", "sources", "years", "tools", "places"], "top level"):
        return bag.report(r, "state_gov.json", "")
    if ctx.source_ids is not None and (bad := [s for s in doc["sources"] if s not in ctx.source_ids]):
        bag.add("source not in sources.json", ", ".join(bad))
    if ctx.abbrs and set(doc["places"]) != {"1", *ctx.abbrs}:
        bag.add("places must be Brazil and the 27 federal units")
    for t in doc["tools"]:
        bag.need(t, ["key", "year", "label", "label_en"], "tool", t.get("key"))
    for pid, p in doc["places"].items():
        if not bag.need(p, ["staff", "tools", "police", "prisons", "court"], "place", pid):
            continue
        if len(p["tools"]) != len(doc["tools"]) or (pid != "1" and set(p["tools"]) - set("01p?")):
            bag.add("tools: one of 1, 0, p, ? for each", pid)
        if not 1 <= p["court"]["ruling_months"] <= 60 or not p["prisons"]["pretrial"][0] <= p["prisons"]["pretrial"][1] <= p["prisons"]["held"]:
            bag.add("court or prison figure out of range", pid)
    bag.report(r, "state_gov.json", f"{len(doc['places'])} places, {len(doc['tools'])} rules and services")


def check_congress(r: Report, ctx: Ctx, doc) -> None:
    """The shape only: pipeline/build/power.py checks that the numbers add up."""
    bag = Bag()
    if not bag.need(doc, ["version", "sources", "years", "checked", "listed", "majorities", "seats", "states", "votes", "assemblies", "councils"], "top level"):
        return bag.report(r, "congress.json", "")
    if ctx.source_ids is not None and (bad := [s for s in doc["sources"] if s not in ctx.source_ids]):
        bag.add("source not in sources.json", ", ".join(bad))
    if ctx.abbrs and any(set(x) != set(ctx.abbrs) for x in (doc["states"], doc["assemblies"], doc["votes"]["camara"]["uf"], doc["votes"]["senado"]["uf"])):
        bag.add("states, assemblies and votes by state must be the 27 federal units")
    for uf, s in doc["states"].items():
        if len(s["senado"]) != 3 or any(len(x) != 4 or x[2] not in (2031, 2035) or x[3] not in (0, 1) for x in s["senado"]):
            bag.add("three senators of [name, party, last year, under dispute]", uf)
    bag.report(r, "congress.json", f"{len(doc['states'])} states, {len(doc['votes']['camara']['party'])} parties with votes")


def check_bills(r: Report, ctx: Ctx, doc) -> None:
    bag = Bag()
    if not bag.need(doc, ["version", "sources", "day", "majorities", "groups", "bills"], "top level"):
        return bag.report(r, "bills.json", "")
    if ctx.source_ids is not None and (bad := [s for s in doc["sources"] if s not in ctx.source_ids]):
        bag.add("source not in sources.json", ", ".join(bad))
    for b in doc["bills"]:
        who = f"{b.get('kind')} {b.get('number')}/{b.get('year')}"
        if bag.need(b, ["house", "kind", "number", "year", "last", "group", "passed", "majority", "name", "name_en", "url"], "bill", who):
            if b["house"] not in ("camara", "senado") or b["passed"] not in (None, "camara", "senado", "both") or b["majority"] not in ("simple", *doc["majorities"]):
                bag.add("bill: unknown house or majority", who)
    if len({(b["house"], b["kind"], b["number"], b["year"]) for b in doc["bills"]}) != len(doc["bills"]):
        bag.add("a bill is listed twice")
    bag.report(r, "bills.json", f"{len(doc['bills'])} bills in {len(doc['groups'])} themes")


def _government(name: str, keys: list[str], lists: dict[str, list[str]], count: str):
    """A check of the shape only: pipeline/build/government.py checks that the numbers add up. lists: dotted path of a list -> the keys each row needs."""
    def run(r: Report, ctx: Ctx, doc) -> None:
        bag = Bag()
        if not bag.need(doc, ["version", "sources", *keys], "top level"):
            return bag.report(r, f"{name}.json", "")
        if ctx.source_ids is not None and (bad := [s for s in doc["sources"] if s not in ctx.source_ids]):
            bag.add("source not in sources.json", ", ".join(bad))
        for path, need in lists.items():
            rows = doc
            for k in path.split("."):
                rows = rows[k]
            for row in rows:
                who = str(row.get("id") or row.get("number") or row.get("name"))
                if bag.need(row, need, path, who) and any(k.endswith("_en") and not (str(row[k]).strip() and str(row[k[:-3]]).strip()) for k in need):
                    bag.add(f"{path}: empty text", who)
        bag.report(r, f"{name}.json", f"{len(doc[count] if count in doc else doc['measures']['open'])} {count}")
    return run


NAMES = ["name", "name_en"]
check_powers = _government("powers", ["groups", "powers", "laws"], {"groups": ["id", *NAMES], "powers": ["id", "group", "art", "needs", *NAMES, "how", "how_en", "limit", "limit_en"],
                           "laws": ["id", "kind", "number", "year", "url", "ministries", *NAMES, "says", "says_en", "change", "change_en"]}, "powers")
check_ministries = _government("ministries", ["year", "day", "nation", "budgets", "ministries"], {"ministries": ["id", "short", *NAMES, "does", "does_en", "duties", "budget", "bodies", "actions"]}, "ministries")
check_acts = _government("acts", ["day", "measures", "vetoes", "authors"], {"measures.open": ["number", "year", "date", "until", "credit", "money", *NAMES], "vetoes.open": ["number", "year", "date", "total", *NAMES]}, "measures waiting")
check_positions = _government("positions", ["years", "listed", "subjects"], {"subjects": ["id", *NAMES, "votes", "nation", "party"]}, "subjects")
check_amendments = _government("amendments", ["years", "kinds", "subject_year", "subjects", "party_years", "parties"], {"subjects": [*NAMES, "money", "kinds"]}, "subjects")


def check_outlook(r: Report, ctx: Ctx, doc) -> None:
    bag = Bag()
    if not bag.need(doc, ["version", "sources", "note", "note_en", "years", "forecast_date", "indicators", "budget"], "top level"):
        return bag.report(r, "outlook.json", "")
    for i in doc["indicators"]:
        bag.need(i, ["key", "name", "name_en", "format", "higher_is_good", "description", "description_en", "source", "when", "when_en", "value", "points", "forecast"], "indicator", i.get("key"))
        if ctx.source_ids is not None and i.get("source") not in ctx.source_ids:
            bag.add("indicator: source not in sources.json", i.get("key"))
    if doc["years"] != [2027, 2028, 2029, 2030]:
        bag.add("years must be 2027 to 2030")
    bag.report(r, "outlook.json", f"{len(doc['indicators'])} national indicators")


def check_services(r: Report, ctx: Ctx, doc) -> None:
    """The shape only: pipeline/build/services.py checks that the numbers add up."""
    bag = Bag()
    if not bag.need(doc, ("version", "sources", "years", "sold_limit", "rules", "munis", "extra", "places"), "services"):
        return bag.report(r, "services.json", "")
    if ctx.source_ids is not None and (bad := [s for s in doc["sources"] if s not in ctx.source_ids]):
        bag.add("source not in sources.json", ", ".join(bad))
    keys = set(doc["munis"])
    if len(doc["rules"]) != 12 or any(set(x) != {"key", "label", "label_en"} for x in doc["rules"]):
        bag.add("rules must be 12 of {key, label, label_en}")
    for code, row in doc["extra"].items():
        if set(row) != keys:
            bag.add("an extra municipality must have the keys of munis", code)
    for pid, p in doc["places"].items():
        state = isinstance(p.get("rules"), list)
        if set(p) - {"covers"} != keys - ({"network", "sold"} if state else set()):
            bag.add("a place must have the keys of munis (Brazil and states: without network and sold)", pid)
        elif state and any(not 0 <= yes <= known <= 5570 for yes, known in p["rules"]):
            bag.add("rules of Brazil and the states: 0 <= yes <= answered", pid)
    bag.report(r, "services.json", f"{len(keys)} columns, {len(doc['rules'])} rules, {len(doc['places'])} places")


def check_spending(r: Report, ctx: Ctx, doc) -> None:
    """The shape only: pipeline/build/spending.py checks that the numbers add up."""
    bag = Bag()
    if not bag.need(doc, ("version", "sources", "year", "areas", "audit_court", "munis", "extra", "places", "states", "union"), "spending"):
        return bag.report(r, "spending.json", "")
    if ctx.source_ids is not None and (bad := [s for s in doc["sources"] if s not in ctx.source_ids]):
        bag.add("source not in sources.json", ", ".join(bad))
    if ctx.abbrs and set(doc["states"]) != set(ctx.abbrs):
        bag.add("states must be the 27 federal units")
    for pid, p in doc["places"].items():
        if p and not (0 < p["covers"][0] <= p["covers"][1] and p["council"]["covers"] <= p["covers"][0]):
            bag.add("covers must be [known, all]", pid)
    bag.report(r, "spending.json", f"{len(doc['places'])} places, {len(doc['areas'])} areas")


def check_payroll(r: Report, ctx: Ctx, doc) -> None:
    """The shape only: pipeline/build/payroll.py checks that the numbers add up."""
    bag = Bag()
    if not bag.need(doc, ("version", "sources", "years", "monthly", "types", "munis", "extra", "places", "states", "nation"), "payroll"):
        return bag.report(r, "payroll.json", "")
    if ctx.source_ids is not None and (bad := [s for s in doc["sources"] if s not in ctx.source_ids]):
        bag.add("source not in sources.json", ", ".join(bad))
    if ctx.abbrs and set(doc["states"]) != set(ctx.abbrs):
        bag.add("states must be the 27 federal units")
    for uf, s in doc["states"].items():
        if bag.need(s, ("accounts", "court", "prosecutors", "congress", "federal"), "state", uf):
            for who in ("court", "prosecutors"):
                for year, x in s[who]["years"].items():
                    if x and (set(x["types"]) != set(doc["types"]) or not 20_000 <= x["base"] / x["member_months"] <= 60_000 or x["extras"] / x["member_months"] > 250_000):
                        bag.add(f"{who}: types or average pay out of range", f"{uf} {year}")
    for pid, p in doc["places"].items():
        for part in ("accounts", "staff", "council"):
            if p[part] and not 0 < p[part]["covers"][0] <= p[part]["covers"][1]:
                bag.add("covers must be [known, all]", pid)
    text = json.dumps(doc, ensure_ascii=False).lower()
    if any(k in text for k in ('"nome"', '"cpf"', '"pessoa"')):
        bag.add("a key of the raw files that names a person")
    bag.report(r, "payroll.json", f"{len(doc['places'])} places, {len(doc['states'])} states, {len(doc['types'])} types of extras")


def check_audit(r: Report, ctx: Ctx, doc) -> None:
    """The shape only: pipeline/build/audit.py checks each case against the rules of wording."""
    bag = Bag()
    if not bag.need(doc, ("version", "sources", "date", "note", "note_en", "statuses", "rules", "cases", "unsettled"), "audit"):
        return bag.report(r, "audit.json", "")
    keys = ("id", "geoid", "uf", "place", "slot", "subject", "period", "published", "rule", "status", "refused", "why", "checked", "links", "official", "money", "date", "cell")
    codes = {c["geoid"] for c in (ctx.docs.get("world") or {}).get("counties", [])} | {NOT_A_MUNI}
    for c in doc["cases"]:
        bag.need(c, keys, "case", c.get("id"))
        if c.get("geoid") and codes - {NOT_A_MUNI} and c["geoid"] not in codes:
            bag.add("unknown municipality", c["id"])
        if (c.get("geoid") or c.get("uf")) and c.get("cell") is None:
            bag.add("a case with a place has no hex", c["id"])
    if any(r_["not_investigated"] > r_["found"] for r_ in doc["rules"]):
        bag.add("a rule has more figures left than found")
    for g, row in doc["unsettled"]["munis"].items():
        if not set(row) <= {"mayor", "deputy", "councillor"} or any(len(v) not in (3, 4) or v[0] > v[1] or v[2] < 1 or v[3:] not in ([], ["two"], ["page"]) for v in row.values()):
            bag.add("unsettled pay must be {office: [lowest, highest, months, two | page]}", g)
    bag.report(r, "audit.json", f"{len(doc['cases'])} cases, {len(doc['unsettled']['munis'])} municipalities with pay that has no normal month")


def check_exports(r: Report, ctx: Ctx, doc) -> None:
    """The shape only: pipeline/build/exports.py checks that the numbers add up."""
    bag = Bag()
    if not bag.need(doc, ("version", "sources", "year", "unplaced", "products", "countries", "places", "munis"), "exports"):
        return bag.report(r, "exports.json", "")
    for who, p in [*doc["places"].items(), *doc["munis"].items()]:
        if set(p) != {"total", "goods", "buyers", "products", "countries"} or p["total"] < 0 or any(len(row) != 2 or row[1] < 0 for k in ("products", "countries") for row in p[k]):
            bag.add("a place must be {total, goods, buyers, products, countries}", who)
    if ctx.codes and (odd := set(doc["munis"]) - {*ctx.codes, NOT_A_MUNI}):
        bag.add("unknown municipalities", ", ".join(sorted(odd)[:5]))
    bag.report(r, "exports.json", f"{len(doc['munis'])} municipalities, {len(doc['places'])} places, {len(doc['products'])} products named")


CHECKS = {
    "world": check_world, "weights": check_weights, "cities": check_cities, "states": check_states, "nation": check_nation,
    "lenses": check_lenses, "sources": check_sources, "citizens": check_citizens, "districts": check_districts,
    "infrastructure": check_infrastructure, "protected": check_protected, "resources": check_resources,
    "wonders": check_wonders, "flights": check_flights, "reservoirs": check_reservoirs, "disasters": check_disasters,
    "works": check_works, "prisons": check_prisons, "outlook": check_outlook, "services": check_services, "spending": check_spending, "payroll": check_payroll, "state_gov": check_state_gov, "congress": check_congress, "bills": check_bills, "powers": check_powers, "ministries": check_ministries, "acts": check_acts, "positions": check_positions, "amendments": check_amendments, "audit": check_audit, "exports": check_exports,
}


# ---------------------------------------------------------------- language, wording, references

TEXT_KEYS = ("label", "description", "note", "rule", "text", "detail", "caveat", "path_note", "tier_name",
             "pay_note", "title", "none", "source")
MAPS = ("industries", "sectors", "reasons", "hubs", "rows")  # {key: pt text} with a `<name>_en` sibling
BOTH = ("notes", "rules")  # {key: pt, key_en: en} in one object
NEUTRAL_UNITS = {"", "brl", "%", "km", "km²", "MW", "t", "m", "kV", "DWT", "boe/d"}


def missing_english(obj, path: str, out: Counter) -> None:
    """Count, per path, human-readable strings without their English sibling."""
    if isinstance(obj, list):
        for v in obj:
            missing_english(v, path, out)
        return
    if not isinstance(obj, dict):
        return
    for k, v in obj.items():
        here = f"{path}.{k}" if path else k
        if isinstance(v, str) and v.strip():
            # identifiers (a rule id, a source id, a URL) are not text
            if k in TEXT_KEYS and f"{k}_en" not in obj and not re.fullmatch(r"[a-z0-9_.\-]+|https?://\S+", v):
                out[here] += 1
            elif k == "unit" and v not in NEUTRAL_UNITS and "unit_en" not in obj:
                out[here] += 1
        elif k in MAPS and isinstance(v, dict) and v and all(isinstance(x, str) for x in v.values()):
            if set(obj.get(f"{k}_en") or {}) != set(v):
                out[here] += 1
        elif k in BOTH and isinstance(v, dict):
            out.update({f"{here}.{x}": 1 for x, s in v.items() if isinstance(s, str) and not x.endswith("_en") and f"{x}_en" not in v})
        elif k != "cols":
            missing_english(v, here, out)


def check_text(r: Report, ctx: Ctx, raw: dict) -> None:
    fails = r.count("FAIL")
    for name, doc in ctx.docs.items():
        if doc is None:
            continue
        if name != "sources":  # sources are covered by their own check (title_en, description_en, used_for_en)
            if name == "resources" and isinstance(doc.get("summary"), dict):  # totals repeat the unit of their type
                doc = {**doc, "summary": {k: v for k, v in doc["summary"].items() if k not in ("national", "states")}}
            out = Counter()
            missing_english(doc, "", out)
            if out:
                r.fail(f"{name}.json: text without an English sibling: {', '.join(f'{k} ×{n}' for k, n in out.most_common(8))}")
        if name in VOTES:  # names of people and parties, not the product's text: a councillor is called Eureka
            continue
        words = Counter(m.group(0) for m in FORBIDDEN.finditer(raw.get(name, "")))
        if words:
            r.fail(f"{name}.json: forbidden words {dict(words)}")
    if r.count("FAIL") == fails:
        r.ok("text: every string has its English sibling; no forbidden words")


def check_source_refs(r: Report, ctx: Ctx) -> None:
    if ctx.source_ids is None:
        return
    bad = sorted({f"{name}:{s}" for name, d in ctx.docs.items() if isinstance(d, dict) and isinstance(d.get("sources"), list)
                  for s in d["sources"] if s not in ctx.source_ids})
    if bad:
        r.fail(f"source ids cited by the data files are missing from sources.json: {', '.join(bad)}")
    else:
        r.ok("source ids cited by the data files all exist")


def check_web_wording(r: Report, web_dir: Path) -> None:
    """The product's own code. A warning only: a comment matches as well as a label."""
    web = web_dir.parent
    if not (web / "index.html").exists():
        return
    hits = [f.relative_to(web).as_posix() for f in sorted([web / "index.html", *web.glob("js/**/*.js"), *web.glob("css/*.css")])
            if FORBIDDEN.search(f.read_text(encoding="utf-8", errors="replace"))]
    if hits:
        r.warn(f"web/ code uses forbidden words (comments included): {', '.join(hits)}")


# ---------------------------------------------------------------- exit checks


def check_totals(r: Report, ctx: Ctx) -> None:
    """Population over the hexes, national yield totals, and states = nation = sum of municipalities."""
    cols = ctx.cols
    w = ctx.docs.get("weights")
    pop = cols.get("population")
    if pop and all(is_num(v) for v in pop):
        total = sum(pop)
        (r.ok if total == CENSUS_2022 else r.fail)(f"census 2022 over municipalities: {total:,} (expected {CENSUS_2022:,})")
        if w and all(0 <= m < N_MUNIS for m in w.get("muni", [])):
            hexed = sum(k * pop[m] for m, k in zip(w["muni"], w["people"])) / SHARE
            (r.ok if abs(hexed - CENSUS_2022) < 0.5 else r.fail)(f"census 2022 over hexes: {hexed:,.0f} (expected {CENSUS_2022:,})")
    else:
        r.note("census total: munis population not available")
    if cols.get("pop2010"):
        total = sum(v or 0 for v in cols["pop2010"])
        (r.ok if total == CENSUS_2010 else r.fail)(f"census 2010 over municipalities: {total:,} (expected {CENSUS_2010:,})")
    for k, (want, tol) in YIELD_TOTALS.items():
        col = cols.get(f"y_{k}")
        if col:
            got = sum(v or 0 for v in col)
            (r.ok if abs(got - want) <= tol else r.fail)(f"yield {k}: {got:,.0f} (expected {want:,.0f})")
    _check_sums(r, ctx)
    if ctx.owner:
        n = len({o for o in ctx.owner if o >= 0})
        (r.ok if n == N_STATES else r.fail)(f"states owning hexes: {n} of {N_STATES}")


def _check_sums(r: Report, ctx: Ctx) -> None:
    nat = (ctx.docs.get("nation") or {}).get("nation")
    states = ctx.docs.get("states") if isinstance(ctx.docs.get("states"), list) else []
    cols, state = ctx.cols, ctx.cols.get("state")
    if not (cols and (nat or states)):
        return
    fields = {k: (k, None) for k in ("population", "pop2010", "workers", "formal_total", "gdp", "area_km2", "quilombola", "foreigners")}
    for group, prefix, keys in (("yields", "y_", YIELD_KEYS), ("jobs", "j_", INDUSTRY_KEYS),
                                ("formal_jobs", "f_", INDUSTRY_KEYS[:-1]), ("gdp_by_sector", "va_", SECTOR_KEYS), ("mining", "", ("royalties", "garimpo_ha", "mined_ha")),
                                ("fiscal", "", ("federal_town", "inss_paid", "bolsa_paid")), ("exports", "", ("exports",)), ("poverty", "", ("poor", "very_poor", "income_base")),
                                ("defence", "", ("border", "border_line", "twin", "units")),
                                ("social", "", ("bolsa_familias", "bolsa_people", "bpc", "pdm_students", "pdm_paid", "mcmv", "mcmv_subsidised", "mcmv_pending"))):
        fields.update({f"{prefix}{k}": (group, k) for k in keys})
    fields.update({"rural_credit": ("rural_credit", "total"), "pronaf": ("rural_credit", "pronaf"), "crashes": ("crashes", "crashes"), "crash_deaths": ("crashes", "deaths"), "crash_serious": ("crashes", "serious"),
                   "women": ("women", "women"), "women_violence": ("women", "notified"), "femicides": ("women", "femicides")})
    rows = [("nation", nat, range(N_MUNIS))] if nat else []
    if state:
        rows += [(s.get("abbr"), s, [i for i, v in enumerate(state) if v == n]) for n, s in enumerate(states)]
    if ctx.codes:
        index = {c: i for i, c in enumerate(ctx.codes)}
        rows += [(c.get("name"), c, [index[g] for g in c.get("counties", []) if g in index]) for c in ctx.cities or []]
    published = {"nation", *(s.get("abbr") for s in states)}
    bad, absent = Bag(), []
    for col, (field, sub) in fields.items():
        values = cols.get(col)
        if values is None:
            absent.append(col)
            continue
        for who, row, idx in rows:
            got = row.get(field) if sub is None else (row.get(field) or {}).get(sub)
            known = [values[i] for i in idx if is_num(values[i])]
            want = sum(known) if known else None
            if who in published and (col == "area_km2" or col.startswith("f_")):  # IBGE's own rows: never below the municipal sum
                if got is not None and want is not None and got < want * (1 - 1e-6) - 2:
                    bad.add(f"{col} is below the sum of municipalities", who)
                continue
            tol = 0 if col in ("population", "pop2010") else max(2, (2e-4 if col == "area_km2" else 1e-9) * abs(want or 0))
            if (got is None) != (want is None) or (want is not None and not (is_num(got) and abs(got - want) <= tol)):
                bad.add(f"{col} differs from the sum of municipalities", who)
    # Jobs of Novo Caged: the states add the municipality that has no column, and Brazil also the jobs without a municipality.
    if nat and states and cols.get("jobs_net"):
        by_state, loose = sum(s["jobs_balance"]["net"] for s in states), nat["jobs_balance"].get("unplaced", 0)
        extra = sum((e.get("values") or {}).get("jobs_net") or 0 for e in (ctx.docs.get("munis") or {}).get("extra", []))
        if nat["jobs_balance"]["net"] != by_state + loose or by_state != sum(cols["jobs_net"]) + extra:
            bad.add("jobs_balance: Brazil = states + unplaced, states = municipalities + extra", f"{nat['jobs_balance']['net']} / {by_state} + {loose}")
    if absent:
        (r.warn if ctx.docs.get("munis_more") else r.note)(
            f"sums not verified, columns absent from munis files: {', '.join(absent[:10])}{' …' if len(absent) > 10 else ''}")
    bad.report(r, "sums", f"nation, states and cities equal their municipalities ({len(fields) - len(absent)} additive fields)")


def check_budgets(r: Report, web_dir: Path) -> None:
    def kb(name):
        p = web_dir / f"{name}.json"
        return len(gzip.compress(p.read_bytes(), 9, mtime=0)) / 1000 if p.exists() else 0.0

    sizes = {n: kb(n) for n in REQUIRED + OPTIONAL}
    for name, budget in BUDGETS.items():
        if sizes[name]:
            (r.ok if sizes[name] <= budget else r.warn)(f"{name}.json: {sizes[name]:.0f} kB gzip (budget {budget})")
    for names, budget in GROUP_BUDGETS.items():
        total = sum(sizes[n] for n in names)
        if total:
            (r.ok if total <= budget else r.warn)(f"{' + '.join(names)}: {total:.0f} kB gzip together (budget {budget})")
    if any(sizes[n] for n in VOTES):
        big = max(VOTES, key=sizes.get)
        (r.ok if sizes[big] <= VOTES_BUDGET else r.warn)(f"votes-<uf>.json: {big}.json is the largest, {sizes[big]:.0f} kB gzip (budget {VOTES_BUDGET} each, one is loaded at a time)")
    free = [n for n in ("citizens", "protected", "flights", "reservoirs", "disasters", "works", "prisons", "outlook", "services", "spending", "payroll", "state_gov", "congress", "bills", "powers", "ministries", "acts", "positions", "amendments", "audit", "exports") if sizes[n]]
    if free:
        r.note("no stated budget: " + ", ".join(f"{n}.json {sizes[n]:.0f} kB gzip" for n in free))
    r.note(f"web/data total: {sum(sizes.values()):.0f} kB gzip")


# ---------------------------------------------------------------- builder checks and entry point


def _no_constant(name):
    raise ValueError(f"{name} is not valid JSON")


def _load(r: Report, web_dir: Path, name: str, required: bool, raw: dict):
    p = web_dir / f"{name}.json"
    if not p.exists():
        (r.fail if required else r.note)(f"{name}.json: missing" + ("" if required else " (optional, skipped)"))
        return None
    try:
        raw[name] = p.read_text(encoding="utf-8")
        return json.loads(raw[name], parse_constant=_no_constant)
    except ValueError as exc:
        r.fail(f"{name}.json: invalid JSON ({exc})")
        return None


LEVELS = ("PASS", "NOTE", "WARN", "FAIL")


def builder_checks() -> list[tuple[str, object]]:
    """(builder module name, check function) for every pipeline/build module that defines check(web_dir).

    Helpers without build() count too, so a module can check a file another builder writes. A module that does not
    import becomes a check that reports its error.
    """
    import importlib
    import pkgutil

    from . import build as build_pkg

    broken = getattr(build_pkg, "BROKEN", {})
    out = [(name, _broken(msg)) for name, msg in sorted(broken.items())]
    for m in sorted(pkgutil.iter_modules(build_pkg.__path__), key=lambda m: m.name):
        if m.name in broken:
            continue
        mod = importlib.import_module(f"{build_pkg.__name__}.{m.name}")
        fn = getattr(mod, "check", None)
        if callable(fn):
            out.append((m.name, fn))
    return out


def _broken(msg: str):
    def check(web_dir):
        return [("FAIL", f"module does not import: {msg}")]

    return check


def run_builder_checks(r: Report, web_dir: Path, checks=None) -> None:
    """Run each builder's check(web_dir) and add its lines to the report (prefixed with the builder name)."""
    checks = builder_checks() if checks is None else checks
    if not checks:
        return
    r.section("builder checks")
    for name, fn in checks:
        try:
            lines = fn(web_dir) or []
        except Exception as exc:  # a broken check must not hide the rest of the report
            r.fail(f"{name}: check() raised {type(exc).__name__}: {exc}")
            continue
        for item in lines:
            try:
                level, msg = item
            except (TypeError, ValueError):
                r.fail(f"{name}: check() returned {item!r}, expected (level, message)")
                continue
            level = str(level).upper()
            if level not in LEVELS:
                r.fail(f"{name}: unknown level {level!r} for: {msg}")
                continue
            r._add(level, f"{name}: {msg}")


def _guard(r: Report, what: str, fn, *args) -> None:
    """A badly shaped file must not stop the rest of the report."""
    try:
        fn(r, *args)
    except Exception as exc:
        r.fail(f"{what}: unreadable shape ({type(exc).__name__}: {exc})")


def run(web_dir: Path = WEB_DATA, quiet: bool = False, builder_checks_=None) -> Report:
    """Run every check and return the report.

    builder_checks_: None = discover the builder check() functions; a list of (name, fn) to run those instead; [] to
    skip them.
    """
    web_dir = Path(web_dir)
    r, raw = Report(quiet), {}
    r.section("contracts (docs/DATA_CONTRACTS.md)")
    docs = {n: _load(r, web_dir, n, True, raw) for n in REQUIRED}
    docs.update({n: _load(r, web_dir, n, False, raw) for n in OPTIONAL})
    for p in sorted(web_dir.glob("*.json")):
        if p.stem not in docs:
            r.warn(f"{p.name}: not a file of the contract")
    try:
        ctx = Ctx(docs)
    except Exception as exc:  # world/cities/sources too broken to take references from
        r.fail(f"references: cannot read the shared tables ({type(exc).__name__}: {exc})")
        ctx = None
    if ctx:
        for name, doc in docs.items():
            if doc is None:
                continue
            if name in VOTES:
                _guard(r, f"{name}.json", check_votes, ctx, doc, f"{name}.json")
            elif name in ("munis", "munis_more"):
                _guard(r, f"{name}.json", check_munis, ctx, doc, f"{name}.json")
            else:
                _guard(r, f"{name}.json", CHECKS[name], ctx, doc)
        _guard(r, "text", check_text, ctx, raw)
        _guard(r, "source ids", check_source_refs, ctx)
        _guard(r, "web wording", check_web_wording, web_dir)
        r.section("exit checks")
        _guard(r, "totals", check_totals, ctx)
    _guard(r, "budgets", check_budgets, web_dir)
    run_builder_checks(r, web_dir, builder_checks_)
    return r


def main(web_dir: Path = WEB_DATA) -> int:
    r = run(web_dir)
    print(f"\ncheck: {r.count('PASS')} pass, {r.count('WARN')} warn, {r.count('FAIL')} fail")
    return 1 if r.failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
