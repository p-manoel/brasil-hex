"""Taxes that states and municipalities collected themselves in one year (their own annual accounts, SICONFI, DCA annex I-C), in whole reais.

Each amount is what was COLLECTED: "Receitas Brutas Realizadas" less "Outras Deduções da Receita" (refunds, discounts and tax waived by
incentives, which some states book as revenue and then take out: R$ 15.2 bn of ICMS in Mato Grosso, 7.6 in Mato Grosso do Sul). The shares
passed on to municipalities and to the FUNDEB are NOT deducted: the tax was paid. Counted this way ICMS adds up to the R$ 862.9 bn that
Comsefaz published for 2025; gross it is 889.8. `gross` keeps the published gross figure of every tax.

State taxes       icms (with the poverty-fund surcharge), ipva, itcmd
Municipal taxes   iptu, iss, itbi

The Federal District collects both kinds under code 53: its municipal taxes are filed under Brasília (5300108), its state taxes under DF.
An entity that sent no accounts, or accounts without any line of taxes, is null. In accounts that do have taxes, a tax without a line is 0:
the annex leaves out what was not collected.
Town halls fill the accounts in themselves, and some do it wrong. Checked against their bimonthly report (RREO, annex 3, the same year):
- 16 book ISS on the line of ICMS and 21 book ITBI on the line of ITCMD. No town hall collects those state taxes, so MISFILED adds the lines up.
- A deduction with a minus sign is still a deduction.
- Accounts are null, not zero, if none of the three taxes has a line, if everything collected is deducted again, if an amount is negative,
  or if they are null in pipeline/data/corrections_br.json. That file also has the accounts replaced by the fiscal report or an audit court.
Fernando de Noronha (2605459) has no accounts: Pernambuco collects its ISS (R$ 20.6 million in the state's accounts), which is left out here.
The API answers one entity per request, and the catalogue asks for at most one request per second: a full download takes about 95 minutes.
Each answer is kept in dca2025/<code>.json, so an interrupted download goes on where it stopped.
"""

from __future__ import annotations

import json
import time
import urllib.request

from ..core import fetch
from ..core.corrections import corrected
from ..core.source import Source, SourceInfo
from ..core.store import atomic_write_text
from .ibge_localidades import IbgeLocalidades

YEAR = 2025
API = f"https://apidatalake.tesouro.gov.br/ords/siconfi/tt/dca?an_exercicio={YEAR}&no_anexo=DCA-Anexo%20I-C&id_ente="
FILE = f"dca-{YEAR}-taxes.json"
GROSS, OFF = "Receitas Brutas Realizadas", "Outras Deduções da Receita"
STATE = {"icms": "RO1.1.1.4.50.0.0", "ipva": "RO1.1.1.2.51.0.0", "itcmd": "RO1.1.1.2.52.0.0"}
MUNICIPAL = {"iptu": "RO1.1.1.2.50.0.0", "iss": "RO1.1.1.4.51.0.0", "itbi": "RO1.1.1.2.53.0.0"}
MISFILED = {"iss": STATE["icms"], "itbi": STATE["itcmd"]}  # in a town hall's accounts only: the Federal District does collect both
TAXES = "RO1.1.1.0.00.0.0"  # "Impostos": every set of accounts that is filled in has it
NORONHA, BRASILIA, DF = "2605459", "5300108", "53"


def taxes(items: list[dict], accounts: dict[str, str], misfiled: dict[str, str] | None = None) -> dict | None:
    """{tax: reais collected, "gross": {tax: reais}}, or None if the accounts have no line of these taxes or cannot be right.
    `misfiled`: a second line to add to a tax."""
    got = {}
    for x in items:
        key = (x["cod_conta"], x["coluna"])
        if key in got:
            raise ValueError(f"siconfi: {x['cod_ibge']} repeats {key}")
        got[key] = x["valor"]
    lines = {k: [a, *([misfiled[k]] if misfiled and k in misfiled else [])] for k, a in accounts.items()}
    if (TAXES, GROSS) not in got or not any((a, GROSS) in got for each in lines.values() for a in each):
        return None
    gross = {k: sum(got.get((a, GROSS)) or 0 for a in each) for k, each in lines.items()}
    net = {k: gross[k] - sum(abs(got.get((a, OFF)) or 0) for a in each) for k, each in lines.items()}
    if min(net.values()) < 0 or (sum(gross.values()) > 0 and round(sum(net.values())) == 0):
        return None
    return {**{k: round(v) for k, v in net.items()}, "gross": {k: round(v) for k, v in gross.items()}}


