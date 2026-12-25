"""What each town hall, state and the Union spent on people in one year, from their own accounts (SICONFI), in whole reais.

Annex I-D of the annual accounts (DCA), column "Despesas Liquidadas": what was delivered and is owed, paid or not. One number a line of spending.
payroll   3.1.90, paid directly. NOT 3.1.00, which also counts the employer's contribution to the entity's own pension fund (3.1.91) and then
          the pension the fund pays: R$ 57.8 bn against 41.1 bn in Rio Grande do Sul.
spending  all spending less modality 91, money that moves inside the same government and would count twice.
LINES     the lines shown. fixed (11, 12) is salary AND every fixed supplement, the 13th salary and holidays included: the accounts do not separate them.
          `indemnity` (3.3.90.93) also holds refunds to people and companies that are not staff.
In every set of accounts delivered, the lines under 3.1.90 and 3.3.90 add up to their totals to the cent, and no line is written as zero. So in accounts that
have a total, a line that is missing is a true 0. Without accounts everything is null.
A line with a negative amount is null (one town's daily allowances). Accounts that cannot be right are null too, see `doubt`: they are few and far from the rest
(spending below 0.2 of the federal transfers; the next lowest town is at 0.74). pipeline/data/corrections_br.json has the ones that only another source
gives away, and what replaces wrong accounts: the town's fiscal report (only the totals and pensions are known; the other lines are null) or a state audit court.

Annex 1 of the fiscal report (RGF), 12 months to December: gross payroll of each branch of the states and of the Union. Another definition: it includes the
employer's contributions to the own pension fund and contracts that replace staff, so the branches do not add up to `payroll`. The audit courts are filed under the legislature.
The Federal District has no courts or prosecutors of its own: the Union pays them.
One request per second. Each answer is kept, so an interrupted download goes on where it stopped.
"""

import gzip
import json
import re
import time
import urllib.request

from ..core import fetch
from ..core.corrections import LINES as LINES_BY_HAND
from ..core.corrections import corrected
from ..core.source import Source, SourceInfo
from ._kept import bundle
from .ibge_localidades import IbgeLocalidades
from .siconfi import BRASILIA, DF, NORONHA

YEAR = 2025
API = "https://apidatalake.tesouro.gov.br/ords/siconfi/tt/"
COLUMN = "Despesas Liquidadas"
TOTAL, PAYROLL, OTHER = "TotalDespesas", "DO3.1.90.00.00.00", "DO3.3.90.00.00.00"
LINES = {"retired": ("1", "01"), "survivors": ("1", "03"), "temporary": ("1", "04"), "fixed": ("1", "11", "12"), "variable": ("1", "16", "17"), "employer": ("1", "13"),
         "daily": ("3", "14", "15"), "travel": ("3", "33"), "consulting": ("3", "35"), "outsourced": ("3", "37"), "food": ("3", "46"), "transport": ("3", "49"),
         "indemnity": ("3", "93")}
LINE = re.compile(r"DO3\.([13])\.90\.(\d\d)\.00\.00")
INSIDE = re.compile(r"DI\d\.\d\.91\.00\.00\.00")  # the accounts name these lines DI, not DO
BRANCHES = {"E": "executive", "L": "legislature", "J": "courts", "M": "prosecutors"}
RGF = {"DespesaComPessoalBruta": "gross", "DespesaComPessoalAtivoBruta": "active", "DespesaComPessoalInativoEPensionistasBruta": "retired"}
UNION = "1"


