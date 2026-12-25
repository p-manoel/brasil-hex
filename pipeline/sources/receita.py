"""Federal taxes collected in one year (Receita Federal), in whole reais: the total by municipality, and the main taxes by state.

A tax is recorded WHERE IT WAS PAID, usually the company's head office, not where the activity took place or who bore it.

muni    everything the Receita administers, social security included (sheet TOTAL = GPS + DARF). Names, no IBGE code: all 5,571 are matched,
        30 of them through ALIAS. "EXTERIOR" (paid from abroad) is kept apart in `abroad`.
state   six taxes from the state file. A state's total and its social security are the sum of its municipalities (pipeline/build/yields.py: taxes).

Why two files. In the state file, December 2025 of "RECEITA PREVIDENCIÁRIA" and "ADMINISTRADAS POR OUTROS ÓRGÃOS" repeats February 2026 to the cent
in all 27 states (the published December is 93,501 and 7,514 R$ million; the file has 60,528 and 6,907), so neither column is used, nor is "OUTRAS
RECEITAS ADMINISTRADAS", 2,508 above the published figure. Every other tax adds up to the published year to the million (PUBLISHED).
The municipal file adds up to 2,759.2 bn; 2,763.3 were published. The 4.1 bn that are missing are all social security; the report does not explain them.
The two files attribute the other taxes to states slightly differently (up to 3 bn, in the Federal District): the builder's `other`, what is left of
the total, absorbs it.
Taxes administered by other agencies, mostly oil royalties (123.6 bn), are not in the municipal file and are left out.
Large amounts in the state file have no cents: Excel wrote at most eleven characters per cell.
"""

from __future__ import annotations

import csv
import warnings

from ..core.source import Source, SourceInfo
from .ibge_localidades import IbgeLocalidades, by_name, fold

YEAR = 2025
BASE = "https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/dados-abertos/receitadata/arrecadacao/copy_of_arrecadacao-das-receitas-administradas-pela-rfb-por-municipio"
STATES = ("arrecadacao-estado.csv", "https://www.gov.br/receitafederal/dados/arrecadacao-estado.csv")
TOTAL = (f"municipio-total-{YEAR}.xlsx", f"{BASE}/arrecadacao-das-receitas-administradas-pela-rfb/arrecadacao-da-receita-administrada-pela-rfb-por-municipio-{YEAR}.xlsx")
PREV = (f"municipio-previdencia-{YEAR}.xlsx", f"{BASE}/arrecadacao-das-receitas-previdenciarias/arrecadacao-previdenciaria-por-municipio-{YEAR}.xlsx")
MONTHS = "Janeiro Fevereiro Março Abril Maio Junho Julho Agosto Setembro Outubro Novembro Dezembro".split()

# our key -> start of the column names it adds up, and the published year in R$ million (Análise da Arrecadação, December 2025, table I-A, current prices)
PUBLISHED = {
    "ir": (("IRPF", "IRPJ", "IRRF"), 915_567), "cofins_pis": (("COFINS", "CONTRIBUIÇÃO PARA O PIS/PASEP"), 451_749 + 122_169), "csll": (("CSLL",), 184_663),
    "ipi": (("IPI",), 86_688), "import": (("IMPOSTO SOBRE IMPORTAÇÃO",), 90_814), "iof": (("IMPOSTO S/ OPERAÇÕES FINANCEIRAS",), 85_413),
}
MUNI_MILLIONS, MUNI_PREV_MILLIONS = 2_759_154.5, 723_738.6  # the TOTAL rows of the two municipal files

# (state, name in the file) -> IBGE's name. Other spellings, and older names of places that were renamed.
ALIAS = {
    ("BA", "MUQUEM DE SAO FRANCISCO"): "Muquém do São Francisco", ("BA", "SANTA TERESINHA"): "Santa Terezinha", ("GO", "BOM JESUS"): "Bom Jesus de Goiás",
    ("MA", "GOVERNADOR EDISON LOBAO"): "Ribeirãozinho do Maranhão", ("MG", "AMPARO DA SERRA"): "Amparo do Serra", ("MG", "BRASOPOLIS"): "Brazópolis",
    ("MG", "DONA EUSEBIA"): "Dona Euzébia", ("MT", "POXOREO"): "Poxoréu", ("MT", "SANTO ANTONIO DO LEVERGER"): "Santo Antônio de Leverger",
    ("PA", "ELDORADO DOS CARAJAS"): "Eldorado do Carajás", ("PA", "SANTA ISABEL DO PARA"): "Santa Izabel do Pará", ("PB", "SAO DOMINGOS DE POMBAL"): "São Domingos",
    ("PE", "BELEM DE SAO FRANCISCO"): "Belém do São Francisco", ("PE", "IGUARACI"): "Iguaracy", ("PE", "LAGOA DO ITAENGA"): "Lagoa de Itaenga",
    ("PR", "MUNHOZ DE MELLO"): "Munhoz de Melo", ("PR", "SANTA CRUZ DO MONTE CASTELO"): "Santa Cruz de Monte Castelo", ("RJ", "PARATI"): "Paraty",
    ("RJ", "TRAJANO DE MORAIS"): "Trajano de Moraes", ("RN", "ARES"): "Arez", ("RN", "BOA SAUDE"): "Januário Cicco", ("RN", "OLHO D'AGUA DOS BORGES"): "Olho d'Água do Borges",
    ("RR", "SAO LUIZ"): "São Luiz do Anauá", ("SC", "BALNEARIO DE PICARRAS"): "Balneário Piçarras", ("SC", "PRESIDENTE CASTELO BRANCO"): "Presidente Castello Branco",
    ("SE", "AMPARO DE SAO FRANCISCO"): "Amparo do São Francisco", ("SE", "GRACHO CARDOSO"): "Graccho Cardoso", ("SP", "FLORINIA"): "Florínea",
    ("TO", "FORTALEZA DO TABOCAO"): "Tabocão", ("TO", "SAO VALERIO DA NATIVIDADE"): "São Valério",
}


