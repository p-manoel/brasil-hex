"""Cities: the 467 REGIC 2018 cities that get a banner, each the sum of its member municipalities.

A REGIC city is a population arrangement (municipalities tied by commuting) or a single municipality. It gets a banner if
its tier is 1A to 3B or it has at least 100,000 residents. It keeps its true position (the seat of its main municipality)
and gets one land cell: the one under that seat, or a free neighbour when a bigger city already holds it.
Also writes nation.json: the whole country, the yield definitions and the industry names.
"""

from __future__ import annotations

import math

from ..core.store import write_web
from .munibase import INTERIMS, base, nearest_land
from .yields import CANDIDATES, GAP_FLAG, INDUSTRIES, SECTORS, YIELDS, congress, economy

REQUIRES = list(INTERIMS)
PRODUCES = ["cities.json", "nation.json"]

FEDERAL_CAPITAL = "5300108"
STATE_CAPITALS = {
    "11": "1100205", "12": "1200401", "13": "1302603", "14": "1400100", "15": "1501402", "16": "1600303", "17": "1721000",
    "21": "2111300", "22": "2211001", "23": "2304400", "24": "2408102", "25": "2507507", "26": "2611606", "27": "2704302",
    "28": "2800308", "29": "2927408", "31": "3106200", "32": "3205309", "33": "3304557", "35": "3550308", "41": "4106902",
    "42": "4205407", "43": "4314902", "50": "5002704", "51": "5103403", "52": "5208707", "53": "5300108",
}
TIER_NAMES = {  # REGIC 2018 classes
    "1A": ("Grande Metrópole Nacional", "Great National Metropolis"), "1B": ("Metrópole Nacional", "National Metropolis"),
    "1C": ("Metrópole", "Metropolis"), "2A": ("Capital Regional A", "Regional Capital A"),
    "2B": ("Capital Regional B", "Regional Capital B"), "2C": ("Capital Regional C", "Regional Capital C"),
    "3A": ("Centro Sub-Regional A", "Sub-regional Centre A"), "3B": ("Centro Sub-Regional B", "Sub-regional Centre B"),
    "4A": ("Centro de Zona A", "Zone Centre A"), "4B": ("Centro de Zona B", "Zone Centre B"), "5": ("Centro Local", "Local Centre"),
}
FOOTPRINT_SHARE = 0.5  # of a cell's municipal land that must belong to member municipalities
PEERS = 5
NAMED = 3  # municipalities named in `full`; web/js/ui/infoPanel.js cityFull() says how many more there are
RANK_KEYS = ["population", "gdp", "gdp_per_capita", "growth"] + [y["key"] for y in YIELDS]


def footprints(b) -> dict[str, set[int]]:
    """City id -> land cells where its members hold at least FOOTPRINT_SHARE of the municipal area in the cell."""
    p, area = b.world["pairs"], b.cols["area_km2"]
    total: dict[int, float] = {}
    held: dict[int, dict[str, float]] = {}
    for cell, m, w in zip(p["cell"], p["muni"], p["area"]):
        km2 = w * area[m]
        total[cell] = total.get(cell, 0) + km2
        if b.cbsa[m]:
            d = held.setdefault(cell, {})
            d[b.cbsa[m]] = d.get(b.cbsa[m], 0) + km2
    out: dict[str, set[int]] = {}
    for cell, d in held.items():
        for cid, km2 in d.items():
            if km2 >= FOOTPRINT_SHARE * total[cell]:
                out.setdefault(cid, set()).add(cell)
    return out


def shared_ranks(values: list, zero_ranks=False) -> list[int | None]:
    """1 = highest. Equal values share a rank and the next one skips (1, 2, 2, 4). Unknown values have no rank, and neither
    has zero (a place with none of something holds no position in it) unless `zero_ranks`, as for growth."""
    have = sorted((v for v in values if v is not None and (v or zero_ranks)), reverse=True)
    first: dict = {}
    for r, v in enumerate(have, 1):
        first.setdefault(v, r)
    return [None if v is None else first.get(v) for v in values]


def add_ranks(cities: list[dict]) -> None:
    """ranks: position among all cities (see shared_ranks). peers: the PEERS cities closest in population, by ratio."""
    def value(c, key):
        if key == "gdp_per_capita":
            return c["gdp"] / c["population"] if c["gdp"] is not None else None
        return c[key] if key in ("population", "gdp", "growth") else c["yields"][key]

    for c in cities:
        c["ranks"] = {}
    for key in RANK_KEYS:
        for c, r in zip(cities, shared_ranks([value(c, key) for c in cities], zero_ranks=key == "growth")):
            c["ranks"][key] = r
    for i, c in enumerate(cities):
        lp = math.log(c["population"])
        near = sorted((abs(math.log(o["population"]) - lp), j) for j, o in enumerate(cities) if j != i)
        c["peers"] = [cities[j]["id"] for _, j in near[:PEERS]]


