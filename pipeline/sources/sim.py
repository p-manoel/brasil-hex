"""Deaths from external causes by municipality of residence (Ministry of Health, SIM), from TabNet (see _tabnet.py).

The table lists only municipalities with at least one such death in the year. Deaths whose municipality is unknown are
counted apart. The place is where the victim lived, not where the death happened: for transport accidents (V01-V99: road,
and also rail, water and air) that is often another municipality.
"""

from __future__ import annotations

from ..core.source import Source, SourceInfo
from . import _tabnet
from .ibge_localidades import IbgeLocalidades

YEARS = [2023, 2024, 2025]  # 2026 is still preliminary
GROUPS = {"X85-Y09": "assault", "Y10-Y34": "undetermined", "V01-V99": "transport"}  # ICD-10 blocks
FILE = "external_causes_{}.html"


class Sim(Source):
    info = SourceInfo(
        id="sim",
        title="Sistema de Informações sobre Mortalidade (SIM): causas externas",
        publisher="Ministério da Saúde / DataSUS",
        homepage="https://datasus.saude.gov.br/informacoes-de-saude-tabnet/",
        license="Dados abertos do governo federal",
        description="Mortes por agressão, por causa externa de intenção indeterminada e por acidente de transporte, "
        "pelo município em que a vítima morava.",
        used_for=["Mortes de intenção indeterminada", "Mortes por acidente de transporte"],
    )
    info_en = {
        "title": "Mortality Information System (SIM): external causes",
        "description": "Deaths by assault, from external causes of undetermined intent and in transport accidents, "
        "by the municipality where the victim lived.",
        "used_for": ["Deaths of undetermined intent", "Transport deaths"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        for y in YEARS:
            form = _tabnet.body("Município", "Grande_Grupo_CID10", "Óbitos_p/Residênc", f"extbr{y % 100}.dbf",
                                SGrande_Grupo_CID10="TODAS_AS_CATEGORIAS__")
            _tabnet.download(self.id, "sim/cnv/ext10br.def", form, FILE.format(y), force=force)

    def process(self):
        files = [FILE.format(y) for y in YEARS]
        muni, unplaced, total = _tabnet.add_up([self.raw_dir / f for f in files], GROUPS)
        return {"vintage": f"SIM {YEARS[0]}-{YEARS[-1]}", "_files": files, "years": YEARS, "muni": muni, "unplaced": unplaced, "total": total}
