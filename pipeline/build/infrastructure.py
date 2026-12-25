"""Tile improvements: federal highways, state roads, railways, waterways and power lines rasterised onto hex links, plus ports and
airports.

Lines are never shipped as polylines. Each line is sampled every SAMPLE_KM, each sample is mapped to its hex, repeats
are dropped, a cell whose neighbours on the line already touch is dropped (the line only clipped its corner), and
every step between two cells becomes a link between neighbouring cells. Parallel lines therefore collapse into one
link. Transmission lines are straight links between their two substations.
"""

from __future__ import annotations

import json
import math
from collections import Counter, defaultdict
from pathlib import Path

from ..core import brgrid
from ..core.hexgrid import HexGrid
from ..core.store import load_interim, load_interim_payload, write_web
from .resources import Places, fmt

REQUIRES = ["_world", "ibge_malhas", "ibge_sedes", "dnit_roads", "ibge_roads", "dnit_rail", "dnit_waterways", "ons_grid",
            "dnit_ports", "comex", "anac_airports", "cities.json"]
PRODUCES = ["infrastructure.json"]

SAMPLE_KM = 4.0
MIN_BOARDINGS = 10_000
ROAD_CLASSES = [{"id": "br", "name": "Rodovia federal", "name_en": "Federal highway"}]
STATE_ROAD_CLASSES = [{"id": "paved", "name": "Rodovia estadual pavimentada", "name_en": "Paved state road"}, {"id": "unpaved", "name": "Rodovia estadual sem pavimento", "name_en": "Unpaved state road"}]
RAIL_TIERS = [{"id": "main", "name": "Ferrovia", "name_en": "Railway"}]
HUBS = {"L": "Grande", "M": "Médio", "S": "Pequeno", "N": "Local"}
HUBS_EN = {"L": "Large hub", "M": "Medium hub", "S": "Small hub", "N": "Local"}
# Hub classes by share of national boardings (the FAA cuts).
HUB_SHARE = (("L", 0.01), ("M", 0.0025), ("S", 0.0005))
INLAND_PORTS = {"BRMAO", "BRSTM", "BRPVH", "BRPOA", "BRPET", "BRQDB"}

# Maritime customs units (Comex "URF" code) -> the port that handles what they clear. A unit covers every terminal
# in its district, so a port's tonnage includes the private terminals around it. The second element is the name of a
# terminal in ANTAQ's layer when the unit's cargo does not go through a public port there.
URF_PORTS = {
    "0317903": ("BRIQI", None),   # IRF São Luís: Itaqui and Ponta da Madeira
    "0717800": ("BRIGI", None),   # Porto de Itaguaí
    "0817800": ("BRSSZ", None),   # Porto de Santos
    "0727600": ("BRVIX", None),   # Porto de Vitória, with Tubarão
    "0710251": (None, "Açu"),     # IRF Campos dos Goytacazes: Porto do Açu
    "0917800": ("BRPNG", None),   # Porto de Paranaguá
    "0217800": ("BRVDC", None),   # ALF Belém: mostly Vila do Conde (Barcarena)
    "1017700": ("BRRIG", None),   # Porto de Rio Grande
    "0927700": ("BRSFS", None),   # São Francisco do Sul, with Itapoá
    "0210200": ("BRSTM", None),   # Santarém
    "0517800": ("BRARB", None),   # ALF Salvador: Aratu and Salvador
    "0227600": ("BRMAO", None),   # Manaus
    "0717600": ("BRRIO", None),   # Rio de Janeiro
    "0812051": ("BRSSO", None),   # São Sebastião
    "0927800": ("BRITJ", None),   # Itajaí, with Navegantes
    "0317900": (None, "Pecém"),   # ALF Fortaleza: mostly Pecém
    "0927502": ("BRIBB", None),   # Imbituba
    "0420154": ("BRNAT", None),   # Natal
    "0240152": ("BRMCP", None),   # Santana (Macapá)
    "0440151": ("BRMCZ", None),   # Maceió
    "0417902": ("BRSUA", None),   # Suape
    "0417900": ("BRREC", None),   # Recife
    "0510353": ("BRIOS", None),   # Ilhéus
    "1017800": ("BRPOA", None),   # Porto Alegre
    "0430151": ("BRCDO", None),   # Cabedelo
    # 0710200 Niterói is left out: its district mixes several oil terminals along the coast of Rio de Janeiro.
}

