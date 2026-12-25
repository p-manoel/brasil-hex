"""Climate normals, 1970-2000 (WorldClim 2.1, 5 arc-minutes): mean temperature, the warmest and coldest months, and rain.

WorldClim interpolates weather stations with the help of satellite data and elevation, so a value is an estimate, weakest where
stations are few (the Amazon). One pixel is about 9 km wide: a peak or a deep valley inside it is averaged away. The period
ends in 2000, so today's temperatures are higher. Only four of the 19 layers of the zip are read.

The sea has no data. A coastal hex or town without a pixel of its own takes the nearest one within NEAR_KM, otherwise null.
"""

from __future__ import annotations

import numpy as np

from ..core import brgrid
from ..core.fetch import download_zip_member
from ..core.source import Source, SourceInfo
from ..core.store import load_interim
from .ibge_sedes import IbgeSedes

URL = "https://geodata.ucdavis.edu/climate/worldclim/2_1/base/wc2.1_5m_bio.zip"
LAYERS = {"temp": 1, "warm": 5, "cold": 6, "rain": 12}  # °C, °C, °C, mm a year; numbers are WorldClim's "bio" layers
WEST, SOUTH, EAST, NORTH = WINDOW = (-80, -36, -27, 8)  # covers the whole map rectangle
NEAR_KM = 30
LIMITS = {"temp": (-20, 35), "warm": (-15, 45), "cold": (-35, 30), "rain": (0, 10000)}  # the window holds the Andes; beyond this the file is misread


def member(n: int) -> str:
    return f"wc2.1_5m_bio_{n}.tif"


class WorldClim(Source):
    info = SourceInfo(
        id="worldclim",
        title="WorldClim 2.1, médias climáticas de 1970 a 2000",
        publisher="WorldClim (Fick e Hijmans, 2017)",
        homepage="https://www.worldclim.org/data/worldclim21.html",
        license="Uso não comercial, sem redistribuição",
        description="Temperatura e chuva médias de 1970 a 2000, estimadas a partir de estações meteorológicas em quadros de cerca de 9 km. "
        "Onde há poucas estações, como na Amazônia, a estimativa é menos segura.",
        used_for=["Temperatura média", "Chuva por ano"],
    )
    info_en = {
        "title": "WorldClim 2.1, climate averages for 1970 to 2000",
        "description": "Average temperature and rain for 1970 to 2000, estimated from weather stations in squares of about 9 km. "
        "Where stations are few, as in the Amazon, the estimate is less certain.",
        "used_for": ["Mean temperature", "Rain per year"],
    }
    requires = ["ibge_sedes"]

    def fetch(self, force=False):
        IbgeSedes().fetch()
        for n in LAYERS.values():
            download_zip_member(self.id, URL, member(n), member(n), force=force)

    def process(self):
        """cells: per hex of the frozen grid, the mean of its pixels; muni: the pixel of each municipality's seat."""
        import rasterio
        from rasterio.windows import from_bounds
        from shapely import STRtree, points

        layers = {}
        for key, n in LAYERS.items():
            with rasterio.open(self.raw_dir / member(n)) as src:
                win = from_bounds(*WINDOW, src.transform).round_offsets().round_lengths()
                z, t = src.read(1, window=win, masked=True), src.window_transform(win)
            layers[key] = z.astype(float).filled(np.nan)
        known = ~np.isnan(layers["temp"])
        for key, z in layers.items():
            lo, hi = LIMITS[key]
            if (np.isnan(z) == known).any() or not (lo <= np.nanmin(z) and np.nanmax(z) <= hi):
                raise ValueError(f"worldclim: layer {key!r} does not cover the same land, or is out of {lo}..{hi}")
        lon, lat = np.meshgrid(t.c + (np.arange(known.shape[1]) + 0.5) * t.a, t.f + (np.arange(known.shape[0]) + 0.5) * t.e)
        x, y = brgrid.to_map(lon[known], lat[known])
        tree, size = STRtree(points(x, y)), brgrid.GRID.size
        cell = brgrid.cells_at(x, y)
        inside = cell >= 0
        n = np.bincount(cell[inside], minlength=size)

        def nearest(px, py):
            """(is a pixel within NEAR_KM, its index); the map is drawn in km."""
            (at, k), far = tree.query_nearest(points(px, py), return_distance=True, all_matches=False)
            return far[np.argsort(at)] <= NEAR_KM, k[np.argsort(at)]

        near, k = nearest(*brgrid.centers())
        seats = load_interim("ibge_sedes")
        codes = sorted(seats)
        seat_near, seat_k = nearest(*brgrid.to_map(*np.array([seats[c] for c in codes], float).T))
        cells, towns = {}, {}
        for key, z in layers.items():
            v = z[known]
            with np.errstate(invalid="ignore", divide="ignore"):
                mean = np.bincount(cell[inside], v[inside], minlength=size) / n
            mean = np.where(n > 0, mean, np.where(near, v[k], np.nan))
            digits = 0 if key == "rain" else 1
            as_list = lambda a: [None if np.isnan(q) else int(round(q)) if digits == 0 else round(float(q), 1) for q in a]
            cells[key], towns[key] = as_list(mean), as_list(np.where(seat_near, v[seat_k], np.nan))
        return {"vintage": "WorldClim 2.1, 1970-2000", "_files": [member(i) for i in LAYERS.values()], "years": [1970, 2000], "gridId": brgrid.GRID_ID,
                "cells": cells, "muni": {c: {key: towns[key][i] for key in LAYERS} for i, c in enumerate(codes)}}
