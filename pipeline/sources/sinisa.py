"""SINISA 2026 (reference year 2025): water, sewage and rubbish by municipality, declared by the providers and city halls.

Everything is self-reported, so this module recomputes each ratio from its parts, checks it against the ministry's own indicator and then
drops what cannot be true. A dropped or missing answer is None, never a trimmed number. The parts are kept, so that cities can add up.

Water (GTA...): population served by the network, and volumes in 1,000 m3 a year.
- `water_lost` over `water_in` is the ministry's IAG2013, the published loss: water produced and bought, less what was sold to other municipalities,
  consumed, or used without billing (fire brigades, cleaning, social supply), over all the water produced and bought.
- That denominator includes the water sold, so a town that treats water for its neighbours looks almost loss-free (Suzano 1.0%, Nova Lima 2.5%).
  `water_sold` is the % sold; above SOLD the loss is None, because it says little about the town's own pipes. Up to SOLD it is the published
  figure, which can still be a few points low where some water is sold (São Paulo sells 15%: 28.3% published, 33.4% of the water that stayed).
- Limits (LOSS, SUPPLY): a loss under 5% or over 90%, or more than 800 litres kept a day per resident served, is taken as a mistake in the
  volumes: None. The last one catches trunk systems whose sales were not declared (Nova Iguaçu 95%, Belo Horizonte 78%).

Sewage (GTE...): `sewage_treated` over `water_used` is the ministry's IES2003, the treated share of the sewage produced, taking the water
consumed as the sewage produced. Sewers also receive rain and water from private wells, so true values pass 100%
(Salvador 112.65%): up to 120% is kept as published, above it (36,337% in Itatiaia) the pair is dropped.
The module registers only municipalities with a sewer network, and a missing row can be "no network" or "did not answer". The
Municipal Management form of the same survey asks the city hall whether a public sewer network exists: a "no" there is a real zero for
people served and sewage treated (`sewer_network` False). Yes, no answer or no form leaves it unknown.
This is the NETWORK, by the provider's records. The 2022 census (`sidra` 381|46290) asks the household, and also counts homes tied to the storm
drain or through a septic tank. The two are not mixed.

Rubbish (GTR...): `waste` is what was collected less what was recycled or composted, in tonnes a year; `waste_bad` is the part sent to an open dump or
to a "controlled landfill", which has no lining (IRS3002, "inadequate disposal"). Municipalities that did not answer the module
(708) are unknown.

`published` has the ministry's own rows for Brazil ("1") and the states. They are not the sum of the municipal file: the ministry consolidates by
provider, and volumes traded between municipalities are declared by one side only in Rio de Janeiro, Sergipe and Amazonas.
"""

from __future__ import annotations

import io
import zipfile

import openpyxl

from ..core.source import Source, SourceInfo

BASE = "https://www.gov.br/cidades/pt-br/acesso-a-informacao/acoes-e-programas/saneamento/sinisa/resultados-sinisa/2026/"
WATER, SEWAGE, WASTE, CITY = (
    "SINISA_Planilhas_Agua_2025.zip", "SINISA_Planilhas_Esgoto_20252.zip", "sinisa_residuos_planilhas_2025.zip", "planilha-de-informacoes-gm_2026.zip")
LOSS = (5, 90)  # % of the water lost
SOLD = 20  # % of the water sold to other municipalities
SUPPLY = 800  # litres a day per resident served
TREATED = 120  # % of the water consumed
WASTE_DAY = (0.1, 5)  # kg a day per resident
WATER_KEYS = ("water_served", "water_in", "water_lost", "water_used", "water_sold")
BAD_SITES = ("lixão", "vazadouro", "aterro controlado")


def num(v) -> float | None:
    if v is None or v == "" or v == "null":
        return None
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        raise ValueError(f"not a number: {v!r}")
    return v


def table(rows: list[tuple], code: str) -> list[dict]:
    """The rows under the row of codes, as dicts. In the rubbish workbooks some codes are one row higher, over the unit."""
    head = next((i for i, r in enumerate(rows) if any(str(c).strip().lower() == code for c in r if c)), None)
    if head is None:
        raise ValueError(f"no {code} column")
    clean = lambda c: str(c).strip().rstrip("*").strip() if c is not None else ""  # noqa: E731
    names = [clean(c) for c in rows[head]]
    for above in rows[max(0, head - 2):head]:
        for i, c in enumerate(above):
            if i < len(names) and clean(c)[:3] in ("IRS", "OGM"):
                names[i] = clean(c)
    key = next(i for i, n in enumerate(names) if n.lower() == code)
    names[key] = "code"
    out = [{**dict(zip(names, r)), "code": str(r[key])} for r in rows[head + 1:] if r[key] is not None]
    if bad := [r["code"] for r in out if not (len(r["code"]) == 7 and r["code"].isdigit())]:
        raise ValueError(f"unknown municipality codes: {bad[:5]}")
    return out


