"""Districts: what a city's formal jobs specialise in (IBGE CEMPRE 2024, SIDRA 9528), as strategy-game districts.

Jobs are salaried formal jobs counted at the workplace, summed over the member municipalities. IBGE hides small cells
("X") and they are never read as zero. `suppressed` counts the municipalities with one, and the flags say what it does:
`lower_bound` = jobs are missing, so the true value is at least this; `approx` = a withheld class should have been subtracted
(say port services, 52.3, from logistics), so its jobs are still inside and the value may be too high (or, when jobs are missing
too, off either way). Never both. The national share comes from Brazil's own published row (source sidra_br).

LQ (location quotient) = the district's share of the city's jobs ÷ its share of Brazil's jobs. Both totals leave out
defence (CNAE 84.22): 63% of its jobs are booked in Brasília and 36% in Rio de Janeiro. The garrison district uses resident military instead
(Censo 2022), so it is never ranked against workplace jobs: it takes the last slot.

The mapping sends every CNAE division to exactly one district; classes 52.3, 52.4, 84.22, 85.3 and 94.91 are cut out of
their divisions. Rental, staffing, security and cleaning (77, 78, 80, 81) sit in the unranked `homes`, not in `business`:
outsourced labour is recorded at the contractor's address, not where people work, so it says little about the city
(Sorriso has 11,000 cleaning and facilities jobs on its books and is no business centre). Computed for the 467 cities only: in the median municipality too many cells are hidden.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from ..core.paths import WEB_DATA
from ..core.store import load_interim, write_web
from .munibase import INTERIMS, base

REQUIRES = [*INTERIMS, "sidra_br", "cities.json", "infrastructure.json"]
PRODUCES = ["districts.json"]

MIN_LQ, MIN_LQ_LOCAL = 1.25, 1.5
MIN_JOBS, MIN_SHARE = 500, 0.01
SPECIALTY_LQ, SPECIALTY_JOBS, SPECIALTY_SHARE = 3.0, 300, 0.005
MAX_PER_CITY = 4
GARRISON_MIN, GARRISON_LQ = 500, 2.0
HIDDEN_WARN = 0.10
TOP_INDUSTRIES = 8
LOCAL = {"commerce", "health", "civic"}  # serve residents everywhere, so they need a higher bar

# SIDRA 9528 category -> (CNAE code, pt, en). A dotted code is a class or group cut out of its division.
CNAE = {
    "116831": ("01", "Agricultura e pecuária", "Crops & livestock"),
    "116866": ("02", "Produção florestal", "Forestry"),
    "116873": ("03", "Pesca e aquicultura", "Fishing & aquaculture"),
    "116881": ("05", "Carvão mineral", "Coal"),
    "116884": ("06", "Petróleo e gás natural", "Oil & natural gas"),
    "116887": ("07", "Minerais metálicos", "Metal ores"),
    "116897": ("08", "Minerais não metálicos", "Other minerals & quarrying"),
    "116905": ("09", "Apoio à extração mineral", "Mining & oilfield support"),
    "116911": ("10", "Alimentos", "Food products"),
    "116952": ("11", "Bebidas", "Beverages"),
    "116960": ("12", "Produtos do fumo", "Tobacco products"),
    "116965": ("13", "Têxteis", "Textiles"),
    "116985": ("14", "Vestuário", "Clothing"),
    "116994": ("15", "Couro e calçados", "Leather & footwear"),
    "117007": ("16", "Produtos de madeira", "Wood products"),
    "117015": ("17", "Celulose e papel", "Pulp & paper"),
    "117029": ("18", "Impressão e gravações", "Printing"),
    "117039": ("19", "Refino e biocombustíveis", "Oil refining & biofuels"),
    "117048": ("20", "Produtos químicos", "Chemicals"),
    "117082": ("21", "Medicamentos", "Pharmaceuticals"),
    "117089": ("22", "Borracha e plástico", "Rubber & plastics"),
    "117099": ("23", "Cimento, vidro e cerâmica", "Cement, glass & ceramics"),
    "117116": ("24", "Metalurgia", "Basic metals"),
    "117136": ("25", "Produtos de metal", "Metal products"),
    "117159": ("26", "Eletrônicos e informática", "Electronics & computers"),
    "117179": ("27", "Materiais elétricos", "Electrical equipment"),
    "117196": ("28", "Máquinas e equipamentos", "Machinery"),
    "117229": ("29", "Veículos automotores", "Motor vehicles"),
    "117245": ("30", "Aviões, navios e trens", "Aircraft, ships & trains"),
    "117261": ("31", "Móveis", "Furniture"),
    "117267": ("32", "Produtos diversos", "Other manufacturing"),
    "117283": ("33", "Manutenção de máquinas", "Machinery repair"),
    "117297": ("35", "Eletricidade e gás", "Electricity & gas"),
    "117308": ("36", "Água", "Water supply"),
    "117311": ("37", "Esgoto", "Sewerage"),
    "117315": ("38", "Coleta e reciclagem de resíduos", "Waste & recycling"),
    "117326": ("39", "Descontaminação", "Remediation"),
    "117330": ("41", "Construção de edifícios", "Building construction"),
    "117335": ("42", "Obras de infraestrutura", "Civil engineering"),
    "117348": ("43", "Serviços para construção", "Specialised construction"),
    "117364": ("45", "Comércio e oficinas de veículos", "Vehicle sales & repair"),
    "117376": ("46", "Atacado", "Wholesale"),
    "117438": ("47", "Varejo", "Retail"),
    "117485": ("49", "Transporte terrestre", "Land transport"),
    "117501": ("50", "Transporte aquaviário", "Water transport"),
    "117513": ("51", "Transporte aéreo", "Air transport"),
    "117521": ("52", "Armazenagem e apoio ao transporte", "Warehousing & transport support"),
    "117530": ("52.3", "Serviços portuários", "Port services"),
    "117534": ("52.4", "Serviços aeroportuários", "Airport services"),
    "117538": ("53", "Correio e entregas", "Mail & couriers"),
    "117544": ("55", "Hotéis e pousadas", "Hotels & lodging"),
    "117549": ("56", "Restaurantes e bares", "Restaurants & bars"),
    "117556": ("58", "Edição", "Publishing"),
    "117567": ("59", "Cinema, vídeo e música", "Film, video & music"),
    "117575": ("60", "Rádio e televisão", "Radio & television"),
    "117581": ("61", "Telecomunicações", "Telecommunications"),
    "117594": ("62", "Tecnologia da informação", "IT services"),
    "117601": ("63", "Serviços de informação", "Information services"),
    "117609": ("64", "Bancos e serviços financeiros", "Banking & finance"),
    "117641": ("65", "Seguros e previdência", "Insurance & pensions"),
    "117654": ("66", "Apoio a finanças e seguros", "Finance & insurance support"),
    "117667": ("68", "Atividades imobiliárias", "Real estate"),
    "117674": ("69", "Direito e contabilidade", "Law & accounting"),
    "117680": ("70", "Sedes de empresas e consultoria", "Head offices & consulting"),
    "117685": ("71", "Arquitetura e engenharia", "Architecture & engineering"),
    "117692": ("72", "Pesquisa e desenvolvimento", "Research & development"),
    "117697": ("73", "Publicidade e pesquisa de mercado", "Advertising & market research"),
    "117704": ("74", "Outros serviços técnicos", "Other professional services"),
    "117711": ("75", "Veterinária", "Veterinary services"),
    "117715": ("77", "Aluguel de bens", "Rental & leasing"),
    "117731": ("78", "Contratação de mão de obra", "Staffing agencies"),
    "117738": ("79", "Agências de viagens", "Travel agencies"),
    "117744": ("80", "Vigilância e segurança", "Security services"),
    "117752": ("81", "Limpeza e serviços para edifícios", "Building services"),
    "117762": ("82", "Apoio administrativo e teleatendimento", "Office support & call centres"),
    "117775": ("84", "Administração pública", "Public administration"),
    "117782": ("84.22", "Defesa", "Defence"),
    "117789": ("85", "Educação", "Education"),
    "117796": ("85.3", "Ensino superior", "Higher education"),
    "117811": ("86", "Saúde", "Health care"),
    "117827": ("87", "Residências assistenciais", "Residential care"),
    "117835": ("88", "Assistência social", "Social assistance"),
    "117839": ("90", "Artes e espetáculos", "Arts & performance"),
    "117844": ("91", "Museus, bibliotecas e patrimônio", "Museums, libraries & heritage"),
    "117849": ("92", "Jogos e apostas", "Gambling & betting"),
    "117852": ("93", "Esporte e lazer", "Sport & recreation"),
    "117862": ("94", "Associações e sindicatos", "Associations & unions"),
    "117871": ("94.91", "Organizações religiosas", "Religious organisations"),
    "117875": ("95", "Conserto de objetos", "Repair of goods"),
    "117882": ("96", "Serviços pessoais", "Personal services"),
    "117889": ("97", "Serviços domésticos", "Domestic services"),
    "117893": ("99", "Organismos internacionais", "International bodies"),
}
CODES = {code: cat for cat, (code, _, _) in CNAE.items()}
TITLES = {code: (pt, en) for code, pt, en in CNAE.values()}
CUT = {"52": ["52.3", "52.4"], "84": ["84.22"], "85": ["85.3"], "94": ["94.91"]}  # taken out of the division


def _d(id, color, name, naics, badge, labels, description):
    """name, badge, nicknames and description are (pt, en) pairs; naics = the CNAE codes summed."""
    return {"id": id, "name": name, "color": color, "naics": naics, "badge": badge, "labels": labels, "description": description}


CATALOG = [
    _d("campus", "#4a7bd0", ("Polo Científico", "Campus"), ["62", "63", "72", "85.3"], ("Cidade do conhecimento", "Knowledge city"),
       {"85.3": ("Cidade universitária", "University city"), "72": ("Cidade da pesquisa", "Research city"),
        "62": ("Cidade da tecnologia", "Tech city"), "63": ("Cidade da tecnologia", "Tech city")},
       ("Ensino superior, pesquisa e tecnologia da informação.", "Higher education, research and information technology.")),
    _d("industry", "#c2643a", ("Polo Industrial", "Industrial zone"), [f"{i}" for i in range(10, 34)], ("Cidade industrial", "Factory city"),
       {"10": ("Cidade dos alimentos", "Food city"), "13": ("Cidade têxtil", "Textile city"), "14": ("Cidade da confecção", "Clothing city"),
        "15": ("Cidade do couro e do calçado", "Leather & footwear city"), "16": ("Cidade da madeira", "Timber city"),
        "17": ("Cidade do papel", "Paper city"), "19": ("Cidade do refino", "Refinery city"), "20": ("Cidade da química", "Chemical city"),
        "21": ("Cidade dos medicamentos", "Pharma city"), "23": ("Cidade da cerâmica e do cimento", "Ceramics & cement city"),
        "24": ("Cidade da metalurgia", "Metals city"), "26": ("Cidade dos eletrônicos", "Electronics city"),
        "29": ("Cidade do automóvel", "Motor city"), "30": ("Cidade de aviões, navios e trens", "Aircraft, ship & train city"),
        "31": ("Cidade dos móveis", "Furniture city")},
       ("Todas as fábricas: de alimentos e roupas a aço, veículos e aviões.", "Every kind of factory, from food and clothes to steel, vehicles and aircraft.")),
    _d("commerce", "#d0a23a", ("Centro Comercial", "Market"), ["45", "46", "47"], ("Cidade do comércio", "Trading city"),
       {"46": ("Cidade do atacado", "Wholesale city")},
       ("Varejo, atacado e comércio de veículos.", "Retail, wholesale and vehicle sales.")),
    _d("business", "#8f7fd6", ("Centro de Negócios", "Business centre"),
       ["64", "65", "66", "68", "69", "70", "71", "73", "74", "75", "82"], ("Cidade dos negócios", "Business city"),
       {"64": ("Praça financeira", "Finance city"), "65": ("Cidade dos seguros", "Insurance city"),
        "82": ("Cidade do apoio administrativo", "Office-support city")},
       ("Bancos, seguros, imobiliárias, escritórios profissionais e apoio administrativo, inclusive teleatendimento. Limpeza, vigilância e mão de "
        "obra terceirizada ficam de fora.", "Banks, insurance, real estate, professional firms and office support, call centres included. "
        "Cleaning, security and outsourced labour are left out.")),
    _d("logistics", "#b08a5a", ("Polo Logístico", "Logistics hub"), ["49", "52", "53"], ("Cidade da logística", "Logistics city"), {},
       ("Transporte terrestre, armazéns e entregas.", "Land transport, warehouses and deliveries.")),
    _d("harbor", "#2f8fb0", ("Porto", "Harbor"), ["50", "52.3"], ("Cidade portuária", "Port city"), {},
       ("Navegação e serviços portuários. Só aparece em cidades com porto no território ou no hexágono vizinho.",
        "Shipping and port services. Only for cities with a port inside their area or one hex away.")),
    _d("airfield", "#6a8fb8", ("Aeroporto", "Airfield"), ["51", "52.4"], ("Cidade aeroportuária", "Air hub"), {},
       ("Companhias aéreas e serviços aeroportuários.", "Airlines and airport services.")),
    _d("culture", "#a15bc4", ("Quarteirão Cultural", "Arts quarter"), ["58", "59", "60", "90", "91"], ("Cidade das artes", "Arts city"),
       {"60": ("Cidade da mídia", "Media city"), "59": ("Cidade do audiovisual", "Film city")},
       ("Artes, museus, bibliotecas, editoras, cinema, rádio e televisão.", "Arts, museums, libraries, publishers, film, radio and television.")),
    _d("leisure", "#d0508a", ("Polo de Turismo e Lazer", "Leisure district"), ["55", "56", "79", "92", "93"], ("Cidade turística", "Resort city"), {},
       ("Hotéis, restaurantes, agências de viagens, esporte e lazer.", "Hotels, restaurants, travel agencies, sport and recreation.")),
    _d("sanctuary", "#e0d3a4", ("Santuário", "Sanctuary"), ["94.91"], ("Cidade-santuário", "Sanctuary city"), {},
       ("Empregos em organizações religiosas de qualquer tradição. Não mede a fé dos moradores.",
        "Jobs in religious organisations of any tradition. It does not measure residents' faith.")),
    _d("garrison", "#8a4a3a", ("Quartel", "Garrison"), ["84.22"], ("Cidade militar", "Garrison city"), {},
       ("Moradores que são militares das Forças Armadas, policiais militares ou bombeiros militares.",
        "Residents who serve in the armed forces, the military police or the military fire service.")),
    _d("civic", "#8a9a5b", ("Centro Cívico", "Civic centre"), ["84", "94", "99"], ("Centro administrativo", "Government city"), {},
       ("Administração pública, associações, sindicatos e organismos internacionais.",
        "Public administration, associations, unions and international bodies.")),
    _d("health", "#4fb58c", ("Polo de Saúde", "Health hub"), ["86", "87", "88"], ("Cidade da saúde", "Health city"), {},
       ("Hospitais, clínicas e assistência social.", "Hospitals, clinics and social assistance.")),
    _d("agro", "#7f9f3a", ("Agropolo", "Agro hub"), ["01", "02", "03"], ("Cidade do agro", "Farm city"),
       {"02": ("Cidade das florestas plantadas", "Forestry city"), "03": ("Cidade da pesca", "Fishing city")},
       ("Empregos formais em lavouras, criação de animais, florestas e pesca.", "Formal jobs in crops, livestock, forestry and fishing.")),
    _d("mine", "#8c7768", ("Distrito Minerador", "Mining district"), ["05", "06", "07", "08", "09"], ("Cidade mineradora", "Mining city"),
       {"05": ("Cidade do carvão", "Coal city"), "06": ("Cidade do petróleo", "Oil city"), "08": ("Cidade das pedreiras", "Quarry city")},
       ("Minérios, petróleo, gás, pedreiras e serviços de apoio.", "Ores, oil, gas, quarries and support services.")),
    _d("utilities", "#3aa0a0", ("Energia e Redes", "Energy & networks"), ["35", "36", "37", "38", "39", "61"],
       ("Cidade da energia e das redes", "Utility city"),
       {"35": ("Cidade da energia", "Power city"), "61": ("Cidade das telecomunicações", "Telecom city")},
       ("Eletricidade, gás, água, esgoto, resíduos e telecomunicações.", "Electricity, gas, water, sewage, waste and telecommunications.")),
    _d("homes", "#a08f80", ("Bairros", "Neighbourhoods"), ["41", "42", "43", "77", "78", "80", "81", "85", "95", "96", "97"], None, {},
       ("Construção, escolas, serviços do dia a dia e terceirizados, como limpeza e vigilância. Existem em toda cidade e não entram na disputa.",
        "Construction, schools, everyday services and outsourced ones such as cleaning and security. Every city has them, so they are never ranked.")),
]
IDS = [d["id"] for d in CATALOG]
BY_ID = {d["id"]: d for d in CATALOG}
CAVEATS = {
    "business": ("Não inclui limpeza, vigilância, locação nem mão de obra terceirizada (CNAE 77, 78, 80 e 81): esses empregos são registrados no endereço da contratada.",
                 "Leaves out cleaning, security, rental and outsourced labour (CNAE 77, 78, 80 and 81): those jobs are recorded at the contractor's address."),
    "garrison": ("Conta moradores (Censo 2022), não empregos no local de trabalho: 63% dos empregos da defesa (CNAE 84.22) são registrados em Brasília e 36% no Rio de Janeiro.",
                 "Counts residents (2022 census), not jobs at the workplace: 63% of defence jobs (CNAE 84.22) are recorded in Brasília and 36% in Rio de Janeiro."),
}

RULE = (
    "Um distrito aparece quando sua fatia dos empregos formais da cidade é pelo menos 1,25 vez a fatia nacional, com no mínimo 500 empregos "
    "e 1% dos empregos da cidade. Comércio, saúde e centro cívico atendem moradores em todo lugar e por isso precisam de 1,5 vez. Uma "
    "especialidade com três vezes a fatia nacional precisa de apenas 300 empregos e 0,5% do total. O Porto também exige um porto no "
    "território da cidade ou no hexágono vizinho, e o Aeroporto, um aeroporto. O Quartel usa os militares residentes: ao menos 500 e o dobro "
    "da fatia nacional; ocupa sempre o último lugar da lista. São no máximo 4 por cidade, ordenados pelo número de empregos acima da média "
    "nacional. Limpeza, vigilância, aluguel de bens e mão de obra terceirizada não contam para nenhum distrito, porque são registrados no endereço "
    "da empresa contratada, e não onde as pessoas trabalham. Cidade sem distrito tem economia diversificada. Os empregos são os assalariados formais no local de trabalho (IBGE, CEMPRE "
    "2024), sem a defesa (CNAE 84.22). Valores sob sigilo ficam de fora, e o resultado é então um limite inferior. Quando o valor oculto é o de uma "
    "classe que deveria ser descontada (como os serviços portuários, que saem da logística), o resultado é aproximado e pode estar acima do real."
)
RULE_EN = (
    "A district appears when its share of the city's formal jobs is at least 1.25 times the national share, with at least 500 jobs and 1% of "
    "the city's jobs. Commerce, health and civic serve residents everywhere, so they need 1.5 times. A speciality at three times the national "
    "share needs only 300 jobs and 0.5% of the total. A Harbor also needs a port inside the city's area or one hex away, and an Airfield "
    "needs an airport. The Garrison uses resident military: at least 500 and twice the national share; it always takes the last place. At "
    "most 4 per city, ranked by jobs above the national norm. Cleaning, security, rental and outsourced labour count towards no district, because they are recorded at the "
    "contractor's address, not where people work. A city without districts has a diversified economy. Jobs are salaried formal "
    "jobs at the workplace (IBGE, CEMPRE 2024), without defence (CNAE 84.22). Values withheld for confidentiality are left out, which makes "
    "the result a lower bound. When the withheld value is a class that should have been subtracted (such as port services, taken out of "
    "logistics), the result is approximate and may be too high."
)


class Jobs:
    """v[code] = array over municipalities (NaN = withheld); br[code] = the national figure."""

    def __init__(self, b, national: dict):
        self.v = {code: b.s.find("cempre_div_", f"708|{cat}") for code, cat in CODES.items()}
        self.br = {code: national[cat] for code, cat in CODES.items()}
        self.total, self.br_total = b.cols["formal_total"], national["117897"]

    def national(self, code: str) -> float:
        """Brazil's jobs in a catalog code, without the classes that another district takes."""
        return self.br[code] - sum(self.br[x] for x in CUT.get(code, []))

    def city(self, code: str, idx) -> tuple[float, set[int], set[int]]:
        """(known jobs, municipalities whose jobs are missing, municipalities with a withheld cut-out class). In the last
        ones the class could not be subtracted, so its jobs are still in the rest of the division."""
        v = self.v[code][idx]
        missing, uncut = np.isnan(v), np.zeros(len(idx), bool)
        out = np.nan_to_num(v)
        for x in CUT.get(code, []):
            sub = self.v[x][idx]
            uncut |= np.isnan(sub) & ~missing
            out = np.maximum(out - np.nan_to_num(sub), 0)
        return float(out.sum()), {idx[i] for i in np.flatnonzero(missing)}, {idx[i] for i in np.flatnonzero(uncut)}


