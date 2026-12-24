"""IBGE SIDRA: every municipal table of the Censo 2022, CEMPRE, GDP, crops and herds.

Interim: tables[NAME] = {period, muni: {code: {"<variable>|<category>": number|null}}, x: {code: [keys]}} and
labels[NAME][category] = official text. "-" is zero, "X" is suppressed (null, listed in x), "..." and ".." are null.
The category is "-" when no classification varies; with several periods it is the year.
"""

from __future__ import annotations

import json

from ..core.source import Source, SourceInfo

API = "https://apisidra.ibge.gov.br/values/"
META = "https://servicodados.ibge.gov.br/api/v3/agregados/{}/metadados"

# One request each (the API refuses more than 100,000 values).
QUERIES = {
    "pop2022": "t/4714/n6/all/v/93,6318,614/p/2022",
    "popest2026": "t/6579/n6/all/v/9324/p/2026",
    "popest2021_2025": "t/6579/n6/all/v/9324/p/2021,2024,2025",
    "age_median": "t/9515/n6/all/v/10613/p/2022",
    "literacy": "t/9543/n6/all/v/2513/p/2022/c2/6794/c86/95251/c287/100362",
    "religion": "t/9537/n6/all/v/140/p/2022/c133/all/c2/6794/c58/95253",
    "race": "t/9605/n6/all/v/93/p/2022/c86/all",
    "educ25": "t/10061/n6/all/v/2667/p/2022/c1568/all/c58/108866/c2/6794/c86/95251",
    "income_pc": "t/10295/n6/all/v/13431,13534/p/2022/c2/6794/c86/95251/c58/95253",
    "income_class": "t/10296/n6/all/v/13604/p/2022/c2/6794/c86/95251/c386/all",
    "labour": "t/9517/n6/all/v/1641/p/2022/c629/all/c2/6794/c86/95251/c1568/120704",
    "jobs_a": "t/10262/n6/all/v/4090/p/2022/c11913/96165/c11805/95371,12640,12641,12642,12643,12644,95377,12645,12646,95379,12647,12648",
    "jobs_b": "t/10262/n6/all/v/4090/p/2022/c11913/96165/c11805/9205,12649,12650,95383,95384,12651,12652,12653,95387,99809,99810",
    "occup": "t/10264/n6/all/v/4090/p/2022/c2/6794/c86/95251/c526/15349/c12064/all",
    "position": "t/10261/n6/all/v/4090/p/2022/c11913/96165,31722,31723,31724,79369,31727,79377,45935,79378,45937,31731/c2/6794/c86/95251",
    "contrib": "t/10264/n6/all/v/4090/p/2022/c2/6794/c86/95251/c526/all/c12064/100971",
    "commute": "t/10331/n6/all/v/13556/p/2022/c537/all/c2/6794/c86/95251/c386/9680",
    "tenure": "t/9929/n6/all/v/381/p/2022/c63/all/c1986/73103/c1988/73108",
    "internet": "t/9936/n6/all/v/381/p/2022/c2072/all/c63/95826/c125/2932",
    "nationality": "t/10157/n6/all/v/93/p/2022/c302/all/c2/6794/c58/95253",
    "gdp": "t/5938/n6/all/v/37,543,498,513,517,6575,525/p/2023",
    "cempre_a": "t/9528/n6/all/v/708/p/2024/c12762/117897,116830,116880,116910,117296,117307,117329,117363,117484,117543,117555",
    "cempre_b": "t/9528/n6/all/v/708/p/2024/c12762/117608,117666,117673,117714,117774,117788,117810,117838,117861,117888,117892",
    "cempre_tot": "t/9509/n6/all/v/707,708,662,1606,10143/p/2024",
    "pam_total": "t/5457/n6/all/v/8331,215/p/2025/c782/0",
    "pam_soy_etc": "t/5457/n6/all/v/214,215/p/2025/c782/40124,40122,40106,40139,40102,40127,40112",
    "ppm": "t/3939/n6/all/v/105/p/2025/c79/2670,32794,32796",
    "ppm_val": "t/74/n6/all/v/215/p/2025/c80/0",
    "pevs_ext": "t/289/n6/all/v/145/p/2025/c193/0",
    "pevs_silv": "t/291/n6/all/v/143/p/2025/c194/0",
    "aqua": "t/3940/n6/all/v/215/p/2025/c654/0",
    "gdp2021": "t/5938/n6/all/v/37,543,498,513,517,6575,525/p/2021",
    "sewer": "t/6805/n6/all/v/381/p/2022/c11558/all",
    "water": "t/6803/n6/all/v/381/p/2022/c1821/72129,72144,72153",
    "trash": "t/6892/n6/all/v/381/p/2022/c67/all",
    "transport": "t/10332/n6/all/v/13377/p/2022/c2088/all/c1568/120704/c86/95251",
    "age5": "t/9514/n6/all/v/93/p/2022/c2/6794/c286/113635/c287/93070,93084,93085,93086,93087,93088,93089,93090,93091,93092,93093,93094,93095,93096,93097,93098,49108",
    "faith_units": "t/9528/n6/all/v/706,708/p/2024/c12762/117871",
    "pop2010": "t/4709/n6/all/v/93,5936/p/2022",
}

