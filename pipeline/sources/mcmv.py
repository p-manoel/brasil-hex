"""Minha Casa, Minha Vida: homes contracted in each municipality since the programme began in 2009 (Ministério das Cidades). Codes have six digits.

Two files that do not overlap:

- Subsidised: homes the federal budget pays for nearly in full (FAR, Rural, Entidades, Oferta Pública, FNHIS). One row per development.
- Financed: homes bought with a loan and a discount from the workers' fund (FGTS). One row per municipality and year of the loan. The file is of FGTS housing
  loans under the programme's rules, so a few rows are dated before 2009; those, the rows without a year and
  the 12 homes without a municipality are left out (1,981 homes in all). It includes the
  years when the programme was called Casa Verde e Amarela (2020 to 2022).

`subsidised` leaves out cancelled homes. `pending` is the subsidised homes not delivered yet and not cancelled. The file of loans does not say which homes are ready.
"""

from __future__ import annotations

import csv
import io
import zipfile
from collections import Counter

from ..core.source import Source, SourceInfo
from .ibge_localidades import IbgeLocalidades, by_prefix6

BASE = "https://www.gov.br/cidades/pt-br/acesso-a-informacao/acoes-e-programas/habitacao/programa-minha-casa-minha-vida"
SUBSIDISED, FINANCED = "view_dados_abertos_ogu_20261127.zip", "view_dados_abertos_fgts_sintetico_20261130.zip"
FIRST_YEAR, LAST_YEAR = 2009, 2026


def subsidised(rows, codes: dict[str, str]) -> tuple[Counter, Counter]:
    """Homes contracted and not cancelled, and those of them not delivered, by municipality."""
    homes, pending = Counter(), Counter()
    for r in rows:
        code = codes[r["cod_ibge"].replace(".", "")]
        n, given, open_, gone = (int(r[k].replace(".", "") or 0) for k in ("qtd_uh", "qtd_uh_entregues", "qtd_uh_vigentes", "qtd_uh_distratadas"))
        if n != given + open_ + gone:
            raise ValueError(f"mcmv: the parts of development {r['cod_operacao']} do not add up")
        homes[code] += given + open_
        pending[code] += open_
    return homes, pending


def financed(rows, codes: dict[str, str]) -> Counter:
    out = Counter()
    for r in rows:
        year = r["num_ano_financiamento"]
        if r["cod_ibge"] and year and FIRST_YEAR <= int(year) <= LAST_YEAR:
            out[codes[r["cod_ibge"]]] += int(r["qtd_uh_financiadas"].replace(".", ""))
    return out


class Mcmv(Source):
    info = SourceInfo(
        id="mcmv",
        title="Minha Casa, Minha Vida: moradias contratadas por município",
        publisher="Ministério das Cidades",
        homepage=f"{BASE}/bases-de-dados-do-programa-minha-casa-minha-vida",
        license="Dados abertos do governo federal",
        description="Moradias subsidiadas pelo orçamento federal e moradias financiadas com desconto do FGTS, contratadas de 2009 a novembro de 2026.",
        used_for=["Minha Casa, Minha Vida"],
    )
    info_en = {
        "title": "Minha Casa, Minha Vida: homes contracted by municipality",
        "description": "Homes subsidised by the federal budget and homes financed with a discount from the workers' fund (FGTS), contracted from 2009 to November 2026.",
        "used_for": ["Minha Casa, Minha Vida"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        for name in (SUBSIDISED, FINANCED):
            self.download(f"{BASE}/arquivos/{name}", name, force=force, expect_binary=True)

    def rows(self, name: str):
        with zipfile.ZipFile(self.raw_dir / name) as z, z.open(z.namelist()[0]) as raw:
            yield from csv.DictReader(io.TextIOWrapper(raw, "latin-1", newline=""), delimiter=";")

    def process(self):
        codes = by_prefix6()
        (homes, pending), loans = subsidised(self.rows(SUBSIDISED), codes), financed(self.rows(FINANCED), codes)
        print(f"    {homes.total():,} subsidised homes, {pending.total():,} of them pending; {loans.total():,} financed")
        # The files list every contract: a municipality in neither has none.
        return {"vintage": "Ministério das Cidades, 11/2026", "_files": [SUBSIDISED, FINANCED], "years": [FIRST_YEAR, LAST_YEAR],
                "muni": {c: {"subsidised": homes[c], "pending": pending[c], "financed": loans[c]} for c in sorted({*homes, *loans})}}
