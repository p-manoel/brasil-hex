"""The game-concept → real-data mapping for Brazil, in one place.

Each yield is defined once here and exported to the browser, so the UI and the Almanac always describe exactly what was
computed. All six are plain totals per municipality, so they add up to cities, states and the nation. No game balance here.
"""

from __future__ import annotations

from collections import Counter

import numpy as np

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
    return {"years": [years[0], years[-1]] if years else None, **{k: b.total(k, idx)[0] for k in ("violent_deaths", "attempted_killings", "undetermined_deaths", "transport_deaths")}}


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


DENGUE_YEARS = (2024, 2025)


def health(b, idx) -> dict:
    """Births and deaths under one year over `years`, doctors registered now, and probable dengue cases of each year."""
    years = (b.others["infant"] or {}).get("years")
    return {"years": [years[0], years[-1]] if years else None, **{k: b.total(k, idx)[0] for k in ("births", "infant_deaths", "doctors")},
            "dengue": {str(y): b.total(f"dengue_{y}", idx)[0] for y in DENGUE_YEARS}}


def child_literacy(b, idx, place: str | None) -> dict:
    """Share of second-year pupils who read and write as expected, and the goal for 2030: INEP's own figures for Brazil and the
    states, else the population-weighted mean of the municipalities (an approximation: pupils assessed would be the right weight). A
    city where most residents live in a municipality without a result has none: Brasília would show its neighbours' schools."""
    data = b.others["child_literacy"]
    if data is None:
        return {"year": None, "value": None, "goal_2030": None}
    if place:
        row = data["published"].get(place, {"2025": None, "goals": {"2030": None}})
        return {"year": data["year"], "value": row["2025"], "goal_2030": row["goals"]["2030"]}
    return {"year": data["year"], **{out: b.mean(k, "population", idx, 1, least=0.5) for out, k in (("value", "child_literacy"), ("goal_2030", "child_literacy_goal"))}}


def transfers(b, idx, place: str | None) -> dict:
    """What town halls received. A city with an unknown member is null: Brasília's joined city would show its neighbours' Fundeb as its own.
    `fundeb_population`: residents of the municipalities whose Fundeb is known, to divide by (the Federal District is paid as a state)."""
    got = {k: b.total(k, idx) for k in ("fpm", "fundeb")}
    return {"year": (b.others["transfers"] or {}).get("year"), **{k: None if partial and not place else v for k, (v, partial) in got.items()},
            "fundeb_population": b.known("fundeb", "population", idx)}


STATE_TAXES, OWN_TAXES = ("icms", "ipva", "itcmd"), ("iptu", "iss", "itbi")
FEDERAL_TAXES = ("ir", "cofins_pis", "csll", "ipi", "import", "iof")  # by state, besides social security ("prev") and "other"


def taxes(b, idx, place: str | None) -> dict:
    """Taxes collected in the year, in reais, by who collects them.

    state      ICMS, IPVA and ITCMD: collected by the state government, so only Brazil and the states have them. They are NOT a sum of municipalities.
    municipal  IPTU, ISS and ITBI: the sum of the town halls with usable accounts, `covers` = [how many, of how many], `population` = residents of those,
               to divide by. A city whose main municipality is missing is null: it would show its suburbs' taxes as its own.
    federal    what was paid to the Receita Federal in the place: the sum of its municipalities. `parts` (Brazil and the states) adds up to `total`;
               `other` is what is left: rural land tax, fuel levy, civil servants' pensions, instalments, and small differences between the two files."""
    accounts, revenue = b.others["siconfi"], b.others["receita"]
    years = [d["year"] for d in (accounts, revenue) if d]
    ufs = [] if not place else sorted(set(b.uf)) if place == "1" else [b.uf[idx[0]]]
    known = [i for i in idx if b.cols["iptu"][i] == b.cols["iptu"][i]]
    main = place or not b.others["siconfi"] or b.index[b.regic_city[idx[0]]] in known
    total, parts = b.total("federal_tax", idx)[0], None
    if revenue and ufs:
        parts = {"prev": b.total("federal_prev", idx)[0], **{k: sum(revenue["state"][u][k] for u in ufs) for k in FEDERAL_TAXES}}
        parts["other"] = total - sum(parts.values())
    return {
        "year": years[0] if years else None,
        "state": {k: sum(accounts["state"][u][k] for u in ufs) for k in STATE_TAXES} if accounts and ufs else None,
        "municipal": {**{k: b.total(k, idx)[0] if main else None for k in OWN_TAXES}, "covers": [len(known), len(idx)], "population": b.known("iptu", "population", idx)},
        "federal": {"total": total, "parts": parts},
    }


