"""The map itself: land and water, relief, land cover, biomes, states, municipalities, rivers and the weights.

Writes world.json (one value per hex), weights.json (how each municipality spreads over hexes, by area and by people)
and the interim "_world", which the other builders use to drop their data onto the same hexes.
"""

from __future__ import annotations

import math
from collections import Counter

import numpy as np
import shapely

from ..core import brgrid
from ..core.brgrid import GRID, HEX_KM2
from ..core.geo import albers_to_map_geoms, hex_polygons, multipolygon, only_polygons, overlaps, to_map_geoms
from ..core.store import load_interim, save_interim, write_web

REQUIRES = ["ibge_malhas", "ibge_localidades", "ibge_popgrid", "ibge_landcover", "ibge_biomas", "etopo", "copernicus_dem", "natural_earth",
            "dnit_waterways", "worldclim"]
PRODUCES = ["_world", "world.json", "weights.json"]

WATER, FOREIGN = -1, -2  # cell owner codes besides state index >= 0
NORONHA = "2605459"
UNIT = 65535  # weights are integers that add up to this per municipality

# fips (IBGE code), abbr, name, region
STATES = [
    ("11", "RO", "Rondônia", "Norte"), ("12", "AC", "Acre", "Norte"), ("13", "AM", "Amazonas", "Norte"),
    ("14", "RR", "Roraima", "Norte"), ("15", "PA", "Pará", "Norte"), ("16", "AP", "Amapá", "Norte"),
    ("17", "TO", "Tocantins", "Norte"), ("21", "MA", "Maranhão", "Nordeste"), ("22", "PI", "Piauí", "Nordeste"),
    ("23", "CE", "Ceará", "Nordeste"), ("24", "RN", "Rio Grande do Norte", "Nordeste"), ("25", "PB", "Paraíba", "Nordeste"),
    ("26", "PE", "Pernambuco", "Nordeste"), ("27", "AL", "Alagoas", "Nordeste"), ("28", "SE", "Sergipe", "Nordeste"),
    ("29", "BA", "Bahia", "Nordeste"), ("31", "MG", "Minas Gerais", "Sudeste"), ("32", "ES", "Espírito Santo", "Sudeste"),
    ("33", "RJ", "Rio de Janeiro", "Sudeste"), ("35", "SP", "São Paulo", "Sudeste"), ("41", "PR", "Paraná", "Sul"),
    ("42", "SC", "Santa Catarina", "Sul"), ("43", "RS", "Rio Grande do Sul", "Sul"),
    ("50", "MS", "Mato Grosso do Sul", "Centro-Oeste"), ("51", "MT", "Mato Grosso", "Centro-Oeste"),
    ("52", "GO", "Goiás", "Centro-Oeste"), ("53", "DF", "Distrito Federal", "Centro-Oeste"),
]

# --- tables (written to world.json so the frontend and the encyclopedia read one definition) --------------------------


def row(id, key, name, name_en, color, rule, rule_en):
    return {"id": id, "key": key, "name": name, "name_en": name_en, "color": color, "rule": rule, "rule_en": rule_en}


LAND, OCEAN, COAST, LAKE = range(4)
COAST_DEPTH_M = -200
WATER_TABLE = [
    row(0, "land", "Terra", "Land", "#8a9a5b", "Pelo menos metade do hexágono é terra firme.", "At least half of the hex is dry land."),
    row(1, "ocean", "Oceano", "Ocean", "#1b4266", "Mar com mais de 200 m de profundidade, longe da terra.",
        "Sea deeper than 200 m and not next to land."),
    row(2, "coast", "Mar costeiro", "Coast", "#2d6d97", "Mar ao lado de um hexágono de terra ou com menos de 200 m de profundidade.",
        "Sea next to a land hex, or shallower than 200 m."),
    row(3, "lake", "Água interior", "Inland water", "#3a80b0",
        "Lagoa, represa ou trecho largo do Amazonas: a água doce ocupa mais espaço que a terra ou o mar.",
        "Lagoon, reservoir or wide stretch of the Amazon: inland water takes more room than land or sea."),
]

FLAT, HILLS, MOUNTAINS, PEAKS = range(4)
HILLS_RANGE_M, MOUNTAIN_RANGE_M, PEAK_M = 180, 600, 2000
RELIEF_TABLE = [
    row(0, "flat", "Plano", "Flat", "#a9b98a", "Desnível dentro do hexágono abaixo de 180 m.", "Elevation range inside the hex under 180 m."),
    row(1, "hills", "Morros", "Hills", "#9a8f5e", "Desnível de 180 m ou mais.", "Elevation range of 180 m or more."),
    row(2, "mountains", "Serra", "Mountains", "#7d6a55", "Desnível de 600 m ou mais.", "Elevation range of 600 m or more."),
    row(3, "peaks", "Pico", "Peaks", "#6a6470", "Ponto mais alto a 2.000 m ou mais.", "Highest point at 2,000 m or more."),
]

