"""Hours and times each customer was left without power in one year (ANEEL, DEC and FEC), by municipality, state and for Brazil.

Distributors report by "set" of customers, a piece of network that ignores municipal borders: a set covers several small towns, and a big city has
many. ANEEL lists the municipalities of each set. A municipality's figure is the mean of its sets, weighted by their customers: an approximation. A
state's and Brazil's are weighted in the same way over the sets, counted once; a set in two states counts in both.

`hours` and `times` are the official DEC and FEC, which leave out power cuts of over-critical days, emergencies such as storms, and rationing. `hours_all`
adds those back: it is what customers went through. The file repeats many rows, all equal.
"""

from __future__ import annotations

import csv
import io
import zipfile
from collections import defaultdict

from ..core.source import Source, SourceInfo
from ..core.store import load_interim

YEAR = 2025
BASE = "https://dadosabertos.aneel.gov.br/dataset"
MEMBER = "indicadores-continuidade-coletivos-2020-2029.csv"
FILE, SETS_FILE = "continuidade_2020-2029.zip", "indqual-municipio.csv"
URL = f"{BASE}/d5f0712e-62f6-4736-8dff-9991f10758a7/resource/4493985c-baea-429c-9df5-3030422c71d7/download/indicadores-continuidade-coletivos-2020-2029.zip"
SETS_URL = f"{BASE}/db9c9f60-b3b5-4504-9dfe-2637922d53ce/resource/3f841488-80a8-42f2-a6ca-e0c593b228de/download/indqual-municipio.csv"
PURGED = ("INC", "INE", "INO", "IPC", "XNC", "XPC")  # what DEC leaves out: critical days, emergencies and rationing
WANTED = {"NumCon", "DEC", "FEC", *(f"DEC{x}" for x in PURGED)}
KEYS = ("hours", "times", "hours_all")


def by_set(lines) -> dict[str, dict]:
    """set -> {customers (monthly mean), hours, times, hours_all} of the year. `lines`: the file's rows as text, header first."""
    lines = iter(lines)
    head = next(csv.reader([next(lines)], delimiter=";"))
    if head[1] != "IdeConjUndConsumidoras" or head[5:] != ["SigIndicador", "AnoIndice", "NumPeriodoIndice", "VlrIndiceEnviado"]:
        raise ValueError(f"aneel_outages: unexpected columns {head}")
    months: dict[tuple, dict] = defaultdict(dict)
    for r in csv.reader((x for x in lines if f'";"{YEAR}";"' in x), delimiter=";"):
        if r[6] != str(YEAR) or r[5] not in WANTED:
            continue
        v, here = float(r[8].replace(",", ".")), months[r[1], r[7]]
        if here.setdefault(r[5], v) != v:
            raise ValueError(f"aneel_outages: two values of {r[5]} for set {r[1]} in month {r[7]}")
    sets: dict[str, list] = defaultdict(list)
    for (code, _), v in months.items():
        sets[code].append(v)
    out = {}
    for code, year in sorted(sets.items()):
        if len(year) == 12 and all({"NumCon", "DEC"} <= set(m) for m in year):  # a set born or closed during the year has no yearly figure
            hours = sum(m["DEC"] for m in year)
            out[code] = {"customers": sum(m["NumCon"] for m in year) / 12, "hours": hours, "times": sum(m.get("FEC", 0) for m in year),
                         "hours_all": hours + sum(m.get(f"DEC{x}", 0) for m in year for x in PURGED)}
    return out


def mean(sets: list[dict]) -> dict | None:
    n = sum(s["customers"] for s in sets)
    return {k: round(sum(s[k] * s["customers"] for s in sets) / n, 2) for k in KEYS} if n else None


class AneelOutages(Source):
    info = SourceInfo(
        id="aneel_outages",
        title="Duração e frequência das quedas de energia (DEC e FEC)",
        publisher="ANEEL",
        homepage="https://dadosabertos.aneel.gov.br/dataset/indicadores-coletivos-de-continuidade-dec-e-fec",
        license="ODbL",
        description="Horas e vezes em que cada cliente ficou sem energia no ano, por conjunto de clientes das distribuidoras, levado aos municípios atendidos.",
        used_for=["Quedas de energia"],
    )
    info_en = {
        "title": "Length and number of power cuts (DEC and FEC)",
        "description": "Hours and times each customer went without power in the year, by the distributors' sets of customers, taken to the municipalities they serve.",
        "used_for": ["Power cuts"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        self.download(URL, FILE, force=force, expect_binary=True)
        self.download(SETS_URL, SETS_FILE, force=force)

    def process(self):
        with zipfile.ZipFile(self.raw_dir / FILE) as z, z.open(MEMBER) as f:
            sets = by_set(io.TextIOWrapper(f, encoding="utf-8-sig", newline=""))
        known, places, states = load_interim("ibge_localidades")["muni"], defaultdict(dict), defaultdict(dict)
        with open(self.raw_dir / SETS_FILE, newline="", encoding="latin-1") as f:
            for r in csv.DictReader(f, delimiter=";"):
                s, code = r["IdeConjUnidConsumidoras"], r["CodMunicipio"]
                if s in sets and code in known:
                    places[code][s] = states[code[:2]][s] = sets[s]
        muni = {c: m for c, v in sorted(places.items()) if (m := mean(list(v.values())))}
        published = {"1": mean(list(sets.values())), **{s: mean(list(v.values())) for s, v in sorted(states.items())}}
        print(f"    {len(sets):,} sets, {len(muni):,} municipalities, {sum(s['customers'] for s in sets.values()):,.0f} customers; Brazil {published['1']}")
        return {"vintage": f"ANEEL, {YEAR}", "_files": [FILE, SETS_FILE], "year": YEAR, "muni": muni, "published": published}
