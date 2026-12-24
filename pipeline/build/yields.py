"""The game-concept → real-data mapping for Brazil, in one place.

Each yield is defined once here and exported to the browser, so the UI and the Almanac always describe exactly what was
computed. All six are plain totals per municipality, so they add up to cities, states and the nation. No game balance here.
"""

from __future__ import annotations

from collections import Counter

GAP_FLAG = 2.0  # GDP to income, relative to Brazil, from which the UI warns that output is not local income

# CNAE 2.0 sections A-U + ill-defined: key -> (pt, en, SIDRA 10262 category = residents, SIDRA 9528 category = formal jobs)
INDUSTRIES = {
    "agriculture": ("Agropecuária, florestas e pesca", "Farming, forestry & fishing", "12640", "116830"),
    "mining": ("Indústrias extrativas", "Mining, oil & gas", "12641", "116880"),
    "manufacturing": ("Indústrias de transformação", "Manufacturing", "12642", "116910"),
    "electricity": ("Eletricidade e gás", "Electricity & gas", "12643", "117296"),
    "water": ("Água, esgoto e resíduos", "Water, sewage & waste", "12644", "117307"),
    "construction": ("Construção", "Construction", "95377", "117329"),
    "trade": ("Comércio e reparação de veículos", "Trade & vehicle repair", "12645", "117363"),
    "transport": ("Transporte, armazenagem e correio", "Transport, storage & mail", "12646", "117484"),
    "accommodation": ("Alojamento e alimentação", "Accommodation & food", "95379", "117543"),
    "information": ("Informação e comunicação", "Information & communication", "12647", "117555"),
    "finance": ("Finanças e seguros", "Finance & insurance", "12648", "117608"),
    "real_estate": ("Atividades imobiliárias", "Real estate", "9205", "117666"),
    "professional": ("Atividades profissionais, científicas e técnicas", "Professional, scientific & technical", "12649", "117673"),
    "admin": ("Serviços administrativos e de apoio", "Administrative & support services", "12650", "117714"),
    "public_admin": ("Administração pública, defesa e seguridade social", "Public administration, defence & social security", "95383", "117774"),
    "education": ("Educação", "Education", "95384", "117788"),
    "health": ("Saúde e serviços sociais", "Health & social services", "12651", "117810"),
    "arts": ("Artes, cultura, esporte e recreação", "Arts, culture, sport & recreation", "12652", "117838"),
    "other": ("Outros serviços", "Other services", "12653", "117861"),
    "domestic": ("Serviços domésticos", "Domestic services", "95387", "117888"),
    "international": ("Organismos internacionais", "International bodies", "99809", "117892"),
    "undefined": ("Atividade mal definida", "Ill-defined activity", "99810", None),
}
JOB_CODES = {k: v[2] for k, v in INDUSTRIES.items()}
FORMAL_CODES = {k: v[3] for k, v in INDUSTRIES.items() if v[3]}

# Crops (SIDRA 5457, tonnes) and herds (3939, head): column suffix -> category
CROPS = {"soy": "40124", "maize": "40122", "sugarcane": "40106", "coffee": "40139", "rice": "40102", "wheat": "40127", "beans": "40112"}
HERDS = {"cattle": "2670", "pigs": "32794", "poultry": "32796"}

# Gross value added by sector (SIDRA 5938): key -> (variable, pt, en). The last year IBGE published it for is 2021.
SECTORS = {
    "agro": ("513", "Agropecuária", "Farming"),
    "industry": ("517", "Indústria", "Industry"),
    "services": ("6575", "Serviços", "Services"),
    "public": ("525", "Administração pública, saúde e educação públicas", "Public administration, public health & education"),
}

