"""The country a president takes over in 2027: national indicators since 2016, the market's forecasts for 2027 to 2030, and the federal budget.

Loaded only when its panel opens (web/js/ext/outlook). Facts and forecasts stay apart: `points` are published figures, `forecast` is the median of the
Focus survey on `forecast_date`, the market's opinion. Balances have one sign in both: negative = deficit (pipeline/sources/bcb.py turns it).
"""

from __future__ import annotations

import json
from pathlib import Path

from ..core.store import load_interim, write_web
from ..sources.rtn import SPENDING

REQUIRES = ["bcb", "focus", "rtn", "ibge_econ"]
PRODUCES = ["outlook.json"]
YEARS = [2027, 2028, 2029, 2030]

MONTHS = [("janeiro", "January"), ("fevereiro", "February"), ("março", "March"), ("abril", "April"), ("maio", "May"), ("junho", "June"), ("julho", "July"),
          ("agosto", "August"), ("setembro", "September"), ("outubro", "October"), ("novembro", "November"), ("dezembro", "December")]
NOTE = ("As previsões são a mediana do que bancos e consultorias responderam ao Banco Central (boletim Focus). São a opinião do mercado nessa data, não um fato nem a opinião deste mapa: costumam errar, e mais quanto mais longe o ano.")
NOTE_EN = ("Forecasts are the median of what banks and consultancies told the Banco Central (Focus survey). They are the market's opinion on that date, neither a fact nor this map's opinion: they often miss, and more so the further the year.")
BUDGET_NOTE = ("Governo federal (Tesouro, Previdência e Banco Central), a preços de cada ano, sem os juros da dívida. Gasto livre é o que a contabilidade chama de discricionário: obras, custeio e programas que o governo escolhe a cada ano. "
               "O resto é obrigatório por lei. Parte do gasto livre também é difícil de cortar, e as emendas do Congresso saem dele.")
BUDGET_NOTE_EN = ("Federal government (Treasury, social security and Banco Central), at each year's prices, without interest on the debt. Free spending is what the accounts call discretionary: works, running costs and programmes the government chooses each year. "
                  "The rest is required by law. Part of the free spending is also hard to cut, and Congress's amendments come out of it.")

# key: (source, (name pt, en), format, which way is better, (what it is, pt, en), kind of period, (what a forecast year means, pt, en))
END, YEAR = ("no fim do ano", "at the end of the year"), ("no ano", "in the year")
INDICATORS = {
    "inflation": ("bcb", ("Inflação (IPCA)", "Inflation (IPCA)"), "pct2", False, ("Alta dos preços ao consumidor em 12 meses.", "Rise in consumer prices over 12 months."), "12 months", YEAR),
    "gdp": ("ibge_econ", ("Crescimento do PIB", "GDP growth"), "pct", True, ("Quatro trimestres comparados com os quatro anteriores.", "Four quarters compared with the four before."), "4 quarters", YEAR),
    "unemployment": ("bcb", ("Desemprego", "Unemployment"), "pct", False, ("Parcela da força de trabalho que procura emprego e não acha, em trimestres móveis (IBGE).", "Share of the labour force that looks for work and finds none, in moving quarters (IBGE)."), "moving quarter", YEAR),
    "policy_rate": ("bcb", ("Juros básicos (Selic)", "Policy rate (Selic)"), "pct2", None, ("Taxa ao ano que o Banco Central fixa. Encarece o crédito e a dívida pública.", "Yearly rate set by the Banco Central. It makes credit and public debt dearer."), "day", END),
    "dollar": ("bcb", ("Dólar", "US dollar"), "brl", None, ("Preço de um dólar em reais.", "Price of one dollar in reais."), "day", END),
    "gross_debt": ("bcb", ("Dívida bruta do governo", "Gross government debt"), "gdp", False, ("União, estados e municípios, em % do PIB.", "Federal, state and municipal, in % of GDP."), "month", END),
    "primary_balance": ("bcb", ("Resultado primário", "Primary balance"), "balance", True, ("O que o setor público arrecada menos o que gasta, antes dos juros da dívida, em % do PIB.", "What the public sector collects minus what it spends, before interest on the debt, in % of GDP."), "12 months", YEAR),
    "nominal_balance": ("bcb", ("Resultado com os juros", "Balance with interest"), "balance", True, ("O mesmo, depois de pagar os juros da dívida, em % do PIB.", "The same after paying interest on the debt, in % of GDP."), "12 months", YEAR),
    "formal_jobs": ("bcb", ("Empregos com carteira", "Formal jobs"), "int", True, ("Vínculos com carteira assinada (Novo Caged).", "Jobs under a formal contract (Novo Caged)."), "month", None),
    "minimum_wage": ("bcb", ("Salário mínimo", "Minimum wage"), "brl0", None, ("Por mês.", "A month."), "month", None),
    "reserves": ("bcb", ("Reservas internacionais", "Foreign reserves"), "usd", None, ("Moeda estrangeira guardada pelo Banco Central.", "Foreign currency held by the Banco Central."), "day", None),
}


