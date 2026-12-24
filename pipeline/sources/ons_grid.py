"""ONS: transmission lines (as pairs of substations) and substation positions."""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._resource_util import br_float, norm

BASE = "https://ons-aws-prod-opendata.s3.amazonaws.com/dataset"
FILES = {"linha_transmissao.csv": f"{BASE}/linha_transmissao/LINHA_TRANSMISSAO.csv",
         "subestacao.csv": f"{BASE}/subestacao/SUBESTACAO.csv"}


class OnsGrid(Source):
    info = SourceInfo(
        id="ons_grid",
        title="Linhas de transmissão e subestações",
        publisher="ONS (Operador Nacional do Sistema Elétrico)",
        homepage="https://dados.ons.org.br/dataset/linhas_transmissao",
        license="CC BY",
        description="Linhas ativas da rede nacional, desenhadas como ligações retas entre as duas subestações: o traçado real não é "
        "publicado.",
        used_for=["Linhas de energia do mapa"],
    )
    info_en = {
        "title": "ONS transmission lines and substations",
        "description": "Active lines of the national grid, drawn as straight links between their two substations: the "
        "real route is not published.",
        "used_for": ["Power lines on the map"],
    }

    def fetch(self, force=False):
        for rel, url in FILES.items():
            self.download(url, rel, force=force, expect_binary=True)

    def _rows(self, name):
        with open(self.raw_dir / name, encoding="utf-8-sig", newline="") as f:
            yield from ({k: (v or "").strip() for k, v in r.items()} for r in csv.DictReader(f, delimiter=";"))

    def process(self):
        subs = {}
        for r in self._rows("subestacao.csv"):
            lat, lon = br_float(r["val_latitude"].replace(".", ",")), br_float(r["val_longitude"].replace(".", ","))
            if lat and lon:
                subs[(r["id_estado"], norm(r["nom_subestacao"]))] = [round(lon, 4), round(lat, 4)]
        lines, unjoined, active = [], 0, 0
        for r in self._rows("linha_transmissao.csv"):
            if r["dat_desativacao"] or not r["dat_entradaoperacao"]:
                continue
            active += 1
            a = subs.get((r["id_estado_terminalde"], norm(r["nom_subestacao_de"])))
            b = subs.get((r["id_estado_terminalpara"], norm(r["nom_subestacao_para"])))
            if a is None or b is None:
                unjoined += 1
                continue
            lines.append([a, b, int(float(r["val_niveltensao_kv"]))])
        lines.sort()
        print(f"    {active} active lines, {unjoined} with a substation that has no position")
        return {"vintage": "ONS, downloaded 2026-12", "_files": list(FILES), "lines": lines, "unjoined": unjoined}
