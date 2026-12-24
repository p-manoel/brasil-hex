"""ANM SIGMINE: mining concessions (a right to mine, not proof of mining), from the public ArcGIS service."""

from __future__ import annotations

import json
import urllib.parse

from shapely.geometry import Polygon

from ..core.source import Source, SourceInfo
from ._resource_util import request_to

BASE = "https://geo.anm.gov.br/arcgis/rest/services/SIGMINE/dados_anm/FeatureServer/0/query?"
PAGE = 2000


def _url(offset):
    return BASE + urllib.parse.urlencode({
        "where": "FASE='CONCESSÃO DE LAVRA'", "outFields": "PROCESSO,SUBS,AREA_HA,UF",  # the holder is not read
        "returnGeometry": "true", "outSR": 4674, "geometryPrecision": 3, "maxAllowableOffset": 0.01,
        "orderByFields": "OBJECTID", "resultOffset": offset, "resultRecordCount": PAGE, "f": "json"})


class AnmMines(Source):
    info = SourceInfo(
        id="anm_mines",
        title="SIGMINE, concessões de lavra",
        publisher="ANM (Agência Nacional de Mineração)",
        homepage="https://geo.anm.gov.br/",
        license="Dados abertos do governo federal",
        description="Concessões de lavra por substância. A concessão é um direito de minerar, não prova de produção; aqui só indica em "
        "que ponto de um município produtor fica o ícone da mina.",
        used_for=["Recursos minerais"],
    )
    info_en = {
        "title": "ANM SIGMINE, mining concessions",
        "description": "Concessions (lavra) by substance. A concession is a right to mine, not proof of production; "
        "here it only says where in a producing municipality a mine icon stands.",
        "used_for": ["Mineral resources"],
    }

    def fetch(self, force=False):
        offset = 0
        while offset < 100_000:
            path = request_to(self, _url(offset), f"lavra_{offset:06d}.json", force=force)
            d = json.loads(path.read_text())
            if "error" in d:
                self.discard(path.name)
                raise ValueError(f"SIGMINE: {d['error']}")
            if not d.get("exceededTransferLimit") and len(d["features"]) < PAGE:
                return
            offset += len(d["features"])

    def process(self):
        out, files = [], []
        for path in sorted(self.raw_dir.glob("lavra_*.json")):
            files.append(path.name)
            for f in json.loads(path.read_text())["features"]:
                ring = max((f.get("geometry") or {}).get("rings", []), key=len, default=None)
                if not ring:
                    continue
                poly = Polygon(ring) if len(ring) >= 4 else None
                p = poly.representative_point() if poly is not None and poly.is_valid and not poly.is_empty else None
                lon, lat = (p.x, p.y) if p is not None else ring[0][:2]
                a = f["attributes"]
                out.append([a["PROCESSO"], a["SUBS"], round(a["AREA_HA"] or 0, 1), round(lon, 3), round(lat, 3)])
        out.sort()
        print(f"    {len(out)} concessions")
        return {"vintage": "SIGMINE, 2026-12", "_files": files, "concessions": out}
