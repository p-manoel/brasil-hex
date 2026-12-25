"""What became of the president's provisional measures and vetoes (Senate and Congress open data), 2019 to 2026.

Provisional measure (MP): in force the day it is issued; Congress has 60 days, renewable once, not counting recess (Constitution, art. 62).
  law       passed as sent or with changes
  lapsed    ran out of time, or refused before a vote on the merits: what it did in the meantime stays valid unless Congress rules otherwise
  rejected  voted down
  revoked   withdrawn by another measure
  open      still running on DAY
`credit` marks the ones that only open extraordinary spending. They are counted apart: the money is spent within weeks, so few of them are ever voted.

Veto: stands unless more than half of the deputies and more than half of the senators vote against it (art. 66).
  kept, partly, overturned, moot (the bill lost its purpose), open

The API leaves the result of some decided vetoes blank. For those, the result comes from each vetoed provision, in the file of the veto.
"""

from __future__ import annotations

import json
import re

from ..core.source import Source, SourceInfo

BASE = "https://legis.senado.leg.br/dadosabertos"
DAY = "2026-12-25"
YEARS = range(2019, 2027)
DETAILED = range(2022, 2027)  # years with vetoes that had no printed result on DAY
JSON = {"Accept": "application/json"}
MEASURE = {"APROVADO_PLV": "law", "APROVADO_NA_INTEGRA": "law", "PERDA_EFICACIA": "lapsed", "SEM_EFICACIA": "lapsed", "INADIMITIDA_URGENCIA": "lapsed", "IMPUGNADO_PRESIDENCIA": "lapsed",
           "REJEITADO_PLENARIO_CD": "rejected", "REVOGADO": "revoked"}
VETO = {"MANTIDA_MATE": "kept", "MANTIDO_PARCIALMENTE": "partly", "REJEITADO_PLENARIO": "overturned", "PREJUDICADO": "moot"}
CREDIT = re.compile(r"^\s*abre\s+crédito", re.I)
MONEY = re.compile(r"valor de R\$\s*([\d.]+),\d\d")


def as_list(x) -> list:
    return x if isinstance(x, list) else [x] if x else []


def measure(r: dict) -> dict:
    kind, number = r["identificacao"].split(" ", 1)
    n, year = number.split("/")
    if kind != "MPV":
        raise ValueError(f"congress_acts: {r['identificacao']} is not a provisional measure")
    if r["tramitando"] == "Sim":
        result = "open"
    elif r.get("siglaTipoDeliberacao"):
        result = MEASURE[r["siglaTipoDeliberacao"]]
    else:  # closed, with no decision written yet
        result = {"SEM EFICÁCIA": "lapsed", "REVOGADA": "revoked"}[r["situacaoAtual"]]
    text, money = " ".join(r["ementa"].split()), MONEY.search(r["ementa"])
    credit = bool(CREDIT.match(text))
    return {"number": int(n), "year": int(year), "date": r["dataApresentacao"][:10], "decided": (r.get("dataDeliberacao") or "")[:10] or None, "result": result,
            "changed": r.get("siglaTipoDeliberacao") == "APROVADO_PLV", "credit": credit, "money": int(money[1].replace(".", "")) if credit and money else None, "official": text}


def by_provision(parts: list[dict]) -> str:
    """The result of a veto from its provisions: any still waiting keeps it open."""
    now = {p.get("Situacao") for p in parts}
    if now == {"Mantido"}:
        return "kept"
    if now == {"Rejeitado"}:
        return "overturned"
    if now and now <= {"Mantido", "Rejeitado", "Prejudicado"}:
        return "partly" if {"Mantido", "Rejeitado"} <= now else "kept" if "Mantido" in now else "overturned" if "Rejeitado" in now else "moot"
    return "open"


