"""IBGE Estadic: the state government's own staff (2025) and thirteen rules and services it can choose to have (2023-2025).

The survey is answered by the state government. It says whether something exists, not whether it works.

Staff: Estadic 2025, in the direct administration (columns EREH01n) and in the indirect one (EREH03n: agencies, foundations, state companies).
IBGE defines the direct administration as the bodies "que integram a estrutura do Poder Executivo estadual" (Perfil dos Estados
Brasileiros 2025, chapter "Recursos humanos", biblioteca.ibge.gov.br liv102355), so the legislature and the courts are
outside these counts. `staff` leaves interns out: Minas Gerais does not know its interns, so its printed total
is blank too. Roraima did not give the indirect staff. Both stay None.

Answers: "Sim" yes, "Não" no, "Em elaboração" preparing. "Recusa", "Não informou" and "Não sabe" are None: the state did not answer, which
is not a no (Rondônia refused the whole 2023 edition). "-" means the question did not apply: a no only where the question before it was
answered "Não" (last field of TOOLS), else None.
"""

from __future__ import annotations

import openpyxl

from ..core.source import Source, SourceInfo

YEAR = 2025
FILES = {y: f"Base_Estadic_{y}.xlsx" for y in (2025, 2024, 2023)}
URL = "https://ftp.ibge.gov.br/Perfil_Estados/{year}/{file}"
TIES = {"statutory": "1", "clt": "2", "appointed": "3", "interns": "4", "temporary": "5"}
STAFF = ("statutory", "clt", "appointed", "temporary")
PUBLISHED = {"statutory": 1_737_417, "clt": 9_152, "appointed": 119_944, "interns": 27_980, "temporary": 769_570}  # direct, table 1 of the book
# id -> (year, column, label pt, label en, question before it whose "Não" makes "-" a no). The order is the order on screen.
TOOLS = {
    "build_homes": (2024, "EHAB191", "Construiu moradias em 2022 ou 2023", "Built homes in 2022 or 2023", None),
    "social_rent": (2024, "EHAB20", "Paga aluguel social", "Pays emergency rent aid", None),
    "transport_plan": (2024, "ETRA07", "Tem plano estadual de transporte", "Has a state transport plan", None),
    "rail": (2024, "ETRA21", "Tem trem ou metrô entre municípios", "Has trains or metro between municipalities", None),
    "student_fare": (2024, "ETRA182", "Aluno da rede pública não paga ônibus intermunicipal", "Public school students ride intercity buses free", None),
    "transparency_council": (2024, "EGOV26", "Tem conselho de transparência", "Has a transparency council", None),
    "cheap_meals": (2023, "ESAN177", "Mantém restaurantes populares", "Runs low-cost public restaurants", None),
    "women_shelter": (2023, "EPPM21", "Tem casa-abrigo para mulheres vítimas de violência", "Has shelters for women facing violence", None),
    "homicide_plan": (2023, "ESEG26", "Tem programa para reduzir homicídios", "Has a programme to cut homicides", None),
    "early_childhood": (2023, "EPRI01", "Tem plano para a primeira infância", "Has an early childhood plan", None),
    "env_services": (2025, "EMAM25", "Paga quem preserva a natureza", "Pays landowners who protect nature", "EMAM25A"),
    "green_icms": (2025, "EMAM27", "Repassa mais ICMS a município que preserva", "Gives more ICMS tax to towns that protect nature", "EMAM25A"),
    "env_fund_used": (2025, "EMAM24", "Usou o fundo de meio ambiente em 2024", "Spent its environment fund in 2024", "EMAM23"),
}


def answer(text: str, before: str | None = None) -> str | None:
    if text.startswith("Sim"):
        return "yes"
    if text == "Não":
        return "no"
    if text == "Em elaboração":
        return "preparing"
    if text == "-":
        return "no" if before == "Não" else None
    if text in ("Recusa", "Não informou", "Não sabe informar", "Não soube informar"):
        return None
    raise ValueError(f"unknown answer {text!r}")


def columns(path) -> dict[str, dict[str, str]]:
    """Column code (upper case: the 2024 file mixes cases) -> {UF: text}, over all sheets of a workbook."""
    out: dict[str, dict[str, str]] = {}
    for sheet in openpyxl.load_workbook(path, read_only=True, data_only=True):
        if sheet.title.startswith("Dicion"):
            continue
        head, *rows = sheet.iter_rows(values_only=True)
        for r in rows:
            uf = str(r[1] or "").strip()
            if len(uf) == 2:
                for c, v in zip(head, r):
                    out.setdefault(str(c or "").strip().upper(), {})[uf] = "" if v is None else str(v).strip()
    return out


def staff(book: dict, prefix: str, uf: str) -> dict:
    out = {k: int(v) if (v := book[prefix + n][uf]).isdigit() else None for k, n in TIES.items()}
    known = [out[k] for k in STAFF]
    return {"staff": None if None in known else sum(known), **out}


class Estadic(Source):
    info = SourceInfo(
        id="estadic",
        title="Estadic 2023 a 2025: servidores, regras e serviços dos governos estaduais",
        publisher="IBGE",
        homepage="https://www.ibge.gov.br/estatisticas/sociais/saude/16770-pesquisa-de-informacoes-basicas-estaduais.html",
        license="Dados abertos do IBGE (citar a fonte)",
        description="Servidores do Poder Executivo de cada estado por tipo de vínculo (2025) e treze respostas sobre regras e serviços do governo estadual. "
        "Diz se a regra ou o serviço existe, não se funciona.",
        used_for=["Governo do estado, no painel do estado"],
    )
    info_en = {
        "title": "Estadic 2023 to 2025: staff, rules and services of state governments",
        "description": "Staff of each state's executive branch by type of contract (2025) and thirteen answers about the state government's rules and services. "
        "They say whether the rule or service exists, not whether it works.",
        "used_for": ["State government, in the state panel"],
    }

    def fetch(self, force=False):
        for year, file in FILES.items():
            self.download(URL.format(year=year, file=file), file, force=force, expect_binary=True)

    def process(self):
        books = {y: columns(self.raw_dir / f) for y, f in FILES.items()}
        states = {}
        for uf in sorted(books[YEAR]["EREH011"]):
            tools = {k: answer(books[y][c][uf], books[y][before][uf] if before else None) for k, (y, c, _, _, before) in TOOLS.items()}
            states[uf] = {"direct": staff(books[YEAR], "EREH01", uf), "indirect": staff(books[YEAR], "EREH03", uf), "tools": tools}
        got = {k: sum(s["direct"][k] or 0 for s in states.values()) for k in TIES}
        if len(states) != 27 or got != PUBLISHED:
            raise ValueError(f"Estadic changed: {len(states)} states, {got}")
        print(f"    direct staff {sum(s['direct']['staff'] for s in states.values()):,}; indirect unknown: {[u for u, s in states.items() if s['indirect']['staff'] is None]}")
        for k in TOOLS:
            v = [s["tools"][k] for s in states.values()]
            print(f"    {k}: yes {v.count('yes')}, no {v.count('no')}, preparing {v.count('preparing')}, no answer {[u for u, s in states.items() if s['tools'][k] is None]}")
        return {"vintage": "Estadic 2023, 2024 e 2025", "_files": list(FILES.values()), "year": YEAR, "states": states}
