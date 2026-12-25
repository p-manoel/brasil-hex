"""Anatel mobile coverage: the share of a municipality's residents who live where some operator offers 4G and 5G.

It is a prediction by Anatel's radio model (signal outdoors, from the licensed stations), not a measurement of signal or
speed, and "all operators" means at least one of them. Residents are those of the 2022 census. `4G` and `5G` are read as separate technologies:
the file also has sums such as "3G4G5G". A share of 0 is a true zero: the municipality has a row and nobody is covered.

Boa Esperança do Norte (5101837) is missing from the file, so it is unknown, and its residents are still counted in the
municipalities it left. The two rows of lagoons (4300001 and 4300002) have no residents and are left out.

The file gives the share and the residents; `covered` is their product, so that cities and states can add up. The published
national series (evolucao_cobertura_brasil.csv) is the check: 73.78% with 5G and 93.74% with 4G in September 2026.
"""

from __future__ import annotations

import csv

from ..core import fetch
from ..core.source import Source, SourceInfo

URL = "https://www.anatel.gov.br/dadosabertos/paineis_de_dados/infraestrutura/cobertura_movel.zip"
PERIOD = "2026_09"
FILE = f"Cobertura_{PERIOD}_Municipios.csv"
LAGOONS = {"4300001", "4300002"}
TECH = {"4G": "4g", "5G": "5g"}


def number(text: str) -> float | None:
    return float(text.replace(".", "").replace(",", ".")) if text.strip() else None


def coverage(rows) -> dict[str, dict]:
    """Municipality code -> {residents, 4g, 5g}: people covered by at least one operator."""
    out: dict[str, dict] = {}
    for r in rows:
        code, tech = r["Código Município"], r["Tecnologia"]
        if r["Operadora"] != "Todas" or tech not in TECH or code in LAGOONS:
            continue
        share, people = number(r["% moradores cobertos"]), number(r["Moradores"])
        if share is None or people is None or not 0 <= share <= 1.0001:
            raise ValueError(f"{code} {tech}: share {share!r}, residents {people!r}")
        row = out.setdefault(code, {"residents": int(people)})
        if TECH[tech] in row or row["residents"] != people:
            raise ValueError(f"{code}: {tech} appears twice or with other residents")
        row[TECH[tech]] = round(min(share, 1) * people)
    if bad := [c for c, r in out.items() if len(r) != 1 + len(TECH)]:
        raise ValueError(f"municipalities without 4G or 5G rows: {bad[:5]}")
    return dict(sorted(out.items()))


class Anatel(Source):
    info = SourceInfo(
        id="anatel",
        title="Cobertura móvel 4G e 5G (setembro de 2026)",
        publisher="Anatel",
        homepage="https://informacoes.anatel.gov.br/paineis/infraestrutura/panorama",
        license="Dados abertos do governo federal",
        description="Parcela dos moradores que vivem onde pelo menos uma operadora oferece 4G e 5G, segundo o modelo de propagação de sinal "
        "da Anatel. É uma previsão de cobertura, não uma medição do sinal nem da velocidade.",
        used_for=["Cobertura 5G", "Cobertura 4G"],
    )
    info_en = {
        "title": "4G and 5G mobile coverage (September 2026)",
        "description": "Share of residents living where at least one operator offers 4G and 5G, according to Anatel's signal "
        "propagation model. It is a coverage prediction, not a measurement of signal or speed.",
        "used_for": ["5G coverage", "4G coverage"],
    }

    def fetch(self, force=False):
        fetch.download_zip_member(self.id, URL, FILE, FILE, force=force)

    def process(self):
        with open(self.raw_dir / FILE, encoding="utf-8-sig", newline="") as f:
            muni = coverage(csv.DictReader(f, delimiter=";"))
        people = sum(m["residents"] for m in muni.values())
        for k in TECH.values():
            print(f"    {k}: {sum(m[k] for m in muni.values()) / people:.2%} of residents; zero in {sum(m[k] == 0 for m in muni.values()):,} of {len(muni):,} municipalities")
        return {"vintage": "Setembro de 2026", "_files": [FILE], "period": PERIOD.replace("_", "-"), "muni": muni}
