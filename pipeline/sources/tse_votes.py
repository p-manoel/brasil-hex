"""TSE votes by candidate and party: every office of 2026, and the mayors and councils elected since 2024, by municipality.

One result file per state, one row per candidate, voting zone and round. Only votes TSE counts as valid are added up; those for
candidacies refused and still under appeal ("Anulado sub judice") are kept apart, by state, from the party file.
Party totals of deputies include votes given to the party itself (`legenda`), so they exceed the sum of its candidates.
"""

from __future__ import annotations

import csv
import io
import os
import zipfile
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor

from ..core.source import Source, SourceInfo
from ..core.store import load_interim
from .tse import ABROAD, BASE, MAYOR_YEAR, YEAR, person

VOTES = f"votacao_candidato_munzona_{YEAR}"
PARTIES = f"votacao_partido_munzona_{YEAR}"
MUNICIPAL = f"votacao_candidato_munzona_{MAYOR_YEAR}"
UFS = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO".split()
# (office, round) -> key. `loc` = the state assembly, the Federal District's chamber included.
OFFICES = {("GOVERNADOR", "1"): "gov1", ("GOVERNADOR", "2"): "gov2", ("SENADOR", "1"): "sen", ("DEPUTADO FEDERAL", "1"): "fed",
           ("DEPUTADO ESTADUAL", "1"): "loc", ("DEPUTADO DISTRITAL", "1"): "loc"}
COLUMNS = ["SG_UF", "NR_TURNO", "DS_CARGO", "CD_MUNICIPIO", "SQ_CANDIDATO", "NR_CANDIDATO", "NM_URNA_CANDIDATO", "SG_PARTIDO", "QT_VOTOS_NOMINAIS_VALIDOS",
           "DS_SIT_TOT_TURNO", "DT_ELEICAO"]
PARTY_COLUMNS = ["SG_UF", "NR_TURNO", "DS_CARGO", "CD_MUNICIPIO", "SG_PARTIDO", "QT_VOTOS_NOMINAIS_VALIDOS", "QT_TOTAL_VOTOS_LEG_VALIDOS", "QT_VOTOS_NOMINAIS_ANUL_SUBJUD"]


def read(raw, columns):
    """The named columns of a TSE file, row by row."""
    rows = csv.reader(io.TextIOWrapper(raw, encoding="latin-1"), delimiter=";")
    head = next(rows)
    at = [head.index(c) for c in columns]
    for r in rows:
        yield [r[i] for i in at]


def won(result: str) -> bool:
    """"ELEITO", "ELEITO POR QP" or "ELEITO POR MÉDIA"; not "NÃO ELEITO" nor "SUPLENTE"."""
    return result.upper().startswith("ELEITO")


def tally(rows, codes: dict[str, str]) -> dict:
    """{"people": [[name, party, office, elected]], "muni": {IBGE code: {key: {person's index: votes}}}} of one state's rows."""
    index: dict[str, int] = {}
    people: list[list] = []
    muni: dict[str, dict] = defaultdict(lambda: defaultdict(lambda: defaultdict(int)))
    for uf, rnd, office, place, sq, _, name, party, votes, result, _ in rows:
        key = OFFICES.get((office.upper(), rnd))
        if key is None or uf == ABROAD:
            continue
        i = index.get(sq)
        if i is None:
            i = index[sq] = len(people)
            people.append([person(name), party, key[:3], False])
        if won(result):
            people[i][3] = True
        if n := int(votes):
            muni[codes[place.lstrip("0")]][key][i] += n
    return {"people": people, "muni": {c: {k: dict(v) for k, v in m.items()} for c, m in sorted(muni.items())}}


def party_tally(rows, codes: dict[str, str]) -> dict:
    """{"muni": {code: {"fed"|"loc": {party: votes}}}, "annulled": {key: votes under appeal in the state}}."""
    muni: dict[str, dict] = defaultdict(lambda: defaultdict(lambda: defaultdict(int)))
    annulled: dict[str, int] = defaultdict(int)
    for uf, rnd, office, place, party, own, legend, appeal in rows:
        key = OFFICES.get((office.upper(), rnd))
        if key is None or uf == ABROAD:
            continue
        annulled[key] += int(appeal)
        if key in ("fed", "loc") and (n := int(own) + int(legend)):
            muni[codes[place.lstrip("0")]][key][party] += n
    return {"muni": {c: {k: dict(v) for k, v in m.items()} for c, m in sorted(muni.items())}, "annulled": {k: n for k, n in annulled.items() if n}}


def read_state(job: tuple[str, str, str, dict]) -> dict:
    votes, parties, uf, codes = job
    with zipfile.ZipFile(votes) as z, z.open(f"{VOTES}_{uf}.csv") as raw:
        out = tally(read(raw, COLUMNS), codes)
    with zipfile.ZipFile(parties) as z, z.open(f"{PARTIES}_{uf}.csv") as raw:
        p = party_tally(read(raw, PARTY_COLUMNS), codes)
    return {**out, "parties": p["muni"], "annulled": p["annulled"]}


