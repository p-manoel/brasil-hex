"""Bills ready for the Chamber's floor on DAY. The rule was written before any title was read, and looks at stage and procedure only:

- main bills (not attached to another), kinds PEC, PLP, PL and PDL, stage "Pronta para Pauta" on the floor, last step in the 12 months up to DAY;
- either a constitutional amendment (past its special committee) or under urgency;
- presented on or after BORN: article 105 of the Chamber's rules shelves on 31 January 2027 whatever has run three whole legislatures;
- every amendment, and of the rest, in each of the Chamber's own themes, the TOP bills with most similar bills attached to them (ties: the latest step).

Out: holidays and tributes, internal rules, and provisional measures, which lapse in 120 days. The Senate's part of the rule is in senado_votes.py.
The one-line summaries are written by hand in pipeline/data/bills_br.json.
"""

from __future__ import annotations

from collections import Counter, defaultdict

from ..core.source import Source, SourceInfo
from .camara_votes import BASE, read

DAY = "2026-12-24"  # of the files and of the list; a later download needs a new one, and new summaries
SINCE, BORN, TOP = "2025-12-24", "2015-02-01", 2
KINDS = ("PEC", "PLP", "PL", "PDL")
NO_THEMES = {"Homenagens e Datas Comemorativas", "Processo Legislativo e Atuação Parlamentar"}
YEARS = range(int(BORN[:4]), int(DAY[:4]) + 1)


def ready(r: dict) -> bool:
    return (r["siglaTipo"] in KINDS and not r["uriPropPrincipal"] and r["ultimoStatus_siglaOrgao"] == "PLEN" and r["ultimoStatus_descricaoSituacao"] == "Pronta para Pauta"
            and r["ultimoStatus_dataHora"][:10] >= SINCE and r["dataApresentacao"][:10] >= BORN and (r["siglaTipo"] == "PEC" or r["ultimoStatus_regime"].startswith("Urgência")))


def pick(rows, theme_rows) -> list[dict]:
    parent, similar, pool = {}, [], []
    for r in rows:
        if r["uriPropPrincipal"]:
            parent[r["uri"]] = r["uriPropPrincipal"]
            if r["siglaTipo"] in KINDS:
                similar.append(r["uri"])
        elif ready(r):
            pool.append(r)

    def root(uri: str) -> str:
        seen = set()
        while uri in parent and uri not in seen:
            seen.add(uri)
            uri = parent[uri]
        return uri

    attached, want, themes = Counter(map(root, similar)), {r["uri"] for r in pool}, defaultdict(set)
    for t in theme_rows:
        if t["uriProposicao"] in want and t["tema"] not in NO_THEMES:
            themes[t["tema"]].add(t["uriProposicao"])
    chosen = set()
    for uris in themes.values():
        urgent = [r for r in pool if r["siglaTipo"] != "PEC" and r["uri"] in uris]
        chosen |= {r["uri"] for r in sorted(urgent, key=lambda r: (attached[r["uri"]], r["ultimoStatus_dataHora"]), reverse=True)[:TOP]}
    return [{"house": "camara", "id": r["id"], "kind": r["siglaTipo"], "number": int(r["numero"]), "year": int(r["ano"]), "last": r["ultimoStatus_dataHora"][:10], "official": r["ementa"].strip()}
            for r in sorted(pool, key=lambda r: (int(r["ano"]), r["siglaTipo"], int(r["numero"]))) if r["siglaTipo"] == "PEC" or r["uri"] in chosen]


class CamaraBills(Source):
    info = SourceInfo(
        id="camara_bills",
        title="Projetos em tramitação na Câmara",
        publisher="Câmara dos Deputados",
        homepage="https://dadosabertos.camara.leg.br/",
        license="Dados abertos",
        description="Situação de cada projeto apresentado desde 2015. O site lista os que estavam prontos para votação no plenário em 24 de dezembro de 2026, escolhidos por uma regra escrita.",
        used_for=["Projetos prontos para votação"],
    )
    info_en = {
        "title": "Bills in the Chamber of Deputies",
        "description": "Stage of every bill presented since 2015. The site lists those that were ready to be voted on the floor on 24 December 2026, chosen by a written rule.",
        "used_for": ["Bills ready to be voted"],
    }

    def fetch(self, force=False):
        for y in YEARS:
            for name in ("proposicoes", "proposicoesTemas"):
                self.download(BASE.format(name, y), f"{name}-{y}.csv", force=force, expect_binary=True, resume=True)

    def process(self):
        def rows(name):
            return (r for y in YEARS for r in read(self.raw_dir / f"{name}-{y}.csv"))

        bills = pick(rows("proposicoes"), rows("proposicoesTemas"))
        print(f"    {len(bills)} bills ready for the Chamber's floor")
        return {"vintage": f"Câmara, {DAY}", "_files": [f"{n}-{y}.csv" for n in ("proposicoes", "proposicoesTemas") for y in YEARS], "day": DAY, "bills": bills}