BIOMES = [
    row(0, "none", "Nenhum", "None", "#000000", "Água ou território estrangeiro.", "Water or foreign land."),
    row(1, "amazonia", "Amazônia", "Amazon", "#2f7d4f", "", ""),
    row(2, "cerrado", "Cerrado", "Cerrado", "#c79a3e", "", ""),
    row(3, "caatinga", "Caatinga", "Caatinga", "#c9744a", "", ""),
    row(4, "mata_atlantica", "Mata Atlântica", "Atlantic Forest", "#4c9aa0", "", ""),
    row(5, "pampa", "Pampa", "Pampa", "#a5b84f", "", ""),
    row(6, "pantanal", "Pantanal", "Pantanal", "#6f7fc4", "", ""),
]
for b in BIOMES[1:]:
    b["rule"], b["rule_en"] = "Bioma que ocupa a maior parte do hexágono (IBGE, 2019).", "Biome that covers most of the hex (IBGE, 2019)."
AMAZONIA, CERRADO, CAATINGA, MATA, PAMPA, PANTANAL = range(1, 7)

# IBGE land-cover classes behind each share of the hex's land
PCT = {"forest": (6,), "open": (10,), "pasture": (3,), "crop": (2,), "mosaic": (4, 11), "wetland": (9,), "developed": (1,),
       "bare": (14,), "plantation": (5,)}
NATURAL = (6, 9, 10)
INLAND_WATER, COASTAL_WATER = 12, 13
URBAN_SHARE = 0.20
URBAN = 9
largest = lambda pt, en: (f"{pt} é o maior grupo do hexágono (IBGE, 2020).", f"{en} is the largest group in the hex (IBGE, 2020).")
COVER_TABLE = [
    row(0, "none", "Nenhuma", "None", "#000000", "Água, território estrangeiro ou sem dado.", "Water, foreign land or no data."),
    row(1, "rainforest", "Floresta tropical", "Rainforest", "#2c6b3f",
        "Vegetação florestal é o maior grupo, na Amazônia ou na Mata Atlântica (IBGE, 2020).",
        "Forest is the largest group, in the Amazon or the Atlantic Forest (IBGE, 2020)."),
    row(2, "woodland", "Mata seca e cerradão", "Woodland", "#5c8247", "Vegetação florestal é o maior grupo, nos outros biomas (IBGE, 2020).",
        "Forest is the largest group, in the other biomes (IBGE, 2020)."),
    row(3, "mosaic", "Mosaico rural", "Rural mosaic", "#8fa257",
        *largest("Mistura de pequenas lavouras, pastos e vegetação", "A mix of small fields, pasture and vegetation")),
    row(4, "scrub", "Caatinga arbustiva", "Caatinga scrub", "#bd9a62", "Vegetação campestre é o maior grupo, na Caatinga (IBGE, 2020).",
        "Open natural vegetation is the largest group, in the Caatinga (IBGE, 2020)."),
    row(5, "grassland", "Campo natural", "Grassland", "#a9b35a", "Vegetação campestre é o maior grupo, fora do Cerrado e da Caatinga (IBGE, 2020).",
        "Open natural vegetation is the largest group, outside the Cerrado and the Caatinga (IBGE, 2020)."),
    row(6, "pasture", "Pastagem", "Pasture", "#a8bd62", *largest("Pastagem com manejo", "Managed pasture")),
    row(7, "cropland", "Lavoura", "Cropland", "#d0b84a", *largest("Área agrícola", "Cropland")),
    row(8, "wetland", "Área úmida", "Wetland", "#4f8a7e", *largest("Área úmida", "Wetland")),
    row(9, "urban", "Área urbana", "Urban", "#8a8378", "Área artificial ocupa 20% ou mais da terra do hexágono (IBGE, 2020).",
        "Built-up area takes 20% or more of the hex's land (IBGE, 2020)."),
    row(10, "bare", "Dunas e solo exposto", "Dunes and bare ground", "#e2d3a6", *largest("Área descoberta", "Bare ground")),
    row(11, "savanna", "Savana", "Savanna", "#b9a24c", "Vegetação campestre é o maior grupo, no Cerrado (IBGE, 2020).",
        "Open natural vegetation is the largest group, in the Cerrado (IBGE, 2020)."),
    row(12, "plantation", "Floresta plantada", "Plantation forest", "#4f7f63", *largest("Silvicultura (eucalipto e pínus)", "Planted eucalyptus and pine")),
]

