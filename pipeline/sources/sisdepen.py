"""SENAPPEN, SISDEPEN, second half of 2025: every prison with its places and prisoners.

Kept: the rows of kind "Cela física" (1,360 prisons). Left out: house arrest and electronic tags without a cell
("Prisão domiciliar", 172 rows, 233,081 people), who occupy no place in a prison.

- Places are the sum of the two printed totals (men and women) of question 1.3; closed cells are not in them.
- Two prisons in Goiás come without a municipality: `code` is None. They count for the state only.
- Five prisons are federal. They count in the state where they stand, and `federal` marks them.
- "Working" is None where the prison left question 6.1 blank (56 prisons, 6,520 prisoners).
- People studying are not read: the file counts enrolments over the half-year, not people.
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._resource_util import UFS

YEAR, HALF, DATE = 2025, 2, "2025-12-31"
FILE = "sisdepen_2025_2.csv"
URL = "https://www.gov.br/senappen/pt-br/servicos/sisdepen/bases-de-dados/2025/19o-ciclo-base-de-dados-2025-2-semestre.csv/@@download/file"
# What this edition adds up to. A new edition changes them on purpose, never by accident.
PUBLISHED = {"units": 1360, "held": 727_895, "places": 506_307}
SEX = {"Masculino": "m", "Feminino": "f", "Misto": "mf"}


def number(text: str) -> int | None:
    text = (text or "").strip()
    return round(float(text.replace(",", "."))) if text else None


def total(values: list[int | None]) -> int | None:
    """Sum of the known values, or None when there is none."""
    known = [v for v in values if v is not None]
    return sum(known) if known else None


def column(head: list[str], start: str, end: str) -> int:
    found = [i for i, c in enumerate(head) if c.startswith(start) and c.endswith(end)]
    if len(found) != 1:
        raise ValueError(f"{len(found)} columns {start!r} … {end!r}")
    return found[0]


def prisons(rows: list[list[str]]) -> list[dict]:
    """The prisons of the file; `rows` starts with the header."""
    head, *body = rows
    kind, name, level, uf, code, sex = (head.index(c) for c in (
        "Tipo do Estabelecimento", "Nome do Estabelecimento", "Âmbito", "UF", "Código IBGE",
        "1.1 Estabelecimento originalmente destinado a pessoa privadas de liberdade do sexo"))
    places = [column(head, "1.3", f"| {s} | Total") for s in ("Masculino", "Feminino")]
    held = head.index("4.1 População prisional | Total")
    pretrial = [i for i, c in enumerate(head) if c.startswith("4.1") and "provisórios" in c and c.split("|")[-1].strip() == "Total"]
    if len(pretrial) != 1:
        raise ValueError(f"{len(pretrial)} pre-trial totals")
    work = [i for i, c in enumerate(head) if c.startswith("6.1") and c.split("|")[-1].strip() == "Total"]
    out = []
    for r in body:
        if r[kind] != "Cela física":
            continue
        c = r[code].split(".")[0].strip() or None
        if c and UFS.get(c[:2]) != r[uf]:
            raise ValueError(f"{r[name]}: code {c} is not in {r[uf]}")
        out.append({"name": " ".join(r[name].split()), "uf": r[uf], "code": c, "federal": r[level] == "Federal", "sex": SEX[r[sex]],
                    "places": total([number(r[i]) for i in places]), "held": number(r[held]), "pretrial": number(r[pretrial[0]]),
                    "working": total([number(r[i]) for i in work])})
    return out


class Sisdepen(Source):
    info = SourceInfo(
        id="sisdepen",
        title="SISDEPEN: vagas e presos de cada presídio, 2º semestre de 2025",
        publisher="Secretaria Nacional de Políticas Penais (SENAPPEN)",
        homepage="https://www.gov.br/senappen/pt-br/servicos/sisdepen",
        license="Dados abertos do governo federal",
        description="Presídios com vagas, presos, presos ainda sem julgamento e presos que trabalham, informados por cada unidade. "
        "Quem cumpre prisão domiciliar fica fora.",
        used_for=["Camada Presídios", "Lente Lotação dos presídios", "Presídios no painel do estado"],
    )
    info_en = {
        "title": "SISDEPEN: places and prisoners in each prison, second half of 2025",
        "description": "Prisons with their places, prisoners, prisoners awaiting trial and prisoners who work, as reported by each prison. "
        "People under house arrest are left out.",
        "used_for": ["Prisons layer", "Prison crowding lens", "Prisons in the state panel"],
    }

    def fetch(self, force=False):
        self.download(URL, FILE, force=force, expect_binary=True)

    def process(self):
        with open(self.raw_dir / FILE, encoding="utf-8-sig", newline="") as f:
            out = prisons(list(csv.reader(f, delimiter=";")))
        got = {"units": len(out), "held": sum(p["held"] for p in out), "places": sum(p["places"] for p in out)}
        if got != PUBLISHED:
            raise ValueError(f"SISDEPEN changed: {got}, expected {PUBLISHED}")
        print(f"    {got['units']:,} prisons, {got['held']:,} prisoners for {got['places']:,} places ({got['held'] / got['places']:.1%}); "
              f"no municipality: {sum(p['code'] is None for p in out)}, federal: {sum(p['federal'] for p in out)}")
        return {"vintage": "SISDEPEN 2025/2", "_files": [FILE], "year": YEAR, "half": HALF, "date": DATE, "prisons": out}