# CNAE divisions plus classes 52.3, 52.4, 84.22, 85.3, 94.91 (local-unit salaried jobs), 17 categories a request.
_DIV = [116831, 116866, 116873, 116881, 116884, 116887, 116897, 116905, 116911, 116952, 116960, 116965, 116985, 116994, 117007, 117015, 117029, 117039, 117048, 117082, 117089, 117099, 117116, 117136, 117159, 117179, 117196, 117229, 117245, 117261, 117267, 117283, 117297, 117308, 117311, 117315, 117326, 117330, 117335, 117348, 117364, 117376, 117438, 117485, 117501, 117513, 117521, 117538, 117544, 117549, 117556, 117567, 117575, 117581, 117594, 117601, 117609, 117641, 117654, 117667, 117674, 117680, 117685, 117692, 117697, 117704, 117711, 117715, 117731, 117738, 117744, 117752, 117762, 117775, 117789, 117811, 117827, 117835, 117839, 117844, 117849, 117852, 117862, 117875, 117882, 117889, 117893, 117530, 117534, 117782, 117796, 117871]
for _i in range(0, len(_DIV), 17):
    QUERIES[f"cempre_div_{'abcdef'[_i // 17]}"] = "t/9528/n6/all/v/708/p/2024/c12762/" + ",".join(map(str, _DIV[_i : _i + 17]))

# Tables that need more than one request.
PARTS = {
    # cotton, cassava, orange, cocoa, açaí, grapes | apple, black pepper, tobacco, arabica, canephora
    "pam_more": [
        "t/5457/n6/all/v/214,215/p/2025/c782/40099,40119,40151,40138,45982,40274",
        "t/5457/n6/all/v/214,215/p/2025/c782/40260,40269,40113,40140,40141",
    ],
    "ppm_more": ["t/3939/n6/all/v/105/p/2025/c79/2675"],  # buffalo
}


def requests_for() -> dict[str, list[str]]:
    """Table name -> [(raw file, path)]."""
    out = {name: [(f"{name}.json", path)] for name, path in QUERIES.items()}
    for name, paths in PARTS.items():
        out[name] = [(f"{name}_{i}.json" if i else f"{name}.json", p) for i, p in enumerate(paths)]
    return out


def url_of(path: str) -> str:
    return f"{API}{path}/f/c/h/n"


def table_id(path: str) -> str:
    return path.split("/")[1]


def parse_value(text: str) -> tuple[float | int | None, bool]:
    """SIDRA cell -> (number or null, suppressed)."""
    if text == "-":
        return 0, False
    if text == "X":
        return None, True
    if text in ("..", "..."):
        return None, False
    n = float(text)
    return int(n) if n.is_integer() and "." not in text else n, False


