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
from .yields import PARTIES

REQUIRES = ["_world", "world.json", "weights.json", "munis.json"]
PRODUCES = ["lenses.json"]

SHARE, HEX_KM2 = 65535, 541.27
PER_YEAR = round(1e5 / 3, 4)  # a three-year sum -> a year's average per 100,000 residents

GROUPS = [
    {"id": "people", "name": "Pessoas", "name_en": "People"},
    {"id": "prosperity", "name": "Prosperidade", "name_en": "Prosperity"},
    {"id": "knowledge", "name": "Conhecimento", "name_en": "Knowledge"},
    {"id": "life", "name": "Cotidiano", "name_en": "Daily life"},
    {"id": "politics", "name": "Eleições", "name_en": "Elections"},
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
        _lens("bolsa_familia", "prosperity", ("Bolsa Família", "Bolsa Família"), "👨‍👩‍👧", _ratio("bolsa_familias", "households", 100), "float",
              ("famílias a cada 100 domicílios", "families per 100 households"), PURPLE, "neutral", "bolsa", None,
              ("Famílias que recebem o Bolsa Família (novembro de 2026) a cada 100 domicílios contados no Censo 2022.",
               "Families receiving Bolsa Família (November 2026) per 100 households counted in the 2022 census."),
              ("As datas são diferentes e uma casa pode ter mais de uma família.", "The dates differ, and one home can hold more than one family.")),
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
        _lens("internet", "knowledge", ("Internet em casa", "Home internet"), "📡", _ratio("internet", "net_homes"), "pct",
              ("dos domicílios", "of homes"), PURPLE, "good", "sidra", 2022,
              ("Domicílios com acesso à internet (Censo 2022).", "Homes with internet access (2022 census).")),
        _lens("sewage", "life", ("Rede de esgoto", "Sewerage"), "🚰", _ratio("sewage", "households"), "pct",
              ("dos domicílios", "of homes"), TEAL, "good", "sidra", 2022,
              ("Domicílios ligados à rede de esgoto ou de água da chuva, direto ou por fossa (Censo 2022).",
               "Homes connected to the sewer or storm-water network, directly or through a septic tank (2022 census)."),
              ("Mostra a coleta, não o tratamento do esgoto.", "It shows collection, not treatment.")),
        _lens("commute", "life", ("Mais de 1 hora até o trabalho", "Over 1 hour to work"), "🚌", _ratio("commute_long", "commuters"), "pct",
              ("de quem trabalha fora de casa", "of people who work outside the home"), RED, "bad", "sidra", 2022,
              ("Moradores que costumam levar mais de uma hora de casa até o trabalho principal (Censo 2022).", "Residents who usually take over an hour from home to their main job (2022 census).")),
        _lens("beds", "life", ("Leitos hospitalares", "Hospital beds"), "🛏️", _ratio("beds", "population", 1000), "float",
              ("por mil habitantes", "per 1,000 residents"), GREEN, "good", "cnes", None,
              ("Leitos de internação registrados no CNES (novembro de 2026) a cada mil habitantes.", "Inpatient beds registered in CNES (November 2026) per 1,000 residents."),
              ("Muitos municípios usam os hospitais da cidade vizinha.", "Many municipalities rely on hospitals in a neighbouring city.")),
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
        _lens("fires", "land", ("Focos de fogo", "Fire detections"), "🔥", _ratio("fires", "area_km2", 100, w="area"), "float",
              ("focos por 100 km²", "detections per 100 km²"), RED, "bad", "inpe_fires", 2025,
              ("Focos de fogo vistos pelo satélite de referência do INPE em 2025, por 100 km² do município.",
               "Fires seen by INPE's reference satellite in 2025, per 100 km² of the municipality."),
              ("É a média dos municípios do hexágono, ponderada pela área, e não a posição de cada foco. Um incêndio grande gera vários focos.",
               "It is the area-weighted average of the hex's municipalities, not the position of each fire. One large fire gives several detections.")),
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
        "note": "As lentes municipais são médias ponderadas pelos moradores de cada município no hexágono, e hexágonos sem moradores ficam sem valor. A lente de fogo é ponderada pela área.",
        "note_en": "Municipal lenses are averages weighted by each municipality's residents in the hex, and hexes without residents have no value. The fire lens is weighted by area.",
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