def flags(missing: set, uncut: set) -> dict:
    """See the module docstring: jobs missing = a lower bound; a class not subtracted = approximate, whatever else is missing."""
    return {"suppressed": len(missing | uncut), "lower_bound": bool(missing) and not uncut, "approx": bool(uncut)}


def near_sites(cities: list[dict], sites: list[dict], grid) -> set[str]:
    """Ids of cities with one of `sites` inside the footprint or one hex away."""
    cells = {s["cell"] for s in sites}
    out = set()
    for c in cities:
        area = set(c["footprint"]) | {c["cell"]}
        if cells & (area | {n for a in area for n in grid.neighbours(a)}):
            out.add(c["id"])
    return out


def evaluate(j: Jobs, idx, military: float, workers: float, mil_share: float, allowed: set[str]) -> tuple[list[dict], float]:
    """(districts that pass, strongest first; share of the city's jobs that IBGE withholds)."""
    total = j.total[idx].sum() - j.city("84.22", idx)[0]
    br_total = j.br_total - j.br["84.22"]
    out, known = [], 0.0
    for d in CATALOG:
        if d["id"] == "garrison":
            continue
        parts = {code: j.city(code, idx) for code in d["naics"]}
        emp = sum(p[0] for p in parts.values())
        known += emp
        if d["id"] == "homes" or d["id"] not in allowed or not total or not emp:
            continue
        missing, uncut = (set().union(*(p[k] for p in parts.values())) for k in (1, 2))
        lq, share = emp / total / (sum(j.national(c) for c in d["naics"]) / br_total), emp / total
        broad = lq >= (MIN_LQ_LOCAL if d["id"] in LOCAL else MIN_LQ) and emp >= MIN_JOBS and share >= MIN_SHARE
        special = d["id"] not in LOCAL and lq >= SPECIALTY_LQ and emp >= SPECIALTY_JOBS and share >= SPECIALTY_SHARE
        if not (broad or special):
            continue
        subs = []
        for code, (n, *hid) in parts.items():
            slq = n / total / (j.national(code) / br_total) if j.national(code) else 0
            if n >= SPECIALTY_JOBS and slq > 1:
                subs.append((n - n / slq, code, slq, n, flags(*hid)))
        sub = max(subs, default=None)
        out.append({
            "id": d["id"], "lq": round(lq, 2), "emp": round(emp), "share": round(share, 4), "basis": "workplace",
            "sub": sub[1] if sub else None, "sub_lq": round(sub[2], 2) if sub else None,
            "sub_emp": round(sub[3]) if sub else None, "sub_lower_bound": sub[4]["lower_bound"] if sub else None, "sub_approx": sub[4]["approx"] if sub else None,
            "via": "broad" if broad else "specialty", "strength": round(emp - emp / lq),
            **flags(missing, uncut),
        })
    out.sort(key=lambda r: (-r["strength"], -r["lq"], IDS.index(r["id"])))
    mlq = military / workers / mil_share if workers else 0
    if military >= GARRISON_MIN and mlq >= GARRISON_LQ:
        out = out[: MAX_PER_CITY - 1] + [{
            "id": "garrison", "lq": round(mlq, 2), "emp": round(military), "share": round(military / workers, 4), "basis": "residence",
            "sub": None, "sub_lq": None, "sub_emp": None, "sub_lower_bound": None, "sub_approx": None, "via": "broad", "strength": None,
            "suppressed": 0, "lower_bound": False, "approx": False,
        }]
    return out[:MAX_PER_CITY], max(0.0, 1 - known / total) if total else 0.0


