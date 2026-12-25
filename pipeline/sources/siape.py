"""Federal civil servants on the pay sheet of one month (SIAPE), added up by the state where they work, in whole reais. No names, no single pay leave this file.

people       in the pay sheet, active; base: basic pay before the cut at the ceiling; indemnities: food, transport, housing and nursery aid, daily allowances and
             the like, which pay no income tax; occasional, thirteenth, holidays: the other columns of the file.
A person can have several rows in the register (a post and a function). The state is the one named in any of them; people without any, or with two, are
in "none" (4.5%: mostly staff lent to the public health service of states and towns).
Not in SIAPE: the armed forces, Congress, the courts, the prosecutors, the Central Bank and the state companies. Some registers are secret and have no pay.
"""

import csv
import io
import zipfile
from collections import Counter

from ..core.source import Source, SourceInfo
from ._kept import get

MONTH = "202610"
URL = f"https://portaldatransparencia.gov.br/download-de-dados/servidores/{MONTH}_Servidores_SIAPE"
FILE = f"{MONTH}_Servidores_SIAPE.zip"
COLUMNS = {"base": "REMUNERAÇÃO BÁSICA BRUTA (R$)", "indemnities": "TOTAL DE VERBAS INDENIZATÓRIAS (R$)(*)", "occasional": "OUTRAS REMUNERAÇÕES EVENTUAIS (R$)",
           "thirteenth": "GRATIFICAÇÃO NATALINA (R$)", "holidays": "FÉRIAS (R$)"}
NOWHERE = "-1"


def rows(z: zipfile.ZipFile, part: str):
    with z.open(f"{MONTH}_{part}.csv") as f:
        yield from csv.DictReader(io.TextIOWrapper(f, encoding="cp1252", newline=""), delimiter=";")


class Siape(Source):
    info = SourceInfo(
        id="siape",
        title="Folha dos servidores civis federais (SIAPE)",
        publisher="Controladoria-Geral da União, Portal da Transparência",
        homepage="https://portaldatransparencia.gov.br/servidores",
        license="Dados abertos do governo federal",
        description="Servidores civis do Poder Executivo federal na folha de um mês, com remuneração básica e verbas indenizatórias, somados pelo estado onde trabalham.",
        used_for=["Servidores federais por estado"],
    )
    info_en = {
        "title": "Pay sheet of the federal civil servants (SIAPE)",
        "description": "Civil servants of the federal executive on one month's pay sheet, with basic pay and indemnities, added up by the state where they work.",
        "used_for": ["Federal staff by state"],
    }

    def fetch(self, force=False):
        get(self.id, URL, FILE, force=force)

    def process(self):
        where, total = {}, {}
        with zipfile.ZipFile(self.raw_dir / FILE) as z:
            for r in rows(z, "Cadastro"):
                if (uf := r["UF_EXERCICIO"]) != NOWHERE:
                    where.setdefault(r["Id_SERVIDOR_PORTAL"], set()).add(uf)
            seen = set()
            for r in rows(z, "Remuneracao"):
                who = r["Id_SERVIDOR_PORTAL"]
                if not who or not who.isdigit():
                    continue  # the notes at the end of the file
                ufs = where.get(who, ())
                row = total.setdefault(next(iter(ufs)) if len(ufs) == 1 else "none", Counter())
                row["people"] += who not in seen
                seen.add(who)
                for k, c in COLUMNS.items():
                    row[k] += round(float(r[c].replace(",", ".")) * 100)
        states = {uf: {"people": x["people"], **{k: round(x[k] / 100) for k in COLUMNS}} for uf, x in sorted(total.items())}
        if len(states) != 28 or min(x["people"] for x in states.values()) < 100:
            raise ValueError("siape: must hold 27 states and the people without one")
        return {"vintage": f"SIAPE, {MONTH[4:]}/{MONTH[:4]}", "_files": [FILE], "month": f"{MONTH[:4]}-{MONTH[4:]}", "states": states}
