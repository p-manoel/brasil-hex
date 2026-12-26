"""Lenses = map overlays. lenses.json holds definitions only; the browser computes the hex values (docs/DATA_CONTRACTS.md, "lenses.json").

`hex_values` is the Python twin of web/js/lensEngine.js `computeLens`: it gives the colour domains here, and
tests/fixtures/lens_cases.json holds its results so both are tested on the same cases. Municipal people are spread over
hexes with weights.json, so every municipality counts exactly once (`"w": "area"` spreads by land area instead).

One rule for unknown values: a municipality with a null in any column a formula needs is left out of both sides of it
("largest" and "density" only leave out that one value). A hex with nothing left, or a zero denominator, is null. So is
every `pct` column where the hex has no land-cover data (cover 0: Fernando de Noronha).
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np

from ..core.paths import WEB_DATA
from ..core.store import write_web
from .munibase import base
from .yields import DENGUE_YEARS, OWN_TAXES, PARTIES
from ..sources.capag import GRADES

REQUIRES = ["_world", "world.json", "weights.json", "munis.json"]
PRODUCES = ["lenses.json"]

SHARE, HEX_KM2 = 65535, 541.27
PER_YEAR = round(1e5 / 3, 4)  # a three-year sum -> a year's average per 100,000 residents

GROUPS = [
    {"id": "people", "name": "Pessoas", "name_en": "People"},
    {"id": "prosperity", "name": "Prosperidade", "name_en": "Prosperity"},
    {"id": "knowledge", "name": "Conhecimento", "name_en": "Knowledge"},
    {"id": "life", "name": "Cotidiano", "name_en": "Daily life"},
    {"id": "health", "name": "Saúde", "name_en": "Health"},
    {"id": "politics", "name": "Política", "name_en": "Politics"},
    {"id": "faith", "name": "Religião", "name_en": "Religion"},
    {"id": "land", "name": "Território", "name_en": "Land"},
]

# ------------------------------------------------------------------------------------------------ hex values


def _list(x):
    return x if isinstance(x, list) else [x]


def _column(munis: dict, key: str) -> np.ndarray:
    if key not in munis["cols"]:
        raise KeyError(f"lens needs the municipal column {key!r}")
    return np.array([math.nan if v is None else v for v in munis["cols"][key]], float)


def _columns(munis: dict, keys) -> np.ndarray:
    return sum(_column(munis, k) for k in _list(keys))


def _sums(weights: dict, v: np.ndarray, keep: np.ndarray, w=None) -> np.ndarray:
    """Per hex of the weights table: sum(weight × v) over the pairs whose municipality is in `keep` (weight: people)."""
    start, muni = np.array(weights["start"]), np.array(weights["muni"])
    hexes = np.repeat(np.arange(len(start) - 1), np.diff(start))
    w = np.array(weights["people"], float) if w is None else w
    ok = keep[muni]
    return np.bincount(hexes[ok], w[ok] * v[muni][ok], len(start) - 1)


def _spread(world: dict, weights: dict, v: np.ndarray) -> list:
    out = [None] * len(world["owner"])
    for c, x in zip(weights["cells"], v.tolist()):
        out[c] = x if math.isfinite(x) else None
    return out


def _world_column(world: dict, path: str) -> list:
    """A world.json column by dotted path; `pct` values are null where there is no land-cover data."""
    col = world
    for key in path.split("."):
        col = col[key]
    return [v if c else None for v, c in zip(col, world["cover"])] if path.startswith("pct.") else col


def hex_values(lens: dict, world: dict, weights: dict, munis: dict) -> list:
    """The value of every cell for a lens definition (or a bare `calc`): a number, or None if unknown or not Brazil."""
    calc = lens.get("calc", lens)
    kind = calc["kind"]
    share = np.array(weights[calc.get("w", "people")], float)  # ratio, mean, density: spread by people or by area

    def ratio(a, b):
        ok = ~(np.isnan(a) | np.isnan(b))
        x, y = _sums(weights, a, ok, share), _sums(weights, b, ok, share)
        return np.divide(x, y, out=np.full(len(x), math.nan), where=y > 0)

    if kind == "ratio":
        return _spread(world, weights, ratio(_columns(munis, calc["num"]), _columns(munis, calc["den"])) * calc.get("k", 1))
    if kind == "change":
        return _spread(world, weights, ratio(_columns(munis, calc["col"]), _columns(munis, calc["base"])) - 1)
    if kind == "mean":
        v, w = _column(munis, calc["col"]), _column(munis, calc.get("by", "population"))
        return _spread(world, weights, ratio(v * w, np.where(np.isnan(v), math.nan, w)))
    if kind == "density":
        v = _column(munis, calc["col"])
        ok = ~np.isnan(v)
        known = _sums(weights, np.ones(len(v)), ok, np.ones(len(weights["muni"])))  # known pairs, whatever their weight
        return _spread(world, weights, np.where(known > 0, _sums(weights, v, ok, share) / SHARE / HEX_KM2, math.nan))
    if kind == "largest":
        sums = np.array([_sums(weights, v, ~np.isnan(v)) for v in (_column(munis, c) for c in calc["cols"])])
        return _spread(world, weights, np.where(sums.max(0) > 0, sums.argmax(0).astype(float), math.nan))  # ties: the first
    if kind == "muni":
        v = munis["cols"][calc["col"]]
        lived = _spread(world, weights, _sums(weights, np.ones(len(v)), np.ones(len(v), bool))) if calc.get("peopled") else world["owner"]
        return [v[m] if o >= 0 and m >= 0 and (p or not calc.get("peopled")) else None for o, m, p in zip(world["owner"], world["county"], lived)]
    if kind == "cell":
        cols, k = [_world_column(world, p) for p in _list(calc["path"])], calc.get("k", 1)
        return [sum(r) * k if o >= 0 and None not in r else None for o, *r in zip(world["owner"], *cols)]
    raise ValueError(f"unknown lens calc {kind!r}")


# ------------------------------------------------------------------------------------------------ colour domains


def nice(v: float, up: bool) -> float:
    """v rounded outward (up or down) to 2 significant digits."""
    if v == 0:
        return 0
    mag = 10 ** (math.floor(math.log10(abs(v))) - 1)
    return round((math.ceil if up else math.floor)(round(v / mag, 9)) * mag, 10)


def percentile_domain(values: list, log: bool) -> list[float] | None:
    """[2nd, 98th] percentile of the non-null hex values, rounded outward; positive values only on a log scale."""
    vals = sorted(v for v in values if v is not None and (v > 0 or not log))
    if not vals:
        return None
    lo, hi = vals[int(0.02 * (len(vals) - 1))], vals[int(0.98 * (len(vals) - 1))]
    lo, hi = nice(lo, False), nice(hi, True)
    return [lo, hi] if hi > lo else [lo, nice(vals[-1], True)]


def centred_domain(domain: list[float], center: float, log: bool) -> list[float]:
    """The domain widened to be symmetric about `center`, so a diverging ramp's middle colour means exactly that value."""
    lo, hi = domain
    if log:
        r = nice(max(hi / center, center / lo), True)
        return [round(center / r, 4), round(center * r, 4)]
    r = nice(max(hi - center, center - lo), True)
    return [round(center - r, 10), round(center + r, 10)]


# ------------------------------------------------------------------------------------------------ definitions

# Sequential ramps get steadily lighter, so they read on the dark map and without colour vision. Diverging ramps run
# from blue to orange through a light middle. Categorical colours differ in lightness as well as hue.
BLUE = ["#16324f", "#1f5582", "#2f7db3", "#63a8d3", "#a8d0ea", "#eef7fd"]
GOLD = ["#3d2410", "#744515", "#ab6c1c", "#d99a31", "#f1c969", "#fdf3cf"]
GREEN = ["#12352c", "#1d5c46", "#358762", "#6db387", "#b0d9b3", "#f0faec"]
PURPLE = ["#2b1b47", "#51327d", "#7a55ab", "#a584cc", "#cfb8e6", "#f6effc"]
RED = ["#33141f", "#6b2036", "#a63a3f", "#d9694a", "#f2a878", "#fdebd8"]
TEAL = ["#10333c", "#195863", "#2f828a", "#63adad", "#a8d5ce", "#eefaf6"]
AGE = ["#1d2a4d", "#3f4a6b", "#6a6d78", "#978f77", "#c9b768", "#fbe75a"]
HEAT = ["#1c2a5e", "#4c3183", "#8c3a7c", "#c9545f", "#f0904e", "#fbdc7a"]
WET = ["#432610", "#76521f", "#80894a", "#52a596", "#83c9e0", "#e2f5fc"]  # dry ground to water
DIVERGING = ["#2166ac", "#67a9cf", "#d1e5f0", "#f7f7f7", "#fddbc7", "#ef8a62", "#b2431f"]

RACES = [  # (id, column, pt, en, colour)
    ("mixed", "race_mixed", "Parda", "Parda (mixed)", "#5a52b0"),
    ("white", "race_white", "Branca", "Branca (white)", "#e8a01e"),
    ("black", "race_black", "Preta", "Preta (black)", "#a84a10"),
    ("indigenous", "race_indigenous", "Indígena", "Indígena (Indigenous)", "#4fe3da"),
    ("asian", "race_asian", "Amarela", "Amarela (East Asian)", "#9a98f5"),
]
RELIGIONS = [
    ("catholic", "rel_catholic", "Católica apostólica romana", "Roman Catholic", "#6987ef"),
    ("evangelical", "rel_evangelical", "Evangélicas", "Evangelical / Protestant", "#e98a18"),
    ("none", "rel_none", "Sem religião", "No religion", "#b7b2c1"),
    ("spiritist", "rel_spiritist", "Espírita", "Spiritist", "#b5fbc1"),
    ("afro", "rel_afro", "Umbanda e candomblé", "Umbanda and Candomblé", "#a75649"),
    ("other", "rel_other", "Outras religiões e tradições indígenas", "Other religions and Indigenous traditions", "#4655a7"),
]
TIERS = [
    ("metropolis", None, "Metrópole", "Metropolis", "#fdf0b8"),
    ("regional", None, "Capital regional", "Regional capital", "#e8a94a"),
    ("subregional", None, "Centro sub-regional", "Sub-regional centre", "#c0604a"),
    ("zone", None, "Centro de zona", "Zone centre", "#8f4f94"),
    ("local", None, "Centro local", "Local centre", "#383a66"),
]

