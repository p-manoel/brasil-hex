"""Violence against women notified by health services (Ministry of Health, Sinan), by municipality of residence, from TabNet (see _tabnet.py), and
the women counted by the 2022 census.

Every health service must notify the violence it treats or suspects: physical, sexual, psychological and others, by anyone. Notifications marked as self-harm
are left out; those where that was not said (ignored or blank) stay in. It counts notifications, not women or crimes: many cases never reach
a health service, and a place that notifies more shows more. A municipality without a row had none: 0. Women of every age are included.
"""

from __future__ import annotations

import json

from ..core.source import Source, SourceInfo
from . import _tabnet
from .ibge_localidades import IbgeLocalidades
from .sidra import url_of

YEAR = 2025
FILE, WOMEN_FILE = f"women_violence_{YEAR}.html", "women.json"
WOMEN = "t/9514/n1/all/n6/all/v/93/p/2022/c2/5/c287/100362/c286/113635"
FEMALE, NOT_SELF_HARM = "4", ("2", "3", "4")  # places in the form's own lists: Feminino; Não, Ignorado, Em Branco


def form() -> str:
    asked = _tabnet.body("Município_de_residência", _tabnet.NO_COLUMN, "Freqüência", f"violebr{YEAR % 100}.dbf", SSexo=FEMALE)
    return asked + "".join("&" + _tabnet.quote("SLesão_Autoprov", encoding="latin-1") + f"={x}" for x in NOT_SELF_HARM)


def women(rows: list[dict]) -> dict[str, int]:
    got = {r["D1C"]: int(r["V"]) for r in rows}
    brazil = got.pop("1")
    if sum(got.values()) != brazil:
        raise ValueError(f"women_violence: municipalities add up to {sum(got.values()):,} women, not {brazil:,}")
    return got


class WomenViolence(Source):
    info = SourceInfo(
        id="women_violence",
        title="Sinan: violência contra a mulher notificada pela saúde",
        publisher="Ministério da Saúde / DataSUS",
        homepage="https://datasus.saude.gov.br/informacoes-de-saude-tabnet/",
        license="Dados abertos do governo federal",
        description="Notificações de violência contra mulheres de todas as idades, sem as autoprovocadas, pelo município em que moravam; e mulheres no Censo 2022 (IBGE).",
        used_for=["Violência contra a mulher"],
    )
    info_en = {
        "title": "Sinan: violence against women notified by health services",
        "description": "Notifications of violence against women of all ages, without self-harm, by the municipality where they lived; and women in the 2022 census (IBGE).",
        "used_for": ["Violence against women"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        _tabnet.download(self.id, "sinannet/cnv/violebr.def", form(), FILE, force=force)
        self.download(url_of(WOMEN), WOMEN_FILE, force=force)

    def process(self):
        found, unplaced, total = _tabnet.add_up([self.raw_dir / FILE], {"Freq": "notified"})
        people = women(json.loads((self.raw_dir / WOMEN_FILE).read_text(encoding="utf-8-sig")))
        print(f"    {total['notified']:,} notifications, {unplaced['notified']:,} without a municipality; {len(found):,} municipalities")
        return {"vintage": f"Sinan {YEAR}", "_files": [FILE, WOMEN_FILE], "year": YEAR, "unplaced": unplaced["notified"], "total": total["notified"],
                "muni": {c: {"women": n, "notified": found.get(c, {"notified": 0})["notified"]} for c, n in sorted(people.items())},
                "new": {c: v["notified"] for c, v in found.items() if c not in people}}
