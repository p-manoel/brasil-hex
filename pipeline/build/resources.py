"""Tile resources: power plants, minerals, oil and gas fields, crops and herds, placed on the hex map.

Only sites that are large for Brazil: each type has a published cut (in its description). Power plants come from
ANEEL SIGA (ODbL: those items carry `source` so they can be separated), crops and herds from IBGE PAM/PPM 2025 by
municipality, minerals from MapBiomas mined area with a CFEM royalty floor, oil and gas from ANP's output by field.

`Places` (lon/lat or municipality -> hex, state, city) is shared with the infrastructure, protected and wonders builders.
"""

from __future__ import annotations

import json
import math
import re
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import shapely

from ..core import brgrid
from ..core.paths import WEB_DATA
from ..core.store import load_interim, write_web
from ..sources._resource_util import UFS, MuniNames, norm

REQUIRES = ["_world", "ibge_malhas", "ibge_sedes", "ibge_localidades", "sidra", "aneel_siga", "mapbiomas_mined",
            "cfem", "anm_mines", "anp_fields", "cities.json"]
PRODUCES = ["resources.json"]


# ------------------------------------------------------------------ places (shared)


def muni_geometry(polys: list) -> shapely.Geometry:
    """[[outer, hole, ...], ...] in lon/lat -> a valid (multi)polygon."""
    parts = [shapely.Polygon(p[0], p[1:]) for p in polys if len(p[0]) >= 4]
    return shapely.make_valid(shapely.union_all(shapely.make_valid(np.array(parts, dtype=object))))


class Places:
    def __init__(self):
        w = load_interim("_world")
        self.owner = np.array(w["owner"])
        self.county = w["county"]
        self.codes = [c if isinstance(c, str) else c["geoid"] for c in w["counties"]]
        self.index = {c: i for i, c in enumerate(self.codes)}
        self.pct = w["pct"]
        self.seats = load_interim("ibge_sedes")
        self.seats = self.seats.get("seats", self.seats)
        self.grid = brgrid.GRID
        cx, cy = brgrid.centers()
        self.cx, self.cy = cx, cy
        pairs = w["pairs"]
        self.cells_of: dict[str, dict[int, tuple[float, float]]] = defaultdict(dict)  # code -> cell -> (area, people)
        for c, m, a, p in zip(pairs["cell"], pairs["muni"], pairs["area"], pairs["people"]):
            if self.owner[c] >= 0:
                self.cells_of[self.codes[m]][c] = (a, p)
        path = WEB_DATA / "cities.json"
        cities = json.loads(path.read_text()) if path.exists() else []
        self.city_of = {g: c["id"] for c in cities for g in c.get("counties", [])}
        self._tree = None

    # --- municipalities
    @property
    def tree(self):
        if self._tree is None:
            mesh = load_interim("ibge_malhas")["muni"]
            self.mesh_codes = sorted(mesh)
            self.geoms = [muni_geometry(mesh[c]) for c in self.mesh_codes]
            self._tree = shapely.STRtree(self.geoms)
        return self._tree

    def muni_at(self, lon: float, lat: float) -> str | None:
        hits = self.tree.query(shapely.Point(lon, lat), predicate="intersects")
        if not len(hits):  # a quay, a border dam or a beach just outside the simplified mesh
            hits = self.tree.query_nearest(shapely.Point(lon, lat), max_distance=0.05)
        return self.mesh_codes[min(hits)] if len(hits) else None

    def state_of(self, code: str | None, cell: int) -> str | None:
        if code:
            return UFS[code[:2]]
        return None

    # --- hexes
    def xy(self, lon, lat) -> tuple[float, float]:
        x, y = brgrid.to_map(lon, lat)
        return float(x), float(y)

    def cell_at(self, x, y) -> int:
        return int(brgrid.cells_at(x, y)[0])

    def land_cell(self, x, y, rings: int = 2) -> int:
        """The land cell at x/y, else the nearest one in the first ring (up to `rings`) holding any; -1 if none."""
        cell = self.cell_at(x, y)
        if cell < 0 or self.owner[cell] >= 0:
            return cell
        seen, frontier = {cell}, [cell]
        for _ in range(rings):
            ring = list(dict.fromkeys(n for c in frontier for n in self.grid.neighbours(c) if n not in seen))
            seen.update(ring)
            land = [n for n in ring if self.owner[n] >= 0]
            if land:
                return min(land, key=lambda n: (self.cx[n] - x) ** 2 + (self.cy[n] - y) ** 2)
            frontier = ring
        return -1

    def people_cell(self, code: str) -> int:
        """The municipality's most populated land hex (its seat, in practice)."""
        cells = self.cells_of.get(code)
        if not cells:
            seat = self.seats[code]
            return self.land_cell(*self.xy(seat[0], seat[1]), rings=4)
        seat = self.seats.get(code)
        if seat:
            c = self.cell_at(*self.xy(seat[0], seat[1]))
            if c in cells:
                return c
        return max(sorted(cells), key=lambda c: cells[c][1])

    def at_cell(self, cell: int, code: str | None, x: float | None = None, y: float | None = None) -> dict:
        """Item position fields. x/y outside the cell (snapped or moved sites) become the cell's centre."""
        if x is None or self.cell_at(x, y) != cell or self.cell_at(round(x, 1), round(y, 1)) != cell:
            x, y = self.cx[cell], self.cy[cell]
        parent = code
        if code and code not in self.index and self.county[cell] >= 0:
            parent = self.codes[self.county[cell]]
        return {"x": round(float(x), 1), "y": round(float(y), 1), "cell": int(cell), "county": code,
                "state": self.state_of(code, cell), "cbsa": self.city_of.get(parent) if parent else None}

    def site(self, lon: float, lat: float, rings: int = 2) -> dict | None:
        """A point feature on land: its true position, the land hex holding it (or next to it) and its municipality."""
        x, y = self.xy(lon, lat)
        cell = self.land_cell(x, y, rings)
        if cell < 0:
            return None
        code = self.muni_at(lon, lat)
        if code is None:
            code = self.codes[self.county[cell]] if self.county[cell] >= 0 else None
        return self.at_cell(cell, code, x, y)


