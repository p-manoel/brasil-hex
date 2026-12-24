"""Geometry helpers on top of the frozen grid (core/brgrid.py).

Everything on the map lives in "map km": the Lambert equal-area plane of brgrid, origin top-left, y pointing *down*
like screen coordinates. Areas measured there are true areas, so weights are plain polygon intersections (shapely).
"""

from __future__ import annotations

import json
from collections import defaultdict
from typing import Iterable

import numpy as np
import shapely

from . import brgrid

# --- shapely on the map -----------------------------------------------------------------------------------------------


def to_map_geoms(geoms) -> np.ndarray:
    """lon/lat geometries (one or an array) -> the same geometries in map km."""
    return shapely.transform(geoms, lambda c: np.column_stack(brgrid.to_map(c[:, 0], c[:, 1])))


def albers_to_map_geoms(geoms) -> np.ndarray:
    """IBGE statistical-grid Albers metres -> map km."""
    return shapely.transform(geoms, lambda c: np.column_stack(brgrid.albers_to_map(c[:, 0], c[:, 1])))


def hex_polygons(cells=None) -> np.ndarray:
    """Array of hexagon polygons (map km) for the given cells, or for the whole grid."""
    x, y = brgrid.centers()
    if cells is not None:
        x, y = x[cells], y[cells]
    a = np.radians(60 * np.arange(6) - 30)
    rings = np.stack([x[:, None] + brgrid.RADIUS * np.cos(a), y[:, None] + brgrid.RADIUS * np.sin(a)], axis=-1)
    return shapely.polygons(rings)


def multipolygon(polys: list) -> shapely.Geometry:
    """GeoJSON MultiPolygon coordinates ([[outer, hole...], ...]) -> a valid shapely geometry."""
    return only_polygons(shapely.make_valid(shapely.MultiPolygon([(p[0], p[1:]) for p in polys])))


def coords(geom, digits: int = 4) -> list:
    """The reverse of multipolygon(): nested, rounded lists ready for an interim."""
    out = []
    for p in shapely.get_parts(only_polygons(geom)):
        rings = [p.exterior, *p.interiors]
        out.append([np.round(shapely.get_coordinates(r), digits).tolist() for r in rings])
    return out


def only_polygons(geom) -> shapely.Geometry:
    """Drop the stray lines and points that intersections and make_valid leave behind."""
    if geom.geom_type in ("Polygon", "MultiPolygon"):
        return geom
    return shapely.union_all([g for g in shapely.get_parts(geom) if g.geom_type in ("Polygon", "MultiPolygon")])


def overlaps(a: np.ndarray, b: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Every pair (i, j) of polygons that share area, with the shared km²: exact intersections, sorted by (i, j)."""
    j, i = shapely.STRtree(a).query(b, predicate="intersects")
    order = np.lexsort((j, i))
    i, j = i[order], j[order]
    shapely.prepare(a)
    inside = shapely.contains_properly(a[i], b[j])  # most small cells sit inside one polygon: skip the overlay
    area = np.where(inside, shapely.area(b)[j], 0.0)
    cut = np.flatnonzero(~inside)
    area[cut] = shapely.area(shapely.intersection(a[i[cut]], b[j[cut]]))
    keep = area > 1e-9
    return i[keep], j[keep], area[keep]


# --- plain-Python helpers kept from the original ----------------------------------------------------------------------


class MapProjection:
    """lon/lat -> map km. A callable face of brgrid for builders that work point by point."""

    def __init__(self, min_x: float = brgrid.MIN_X, max_y: float = brgrid.MAX_Y, margin: float = brgrid.MARGIN, **_):
        if (min_x, max_y, margin) != (brgrid.MIN_X, brgrid.MAX_Y, brgrid.MARGIN):
            raise ValueError("this projection is not the frozen Brazil grid (core/brgrid.py)")

    def __call__(self, lon: float, lat: float) -> tuple[float, float]:
        x, y = brgrid.to_map(lon, lat)
        return float(x), float(y)

    def inverse(self, x: float, y: float) -> tuple[float, float]:
        lon, lat = brgrid.to_lonlat(x, y)
        return float(lon), float(lat)

    def to_dict(self) -> dict:
        return {"proj4": brgrid.PROJ4, "min_x": brgrid.MIN_X, "max_y": brgrid.MAX_Y, "margin": brgrid.MARGIN}


def ring_contains(ring: list[tuple[float, float]], x: float, y: float) -> bool:
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


class Shape:
    """A (multi)polygon as a bag of rings; even-odd rule handles holes."""

    def __init__(self, rings: Iterable[list[tuple[float, float]]]):
        self.rings = [r for r in rings if len(r) >= 3]
        xs = [p[0] for r in self.rings for p in r] or [0]
        ys = [p[1] for r in self.rings for p in r] or [0]
        self.bbox = (min(xs), min(ys), max(xs), max(ys))

    def contains(self, x: float, y: float) -> bool:
        x0, y0, x1, y1 = self.bbox
        if x < x0 or x > x1 or y < y0 or y > y1:
            return False
        inside = False
        for r in self.rings:
            if ring_contains(r, x, y):
                inside = not inside
        return inside


class ShapeIndex:
    """Bucket shapes by coarse grid square so point lookups only test a few shapes."""

    def __init__(self, shapes: list[Shape], cell_km: float = 100.0):
        self.shapes = shapes
        self.cell = cell_km
        self.buckets: dict[tuple[int, int], list[int]] = defaultdict(list)
        for k, s in enumerate(shapes):
            x0, y0, x1, y1 = s.bbox
            for gx in range(int(x0 // cell_km), int(x1 // cell_km) + 1):
                for gy in range(int(y0 // cell_km), int(y1 // cell_km) + 1):
                    self.buckets[(gx, gy)].append(k)

    def locate(self, x: float, y: float) -> int:
        for k in self.buckets.get((int(x // self.cell), int(y // self.cell)), ()):
            if self.shapes[k].contains(x, y):
                return k
        return -1


def geojson_rings(geom: dict) -> list[list[tuple[float, float]]]:
    t, c = geom["type"], geom["coordinates"]
    polys = [c] if t == "Polygon" else c if t == "MultiPolygon" else []
    return [[(round(x, 5), round(y, 5)) for x, y, *_ in ring] for poly in polys for ring in poly]


def geojson_lines(geom: dict) -> list[list[tuple[float, float]]]:
    t, c = geom["type"], geom["coordinates"]
    lines = [c] if t == "LineString" else c if t == "MultiLineString" else []
    return [[(round(x, 5), round(y, 5)) for x, y, *_ in line] for line in lines]


def load_geojson(path) -> list[dict]:
    with open(path, encoding="utf-8") as f:
        return json.load(f)["features"]


def bbox_intersects(points: Iterable[tuple[float, float]], bbox: tuple[float, float, float, float]) -> bool:
    x0, y0, x1, y1 = bbox
    return any(x0 <= x <= x1 and y0 <= y <= y1 for x, y in points)
