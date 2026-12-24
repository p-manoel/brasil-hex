import numpy as np

from ..core import brgrid
from ..core.fetch import save_with
from ..core.source import Source, SourceInfo

URL = (
    "https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/60s/60s_surface_elev_gtif/"
    "ETOPO_2022_v1_60s_N90W180_surface.tif"
)
WEST, SOUTH, EAST, NORTH = WINDOW = (-80, -36, -27, 8)  # covers the whole map rectangle
FILE = "etopo2022_60s_w80_s36_e27_n8.tif"


class Etopo(Source):
    info = SourceInfo(
        id="etopo",
        title="ETOPO 2022, modelo global de relevo de 1 minuto de arco",
        publisher="NOAA National Centers for Environmental Information",
        homepage="https://www.ncei.noaa.gov/products/etopo-global-relief-model",
        license="Domínio público (governo dos EUA)",
        description="Altitude da terra e profundidade do mar a cada 1,8 km, cerca de 163 pontos por hexágono. O relevo sai da "
        "diferença entre os pontos altos e baixos dentro do hexágono. Picos estreitos aparecem mais baixos do que são.",
        used_for=["Relevo", "Altitude", "Profundidade do mar"],
    )
    info_en = {
        "title": "ETOPO 2022, 1 arc-minute global relief model",
        "description": "Land elevation and sea depth every 1.8 km, about 163 points per hex. Relief comes from the gap between "
        "the high and low points inside the hex. Narrow summits read lower than they are.",
        "used_for": ["Relief", "Elevation", "Sea depth"],
    }

    def fetch(self, force=False):
        def write(tmp):
            import rasterio
            from rasterio.windows import from_bounds

            with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"), rasterio.open("/vsicurl/" + URL) as src:
                win = from_bounds(*WINDOW, src.transform).round_offsets().round_lengths()
                data = src.read(1, window=win)
                profile = dict(driver="GTiff", height=data.shape[0], width=data.shape[1], count=1, dtype="float32", crs=src.crs,
                               transform=src.window_transform(win), compress="deflate", predictor=3)
            with rasterio.open(tmp, "w", **profile) as dst:
                dst.write(data.astype("float32"), 1)

        save_with(self.id, URL, FILE, write, force=force, note=f" (window {WINDOW})",
                  extra={"partial": f"raster window west/south/east/north {WINDOW}, re-encoded"})

    def process(self):
        """Statistics per hex of the frozen grid (8 million points do not belong in a JSON).

        Lists over all cells. Land samples are those at or above sea level: n_land, mean, max, p5, p95 (null without any).
        Sea samples: n_sea, depth (their mean, null without any).
        """
        import rasterio

        with rasterio.open(self.raw_dir / FILE) as src:
            z = src.read(1).astype(float)
            t = src.transform
        lon = t.c + (np.arange(z.shape[1]) + 0.5) * t.a
        lat = t.f + (np.arange(z.shape[0]) + 0.5) * t.e
        lon, lat = np.meshgrid(lon, lat)
        cell = brgrid.cells_at(*brgrid.to_map(lon.ravel(), lat.ravel()))
        z = z.ravel()
        ok = cell >= 0
        cell, z = cell[ok], z[ok]
        size = brgrid.GRID.size

        land = z >= 0
        n_sea = np.bincount(cell[~land], minlength=size)
        depth = np.bincount(cell[~land], z[~land], minlength=size)
        c, v = cell[land], z[land]
        order = np.lexsort((v, c))
        c, v = c[order], v[order]
        n = np.bincount(c, minlength=size)
        end = np.cumsum(n)
        start = end - n
        total = np.bincount(c, v, minlength=size)

        def at(p):  # nearest-rank percentile of each hex's sorted samples
            return v[np.minimum(start + np.round((n - 1).clip(0) * p).astype(int), len(v) - 1)]

        def column(values, count, digits=1):
            return [round(float(a), digits) if k else None for a, k in zip(values, count)]

        with np.errstate(divide="ignore", invalid="ignore"):
            return {
                "vintage": "ETOPO 2022 v1, 60\"", "_files": [FILE], "gridId": brgrid.GRID_ID,
                "n_land": n.tolist(), "n_sea": n_sea.tolist(),
                "mean": column(total / n, n), "max": column(at(1.0), n), "p5": column(at(0.05), n), "p95": column(at(0.95), n),
                "depth": column(depth / n_sea, n_sea),
            }


class CopernicusNoronha(Source):
    """ETOPO gives Fernando de Noronha a false 2,003 m peak (sea-floor soundings interpolated over a 17 km² island)."""

    info = SourceInfo(
        id="copernicus_dem",
        title="Copernicus DEM GLO-90, quadrícula de Fernando de Noronha",
        publisher="ESA / Copernicus",
        homepage="https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM",
        license="Uso livre com atribuição: © DLR e.V. 2010-2014 e © Airbus Defence and Space GmbH 2014-2018, fornecido pelo COPERNICUS "
        "(União Europeia e ESA)",
        description="Altitude a cada 90 m, usada só em Fernando de Noronha, onde o ETOPO erra por mais de mil metros.",
        used_for=["Relevo de Fernando de Noronha"],
    )
    info_en = {
        "title": "Copernicus DEM GLO-90, Fernando de Noronha tile",
        "description": "Elevation every 90 m, used only on Fernando de Noronha, where ETOPO is off by more than a thousand metres.",
        "used_for": ["Relief of Fernando de Noronha"],
    }
    NAME = "Copernicus_DSM_COG_30_S04_00_W033_00_DEM"
    BBOX = (-32.50, -3.92, -32.35, -3.78)

    def fetch(self, force=False):
        url = f"https://copernicus-dem-90m.s3.amazonaws.com/{self.NAME}/{self.NAME}.tif"
        self.download(url, f"{self.NAME}.tif", force=force, expect_binary=True)

    def process(self):
        """noronha: land statistics (m) of the samples above sea level, same keys as etopo."""
        import rasterio
        from rasterio.windows import from_bounds

        with rasterio.open(self.raw_dir / f"{self.NAME}.tif") as src:
            z = src.read(1, window=from_bounds(*self.BBOX, src.transform).round_offsets().round_lengths()).astype(float)
        z = np.sort(z[z > 0])
        at = lambda p: round(float(z[round((len(z) - 1) * p)]), 1)
        stats = {"n_land": len(z), "mean": round(float(z.mean()), 1), "max": at(1), "p5": at(0.05), "p95": at(0.95)}
        return {"vintage": "2021", "_files": [f"{self.NAME}.tif"], "noronha": stats}
