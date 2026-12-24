"""CNES hospital beds (Ministério da Saúde), monthly. Codes have six digits."""

from __future__ import annotations

import csv
import io
import zipfile

from ..core.source import Source, SourceInfo
from .ibge_localidades import IbgeLocalidades, by_prefix6

URL = "https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br/Leitos_SUS/Leitos_csv_2026.zip"
FILE = "Leitos_csv_2026.zip"


class Cnes(Source):
    info = SourceInfo(
        id="cnes",
        title="Hospitais e Leitos (CNES) 2026",
        publisher="Ministério da Saúde / DataSUS",
        homepage="https://dadosabertos.saude.gov.br/dataset/hospitais-e-leitos",
        license="Dados abertos do governo federal",
        description="Leitos hospitalares existentes por estabelecimento, no mês mais recente do arquivo. Município sem estabelecimento na "
        "lista não tem leito registrado (0).",
        used_for=["Leitos hospitalares"],
    )
    info_en = {
        "title": "Hospitals and beds (CNES) 2026",
        "description": "Existing hospital beds by establishment, latest month of the file. A municipality with no "
        "listed establishment has no registered hospital bed (0).",
        "used_for": ["Hospital beds"],
    }

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        self.download(URL, FILE, force=force, expect_binary=True)

    def process(self):
        with zipfile.ZipFile(self.raw_dir / FILE) as z:
            member = next(n for n in z.namelist() if n.lower().endswith(".csv"))
            text = z.read(member)
        try:
            text = text.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = text.decode("latin-1")
        delimiter = max(",;", key=text.split("\n", 1)[0].count)
        rows = list(csv.DictReader(io.StringIO(text), delimiter=delimiter))
        month = max(r["COMP"] for r in rows)
        codes = by_prefix6()
        beds = dict.fromkeys(codes.values(), 0)
        unknown = {}
        for r in rows:
            if r["COMP"] != month:
                continue
            code = codes.get(r["CO_IBGE"].strip()[:6])
            n = int(r["LEITOS_EXISTENTES"] or 0)
            if code:
                beds[code] += n
            else:
                unknown[r["CO_IBGE"]] = unknown.get(r["CO_IBGE"], 0) + n
        if unknown:
            print(f"    ! beds with an unknown municipality code, left out: {unknown}")
        return {
            "vintage": f"CNES, {month[4:6]}/{month[:4]}",
            "_files": [FILE],
            "muni": {c: {"beds": n} for c, n in sorted(beds.items())},
        }