YIELDS = [
    {
        "key": "food", "icon": "y-food", "emoji": "🌾", "color": "#7fbf3f", "format": "brl", "unit": "brl",
        "label": "Alimento", "label_en": "Food", "year": 2021, "basis": "territory", "source": "sidra",
        "industries": ["agriculture"], "column": "y_food",
        "description": "Valor adicionado da agropecuária em 2021, em reais: o que lavouras, criação, florestas e pesca "
        "acrescentaram à economia (IBGE, PIB dos Municípios, tabela 5938). 2021 é o último ano publicado por setor.",
        "description_en": "Farm value added in 2021, in reais: what crops, livestock, forestry and fishing added to the "
        "economy (IBGE municipal GDP, table 5938). 2021 is the last year published by sector.",
        "note": "Inclui algodão, madeira e flores. Não mede calorias.",
        "note_en": "Includes cotton, timber and flowers. It does not measure calories.",
    },
    {
        "key": "production", "icon": "y-production", "emoji": "⚙️", "color": "#d9823b", "format": "int",
        "unit": "trabalhadores", "unit_en": "workers",
        "label": "Produção", "label_en": "Production", "year": 2022, "basis": "residence", "source": "sidra",
        "industries": ["mining", "manufacturing", "electricity", "water", "construction"], "column": "y_production",
        "description": "Moradores que trabalham na indústria extrativa e de transformação, em eletricidade e gás, em água e "
        "resíduos ou na construção (IBGE, Censo 2022, tabela 10262).",
        "description_en": "Residents who work in mining, manufacturing, electricity and gas, water and waste, or construction "
        "(IBGE, 2022 census, table 10262).",
        "note": "Conta as pessoas onde moram, com ou sem carteira assinada, e não onde fica a fábrica.",
        "note_en": "Counts people where they live, formally employed or not, rather than where the factory is.",
    },
    {
        "key": "gold", "icon": "y-gold", "emoji": "💰", "color": "#f2c94c", "format": "brl", "unit": "brl",
        "label": "Ouro", "label_en": "Gold", "year": 2023, "basis": "territory", "source": "sidra",
        "industries": [], "column": "y_gold",
        "description": "Produto interno bruto de 2023, em reais correntes (IBGE, PIB dos Municípios, tabela 5938).",
        "description_en": "Gross domestic product in 2023, in current reais (IBGE municipal GDP, table 5938).",
        "note": "O PIB mostra onde a produção é registrada, não quanto os moradores ganham. Um aviso aparece quando a razão "
        "entre PIB e renda é pelo menos o dobro da brasileira.",
        "note_en": "GDP shows where output is recorded, not what residents earn. A warning appears when the ratio of GDP to "
        "income is at least twice Brazil's.",
    },
    {
        "key": "science", "icon": "y-science", "emoji": "🔬", "color": "#4fa3e0", "format": "int",
        "unit": "docentes", "unit_en": "faculty",
        "label": "Ciência", "label_en": "Science", "year": 2024, "basis": "workplace", "source": "capes",
        "industries": [], "column": "y_science",
        "description": "Docentes permanentes de programas de mestrado e doutorado em 2024 (CAPES). Cada pessoa conta uma vez por "
        "município; quem atua em dois municípios conta nos dois.",
        "description_en": "Permanent faculty of master's and doctoral programmes in 2024 (CAPES). Each person counts once per "
        "municipality; someone active in two municipalities counts in both.",
        "note": "Zero é um valor real: a maioria dos municípios não tem pós-graduação. Pesquisa feita em empresas não entra.",
        "note_en": "Zero is a real value: most municipalities have no graduate programme. Research done in companies is not counted.",
    },
    {
        "key": "culture", "icon": "y-culture", "emoji": "🎭", "color": "#b07ce0", "format": "int",
        "unit": "trabalhadores", "unit_en": "workers",
        "label": "Cultura", "label_en": "Culture", "year": 2022, "basis": "residence", "source": "sidra",
        "industries": ["arts"], "column": "y_culture",
        "description": "Moradores que trabalham com artes, cultura, esporte e recreação (IBGE, Censo 2022, tabela 10262, "
        "seção R da CNAE).",
        "description_en": "Residents who work in arts, culture, sport and recreation (IBGE, 2022 census, table 10262, CNAE "
        "section R).",
        "note": "Não é só arte: nove em cada dez empregos formais assalariados desse setor são em esporte, academias, lazer e apostas "
        "(CEMPRE 2024). Artistas sem vínculo formal não aparecem nessa proporção.",
        "note_en": "It is not only art: nine in ten salaried formal jobs in this sector are in sport, gyms, leisure and betting "
        "(CEMPRE 2024). Artists without formal contracts do not show in that proportion.",
    },
    {
        "key": "faith", "icon": "y-faith", "emoji": "🕊️", "color": "#e8e0c8", "format": "int",
        "unit": "locais", "unit_en": "places",
        "label": "Fé", "label_en": "Faith", "year": 2024, "basis": "workplace", "source": "sidra",
        "industries": [], "column": "y_faith",
        "description": "Endereços de organizações religiosas registradas, de qualquer tradição (IBGE, Cadastro Central de "
        "Empresas 2024, tabela 9528, classe 94.91 da CNAE).",
        "description_en": "Addresses of registered religious organisations of any tradition (IBGE, Central Register of "
        "Enterprises 2024, table 9528, CNAE class 94.91).",
        "note": "Cada endereço vale um, seja qual for a tradição ou o tamanho. Não mede crença, frequência nem qual religião "
        "tem mais fiéis. Terreiros, casas de reza e cultos domésticos sem registro ficam de fora.",
        "note_en": "Each address counts as one, whatever its tradition or size. It does not measure belief, attendance or which "
        "religion has more followers. Unregistered terreiros, prayer houses and home worship are missing.",
    },
]


