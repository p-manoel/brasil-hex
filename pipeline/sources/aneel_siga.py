"""ANEEL SIGA: every power plant in operation, with coordinates and inspected capacity."""

from __future__ import annotations

import csv
import re

from ..core.source import Source, SourceInfo
from ._resource_util import br_float

URL = ("https://dadosabertos.aneel.gov.br/dataset/6d90b77c-c5f5-4d81-bdec-7bc619494bb9/resource/"
       "11ec447d-698d-4ab8-977f-b424d5deee6a/download/siga-empreendimentos-geracao.csv")


class AneelSiga(Source):
    info = SourceInfo(
        id="aneel_siga",
        title="SIGA, usinas de geração de energia elétrica",
        publisher="ANEEL (Agência Nacional de Energia Elétrica)",
        homepage="https://dadosabertos.aneel.gov.br/dataset/siga-sistema-de-informacoes-de-geracao-da-aneel",
        license="ODbL",
        description="Usinas em operação: tecnologia, origem do combustível, potência fiscalizada e posição. Itaipu aparece só com a "
        "metade brasileira (7.000 MW).",
        used_for=["Usinas do mapa"],
    )
    info_en = {
        "title": "ANEEL SIGA, power generation plants",
        "description": "Plants in operation: technology, fuel origin, inspected capacity and position. Itaipu is listed "
        "with its Brazilian half only (7,000 MW).",
        "used_for": ["Power plants on the map"],
    }

    def fetch(self, force=False):
        self.download(URL, "siga.csv", force=force, expect_binary=True)

    def process(self):
        plants, dates = [], set()
        with open(self.raw_dir / "siga.csv", encoding="utf-8-sig", newline="") as f:
            for r in csv.DictReader(f, delimiter=";"):
                dates.add(r["DatGeracaoConjuntoDados"])
                if r["DscFaseUsina"] != "Operação":
                    continue
                kw = br_float(r["MdaPotenciaFiscalizadaKw"])
                lat, lon = br_float(r["NumCoordNEmpreendimento"]), br_float(r["NumCoordEEmpreendimento"])
                if lat is None or lon is None or not (-34 < lat < 6 and -74 < lon < -34) or (lat == 0 and lon == 0):
                    lat = lon = None
                # "Name - UF, Name - UF": the owners' field may name people and is deliberately not read.
                places = [[uf, name.strip()] for name, uf in re.findall(r"([^,]+?) - ([A-Z]{2})(?=,|$)", r["DscMuninicpios"] or "")]
                plants.append({"ceg": r["CodCEG"], "name": r["NomEmpreendimento"].strip(), "type": r["SigTipoGeracao"],
                               "origin": r["DscOrigemCombustivel"], "fuel": r["NomFonteCombustivel"],
                               "mw": None if kw is None else round(kw / 1000, 3), "lat": lat, "lon": lon,
                               "uf": r["SigUFPrincipal"], "muni": places})
        plants.sort(key=lambda p: p["ceg"])
        print(f"    {len(plants)} plants in operation, {sum(p['lat'] is None for p in plants)} without coordinates")
        return {"vintage": f"SIGA {max(dates)}", "_files": ["siga.csv"], "plants": plants}