def parse_table(rows: list[dict], muni: dict, x: dict) -> set[str]:
    """Add the rows of one response to muni/x; return the category ids used."""
    if not rows:
        return set()
    # D1C territory, D2C variable, D3C period, D4C... one per classification.
    dims = sorted((k for k in rows[0] if k[0] == "D" and k != "D1C"), key=lambda k: int(k[1:-1]))
    varying = [k for k in dims[2:] if len({r[k] for r in rows}) > 1]
    if len({r["D3C"] for r in rows}) > 1:
        varying.append("D3C")
    used: set[str] = set()
    for r in rows:
        cat = ";".join(r[k] for k in varying) or "-"
        used.add(cat)
        key = f"{r['D2C']}|{cat}"
        value, suppressed = parse_value(r["V"])
        muni.setdefault(r["D1C"], {})[key] = value
        if suppressed:
            x.setdefault(r["D1C"], []).append(key)
    return used


def pop_2010(muni: dict) -> dict:
    """Table 4709: 2022 population minus the change since 2010 on 2022 boundaries ("compatibilizada")."""
    out = {}
    for code, row in muni.items():
        now, change = row.get("93|-"), row.get("5936|-")
        out[code] = {"93|-": None if now is None or change is None else now - change}
    return out


def category_names(meta: dict) -> dict[str, str]:
    return {str(c["id"]): c["nome"] for k in meta["classificacoes"] for c in k["categorias"]}


class Sidra(Source):
    info = SourceInfo(
        id="sidra",
        title="SIDRA: Censo 2022, CEMPRE, PIB dos Municípios, PAM, PPM, PEVS",
        publisher="IBGE",
        homepage="https://sidra.ibge.gov.br/",
        license="Dados abertos do IBGE (citar a fonte)",
        description="Tabelas municipais de população, trabalho, renda, educação, moradia, religião, PIB, empresas, lavouras e rebanhos.",
        used_for=["População e domicílios", "Empregos e economia", "Lavouras e rebanhos", "Detalhes das cidades"],
    )
    info_en = {
        "title": "SIDRA: 2022 census, CEMPRE, municipal GDP, and the crop, livestock and forestry surveys",
        "description": "Municipal tables of population, work, income, education, housing, religion, GDP, companies, "
        "crops and herds.",
        "used_for": ["People and households", "Jobs and economy", "Crops and herds", "City details"],
    }

    def fetch(self, force=False):
        tables = set()
        for parts in requests_for().values():
            for rel, path in parts:
                self.download(url_of(path), rel, force=force)
                tables.add(table_id(path))
        for t in sorted(tables):
            self.download(META.format(t), f"meta_{t}.json", force=force)

    def _json(self, rel):
        return json.loads((self.raw_dir / rel).read_text(encoding="utf-8-sig"))

    def process(self):
        tables, labels, files = {}, {}, []
        for name, parts in requests_for().items():
            muni, x, used, periods = {}, {}, set(), set()
            for rel, path in parts:
                rows = self._json(rel)
                used |= parse_table(rows, muni, x)
                periods |= {r["D3C"] for r in rows}
                files.append(rel)
            period = "-".join(sorted({min(periods), max(periods)}))
            if name == "pop2010":
                muni, x, period = pop_2010(muni), {}, "2010"
            tables[name] = {"period": period, "muni": muni, "x": x}
            meta = f"meta_{table_id(parts[0][1])}.json"
            names = category_names(self._json(meta))
            files.append(meta)
            found = {c: "; ".join(names[i] for i in c.split(";")) for c in used if all(i in names for i in c.split(";"))}
            if found:
                labels[name] = dict(sorted(found.items()))
        return {
            "vintage": "Censo 2022; CEMPRE 2024; PIB 2021 and 2023; PAM, PPM, PEVS 2025",
            "_files": sorted(set(files)),
            "tables": tables,
            "labels": labels,
        }