def gdp_by_sector(b, idx) -> dict:
    return {k: b.total(f"va_{k}", idx)[0] for k in SECTORS}


VIOLENT_DEATHS = ["homicide", "femicide", "robbery_death", "assault_death"]
ATTEMPTS = ["attempted_homicide", "attempted_femicide"]  # kept apart: states record from 0.4 to 3.2 of them per killing
CRIMES = {"vehicle_robbery": ["vehicle_robbery"], "cargo_robbery": ["cargo_robbery"], "rape": ["rape", "rape_vulnerable"], "police_killings": ["police_killings"]}


def safety(b, idx) -> dict:
    """Killings, attempts and deaths of undetermined intent over `years`, first and last included."""
    years = (b.others["sinesp"] or {}).get("years")
    return {"years": [years[0], years[-1]] if years else None, **{k: b.total(k, idx)[0] for k in ("violent_deaths", "attempted_killings", "undetermined_deaths")}}


def crime(b, place: str) -> dict:
    """One year of the crimes published by state only: {n, rate per 100,000 residents} each, None where the state left it blank.

    Brazil's figures cover the states that reported, and its rate counts only their residents.
    """
    data = b.others["sinesp"]
    if data is None:
        return {"year": None, **dict.fromkeys(CRIMES)}
    ufs = {c[:2]: uf for c, uf in zip(b.codes, b.uf)}
    people: dict[str, float] = {}
    for c, n in zip(b.codes, b.cols["population"]):
        people[c[:2]] = people.get(c[:2], 0) + float(n)
    out: dict = {"year": data["state_year"]}
    for key, parts in CRIMES.items():
        n = pop = 0
        for uf in ufs if place == "1" else [place]:
            got = [data["state"].get(ufs[uf], {}).get(p) for p in parts]
            if None not in got:
                n, pop = n + sum(got), pop + people[uf]
        out[key] = {"n": n, "rate": round(n / pop * 1e5, 2)} if pop else None
    return out


IDEB_STAGES = ("early", "late", "high")  # years 1-5, years 6-9, secondary school