FEATURE_TABLE = [
    row(1, "rainforest", "Floresta densa", "Dense rainforest", "#1f5c35", "Floresta em 50% ou mais da terra, na Amazônia ou na Mata Atlântica.",
        "Forest on 50% or more of the land, in the Amazon or the Atlantic Forest."),
    row(2, "mata_remnant", "Remanescente de Mata Atlântica", "Atlantic Forest remnant", "#4c9aa0", "Floresta entre 10% e 50% da terra, na Mata Atlântica.",
        "Forest on 10% to 50% of the land, in the Atlantic Forest."),
    row(4, "cerrado", "Cerrado preservado", "Cerrado savanna", "#c79a3e", "Vegetação campestre em 40% ou mais da terra, no Cerrado.",
        "Open natural vegetation on 40% or more of the land, in the Cerrado."),
    row(8, "caatinga", "Caatinga preservada", "Caatinga scrub", "#c9744a", "Vegetação campestre em 40% ou mais da terra, na Caatinga.",
        "Open natural vegetation on 40% or more of the land, in the Caatinga."),
    row(16, "campos", "Campos do Pampa", "Pampa grassland", "#a5b84f", "Vegetação campestre em 40% ou mais da terra, no Pampa.",
        "Open natural vegetation on 40% or more of the land, in the Pampa."),
    row(32, "pantanal", "Planície do Pantanal", "Pantanal floodplain", "#6f7fc4", "Bioma Pantanal com altitude média de até 150 m.",
        "Pantanal biome with a mean elevation of 150 m or less."),
    row(64, "wetland", "Brejo", "Marsh", "#4f8a7e", "Área úmida em 20% ou mais da terra.", "Wetland on 20% or more of the land."),
    row(128, "dunes", "Dunas", "Dunes", "#e2d3a6", "Área descoberta em 10% ou mais da terra.", "Bare ground on 10% or more of the land."),
    row(256, "plateau", "Chapada", "Plateau", "#b58a63", "Terreno plano com altitude média de 800 m ou mais.",
        "Flat ground with a mean elevation of 800 m or more."),
    row(512, "floodplain", "Várzea", "Floodplain", "#5f9e8f",
        "Terreno plano cortado por um grande rio, com 40% ou mais de vegetação natural.",
        "Flat ground crossed by a major river, with natural vegetation on 40% or more of it."),
]

# --- rivers -----------------------------------------------------------------------------------------------------------

# (Natural Earth name, scalerank) -> (name on the map, rank). Rank 1 is the widest. Lines not listed are left out.
# Natural Earth mislabels three: the Paraguay is "Paraná" 2, the Teles Pires is "Jamanxim", and the upper São Francisco "Indaiá".
RIVERS = {
    ("Amazonas", 1): ("Amazonas/Solimões", 1),
    ("Paraná", 4): ("Paraná", 2), ("Paraná", 2): ("Paraguai", 2), ("São Francisco", 4): ("São Francisco", 2),
    ("Indaiá", 4): ("São Francisco", 2), ("Tocantins", 4): ("Tocantins", 2), ("Tocantins", 6): ("Tocantins", 2),
    ("Araguaia", 4): ("Araguaia", 2), ("Negro", 3): ("Negro", 2), ("Madeira", 3): ("Madeira", 2),
    ("Xingu", 5): ("Xingu", 3), ("Tapajós", 5): ("Tapajós", 3), ("Purús", 6): ("Purus", 3), ("Juruá", 7): ("Juruá", 3),
    ("Japurá", 5): ("Japurá", 3), ("Uruguay", 6): ("Uruguai", 3), ("Parnaíba", 7): ("Parnaíba", 3),
    ("Paranaíba", 4): ("Paranaíba", 3), ("Grande", 5): ("Grande", 3), ("Branco", 6): ("Branco", 3),
    ("Juruena", 5): ("Juruena", 4), ("Jamanxim", 7): ("Teles Pires", 4), ("Guaporé", 7): ("Guaporé", 4),
    ("Guaporé", 3): ("Mamoré", 4), ("Mamoré", 3): ("Mamoré", 4), ("Iriri", 7): ("Iriri", 4), ("Culuene", 5): ("Culuene", 4),
    ("Tietê", 8): ("Tietê", 4), ("Paranapanema", 7): ("Paranapanema", 4), ("Doce", 7): ("Doce", 4),
    ("Jequitinhonha", 6): ("Jequitinhonha", 4), ("Paraiba", 6): ("Paraíba do Sul", 4), ("Putumayo", 7): ("Içá", 4),
    ("Javari", 8): ("Javari", 4), ("Trombetas", 7): ("Trombetas", 4), ("Jari", 7): ("Jari", 4), ("Gurupi", 7): ("Gurupi", 4),
    ("Amapari", 7): ("Araguari", 4), ("Mearim", 8): ("Mearim", 4), ("Velhas", 7): ("das Velhas", 5),
    ("Braco Menor", 4): ("Javaés", 5), ("Rio das Mortes", 9): ("das Mortes", 5), ("Aripuanã", 9): ("Aripuanã", 5),
    ("Jiparaná", 8): ("Ji-Paraná", 5), ("Ituxi", 8): ("Ituxi", 5), ("Uaupés", 9): ("Uaupés", 5), ("Jutaí", 9): ("Jutaí", 5),
    ("Nhamundá", 8): ("Nhamundá", 5), ("Contas", 8): ("de Contas", 5), ("Corumba", 8): ("Corumbá", 5),
    ("Ivaí", 9): ("Ivaí", 5), ("Ivinheima", 8): ("Ivinhema", 5), ("Taquari", 9): ("Taquari", 5), ("Miranda", 9): ("Miranda", 5),
    ("Ibicuí", 8): ("Ibicuí", 5), ("Ribeira", 8): ("Ribeira de Iguape", 5), ("Piauí", 8): ("Piauí", 5),
}
# Natural Earth stops both rivers short of the sea. These are the nodes (lon, lat) of the official waterways (DNIT/ANTAQ) that
# continue them; the lines between the nodes come from that source.
MOUTHS = {
    "Amazonas/Solimões": [(-52.5737, -1.5373), (-52.2491, -1.5058), (-52.0098, -1.4403), (-51.7793, -1.1424), (-51.2418, -0.1576),
                          (-51.1670, -0.0627), (-50.7504, 0.1252)],
    "Tocantins": [(-49.6788, -2.7916), (-49.4153, -2.2335), (-49.2889, -1.9481), (-49.1217, -1.6780), (-49.0865, -1.6341)],
}
MAJOR_RANK = 3  # rivers up to this rank make a floodplain
RIVER_HALO = 2  # hexes beyond the border where a river may still be drawn