def badge_for(best: dict | None, city: dict) -> dict | None:
    """The city's nickname, from its strongest district (or that district's speciality at three times the national share)."""
    if not best:
        return None
    if city.get("capital"):  # the seat of government says more about Brasília than its strongest private sector
        return {"id": "civic", "district": "civic", "basis": "fixed", "label": "Capital federal", "label_en": "Federal capital",
                "text": "Sede dos três poderes da República", "text_en": "Seat of the three branches of the federal government"}
    d, sub = BY_ID[best["id"]], best["sub"]
    use_sub = sub is not None and best["sub_lq"] >= SPECIALTY_LQ and sub in d["labels"]
    label = d["labels"][sub] if use_sub else d["badge"]
    if d["id"] == "civic" and city.get("state_capital"):
        label = ("Capital estadual", "State capital")
    what = TITLES[sub] if use_sub else d["name"]
    p = "sub_" if use_sub else ""
    lq = best[p + "lq"]
    ge, ge_en = ("ao menos ", "at least ") if best[p + "lower_bound"] else ("cerca de ", "about ") if best[p + "approx"] else ("", "")
    home, times = best["basis"] == "residence", "vez" if round(lq, 1) < 2 else "vezes"
    return {
        "id": d["id"], "district": d["id"], "basis": "censo" if home else "cempre", "label": label[0], "label_en": label[1],
        "text": f"{what[0]}: {ge}{lq:.1f}".replace(".", ",") + f" {times} a fatia nacional {'dos trabalhadores residentes' if home else 'dos empregos formais'}",
        "text_en": f"{what[1]}: {ge_en}{lq:.1f} times the national share of {'working residents' if home else 'formal jobs'}",
    }