# ------------------------------------------------------------------ text helpers


def fmt(v: float, lang: str = "pt", digits: int = 0) -> str:
    s = f"{v:,.{digits}f}"
    return s.translate(str.maketrans(",.", ".,")) if lang == "pt" else s


def item(type_id: str, name: str, pos: dict, value, detail: str, detail_en: str, source: str, name_en: str | None = None) -> dict:
    out = {"type": type_id, "name": name, "value": value, "detail": detail, "detail_en": detail_en, "source": source,
           **{k: pos[k] for k in ("x", "y", "cell", "state", "cbsa")}}
    if name_en:
        out["name_en"] = name_en
    return out


def type_row(id, name, name_en, category, klass, emoji, color, unit, unit_en, source, description, description_en):
    return {"id": id, "name": name, "name_en": name_en, "category": category, "class": klass, "emoji": emoji,
            "icon": f"r-{id}", "color": color, "unit": unit, "unit_en": unit_en, "source": source,
            "description": description, "description_en": description_en}


# ------------------------------------------------------------------ power plants

HYDRO_MIN, WIND_MIN, SOLAR_MIN, BIOMASS_MIN, THERMAL_MIN = 250, 300, 300, 100, 500  # MW
FAR_KM = 300  # a plant filed farther than this from every municipality it names has a bad coordinate


def _energy(id, name, name_en, emoji, color, rule, rule_en):
    base = " Só usinas em operação (ANEEL SIGA, potência fiscalizada)."
    base_en = " Operating plants only (ANEEL SIGA, inspected capacity)."
    return type_row(id, name, name_en, "energy", "strategic", emoji, color, "MW", "MW", "aneel_siga", rule + base,
                    rule_en + base_en)