def simplify(points: list[tuple[float, float]], min_km: float) -> list[tuple[float, float]]:
    out = [points[0]]
    for p in points[1:-1]:
        if math.dist(p, out[-1]) >= min_km:
            out.append(p)
    out.append(points[-1])
    return out


def runs_where(pts, keep, step: float = 2.0) -> list[list[tuple[float, float]]]:
    """Split a polyline (densified every `step` km) into the runs whose points satisfy keep(point)."""
    runs, cur = [], []
    for k, (p, q) in enumerate(zip(pts, pts[1:])):
        n = max(1, math.ceil(math.dist(p, q) / step))
        for j in range(0 if k == 0 else 1, n + 1):
            t = j / n
            pt = (p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]))
            if keep(pt):
                cur.append(pt)
            else:
                if len(cur) >= 2:
                    runs.append(cur)
                cur = []
    if len(cur) >= 2:
        runs.append(cur)
    return runs


def join_lines(lines: list[list[tuple[float, float]]], tol: float = 0.5) -> list[list[tuple[float, float]]]:
    """Greedily join polylines whose ends meet (within `tol` km), reversing pieces as needed."""
    lines = [list(l) for l in lines]
    joined = True
    while joined:
        joined = False
        for a in range(len(lines)):
            for b in range(len(lines)):
                if a == b or not lines[a] or not lines[b]:
                    continue
                la, lb = lines[a], lines[b]
                for la2, lb2 in ((la, lb), (la, lb[::-1]), (la[::-1], lb), (la[::-1], lb[::-1])):
                    if math.dist(la2[-1], lb2[0]) <= tol:
                        lines[a] = la2 + lb2[1:]
                        lines[b] = []
                        joined = True
                        break
        lines = [l for l in lines if l]
    return lines


def mouth_line(nodes: list, waterways: list) -> list[tuple[float, float]]:
    """The waterway through `nodes`, in map km."""
    out = []
    for a, b in zip(nodes, nodes[1:]):
        for line in waterways:
            ends = [line[0], line[-1]]
            if ends[0] != ends[1] and math.dist(ends[1], a) + math.dist(ends[0], b) < 0.002:
                line, ends = line[::-1], ends[::-1]
            if math.dist(ends[0], a) + math.dist(ends[1], b) < 0.002:
                x, y = brgrid.to_map(*np.array(line).T)
                out += zip(x.tolist(), y.tolist())
                break
        else:
            raise ValueError(f"no waterway between {a} and {b}")
    return out


