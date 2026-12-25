"""Gross monthly pay of the OFFICE of mayor, deputy mayor and councillor in each municipality, in whole reais. No names leave this file.

Not an official publication: the open project orcamentobrasileiro.com.br reads the pay lookup of each town hall's and council's website every month and
publishes one row per person and month. Only its published file is used; its collectors are not run.

The normal month. Per office, the last 6 months published since January 2026. The amount, to the real, that repeats in at least 3 of them and is the most
common one there is the pay (`exact`). Without one: the median, if there are at least 3 months and the middle half of them stays within 15% either side of it.
Councillors only, with fewer months (São Paulo has one): an amount shared by at least 5 of them and by more than half of those listed. Otherwise null.
So one high month, with the 13th salary, holidays or back pay, never becomes the pay.
A value that cannot be the pay is refused, never lost: `pay` is null, `seen` has the amounts published and `why` the reason:
- "two": two amounts in the same month and nothing in the file says which one is the office's;
- "page": the page's column is not the pay (Sonner's `folha sintética` with net pay of zero: in Jaguariúna it says R$ 1,213, the audit court R$ 7,000);
- "high": above the constitutional ceiling;
- "low": a mayor or deputy mayor below the minimum wage (one cent, or an extra shown without the pay). Councillors have no floor: some towns do pay them
  less, and audit courts of São Paulo and Paraná confirm it.

Two rows for one office in one month, by cause:
1. Two bodies: some councils' page repeats the town hall's pay sheet (Guapiaçu's divides it by 1,000). Only the office's own body counts (town hall: mayor and
   deputy; council: councillors), and the other one only when the own body has no row that month.
2. Two people as mayor (the deputy listed under the same title, a stand-in): the one the electoral court (TSE) shows as elected by that month counts, matched by
   full name. If that person's months do not settle the pay, an amount that both got does. Under the deputy's title, the elected mayor's row does not count.
3. Anything else (one person with two amounts, two deputies): a month in doubt does not count, unless one of its amounts stood alone in two other months.
   A councillor with two amounts in a month is left out of that month.
4. Two groups of councillors: those on the council's board, when their post says so, do not count. Two amounts paid equally often to councillors with the
   same post are in doubt.
Where an audit court or the town's law settles a value, it is in pipeline/data/corrections_br.json and replaces what was read here.
"""

import csv
import re
import statistics
import unicodedata
import zipfile
from collections import Counter, defaultdict

from ..core.corrections import corrected
from ..core.source import Source, SourceInfo
from ..core.store import load_interim
from ._kept import get
from .tse_votes import MUNICIPAL, TseVotes, read, won

VERSION = "2026-12-15-2e34b384"
URL = f"https://dados.orcamentobrasileiro.com.br/file/orcamento-brasileiro-dados/folha-municipal/{VERSION}/politicos.csv"
FILE = f"politicos-{VERSION}.csv"
OFFICES = {"prefeito": "mayor", "vice-prefeito": "deputy", "vereador": "councillor"}
SINCE = "2026-01"
LOW, HIGH = 1_621, 46_366.19  # the minimum wage of 2026 (mayors and deputy mayors only); the pay of a Supreme Court judge
BOARD = re.compile("PRESID|SECRET|MESA|TESOUR")  # councillors on the council's board, often paid more
NOT_THE_PAY = "folha-de-pagamento-sintetico"  # part of the address of Sonner's page
BODY = {"mayor": "prefeitura", "deputy": "prefeitura", "councillor": "camara"}
NOT_PAY = re.compile(r"13|DECIMO|DÉCIMO|FERIAS|FÉRIAS|RESCIS|COMPLEMENT|RETROAT|DIFEREN|ADIANT|SUPLEMENT|ATRAS|DIARIA|DIÁRIA")
NOT_PAY_POST = re.compile(r"DECIMO|DÉCIMO|RESCIS|FÉRIAS|FERIAS")
ACTING = re.compile(r"SUPLENTE|EM EXERC|INTERIN")


