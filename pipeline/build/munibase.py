"""The municipal table every other municipal builder starts from: 5,570 rows, one numpy array per column.

Reads the interims of the municipal sources (docs/DATA_CONTRACTS.md, "Interims") once per run. NaN = unknown (a suppressed or
unpublished value), never 0. Money is converted to whole reais here (SIDRA publishes thousands).

Two kinds of job count live side by side and are never mixed or subtracted:
  j_<section>  residents by the activity they work in (Censo 2022, SIDRA 10262, basis "residence")
  f_<section>  salaried formal jobs by where the workplace is (CEMPRE 2024, SIDRA 9528, basis "workplace")
"""

from __future__ import annotations

import math
from functools import lru_cache

import numpy as np

from ..core.hexgrid import HexGrid
from ..core.store import load_interim
from .yields import ATTEMPTS, CANDIDATES, CROPS, FORMAL_CODES, GAP_FLAG, HERDS, IDEB_STAGES, JOB_CODES, SECTORS, VIOLENT_DEATHS, leaders

# Interims read here. The optional ones may be missing: their columns are then all null and a NOTE is printed.
INTERIMS = ["_world", "sidra", "sidra_br", "ibge_localidades", "ibge_sedes", "regic", "capes", "inep", "cnes", "bolsa", "inpe_fires", "sinesp", "sim", "ideb", "tse", "tse_votes"]
OPTIONAL = {"inep", "cnes", "bolsa", "inpe_fires", "sinesp", "sim", "ideb", "tse", "tse_votes"}

CITY_TIERS = {"1A", "1B", "1C", "2A", "2B", "2C", "3A", "3B"}
CITY_MIN_POP = 100_000
FARM_SHARE, INDUSTRY_SHARE = 0.40, 0.50  # of 2021 value added: why output and income part ways

RACE = {"race_white": "2776", "race_black": "2777", "race_asian": "2778", "race_mixed": "2779", "race_indigenous": "2780"}
RELIGION = {
    "rel_catholic": ["95263"], "rel_evangelical": ["95277"], "rel_spiritist": ["2826"], "rel_afro": ["2827"],
    "rel_other": ["95274", "95275"], "rel_none": ["2836"],
}
AGE_GROUPS = ["93070", "93084", "93085", "93086", "93087", "93088", "93089", "93090", "93091", "93092", "93093", "93094",
              "93095", "93096", "93097", "93098", "49108"]  # 0-4 ... 75-79, 80-84; 85+ is the rest of the population


# Column -> (interim table, "<variable>|<category>"). tests/test_sidra_codes_br.py checks every code against IBGE's own label.
COLUMNS = {
    "population": ("pop2022", "93|-"), "area_km2": ("pop2022", "6318|-"), "pop2010": ("pop2010", "93|-"), "median_age": ("age_median", "10613|-"),
    "edu_none": ("educ25", "2667|9493"), "edu_basic": ("educ25", "2667|9494"), "edu_middle": ("educ25", "2667|9495"),
    "adults25": ("educ25", "2667|120704"), "degree": ("educ25", "2667|99713"),
    "rel_indigenous": ("religion", "140|95274"), "rel_total": ("religion", "140|95278"),
    "households": ("sewer", "381|46292"), "sewage": ("sewer", "381|46290"), "net_homes": ("internet", "381|77584"), "internet": ("internet", "381|77585"),
    "homes": ("tenure", "381|95826"), "rented": ("tenure", "381|1055"), "owned": ("tenure", "381|73554"), "water_network": ("water", "381|72144"),
    "income_pc": ("income_pc", "13431|-"), "income_median": ("income_pc", "13534|-"),
    "workers": ("contrib", "4090|15349"), "uninsured_workers": ("contrib", "4090|15351"), "labour_force": ("labour", "1641|32386"),
    "unemployed": ("labour", "1641|32446"), "commuters": ("commute", "13556|31609"), "military": ("position", "4090|79369"),
    "formal_total": ("cempre_tot", "708|-"), "y_faith": ("faith_units", "706|-"),
}
LITERACY = ("literacy", "2513|-")
COMMUTE_LONG = ["19432", "79191", "79192"]  # 1-2 h, 2-4 h, over 4 h
THOUSANDS = {"formal_wages": ("cempre_tot", "662|-"), "gdp": ("gdp", "37|-"), "va_total": ("gdp2021", "498|-"), "crop_value": ("pam_total", "215|-")}