def catalog() -> list[dict]:
    out = []
    for d in CATALOG:
        cav, badge = CAVEATS.get(d["id"], (None, None)), d["badge"] or (None, None)
        out.append({
            "id": d["id"], "name": d["name"][0], "name_en": d["name"][1], "icon": f"d-{d['id']}", "color": d["color"],
            "naics": d["naics"], "minus": sorted(x for c in d["naics"] for x in CUT.get(c, [])),
            "sub": {c: TITLES[c][0] for c in d["naics"]}, "sub_en": {c: TITLES[c][1] for c in d["naics"]},
            "badge": {"id": d["id"], "label": badge[0], "label_en": badge[1], "labels": {c: t[0] for c, t in d["labels"].items()},
                      "labels_en": {c: t[1] for c, t in d["labels"].items()}},
            "ranked": d["id"] != "homes", "basis": "residence" if d["id"] == "garrison" else "workplace",
            "min_lq": MIN_LQ_LOCAL if d["id"] in LOCAL else GARRISON_LQ if d["id"] == "garrison" else MIN_LQ,
            "description": d["description"][0], "description_en": d["description"][1], "caveat": cav[0], "caveat_en": cav[1],
        })
    return out


def build() -> None:
    b = base()
    j = Jobs(b, load_interim("sidra_br")["jobs"])
    cities = json.loads((WEB_DATA / "cities.json").read_text())
    path = WEB_DATA / "infrastructure.json"
    ports = airports = None
    if path.exists():
        infra = json.loads(path.read_text())
        ports, airports = (near_sites(cities, infra[k], b.grid) for k in ("ports", "airports"))
    else:
        print("    NOTE infrastructure.json missing: Harbor and Airfield are not checked against a port or airport (rebuild later)")
    mil, workers = b.cols["military"], b.cols["workers"]
    mil_share = mil.sum() / workers.sum()

    out, hidden_n = {}, 0
    for c in cities:
        idx = b.members[c["id"]]
        allowed = set(IDS)
        if ports is not None and c["id"] not in ports:
            allowed.discard("harbor")
        if airports is not None and c["id"] not in airports:
            allowed.discard("airfield")
        dists, hidden = evaluate(j, idx, mil[idx].sum(), workers[idx].sum(), mil_share, allowed)
        total = float(j.total[idx].sum())
        top = []
        for code in CODES:
            n, *hid = j.city(code, idx)
            if code == "84.22" or n < SPECIALTY_JOBS or not j.national(code):
                continue
            top.append({"naics": code, "emp": round(n), "lq": round(n / total / (j.national(code) / j.br_total), 2),
                        **flags(*hid)})
        top.sort(key=lambda r: (-r["lq"], r["naics"]))
        hidden_n += hidden > HIDDEN_WARN
        out[c["id"]] = {
            "emp": round(total), "avg_pay": round(b.cols["formal_wages"][idx].sum() / total / 13) if total else None,
            "counties": [len(idx), len(idx)], "hidden_share": round(hidden, 4), "lower_bound": bool(hidden > HIDDEN_WARN),
            "top": top[:TOP_INDUSTRIES], "districts": dists, "badge": badge_for(dists[0] if dists else None, c),
        }
    base_jobs = j.br_total - j.br["84.22"]
    write_web("districts.json", {
        "version": 1, "vintage": "CEMPRE 2024; Censo 2022", "vintage_en": "CEMPRE 2024; 2022 census", "year": 2024,
        "sources": ["sidra", "sidra_br"],
        "rule": {
            "min_lq": MIN_LQ, "min_lq_local": MIN_LQ_LOCAL, "local": sorted(LOCAL), "min_jobs": MIN_JOBS, "min_share": MIN_SHARE,
            "specialty_lq": SPECIALTY_LQ, "specialty_jobs": SPECIALTY_JOBS, "specialty_share": SPECIALTY_SHARE, "max_per_city": MAX_PER_CITY,
            "garrison_min": GARRISON_MIN, "garrison_lq": GARRISON_LQ, "harbor_needs_port": True, "harbor_checked": ports is not None,
            "text": RULE, "text_en": RULE_EN, "none": "Economia diversificada", "none_en": "Diversified economy",
            "pay_note": "Salário médio mensal: massa salarial de 2024 dividida pelos assalariados e por 13 pagamentos.",
            "pay_note_en": "Average monthly pay: 2024 wage bill divided by salaried workers and by 13 payments.",
        },
        "catalog": catalog(),
        "industries": {code: {"title": pt, "title_en": en, "us_emp": round(j.national(code))} for code, (pt, en) in TITLES.items()},
        "national": {"emp": round(j.br_total), "military": round(mil.sum()), "military_share": round(mil_share, 5),
                     "shares": {d["id"]: round(sum(j.national(c) for c in d["naics"]) / base_jobs, 5) for d in CATALOG if d["id"] != "garrison"}},
        "cities": out,
    })
    n = [len(r["districts"]) for r in out.values()]
    print("    districts per city: " + ", ".join(f"{k}: {n.count(k)}" for k in range(MAX_PER_CITY + 1))
          + f"; {hidden_n} cities with over {HIDDEN_WARN:.0%} of jobs withheld")