def accounts(items: list[dict]) -> dict | None:
    """{spending, payroll, lines…} from annex I-D, or None without a payroll."""
    got = {}
    for x in items:
        if x["coluna"] == COLUMN:
            if x["cod_conta"] in got:
                raise ValueError(f"siconfi_payroll: {x['cod_ibge']} repeats {x['cod_conta']}")
            got[x["cod_conta"]] = x["valor"]
    if not got.get(PAYROLL) or not got.get(TOTAL):
        return None
    lines = {m.groups(): v for k, v in got.items() if (m := LINE.fullmatch(k)) and m[2] != "00"}
    for group, total in (("1", PAYROLL), ("3", OTHER)):
        if abs(sum(v for (g, _), v in lines.items() if g == group) - (got.get(total) or 0)) > 1:
            raise ValueError(f"siconfi_payroll: {items[0]['cod_ibge']}: the lines of {total} do not add up, so a missing one is not a zero")
    return {"spending": round(got[TOTAL] - sum(v for k, v in got.items() if INSIDE.fullmatch(k))), "payroll": round(got[PAYROLL]),
            **{k: v if v >= 0 else None for k, (g, *numbers) in LINES.items() for v in [round(sum(lines.get((g, n), 0) for n in numbers))]}}


def doubt(row: dict, federal: float | None) -> str | None:
    """Why the accounts of a town hall cannot be right. federal: FPM and FUNDEB money it received in the year."""
    active = row["payroll"] - row["retired"] - row["survivors"]
    if not row["fixed"]:
        return "no line of fixed pay: the payroll is on the wrong line, or not there"
    if active <= 0:
        return "no payroll of active staff"
    if federal and row["spending"] < 0.5 * federal:
        return "spent less than half of what it received from the FPM and the FUNDEB alone"
    return None


def branches(items: list[dict]) -> dict | None:
    """{gross, active, retired}: the bodies of one branch added up."""
    out = dict.fromkeys(RGF.values(), 0.0)
    for x in items:
        if x["coluna"].startswith("TOTAL (") and x["cod_conta"] in RGF:
            out[RGF[x["cod_conta"]]] += x["valor"]
    return {k: round(v) for k, v in out.items()} if out["gross"] else None


