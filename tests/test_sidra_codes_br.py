"""Every SIDRA variable and category code in the project means what its name says.

tests/fixtures/sidra_codes.json pairs each code with the official IBGE label a person read and approved: `requests` (codes in
the download URLs) and `uses` (codes in the builders, by the name the project gives them). The test compares both with the
code now in the source and with the label in IBGE's own metadata (data/raw/sidra/meta_*.json). After adding or changing a code,
run `python -m tests.test_sidra_codes_br`, read the printed labels, and only then keep the new fixture.
"""

import json
import re
from pathlib import Path

import pytest

from pipeline.build import citizens, districts, munibase, resources, yields
from pipeline.sources import sidra, sidra_br

ROOT = Path(__file__).parent.parent
RAW, FIXTURE = ROOT / "data" / "raw" / "sidra", ROOT / "tests" / "fixtures" / "sidra_codes.json"
pytestmark = pytest.mark.skipif(not (RAW / "meta_5457.json").exists(), reason="raw SIDRA files not downloaded")


def meta(table: str) -> tuple[dict, dict, dict]:
    """(variables, categories by classification, all categories) -> label."""
    m = json.loads((RAW / f"meta_{table}.json").read_text(encoding="utf-8-sig"))
    by = {str(k["id"]): {str(c["id"]): c["nome"] for c in k["categorias"]} for k in m["classificacoes"]}
    return {str(v["id"]): v["nome"] for v in m["variaveis"]}, by, {c: n for d in by.values() for c, n in d.items()}


def requests() -> dict[str, str]:
    """"<table> v/<variable>" and "<table> c<classification>/<category>" -> official label, for every code in a URL."""
    paths = [p for parts in sidra.requests_for().values() for _, p in parts] + [sidra_br.PATH, *(p for _, p in sidra_br.LEVELS.values())]
    out = {}
    for path in paths:
        table = sidra.table_id(path)
        var, by, _ = meta(table)
        for dim, codes in re.findall(r"/(v|c\d+)/([\d,]+)", path):
            for code in codes.split(","):
                out[f"{table} {dim}/{code}"] = (var if dim == "v" else by[dim[1:]]).get(code, "MISSING")
    return out


def uses() -> dict[str, list[str]]:
    """Project name -> [table, variable, variable label, category, category label]."""
    table_of = {name: sidra.table_id(parts[0][1]) for name, parts in sidra.requests_for().items()}
    m, found = munibase, {}

    def add(name, table, key):
        variable, category = key.split("|")
        var, _, cats = meta(table_of[table])
        found[name] = [table_of[table], variable, var.get(variable, "MISSING"), category, "-" if category == "-" else cats.get(category, "MISSING")]

    for name, at in {**m.COLUMNS, **m.THOUSANDS, "literacy": m.LITERACY}.items():
        add(name, *at)
    groups = {
        ("commute", "13556"): {f"commute_long.{i}": c for i, c in enumerate(m.COMMUTE_LONG)},
        ("race", "93"): m.RACE,
        ("religion", "140"): {**{f"{k}.{i}": c for k, cs in m.RELIGION.items() for i, c in enumerate(cs)}, "rel_undeclared.0": "12890", "rel_undeclared.1": "2837"},
        ("age5", "93"): {f"age_{5 * i}": c for i, c in enumerate(m.AGE_GROUPS)},
        ("pam_soy_etc", "214"): {f"crop_{k}": c for k, c in m.CROPS.items()},
        ("ppm", "105"): {f"herd_{k}": c for k, c in m.HERDS.items()},
        ("jobs_a", "4090"): {f"j_{k}": c for k, c in yields.JOB_CODES.items()},
        ("cempre_a", "708"): {f"f_{k}": c for k, c in yields.FORMAL_CODES.items()},
        ("occup", "4090"): {**{f"occupation {k}": c for k, _, _, cs in citizens.OCCUPATION for c in cs}, "occupation undefined": "8498"},
        ("transport", "13377"): {f"transport {k}.{i}": c for k, _, _, cs in citizens.TRANSPORT for i, c in enumerate(cs)},
        ("cempre_div_a", "708"): {f"CNAE {code} {pt}": c for c, (code, pt, _) in districts.CNAE.items()},
    }
    for (table, variable), codes in groups.items():
        for name, code in codes.items():
            add(name, table, f"{variable}|{code}")
    for k, v in yields.SECTORS.items():
        add(f"va_{k}", "gdp2021", f"{v[0]}|-")
    for k, r in resources.AGRI.items():
        add(f"resource {k}", r[1], r[2])
    return found


@pytest.fixture(scope="module")
def approved():
    return json.loads(FIXTURE.read_text())


def test_requested_codes_have_the_approved_label(approved):
    assert requests() == approved["requests"]


def test_builder_codes_have_the_approved_label(approved):
    assert uses() == approved["uses"]


def test_builders_read_only_approved_codes(approved, monkeypatch):
    """Whatever the builders ask of the SIDRA tables is in the approved list, so a code typed inline cannot slip by."""
    seen = set()
    real = munibase.Sidra.col
    monkeypatch.setattr(munibase.Sidra, "col", lambda self, name, key: seen.add(key) or real(self, name, key))
    b = munibase.Base()
    citizens.columns(b)
    districts.Jobs(b, {c: 0 for c in [*districts.CODES.values(), "117897"]})
    known = {f"{v}|{c}" for _, v, _, c, _ in approved["uses"].values()}
    assert seen and seen <= known, sorted(seen - known)


def test_labels_match_well_known_names(approved):
    """The mistakes that matter most, spelled out: the project's name against IBGE's word."""
    label = {k: v[4] for k, v in approved["uses"].items()}
    words = {
        "crop_beans": "Feijão (em grão)", "crop_soy": "Soja (em grão)", "crop_maize": "Milho (em grão)", "crop_sugarcane": "Cana-de-açúcar",
        "crop_coffee": "Café (em grão) Total", "crop_rice": "Arroz (em casca)", "crop_wheat": "Trigo (em grão)", "herd_cattle": "Bovino",
        "herd_pigs": "Suíno - total", "herd_poultry": "Galináceos - total", "race_mixed": "Parda", "race_black": "Preta",
        "sewage": "Rede geral, rede pluvial ou fossa ligada à rede", "unemployed": "Força de trabalho - desocupada", "uninsured_workers": "Não contribuintes",
    }
    assert {k: label[k] for k in words} == words
    for name, text in label.items():
        if name.startswith("CNAE "):
            assert text.split()[0].split("-")[0] == name.split()[1], name


def test_crop_totals_equal_the_published_row():
    """The municipal table adds up to Brazil's own row, crop by crop (beans: 2,939,827 t)."""
    muni = json.loads((ROOT / "data/interim/sidra.json").read_text())["data"]["tables"]
    br = json.loads((ROOT / "data/interim/sidra_br.json").read_text())["data"]
    assert br["crops"]["1"][munibase.CROPS["beans"]] == 2_939_827
    for table, var, codes, published in (("pam_soy_etc", 214, munibase.CROPS, br["crops"]), ("ppm", 105, munibase.HERDS, br["herds"])):
        for code in codes.values():
            total = sum(r.get(f"{var}|{code}") or 0 for r in muni[table]["muni"].values())
            assert total == pytest.approx(published["1"][code], rel=1e-4), code


if __name__ == "__main__":
    doc = {"requests": requests(), "uses": uses()}
    for name, label in [*doc["requests"].items(), *((k, f"{v[2]} / {v[4]}") for k, v in doc["uses"].items())]:
        print(f"{name:45} {label}")
    FIXTURE.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n")
