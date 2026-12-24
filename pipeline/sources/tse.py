"""TSE elections: the 2026 presidential runoff by municipality and the governors elected in 2026. Every other vote: tse_votes.py.

TSE has its own municipality codes, so places are matched to IBGE's by state and name; an unknown name stops the build.
A municipality's votes are the sum of its voting zones. Voters abroad (state "ZZ") have no municipality: they are only in
the published total for Brazil.
"""

from __future__ import annotations

import csv
import io
import re
from collections import defaultdict
from pathlib import Path

from ..core import fetch
from ..core.source import Source, SourceInfo
from ..core.store import load_interim
from .ibge_localidades import IbgeLocalidades
from .sinesp import plain

YEAR, MAYOR_YEAR, ROUND = 2026, 2024, "2"
BASE = "https://cdn.tse.jus.br/estatistica/sead/odsele"
VOTES = f"votacao_candidato_munzona_{YEAR}"
TURNOUT = f"detalhe_votacao_munzona_{YEAR}"
CANDIDATES = f"consulta_cand_{YEAR}"
RUNOFF = {"13": ("Lula", "PT"), "22": ("Flávio Bolsonaro", "PL")}  # ballot number -> (name, party)
ABROAD = "ZZ"
# The candidate register also has document numbers, e-mails and birth dates: only these columns are ever written to disk.
KEEP = ["SG_UF", "NR_TURNO", "DS_CARGO", "NM_URNA_CANDIDATO", "SG_PARTIDO", "DS_SIT_TOT_TURNO"]
# Spelled otherwise by TSE: (state, its name) -> IBGE's name.
ALIASES = {
    ("GO", "BOMJESUS"): "BOMJESUSDEGOIAS", ("MA", "GOVERNADOREDISONLOBAO"): "RIBEIRAOZINHODOMARANHAO",
    ("MG", "BARAODEMONTEALTO"): "BARAODOMONTEALTO", ("MG", "DONAEUSEBIA"): "DONAEUZEBIA", ("MG", "SAOTHOMEDASLETRAS"): "SAOTOMEDASLETRAS",
    ("MT", "SANTOANTONIODOLEVERGER"): "SANTOANTONIODELEVERGER", ("PA", "ELDORADODOSCARAJAS"): "ELDORADODOCARAJAS",
    ("PR", "MUNHOZDEMELLO"): "MUNHOZDEMELO", ("RN", "BOASAUDE"): "JANUARIOCICCO", ("RO", "ALVORADADOOESTE"): "ALVORADADOESTE",
    ("RO", "ESPIGAODOOESTE"): "ESPIGAODOESTE", ("RR", "SAOLUIZ"): "SAOLUIZDOANAUA", ("SE", "AMPARODESAOFRANCISCO"): "AMPARODOSAOFRANCISCO",
    ("SP", "SAOLUISDOPARAITINGA"): "SAOLUIZDOPARAITINGA",
}
SMALL_WORDS = {"da", "das", "de", "do", "dos", "e"}
SHORT_TITLES = {"DR", "JR", "SR", "SGT", "CB"}


def person(name: str) -> str:
    """A ballot name in ordinary capitals: "JOÃO DA SILVA" -> "João da Silva". Initials such as "JHC" stay as they are."""
    def word(i: int, w: str) -> str:
        letters = plain(w)
        if len(letters) > 1 and not re.search("[AEIOUY]", letters) and letters not in SHORT_TITLES:
            return w
        low = w.lower()
        return low if i and low in SMALL_WORDS else re.sub(r"(^|[-(\"“])(\w)", lambda m: m[1] + m[2].upper(), low)

    return " ".join(word(i, w) for i, w in enumerate(name.split()))


def tse_code(r) -> str:
    """The municipality code without the zeros that only some of the files pad it with."""
    return r["CD_MUNICIPIO"].lstrip("0")


def places(rows, codes: dict[tuple[str, str], str]) -> dict[str, str]:
    """TSE municipality code -> IBGE code, from any rows that carry both the TSE code and the name."""
    out = {}
    for r in rows:
        uf, tse = r["SG_UF"], tse_code(r)
        if uf == ABROAD or tse in out:
            continue
        name = plain(r["NM_MUNICIPIO"])
        code = codes.get((uf, name)) or codes.get((uf, ALIASES.get((uf, name))))
        if not code:
            raise ValueError(f"tse: unknown municipality {r['NM_MUNICIPIO']}/{uf}")
        out[tse] = code
    if len(set(out.values())) != len(out):
        raise ValueError("tse: two TSE codes lead to one municipality")
    return out


