"""ICMBio: polygons of the federal conservation units."""

from __future__ import annotations

import geopandas as gpd

from ..core.source import Source, SourceInfo
from ._resource_util import rings, shapefile

FILE = "limite_ucs_federais_22122026.zip"  # the date in the name changes with each release
URL = ("https://www.gov.br/icmbio/pt-br/dados-icmbio/dados_geoespaciais/"
       "mapa-tematico-e-dados-geoestatisticos-das-unidades-de-conservacao-federais/" + FILE)


class IcmbioUcs(Source):
    info = SourceInfo(
        id="icmbio_ucs",
        title="Limites das unidades de conservação federais",
        publisher="ICMBio",
        homepage="https://www.gov.br/icmbio/pt-br/dados-icmbio/dados_geoespaciais",
        license="Dados abertos do governo federal",
        description="Só unidades federais; as estaduais e municipais não entram.",
        used_for=["Áreas protegidas", "Maravilhas naturais"],
    )
    info_en = {
        "title": "ICMBio, limits of federal conservation units",
        "description": "Federal units only; state and municipal units are not included.",
        "used_for": ["Protected areas", "Natural wonders"],
    }

    def fetch(self, force=False):
        self.download(URL, FILE, force=force, expect_binary=True)

    def process(self):
        df = gpd.read_file(shapefile(self.raw_dir / FILE))
        units = [{"name": " ".join(str(r["nome_uc"]).split()), "category": r["categoria"], "group": r["grupo"],
                  "polys": rings(r.geometry)} for _, r in df.iterrows() if r.geometry is not None]
        units.sort(key=lambda u: u["name"])
        return {"vintage": "ICMBio 2026-12-22", "_files": [FILE], "units": units}
