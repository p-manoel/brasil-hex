"""INEP Ideb 2025: the 0-10 score of public schools, by municipality, state and for Brazil, at three stages.

The score is the pass rate times the standardised Saeb result, so it cannot be added up. For the states and Brazil this
module keeps the scores INEP publishes for them. "-" (no published result) is unknown, never 0.
"""

from __future__ import annotations

import io
import zipfile

import openpyxl

from ..core.source import Source, SourceInfo

YEAR = 2025
BASE = "https://download.inep.gov.br/ideb/resultados"
STAGES = {"early": "anos_iniciais", "late": "anos_finais", "high": "ensino_medio"}  # years 1-5, years 6-9, secondary
MUNI_FILES = {k: f"divulgacao_{v}_municipios_{YEAR}.zip" for k, v in STAGES.items()}
STATE_FILE, BRAZIL_FILE = f"divulgacao_regioes_ufs_ideb_{YEAR}.zip", f"divulgacao_brasil_ideb_{YEAR}.zip"
SCORE = f"VL_OBSERVADO_{YEAR}"
TABS = {"early": ("(Anos Iniciais)", "(AI)"), "late": ("(Anos Finais)", "(AF)"), "high": ("(EM)",)}  # how each sheet's name ends
PUBLIC, STATE_RUN = "Pública", "Estadual"

STATES = {
    "Rondônia": "11", "Acre": "12", "Amazonas": "13", "Roraima": "14", "Pará": "15", "Amapá": "16", "Tocantins": "17", "Maranhão": "21",
    "Piauí": "22", "Ceará": "23", "R. G. do Norte": "24", "Paraíba": "25", "Pernambuco": "26", "Alagoas": "27", "Sergipe": "28", "Bahia": "29",
    "Minas Gerais": "31", "Espírito Santo": "32", "Rio de Janeiro": "33", "São Paulo": "35", "Paraná": "41", "Santa Catarina": "42",
    "R. G. do Sul": "43", "M. G. do Sul": "50", "Mato Grosso": "51", "Goiás": "52", "Distrito Federal": "53",
}
REGIONS = {"Norte", "Nordeste", "Sudeste", "Sul", "Centro-Oeste"}


def score(v) -> float | None:
    """A cell of the score column: a number from 0 to 10, or "-" for unpublished. Anything else is an error."""
    if isinstance(v, str):
        v = v.strip().replace(",", ".")
        if v == "-":
            return None
    x = float(v)
    if not 0 <= x <= 10:
        raise ValueError(f"Ideb score out of range: {v!r}")
    return x


def body(rows: list[tuple]) -> tuple[list[tuple], int]:
    """The rows under the row of column codes, and the position of this year's score."""
    head = next((i for i, r in enumerate(rows) if SCORE in r), None)
    if head is None:
        raise ValueError(f"no {SCORE} column")
    return rows[head + 1:], rows[head].index(SCORE)


def by_municipality(rows: list[tuple]) -> dict[str, float | None]:
    """7-digit code -> score of the public schools (all public networks together)."""
    data, col = body(rows)
    out = {}
    for r in data:
        code, network = str(r[1] or ""), r[3]
        if network != PUBLIC or len(code) != 7 or not code.isdigit():
            continue
        if code in out:
            raise ValueError(f"municipality {code} appears twice")
        out[code] = score(r[col])
    return out


def by_place(rows: list[tuple], codes: dict[str, str]) -> dict[str, float | None]:
    """Place code -> score. Networks carry footnote marks ("Pública (4)"). The state sheet of secondary school has no
    "Pública" row, so it falls back to the state-run schools, which hold nearly all public secondary pupils."""
    data, col = body(rows)
    found: dict[str, dict] = {}
    for r in data:
        if not r[0] or not r[1]:
            continue  # blank rows and footnotes
        name, network = str(r[0]).strip(), str(r[1]).split("(")[0].strip()
        if name in REGIONS:
            continue
        if name not in codes:
            raise ValueError(f"unknown place {name!r}")
        found.setdefault(codes[name], {})[network] = r[col]
    if missing := set(codes.values()) - set(found):
        raise ValueError(f"places without a row: {sorted(missing)}")
    return {c: score(n[PUBLIC] if PUBLIC in n else n[STATE_RUN]) for c, n in sorted(found.items())}


class Ideb(Source):
    info = SourceInfo(
        id="ideb",
        title="Ideb 2025, Índice de Desenvolvimento da Educação Básica",
        publisher="INEP",
        homepage="https://www.gov.br/inep/pt-br/areas-de-atuacao/pesquisas-estatisticas-e-indicadores/ideb",
        license="Dados abertos do governo federal",
        description="Nota de 0 a 10 das escolas públicas em cada etapa do ensino. Combina a taxa de aprovação com o resultado dos alunos nas "
        "provas de português e matemática do Saeb.",
        used_for=["Lente Ideb", "Notas das escolas públicas nos painéis"],
    )
    info_en = {
        "title": "Ideb 2025, Basic Education Development Index",
        "description": "Score from 0 to 10 of public schools at each stage of schooling. It combines the pass rate with pupils' results in the "
        "Saeb Portuguese and mathematics tests.",
        "used_for": ["Ideb lens", "Public school scores in the panels"],
    }

    def fetch(self, force=False):
        for name in (BRAZIL_FILE, STATE_FILE, *MUNI_FILES.values()):
            self.download(f"{BASE}/{name}", name, force=force, expect_binary=True)

    def sheets(self, name: str) -> dict[str, list[tuple]]:
        """Sheet name -> rows."""
        with zipfile.ZipFile(self.raw_dir / name) as z:
            member = next(n for n in z.namelist() if n.endswith(".xlsx"))
            book = openpyxl.load_workbook(io.BytesIO(z.read(member)), read_only=True)
            return {s.title.strip(): list(s.iter_rows(values_only=True)) for s in book.worksheets}

    def process(self):
        muni: dict[str, dict] = {}
        for stage, name in MUNI_FILES.items():
            scores = by_municipality(next(iter(self.sheets(name).values())))
            print(f"    {stage}: {sum(v is not None for v in scores.values()):,} of {len(scores):,} municipalities with a score")
            for code, v in scores.items():
                muni.setdefault(code, dict.fromkeys(STAGES))[stage] = v
        published: dict[str, dict] = {}
        for name, codes in ((BRAZIL_FILE, {"Brasil": "1"}), (STATE_FILE, STATES)):
            sheets = self.sheets(name)
            for stage, ends in TABS.items():
                rows = next(rows for tab, rows in sheets.items() if tab.endswith(ends))
                for code, v in by_place(rows, codes).items():
                    published.setdefault(code, {})[stage] = v
        return {"vintage": f"Ideb {YEAR}", "_files": [BRAZIL_FILE, STATE_FILE, *MUNI_FILES.values()], "year": YEAR,
                "muni": dict(sorted(muni.items())), "published": published}