def number(text: str) -> float:
    """'2907219576', '67599,92', '47.953.915' (thousands), '-19,72'; blank is a tax that no longer exists."""
    return float(text.replace(".", "").replace(",", ".")) if text.strip() else 0.0


def by_state(lines, year: int) -> dict[str, dict[str, float]]:
    """State -> {our key: reais in the year}."""
    rows = list(csv.reader(lines, delimiter=";"))
    head = rows[0]
    if head[:3] != ["Ano", "Mês", "UF"] or any(len(r) != len(head) for r in rows):
        raise ValueError("receita: unexpected layout of the state file")
    columns = {k: [i for i, c in enumerate(head) if c.startswith(starts)] for k, (starts, _) in PUBLISHED.items()}
    out, seen = {}, set()
    for r in rows[1:]:
        if r[0] != str(year):
            continue
        if (r[1], r[2]) in seen or r[1] not in MONTHS:
            raise ValueError(f"receita: unexpected row {r[:3]}")
        seen.add((r[1], r[2]))
        mine = out.setdefault(r[2], dict.fromkeys(columns, 0.0))
        for k, at in columns.items():
            mine[k] += sum(number(r[i]) for i in at)
    if len(out) != 27 or len(seen) != 27 * 12:
        raise ValueError("receita: the state file does not have 27 states and twelve months")
    return out


def by_municipality(rows, codes: dict[tuple[str, str], str]) -> tuple[dict[str, float], float, float]:
    """(IBGE code -> reais, paid from abroad, the file's own total). Every row must match a municipality."""
    rows = list(rows)
    start = next(i for i, r in enumerate(rows) if r[0] == "MUNICÍPIOS")
    out, abroad, total = {}, None, None
    for name, uf, value in (r[:3] for r in rows[start + 1:] if r[0]):
        if name == "TOTAL":
            total = value
        elif uf == "EX":
            abroad = value
        else:
            code = codes.get((uf, fold(ALIAS.get((uf, name), name))))
            if code is None or code in out or not isinstance(value, (int, float)):
                raise ValueError(f"receita: cannot place {name!r} ({uf}), {value!r}")
            out[code] = value
    if abroad is None or total is None or abs(sum(out.values()) + abroad - total) > 1:
        raise ValueError("receita: the municipalities do not add up to the file's total")
    return out, abroad, total


class Receita(Source):
    info = SourceInfo(
        id="receita",
        title="Arrecadação federal por município e por estado",
        publisher="Receita Federal",
        homepage="https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/dados-abertos/receitadata/arrecadacao",
        license="Dados abertos da Receita Federal (citar a fonte)",
        description="Tributos administrados pela Receita Federal, inclusive a previdência, no lugar onde foram pagos: total por município e principais tributos por estado.",
        used_for=["Tributos federais"],
    )
    info_en = {
        "title": "Federal tax collection by municipality and by state",
        "description": "Taxes administered by the federal revenue service, social security included, in the place where they were paid: total by municipality and main taxes by state.",
        "used_for": ["Federal taxes"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        for name, url in (STATES, TOTAL, PREV):
            self.download(url, name, force=force, expect_binary=True)

    def sheet(self, name: str):
        import openpyxl

        with warnings.catch_warnings():
            warnings.simplefilter("ignore")  # a page header that openpyxl cannot read
            return list(openpyxl.load_workbook(self.raw_dir / name, read_only=True, data_only=True)["TOTAL"].iter_rows(values_only=True))

    def process(self):
        known, codes = IbgeLocalidades().rows(), by_name()
        muni, abroad, total = by_municipality(self.sheet(TOTAL[0]), codes)
        prev, prev_abroad, prev_total = by_municipality(self.sheet(PREV[0]), codes)
        if set(muni) != set(known) or set(prev) != set(known):
            raise ValueError(f"receita: municipalities without a row: {sorted(set(known) - set(muni))[:5]}")
        taxes = by_state((self.raw_dir / STATES[0]).read_text(encoding="latin-1").splitlines(), YEAR)
        for k, (_, millions) in PUBLISHED.items():
            if abs(sum(s[k] for s in taxes.values()) / 1e6 - millions) > 2:
                raise ValueError(f"receita: {k} adds up to {sum(s[k] for s in taxes.values()) / 1e6:,.0f}, published {millions:,}")
        if abs(total / 1e6 - MUNI_MILLIONS) > 0.1 or abs(prev_total / 1e6 - MUNI_PREV_MILLIONS) > 0.1:
            raise ValueError("receita: the municipal totals changed")
        state = {uf: {k: round(v) for k, v in s.items()} for uf, s in sorted(taxes.items())}
        return {"vintage": f"Receita Federal, {YEAR}", "_files": [STATES[0], TOTAL[0], PREV[0]], "year": YEAR, "state": state,
                "muni": {c: {"total": round(muni[c]), "prev": round(prev[c])} for c in sorted(muni)}, "abroad": {"total": round(abroad), "prev": round(prev_abroad)}}