def by_code(rows: list[dict]) -> dict[str, dict]:
    out = {r["code"]: r for r in rows}
    if len(out) != len(rows):
        raise ValueError("a municipality appears twice")
    return out


def network_answers(rows: list[tuple]) -> dict[str, bool | None]:
    """Municipal Management form: does a public sewer network exist (OGM1101)? None where the city hall did not answer the form."""
    column = next(r.index("OGM1101*") for r in rows if "OGM1101*" in r)
    return {str(r[1]): {"Sim": True, "Não": False, "null": None}[r[column]] for r in rows if str(r[1]).isdigit() and len(str(r[1])) == 7}


def same(mine: float | None, theirs: float | None, what: str) -> None:
    if mine is not None and theirs is not None and abs(mine - theirs) > 0.0101:
        raise ValueError(f"{what}: {mine:.2f} computed, {theirs} published")


def water(info: dict, index: dict) -> dict:
    """The water part of one municipality. `info` is the volumes row, `index` the ministry's indicators."""
    out = dict.fromkeys(WATER_KEYS)
    if num(index["IAG0001"]) is not None:  # the ministry withholds it when more people are served than live there
        out["water_served"] = (num(info["GTA0001"]) or 0) + (num(info["GTA0002"]) or 0)
        same(out["water_served"] / info["DFE0001"] * 100, num(index["IAG0001"]), f"{info['code']} IAG0001")
    out["water_used"] = used = num(info["GTA1211"])
    if num(index["IAG2013"]) is None:
        return out
    made, bought, sold, unbilled = (num(info[k]) or 0 for k in ("GTA1001", "GTA1009", "GTA1203", "GTA1207"))
    kept, lost = made + bought - sold, made + bought - sold - unbilled - (used or 0)
    same(lost / (made + bought) * 100, num(index["IAG2013"]), f"{info['code']} IAG2013")
    people = (num(info["GTA0001"]) or 0) + (num(info["GTA0002"]) or 0)
    out["water_sold"] = round(sold / (made + bought) * 100, 1)
    if sold / (made + bought) * 100 <= SOLD and people and LOSS[0] <= lost / (made + bought) * 100 <= LOSS[1] and kept * 1e6 / 365 / people <= SUPPLY:
        out["water_in"], out["water_lost"] = round(made + bought, 2), round(lost, 2)
    return out


def sewage(info: dict | None, index: dict | None, used: float | None, network: bool | None) -> dict:
    """The sewage part. `used` is the water consumed; `network` the city hall's answer on having a public sewer network."""
    if index is None:
        zero = 0 if network is False else None
        return {"sewer_network": network, "sewer_served": zero, "sewage_treated": zero if used else None}
    out = {"sewer_network": True, "sewer_served": None, "sewage_treated": None}
    if num(index["IES0001"]) is not None:
        out["sewer_served"] = (num(info["GTE0001"]) or 0) + (num(info["GTE0002"]) or 0)
        same(out["sewer_served"] / info["DFE0001"] * 100, num(index["IES0001"]), f"{info['code']} IES0001")
    if num(index["IES2003"]) is not None and used:
        treated = (num(info["GTE1014"]) or 0) + (num(info["GTE1013"]) or 0)
        same(treated / used * 100, num(index["IES2003"]), f"{info['code']} IES2003")
        if treated / used * 100 <= TREATED:
            out["sewage_treated"] = round(treated, 2)
    return out


def waste(info: dict, index: dict, sites: dict[str, float]) -> dict:
    """The rubbish part. `sites` is destination -> tonnes a year."""
    out = dict.fromkeys(("waste", "waste_bad", "waste_served"))
    if index["Sim/Não"] != "Sim":
        return out
    out["waste_served"] = round(num(index["IRS0001"]) * info["DFE0001"] / 100) if num(index["IRS0001"]) is not None else None
    total = (num(info["GTR1028"]) or 0) - (num(info["GTR1029"]) or 0)
    bad = sum(t for site, t in sites.items() if site.lower().startswith(BAD_SITES))
    if total > 0 and num(index["IRS3002"]) is not None and WASTE_DAY[0] <= total * 1000 / 365 / info["DFE0001"] <= WASTE_DAY[1]:
        same(min(100, bad / total * 100), num(index["IRS3002"]), f"{info['code']} IRS3002")
        out["waste"], out["waste_bad"] = round(total, 1), round(min(bad, total), 1)
    return out


