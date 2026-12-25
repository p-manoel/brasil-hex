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
from .yields import CANDIDATES, CLIMATE, FUTURE, CROPS, DENGUE_YEARS, GAP_FLAG, HERDS, IDEB_STAGES, INDUSTRIES, OWN_TAXES, PARTIES, SECTORS, YIELDS, leaders

REQUIRES = list(INTERIMS)
PRODUCES = ["munis.json", "munis_more.json"]

PARTY_LIST = ", ".join(f"{i} {p}" for i, (p, _) in enumerate(PARTIES))
TIER_INDEX = {"1": 0, "2": 1, "3": 2, "4": 3, "5": 4}  # REGIC class -> category of the `tier` lens

# Installed in January 2025. The 2022 census and the 2023 GDP count it inside its parents; newer sources list it apart, and
# those rows are in no column (the municipal list is the 2022 one), so their values travel with the entry.
EXTRA = [{
    "geoid": "5101837", "name": "Boa Esperança do Norte", "state": "MT", "parents": ["5106240", "5107925"],
    "note": "Município instalado em 2025 com terras de Nova Ubiratã e Sorriso. O Censo 2022 e o PIB de 2023 ainda o contam nesses dois municípios. O Bolsa Família (2026), "
    "o Ideb, a alfabetização, o FPM, o dinheiro federal da prefeitura, os impostos, a folha e os servidores da prefeitura, as emendas, as lavouras e os rebanhos (2025), água, esgoto e lixo, as escolas, as regras da prefeitura, o saldo de empregos, a dengue (2025), os médicos e a eleição de 2026 já são publicados em separado e não entram nos números deles. Os nascimentos e as mortes infantis são só os de 2025.",
    "note_en": "Municipality installed in 2025 with land from Nova Ubiratã and Sorriso. The 2022 census and the 2023 GDP still count it in those two. Bolsa Família (2026), "
    "the Ideb, children who can read, FPM, federal money to the town hall, taxes, the town hall's payroll and staff, budget amendments, crops and herds (2025), water, sewage and rubbish, schools, the town hall's rules, the balance of jobs, dengue (2025), doctors and the 2026 election are already published separately and are not in their figures. Births and infant deaths are those of 2025 only.",
}]


