"""ANM open data: CFEM mining royalties by municipality and substance.

The published file lists every payment, with the payer's CPF/CNPJ and process number. It is aggregated while it
streams in; only (municipality code, substance, R$) totals of one year are ever written to disk.
"""

from __future__ import annotations

import csv
import io
import urllib.request
from collections import defaultdict

from ..core import fetch as net
from ..core.source import Source, SourceInfo
from ._resource_util import br_float, record

YEAR = 2025
URL = "https://dadosabertos.anm.gov.br/CFEM/CFEM_Arrecadacao_2022_2026.csv"
EXTRACT = f"cfem_{YEAR}_muni_substance.csv"


class Cfem(Source):
    info = SourceInfo(
        id="cfem",
        title="CFEM, royalties da mineração por município e substância",
        publisher="ANM (Agência Nacional de Mineração)",
        homepage="https://dadosabertos.anm.gov.br/CFEM/",
        license="Dados abertos do governo federal",
        description=f"Royalties sobre a produção mineral recolhidos em {YEAR}, por município e substância.",
        used_for=["Recursos minerais", "Royalties da mineração"],
    )
    info_en = {
        "title": "ANM, CFEM mineral royalties by municipality and substance",
        "description": f"Royalties on mineral output paid in {YEAR}, by municipality and substance.",
        "used_for": ["Mineral resources", "Mining royalties"],
    }

    def fetch(self, force=False):
        dest = self.raw_dir / EXTRACT
        if dest.exists() and not force:
            return
        if net.OFFLINE:
            raise net.OfflineError(f"--offline: {self.id}/{EXTRACT} is not cached ({URL})")
        print(f"    ↓ {URL} → {EXTRACT} (totals only)")
        totals: dict = defaultdict(float)
        request = urllib.request.Request(URL, headers={"User-Agent": net.USER_AGENT})
        with urllib.request.urlopen(request, timeout=180) as r:
            for row in csv.DictReader(io.TextIOWrapper(r, encoding="latin-1", newline="")):
                if row["Ano"] == str(YEAR):
                    totals[(row["CodigoMunicipio"], row["Substância"].strip().upper())] += br_float(row["ValorRecolhido"]) or 0
        if not totals:
            raise ValueError(f"no {YEAR} rows in {URL}")
        dest.parent.mkdir(parents=True, exist_ok=True)
        tmp = dest.with_name(dest.name + ".part")
        with open(tmp, "w", encoding="utf-8", newline="") as f:
            out = csv.writer(f)
            out.writerow(["code", "substance", "brl"])
            out.writerows([c, s, f"{v:.2f}"] for (c, s), v in sorted(totals.items()))
        tmp.replace(dest)
        record(self.id, EXTRACT, URL, note=f"totals of {YEAR} by municipality and substance; payment rows not kept")

    def process(self):
        muni: dict = defaultdict(float)
        by_substance: dict = defaultdict(dict)
        with open(self.raw_dir / EXTRACT, encoding="utf-8", newline="") as f:
            for row in csv.DictReader(f):
                code, value = row["code"], float(row["brl"])
                if len(code) == 7:
                    muni[code] += value
                    by_substance[code][row["substance"]] = round(value)
        print(f"    {len(muni)} municipalities, R$ {sum(muni.values()) / 1e9:.2f} bn")
        return {"vintage": f"CFEM {YEAR}", "_files": [EXTRACT], "year": YEAR,
                "muni": {c: round(v) for c, v in sorted(muni.items())},
                "substances": {c: dict(sorted(v.items())) for c, v in sorted(by_substance.items())}}
