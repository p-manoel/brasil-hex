"""ANP: oil and gas field outlines and one month of production by well, summed per field."""

from __future__ import annotations

import csv
from collections import defaultdict

import geopandas as gpd

from ..core.source import Source, SourceInfo
from ._resource_util import br_float, norm, shapefile

BASE = "https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/"
FIELDS_URL = BASE + "arquivos-dados-georreferenciados-das-bacias-sedimentares-brasileiras/campos-producao.zip"
MONTH = "10-2026"
PROD_URL = BASE + f"arquivos-fase-de-desenvolvimento-e-producao/producao-por-zona/producao_zona_{MONTH}.csv"
BOE_PER_M3_OIL, BOE_PER_THOUSAND_M3_GAS = 6.29, 6.29
# Field names in the production file that differ from the 2023 outline file.
RENAMED: dict[str, str] = {}


class AnpFields(Source):
    info = SourceInfo(
        id="anp_fields",
        title="Campos de petróleo e gás e produção por poço",
        publisher="ANP (Agência Nacional do Petróleo, Gás Natural e Biocombustíveis)",
        homepage="https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos",
        license="Dados abertos do governo federal",
        description=f"Contornos dos campos (arquivo de 2023) e produção média diária de petróleo e gás em {MONTH}.",
        used_for=["Petróleo e gás"],
    )
    info_en = {
        "title": "ANP oil and gas fields and production by well",
        "description": f"Field outlines (2023 file) and average daily oil and gas output of {MONTH}.",
        "used_for": ["Oil and gas resources"],
    }

    def fetch(self, force=False):
        self.download(FIELDS_URL, "campos-producao.zip", force=force, expect_binary=True)
        self.download(PROD_URL, f"producao_zona_{MONTH}.csv", force=force, expect_binary=True)

    def process(self):
        prod = defaultdict(lambda: {"oil": 0.0, "gas": 0.0, "sea": False, "basin": ""})
        with open(self.raw_dir / f"producao_zona_{MONTH}.csv", encoding="utf-8-sig", newline="") as f:
            for r in csv.DictReader(f, delimiter=","):
                p = prod[r["Campo"].strip()]
                p["oil"] += br_float(r["Petróleo (m³/d)"]) or 0
                p["gas"] += br_float(r["Gás total (Mil m³/d)"]) or 0
                p["sea"] = p["sea"] or r["Ambiente"].strip() == "MAR"
                p["basin"] = r["Bacia"].strip()
        df = gpd.read_file(shapefile(self.raw_dir / "campos-producao.zip"))
        where = {}
        for _, r in df.sort_values("NOM_CAMPO").iterrows():
            pt = r.geometry.representative_point()
            where.setdefault(norm(r["NOM_CAMPO"]), [round(pt.x, 4), round(pt.y, 4)])
        out = []
        for name, p in sorted(prod.items()):
            key = norm(RENAMED.get(name, name))
            out.append({"name": name, "basin": p["basin"], "sea": p["sea"], "pos": where.get(key),
                        "oil_boed": round(p["oil"] * BOE_PER_M3_OIL), "gas_boed": round(p["gas"] * BOE_PER_THOUSAND_M3_GAS)})
        total = {k: sum(o[k] for o in out) for k in ("oil_boed", "gas_boed")}
        lost = [o["name"] for o in out if o["pos"] is None and (o["oil_boed"] > 0.01 * total["oil_boed"]
                                                               or o["gas_boed"] > 0.01 * total["gas_boed"])]
        print(f"    {len(out)} producing fields, {total['oil_boed'] / 1e6:.2f} M bbl/d oil; large fields without outline: {lost}")
        return {"vintage": f"ANP {MONTH}", "_files": ["campos-producao.zip", f"producao_zona_{MONTH}.csv"],
                "total": total, "fields": out}