def build_rivers(features: list, waterways: list, owner: np.ndarray, water: np.ndarray) -> list[dict]:
    """Named polylines in map km, kept near Brazil; reservoir centre lines only where the hex is land."""
    home = near = set(np.flatnonzero(owner >= 0).tolist())
    for _ in range(RIVER_HALO):
        near = near | {j for i in near for j in GRID.neighbours(i)}

    def drawable(pt):
        return GRID.cell_at(*pt) in near

    def on_land(pt):
        return drawable(pt) and water[GRID.cell_at(*pt)] == LAND

    parts: dict[tuple, list] = {}
    for f in features:
        known = RIVERS.get((" ".join((f["name"] or "").split()), f["rank"]))
        if not known:
            continue
        x, y = brgrid.to_map(*np.array(f["line"]).T)
        lake = (f["featurecla"] or "").startswith("Lake Centerline")
        parts.setdefault(known, []).extend(runs_where(list(zip(x.tolist(), y.tolist())), on_land if lake else drawable))
    out = []
    for (name, rank), lines in sorted(parts.items(), key=lambda kv: (kv[0][1], kv[0][0])):
        lines = join_lines(lines)
        if name in MOUTHS:
            mouth = mouth_line(MOUTHS[name], waterways)
            k = min(range(len(lines)), key=lambda i: min(math.dist(lines[i][0], mouth[0]), math.dist(lines[i][-1], mouth[0])))
            up = lines[k] if math.dist(lines[k][-1], mouth[0]) < math.dist(lines[k][0], mouth[0]) else lines[k][::-1]
            lines[k] = up + mouth
        for line in lines:
            if sum(math.dist(a, b) for a, b in zip(line, line[1:])) < 10 or not any(GRID.cell_at(*p) in home for p in line):
                continue
            out.append({"name": name, "rank": rank, "pts": [round(v, 1) for p in simplify(line, 4.0) for v in p]})
    return out


def river_cells(rivers: list[dict], max_rank: int) -> np.ndarray:
    """Mask of the hexes crossed by rivers up to `max_rank`."""
    mask = np.zeros(GRID.size, bool)
    for r in rivers:
        if r["rank"] <= max_rank:
            line = shapely.segmentize(shapely.LineString(np.reshape(r["pts"], (-1, 2))), 1.0)
            c = brgrid.cells_at(*shapely.get_coordinates(line).T)
            mask[c[c >= 0]] = True
    return mask


# --- weights ----------------------------------------------------------------------------------------------------------


def largest_remainder(values: np.ndarray, group: np.ndarray, unit: int = UNIT) -> np.ndarray:
    """Scale `values` so that every group adds up to exactly `unit` in integers. Every group needs a positive total."""
    total = np.bincount(group, values)
    exact = values / total[group] * unit
    out = np.floor(exact).astype(np.int64)
    missing = unit - np.bincount(group, out).astype(np.int64)
    order = np.lexsort((np.arange(len(values)), -(exact - out), group))
    start = np.r_[0, np.cumsum(np.bincount(group))][group[order]]
    out[order[np.arange(len(order)) - start < missing[group[order]]]] += 1
    return out


def people_per_piece(pieces: np.ndarray, grid: dict) -> np.ndarray:
    """Censo residents in each hex-municipality piece: a 5 km cell is split by the area it shares with each piece."""
    side = grid["cell_km"] * 1000
    e, n = np.array(grid["e"]) * 1000.0, np.array(grid["n"]) * 1000.0
    pop = np.array(grid["pop"], float)
    cells = albers_to_map_geoms(shapely.box(e, n, e + side, n + side))
    p, c, area = overlaps(pieces, cells)
    share = np.bincount(c, area, minlength=len(cells))
    people = np.bincount(p, pop[c] * area / share[c], minlength=len(pieces))
    lost = np.flatnonzero(share == 0)  # islets and shores the simplified boundaries leave out
    if len(lost):
        _, near = shapely.STRtree(pieces).query_nearest(shapely.centroid(cells[lost]), all_matches=False)
        np.add.at(people, near, pop[lost])
    print(f"    {len(cells):,} populated 5 km cells, {len(lost)} ({pop[lost].sum():,.0f} people) outside every boundary, moved to the nearest")
    return people


