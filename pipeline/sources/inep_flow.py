"""INEP school flow rates 2025: the percentage of pupils who left school during the year, in primary and in secondary education.

All schools together, public and private, in town and country. It counts who stopped attending before the year ended, not who left between one year
and the next. "--" (no such pupils there) is unknown, never 0. Percentages cannot be added up: INEP's own rows are kept for the states and Brazil.
"""

from __future__ import annotations

import io
import zipfile

import openpyxl

from ..core.source import Source, SourceInfo
from ..core.store import load_interim
from .ideb import REGIONS, STATES

YEAR = 2025
BASE = f"https://download.inep.gov.br/informacoes_estatisticas/indicadores_educacionais/{YEAR}"
MUNI_FILE, STATE_FILE = f"tx_rend_municipios_{YEAR}.zip", f"tx_rend_brasil_regioes_ufs_{YEAR}.zip"
COLUMNS = {"primary": "3_CAT_FUN", "secondary": "3_CAT_MED"}  # 1 = passed, 2 = failed, 3 = left


def percent(v) -> float | None:
    if v == "--":
        return None
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not 0 <= v <= 100:
        raise ValueError(f"inep_flow: not a percentage: {v!r}")
    return v


def table(rows: list[tuple], place: str) -> dict[str, dict]:
    """The column `place` -> {primary, secondary}, of the rows for all schools."""
    head = next((i for i, r in enumerate(rows) if place in r and COLUMNS["secondary"] in r), None)
    if head is None:
        raise ValueError(f"inep_flow: no {place} column")
    names, out = rows[head], {}
    for r in (dict(zip(names, r)) for r in rows[head + 1:]):
        if (r["NO_CATEGORIA"], r["NO_DEPENDENCIA"]) != ("Total", "Total"):
            continue
        key = str(r[place])
        if r["NU_ANO_CENSO"] != YEAR or key in out:
            raise ValueError(f"inep_flow: unexpected row of {key} in {r['NU_ANO_CENSO']}")
        out[key] = {k: percent(r[c]) for k, c in COLUMNS.items()}
    return out


class InepFlow(Source):
    info = SourceInfo(
        id="inep_flow",
        title=f"Taxas de rendimento escolar {YEAR}: abandono",
        publisher="INEP",
        homepage="https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/indicadores-educacionais/taxas-de-rendimento-escolar",
        license="Dados abertos do governo federal",
        description="Alunos que deixaram de frequentar a escola antes do fim do ano letivo, no ensino fundamental e no médio, em todas as escolas.",
        used_for=["Abandono escolar"],
    )
    info_en = {
        "title": f"School flow rates {YEAR}: dropping out",
        "description": "Pupils who stopped attending school before the end of the school year, in primary and secondary education, in all schools.",
        "used_for": ["School dropout"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        for name in (MUNI_FILE, STATE_FILE):
            self.download(f"{BASE}/{name}", name, force=force, expect_binary=True)

    def rows(self, name: str) -> list[tuple]:
        with zipfile.ZipFile(self.raw_dir / name) as z:
            sheet = next(n for n in z.namelist() if n.endswith(".xlsx"))
            return list(openpyxl.load_workbook(io.BytesIO(z.read(sheet)), read_only=True).worksheets[0].iter_rows(values_only=True))

    def process(self):
        places = load_interim("ibge_localidades")["muni"]
        muni, wide = table(self.rows(MUNI_FILE), "CO_MUNICIPIO"), table(self.rows(STATE_FILE), "UNIDGEO")
        if strange := set(muni) - set(places):
            raise ValueError(f"inep_flow: unknown municipalities {sorted(strange)}")
        codes = {"Brasil": "1", **{k.replace("R. G.", "Rio Grande").replace("M. G.", "Mato Grosso"): v for k, v in STATES.items()}}
        published = {codes[k]: v for k, v in wide.items() if k not in REGIONS}
        if len(published) != 28:
            raise ValueError(f"inep_flow: {len(published)} places instead of Brazil and 27 states")
        print(f"    {sum(m['secondary'] is not None for m in muni.values()):,} municipalities with secondary schools; Brazil {published['1']}")
        return {"vintage": f"Taxas de rendimento {YEAR}", "_files": [MUNI_FILE, STATE_FILE], "year": YEAR, "muni": dict(sorted(muni.items())), "published": published}
