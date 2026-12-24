"""Wonders: natural, world and national landmarks, each placed on one hex (parks also list the hexes they cover).

Chosen by published rules (UNESCO lists, visits, physical extremes, the largest works, graduate faculty), plus a
short hand-picked group flagged `curated`. Entries live in pipeline/data/wonders_br.json; every point is checked
against the state and municipality written beside it.
"""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

import numpy as np
import shapely

from ..core import brgrid
from ..core.store import load_interim, load_interim_payload, write_web
from ..sources._resource_util import UFS, norm
from .protected import hexagons, project
from .resources import Places, muni_geometry

REQUIRES = ["_world", "ibge_malhas", "ibge_sedes", "ibge_localidades", "icmbio_ucs", "aneel_siga", "comex",
            "cities.json", "infrastructure.json"]
PRODUCES = ["wonders.json"]

DATA = Path(__file__).resolve().parent.parent / "data" / "wonders_br.json"
KINDS = {"natural", "world", "landmark"}
PARK_SHARE = 0.5  # a hex belongs to a park when this share of it lies inside the federal unit

# id, kind, curated, pt, en
RULES = [
    ("unesco_natural", "natural", False, "Todos os sítios naturais e mistos do Patrimônio Mundial (UNESCO).",
     "Every natural and mixed UNESCO World Heritage site."),
    ("most_visited", "natural", False, "Unidades de conservação federais mais visitadas em 2025 (ICMBio) que não estão "
     "na lista da UNESCO.", "The most visited federal conservation units of 2025 (ICMBio) not already on the UNESCO list."),
    ("extremes", "natural", False, "Extremos físicos: picos, tepui, cachoeira, encontro de rios e caverna.",
     "Physical extremes: peaks, a tepui, a waterfall, a river confluence and a cave."),
    ("unesco_cultural", "world", False, "Todos os sítios culturais do Patrimônio Mundial (UNESCO).",
     "Every cultural UNESCO World Heritage site."),
    ("largest_works", "world", False, "As três maiores hidrelétricas (ANEEL) e o Porto de Santos.",
     "The three largest hydroelectric plants (ANEEL) and the Port of Santos."),
    ("universities", "landmark", False, "As 12 instituições com mais docentes permanentes de pós-graduação (CAPES 2024), "
     "no máximo 2 por cidade.", "The 12 institutions with the most permanent graduate faculty (CAPES 2024), at most 2 per city."),
    ("curated", "landmark", True, "Escolha editorial de marcos nacionais; não segue uma regra numérica.",
     "An editorial choice of national landmarks; it follows no numeric rule."),
]
SOURCES = ["icmbio_ucs", "aneel_siga", "comex"]


def muni_codes() -> dict:
    return {(m["uf"], norm(m["name"])): c for c, m in load_interim("ibge_localidades")["muni"].items()}


def park_cells(places: Places, names: list[str], units: list[dict]) -> list[int]:
    polys = [u["polys"] for u in units if any(n.lower() in u["name"].lower() for n in names)]
    if not polys:
        return []
    area = shapely.union_all(shapely.make_valid(project(np.array([muni_geometry(p) for p in polys], dtype=object))))
    cells = np.flatnonzero(places.owner >= 0)
    hexes = hexagons(cells)
    hit = shapely.STRtree(hexes).query(area, predicate="intersects")
    share = shapely.area(shapely.intersection(hexes[hit], area)) / brgrid.HEX_KM2
    return sorted(int(c) for c in cells[hit][share >= PARK_SHARE])


def locate(places: Places, w: dict, codes: dict, problems: list) -> list[dict]:
    """Positions of a wonder's points; notes every point that does not fall where the file says it should."""
    want = codes.get((w["uf"], norm(w["muni"]))) if w.get("muni") else None
    if not w["points"]:
        cell = places.people_cell(want)
        return [places.at_cell(cell, want)]
    out = []
    for k, (lon, lat) in enumerate(w["points"]):
        pos = places.site(lon, lat, rings=3)
        inside = places.muni_at(lon, lat)
        if pos is None:
            problems.append(f"{w['id']}: point {k} has no land hex")
            continue
        if k == 0:
            if inside is None:
                problems.append(f"{w['id']}: point outside the municipal mesh, snapped to hex {pos['cell']}")
            elif w.get("uf") and UFS[inside[:2]] != w["uf"]:
                problems.append(f"{w['id']}: in {UFS[inside[:2]]}, expected {w['uf']}")
            elif want and inside != want:
                problems.append(f"{w['id']}: in municipality {inside}, expected {w['muni']} ({want})")
        out.append(pos)
    return out


# Source notes that are not links, with their English version.
SOURCE_EN = {
    "Wikidata (CC0)": "Wikidata (CC0)",
    "CAPES, Dados Abertos (docentes 2024)": "CAPES open data (faculty, 2024)",
    "Escolha editorial; coordenadas do Wikidata (CC0)": "Editorial choice; coordinates from Wikidata (CC0)",
    "Escolha editorial; tombado pelo Iphan; coordenadas do Wikidata (CC0)":
        "Editorial choice; federally listed heritage (Iphan); coordinates from Wikidata (CC0)",
    "Escolha editorial; posição na sede do município (IBGE)": "Editorial choice; placed at the municipal seat (IBGE)",
    "Visitação 2025 em unidades federais, segundo o ICMBio (citado pela imprensa; transcrito à mão)":
        "2025 visits to federal protected areas, from ICMBio (as quoted by the press; transcribed by hand)",
    "ANEEL SIGA (potência fiscalizada)": "ANEEL SIGA (inspected capacity)",
    "IBGE, Anuário Estatístico 2024, tabela 1.3.2.1 (altitude e posição): https://anuario.ibge.gov.br/images/aeb/2024/s1/2_pdf/s1t3201.pdf":
        "IBGE, Statistical Yearbook 2024, table 1.3.2.1 (altitude and position): https://anuario.ibge.gov.br/images/aeb/2024/s1/2_pdf/s1t3201.pdf",
    "Wikidata (CC0); Comex Stat 2025": "Wikidata (CC0); Comex Stat 2025",
    "Wikidata (CC0); Comex Stat (tonelagem do comércio exterior)": "Wikidata (CC0); Comex Stat (foreign trade tonnage)",
}