def build_weights(h, m, km2, people, is_land, n_muni):
    """Hex-municipality pairs over land hexes only: (cell, muni, area, people), the last two in units of 1/65535.

    Area in water hexes is dropped; people there move to the municipality's nearest own land hex, else to the
    nearest land hex of all.
    """
    cx, cy = brgrid.centers()
    pairs: dict[tuple[int, int], list[float]] = {}
    own: dict[int, list[int]] = {}
    for c, k, a, p in zip(h.tolist(), m.tolist(), km2.tolist(), people.tolist()):
        if is_land[c]:
            pairs[c, k] = [a, p]
            own.setdefault(k, []).append(c)
    land = np.flatnonzero(is_land)
    moved, homeless = 0.0, []
    biggest = {}
    for c, k, a in zip(h.tolist(), m.tolist(), km2.tolist()):
        if a > biggest.get(k, (0, 0))[0]:
            biggest[k] = (a, c)
    for k in range(n_muni):
        if k not in own:  # no land hex at all: the nearest one stands in
            c = biggest[k][1]
            near = int(land[np.hypot(cx[land] - cx[c], cy[land] - cy[c]).argmin()])
            own[k] = [near]
            pairs[near, k] = [1.0, 0.0]
            homeless.append(k)
    for c, k, p in zip(h.tolist(), m.tolist(), people.tolist()):
        if p > 0 and not is_land[c]:
            to = np.array(own[k])
            pairs[int(to[np.hypot(cx[to] - cx[c], cy[to] - cy[c]).argmin()]), k][1] += p
            moved += p
    keys = sorted(pairs)
    cell, muni = np.array(keys).T
    area, ppl = np.array([pairs[k] for k in keys]).T
    empty = np.bincount(muni, ppl, minlength=n_muni) <= 0
    ppl = np.where(empty[muni], area, ppl)
    area, ppl = largest_remainder(area, muni), largest_remainder(ppl, muni)
    keep = (area > 0) | (ppl > 0)
    print(f"    {keep.sum():,} pairs; {moved:,.0f} people moved out of water hexes; {len(homeless)} municipalities without a land hex; "
          f"{empty.sum()} without grid population")
    return cell[keep], muni[keep], area[keep], ppl[keep]


# --- build ------------------------------------------------------------------------------------------------------------


def map_geoms(polys: list) -> np.ndarray:
    return to_map_geoms(np.array([multipolygon(p) for p in polys], dtype=object))


def even_odd(rings: list) -> shapely.Geometry:
    """Rings without hole information -> polygon by the even-odd rule, in map km."""
    parts = shapely.make_valid(to_map_geoms(np.array([shapely.Polygon(r) for r in rings], dtype=object)))
    return only_polygons(shapely.symmetric_difference_all(parts))


def open_bays(water: np.ndarray, lakes_ne: np.ndarray, cx: np.ndarray, cy: np.ndarray) -> None:
    """Turn lake hexes that open to the sea into sea, in place.

    IBGE classes bays and the mouth of the Amazon as inland water. Spread from the sea through touching lake hexes, but
    not into mapped lakes and reservoirs nor into the Patos and Mirim lagoons, which do reach the sea. The channels
    around Marajó count as sea even where islands cut them off.
    """
    lon, lat = brgrid.to_lonlat(cx, cy)
    water[(water == LAKE) & (lon > -51.5) & (lon < -48) & (lat > -2) & (lat < 1.5)] = OCEAN
    lagoon = (lat < -30) & (lon < -50)
    stays = lagoon | (lakes_ne > 0.2 * HEX_KM2)
    todo = np.flatnonzero(water == OCEAN).tolist()
    while todo:
        for j in GRID.neighbours(todo.pop()):
            if water[j] == LAKE and not stays[j]:
                water[j] = OCEAN
                todo.append(j)


def sum_to(cells, values, size=GRID.size):
    return np.bincount(cells, values, minlength=size)


