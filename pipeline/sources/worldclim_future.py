"""Climate projected for 2041-2060 against 1970-2000 (WorldClim CMIP6, 10 arc-minutes, scenario SSP2-4.5): the change, and how far the models agree.

SSP2-4.5 is a middle path: emissions stay near today's until about 2050 and then fall. Every global model WorldClim offers for it is used (24), each compared
with WorldClim's own 1970-2000 climate, which the models were calibrated to. A value is the MEDIAN of the models, not a forecast for a given year.

temp, warm  change in °C of the yearly mean and of the afternoons of the hottest month
rain, dry   change in % of the year's rain and of the rain of the driest three months. `dry` is unknown where those months had under DRY_MM: a few
            millimetres more or less there would read as a huge percentage
agree       share of the models, 0..1, whose change in the year's rain has the sign of the median: near 0.5, the models do not say whether it will rain more or less

Only four of the 19 layers, inside a window around Brazil, are kept of each model's file. One pixel is about 18 km wide.
"""

from __future__ import annotations

import tempfile
from pathlib import Path

import numpy as np

from ..core import brgrid, fetch
from ..core.fetch import download_zip_member
from ..core.source import Source, SourceInfo
from ..core.store import load_interim
from .ibge_sedes import IbgeSedes
from .worldclim import NEAR_KM, WINDOW

SCENARIO, YEARS, DRY_MM = "ssp245", [2041, 2060], 30
MODELS = ("ACCESS-CM2 ACCESS-ESM1-5 AWI-CM-1-1-MR CMCC-ESM2 CNRM-CM6-1-HR CNRM-CM6-1 CNRM-ESM2-1 CanESM5-CanOE CanESM5 EC-Earth3-Veg-LR EC-Earth3-Veg FIO-ESM-2-0 GISS-E2-1-G "
          "GISS-E2-1-H HadGEM3-GC31-LL INM-CM4-8 INM-CM5-0 IPSL-CM6A-LR MIROC-ES2L MIROC6 MPI-ESM1-2-HR MPI-ESM1-2-LR MRI-ESM2-0 UKESM1-0-LL").split()
URL = f"https://geodata.ucdavis.edu/cmip6/10m/{{0}}/{SCENARIO}/wc2.1_10m_bioc_{{0}}_{SCENARIO}_{YEARS[0]}-{YEARS[1]}.tif"
BASE = "https://geodata.ucdavis.edu/climate/worldclim/2_1/base/wc2.1_10m_bio.zip"
LAYERS = {"temp": 1, "warm": 5, "rain": 12, "dry": 17}  # numbers of WorldClim's "bio" layers


def layer(path: Path, band: int):
    """(values inside the window, NaN at sea; the window's transform)."""
    import rasterio
    from rasterio.windows import from_bounds

    with rasterio.open(path) as src:
        win = from_bounds(*WINDOW, src.transform).round_offsets().round_lengths()
        return src.read(band, window=win, masked=True).astype("float32").filled(np.nan), src.window_transform(win)


def changes(base: dict, models: list[dict]) -> dict:
    """{key: array} of the medians and `agree`, from one {layer: array} for the present and one for each model."""
    out = {}
    for k in LAYERS:
        stack = np.stack([m[k] for m in models])
        with np.errstate(invalid="ignore", divide="ignore"):
            diff = stack - base[k] if k in ("temp", "warm") else (stack / base[k] - 1) * 100
        out[k] = np.median(diff, axis=0)
        if k == "rain":
            out["agree"] = np.where(np.isnan(out[k]), np.nan, (np.sign(diff) == np.sign(out[k])).mean(axis=0))
    out["dry"] = np.where(base["dry"] >= DRY_MM, out["dry"], np.nan)
    return out


