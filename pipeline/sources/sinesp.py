"""Crimes recorded by the police (Ministry of Justice, Sinesp VDE), one workbook a year, one row per place, month and event.

Killings and attempts come by municipality, named but without a code. Robbery, rape and killings by the police come by state only
(municipality "NÃO INFORMADO"). Homicide and femicide are separate events: in most states there are months with more
femicides than homicides in a municipality, so one is not part of the other.
"""

from __future__ import annotations

import unicodedata
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor

from ..core.source import Source, SourceInfo
from ..core.store import load_interim
from .ibge_localidades import IbgeLocalidades

YEARS = [2023, 2024, 2025]
URL = (
    "https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica/download/dnsp-base-de-dados/"
    "bancovde-{year}.xlsx/@@download/file"
)
MUNI_EVENTS = {
    "Homicídio doloso": "homicide", "Feminicídio": "femicide", "Roubo seguido de morte (latrocínio)": "robbery_death",
    "Lesão corporal seguida de morte": "assault_death", "Tentativa de homicídio": "attempted_homicide",
    "Tentativa de feminicídio": "attempted_femicide",
}
STATE_EVENTS = {
    "Roubo de veículo": "vehicle_robbery", "Roubo de carga": "cargo_robbery", "Estupro": "rape", "Estupro de vulnerável": "rape_vulnerable",
    "Morte por intervenção de Agente do Estado": "police_killings",
}
COLUMNS = ("uf", "municipio", "evento", "data_referencia", "total_vitima", "total", "abrangencia")
UNPLACED = "NAOINFORMADO"
# Spelled otherwise in the workbooks: (state, their name) -> IBGE's name.
ALIASES = {
    ("MA", "GOVERNADOREDISONLOBAO"): "RIBEIRAOZINHODOMARANHAO", ("MG", "BARAODEMONTEALTO"): "BARAODOMONTEALTO",
    ("MT", "SANTOANTONIODOLEVERGER"): "SANTOANTONIODELEVERGER", ("RN", "ACU"): "ASSU", ("RN", "ARES"): "AREZ",
    ("RR", "SAOLUIZ"): "SAOLUIZDOANAUA", ("SE", "GRACHOCARDOSO"): "GRACCHOCARDOSO",
}


def plain(name: str) -> str:
    """Letters and digits only, upper case, without accents."""
    return "".join(c for c in unicodedata.normalize("NFD", str(name)) if c.isalnum()).upper()


def tally(rows) -> tuple[dict, dict]:
    """({(uf, name, key): victims}, {(uf, key): number, or None if the state left a month blank}) of one year's rows."""
    rows = iter(rows)
    header = list(next(rows))
    at = [header.index(c) for c in COLUMNS]
    muni, state, blank = defaultdict(int), defaultdict(int), set()
    for r in rows:
        uf, name, event, _, victims, total, scope = (r[i] for i in at)
        if key := MUNI_EVENTS.get(event):
            if victims is None:
                raise ValueError(f"sinesp: no figure for {event} in {name}/{uf}")
            muni[uf, plain(name), key] += int(victims)
        elif key := STATE_EVENTS.get(event):
            n = victims if victims is not None else total
            if n is not None:
                state[uf, key] += int(n)
            elif scope == "Estadual":  # the federal forces leave these blank on purpose
                blank.add((uf, key))
    return dict(muni), {k: None if k in blank else v for k, v in ({k: 0 for k in blank} | state).items()}


def read_year(path: str) -> tuple[dict, dict]:
    from openpyxl import load_workbook

    return tally(load_workbook(path, read_only=True).worksheets[0].iter_rows(values_only=True))


class Sinesp(Source):
    info = SourceInfo(
        id="sinesp",
        title="Ocorrências criminais registradas pelas polícias (Sinesp VDE)",
        publisher="Ministério da Justiça e Segurança Pública",
        homepage="https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica",
        license="Dados abertos do governo federal",
        description="Vítimas de homicídio, feminicídio, latrocínio, lesão seguida de morte e tentativas, por município; roubos de veículo e de carga, "
        "estupros e mortes por intervenção policial, por estado.",
        used_for=["Mortes violentas", "Segurança nos painéis"],
    )
    info_en = {
        "title": "Crimes recorded by the police (Sinesp VDE)",
        "description": "Victims of homicide, femicide, robbery and assault ending in death, and attempts, by municipality; vehicle and cargo robbery, "
        "rape and killings by the police, by state.",
        "used_for": ["Violent deaths", "Safety in the panels"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        for y in YEARS:
            self.download(URL.format(year=y), f"bancovde-{y}.xlsx", force=force, expect_binary=True)

    def process(self):
        files = [f"bancovde-{y}.xlsx" for y in YEARS]
        with ProcessPoolExecutor(len(files)) as pool:  # some 20 s a workbook
            years = list(pool.map(read_year, [str(self.raw_dir / f) for f in files]))
        codes = {(m["uf"], plain(m["name"])): c for c, m in load_interim("ibge_localidades")["muni"].items()}
        muni: dict[str, dict] = defaultdict(lambda: dict.fromkeys(MUNI_EVENTS.values(), 0))
        unplaced: dict[str, int] = defaultdict(int)
        for places, _ in years:
            for (uf, name, key), n in places.items():
                code = codes.get((uf, name)) or codes.get((uf, ALIASES.get((uf, name))))
                if code:
                    muni[code][key] += n
                elif name == UNPLACED:
                    unplaced[key] += n
                else:
                    raise ValueError(f"sinesp: unknown municipality {name}/{uf}")
        state: dict[str, dict] = defaultdict(dict)
        for (uf, key), n in sorted(years[-1][1].items()):
            state[uf][key] = n
        return {"vintage": f"VDE {YEARS[0]}-{YEARS[-1]}", "_files": files, "years": YEARS, "muni": dict(sorted(muni.items())),
                "unplaced": dict(unplaced), "state_year": YEARS[-1], "state": dict(state)}