ENERGY_TYPES = [
    _energy("nuclear", "Usina nuclear", "Nuclear plant", "☢️", "#e8d44d", "Todas as usinas nucleares.", "Every nuclear plant."),
    _energy("hydro", "Hidrelétrica", "Hydroelectric dam", "💧", "#3fa7d6",
            f"Usinas hidrelétricas que somam ao menos {HYDRO_MIN} MW no hexágono. Itaipu conta só a metade brasileira (7.000 MW).",
            f"Hydro plants totalling at least {HYDRO_MIN} MW in a hex. Itaipu counts its Brazilian half only (7,000 MW)."),
    _energy("thermal", "Termelétrica fóssil", "Fossil power plant", "🏭", "#6b6b6b",
            f"Usinas a combustível fóssil com ao menos {THERMAL_MIN} MW.", f"Fossil-fuel plants of at least {THERMAL_MIN} MW."),
    _energy("wind", "Parque eólico", "Wind farms", "🌬️", "#9fd8cb",
            f"Parques eólicos que somam ao menos {WIND_MIN} MW no hexágono.", f"Wind farms totalling at least {WIND_MIN} MW in a hex."),
    _energy("solar", "Parque solar", "Solar farms", "☀️", "#ffc93c",
            f"Usinas fotovoltaicas que somam ao menos {SOLAR_MIN} MW no hexágono (sem telhados).",
            f"Utility solar totalling at least {SOLAR_MIN} MW in a hex (no rooftops)."),
    _energy("biomass", "Usina a biomassa", "Biomass plant", "🌿", "#7bc96f",
            f"Usinas a biomassa que somam ao menos {BIOMASS_MIN} MW no hexágono.",
            f"Biomass plants totalling at least {BIOMASS_MIN} MW in a hex."),
]


def plant_kind(p: dict) -> str | None:
    if p["type"] == "UTN":
        return "nuclear"
    if p["type"] in ("UHE", "PCH", "CGH"):
        return "hydro"
    if p["type"] == "EOL":
        return "wind"
    if p["type"] == "UFV":
        return "solar"
    return {"Fóssil": "thermal", "Biomassa": "biomass"}.get(p["origin"])


def _plant_site(places: Places, names: MuniNames, p: dict) -> tuple[dict | None, bool]:
    """Position of a plant: its coordinates, or its municipality's seat when they are missing or far away."""
    codes = [c for c in (names(uf, m) for uf, m in p["muni"]) if c]
    if p["lat"] is not None:
        x, y = places.xy(p["lon"], p["lat"])
        seats = [places.xy(*places.seats[c][:2]) for c in codes]
        if not seats or min(math.dist((x, y), s) for s in seats) <= FAR_KM:
            pos = places.site(p["lon"], p["lat"])
            if pos:
                return pos, False
    if not codes:
        return None, False
    return places.at_cell(places.people_cell(codes[0]), codes[0]), True


def power_plants(places: Places, names: MuniNames) -> list[dict]:
    plants = load_interim("aneel_siga")["plants"]
    big = defaultdict(float)
    for p in plants:  # pre-filter so that only plants of kinds that can qualify are located
        if (k := plant_kind(p)) and p["mw"]:
            big[k] += p["mw"]
    groups = defaultdict(list)
    for p in plants:
        kind = plant_kind(p)
        if not kind or not p["mw"] or (kind == "thermal" and p["mw"] < THERMAL_MIN):
            continue
        pos, moved = _plant_site(places, names, p)
        if pos:
            groups[(kind, pos["cell"], p["ceg"] if kind == "thermal" else "")].append((p, pos, moved))
    cut = {"nuclear": 0, "hydro": HYDRO_MIN, "thermal": THERMAL_MIN, "wind": WIND_MIN, "solar": SOLAR_MIN, "biomass": BIOMASS_MIN}
    items = []
    for (kind, cell, _), group in sorted(groups.items()):
        mw = sum(p["mw"] for p, _, _ in group)
        if mw < cut[kind]:
            continue
        group.sort(key=lambda g: (-g[0]["mw"], g[0]["ceg"]))
        lead, pos, moved = group[0]
        name = re.sub(r"\s*\(\s*(?:antig[ao])\b[^()]*\)", "", lead["name"], flags=re.I).strip()
        if kind == "nuclear":
            name = "Angra" if "Angra" in lead["name"] else lead["name"]
        count = "1 usina" if len(group) == 1 else f"{len(group)} usinas neste hexágono"
        count_en = "1 plant" if len(group) == 1 else f"{len(group)} plants in this hex"
        fuel = f"; {lead['fuel']}" if kind == "thermal" else ""
        note = "; posição aproximada (sede do município)" if moved else ""
        note_en = "; approximate position (municipal seat)" if moved else ""
        items.append(item(kind, name, pos, round(mw), f"{count}, {fmt(mw)} MW{fuel}{note}",
                          f"{count_en}, {fmt(mw, 'en')} MW{fuel}{note_en}", "aneel_siga"))
    return items