RULES = {
    "roads": "Rodovias federais (BR) do SNV 202610A, eixo principal, sem trechos planejados. As estaduais têm camada própria.",
    "roads_en": "Federal (BR) highways of the SNV 202610A, main axis, planned stretches dropped. State roads have a layer of their own.",
    "state_roads": "Rodovias que o IBGE marca como estaduais ou distritais (BC250, versão 2025). Tracejado: sem pavimento. Entre dois hexágonos já ligados por uma BR, só a BR aparece. "
                   "Estradas de responsável desconhecido, quase todas de terra e sem número, ficam fora.",
    "state_roads_en": "Roads that IBGE marks as belonging to a state or the Federal District (BC250, version 2025). Dashed: unpaved. Between two hexes already linked by a BR highway, only the BR shows. "
                      "Roads with no known authority, nearly all dirt and unnumbered, are left out.",
    "rail": "Ferrovias da base do DNIT, sem trechos marcados como interrompidos.",
    "rail_en": "Railways in DNIT's base, without stretches marked as interrupted.",
    "waterways": "Vias interiores classificadas como navegáveis (ANTAQ).",
    "waterways_en": "Inland ways classed as navigable (ANTAQ).",
    "power_lines": "Linhas ativas do ONS, desenhadas em linha reta entre as subestações; o traçado real não é publicado.",
    "power_lines_en": "Active ONS lines, drawn straight between substations; the real route is not published.",
    "ports": "Portos organizados em operação e os terminais de Açu e Pecém. Tonelagem: comércio exterior por via marítima "
             "de 2025 (Comex Stat) pela unidade da Receita que o despacha; não inclui cabotagem, e inclui os terminais "
             "privados do entorno.",
    "ports_en": "Public ports in operation plus the Açu and Pecém terminals. Tonnage: 2025 seaborne foreign trade (Comex "
                "Stat) by the customs unit that clears it; no coastal shipping, and nearby private terminals are included.",
    "airports": "Aeródromos públicos com ao menos 10 mil passageiros embarcados em 2025 (ANAC).",
    "airports_en": "Public aerodromes with at least 10,000 passengers boarded in 2025 (ANAC).",
}


# ------------------------------------------------------------------ hex helpers


def _axial(grid: HexGrid, cell: int) -> tuple[int, int]:
    col, row = grid.col_row(cell)
    return col - (row - (row & 1)) // 2, row


def _from_axial(grid: HexGrid, q: int, r: int) -> int:
    col = q + (r - (r & 1)) // 2
    if 0 <= col < grid.cols and 0 <= r < grid.rows:
        return grid.index(col, r)
    return -1


def hex_distance(grid: HexGrid, a: int, b: int) -> int:
    (q1, r1), (q2, r2) = _axial(grid, a), _axial(grid, b)
    return (abs(q1 - q2) + abs(r1 - r2) + abs((q1 + r1) - (q2 + r2))) // 2


def hex_walk(grid: HexGrid, a: int, b: int) -> list[int]:
    """Cells on the hex line from a to b, both included (cube lerp with a tiny nudge to break ties)."""
    n = hex_distance(grid, a, b)
    if n <= 1:
        return [a, b] if a != b else [a]
    (q1, r1), (q2, r2) = _axial(grid, a), _axial(grid, b)
    out = []
    for i in range(n + 1):
        t = i / n
        x = q1 + (q2 - q1) * t + 1e-6
        z = r1 + (r2 - r1) * t + 1e-6
        y = -x - z
        rx, ry, rz = round(x), round(y), round(z)
        dx, dy, dz = abs(rx - x), abs(ry - y), abs(rz - z)
        if dx > dy and dx > dz:
            rx = -ry - rz
        elif dy <= dz:
            rz = -rx - ry
        c = _from_axial(grid, rx, rz)
        if c >= 0 and (not out or out[-1] != c):
            out.append(c)
    return out


def sample_cells(grid: HexGrid, pts: list[tuple[float, float]], keep=None) -> list[list[int]]:
    """Runs of distinct consecutive cells along a projected line, sampled every SAMPLE_KM. `keep(x, y)` False
    breaks the run (the sample is dropped)."""
    runs, run = [], []

    def add(x, y):
        nonlocal run
        if keep is not None and not keep(x, y):
            if len(run) > 1:
                runs.append(run)
            run = []
            return
        c = grid.cell_at(x, y)
        if c < 0:
            return
        if not run or run[-1] != c:
            run.append(c)

    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        steps = max(1, math.ceil(math.hypot(x1 - x0, y1 - y0) / SAMPLE_KM))
        for i in range(steps):
            t = i / steps
            add(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)
    if pts:
        add(*pts[-1])
    if len(run) > 1:
        runs.append(run)
    return runs


