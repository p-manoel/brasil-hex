import shapely

from ..core.geo import coords, load_geojson
from ..core.source import Source, SourceInfo

URL = (
    "https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR"
    "?formato=application/vnd.geo%2Bjson&qualidade=intermediaria&intrarregiao=municipio"
)
FILE = "municipios_v3_intermediaria.geojson"
UNITS = 5570  # v3 predates 5101837 Boa Esperança do Norte, like the Censo and GDP tables
VITORIA = "3205309"  # its polygon includes Trindade and Martim Vaz, 1,100 km offshore
TRINDADE_LON = -38.0  # everything of Vitória east of this is those islands


class IbgeMalhas(Source):
    info = SourceInfo(
        id="ibge_malhas",
        title="Malha municipal (API de malhas v3)",
        publisher="IBGE",
        homepage="https://servicodados.ibge.gov.br/api/docs/malhas?versao=3",
        license="Dados abertos do IBGE (citar a fonte)",
        description="Limites dos 5.570 municípios em qualidade intermediária. Cada hexágono recebe a área exata de cada "
        "município dentro dele. As ilhas de Trindade e Martim Vaz, parte de Vitória (ES), ficam fora do mapa.",
        used_for=["Hexágonos de cada município", "Fronteiras estaduais", "Pesos por área"],
    )
    info_en = {
        "title": "Municipal boundaries (boundaries API v3)",
        "description": "Boundaries of the 5,570 municipalities at intermediate quality. Each hex gets the exact area of every "
        "municipality inside it. The islands of Trindade and Martim Vaz, part of Vitória (ES), are left off the map.",
        "used_for": ["Hexes of each municipality", "State borders", "Area weights"],
    }

    def fetch(self, force=False):
        self.download(URL, FILE, force=force, headers={"Accept-Encoding": "identity"})

    def process(self):
        """muni: {code: MultiPolygon coordinates in lon/lat (SIRGAS 2000)}."""
        muni = {}
        for f in load_geojson(self.raw_dir / FILE):
            code = str(f["properties"]["codarea"])
            geom = shapely.make_valid(shapely.geometry.shape(f["geometry"]))
            if code == VITORIA:
                geom = shapely.intersection(geom, shapely.box(-60, -40, TRINDADE_LON, 10))
            muni[code] = coords(geom)
        if len(muni) != UNITS:
            raise ValueError(f"ibge_malhas: {len(muni)} municipalities, expected {UNITS}")
        return {"vintage": "Malha v3, 5.570 municípios", "_files": [FILE], "muni": dict(sorted(muni.items()))}