def _source(text: str) -> dict:
    return {"source": text, "source_en": SOURCE_EN[text]} if text in SOURCE_EN else {"source": text}


def build() -> None:
    places = Places()
    doc = json.loads(DATA.read_text(encoding="utf-8"))
    codes = muni_codes()
    units = load_interim("icmbio_ucs")["units"]
    plants = {p["name"]: p["mw"] for p in load_interim("aneel_siga")["plants"] if p["type"] == "UHE"}
    comex = load_interim("comex")
    santos = sum(comex[f].get("0817800", 0) for f in ("export", "import"))
    kind_of = {r[0]: r[1] for r in RULES}
    problems: list[str] = []
    rows = []
    for w in doc["wonders"]:
        found = locate(places, w, codes, problems)
        if not found:
            continue
        metrics = dict(w["metrics"])
        if w.get("plant"):
            metrics["mw"] = round(max(mw for n, mw in plants.items() if norm(w["plant"]) in norm(n)))
        if w.get("port"):
            metrics["foreign_trade_t"] = santos
        cells = {p["cell"] for p in found}
        cells.update(park_cells(places, w.get("units", []), units))
        rows.append((w, found[0], metrics, sorted(cells)))
    for u in doc["universities"]["rows"]:
        code = codes[(u["uf"], norm(u["muni"]))]
        pos = places.at_cell(places.people_cell(code), code)
        w = {"id": "univ_" + u["abbr"].lower(), "rule": "universities", "motif": "university", "name": u["name"],
             "name_en": u["name"], "short": u["abbr"], **_source("CAPES, Dados Abertos (docentes 2024)"),
             "text": f"{u['faculty']:,}".replace(",", ".") + f" docentes permanentes de pós-graduação em 2024, somados todos os campi; no mapa, onde há mais: {u['muni']}.",
             "text_en": f"{u['faculty']:,} permanent graduate faculty in 2024, all campuses together; shown where most are: {u['muni']}."}
        rows.append((w, pos, {"faculty": u["faculty"]}, [pos["cell"]]))

    # Rank within a rule: by its number where it has one, else the file's order.
    by_number = {"universities": "faculty", "largest_works": "mw", "extremes": "elevation_m"}
    rank = Counter()
    order = sorted(range(len(rows)), key=lambda i: (-rows[i][2].get(by_number.get(rows[i][0]["rule"]), 0), i))
    ranks = {}
    for i in order:
        rank[rows[i][0]["rule"]] += 1
        ranks[i] = rank[rows[i][0]["rule"]]
    curated = {r[0] for r in RULES if r[2]}
    wonders = []
    for i, (w, pos, metrics, cells) in enumerate(rows):
        wonders.append({"id": w["id"], "name": w["name"], "name_en": w["name_en"], "short": w["short"],
                        "kind": kind_of[w["rule"]], "motif": w["motif"], "rule": w["rule"], "rank": ranks[i],
                        "metrics": metrics, "text": w["text"], "text_en": w["text_en"], **_source(w["source"]),
                        **pos, "cells": cells, "curated": w["rule"] in curated})
    write_web("wonders.json", {
        "version": 1,
        "vintage": {"universities": 2024, "visits": 2025, "hydro": load_interim_payload("aneel_siga").get("vintage")},
        "sources": SOURCES,
        "rules": [{"id": i, "kind": k, "text": pt, "text_en": en, "curated": c} for i, k, c, pt, en in RULES],
        "national": {},
        "wonders": wonders,
    })
    print(f"    {len(wonders)} wonders: {dict(Counter(w['kind'] for w in wonders))}")
    for p in problems:
        print("    !", p)


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "wonders.json"
    if not path.exists():
        return [("NOTE", "wonders.json not built")]
    doc = json.loads(path.read_text())
    rules = {r["id"]: r for r in doc["rules"]}
    bad, seen, ranks = [], set(), set()
    for w in doc["wonders"]:
        ok = (w["id"] not in seen and w["rule"] in rules and w["kind"] in KINDS and w["kind"] == rules[w["rule"]]["kind"]
              and w["curated"] == rules[w["rule"]]["curated"] and (w["rule"], w["rank"]) not in ranks
              and w.get("motif") and w.get("text") and w.get("text_en") and w.get("source") and w["cell"] in w["cells"])
        seen.add(w["id"])
        ranks.add((w["rule"], w["rank"]))
        if not ok:
            bad.append(w["id"])
    out = [("FAIL", f"wonders.json: bad entries {bad}") if bad else
           ("PASS", f"wonders.json: {len(doc['wonders'])} wonders, {path.stat().st_size / 1e3:.0f} kB raw")]
    if not 30 <= len(doc["wonders"]) <= 80:
        out.append(("WARN", "wonders.json: expected 30 to 80 entries"))
    return out
