"""Social security and welfare benefits paid in each municipality in one year (Ministério da Previdência Social), in whole reais and in number.

`paid` is net of what is withheld from the benefit. It counts where the benefit is paid, which may differ from where the person lives. It includes the
assistance benefit for the elderly and disabled (BPC) and pensions created by specific laws. Pensions of civil servants are another system. 2024 is the last year
published. The sheet has one row for each of the 5,570 municipalities of 2022 and none for Boa Esperança do Norte (5101837), still inside its parents.
"""

from __future__ import annotations

from ..core.source import Source, SourceInfo

YEAR = 2024
FILE = f"ben_municipios_especie_{YEAR}.xlsx"
URL = f"https://www.gov.br/previdencia/pt-br/assuntos/previdencia-social/arquivos/{FILE}"
SHEETS = {"paid": f"Valor_Total_{YEAR}", "benefits": f"Qtd_dez{YEAR}"}
CODE, TOTAL = 1, 12  # columns
HEAD = ("Código IBGE", "Total")


def by_code(rows) -> tuple[dict[str, float], float]:
    """(IBGE code -> total, Brazil's own row)."""
    out, brazil, head = {}, None, False
    for r in rows:
        head = head or (len(r) > TOTAL and (r[CODE], r[TOTAL]) == HEAD)
        if isinstance(r[CODE], int):
            out[str(r[CODE])] = r[TOTAL]
        elif str(r[0]).strip().upper() == "BRASIL":
            brazil = r[TOTAL]
    if not head or len(out) != 5570 or brazil is None or abs(sum(out.values()) - brazil) > 1:
        raise ValueError(f"inss: unexpected sheet: {len(out)} municipalities, Brazil {brazil}")
    return out, brazil


class Inss(Source):
    info = SourceInfo(
        id="inss",
        title="Benefícios do INSS por município",
        publisher="Ministério da Previdência Social",
        homepage="https://www.gov.br/previdencia/pt-br/assuntos/previdencia-social/estatisticas-municipais-2000-a-2022",
        license="Dados abertos do governo federal",
        description=f"Valor líquido das aposentadorias, pensões, auxílios e do BPC pagos em cada município em {YEAR}, o último ano publicado.",
        used_for=["Dinheiro federal recebido", "Saldo com a União"],
    )
    info_en = {
        "title": "INSS benefits by municipality",
        "description": f"Net value of retirement, survivors', sickness and welfare (BPC) benefits paid in each municipality in {YEAR}, the last year published.",
        "used_for": ["Federal money received", "Balance with the federal government"],
    }

    def fetch(self, force=False):
        self.download(URL, FILE, force=force, expect_binary=True)

    def process(self):
        import openpyxl

        book = openpyxl.load_workbook(self.raw_dir / FILE, read_only=True)
        got = {k: by_code(book[name].iter_rows(values_only=True))[0] for k, name in SHEETS.items()}
        return {"vintage": f"INSS, {YEAR}", "_files": [FILE], "year": YEAR, "muni": {c: {k: round(got[k][c]) for k in SHEETS} for c in sorted(got["paid"])}}
