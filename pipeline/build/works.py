"""Federal works that stopped: stalled and unfinished ones as places, works under way as a count per municipality.

Obrasgov's coordinates need care. The education fund (FNDE) files a work it cannot place at a default point in the state
capital, and the highway department (DNIT) files contracts at its regional office. So a work goes on the map only where the
register itself supports it:
  1. a point inside the work's own state, which is not a default point nor a DNIT contract filed in the capital;
  2. else the municipality that the work's name ends with ("Creche ... - Viana - MA"), marked as approximate.
The others are counted for their state only. No sum of money is made: more than half of the stalled works carry a
placeholder of R$ 0.01 instead of a value.
"""

from __future__ import annotations

import json
import re
from collections import Counter, defaultdict
from pathlib import Path

from ..core.paths import WEB_DATA
from ..core.store import load_interim, write_web
from ..sources._resource_util import UFS, MuniNames
from .resources import Places

REQUIRES = ["_world", "ibge_malhas", "ibge_sedes", "ibge_localidades", "works", "cities.json", "world.json", "states.json"]
PRODUCES = ["works.json"]

SITUATIONS = [
    {"id": "stalled", "name": "Paralisada", "name_en": "Stalled", "color": "#c8452d"},
    {"id": "unfinished", "name": "Inacabada", "name_en": "Unfinished", "color": "#d99a2b"},
]
KINDS = [
    {"id": "education", "name": "Escola, creche ou universidade", "name_en": "School, nursery or university"},
    {"id": "health", "name": "Saúde", "name_en": "Health"},
    {"id": "road", "name": "Rodovia", "name_en": "Highway"},
    {"id": "urban", "name": "Pavimentação e obras urbanas", "name_en": "Paving and urban works"},
    {"id": "water", "name": "Água, portos e hidrovias", "name_en": "Water, ports and waterways"},
    {"id": "sport", "name": "Esporte e cultura", "name_en": "Sport and culture"},
    {"id": "public", "name": "Prédio público e segurança", "name_en": "Public building and security"},
    {"id": "other", "name": "Outra obra", "name_en": "Other work"},
]
TYPES = {
    "Educação": "education", "Saúde": "health", "Rodovia": "road", "Infraestrutura Urbana e Mobilidade": "urban", "Desenvolvimento": "urban",
    "Infraestrutura Hídrica, Portos, Hidrovia": "water", "Esporte": "sport", "Cultura": "sport", "Administrativo": "public",
    "Segurança Pública": "public", "Defesa Nacional": "public",
}
FNDE, FNS = "FUNDO NACIONAL DE DESENVOLVIMENTO DA EDUCAÇÃO", "FUNDO NACIONAL DE SAUDE"
DNIT = "DEPARTAMENTO NACIONAL DE INFRAESTRUTURA DE TRANSPORTES"
AGENCIES = {FNDE: "FNDE", FNS: "Fundo Nacional de Saúde", DNIT: "DNIT", "MINISTERIO DA ECONOMIA": "Transferegov",
            "INSTITUTO DO PATRIMONIO HIST. E ART. NACIONAL": "Iphan", "DEPARTAMENTO NAC.DE OBRAS CONTRA AS SECAS": "DNOCS",
            "COMPANHIA DE DESENVOLVIMENTO DOS VALES DO SÃO FRANCISCO E DO PARNAÍBA": "Codevasf"}
DEFAULT_SHARED = 3  # this many works on one spot of a capital make it a default point
TOWN = re.compile(r"[-–]\s*([^-–]+?)\s*(?:[-–/]\s*)([A-Z]{2})\.?$")  # "... - Viana - MA", "... - Muritiba/BA"
CONTRACT = re.compile(r"^(\d\d \d{5}/\d{4}|\d\d\.\d{3}\.\d{4}\.\w+\.\d{4})$")  # DNIT files a contract or budget code as the name
NOTE = ("Obras com dinheiro federal registradas no Obrasgov.br como paralisadas ou inacabadas. O registro é parcial: em abril de 2025 "
        "o Tribunal de Contas da União contava 11.469 obras paralisadas. Pontos sem local confiável não aparecem.")
NOTE_EN = ("Works with federal money registered in Obrasgov.br as stalled or unfinished. The register is partial: in April 2025 the "
           "federal audit court counted 11,469 stalled works. Works without a reliable location are not drawn.")


def agency_name(text: str | None) -> str | None:
    if not text:
        return None
    if text in AGENCIES:
        return AGENCIES[text]
    words = text.title().split()
    return " ".join(w.lower() if k and w.lower() in ("de", "do", "da", "dos", "das", "e", "no", "na") else w for k, w in enumerate(words))


def kind_of(w: dict) -> str:
    fixed = {FNDE: "education", FNS: "health", DNIT: "road"}.get(w["agency"])  # FNDE schools are filed as dredging
    return fixed or TYPES.get(w["type"], "other")


class Placer:
    """Where a work stands: (municipality code, lon/lat or None, exact) or None when the register does not say."""

    def __init__(self, places: Places, works: list[dict], capitals: set[str]):
        self.places, self.capitals, self.names = places, capitals, MuniNames()
        self.at: dict[tuple, str | None] = {}
        spots = defaultdict(set)
        for w in works:
            for p in w["points"]:
                spots[self.spot(p)].add(w["id"])
        elsewhere = {self.spot(p) for w in works for p in w["points"]
                     if (town := self.town(w)) and self.muni(p) in capitals and self.muni(p) != town}
        self.default = {s for s, ids in spots.items() if self.muni(s) in capitals and (len(ids) >= DEFAULT_SHARED or s in elsewhere)}

    @staticmethod
    def spot(p) -> tuple:
        return round(p[0], 4), round(p[1], 4)

    def muni(self, p) -> str | None:
        key = self.spot(p)
        if key not in self.at:
            self.at[key] = self.places.muni_at(*key) if -75 < key[0] < -28 and -35 < key[1] < 6 else None
        return self.at[key]

    def town(self, w: dict) -> str | None:
        m = TOWN.search(w["name"] or "")
        return self.names(m[2], m[1]) if m and m[2] == w["uf"] else None

    def __call__(self, w: dict):
        town = self.town(w)
        for p in w["points"]:
            code = self.muni(p)
            if code is None or UFS[code[:2]] != w["uf"] or self.spot(p) in self.default or (w["agency"] == DNIT and code in self.capitals):
                continue
            if town in (None, code):
                return code, p, True
        return (town, None, False) if town else None


