import numpy as np

from ..core import brgrid
from ..core.fetch import download_zip_member
from ..core.source import Source, SourceInfo

URL = (
    "https://geoftp.ibge.gov.br/informacoes_ambientais/cobertura_e_uso_da_terra/monitoramento/grade_estatistica/"
    "serie_revisada_2022/vetores_compactados/Brasil/Cobertura_uso_terra_Brasil_serie_revisada.zip"
)
FILE = "Cobertura_uso_terra_Brasil.dbf"
CLASSES = {
    1: "Área artificial", 2: "Área agrícola", 3: "Pastagem com manejo", 4: "Mosaico de ocupações em área florestal",
    5: "Silvicultura", 6: "Vegetação florestal", 9: "Área úmida", 10: "Vegetação campestre",
    11: "Mosaico de ocupações em área campestre", 12: "Corpo d'água continental", 13: "Corpo d'água costeiro",
    14: "Área descoberta",
}


def read_dbf_columns(path, wanted: dict[str, tuple]) -> dict[str, np.ndarray]:
    """Columns of a big DBF as byte strings, without loading the rest (1 GB unpacked). wanted: {key: name prefixes}."""
    with open(path, "rb") as f:
        head = f.read(32)
        rows, head_len, row_len = (int.from_bytes(head[a:b], "little") for a, b in ((4, 8), (8, 10), (10, 12)))
        fields, at = {}, 1
        while (d := f.read(32))[0] != 0x0D:
            fields[d[:11].split(b"\0")[0].decode().upper()] = (at, d[16])
            at += d[16]
    table = np.memmap(path, np.uint8, "r", offset=head_len, shape=(rows, row_len))
    out = {}
    for key, prefixes in wanted.items():
        a, width = next(v for k, v in fields.items() if k.startswith(prefixes))
        out[key] = np.char.strip(np.ascontiguousarray(table[:, a : a + width]).view(f"S{width}")[:, 0])
    return out


class IbgeLandcover(Source):
    info = SourceInfo(
        id="ibge_landcover",
        title="Monitoramento da Cobertura e Uso da Terra, grade de 1 km",
        publisher="IBGE",
        homepage="https://www.ibge.gov.br/geociencias/informacoes-ambientais/cobertura-e-uso-da-terra/15831-cobertura-e-uso-da-terra-do-brasil.html",
        license="Dados abertos do IBGE (citar a fonte)",
        description="Classe de cobertura de cada quilômetro quadrado do país em 2000 e 2020 (série revisada em 2022). Cada "
        "hexágono reúne cerca de 540 células. Só a tabela do arquivo é baixada, porque o código da célula já traz a posição.",
        used_for=["Cobertura do solo", "Água interior", "Vegetação natural perdida desde 2000"],
    )
    info_en = {
        "title": "Land cover and use monitoring, 1 km grid",
        "description": "Land-cover class of every square kilometre of the country in 2000 and 2020 (series revised in 2022). Each "
        "hex gathers about 540 cells. Only the table of the archive is downloaded, since the cell code holds the position.",
        "used_for": ["Land cover", "Inland water", "Natural vegetation lost since 2000"],
    }

    def fetch(self, force=False):
        download_zip_member(self.id, URL, ".dbf", FILE, force=force)

    def process(self):
        """8.7 million cells do not fit a JSON, so they are counted per hex of the frozen grid here.

        cells: hex ids; y2020, y2000: {class code: [1 km cells per hex]}.
        """
        cols = read_dbf_columns(self.raw_dir / FILE, {"id": ("INDICE", "ID", "NOME"), "2020": ("USO2020",), "2000": ("USO2000",)})
        km = np.char.partition(np.char.replace(cols["id"], b"1KME", b""), b"N")
        x, y = brgrid.albers_to_map(km[:, 0].astype(float) * 1000 + 500, km[:, 2].astype(float) * 1000 + 500)
        cell = brgrid.cells_at(x, y)
        ok = cell >= 0
        cells, inv = np.unique(cell[ok], return_inverse=True)
        out = {}
        for year in (2020, 2000):
            raw = cols[str(year)]
            code = np.where(raw == b"", b"0", raw).astype(float).astype(int)[ok]
            if odd := set(np.unique(code)) - set(CLASSES) - {0}:
                raise ValueError(f"ibge_landcover: unknown classes {sorted(odd)} in {year}")
            out[f"y{year}"] = {
                str(k): np.bincount(inv[code == k], minlength=len(cells)).tolist() for k in sorted({0, *CLASSES}) if (code == k).any()
            }
        print(f"    {len(cell):,} cells of 1 km, {int((~ok).sum())} off the map, {len(cells):,} hexes")
        return {
            "vintage": "2020 (série revisada 2022)", "_files": [FILE],
            "classes": {str(k): v for k, v in CLASSES.items()}, "cells": cells.tolist(), **out,
        }
