"""The event layers (air routes, reservoirs, disasters, federal works): parsing rules, and the built files against
what the publishers say about a known place."""

import json
import re
import unittest

from pipeline.build import disasters as disasters_build, works as works_build
from pipeline.core.paths import INTERIM, WEB_DATA
from pipeline.sources import disasters, ons_reservoirs, works


def web(name):
    path = WEB_DATA / f"{name}.json"
    if not path.exists():
        raise unittest.SkipTest(f"{path.name} is not built")
    return json.loads(path.read_text())


class Rules(unittest.TestCase):
    def test_every_type_of_disaster_has_a_group_and_an_english_name(self):
        types = {t for group in disasters.GROUPS.values() for t in group}
        self.assertEqual(types, set(disasters_build.TYPES_EN))
        self.assertEqual({g["id"] if isinstance(g, dict) else g[0] for g in disasters_build.GROUPS}, set(disasters.GROUPS))

    def test_work_names(self):
        self.assertEqual(works_build.TOWN.search("Construção de creche - Viana - MA").groups(), ("Viana", "MA"))
        self.assertEqual(works_build.TOWN.search("Quadra escolar - Muritiba/BA").groups(), ("Muritiba", "BA"))
        self.assertIsNone(works_build.TOWN.search("Ponte sobre o rio Madeira"))
        self.assertTrue(works_build.CONTRACT.match("16 00967/2014"))
        self.assertFalse(works_build.CONTRACT.match("BARRAGEM FRONTEIRAS"))

    def test_point_is_read_from_the_geometry(self):
        self.assertEqual([float(v) for v in works.POINT.search("POINT (-44.3 -2.53)").groups()], [-44.3, -2.53])

    def test_a_year_before(self):
        self.assertEqual(ons_reservoirs.year_before("2026-12-23"), "2025-12-23")
        self.assertIn(ons_reservoirs.year_before("2028-02-29"), ("2027-02-28", "2027-03-01"))


class Flights(unittest.TestCase):
    def test_against_anac(self):
        d = web("flights")
        name = {n["name"]: i for i, n in enumerate(d["nodes"])}
        busiest = d["routes"][0]
        self.assertEqual({busiest[0], busiest[1]}, {name["Rio de Janeiro"], name["São Paulo"]})
        legs = {tuple(sorted(leg[:2])): leg[2] for leg in busiest[4]}
        self.assertEqual(legs["SBRJ", "SBSP"], 4_019_364)  # Santos Dumont - Congonhas
        self.assertEqual(d["total"], sum(r[2] for r in d["routes"]) + sum(d["left_out"].values()))
        self.assertGreater(sum(r[2] for r in d["routes"]) / d["total"], 0.99)
        path = INTERIM / "anac_airports.json"
        if path.exists():  # ANAC: 101.2 million paying passengers on domestic flights in 2025
            routes = json.loads(path.read_text())["data"]["routes"]
            self.assertAlmostEqual(sum(r["paid"] for r in routes) / 1e6, 101.2, delta=0.05)


class Reservoirs(unittest.TestCase):
    def test_run_of_river_has_a_level_and_no_percentage(self):
        d = web("reservoirs")
        by = {r["name"]: r for r in d["reservoirs"]}
        for name in ("Furnas", "Três Marias", "Sobradinho", "Serra da Mesa", "Tucuruí"):
            self.assertTrue(by[name]["storage"], name)
            self.assertIsNotNone(by[name]["pct"], name)
        self.assertEqual((by["Furnas"]["state"], by["Sobradinho"]["state"]), ("MG", "BA"))
        self.assertTrue(all(r["pct"] is None for r in d["reservoirs"] if not r["storage"]))
        self.assertRegex(d["date"], r"^\d{4}-\d\d-\d\d$")


class Disasters(unittest.TestCase):
    def test_against_the_atlas(self):
        d, codes = web("disasters"), [c["geoid"] for c in web("world")["counties"]]
        m = d["munis"]
        ms = [i for i, c in enumerate(codes) if c.startswith("50")]  # Mato Grosso do Sul, as published from the Atlas
        self.assertEqual((sum(m["records"][i] for i in ms), sum(m["records"][i] > 0 for i in ms)), (2_184, 79))
        self.assertEqual((sum(m["deaths"][i] for i in ms), sum(m["displaced"][i] for i in ms)), (46, 30_284 + 7_522))
        self.assertEqual(sum(m["records"]), 76_190)
        worst = d["events"][0]
        self.assertEqual((codes[worst[0]], worst[2], worst[4]), ("3303401", "2011-01-13", 420))  # Nova Friburgo
        self.assertEqual(d["without_record"], sum(r == 0 for r in m["records"]))

    def test_brumadinho_is_missing_and_the_text_says_so(self):
        d, codes = web("disasters"), [c["geoid"] for c in web("world")["counties"]]
        self.assertFalse([e for e in d["events"] if codes[e[0]] == "3109006" and e[2].startswith("2019")])
        self.assertIn("Brumadinho", d["note"])
        self.assertIn("Brumadinho", d["note_en"])


class Works(unittest.TestCase):
    def test_counts_and_wording(self):
        d = web("works")
        self.assertEqual({s["id"]: s["total"] for s in d["situations"]}, {"stalled": 838, "unfinished": 1_446})
        for key in ("stalled", "unfinished"):
            self.assertEqual(sum(s[key] for s in d["states"].values()), next(s["total"] for s in d["situations"] if s["id"] == key))
        self.assertIn("11.469", d["note"])  # the register is partial, and says by how much

    def test_no_personal_data_and_no_token_values(self):
        d = web("works")
        at = {f: k for k, f in enumerate(d["fields"])}
        self.assertFalse(re.search(r"\d{3}\.\d{3}\.\d{3}-\d{2}", json.dumps(d)))
        self.assertTrue(all(t[at["value"]] is None or t[at["value"]] >= 1_000 for t in d["items"]))
        self.assertTrue(all(0 <= t[at["done"]] <= 100 for t in d["items"] if t[at["done"]] is not None))


if __name__ == "__main__":
    unittest.main()
