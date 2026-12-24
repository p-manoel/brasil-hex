"""Municipal tables for the browser: munis.json (every column a lens or main panel uses) and munis_more.json (the rest).

One array per column, in world.counties order (5,570 municipalities sorted by IBGE code). null = unknown: hidden by IBGE
for confidentiality or not published. A real zero is 0. `basis` says where a number is counted: `residence` (people where
they live), `workplace` (jobs, beds and faculty where they are) or `territory`. Never subtract one basis from another.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from ..core.store import load_interim_payload, write_web
from .munibase import AGE_GROUPS, INTERIMS, base
from .yields import CANDIDATES, CROPS, GAP_FLAG, HERDS, IDEB_STAGES, INDUSTRIES, PARTIES, SECTORS, YIELDS, leaders

REQUIRES = list(INTERIMS)
PRODUCES = ["munis.json", "munis_more.json"]

PARTY_LIST = ", ".join(f"{i} {p}" for i, (p, _) in enumerate(PARTIES))
TIER_INDEX = {"1": 0, "2": 1, "3": 2, "4": 3, "5": 4}  # REGIC class -> category of the `tier` lens

# Installed in January 2025. The 2022 census and the 2023 GDP count it inside its parents; newer sources list it apart, and
# those rows are in no column (the municipal list is the 2022 one), so their values travel with the entry.
EXTRA = [{
    "geoid": "5101837", "name": "Boa Esperança do Norte", "state": "MT", "parents": ["5106240", "5107925"],
    "note": "Município instalado em 2025 com terras de Nova Ubiratã e Sorriso. O Censo 2022 e o PIB de 2023 ainda o contam nesses dois municípios. O Bolsa Família (2026), "
    "o Ideb, as lavouras e os rebanhos (2025) e a eleição de 2026 já são publicados em separado e não entram nos números deles.",
    "note_en": "Municipality installed in 2025 with land from Nova Ubiratã and Sorriso. The 2022 census and the 2023 GDP still count it in those two. Bolsa Família (2026), "
    "the Ideb, crops and herds (2025) and the 2026 election are already published separately and are not in their figures.",
}]


def extra(b) -> list[dict]:
    """EXTRA plus `values`: what the newer sources report for each entry, by column key."""
    out = []
    for e in EXTRA:
        t, code = b.s.tables, e["geoid"]
        crops, herds = t["pam_soy_etc"]["muni"][code], t["ppm"]["muni"][code]
        families = (b.others["bolsa"] or {"muni": {}})["muni"].get(code, {})
        schools = (b.others["ideb"] or {"muni": {}})["muni"].get(code, {})
        votes = (b.others["tse"] or {"muni": {}})["muni"].get(code, {})
        out.append({**e, "values": {
            "voters": votes.get("voters"), "turnout": votes.get("turnout"), **{f"pres_{x['number']}": votes.get(x["number"]) for x in CANDIDATES},
            **dict.fromkeys(("fed_lead", "fed_share", "gov_lead", "gov_share")), **leaders(b.others["tse_votes"]).get(code, {}),
            **{f"ideb_{k}": schools.get(k) for k in IDEB_STAGES},
            "bolsa_familias": families.get("families"),
            **{f"crop_{k}": crops[f"214|{c}"] for k, c in CROPS.items()}, "crop_value": t["pam_total"]["muni"][code]["215|-"] * 1000,
            **{f"herd_{k}": herds[f"105|{c}"] for k, c in HERDS.items()},
        }})
    return out


def _f(key, label, unit, year, basis, agg, source, description="", description_en="", fmt="int"):
    """label and unit are (pt, en) pairs; unit "brl" = reais."""
    unit = unit if isinstance(unit, tuple) else (unit, unit)
    return {"key": key, "label": label[0], "label_en": label[1], "format": fmt, "unit": unit[0], "unit_en": unit[1], "year": year,
            "basis": basis, "agg": agg, "source": source, "description": description, "description_en": description_en}


PEOPLE, HOMES, WORKERS = ("pessoas", "people"), ("domicílios", "homes"), ("trabalhadores", "workers")
VICTIMS, SPAN, LAST = ("vítimas", "victims"), "2023 a 2025", "2023–2025"
JOBS, TONNES, HEAD = ("empregos", "jobs"), ("toneladas", "tonnes"), ("cabeças", "head")


def _year(source: str) -> int:
    """The year of a register that is updated all the time, from its interim ("CNES, 11/2026" -> 2026)."""
    try:
        return int(load_interim_payload(source)["vintage"][-4:])
    except FileNotFoundError:
        return 0


def main_fields() -> list[dict]:
    r, t = "residence", "territory"
    race = [("white", "Branca", "White"), ("black", "Preta", "Black"), ("mixed", "Parda", "Mixed (parda)"), ("asian", "Amarela", "East Asian (amarela)"),
            ("indigenous", "Indígena", "Indigenous")]
    faith = [("catholic", "Católica apostólica romana", "Roman Catholic"), ("evangelical", "Evangélicas", "Evangelical / Protestant"), ("spiritist", "Espírita", "Spiritist"),
             ("afro", "Umbanda e candomblé", "Umbanda and Candomblé"), ("other", "Outras religiões e tradições indígenas", "Other religions and Indigenous traditions"),
             ("none", "Sem religião", "No religion")]
    return [
        _f("cell", ("Hexágono da sede", "Seat hex"), "", 2022, t, "none", "ibge_sedes", "Hexágono de terra onde fica a sede do município, ou o mais próximo.", "Land hex holding the municipal seat, or the nearest one."),
        _f("state", ("Estado", "State"), "", 2022, t, "none", "ibge_localidades", "Posição na lista de estados de world.json.", "Position in the state list of world.json."),
        _f("cbsa", ("Cidade", "City"), "", 2018, t, "none", "regic", "Código da cidade do mapa a que o município pertence, se houver.", "Id of the map city the municipality belongs to, if any.", "text"),
        _f("region", ("Região geográfica imediata", "Immediate region"), "", 2017, t, "none", "ibge_localidades", "Código do IBGE. Os nomes estão em `regions`.", "IBGE code. Names are in `regions`.", "text"),
        _f("tier", ("Hierarquia urbana", "Urban tier"), "", 2018, t, "none", "regic", "Classe na REGIC 2018: 0 metrópole, 1 capital regional, 2 centro sub-regional, 3 centro de zona, 4 centro local.",
           "REGIC 2018 class: 0 metropolis, 1 regional capital, 2 sub-regional centre, 3 zone centre, 4 local centre."),
        _f("population", ("População", "Population"), PEOPLE, 2022, r, "sum", "sidra", "Moradores no Censo 2022.", "Residents in the 2022 census."),
        _f("area_km2", ("Área", "Area"), "km²", 2022, t, "sum", "sidra", "Área oficial do município. A soma fica abaixo da área do Brasil e do Rio Grande do Sul, porque as grandes lagoas gaúchas não pertencem a nenhum município.", "Official area of the municipality. The sum falls short of the area of Brazil and of Rio Grande do Sul, whose big lagoons belong to no municipality.", "km2"),
        _f("pop2010", ("População em 2010", "Population in 2010"), PEOPLE, 2010, r, "sum", "sidra", "Moradores no Censo 2010, nos limites municipais de 2022.", "Residents in the 2010 census, on 2022 boundaries."),
        _f("median_age", ("Idade mediana", "Median age"), ("anos", "years"), 2022, r, "mean", "sidra", "Metade dos moradores é mais nova e metade é mais velha.", "Half of residents are younger and half are older.", "years"),
        _f("income_pc", ("Renda por pessoa", "Income per person"), "brl", 2022, r, "mean", "sidra", "Rendimento domiciliar mensal por pessoa, em média.", "Average monthly household income per person.", "brl"),
        _f("income_mass", ("Renda anual dos moradores", "Residents' yearly income"), "brl", 2022, r, "sum", "sidra", "Renda mensal por pessoa vezes população vezes 12, em milhares de reais arredondados.", "Monthly income per person times population times 12, rounded to the thousand.", "brl"),
        _f("gdp", ("PIB", "GDP"), "brl", 2023, t, "sum", "sidra", "Produto interno bruto em reais correntes.", "Gross domestic product in current reais.", "brl"),
        _f("gdp_pc", ("PIB por habitante", "GDP per resident"), "brl", 2023, t, "none", "sidra", "PIB de 2023 dividido pelos moradores de 2022. Não é a renda dos moradores.", "2023 GDP divided by 2022 residents. It is not residents' income.", "brl"),
        _f("gap", ("PIB em relação à renda", "GDP relative to income"), ("vezes", "times"), 2023, t, "none", "sidra", f"PIB dividido pela renda anual dos moradores; Brasil = 1. A partir de {GAP_FLAG:g}, boa parte da produção não vira renda local.",
           f"GDP divided by residents' yearly income; Brazil = 1. From {GAP_FLAG:g} up, much of the output does not become local income.", "float"),
        _f("gap_reason", ("Origem da diferença", "Source of the gap"), "", 2021, t, "none", "sidra", "O que mais pesa na produção, quando a razão é 2 ou mais: farm (agropecuária), industry (indústria, mineração ou petróleo) ou offices (comércio, serviços e sedes).",
           "What weighs most in output where the ratio is 2 or more: farm, industry (with mining and oil) or offices (trade, services and head offices).", "text"),
        _f("workers", ("Moradores ocupados", "Working residents"), WORKERS, 2022, r, "sum", "sidra", "Moradores de 14 anos ou mais que trabalham.", "Residents aged 14 and over who work."),
        _f("uninsured_workers", ("Sem previdência", "Not insured"), WORKERS, 2022, r, "sum", "sidra", "Moradores ocupados que não contribuem para a previdência social.", "Working residents who do not pay into social security."),
        _f("bolsa_familias", ("Famílias no Bolsa Família", "Families on Bolsa Família"), ("famílias", "families"), _year("bolsa"), r, "sum", "bolsa", "Famílias que receberam o Bolsa Família em novembro de 2026.", "Families that received Bolsa Família in November 2026."),
        _f("households", ("Domicílios", "Households"), HOMES, 2022, r, "sum", "sidra", "Domicílios particulares permanentes ocupados.", "Occupied permanent private homes."),
        _f("sewage", ("Com rede de esgoto", "With sewerage"), HOMES, 2022, r, "sum", "sidra", "Domicílios ligados à rede de esgoto ou de água da chuva, direto ou por fossa.", "Homes connected to the sewer or storm-water network, directly or through a septic tank."),
        _f("net_homes", ("Domicílios (base da internet)", "Homes (internet base)"), HOMES, 2022, r, "sum", "sidra", "Domicílios contados na pergunta sobre internet.", "Homes counted in the internet question."),
        _f("internet", ("Com internet", "With internet"), HOMES, 2022, r, "sum", "sidra", "Domicílios com acesso à internet.", "Homes with internet access."),
        _f("adults25", ("Adultos de 25 anos ou mais", "Adults aged 25 and over"), PEOPLE, 2022, r, "sum", "sidra"),
        _f("degree", ("Com ensino superior", "With a degree"), PEOPLE, 2022, r, "sum", "sidra", "Adultos de 25 anos ou mais com ensino superior completo.", "Adults aged 25 and over with a completed degree."),
        _f("pop15", ("Pessoas de 15 anos ou mais", "People aged 15 and over"), PEOPLE, 2022, r, "sum", "sidra"),
        _f("literate", ("Sabem ler e escrever", "Can read and write"), PEOPLE, 2022, r, "sum", "sidra", "Taxa de alfabetização publicada pelo IBGE vezes as pessoas de 15 anos ou mais.", "Literacy rate published by IBGE times people aged 15 and over."),
        _f("commuters", ("Trabalham fora de casa", "Work outside the home"), WORKERS, 2022, r, "sum", "sidra", "Moradores de 10 anos ou mais, ocupados, cujo trabalho principal fica fora do domicílio. Inclui todos os tempos de deslocamento (IBGE, tabela 10331).", "Working residents aged 10 and over whose main job is outside their home. Covers every travel time (IBGE, table 10331)."),
        _f("commute_long", ("Mais de 1 hora até o trabalho", "Over 1 hour to work"), WORKERS, 2022, r, "sum", "sidra", "Dos que trabalham fora de casa, os que costumam levar mais de uma hora até o trabalho principal.", "Of those who work outside the home, the ones who usually take over an hour to reach their main job."),
        _f("beds", ("Leitos hospitalares", "Hospital beds"), ("leitos", "beds"), _year("cnes"), "workplace", "sum", "cnes", "Leitos de internação registrados no CNES.", "Inpatient beds registered in CNES."),
        _f("fires", ("Focos de fogo", "Fire detections"), ("focos", "detections"), 2025, t, "sum", "inpe_fires", "Focos vistos pelo satélite de referência do INPE em 2025.", "Fires seen by INPE's reference satellite in 2025."),
        _f("violent_deaths", ("Mortes violentas", "Violent deaths"), VICTIMS, LAST, t, "sum", "sinesp", f"Vítimas de homicídio, feminicídio, latrocínio e lesão corporal seguida de morte registradas pelas polícias, soma de {SPAN}. Não inclui mortes causadas por policiais, publicadas só por estado.",
           "Victims of homicide, femicide, and robbery or assault ending in death recorded by the police, 2023 to 2025 added up. Killings by the police, published by state only, are not included."),
        _f("attempted_killings", ("Tentativas de homicídio", "Attempted homicides"), VICTIMS, LAST, t, "sum", "sinesp", f"Vítimas de tentativa de homicídio ou de feminicídio registradas pelas polícias, soma de {SPAN}. Cada estado registra de um jeito: compare com cautela.",
           "Victims of attempted homicide or femicide recorded by the police, 2023 to 2025 added up. Each state records them differently: compare with care."),
        _f("undetermined_deaths", ("Mortes de intenção indeterminada", "Deaths of undetermined intent"), ("mortes", "deaths"), LAST, r, "sum", "sim", f"Mortes por causa externa em que não se apurou se foi acidente, suicídio ou agressão, pelo município em que a pessoa morava, soma de {SPAN}.",
           "Deaths from external causes where it was not established whether they were an accident, suicide or assault, by the municipality where the person lived, 2023 to 2025 added up."),
        *(_f(f"ideb_{k}", (f"Ideb, {pt}", f"Ideb, {en}"), ("nota de 0 a 10", "score from 0 to 10"), 2025, t, "mean", "ideb", "Nota das escolas públicas do município. Vazio quando o INEP não publicou.", "Score of the municipality's public schools. Empty where INEP published none.", "float")
          for k, pt, en in zip(IDEB_STAGES, ("anos iniciais (1º ao 5º)", "anos finais (6º ao 9º)", "ensino médio"), ("years 1 to 5", "years 6 to 9", "secondary school"))),
        _f("voters", ("Eleitores aptos", "Registered voters"), ("eleitores", "voters"), 2026, t, "sum", "tse", "Pessoas aptas a votar no 2º turno de 2026, no município onde votam.", "People entitled to vote in the 2026 runoff, in the municipality where they vote."),
        _f("turnout", ("Comparecimento", "Turnout"), ("votantes", "people who voted"), 2026, t, "sum", "tse", "Pessoas que votaram no 2º turno para presidente em 2026. Inclui votos brancos e nulos.", "People who voted in the 2026 presidential runoff, blank and spoiled ballots included."),
        *(_f(f"pres_{x['number']}", (f"Votos em {x['name']} ({x['party']})", f"Votes for {x['name']} ({x['party']})"), ("votos", "votes"), 2026, t, "sum", "tse", "Votos válidos no 2º turno para presidente em 2026.", "Valid votes in the 2026 presidential runoff.") for x in CANDIDATES),
        *(_f(f"{k}_{c}", (f"{pt}: {cp}", f"{en}: {ce}"), "%" if c == "share" else "", 2026, t, "none", "tse_votes", dp, de) for k, pt, en in (("fed", "Deputado federal", "Federal deputy"), ("gov", "Governador", "Governor"))
          for c, cp, ce, dp, de in (("lead", "partido mais votado", "leading party", f"Posição na lista de categorias das lentes de partidos: {PARTY_LIST}.", f"Position in the categories of the party lenses: {PARTY_LIST}."),
                                    ("share", "parcela do mais votado", "leader's share", "Votos válidos do partido (deputado) ou do candidato (governador, no turno decisivo) mais votado no município.", "Valid votes of the municipality's leading party (deputy) or candidate (governor, in the deciding round)."))),
        *(_f(f"race_{k}", (pt, en), PEOPLE, 2022, r, "sum", "sidra", "Cor ou raça declarada ao Censo 2022.", "Colour or race declared to the 2022 census.") for k, pt, en in race),
        *(_f(f"rel_{k}", (pt, en), PEOPLE, 2022, r, "sum", "sidra", "Religião declarada ao Censo 2022, pessoas de 10 anos ou mais.", "Religion declared to the 2022 census, people aged 10 and over.") for k, pt, en in faith),
        _f("rel_total", ("Pessoas de 10 anos ou mais", "People aged 10 and over"), PEOPLE, 2022, r, "sum", "sidra", "Base da pergunta sobre religião. Inclui quem não declarou.", "Base of the religion question. It includes people who did not answer."),
        *(_f(y["column"], (y["label"], y["label_en"]), (y["unit"], y.get("unit_en", y["unit"])), y["year"], y["basis"], "sum", y["source"], y["description"], y["description_en"], y["format"]) for y in YIELDS),
    ]


def more_fields() -> list[dict]:
    r, w, t = "residence", "workplace", "territory"
    hidden = ("Empregos formais assalariados no local de trabalho. Vazio quando o IBGE oculta o valor por sigilo.", "Salaried formal jobs at the workplace. Empty where IBGE withholds the value.")
    ages = [(f"age_{5 * i}", f"{5 * i} a {5 * i + 4} anos", f"Aged {5 * i} to {5 * i + 4}") for i in range(len(AGE_GROUPS))] + [("age_85", "85 anos ou mais", "Aged 85 and over")]
    crops = [("soy", "Soja", "Soybeans"), ("maize", "Milho", "Maize"), ("sugarcane", "Cana-de-açúcar", "Sugar cane"), ("coffee", "Café", "Coffee"), ("rice", "Arroz", "Rice"),
             ("wheat", "Trigo", "Wheat"), ("beans", "Feijão", "Beans")]
    herds = [("cattle", "Bovinos", "Cattle"), ("pigs", "Suínos", "Pigs"), ("poultry", "Galináceos", "Poultry")]
    return [
        *(_f(f"j_{k}", (v[0], v[1]), WORKERS, 2022, r, "sum", "sidra", "Moradores ocupados nesta atividade, onde quer que trabalhem (Censo 2022).", "Residents working in this activity, wherever the job is (2022 census).") for k, v in INDUSTRIES.items()),
        *(_f(f"f_{k}", (v[0], v[1]), JOBS, 2024, w, "sum", "sidra", *hidden) for k, v in INDUSTRIES.items() if v[3]),
        _f("formal_total", ("Empregos formais", "Formal jobs"), JOBS, 2024, w, "sum", "sidra", *hidden),
        _f("formal_wages", ("Massa salarial formal", "Formal wage bill"), "brl", 2024, w, "sum", "sidra", "Salários pagos em 2024 pelas unidades do município.", "Wages paid in 2024 by units in the municipality.", "brl"),
        _f("va_total", ("Valor adicionado, total", "Value added, total"), "brl", 2021, t, "sum", "sidra", "2021 é o último ano publicado por setor.", "2021 is the last year published by sector.", "brl"),
        *(_f(f"va_{k}", (v[1], v[2]), "brl", 2021, t, "sum", "sidra", "Valor adicionado do setor em 2021, o último ano publicado.", "The sector's value added in 2021, the last year published.", "brl") for k, v in SECTORS.items()),
        _f("income_median", ("Renda mediana por pessoa", "Median income per person"), "brl", 2022, r, "mean", "sidra", "Metade dos moradores vive com menos do que isso por mês.", "Half of residents live on less than this per month.", "brl"),
        _f("labour_force", ("Força de trabalho", "Labour force"), PEOPLE, 2022, r, "sum", "sidra", "Moradores de 14 anos ou mais que trabalham ou procuram trabalho.", "Residents aged 14 and over who work or look for work."),
        _f("unemployed", ("Desocupados", "Unemployed"), PEOPLE, 2022, r, "sum", "sidra", "Moradores que procuram trabalho e não encontraram.", "Residents who look for work and have not found it."),
        _f("military", ("Militares residentes", "Resident military"), PEOPLE, 2022, r, "sum", "sidra", "Militares das Forças Armadas, policiais militares e bombeiros militares, onde moram.", "Members of the armed forces, military police and military fire service, where they live."),
        _f("homes", ("Domicílios (base da ocupação)", "Homes (tenure base)"), HOMES, 2022, r, "sum", "sidra"),
        _f("rented", ("Alugados", "Rented"), HOMES, 2022, r, "sum", "sidra"),
        _f("owned", ("Próprios", "Owned"), HOMES, 2022, r, "sum", "sidra"),
        _f("water_network", ("Com rede de água", "With piped network water"), HOMES, 2022, r, "sum", "sidra", "Domicílios que usam principalmente a rede geral de água.", "Homes that mainly use the water network."),
        _f("edu_none", ("Sem instrução ou fundamental incompleto", "No schooling or primary incomplete"), PEOPLE, 2022, r, "sum", "sidra", "Adultos de 25 anos ou mais.", "Adults aged 25 and over."),
        _f("edu_basic", ("Fundamental completo", "Primary complete"), PEOPLE, 2022, r, "sum", "sidra", "Adultos de 25 anos ou mais, inclusive com médio incompleto.", "Adults aged 25 and over, including incomplete secondary."),
        _f("edu_middle", ("Médio completo", "Secondary complete"), PEOPLE, 2022, r, "sum", "sidra", "Adultos de 25 anos ou mais, inclusive com superior incompleto.", "Adults aged 25 and over, including incomplete degrees."),
        *(_f(k, (pt, en), PEOPLE, 2022, r, "sum", "sidra") for k, pt, en in ages),
        _f("programs", ("Programas de pós-graduação", "Graduate programmes"), ("programas", "programmes"), 2024, w, "sum", "capes"),
        _f("enrol_inperson", ("Matrículas presenciais no ensino superior", "In-person higher-education enrolment"), ("matrículas", "enrolments"), _year("inep"), w, "sum", "inep"),
        _f("institutions", ("Instituições de ensino superior", "Higher-education institutions"), ("instituições", "institutions"), _year("inep"), w, "none", "inep",
           "Instituições com matrículas presenciais no município. Uma instituição pode aparecer em vários.", "Institutions with in-person enrolment in the municipality. One institution can appear in several."),
        *(_f(f"crop_{k}", (pt, en), TONNES, 2025, t, "sum", "sidra", "Quantidade colhida (IBGE, PAM).", "Quantity harvested (IBGE, PAM).") for k, pt, en in crops),
        _f("crop_value", ("Valor das lavouras", "Value of crops"), "brl", 2025, t, "sum", "sidra", "Valor da produção agrícola (IBGE, PAM).", "Value of crop output (IBGE, PAM).", "brl"),
        *(_f(f"herd_{k}", (pt, en), HEAD, 2025, t, "sum", "sidra", "Rebanho (IBGE, PPM).", "Herd size (IBGE, PPM).") for k, pt, en in herds),
    ]


DIGITS = {"income_mass": -3, "area_km2": 1, "median_age": 1, **{f"ideb_{k}": 1 for k in IDEB_STAGES}, "income_pc": 2, "income_median": 2, "gap": 2}


def values(b, key: str) -> list:
    """A column as JSON values: whole numbers unless DIGITS says otherwise (-3 = to the thousand), None where unknown."""
    if key == "cell":
        return b.cell
    if key == "state":
        return b.state.tolist()
    if key == "cbsa":
        return b.cbsa
    if key == "region":
        return b.region
    if key == "tier":
        return [TIER_INDEX[t[0]] for t in b.regic_tier]
    if key == "gap_reason":
        return [b.gap_reason([i]) if g >= GAP_FLAG else None for i, g in enumerate(b.cols["gap"])]
    v, d = b.cols[key], DIGITS.get(key, 0)
    return [None if np.isnan(x) else round(x, d) if d > 0 else int(round(x, d)) for x in v.tolist()]


def table(b, fields: list[dict]) -> dict:
    return {"version": 1, "vintage": "Censo 2022 e fontes citadas em cada coluna", "vintage_en": "2022 census and the sources named in each column",
            "fields": fields, "cols": {f["key"]: values(b, f["key"]) for f in fields}}


def build() -> None:
    b = base()
    main = table(b, main_fields())
    write_web("munis.json", {**main, "regions": b.region_names, "extra": extra(b)})
    more = table(b, more_fields())
    write_web("munis_more.json", more)
    flagged = sum(g >= GAP_FLAG for g in b.cols["gap"])
    holes = {k: n for k, v in {**main["cols"], **more["cols"]}.items() if (n := sum(x is None for x in v)) and k not in ("cbsa", "gap_reason")}
    print(f"    {len(b.codes):,} municipalities, {len(main['cols'])} + {len(more['cols'])} columns; {flagged} with GDP at {GAP_FLAG:g}x income or more")
    print(f"    {len(b.moved)} seats moved to the nearest land hex of their state; unknown values: " + (", ".join(f"{k} {n}" for k, n in holes.items()) or "none"))


def check(web_dir: Path) -> list[tuple[str, str]]:
    out = []
    n = len(json.loads((Path(web_dir) / "world.json").read_text())["counties"])
    for name in PRODUCES:
        p = Path(web_dir) / name
        if not p.exists():
            out.append(("FAIL", f"{name}: missing"))
            continue
        doc = json.loads(p.read_text())
        if [f["key"] for f in doc["fields"]] != list(doc["cols"]):
            out.append(("FAIL", f"{name}: fields and cols differ"))
        if short := [k for k, v in doc["cols"].items() if len(v) != n]:
            out.append(("FAIL", f"{name}: columns without {n} rows: {short}"))
        if empty := [k for k, v in doc["cols"].items() if all(x is None for x in v)]:
            out.append(("WARN", f"{name}: columns without data: {empty}"))
        if not any(m.startswith(name) and lv == "FAIL" for lv, m in out):
            out.append(("PASS", f"{name}: {len(doc['cols'])} columns x {n:,} municipalities"))
    return out
