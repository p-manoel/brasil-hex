"""State roads, from IBGE's continuous map of Brazil at 1:250,000 (BC250). The federal highways come from DNIT (dnit_roads)."""

from __future__ import annotations

from collections import defaultdict

from shapely import line_merge
from shapely.geometry import MultiLineString

from ..core.fetch import download_zip_member
from ..core.source import Source, SourceInfo
from ._resource_util import lines

VERSION = "2025"
URL = f"https://geoftp.ibge.gov.br/cartas_e_mapas/bases_cartograficas_continuas/bc250/versao{VERSION}/shapefiles/bc_250_shapefiles_2026_03_03.zip"
LAYER = "rod_trecho_rodoviario_l"
FILES = [f"{LAYER}.{x}" for x in ("shp", "shx", "dbf", "prj", "cpg")]
OWNER = "Estadual/Distrital"
NOT_THERE = {"Abandonada", "Destruída", "Em construção", "Planejada"}


def keep(owner, state) -> bool:
    return owner == OWNER and state not in NOT_THERE


def merged(parts) -> list[list]:
    """[(unpaved, route, geometry)] -> [[unpaved, line]], the stretches of a route joined, so that a hex border crossed between two stretches is crossed once."""
    routes = defaultdict(list)
    for unpaved, route, g in parts:
        routes[unpaved, route if isinstance(route, str) else ""] += getattr(g, "geoms", [g])
    return [[unpaved, ln] for (unpaved, _), gs in sorted(routes.items(), key=lambda x: x[0]) for ln in lines(line_merge(MultiLineString(gs)))]


class IbgeRoads(Source):
    info = SourceInfo(
        id="ibge_roads",
        title=f"Base Cartográfica Contínua 1:250.000 (BC250), versão {VERSION}: rodovias estaduais",
        publisher="IBGE",
        homepage="https://www.ibge.gov.br/geociencias/cartas-e-mapas/bases-cartograficas-continuas/15759-brasil.html",
        license="Dados abertos do IBGE (citar a fonte)",
        description="Trechos rodoviários que o IBGE marca como estaduais ou distritais, pavimentados ou não.",
        used_for=["Rodovias estaduais do mapa"],
    )
    info_en = {
        "title": f"Continuous map of Brazil at 1:250,000 (BC250), version {VERSION}: state roads",
        "description": "Road stretches that IBGE marks as belonging to a state or the Federal District, paved or not.",
        "used_for": ["State roads on the map"],
    }

    def fetch(self, force=False):
        for name in FILES:
            download_zip_member(self.id, URL, name, name, force=force)

    def process(self):
        import geopandas as gpd

        df = gpd.read_file(self.raw_dir / FILES[0], columns=["jurisdicao", "situacaofi", "revestimen", "sigla"])
        km, parts = defaultdict(float), []
        for owner, state, surface, route, g in zip(df["jurisdicao"], df["situacaofi"], df["revestimen"], df["sigla"], df.geometry):
            if g is not None and keep(owner, state):
                parts.append((int(surface != "Pavimentado"), route, g))
        if len(parts) < 30_000:
            raise ValueError(f"ibge_roads: only {len(parts):,} state stretches")
        lengths = gpd.GeoSeries([g for *_, g in parts], crs=df.crs).to_crs(5880).length / 1000
        for (unpaved, *_), n in zip(parts, lengths):
            km[unpaved] += n
        out = merged(parts)
        print(f"    {len(parts):,} state stretches, {km[0]:,.0f} km paved and {km[1]:,.0f} km unpaved; {len(out):,} lines")
        return {"vintage": f"BC250, {VERSION}", "_files": FILES, "km": {"paved": round(km[0]), "unpaved": round(km[1])}, "lines": out}
