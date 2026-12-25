"""Ministry of Justice, survey of the public security forces 2026 (base year 2025): police, firefighters and body cameras by state.

The survey is published as a PDF only (pesquisa_perfil_instituicoes_2026_ano-base_2025.pdf), so STATES copies two of its tables:
"Anexo A, Efetivo na ativa, por UF, 2024 e 2025", page 137 (military police, civil police, military firefighters, column 2025), and table PM-21,
"Total de câmeras corporais das polícias militares, por UF, em 2025", page 161. process() adds the states up to the national totals
the same tables print.

- Active staff only. The forensic police (18,513) is left out: in several states it is part of the civil police.
- Cameras are what the military police of each state reported to the ministry; 16 states reported zero, which is an answer, not a gap.
- The police and the firefighters of the Federal District are kept and paid by the federal government (Constitution, art. 21, XIV).
"""

from __future__ import annotations

from ..core.source import Source, SourceInfo

YEAR = 2025
FILE = "perfil_2026_base_2025.pdf"
URL = "https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica/pesquisaperfil/pesquisa_perfil_instituicoes_2026_ano-base_2025.pdf"
KEYS = ("military", "civil", "fire", "cameras")
PUBLISHED = (411_817, 104_014, 71_487, 37_723)
STATES = {
    "AC": (2_310, 989, 680, 0), "AL": (7_517, 2_063, 1_158, 0), "AM": (9_038, 1_967, 1_543, 0),
    "AP": (3_408, 915, 1_348, 0), "BA": (32_892, 5_514, 3_931, 1_143), "CE": (20_313, 4_088, 1_532, 0),
    "DF": (11_633, 3_979, 5_405, 0), "ES": (9_337, 1_727, 1_271, 100), "GO": (11_487, 3_534, 3_038, 0),
    "MA": (11_133, 1_740, 1_506, 0), "MG": (40_611, 8_946, 5_736, 1_651), "MS": (5_787, 1_860, 1_868, 0),
    "MT": (7_000, 3_207, 1_625, 0), "PA": (15_277, 3_678, 2_186, 600), "PB": (9_082, 2_196, 1_514, 296),
    "PE": (17_630, 4_620, 2_395, 235), "PI": (6_355, 1_567, 517, 0), "PR": (15_365, 4_583, 3_139, 296),
    "RJ": (43_730, 8_083, 13_284, 15_400), "RN": (9_331, 1_755, 915, 0), "RO": (4_704, 1_466, 811, 1_752),
    "RR": (2_478, 780, 501, 0), "RS": (17_052, 5_458, 2_948, 1_250), "SC": (9_473, 3_083, 2_609, 0),
    "SE": (5_285, 1_409, 865, 0), "SP": (80_586, 23_803, 8_504, 15_000), "TO": (3_003, 1_004, 658, 0),
}


class MjspPerfil(Source):
    info = SourceInfo(
        id="mjsp_perfil",
        title="Pesquisa Perfil das Instituições de Segurança Pública 2026 (ano-base 2025)",
        publisher="Ministério da Justiça e Segurança Pública",
        homepage="https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica/pesquisaperfil",
        license="Dados abertos do governo federal",
        description="Policiais militares, policiais civis e bombeiros na ativa e câmeras corporais da Polícia Militar, informados por cada estado "
        "(páginas 137 e 161 do relatório).",
        used_for=["Polícia, no painel do estado"],
    )
    info_en = {
        "title": "Survey of the public security forces 2026 (base year 2025)",
        "description": "Active military police, civil police and firefighters, and body cameras of the military police, as reported by each state "
        "(pages 137 and 161 of the report).",
        "used_for": ["Police, in the state panel"],
    }

    def fetch(self, force=False):
        self.download(URL, FILE, force=force, expect_binary=True)

    def process(self):
        got = tuple(map(sum, zip(*STATES.values())))
        if len(STATES) != 27 or got != PUBLISHED:
            raise ValueError(f"the states add up to {got}, the report prints {PUBLISHED}")
        print("    " + ", ".join(f"{k} {n:,}" for k, n in zip(KEYS, got)) + f"; states with no camera: {sum(v[3] == 0 for v in STATES.values())}")
        return {"vintage": "Pesquisa Perfil 2026 (2025)", "_files": [FILE], "year": YEAR, "nation": dict(zip(KEYS, got)),
                "states": {uf: dict(zip(KEYS, v)) for uf, v in STATES.items()}}
