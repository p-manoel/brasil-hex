"""Navigable inland waterways (ANTAQ layer served by DNIT's WFS)."""

from __future__ import annotations

import json

from shapely.geometry import shape

from ..core.source import Source, SourceInfo
from ._resource_util import lines
from .dnit_ports import WFS


class DnitWaterways(Source):
    info = SourceInfo(
        id="dnit_waterways",
        title="Hidrovias navegáveis da ANTAQ (geosserviços do DNIT)",
        publisher="DNIT / ANTAQ",
        homepage="https://servicos.dnit.gov.br/dnitgeo/",
        license="Dados abertos do governo federal",
        description="Vias interiores classificadas como navegáveis.",
        used_for=["Hidrovias do mapa"],
    )
    info_en = {
        "title": "ANTAQ navigable waterways (DNIT geoservices)",
        "description": "Inland waterways classed as navigable.",
        "used_for": ["Waterways on the map"],
    }

    def fetch(self, force=False):
        self.download(WFS + "vw_antaq_vias_navegaveis", "hidrovias.json", force=force)

    def process(self):
        features = json.loads((self.raw_dir / "hidrovias.json").read_text())["features"]
        kinds = sorted({str(f["properties"].get("Classificao")) for f in features})
        out = []
        for f in features:
            p = f["properties"]
            if f["geometry"] is None or p.get("Classificao") not in ("Navegável", "Navegavel"):
                continue
            if p.get("Navegacao") == "Navegação Interior":
                out += lines(shape(f["geometry"]))
        out.sort()
        print(f"    {len(out)} navigable inland lines (classes: {kinds})")
        return {"vintage": "DNIT geoservices, 2026-12", "_files": ["hidrovias.json"], "lines": out}
