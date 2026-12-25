"""Figures corrected by hand, all in one reviewed place: pipeline/data/corrections_br.json.

Each entry replaces what an import read for one municipality: `figure` (FIGURES), `geoid`, `value`, `why`, and the `source` and `url` of the official document
that has the right value. `value` null: the published figure is proven wrong and no source has the right one. Never an estimate of ours, such as a third of
accounts that hold the year three times. An elected office also has the `month` its value is of.
`case` is the id of its case in audit_br.json, which tells the reader; pipeline/build/audit.py stops the build when the two disagree.
The imports apply it, so a corrected value enters the totals of cities, states and Brazil like any other. After an edit, process the source again.
"""

import json

from .paths import ROOT

FILE = ROOT / "pipeline" / "data" / "corrections_br.json"
OFFICES = ("mayor", "deputy", "councillor")
LINES = ("consulting", "daily")  # single lines of accounts that are otherwise used
COUNCIL = "council"  # one area of the spending: the municipal council's
COUNCIL_PAYROLL = "council_payroll"  # what the council spent on people, in its own report
COUNCIL_RETIRED = "council_retired"  # its line of pensions alone
FIGURES = ("taxes", "areas", COUNCIL, COUNCIL_PAYROLL, COUNCIL_RETIRED, "payroll", *LINES, "staff", *OFFICES)


def entries() -> list[dict]:
    return json.loads(FILE.read_text(encoding="utf-8"))


def corrected(figure: str) -> dict[str, dict]:
    """{municipality: its entry} of one figure."""
    return {x["geoid"]: x for x in entries() if x["figure"] == figure}
