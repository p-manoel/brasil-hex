"""Physicians registered in CNES by municipality of the workplace, one month, from TabNet (see _tabnet.py): "individuals", all
medical occupations.

Each physician is counted in ONE place. CNES flags a single record of a person's several (field CPFUNICO), so whoever works in
two municipalities appears in only one of them: the municipalities add up to the national total, but small towns served by
doctors from elsewhere come out too low. All 82 municipalities without a row in 11/2026 have medical jobs in the registry's other
table (cnes/cnv/proc02br.def, which counts jobs). So a missing municipality is unknown, never "no doctor". A state's sum
is only wrong for people who work in two states. Whether someone registered in two specialties counts twice is not documented.
"""

from __future__ import annotations

from ..core.source import Source, SourceInfo
from . import _tabnet
from .ibge_localidades import IbgeLocalidades

MONTH = "2026-11"
FILE = f"doctors_{MONTH}.html"


class Doctors(Source):
    info = SourceInfo(
        id="doctors",
        title="CNES: médicos por município",
        publisher="Ministério da Saúde / DataSUS",
        homepage="https://datasus.saude.gov.br/informacoes-de-saude-tabnet/",
        license="Dados abertos do governo federal",
        description="Médicos cadastrados em estabelecimentos de saúde. Cada um conta em um só município, mesmo que trabalhe em vários.",
        used_for=["Médicos"],
    )
    info_en = {
        "title": "CNES: physicians by municipality",
        "description": "Physicians registered at health facilities. Each counts in one municipality only, even when working in several.",
        "used_for": ["Physicians"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        form = _tabnet.body("Município", "Médicos", "Quantidade", f"pfbr{MONTH[2:4]}{MONTH[5:]}.dbf", SMédicos="TODAS_AS_CATEGORIAS__")
        _tabnet.download(self.id, "cnes/cnv/prid02br.def", form, FILE, force=force)

    def process(self):
        muni, unplaced, total = _tabnet.add_up([self.raw_dir / FILE], {"Total": "doctors"})
        if unplaced["doctors"]:
            raise ValueError(f"doctors: {unplaced['doctors']} without a municipality")
        return {"vintage": f"CNES, {MONTH[5:]}/{MONTH[:4]}", "_files": [FILE], "month": MONTH, "muni": muni, "total": total["doctors"]}
