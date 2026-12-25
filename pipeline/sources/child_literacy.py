"""INEP Indicador Criança Alfabetizada 2025: the percentage of 2nd-year pupils who read and write at the expected level (743 points
or more on the Saeb scale), with the yearly goals up to 2030.

The two files do not cover the same schools. A municipality's figure is its MUNICIPAL network alone; the figure of a state and of
Brazil is the PUBLIC network, state-run and municipal schools together. In INEP's 2025 microdata state-run schools
hold 12.5% of the public pupils, but more than half in the city of São Paulo (53% literate in the municipal schools, 57% in all public
ones), so the two levels must be labelled apart.

The tests are the states' own, placed on one scale by INEP. Percentages are whole numbers and cannot be added up; neither file has
the number of pupils, so nothing here is summed and `published` keeps INEP's own figures.

A municipality without a row, or a year without a value, is unknown: INEP's note says it did not take part or tested under 70% of its
pupils. That includes places with no municipal 2nd year, such as the Federal District, which has a figure only as a state.

A goal is a path to 80% in 2030, set from the first result and not revised, so it can be below the latest result. A municipality that
started at 80 or more has 80 every year, which means "stay above 80". The state file writes the 2030 goal as "> 80" (kept as 80) and
gives Ceará, already above it, no goal for the years before. A goal of 0 in the municipal file is a blank, not a goal, and becomes null:
the 46 places with no result before 2025 (all of Roraima's, Boa Esperança do Norte, 5101837) have 0 in every year, and two have it in 2030 only.
"""

from __future__ import annotations

import openpyxl

from ..core.source import Source, SourceInfo
from .ideb import STATES

YEAR = 2025
BASE = "https://download.inep.gov.br/avaliacao_da_alfabetizacao/resultados"
MUNI_FILE, STATE_FILE = f"resultados_e_metas_municipios_{YEAR}_3.xlsx", f"resultados_e_metas_ufs_{YEAR}_v3.xlsx"
RESULTS = {str(y): f"PC_ALUNO_ALFABETIZADO_{y}" for y in range(2023, YEAR + 1)}
GOALS = {str(y): f"META_FINAL_{y}" for y in range(YEAR + 1, 2031)}
MIN_TESTED = 70  # INEP publishes no result under this participation


def percent(v) -> float | None:
    """A cell: a number from 0 to 100, or blank for unpublished. Anything else is an error."""
    if v is None:
        return None
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not 0 <= v <= 100:
        raise ValueError(f"not a percentage: {v!r}")
    return v


def goal(v) -> float | None:
    """A goal cell. "> 80" is the wording of the final goal in the state file; 0 is a goal never set."""
    return 80 if isinstance(v, str) and v.replace(" ", "") == ">80" else percent(v) or None


def table(rows: list[tuple]) -> list[dict]:
    """The rows under the row of column codes, as dicts. Notes and blank rows, which have no network, are left out."""
    head = next((i for i, r in enumerate(rows) if RESULTS[str(YEAR)] in r), None)
    if head is None:
        raise ValueError(f"no {RESULTS[str(YEAR)]} column")
    names = rows[head]
    network = next((n for n in ("NO_TP_REDE", "REDE") if n in names), None)
    if missing := {"ANO", "PC_AVALIADOS_LP", *RESULTS.values(), *GOALS.values()} - set(names) or (network is None and {"REDE"}):
        raise ValueError(f"columns not found: {sorted(missing)}")
    out = [{**dict(zip(names, r)), "network": r[names.index(network)]} for r in rows[head + 1:] if r[names.index(network)]]
    if years := {r["ANO"] for r in out} - {YEAR}:
        raise ValueError(f"rows of another year: {years}")
    return out


def record(r: dict) -> dict:
    return {**{y: percent(r[c]) for y, c in RESULTS.items()}, "goals": {y: goal(r[c]) for y, c in GOALS.items()}}


def by_municipality(rows: list[tuple]) -> dict[str, dict]:
    """7-digit code -> results and goals of the municipal schools."""
    out = {}
    for r in table(rows):
        code = str(r["CO_MUNICIPIO"])
        if len(code) != 7 or not code.isdigit() or code[:2] not in STATES.values():
            raise ValueError(f"unknown municipality code {code!r}")
        if r["network"] != "MUNICIPAL":
            raise ValueError(f"{code}: unexpected network {r['network']!r}")
        if code in out:
            raise ValueError(f"municipality {code} appears twice")
        if r[RESULTS[str(YEAR)]] is not None and not (r["PC_AVALIADOS_LP"] or 0) >= MIN_TESTED:
            raise ValueError(f"{code}: a result with {r['PC_AVALIADOS_LP']}% of the pupils tested")
        out[code] = record(r)
    return dict(sorted(out.items()))


def by_place(rows: list[tuple]) -> dict[str, dict]:
    """"1" (Brazil) or state code -> results and goals of all public schools."""
    out = {}
    for r in table(rows):
        code = "1" if r["NOME_UF"] == "Brasil" else str(r["CD_UF"])
        if code != "1" and code not in STATES.values():
            raise ValueError(f"unknown place {r['NOME_UF']!r} ({code})")
        if r["network"] != "PÚBLICA":
            raise ValueError(f"{code}: unexpected network {r['network']!r}")
        if code in out:
            raise ValueError(f"place {code} appears twice")
        out[code] = record(r)
    if missing := {"1", *STATES.values()} - set(out):
        raise ValueError(f"places without a row: {sorted(missing)}")
    return dict(sorted(out.items()))


class ChildLiteracy(Source):
    info = SourceInfo(
        id="child_literacy",
        title="Indicador Criança Alfabetizada 2025",
        publisher="INEP",
        homepage="https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/avaliacao-da-alfabetizacao/resultados",
        license="Dados abertos do governo federal",
        description="Percentual de alunos do 2º ano do ensino fundamental que leem e escrevem no nível esperado, com as metas de cada ano até "
        "2030. O dado do município é só da rede municipal; o dos estados e do Brasil é da rede pública (estadual e municipal).",
        used_for=["Crianças alfabetizadas"],
    )
    info_en = {
        "title": "Literate Child Indicator 2025",
        "description": "Percentage of 2nd-year pupils who read and write at the expected level, with the goals of each year up to 2030. A "
        "municipality's figure covers its municipal schools only; those of the states and Brazil cover public schools (state-run and municipal).",
        "used_for": ["Children who can read"],
    }

    def fetch(self, force=False):
        for name in (STATE_FILE, MUNI_FILE):
            self.download(f"{BASE}/{name}", name, force=force, expect_binary=True)

    def rows(self, name: str) -> list[tuple]:
        return list(openpyxl.load_workbook(self.raw_dir / name, read_only=True).worksheets[0].iter_rows(values_only=True))

    def process(self):
        muni, published = by_municipality(self.rows(MUNI_FILE)), by_place(self.rows(STATE_FILE))
        for y in RESULTS:
            print(f"    {y}: {sum(m[y] is not None for m in muni.values()):,} municipalities with a result; Brazil {published['1'][y]}%")
        return {"vintage": f"Indicador Criança Alfabetizada {YEAR}", "_files": [STATE_FILE, MUNI_FILE], "year": YEAR,
                "muni": muni, "published": published}