class WorldClimFuture(Source):
    info = SourceInfo(
        id="worldclim_future",
        title="WorldClim CMIP6, clima projetado para 2041 a 2060",
        publisher="WorldClim, com os modelos do CMIP6",
        homepage="https://www.worldclim.org/data/cmip6/cmip6climate.html",
        license="Uso não comercial, sem redistribuição",
        description="Mudança de temperatura e chuva entre 1970–2000 e 2041–2060 num cenário intermediário de emissões (SSP2-4.5): a mediana de 24 modelos do clima global. É uma projeção, e não uma previsão.",
        used_for=["Calor projetado", "Chuva projetada"],
    )
    info_en = {
        "title": "WorldClim CMIP6, climate projected for 2041 to 2060",
        "description": "Change in temperature and rain from 1970–2000 to 2041–2060 under a middle emissions scenario (SSP2-4.5): the median of 24 global climate models. It is a projection, not a forecast.",
        "used_for": ["Projected heat", "Projected rain"],
    }
    requires = ["ibge_sedes"]

    def fetch(self, force=False):
        IbgeSedes().fetch()
        for n in LAYERS.values():
            download_zip_member(self.id, BASE, f"wc2.1_10m_bio_{n}.tif", f"wc2.1_10m_bio_{n}.tif", force=force)
        for model in MODELS:
            url = URL.format(model)

            def write(tmp: Path, url=url):
                with tempfile.TemporaryDirectory() as folder:
                    whole = Path(folder) / "model.tif"
                    fetch._fetch_to(url, whole, 600, None, True)
                    with open(tmp, "wb") as out:
                        np.savez_compressed(out, **{k: layer(whole, n)[0] for k, n in LAYERS.items()})

            fetch.save_with(self.id, url, f"{model}.npz", write, force=force, extra={"partial": f"layers {list(LAYERS.values())} inside {WINDOW}"})

    def process(self):
        from shapely import STRtree, points

        base = {}
        for k, n in LAYERS.items():
            base[k], t = layer(self.raw_dir / f"wc2.1_10m_bio_{n}.tif", 1)
        models = [dict(np.load(self.raw_dir / f"{m}.npz")) for m in MODELS]
        got = changes(base, models)
        known = ~np.isnan(got["temp"]) & ~np.isnan(got["rain"])
        if not (0.5 < np.nanmin(got["temp"][known]) and np.nanmax(got["temp"][known]) < 6):
            raise ValueError("worldclim_future: a warming outside 0.5..6 °C: the files are misread")
        lon, lat = np.meshgrid(t.c + (np.arange(known.shape[1]) + 0.5) * t.a, t.f + (np.arange(known.shape[0]) + 0.5) * t.e)
        tree = STRtree(points(*brgrid.to_map(lon[known], lat[known])))

        def at(px, py):
            """Values of the pixel nearest to each point, None beyond NEAR_KM; the map is drawn in km."""
            (i, k), far = tree.query_nearest(points(px, py), return_distance=True, all_matches=False)
            k, near = k[np.argsort(i)], far[np.argsort(i)] <= NEAR_KM
            digits = {"temp": 2, "warm": 2, "agree": 2}
            return {key: [round(float(v), digits.get(key, 1)) if ok and v == v else None for v, ok in zip(z[known][k], near)] for key, z in got.items()}

        seats = load_interim("ibge_sedes")
        codes = sorted(seats)
        towns = at(*brgrid.to_map(*np.array([seats[c] for c in codes], float).T))
        return {"vintage": "WorldClim CMIP6, SSP2-4.5, 2041-2060", "_files": [*(f"wc2.1_10m_bio_{n}.tif" for n in LAYERS.values()), *(f"{m}.npz" for m in MODELS)],
                "years": YEARS, "base": [1970, 2000], "scenario": "SSP2-4.5", "models": len(MODELS), "gridId": brgrid.GRID_ID,
                "cells": at(*brgrid.centers()), "muni": {c: {k: v[i] for k, v in towns.items()} for i, c in enumerate(codes)}}