def veto(r: dict, card: dict | None, parts: list[dict] | None) -> dict:
    n, year = r["identificacao"].split(" ", 1)[1].split("/")
    said = r.get("siglaTipoDeliberacao")
    result = VETO[said] if said else by_provision(parts) if parts else "open" if r["tramitando"] == "Sim" else "moot" if r.get("situacaoAtual") == "PREJUDICADA" else None
    if result is None:
        raise ValueError(f"congress_acts: no result for {r['identificacao']}")
    return {"number": int(n), "year": int(year), "date": r["dataApresentacao"][:10], "result": result, "total": card["Total"] == "Sim" if card else "veto total" in r["ementa"][:12].lower(),
            "subject": " ".join(card["Assunto"].split()) if card and card.get("Assunto") else None}


class CongressActs(Source):
    info = SourceInfo(
        id="congress_acts",
        title="Medidas provisórias e vetos no Congresso",
        publisher="Senado Federal e Congresso Nacional",
        homepage="https://legis.senado.leg.br/dadosabertos/",
        license="Dados abertos",
        description="O que aconteceu com cada medida provisória editada e cada veto feito de 2019 a 2026: virou lei, perdeu a validade, foi mantido ou derrubado.",
        used_for=["Medidas provisórias", "Vetos"],
    )
    info_en = {
        "title": "Provisional measures and vetoes in Congress",
        "description": "What became of every provisional measure issued and every veto made from 2019 to 2026: turned into law, lapsed, kept or overturned.",
        "used_for": ["Provisional measures", "Vetoes"],
    }

    def _json(self, name):
        return json.loads((self.raw_dir / name).read_text(encoding="utf-8"))

    def _cards(self) -> dict:
        out = {}
        for y in DETAILED:
            for v in as_list((self._json(f"vetos-{y}.json")["ListaVetosAnoCN"].get("Vetos") or {}).get("Veto")):
                out[int(v["Materia"]["Numero"]), int(v["Materia"]["Ano"])] = v
        return out

    def _unsaid(self, cards) -> dict:
        """(number, year) -> code of the vetoes whose result the list leaves blank."""
        out = {}
        for y in DETAILED:
            for r in self._json(f"VET-{y}.json"):
                n, year = r["identificacao"].split(" ", 1)[1].split("/")
                if not r.get("siglaTipoDeliberacao") and (int(n), int(year)) in cards:
                    out[int(n), int(year)] = cards[int(n), int(year)]["Codigo"]
        return out

    def fetch(self, force=False):
        for y in YEARS:
            for kind in ("MPV", "VET"):
                self.download(f"{BASE}/processo?sigla={kind}&ano={y}", f"{kind}-{y}.json", force=force, headers=JSON, expect_binary=True)
        for y in DETAILED:
            self.download(f"{BASE}/materia/vetos/{y}", f"vetos-{y}.json", force=force, headers=JSON, expect_binary=True)
        for code in self._unsaid(self._cards()).values():
            self.download(f"{BASE}/plenario/resultado/veto/{code}", f"veto-{code}.json", force=force, headers=JSON, expect_binary=True)

    def process(self):
        cards = self._cards()
        codes, vetoes = self._unsaid(cards), []
        measures = [measure(r) for y in YEARS for r in self._json(f"MPV-{y}.json")]
        for y in YEARS:
            for r in self._json(f"VET-{y}.json"):
                n, year = map(int, r["identificacao"].split(" ", 1)[1].split("/"))
                parts = None
                if (n, year) in codes:
                    doc = self._json(f"veto-{codes[n, year]}.json")["ResultadoVetoItemCN"]["Veto"]
                    parts = as_list((doc.get("Dispositivos") or {}).get("Dispositivo"))
                vetoes.append(veto(r, cards.get((n, year)), parts))
        print(f"    {len(measures)} provisional measures, {sum(m['result'] == 'open' for m in measures)} open; {len(vetoes)} vetoes, {sum(v['result'] == 'open' for v in vetoes)} open")
        files = [f"{k}-{y}.json" for k in ("MPV", "VET") for y in YEARS] + [f"vetos-{y}.json" for y in DETAILED] + [f"veto-{c}.json" for c in codes.values()]
        return {"vintage": f"Congresso Nacional, {DAY}", "_files": files, "day": DAY, "measures": measures, "vetoes": vetoes}