def ask(code: str) -> list[dict]:
    request = urllib.request.Request(API + code, headers={"User-Agent": fetch.USER_AGENT})
    with urllib.request.urlopen(request, timeout=90) as r:
        answer = json.loads(r.read())
    items = answer["items"]
    if answer["hasMore"] or answer["count"] != len(items) or any(str(x["cod_ibge"]) != code or x["exercicio"] != YEAR for x in items):
        raise ConnectionError(f"siconfi: unexpected answer for {code}")
    return items


class Siconfi(Source):
    info = SourceInfo(
        id="siconfi",
        title="Contas anuais de estados e municípios (Siconfi, DCA, anexo I-C)",
        publisher="Tesouro Nacional",
        homepage="https://siconfi.tesouro.gov.br/",
        license="ODbL",
        description="Impostos que cada estado e cada município arrecadou no ano, segundo as contas que ele mesmo entregou ao Tesouro: ICMS, IPVA e ITCMD "
        "dos estados; IPTU, ISS e ITBI dos municípios. Já sem restituições, descontos e imposto dispensado por incentivo.",
        used_for=["Impostos estaduais e municipais"],
    )
    info_en = {
        "title": "Annual accounts of states and municipalities (Siconfi, DCA, annex I-C)",
        "description": "Taxes each state and municipality collected in the year, from the accounts it sent to the National Treasury: ICMS (sales), "
        "IPVA (vehicles) and ITCMD (inheritance) for states; IPTU (property), ISS (services) and ITBI (property sales) for municipalities. "
        "Net of refunds, discounts and tax waived by incentives.",
        "used_for": ["State and municipal taxes"],
    }
    requires = ["ibge_localidades"]

    def codes(self) -> list[str]:
        munis = [c for c in IbgeLocalidades().rows() if c != BRASILIA]
        return sorted({c[:2] for c in munis} | {DF}) + munis

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        folder = self.raw_dir / f"dca{YEAR}"

        def collect(tmp):
            folder.mkdir(parents=True, exist_ok=True)
            for code in self.codes():
                path = folder / f"{code}.json"
                if path.exists() and not force:
                    continue
                items = ask(code)
                atomic_write_text(path, json.dumps({"count": len(items), "items": items}, ensure_ascii=False))
                time.sleep(1)
            wanted = {TAXES, *STATE.values(), *MUNICIPAL.values()}
            keep = {c: [x for x in json.loads((folder / f"{c}.json").read_text())["items"] if x["cod_conta"] in wanted] for c in self.codes()}
            tmp.write_text(json.dumps(keep, ensure_ascii=False), encoding="utf-8")

        fetch.save_with(self.id, API + "<code>", FILE, collect, force=force, note=" (one request per second)",
                        extra={"partial": "one answer per entity; only the lines of the taxes used"})

    def process(self):
        got = json.loads((self.raw_dir / FILE).read_text(encoding="utf-8"))
        if set(got) != set(self.codes()):
            raise ValueError("siconfi: the download is not complete")
        ufs = {code[:2]: m["uf"] for code, m in IbgeLocalidades().rows().items()}
        state = {ufs[c]: taxes(got[c], STATE) for c in got if len(c) == 2}
        if len(state) != 27 or None in state.values():
            raise ValueError("siconfi: a state without accounts")
        muni = {c: taxes(got[c], MUNICIPAL, MISFILED) for c in got if len(c) == 7}
        muni |= {c: (v := x["value"]) and {**v, "gross": dict(v)} for c, x in corrected("taxes").items()}
        muni[BRASILIA] = taxes(got[DF], MUNICIPAL)
        if muni[NORONHA]:
            raise ValueError("siconfi: Fernando de Noronha has accounts now; see the module comment")
        return {"vintage": f"Tesouro Nacional, Siconfi, DCA {YEAR}", "_files": [FILE], "year": YEAR, "state": state, "muni": dict(sorted(muni.items()))}
