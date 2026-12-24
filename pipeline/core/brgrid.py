"""The frozen Brazil grid. Every pipeline module must use this; never build another projection or grid.

Projection: ellipsoidal Lambert azimuthal equal-area centred on 13S 54W (worst angular distortion in Brazil: 2 degrees).
Map space: km, origin top-left, y DOWN, like the original project. Changing any constant here invalidates v2 save games,
so bump GRID_ID if you ever do.
"""

from __future__ import annotations

import numpy as np
import pyproj

from .hexgrid import HexGrid

GRID_ID = "br-laea-13s54w-w25-v1"
PROJ4 = "+proj=laea +lat_0=-13 +lon_0=-54 +x_0=0 +y_0=0 +ellps=GRS80 +units=m +no_defs"
IBGE_ALBERS = "+proj=aea +lat_0=-12 +lon_0=-54 +lat_1=-2 +lat_2=-22 +x_0=5000000 +y_0=10000000 +ellps=GRS80 +units=m +no_defs"

WIDTH_HEX = 25.0  # km, flat to flat
RADIUS = WIDTH_HEX / 3**0.5  # 14.4338 km circumradius; hex area 541.27 km2
MIN_X, MAX_Y = -2200.0, 2010.0  # km in LAEA: just outside the mainland (x -2198..2111, y -2285..2005)
MARGIN = 150.0  # west, north and south; the east side is wider so Fernando de Noronha keeps its true position
WIDTH, HEIGHT = 4800.0, 4595.0
GRID = HexGrid.covering(WIDTH, HEIGHT, RADIUS)
HEX_KM2 = 1.5 * 3**0.5 * RADIUS**2

_FWD = pyproj.Transformer.from_crs("EPSG:4674", PROJ4, always_xy=True)
_FROM_ALBERS = pyproj.Transformer.from_crs(IBGE_ALBERS, PROJ4, always_xy=True)


def _to_map(x_m, y_m):
    return np.asarray(x_m) / 1000 - MIN_X + MARGIN, MAX_Y + MARGIN - np.asarray(y_m) / 1000


def to_map(lon, lat):
    """lon/lat (scalars or arrays; SIRGAS 2000 or WGS84) -> map km (x, y)."""
    return _to_map(*_FWD.transform(lon, lat))


def albers_to_map(e, n):
    """IBGE statistical-grid Albers metres -> map km."""
    return _to_map(*_FROM_ALBERS.transform(e, n))


def to_lonlat(x, y):
    """Map km -> lon/lat."""
    return _FWD.transform((np.asarray(x) + MIN_X - MARGIN) * 1000, (MAX_Y + MARGIN - np.asarray(y)) * 1000, direction="INVERSE")


def cells_at(x, y):
    """Vectorised HexGrid.cell_at: int64 array of cell indices, -1 outside the grid."""
    x, y = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(y, float))
    q, r = (3**0.5 / 3 * x - y / 3) / RADIUS, (2 / 3 * y) / RADIUS
    s = -q - r
    rq, rr, rs = np.floor(q + 0.5), np.floor(r + 0.5), np.floor(s + 0.5)
    dq, dr, ds = abs(rq - q), abs(rr - r), abs(rs - s)
    fix_q = (dq > ds) & (dq > dr)
    fix_r = ~fix_q & (ds <= dr)
    rq = np.where(fix_q, -rs - rr, rq)
    rr = np.where(fix_r, -rq - rs, rr)
    row = rr.astype(np.int64)
    col = rq.astype(np.int64) + (row - (row & 1)) // 2
    ok = (col >= 0) & (col < GRID.cols) & (row >= 0) & (row < GRID.rows)
    return np.where(ok, row * GRID.cols + col, -1)


def centers():
    """(x, y) arrays of all cell centres in map km."""
    i = np.arange(GRID.size)
    col, row = i % GRID.cols, i // GRID.cols
    return 3**0.5 * RADIUS * (col + 0.5 * (row & 1)), 1.5 * RADIUS * row
