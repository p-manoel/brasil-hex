"""Checks of the built map layers against known places. Skipped until web/data holds them."""

import inspect
import json
import math
import re
import unittest
from collections import Counter
from pathlib import Path

from pipeline.build import infrastructure, protected, resources, wonders
from pipeline.core import brgrid
from pipeline.core.paths import WEB_DATA
from pipeline.sources import BY_ID, SOURCES, ordered


def load(name):
    path = WEB_DATA / name
    if not path.exists():
        raise unittest.SkipTest(f"{name} not built")
    return json.loads(path.read_text())


def near(item, lon, lat, km=45):
    x, y = brgrid.to_map(lon, lat)
    return math.dist((item["x"], item["y"]), (float(x), float(y))) <= km


class Layers(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.world = load("world.json")
        cls.res = load("resources.json")
        cls.inf = load("infrastructure.json")
        cls.prot = load("protected.json")
        cls.won = load("wonders.json")

    def water(self, cell):
        return self.world["owner"][cell] < 0

    def items(self, kind):
        return [i for i in self.res["items"] if i["type"] == kind]

    def test_cells_on_the_right_side_of_the_coast(self):
        for i in self.res["items"]:
            self.assertTrue(i["type"] in ("oil", "gas") or not self.water(i["cell"]), i["name"])
        for s in self.inf["ports"] + self.inf["airports"] + self.won["wonders"]:
            self.assertFalse(self.water(s["cell"]), s["name"])
        self.assertTrue(all(self.water(i["cell"]) for i in self.items("oil") if i["name"] in ("Tupi", "Búzios", "Mero")))

    def test_energy(self):
        itaipu = next(i for i in self.items("hydro") if i["name"].startswith("Itaipu"))
        self.assertEqual((itaipu["value"], itaipu["state"]), (7000, "PR"))
        belo = self.items("hydro")[0]
        self.assertTrue(belo["name"] == "Belo Monte" and 11000 < belo["value"] < 11500)
        angra = self.items("nuclear")
        self.assertTrue(len(angra) == 1 and angra[0]["state"] == "RJ" and near(angra[0], -44.457, -23.008))
        self.assertTrue(all(i["source"] == "aneel_siga" for i in self.items("wind") + self.items("solar")))

    def test_minerals_and_crops(self):
        self.assertTrue(any(near(i, -50.16, -6.06, 80) for i in self.items("iron")), "Carajás iron")
        counts = Counter(i["type"] for i in self.res["items"])
        for t in ("iron", "gold", "soy", "corn", "coffee_arabica", "cattle"):
            self.assertTrue(10 <= counts[t] <= 60, (t, counts[t]))
        ids = {t["id"] for t in self.res["types"]}
        self.assertEqual(ids, set(counts))
        for t in self.res["types"]:
            self.assertEqual(t["icon"], "r-" + t["id"])

    def test_mineral_rules(self):
        niobium = [i["name"] for i in self.items("niobium")]
        self.assertEqual(niobium[:2], ["Catalão", "Araxá"])  # royalties for niobium itself
        canaa = {i["type"] for i in self.res["items"] if i["name"] == "Canaã dos Carajás"}
        self.assertLessEqual({"iron", "copper"}, canaa)
        for i in self.res["items"]:
            self.assertNotRegex(i["name"], r"\(\+\d|\(\s*Antig")
            if i["type"] in ("iron", "bauxite", "copper", "nickel", "manganese", "lithium"):
                self.assertNotIn("garimpo", i["detail"])

    def test_new_municipality(self):
        new = {i["type"]: i["value"] for i in self.res["items"] if i["name"] == "Boa Esperança do Norte"}
        self.assertEqual(new, {"soy": 972000, "corn": 1344000})

    def test_ports_and_airports(self):
        top = self.inf["airports"][0]
        self.assertEqual((top["id"], top["state"]), ("SBGR", "SP"))
        santos = next(p for p in self.inf["ports"] if p["id"] == "BRSSZ")
        self.assertTrue(100e6 < santos["tons"] < 250e6 and near(santos, -46.31, -23.96))
        self.assertTrue(all(p["tons"] is None or p["tons"] > 0 for p in self.inf["ports"]))
        self.assertTrue(all(p["customs_unit"] for p in self.inf["ports"] if p["tons"]))

    def test_links_are_neighbours_and_file_is_small(self):
        for key in ("roads", "state_roads", "rail", "waterways", "power_lines"):
            for link in self.inf[key]:
                self.assertIn(link[1], brgrid.GRID.neighbours(link[0]), key)
        self.assertLess((WEB_DATA / "infrastructure.json").stat().st_size, 400_000)

    def test_state_roads(self):
        roads = self.inf["state_roads"]
        self.assertFalse({tuple(x[:2]) for x in self.inf["roads"]} & {tuple(x[:2]) for x in roads})
        self.assertEqual({x[2] for x in roads}, {0, 1})
        owner = self.world["owner"]
        self.assertEqual({owner[x[0]] for x in roads if owner[x[0]] >= 0}, set(range(27)))  # every state has some

    def test_protected(self):
        for kind, pct in self.prot["pct"].items():
            self.assertTrue(len(pct) == brgrid.GRID.size and 0 <= min(pct) and max(pct) == 100, kind)
            self.assertFalse(any(v for c, v in enumerate(pct) if self.water(c)), kind)

    def test_editorial_picks_say_whether_iphan_lists_them(self):
        picks = [w for w in self.won["wonders"] if w["curated"]]
        self.assertEqual({w["id"] for w in picks if "iphan" not in w["metrics"]}, {"sirius", "alcantara", "aparecida"})
        self.assertEqual(len(picks), 12)
        for w in picks:
            code = w["metrics"].get("iphan")
            self.assertEqual("Iphan" in w["source"], bool(code))
            self.assertEqual("Iphan" in w["source_en"], bool(code))
            if code:  # state, then the municipality's IBGE code
                self.assertRegex(code, r"^[A-Z]{2}\d{7}[A-Z]{4}\d{5}$")
                self.assertEqual((code[:2], code[2:9]), (w["state"], w["county"]))

    def test_wonders(self):
        by = {w["id"]: w for w in self.won["wonders"]}
        self.assertEqual((by["iguacu"]["state"], by["noronha"]["state"]), ("PR", "PE"))
        self.assertTrue(near(by["iguacu"], -54.44, -25.70) and near(by["noronha"], -32.43, -3.86))
        self.assertGreater(len(by["amazonia_central"]["cells"]), 10)
        self.assertEqual(by["univ_usp"]["metrics"]["faculty"], 5345)
        self.assertEqual(by["univ_unesp"]["rank"], 3)
        self.assertEqual([by[k]["metrics"]["elevation_m"] for k in ("neblina", "roraima")], [2995, 2735])
        self.assertTrue(all(w["motif"] == "university" and w["kind"] == "landmark"
                            for i, w in by.items() if i.startswith("univ_")))

    def test_builder_checks(self):
        for mod in (infrastructure, protected, resources, wonders):
            for level, message in mod.check(WEB_DATA):
                self.assertNotEqual(level, "FAIL", message)

class SourceOrder(unittest.TestCase):
    """A build from an empty data/interim must process a source after what it reads."""

    def test_requirements_come_first(self):
        ids = [s.id for s in SOURCES]
        for source in SOURCES:
            for need in getattr(source, "requires", ()):
                self.assertLess(ids.index(need), ids.index(source.id))
        self.assertEqual([s.id for s in ordered([BY_ID["inpe_fires"]], BY_ID)], ["ibge_localidades", "inpe_fires"])

    def test_sources_that_read_an_interim_declare_it(self):
        for source in SOURCES:
            text = Path(inspect.getfile(type(source))).read_text()
            read = set(re.findall(r'load_interim\("(\w+)"\)', text))
            if "MuniNames()" in text:
                read.add("ibge_localidades")
            self.assertLessEqual(read, set(getattr(source, "requires", ())), source.id)


if __name__ == "__main__":
    unittest.main()