def straighten(grid: HexGrid, run: list[int]) -> list[int]:
    """Drop detour cells: where the cells before and after a cell are neighbours themselves, the line only clipped
    that cell's corner. Without this, a road running along a row boundary zigzags between two rows."""
    out = []
    for c in run:
        while len(out) >= 2 and c in grid.neighbours(out[-2]):
            out.pop()
        if not out or out[-1] != c:
            out.append(c)
    return out


def links_of(grid: HexGrid, run: list[int]) -> list[tuple[int, int]]:
    out = []
    run = straighten(grid, [c for path in ([run[0]], *(hex_walk(grid, a, b)[1:] for a, b in zip(run, run[1:])))
                            for c in path])
    for a, b in zip(run, run[1:]):
        path = hex_walk(grid, a, b)
        for u, v in zip(path, path[1:]):
            if u != v:
                out.append((u, v) if u < v else (v, u))
    return out


# ------------------------------------------------------------------ lines


def links_from(grid, lines) -> dict:
    """{(a, b): [value, ...]} for lon/lat lines given as (value, [[lon, lat], ...])."""
    out = defaultdict(list)
    for value, line in lines:
        x, y = brgrid.to_map([p[0] for p in line], [p[1] for p in line])
        for run in sample_cells(grid, list(zip(x.tolist(), y.tolist()))):
            for link in links_of(grid, run):
                out[link].append(value)
    return out


def on_land(links: dict, owner) -> list:
    return sorted((k, v) for k, v in links.items() if owner[k[0]] >= 0 or owner[k[1]] >= 0)


def power_links(grid, lines, owner) -> list:
    out = {}
    for a, b, kv in lines:
        x, y = brgrid.to_map([a[0], b[0]], [a[1], b[1]])
        ca, cb = grid.cell_at(float(x[0]), float(y[0])), grid.cell_at(float(x[1]), float(y[1]))
        if ca < 0 or cb < 0:
            continue
        path = hex_walk(grid, ca, cb)
        for u, v in zip(path, path[1:]):
            key = (u, v) if u < v else (v, u)
            if u != v and (owner[u] >= 0 or owner[v] >= 0):
                out[key] = max(kv, out.get(key, 0))
    return [[a, b, kv] for (a, b), kv in sorted(out.items())]


# ------------------------------------------------------------------ sites


def _units(comex: dict, codes: list[str]) -> dict:
    """Which customs unit a port's tonnage belongs to: it is not the movement of a single terminal."""
    if not codes:
        return {"customs_unit": None, "detail": "Sem tonelagem atribuída.", "detail_en": "No tonnage assigned."}
    unit = "; ".join(f"{comex['units'][c]} ({c})" for c in codes)
    return {"customs_unit": unit,
            "detail": f"Tonelagem da unidade da Receita {unit}: todo o comércio exterior por mar que ela despacha.",
            "detail_en": f"Tonnage of customs unit {unit}: all the seaborne foreign trade it clears."}


def build_ports(places: Places) -> list[dict]:
    listed = load_interim("dnit_ports")["ports"]
    comex = load_interim("comex")
    ports = {p["code"]: p for p in listed if p["type"] == "Porto Organizado" and p["status"] == "Operando"}
    tons = {k: {"export": 0, "import": 0} for k in ports}
    units: dict = {}
    for urf, (code, terminal) in URF_PORTS.items():
        if terminal:
            found = sorted((p for p in listed if terminal.lower() in p["name"].lower() and p["status"] == "Em Operação"
                            and p["type"] == "Terminal de uso privado"), key=lambda p: (len(p["name"]), p["name"]))
            if not found:
                print(f"    ! no terminal named {terminal!r}")
                continue
            code = found[0]["code"]
            ports[code] = dict(found[0], name=f"Porto do {terminal}")
            tons[code] = {"export": 0, "import": 0}
        if code not in ports:
            print(f"    ! customs unit {urf}: port {code} is not listed")
            continue
        units.setdefault(code, []).append(urf)
        for flow in ("export", "import"):
            tons[code][flow] += comex[flow].get(urf, 0)
    out = []
    for code, p in sorted(ports.items()):
        pos = places.site(p["lon"], p["lat"], rings=3)
        if not pos:
            continue
        total = sum(tons[code].values())
        out.append({"id": code, "name": p["name"].strip(), "type": "inland" if code in INLAND_PORTS else "coastal",
                    "rank": None, "tons": total or None, "domestic": None, "foreign": total or None,
                    "imports": tons[code]["import"] if total else None, "exports": tons[code]["export"] if total else None,
                    "year": comex["year"], **_units(comex, units.get(code, [])), **pos})
    out.sort(key=lambda p: (-(p["tons"] or 0), p["name"]))
    for k, p in enumerate((p for p in out if p["tons"]), 1):
        p["rank"] = k
    return out