def usual(office: str, months: dict[str, list[float]]) -> dict | None:
    """{pay, month, exact}, or the two amounts in doubt, from {month: gross amounts}."""
    last = sorted(months)[-6:]
    seen, times = defaultdict(set), Counter()
    for m in last:
        for x in months[m]:
            seen[round(x)].add(m)
            times[round(x)] += 1
    steady = [v for v in seen if len(seen[v]) >= 3]
    if steady:
        pay, *rest = sorted(steady, key=lambda v: (times[v], max(seen[v])), reverse=True)
        if rest and (times[rest[0]], max(seen[rest[0]])) == (times[pay], max(seen[pay])):  # as often and as late: nothing says which
            if abs(pay - rest[0]) <= 0.02 * pay:
                return {"pay": round((pay + rest[0]) / 2), "month": max(seen[pay]), "exact": False}
            return {"pay": None, "month": max(seen[pay]), "seen": sorted([pay, rest[0]]), "why": "two"}
        return {"pay": pay, "month": max(seen[pay]), "exact": True}
    middles = [statistics.median(months[m]) for m in last]
    if len(middles) >= 3:
        middle, (low, _, high) = statistics.median(middles), statistics.quantiles(middles, n=4)
        if high - low <= 0.3 * middle:
            return {"pay": round(middle), "month": last[-1], "exact": False}
    amounts = Counter(round(x) for x in months[last[-1]])
    pay, people = amounts.most_common(1)[0]
    if office == "councillor" and people >= 5 and people * 2 > amounts.total():
        return {"pay": pay, "month": last[-1], "exact": True}
    return None


def plain(name: str) -> str:
    return " ".join(re.sub(r"[^A-Z ]", " ", unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().upper()).split())


def sitting(elected: list[tuple[str, str]], month: str) -> str | None:
    """The mayor elected last, by-elections included, up to a month. elected: [(date, name)] in order."""
    names = [name for date, name in elected if date[:7] <= month]
    return names[-1] if names else None


def of_month(office: str, rows: list[tuple[str, str, float, bool]], mayor: str | None) -> tuple[list[float], list[int]]:
    """(amounts that count, amounts in doubt) of one office in one month. rows: [(person, body, gross, on the board)]."""
    rows = [r for r in rows if r[1] == BODY[office]] or rows
    if office == "councillor":
        rows = [r for r in rows if not r[3]] or rows
        people = defaultdict(list)
        for i, (person, _, gross, _) in enumerate(rows):
            people[person or i].append(gross)  # some councils publish no names: every row is a person
        return [v[0] for v in people.values() if max(v) - min(v) <= 1], []
    if office == "mayor":
        rows = [r for r in rows if r[0] == mayor] or rows
    else:
        rows = [r for r in rows if r[0] != mayor]
    amounts = sorted(r[2] for r in rows)
    if not amounts:
        return [], []
    return ([], sorted({round(x) for x in amounts})) if amounts[-1] - amounts[0] > 1 else (amounts[:1], [])


def settle(office: str, months: dict[str, list], elected: list[tuple[str, str]]) -> dict | None:
    """The pay of one office, or the amounts in doubt. months: {month: [(person, body, gross, on the board)]}."""
    clear, doubt = {}, {}
    for m, rows in months.items():
        good, unclear = of_month(office, rows, sitting(elected, m))
        if good:
            clear[m] = good
        if unclear:
            doubt[m] = unclear
    alone = Counter(round(v[0]) for v in clear.values()) if doubt else {}
    for m in list(doubt):
        known = [v for v in doubt[m] if alone.get(v, 0) >= 2]
        if len(known) == 1:
            clear[m] = known
            del doubt[m]
    got = usual(office, clear) if clear else None
    if office == "mayor" and not got and len({p for rows in months.values() for p, *_ in rows}) > 1:
        own = {round(x) for m, rows in months.items() for p, _, x, _ in rows if p == sitting(elected, m)}
        everyone = usual(office, {m: [r[2] for r in rows] for m, rows in months.items()})
        if everyone and everyone["pay"] and everyone["exact"] and everyone["pay"] in own:
            return everyone
    if doubt and (not got or len(clear) < 3):
        return {"pay": None, "month": max(doubt), "seen": doubt[max(doubt)], "why": "two"}
    return got


