"""MIDR: Atlas Digital de Desastres no Brasil, one row per disaster record that a municipality filed, 1991-2025.

A record is a form filed by a municipality, not a disaster: one flood is filed by every town it hits, and a long drought is
filed again when its decree expires. The Brumadinho dam collapse of January 2019 has no record in the file.
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo

URL = "https://atlasdigital.mdr.gov.br/arquivos/2026/BD_Atlas_1991_2025_v1.1_2026.08.06_Consolidado.csv"
FILE = "atlas_1991_2025.csv"
FIRST, LAST = 1991, 2025
# The Atlas's own types -> the groups of the map. A type missing here is an error, so that a new one is not lost.
GROUPS = {
    "drought": ["Estiagem e Seca"],
    "flood": ["Enxurradas", "Inundações", "Alagamentos"],
    "storm": ["Chuvas Intensas", "Vendavais e Ciclones", "Granizo", "Tornado", "Onda de Frio", "Onda de Calor e Baixa Umidade"],
    "landslide": ["Movimento de Massa", "Erosão"],
    "fire": ["Incêndio Florestal"],
    "disease": ["Doenças infecciosas"],
    "other": ["Outros", "Rompimento/Colapso de barragens"],
}


class Disasters(Source):
    info = SourceInfo(
        id="disasters",
        title="Atlas Digital de Desastres no Brasil, 1991–2025",
        publisher="MIDR (Ministério da Integração e do Desenvolvimento Regional)",
        homepage="https://atlasdigital.mdr.gov.br/",
        license="Dados abertos do governo federal",
        description="Registros de desastre que os municípios informaram de 1991 a 2025: data, tipo, mortos, desalojados e "
        "desabrigados. O rompimento da barragem de Brumadinho, em 2019, não está no arquivo.",
        used_for=["Camadas Desastres e Secas", "Painéis de cidade, estado e município"],
    )
    info_en = {
        "title": "Digital Atlas of Disasters in Brazil, 1991–2025",
        "description": "Disaster records filed by municipalities from 1991 to 2025: date, type, deaths and people who had to leave "
        "home. The Brumadinho dam collapse of 2019 is not in the file.",
        "used_for": ["Disasters and Droughts layers", "City, state and municipality panels"],
    }

    def fetch(self, force=False):
        self.download(URL, FILE, force=force, expect_binary=True)

    def process(self):
        group_of = {t: g for g, types in GROUPS.items() for t in types}
        rows, seen = [], set()
        with open(self.raw_dir / FILE, encoding="latin-1", newline="") as f:
            for r in csv.DictReader(f, delimiter=";"):
                if r["Protocolo_S2iD"] in seen:
                    raise ValueError(f"protocol {r['Protocolo_S2iD']} appears twice")
                seen.add(r["Protocolo_S2iD"])
                d, m, y = r["Data_Evento"].split("/")
                kind = r["descricao_tipologia"].strip()
                if kind not in group_of:
                    raise ValueError(f"unknown disaster type {kind!r}")
                rows.append([r["Cod_IBGE_Mun"].strip(), f"{y}-{m}-{d}", kind, int(float(r["DH_MORTOS"] or 0)),
                             int(float(r["DH_DESALOJADOS"] or 0)) + int(float(r["DH_DESABRIGADOS"] or 0))])
        years = {int(r[1][:4]) for r in rows}
        if min(years) != FIRST or max(years) != LAST:
            raise ValueError(f"records run from {min(years)} to {max(years)}")
        rows.sort()
        print(f"    {len(rows)} records in {len({r[0] for r in rows})} municipalities; {sum(r[3] for r in rows)} deaths, "
              f"{sum(r[4] for r in rows)} people displaced")
        return {"vintage": f"Atlas {FIRST}–{LAST}", "_files": [FILE], "years": [FIRST, LAST], "group_of": group_of,
                "fields": ["code", "date", "type", "deaths", "displaced"], "records": rows}
