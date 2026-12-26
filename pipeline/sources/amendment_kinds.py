"""Budget amendments of deputies and senators by kind, by subject and by party of the author (Portal da Transparência), in whole reais.

Reads the archive that amendments.py downloads. Each figure is [committed, paid] out of that year's budget; payments of earlier years' amendments are left out.
Party: the one the author had at the last roll call of 2023 to 2026 (deputies) or has in the Senate's list. The file names every author: only sums by party leave
this module, and authors whose name matches neither list are added up under null.
"""

from __future__ import annotations

import csv
import io
import json
import unicodedata
import zipfile
from collections import defaultdict

from ..core.source import Source, SourceInfo
from ._votes import YEARS, party
from .amendments import ARCHIVE, Amendments, cents
from .camara_votes import CamaraVotes, read

MEMBER = "EmendasParlamentares.csv"
SENATORS = "https://legis.senado.leg.br/dadosabertos/senador/lista/legislatura/55/57"
KINDS = {"Emenda Individual - Transferências Especiais": "direct", "Emenda Individual - Transferências com Finalidade Definida": "individual", "Emenda de Bancada": "state", "Emenda de Comissão": "committee",
         "Emenda de Relator": "rapporteur"}
SUBJECT_YEAR = 2026


def key(name: str) -> str:
    plain = unicodedata.normalize("NFD", name.split("(")[0]).encode("ascii", "ignore").decode()
    return " ".join(plain.upper().replace(".", " ").split())


def add_up(rows, parties: dict) -> dict:
    kinds, subjects, by = defaultdict(lambda: [0, 0]), defaultdict(lambda: [0, 0]), defaultdict(lambda: [0, 0])
    for r in rows:
        if r["Ano da Emenda"] not in map(str, YEARS):
            continue
        year, kind = r["Ano da Emenda"], KINDS[r["Tipo de Emenda"]]
        money = cents(r["Valor Empenhado"]), cents(r["Valor Pago"])
        targets = [kinds[year, kind]]
        if year == str(SUBJECT_YEAR):
            targets.append(subjects[r["Nome Função"], kind])
        if kind in ("direct", "individual"):
            targets.append(by[year, parties.get(key(r["Nome do Autor da Emenda"]))])
        for t in targets:
            t[0] += money[0]
            t[1] += money[1]

    def rows_of(d):
        return [[*k, *(round(c / 100) for c in v)] for k, v in sorted(d.items(), key=lambda x: (-x[1][0], str(x[0]))) if any(v)]

    return {"kinds": rows_of(kinds), "subjects": rows_of(subjects), "parties": rows_of(by)}


class AmendmentKinds(Source):
    requires = ["amendments", "camara_votes"]
    info = SourceInfo(
        id="amendment_kinds",
        title="Emendas parlamentares por tipo, área e partido",
        publisher="Portal da Transparência (Controladoria-Geral da União)",
        homepage="https://portaldatransparencia.gov.br/emendas",
        license="Dados abertos",
        description="Quanto do orçamento de cada ano deputados e senadores destinaram, por tipo de emenda, área do gasto e partido do autor. O site mostra só somas.",
        used_for=["Emendas parlamentares"],
    )
    info_en = {
        "title": "Budget amendments by kind, area and party",
        "description": "How much of each year's budget deputies and senators steered, by kind of amendment, area of spending and party of the author. The site shows only totals.",
        "used_for": ["Budget amendments"],
    }

    def fetch(self, force=False):
        self.download(SENATORS, "senadores.json", force=force, headers={"Accept": "application/json"}, expect_binary=True)

    def process(self):
        doc = json.loads((self.raw_dir / "senadores.json").read_text(encoding="utf-8"))
        parties = {}
        for p in doc["ListaParlamentarLegislatura"]["Parlamentares"]["Parlamentar"]:
            who = p["IdentificacaoParlamentar"]
            parties[key(who["NomeParlamentar"])] = party(who.get("SiglaPartidoParlamentar"))
        for y in YEARS:  # a deputy's latest party wins
            for r in read(CamaraVotes().raw_dir / f"votacoesVotos-{y}.csv"):
                parties[key(r["deputado_nome"])] = party(r["deputado_siglaPartido"])
        with zipfile.ZipFile(Amendments().raw_dir / ARCHIVE[0]) as z, z.open(MEMBER) as f:
            out = add_up(csv.DictReader(io.TextIOWrapper(f, "latin-1"), delimiter=";"), parties)
        whole = {y: sum(m for yy, _, m, _ in out["parties"] if yy == y) for y in map(str, YEARS)}
        lost = {y: sum(m for yy, p, m, _ in out["parties"] if yy == y and p is None) for y in map(str, YEARS)}
        print("    " + "; ".join(f"{y}: R$ {sum(m for yy, _, m, _ in out['kinds'] if yy == y) / 1e9:.1f} bn committed, {lost[y] / whole[y]:.1%} of individual ones without a party" for y in whole))
        return {"vintage": f"{YEARS[0]}-{YEARS[-1]}, até 2026-12-25", "_files": ["senadores.json"], "years": list(YEARS), "subject_year": SUBJECT_YEAR, **out}