# ------------------------------------------------------------------ oil and gas

FIELD_SHARE = 0.01
FIELD_TYPES = [
    type_row("oil", "Petróleo", "Oil", "energy", "strategic", "🛢️", "#3a2f2a", "boe/d", "boe/d", "anp_fields",
             "Campos com ao menos 1% da produção nacional de petróleo (ANP, outubro de 2026). Valor: óleo e gás, em barris "
             "de óleo equivalente por dia. Contornos de campo de 2023.",
             "Fields with at least 1% of national oil output (ANP, October 2026). Value: oil plus gas in barrels of oil "
             "equivalent a day. Field outlines from 2023."),
    type_row("gas", "Gás natural", "Natural gas", "energy", "strategic", "🔥", "#8fb3c9", "boe/d", "boe/d", "anp_fields",
             "Campos com ao menos 1% da produção nacional de gás e menos de 1% da de petróleo (ANP, outubro de 2026).",
             "Fields with at least 1% of national gas output and under 1% of oil (ANP, October 2026)."),
]


def oil_gas(places: Places) -> tuple[list[dict], list[str]]:
    data = load_interim("anp_fields")
    total = data["total"]
    fields: dict = {}
    for f in sorted(data["fields"], key=lambda f: f["name"]):
        name = f["name"].removesuffix("_ECO").removesuffix("_Eco")  # surplus-volume area of the same field
        if name in fields:
            for k in ("oil_boed", "gas_boed"):
                fields[name][k] += f[k]
            fields[name]["pos"] = fields[name]["pos"] or f["pos"]
        else:
            fields[name] = dict(f, name=name)
    items, missing, used = [], [], set()
    for f in sorted(fields.values(), key=lambda f: (-(f["oil_boed"] + f["gas_boed"]), f["name"])):
        oil = f["oil_boed"] >= FIELD_SHARE * total["oil_boed"]
        if not oil and f["gas_boed"] < FIELD_SHARE * total["gas_boed"]:
            continue
        if f["pos"] is None:
            missing.append(f["name"])
            continue
        x, y = places.xy(*f["pos"])
        cell = places.cell_at(x, y)
        if cell < 0:
            missing.append(f["name"])
            continue
        if f["sea"] and places.owner[cell] >= 0:  # a field off the beach: the nearest sea hex, not a city's
            sea = [n for n in places.grid.neighbours(cell) if places.owner[n] == -1]
            if sea:
                cell = min(sea, key=lambda n: (places.cx[n] - x) ** 2 + (places.cy[n] - y) ** 2)
        while cell in used:  # neighbouring pre-salt fields share a hex: spread them
            free = [n for n in places.grid.neighbours(cell) if n not in used and places.owner[n] == places.owner[cell]]
            if not free:
                break
            cell = min(free, key=lambda n: (places.cx[n] - x) ** 2 + (places.cy[n] - y) ** 2)
        used.add(cell)
        code = places.codes[places.county[cell]] if places.owner[cell] >= 0 and places.county[cell] >= 0 else None
        pos = places.at_cell(cell, code, x, y)
        where = ("mar", "offshore") if f["sea"] else ("terra", "onshore")
        value = f["oil_boed"] + f["gas_boed"]
        items.append(item("oil" if oil else "gas", f["name"].title(), pos, value,
                          f"Bacia de {f['basin']}, em {where[0]}; {fmt(value)} boe/d",
                          f"{f['basin']} basin, {where[1]}; {fmt(value, 'en')} boe/d", "anp_fields"))
    return items, missing