def runoff(turnout_rows, vote_rows, ibge: dict[str, str]) -> tuple[dict, dict]:
    """({IBGE code: counts}, {"1" or state code: counts}) of the presidential runoff. Brazil includes voters abroad."""
    keys = ["voters", "turnout", *RUNOFF]
    muni, total = defaultdict(lambda: dict.fromkeys(keys, 0)), defaultdict(lambda: dict.fromkeys(keys, 0))

    def add(r, key, n):
        total["1"][key] += n
        if r["SG_UF"] != ABROAD:
            code = ibge[tse_code(r)]
            muni[code][key] += n
            total[code[:2]][key] += n

    valid = 0
    for r in turnout_rows:
        if r["NR_TURNO"] == ROUND and r["DS_CARGO"] == "Presidente":
            add(r, "voters", int(r["QT_APTOS"]))
            add(r, "turnout", int(r["QT_COMPARECIMENTO"]))
            valid += int(r["QT_TOTAL_VOTOS_VALIDOS"])
    for r in vote_rows:
        if r["NR_TURNO"] == ROUND and r["DS_CARGO"] == "Presidente":
            if r["NR_CANDIDATO"] not in RUNOFF:
                raise ValueError(f"tse: candidate {r['NR_CANDIDATO']} is not in RUNOFF")
            add(r, r["NR_CANDIDATO"], int(r["QT_VOTOS_NOMINAIS_VALIDOS"]))
    if sum(total["1"][k] for k in RUNOFF) != valid:
        raise ValueError("tse: the candidates' votes do not add up to the valid votes")
    return dict(sorted(muni.items())), dict(sorted(total.items()))


def governors(rows) -> dict[str, dict]:
    """State abbreviation -> {name, party} of the governor elected."""
    out = {}
    for r in rows:
        if r["DS_CARGO"].upper() == "GOVERNADOR" and r["DS_SIT_TOT_TURNO"].upper() == "ELEITO":
            if r["SG_UF"] in out:
                raise ValueError(f"tse: two governors elected in {r['SG_UF']}")
            out[r["SG_UF"]] = {"name": person(r["NM_URNA_CANDIDATO"]), "party": r["SG_PARTIDO"]}
    if len(out) != 27:
        raise ValueError(f"tse: {len(out)} governors, not 27")
    return dict(sorted(out.items()))


def table(f) -> csv.DictReader:
    return csv.DictReader(f, delimiter=";")


class Tse(Source):
    info = SourceInfo(
        id="tse",
        title="Resultado da eleição de 2026",
        publisher="Tribunal Superior Eleitoral (TSE)",
        homepage="https://dadosabertos.tse.jus.br/",
        license="Dados abertos do TSE (citar a fonte)",
        description="Eleitores, comparecimento e votos no 2º turno para presidente em 2026, por município; governadores eleitos em 2026.",
        used_for=["Lentes Presidente e Comparecimento", "Eleições nos painéis"],
    )
    info_en = {
        "title": "Results of the 2026 election",
        "description": "Registered voters, turnout and votes in the 2026 presidential runoff, by municipality; governors elected in 2026.",
        "used_for": ["President and Turnout lenses", "Elections in the panels"],
    }
    requires = ["ibge_localidades"]

    def fetch(self, force=False):
        IbgeLocalidades().fetch()
        for folder, name in (("votacao_candidato_munzona", VOTES), ("detalhe_votacao_munzona", TURNOUT)):
            fetch.download_zip_member(self.id, f"{BASE}/{folder}/{name}.zip", f"{name}_BR.csv", f"{name}_BR.csv", force=force)
        url, member = f"{BASE}/consulta_cand/{CANDIDATES}.zip", f"{CANDIDATES}_BRASIL.csv"

        def write(tmp: Path) -> None:
            from remotezip import RemoteZip

            with RemoteZip(url, headers={"User-Agent": fetch.USER_AGENT}) as z, z.open(member) as raw, open(tmp, "w", encoding="latin-1", newline="") as out:
                w = csv.DictWriter(out, KEEP, delimiter=";", extrasaction="ignore")
                w.writeheader()
                w.writerows(r for r in table(io.TextIOWrapper(raw, encoding="latin-1")) if r["DS_CARGO"].upper() == "GOVERNADOR")

        extra = {"partial": f"zip member {member}, candidates for governor, columns {', '.join(KEEP)}"}
        fetch.save_with(self.id, url, "governors.csv", write, force=force, note=" (governors only)", extra=extra)

    def rows(self, name: str) -> list[dict]:
        with open(self.raw_dir / name, encoding="latin-1", newline="") as f:
            return list(table(f))

    def process(self):
        codes = {(m["uf"], plain(m["name"])): c for c, m in load_interim("ibge_localidades")["muni"].items()}
        turnout = self.rows(f"{TURNOUT}_BR.csv")
        ibge = places(turnout, codes)
        muni, total = runoff(turnout, self.rows(f"{VOTES}_BR.csv"), ibge)
        print(f"    {len(muni):,} municipalities with votes")
        return {
            "vintage": f"Eleições {YEAR}", "year": YEAR,
            "_files": [f"{VOTES}_BR.csv", f"{TURNOUT}_BR.csv", "governors.csv"],
            "candidates": [{"number": k, "name": n, "party": p} for k, (n, p) in RUNOFF.items()],
            "muni": muni, "published": total, "codes": ibge, "governors": governors(self.rows("governors.csv")),
        }
