"""ANAC: public aerodromes and one year of passenger traffic, by airport and by pair of airports.

The traffic file holds every month since 2000 (360 MB), sorted by year, so only the byte range of YEAR is read.
"""

from __future__ import annotations

import csv
import io
import urllib.request
from collections import defaultdict

from ..core import fetch
from ..core.source import Source, SourceInfo
from ._resource_util import br_float, record

YEAR = 2025
BASE = "https://sistemas.anac.gov.br/dadosabertos"
AERO_URL = (BASE + "/Aerodromos/Aer%C3%B3dromos%20P%C3%BAblicos/Lista%20de%20aer%C3%B3dromos%20p%C3%BAblicos/"
            "AerodromosPublicos.csv")
TRAFFIC_URL = (BASE + "/Voos%20e%20opera%C3%A7%C3%B5es%20a%C3%A9reas/Dados%20Estat%C3%ADsticos%20do%20Transporte%20"
               "A%C3%A9reo/Dados_Estatisticos.csv")
TRAFFIC = f"traffic_{YEAR}.csv"


def _get(a: int, b: int) -> bytes:
    req = urllib.request.Request(TRAFFIC_URL, headers={"User-Agent": fetch.USER_AGENT, "Range": f"bytes={a}-{b}"})
    with urllib.request.urlopen(req, timeout=180) as r:
        if r.status != 206:
            raise ConnectionError("ANAC ignored the Range header")
        return r.read()


class AnacAirports(Source):
    info = SourceInfo(
        id="anac_airports",
        title="Aeródromos públicos e estatísticas do transporte aéreo",
        publisher="ANAC (Agência Nacional de Aviação Civil)",
        homepage="https://www.gov.br/anac/pt-br/assuntos/dados-e-estatisticas",
        license="Dados abertos",
        description=f"Aeródromos públicos e passageiros embarcados em {YEAR} em cada aeroporto brasileiro (pagos e gratuitos). Quem faz "
        "conexão conta uma vez por voo. As rotas somam os dois sentidos de cada par de aeroportos, só voos domésticos.",
        used_for=["Aeroportos do mapa", "Rotas aéreas do mapa e das cidades"],
    )
    info_en = {
        "title": "ANAC public aerodromes and air transport statistics",
        "description": f"Public aerodromes and, for {YEAR}, passengers boarded on flights leaving each Brazilian airport "
        "(paid and free). A connecting passenger counts once per flight. Routes add up both directions of each pair of airports, "
        "domestic flights only.",
        "used_for": ["Airports on the map", "Air routes on the map and in the cities"],
    }

    def fetch(self, force=False):
        self.download(AERO_URL, "aerodromos.csv", force=force)
        dest = self.raw_dir / TRAFFIC
        if dest.exists() and not force:
            return
        if fetch.OFFLINE:
            raise fetch.OfflineError(f"--offline: {self.id}/{TRAFFIC} is not cached")
        head = urllib.request.Request(TRAFFIC_URL, method="HEAD", headers={"User-Agent": fetch.USER_AGENT})
        with urllib.request.urlopen(head, timeout=60) as r:
            size = int(r.headers["Content-Length"])
        first = _get(0, 4000).decode("utf-8", "replace").split("\n")
        at = next(i for i, ln in enumerate(first) if "AEROPORTO_DE_ORIGEM_SIGLA" in ln)
        header = first[at].strip()
        col = next(csv.reader([header.lstrip("﻿")], delimiter=";")).index("ANO")

        def year_at(off):
            for ln in _get(off, off + 4000).decode("utf-8", "replace").split("\n")[1:-1]:
                row = next(csv.reader([ln], delimiter=";"))
                if len(row) > col and row[col].isdigit():
                    return int(row[col])
            return None

        def start_of(year):  # an offset just before the first row of `year`
            lo, hi = 0, size - 4000
            while hi - lo > 20000:
                mid = (lo + hi) // 2
                if (year_at(mid) or 0) >= year:
                    hi = mid
                else:
                    lo = mid
            return lo

        a, b = start_of(YEAR), min(size - 1, start_of(YEAR + 1) + 40000)
        if b - a > 60e6:
            raise ValueError("ANAC traffic file is no longer sorted by year")
        lines = _get(a, b).split(b"\n")[1:-1]
        dest.write_bytes((header + "\n").encode() + b"\n".join(lines) + b"\n")
        record(self.id, TRAFFIC, TRAFFIC_URL, partial=f"header + bytes {a}-{b}, the block of year {YEAR}")

    def process(self):
        with open(self.raw_dir / "aerodromos.csv", encoding="latin-1", newline="") as f:
            next(f)  # "Atualizado em: ..."
            aero = [{"icao": r["Código OACI"].strip(), "name": r["Nome"].strip(), "city": r["Município Servido"].strip(),
                     "lat": br_float(r["LATGEOPOINT"].replace(".", ",")), "lon": br_float(r["LONGEOPOINT"].replace(".", ","))}
                    for r in csv.DictReader(f, delimiter=";")]
        boarded, months = defaultdict(float), set()
        pairs = defaultdict(lambda: [0.0, 0.0, 0.0])  # (a, b) in alphabetical order -> passengers, paid ones, flights
        with open(self.raw_dir / TRAFFIC, encoding="utf-8-sig", newline="") as f:
            for r in csv.DictReader(f, delimiter=";"):
                if r["ANO"] != str(YEAR):
                    continue
                months.add(int(r["MES"]))
                paid, free = (br_float(r[k]) or 0 for k in ("PASSAGEIROS_PAGOS", "PASSAGEIROS_GRATIS"))
                if r["AEROPORTO_DE_ORIGEM_PAIS"] == "BRASIL":
                    boarded[r["AEROPORTO_DE_ORIGEM_SIGLA"]] += paid + free
                if r["NATUREZA"] == "DOMÉSTICA":
                    pair = pairs[tuple(sorted((r["AEROPORTO_DE_ORIGEM_SIGLA"], r["AEROPORTO_DE_DESTINO_SIGLA"])))]
                    for k, v in enumerate((paid + free, paid, br_float(r["DECOLAGENS"]) or 0)):
                        pair[k] += v
        if len(months) != 12:
            raise ValueError(f"traffic block holds months {sorted(months)}")
        total = sum(boarded.values())
        listed = {a["icao"] for a in aero}
        missing = sum(v for k, v in boarded.items() if k not in listed)
        print(f"    {len(aero)} public aerodromes; {total / 1e6:.1f} M boardings in {YEAR}, "
              f"{missing / total:.2%} at codes not in the list")
        for a in aero:
            a["boarded"] = round(boarded[a["icao"]]) if a["icao"] in boarded else None
        return {"vintage": f"ANAC {YEAR}", "_files": ["aerodromos.csv", TRAFFIC], "year": YEAR,
                "total": round(total), "airports": sorted(aero, key=lambda a: a["icao"]),
                # every domestic pair with passengers; a == b are flights that returned to where they left from
                "routes": [{"a": a, "b": b, "passengers": round(n), "paid": round(p), "flights": round(f)}
                           for (a, b), (n, p, f) in sorted(pairs.items(), key=lambda kv: (-kv[1][0], kv[0])) if n > 0]}
