"""Pé-de-Meia, the savings paid to low-income pupils of public secondary schools (Portal da Transparência), by municipality.

The portal's files list every payment, with the name of the pupils who are of age. Nothing of that is kept: each monthly file is read in a temporary folder,
counted and deleted, and the only thing saved, in data/raw too, is the totals per municipality.

`students`  pupils paid for attending classes in one month, the main one of the latest file. Names of children are blanked, so nobody can count the different
            pupils of a year. One month has one attendance payment per pupil; late payments made by a later file are missing.
`paid`      reais of a whole year, all kinds of payment, less what was returned (negative rows). Part of it, the R$ 1,000 for each school year passed, can only
            be drawn after graduating.
"""

from __future__ import annotations

import csv
import io
import json
import tempfile
import zipfile
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from ..core import fetch
from ..core.source import Source, SourceInfo
from .federal_transfers import cents
from .ibge_localidades import IbgeLocalidades
from .transfers import CAUC, CAUC_URL, siafi_codes

YEAR = 2025
MONTHS = [f"{YEAR}{m:02}" for m in range(1, 13)]
LATEST, CLASSES = "202606", "Abril 2026"  # the latest file, and the month of classes it mainly pays for
ATTENDANCE = "02"
PAGE = "https://portaldatransparencia.gov.br/download-de-dados/pe-de-meia"
FILE = f"totals_{YEAR}_{LATEST}.json"
NORONHA = {"3001": "2605459"}  # Fernando de Noronha is a district of Pernambuco, so the CAUC file of municipalities leaves it out


def add_up(rows) -> tuple[Counter, Counter]:
    """One file, by SIAFI code: pupils paid for attending in CLASSES, and cents of every payment."""
    students, paid = Counter(), Counter()
    for r in rows:
        siafi, value = r["CÓDIGO MUNICÍPIO SIAFI"].strip(), cents(r["VALOR PARCELA"])
        paid[siafi] += value
        if value > 0 and r["CÓDIGO TIPO INCENTIVO"] == ATTENDANCE and r["PERÍODO INCENTIVO"].strip() == CLASSES:
            students[siafi] += 1
    return students, paid


def month(m: str) -> tuple[Counter, Counter]:
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "month.zip"
        fetch._fetch_to(f"{PAGE}/{m}", path, 600, None, True)
        with zipfile.ZipFile(path) as z, z.open(z.namelist()[0]) as raw:
            return add_up(csv.DictReader(io.TextIOWrapper(raw, "latin-1", newline=""), delimiter=";"))


class PeDeMeia(Source):
    info = SourceInfo(
        id="pe_de_meia",
        title="Pé-de-Meia: estudantes e valor pago por município",
        publisher="Portal da Transparência (CGU)",
        homepage=PAGE,
        license="Dados abertos do governo federal",
        description=f"Estudantes de baixa renda do ensino médio público pagos pela frequência de abril de 2026, e o valor de todos os pagamentos de {YEAR}. Só os totais por município são guardados, sem nomes.",
        used_for=["Pé-de-Meia"],
    )
    info_en = {
        "title": "Pé-de-Meia: pupils and amount paid by municipality",
        "description": f"Low-income pupils of public secondary schools paid for attending classes in April 2026, and the amount of every payment of {YEAR}. Only totals per municipality are kept, without names.",
        "used_for": ["Pé-de-Meia"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        self.download(CAUC_URL, CAUC, force=force, expect_binary=True)

        def write(tmp: Path) -> None:
            with ProcessPoolExecutor(4) as pool:
                (students, _), *year = pool.map(month, [LATEST, *MONTHS])
            paid = sum((cents_of for _, cents_of in year), Counter())  # a town whose returns pass its payments is left out: none does
            tmp.write_text(json.dumps({"students": students, "cents": paid}), encoding="utf-8")

        fetch.save_with(self.id, PAGE, FILE, write, force=force, extra={"partial": f"totals by municipality of {len(MONTHS) + 1} monthly files; the files, with names, are not kept"})

    def process(self):
        codes = {**{k: v[0] for k, v in siafi_codes((self.raw_dir / CAUC).read_text(encoding="latin-1").splitlines()).items()}, **NORONHA}
        got = {k: {codes[s]: n for s, n in v.items()} for k, v in json.loads((self.raw_dir / FILE).read_text(encoding="utf-8")).items()}
        students, paid = sum(got["students"].values()), sum(got["cents"].values()) / 1e11
        print(f"    {len(got['cents']):,} municipalities, {students:,} pupils, R$ {paid:.2f} bn")
        if not 2.5e6 < students < 5e6 or not 5 < paid < 20:
            raise ValueError("pe_de_meia: unexpected totals")
        return {"vintage": f"Portal da Transparência, {YEAR} e {LATEST[4:]}/{LATEST[:4]}", "_files": [CAUC, FILE], "year": YEAR, "classes": "2026-04",
                "muni": {c: {"students": got["students"].get(c, 0), "paid": round(got["cents"].get(c, 0) / 100)} for c in sorted({*got["students"], *got["cents"]})}}
