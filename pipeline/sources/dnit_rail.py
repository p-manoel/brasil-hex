"""Railways (DNIT WFS), without lines marked as interrupted."""

from __future__ import annotations

import json

from shapely.geometry import shape

from ..core.source import Source, SourceInfo
from ._resource_util import lines
from .dnit_ports import WFS


class DnitRail(Source):
    info = SourceInfo(
        id="dnit_rail",
        title="Ferrovias brasileiras (geosserviços do DNIT)",
        publisher="DNIT",
        homepage="https://servicos.dnit.gov.br/dnitgeo/",
        license="Dados abertos do governo federal",
        description="Linhas férreas; os trechos marcados como sem tráfego ficam de fora.",
        used_for=["Ferrovias do mapa"],
    )
    info_en = {
        "title": "Brazilian railways (DNIT geoservices)",
        "description": "Railway lines; stretches marked as without traffic are left out.",
        "used_for": ["Railways on the map"],
    }

    def fetch(self, force=False):
        self.download(WFS + "vw_dif_ferrovias", "ferrovias.json", force=force)

    def process(self):
        out, dropped = [], 0
        for f in json.loads((self.raw_dir / "ferrovias.json").read_text())["features"]:
            if f["geometry"] is None or f["properties"].get("Sentido") == "Interrompido":
                dropped += 1
                continue
            out += lines(shape(f["geometry"]))
        out.sort()
        print(f"    {len(out)} lines kept, {dropped} interrupted or empty features dropped")
        return {"vintage": "DNIT geoservices, 2026-12", "_files": ["ferrovias.json"], "lines": out}