# ------------------------------------------------------------------ minerals

# id: (pt, en, emoji, colour, MapBiomas substances, concession substance words, CFEM substance names)
MINERALS = {
    "iron": ("Minério de ferro", "Iron ore", "⛓️", "#8a4b2a", ("Ferro",), ("FERRO",), ("FERRO", "MINÉRIO DE FERRO")),
    "niobium": ("Nióbio", "Niobium", "🔷", "#7a86c9", ("Nióbio",), ("NIÓBIO", "PIROCLORO"),
                ("NIÓBIO", "MINÉRIO DE NIÓBIO", "PIROCLORO", "COLUMBITA", "TANTALITA-COLUMBITA")),
    "bauxite": ("Bauxita", "Bauxite", "🪨", "#b5623c", ("Alumínio",), ("BAUXITA", "ALUMÍNIO"),
                ("BAUXITA", "ALUMÍNIO", "MINÉRIO DE ALUMÍNIO")),
    "gold": ("Ouro", "Gold", "🥇", "#d4af37", ("Ouro",), ("OURO",), ("OURO", "MINÉRIO DE OURO")),
    "copper": ("Cobre", "Copper", "🥉", "#b87333", ("Cobre",), ("COBRE",), ("COBRE", "MINÉRIO DE COBRE")),
    "nickel": ("Níquel", "Nickel", "🔩", "#8f9f8f", ("Níquel", "Ni"), ("NÍQUEL",), ("NÍQUEL", "MINÉRIO DE NÍQUEL")),
    "manganese": ("Manganês", "Manganese", "⚫", "#54424f", ("Manganês",), ("MANGANÊS",),
                  ("MANGANÊS", "MINÉRIO DE MANGANÊS")),
    "lithium": ("Lítio", "Lithium", "🔋", "#c7e3f0", ("Lítio",), ("LÍTIO", "ESPODUMÊNIO", "PETALITA"),
                ("LÍTIO", "MINÉRIO DE LÍTIO", "ESPODUMÊNIO", "PETALITA")),
}
CFEM_MIN = 100_000  # R$ of royalties for the substance in the municipality in the year
MINE_MAX = 30  # icons per mineral


def _mineral_type(id):
    pt, en, emoji, color = MINERALS[id][:4]
    note = note_en = ""
    if id == "niobium":
        note = " Inclui columbita-tantalita, concentrado de nióbio e tântalo declarado em conjunto."
        note_en = " Includes columbite-tantalite, a niobium-tantalum concentrate declared as one."
    return type_row(id, pt, en, "mineral", "strategic", emoji, color, "R$", "BRL", "cfem",
                    f"Até {MINE_MAX} municípios que mais recolheram CFEM desta substância em 2025 (ao menos R$ {fmt(CFEM_MIN)}). "
                    "O valor é o royalty, não a quantidade produzida. O ícone fica num hexágono com concessão de lavra da "
                    "substância, quando há." + note,
                    f"Up to {MINE_MAX} municipalities paying the most CFEM royalties for this substance in 2025 (at least "
                    f"R$ {fmt(CFEM_MIN, 'en')}). The value is the royalty, not the tonnage. The icon stands on a hex holding "
                    "a concession for the substance, where there is one." + note_en)