FEDERAL_DISTRICT = "5300108"  # Brasília: a municipality in IBGE's list, governed as a state
CREDIT_PARTS = ("debt", "spend", "cash")
JOB_GROUPS = ("farm", "industry", "construction", "trade", "services")


def credit(b, idx, place: str | None) -> dict:
    """The Treasury's credit grade, from the accounts of `year`. A grade cannot be added up or averaged.

    grade, debt, spend, cash   a state's: its state government's. A city's: its main municipality's town hall (Brasília's: the Federal District's).
                               Brazil has none. The three are shares: debt and cash of net current revenue, spending of current revenue.
    town_halls                 the municipalities added up: debt and net current revenue in reais of those with accounts, `covers` = [how many, of how many];
                               `grades` (Brazil and the states) counts them from A+ to D, and those left out have no grade."""
    data = b.others["capag"]
    if data is None:
        return {"year": None, "grade": None, **dict.fromkeys(CREDIT_PARTS), "town_halls": None}
    core = b.regic_city[idx[0]]
    if place == "1":
        row = {}
    elif place or core == FEDERAL_DISTRICT:
        row = data["state"][b.uf[b.index[core]]]
    else:
        row = data["muni"].get(core, {})
    halls = [i for i in idx if b.codes[i] in data["muni"]]
    known = [i for i in halls if b.cols["town_revenue"][i] == b.cols["town_revenue"][i]]
    grades = [int(b.cols["credit_grade"][i]) for i in halls if b.cols["credit_grade"][i] == b.cols["credit_grade"][i]]
    share = lambda k: None if row.get("grade") is None and k != "debt" else row.get(k)  # noqa: E731
    return {
        "year": data["year"], "grade": row.get("grade"), **{k: None if share(k) is None else round(share(k), 4) for k in CREDIT_PARTS},
        "town_halls": {"debt": b.total("town_debt", known)[0] if known else None, "revenue": b.total("town_revenue", known)[0] if known else None, "covers": [len(known), len(idx)],
                       **({"grades": [grades.count(g) for g in range(len(data["grades"]))]} if place else {})},
    }


def jobs_balance(b, idx, place: str | None) -> dict:
    """Formal jobs created minus lost from the first to the last of `months`, in all and by sector, where the employer is.

    Brazil and the states include the municipality that is not in the list (NOT_IN_LIST). Brazil also includes `unplaced`, the moves without a
    municipality, and so equals the published balance: it is that much more than the sum of the states."""
    data = b.others["caged"]
    if data is None:
        return {"months": None, "net": None, "by": dict.fromkeys(JOB_GROUPS)}
    rows = [data["muni"][b.codes[i]] for i in idx] + [data["muni"][c] for uf, codes in NOT_IN_LIST.items() if place in ("1", uf) for c in codes]
    if place == "1":
        rows.append(data["unplaced"])
    total = lambda k: sum(r[k] for r in rows)  # noqa: E731
    return {"months": data["months"], "net": total("net"), "by": {k: total(k) for k in JOB_GROUPS}, **({"unplaced": data["unplaced"]["net"]} if place == "1" else {})}


def amendments(b, idx, place: str | None) -> dict:
    """Budget amendments paid to town halls in `year`, in reais; `population`: residents of the municipalities that have one, to divide by.

    A city whose main municipality has no town hall is null: Brasília's joined city would show its neighbours' money as its own.
    `state` (Brazil and the states): paid to the state government and its bodies, apart from the town halls."""
    data = b.others["amendments"]
    if data is None:
        return {"year": None, "town_halls": None, "population": 0}
    main = place or data["muni"].get(b.regic_city[idx[0]]) is not None
    out = {"year": data["year"], "town_halls": b.total("amendments", idx)[0] if main else None, "population": b.known("amendments", "population", idx)}
    if place:
        out["state"] = sum(data["state"].values()) if place == "1" else data["state"][b.uf[idx[0]]]
    return out


