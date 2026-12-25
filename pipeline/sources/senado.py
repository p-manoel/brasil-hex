"""Cost of the 81 senators by state, in whole reais. No names leave this file.

allowance  the senators' allowance (CEAPS), refunds of 2025 and 2026.
outside    air tickets the Senate buys itself, daily allowances and the other items each senator's page lists as outside the CEAPS. Former senators have
           no page (nine in 2025), so this is a lower bound; `no_page` counts them by state.
cabinet    pay of the staff of the cabinet and the home offices in ONE month (MONTH). The unit of each employee is published only as of today, so
           there is no yearly figure. The two files number people differently: they are joined by name.
housing    who uses a flat or gets the housing aid today. The money is not published per senator: a count, never R$ 0.
salary     by law, the same as a deputy's.
"""

import json
import re
import unicodedata
from collections import Counter

from ..core.source import Source, SourceInfo
from ._kept import bundle, get
from .camara import MONTHLY, SALARY

YEARS = (2025, 2026)
MONTH = "2026-11"
API = "https://adm.senado.gov.br/adm-dadosabertos/api/v1"
MEMBERS = "https://legis.senado.leg.br/dadosabertos/senador/lista/legislatura/57.json"
PAY = ("remuneracao_basica", "vantagens_pessoais", "funcao_comissionada", "gratificacao_natalina", "horas_extras", "outras_eventuais", "abono_permanencia",
       "vantagens_indenizatorias", "auxilios", "diarias", "reversao_teto_constitucional")  # the last one is negative: the cut at the ceiling
ALIAS = {"WEVERTONROCHA": "MA"}


def key(name: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().upper() if c.isalnum())


def brl(text: str) -> float:
    return float(text.replace(".", "").replace(",", "."))


def members(doc: dict) -> list[dict]:
    """[{code, names, uf}] of everyone who held a seat in the legislature."""
    out = []
    for p in doc["ListaParlamentarLegislatura"]["Parlamentares"]["Parlamentar"]:
        i, terms = p["IdentificacaoParlamentar"], p.get("Mandatos", {}).get("Mandato", {})
        first = terms[0] if isinstance(terms, list) else terms
        out.append({"code": int(i["CodigoParlamentar"]), "names": [i["NomeParlamentar"], i.get("NomeCompletoParlamentar") or ""],
                    "uf": i.get("UfParlamentar") or first.get("UfParlamentar")})
    return out


class Senado(Source):
    info = SourceInfo(
        id="senado",
        title="Gastos dos senadores",
        publisher="Senado Federal",
        homepage="https://www12.senado.leg.br/dados-abertos",
        license="Dados abertos do governo federal",
        description="Cota dos senadores (CEAPS), passagens e diárias fora dela e pagamento dos assessores em um mês, somados por estado.",
        used_for=["Custo dos senadores por estado"],
    )
    info_en = {
        "title": "Spending of the senators",
        "description": "The senators' allowance (CEAPS), tickets and daily allowances outside it and the pay of cabinet staff in one month, added up by state.",
        "used_for": ["Cost of the senators by state"],
    }

    def read(self, name: str):
        return json.loads((self.raw_dir / name).read_text(encoding="utf-8"))

    def fetch(self, force=False):
        get(self.id, MEMBERS, "senadores-legislatura-57.json", force=force)
        for name, path in (("senadores.json", "senadores"), ("auxilio-moradia-imoveis-funcionais.json", "senadores/auxilio-moradia-imoveis-funcionais"),
                           ("ativos.json", "servidores/servidores/ativos"), (f"remuneracoes-{MONTH}.json", f"servidores/remuneracoes/{MONTH.replace('-', '/')}"),
                           *((f"ceaps-{y}.json", f"senadores/despesas_ceaps/{y}") for y in YEARS)):
            get(self.id, f"{API}/{path}", name, force=force, wait=1)
        for y in YEARS:
            def pages(y=y):
                out = {}
                for code in sorted({x["codSenador"] for x in self.read(f"ceaps-{y}.json")}):
                    path = get(self.id, f"{API}/senadores/{code}/recursos-utilizados?ano={y}", f"recursos-{y}/{code}.json", force=force, missing_ok=True)
                    data = json.loads(path.read_text(encoding="utf-8"))["data"] if path else []
                    out[str(code)] = [[e["recurso"], e["valor"]] for e in data[0]["gastosNaoInclusos"]["despesas"]] if data else None
                return out
            bundle(self.id, f"{API}/senadores/<code>/recursos-utilizados?ano={y}", f"recursos-{y}.json", pages, "one answer per senator", force=force)

    def year(self, y: int, uf: dict[int, str]) -> dict[str, dict]:
        allowance, outside, lost = Counter(), Counter(), Counter()
        for x in self.read(f"ceaps-{y}.json"):
            allowance[uf[x["codSenador"]]] += x["valorReembolsado"] or 0
        for code, items in self.read(f"recursos-{y}.json").items():
            if items is None:
                lost[uf[int(code)]] += 1
            else:
                outside[uf[int(code)]] += sum(v for _, v in items)
        return {u: {"seats": 3, "salary": round(3 * SALARY[y]), "allowance": round(allowance[u]), "outside": round(outside[u]), "no_page": lost[u]} for u in sorted(set(uf.values()))}

    def cabinets(self, rows: list[dict]) -> dict[str, dict]:
        """{state: {pay, staff}} in MONTH."""
        owner = {key(n): r["uf"] for r in rows for n in r["names"] if n and r["uf"]} | ALIAS | {key(s["nomeParlamentar"]): s["uf"] for s in self.read("senadores.json")["data"]}
        unit, unknown = {}, set()
        for a in self.read("ativos.json"):
            if m := re.match(r"(?:Gabinete|Escritório de Apoio.*?) d[oa] Senador[a]? (.+)$", (a.get("lotacao") or {}).get("nome") or ""):
                unit[a["nome"]] = owner.get(key(m[1])) or unknown.add(m[1])
        if unknown:
            raise ValueError(f"senado: {len(unknown)} cabinets without a known senator")
        pay, staff = Counter(), {}
        for r in self.read(f"remuneracoes-{MONTH}.json"):
            if (u := unit.get(r["nome"])) and r["tipo_folha"] == "Normal":
                pay[u] += sum(brl(r[k]) for k in PAY)
                staff.setdefault(u, set()).add(r["nome"])
        return {u: {"pay": round(pay[u]), "staff": len(staff[u])} for u in sorted(pay)}

    def homes(self) -> dict[str, dict]:
        """{state: {flats, aided}}: how many senators use a flat of the Senate or get the housing aid today."""
        out = {}
        for s in self.read("auxilio-moradia-imoveis-funcionais.json")["data"]:
            row = out.setdefault(s["estadoEleito"], {"flats": 0, "aided": 0})
            row["flats"] += s["imovelFuncional"] == "S"
            row["aided"] += s["auxilioMoradia"] == "S"
        return out

    def process(self):
        rows = members(self.read("senadores-legislatura-57.json"))
        uf = {r["code"]: r["uf"] for r in rows}
        files = ["senadores-legislatura-57.json", "auxilio-moradia-imoveis-funcionais.json", "senadores.json", "ativos.json", f"remuneracoes-{MONTH}.json", *(f"{k}-{y}.json" for y in YEARS for k in ("ceaps", "recursos"))]
        return {"vintage": "Senado, 2025-2026", "_files": files, "monthly": MONTHLY, "month": MONTH, "states": {str(y): self.year(y, uf) for y in YEARS}, "cabinets": self.cabinets(rows), "homes": self.homes()}