def concessions_by(places: Places) -> dict:
    """(mineral, municipality) -> {cell: (concessions, hectares)}."""
    out: dict = defaultdict(lambda: defaultdict(lambda: [0, 0.0]))
    for _, subs, ha, lon, lat in load_interim("anm_mines")["concessions"]:
        for mid, spec in MINERALS.items():
            if any(word in subs for word in spec[5]):
                pos = places.site(lon, lat, rings=1)
                if pos:
                    row = out[(mid, pos["county"])][pos["cell"]]
                    row[0] += 1
                    row[1] += ha
    return out


def minerals(places: Places, muni_name: dict) -> list[dict]:
    area: dict = defaultdict(Counter)  # (mineral, municipality) -> mode -> hectares
    for r in load_interim("mapbiomas_mined")["rows"]:
        for mid, spec in MINERALS.items():
            if r["substance"] in spec[4]:
                area[(mid, r["muni"])][r["mode"]] += r["ha"]
    royalties = load_interim("cfem")["substances"]
    conc = concessions_by(places)
    items, used = [], set()
    for mid, spec in MINERALS.items():
        paid = {c: sum(v.get(name, 0) for name in spec[6]) for c, v in royalties.items() if c in places.index}
        ranked = sorted(((v, c) for c, v in paid.items() if v >= CFEM_MIN), key=lambda t: (-t[0], t[1]))[:MINE_MAX]
        for value, code in ranked:
            cells = conc.get((mid, code))
            if cells:
                order = sorted(cells, key=lambda c: (c in used, -cells[c][1], c))
            else:
                order = sorted(places.cells_of.get(code) or [places.people_cell(code)],
                               key=lambda c: (c in used, -places.cells_of.get(code, {}).get(c, (0, 0))[0], c))
            cell = order[0]
            used.add(cell)
            money, money_en = f"R$ {fmt(value / 1e6, digits=1)} milhões", f"R$ {fmt(value / 1e6, 'en', 1)} million"
            text, text_en = f"CFEM da substância {money} em 2025", f"{money_en} of royalties for the substance in 2025"
            garimpo, industrial = area[(mid, code)]["Garimpo"], area[(mid, code)]["Industrial"]
            # Wildcat ground is only trusted as gold: elsewhere it names the underlying claim, not the ore.
            if mid == "gold" and garimpo:
                how, how_en = ("garimpo e lavra industrial", "wildcat and industrial mining") if industrial else \
                    ("garimpo", "wildcat mining")
                ha = garimpo + industrial
            else:
                how, how_en, ha = "lavra industrial", "industrial mining", industrial
            if ha >= 1:
                text += f"; {how} em {fmt(ha)} ha (MapBiomas)"
                text_en += f"; {how_en} on {fmt(ha, 'en')} ha (MapBiomas)"
            if not cells:
                text += "; sem concessão localizada, posição no município"
                text_en += "; no concession found, placed within the municipality"
            items.append(item(mid, muni_name[code], places.at_cell(cell, code), round(value), text, text_en, "cfem"))
    return items


# ------------------------------------------------------------------ crops and herds