def pulse(b, place: str) -> dict:
    """Unemployment in the latest quarter and the cost of building in the latest month, each beside the same period a year before (seasons cancel out)."""
    data = b.others["ibge_econ"]
    if data is None:
        return {"quarter": None, "unemployment": None, "unemployment_before": None, "month": None, "building": None, "building_before": None}
    out = {}
    for key, when in (("unemployment", "quarter"), ("building", "month")):
        row = data[key][place]
        last = max(row)
        out.update({when: f"{last[:4]}-{last[4:]}", key: row[last], f"{key}_before": row.get(f"{int(last[:4]) - 1}{last[4:]}")})
    return out


def clearing(b, idx) -> dict:
    """Natural vegetation cleared, km², over `years` and in each of them."""
    data = b.others["prodes"]
    if data is None:
        return {"years": None, "km2": None, "by_year": {}}
    rows = [data["muni"][b.codes[i]] for i in idx if b.codes[i] in data["muni"]]
    by_year = {str(y): round(sum(r[str(y)] for r in rows), 1) for y in data["years"]} if rows else {}
    return {"years": [data["years"][0], data["years"][-1]], "km2": round(sum(sum(r.values()) for r in rows), 1) if rows else None, "by_year": by_year}


def mining(b, idx) -> dict:
    """Royalties paid on what was mined in the place, in reais, and the land mines and garimpos take, in hectares."""
    year = lambda name: (b.others[name] or {}).get("year")  # noqa: E731
    return {"year": year("cfem"), "royalties": b.total("royalties", idx)[0], "area_year": year("mapbiomas_mined"), **{k: b.total(k, idx)[0] for k in ("garimpo_ha", "mined_ha")}}


CLIMATE = ("temp", "warm", "cold", "rain")  # °C: yearly mean, afternoons of the hottest month, dawns of the coldest; mm a year


def climate(b, idx, place: str | None) -> dict:
    """Climate normals: a city's are those of its main municipality's seat; a state's and Brazil's, the mean of their land hexes."""
    data = b.others["worldclim"]
    if data is None:
        return {"years": None, **dict.fromkeys(CLIMATE)}
    if place:
        mine = [i for i, o in enumerate(b.world["owner"]) if o >= 0 and place in ("1", b.state_fips[o])]
        rows = {k: [v for i in mine if (v := data["cells"][k][i]) is not None] for k in CLIMATE}
        got = {k: sum(v) / len(v) if v else None for k, v in rows.items()}
    else:
        got = data["muni"][b.regic_city[idx[0]]]
    return {"years": data["years"], **{k: v if v is None else round(v) if k == "rain" else round(v, 1) for k, v in got.items()}}


FUTURE = ("temp", "warm", "rain", "dry", "agree")  # changes from 1970-2000 to 2041-2060: °C, °C, %, %; share of the models that agree on `rain`


def climate_future(b, idx, place: str | None) -> dict:
    """Projected changes, placed as climate() is: a city's main municipality's seat, or the mean of a territory's land hexes. `dry` is a mean of the hexes that have it."""
    data = b.others["worldclim_future"]
    if data is None:
        return {"years": None, "models": None, **dict.fromkeys(FUTURE)}
    if place:
        mine = [i for i, o in enumerate(b.world["owner"]) if o >= 0 and place in ("1", b.state_fips[o])]
        rows = {k: [v for i in mine if (v := data["cells"][k][i]) is not None] for k in FUTURE}
        got = {k: sum(v) / len(v) if len(v) >= len(mine) / 2 else None for k, v in rows.items()}
    else:
        got = data["muni"][b.regic_city[idx[0]]]
    return {"years": data["years"], "models": data["models"], **{k: v if v is None else round(v, 2 if k == "agree" else 1) for k, v in got.items()}}


FEDERAL = ("federal_town", "inss_paid", "bolsa_paid")


