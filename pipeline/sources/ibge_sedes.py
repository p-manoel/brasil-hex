"""IBGE localities 2022: the point of every municipal seat."""

from __future__ import annotations

import pyogrio

from ..core.source import Source, SourceInfo

URL = (
    "https://geoftp.ibge.gov.br/organizacao_do_territorio/estrutura_territorial/localidades/"
    "Localidades_do_Brasil/2022/Localidades_Brasil_shp.zip"
)
FILE = "Localidades_Brasil_shp.zip"
SEATS = ("Sede Municipal", "Capital Federal")
NORONHA = "Distrito Estadual de Fernando de Noronha"  # a state district: not filed as a municipal seat


class IbgeSedes(Source):
    info = SourceInfo(
        id="ibge_sedes",
        title="Localidades do Brasil 2022 (sedes municipais)",
        publisher="IBGE",
        homepage="https://www.ibge.gov.br/geociencias/organizacao-do-territorio/estrutura-territorial.html",
        license="Dados abertos do IBGE (citar a fonte)",
        description="Coordenadas da sede de cada município.",
        used_for=["Posição das cidades no mapa"],
    )
    info_en = {
        "title": "Localities of Brazil 2022 (municipal seats)",
        "description": "Coordinates of every municipal seat.",
        "used_for": ["City positions on the map"],
    }

    def fetch(self, force=False):
        self.download(URL, FILE, force=force, expect_binary=True)

    def process(self):
        meta, _, _, data = pyogrio.raw.read(f"/vsizip/{self.raw_dir / FILE}", read_geometry=False)
        col = dict(zip(meta["fields"], data))
        seats = {}
        for code, kind, sub, lon, lat in zip(
            col["CD_MUN"], col["CT_LOCALID"], col["SCT_LOCALI"], col["LONG_LOCAL"], col["LAT_LOCALI"]
        ):
            if sub in SEATS or kind == NORONHA:
                if code in seats:
                    raise ValueError(f"two seats for {code}")
                seats[str(code)] = [round(float(lon), 5), round(float(lat), 5)]
        return {"vintage": "Localidades do Brasil 2022", "_files": [FILE], **dict(sorted(seats.items()))}