def president(rows, codes: dict[str, str]) -> dict:
    """First round for president: {"people": {ballot number: [name, party]}, "muni": {code: {number: votes}}, "total": {number: votes}} (abroad in total only)."""
    people, total = {}, defaultdict(int)
    muni: dict[str, dict] = defaultdict(lambda: defaultdict(int))
    for uf, rnd, office, place, _, number, name, party, votes, _, _ in rows:
        if office.upper() != "PRESIDENTE" or rnd != "1":
            continue
        people[number] = [person(name), party]
        total[number] += int(votes)
        if uf != ABROAD and int(votes):
            muni[codes[place.lstrip("0")]][number] += int(votes)
    return {"people": people, "muni": {c: dict(v) for c, v in sorted(muni.items())}, "total": dict(total)}


def municipal(rows, codes: dict[str, str]) -> tuple[dict, dict]:
    """(mayors, councils) by IBGE code, each from the last election that elected somebody; by-elections are in the same file.

    mayors: {date, round, votes: [[name, party, votes, elected]]}, the deciding round, most votes first.
    councils: {date, elected: [[name, party, votes]]}, most votes first.
    """
    found: dict = defaultdict(lambda: defaultdict(lambda: ["", "", 0, False]))  # (office, code, date, round) -> candidate -> row
    for _, rnd, office, place, sq, _, name, party, votes, result, date in rows:
        office = office.upper()
        if office == "PREFEITO" or office == "VEREADOR" and won(result):
            d, m, y = date.split("/")
            x = found[office, codes[place.lstrip("0")], f"{y}-{m}-{d}", int(rnd)][sq]
            x[0], x[1], x[2], x[3] = name, party, x[2] + int(votes), x[3] or won(result)
    last: dict = {}
    for (office, code, date, rnd), rows_ in found.items():
        if any(x[3] for x in rows_.values()) and (date, rnd) > last.get((office, code), ("", 0)):
            last[office, code] = (date, rnd)
    mayors, councils = {}, {}
    for (office, code), (date, rnd) in sorted(last.items()):
        got = sorted(([person(n), p, v, e] for n, p, v, e in found[office, code, date, rnd].values()), key=lambda x: (-x[2], x[0]))
        if office == "PREFEITO":
            if sum(x[3] for x in got) != 1:
                raise ValueError(f"tse_votes: not exactly one mayor elected in {code} on {date}")
            mayors[code] = {"date": date, "round": rnd, "votes": got}
        else:
            councils[code] = {"date": date, "elected": [x[:3] for x in got]}
    return mayors, councils


class TseVotes(Source):
    info = SourceInfo(
        id="tse_votes",
        title="Votos por candidato e partido, eleições de 2024 e 2026",
        publisher="Tribunal Superior Eleitoral (TSE)",
        homepage="https://dadosabertos.tse.jus.br/",
        license="Dados abertos do TSE (citar a fonte)",
        description="Votos de cada candidato e partido em 2026 para presidente (1º turno), governador, senador e deputados, por município; "
        "prefeitos e vereadores eleitos em 2024 e nas eleições suplementares seguintes.",
        used_for=["Lentes de partidos", "Eleições nos painéis"],
    )
    info_en = {
        "title": "Votes by candidate and party, 2024 and 2026 elections",
        "description": "Votes for each candidate and party in 2026 for president (first round), governor, senator and deputies, by municipality; "
        "mayors and councillors elected in 2024 and in the by-elections since.",
        "used_for": ["Party lenses", "Elections in the panels"],
    }
    requires = ["tse"]

    def fetch(self, force=False):
        for folder, name in (("votacao_candidato_munzona", VOTES), ("votacao_partido_munzona", PARTIES), ("votacao_candidato_munzona", MUNICIPAL)):
            self.download(f"{BASE}/{folder}/{name}.zip", f"{name}.zip", force=force, expect_binary=True)

    def process(self):
        codes = load_interim("tse")["codes"]
        votes, parties, old = (self.raw_dir / f"{n}.zip" for n in (VOTES, PARTIES, MUNICIPAL))
        with ProcessPoolExecutor(min(8, os.cpu_count() or 1)) as pool:  # São Paulo and Minas Gerais hold half the rows
            order = sorted(UFS, key=lambda u: "SP MG RS BA PR RJ".find(u) % 99)
            states = dict(zip(order, pool.map(read_state, [(str(votes), str(parties), u, codes) for u in order])))
        with zipfile.ZipFile(votes) as z, z.open(f"{VOTES}_BR.csv") as raw:
            first = president(read(raw, COLUMNS), codes)
        with zipfile.ZipFile(old) as z, z.open(f"{MUNICIPAL}_BRASIL.csv") as raw:
            mayors, councils = municipal(read(raw, COLUMNS), codes)
        elected = defaultdict(int)
        for s in states.values():
            for x in s["people"]:
                elected[x[2]] += x[3]
        print(f"    elected in 2026: {dict(elected)}; {len(mayors):,} mayors and {sum(len(c['elected']) for c in councils.values()):,} councillors in {len(councils):,} councils")
        if (elected["gov"], elected["sen"], elected["fed"]) != (27, 54, 513):
            raise ValueError("tse_votes: expected 27 governors, 54 senators and 513 federal deputies")
        return {
            "vintage": f"Eleições {MAYOR_YEAR} e {YEAR}", "_files": [f"{VOTES}.zip", f"{PARTIES}.zip", f"{MUNICIPAL}.zip"],
            "year": YEAR, "president": first, "states": {u: states[u] for u in UFS}, "mayors": mayors, "councils": councils,
        }