def build() -> None:
    mesh = load_interim("ibge_malhas")["muni"]
    names = load_interim("ibge_localidades")["muni"]
    ne = load_interim("natural_earth")
    size = GRID.size
    codes = sorted(mesh)
    muni_state = np.array([next(i for i, s in enumerate(STATES) if s[0] == c[:2]) for c in codes])
    noronha = codes.index(NORONHA)

    # --- exact overlaps of hexes and municipalities ---------------------------------------------------------
    hexes = hex_polygons()
    munis = map_geoms([mesh[c] for c in codes])
    h, m, km2 = overlaps(hexes, munis)
    brazil = sum_to(h, km2)
    foreign = np.zeros(size)
    for c in ne["countries"]:
        i, _, a = overlaps(hexes, np.array([even_odd(c["rings"])], dtype=object))
        np.add.at(foreign, i, a)
    foreign = np.minimum(foreign, HEX_KM2 - np.minimum(brazil, HEX_KM2))
    lakes_ne = np.zeros(size)
    for l in ne["lakes"]:
        i, _, a = overlaps(hexes, np.array([even_odd(l["rings"])], dtype=object))
        np.add.at(lakes_ne, i, a)

    # --- 1 km land cover ------------------------------------------------------------------------------------
    lc = load_interim("ibge_landcover")
    counts = {}  # (year, class) -> 1 km cells per hex
    for year in ("y2020", "y2000"):
        for k, v in lc[year].items():
            counts[year, int(k)] = np.zeros(size)
            counts[year, int(k)][lc["cells"]] = v
    km = lambda classes, year="y2020": sum(counts.get((year, k), np.zeros(size)) for k in classes)
    dry = km([k for k in range(1, 15) if k not in (INLAND_WATER, COASTAL_WATER)])

    # --- land and water -------------------------------------------------------------------------------------
    land_km2 = np.minimum(dry, brazil)
    is_land = land_km2 >= HEX_KM2 / 2
    cx, cy = brgrid.centers()
    home = int(brgrid.cells_at(*shapely.get_coordinates(shapely.centroid(munis[noronha])).T)[0])
    is_land[home] = True  # Fernando de Noronha: 17 km², one hex by decision
    is_foreign = ~is_land & (land_km2 + foreign >= HEX_KM2 / 2)
    lake_km2 = np.maximum(km([INLAND_WATER]), lakes_ne)
    sea_km2 = HEX_KM2 - np.minimum(land_km2 + foreign + lake_km2, HEX_KM2)

    county = np.full(size, -1)
    best = np.zeros(size)
    for c, k, a in zip(h.tolist(), m.tolist(), km2.tolist()):
        if is_land[c] and a > best[c]:
            best[c], county[c] = a, k
    owner = np.where(is_land, muni_state[county], np.where(is_foreign, FOREIGN, WATER))

    # --- elevation and relief -------------------------------------------------------------------------------
    et = load_interim("etopo")
    col = {k: np.array([np.nan if v is None else v for v in et[k]], float) for k in ("mean", "max", "p5", "p95", "depth")}
    for k, v in load_interim("copernicus_dem")["noronha"].items():
        if k in col:
            col[k][home] = v  # ETOPO invents a 2,003 m peak there
    solid = is_land | is_foreign
    water = np.where(solid, LAND, np.where(lake_km2 >= sea_km2, LAKE, OCEAN))
    depth = np.nan_to_num(col["depth"], nan=0.0)
    open_bays(water, lakes_ne, cx, cy)
    beside = np.array([any(solid[j] for j in GRID.neighbours(i)) for i in range(size)])
    water[(water == OCEAN) & (beside | (depth > COAST_DEPTH_M))] = COAST
    elev = np.where(solid, np.nan_to_num(col["mean"]), np.where(water == LAKE, 0, depth)).round().astype(int)
    elev_max = np.where(solid, np.nan_to_num(col["max"]), 0).round().astype(int)
    elev_range = np.where(solid, np.nan_to_num(col["p95"] - col["p5"]), 0)
    relief = np.where(elev_max >= PEAK_M, PEAKS, np.where(elev_range >= MOUNTAIN_RANGE_M, MOUNTAINS, np.where(elev_range >= HILLS_RANGE_M, HILLS, FLAT)))
    elev_range = elev_range.round().astype(int)

    # --- biome ----------------------------------------------------------------------------------------------
    shapes = load_interim("ibge_biomas")["biomes"]
    biome_geoms = map_geoms([shapes[b["key"]] for b in BIOMES[1:]])
    cells = np.flatnonzero(is_land)
    i, j, a = overlaps(biome_geoms, hexes[cells])
    share = np.zeros((len(cells), len(biome_geoms)))
    share[j, i] = a
    biome = np.zeros(size, int)
    biome[cells] = share.argmax(1) + 1
    for c in cells[share.sum(1) == 0]:
        biome[c] = shapely.distance(biome_geoms, hexes[c]).argmin() + 1

    # --- cover, shares and natural vegetation lost ----------------------------------------------------------
    denom = np.maximum(dry, 1)
    shares = {k: np.where(is_land, km(v) / denom, 0) for k, v in PCT.items()}
    has_cover = is_land & (dry > 0)
    natural_id = {"forest": np.where(np.isin(biome, (AMAZONIA, MATA)), 1, 2),
                  "open": np.select([biome == CERRADO, biome == CAATINGA], [11, 4], 5)}
    cover_id = {**natural_id, "mosaic": 3, "pasture": 6, "crop": 7, "wetland": 8, "bare": 10, "plantation": 12}
    groups = [g for g in PCT if g != "developed"]
    top = np.stack([shares[g] for g in groups]).argmax(0)
    ids = np.stack([np.broadcast_to(cover_id[g], size) for g in groups])
    cover = np.where(has_cover, np.where(shares["developed"] >= URBAN_SHARE, URBAN, ids[top, np.arange(size)]), 0)
    pct = {k: (100 * v).round().astype(int) for k, v in shares.items()}
    lost = np.where(is_land, (km(NATURAL, "y2000") - km(NATURAL)) / denom, 0)
    pct["loss"] = (100 * lost).clip(0, 100).round().astype(int)

    # --- rivers and features --------------------------------------------------------------------------------
    rivers = build_rivers(ne["rivers"], load_interim("dnit_waterways")["lines"], owner, water)
    on_river = river_cells(rivers, MAJOR_RANK)
    s, B = shares, biome
    flat = is_land & (relief == FLAT)
    flags = {
        1: np.isin(B, (AMAZONIA, MATA)) & (s["forest"] >= 0.5),
        2: (B == MATA) & (s["forest"] >= 0.1) & (s["forest"] < 0.5),
        4: (B == CERRADO) & (s["open"] >= 0.4),
        8: (B == CAATINGA) & (s["open"] >= 0.4),
        16: (B == PAMPA) & (s["open"] >= 0.4),
        32: (B == PANTANAL) & (elev <= 150),
        64: s["wetland"] >= 0.2,
        128: s["bare"] >= 0.1,
        256: flat & (elev >= 800),
        512: flat & on_river & (s["wetland"] + s["open"] + s["forest"] >= 0.4),
    }
    features = sum(np.where(is_land & v, bit, 0) for bit, v in flags.items())

    # --- weights --------------------------------------------------------------------------------------------
    pieces = shapely.intersection(hexes[h], munis[m])
    people = people_per_piece(pieces, load_interim("ibge_popgrid"))
    w_cell, w_muni, w_area, w_people = build_weights(h, m, km2, people, is_land, len(codes))

    # --- report --------------------------------------------------------------------------------------------
    print(f"    {is_land.sum():,} land hexes, {is_foreign.sum():,} foreign, water {Counter(water[~solid].tolist())}")
    print(f"    relief {np.bincount(relief[is_land]).tolist()}, biomes {np.bincount(biome[is_land]).tolist()}, cover {np.bincount(cover[is_land]).tolist()}")
    print("    features", {FEATURE_TABLE[k]["key"]: int(((features & b) > 0).sum()) for k, b in enumerate(flags)})
    print(f"    loss >= 25 points in {(pct['loss'] >= 25).sum():,} hexes; {len(rivers)} river lines; "
          f"states with hexes {len(set(owner[is_land].tolist()))}")

    wc = load_interim("worldclim")["cells"]
    climate = {k: [None if v is None or not land else step(v) for v, land in zip(wc[k], is_land.tolist())]
               for k, step in (("temp", float), ("rain", lambda v: 10 * round(v / 10)))}  # an estimate: the last digit of the rain says nothing
    print(f"    climate missing on {sum(v is None for v in climate['temp']) - int((~is_land).sum())} land hexes")

    as_ints = lambda a: np.asarray(a).astype(int).tolist()
    counties = [{"geoid": c, "name": names[c]["name"]} for c in codes]
    pct = {k: as_ints(v) for k, v in pct.items()}
    write_web("world.json", {
        "version": 3,
        "gridId": brgrid.GRID_ID,
        "grid": GRID.to_dict(),
        "width": brgrid.WIDTH, "height": brgrid.HEIGHT, "margin": brgrid.MARGIN,
        "projection": {"proj4": brgrid.PROJ4, "min_x": brgrid.MIN_X, "max_y": brgrid.MAX_Y, "margin": brgrid.MARGIN},
        "owner": as_ints(owner), "county": as_ints(county),
        "elev": as_ints(elev), "elev_max": as_ints(elev_max), "elev_range": as_ints(elev_range),
        "water": as_ints(water), "relief": as_ints(relief), "biome": as_ints(biome), "cover": as_ints(cover),
        "features": as_ints(features), "pct": pct, "climate": climate,
        "tables": {"water": WATER_TABLE, "relief": RELIEF_TABLE, "cover": COVER_TABLE, "biome": BIOMES, "features": FEATURE_TABLE},
        "states": [dict(zip(("fips", "abbr", "name", "region"), s)) for s in STATES],
        "counties": counties,
        "rivers": rivers,
    })

    land_cells = sorted(set(w_cell.tolist()))
    start = np.searchsorted(w_cell, land_cells + [size]).tolist()
    write_web("weights.json", {
        "version": 1, "gridId": brgrid.GRID_ID, "cells": land_cells, "start": start,
        "muni": as_ints(w_muni), "area": as_ints(w_area), "people": as_ints(w_people),
    })
    save_interim("_world", {
        "gridId": brgrid.GRID_ID,
        "owner": as_ints(owner), "county": as_ints(county), "water": as_ints(water), "cover": as_ints(cover),
        "biome": as_ints(biome), "pct": pct,
        "states": [s[0] for s in STATES], "counties": codes,
        "pairs": {"cell": as_ints(w_cell), "muni": as_ints(w_muni),
                  "area": (w_area / UNIT).round(9).tolist(), "people": (w_people / UNIT).round(9).tolist()},
    })
