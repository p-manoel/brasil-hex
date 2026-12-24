from ..core.geo import geojson_lines, geojson_rings, load_geojson
from ..core.source import Source, SourceInfo

# Pinned to a release tag so the content (and sha256) cannot change under the same URL.
TAG = "v5.1.2"
BASE = f"https://raw.githubusercontent.com/nvkelso/natural-earth-vector/{TAG}/geojson"
BBOX = (-81.0, -37.0, -27.0, 9.0)  # lon/lat window around the map rectangle


def _touches(points) -> bool:
    """True if the bounding box of `points` meets the window (a vertex test misses big shapes)."""
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    return min(xs) <= BBOX[2] and max(xs) >= BBOX[0] and min(ys) <= BBOX[3] and max(ys) >= BBOX[1]


class NaturalEarth(Source):
    info = SourceInfo(
        id="natural_earth",
        title="Natural Earth 1:10m (países, lagos, rios)",
        publisher="Natural Earth",
        homepage="https://www.naturalearthdata.com/",
        license="Domínio público",
        description="Países vizinhos (sob névoa), grandes lagos e represas e o traçado dos rios principais. Alguns rios têm nome "
        f"trocado na base e foram corrigidos à mão. Arquivos fixados na versão {TAG}.",
        used_for=["Países vizinhos", "Lagos e represas", "Rios"],
    )
    info_en = {
        "title": "Natural Earth 1:10m (countries, lakes, rivers)",
        "description": "Neighbouring countries (under fog), large lakes and reservoirs, and the course of the main rivers. A few "
        f"rivers are mislabelled in the dataset and were corrected by hand. Files are pinned to release {TAG}.",
        "used_for": ["Neighbouring countries", "Lakes and reservoirs", "Rivers"],
    }

    FILES = ["ne_10m_admin_0_countries", "ne_10m_lakes", "ne_10m_rivers_lake_centerlines"]

    def _path(self, name):
        return f"{TAG}/{name}.geojson"

    def fetch(self, force=False):
        for name in self.FILES:
            self.download(f"{BASE}/{name}.geojson", self._path(name), force=force)

    def _features(self, name):
        return load_geojson(self.raw_dir / self._path(name))

    def process(self):
        """countries and lakes: rings in lon/lat (even-odd); rivers: one entry per line."""
        countries = []
        for f in self._features("ne_10m_admin_0_countries"):
            p = f["properties"]
            if p.get("ADM0_A3") == "BRA":
                continue
            rings = [r for r in geojson_rings(f["geometry"]) if _touches(r)]
            if rings:
                countries.append({"name": p.get("NAME_PT") or p["ADMIN"], "name_en": p["ADMIN"], "rings": rings})
        lakes = []
        for f in self._features("ne_10m_lakes"):
            rings = geojson_rings(f["geometry"])
            if rings and _touches(rings[0]):
                p = f["properties"]
                lakes.append({"name": p.get("name"), "featurecla": p.get("featurecla"), "rings": rings})
        rivers = []
        for f in self._features("ne_10m_rivers_lake_centerlines"):
            if not f["geometry"]:
                continue
            p = f["properties"]
            for line in geojson_lines(f["geometry"]):
                if _touches(line):
                    rivers.append({"name": p.get("name"), "rank": int(p.get("scalerank") or 10), "featurecla": p.get("featurecla"),
                                   "line": line})
        return {
            "vintage": f"Natural Earth {TAG} (1:10m)",
            "_files": [self._path(n) for n in self.FILES],
            "countries": countries,
            "lakes": lakes,
            "rivers": rivers,
        }