def build() -> None:
    places, data = Places(), load_interim("works")
    counties = [c["geoid"] for c in json.loads((WEB_DATA / "world.json").read_text())["counties"]]
    index = {code: i for i, code in enumerate(counties)}
    states = json.loads((WEB_DATA / "states.json").read_text())
    place = Placer(places, data["works"], {s["capital"] for s in states})
    cols = {k: [0] * len(counties) for k in ("stalled", "unfinished", "running", "overdue")}
    by_state = {s["abbr"]: dict.fromkeys([*cols, "unplaced_stalled", "unplaced_unfinished", "unplaced_running"], 0) for s in states}
    situation = [s["id"] for s in SITUATIONS]
    agencies, items = Counter(), []
    for w in data["works"]:
        state = by_state.get(w["uf"])
        if state is None:
            continue
        key, late = w["situation"], w["situation"] == "running" and (w["due"] or "9999") < data["date"]
        state[key] += 1
        state["overdue"] += late
        found = place(w)
        i = index.get(found[0]) if found else None
        if i is None:
            state[f"unplaced_{key}"] += 1
            continue
        cols[key][i] += 1
        cols["overdue"][i] += late
        if key not in situation:
            continue
        code, point, exact = found
        cell = places.people_cell(code)
        pos = places.site(*point) if exact else places.at_cell(cell, code)
        name = w["name"] or ""
        contract = name if CONTRACT.match(name) else None
        agencies[agency_name(w["agency"])] += 1
        items.append({"s": situation.index(key), "k": kind_of(w), "name": None if contract else name[:160] or None, "contract": contract,
                      "agency": agency_name(w["agency"]), "due": w["due"], "since": w["stalled_on"], "done": w["done"], "value": w["value"],
                      "exact": exact, "muni": i, **{k: pos[k] for k in ("x", "y", "cell")}})
    items.sort(key=lambda t: (t["s"], -(t["value"] or 0), t["name"] or "", t["x"]))
    kinds, names = [k["id"] for k in KINDS], [a for a, _ in agencies.most_common()]
    write_web("works.json", {
        "version": 1, "sources": ["works"], "date": data["date"], "note": NOTE, "note_en": NOTE_EN,
        "situations": [{**s, "total": sum(v[s["id"]] for v in by_state.values())} for s in SITUATIONS], "kinds": KINDS, "agencies": names,
        "states": by_state, "munis": cols,
        "fields": ["situation", "kind", "name", "contract", "agency", "due", "since", "done", "value", "exact", "muni", "x", "y", "cell"],
        "items": [[t["s"], kinds.index(t["k"]), t["name"], t["contract"], names.index(t["agency"]), t["due"], t["since"], t["done"], t["value"],
                   int(t["exact"]), t["muni"], t["x"], t["y"], t["cell"]] for t in items]})
    for s in situation:
        n = [t for t in items if t["s"] == situation.index(s)]
        print(f"    {s}: {sum(v[s] for v in by_state.values())} works, {len(n)} placed ({sum(not t['exact'] for t in n)} by the town in the name)")
    print(f"    {len(place.default)} default points; running {sum(v['running'] for v in by_state.values())}, past due {sum(v['overdue'] for v in by_state.values())}")


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "works.json"
    if not path.exists():
        return [("NOTE", "works.json not built")]
    d = json.loads(path.read_text())
    world = json.loads((Path(web_dir) / "world.json").read_text())
    n, bad = len(world["counties"]), []
    state_of = [c["geoid"][:2] for c in world["counties"]]
    if any(len(v) != n or min(v) < 0 for v in d["munis"].values()):
        bad.append("a municipal column has the wrong length or a negative value")
    for key in ("stalled", "unfinished", "running"):
        placed = Counter()
        for i, v in enumerate(d["munis"][key]):
            placed[UFS[state_of[i]]] += v
        if any(row[key] != placed[uf] + row[f"unplaced_{key}"] for uf, row in d["states"].items()):
            bad.append(f"{key}: a state differs from its municipalities plus the works without a place")
    at = {f: k for k, f in enumerate(d["fields"])}
    for t in d["items"]:
        if world["owner"][t[at["cell"]]] < 0 or (t[at["value"]] or 1) <= 0 or (t[at["value"]] or 0) >= 1e9:
            bad.append(f"bad place or value: {t[at['name']]}")
    count = Counter(t[0] for t in d["items"])
    if any(count[k] != sum(d["munis"][s["id"]]) for k, s in enumerate(d["situations"])):
        bad.append("the places drawn differ from the municipal counts")
    if re.search(r"\d{3}\.\d{3}\.\d{3}-\d{2}", path.read_text()):
        bad.append("a text holds a person's taxpayer number")
    if bad:
        return [("FAIL", f"works.json: {'; '.join(bad[:4])}")]
    return [("PASS", f"works.json: {len(d['items'])} works drawn of {sum(s['total'] for s in d['situations'])}")]