class SiconfiPayroll(Source):
    info = SourceInfo(
        id="siconfi_payroll",
        title="Gasto com pessoal de estados, municípios e União (Siconfi, DCA e RGF)",
        publisher="Tesouro Nacional",
        homepage="https://siconfi.tesouro.gov.br/",
        license="ODbL",
        description="Folha de pagamento e outros gastos ligados a pessoal, por tipo, nas contas que cada governo entregou ao Tesouro, e a folha de cada Poder nos estados e na União.",
        used_for=["Folha de pagamento dos governos"],
    )
    info_en = {
        "title": "Spending on staff of states, municipalities and the Union (Siconfi, DCA and RGF)",
        "description": "Payroll and other spending tied to staff, by type, in the accounts each government sent to the National Treasury, and the payroll of each branch of the states and the Union.",
        "used_for": ["Payroll of the governments"],
    }
    requires = ["ibge_localidades", "transfers"]

    def codes(self) -> list[str]:
        munis = [c for c in IbgeLocalidades().rows() if c != BRASILIA]
        return [UNION, *sorted({c[:2] for c in munis} | {DF}), *munis]

    def ask(self, query: str, code: str, path, force: bool) -> list[dict]:
        """All pages of one answer, kept in `path`."""
        if path.exists() and not force:
            with gzip.open(path, "rt", encoding="utf-8") as f:
                return json.load(f)["items"]
        if self.offline:
            raise fetch.OfflineError(f"--offline: {path.name} is not cached")
        items = self.pages(query, code)
        path.parent.mkdir(parents=True, exist_ok=True)
        part = path.with_name(path.name + ".part")
        with gzip.open(part, "wt", encoding="utf-8") as f:
            json.dump({"count": len(items), "items": items}, f, ensure_ascii=False)
        part.replace(path)
        return items

    def pages(self, query: str, code: str) -> list[dict]:
        """All pages of one answer, from the Treasury."""
        if self.offline:
            raise fetch.OfflineError(f"--offline: {code} is not cached")
        items = []
        while True:
            request = urllib.request.Request(f"{API}{query}&id_ente={code}&offset={len(items)}", headers={"User-Agent": fetch.USER_AGENT})
            with urllib.request.urlopen(request, timeout=120) as r:
                answer = json.loads(r.read())
            time.sleep(1)
            if any(str(x["cod_ibge"]) != code or x["exercicio"] != YEAR for x in answer["items"]):
                raise ConnectionError(f"siconfi_payroll: unexpected answer for {code}")
            items += answer["items"]
            if not answer["hasMore"]:
                return items

    def fetch(self, force=False):
        IbgeLocalidades().fetch()

        def spending():
            wanted = lambda x: x["coluna"] == COLUMN and (x["cod_conta"] in (TOTAL, PAYROLL, OTHER) or LINE.fullmatch(x["cod_conta"]) or INSIDE.fullmatch(x["cod_conta"]))  # noqa: E731
            query = f"dca?an_exercicio={YEAR}&no_anexo=DCA-Anexo%20I-D"
            return {c: [x for x in self.ask(query, c, self.raw_dir / f"dca{YEAR}-id" / f"{c}.json.gz", force) if wanted(x)] for c in self.codes()}

        def reports():
            query = f"rgf?an_exercicio={YEAR}&in_periodicidade=Q&nr_periodo=3&co_tipo_demonstrativo=RGF&no_anexo=RGF-Anexo%2001&co_esfera="
            return {f"{c}-{p}": [x for x in self.ask(f"{query}{'U' if c == UNION else 'E'}&co_poder={p}", c, self.raw_dir / f"rgf{YEAR}" / f"{c}-{p}.json.gz", force)
                                 if x["cod_conta"] in RGF and x["coluna"].startswith("TOTAL (")] for c in self.codes() if len(c) <= 2 for p in BRANCHES}

        bundle(self.id, API + f"dca?an_exercicio={YEAR}&no_anexo=DCA-Anexo%20I-D&id_ente=<code>", f"spending-{YEAR}.json", spending, "one answer per government; only the lines used", force=force)
        bundle(self.id, API + f"rgf?an_exercicio={YEAR}&no_anexo=RGF-Anexo%2001&id_ente=<code>", f"branches-{YEAR}.json", reports, "one answer per government and branch; only the totals", force=force)

    def process(self):
        got, rgf = (json.loads((self.raw_dir / f"{n}-{YEAR}.json").read_text(encoding="utf-8")) for n in ("spending", "branches"))
        if set(got) != set(self.codes()):
            raise ValueError("siconfi_payroll: the download is not complete")
        ufs = {c[:2]: m["uf"] for c, m in IbgeLocalidades().rows().items()} | {UNION: UNION}
        rows = {c: accounts(items) for c, items in got.items()}
        muni, doubts = {c: rows[c] for c in got if len(c) == 7}, {}
        muni[BRASILIA] = None  # the accounts of the Federal District are a state's
        paid = self.transfers()
        for c, row in muni.items():
            if row and (why := doubt(row, paid.get(c))):
                doubts[c], muni[c] = why, None
        for c, x in corrected("payroll").items():
            doubts.pop(c, None)
            muni[c] = x["value"] and {k: x["value"].get(k) for k in ("spending", "payroll", *LINES)}
            if not x["value"]:
                doubts[c] = x["why"]
        for line in LINES_BY_HAND:
            for c, x in corrected(line).items():
                muni[c][line] = x["value"]
        state = {ufs[c]: {**rows[c], "branches": {name: branches(rgf[f"{c}-{p}"]) for p, name in BRANCHES.items()}} for c in got if len(c) <= 2 and rows[c]}
        if len(state) != 28:
            raise ValueError("siconfi_payroll: a state or the Union without accounts")
        if muni.get(NORONHA):
            raise ValueError("siconfi_payroll: Fernando de Noronha has accounts now")
        return {"vintage": f"Tesouro Nacional, Siconfi, DCA e RGF {YEAR}", "_files": [f"spending-{YEAR}.json", f"branches-{YEAR}.json"], "year": YEAR, "lines": list(LINES),
                "state": state, "muni": dict(sorted(muni.items())), "doubts": doubts}

    @staticmethod
    def transfers() -> dict[str, float]:
        from ..core.store import load_interim
        return {c: (r.get("fpm") or 0) + (r.get("fundeb") or 0) for c, r in load_interim("transfers")["muni"].items()}
