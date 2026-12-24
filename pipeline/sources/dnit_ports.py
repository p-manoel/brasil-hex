"""Port positions (ANTAQ layer served by DNIT's WFS)."""

from __future__ import annotations

import json

from ..core.source import Source, SourceInfo

WFS = ("https://servicos.dnit.gov.br/dnitgeo/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature"
       "&outputFormat=application/json&typeNames=vgeo:")


class DnitPorts(Source):
    info = SourceInfo(
        id="dnit_ports",
        title="Instalações portuárias da ANTAQ (geosserviços do DNIT)",
        publisher="DNIT / ANTAQ",
        homepage="https://servicos.dnit.gov.br/dnitgeo/",
        license="Dados abertos do governo federal",
        description="Posição, tipo e situação das instalações portuárias.",
        used_for=["Portos do mapa"],
    )
    info_en = {
        "title": "ANTAQ port installations (DNIT geoservices)",
        "description": "Position, type and status of port installations.",
        "used_for": ["Ports on the map"],
    }

    def fetch(self, force=False):
        self.download(WFS + "vw_antaq_portos", "portos.json", force=force)

    def process(self):
        ports = []
        for f in json.loads((self.raw_dir / "portos.json").read_text())["features"]:
            p, g = f["properties"], f["geometry"]
            if g is None:
                continue
            lon, lat = (g["coordinates"][0] if g["type"] == "MultiPoint" else g["coordinates"])[:2]
            ports.append({"code": p["Codigo_IP"], "name": " ".join(p["Nome"].split()), "type": p["Tipo"],
                          "status": p["Situacao"], "lon": round(lon, 5), "lat": round(lat, 5)})
        ports.sort(key=lambda p: (p["code"] or "", p["name"]))
        return {"vintage": "DNIT geoservices, 2026-12", "_files": ["portos.json"], "ports": ports}
