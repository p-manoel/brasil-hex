"""INPE BDQueimadas: active-fire detections by the reference satellite, one year, counted per municipality."""

from __future__ import annotations

import csv
import io
import zipfile
from collections import Counter

from ..core.source import Source, SourceInfo
from ..core.store import load_interim
from ._resource_util import UFS, MuniNames, norm

YEAR = 2025
URL = ("https://dataserver-coids.inpe.br/queimadas/queimadas/focos/csv/anual/Brasil_sat_ref/"
       f"focos_br_ref_{YEAR}.zip")
STATE_NAMES = ("Rondônia:RO Acre:AC Amazonas:AM Roraima:RR Pará:PA Amapá:AP Tocantins:TO Maranhão:MA Piauí:PI "
               "Ceará:CE Rio Grande do Norte:RN Paraíba:PB Pernambuco:PE Alagoas:AL Sergipe:SE Bahia:BA "
               "Minas Gerais:MG Espírito Santo:ES Rio de Janeiro:RJ São Paulo:SP Paraná:PR Santa Catarina:SC "
               "Rio Grande do Sul:RS Mato Grosso do Sul:MS Mato Grosso:MT Goiás:GO Distrito Federal:DF")


def _states() -> dict[str, str]:
    out, words = {}, []
    for tok in STATE_NAMES.split():
        if ":" in tok:
            name, uf = tok.split(":")
            out[norm(" ".join(words + [name]))] = uf
            words = []
        else:
            words.append(tok)
    return out


class InpeFires(Source):
    requires = ("ibge_localidades",)  # names are matched to codes
    info = SourceInfo(
        id="inpe_fires",
        title="BDQueimadas, focos do satélite de referência",
        publisher="INPE (Instituto Nacional de Pesquisas Espaciais)",
        homepage="https://terrabrasilis.dpi.inpe.br/queimadas/",
        license="Dados abertos (citar o INPE)",
        description=f"Focos de fogo ativo detectados em {YEAR} pelo satélite de referência. Um foco é um ponto quente na imagem, não um "
        "incêndio nem uma área queimada.",
        used_for=["Lente Focos de fogo"],
    )
    info_en = {
        "title": "INPE BDQueimadas, reference-satellite fire detections",
        "description": f"Active-fire detections of {YEAR} from the reference satellite. A detection is a hot pixel, "
        "not a fire or a burnt area.",
        "used_for": ["Fires lens"],
    }

    def fetch(self, force=False):
        self.download(URL, f"focos_br_ref_{YEAR}.zip", force=force, expect_binary=True)

    def process(self):
        munis = MuniNames()
        states = _states()
        counts: Counter = Counter()
        total = unmatched = 0
        with zipfile.ZipFile(self.raw_dir / f"focos_br_ref_{YEAR}.zip") as z:
            with z.open(z.namelist()[0]) as f:
                for r in csv.DictReader(io.TextIOWrapper(f, encoding="utf-8")):
                    total += 1
                    code = munis(states.get(norm(r["estado"]), ""), r["municipio"])
                    if code:
                        counts[code] += 1
                    else:
                        unmatched += 1
        print(f"    {total} detections, {unmatched} without a municipality match {sorted(munis.misses)[:8]}")
        if unmatched > total * 0.002:
            raise ValueError("too many detections without a municipality")
        return {
            "vintage": f"INPE {YEAR}",
            "_files": [f"focos_br_ref_{YEAR}.zip"],
            "year": YEAR,
            "total": total,
            "unmatched": unmatched,
            "muni": {c: {"fires": counts.get(c, 0)} for c in sorted(load_interim("ibge_localidades")["muni"])},
        }