def check(web_dir: Path) -> list[tuple[str, str]]:
    p = Path(web_dir) / "districts.json"
    if not p.exists():
        return [("NOTE", "districts.json: missing (optional, skipped)")]
    doc, out = json.loads(p.read_text()), []
    bad = lambda m: out.append(("FAIL", f"districts.json: {m}"))  # noqa: E731
    if [d.get("id") for d in doc.get("catalog", [])] != IDS:
        bad("catalog ids differ from the contract")
    if sorted(c for d in doc.get("catalog", []) for c in d["naics"]) != sorted(TITLES):
        bad("a CNAE division is missing from the catalog or mapped twice")
    cp = Path(web_dir) / "cities.json"
    if cp.exists():
        ids = {c.get("id") for c in json.loads(cp.read_text())}
        if ids != set(doc["cities"]):
            bad(f"{len(ids ^ set(doc['cities']))} city ids differ from cities.json")
    counts = dict.fromkeys(IDS, 0)
    for cid, r in doc["cities"].items():
        if len(r["districts"]) > MAX_PER_CITY or any(d["id"] not in counts or d["id"] == "homes" for d in r["districts"]):
            bad(f"city {cid}: bad district list")
            continue
        for d in r["districts"]:
            counts[d["id"]] += 1
        if bool(r["badge"]) != bool(r["districts"]):
            bad(f"city {cid}: badge and districts disagree")
    if not out:
        none = sum(1 for r in doc["cities"].values() if not r["districts"])
        out.append(("PASS", f"districts.json: {len(doc['cities'])} cities, {none} with a diversified economy"))
        out.append(("NOTE", "districts.json: cities per district: " + ", ".join(f"{k} {v}" for k, v in counts.items())))
        if not doc["rule"]["harbor_checked"]:
            out.append(("WARN", "districts.json: built without infrastructure.json, so ports and airports were not checked"))
    return out