class Sinisa(Source):
    info = SourceInfo(
        id="sinisa",
        title="SINISA 2026: água, esgoto e resíduos (ano de referência 2025)",
        publisher="Ministério das Cidades",
        homepage=BASE.rstrip("/"),
        license="Dados abertos do governo federal",
        description="Atendimento com rede de água e de esgoto, perdas de água, esgoto tratado e destino do lixo, declarados pelos prestadores e pelas "
        "prefeituras. Valores fora do possível foram retirados.",
        used_for=["Esgoto tratado", "Perda de água", "Destino do lixo"],
    )
    info_en = {
        "title": "SINISA 2026: water, sewage and rubbish (reference year 2025)",
        "description": "Water and sewer network coverage, water losses, sewage treated and where rubbish goes, declared by the providers and city "
        "halls. Values that cannot be true were removed.",
        "used_for": ["Sewage treated", "Water lost", "Where rubbish goes"],
    }

    def fetch(self, force=False):
        for name in (WATER, SEWAGE, WASTE, CITY):
            self.download(BASE + name, name, force=force, expect_binary=True)

    def sheet(self, file: str, *needles: str, sheet: int = 0) -> list[tuple]:
        """Rows of a worksheet of the one workbook whose name has all the needles (accents in the names are unreliable)."""
        with zipfile.ZipFile(self.raw_dir / file) as z:
            hits = [n for n in z.namelist() if n.endswith(".xlsx") and all(k in n for k in needles)]
            if len(hits) != 1:
                raise ValueError(f"{file}: {len(hits)} workbooks match {needles}")
            return list(openpyxl.load_workbook(io.BytesIO(z.read(hits[0])), read_only=True).worksheets[sheet].iter_rows(values_only=True))

    def published(self, states: dict[str, str]) -> dict[str, dict]:
        """The ministry's rows of Brazil and the states: % of people with water and sewer networks, % lost, % treated, % of rubbish."""
        out: dict[str, dict] = {}
        for file, needle, wanted in (
            (WATER, "AGUA_Indicadores_UF", {"water_served": "IAG0001", "water_lost": "IAG2013"}),
            (SEWAGE, "ESGOTO_Indicadores_UF", {"sewer_served": "IES0001", "sewage_treated": "IES2003"}),
        ):
            rows = self.sheet(file, needle)
            head = next(i for i, r in enumerate(rows) if wanted[next(iter(wanted))] in r)
            for r in rows[head + 1:]:
                code = "1" if r[1] == "BR" else states.get(r[1])
                if code:
                    out.setdefault(code, {}).update({k: num(r[rows[head].index(c)]) for k, c in wanted.items()})
        if missing := {"1", *states.values()} - set(out):
            raise ValueError(f"places without a published row: {sorted(missing)}")
        return dict(sorted(out.items()))

    def process(self):
        w_index = by_code(table(self.sheet(WATER, "AGUA_Indicadores_Base Municipal"), "cod_ibge"))
        w_info = by_code(table(self.sheet(WATER, "cnica de", "Base Municipal"), "cod_ibge"))
        s_index = by_code(table(self.sheet(SEWAGE, "ESGOTO_Indicadores_Base Municipal"), "cod_ibge"))
        s_info = by_code(table(self.sheet(SEWAGE, "cnica de Esgoto_Base Municipal"), "cod_ibge"))
        r_index = by_code(table(self.sheet(WASTE, "RESIDUOS_Indicadores"), "cod_ibge"))
        r_info = by_code(table(self.sheet(WASTE, "Formulario_Manejo"), "cod_ibge"))
        city = network_answers(self.sheet(CITY, "GM_2026"))
        sites: dict[str, dict[str, float]] = {}
        for r in table(self.sheet(WASTE, "Formulario_Manejo", sheet=1), "cod_ibge"):
            if num(r["GTR1008"]):
                m = sites.setdefault(r["code"], {})
                m[r["GTR1011"]] = m.get(r["GTR1011"], 0) + r["GTR1008"]
        muni = {}
        for c in sorted(r_index):
            w = water(w_info[c], w_index[c]) if c in w_index else dict.fromkeys(WATER_KEYS)
            muni[c] = {"residents": r_index[c]["DFE0001"], **w, **sewage(s_info.get(c), s_index.get(c), w["water_used"], city[c]),
                       **waste(r_info[c], r_index[c], sites.get(c, {}))}
        pub = self.published({r["UF"]: c[:2] for c, r in r_index.items()})
        for k in ("water_served", "water_in", "sewer_served", "sewage_treated", "waste"):
            print(f"    {k}: {sum(m[k] is not None for m in muni.values()):,} municipalities, total {sum(m[k] or 0 for m in muni.values()):,.0f}")
        print(f"    without a sewer network by their own answer: {sum(m['sewer_network'] is False for m in muni.values()):,}; Brazil {pub['1']}")
        return {"vintage": "SINISA 2026, ano de referência 2025", "_files": [WATER, SEWAGE, WASTE, CITY], "year": 2025, "muni": muni, "published": pub}
