"""ONS: daily level of the reservoirs of the national power grid, the latest day and the same day a year before.

A reservoir with storage reports its useful volume in %: 0 is the lowest level the plant may run at, 100 the normal full
level, so a flood gives a little over 100 and a drawdown below the minimum a negative number. A run-of-river plant keeps its
level nearly constant, so its percentage says little: the builder shows its level in metres only.
"""

from __future__ import annotations

import csv
from datetime import date

from ..core.source import Source, SourceInfo
from ._resource_util import br_float

YEAR = 2026
BASE = "https://ons-aws-prod-opendata.s3.amazonaws.com/dataset"
REGISTRY = "reservatorios.csv"
DAILY = {y: f"dados_hidrologicos_{y}.csv" for y in (YEAR, YEAR - 1)}
STORED = f"ear_subsistema_{YEAR}.csv"
STORAGE_TYPES = {"RESERVATÓRIO COM USINA", "RESERVATÓRIO SEM USINA", "RESERVATÓRIO COM USINA DE BOMBEAMENTO"}

# ONS writes names in capitals, abbreviated and mostly without accents. Names that a title case does not restore:
NAMES = {
    "AAUCCA": "Cachoeira Caldeirão", "AMCLR": "Colíder", "AMSAJ": "Santo Antônio do Jari", "AMSAPI": "Salto Apiacás",
    "AMUGUA": "Guaporé", "AMUSMA": "São Manoel", "AMUSSN": "Santo Antônio", "AMUHRD": "Rondon II", "CASPSO": "Capivari (Parigot de Souza)",
    "COCORU": "Corumbá I", "CRCURU": "Curuá-Una", "DCAIMO": "Aimorés", "ODUSUI": "Suíça", "PBBBRA": "Barra Braúna", "DCSCAR": "Sá Carvalho", "GRAGVL": "Água Vermelha",
    "GRFUNI": "Funil (MG)", "GRLCBA": "Luiz Carlos Barreto", "GRMMOR": "Mascarenhas de Moraes", "GRPCOL": "Porto Colômbia",
    "IAUHSP": "Salto Pilão", "IGGBMU": "Foz do Areia (Bento Munhoz)", "IGSCL": "Santa Clara (PR)", "IGSOSO": "Salto Osório",
    "IGUHBI": "Baixo Iguaçu", "JEIRAP": "Irapé", "JIITAU": "Itaúba", "JIJACU": "Jacuí", "JIUDFR": "Dona Francisca",
    "JIUHQJ": "14 de Julho", "MUSCLA": "Santa Clara (MG)", "PBFUNI": "Funil (RJ)", "PBILHP": "Ilha dos Pombos", "PBUSSI": "Simplício",
    "PBSTAC": "Santa Cecília", "PCGAMO": "Guilman-Amorim", "PDECUN": "Euclides da Cunha", "PGUCV": "Pedra do Cavalo",
    "PNCACU": "Caçu", "PNCPB1": "Capim Branco 1", "PNCPB2": "Capim Branco 2", "PNISOL": "Ilha Solteira", "PNJUPI": "Jupiá",
    "PNSV": "Salto do Rio Verdinho", "PNUCB3": "Corumbá III", "PNUCB4": "Corumbá IV", "PNUFRC": "Foz do Rio Claro",
    "PNUHBC": "Barra dos Coqueiros", "PNUHSD": "São Domingos", "PNUHSF": "Serra do Facão", "PPCNO1": "Canoas I", "PPCNO2": "Canoas II",
    "PPSGCS": "Salto Grande (SP)", "PPUHMU": "Mauá (Jayme Canet Jr.)", "PRCDOU": "Cachoeira Dourada", "PYUIQ": "Itiquira I",
    "PYUIQ2": "Itiquira II", "RIUHFC": "Foz do Chapecó", "RIUHPJ": "Passo São João", "RIUHSR": "São Roque", "RIUSJO": "São José",
    "SASGCM": "Salto Grande (MG)", "SFLGON": "Itaparica (Luiz Gonzaga)", "SFMOXO": "Moxotó (Apolônio Sales)",
    "SFP123": "Paulo Afonso 1-2-3", "SFPAF4": "Paulo Afonso 4", "SFXING": "Xingó", "TIBONI": "Barra Bonita",
    "TINAVA": "Nova Avanhandava", "TOTUCU": "Tucuruí", "TOUHSA": "São Salvador",
}
RIVERS = {
    "ARAGUARI-AP": "Araguari", "ARAGUARI-MG": "Araguari", "ARIPUANA": "Aripuanã", "APIACAS": "Apiacás", "GUAPORE": "Guaporé",
    "UATUMA": "Uatumã", "JI-PARANA": "Ji-Paraná", "CORUMBÁ": "Corumbá", "PIRACICABA": "Piracicaba", "SANTO ÂNTONIO": "Santo Antônio",
    "STA M VITORIA": "Santa Maria da Vitória", "PARAÍBA SUL": "Paraíba do Sul", "RIBEIRÃO LAJE": "Ribeirão das Lajes",
    "SAO MARCOS": "São Marcos", "PARAGUACU": "Paraguaçu", "CHAPECO": "Chapecó", "IJUI": "Ijuí", "RIO DO PEIXE": "do Peixe",
    "RIO PRETO": "Preto", "ITAJAI": "Itajaí",
}
RIVER_OF = {"PRNPON": "Araguari"}  # filed under the Paranaíba, which the Araguari joins downstream