def optional(name: str):
    try:
        return load_interim(name)
    except FileNotFoundError:
        print(f"    NOTE interim {name} missing: its columns are null (process it, then rebuild)")
        return None


class Sidra:
    """tables[name].muni[code]["<variable>|<category>"] as arrays aligned with `codes`."""

    def __init__(self, tables: dict, codes: list[str]):
        self.tables, self.codes = tables, codes

    def col(self, name: str, key: str) -> np.ndarray:
        muni = self.tables[name]["muni"]
        out = np.array([_num(muni.get(c, {}).get(key)) for c in self.codes], float)
        if np.isnan(out).all():
            raise KeyError(f"sidra table {name!r} has no {key!r}")
        return out

    def find(self, prefix: str, key: str) -> np.ndarray:
        """The column from whichever table of a split query (cempre_div_a, _b, ...) holds it."""
        for name in sorted(self.tables):
            if name.startswith(prefix) and any(key in r for r in self.tables[name]["muni"].values()):
                return self.col(name, key)
        raise KeyError(f"no sidra table {prefix}* has {key!r}")


def _num(v) -> float:
    return math.nan if v is None else float(v)


def ring_search(grid: HexGrid, start: int, max_rings: int):
    """Yield (ring, cell) for every cell within `max_rings` steps of `start`, nearest rings first."""
    seen, frontier = {start}, [start]
    yield 0, start
    for ring in range(1, max_rings + 1):
        nxt = []
        for c in frontier:
            for n in grid.neighbours(c):
                if n not in seen:
                    seen.add(n)
                    nxt.append(n)
                    yield ring, n
        frontier = nxt


def nearest_land(grid: HexGrid, owner, cell: int, x: float, y: float, state: int, max_rings=8, taken=()) -> int:
    """Nearest land cell to (x, y) not in `taken`: the first ring with one (plus two more), preferring `state`; or -1."""
    found, best = None, None
    for ring, c in ring_search(grid, cell, max_rings):
        if found is not None and ring > found + 2:
            break
        if owner[c] < 0 or c in taken:
            continue
        found = ring if found is None else found
        cx, cy = grid.center(*grid.col_row(c))
        score = (owner[c] != state, math.hypot(cx - x, cy - y))
        if best is None or score < best[0]:
            best = (score, c)
    return best[1] if best else -1


