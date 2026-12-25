"""The Senate: votes against what the government asked for (rules in _votes.py), the 27 senators whose term runs to 2031, and the constitutional
amendments ready for its floor (the rule for bills is in camara_bills.py). Only totals of the votes leave this module.

The API answers without a declared size, but in chunks, so a cut answer raises an error instead of being kept.
"""

from __future__ import annotations

import json

from ..core.source import Source, SourceInfo
from ._votes import NO, YEARS, YES, party, tally

BASE = "https://legis.senado.leg.br/dadosabertos"
SITTING, PEC = "atual.json", "pec-tramitando.json"
STAGE = "PRONTO PARA DELIBERAÇÃO DO PLENÁRIO"
REACHED = "2023-02-01"  # reached that stage in the legislature of 2023 to 2027
NEXT = "58"  # the legislature that starts on 1 February 2027


def year(votes: list[dict]) -> dict:
    guided, secret, used = 0, 0, []
    for v in votes:
        asked = {o["voto"].lower() for o in v["orientacoesLideranca"] if o["partido"] == "Governo"} & {YES, NO}
        if not asked:
            continue
        guided += 1
        (one,) = asked  # two requests for one roll call are an error
        ballots = [((b["voto"] or "").lower(), party(b["partido"]), b["uf"]) for b in v["votosParlamentar"] or []]
        count = [sum(b[0] == side for b in ballots) for side in (YES, NO)]
        if not any(count):
            secret += 1
        elif count != [v["qtdVotosSim"], v["qtdVotosNao"]]:
            raise ValueError(f"senado: roll call {v['codigoVotacaoSve']} differs from its printed score")
        else:
            used.append((one, ballots))
    return {"roll_calls": len(votes), "guided": guided, "secret": secret, **tally(used)}


def staying(people: list[dict]) -> list[dict]:
    """Senators in office whose term runs through the next legislature."""
    out = []
    for p in people:
        who, term = p["IdentificacaoParlamentar"], p["Mandato"]
        if term.get("SegundaLegislaturaDoMandato", {}).get("NumeroLegislatura") == NEXT:
            out.append({"uf": term["UfParlamentar"], "name": who["NomeParlamentar"], "party": party(who.get("SiglaPartidoParlamentar"))})
    return sorted(out, key=lambda x: (x["uf"], x["name"]))


def ready(rows: list[dict]) -> list[dict]:
    out = []
    for r in rows:
        if r.get("situacaoAtual") == STAGE and r["dataSituacaoAtual"][:10] >= REACHED:
            kind, number = r["identificacao"].split(" ", 1)
            number, y = number.split("/")
            out.append({"house": "senado", "id": str(r["id"]), "kind": kind, "number": int(number), "year": int(y[:4]), "last": r["dataSituacaoAtual"][:10], "official": r["ementa"]})
    return sorted(out, key=lambda b: (b["year"], b["number"]))


class SenadoVotes(Source):
    info = SourceInfo(
        id="senado_votes",
        title="Senado: votações, senadores e propostas prontas para o plenário",
        publisher="Senado Federal",
        homepage="https://www12.senado.leg.br/dados-abertos",
        license="Dados abertos",
        description="Voto de cada senador no plenário, de 2023 a 2026, comparado com o que a liderança do governo pediu (o site mostra só somas); os 27 senadores com mandato até 2031; e as propostas de emenda à Constituição prontas para votação.",
        used_for=["Senado de 2027", "Votos com o governo no Senado", "Projetos prontos para votação"],
    )
    info_en = {
        "title": "Senate: roll calls, senators and proposals ready for the floor",
        "description": "Each senator's vote on the floor, 2023 to 2026, compared with what the government's leader asked for (the site shows only totals); the 27 senators whose term runs to 2031; and the constitutional amendments ready to be voted.",
        "used_for": ["Senate of 2027", "Votes with the government in the Senate", "Bills ready to be voted"],
    }

    def fetch(self, force=False):
        for path, name in [("senador/lista/atual", SITTING), ("processo?sigla=PEC&tramitando=S", PEC),
                           *((f"plenario/votacao/orientacaoBancada/{y}0101/{y}1231", f"orientacao-{y}.json") for y in YEARS)]:
            self.download(f"{BASE}/{path}", name, force=force, headers={"Accept": "application/json"}, expect_binary=True)

    def process(self):
        def load(name):
            return json.loads((self.raw_dir / name).read_text(encoding="utf-8"))

        years = {str(y): year(load(f"orientacao-{y}.json")["votacoes"]) for y in YEARS}
        people = staying(load(SITTING)["ListaParlamentarEmExercicio"]["Parlamentares"]["Parlamentar"])
        if len(people) != 27 or len({p["uf"] for p in people}) != 27:
            raise ValueError(f"senado: {len(people)} senators with a term to 2031, not one per state")
        bills = ready(load(PEC))
        print(f"    {sum(y['guided'] for y in years.values())} roll calls with a request, {len(people)} senators to 2031, {len(bills)} amendments ready for the floor")
        return {"vintage": f"Senado, {YEARS[0]}-{YEARS[-1]}", "_files": [SITTING, PEC, *(f"orientacao-{y}.json" for y in YEARS)], "years": years, "senators": people, "bills": bills}