def place_banners(b, cities: list[dict]) -> tuple[list[str], list[str]]:
    """One land cell per city where possible: bigger cities choose first, the rest move up to 2 hexes. (moved, shared)"""
    taken, moved, shared = set(), [], []
    for c in cities:
        if c["cell"] in taken:
            alt = nearest_land(b.grid, b.world["owner"], c["cell"], c["x"], c["y"], int(b.state[b.index[c["id"]]]), 2, taken)
            (moved if alt >= 0 else shared).append(c["name"])
            c["cell"] = alt if alt >= 0 else c["cell"]
        taken.add(c["cell"])
    return moved, shared


def full_name(b, seat: int, idx: list[int]) -> str:
    """The main municipality, then the most populous others, each with its state: "Teresina/PI, Timon/MA"."""
    pop = b.cols["population"]
    others = sorted((i for i in idx if i != seat), key=lambda i: (-pop[i], b.codes[i]))
    return ", ".join(f"{b.names[i]}/{b.uf[i]}" for i in [seat, *others][:NAMED])


def build() -> None:
    b = base()
    capitals = set(STATE_CAPITALS.values())
    cities = []
    for cid, idx in b.members.items():
        seat = b.index[cid]
        tier = b.city_tier[cid]
        cities.append({
            "id": cid,
            "name": b.names[seat],
            "full": full_name(b, seat, idx),
            "states": sorted({b.uf[i] for i in idx}, key=lambda u: (u != b.uf[seat], u)),
            "capital": cid == FEDERAL_CAPITAL,
            "state_capital": cid in capitals,
            "tier": tier, "tier_name": TIER_NAMES[tier][0], "tier_name_en": TIER_NAMES[tier][1],
            "x": round(float(b.x[seat]), 1), "y": round(float(b.y[seat]), 1), "cell": b.cell[seat],
            **economy(b, idx),
            "counties": sorted(b.codes[i] for i in idx),
        })
    cities.sort(key=lambda c: (-c["population"], c["id"]))
    moved, shared = place_banners(b, cities)
    feet = footprints(b)
    own_only = [c["name"] for c in cities if not feet.get(c["id"])]
    for c in cities:
        c["footprint"] = sorted(feet.get(c["id"], set()) | {c["cell"]})
    add_ranks(cities)
    nation = economy(b, place="1")
    covered = sum(c["population"] for c in cities) / nation["population"]
    print(f"    {len(cities)} cities with {covered:.1%} of residents; {sum(c['gap']['flag'] for c in cities)} with a GDP warning")
    for label, items in (("moved to a free neighbouring cell", moved), ("sharing a cell", shared), ("with a one-hex footprint", own_only)):
        if items:
            print(f"    {len(items)} {label}: {', '.join(items[:8])}{' …' if len(items) > 8 else ''}")
    write_web("cities.json", cities)
    write_web("nation.json", {
        "vintage": "Censo 2022", "vintage_en": "2022 census", "year": 2022,
        "gdp_vintage": "PIB dos Municípios 2023", "gdp_vintage_en": "Municipal GDP 2023",
        "nation": nation,
        "candidates": CANDIDATES,
        "congress": congress(b.others["tse_votes"]),
        "yields": YIELDS,
        "industries": {k: v[0] for k, v in INDUSTRIES.items()},
        "industries_en": {k: v[1] for k, v in INDUSTRIES.items()},
        "sectors": {k: v[1] for k, v in SECTORS.items()},
        "sectors_en": {k: v[2] for k, v in SECTORS.items()},
        "gap": {
            "national_ratio": round(float(b.gap_national), 3), "flag": GAP_FLAG,
            "text": "O PIB mostra onde a produção é registrada; a renda, onde as pessoas moram. A razão compara os dois e vale 1 para o "
            "Brasil. A partir de 2, boa parte da produção registrada no lugar não vira renda dos moradores.",
            "text_en": "GDP shows where output is recorded; income, where people live. The ratio compares the two and equals 1 for Brazil. "
            "From 2 up, much of the output recorded in the place does not become residents' income.",
            "reasons": {"farm": "agropecuária", "industry": "indústria, mineração ou petróleo", "offices": "comércio, serviços e sedes de empresas"},
            "reasons_en": {"farm": "farming", "industry": "industry, mining or oil", "offices": "trade, services and company offices"},
        },
        "notes": {
            "median_age": "Média das idades medianas dos municípios, ponderada pela população: uma aproximação.",
            "median_age_en": "Population-weighted mean of the municipalities' median ages: an approximation.",
            "ideb": "Notas do INEP para o Brasil e os estados; no ensino médio, a do estado é a da rede estadual. Nas cidades de vários municípios, média ponderada pela população: uma aproximação.",
            "ideb_en": "INEP's scores for Brazil and the states; for secondary school, the state's is that of state-run schools. In cities of several municipalities, the population-weighted mean: an approximation.",
            "child_literacy": "Resultado do INEP para o Brasil e os estados: escolas públicas. Nas cidades, só escolas municipais; nas de vários municípios, média ponderada pela população: uma aproximação, que só aparece se há resultado para metade dos moradores ou mais.",
            "child_literacy_en": "INEP's result for Brazil and the states: public schools. In cities, municipal schools only; in those of several municipalities, the population-weighted mean: an approximation, shown only if there is a result for at least half of the residents.",
            "transfers": "Soma do que as prefeituras receberam. O dinheiro dos governos estaduais não entra; o Distrito Federal recebe o Fundeb como estado, por isso só tem o FPM.",
            "transfers_en": "Sum of what town halls received. Money of state governments is not included; the Federal District gets Fundeb as a state, so it has FPM only.",
            "taxes": "ICMS, IPVA e ITCMD são do governo do estado, por isso não são soma de municípios. IPTU, ISS e ITBI somam as prefeituras com contas de 2025 utilizáveis no Tesouro. Tributos federais contam onde foram pagos.",
            "taxes_en": "ICMS, IPVA and ITCMD belong to the state government, so they are not a sum of municipalities. IPTU, ISS and ITBI add up the town halls with usable 2025 accounts at the Treasury. Federal taxes count where they were paid.",
            "credit": "Uma nota não se soma nem se tira média: a de um estado é a do governo do estado; a de uma cidade, a da prefeitura do município principal (em Brasília, a do Distrito Federal). `town_halls` soma dívida e receita das prefeituras com contas.",
            "credit_en": "A grade cannot be added up or averaged: a state's is its state government's; a city's, that of its main municipality's town hall (in Brasília, the Federal District's). `town_halls` adds up the debt and revenue of the town halls with accounts.",
            "jobs_balance": "O Brasil inclui 2.932 empregos que o Novo Caged não atribui a nenhum município: por isso é maior que a soma dos estados.",
            "jobs_balance_en": "Brazil includes 2,932 jobs that Novo Caged assigns to no municipality, so it is more than the sum of the states.",
            "amendments": "Só 2025: até 2024, parte das emendas aparecia em nome de uma empresa de economia mista, e não da prefeitura que recebeu, e os anos não se comparam.",
            "amendments_en": "2025 only: until 2024, part of the amendments was booked under a state-controlled company, not the town hall that got them, so the years do not compare.",
            "formal_lower": "O IBGE oculta valores quando há poucas empresas. Nas cidades, a soma dos municípios é então um limite inferior. "
            "No Brasil e nos estados, os empregos por setor são os que o IBGE publica para eles; onde até o valor do estado é oculto, vale a soma dos municípios.",
            "formal_lower_en": "IBGE withholds values when there are few companies. In cities, the sum of the municipalities is then a lower bound. "
            "For Brazil and the states, jobs by sector are the figures IBGE publishes for them; where even the state's figure is withheld, the sum of the municipalities is used.",
            "area_km2": "Área oficial do IBGE para o Brasil e para cada estado (2022). Só difere da soma dos municípios no Rio Grande do Sul, em 13.086 km²: "
            "as grandes lagoas (dos Patos e Mirim) fazem parte do estado, mas de nenhum município.",
            "area_km2_en": "IBGE's official area for Brazil and each state (2022). It differs from the sum of the municipalities only in Rio Grande do Sul, by "
            "13,086 km²: the big lagoons (dos Patos and Mirim) are part of the state but of no municipality.",
            "survey": "Bolsa Família (novembro de 2026), lavouras e rebanhos (2025) incluem Boa Esperança do Norte (MT), município instalado em 2025.",
            "survey_en": "Bolsa Família (November 2026), crops and herds (2025) include Boa Esperança do Norte (MT), a municipality installed in 2025.",
        },
    })
