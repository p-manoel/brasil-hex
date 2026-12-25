"""MapBiomas: mined area by substance and municipality."""

from __future__ import annotations

from collections import Counter

import openpyxl

from ..core.source import Source, SourceInfo

URL = ("https://brasil.mapbiomas.org/wp-content/uploads/sites/3/2026/10/"
       "MAPBIOMAS-BRAZIL-MINED-SUBSTANCES-MUNICIPALITY-COLLECTION_11.xlsx")
YEAR = 2025


class MapbiomasMined(Source):
    info = SourceInfo(
        id="mapbiomas_mined",
        title="MapBiomas Coleção 11, substâncias mineradas por município",
        publisher="MapBiomas",
        homepage="https://brasil.mapbiomas.org/",
        license="CC BY 4.0",
        description=f"Área minerada vista em imagens de satélite de {YEAR}, por substância, industrial ou de garimpo.",
        used_for=["Recursos minerais", "Garimpo"],
    )
    info_en = {
        "title": "MapBiomas Collection 11, mined substances by municipality",
        "description": f"Area seen as mined in {YEAR} satellite imagery, by substance, industrial or wildcat (garimpo).",
        "used_for": ["Mineral resources", "Garimpo"],
    }

    def fetch(self, force=False):
        self.download(URL, "mined.xlsx", force=force, expect_binary=True)

    def process(self):
        wb = openpyxl.load_workbook(self.raw_dir / "mined.xlsx", read_only=True)
        rows = wb["MINED_SUBSTANCE"].iter_rows(values_only=True)
        head = list(next(rows))
        col = {h: head.index(h) for h in ("GEOCODE", "CLASS_NAME", "CLASS_LEVEL_1", f"y{YEAR}")}
        area: Counter = Counter()
        for r in rows:
            if r[col["GEOCODE"]] and r[col[f"y{YEAR}"]]:
                key = (str(r[col["GEOCODE"]]), r[col["CLASS_NAME"]], r[col["CLASS_LEVEL_1"]])
                area[key] += float(r[col[f"y{YEAR}"]])
        out = [{"muni": m, "substance": s, "mode": mode, "ha": round(ha, 1)} for (m, s, mode), ha in sorted(area.items())]
        print(f"    {len(out)} rows; substances {sorted({r['substance'] for r in out})}")
        return {"vintage": f"MapBiomas 11, {YEAR}", "_files": ["mined.xlsx"], "year": YEAR, "rows": out}
