"""How each party's deputies voted, by subject, against what the government of 2023 to 2026 asked for. Rules of counting in _votes.py and camara_votes.py, whose raw
files this source reads; the subjects are the ones the Chamber itself gives to each bill.

A roll call counts in every subject of the bills it is about, so subjects overlap and do not add up to the total. Only contested roll calls are used: near-unanimous
ones make all parties look alike. Tributes, internal rules and general law have no subject here.
"""

from __future__ import annotations

from collections import Counter, defaultdict

from ..core.source import Source, SourceInfo
from ._votes import COUNTED, NO, YEARS, YES, contested, party
from .camara_votes import BASE, CamaraVotes, misprinted, read, requests

SUBJECTS = {
    "money": ["Finanças Públicas e Orçamento"], "state": ["Administração Pública"], "economy": ["Economia", "Indústria, Comércio e Serviços", "Direito e Defesa do Consumidor", "Turismo"],
    "work": ["Trabalho e Emprego", "Previdência e Assistência Social"], "health": ["Saúde"], "school": ["Educação", "Arte, Cultura e Religião", "Esporte e Lazer", "Ciência, Tecnologia e Inovação"],
    "crime": ["Defesa e Segurança", "Direito Penal e Processual Penal"], "green": ["Meio Ambiente e Desenvolvimento Sustentável"],
    "farm": ["Agricultura, Pecuária, Pesca e Extrativismo", "Estrutura Fundiária"], "energy": ["Energia, Recursos Hídricos e Minerais"],
    "cities": ["Cidades e Desenvolvimento Urbano", "Viação, Transporte e Mobilidade", "Comunicações"], "rights": ["Direitos Humanos e Minorias"],
    "foreign": ["Relações Internacionais e Comércio Exterior"],
}
OF = {t: s for s, themes in SUBJECTS.items() for t in themes}
THEME_YEARS = range(2003, YEARS[-1] + 1)  # year the bill was presented; older bills have no subject here


def count(roll_calls) -> dict:
    """roll_calls: (request, {subjects}, [(vote, party)]) -> subject -> {"votes": n, "nation": [with, of], "party": {name: [with, of]}}."""
    out = {s: {"votes": 0, "nation": [0, 0], "party": defaultdict(lambda: [0, 0])} for s in SUBJECTS}
    for asked, subjects, ballots in roll_calls:
        n = Counter(v for v, _ in ballots)
        if not contested(n[YES], n[NO]):
            continue
        for s in subjects:
            out[s]["votes"] += 1
            for vote, who in ballots:
                if vote in COUNTED:
                    for pair in (out[s]["nation"], *([out[s]["party"][who]] if who else [])):
                        pair[0] += vote == asked
                        pair[1] += 1
    return {s: {**t, "party": dict(sorted(t["party"].items()))} for s, t in out.items()}


class CamaraThemes(Source):
    requires = ["camara_votes"]
    info = SourceInfo(
        id="camara_themes",
        title="Votações da Câmara por tema",
        publisher="Câmara dos Deputados",
        homepage="https://dadosabertos.camara.leg.br/",
        license="Dados abertos",
        description="Temas que a Câmara dá a cada projeto, ligados às votações do plenário de 2023 a 2026. O site mostra só somas por partido.",
        used_for=["Votos com o governo, por partido e por tema"],
    )
    info_en = {
        "title": "Roll calls in the Chamber by subject",
        "description": "The subjects the Chamber gives to each bill, linked to the roll calls on its floor from 2023 to 2026. The site shows only totals by party.",
        "used_for": ["Votes with the government, by party and by subject"],
    }

    def fetch(self, force=False):
        for y in YEARS:
            self.download(BASE.format("votacoesProposicoes", y), f"votacoesProposicoes-{y}.csv", force=force, expect_binary=True, resume=True)
        for y in THEME_YEARS:
            self.download(BASE.format("proposicoesTemas", y), f"proposicoesTemas-{y}.csv", force=force, expect_binary=True, resume=True)

    def process(self):
        votes, themes = CamaraVotes().raw_dir, defaultdict(set)
        for y in THEME_YEARS:
            for r in read(self.raw_dir / f"proposicoesTemas-{y}.csv"):
                if r["tema"] in OF:
                    themes[r["uriProposicao"].rsplit("/", 1)[-1]].add(OF[r["tema"]])
        calls, bare = [], 0
        for y in YEARS:
            floor = {r["id"]: r["descricao"] for r in read(votes / f"votacoes-{y}.csv") if r["siglaOrgao"] == "PLEN"}
            asked = {v: a for v, a in requests(read(votes / f"votacoesOrientacoes-{y}.csv")).items() if v in floor}
            subjects = {v: set(themes[v.split("-")[0]]) for v in asked}
            for r in read(self.raw_dir / f"votacoesProposicoes-{y}.csv"):
                if r["idVotacao"] in subjects:
                    subjects[r["idVotacao"]] |= themes[r["proposicao_id"]]
            ballots, seen = defaultdict(list), set()
            for r in read(votes / f"votacoesVotos-{y}.csv"):
                key = r["idVotacao"], r["deputado_id"]
                if key[0] in asked and key not in seen:
                    seen.add(key)
                    ballots[key[0]].append((r["voto"].lower(), party(r["deputado_siglaPartido"])))
            for v, a in asked.items():
                if not misprinted(floor[v], ballots[v]):
                    calls.append((a, subjects[v], ballots[v]))
                    bare += not subjects[v]
        out = count(calls)
        print(f"    {len(calls)} roll calls with a request, {bare} without a subject; contested by subject: " + ", ".join(f"{s} {t['votes']}" for s, t in out.items()))
        files = [f"votacoesProposicoes-{y}.csv" for y in YEARS] + [f"proposicoesTemas-{y}.csv" for y in THEME_YEARS]
        return {"vintage": f"Câmara, {YEARS[0]}-{YEARS[-1]}", "_files": files, "subjects": out}
