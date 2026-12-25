"""Disasters 1991-2025: the large events as places, and what every municipality recorded.

The Atlas counts records, and one disaster makes many: each town hit files its own, and a drought is filed again when its
decree runs out. So a large event is one municipality's record, never a sum over towns, and droughts are counted in years
with at least one record. A municipality that is not in the Atlas has no record there, which is a 0 for the Atlas and not
proof that nothing happened: the texts say "no record".
"""

from __future__ import annotations

import json
from collections import defaultdict
from pathlib import Path

from ..core.paths import WEB_DATA
from ..core.store import load_interim, write_web
from .resources import Places

REQUIRES = ["_world", "ibge_malhas", "ibge_sedes", "disasters", "cities.json", "world.json"]
PRODUCES = ["disasters.json"]

MIN_DEATHS, MIN_DISPLACED = 10, 10_000  # a record becomes a place on the map at either
GROUPS = [
    {"id": "flood", "name": "Enchente", "name_en": "Flood", "color": "#2f7fb8"},
    {"id": "landslide", "name": "Deslizamento ou erosão", "name_en": "Landslide or erosion", "color": "#8a5a33"},
    {"id": "storm", "name": "Chuva forte, vendaval ou granizo", "name_en": "Heavy rain, wind or hail", "color": "#6a5aa8"},
    {"id": "drought", "name": "Seca", "name_en": "Drought", "color": "#d08a2e"},
    {"id": "fire", "name": "Incêndio florestal", "name_en": "Wildfire", "color": "#c4452f"},
    {"id": "disease", "name": "Doença infecciosa", "name_en": "Infectious disease", "color": "#5c8f3c"},
    {"id": "other", "name": "Outro", "name_en": "Other", "color": "#77736a"},
]
TYPES_EN = {
    "Estiagem e Seca": "Drought", "Enxurradas": "Flash flood", "Inundações": "River flood", "Alagamentos": "Urban flooding",
    "Chuvas Intensas": "Heavy rain", "Vendavais e Ciclones": "Windstorm or cyclone", "Granizo": "Hail", "Tornado": "Tornado",
    "Onda de Frio": "Cold wave", "Onda de Calor e Baixa Umidade": "Heat wave and dry air", "Movimento de Massa": "Landslide",
    "Erosão": "Erosion", "Incêndio Florestal": "Wildfire", "Doenças infecciosas": "Infectious disease", "Outros": "Other",
    "Rompimento/Colapso de barragens": "Dam collapse",
}
NOTE = ("Registros que os municípios enviaram à Defesa Civil de 1991 a 2025 (Atlas Digital de Desastres, MIDR). Cada marca é o "
        "registro de um município. O rompimento da barragem de Brumadinho, em 2019, não está no Atlas.")
NOTE_EN = ("Records that municipalities sent to Civil Defence from 1991 to 2025 (Digital Atlas of Disasters, MIDR). Each mark is one "
           "municipality's record. The Brumadinho dam collapse of 2019 is not in the Atlas.")
DROUGHT_NOTE = ("Anos, de 1991 a 2025, em que o município principal do hexágono registrou seca ou estiagem. Registro depende de o "
                "município pedir reconhecimento: não é uma medida de chuva.")
DROUGHT_NOTE_EN = ("Years, from 1991 to 2025, in which the hex's main municipality filed a drought record. A record depends on the "
                   "municipality asking for recognition: it is not a measure of rain.")


def build() -> None:
    places, data = Places(), load_interim("disasters")
    names = [(c["geoid"], c["name"]) for c in json.loads((WEB_DATA / "world.json").read_text())["counties"]]
    index = {code: i for i, (code, _) in enumerate(names)}
    group_of = data["group_of"]
    kinds = sorted(group_of, key=lambda t: ([g["id"] for g in GROUPS].index(group_of[t]), t))
    n = len(names)
    cols = {k: [0] * n for k in ("records", "deaths", "displaced", "floods", "drought_years")}
    drought, years = defaultdict(set), defaultdict(lambda: [0, 0, 0])
    totals = {g["id"]: [0, 0, 0] for g in GROUPS}
    events, lost = [], 0
    for code, day, kind, deaths, displaced in data["records"]:
        i, group = index.get(code), group_of[kind]
        for row in (years[int(day[:4])], totals[group]):
            for k, v in enumerate((1, deaths, displaced)):
                row[k] += v
        if i is None:
            lost += 1
            continue
        cols["records"][i] += 1
        cols["deaths"][i] += deaths
        cols["displaced"][i] += displaced
        cols["floods"][i] += group == "flood"
        if group == "drought":
            drought[i].add(day[:4])
        if deaths >= MIN_DEATHS or displaced >= MIN_DISPLACED:
            events.append([i, places.people_cell(code), day, kinds.index(kind), deaths, displaced])
    if lost:
        print(f"    ! {lost} records of municipalities outside the list")
    for i, y in drought.items():
        cols["drought_years"][i] = len(y)
    events.sort(key=lambda e: (-e[4], -e[5], e[2]))
    first, last = data["years"]
    write_web("disasters.json", {
        "version": 1, "sources": ["disasters"], "years": [first, last], "min_deaths": MIN_DEATHS, "min_displaced": MIN_DISPLACED,
        "note": NOTE, "note_en": NOTE_EN, "drought_note": DROUGHT_NOTE, "drought_note_en": DROUGHT_NOTE_EN,
        "groups": [{**g, "records": totals[g["id"]][0], "deaths": totals[g["id"]][1], "displaced": totals[g["id"]][2]} for g in GROUPS],
        "types": [{"name": t, "name_en": TYPES_EN[t], "group": group_of[t]} for t in kinds],
        "by_year": [[y, *years[y]] for y in range(first, last + 1)],
        "without_record": sum(not v for v in cols["records"]),
        "events": events, "munis": cols})
    print(f"    {len(events)} large events; {cols['records'].count(0)} municipalities without a record; "
          f"{sum(cols['deaths'])} deaths, {sum(cols['displaced'])} displaced")


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "disasters.json"
    if not path.exists():
        return [("NOTE", "disasters.json not built")]
    d = json.loads(path.read_text())
    world = json.loads((Path(web_dir) / "world.json").read_text())
    n, bad, m = len(world["counties"]), [], d["munis"]
    if any(len(v) != n or min(v) < 0 for v in m.values()):
        bad.append("a municipal column has the wrong length or a negative value")
    for k, key in ((1, "records"), (2, "deaths"), (3, "displaced")):
        if not sum(m[key]) == sum(y[k] for y in d["by_year"]) == sum(g[key] for g in d["groups"]):
            bad.append(f"{key}: municipalities, years and groups do not add up to the same total")
    if max(m["drought_years"]) > d["years"][1] - d["years"][0] + 1:
        bad.append("more drought years than years")
    if any(m[a][i] and not m["records"][i] for a in ("deaths", "displaced", "floods", "drought_years") for i in range(n)):
        bad.append("figures without a record")
    if any(not (0 <= e[0] < n and world["owner"][e[1]] >= 0 and (e[4] >= d["min_deaths"] or e[5] >= d["min_displaced"])) for e in d["events"]):
        bad.append("an event is misplaced or below the cut")
    if bad:
        return [("FAIL", f"disasters.json: {'; '.join(bad)}")]
    return [("PASS", f"disasters.json: {len(d['events'])} large events, {sum(m['deaths']):,} deaths in all")]
