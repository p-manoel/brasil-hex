"""Pay of active judges and prosecutors, by body and year (DadosJusBr, Transparência Brasil, from the bodies' own pay sheets). Sums and counts only.

base    monthly pay of the post ("remuneração base")
extras  everything on top ("outras remunerações"). NOT all of it is a perk ("penduricalho"): it also holds the 13th salary, holiday pay and
        arrears, so `types` keeps the kinds apart. Tax, social security and the cut at the constitutional ceiling are not taken off.
Averages are the money of the months that count ÷ member-months. A month does not count when the body published nothing, or when its average
extras pass R$ 500 thousand a member or its average base passes 1.5 times the ceiling (`dropped`): errors of the source. Found so:
  Roraima's court, January to October 2025: R$ 2.8 million a judge, booked as holiday pay.
  Piauí's court, December 2025: R$ 914 thousand a judge, booked as permanence allowance.
  STF 12/2025, TRF2 9/2026, Tocantins' court 7 and 8/2026: the base is doubled.
The highest monthly average that stays is R$ 238 thousand.
WRONG has every month proven wrong, each with its case in pipeline/data/audit_br.json: those above, and months that are a copy of the one before. None can be put
right from the file: Tocantins' base is exactly doubled, but only some of the extras are; TRF2's extra pay slip is mixed with extras that change every month.
The STF's July and August 2026 add holiday money that the court's own totals take away.
Of two equal months one stays: nobody knows which is the copy, and the average is the same either way.
`comparable`: December counts (it carries most of the 13th salary) and so do at least 10 months. Only such years may be compared between bodies.
Left out: the electoral courts (a supplement to pay received elsewhere) and CJF, CNJ, STJ and TSE, most of whose listed members another court pays.
A body with fewer than 10 members is left out: its average would point to persons.
2025 and 2026 are kept apart: in March 2026 the Supreme Court (STF) limited these payments. `same` compares the months that both years have.
"""

import json

from ..core.source import Source, SourceInfo
from ._kept import bundle, get

API = "https://api.dadosjusbr.org/v2"
YEARS = (2025, 2026)
CEILING = 46_366.19
MAX_EXTRAS, MAX_BASE = 500_000, 1.5 * CEILING
SMALL = 10
SKIP = {"cjf", "cnj", "stj", "tse"}
TYPES = {
    "thirteenth": ("grat_natalina",),
    "holiday": ("terco_constitucional_ferias", "indenizacao_ferias", "abono_pecuniario"),
    "leave": ("licenca_compensatoria", "licenca_premio"),
    "duties": ("grat_exercicio_cumulativo", "grat_acervo", "plantao", "substituicao", "grat_funcao", "grat_outras", "grat_localidade", "jeton", "dif_entrancia"),
    "allowances": ("aux_saude", "aux_alimentacao", "aux_educacao", "aux_diversos", "diarias"),
    "seniority": ("tempo_de_servico", "irredutibilidade", "adicionais", "vpni", "abono_permanencia"),
    "arrears": ("pae", "urv"),
    "other": ("outras", "remuneracao_origem", "previdencia"),  # named by the body, not sorted yet by the publisher
    "unidentified": ("opaco", "misturada", "misturado"),  # a generic name, several benefits together, or only a number
}
GROUP = {k: g for g, ks in TYPES.items() for k in ks}
WRONG = {  # {(body, year): months proven wrong}; the second of two equal months is the one left out
    ("tjrr", 2025): range(1, 11), ("tjpi", 2025): (12,), ("stf", 2025): (12,), ("tjto", 2026): (7, 8), ("trf2", 2026): (9,), ("stf", 2026): (7, 8),
    ("tjes", 2025): (5,), ("trf2", 2025): (4, 9), ("trt8", 2025): (2,), ("tjrj", 2026): (2,),
}


def month(body: str, m: dict) -> dict | None:
    """One month of a body: {members, base, extras, types}, or None if nothing was published."""
    a = (m.get("sumarios") or {}).get("membros_ativos") or {}
    if not a.get("quantidade"):
        return None
    base, extras, kinds = a["remuneracao_base"].get("total", 0), a["outras_remuneracoes"].get("total", 0), a.get("resumo_rubricas") or {}
    if unknown := set(kinds) - set(GROUP):
        raise ValueError(f"dadosjusbr: new type of payment {unknown}")
    if abs(sum(kinds.values()) - extras) > 1:
        raise ValueError(f"dadosjusbr: {body} {m['mes']}: the types do not add up")
    types = dict.fromkeys(TYPES, 0.0)
    for k, v in kinds.items():
        types[GROUP[k]] += v
    return {"members": a["quantidade"], "base": base, "extras": extras, "types": types}


