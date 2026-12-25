"""How federal deputies voted against what the government asked for on the floor of the Chamber (rules in _votes.py). Only totals leave this module.

Left out: roll calls without a request from the government ("Liberado" is none), secret ones, and those where the file and the score printed by the Chamber
differ by more than MISPRINT votes on either side (one, in 2024: 315 to 87 in the file, 35 to 375 printed).

The server cuts long transfers, and a cut file still reads as a whole one, only with fewer votes, so they are fetched with `resume=True`.
"""

from __future__ import annotations

import csv
import re
from collections import defaultdict

from ..core.source import Source, SourceInfo
from ._votes import NO, YEARS, YES, party, tally

BASE = "https://dadosabertos.camara.leg.br/arquivos/{0}/csv/{0}-{1}.csv"
FILES = ("votacoes", "votacoesVotos", "votacoesOrientacoes")
MISPRINT = 20
SCORE = re.compile(r"Sim:?\s*(\d+)\s*[;,.]\s*[Nn]ão:?\s*(\d+)")


def read(path):
    csv.field_size_limit(10**9)
    with open(path, encoding="utf-8-sig", newline="") as f:
        yield from csv.DictReader(f, delimiter=";")


def requests(rows) -> dict[str, str]:
    """Roll call -> what the government's leader asked for. Two different requests for one roll call are an error."""
    out: dict[str, str] = {}
    for r in rows:
        asked = r["orientacao"].lower()
        if r["siglaBancada"] == "Governo" and asked in (YES, NO) and out.setdefault(r["idVotacao"], asked) != asked:
            raise ValueError(f"camara_votes: two requests of the government for {r['idVotacao']}")
    return out


def misprinted(text: str, ballots: list) -> bool:
    """Whether the ballots differ from the score written in the description of the roll call by more than MISPRINT."""
    m = SCORE.search(text)
    count = [sum(b[0] == side for b in ballots) for side in (YES, NO)]
    return bool(m) and max(abs(int(m[1]) - count[0]), abs(int(m[2]) - count[1])) > MISPRINT


def year(floor_rows, vote_rows, request_rows) -> dict:
    floor = {r["id"]: r["descricao"] for r in floor_rows if r["siglaOrgao"] == "PLEN"}
    asked, ballots, seen = requests(request_rows), defaultdict(list), set()
    for r in vote_rows:
        key = r["idVotacao"], r["deputado_id"]
        if key[0] in floor and key not in seen:
            seen.add(key)
            ballots[key[0]].append((r["voto"].lower(), party(r["deputado_siglaPartido"]), r["deputado_siglaUf"]))
    guided = [v for v in ballots if v in asked]
    out = sorted(v for v in guided if misprinted(floor[v], ballots[v]) or not any(b[0] in (YES, NO) for b in ballots[v]))
    return {"roll_calls": len(ballots), "guided": len(guided), "left_out": out, **tally((asked[v], ballots[v]) for v in guided if v not in out)}


class CamaraVotes(Source):
    info = SourceInfo(
        id="camara_votes",
        title="Votações nominais do plenário da Câmara e orientação do governo",
        publisher="Câmara dos Deputados",
        homepage="https://dadosabertos.camara.leg.br/",
        license="Dados abertos",
        description="Voto de cada deputado federal no plenário, de 2023 a 2026, comparado com o que a liderança do governo pediu. O site mostra só somas por partido e por estado.",
        used_for=["Votos com o governo, por partido e por estado", "Lente Votos com o governo"],
    )
    info_en = {
        "title": "Roll calls on the Chamber's floor and what the government asked for",
        "description": "Each federal deputy's vote on the floor, 2023 to 2026, compared with what the government's leader asked for. The site shows only totals by party and by state.",
        "used_for": ["Votes with the government, by party and by state", "Votes with the government lens"],
    }

    def fetch(self, force=False):
        for y in YEARS:
            for name in FILES:
                self.download(BASE.format(name, y), f"{name}-{y}.csv", force=force, expect_binary=True, resume=True)

    def process(self):
        years = {str(y): year(*(read(self.raw_dir / f"{n}-{y}.csv") for n in FILES)) for y in YEARS}
        for y, d in years.items():
            print(f"    {y}: {d['roll_calls']} roll calls, {d['guided']} with a request, " + ", ".join(f"{d[k]['nation'][0] / d[k]['nation'][1]:.1%} of {k}" for k in ("all", "contested")))
        return {"vintage": f"Câmara, {YEARS[0]}-{YEARS[-1]}", "_files": [f"{n}-{y}.csv" for n in FILES for y in YEARS], "years": years}
