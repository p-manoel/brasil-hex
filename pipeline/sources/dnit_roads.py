"""SNV, the national road system: federal highways as built (planned stretches dropped)."""

from __future__ import annotations

import json
from collections import Counter

from shapely.geometry import shape

from ..core.source import Source, SourceInfo
from ._resource_util import lines, request_to
from .dnit_ports import WFS

VERSION = "202610A"
COLS = "Codigo_BR,Sigla_Tipo_Trecho,Superficie_Federal,Versao_SNV,geom"
URL = WFS + f"vw_snv_rod&CQL_FILTER=Versao_SNV%3D%27{VERSION}%27&propertyName={COLS}"


class DnitRoads(Source):
    info = SourceInfo(
        id="dnit_roads",
        title=f"SNV {VERSION}, Sistema Nacional de Viação (rodovias federais)",
        publisher="DNIT",
        homepage="https://www.gov.br/dnit/pt-br/assuntos/atlas-e-mapas/pnv-e-snv",
        license="Dados abertos do governo federal",
        description="Rodovias federais (BR), eixo principal, sem os trechos planejados. As rodovias estaduais vêm do IBGE.",
        used_for=["Rodovias federais do mapa"],
    )
    info_en = {
        "title": f"SNV {VERSION}, National Road System (federal highways)",
        "description": "Federal (BR) highways, main axis, excluding planned stretches. State roads come from IBGE.",
        "used_for": ["Federal highways on the map"],
    }

    def fetch(self, force=False):
        request_to(self, URL, f"snv_{VERSION}.json", force=force, timeout=400)

    def process(self):
        out, surfaces = [], Counter()
        for f in json.loads((self.raw_dir / f"snv_{VERSION}.json").read_text())["features"]:
            p = f["properties"]
            surfaces[p["Superficie_Federal"]] += 1
            if p["Superficie_Federal"] == "PLA" or p["Sigla_Tipo_Trecho"] != "B" or f["geometry"] is None:
                continue
            out += [[p["Codigo_BR"], ln] for ln in lines(shape(f["geometry"]))]
        out.sort()
        print(f"    surfaces {dict(surfaces)}; {len(out)} built main-axis lines")
        return {"vintage": f"SNV {VERSION}", "_files": [f"snv_{VERSION}.json"], "lines": out}
