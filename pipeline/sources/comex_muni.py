"""Exports of each municipality in one year (Comex Stat), in US dollars: how much, which products (four-digit SH headings) and to which countries.

An export is booked where the exporting company has its registered address, NOT where the goods were made or shipped: Rio de Janeiro leads because of oil
companies' offices. The file covers every export, so a municipality not in it exported nothing. Exports without a municipality are in `unplaced`.
MDIC's codes begin with their own state number for São Paulo (34), Mato Grosso do Sul (52), Goiás (53) and the Federal District (54): STATE_CODES.

The server leaves an intermediate certificate out of its answer. It is kept in pipeline/data/serpro_ca.pem (another federal site sends it whole), which completes
the chain up to a root this machine must already trust: the certificate is checked as for any other site.
"""

from __future__ import annotations

import csv
import re
import shutil
import ssl
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

from ..core import fetch
from ..core.source import Source, SourceInfo
from .ibge_localidades import IbgeLocalidades

YEAR = 2025
BASE = "https://balanca.mdic.gov.br/balanca/bd"
FILES = {f"EXP_{YEAR}_MUN.csv": "comexstat-bd/mun", "EXP_TOTAIS_CONFERENCIA_MUN.csv": "comexstat-bd/mun", "PAIS.csv": "tabelas", "NCM_SH.csv": "tabelas"}
STATE_CODES = {"34": "35", "52": "50", "53": "52", "54": "53"}
NOWHERE = {"EX", "ND"}
CERTIFICATE = Path(__file__).parent.parent / "data" / "serpro_ca.pem"


def ibge_code(code: str) -> str:
    return STATE_CODES.get(code[:2], code[:2]) + code[2:]


def short(name: str, limit: int = 70) -> str:
    """The heading's name up to a natural pause within `limit` characters."""
    name = re.sub(r"\s+", " ", name.split(";")[0]).strip(" .")
    if len(name) <= limit:
        return name
    cut = name[:limit]
    return cut[: cut.rfind(",")] if cut.rfind(",") > 20 else cut[: cut.rfind(" ")] + "…"


def add_up(rows, known: dict) -> tuple[dict, dict, int]:
    """(code -> {heading: US$}, code -> {country: US$}, US$ without a municipality)."""
    products, countries, unplaced = defaultdict(Counter), defaultdict(Counter), 0
    for r in rows:
        value = int(r["VL_FOB"])
        if r["SG_UF_MUN"] in NOWHERE:
            unplaced += value
            continue
        code = ibge_code(r["CO_MUN"])
        if code not in known or known[code]["uf"] != r["SG_UF_MUN"]:
            raise ValueError(f"comex_muni: unknown municipality {r['CO_MUN']} ({r['SG_UF_MUN']})")
        products[code][r["SH4"]] += value
        countries[code][r["CO_PAIS"]] += value
    return products, countries, unplaced


class ComexMuni(Source):
    info = SourceInfo(
        id="comex_muni",
        title="Comex Stat, exportações por município",
        publisher="MDIC",
        homepage="https://comexstat.mdic.gov.br/",
        license="Dados abertos",
        description=f"Valor das exportações de {YEAR}, em dólares, por município da empresa exportadora, produto e país de destino. Conta no endereço da empresa, e não onde o produto foi feito.",
        used_for=["Exportações"],
    )
    info_en = {
        "title": "Comex Stat, exports by municipality",
        "description": f"Value of {YEAR} exports, in US dollars, by the exporting company's municipality, product and destination. It counts at the company's address, not where the goods were made.",
        "used_for": ["Exports"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        context = ssl.create_default_context()
        context.load_verify_locations(CERTIFICATE)
        context.verify_flags &= ~ssl.VERIFY_X509_PARTIAL_CHAIN  # the chain must still end at a trusted root

        def write(url):
            def save(tmp: Path):
                with urllib.request.urlopen(fetch._request(url), timeout=600, context=context) as resp, open(tmp, "wb") as out:
                    shutil.copyfileobj(resp, out)
                    if (size := resp.headers.get("Content-Length")) and out.tell() != int(size):
                        raise ConnectionError(f"short read: got {out.tell()} of {size} bytes from {url}")
            return save

        for name, folder in FILES.items():
            url = f"{BASE}/{folder}/{name}"
            fetch.save_with(self.id, url, name, write(url), force=force)

    def rows(self, name):
        with open(self.raw_dir / name, encoding="latin-1", newline="") as f:
            yield from csv.DictReader(f, delimiter=";")

    def process(self):
        exports = f"EXP_{YEAR}_MUN.csv"
        products, countries, unplaced = add_up(self.rows(exports), IbgeLocalidades().rows())
        total = sum(sum(c.values()) for c in products.values()) + unplaced
        published = next(int(r["VL_FOB"]) for r in self.rows("EXP_TOTAIS_CONFERENCIA_MUN.csv") if r["ARQUIVO"] == exports)
        if total != published:
            raise ValueError(f"comex_muni: exports add up to {total}, MDIC publishes {published}")
        used = {p for c in products.values() for p in c}
        places = {p for c in countries.values() for p in c}
        return {"vintage": f"Comex Stat {YEAR}", "_files": list(FILES), "year": YEAR, "total": total, "unplaced": unplaced,
                "products": {r["CO_SH4"]: [short(r["NO_SH4_POR"]), short(r["NO_SH4_ING"])] for r in self.rows("NCM_SH.csv") if r["CO_SH4"] in used},
                "countries": {r["CO_PAIS"]: [r["NO_PAIS"], r["NO_PAIS_ING"]] for r in self.rows("PAIS.csv") if r["CO_PAIS"] in places},
                "muni": {c: {"total": sum(products[c].values()), "products": dict(sorted(products[c].items())), "countries": dict(sorted(countries[c].items()))} for c in sorted(products)}}
