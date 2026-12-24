import pyogrio
import shapely

from ..core.geo import coords
from ..core.source import Source, SourceInfo

URL = "https://geoftp.ibge.gov.br/informacoes_ambientais/estudos_ambientais/biomas/vetores/Biomas_250mil.zip"
FILE = "Biomas_250mil.zip"
KEYS = {"Amazônia": "amazonia", "Cerrado": "cerrado", "Caatinga": "caatinga", "Mata Atlântica": "mata_atlantica",
        "Pampa": "pampa", "Pantanal": "pantanal"}
SIMPLIFY_DEG = 0.002  # about 200 m: a hex is 25 km wide


class IbgeBiomas(Source):
    info = SourceInfo(
        id="ibge_biomas",
        title="Biomas do Brasil 1:250.000",
        publisher="IBGE",
        homepage="https://www.ibge.gov.br/geociencias/informacoes-ambientais/vegetacao/15842-biomas.html",
        license="Dados abertos do IBGE (citar a fonte)",
        description="Limites dos seis biomas (edição de 2019). Cada hexágono fica com o bioma que ocupa a maior parte dele.",
        used_for=["Biomas", "Tipos de terreno"],
    )
    info_en = {
        "title": "Biomes of Brazil 1:250,000",
        "description": "Limits of the six biomes (2019 edition). Each hex takes the biome that covers most of it.",
        "used_for": ["Biomes", "Terrain types"],
    }

    def fetch(self, force=False):
        self.download(URL, FILE, force=force, expect_binary=True)

    def process(self):
        """biomes: {key: MultiPolygon coordinates in lon/lat}."""
        d = pyogrio.read_dataframe(f"/vsizip/{self.raw_dir / FILE}/lm_bioma_250.shp")
        geom = dict(zip(d["Bioma"], d.geometry))
        if set(geom) != set(KEYS):
            raise ValueError(f"ibge_biomas: unexpected biomes {sorted(geom)}")
        out = {KEYS[n]: coords(shapely.make_valid(shapely.simplify(g, SIMPLIFY_DEG))) for n, g in geom.items()}
        return {"vintage": "2019, 1:250.000", "_files": [FILE], "biomes": {k: out[k] for k in KEYS.values()}}
