"""exports.json: what each place sells abroad and to whom. Loaded with the first place panel.

`places` holds Brazil ("1"), the states (by UF) and the cities (by id); `munis` the municipalities that exported, by IBGE code, so one that is absent
exported nothing. Each is {total, goods, buyers, products, countries}: US dollars, how many products and countries, and the TOP largest as [code, dollars].
Products are the 4-digit headings of the Harmonized System. A place adds up its municipalities; Brazil and the states also count the municipality that is
not in world.counties. The value sits at the address of the exporting company, not where the goods were made (docs/DECISIONS.md).
"""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

from ..core.store import write_web
from .munibase import INTERIMS, base
from .yields import new_in

REQUIRES = list(INTERIMS)
PRODUCES = ["exports.json"]
TOP = 5


def group(rows: list[dict]) -> dict:
    """The rows of several municipalities as one place."""
    products, countries = Counter(), Counter()
    for r in rows:
        products.update(r["products"])
        countries.update(r["countries"])
    top = lambda c: [[k, v] for k, v in sorted(c.items(), key=lambda x: (-x[1], x[0]))[:TOP]]  # noqa: E731
    return {"total": sum(r["total"] for r in rows), "goods": len(products), "buyers": len(countries), "products": top(products), "countries": top(countries)}


def build() -> None:
    b = base()
    data = b.others["comex_muni"]
    if data is None:
        raise SystemExit("exports: run `pipeline process comex_muni` first")
    rows = data["muni"]
    of = lambda codes: [rows[c] for c in codes if c in rows]  # noqa: E731
    states: dict[str, list[str]] = {}
    for code, uf in zip(b.codes, b.uf):
        states.setdefault(uf, []).append(code)
    fips = {uf: codes[0][:2] for uf, codes in states.items()}
    places = {"1": group(of([*b.codes, *new_in("1")])), **{uf: group(of([*codes, *new_in(fips[uf])])) for uf, codes in sorted(states.items())},
              **{cid: group(of([b.codes[i] for i in idx])) for cid, idx in sorted(b.members.items())}}
    munis = {c: group([r]) for c, r in sorted(rows.items()) if r["total"]}  # one had a shipment worth nothing
    shown = lambda kind: {code: dict(zip(("name", "name_en"), data[kind][code]))  # noqa: E731
                          for code in sorted({k for p in [*places.values(), *munis.values()] for k, _ in p[kind]})}
    write_web("exports.json", {"version": 1, "sources": ["comex_muni"], "year": data["year"], "unplaced": data["unplaced"],
                               "products": shown("products"), "countries": shown("countries"), "places": places, "munis": munis})
    print(f"    {len(munis):,} municipalities, {len(places)} places; Brazil: US$ {places['1']['total'] / 1e9:.1f} billion with an address, {places['1']['goods']:,} products")


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "exports.json"
    if not path.exists():
        return [("NOTE", "exports.json not built")]
    d, bad = json.loads(path.read_text()), []
    places, munis = d["places"], d["munis"]
    states = json.loads((Path(web_dir) / "states.json").read_text())
    cities = json.loads((Path(web_dir) / "cities.json").read_text())
    if not places["1"]["total"] == sum(m["total"] for m in munis.values()) == sum(places[s["abbr"]]["total"] for s in states):
        bad.append("Brazil, the states and the municipalities do not add up")
    if set(places) != {"1", *(s["abbr"] for s in states), *(c["id"] for c in cities)}:
        bad.append("places must be Brazil, the 27 states and every city")
    if off := [c["name"] for c in cities if places[c["id"]]["total"] != c["exports"]["exports"]]:
        bad.append(f"cities whose total differs from cities.json: {off[:5]}")
    if any(p["total"] < sum(v for _, v in p[k]) or any(code not in d[k] for code, _ in p[k]) for p in [*places.values(), *munis.values()] for k in ("products", "countries")):
        bad.append("the largest products or countries pass the total, or have no name")
    return [("FAIL", f"exports.json: {'; '.join(bad)}")] if bad else [("PASS", f"exports.json: {len(munis)} municipalities; Brazil = states = municipalities")]