def extra(b) -> list[dict]:
    """EXTRA plus `values`: what the newer sources report for each entry, by column key."""
    out = []
    for e in EXTRA:
        t, code = b.s.tables, e["geoid"]
        crops, herds = t["pam_soy_etc"]["muni"][code], t["ppm"]["muni"][code]
        families = (b.others["bolsa"] or {"muni": {}})["muni"].get(code, {})
        schools = (b.others["ideb"] or {"muni": {}})["muni"].get(code, {})
        got = lambda name: (b.others[name] or {"muni": {}})["muni"].get(code, {})  # noqa: E731
        votes = (b.others["tse"] or {"muni": {}})["muni"].get(code, {})
        out.append({**e, "values": {
            "voters": votes.get("voters"), "turnout": votes.get("turnout"), **{f"pres_{x['number']}": votes.get(x["number"]) for x in CANDIDATES},
            **dict.fromkeys(("fed_lead", "fed_share", "gov_lead", "gov_share")), **leaders(b.others["tse_votes"]).get(code, {}),
            **{f"ideb_{k}": schools.get(k) for k in IDEB_STAGES},
            "bolsa_familias": families.get("families"), "bolsa_people": families.get("people"), "bpc": got("bpc").get("people"),
            **{f"pdm_{k}": got("pe_de_meia").get(k) for k in ("students", "paid")}, "mcmv_subsidised": got("mcmv").get("subsidised"), "mcmv_pending": got("mcmv").get("pending"),
            "mcmv": got("mcmv")["subsidised"] + got("mcmv")["financed"] if got("mcmv") else None, **dict.fromkeys(("quilombola", "formal_total", "age_15")),
            "rural_credit": got("sicor").get("total"), "pronaf": got("sicor").get("pronaf"), "crashes": got("prf").get("crashes"), **{f"crash_{k}": got("prf").get(k) for k in ("deaths", "serious")},
            "dropout": got("inep_flow").get("secondary"), "dropout_primary": got("inep_flow").get("primary"), **{f"outage_{k}": got("aneel_outages").get(k) for k in ("hours", "times", "hours_all")},
            "women_violence": (b.others["women_violence"] or {"new": {}})["new"].get(code), **dict.fromkeys(("women", "femicides", "foreigners")),
            "transport_deaths": got("sim").get("transport"), "births": got("infant").get("births"), "infant_deaths": got("infant").get("deaths"),
            "doctors": got("doctors").get("doctors"), **{f"dengue_{y}": got("dengue").get(str(y)) if y >= 2025 else None for y in DENGUE_YEARS},  # not installed before
            "fpm": got("transfers").get("fpm"), "fundeb": got("transfers").get("fundeb"), "child_literacy": got("child_literacy").get("2025"),
            **{k: got("siconfi").get(k) if got("siconfi") else None for k in OWN_TAXES}, "federal_tax": got("receita").get("total"), "icms_pc": None, **dict.fromkeys(("royalties", "garimpo_ha", "mined_ha")),
            **dict.fromkeys(("exports", "inss_paid", "federal_money", "fiscal_return", "poor", "very_poor", "income_base", "border", "border_line", "twin", "units", "defence")),
            "federal_town": (got("federal_transfers") + got("transfers")["fpm"]) if got("federal_transfers") and got("transfers") else None, "bolsa_paid": got("bolsa_paid") or None, **{f"future_{k}": got("worldclim_future").get(k) for k in FUTURE},
            "prison_crowding": None, "gov_votes": None, "approval": None, "judge_pay": None,  # its state's are in the state panel
            **dict.fromkeys(("credit_grade", "town_debt", "town_revenue", "spend_share", "cash_share")), "jobs_net": got("caged").get("net"), "amendments": got("amendments") or None,
            **{k: got("sinisa").get(k) for k in ("water_in", "water_lost", "water_used", "sewage_treated")},
            **{k: got("school_census").get(k) for k in ("enrol_public", "full_time_public", "public_schools")}, "schools_offline": got("school_census").get("no_internet"), **dict.fromkeys(("favela", "labour_force", "unemployed", "floods")), "net_4g": None, "net_5g": None,
            "town_payroll": round(sum(got("siconfi_payroll")[k] * s for k, s in (("payroll", 1), ("retired", -1), ("survivors", -1)))) if got("siconfi_payroll") else None, "town_staff": (got("munic") or {}).get("total"),
            **{k: got("worldclim").get(k) for k in CLIMATE},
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
WATER, PUPILS = ("mil m³ por ano", "thousand m³ a year"), ("matrículas", "enrolments")
JOBS, TONNES, HEAD = ("empregos", "jobs"), ("toneladas", "tonnes"), ("cabeças", "head")


def _year(source: str) -> int:
    """The year of a register that is updated all the time, from its interim ("CNES, 11/2026" -> 2026)."""
    try:
        return int(load_interim_payload(source)["vintage"][-4:])
    except FileNotFoundError:
        return 0


HIDDEN = ("Empregos formais assalariados no local de trabalho. Vazio quando o IBGE oculta o valor por sigilo.", "Salaried formal jobs at the workplace. Empty where IBGE withholds the value.")


def main_fields() -> list[dict]:
    r, t = "residence", "territory"
    race = [("white", "Branca", "White"), ("black", "Preta", "Black"), ("mixed", "Parda", "Mixed (parda)"), ("asian", "Amarela", "East Asian (amarela)"),
            ("indigenous", "Indígena", "Indigenous")]
    faith = [("catholic", "Católica apostólica romana", "Roman Catholic"), ("evangelical", "Evangélicas", "Evangelical / Protestant"), ("spiritist", "Espírita", "Spiritist"),
             ("afro", "Umbanda e candomblé", "Umbanda and Candomblé"), ("other", "Outras religiões e tradições indígenas", "Other religions and Indigenous traditions"),
             ("none", "Sem religião", "No religion")]
    net = ("Valor de 2025 nas contas que a prefeitura entregou ao Tesouro, já sem restituições e descontos. Vazio quando não entregou ou quando as contas têm erro.",
           "2025 amount in the accounts the town hall sent to the National Treasury, net of refunds and discounts. Empty where it sent none or they are wrong.")
    signal = ("Moradores de 2022 que vivem onde pelo menos uma operadora oferece o sinal, em setembro de 2026, segundo o modelo da Anatel. Não é medição do sinal nem da velocidade.",
              "Residents of 2022 who live where at least one operator offers the signal, in September 2026, according to Anatel's model. It is not a measurement of signal or speed.")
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
        _f("formal_total", ("Empregos formais", "Formal jobs"), JOBS, 2024, "workplace", "sum", "sidra", *HIDDEN),
        _f("bolsa_people", ("Moradores no Bolsa Família", "Residents on Bolsa Família"), PEOPLE, _year("bolsa"), r, "sum", "bolsa", "Pessoas das famílias que receberam o Bolsa Família em novembro de 2026.", "People in the families that received Bolsa Família in November 2026."),
        _f("bpc", ("Pessoas que recebem o BPC", "People on BPC"), PEOPLE, 2026, r, "sum", "bpc", "Idosos e pessoas com deficiência de baixa renda que receberam o Benefício de Prestação Continuada em setembro de 2026.", "Low-income elderly and disabled people who received the Continuous Cash Benefit in September 2026."),
        _f("pdm_students", ("Estudantes no Pé-de-Meia", "Pé-de-Meia pupils"), ("estudantes", "pupils"), 2026, t, "sum", "pe_de_meia", "Estudantes do ensino médio público pagos pela frequência de abril de 2026, na folha de junho.", "Pupils of public secondary schools paid for attending classes in April 2026, in June's payments."),
        _f("pdm_paid", ("Pé-de-Meia pago no ano", "Pé-de-Meia paid in the year"), "brl", 2025, t, "sum", "pe_de_meia", "Todos os pagamentos de 2025, menos as devoluções.", "Every payment of 2025, less returns.", "brl"),
        _f("mcmv", ("Moradias do Minha Casa, Minha Vida", "Minha Casa, Minha Vida homes"), HOMES, "2009–2026", t, "sum", "mcmv", "Moradias contratadas de 2009 a novembro de 2026, subsidiadas ou financiadas pelo FGTS, sem as canceladas do primeiro grupo.", "Homes contracted from 2009 to November 2026, subsidised or financed by the FGTS fund, without the cancelled ones of the first group."),
        _f("mcmv_subsidised", ("Moradias subsidiadas do programa", "The programme's subsidised homes"), HOMES, "2009–2026", t, "sum", "mcmv", "Moradias pagas quase inteiras pelo orçamento federal.", "Homes paid for almost in full by the federal budget."),
        _f("mcmv_pending", ("Moradias subsidiadas ainda não entregues", "Subsidised homes not delivered yet"), HOMES, "2009–2026", t, "sum", "mcmv", "Moradias subsidiadas contratadas, nem entregues nem canceladas.", "Subsidised homes contracted, neither delivered nor cancelled."),
        _f("quilombola", ("População quilombola", "Quilombola population"), PEOPLE, 2022, r, "sum", "quilombola", "Moradores que se declararam quilombolas no Censo 2022.", "Residents who declared themselves Quilombola in the 2022 census."),
        _f("age_15", ("15 a 19 anos", "Aged 15 to 19"), PEOPLE, 2022, r, "sum", "sidra", "Moradores no Censo 2022.", "Residents in the 2022 census."),
        _f("women", ("Mulheres", "Women"), PEOPLE, 2022, r, "sum", "women_violence", "Moradoras no Censo 2022.", "Female residents in the 2022 census."),
        _f("women_violence", ("Violência contra a mulher notificada", "Violence against women notified"), ("notificações", "notifications"), 2025, r, "sum", "women_violence", "Notificações dos serviços de saúde em 2025, sem as autoprovocadas, pelo município em que a mulher morava. Dado sujeito a revisão.", "Notifications by health services in 2025, without self-harm, by the municipality where the woman lived. Subject to revision."),
        _f("femicides", ("Feminicídios", "Femicides"), VICTIMS, LAST, t, "sum", "sinesp", f"Vítimas de feminicídio registradas pelas polícias, soma de {SPAN}. Já fazem parte das mortes violentas.", "Victims of femicide recorded by the police, sum of 2023 to 2025. They are already part of violent deaths."),
        _f("foreigners", ("Estrangeiros e naturalizados", "Foreigners and naturalised Brazilians"), PEOPLE, 2022, r, "sum", "foreigners", "Moradores estrangeiros ou brasileiros naturalizados no Censo 2022, estimados por amostra.", "Residents who are foreign or naturalised Brazilians in the 2022 census, estimated from a sample."),
        _f("rural_credit", ("Crédito rural", "Rural credit"), "brl", 2025, t, "sum", "sicor", "Valor dos contratos de crédito rural assinados em 2025, onde fica o empreendimento.", "Value of the rural credit contracts signed in 2025, where the project is.", "brl"),
        _f("pronaf", ("Crédito do Pronaf", "Pronaf credit"), "brl", 2025, t, "sum", "sicor", "Parte do crédito rural contratada pelo programa da agricultura familiar.", "Part of the rural credit contracted under the family-farming programme.", "brl"),
        _f("dropout", ("Abandono no ensino médio", "Dropout in secondary school"), "%", 2025, t, "mean", "inep_flow", "Alunos que deixaram de frequentar a escola antes do fim do ano, em todas as escolas.", "Pupils who stopped attending before the end of the year, in all schools.", "float"),
        _f("dropout_primary", ("Abandono no ensino fundamental", "Dropout in primary school"), "%", 2025, t, "mean", "inep_flow", "Alunos que deixaram de frequentar a escola antes do fim do ano, em todas as escolas.", "Pupils who stopped attending before the end of the year, in all schools.", "float"),
        _f("outage_hours", ("Horas sem energia", "Hours without power"), ("horas por cliente", "hours per customer"), 2025, t, "mean", "aneel_outages", "Indicador oficial (DEC), sem temporais e outras emergências. Média das redes que atendem o município.", "Official indicator (DEC), without storms and other emergencies. Mean of the networks that serve the municipality.", "float"),
        _f("outage_times", ("Vezes sem energia", "Power cuts"), ("vezes por cliente", "times per customer"), 2025, t, "mean", "aneel_outages", "Indicador oficial (FEC), sem temporais e outras emergências.", "Official indicator (FEC), without storms and other emergencies.", "float"),
        _f("outage_hours_all", ("Horas sem energia, com emergências", "Hours without power, emergencies included"), ("horas por cliente", "hours per customer"), 2025, t, "mean", "aneel_outages", "Soma ao indicador oficial as quedas em temporais, dias críticos e racionamento.", "Adds to the official indicator the cuts in storms, critical days and rationing.", "float"),
        _f("crashes", ("Acidentes em rodovias federais", "Crashes on federal highways"), ("acidentes", "crashes"), 2025, t, "sum", "prf", "Acidentes registrados pela PRF, onde aconteceram. Não inclui rodovias estaduais nem ruas.", "Crashes recorded by the PRF, where they happened. State roads and streets are not included."),
        _f("crash_deaths", ("Mortos em rodovias federais", "Deaths on federal highways"), VICTIMS, 2025, t, "sum", "prf", "Mortos nos acidentes registrados pela PRF.", "Deaths in the crashes recorded by the PRF."),
        _f("crash_serious", ("Feridos graves em rodovias federais", "Serious injuries on federal highways"), VICTIMS, 2025, t, "sum", "prf", "Feridos graves nos acidentes registrados pela PRF.", "Serious injuries in the crashes recorded by the PRF."),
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
        _f("transport_deaths", ("Mortes no trânsito", "Traffic deaths"), ("mortes", "deaths"), LAST, r, "sum", "sim", f"Mortes em acidentes de transporte, pelo município em que a pessoa morava, e não onde foi o acidente, soma de {SPAN}. Quase todas são no trânsito; inclui as poucas de barco e avião.",
           "Deaths in transport accidents, by the municipality where the person lived, not where the accident was, 2023 to 2025 added up. Nearly all are road deaths; the few by boat and plane are included."),
        _f("births", ("Nascidos vivos", "Live births"), ("nascimentos", "births"), LAST, r, "sum", "infant", f"Nascidos vivos pelo município em que a mãe morava, soma de {SPAN}.", "Live births by the municipality where the mother lived, 2023 to 2025 added up."),
        _f("infant_deaths", ("Mortes antes de 1 ano", "Deaths under one year"), ("mortes", "deaths"), LAST, r, "sum", "infant", f"Mortes de crianças com menos de 1 ano, pelo município em que moravam, soma de {SPAN}.", "Deaths of children under one, by the municipality where they lived, 2023 to 2025 added up."),
        _f("doctors", ("Médicos", "Doctors"), ("médicos", "doctors"), 2026, "workplace", "sum", "doctors", "Médicos registrados no CNES em novembro de 2026. Cada um conta em um só município, mesmo que trabalhe em vários. Vazio quando nenhum foi contado ali: não quer dizer que falte médico.", "Doctors registered in CNES in November 2026. Each counts in one municipality only, even when working in several. Empty where none was counted: it does not mean there is no doctor."),
        *(_f(f"dengue_{y}", (f"Casos prováveis de dengue em {y}", f"Probable dengue cases in {y}"), ("casos", "cases"), y, r, "sum", "dengue", "Casos prováveis notificados, pelo município em que a pessoa morava.", "Probable cases reported, by the municipality where the person lived.") for y in DENGUE_YEARS),
        _f("fpm", ("FPM recebido", "FPM received"), "brl", 2025, t, "sum", "transfers", "Fundo de Participação dos Municípios repassado pela União em 2025, já sem os 20% que vão para o Fundeb.", "Municipal Participation Fund paid by the federal government in 2025, net of the 20% that goes to Fundeb.", "brl"),
        _f("fundeb", ("Fundeb recebido", "Fundeb received"), "brl", 2025, t, "sum", "transfers", "Tudo o que a prefeitura recebeu do fundo da educação básica em 2025: impostos estaduais, federais e municipais redistribuídos por aluno, mais o complemento da União.", "Everything the town hall received from the basic education fund in 2025: state, federal and municipal taxes shared out per pupil, plus the federal top-up.", "brl"),
        *(_f(k, (f"{pt} arrecadado", f"{en} collected"), "brl", 2025, t, "sum", "siconfi", f"{dp} {net[0]}", f"{de} {net[1]}", "brl") for k, pt, en, dp, de in (
            ("iptu", "IPTU", "IPTU (property tax)", "Imposto sobre imóveis urbanos.", "Tax on urban property."),
            ("iss", "ISS", "ISS (services tax)", "Imposto sobre serviços.", "Tax on services."),
            ("itbi", "ITBI", "ITBI (property sales tax)", "Imposto sobre a compra e venda de imóveis.", "Tax on the sale of property."))),
        _f("federal_tax", ("Tributos federais pagos aqui", "Federal taxes paid here"), "brl", 2025, t, "sum", "receita", "Impostos e contribuições federais, inclusive a previdência, no lugar onde foram pagos: em geral a sede da empresa, e não onde ela produz ou vende.",
           "Federal taxes and contributions, social security included, where they were paid: usually the company's head office, not where it produces or sells.", "brl"),
        _f("icms_pc", ("ICMS do estado por habitante", "State ICMS per resident"), "brl", 2025, t, "mean", "siconfi", "ICMS arrecadado pelo governo do estado em 2025, dividido pelos moradores do estado. É o mesmo valor em todos os municípios do estado: não existe arrecadação de ICMS por município.",
           "ICMS (sales tax) collected by the state government in 2025, divided by the state's residents. The value is the same in every municipality of the state: there is no municipal figure for ICMS.", "brl"),
        _f("prison_crowding", ("Presos para cada 100 vagas no estado", "Prisoners per 100 places in the state"), ("presos por 100 vagas", "prisoners per 100 places"), 2025, t, "mean", "sisdepen",
           "Presos no fim de 2025 divididos pelas vagas de todos os presídios do estado, incluindo os federais. É o mesmo valor em todos os municípios do estado: o preso vem do estado inteiro.",
           "Prisoners at the end of 2025 divided by the places in all prisons of the state, federal ones included. The value is the same in every municipality of the state: prisoners come from all over it."),
        _f("gov_votes", ("Votos com o governo dos deputados do estado", "Votes with the government by the state's deputies"), ("dos votos em votações disputadas", "of votes in contested roll calls"), "2023–2026", "residence", "mean", "camara_votes",
           "Parcela dos votos dos deputados federais do estado iguais ao que o governo pediu no plenário da Câmara, em votações disputadas. É o mesmo valor em todos os municípios do estado.",
           "Share of votes by the state's federal deputies that matched what the government asked for on the Chamber's floor, in contested roll calls. The value is the same in every municipality of the state.", "pct"),
        _f("approval", ("Aprovação do governo federal no estado", "Approval of the federal government in the state"), ("dos eleitores", "of voters"), 2026, "residence", "mean", "approval_poll",
           "Parcela dos entrevistados no estado que aprova o governo federal, em pesquisa Genial/Quaest de dezembro de 2026. É o mesmo valor em todos os municípios do estado, com margem de 2 a 3 pontos.",
           "Share of people interviewed in the state who approve of the federal government, in a Genial/Quaest poll of December 2026. The value is the same in every municipality of the state, with a margin of 2 to 3 points.", "pct"),
        _f("labour_force", ("Força de trabalho", "Labour force"), PEOPLE, 2022, r, "sum", "sidra", "Moradores de 14 anos ou mais que trabalham ou procuram trabalho.", "Residents aged 14 and over who work or look for work."),
        _f("unemployed", ("Desocupados", "Unemployed"), PEOPLE, 2022, r, "sum", "sidra", "Moradores que procuram trabalho e não encontraram.", "Residents who look for work and have not found it."),
        _f("favela", ("Moradores de favelas", "Residents of favelas"), PEOPLE, 2022, "residence", "sum", "census_city", "Moradores de favelas e comunidades urbanas no Censo 2022.", "Residents of favelas and urban communities in the 2022 census."),
        _f("public_schools", ("Escolas públicas", "Public schools"), ("escolas", "schools"), 2025, "territory", "sum", "school_census", "Escolas federais, estaduais e municipais de educação básica em atividade.", "Federal, state and municipal basic-education schools in operation."),
        _f("schools_offline", ("Escolas públicas sem internet", "Public schools without internet"), ("escolas", "schools"), 2025, "territory", "sum", "school_census", "Escolas públicas que declararam não ter internet.", "Public schools that declared they have no internet."),
        _f("floods", ("Registros de enchente", "Flood records"), ("registros", "records"), "1991–2025", "territory", "sum", "disasters", "Registros de enchente, inundação, alagamento e enxurrada enviados à Defesa Civil de 1991 a 2025. Depende de a prefeitura registrar.",
           "Records of floods and flash floods sent to the civil defence from 1991 to 2025. It depends on the town hall filing them."),
        _f("town_payroll", ("Folha da prefeitura, só quem trabalha", "Town hall's payroll, people at work only"), "brl", 2025, t, "sum", "siconfi_payroll",
           "Gasto com pessoal da ativa da prefeitura, da Câmara e dos demais órgãos do município em 2025: tudo o que foi pago direto a pessoal, menos aposentadorias e pensões. Vazio quando não há contas utilizáveis. Brasília não tem prefeitura.",
           "Spending on people at work for the town hall, the council and the municipality's other bodies in 2025: everything paid directly to staff, less retirement and survivors' pensions. Empty without usable accounts. Brasília has no town hall.", "brl"),
        _f("town_staff", ("Servidores da prefeitura", "Town hall staff"), ("pessoas", "people"), 2025, "workplace", "sum", "munic",
           "Pessoas que trabalham para a prefeitura, suas autarquias e fundações, com qualquer vínculo, inclusive estagiários, segundo a própria prefeitura. A Câmara Municipal fica fora.",
           "People working for the town hall, its agencies and foundations, under any tie, interns included, as the town hall itself answered. The council is left out."),
        _f("judge_pay", ("Remuneração média dos juízes do estado", "Average pay of the state's judges"), "brl", 2025, t, "mean", "dadosjusbr",
           "Salário-base mais o que é pago além dele, média por mês de 2025, dos juízes do Tribunal de Justiça do estado. É o mesmo valor em todos os municípios do estado. Vazio onde os meses publicados não permitem comparar.",
           "Base pay plus what is paid on top of it, average per month of 2025, of the judges of the state's court. The value is the same in every municipality of the state. Empty where the months published do not allow a comparison.", "brl"),
        _f("credit_grade", ("Nota de crédito da prefeitura", "Town hall's credit grade"), "", 2025, t, "none", "capag", "Capacidade de pagamento (Capag) calculada pelo Tesouro sobre as contas de 2025: 0 A+, 1 A, 2 B+, 3 B, 4 C, 5 D. Vazio quando não há nota, o que não quer dizer nota ruim. Brasília tem a nota do Distrito Federal.",
           "Ability to pay (Capag) worked out by the Treasury from the 2025 accounts: 0 A+, 1 A, 2 B+, 3 B, 4 C, 5 D. Empty where there is no grade, which does not mean a bad one. Brasília has the Federal District's grade."),
        _f("town_debt", ("Dívida da prefeitura", "Town hall's debt"), "brl", 2025, t, "sum", "capag", "Dívida consolidada no fim de 2025. Vazio quando o Tesouro não tem as contas ou a receita delas está errada.", "Consolidated debt at the end of 2025. Empty where the Treasury does not have the accounts or their revenue is wrong.", "brl"),
        _f("town_revenue", ("Receita corrente líquida da prefeitura", "Town hall's net current revenue"), "brl", 2025, t, "sum", "capag", "O que entrou no caixa de forma regular em 2025, já sem os repasses obrigatórios. Vazio quando o valor publicado está errado.", "What came in regularly in 2025, net of compulsory transfers. Empty where the published figure is wrong.", "brl"),
        _f("spend_share", ("Gasto corrente sobre a receita corrente", "Current spending over current revenue"), "%", 2025, t, "none", "capag", "Média de 2023 a 2025, com mais peso no último ano. A partir de 95%, a nota desse indicador é C. Só para quem tem nota.", "Average of 2023 to 2025, the last year weighing most. From 95% up, this indicator's grade is C. Only where there is a grade.", "float"),
        _f("cash_share", ("Caixa livre sobre a receita", "Free cash over revenue"), "%", 2025, t, "none", "capag", "Dinheiro em caixa menos as contas a pagar, dividido pela receita corrente líquida. Negativo: o caixa não cobre as contas. Só para quem tem nota.", "Cash in hand minus bills due, divided by net current revenue. Negative: cash does not cover the bills. Only where there is a grade.", "float"),
        _f("jobs_net", ("Saldo de empregos formais", "Balance of formal jobs"), JOBS, "11/2025–10/2026", "workplace", "sum", "caged", "Admissões menos desligamentos com carteira assinada em 12 meses, no município do empregador. Negativo: perdeu empregos.",
           "Hirings minus separations under a formal contract over 12 months, in the employer's municipality. Negative: jobs were lost."),
        _f("amendments", ("Emendas parlamentares recebidas", "Budget amendments received"), "brl", 2025, t, "sum", "amendments", "Dinheiro que deputados e senadores destinaram no orçamento federal, pago à prefeitura ou a fundos municipais em 2025. Vazio em Brasília e Fernando de Noronha, que não têm prefeitura.",
           "Money members of Congress steered in the federal budget, paid to the town hall or to municipal funds in 2025. Empty in Brasília and Fernando de Noronha, which have no town hall.", "brl"),
        _f("child_literacy", ("Crianças alfabetizadas", "Children who can read"), "%", 2025, t, "mean", "child_literacy", "Alunos do 2º ano das escolas municipais que leem e escrevem no nível esperado. Vazio quando o INEP não publicou.", "Second-year pupils of municipal schools who read and write at the expected level. Empty where INEP published none.", "float"),
        _f("child_literacy_goal", ("Meta de crianças alfabetizadas em 2030", "Goal for children who can read, 2030"), "%", 2030, t, "mean", "child_literacy", "Meta do município para 2030, fixada pelo INEP.", "The municipality's goal for 2030, set by INEP.", "float"),
        _f("water_in", ("Água produzida e comprada", "Water produced and bought"), WATER, 2025, t, "sum", "sinisa", "Água que entrou no sistema em 2025, base da perda. Vazio sem resposta, com número impossível ou onde mais de 20% é vendida a outros municípios.",
           "Water that entered the system in 2025, the base of the loss. Empty without an answer, with an impossible figure, or where over 20% is sold to other municipalities.", "float"),
        _f("water_lost", ("Água perdida", "Water lost"), WATER, 2025, t, "sum", "sinisa", "Água que saiu do sistema sem ser consumida nem usada em serviços, em 2025: vazamentos, ligações clandestinas e erros de medição.",
           "Water that left the system without being consumed or used in services, in 2025: leaks, illegal connections and metering errors.", "float"),
        _f("water_used", ("Água consumida", "Water consumed"), WATER, 2025, t, "sum", "sinisa", "Água consumida em 2025. O ministério a toma como o esgoto gerado.", "Water consumed in 2025. The ministry takes it as the sewage produced.", "float"),
        _f("sewage_treated", ("Esgoto tratado", "Sewage treated"), WATER, 2025, t, "sum", "sinisa", "Esgoto tratado em 2025. Zero onde a prefeitura declarou não haver rede pública. Pode passar da água consumida, porque a rede também recebe chuva e água de poço.",
           "Sewage treated in 2025. Zero where the city hall declared that there is no public network. It can exceed the water consumed, because sewers also take in rain and well water.", "float"),
        _f("enrol_public", ("Matrículas em escolas públicas", "Enrolments in public schools"), PUPILS, 2025, t, "sum", "school_census", "Matrículas da educação básica em escolas federais, estaduais e municipais, no município da escola.",
           "Basic-education enrolments in federal, state and municipal schools, in the municipality of the school."),
        _f("full_time_public", ("Matrículas em tempo integral em escolas públicas", "Full-time enrolments in public schools"), PUPILS, 2025, t, "sum", "school_census", "Matrículas com 7 horas por dia ou mais.", "Enrolments with 7 hours a day or more."),
        _f("net_4g", ("Moradores com cobertura 4G", "Residents with 4G coverage"), PEOPLE, 2026, r, "sum", "anatel", *signal),
        _f("net_5g", ("Moradores com cobertura 5G", "Residents with 5G coverage"), PEOPLE, 2026, r, "sum", "anatel", *signal),
        _f("cleared", ("Vegetação desmatada", "Vegetation cleared"), "km²", "2021–2025", t, "sum", "prodes", "Vegetação natural suprimida, soma de 2021 a 2025 em todos os biomas (INPE, PRODES).", "Natural vegetation cleared, 2021 to 2025 added up over all biomes (INPE, PRODES).", "float"),
        _f("royalties", ("Royalties da mineração", "Mining royalties"), "brl", 2025, t, "sum", "cfem", "CFEM, a compensação que as mineradoras pagaram em 2025 pelo que extraíram no município. Não inclui petróleo e gás. É dividida entre o município, o estado e a União.",
           "CFEM, what mining companies paid in 2025 for what they extracted in the municipality. Oil and gas are not included. It is shared by the municipality, the state and the federal government.", "brl"),
        _f("garimpo_ha", ("Área de garimpo", "Garimpo area"), "ha", 2025, t, "sum", "mapbiomas_mined", "Área que as imagens de satélite de 2025 mostram como garimpo, com ou sem licença.", "Area that 2025 satellite images show as garimpo (small-scale mining), licensed or not.", "float"),
        _f("mined_ha", ("Área de mineração industrial", "Industrial mining area"), "ha", 2025, t, "sum", "mapbiomas_mined", "Área que as imagens de satélite de 2025 mostram como mina industrial.", "Area that 2025 satellite images show as industrial mines.", "float"),
        _f("federal_town", ("Dinheiro federal para a prefeitura", "Federal money to the town hall"), "brl", 2025, t, "sum", "federal_transfers", "FPM, parte federal do Fundeb, saúde, royalties, merenda, convênios e emendas pagos à prefeitura e a fundos municipais.",
           "FPM, the federal part of Fundeb, health, royalties, school meals, agreements and amendments paid to the town hall and to municipal funds.", "brl"),
        _f("inss_paid", ("Benefícios do INSS", "INSS benefits"), "brl", 2024, t, "sum", "inss", "Aposentadorias, pensões, auxílios e BPC pagos no município em 2024, já com os descontos.", "Retirement, survivors', sickness and welfare (BPC) benefits paid in the municipality in 2024, net of deductions.", "brl"),
        _f("bolsa_paid", ("Bolsa Família pago no ano", "Bolsa Família paid in the year"), "brl", 2025, r, "sum", "bolsa_paid", "Soma dos doze meses de 2025.", "The twelve months of 2025 added up.", "brl"),
        _f("federal_money", ("Dinheiro federal que chegou aqui", "Federal money that reached here"), "brl", "2024–2025", t, "sum", "federal_transfers", "Repasses à prefeitura, benefícios do INSS (2024) e Bolsa Família, somados. Não é todo o gasto federal: salários, compras e obras da própria União ficam fora.",
           "Payments to the town hall, INSS benefits (2024) and Bolsa Família added up. It is not all federal spending: the federal government's own salaries, purchases and works are left out.", "brl"),
        _f("fiscal_return", ("Reais que voltam por real pago, no estado", "Reais that come back per real paid, in the state"), ("reais recebidos por real pago", "reais received per real paid"), "2024–2025", t, "mean", "federal_transfers",
           "Dinheiro federal que chegou ao estado (governo, prefeituras, INSS e Bolsa Família) dividido pelos tributos federais pagos nele. É o mesmo valor em todos os municípios do estado.",
           "Federal money that reached the state (its government, town halls, INSS and Bolsa Família) divided by the federal taxes paid in it. The value is the same in every municipality of the state.", "ratio"),
        _f("exports", ("Exportações", "Exports"), ("dólares", "US dollars"), 2025, t, "sum", "comex_muni", "Valor exportado em 2025 pelas empresas com endereço no município. Não mostra onde o produto foi feito.", "Value exported in 2025 by companies with an address in the municipality. It does not show where the goods were made."),
        _f("poor", ("Moradores com até meio salário mínimo por pessoa", "Residents on up to half a minimum wage per person"), PEOPLE, 2022, r, "sum", "sidra", "Pessoas em domicílios com renda de até R$ 606 por pessoa por mês em 2022, inclusive sem renda.", "People in homes with an income of up to R$606 per person a month in 2022, including none."),
        _f("very_poor", ("Moradores com até um quarto de salário mínimo por pessoa", "Residents on up to a quarter of a minimum wage per person"), PEOPLE, 2022, r, "sum", "sidra", "Pessoas em domicílios com renda de até R$ 303 por pessoa por mês em 2022, inclusive sem renda.", "People in homes with an income of up to R$303 per person a month in 2022, including none."),
        _f("income_base", ("Moradores com renda informada", "Residents with income information"), PEOPLE, 2022, r, "sum", "sidra", "Base das duas medidas de pobreza: moradores de domicílios particulares ocupados.", "Base of the two poverty measures: residents of occupied private homes."),
        _f("units", ("Unidades militares na lista", "Military units on the list"), ("unidades", "units"), 2020, t, "sum", "military_units", "Unidades da Marinha, do Exército e da Aeronáutica numa lista parcial do Ministério da Defesa, de 2020. Zero quer dizer nenhuma na lista, e não nenhuma no município.",
           "Navy, Army and Air Force units on a partial list of the Ministry of Defence, 2020. Zero means none on the list, not none in the municipality."),
        _f("defence", ("Defesa e fronteira", "Defence and border"), "", "2020–2024", t, "none", "ibge_border", "0 nenhum dos casos, 1 unidade militar, 2 faixa de fronteira, 3 faixa com unidade militar, 4 cidade gêmea.", "0 none of these, 1 military unit, 2 border strip, 3 strip with a military unit, 4 twin city."),
        *(_f(f"future_{k}", label, unit, "2041–2060", t, "mean", "worldclim_future", f"{pt} Mediana de 24 modelos do clima, cenário SSP2-4.5, em relação a 1970–2000, na sede do município.", f"{en} Median of 24 climate models, scenario SSP2-4.5, against 1970–2000, at the municipality's seat.", "float") for k, label, unit, pt, en in (
            ("temp", ("Aquecimento projetado", "Projected warming"), "°C", "Mudança da temperatura média do ano.", "Change in the year's mean temperature."),
            ("warm", ("Aquecimento projetado do mês mais quente", "Projected warming of the hottest month"), "°C", "Mudança das máximas do mês mais quente.", "Change in the highs of the hottest month."),
            ("rain", ("Mudança projetada da chuva", "Projected change in rain"), "%", "Mudança da chuva do ano.", "Change in the year's rain."),
            ("dry", ("Mudança projetada da chuva na seca", "Projected change in dry-season rain"), "%", "Mudança da chuva dos três meses mais secos. Vazio onde eles têm menos de 30 mm.", "Change in the rain of the driest three months. Empty where they have under 30 mm."),
            ("agree", ("Concordância dos modelos sobre a chuva", "Agreement of the models on rain"), ("parcela dos modelos", "share of the models"), "Parcela dos modelos que concordam se vai chover mais ou menos.", "Share of the models that agree on whether it will rain more or less."))),
        _f("temp", ("Temperatura média", "Mean temperature"), "°C", "1970–2000", t, "mean", "worldclim", "Média do ano na sede do município, de 1970 a 2000.", "Yearly mean at the municipality's seat, 1970 to 2000.", "float"),
        _f("warm", ("Máxima do mês mais quente", "High of the hottest month"), "°C", "1970–2000", t, "mean", "worldclim", "Média das máximas diárias do mês mais quente na sede do município, de 1970 a 2000.", "Average daily high of the hottest month at the municipality's seat, 1970 to 2000.", "float"),
        _f("cold", ("Mínima do mês mais frio", "Low of the coldest month"), "°C", "1970–2000", t, "mean", "worldclim", "Média das mínimas diárias do mês mais frio na sede do município, de 1970 a 2000.", "Average daily low of the coldest month at the municipality's seat, 1970 to 2000.", "float"),
        _f("rain", ("Chuva por ano", "Rain per year"), "mm", "1970–2000", t, "mean", "worldclim", "Chuva média por ano na sede do município, de 1970 a 2000.", "Average rain per year at the municipality's seat, 1970 to 2000."),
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
    ages = [(f"age_{5 * i}", f"{5 * i} a {5 * i + 4} anos", f"Aged {5 * i} to {5 * i + 4}") for i in range(len(AGE_GROUPS)) if i != 3] + [("age_85", "85 anos ou mais", "Aged 85 and over")]
    crops = [("soy", "Soja", "Soybeans"), ("maize", "Milho", "Maize"), ("sugarcane", "Cana-de-açúcar", "Sugar cane"), ("coffee", "Café", "Coffee"), ("rice", "Arroz", "Rice"),
             ("wheat", "Trigo", "Wheat"), ("beans", "Feijão", "Beans")]
    herds = [("cattle", "Bovinos", "Cattle"), ("pigs", "Suínos", "Pigs"), ("poultry", "Galináceos", "Poultry")]
    return [
        _f("border", ("Na faixa de fronteira", "In the border strip"), "", 2024, t, "sum", "ibge_border", "1 quando o município tem terras a até 150 km da fronteira terrestre.", "1 where the municipality has land within 150 km of the land border."),
        _f("border_line", ("Na linha de fronteira", "On the border line"), "", 2024, t, "sum", "ibge_border", "1 quando o município encosta em outro país.", "1 where the municipality touches another country."),
        _f("twin", ("Cidade gêmea", "Twin city"), "", 2024, t, "sum", "ibge_border", "1 quando a sede é colada a uma cidade do país vizinho, na lista do governo.", "1 where the seat is joined to a town of the neighbouring country, on the government's list."),
        *(_f(f"j_{k}", (v[0], v[1]), WORKERS, 2022, r, "sum", "sidra", "Moradores ocupados nesta atividade, onde quer que trabalhem (Censo 2022).", "Residents working in this activity, wherever the job is (2022 census).") for k, v in INDUSTRIES.items()),
        *(_f(f"f_{k}", (v[0], v[1]), JOBS, 2024, w, "sum", "sidra", *HIDDEN) for k, v in INDUSTRIES.items() if v[3]),
        _f("formal_wages", ("Massa salarial formal", "Formal wage bill"), "brl", 2024, w, "sum", "sidra", "Salários pagos em 2024 pelas unidades do município.", "Wages paid in 2024 by units in the municipality.", "brl"),
        _f("va_total", ("Valor adicionado, total", "Value added, total"), "brl", 2021, t, "sum", "sidra", "2021 é o último ano publicado por setor.", "2021 is the last year published by sector.", "brl"),
        *(_f(f"va_{k}", (v[1], v[2]), "brl", 2021, t, "sum", "sidra", "Valor adicionado do setor em 2021, o último ano publicado.", "The sector's value added in 2021, the last year published.", "brl") for k, v in SECTORS.items()),
        _f("income_median", ("Renda mediana por pessoa", "Median income per person"), "brl", 2022, r, "mean", "sidra", "Metade dos moradores vive com menos do que isso por mês.", "Half of residents live on less than this per month.", "brl"),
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


DIGITS = {**dict.fromkeys(("dropout", "dropout_primary"), 1), **dict.fromkeys(("outage_hours", "outage_times", "outage_hours_all"), 2), "income_mass": -3, "gov_votes": 3, "approval": 2, "town_debt": -3, "town_payroll": -3, "town_revenue": -3, "area_km2": 1, "median_age": 1, **{f"ideb_{k}": 1 for k in IDEB_STAGES}, **dict.fromkeys(("water_in", "water_lost", "water_used", "sewage_treated"), 1), "cleared": 2, "garimpo_ha": 1, "mined_ha": 1, "fiscal_return": 2, **dict.fromkeys(("future_temp", "future_warm", "future_agree"), 2), "future_rain": 1, "future_dry": 1, "temp": 1, "warm": 1, "cold": 1, "child_literacy": 1, "child_literacy_goal": 1, "spend_share": 1, "cash_share": 1, "income_pc": 2, "income_median": 2, "gap": 2}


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
