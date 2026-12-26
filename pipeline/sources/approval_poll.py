"""Approval of the federal government by state, from the poll that Genial/Quaest held in the 27 states in December 2026.

A private poll quoted by the press, typed by hand in pipeline/data/approval_br.json: there is no official figure and no file to download, so this source cites no
file. It is the mood the next president starts from, not a forecast. Each state has its own margin of error, 2 to 3 points.
"""

from __future__ import annotations

import json
from pathlib import Path

from ..core.source import Source, SourceInfo

TYPED = Path(__file__).parent.parent / "data" / "approval_br.json"


class ApprovalPoll(Source):
    info = SourceInfo(
        id="approval_poll",
        title="Aprovação do governo federal por estado (Genial/Quaest)",
        publisher="Quaest, com o banco Genial",
        homepage=json.loads(TYPED.read_text(encoding="utf-8"))["url"],
        license="Pesquisa de opinião divulgada pela imprensa (citar o instituto)",
        description="Pesquisa de 16 a 20 de dezembro de 2026, com 25.786 entrevistas nos 27 estados. Copiada à mão da imprensa. É uma pesquisa privada, não um dado oficial.",
        used_for=["Aprovação do governo"],
    )
    info_en = {
        "title": "Approval of the federal government by state (Genial/Quaest)",
        "description": "Poll of 16 to 20 December 2026, with 25,786 interviews in the 27 states. Typed by hand from the press. It is a private poll, not an official figure.",
        "used_for": ["Approval of the government"],
    }

    def fetch(self, force=False):
        """Nothing to download."""

    def process(self):
        d = json.loads(TYPED.read_text(encoding="utf-8"))
        if len(d["approve"]) != 27 or any(not 0 <= v <= 100 for v in d["approve"].values()):
            raise ValueError("approval_poll: one share per state")
        keep = ("poll", "start", "end", "interviews", "margin", "url", "nation")
        return {"vintage": "Genial/Quaest, 2026-12-20", "_files": [], **{k: d[k] for k in keep}, "states": d["approve"]}
