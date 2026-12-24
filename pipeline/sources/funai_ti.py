"""FUNAI: polygons of Indigenous Lands."""

from __future__ import annotations

import geopandas as gpd

from ..core.source import Source, SourceInfo
from ._resource_util import rings, shapefile

# Use exactly this query: the server refuses most other parameter combinations.
URL = ("https://geoserver.funai.gov.br/geoserver/Funai/ows?service=WFS&version=1.0.0&request=GetFeature"
       "&typeName=Funai%3Atis_poligonais&maxFeatures=10000&outputFormat=SHAPE-ZIP")
# Stages of recognition in which the limits are established; lands still under study are left out.
PHASES = ("Delimitada", "Declarada", "Homologada", "Regularizada", "Encaminhada RI")


class FunaiTi(Source):
    info = SourceInfo(
        id="funai_ti",
        title="Terras Indígenas",
        publisher="FUNAI (Fundação Nacional dos Povos Indígenas)",
        homepage="https://www.gov.br/funai/pt-br/atuacao/terras-indigenas/geoprocessamento-e-mapas",
        license="Dados abertos do governo federal",
        description=f"Terras Indígenas com limites definidos ({', '.join(PHASES)}).",
        used_for=["Áreas protegidas"],
    )
    info_en = {
        "title": "FUNAI, Indigenous Lands",
        "description": f"Indigenous Lands with established limits ({', '.join(PHASES)}).",
        "used_for": ["Protected areas"],
    }

    def fetch(self, force=False):
        self.download(URL, "tis_poligonais.zip", force=force)

    def process(self):
        df = gpd.read_file(shapefile(self.raw_dir / "tis_poligonais.zip"))
        keep = df[df["fase_ti"].isin(PHASES)]
        print(f"    phases {df['fase_ti'].value_counts().to_dict()}")
        units = [{"name": " ".join(str(r["terrai_nom"]).split()), "phase": r["fase_ti"], "polys": rings(r.geometry)}
                 for _, r in keep.iterrows() if r.geometry is not None]
        units.sort(key=lambda u: u["name"])
        return {"vintage": "FUNAI, 2026-12", "_files": ["tis_poligonais.zip"], "units": units}
