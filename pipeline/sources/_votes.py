"""Shared by the two houses of Congress: how often members voted as the government asked.

A vote counts when the government's leader asked for Yes or No. Yes, No, abstention and obstruction are compared with that request;
absences, blank votes and whoever was in the chair are left out. A vote is contested when the losing side had at least a tenth of the Yes
and No votes. The party and state are the ones each member had on the day.
"""

from __future__ import annotations

from collections import Counter, defaultdict

CONTESTED = 0.10
YEARS = (2023, 2024, 2025, 2026)
YES, NO = "sim", "não"
COUNTED = {YES, NO, "abstenção", "obstrução"}
NAMES = {"pcdob": "PCdoB", "pc do b": "PCdoB", "progressistas": "PP", "podemos": "PODE", "s.part.": None, "s/partido": None, "-": None, "": None}


def party(name: str | None) -> str | None:
    """One spelling for each party in both houses; None = no party."""
    name = (name or "").strip()
    return NAMES.get(name.lower(), name)


def contested(yes: int, no: int) -> bool:
    return yes + no > 0 and min(yes, no) >= CONTESTED * (yes + no)


def tally(votes) -> dict:
    """votes: (the government's request, [(vote, party, state)]) of each roll call, in lower case.
    -> {"all" | "contested": {"votes": n, "nation": [with, of], "party": {…}, "uf": {…}}}. Members without a party are only in "nation" and "uf"."""
    out = {k: {"votes": 0, "nation": [0, 0], "party": defaultdict(lambda: [0, 0]), "uf": defaultdict(lambda: [0, 0])} for k in ("all", "contested")}
    for asked, ballots in votes:
        count = Counter(b[0] for b in ballots)
        for k in ("all", "contested") if contested(count[YES], count[NO]) else ("all",):
            t = out[k]
            t["votes"] += 1
            for vote, who, uf in ballots:
                if vote not in COUNTED:
                    continue
                for pair in (t["nation"], t["uf"][uf], *([t["party"][who]] if who else [])):
                    pair[0] += vote == asked
                    pair[1] += 1
    return {k: {**t, "party": dict(t["party"]), "uf": dict(t["uf"])} for k, t in out.items()}
