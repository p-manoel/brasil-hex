"""votes-<uf>.json, one per state: every office of 2026 and the mayors and councils elected since 2024.

Loaded only when a panel of the state opens. Everybody elected is listed; of the others, only the most voted in each place.
A race is [valid votes, [[person's index, votes], ...]], most votes first. Cities of several municipalities are added up here,
from all votes, because a list cut to the most voted cannot be added up in the browser.
"""

from __future__ import annotations

from collections import Counter, defaultdict

from ..core.store import write_web
from .munibase import INTERIMS, base

UFS = "ac al am ap ba ce df es go ma mg ms mt pa pb pe pi pr rj rn ro rr rs sc se sp to".split()
REQUIRES = list(INTERIMS)
PRODUCES = [f"votes-{u}.json" for u in UFS]

RACES = ("gov1", "gov2", "sen", "fed", "loc")
DEPUTIES = ("fed", "loc")
TOP, TOP_PARTIES, TOP_MAYORS = 5, 6, 5


def ranked(votes: dict, n: int | None = None) -> list[list]:
    """[[key, votes], ...], most votes first; ties by key, so a rebuild gives the same file."""
    return [[k, v] for k, v in sorted(votes.items(), key=lambda x: (-x[1], str(x[0])))[:n] if v]


def added(rows) -> dict[str, Counter]:
    """Several {race: {key: votes}} added up."""
    out: dict[str, Counter] = defaultdict(Counter)
    for r in rows:
        for race, votes in r.items():
            out[race].update(votes)
    return out


class People:
    """The people a file names, each once: [name, party, elected]."""

    def __init__(self, source: list[list]):
        self.source, self.at, self.list = source, {}, []

    def index(self, i: str) -> int:
        if i not in self.at:
            name, party, _, elected = self.source[int(i)]
            self.at[i] = len(self.list)
            self.list.append([name, party, int(elected)])
        return self.at[i]

    def race(self, votes: dict, valid: int | None = None, keep=None) -> list:
        """keep: which people to list; by default the most voted."""
        rows = ranked(votes) if keep else ranked(votes, TOP)
        return [sum(votes.values()) if valid is None else valid, [[self.index(i), v] for i, v in rows if not keep or keep(i)]]


def place(people: People, votes: dict, parties: dict) -> dict:
    """The 2026 races of a municipality or city."""
    out = {}
    for race in RACES:
        if race in votes:
            total = sum(parties[race].values()) if race in DEPUTIES else None
            out[race] = people.race(votes[race], total)
            if race in DEPUTIES:
                out[f"{race}_parties"] = ranked(parties[race], TOP_PARTIES)
    return out


def state(people: People, source: dict) -> dict:
    """The races of a whole state: every elected deputy, and each party's votes and seats."""
    votes, parties = added(source["muni"].values()), added(source["parties"].values())
    elected = lambda i: source["people"][int(i)][3]  # noqa: E731
    out = {r: people.race(votes[r]) for r in RACES if r in votes and r not in DEPUTIES}
    for r in DEPUTIES:
        seats = Counter(source["people"][int(i)][1] for i in votes[r] if elected(i))
        out[r] = people.race(votes[r], sum(parties[r].values()), elected)
        rows = [[p, v, seats[p]] for p, v in ranked(parties[r])]
        out[f"{r}_parties"] = sorted(rows, key=lambda x: (-x[2], -x[1]))
    return out


def first_round(votes: dict) -> list:
    return [sum(votes.values()), ranked(votes, TOP)]


def build() -> None:
    b = base()
    data = b.others["tse_votes"]
    if data is None:
        print("    NOTE tse_votes not processed: no votes-<uf>.json")
        return
    y, m, _ = max(x["date"] for x in data["mayors"].values()).split("-")
    head = {"version": 1, "vintage": f"Eleições de 2024 e 2026 e suplementares até {m}/{y}", "vintage_en": f"2024 and 2026 elections and by-elections up to {m}/{y}"}
    president = data["president"]["muni"]
    home = {c: u for u, s in data["states"].items() for c in s["muni"]}
    for uf in UFS:
        source = data["states"][uf.upper()]
        people = People(source["people"])
        munis, cities = {}, {}
        for code, votes in source["muni"].items():
            x = {"pres1": first_round(president[code]), **place(people, votes, source["parties"][code])}
            if mayor := data["mayors"].get(code):
                v = mayor["votes"]
                x["mayor"] = {"date": mayor["date"], "round": mayor["round"], "valid": sum(r[2] for r in v), "votes": [[*r[:3], int(r[3])] for r in v[:TOP_MAYORS]]}
            if council := data["councils"].get(code):
                x["council"] = council
            munis[code] = x
        for cid, idx in b.members.items():
            codes = [b.codes[i] for i in idx]
            if len(codes) < 2 or home[cid] != uf.upper():
                continue
            pres = first_round(added({"p": president[c]} for c in codes)["p"])
            if {home[c] for c in codes} == {uf.upper()}:
                cities[cid] = {"pres1": pres, **place(people, added(source["muni"][c] for c in codes), added(source["parties"][c] for c in codes))}
            else:  # each state has its own candidates; only the parties can be added up
                fed = added(data["states"][home[c]]["parties"][c] for c in codes)["fed"]
                cities[cid] = {"pres1": pres, "fed": [sum(fed.values()), []], "fed_parties": ranked(fed, TOP_PARTIES)}
        whole = {"pres1": first_round(added({"p": president[c]} for c in source["muni"])["p"]), **state(people, source)}
        write_web(f"votes-{uf}.json", {**head, "uf": uf.upper(), "state": whole, "cities": cities, "munis": munis, "people": people.list})