def build_airports(places: Places) -> list[dict]:
    data = load_interim("anac_airports")
    out = []
    for a in data["airports"]:
        n = a["boarded"]
        if not n or n < MIN_BOARDINGS or a["lat"] is None:
            continue
        pos = places.site(a["lon"], a["lat"])
        if not pos:
            continue
        hub = next((h for h, share in HUB_SHARE if n >= share * data["total"]), "N")
        out.append({"id": a["icao"], "name": a["name"], "city": a["city"], "hub": hub, "enplanements": n,
                    "enplanements_prev": None, "cargo_lbs": None, "year": data["year"], **pos})
    out.sort(key=lambda a: (-a["enplanements"], a["id"]))
    return out


# ------------------------------------------------------------------ build


def build() -> None:
    places = Places()
    grid, owner = places.grid, places.owner

    roads = []
    for (a, b), names in on_land(links_from(grid, load_interim("dnit_roads")["lines"]), owner):
        best = min(Counter(names).items(), key=lambda kv: (-kv[1], int(kv[0]) if kv[0].isdigit() else 999))[0]
        roads.append([a, b, 0, f"BR-{best}"])
    federal = {(a, b) for a, b, *_ in roads}
    state_roads = [[a, b, min(kinds)] for (a, b), kinds in on_land(links_from(grid, load_interim("ibge_roads")["lines"]), owner) if (a, b) not in federal]
    rail = [[a, b, 0] for (a, b), _ in on_land(links_from(grid, ((0, ln) for ln in load_interim("dnit_rail")["lines"])), owner)]
    water = [[a, b] for (a, b), _ in sorted(links_from(grid, ((0, ln) for ln in load_interim("dnit_waterways")["lines"])).items())]
    power = power_links(grid, load_interim("ons_grid")["lines"], owner)
    ports, airports = build_ports(places), build_airports(places)

    ids = ["dnit_roads", "ibge_roads", "dnit_rail", "dnit_waterways", "ons_grid", "dnit_ports", "comex", "anac_airports"]
    vintage = {k: load_interim_payload(s).get("vintage") for k, s in
               (("roads", "dnit_roads"), ("state_roads", "ibge_roads"), ("rail", "dnit_rail"), ("waterways", "dnit_waterways"),
                ("power_lines", "ons_grid"), ("ports", "comex"), ("airports", "anac_airports"))}
    write_web("infrastructure.json", {
        "version": 1, "vintage": vintage, "sources": ids, "rules": RULES, "road_classes": ROAD_CLASSES,
        "rail_tiers": RAIL_TIERS, "hubs": HUBS, "hubs_en": HUBS_EN, "roads": roads,
        "state_road_classes": STATE_ROAD_CLASSES, "state_roads": state_roads, "rail": rail,
        "waterways": water, "power_lines": power, "ports": ports, "airports": airports,
    })
    print(f"    links: {len(roads)} road, {len(state_roads)} state road, {len(rail)} rail, {len(water)} waterway, {len(power)} power; "
          f"{len(ports)} ports, {len(airports)} airports")


# ------------------------------------------------------------------ check