def usable(m: dict) -> bool:
    return m["extras"] / m["members"] <= MAX_EXTRAS and m["base"] / m["members"] <= MAX_BASE


def add(months: dict[int, dict]) -> dict:
    """The sum of some months."""
    rows = months.values()
    return {"member_months": sum(r["members"] for r in rows), "base": round(sum(r["base"] for r in rows)), "extras": round(sum(r["extras"] for r in rows)),
            "types": {k: round(sum(r["types"][k] for r in rows)) for k in TYPES}}


def year(body: str, answer: list[dict], wrong: tuple = ()) -> tuple[dict | None, dict[int, dict]]:
    """(the year of a body, its usable months). wrong: months that are left out whatever their amounts."""
    seen = {}
    for m in answer:
        if row := month(body, m):
            if m["mes"] in seen:
                raise ValueError(f"dadosjusbr: {body} repeats month {m['mes']}")
            seen[m["mes"]] = row
    good = {k: r for k, r in sorted(seen.items()) if usable(r) and k not in wrong}
    if not good or sum(r["members"] for r in good.values()) / len(good) < SMALL:
        return None, {}
    total = add(good)
    return {"months": list(good), "dropped": sorted(set(seen) - set(good)), "members": round(total["member_months"] / len(good)), **total,
            "comparable": 12 in good and len(good) >= 10}, good


class DadosJusBr(Source):
    info = SourceInfo(
        id="dadosjusbr",
        title="Remuneração de juízes e promotores (DadosJusBr)",
        publisher="Transparência Brasil, com as folhas publicadas por tribunais e Ministérios Públicos",
        homepage="https://dadosjusbr.org/",
        license="CC BY 4.0",
        description="Salário-base e o que é pago além dele a juízes e a promotores e procuradores na ativa, por órgão e mês, com os tipos de pagamento.",
        used_for=["Salários e penduricalhos da Justiça e do Ministério Público"],
    )
    info_en = {
        "title": "Pay of judges and prosecutors (DadosJusBr)",
        "description": "Base pay and what is paid on top of it to active judges and prosecutors, by body and month, with the types of payment.",
        "used_for": ["Pay and extras of the courts and the prosecutors"],
    }

    def fetch(self, force=False):
        bodies = json.loads(get(self.id, f"{API}/orgaos", "orgaos.json", force=force).read_text(encoding="utf-8"))
        for y in YEARS:
            def answers(y=y):
                out = {}
                for o in bodies:
                    i = o["id_orgao"]
                    path = get(self.id, f"{API}/dados/{i}/{y}", f"{y}/{i}.json", force=force, missing_ok=True)  # not found: no month of that year
                    out[i] = json.loads(path.read_text(encoding="utf-8")) if path else []
                return out
            bundle(self.id, f"{API}/dados/<body>/{y}", f"dados-{y}.json", answers, "one answer per body", force=force)

    def process(self):
        bodies = json.loads((self.raw_dir / "orgaos.json").read_text(encoding="utf-8"))
        files = {y: json.loads((self.raw_dir / f"dados-{y}.json").read_text(encoding="utf-8")) for y in YEARS}
        out = {}
        for o in bodies:
            i, area, uf = o["id_orgao"], o["jurisdicao"], o["uf"]
            if area == "Eleitoral" or i in SKIP:
                continue
            years, good = {}, {}
            for y in YEARS:
                years[str(y)], good[y] = year(i, files[y][i] or [], WRONG.get((i, y), ()))
            both = sorted(set(good[YEARS[0]]) & set(good[YEARS[1]]))
            kind = "court" if o["entidade"] == "Tribunal" else "prosecutors"
            state = uf if area == "Estadual" or (i.startswith("mp") and len(uf or "") == 2) else None
            out[i] = {"name": o["nome"], "kind": kind, "branch": area, "uf": state, "years": years,
                      "same": {"months": both, **{str(y): {k: v for k, v in add({m: good[y][m] for m in both}).items() if k != "types"} for y in YEARS}} if both else None}
        sp = out["tjsp"]["years"]["2025"]
        if [round(sp[k] / sp["member_months"]) for k in ("base", "extras")] != [39_120, 109_491]:
            raise ValueError("dadosjusbr: São Paulo's court no longer has the average that dadosjusbr.org shows for 2025 (39,120 + 109,491)")
        return {"vintage": "DadosJusBr, 2025-2026", "_files": ["orgaos.json", *(f"dados-{y}.json" for y in YEARS)], "years": list(YEARS), "types": list(TYPES), "bodies": out}
