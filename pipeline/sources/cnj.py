"""CNJ, Justiça em Números 2026: cases, cost and speed of each state court in 2025.

Two files. The open data (zip) has a table by court and year: only the rows of the state courts ("Estadual") of 2025 are read, and
"TJ" is their national total. The time to a judgment is not in it, so RULING copies it from the report (relatorio-justica-em-numeros2026-1.pdf),
Figure 287, page 336, "Conhecimento" bars: mean time from the start of a case to the judgment, first instance, before enforcement.
All 28 bars were read again against that page on 2026-12-24.

The court of the Federal District (TJDFT) is kept and paid by the federal government (Constitution, art. 21, XIII).
"""

from __future__ import annotations

import csv
import io
import zipfile

from ..core.source import Source, SourceInfo

YEAR = 2025
FILE, REPORT = "justica_em_numeros.zip", "justica_em_numeros_2026.pdf"
URL = "https://www.cnj.jus.br/wp-content/uploads/2026/09/17-set-2026.zip"
REPORT_URL = "https://www.cnj.jus.br/wp-content/uploads/2026/06/relatorio-justica-em-numeros2026-1.pdf"
FIELDS = {"pending": "cp", "new": "cn", "closed": "tbaix", "cost": "dpj", "judges": "mag", "staff": "serv"}
# Months to a judgment in 2025: Figure 287, page 336 of the report ("1a e 10m" = 22).
RULING = {"BR": 16, "AC": 10, "AL": 16, "AM": 10, "AP": 10, "BA": 22, "CE": 19, "DF": 7, "ES": 21, "GO": 12, "MA": 14, "MG": 18, "MS": 16, "MT": 15,
          "PA": 22, "PB": 14, "PE": 21, "PI": 24, "PR": 15, "RJ": 18, "RN": 13, "RO": 8, "RR": 7, "RS": 21, "SC": 17, "SE": 11, "SP": 13, "TO": 16}


def number(text: str) -> int | None:
    text = (text or "").strip()
    return None if text.lower() in ("", "nd", "na", "-") else round(float(text.replace(",", ".")))


def courts(rows, year: int = YEAR) -> dict[str, dict]:
    """UF (and "BR", the published total) -> figures of the state court."""
    out = {}
    for r in rows:
        if r["ano"] == str(year) and r["justica"] == "Estadual":
            uf = {"TJ": "BR", "TJDFT": "DF"}.get(r["sigla"], r["sigla"][2:])
            out[uf] = {k: number(r[c]) for k, c in FIELDS.items()} | {"ruling_months": RULING[uf]}
    return out


class Cnj(Source):
    info = SourceInfo(
        id="cnj",
        title="Justiça em Números 2026: tribunais estaduais em 2025",
        publisher="Conselho Nacional de Justiça (CNJ)",
        homepage="https://www.cnj.jus.br/pesquisas-judiciarias/justica-em-numeros/",
        license="Dados abertos",
        description="Processos à espera, encerrados e novos, custo, juízes e servidores de cada Tribunal de Justiça. "
        "O tempo até a sentença vem da figura 287 (página 336) do relatório.",
        used_for=["Justiça estadual, no painel do estado"],
    )
    info_en = {
        "title": "Justiça em Números 2026: state courts in 2025",
        "description": "Cases waiting, closed and new, cost, judges and staff of each state court. The time to a judgment comes from figure 287 (page 336) of the report.",
        "used_for": ["State courts, in the state panel"],
    }

    def fetch(self, force=False):
        self.download(URL, FILE, force=force, expect_binary=True)
        self.download(REPORT_URL, REPORT, force=force, expect_binary=True)

    def process(self):
        with zipfile.ZipFile(self.raw_dir / FILE) as z:
            (name,) = [n for n in z.namelist() if n.split("/")[-1].startswith("JN_")]
            with z.open(name) as f:
                out = courts(csv.DictReader(io.TextIOWrapper(f, "latin1"), delimiter=";"))
        total = out.pop("BR")
        if len(out) != 27:
            raise ValueError(f"{len(out)} state courts")
        for k in FIELDS:
            if abs(sum(c[k] for c in out.values()) - total[k]) > 27:  # cost is rounded court by court
                raise ValueError(f"{k}: the courts do not add up to the published {total[k]:,}")
        print("    " + ", ".join(f"{k} {total[k]:,}" for k in FIELDS) + f", months to a judgment {total['ruling_months']}")
        return {"vintage": "Justiça em Números 2026 (2025)", "_files": [FILE, REPORT], "year": YEAR, "nation": total, "states": out}
