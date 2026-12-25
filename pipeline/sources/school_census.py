"""INEP Censo Escolar 2025 (basic education): schools, enrolments, nursery, full-time pupils, and what public schools lack.

Two tables with one row per school. Only schools in activity count (TP_SITUACAO_FUNCIONAMENTO 1): 29,780 paused and 3,872 closed ones are left out.
The enrolment table has only active schools. INEP's totals for 2025 are matched exactly: 46,018,380 enrolments, 36,772,996 of them public.

What the figures mean:

- An enrolment is counted in the municipality of the SCHOOL, not of the pupil's home. A pupil with two enrolments counts twice.
- Public = federal, state and municipal schools (TP_DEPENDENCIA 1 to 3).
- Nursery (creche) is every enrolment, public and private. Nurseries run by charities under an agreement with the city are "private" here:
  in São Paulo the city's own nurseries hold 48,063 of 353,438 places, so a "public nursery" figure would mislead.
- Full time = 7 hours a day or more, adding school and complementary activities. The share is that of the public schools.
- Water, power, sewage and internet are what the school itself declared: it has "none" of the options for water, power and
  sewage, or said it has no internet. A cesspit counts as sewage and a well as water, so "no sewage" is a very low bar.

Nothing personal is read: the files are counts by school. The CNPJ, address and phone of a school are not kept.
"""

from __future__ import annotations

import csv

from ..core import fetch
from ..core.source import Source, SourceInfo

YEAR = 2025
URL = f"https://download.inep.gov.br/dados_abertos/microdados_censo_escolar_{YEAR}_.zip"  # the final "_" is part of the name
SCHOOLS, ENROLMENTS = f"Tabela_Escola_{YEAR}_V2.csv", f"Tabela_Matricula_{YEAR}_V2.csv"
ACTIVE, PRIVATE = "1", "4"
# output key -> (column, value that means the public school lacks it)
LACKS = {"no_water": ("IN_AGUA_INEXISTENTE", "1"), "no_power": ("IN_ENERGIA_INEXISTENTE", "1"),
         "no_sewage": ("IN_ESGOTO_INEXISTENTE", "1"), "no_internet": ("IN_INTERNET", "0")}
KEYS = ("schools", "public_schools", *LACKS, "enrol", "enrol_public", "nursery", "nursery_full_time", "full_time_public")


def is_public(r: dict) -> bool:
    if r["TP_DEPENDENCIA"] not in ("1", "2", "3", "4"):
        raise ValueError(f"school {r['CO_ENTIDADE']}: unknown kind {r['TP_DEPENDENCIA']!r}")
    return r["TP_DEPENDENCIA"] != PRIVATE


def count(schools, enrolments) -> dict[str, dict]:
    """Municipality code -> the KEYS. Every count of a municipality with a school is a number, so 0 is a real zero."""
    out: dict[str, dict] = {}
    active: set[str] = set()
    for r in schools:
        if r["TP_SITUACAO_FUNCIONAMENTO"] != ACTIVE:
            continue
        if r["CO_ENTIDADE"] in active:
            raise ValueError(f"school {r['CO_ENTIDADE']} appears twice")
        active.add(r["CO_ENTIDADE"])
        m = out.setdefault(r["CO_MUNICIPIO"], dict.fromkeys(KEYS, 0))
        m["schools"] += 1
        if is_public(r):
            m["public_schools"] += 1
            for key, (column, bad) in LACKS.items():
                if r[column] not in ("0", "1"):
                    raise ValueError(f"school {r['CO_ENTIDADE']}: {column} is {r[column]!r}")
                m[key] += r[column] == bad
    for r in enrolments:
        if r["CO_ENTIDADE"] not in active:
            raise ValueError(f"enrolments in school {r['CO_ENTIDADE']}, which is not active")
        m, public, n = out[r["CO_MUNICIPIO"]], is_public(r), lambda c: int(r[c] or 0)  # noqa: B023  blank: the school does not teach it
        m["enrol"] += n("QT_MAT_BAS")
        m["nursery"] += n("QT_MAT_INF_CRE")
        m["nursery_full_time"] += n("QT_MAT_INF_CRE_INT")
        if public:
            m["enrol_public"] += n("QT_MAT_BAS")
            m["full_time_public"] += n("QT_MAT_BAS_INT")
    return dict(sorted(out.items()))


class SchoolCensus(Source):
    info = SourceInfo(
        id="school_census",
        title="Censo Escolar da Educação Básica 2025",
        publisher="INEP",
        homepage="https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/microdados/censo-escolar",
        license="Dados abertos do governo federal",
        description="Escolas em atividade, matrículas, vagas ocupadas em creche, alunos em tempo integral e escolas públicas que declararam não ter "
        "água, energia, esgoto ou internet. A matrícula conta no município da escola.",
        used_for=["Escolas e matrículas", "Alunos em tempo integral"],
    )
    info_en = {
        "title": "School Census of Basic Education 2025",
        "description": "Active schools, enrolments, nursery places in use, full-time pupils, and public schools that declared having no "
        "water, power, sewage or internet. An enrolment counts in the municipality of the school.",
        "used_for": ["Schools and enrolments", "Full-time pupils"],
    }

    def fetch(self, force=False):
        for name in (SCHOOLS, ENROLMENTS):
            fetch.download_zip_member(self.id, URL, name, name, force=force)

    def rows(self, name: str):
        with open(self.raw_dir / name, encoding="latin-1", newline="") as f:
            yield from csv.DictReader(f, delimiter=";")

    def process(self):
        muni = count(self.rows(SCHOOLS), self.rows(ENROLMENTS))
        print(f"    {len(muni):,} municipalities; " + ", ".join(f"{k} {sum(m[k] for m in muni.values()):,}" for k in KEYS))
        return {"vintage": f"Censo Escolar {YEAR}", "_files": [SCHOOLS, ENROLMENTS], "year": YEAR, "muni": muni}