CREDIT_CATS = [(g.lower().replace("+", "_plus"), None, g, g, color) for g, color in zip(GRADES, ["#f2fbe4", "#a9dcc0", "#54b3a6", "#3b7fa6", "#8c3a7c", "#4d1328"])]
DEFENCE_CATS = [
    ("none", None, "Nenhum destes", "None of these", "#2b3340"),
    ("unit", None, "Unidade militar (lista parcial)", "Military unit (partial list)", "#4f8fc9"),
    ("strip", None, "Faixa de fronteira", "Border strip", "#8a6d2f"),
    ("strip_unit", None, "Faixa de fronteira com unidade militar", "Border strip with a military unit", "#f0c04a"),
    ("twin", None, "Cidade gêmea", "Twin city", "#f7f3e8"),
]
PARTY_CATS = [(p.lower(), None, p if p != "OUTROS" else "Outros partidos", p if p != "OUTROS" else "Other parties", color) for p, color in PARTIES]


def _cats(rows):
    return [{"id": i, "name": pt, "name_en": en, "color": color} for i, _, pt, en, color in rows]


def _lens(id, group, name, emoji, calc, fmt, unit, ramp, higher, source, year, description, note=None, **more):
    """name, unit, description and note are (pt, en) pairs."""
    d = {"id": id, "group": group, "name": name[0], "name_en": name[1], "icon": f"l-{id}", "emoji": emoji, "unit": unit[0], "unit_en": unit[1],
         "format": fmt, "scale": "linear", "ramp": ramp, "higher_is": higher, "source": source, "year": year, "calc": calc,
         "description": description[0], "description_en": description[1]}
    if note:
        d["note"], d["note_en"] = note
    return {**d, **more}


def _ratio(num, den, k=1, **more):
    return {"kind": "ratio", "num": num, "den": den, "k": k, **more}