def ideb(b, idx, place: str | None) -> dict:
    """Ideb scores of public schools: INEP's own for Brazil and the states, else the population-weighted mean of the municipalities.

    A score cannot be added up, so a city's mean is an approximation and is labelled so.
    """
    data = b.others["ideb"]
    if data is None:
        return {"year": None, **dict.fromkeys(IDEB_STAGES)}
    if place:
        return {"year": data["year"], **{k: data["published"][place][k] for k in IDEB_STAGES}}
    return {"year": data["year"], **{k: b.mean(f"ideb_{k}", "population", idx, 1) for k in IDEB_STAGES}}


# The two candidates of the 2026 presidential runoff, by ballot number. Colours: the ends of the "president" lens, light enough for text.
CANDIDATES = [
    {"number": "13", "name": "Lula", "party": "PT", "color": "#ef8a62"},
    {"number": "22", "name": "Flávio Bolsonaro", "party": "PL", "color": "#67a9cf"},
]


def election(b, idx, place: str | None) -> dict:
    """The presidential runoff: voters, turnout and each candidate's votes. Brazil (with voters abroad) and the states use TSE's totals."""
    data, numbers = b.others["tse"], [x["number"] for x in CANDIDATES]
    if data is None:
        return {"year": None, "voters": None, "turnout": None, "votes": dict.fromkeys(numbers)}
    if place:
        t = data["published"][place]
        return {"year": data["year"], "voters": t["voters"], "turnout": t["turnout"], "votes": {k: t[k] for k in numbers}}
    return {"year": data["year"], **{k: b.total(k, idx)[0] for k in ("voters", "turnout")}, "votes": {k: b.total(f"pres_{k}", idx)[0] for k in numbers}}


# Categories of the party lenses, in the order of their column values. A party is named here if it leads somewhere for governor or
# in at least 100 municipalities for federal deputy. The colours only tell them apart: some differ from the parties' own.
PARTIES = [("PL", "#2f62d9"), ("PT", "#f02a0f"), ("UNIÃO", "#61c9ee"), ("MDB", "#0f9059"), ("PSD", "#f39710"), ("PP", "#673a98"), ("REPUBLICANOS", "#1a6f6a"),
           ("PODE", "#c5e432"), ("PSB", "#f8f2ab"), ("PSDB", "#a18aec"), ("PDT", "#78381c"), ("OUTROS", "#9097a5")]


def leaders(data: dict | None) -> dict[str, dict]:
    """{IBGE code: {fed_lead, fed_share, gov_lead, gov_share}}: the party with the most votes for federal deputy, and that of the most voted
    candidate for governor in the deciding round, as an index into PARTIES, with its percentage of the valid votes."""
    at, out = {p: i for i, (p, _) in enumerate(PARTIES)}, {}
    for s in (data or {"states": {}})["states"].values():
        final = "gov2" if any("gov2" in m for m in s["muni"].values()) else "gov1"
        for code, votes in s["muni"].items():
            row = out[code] = {}
            for key, race, name in (("fed", s["parties"].get(code, {}).get("fed", {}), str), ("gov", votes.get(final, {}), lambda i: s["people"][int(i)][1])):
                if race:
                    top = min(race, key=lambda k: (-race[k], k))
                    row[f"{key}_lead"], row[f"{key}_share"] = at.get(name(top), len(PARTIES) - 1), round(100 * race[top] / sum(race.values()))
    return out


def congress(data: dict | None) -> dict | None:
    """The 2026 result for the whole country: first round for president (votes abroad included) and each party's seats in Congress."""
    if data is None:
        return None
    seats, votes = {"fed": Counter(), "sen": Counter()}, Counter()
    for s in data["states"].values():
        for _, party, office, elected in s["people"]:
            if elected and office in seats:
                seats[office][party] += 1
        for m in s["parties"].values():
            votes.update(m.get("fed", {}))
    p, known = data["president"], {x["number"]: x["name"] for x in CANDIDATES}  # one spelling for both rounds
    order = lambda c: sorted(c, key=lambda k: (-c[k], -votes[k], k))  # noqa: E731
    return {
        "year": data["year"],
        "first_round": [[k, known.get(k, p["people"][k][0]), p["people"][k][1], n] for k, n in sorted(p["total"].items(), key=lambda x: -x[1]) if n],
        "fed": [[k, seats["fed"][k], votes[k]] for k in order(Counter({k: seats["fed"][k] for k in votes}))],
        "sen": [[k, seats["sen"][k]] for k in order(seats["sen"])],
    }


