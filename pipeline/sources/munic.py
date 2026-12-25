"""Staff of each town hall by kind of tie (IBGE, Munic 2025): departments (direct) and agencies or foundations (indirect), and both added up.

The town hall's own answer. IBGE's total includes interns. The council (Câmara Municipal) is another body and is not in it.
null: did not answer, or answered for one part only (`direct` and `indirect` keep what was answered; Campinas has direct staff only). "No" to having
agencies is 0 there. An answer below FEWEST people is an error (Cajari, MA: 5 people for 16 thousand residents) and is null too, and so are
the ones in pipeline/data/corrections_br.json. Brasília (5300108) answered for the government of the Federal District, which does a state's work too: it is null here, and its staff are
in the state survey (pipeline/sources/estadic.py). Fernando de Noronha answers as a town although Pernambuco runs it: null for the same reason.
"""

import openpyxl

from ..core.corrections import corrected
from ..core.source import Source, SourceInfo
from ._kept import get

YEAR = 2025
FILE = f"Base_MUNIC_{YEAR}.xlsx"
URL = f"https://ftp.ibge.gov.br/Perfil_Municipios/{YEAR}/Base_de_Dados/{FILE}"
TIES = ("statutory", "clt", "appointed", "interns", "temporary")
BLANK = ("-", "(*) Não soube informar", "Não informou", "Recusa")
NO_TOWN_HALL = ("5300108", "2605459")
FEWEST = 50  # people


def staff(r: dict) -> dict | None:
    """{ties…, total, direct, indirect} of one row of the sheet."""
    def number(v):
        if isinstance(v, int):
            return v
        if v is not None and v not in BLANK:
            raise ValueError(f"munic: unexpected answer {v!r}")
        return None

    direct = [number(r[f"MREH01{i}"]) for i in range(1, 7)]
    indirect = [0] * 6 if r["MREH02"] == "Não" else [number(r[f"MREH03{i}"]) for i in range(1, 7)]
    if direct[5] is None or direct[5] < FEWEST:
        return None
    both = [None if a is None or b is None else a + b for a, b in zip(direct, indirect)]
    if None in both:
        both = [None] * 6
    elif sum(both[:5]) != both[5]:
        raise ValueError("munic: the ties do not add up to the total")
    return {**dict(zip(TIES, both)), "total": both[5], "direct": direct[5], "indirect": indirect[5]}


class Munic(Source):
    info = SourceInfo(
        id="munic",
        title="Servidores das prefeituras (Munic)",
        publisher="IBGE",
        homepage="https://www.ibge.gov.br/estatisticas/sociais/saude/10586-pesquisa-de-informacoes-basicas-municipais.html",
        license="Dados abertos do IBGE (citar a fonte)",
        description="Quantas pessoas trabalham para cada prefeitura e com que vínculo, segundo a resposta da própria prefeitura.",
        used_for=["Servidores municipais"],
    )
    info_en = {
        "title": "Staff of the town halls (Munic)",
        "description": "How many people work for each town hall and under what tie, as the town hall itself answered.",
        "used_for": ["Municipal staff"],
    }

    def fetch(self, force=False):
        get(self.id, URL, FILE, force=force)

    def process(self):
        sheet = openpyxl.load_workbook(self.raw_dir / FILE, read_only=True)["Recursos humanos"].iter_rows(values_only=True)
        head = next(sheet)
        muni = {str(r["COD_MUNICIPIO"]): staff(r) for r in (dict(zip(head, x)) for x in sheet)}
        muni.update({**dict.fromkeys(NO_TOWN_HALL), **{c: x["value"] for c, x in corrected("staff").items()}})
        if len(muni) != 5571 or [muni[c]["total"] for c in ("2211001", "3550308", "3166600")] != [23_598, 150_396, 198]:
            raise ValueError("munic: rows or reference towns differ from the published table")
        return {"vintage": f"IBGE, Munic {YEAR}", "_files": [FILE], "year": YEAR, "ties": list(TIES), "muni": dict(sorted(muni.items()))}