def definitions(biomes: list[dict], gap_national: float) -> list[dict]:
    """Every lens without its domain. `center` = the value at the middle of a diverging ramp; year None = the column's."""
    return [
        _lens("density", "people", ("População", "Population"), "👥", {"kind": "density", "col": "population"}, "int",
              ("habitantes por km²", "residents per km²"), BLUE, "neutral", "sidra", 2022,
              ("Habitantes por quilômetro quadrado do hexágono (Censo 2022), distribuídos dentro de cada município pela grade de população do IBGE.",
               "Residents per square kilometre of the hex (2022 census), placed inside each municipality with IBGE's population grid."), scale="log"),
        _lens("growth", "people", ("Crescimento", "Growth"), "📈", {"kind": "change", "col": "population", "base": "pop2010"}, "pct",
              ("variação da população, 2010 a 2022", "population change, 2010 to 2022"), DIVERGING, "neutral", "sidra", 2022,
              ("Variação da população entre os Censos de 2010 e 2022, nos limites municipais de 2022. Azul: perdeu habitantes. Laranja: ganhou.",
               "Change in population between the 2010 and 2022 censuses, on 2022 boundaries. Blue: lost residents. Orange: gained."), center=0),
        _lens("age", "people", ("Idade mediana", "Median age"), "🎂", {"kind": "mean", "col": "median_age", "by": "population"}, "years",
              ("anos", "years"), AGE, "neutral", "sidra", 2022,
              ("Idade que divide a população em duas metades (Censo 2022).", "The age that splits the population into two halves (2022 census)."),
              ("Quando o hexágono reúne vários municípios, mostra a média das medianas ponderada pela população: uma aproximação.",
               "Where a hex holds several municipalities, it shows the population-weighted mean of their medians: an approximation.")),
        _lens("race", "people", ("Cor ou raça", "Colour or race"), "🧑‍🤝‍🧑", {"kind": "largest", "cols": [r[1] for r in RACES]}, "category",
              ("grupo mais numeroso", "largest group"), None, "neutral", "sidra", 2022,
              ("Grupo de cor ou raça mais numeroso entre os moradores, segundo a declaração feita ao Censo 2022.",
               "Largest colour or race group among residents, as declared to the 2022 census."),
              ("As categorias são as do IBGE. O mapa mostra só o maior grupo, que pode ter menos da metade dos moradores.",
               "Categories are IBGE's. The map shows only the largest group, which may be less than half of residents."), categories=_cats(RACES)),
        _lens("quilombola", "people", ("População quilombola", "Quilombola population"), "🪘", _ratio("quilombola", "population"), "pct",
              ("dos moradores", "of residents"), GOLD, "neutral", "quilombola", 2022,
              ("Moradores que se declararam quilombolas no Censo 2022, dentro ou fora dos territórios reconhecidos.", "Residents who declared themselves Quilombola in the 2022 census, inside or outside recognised territories."),
              ("Foi o primeiro censo a contar os quilombolas. A maioria mora fora dos territórios reconhecidos.", "It was the first census to count Quilombola people. Most live outside recognised territories.")),
        _lens("foreigners", "people", ("Imigrantes", "Immigrants"), "🧳", _ratio("foreigners", "population", 1000), "float",
              ("estrangeiros e naturalizados por mil habitantes", "foreigners and naturalised Brazilians per 1,000 residents"), TEAL, "neutral", "foreigners", 2022,
              ("Moradores estrangeiros ou brasileiros naturalizados, a cada mil habitantes (Censo 2022).", "Residents who are foreign or naturalised Brazilians, per 1,000 residents (2022 census)."),
              ("O IBGE pergunta a nacionalidade só a uma amostra dos domicílios: em cidades pequenas o número é aproximado. Quem chegou depois do Censo não aparece.",
               "IBGE asks nationality in a sample of homes only: in small towns the number is rough. Whoever arrived after the census is not in it."), scale="log"),
        _lens("tier", "people", ("Hierarquia urbana", "Urban tier"), "🏙️", {"kind": "muni", "col": "tier"}, "category",
              ("nível na rede de cidades", "level in the city network"), None, "neutral", "regic", 2018,
              ("Papel do município principal do hexágono na rede urbana: até onde vai a influência dos seus serviços e empresas (IBGE, REGIC 2018).",
               "Role of the hex's main municipality in the urban network: how far its services and companies reach (IBGE, REGIC 2018)."),
              categories=_cats(TIERS)),
        _lens("income", "prosperity", ("Renda", "Income"), "💵", {"kind": "mean", "col": "income_pc", "by": "population"}, "brl",
              ("reais por mês por pessoa", "reais per month per person"), GOLD, "good", "sidra", 2022,
              ("Rendimento domiciliar mensal por pessoa, em média (Censo 2022).", "Average monthly household income per person (2022 census).")),
        _lens("gdp_pc", "prosperity", ("PIB por habitante", "GDP per resident"), "🪙", _ratio("gdp", "population"), "brl",
              ("reais por ano por habitante", "reais per year per resident"), GREEN, "neutral", "sidra", 2023,
              ("Produto interno bruto de 2023 dividido pelos habitantes de 2022.", "2023 gross domestic product divided by 2022 residents."),
              ("Mostra a produção registrada no lugar, não a renda de quem mora nele. Compare com a lente PIB e renda.",
               "It shows output recorded in the place, not the income of those who live there. Compare with the GDP and income lens."), scale="log"),
        _lens("gap", "prosperity", ("PIB e renda", "GDP and income"), "⚖️", _ratio("gdp", "income_mass", round(1 / gap_national, 6)), "float",
              ("vezes a razão do Brasil", "times Brazil's ratio"), DIVERGING, "neutral", "sidra", 2023,
              ("PIB de 2023 dividido pela renda anual dos moradores (Censo 2022), em relação ao Brasil, que vale 1. Laranja: a produção registrada pesa mais que a renda local.",
               "2023 GDP divided by residents' yearly income (2022 census), relative to Brazil, which equals 1. Orange: recorded output outweighs local income."),
              ("A partir de 2, boa parte da produção não vira renda dos moradores: petróleo, mineração, grandes fazendas, usinas ou sedes de empresas.",
               "From 2 up, much of the output does not become residents' income: oil, mining, large farms, plants or company offices."), scale="log", center=1),
        _lens("informality", "prosperity", ("Sem previdência", "Not insured"), "🧾", _ratio("uninsured_workers", "workers"), "pct",
              ("dos trabalhadores", "of workers"), RED, "bad", "sidra", 2022,
              ("Moradores ocupados que não contribuem para a previdência social (Censo 2022), uma medida próxima da informalidade.",
               "Employed residents who do not pay into social security (2022 census), a close measure of informal work.")),
        _lens("unemployment", "prosperity", ("Desemprego", "Unemployment"), "🔎", _ratio("unemployed", "labour_force"), "pct",
              ("da força de trabalho", "of the labour force"), RED, "bad", "sidra", 2022,
              ("Moradores que procuravam trabalho e não encontraram, sobre quem trabalha ou procura (Censo 2022).",
               "Residents who were looking for work and had not found it, out of those who work or look for it (2022 census)."),
              ("É a única medida por município, e é de 2022. Nos estados, o painel mostra a taxa atual, que é outra pesquisa. Quem desistiu de procurar não conta.",
               "It is the only figure by municipality, and it is from 2022. For states, the panel shows the current rate, from another survey. People who gave up looking are not counted.")),
        _lens("bolsa_familia", "prosperity", ("Bolsa Família", "Bolsa Família"), "👨‍👩‍👧", _ratio("bolsa_familias", "households", 100), "float",
              ("famílias a cada 100 domicílios", "families per 100 households"), PURPLE, "neutral", "bolsa", None,
              ("Famílias que recebem o Bolsa Família (novembro de 2026) a cada 100 domicílios contados no Censo 2022.",
               "Families receiving Bolsa Família (November 2026) per 100 households counted in the 2022 census."),
              ("As datas são diferentes e uma casa pode ter mais de uma família.", "The dates differ, and one home can hold more than one family.")),
        _lens("bolsa_jobs", "prosperity", ("Dependência do Bolsa Família", "Reliance on Bolsa Família"), "🪢", _ratio("bolsa_familias", "formal_total", 100), "float",
              ("famílias no Bolsa Família a cada 100 empregos formais", "families on Bolsa Família per 100 formal jobs"), DIVERGING, "neutral", "bolsa", "2024–2026",
              ("Famílias que recebem o Bolsa Família (novembro de 2026) a cada 100 empregos com carteira ou no serviço público (IBGE, 2024). Laranja: mais famílias no programa do que empregos. Azul: mais empregos.",
               "Families receiving Bolsa Família (November 2026) per 100 salaried formal jobs, public service included (IBGE, 2024). Orange: more families on the programme than jobs. Blue: more jobs."),
              ("O emprego conta onde fica o trabalho e a família onde mora, por isso cidades-dormitório parecem mais dependentes. Boa parte das famílias do programa também trabalha, em geral sem carteira.",
               "Jobs count where the work is and families where they live, so commuter towns look more reliant. Many families on the programme also work, mostly informally."), scale="log", center=100),
        _lens("bpc", "prosperity", ("BPC", "BPC"), "🧓", _ratio("bpc", "population"), "pct",
              ("dos moradores", "of residents"), PURPLE, "neutral", "bpc", 2026,
              ("Pessoas que recebem o Benefício de Prestação Continuada (setembro de 2026), divididas pelos habitantes de 2022. É um salário mínimo por mês para idosos e pessoas com deficiência de baixa renda.",
               "People receiving the Continuous Cash Benefit (September 2026), divided by 2022 residents. It is one minimum wage a month for low-income elderly and disabled people."),
              ("Quem recebe BPC não precisa ter contribuído para a previdência. As datas são diferentes.", "People on BPC need not have paid into social security. The dates differ.")),
        _lens("pe_de_meia", "knowledge", ("Pé-de-Meia", "Pé-de-Meia"), "🧦", _ratio("pdm_students", "age_15", 100), "float",
              ("estudantes a cada 100 jovens de 15 a 19 anos", "pupils per 100 residents aged 15 to 19"), TEAL, "neutral", "pe_de_meia", 2026,
              ("Estudantes do ensino médio público pagos pela frequência de abril de 2026, a cada 100 moradores de 15 a 19 anos (Censo 2022). O programa paga a alunos de famílias do CadÚnico para que não abandonem a escola.",
               "Pupils of public secondary schools paid for attending in April 2026, per 100 residents aged 15 to 19 (2022 census). The programme pays pupils from low-income families on the federal register so that they stay in school."),
              ("O valor depende de quantos jovens são de baixa renda e de quantos estão na escola: sozinho, não diz qual dos dois. Alunos adultos do EJA também contam.",
               "The figure depends on how many young people are poor and on how many are in school: alone, it does not say which. Adult pupils (EJA) also count.")),
        _lens("mcmv", "prosperity", ("Minha Casa, Minha Vida", "Minha Casa, Minha Vida"), "🏘️", _ratio("mcmv", "households", 100), "float",
              ("moradias contratadas a cada 100 domicílios", "homes contracted per 100 households"), GOLD, "neutral", "mcmv", "2009–2026",
              ("Moradias contratadas pelo programa de 2009 a novembro de 2026, a cada 100 domicílios do Censo 2022. Soma as subsidiadas pelo orçamento federal e as financiadas pelo FGTS.",
               "Homes contracted under the programme from 2009 to November 2026, per 100 households of the 2022 census. It adds those subsidised by the federal budget and those financed by the FGTS fund."),
              ("Quase 8 em cada 10 são financiamentos, que vão mais para onde há emprego formal, e não para onde falta mais moradia. Inclui moradias ainda não entregues. Entre 2020 e 2022 o programa se chamou Casa Verde e Amarela.",
               "Nearly 8 in 10 are loans, which go where formal jobs are, not where homes are most lacking. It includes homes not delivered yet. From 2020 to 2022 the programme was called Casa Verde e Amarela.")),
        _lens("mcmv_pending", "prosperity", ("Casas a entregar", "Homes to deliver"), "🏗️", _ratio("mcmv_pending", "households", 1000), "float",
              ("moradias subsidiadas a entregar, por mil domicílios", "subsidised homes to deliver, per 1,000 households"), PURPLE, "neutral", "mcmv", "2009–2026",
              ("Moradias do Minha Casa, Minha Vida pagas pelo orçamento federal, já contratadas e ainda não entregues, a cada mil domicílios.",
               "Minha Casa, Minha Vida homes paid for by the federal budget, contracted and not delivered yet, per 1,000 households."),
              ("Junta obras em andamento, atrasadas e paradas: a fonte não separa. Moradias financiadas pelo FGTS ficam fora.", "It mixes works under way, late and stalled: the source does not tell them apart. Homes financed by the FGTS fund are left out.")),
        _lens("transfers", "prosperity", ("Repasse federal (FPM)", "Federal transfer (FPM)"), "🏦", _ratio("fpm", "population"), "brl",
              ("reais por habitante em 2025", "reais per resident in 2025"), TEAL, "neutral", "transfers", 2025,
              ("Fundo de Participação dos Municípios repassado em 2025, dividido pelos habitantes de 2022.", "Municipal Participation Fund paid in 2025, divided by 2022 residents."),
              ("A regra do fundo garante um mínimo a cada município, por isso os menores recebem mais por habitante. Não mostra quanto a prefeitura arrecada sozinha.",
               "The fund's rule guarantees each municipality a minimum, so the smallest receive more per resident. It does not show how much the town hall collects itself."), scale="log"),
        _lens("icms", "prosperity", ("ICMS do estado", "State sales tax (ICMS)"), "🛒", {"kind": "muni", "col": "icms_pc"}, "brl",
              ("reais por habitante do estado em 2025", "reais per resident of the state in 2025"), PURPLE, "neutral", "siconfi", 2025,
              ("ICMS que o governo de cada estado arrecadou em 2025, dividido pelos habitantes de 2022. O imposto é estadual: a cor é a mesma no estado inteiro.",
               "ICMS (sales tax) each state government collected in 2025, divided by 2022 residents. It is a state tax: the whole state has one colour."),
              ("Já sem restituições e sem o imposto dispensado por incentivos, mas antes de repassar a parte dos municípios e do Fundeb. Não existe arrecadação de ICMS por município.",
               "Net of refunds and of tax waived by incentives, but before passing on the shares of the municipalities and of Fundeb. There is no municipal figure for ICMS.")),
        _lens("federal_money", "prosperity", ("Dinheiro federal recebido", "Federal money received"), "🏛️", _ratio("federal_money", "population"), "brl",
              ("reais por habitante por ano", "reais per resident a year"), BLUE, "neutral", "federal_transfers", "2024–2025",
              ("Repasses federais à prefeitura e Bolsa Família em 2025, mais os benefícios do INSS pagos em 2024, divididos pelos habitantes de 2022.",
               "Federal payments to the town hall and Bolsa Família in 2025, plus INSS benefits paid in 2024, divided by 2022 residents."),
              ("Não é todo o gasto federal: salários, compras e obras da própria União e o que vai para o governo do estado ficam fora. A maior parte é aposentadoria, por isso lugares com mais idosos recebem mais. O INSS conta onde o benefício é pago.",
               "It is not all federal spending: the federal government's own salaries, purchases and works, and what goes to the state government, are left out. Most of it is pensions, so places with more elderly people receive more. INSS counts where the benefit is paid."), scale="log"),
        _lens("fiscal_return", "prosperity", ("Saldo com a União", "Balance with the federal government"), "⚖️", {"kind": "muni", "col": "fiscal_return"}, "float",
              ("reais que voltam ao estado por real pago", "reais back to the state per real paid"), DIVERGING, "neutral", "federal_transfers", "2024–2025",
              ("Dinheiro federal que chegou ao estado (governo, prefeituras, INSS e Bolsa Família) dividido pelos tributos federais pagos nele. Laranja: recebe mais do que paga. Azul: paga mais do que recebe. A cor é a mesma no estado inteiro.",
               "Federal money that reached the state (its government, town halls, INSS and Bolsa Família) divided by the federal taxes paid in it. Orange: it receives more than it pays. Blue: it pays more than it receives. The whole state has one colour."),
              ("Não mede quem sustenta quem: o tributo conta na sede da empresa, e não onde ela vende, por isso São Paulo, Rio de Janeiro e sobretudo o Distrito Federal parecem pagar mais. Salários, compras, obras e juros da União ficam fora. No Brasil inteiro voltam menos de R$ 1 por real, porque parte paga a própria União.",
               "It does not measure who supports whom: tax counts at the company's head office, not where it sells, so São Paulo, Rio de Janeiro and above all the Federal District seem to pay more. The federal government's salaries, purchases, works and interest are left out. In Brazil as a whole less than R$1 comes back per real, because part pays for the federal government itself."),
              scale="log", center=1),
        _lens("exports", "prosperity", ("Exportações", "Exports"), "🚢", _ratio("exports", "population"), "int",
              ("dólares por habitante em 2025", "US dollars per resident in 2025"), TEAL, "neutral", "comex_muni", 2025,
              ("Valor exportado em 2025 pelas empresas do município, dividido pelos habitantes de 2022 (MDIC, Comex Stat).", "Value exported in 2025 by the municipality's companies, divided by 2022 residents (MDIC, Comex Stat)."),
              ("Conta no endereço da empresa exportadora, e não onde o produto foi colhido ou fabricado. Por isso cidades com porto ou sede de empresa aparecem com mais do que produzem. A cor mais escura inclui quem não exportou nada.",
               "It counts at the exporting company's address, not where the goods were grown or made. So towns with a port or a head office show more than they produce. The darkest colour includes places that exported nothing."), scale="log"),
        _lens("rural_credit", "prosperity", ("Crédito rural", "Rural credit"), "🚜", _ratio("rural_credit", "population"), "brl",
              ("reais por habitante em 2025", "reais per resident in 2025"), GREEN, "neutral", "sicor", 2025,
              ("Contratos de crédito rural assinados em 2025 (Banco Central, SICOR), divididos pelos habitantes de 2022. Soma custeio, investimento, venda e industrialização.",
               "Rural credit contracts signed in 2025 (Central Bank, SICOR), divided by 2022 residents. It adds running costs, investment, selling and processing."),
              ("Conta onde fica o empreendimento. Contratos de cooperativas e indústrias, muito grandes, aparecem na cidade delas. É o valor contratado, e não o que já foi liberado.",
               "It counts where the project is. The very large contracts of cooperatives and factories show in their town. It is the value contracted, not what was already released."), scale="log"),
        _lens("poverty", "prosperity", ("Pobreza", "Poverty"), "🥣", _ratio("poor", "income_base"), "pct",
              ("dos moradores com até meio salário mínimo por pessoa", "of residents on up to half a minimum wage per person"), PURPLE, "bad", "sidra", 2022,
              ("Moradores de domicílios com renda de até meio salário mínimo por pessoa (R$ 606 por mês em 2022), inclusive sem renda (IBGE, Censo 2022).",
               "Residents of homes with an income of up to half a minimum wage per person (R$606 a month in 2022), including none (IBGE, 2022 census)."),
              ("É a linha usada para entrar no CadÚnico, e não uma linha oficial de pobreza. É a renda declarada num só mês e não desconta o custo de vida, que é maior nas grandes cidades.",
               "It is the line for joining the federal social register (CadÚnico), not an official poverty line. It is the income declared for a single month and ignores the cost of living, which is higher in big cities.")),
        _lens("own_taxes", "prosperity", ("Impostos municipais", "Municipal taxes"), "🏠", _ratio(list(OWN_TAXES), "population"), "brl",
              ("reais por habitante em 2025", "reais per resident in 2025"), GOLD, "neutral", "siconfi", 2025,
              ("IPTU, ISS e ITBI que a prefeitura arrecadou em 2025, divididos pelos habitantes de 2022.", "IPTU (property), ISS (services) and ITBI (property sales) taxes the town hall collected in 2025, divided by 2022 residents."),
              ("Já sem restituições e descontos. Município sem contas utilizáveis no Tesouro (não entregues ou com erro) fica sem valor, e não com zero. Cidades de praia arrecadam muito de quem tem casa ali e mora em outro lugar.",
               "Net of refunds and discounts. A municipality without usable accounts at the National Treasury (not sent, or wrong) has no value, not zero. Beach towns collect much from people who own a house there and live elsewhere."), scale="log"),
        _lens("federal_taxes", "prosperity", ("Tributos federais", "Federal taxes"), "🏛️", _ratio("federal_tax", "population"), "brl",
              ("reais por habitante em 2025", "reais per resident in 2025"), BLUE, "neutral", "receita", 2025,
              ("Impostos e contribuições federais pagos em 2025, inclusive a previdência, divididos pelos habitantes de 2022.", "Federal taxes and contributions paid in 2025, social security included, divided by 2022 residents."),
              ("Conta onde o tributo foi pago, em geral a sede da empresa, e não onde ela produz ou vende. Por isso Brasília, São Paulo e Osasco, com sedes de bancos e estatais, ficam muito acima do resto.",
               "It counts where the tax was paid, usually the company's head office, not where it produces or sells. That is why Brasília, São Paulo and Osasco, home to banks and state companies, stand far above the rest."), scale="log"),
        _lens("town_payroll", "prosperity", ("Folha da prefeitura", "Town hall payroll"), "🧾", _ratio("town_payroll", "population"), "brl",
              ("reais por habitante em 2025", "reais per resident in 2025"), BLUE, "neutral", "siconfi_payroll", 2025,
              ("Gasto do município com quem está na ativa em 2025, dividido pelos habitantes de 2022. Aposentadorias e pensões ficam fora.", "The municipality's spending on people at work in 2025, divided by 2022 residents. Retirement and survivors' pensions are left out."),
              ("Município muito pequeno gasta mais por habitante, porque toda prefeitura precisa de um mínimo de gente. Não inclui empresas contratadas. Sem contas utilizáveis no Tesouro, fica sem valor. Brasília não tem prefeitura.",
               "Very small municipalities spend more per resident, because every town hall needs a minimum of people. Contracted companies are not included. Without usable accounts at the National Treasury there is no value. Brasília has no town hall."), scale="log"),
        _lens("town_staff", "prosperity", ("Servidores da prefeitura", "Town hall staff"), "🧑‍💼", _ratio("town_staff", "population", 1000), "float",
              ("servidores por mil habitantes em 2025", "staff per thousand residents in 2025"), GREEN, "neutral", "munic", 2025,
              ("Pessoas que trabalham para a prefeitura, suas autarquias e fundações, com qualquer vínculo, para cada mil habitantes de 2022.", "People working for the town hall, its agencies and foundations, under any tie, per thousand residents of 2022."),
              ("É a resposta da própria prefeitura ao IBGE e inclui estagiários. Uma prefeitura que contrata empresas ou organizações para tocar escolas e hospitais aparece com menos gente. A Câmara Municipal fica fora.",
               "It is the town hall's own answer to IBGE and includes interns. A town hall that hires companies or organisations to run schools and hospitals shows fewer people. The council is left out.")),
        _lens("credit", "prosperity", ("Nota de crédito", "Credit grade"), "🏅", {"kind": "muni", "col": "credit_grade", "peopled": True}, "category",
              ("nota do Tesouro para a prefeitura", "Treasury's grade for the town hall"), None, "neutral", "capag", 2025,
              ("Capacidade de pagamento (Capag) do município principal do hexágono, calculada pelo Tesouro Nacional sobre as contas de 2025: dívida, sobra de receita e dinheiro em caixa. Com A ou B, a União pode ser fiadora de um empréstimo; com C ou D, não.",
               "Ability to pay (Capag) of the hex's main municipality, worked out by the National Treasury from the 2025 accounts: debt, revenue left over and cash. With A or B, the federal government may back a loan; with C or D, it may not."),
              ("Prévia de setembro de 2026, que não obriga o Tesouro. Sem cor: sem nota, por contas incompletas, erradas ou não entregues, o que não quer dizer nota ruim. Brasília aparece com a nota do Distrito Federal.",
               "Preview of September 2026, which does not bind the Treasury. No colour: no grade, because the accounts are incomplete, wrong or were not sent, which does not mean a bad one. Brasília shows the Federal District's grade."),
              categories=_cats(CREDIT_CATS)),
        _lens("jobs_balance", "prosperity", ("Empregos criados e perdidos", "Jobs created and lost"), "💼", _ratio("jobs_net", "population", 1000), "float",
              ("vagas com carteira por mil habitantes em 12 meses", "formal jobs per 1,000 residents in 12 months"), DIVERGING, "neutral", "caged", 2026,
              ("Admissões menos desligamentos com carteira assinada de novembro de 2025 a outubro de 2026, por mil habitantes de 2022. Azul: perdeu empregos. Laranja: criou.",
               "Hirings minus separations under a formal contract from November 2025 to October 2026, per 1,000 residents of 2022. Blue: lost jobs. Orange: created them."),
              ("O emprego conta no município do empregador. Em cidades pequenas, uma só empresa que abre ou fecha muda a cor. Não inclui trabalho sem carteira nem servidores estatutários.",
               "A job counts in the employer's municipality. In small towns, a single company opening or closing changes the colour. Informal work and tenured civil servants are not included."), center=0),
        _lens("amendments", "prosperity", ("Emendas parlamentares", "Budget amendments"), "✉️", _ratio("amendments", "population"), "brl",
              ("reais por habitante em 2025", "reais per resident in 2025"), PURPLE, "neutral", "amendments", 2025,
              ("Dinheiro que deputados e senadores destinaram no orçamento federal e que foi pago à prefeitura ou a fundos municipais em 2025, dividido pelos habitantes de 2022.",
               "Money that members of Congress steered in the federal budget and that was paid to the town hall or to municipal funds in 2025, divided by 2022 residents."),
              ("O valor muda com a política e com o ano eleitoral. Cidades pequenas recebem muito por habitante; as grandes, pouco. Não inclui o que foi pago ao governo do estado, a entidades e a empresas.",
               "The amount changes with politics and with election years. Small towns receive much per resident; big cities, little. What was paid to the state government, non-profits and companies is not included."), scale="log"),
        _lens("degree", "knowledge", ("Ensino superior", "Degrees"), "🎓", _ratio("degree", "adults25"), "pct",
              ("dos adultos de 25 anos ou mais", "of adults aged 25 and over"), BLUE, "good", "sidra", 2022,
              ("Adultos de 25 anos ou mais com ensino superior completo (Censo 2022).", "Adults aged 25 and over with a completed degree (2022 census).")),
        _lens("literacy", "knowledge", ("Alfabetização", "Literacy"), "📖", _ratio("literate", "pop15"), "pct",
              ("das pessoas de 15 anos ou mais", "of people aged 15 and over"), TEAL, "good", "sidra", 2022,
              ("Pessoas de 15 anos ou mais que sabem ler e escrever (Censo 2022).", "People aged 15 and over who can read and write (2022 census).")),
        _lens("ideb", "knowledge", ("Ideb, 1º ao 5º ano", "Ideb, years 1 to 5"), "🏫", {"kind": "mean", "col": "ideb_early", "by": "population"}, "float",
              ("nota de 0 a 10", "score from 0 to 10"), GREEN, "good", "ideb", 2025,
              ("Nota das escolas públicas nos anos iniciais do ensino fundamental. Junta a taxa de aprovação e as provas de português e matemática do Saeb.",
               "Score of public schools in the first five years of primary education. It combines the pass rate with the Saeb Portuguese and mathematics tests."),
              ("Quando o hexágono reúne vários municípios, mostra a média das notas ponderada pela população: uma aproximação. Município sem nota publicada fica de fora.",
               "Where a hex holds several municipalities, it shows the population-weighted mean of their scores: an approximation. Municipalities without a published score are left out.")),
        _lens("child_literacy", "knowledge", ("Crianças alfabetizadas", "Children who can read"), "✏️", {"kind": "mean", "col": "child_literacy", "by": "population"}, "float",
              ("% dos alunos do 2º ano", "% of second-year pupils"), GREEN, "good", "child_literacy", 2025,
              ("Alunos do 2º ano do ensino fundamental que leem e escrevem no nível esperado, nas escolas municipais (INEP, Indicador Criança Alfabetizada).",
               "Second-year pupils who read and write at the expected level, in municipal schools (INEP, Literate Child Indicator)."),
              ("Quando o hexágono reúne vários municípios, mostra a média ponderada pela população: uma aproximação. Município sem resultado publicado fica de fora.",
               "Where a hex holds several municipalities, it shows the population-weighted mean: an approximation. Municipalities without a published result are left out.")),
        _lens("dropout", "knowledge", ("Abandono escolar", "School dropout"), "🎒", {"kind": "mean", "col": "dropout", "by": "age_15"}, "float",
              ("% dos alunos do ensino médio", "% of secondary pupils"), RED, "bad", "inep_flow", 2025,
              ("Alunos do ensino médio que deixaram de frequentar a escola antes do fim de 2025, em escolas públicas e particulares (INEP).",
               "Secondary pupils who stopped attending school before the end of 2025, in public and private schools (INEP)."),
              ("Não conta quem terminou o ano e não se matriculou no seguinte. Em municípios com poucos alunos, um só caso muda muito a taxa. Quando o hexágono reúne vários municípios, é a média ponderada pelos jovens de 15 a 19 anos.",
               "It leaves out those who finished the year and did not enrol for the next. Where there are few pupils a single case changes the rate a lot. Where a hex holds several municipalities, it is the mean weighted by residents aged 15 to 19.")),
        _lens("full_time", "knowledge", ("Alunos em tempo integral", "Full-time pupils"), "🕓", _ratio("full_time_public", "enrol_public"), "pct",
              ("dos alunos de escolas públicas", "of public school pupils"), GREEN, "good", "school_census", 2025,
              ("Matrículas com 7 horas por dia ou mais nas escolas públicas de educação básica, da creche ao ensino médio (INEP, Censo Escolar).",
               "Enrolments with 7 hours a day or more in public basic-education schools, from nursery to secondary (INEP, School Census)."),
              ("Conta onde fica a escola, não onde o aluno mora. Mede o tempo de aula e atividades, não a qualidade.", "Counted where the school is, not where the pupil lives. It measures hours of lessons and activities, not quality.")),
        _lens("schools_offline", "knowledge", ("Escolas sem internet", "Schools without internet"), "📵", _ratio("schools_offline", "public_schools"), "pct",
              ("das escolas públicas", "of public schools"), RED, "bad", "school_census", 2025,
              ("Escolas públicas que declararam não ter internet (INEP, Censo Escolar).", "Public schools that declared they have no internet (INEP, School Census)."),
              ("Conta escolas, não alunos: uma escola rural de 20 alunos pesa como uma de mil. Ter internet não diz se ela é boa nem se chega à sala de aula.",
               "It counts schools, not pupils: a rural school of 20 weighs as much as one of a thousand. Having internet does not say whether it is good or reaches the classroom.")),
        _lens("internet", "knowledge", ("Internet em casa", "Home internet"), "📡", _ratio("internet", "net_homes"), "pct",
              ("dos domicílios", "of homes"), PURPLE, "good", "sidra", 2022,
              ("Domicílios com acesso à internet (Censo 2022).", "Homes with internet access (2022 census).")),
        _lens("mobile_5g", "knowledge", ("Cobertura 5G", "5G coverage"), "📶", _ratio("net_5g", "population"), "pct",
              ("dos moradores", "of residents"), BLUE, "good", "anatel", 2026,
              ("Moradores que vivem onde pelo menos uma operadora oferece 5G, em setembro de 2026 (Anatel, sobre a população de 2022).",
               "Residents who live where at least one operator offers 5G, in September 2026 (Anatel, on the 2022 population)."),
              ("É a previsão de um modelo de propagação, não uma medição do sinal nem da velocidade. Zero é um valor real: o 5G ainda não chegou a quase metade dos municípios.",
               "It is the prediction of a propagation model, not a measurement of signal or speed. Zero is a real value: 5G has not reached almost half of the municipalities.")),
        _lens("sewage", "life", ("Rede de esgoto", "Sewerage"), "🚰", _ratio("sewage", "households"), "pct",
              ("dos domicílios", "of homes"), TEAL, "good", "sidra", 2022,
              ("Domicílios ligados à rede de esgoto ou de água da chuva, direto ou por fossa (Censo 2022).",
               "Homes connected to the sewer or storm-water network, directly or through a septic tank (2022 census)."),
              ("Mostra a coleta, segundo os moradores. O tratamento está na lente Esgoto tratado.", "It shows collection, as residents answered. Treatment is in the Sewage treated lens.")),
        _lens("sewage_treated", "life", ("Esgoto tratado", "Sewage treated"), "🧪", _ratio("sewage_treated", "water_used"), "pct",
              ("do esgoto gerado", "of the sewage produced"), TEAL, "good", "sinisa", 2025,
              ("Volume de esgoto tratado sobre a água consumida, que o Ministério das Cidades toma como o esgoto gerado (Sinisa 2026, ano de 2025).",
               "Volume of sewage treated over the water consumed, which the Ministry of Cities takes as the sewage produced (Sinisa 2026, year 2025)."),
              ("Declarado pelas empresas e prefeituras. Pode passar de 100%, porque a rede também recebe chuva e água de poço: a escala para em 100%. Acima de 120% o número foi descartado. Zero: a prefeitura declarou não ter rede pública. Sem cor: sem resposta ou sem número utilizável.",
               "Declared by the companies and city halls. It can pass 100%, because sewers also take in rain and well water: the scale stops at 100%. Above 120% the figure was dropped. Zero: the city hall declared it has no public network. No colour: no answer or no usable figure."), cap=1),
        _lens("water_loss", "life", ("Água perdida", "Water lost"), "💧", _ratio("water_lost", "water_in"), "pct",
              ("da água produzida ou comprada", "of the water produced or bought"), RED, "bad", "sinisa", 2025,
              ("Água que entrou no sistema e não foi consumida nem usada em serviços públicos: vazamentos, ligações clandestinas e erros de medição. Cálculo do Ministério das Cidades (Sinisa 2026, ano de 2025).",
               "Water that entered the system and was neither consumed nor used in public services: leaks, illegal connections and metering errors. The Ministry of Cities' calculation (Sinisa 2026, year 2025)."),
              ("Declarado pelas empresas e prefeituras. Sem cor: sem resposta, com número impossível, ou onde mais de 20% da água é vendida a outros municípios, o que faz a perda parecer quase nula.",
               "Declared by the companies and city halls. No colour: no answer, an impossible figure, or a place that sells over 20% of its water to other municipalities, which makes the loss look close to nothing.")),
        _lens("favela", "life", ("Moradores de favelas", "Residents of favelas"), "🏚️", _ratio("favela", "population"), "pct",
              ("dos moradores", "of residents"), PURPLE, "neutral", "census_city", 2022,
              ("Moradores de favelas e comunidades urbanas, como o IBGE as delimitou no Censo 2022.", "Residents of favelas and urban communities, as IBGE mapped them in the 2022 census."),
              ("Zero: o IBGE não encontrou nenhuma no município. Moradia precária fora dessas áreas não aparece.", "Zero: IBGE found none in the municipality. Poor housing outside these areas does not show.")),
        _lens("commute", "life", ("Mais de 1 hora até o trabalho", "Over 1 hour to work"), "🚌", _ratio("commute_long", "commuters"), "pct",
              ("de quem trabalha fora de casa", "of people who work outside the home"), RED, "bad", "sidra", 2022,
              ("Moradores que costumam levar mais de uma hora de casa até o trabalho principal (Censo 2022).", "Residents who usually take over an hour from home to their main job (2022 census).")),
        _lens("beds", "health", ("Leitos hospitalares", "Hospital beds"), "🛏️", _ratio("beds", "population", 1000), "float",
              ("por mil habitantes", "per 1,000 residents"), GREEN, "good", "cnes", None,
              ("Leitos de internação registrados no CNES (novembro de 2026) a cada mil habitantes.", "Inpatient beds registered in CNES (November 2026) per 1,000 residents."),
              ("Muitos municípios usam os hospitais da cidade vizinha.", "Many municipalities rely on hospitals in a neighbouring city.")),
        _lens("infant_mortality", "health", ("Mortalidade infantil", "Infant mortality"), "👶", _ratio("infant_deaths", "births", 1000), "float",
              ("mortes antes de 1 ano por mil nascidos vivos", "deaths under one year per 1,000 live births"), RED, "bad", "infant", "2023–2025",
              ("Mortes de crianças com menos de 1 ano a cada mil nascidos vivos, pelo município em que moravam, de 2023 a 2025.",
               "Deaths of children under one per 1,000 live births, by the municipality where they lived, 2023 to 2025."),
              ("Em municípios pequenos, um só caso muda muito a taxa. Mortes e nascimentos que não foram registrados ficam de fora.",
               "In small municipalities a single case changes the rate a lot. Deaths and births that were not registered are missing.")),
        _lens("doctors", "health", ("Médicos", "Doctors"), "🩺", _ratio("doctors", "population", 1000), "float",
              ("por mil habitantes", "per 1,000 residents"), BLUE, "good", "doctors", 2026,
              ("Médicos registrados no CNES em novembro de 2026 a cada mil habitantes de 2022.", "Doctors registered in CNES in November 2026 per 1,000 residents of 2022."),
              ("Cada médico conta em um só município, mesmo que trabalhe em vários: cidades pequenas atendidas por médicos de fora aparecem com menos do que têm. Inclui rede pública e privada.",
               "Each doctor counts in one municipality only, even when working in several: small towns served by doctors from elsewhere show fewer than they have. Public and private care are included.")),
        _lens("dengue", "health", ("Dengue", "Dengue"), "🦟", _ratio([f"dengue_{y}" for y in DENGUE_YEARS], "population", 1e5 / len(DENGUE_YEARS)), "int",
              ("casos prováveis por 100 mil habitantes por ano", "probable cases per 100,000 residents per year"), GOLD, "bad", "dengue", "2024–2025",
              ("Casos prováveis de dengue notificados, pelo município em que a pessoa morava, média anual de 2024 e 2025.", "Probable dengue cases reported, by the municipality where the person lived, yearly average of 2024 and 2025."),
              ("2024 teve a maior epidemia já registrada no país, o que eleva a média. Lugares que testam e notificam mais também mostram mais casos.",
               "2024 had the largest epidemic ever recorded in the country, which raises the average. Places that test and report more also show more cases."), scale="log"),
        _lens("violent_deaths", "life", ("Mortes violentas", "Violent deaths"), "🕯️", _ratio("violent_deaths", "population", PER_YEAR), "float",
              ("por 100 mil habitantes por ano", "per 100,000 residents per year"), RED, "bad", "sinesp", "2023–2025",
              ("Vítimas de homicídio, feminicídio, latrocínio e lesão corporal seguida de morte registradas pelas polícias, média anual de 2023 a 2025.",
               "Victims of homicide, femicide, and robbery or assault ending in death recorded by the police, yearly average of 2023 to 2025."),
              ("Em municípios pequenos, um só caso muda muito a taxa. Não inclui mortes causadas por policiais, publicadas só por estado, nem mortes de intenção indeterminada, que têm lente própria.",
               "In small municipalities a single case changes the rate a lot. It leaves out killings by the police, published by state only, and deaths of undetermined intent, which have their own lens.")),
        _lens("undetermined_deaths", "life", ("Intenção indeterminada", "Undetermined intent"), "❔", _ratio("undetermined_deaths", "population", PER_YEAR), "float",
              ("mortes por 100 mil habitantes por ano", "deaths per 100,000 residents per year"), PURPLE, "neutral", "sim", "2023–2025",
              ("Mortes por causa externa em que não se apurou se foi acidente, suicídio ou agressão, pelo município em que a pessoa morava, média anual de 2023 a 2025.",
               "Deaths from external causes where it was not established whether they were an accident, suicide or assault, by the municipality where the person lived, yearly average of 2023 to 2025."),
              ("Uma taxa alta indica investigação ou registro incompletos. Parte dessas mortes pode ser homicídio: nesses lugares, leia a lente de mortes violentas com cautela.",
               "A high rate points to incomplete investigation or recording. Some of these deaths may be homicides: in such places, read the violent deaths lens with care.")),
        _lens("transport_deaths", "life", ("Mortes no trânsito", "Traffic deaths"), "🚧", _ratio("transport_deaths", "population", PER_YEAR), "float",
              ("por 100 mil habitantes por ano", "per 100,000 residents per year"), RED, "bad", "sim", "2023–2025",
              ("Mortes em acidentes de transporte, pelo município em que a pessoa morava, média anual de 2023 a 2025.", "Deaths in transport accidents, by the municipality where the person lived, yearly average of 2023 to 2025."),
              ("Mostra onde as vítimas moravam, e não os trechos perigosos. Onde há muitas mortes de intenção indeterminada, como em São Paulo, a taxa pode sair baixa demais. Em municípios pequenos, um só caso muda muito a taxa.",
               "It shows where the victims lived, not the dangerous stretches of road. Where many deaths are of undetermined intent, as in São Paulo, the rate may be too low. In small municipalities a single case changes the rate a lot.")),
        _lens("crashes", "life", ("Acidentes em rodovias federais", "Crashes on federal highways"), "🛣️", _ratio("crashes", "area_km2", 100, w="area"), "float",
              ("acidentes por 100 km² em 2025", "crashes per 100 km² in 2025"), GOLD, "bad", "prf", 2025,
              ("Acidentes registrados pela Polícia Rodoviária Federal em 2025, por 100 km² do município em que aconteceram.",
               "Crashes recorded by the federal highway police in 2025, per 100 km² of the municipality where they happened."),
              ("Só rodovias federais: a cor mais escura inclui municípios sem nenhuma. Ruas e rodovias estaduais ficam fora. Mostra também onde passa mais gente, e não só onde a estrada é pior.",
               "Federal highways only: the darkest colour includes municipalities without one. Streets and state roads are left out. It also shows where more people drive, not only where the road is worse."), scale="log"),
        _lens("women_violence", "life", ("Violência contra a mulher", "Violence against women"), "🟣", _ratio("women_violence", "women", 10_000), "float",
              ("notificações por 10 mil mulheres em 2025", "notifications per 10,000 women in 2025"), PURPLE, "neutral", "women_violence", 2025,
              ("Casos de violência contra mulheres de todas as idades notificados por serviços de saúde em 2025, sem os autoprovocados, pelo município em que elas moravam.",
               "Cases of violence against women of all ages notified by health services in 2025, without self-harm, by the municipality where they lived."),
              ("Mais notificações podem querer dizer mais violência ou uma rede de saúde que registra melhor. Valor baixo não quer dizer lugar seguro. Dado de 2025 ainda sujeito a revisão.",
               "More notifications can mean more violence or a health service that records better. A low value does not mean a safe place. The 2025 figures are still subject to revision.")),
        _lens("outages", "life", ("Quedas de energia", "Power cuts"), "🔌", {"kind": "mean", "col": "outage_hours", "by": "population"}, "float",
              ("horas sem energia por cliente em 2025", "hours without power per customer in 2025"), RED, "bad", "aneel_outages", 2025,
              ("Horas que cada cliente ficou sem energia em 2025, em média, no indicador oficial da ANEEL (DEC). Ficam fora as quedas em temporais e outras emergências.",
               "Hours each customer went without power in 2025, on average, in ANEEL's official indicator (DEC). Cuts in storms and other emergencies are left out."),
              ("A distribuidora mede por rede, que não segue a divisa dos municípios: vizinhos da mesma rede têm o mesmo valor. Lugares sem ligação à rede não entram na conta.",
               "Distributors measure by network, which does not follow municipal borders: neighbours on the same network have the same value. Places without a connection are not in the figure."), scale="log"),
        _lens("prison_crowding", "life", ("Lotação dos presídios", "Prison crowding"), "🔒", {"kind": "muni", "col": "prison_crowding"}, "int",
              ("presos para cada 100 vagas no estado, fim de 2025", "prisoners per 100 places in the state, end of 2025"), RED, "bad", "sisdepen", 2025,
              ("Presos divididos pelas vagas de todos os presídios do estado. Acima de 100, há mais presos do que vagas. A cor é a mesma no estado inteiro, porque quem administra os presídios é o governo estadual.",
               "Prisoners divided by the places in all prisons of the state. Above 100 there are more prisoners than places. The whole state has one colour, because the state government runs the prisons."),
              ("Vagas e presos são declarados por cada unidade. Inclui as cinco penitenciárias federais e deixa fora a prisão domiciliar. Para ver cada município, ligue a camada Presídios.",
               "Places and prisoners are declared by each prison. The five federal prisons are included and house arrest is left out. To see each municipality, turn on the Prisons layer.")),
        _lens("judge_pay", "politics", ("Salário dos juízes", "Judges' pay"), "⚖️", {"kind": "muni", "col": "judge_pay"}, "brl",
              ("reais por mês, média de 2025, com o que é pago além do salário", "reais a month, average of 2025, with what is paid on top of the salary"), PURPLE, "neutral", "dadosjusbr", 2025,
              ("Média mensal por juiz do Tribunal de Justiça do estado: salário-base mais tudo o que é pago além dele. A cor é a mesma no estado inteiro, porque o tribunal é do estado.",
               "Monthly average per judge of the state's court: base pay plus everything paid on top of it. The whole state has one colour, because the court belongs to the state."),
              ("O salário-base muda pouco entre os estados: a diferença está no que vem além dele. Nem tudo ali é penduricalho: entram o 13º, as férias e os atrasados. O painel do estado separa os tipos. São valores brutos. Roraima e Piauí ficam sem cor, porque a fonte tem meses com erro.",
               "Base pay changes little between states: the difference is in what comes on top. Not all of that is a perk: it includes the 13th salary, holidays and back pay. The state panel shows the types. Amounts are before deductions. Roraima and Piauí have no colour, because the source has wrong months.")),
        _lens("president", "politics", ("Presidente, 2º turno", "President, runoff"), "🗳️", _ratio("pres_13", ["pres_13", "pres_22"]), "pct",
              ("dos votos válidos em Lula; o restante em Flávio Bolsonaro", "of valid votes for Lula; the rest for Flávio Bolsonaro"), DIVERGING, "neutral", "tse", 2026,
              ("Votos válidos no 2º turno para presidente em 2026. Laranja: mais votos para Lula (PT). Azul: mais votos para Flávio Bolsonaro (PL). Quanto mais forte a cor, maior a diferença.",
               "Valid votes in the 2026 presidential runoff. Orange: more votes for Lula (PT). Blue: more votes for Flávio Bolsonaro (PL). The stronger the colour, the wider the margin."),
              ("A cor mostra a proporção, não a quantidade de votos: hexágonos grandes e vazios pesam pouco no resultado.",
               "The colour shows the proportion, not the number of votes: large, empty hexes weigh little in the result."), center=0.5),
        _lens("turnout", "politics", ("Comparecimento às urnas", "Voter turnout"), "✅", _ratio("turnout", "voters"), "pct",
              ("dos eleitores aptos", "of registered voters"), PURPLE, "neutral", "tse", 2026,
              ("Eleitores que votaram no 2º turno para presidente em 2026, incluindo votos brancos e nulos.",
               "Registered voters who voted in the 2026 presidential runoff, blank and spoiled ballots included."),
              ("O cadastro ainda conta quem se mudou ou morreu e não foi retirado, o que reduz a taxa em alguns lugares.",
               "The register still counts people who moved or died and were not removed, which lowers the rate in some places.")),
        _lens("governor", "politics", ("Governador", "Governor"), "🏛️", {"kind": "muni", "col": "gov_lead", "peopled": True}, "category",
              ("partido do candidato mais votado", "party of the leading candidate"), None, "neutral", "tse_votes", 2026,
              ("Partido do candidato a governador mais votado no município principal do hexágono, no turno que decidiu a eleição de 2026 em cada estado. Quanto mais forte a cor, maior a parcela dos votos válidos.",
               "Party of the most voted candidate for governor in the hex's main municipality, in the round that decided the 2026 election in each state. The stronger the colour, the larger the share of valid votes."),
              ("Mostra quem ganhou em cada lugar, não quem foi eleito no estado. As cores só separam os partidos: não são as oficiais.",
               "It shows who led in each place, not who won the state. The colours only tell the parties apart: they are not official."),
              categories=_cats(PARTY_CATS), strength="gov_share"),
        _lens("deputies", "politics", ("Deputado federal", "Federal deputy"), "🏛️", {"kind": "muni", "col": "fed_lead", "peopled": True}, "category",
              ("partido mais votado", "leading party"), None, "neutral", "tse_votes", 2026,
              ("Partido com mais votos para deputado federal em 2026 no município principal do hexágono, somando candidatos e legenda. Quanto mais forte a cor, maior a parcela dos votos válidos.",
               "Party with the most votes for federal deputy in 2026 in the hex's main municipality, candidates and party votes added up. The stronger the colour, the larger the share of valid votes."),
              ("Com 28 partidos na disputa, o primeiro costuma ter pouco mais de um terço dos votos: liderar aqui raramente é ter maioria. As cores só separam os partidos: não são as oficiais.",
               "With 28 parties running, the first usually has little more than a third of the votes: leading here is rarely a majority. The colours only tell the parties apart: they are not official."),
              categories=_cats(PARTY_CATS), strength="fed_share"),
        _lens("gov_votes", "politics", ("Votos com o governo", "Votes with the government"), "🤝", {"kind": "muni", "col": "gov_votes"}, "pct",
              ("dos votos dos deputados do estado, de 2023 a 2026", "of votes by the state's deputies, 2023 to 2026"), PURPLE, "neutral", "camara_votes", "2023–2026",
              ("Parcela dos votos dos deputados federais de cada estado iguais ao que o governo pediu no plenário da Câmara. Conta só votações disputadas: aquelas em que o lado perdedor teve ao menos 10% dos votos. A cor é a mesma no estado inteiro.",
               "Share of votes by each state's federal deputies that matched what the government asked for on the Chamber's floor. It counts only contested roll calls: those in which the losing side had at least 10% of the votes. The whole state has one colour."),
              ("É a relação dos deputados de 2023 a 2026 com o governo daquele período. Não prevê como o Congresso eleito em 2026 vai votar com o próximo governo. Faltas não contam.",
               "It is how the deputies of 2023 to 2026 related to the government of that time. It does not predict how the Congress elected in 2026 will vote with the next government. Absences are not counted.")),
        _lens("approval", "politics", ("Aprovação do governo", "Approval of the government"), "👍", {"kind": "muni", "col": "approval"}, "pct",
              ("dos eleitores do estado, em dezembro de 2026", "of the state's voters, in December 2026"), DIVERGING, "neutral", "approval_poll", 2026,
              ("Parcela dos entrevistados em cada estado que aprova o governo federal, em pesquisa Genial/Quaest de 16 a 20 de dezembro de 2026. No Brasil, 47% aprovam e 45% desaprovam. A cor é a mesma no estado inteiro.",
               "Share of people interviewed in each state who approve of the federal government, in a Genial/Quaest poll of 16 to 20 December 2026. In Brazil, 47% approve and 45% disapprove. The whole state has one colour."),
              ("Pesquisa privada, com margem de 2 a 3 pontos: diferenças pequenas entre estados podem ser acaso. Foi feita antes da posse e não prevê o próximo governo.",
               "A private poll with a margin of 2 to 3 points: small differences between states may be chance. It was taken before the inauguration and does not predict the next government."), center=0.5),
        _lens("religion", "faith", ("Religião", "Religion"), "🕯️", {"kind": "largest", "cols": [r[1] for r in RELIGIONS]}, "category",
              ("grupo mais numeroso", "largest group"), None, "neutral", "sidra", 2022,
              ("Grupo religioso mais numeroso entre os moradores de 10 anos ou mais, segundo a declaração feita ao Censo 2022.",
               "Largest religious group among residents aged 10 and over, as declared to the 2022 census."),
              ("O mapa mostra só o maior grupo de cada lugar, que pode ter menos da metade dos moradores. As cores não indicam ordem.",
               "The map shows only the largest group in each place, which may be less than half of residents. Colours imply no order."), categories=_cats(RELIGIONS)),
        _lens("biome", "land", ("Biomas", "Biomes"), "🌿", {"kind": "cell", "path": "biome", "k": 1}, "category",
              ("bioma predominante", "main biome"), None, "neutral", "ibge_biomas", 2019,
              ("Bioma que ocupa a maior parte do hexágono (IBGE, 2019).", "Biome that covers most of the hex (IBGE, 2019)."),
              categories=[{"id": t["key"], "name": t["name"], "name_en": t["name_en"], "color": t["color"]} for t in biomes]),
        _lens("temperature", "land", ("Temperatura", "Temperature"), "🌡️", {"kind": "cell", "path": "climate.temp"}, "celsius",
              ("média do ano", "yearly mean"), HEAT, "neutral", "worldclim", "1970–2000",
              ("Temperatura média do ano no hexágono, de 1970 a 2000 (WorldClim). Junta dia e noite, verão e inverno.",
               "Mean temperature of the year in the hex, 1970 to 2000 (WorldClim). Day and night, summer and winter together."),
              ("É uma estimativa a partir de estações meteorológicas, menos segura onde elas são poucas, como na Amazônia. O período termina em 2000: hoje faz mais calor. O painel de um município usa a sede, que pode diferir da média do hexágono.",
               "An estimate from weather stations, less certain where they are few, as in the Amazon. The period ends in 2000: today is warmer. A municipality's panel uses its seat, which can differ from the hex average.")),
        _lens("rain", "land", ("Chuva", "Rain"), "🌧️", {"kind": "cell", "path": "climate.rain"}, "int",
              ("mm por ano", "mm per year"), WET, "neutral", "worldclim", "1970–2000",
              ("Chuva média por ano no hexágono, de 1970 a 2000 (WorldClim). Mil milímetros são mil litros por metro quadrado.",
               "Average rain per year in the hex, 1970 to 2000 (WorldClim). A thousand millimetres is a thousand litres per square metre."),
              ("É uma estimativa a partir de estações meteorológicas, menos segura onde elas são poucas, como na Amazônia. O total do ano não mostra a duração da seca.",
               "An estimate from weather stations, less certain where they are few, as in the Amazon. The yearly total does not show how long the dry season lasts.")),
        _lens("future_heat", "land", ("Calor em 2050", "Heat in 2050"), "🔥", {"kind": "mean", "col": "future_warm", "by": "area_km2", "w": "area"}, "float",
              ("°C a mais no mês mais quente", "°C more in the hottest month"), HEAT, "neutral", "worldclim_future", "2041–2060",
              ("Quanto devem subir as máximas do mês mais quente entre 1970–2000 e 2041–2060, num cenário intermediário de emissões (SSP2-4.5). Mediana de 24 modelos do clima global (WorldClim, CMIP6).",
               "How much the highs of the hottest month should rise from 1970–2000 to 2041–2060 under a middle emissions scenario (SSP2-4.5). Median of 24 global climate models (WorldClim, CMIP6)."),
              ("É uma projeção, e não uma previsão: depende de quanto o mundo vai emitir. Parte desse aquecimento já aconteceu desde 2000. Usa o valor da sede de cada município.",
               "It is a projection, not a forecast: it depends on how much the world emits. Part of this warming has already happened since 2000. It uses the value at each municipality's seat.")),
        _lens("future_rain", "land", ("Chuva em 2050", "Rain in 2050"), "🌦️", {"kind": "mean", "col": "future_rain", "by": "area_km2", "w": "area"}, "float",
              ("% de mudança na chuva do ano", "% change in the year's rain"), DIVERGING[::-1], "neutral", "worldclim_future", "2041–2060",
              ("Mudança da chuva do ano entre 1970–2000 e 2041–2060, num cenário intermediário de emissões (SSP2-4.5). Laranja: menos chuva. Azul: mais chuva. Mediana de 24 modelos do clima global (WorldClim, CMIP6).",
               "Change in the year's rain from 1970–2000 to 2041–2060 under a middle emissions scenario (SSP2-4.5). Orange: less rain. Blue: more rain. Median of 24 global climate models (WorldClim, CMIP6)."),
              ("A chuva é bem menos certa que o calor: em muitos lugares quase metade dos modelos aponta para o lado contrário. O painel de cada lugar diz quantos concordam. Com mais calor, a mesma chuva seca mais rápido.",
               "Rain is far less certain than heat: in many places nearly half of the models point the other way. Each place's panel says how many agree. With more heat, the same rain dries faster."), center=0),
        _lens("defence", "land", ("Defesa e fronteiras", "Defence and borders"), "🛡️", {"kind": "muni", "col": "defence"}, "category",
              ("situação do município", "the municipality's situation"), None, "neutral", "ibge_border", "2020–2024",
              ("Municípios da faixa de fronteira, com terras a até 150 km da linha (IBGE, 2024), cidades gêmeas e municípios com unidade das Forças Armadas.",
               "Municipalities of the border strip, with land within 150 km of the line (IBGE, 2024), twin cities, and municipalities with a unit of the armed forces."),
              ("A lista de unidades militares é parcial: são as 218 que participavam de um programa social do Ministério da Defesa em 2020. Município sem unidade na lista pode ter quartel. Na faixa, a lei exige aval federal para vender terras a estrangeiros, abrir estradas e minerar.",
               "The list of military units is partial: the 218 taking part in a social programme of the Ministry of Defence in 2020. A municipality with none on the list may have a barracks. Inside the strip, the law requires federal consent to sell land to foreigners, open roads and mine."),
              categories=_cats(DEFENCE_CATS)),
        _lens("natural", "land", ("Vegetação natural", "Natural vegetation"), "🌳", {"kind": "cell", "path": ["pct.forest", "pct.open", "pct.wetland"], "k": 0.01},
              "pct", ("da terra do hexágono", "of the hex's land"), GREEN, "neutral", "ibge_landcover", 2020,
              ("Florestas, campos, savanas e áreas úmidas em 2020 (IBGE, grade de 1 km).", "Forest, grassland, savanna and wetland in 2020 (IBGE, 1 km grid)."),
              ("Vegetação natural não quer dizer intocada: pode ter pasto, extração ou queimadas.",
               "Natural does not mean untouched: it can hold grazing, logging or fires.")),
        _lens("farmland", "land", ("Lavouras e pastos", "Farmland"), "🚜", {"kind": "cell", "path": ["pct.crop", "pct.pasture", "pct.mosaic", "pct.plantation"], "k": 0.01},
              "pct", ("da terra do hexágono", "of the hex's land"), GOLD, "neutral", "ibge_landcover", 2020,
              ("Lavouras, pastagens com manejo, florestas plantadas e mosaicos rurais em 2020 (IBGE, grade de 1 km).",
               "Crops, managed pasture, planted forest and rural mosaics in 2020 (IBGE, 1 km grid)."),
              ("Os mosaicos misturam pequenas lavouras, pastos e vegetação.", "Mosaics mix small fields, pasture and vegetation.")),
        _lens("loss", "land", ("Vegetação perdida", "Vegetation lost"), "🪓", {"kind": "cell", "path": "pct.loss", "k": 0.01}, "pct",
              ("da terra do hexágono", "of the hex's land"), RED, "bad", "ibge_landcover", 2020,
              ("Vegetação natural que existia em 2000 e já não existia em 2020 (IBGE, grade de 1 km).",
               "Natural vegetation that stood in 2000 and no longer did in 2020 (IBGE, 1 km grid).")),
        _lens("clearing", "land", ("Desmatamento recente", "Recent clearing"), "🌲", _ratio("cleared", "area_km2", w="area"), "pct",
              ("da área do município, 2021 a 2025", "of the municipality's area, 2021 to 2025"), RED, "bad", "prodes", "2021–2025",
              ("Vegetação natural desmatada de 2021 a 2025, em todos os biomas, em relação à área do município (INPE, PRODES).",
               "Natural vegetation cleared from 2021 to 2025, in all biomes, relative to the municipality's area (INPE, PRODES)."),
              ("É a média dos municípios do hexágono, ponderada pela área. Lugares que já tinham perdido quase tudo antes de 2021 aparecem com pouco: veja também a lente Vegetação perdida.",
               "It is the area-weighted average of the hex's municipalities. Places that had already lost nearly everything before 2021 show little: see the Vegetation lost lens too.")),
        _lens("fires", "land", ("Focos de fogo", "Fire detections"), "🔥", _ratio("fires", "area_km2", 100, w="area"), "float",
              ("focos por 100 km²", "detections per 100 km²"), RED, "bad", "inpe_fires", 2025,
              ("Focos de fogo vistos pelo satélite de referência do INPE em 2025, por 100 km² do município.",
               "Fires seen by INPE's reference satellite in 2025, per 100 km² of the municipality."),
              ("É a média dos municípios do hexágono, ponderada pela área, e não a posição de cada foco. Um incêndio grande gera vários focos.",
               "It is the area-weighted average of the hex's municipalities, not the position of each fire. One large fire gives several detections.")),
        _lens("floods", "land", ("Enchentes", "Floods"), "🌊", {"kind": "muni", "col": "floods"}, "int",
              ("registros de 1991 a 2025", "records from 1991 to 2025"), TEAL, "neutral", "disasters", "1991–2025",
              ("Quantas vezes o município principal do hexágono registrou enchente, inundação, alagamento ou enxurrada na Defesa Civil.",
               "How many times the hex's main municipality filed a flood or flash flood with the civil defence."),
              ("Depende de a prefeitura pedir o reconhecimento. Municípios grandes registram mais, e zero quer dizer sem registro, não sem enchente.",
               "It depends on the town hall asking for recognition. Large municipalities file more, and zero means no record, not no flood.")),
        _lens("royalties", "land", ("Royalties da mineração", "Mining royalties"), "⛏️", _ratio("royalties", "population"), "brl",
              ("reais por habitante em 2025", "reais per resident in 2025"), GOLD, "neutral", "cfem", 2025,
              ("Compensação que as mineradoras pagaram em 2025 pelo que extraíram no município (CFEM), dividida pelos habitantes de 2022.",
               "What mining companies paid in 2025 for what they extracted in the municipality (CFEM), divided by 2022 residents."),
              ("É o que foi pago, não o valor do minério nem o dinheiro da prefeitura: a compensação se divide entre município, estado e União. Petróleo e gás ficam fora. O que é extraído sem declarar não aparece.",
               "It is what was paid, not the value of the ore nor the town hall's money: it is shared by the municipality, the state and the federal government. Oil and gas are left out. What is extracted undeclared does not show."), scale="log"),
        _lens("garimpo", "land", ("Garimpo", "Garimpo (small-scale mining)"), "🟡", _ratio("garimpo_ha", "area_km2", 100, w="area"), "float",
              ("hectares por 100 km²", "hectares per 100 km²"), RED, "neutral", "mapbiomas_mined", 2025,
              ("Área de garimpo vista nas imagens de satélite de 2025, por 100 km² do município (MapBiomas, Coleção 11).",
               "Garimpo area seen in 2025 satellite images, per 100 km² of the municipality (MapBiomas, Collection 11)."),
              ("Inclui garimpo com e sem licença: a imagem não distingue. É a média dos municípios do hexágono, ponderada pela área, e não a posição de cada garimpo.",
               "Licensed and unlicensed garimpo together: the image cannot tell them apart. It is the area-weighted average of the hex's municipalities, not the position of each site."), scale="log"),
    ]