def offices(rows, elected: dict[str, list[tuple[str, str]]] | None = None) -> dict[str, dict]:
    """{municipality: {office: {pay, month, exact}, {pay: None, month, seen, why} or None}}."""
    found = defaultdict(lambda: defaultdict(list))
    page = defaultdict(lambda: defaultdict(list))
    for r in rows:
        post, status = r["cargo"].upper(), r["situacao"].upper()
        if r["competencia"] < SINCE or not r["bruto"] or (gross := float(r["bruto"])) <= 0 or r["mandato"] not in OFFICES:
            continue
        if NOT_PAY.search(status) or NOT_PAY_POST.search(post) or ACTING.search(post):
            continue
        if r["mandato"] == "vereador" and "PRESID" in post and "VICE" not in post:
            continue
        wrong = NOT_THE_PAY in r["fonte"] and not float(r["liquido"] or 0)
        (page if wrong else found)[r["ibge"], OFFICES[r["mandato"]]][r["competencia"]].append((plain(r["nome"]), r["orgao"], gross, bool(BOARD.search(post))))
    out = defaultdict(lambda: dict.fromkeys(OFFICES.values()))
    for code, office in sorted(set(found) | set(page)):
        months = found.get((code, office))
        got = settle(office, {m: months[m] for m in sorted(months)[-6:]}, (elected or {}).get(code, [])) if months else None
        if got and got["pay"] is not None and (why := "high" if got["pay"] > HIGH else "low" if office != "councillor" and got["pay"] < LOW else None):
            amount = min((r[2] for r in months[got["month"]]), key=lambda x: abs(x - got["pay"]))
            got = {"pay": None, "month": got["month"], "seen": [round(amount, 2)], "why": why}
        if not got and (code, office) in page:
            m = max(page[code, office])
            got = {"pay": None, "month": m, "seen": [round(statistics.median(r[2] for r in page[code, office][m]))], "why": "page"}
        out[code][office] = got
    return dict(sorted(out.items()))


def correct(muni: dict[str, dict]) -> None:
    """Put in the values that an audit court or the town's law settles."""
    for office in OFFICES.values():
        for code, x in corrected(office).items():
            muni[code][office] = {"pay": x["value"], "month": x["month"], "exact": True} if x["value"] is not None else None


def mayors(path, codes: dict[str, str]) -> dict[str, list[tuple[str, str]]]:
    """Everyone elected mayor since 2024, by IBGE code: [(date, name)], oldest first."""
    out = defaultdict(set)
    with zipfile.ZipFile(path) as z, z.open(f"{MUNICIPAL}_BRASIL.csv") as raw:
        for office, place, name, result, date in read(raw, ["DS_CARGO", "CD_MUNICIPIO", "NM_CANDIDATO", "DS_SIT_TOT_TURNO", "DT_ELEICAO"]):
            if office.upper() == "PREFEITO" and won(result):
                d, m, y = date.split("/")
                out[codes[place.lstrip("0")]].add((f"{y}-{m}-{d}", plain(name)))
    return {c: sorted(v) for c, v in out.items()}


class ElectedPay(Source):
    info = SourceInfo(
        id="elected_pay",
        title="Remuneração de prefeitos, vices e vereadores",
        publisher="Orçamento Brasileiro, projeto aberto que lê os portais das prefeituras e câmaras",
        homepage="https://orcamentobrasileiro.com.br/",
        license="Dados abertos",
        description="Valor bruto mensal do cargo em um mês normal, sem 13º, férias ou atrasados. Não é uma publicação oficial: um projeto aberto lê o portal de cada prefeitura e câmara.",
        used_for=["Salário de prefeitos, vices e vereadores"],
    )
    info_en = {
        "title": "Pay of mayors, deputy mayors and councillors",
        "description": "Gross monthly amount of the office in a normal month, without the 13th salary, holidays or back pay. Not an official publication: an open project reads the website of each town hall and council.",
        "used_for": ["Pay of mayors, deputy mayors and councillors"],
    }

    requires = ["tse", "tse_votes"]

    def fetch(self, force=False):
        get(self.id, URL, FILE, force=force)

    def process(self):
        with open(self.raw_dir / FILE, encoding="utf-8-sig", newline="") as f:
            muni = offices(csv.DictReader(f), mayors(TseVotes().raw_dir / f"{MUNICIPAL}.zip", load_interim("tse")["codes"]))
        correct(muni)
        return {"vintage": "Orçamento Brasileiro, 12/2026", "_files": [FILE], "since": SINCE, "muni": muni}