NOT_IN_LIST = {"51": ["5101837"]}  # state -> municipalities newer than the 2022 list, counted apart by the newest sources


def survey_totals(b, idx, place: str) -> dict:
    """Bolsa Família, crops and herds of Brazil ("1") or a state, new municipalities included (they are in no column)."""
    new = [c for uf, codes in NOT_IN_LIST.items() if place in ("1", uf) for c in codes]
    families = (b.others["bolsa"] or {"muni": {}})["muni"]
    known = b.total("bolsa_familias", idx)[0]
    pub = b.published
    return {
        "bolsa_familias": None if known is None else known + sum(families.get(c, {}).get("families") or 0 for c in new),
        **{f"crop_{k}": pub["crops"][place][code] for k, code in CROPS.items()},
        "crop_value": pub["crop_value"][place] * 1000,
        **{f"herd_{k}": pub["herds"][place][code] for k, code in HERDS.items()},
    }


def economy(b, idx=None, place: str | None = None) -> dict:
    """The economic shape shared by the nation, a state and a city: totals and rates over municipal indices `idx`.

    A total with a suppressed member is a lower bound; the affected formal-job sections are listed in `formal_lower`.
    `place` is "1" (Brazil) or a state code: formal jobs, area, crops and herds are then the figures IBGE publishes for it. A
    sector withheld for the state falls back to the sum of its municipalities, flagged in the same way.
    """
    idx = list(range(len(b.codes))) if idx is None else idx
    pop, before = b.total("population", idx)[0], b.total("pop2010", idx)[0]
    formal, lower = {}, []
    sections = b.published["sections"][place] if place else {}
    for k, code in FORMAL_CODES.items():
        formal[k], low = (sections[code], False) if sections.get(code) is not None else b.total(f"f_{k}", idx)
        if low or formal[k] is None:
            lower.append(k)
    return {
        "population": pop,
        "pop2010": before,
        "growth": round(pop / before - 1, 6) if before else None,
        "growth_years": [2010, 2022],
        "yields": {y["key"]: b.total(y["column"], idx)[0] for y in YIELDS},
        "workers": b.total("workers", idx)[0],
        "jobs": {k: b.total(f"j_{k}", idx)[0] for k in JOB_CODES},
        "formal_jobs": formal,
        "formal_lower": lower,
        "formal_total": b.total("formal_total", idx)[0],
        "income_pc": b.mean("income_pc", "population", idx, 2),
        "median_age": b.mean("median_age", "population", idx, 1),  # approximate: weighted mean of the medians
        "unemployment": b.rate("unemployed", "labour_force", idx),
        "informality": b.rate("uninsured_workers", "workers", idx),
        "tenure_rented": b.rate("rented", "homes", idx),
        "gdp": b.total("gdp", idx)[0],
        "gdp_year": 2023,
        "gdp_by_sector": gdp_by_sector(b, idx),
        "gdp_sector_year": 2021,
        "gap": b.gap(idx),
        "area_km2": round(b.published["area"][place], 1) if place else b.total("area_km2", idx)[0],
        "degree_pct": b.rate("degree", "adults25", idx),
        "sewage_pct": b.rate("sewage", "households", idx),
        "internet_pct": b.rate("internet", "net_homes", idx),
        "safety": safety(b, idx),
        "ideb": ideb(b, idx, place),
        "election": election(b, idx, place),
        **({"survey": survey_totals(b, idx, place), "crime": crime(b, place)} if place else {}),
    }
