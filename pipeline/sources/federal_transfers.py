"""Federal money paid to town halls and state governments in one year (Portal da Transparência, "Transferências"), in whole reais.

Covers constitutional shares (FPE, ITR, oil and mining royalties, the federal part of Fundeb), health, school meals, agreements and amendments. It is NOT all
federal spending: salaries, purchases, works run by the federal government itself, pensions and Bolsa Família are elsewhere, and so is the fund that pays for
the Federal District's police.

`muni`   paid to the town hall and its funds, WITHOUT the FPM: this file leaves out the extra 1% instalments of July, September and December (R$ 171.3 bn against
         the Treasury's 198.0), so the FPM comes from transfers.py. The two add up without counting money twice.
`state`  paid to the state government and its funds.
Whose money it is: a payment to public administration carries a municipality when the town gets it, and none when the state does. Money for non-profits,
companies and international bodies is left out. Codes are SIAFI's, translated with the CAUC file as in transfers.py.
"""

from __future__ import annotations

import csv
import io
import zipfile
from collections import Counter

from ..core.source import Source, SourceInfo
from ._kept import get
from .ibge_localidades import IbgeLocalidades
from .transfers import CAUC, CAUC_URL, siafi_codes

YEAR = 2025
MONTHS = [f"{YEAR}{m:02}" for m in range(1, 13)]
URL = "https://portaldatransparencia.gov.br/download-de-dados/transferencias/{}"
FPM = "0045"
ABROAD = {"", "MU"}  # what the file gives as the state of international bodies and foreign universities
TOWN, STATE, EITHER = "Administração Pública Municipal", "Administração Pública Estadual ou do Distrito Federal", "Administração Pública"


def cents(text: str) -> int:
    """'2417878,87' -> 241787887"""
    whole, comma, part = text.partition(",")
    if not (comma and len(part) == 2 and part.isdigit() and whole.lstrip("-").isdigit()):
        raise ValueError(f"federal_transfers: unexpected amount {text!r}")
    return int(whole + part)


def add_up(rows, codes: dict[str, tuple[str, str]], muni: Counter, state: Counter) -> int:
    """Adds the rows to `muni` (IBGE code) and `state` (abbreviation), in cents. Returns the FPM left out."""
    fpm = 0
    for r in rows:
        kind, siafi, uf = r["TIPO FAVORECIDO"].strip(), r["CÓDIGO MUNICÍPIO SIAFI"].strip(), r["UF"].strip()
        if kind not in (TOWN, STATE, EITHER) or uf in ABROAD:
            continue  # not a government in Brazil
        value = cents(r["VALOR TRANSFERIDO"])
        if kind != STATE and siafi:
            if r["AÇÃO"] == FPM:
                fpm += value
            else:
                muni[codes[siafi][0]] += value
        elif kind != TOWN:
            state[uf] += value
    return fpm


class FederalTransfers(Source):
    info = SourceInfo(
        id="federal_transfers",
        title="Transferências federais a estados e municípios",
        publisher="Portal da Transparência (CGU)",
        homepage="https://portaldatransparencia.gov.br/transferencias",
        license="Dados abertos do governo federal",
        description=f"Dinheiro federal pago em {YEAR} a prefeituras, fundos municipais e governos estaduais: cotas de impostos e royalties, parte federal do Fundeb, saúde, merenda, convênios e emendas. "
        "Não é todo o gasto federal: salários, compras e obras da própria União ficam fora.",
        used_for=["Dinheiro federal recebido", "Saldo com a União"],
    )
    info_en = {
        "title": "Federal transfers to states and municipalities",
        "description": f"Federal money paid in {YEAR} to town halls, municipal funds and state governments: shares of taxes and royalties, the federal part of Fundeb, health, school meals, agreements and amendments. "
        "It is not all federal spending: the federal government's own salaries, purchases and works are left out.",
        "used_for": ["Federal money received", "Balance with the federal government"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        self.download(CAUC_URL, CAUC, force=force, expect_binary=True)
        for m in MONTHS:
            get(self.id, URL.format(m), f"{m}.zip", force=force)

    def process(self):
        codes, muni, state, fpm = siafi_codes((self.raw_dir / CAUC).read_text(encoding="latin-1").splitlines()), Counter(), Counter(), 0
        for m in MONTHS:
            with zipfile.ZipFile(self.raw_dir / f"{m}.zip") as z, z.open(z.namelist()[0]) as raw:
                fpm += add_up(csv.DictReader(io.TextIOWrapper(raw, "latin-1", newline=""), delimiter=";"), codes, muni, state)
        known = IbgeLocalidades().rows()
        ufs = sorted({r["uf"] for r in known.values()})
        if set(state) != set(ufs) or set(muni) - set(known) or not 165 < fpm / 1e11 < 180:
            raise ValueError(f"federal_transfers: unexpected content: {sorted(set(state) ^ set(ufs))}, {sorted(set(muni) - set(known))[:5]}, FPM {fpm / 1e11:.1f} bn")
        return {"vintage": f"Portal da Transparência, {YEAR}", "_files": [CAUC, *(f"{m}.zip" for m in MONTHS)], "year": YEAR,
                "muni": {c: round(muni[c] / 100) for c in sorted(known)}, "state": {u: round(state[u] / 100) for u in ufs}}
