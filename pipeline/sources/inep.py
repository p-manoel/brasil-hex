"""INEP Censo da Educação Superior 2023: in-person undergraduate enrolment (no distance learning)."""

from __future__ import annotations

import csv
import io
import zipfile

from ..core.source import Source, SourceInfo

URL = "https://download.inep.gov.br/microdados/microdados_censo_da_educacao_superior_2023.zip"
FILE = "microdados_censo_da_educacao_superior_2023.zip"


class Inep(Source):
    info = SourceInfo(
        id="inep",
        title="Censo da Educação Superior 2023",
        publisher="INEP",
        homepage="https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/microdados/censo-da-educacao-superior",
        license="Dados abertos do governo federal",
        description="Estudantes matriculados em cursos presenciais de graduação e instituições que os oferecem, no município do curso. O "
        "ensino a distância fica de fora.",
        used_for=["Estudantes universitários"],
    )
    info_en = {
        "title": "Higher Education Census 2023",
        "description": "Students enrolled in in-person undergraduate courses, and the institutions teaching them, by "
        "municipality of the course. Distance learning is left out.",
        "used_for": ["University students"],
    }

    def fetch(self, force=False):
        self.download(URL, FILE, force=force, expect_binary=True)

    def process(self):
        enrol, institutions = {}, {}
        with zipfile.ZipFile(self.raw_dir / FILE) as z:
            member = next(n for n in z.namelist() if n.upper().endswith(".CSV") and "CADASTRO_CURSOS" in n.upper())
            with z.open(member) as raw:
                rows = csv.reader(io.TextIOWrapper(raw, encoding="latin-1", newline=""), delimiter=";")
                col = {name: i for i, name in enumerate(next(rows))}
                muni, ies, students, mode, dim = (
                    col[k] for k in ("CO_MUNICIPIO", "CO_IES", "QT_MAT", "TP_MODALIDADE_ENSINO", "TP_DIMENSAO")
                )
                for r in rows:
                    # mode 1 = presencial; dimension 1 = in-person courses offered in Brazil.
                    if r[mode] != "1" or r[dim] != "1" or not r[muni]:
                        continue
                    n = int(r[students] or 0)
                    enrol[r[muni]] = enrol.get(r[muni], 0) + n
                    if n:
                        institutions.setdefault(r[muni], set()).add(r[ies])
        print(f"    {sum(enrol.values()):,} in-person enrolments in {len(enrol)} municipalities")
        return {
            "vintage": "Censo da Educação Superior 2023",
            "_files": [FILE],
            # Municipalities without an in-person course are absent (their enrolment is 0).
            "muni": {c: {"enrol_inperson": n, "institutions": len(institutions.get(c, ()))} for c, n in sorted(enrol.items())},
        }