# id: (class, table, key, share of national output or None, top N or None, land to stand on, pt, en, emoji, colour)
AGRI = {
    "coffee_arabica": ("luxury", "pam_more", "214|40140", .005, None, "crop", "Café arábica", "Arabica coffee", "☕", "#6f4e37"),
    "coffee_canephora": ("luxury", "pam_more", "214|40141", .01, None, "crop", "Café canéfora", "Canephora coffee", "🫘", "#8b5a2b"),
    "cocoa": ("luxury", "pam_more", "214|40138", .01, None, "crop", "Cacau", "Cocoa", "🍫", "#7b3f00"),
    "orange": ("luxury", "pam_more", "214|40151", .01, None, "crop", "Laranja", "Oranges", "🍊", "#ff9b21"),
    "cotton": ("luxury", "pam_more", "214|40099", .01, None, "crop", "Algodão", "Cotton", "☁️", "#e9eef2"),
    "grapes": ("luxury", "pam_more", "214|40274", .01, None, "crop", "Uva", "Grapes", "🍇", "#7b4f9e"),
    "apple": ("luxury", "pam_more", "214|40260", .01, None, "crop", "Maçã", "Apples", "🍎", "#d9413b"),
    "acai": ("luxury", "pam_more", "214|45982", .01, None, "crop", "Açaí", "Açaí", "🫐", "#4b2354"),
    "pepper": ("luxury", "pam_more", "214|40269", .01, None, "crop", "Pimenta-do-reino", "Black pepper", "🌶️", "#4d5d2a"),
    "tobacco": ("luxury", "pam_more", "214|40113", .01, None, "crop", "Fumo", "Tobacco", "🍂", "#a8742a"),
    "buffalo": ("luxury", "ppm_more", "105|-", .01, None, "pasture", "Búfalos", "Water buffalo", "🐃", "#4a4a55"),
    "soy": ("bonus", "pam_soy_etc", "214|40124", .005, None, "crop", "Soja", "Soybeans", "🌱", "#b9c94a"),
    "corn": ("bonus", "pam_soy_etc", "214|40122", .005, None, "crop", "Milho", "Maize", "🌽", "#f2c230"),
    "sugarcane": ("bonus", "pam_soy_etc", "214|40106", .005, None, "crop", "Cana-de-açúcar", "Sugarcane", "🎋", "#8fbf4f"),
    "rice": ("bonus", "pam_soy_etc", "214|40102", .01, None, "crop", "Arroz", "Rice", "🍚", "#d9d3a8"),
    "cassava": ("bonus", "pam_more", "214|40119", .005, None, "crop", "Mandioca", "Cassava", "🍠", "#b98a5a"),
    "wheat": ("bonus", "pam_soy_etc", "214|40127", .005, None, "crop", "Trigo", "Wheat", "🌾", "#d9b45b"),
    "cattle": ("bonus", "ppm", "105|2670", None, 40, "pasture", "Gado", "Cattle", "🐄", "#a0522d"),
    "pigs": ("bonus", "ppm", "105|32794", .005, None, None, "Suínos", "Pigs", "🐖", "#e59aa8"),
    "poultry": ("bonus", "ppm", "105|32796", .005, None, None, "Aves", "Poultry", "🐔", "#d97b3f"),
}
HEADS = {"ppm", "ppm_more"}
# Installed after the 2022 municipal mesh: no land of its own on the map, so its icons stand at its seat.
NEW_MUNIS = {"5101837"}  # Boa Esperança do Norte (MT)


def _agri_type(id):
    klass, table, _, share, top, _, pt, en, emoji, color = AGRI[id]
    heads = table in HEADS
    cut = (f"Os {top} municípios com os maiores rebanhos", f"The {top} municipalities with the largest herds") if top else (
        f"Municípios com ao menos {fmt(share * 100, digits=1)}% {'do rebanho' if heads else 'da produção'} nacional",
        f"Municipalities with at least {share * 100:g}% of national {'herd' if heads else 'output'}")
    return type_row(id, pt, en, "agri", klass, emoji, color, "cabeças" if heads else "t", "head" if heads else "t",
                    "sidra", f"{cut[0]} (IBGE {'PPM' if heads else 'PAM'} 2025).", f"{cut[1]} (IBGE {'PPM' if heads else 'PAM'} 2025).")