def _neighbours(grid_doc):
    return HexGrid(grid_doc["radius"], grid_doc["cols"], grid_doc["rows"])


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "infrastructure.json"
    if not path.exists():
        return [("NOTE", "infrastructure.json not built (optional; run: build infrastructure --deps)")]
    out = []
    doc = json.loads(path.read_text())
    for k in ("version", "vintage", "sources", "road_classes", "roads", "state_road_classes", "state_roads", "rail", "ports", "airports"):
        if k not in doc:
            out.append(("FAIL", f"infrastructure.json lacks '{k}'"))
    if any(lv == "FAIL" for lv, _ in out):
        return out
    if doc["version"] != 1:
        out.append(("FAIL", f"infrastructure.json version {doc['version']!r} (expected 1)"))
    wpath = Path(web_dir) / "world.json"
    world = json.loads(wpath.read_text()) if wpath.exists() else None
    if not world or "grid" not in world:
        return out + [("NOTE", "infrastructure.json: world.json unavailable, cell checks skipped")]
    grid = _neighbours(world["grid"])
    owner = world.get("owner") or []
    n = grid.size
    county_ids = {c["geoid"] for c in world.get("counties", [])}
    cpath = Path(web_dir) / "cities.json"
    city_ids = {c["id"] for c in json.loads(cpath.read_text())} if cpath.exists() else None
    spath = Path(web_dir) / "sources.json"
    if spath.exists():
        src = json.loads(spath.read_text())
        ids = {s["id"] for s in (src.get("sources", src) if isinstance(src, dict) else src) if isinstance(s, dict)}
        miss = [s for s in doc["sources"] if s not in ids]
        if ids and miss:
            out.append(("WARN", f"infrastructure.json cites sources missing from sources.json: {miss}"))

    def bad_link(link, ncls):
        if not isinstance(link, list) or len(link) < 3:
            return "shape"
        a, b, c = link[:3]
        if not all(isinstance(v, int) for v in (a, b, c)):
            return "types"
        if not (0 <= a < b < n):
            return "order/range"
        if b not in grid.neighbours(a):
            return "not neighbours"
        if len(owner) == n and owner[a] < 0 and owner[b] < 0:
            return "no land end"
        if not 0 <= c < ncls:
            return "class"
        return None

    for key, ncls in (("roads", len(doc["road_classes"])), ("state_roads", len(doc["state_road_classes"])), ("rail", len(doc.get("rail_tiers") or [0, 1])), ("power_lines", 1000)):
        links = doc[key]
        bad = [(l, why) for l in links if (why := bad_link(l, ncls))]
        pairs = [tuple(l[:2]) for l in links if isinstance(l, list)]
        dup = len(pairs) - len(set(pairs))
        if bad or dup:
            out.append(("FAIL", f"infrastructure.json {key}: {len(bad)} bad links (e.g. {bad[:2]}), {dup} duplicates"))
        else:
            cells = {c for l in links for c in l[:2]}
            out.append(("PASS", f"infrastructure.json {key}: {len(links)} neighbour links on {len(cells)} hexes"))
    if any(not (r[3] is None or isinstance(r[3], str)) for r in doc["roads"] if len(r) > 3):
        out.append(("FAIL", "infrastructure.json roads: route name must be a string or null"))

    def check_sites(key, num_keys):
        probs = []
        for s in doc[key]:
            c = s.get("cell")
            if not isinstance(c, int) or not 0 <= c < n or (len(owner) == n and owner[c] < 0):
                probs.append(f"{s.get('id')}: cell {c!r} is not land")
                continue
            if any(s.get(k) is not None and not isinstance(s.get(k), (int, float)) for k in num_keys):
                probs.append(f"{s.get('id')}: non-numeric value")
            cx, cy = grid.center(*grid.col_row(c))
            if not all(isinstance(s.get(k), (int, float)) for k in ("x", "y")) or \
                    math.dist((cx, cy), (s["x"], s["y"])) > 8 * world["grid"]["radius"]:
                probs.append(f"{s.get('id')}: x/y far from its cell")
            if s.get("county") is not None and county_ids and s["county"] not in county_ids:
                probs.append(f"{s.get('id')}: unknown county {s['county']}")
            if s.get("cbsa") is not None and city_ids is not None and s["cbsa"] not in city_ids:
                probs.append(f"{s.get('id')}: unknown cbsa {s['cbsa']}")
        ids = [s.get("id") for s in doc[key]]
        if len(ids) != len(set(ids)):
            probs.append("duplicate ids")
        return probs

    for key, nums in (("ports", ("tons", "domestic", "foreign", "imports", "exports", "rank")),
                      ("airports", ("enplanements", "enplanements_prev", "cargo_lbs"))):
        probs = check_sites(key, nums)
        if probs:
            out.append(("FAIL", f"infrastructure.json {key}: {len(probs)} problems, e.g. {probs[:3]}"))
        else:
            metro = sum(1 for s in doc[key] if s.get("cbsa"))
            out.append(("PASS", f"infrastructure.json {key}: {len(doc[key])} sites, {metro} in a mapped metro"))
    hubs = Counter(a.get("hub") for a in doc["airports"])
    out.append(("NOTE", "infrastructure.json airports by hub: " + ", ".join(f"{k or 'cargo-only'} {v}" for k, v in
                                                                         sorted(hubs.items(), key=lambda kv: str(kv[0])))))
    size = path.stat().st_size
    if size > 300_000:
        out.append(("WARN", f"infrastructure.json is {size / 1e3:.0f} kB (eager files should stay under ~300 kB)"))
    return out