DOMAIN_NOTE = " As cores cobrem do percentil 2 ao 98 dos hexágonos; valores além disso usam a cor da ponta."
DOMAIN_NOTE_EN = " Colours span the 2nd to 98th percentile of hexes; values beyond use the end colours."


def finish(lens: dict, values: list) -> dict | None:
    """The definition with its domain (and a category ramp); None if no hex has a value."""
    if lens["format"] == "category":
        return {**lens, "ramp": [c["color"] for c in lens["categories"]], "domain": [0, len(lens["categories"]) - 1]}
    log = lens["scale"] == "log"
    domain = percentile_domain(values, log)
    if domain is None:
        return None
    if "cap" in lens:  # shares that can pass 100% do not stretch the scale
        cap = lens.pop("cap")
        domain = [domain[0], min(domain[1], cap)]
    if "center" in lens:
        return {**lens, "domain": centred_domain(domain, lens["center"], log)}
    return {**lens, "domain": domain, "description": lens["description"] + DOMAIN_NOTE, "description_en": lens["description_en"] + DOMAIN_NOTE_EN}


def load_web() -> tuple[dict, dict, dict]:
    return tuple(json.loads((WEB_DATA / f"{n}.json").read_text()) for n in ("world", "weights", "munis"))


def build() -> None:
    world, weights, munis = load_web()
    years = {f["key"]: f["year"] for f in munis["fields"]}
    out, skipped = [], []
    for lens in definitions(world["tables"]["biome"], base().gap_national):
        if lens["year"] is None:
            lens["year"] = years[lens["calc"]["num"]]
        values = hex_values(lens, world, weights, munis)
        done = finish(lens, values)
        if done is None:
            skipped.append(lens["id"])
            continue
        out.append(done)
        known = sum(v is not None for v in values)
        print(f"      {lens['id']:14} {str(done['domain']):18} {known:6,} hexes, {len(weights['cells']) - known:5,} without a value")
    if skipped:
        print(f"    NOTE lenses left out until their source is processed: {', '.join(skipped)}")
    write_web("lenses.json", {
        "version": 1, "vintage": "Censo 2022", "vintage_en": "2022 census", "hex_km2": HEX_KM2, "groups": GROUPS, "lenses": out,
        "note": "As lentes municipais são médias ponderadas pelos moradores de cada município no hexágono, e hexágonos sem moradores ficam sem valor. As lentes de fogo e de desmatamento recente são ponderadas pela área e cobrem também esses hexágonos.",
        "note_en": "Municipal lenses are averages weighted by each municipality's residents in the hex, and hexes without residents have no value. The fire and recent clearing lenses are weighted by area and cover those hexes too.",
    })