def period(kind: str, last: str) -> tuple[str, str]:
    """When a figure is from, in words. `last` is "YYYY-MM-DD", or "YYYY-0Q" for a quarter."""
    y, m = int(last[:4]), int(last[5:7])
    if kind == "4 quarters":
        return f"quatro trimestres até o {m}º de {y}", f"four quarters up to Q{m} {y}"
    pt, en = MONTHS[m - 1]
    if kind == "12 months":
        return f"12 meses até {pt} de {y}", f"12 months up to {en} {y}"
    if kind == "moving quarter":
        first = MONTHS[(m - 3) % 12]
        return f"trimestre de {first[0]} a {pt} de {y}", f"{first[1]} to {en} {y}"
    if kind == "day":
        return f"{int(last[8:])} de {pt} de {y}", f"{int(last[8:])} {en} {y}"
    return f"{pt} de {y}", f"{en} {y}"


def indicators(series: dict, gdp: dict, focus: dict) -> list[dict]:
    at = [focus["years"].index(y) for y in YEARS]
    out = []
    for key, (source, name, fmt, better, what, kind, ahead) in INDICATORS.items():
        if key == "gdp":  # quarters, placed at their last month
            points, last = [[f"{q[:4]}-{int(q[4:]) * 3:02d}", v] for q, v in gdp.items() if v is not None], max(q for q, v in gdp.items() if v is not None)
            last = f"{last[:4]}-{last[4:]}"
        else:
            points, last = series[key]["points"], series[key]["last"]
        when = period(kind, last)
        row = {"key": key, "name": name[0], "name_en": name[1], "format": fmt, "higher_is_good": better, "description": what[0], "description_en": what[1],
               "source": source, "when": when[0], "when_en": when[1], "value": points[-1][1], "points": points, "forecast": None}
        if ahead:
            row.update(forecast=[focus["median"][key][i] for i in at], ahead=ahead[0], ahead_en=ahead[1])
        out.append(row)
    return out


def build() -> None:
    focus, budget = load_interim("focus"), load_interim("rtn")
    rows = indicators(load_interim("bcb")["series"], load_interim("ibge_econ")["gdp"]["1"], focus)
    write_web("outlook.json", {
        "version": 1, "sources": REQUIRES, "note": NOTE, "note_en": NOTE_EN, "years": YEARS, "forecast_date": focus["date"], "indicators": rows,
        "budget": {"year": budget["year"], "note": BUDGET_NOTE, "note_en": BUDGET_NOTE_EN, "years": [int(y) for y in budget["millions"]["spending"]],
                   "parts": list(SPENDING), "millions": {k: list(v.values()) for k, v in budget["millions"].items()}}})
    print(f"    {len(rows)} indicators, {sum(r['forecast'] is not None for r in rows)} with forecasts of {focus['date']}")


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "outlook.json"
    if not path.exists():
        return [("NOTE", "outlook.json not built")]
    d, bad = json.loads(path.read_text()), []
    by = {r["key"]: r for r in d["indicators"]}
    if list(by) != list(INDICATORS):
        bad.append("indicators missing or out of order")
    for k, r in by.items():
        months = [p[0] for p in r["points"]]
        if months != sorted(set(months)) or r["value"] != r["points"][-1][1]:
            bad.append(f"{k}: points out of order")
        if r["forecast"] is not None and (len(r["forecast"]) != len(d["years"]) or None in r["forecast"]):
            bad.append(f"{k}: a forecast year is missing")
    if by["nominal_balance"]["value"] >= by["primary_balance"]["value"]:
        bad.append("the balance after interest must be below the primary one: is the sign turned?")
    m = d["budget"]["millions"]
    if any(len(v) != len(d["budget"]["years"]) for v in m.values()) or any(abs(sum(p) - t) > 1 for *p, t in zip(*(m[k] for k in d["budget"]["parts"]), m["spending"])):
        bad.append("the parts of the budget do not add up to spending")
    if (now := json.loads((Path(web_dir) / "nation.json").read_text())["nation"]["jobs_balance"])["net"] is not None:
        jobs = dict(by["formal_jobs"]["points"])
        first, last = now["months"]
        before = f"{int(first[:4]) - (first[5:] == '01')}-{(int(first[5:]) - 2) % 12 + 1:02d}"
        if jobs[last] - jobs[before] != now["net"]:
            bad.append(f"the balance of jobs ({now['net']:,}) differs from the change in the published stock ({jobs[last] - jobs[before]:,})")
    return [("FAIL", f"outlook.json: {'; '.join(bad)}")] if bad else [("PASS", f"outlook.json: {len(by)} indicators, budget of {d['budget']['years'][0]} to {d['budget']['year']}")]