class Base:
    """codes, names, state index, seat position and cell, city membership, and `cols` (name -> array)."""

    def __init__(self):
        from ..core.brgrid import GRID, cells_at, to_map

        w = load_interim("_world")
        self.world, self.grid = w, GRID
        self.codes: list[str] = [c["geoid"] if isinstance(c, dict) else c for c in w["counties"]]
        self.index = {c: i for i, c in enumerate(self.codes)}
        self.state_fips = [s["fips"] if isinstance(s, dict) else s for s in w["states"]]
        sidx = {f: i for i, f in enumerate(self.state_fips)}
        self.state = np.array([sidx[c[:2]] for c in self.codes])
        loc = load_interim("ibge_localidades")["muni"]
        self.names = [loc[c]["name"] for c in self.codes]
        self.uf = [loc[c]["uf"] for c in self.codes]
        self.region = [str(loc[c]["region_immediate"]) for c in self.codes]
        self.region_names = {str(loc[c]["region_immediate"]): loc[c]["region_immediate_name"] for c in self.codes}
        self._places(cells_at, to_map)
        s = self.s = Sidra(load_interim("sidra")["tables"], self.codes)
        self.published = load_interim("sidra_br")  # rows of Brazil ("1") and of the states (two-digit codes)
        self.cols: dict[str, np.ndarray] = {}
        self._people(s)
        self._work(s)
        self._economy(s)
        self._farm(s)
        self._other_sources()
        self._cities()

    # ------------------------------------------------------------------ places

    def _places(self, cells_at, to_map):
        sedes = load_interim("ibge_sedes")
        lon, lat = np.array([sedes[c] for c in self.codes], float).T
        self.x, self.y = to_map(lon, lat)
        owner = self.world["owner"]
        self.cell, self.moved = [], []
        for i, c in enumerate(cells_at(self.x, self.y)):
            c = int(c)
            if c < 0 or owner[c] != self.state[i]:
                self.moved.append(self.names[i])
                c = nearest_land(self.grid, owner, max(c, 0), self.x[i], self.y[i], self.state[i])
            self.cell.append(c)

    # ------------------------------------------------------------------ columns

    def _people(self, s: Sidra):
        c = self.cols
        c.update({k: s.col(*at) for k, at in COLUMNS.items()})
        c.update({k: s.col(*at) * 1000 for k, at in THOUSANDS.items()})
        for i, a in enumerate(AGE_GROUPS):
            c[f"age_{i * 5}"] = s.col("age5", f"93|{a}")
        c["age_85"] = c["population"] - sum(c[f"age_{i * 5}"] for i in range(len(AGE_GROUPS)))
        c["pop15"] = c["population"] - c["age_0"] - c["age_5"] - c["age_10"]
        # SIDRA 9543 publishes the literacy rate to 0.01 point; the count is that rate times the people aged 15+.
        c["literate"] = np.round(s.col(*LITERACY) / 100 * c["pop15"])
        for k, code in RACE.items():
            c[k] = s.col("race", f"93|{code}")
        for k, codes in RELIGION.items():
            c[k] = sum(s.col("religion", f"140|{x}") for x in codes)

    def _work(self, s: Sidra):
        c = self.cols
        c["commute_long"] = sum(s.col("commute", f"13556|{x}") for x in COMMUTE_LONG)
        for key, code in JOB_CODES.items():
            c[f"j_{key}"] = s.find("jobs_", f"4090|{code}")
        for key, code in FORMAL_CODES.items():
            c[f"f_{key}"] = s.find("cempre_", f"708|{code}")

    def _economy(self, s: Sidra):
        c = self.cols
        for key, (var, *_) in SECTORS.items():
            c[f"va_{key}"] = s.col("gdp2021", f"{var}|-") * 1000
        c["income_mass"] = c["income_pc"] * c["population"] * 12
        self.gap_national = c["gdp"].sum() / c["income_mass"].sum()
        c["gap"] = c["gdp"] / c["income_mass"] / self.gap_national
        c["gdp_pc"] = c["gdp"] / c["population"]
        c["y_food"], c["y_gold"], c["y_culture"] = c["va_agro"], c["gdp"], c["j_arts"]
        c["y_production"] = sum(c[f"j_{k}"] for k in ("mining", "manufacturing", "electricity", "water", "construction"))

    def _farm(self, s: Sidra):
        """Crops (tonnes) and herds (head), 2025. Municipalities the surveys leave out stay unknown, like '...'."""
        c = self.cols
        for key, code in CROPS.items():
            c[f"crop_{key}"] = s.col("pam_soy_etc", f"214|{code}")
        for key, code in HERDS.items():
            c[f"herd_{key}"] = s.col("ppm", f"105|{code}")

    def _other_sources(self):
        c, n = self.cols, len(self.codes)

        def take(name, key, missing):
            if name not in self.others:
                self.others[name] = optional(name) if name in OPTIONAL else load_interim(name)
            data = self.others[name]
            if data is None:
                return np.full(n, math.nan)
            return np.array([_num(data["muni"][g].get(key)) if g in data["muni"] else missing for g in self.codes], float)

        self.others: dict = {}
        # The CAPES, INEP and CNES registers list every programme, course and bed: a municipality not in them has none.
        c["y_science"], c["programs"] = take("capes", "faculty", 0.0), take("capes", "programs", 0.0)
        c["enrol_inperson"], c["institutions"] = take("inep", "enrol_inperson", 0.0), take("inep", "institutions", 0.0)
        c["beds"] = take("cnes", "beds", 0.0)
        c["bolsa_familias"] = take("bolsa", "families", math.nan)
        c["fires"] = take("inpe_fires", "fires", 0.0)
        # Three-year sums. The police file has a row, zero included, for every municipality; the health table lists only those with a death.
        c["violent_deaths"] = sum(take("sinesp", k, math.nan) for k in VIOLENT_DEATHS)
        c["attempted_killings"] = sum(take("sinesp", k, math.nan) for k in ATTEMPTS)
        c["undetermined_deaths"] = take("sim", "undetermined", 0.0)
        for k in IDEB_STAGES:  # no published score is unknown
            c[f"ideb_{k}"] = take("ideb", k, math.nan)
        c["voters"], c["turnout"] = take("tse", "voters", math.nan), take("tse", "turnout", math.nan)
        for x in CANDIDATES:
            c[f"pres_{x['number']}"] = take("tse", x["number"], math.nan)
        self.others["tse_votes"] = optional("tse_votes")
        lead = leaders(self.others["tse_votes"])
        for k in ("fed_lead", "fed_share", "gov_lead", "gov_share"):
            c[k] = np.array([lead.get(g, {}).get(k, math.nan) for g in self.codes], float)

    # ------------------------------------------------------------------ cities

    def _cities(self):
        """REGIC cities: tier 1A-3B, or at least 100,000 residents. members[id] = municipal indices."""
        regic = load_interim("regic")["muni"]
        self.regic_city = [str(regic[g]["city"]) for g in self.codes]
        self.regic_tier = [regic[g]["tier"] for g in self.codes]
        groups: dict[str, list[int]] = {}
        for i, cid in enumerate(self.regic_city):
            groups.setdefault(cid, []).append(i)
        pop = self.cols["population"]
        self.members = {}
        self.city_tier = {}
        for cid, idx in groups.items():
            tier = self.regic_tier[self.index[cid]] if cid in self.index else self.regic_tier[idx[0]]
            if tier in CITY_TIERS or pop[idx].sum() >= CITY_MIN_POP:
                self.members[cid] = idx
                self.city_tier[cid] = tier
        self.cbsa = [cid if cid in self.members else None for cid in self.regic_city]

    # ------------------------------------------------------------------ sums and flags

    def total(self, key: str, idx=None) -> tuple[int | float | None, bool]:
        """(sum, lower_bound): unknown members are left out and flagged; None if every member is unknown."""
        v = self.cols[key] if idx is None else self.cols[key][idx]
        bad = np.isnan(v)
        if bad.all():
            return None, False
        t = float(v[~bad].sum())
        return (int(round(t)) if key != "area_km2" else round(t, 1)), bool(bad.any())

    def rate(self, num: str, den: str, idx=None, digits=6) -> float | None:
        """sum(num) / sum(den) over the members where both are known."""
        a, b = (self.cols[k] if idx is None else self.cols[k][idx] for k in (num, den))
        ok = ~(np.isnan(a) | np.isnan(b))
        d = b[ok].sum()
        return round(float(a[ok].sum() / d), digits) if d > 0 else None

    def mean(self, key: str, by: str, idx=None, digits=1) -> float | None:
        """Mean weighted by `by`. For medians this is an approximation, and is labelled so."""
        a, b = (self.cols[k] if idx is None else self.cols[k][idx] for k in (key, by))
        ok = ~(np.isnan(a) | np.isnan(b))
        d = b[ok].sum()
        return round(float((a[ok] * b[ok]).sum() / d), digits) if d > 0 else None

    def gap_reason(self, idx) -> str:
        """What the place produces most (2021 value added): farm, industry (with oil and mining) or offices."""
        va = {k: np.nansum(self.cols[f"va_{k}"][idx]) for k in ("agro", "industry", "total")}
        if va["agro"] >= FARM_SHARE * va["total"]:
            return "farm"
        return "industry" if va["industry"] >= INDUSTRY_SHARE * va["total"] else "offices"

    def gap(self, idx) -> dict:
        ratio = float(self.cols["gdp"][idx].sum() / self.cols["income_mass"][idx].sum() / self.gap_national)
        flag = ratio >= GAP_FLAG
        return {"ratio": round(ratio, 2), "flag": flag, "reason": self.gap_reason(idx) if flag else None}


@lru_cache(maxsize=1)
def base() -> Base:
    return Base()