def fiscal(b, idx, place: str | None) -> dict:
    """Federal money that reached the place and federal taxes paid in it, in reais. INSS is of `inss_year`, the rest of `year`.

    `state_gov` (Brazil and the states): paid to the state government. `received` adds the three parts and it; `paid` is the tax. It is not all federal
    spending: the federal government's own staff, purchases and works, interest and tax breaks are in neither (docs/DECISIONS.md)."""
    data = b.others["federal_transfers"]
    parts = {k: b.total(k, idx)[0] for k in FEDERAL}
    out = {"year": (data or {}).get("year"), "inss_year": (b.others["inss"] or {}).get("year"), **parts}
    if place:
        out["state_gov"] = None if data is None else sum(data["state"].values()) if place == "1" else data["state"][b.uf[idx[0]]]
    known = [v for k, v in out.items() if k in (*FEDERAL, "state_gov")]
    return {**out, "received": None if None in known else sum(known), "paid": b.total("federal_tax", idx)[0]}


def exports(b, idx, place: str | None) -> dict:
    """US dollars, at the address of the exporting company. exports.json has the products and countries. Brazil's `unplaced` has no municipality."""
    data = b.others["comex_muni"]
    return {"year": (data or {}).get("year"), "exports": b.total("exports", idx)[0], **({"unplaced": (data or {}).get("unplaced")} if place == "1" else {})}


def poverty(b, idx, place: str | None) -> dict:
    """People in homes with up to half (`poor`) and up to a quarter (`very_poor`) of a minimum wage per person, of `income_base` people. IBGE publishes the
    Gini index for Brazil and the states only, and it cannot be averaged."""
    gini = b.others["census_gini"]
    return {"year": 2022, **{k: b.total(k, idx)[0] for k in ("poor", "very_poor", "income_base")}, "gini": gini["published"][place] if place and gini else None}


SOCIAL = ("bolsa_familias", "bolsa_people", "bpc", "pdm_students", "pdm_paid", "mcmv", "mcmv_subsidised", "mcmv_pending", "mcmv_financed")


def social(b, idx) -> dict:
    """Who the federal social programmes reach: Bolsa Família and BPC now, Pé-de-Meia pupils (`pdm_paid`: reais of a year), and homes contracted since 2009.

    `young`: residents aged 15 to 19, to set the pupils against. Bolsa Família is also in `survey`, which adds the municipality created after the census."""
    vintage = lambda name, key: (b.others[name] or {}).get(key)  # noqa: E731
    return {"bpc_month": vintage("bpc", "month"), "pdm_month": vintage("pe_de_meia", "classes"), "pdm_year": vintage("pe_de_meia", "year"), "mcmv_years": vintage("mcmv", "years"),
            **{k: b.total(k, idx)[0] for k in SOCIAL}, "young": b.total("age_15", idx)[0], "households": b.total("households", idx)[0]}


def everyday(b, idx, place: str | None) -> dict:
    """Rural credit (reais contracted in a year), pupils who left school during the year (%), hours and times without power per customer, crashes on federal
    highways, violence against women and foreign residents (`foreigners`, naturalised Brazilians included).

    INEP's and ANEEL's own figures for Brazil and the states; a city's are the mean of its municipalities, by residents aged 15 to 19 and by residents."""
    year = lambda name: (b.others[name] or {}).get("year")  # noqa: E731
    total = lambda key: b.total(key, idx)[0]  # noqa: E731
    flow, power = ((b.others[name] or {}).get("published", {}).get(place) for name in ("inep_flow", "aneel_outages"))
    span = (b.others["sinesp"] or {}).get("years")
    return {
        "rural_credit": {"year": year("sicor"), "total": total("rural_credit"), "pronaf": total("pronaf")},
        "dropout": {"year": year("inep_flow"), **({k: flow[k] for k in ("secondary", "primary")} if flow else {"secondary": b.mean("dropout", "age_15", idx), "primary": b.mean("dropout_primary", "age_15", idx)})},
        "outages": {"year": year("aneel_outages"), **{k: power[k] if power else b.mean(f"outage_{k}", "population", idx, 2) for k in ("hours", "times", "hours_all")}},
        "crashes": {"year": year("prf"), "crashes": total("crashes"), "deaths": total("crash_deaths"), "serious": total("crash_serious")},
        "women": {"year": year("women_violence"), "women": total("women"), "notified": total("women_violence"), "femicides": total("femicides"), "years": [span[0], span[-1]] if span else None},
        "foreigners": total("foreigners"),
    }