def title(text: str) -> str:
    words = text.title().split()
    return " ".join(w.lower() if k and w in ("Do", "Da", "De", "Dos", "Das") else w for k, w in enumerate(words))


def year_before(day: str) -> str:
    y, rest = int(day[:4]) - 1, day[4:]
    return f"{y}{'-02-28' if rest == '-02-29' else rest}"


class OnsReservoirs(Source):
    info = SourceInfo(
        id="ons_reservoirs",
        title="Reservatórios do SIN: cadastro, dados hidrológicos diários e energia armazenada",
        publisher="ONS (Operador Nacional do Sistema Elétrico)",
        homepage="https://dados.ons.org.br/",
        license="CC BY",
        description="Nível e volume útil de cada reservatório das hidrelétricas do Sistema Interligado Nacional, dia a dia, e a "
        "energia armazenada por subsistema. Não inclui açudes nem represas só de abastecimento.",
        used_for=["Camada Reservatórios", "Painéis de estado e município"],
    )
    info_en = {
        "title": "Reservoirs of the national grid: registry, daily hydrology and stored energy",
        "description": "Level and useful volume of each hydroelectric reservoir of the national interconnected grid, day by day, "
        "and the energy stored in each subsystem. Farm ponds and reservoirs used only for water supply are not included.",
        "used_for": ["Reservoirs layer", "State and municipality panels"],
    }

    def fetch(self, force=False):
        self.download(f"{BASE}/reservatorio/RESERVATORIOS.csv", REGISTRY, force=force)
        for y, name in DAILY.items():
            self.download(f"{BASE}/dados_hidrologicos_di/DADOS_HIDROLOGICOS_RES_{y}.csv", name, force=force)
        self.download(f"{BASE}/ear_subsistema_di/EAR_DIARIO_SUBSISTEMA_{YEAR}.csv", STORED, force=force)

    def _rows(self, name):
        with open(self.raw_dir / name, encoding="utf-8-sig", newline="") as f:
            for r in csv.DictReader(f, delimiter=";"):
                yield {k: (v or "").strip() for k, v in r.items()}  # ids and names are padded with spaces

    def process(self):
        registry = {}
        for r in self._rows(REGISTRY):
            lat, lon = br_float(r["val_latitude"]), br_float(r["val_longitude"])
            if r["res_id"] and lat and lon:
                registry.setdefault(r["res_id"], {**r, "lat": lat, "lon": lon})
        now = list(self._rows(DAILY[YEAR]))
        last = max(r["din_instante"][:10] for r in now)
        date.fromisoformat(last)
        today = {r["id_reservatorio"]: r for r in now if r["din_instante"][:10] == last}
        before = {r["id_reservatorio"]: r for r in self._rows(DAILY[int(year_before(last)[:4])])
                  if r["din_instante"][:10] == year_before(last)}
        out, unplaced = [], []
        for rid, r in sorted(today.items()):
            place = registry.get(rid)
            if not place:
                unplaced.append(r["nom_reservatorio"])
                continue
            old = before.get(rid, {})
            out.append({
                "id": rid, "name": NAMES.get(rid) or title(r["nom_reservatorio"]),
                "river": RIVER_OF.get(rid) or RIVERS.get(place["nom_rio"]) or title(place["nom_rio"]) or None,
                "storage": place["tip_reservatorio"] in STORAGE_TYPES, "lon": place["lon"], "lat": place["lat"],
                "pct": br_float(r["val_volumeutilcon"]), "pct_before": br_float(old.get("val_volumeutilcon", "")),
                "level_m": br_float(r["val_nivelmontante"]), "useful_hm3": br_float(place["val_volutiltot"]),
            })
        stored = {}
        for r in self._rows(STORED):
            if r["ear_data"][:10] == last:
                stored[r["nom_subsistema"].title()] = (br_float(r["ear_verif_subsistema_mwmes"]), br_float(r["ear_max_subsistema"]))
        total = [sum(v[k] for v in stored.values()) for k in (0, 1)]
        print(f"    {len(out)} reservoirs on {last} ({sum(r['storage'] for r in out)} with storage); "
              f"{len(unplaced)} have no coordinates: {', '.join(unplaced)}")
        return {"vintage": f"ONS {last}", "_files": [REGISTRY, *DAILY.values(), STORED], "date": last, "date_before": year_before(last),
                "reservoirs": out, "unplaced": unplaced,
                "stored_energy": {**{k: round(100 * a / b, 1) for k, (a, b) in sorted(stored.items())}, "SIN": round(100 * total[0] / total[1], 1)}}