def check(web_dir: Path) -> list[tuple[str, str]]:
    p = Path(web_dir) / "lenses.json"
    if not p.exists():
        return [("FAIL", "lenses.json: missing")]
    doc, out = json.loads(p.read_text()), []
    groups = {g["id"] for g in doc["groups"]}
    cols = json.loads((Path(web_dir) / "munis.json").read_text())["cols"]
    for lens in doc["lenses"]:
        bad = lambda m, i=lens["id"]: out.append(("FAIL", f"lenses.json: {i}: {m}"))  # noqa: E731
        if lens["group"] not in groups:
            bad(f"unknown group {lens['group']}")
        for k in ("name", "unit", "description"):
            if not lens.get(k) or not lens.get(f"{k}_en"):
                bad(f"{k} or {k}_en missing")
        lo, hi = lens["domain"]
        if not lo < hi or (lens["scale"] == "log" and lo <= 0):
            bad(f"bad domain {lens['domain']}")
        c = lens["calc"]
        if c["kind"] != "cell":
            used = [k for f in ("num", "den", "col", "by", "base", "cols") if f in c for k in _list(c[f])]
            if missing := [k for k in used if k not in cols]:
                bad(f"columns missing from munis.json: {missing}")
    if not out:
        out.append(("PASS", f"lenses.json: {len(doc['lenses'])} lenses"))
    return out
