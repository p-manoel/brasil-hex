"""IBGE Munic 2025: which rules and instruments each city hall has. Twelve yes/no answers that a mayor can change.

The survey is answered by the city hall itself and says whether the instrument exists, not whether it works or is enforced.
Answers: "Sim" (also "Sim, com legislação específica" and "Sim, como parte integrante do Plano Diretor") is 1, "Não" is 0.
"Recusa" and "Não informou" are unknown (None). "-" means the question did not apply, and its meaning depends on the question:

- property values updated: "-" is a city without a map of property values, so nothing was updated: 0;
- tax breaks: "-" is a city that answered it has no incentive for companies at all: 0;
- civil defence: "-" goes with "does not know", in 178 cities: unknown.
"""

from __future__ import annotations

import openpyxl

from ..core.source import Source, SourceInfo

YEAR = 2025
FILE = f"Base_MUNIC_{YEAR}.xlsx"
URL = f"https://ftp.ibge.gov.br/Perfil_Municipios/{YEAR}/Base_de_Dados/{FILE}"
MONEY, LAND, GREEN, RISK, PARTNERS = (
    "Recursos para gestão", "Legislação e instr planejamento", "Meio ambiente", "Gestão de riscos e desastres", "Articulação interinstitucional")
# rule -> (sheet, columns: any "yes" is a yes, what "-" means). The order is the order on screen.
RULES = {
    "property_tax": (MONEY, ("MREG02",), None),
    "property_values": (MONEY, ("MREG04",), 0),
    "waste_fee": (MONEY, ("MREG062",), None),
    "tax_breaks": (MONEY, ("MREG081", "MREG082", "MREG083", "MREG084", "MREG085"), 0),
    "privatisation": (MONEY, ("MREG15",), None),
    "master_plan": (LAND, ("MLEG01",), None),
    "zoning": (LAND, ("MLEG06",), None),
    "social_housing": (LAND, ("MLEG02",), None),
    "consortium": (PARTNERS, ("MART01A",), None),
    "env_fund": (GREEN, ("MMAM17",), None),
    "civil_defence": (RISK, ("MGRD212",), None),
    "disaster_alert": (RISK, ("MGRD186",), None),
}
LABELS = {
    "property_tax": ("Cobra IPTU", "Charges property tax (IPTU)"),
    "property_values": ("Atualizou o valor dos imóveis nos últimos 10 anos", "Updated property values in the last 10 years"),
    "waste_fee": ("Cobra taxa de lixo", "Charges a rubbish collection fee"),
    "tax_breaks": ("Dá desconto de impostos a empresas", "Gives companies tax breaks"),
    "privatisation": ("Privatizou, vendeu ou concedeu algo nos últimos 2 anos", "Privatised, sold or leased out something in the last 2 years"),
    "master_plan": ("Tem plano diretor", "Has a master plan"),
    "zoning": ("Tem lei de zoneamento", "Has a zoning law"),
    "social_housing": ("Reserva áreas para moradia popular", "Sets land aside for social housing"),
    "consortium": ("Participa de consórcio com outras cidades", "Belongs to a consortium with other cities"),
    "env_fund": ("Tem fundo de meio ambiente", "Has an environment fund"),
    "civil_defence": ("Tem Defesa Civil", "Has a civil defence office"),
    "disaster_alert": ("Tem alerta antecipado de enchente", "Has early warning of floods"),
}


def answer(text, dash: int | None) -> int | None:
    text = str(text).strip()
    if text == "-":
        return dash
    if text in ("Recusa", "Não informou"):
        return None
    if text == "Sim" or text.startswith("Sim, "):
        return 1
    if text == "Não":
        return 0
    raise ValueError(f"unknown answer {text!r}")


def any_yes(values: list[int | None]) -> int | None:
    return 1 if 1 in values else None if None in values else 0


def rules(sheets: dict[str, list[tuple]]) -> dict[str, dict]:
    """Municipality code -> {rule: 1, 0 or None}. `sheets` is sheet name -> rows, the first one with the column codes."""
    out: dict[str, dict] = {}
    for rule, (sheet, columns, dash) in RULES.items():
        head, *rows = sheets[sheet]
        at = [head.index(c) for c in columns]
        for r in rows:
            row = out.setdefault(str(r[0]), {})
            if rule in row:
                raise ValueError(f"{r[0]} appears twice in {sheet}")
            row[rule] = any_yes([answer(r[i], dash) for i in at])
    if bad := [c for c, r in out.items() if len(r) != len(RULES) or len(c) != 7]:
        raise ValueError(f"municipalities missing from a sheet: {bad[:5]}")
    return dict(sorted(out.items()))


class CityRules(Source):
    info = SourceInfo(
        id="city_rules",
        title="Munic 2025: regras e instrumentos das prefeituras",
        publisher="IBGE",
        homepage="https://www.ibge.gov.br/estatisticas/sociais/saude/10586-pesquisa-de-informacoes-basicas-municipais.html",
        license="Dados abertos do IBGE (citar a fonte)",
        description="Doze respostas de sim ou não das prefeituras: cobrança de IPTU e taxa de lixo, incentivos a empresas, concessões, plano diretor, "
        "zoneamento, consórcios, fundo ambiental e Defesa Civil. Diz se a regra existe, não se funciona.",
        used_for=["Regras da cidade"],
    )
    info_en = {
        "title": "Munic 2025: rules and instruments of city halls",
        "description": "Twelve yes-or-no answers by city halls: property tax and rubbish fee, incentives for companies, concessions, master plan, "
        "zoning, consortia, environment fund and civil defence. They say whether the rule exists, not whether it works.",
        "used_for": ["Rules of the city"],
    }

    def fetch(self, force=False):
        self.download(URL, FILE, force=force, expect_binary=True)

    def process(self):
        book = openpyxl.load_workbook(self.raw_dir / FILE, read_only=True)
        muni = rules({s: list(book[s].iter_rows(values_only=True)) for s in dict.fromkeys(r[0] for r in RULES.values())})
        for k in RULES:
            v = [m[k] for m in muni.values()]
            print(f"    {k}: yes {v.count(1):,}, no {v.count(0):,}, unknown {v.count(None)}")
        return {"vintage": f"Munic {YEAR}", "_files": [FILE], "year": YEAR, "muni": muni}