def defence(b, idx) -> dict:
    """Municipalities in the border strip, on the border line, and twin cities, of `munis`; military units on the ministry's partial list, by force."""
    strip, units = b.others["ibge_border"], b.others["military_units"]
    mine = [units["muni"][b.codes[i]] for i in idx if b.codes[i] in units["muni"]] if units else []
    return {"year": (strip or {}).get("year"), "list_year": (units or {}).get("year"), "munis": len(idx), **{k: b.total(k, idx)[0] for k in ("border", "border_line", "twin", "units")},
            "by_force": {f: sum(m[f] for m in mine) for f in ("navy", "army", "air")} if units else None}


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


def core_rate(b, num: str, den: str, idx) -> float | None:
    """sum(num) / sum(den) of a city's municipalities that have both. None if its main municipality is one of the unknown, or if most residents
    live in them: the rest would pass for the city."""
    both = ~(np.isnan(b.cols[num][idx]) | np.isnan(b.cols[den][idx]))
    pop = b.cols["population"][idx]
    return b.rate(num, den, idx, 4) if both[list(idx).index(b.index[b.regic_city[idx[0]]])] and pop[both].sum() >= pop.sum() / 2 else None


def services(b, idx, place: str | None) -> dict:
    """Shares 0..1: water lost and sewage treated (sewage can pass 1), pupils of public schools who stay all day, residents with 4G and 5G.

    Water and sewage of Brazil and the states are the ministry's own rows, not sums: it consolidates by provider (pipeline/sources/sinisa.py).
    Their pupils include the municipality that is not in the list (NOT_IN_LIST)."""
    pairs = {"water_lost": ("water_lost", "water_in"), "sewage_treated": ("sewage_treated", "water_used"), "full_time": ("full_time_public", "enrol_public"),
             "net_4g": ("net_4g", "population"), "net_5g": ("net_5g", "population")}
    if not place:
        return {k: core_rate(b, *pair, idx) for k, pair in pairs.items()}
    out = {k: b.rate(*pair, idx, 4) for k, pair in pairs.items()}
    if water := b.others["sinisa"]:
        out.update({k: round(water["published"][place][k] / 100, 4) for k in ("water_lost", "sewage_treated")})
    if schools := b.others["school_census"]:
        rows = [schools["muni"][c] for c in [*(b.codes[i] for i in idx), *new_in(place)]]
        out["full_time"] = round(sum(r["full_time_public"] for r in rows) / sum(r["enrol_public"] for r in rows), 4)
    return out


def new_in(place: str) -> list[str]:
    """The municipalities of a state, or of Brazil ("1"), that are not in the list."""
    return [c for uf, codes in NOT_IN_LIST.items() if place in ("1", uf) for c in codes]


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
        "health": health(b, idx),
        "ideb": ideb(b, idx, place),
        "child_literacy": child_literacy(b, idx, place),
        "transfers": transfers(b, idx, place),
        "taxes": taxes(b, idx, place),
        "credit": credit(b, idx, place),
        "jobs_balance": jobs_balance(b, idx, place),
        "amendments": amendments(b, idx, place),
        "services": services(b, idx, place),
        "clearing": clearing(b, idx),
        "mining": mining(b, idx),
        "climate": climate(b, idx, place),
        "climate_future": climate_future(b, idx, place),
        "fiscal": fiscal(b, idx, place),
        "exports": exports(b, idx, place),
        "poverty": poverty(b, idx, place),
        "defence": defence(b, idx),
        "social": social(b, idx),
        "quilombola": b.total("quilombola", idx)[0],
        **everyday(b, idx, place),
        "election": election(b, idx, place),
        **({"survey": survey_totals(b, idx, place), "crime": crime(b, place), "pulse": pulse(b, place)} if place else {}),
    }
