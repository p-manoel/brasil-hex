"""CAPES 2024: permanent faculty of graduate programmes.

The raw file holds names, document numbers and birth years. Only counts per municipality leave this module;
the file stays in data/raw (never committed).
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from .ibge_localidades import IbgeLocalidades, by_name, fold

URL = (
    "https://dadosabertos.capes.gov.br/dataset/0be9cfba-56e8-4da1-b3cc-0a05412eba3d/resource/"
    "4b256d1c-9448-4598-bf1d-9d8d8df633de/download/br-capes-colsucup-docente-2024-2025-12-01.csv"
)
FILE = "br-capes-colsucup-docente-2024.csv"

class Capes(Source):
    info = SourceInfo(
        id="capes",
        title="Docentes da pós-graduação em 2024",
        publisher="CAPES (Ministério da Educação)",
        homepage="https://dadosabertos.capes.gov.br/",
        license="CC BY",
        description="Docentes permanentes e programas de pós-graduação no município do programa. Só as contagens são guardadas. Quem "
        "atua em dois municípios conta nos dois, por isso a soma dos municípios passa do número de pessoas no país.",
        used_for=["Ciência"],
    )
    info_en = {
        "title": "CAPES: faculty of graduate programmes 2024",
        "description": "Distinct permanent faculty and graduate programmes by the programme's municipality. Only counts "
        "are kept. A person teaching in two municipalities counts in both, so municipal counts add up to more than "
        "the national number of people.",
        "used_for": ["Science"],
    }

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        self.download(URL, FILE, force=force)

    def process(self):
        codes = by_name()
        faculty, programs, people, unmatched = {}, {}, set(), {}
        with open(self.raw_dir / FILE, newline="", encoding="latin-1") as f:
            for r in csv.DictReader(f, delimiter=";"):
                uf, name = r["SG_UF_PROGRAMA"].strip(), r["NM_MUNICIPIO_PROGRAMA_IES"].strip()
                code = codes.get((uf, fold(name)))
                permanent = r["DS_CATEGORIA_DOCENTE"].strip() == "PERMANENTE"
                if permanent:
                    people.add(r["ID_PESSOA"])
                if not code:
                    unmatched.setdefault(f"{name}/{uf}", set())
                    if permanent:
                        unmatched[f"{name}/{uf}"].add(r["ID_PESSOA"])
                    continue
                programs.setdefault(code, set()).add(r["CD_PROGRAMA_IES"])
                if permanent:
                    faculty.setdefault(code, set()).add(r["ID_PESSOA"])
        muni = {c: {"faculty": len(faculty.get(c, ())), "programs": len(p)} for c, p in sorted(programs.items())}
        lost = {k: len(v) for k, v in sorted(unmatched.items())}
        total = sum(m["faculty"] for m in muni.values())
        print(f"    {len(people):,} distinct permanent faculty; {total:,} municipality-person pairs; unmatched: {lost}")
        return {
            "vintage": "CAPES 2024",
            "_files": [FILE],
            # Municipalities without a graduate programme are absent (0 faculty).
            "muni": muni,
            "national_faculty": len(people),
            "unmatched": lost,
        }