def agriculture(places: Places, muni_name: dict) -> list[dict]:
    tables = load_interim("sidra")["tables"]
    items = []
    used: dict[int, int] = Counter()  # crop icons per hex, so a municipality's crops spread over it
    for tid, (_, table, key, share, top, land, pt, en, _, _) in AGRI.items():
        values = {c: v.get(key) for c, v in tables[table]["muni"].items() if c in places.index or c in NEW_MUNIS}
        total = sum(v for v in values.values() if v)
        ranked = sorted(((v, c) for c, v in values.items() if v and (share is None or v >= share * total)),
                        key=lambda t: (-t[0], t[1]))[:top]
        for value, code in ranked:
            if land and code not in NEW_MUNIS:
                cells = places.cells_of.get(code) or {places.people_cell(code): (1, 1)}
                cell = min(cells, key=lambda c: (used[c], -places.pct[land][c] * cells[c][0], c))
            else:
                cell = places.people_cell(code)
            used[cell] += 1
            unit, unit_en = ("cabeças", "head") if table in HEADS else ("t", "t")
            items.append(item(tid, muni_name[code], places.at_cell(cell, code), round(value),
                              f"{fmt(value)} {unit} em 2025, {fmt(100 * value / total, digits=1)}% do Brasil",
                              f"{fmt(value, 'en')} {unit_en} in 2025, {fmt(100 * value / total, 'en', 1)}% of Brazil", "sidra"))
    return items


# ------------------------------------------------------------------ build

TYPES = [*ENERGY_TYPES[:3], *FIELD_TYPES, *(_mineral_type(m) for m in MINERALS), *ENERGY_TYPES[3:],
         *(_agri_type(a) for a in AGRI)]
RANK = {t["id"]: i for i, t in enumerate(TYPES)}
NOT_ADDITIVE = {"oil", "gas"}  # pipeline/check.py requires a null summary value for these
SUMMARY_NOTE = ("Soma apenas dos locais mapeados: cada tipo tem um corte (ver descrição), então não é a capacidade ou a "
                "produção total de um estado ou do país.",
                "Totals of the mapped sites only: each type has a cut (see its description), so these are not a state's "
                "or the nation's full capacity or output.")


def summarize(items: list[dict], types: list[dict]) -> dict:
    by_id = {t["id"]: t for t in types}

    def blank(t):
        return {"count": 0, "value": None if t["id"] in NOT_ADDITIVE else 0, "unit": t["unit"]}

    national = {t["id"]: blank(t) for t in types}
    states: dict = {}
    for it in items:
        t = by_id[it["type"]]
        rows = [national[t["id"]]]
        if it["state"]:
            rows.append(states.setdefault(it["state"], {}).setdefault(t["id"], blank(t)))
        for row in rows:
            row["count"] += 1
            if row["value"] is not None and it["value"] is not None:
                row["value"] += it["value"]
    return {"note": SUMMARY_NOTE[0], "note_en": SUMMARY_NOTE[1], "national": national, "states": dict(sorted(states.items()))}


def build() -> None:
    places = Places()
    names = MuniNames()
    muni_name = {c: m["name"] for c, m in load_interim("ibge_localidades")["muni"].items()}
    plants = power_plants(places, names)
    fields, missing = oil_gas(places)
    items = plants + fields + minerals(places, muni_name) + agriculture(places, muni_name)
    items.sort(key=lambda it: (RANK[it["type"]], -(it["value"] or 0), it["name"], it["cell"]))
    present = {it["type"] for it in items}
    types = [t for t in TYPES if t["id"] in present]
    write_web("resources.json", {"types": types, "items": items, "summary": summarize(items, types)})
    counts = Counter(it["type"] for it in items)
    print("    " + ", ".join(f"{t['id']} {counts[t['id']]}" for t in TYPES))
    print(f"    {len(items)} items; fields without a position: {missing}; unmatched plant municipalities {len(names.misses)}")


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "resources.json"
    if not path.exists():
        return [("NOTE", "resources.json not built")]
    doc = json.loads(path.read_text())
    n = Counter(it["type"] for it in doc["items"])
    many = [t["id"] for t in doc["types"] if t["category"] != "energy" and n[t["id"]] > 60]
    size = path.stat().st_size
    out = [("WARN", f"resources.json: more than 60 icons for {many}") if many else
           ("PASS", f"resources.json: {len(doc['items'])} icons, {size / 1e3:.0f} kB raw")]
    bad = [t["id"] for t in doc["types"] if not (t.get("name_en") and t.get("description_en"))]
    if bad:
        out.append(("FAIL", f"resources.json types without English text: {bad}"))
    return out
