"""Municipal sources: parsing rules, and checks on the real interims (skipped until processed)."""

import unittest

from pipeline.core.paths import INTERIM, RAW
from pipeline.core.store import load_interim
from pipeline.sources import regic, sidra
from pipeline.sources.ibge_localidades import by_name, by_prefix6, fold

SP = "3550308"


def interim(name):
    if not (INTERIM / f"{name}.json").exists():
        raise unittest.SkipTest(f"{name} not processed")
    return load_interim(name)


class Parsing(unittest.TestCase):
    def test_sidra_symbols(self):
        self.assertEqual(sidra.parse_value("-"), (0, False))
        self.assertEqual(sidra.parse_value("X"), (None, True))
        self.assertEqual(sidra.parse_value("..."), (None, False))
        self.assertEqual(sidra.parse_value(".."), (None, False))
        self.assertEqual(sidra.parse_value("97.42"), (97.42, False))
        self.assertEqual(sidra.parse_value("37"), (37, False))

    def test_suppressed_cells_are_listed_and_stay_null(self):
        base = {"D2C": "708", "D3C": "2024"}
        rows = [
            {**base, "D1C": "1", "D4C": "a", "V": "X"},
            {**base, "D1C": "1", "D4C": "b", "V": "..."},
            {**base, "D1C": "2", "D4C": "a", "V": "-"},
        ]
        muni, x = {}, {}
        sidra.parse_table(rows, muni, x)
        self.assertEqual(muni, {"1": {"708|a": None, "708|b": None}, "2": {"708|a": 0}})
        self.assertEqual(x, {"1": ["708|a"]})

    def test_every_request_is_under_the_api_limit(self):
        for name, parts in sidra.requests_for().items():
            for _, path in parts:
                if "/c12762/" in path:
                    cats = path.rsplit("/", 1)[1].split(",")
                    variables = path.split("/v/")[1].split("/")[0].split(",")
                    self.assertLess(5571 * len(cats) * len(variables), 100_000, name)

    def test_city_names(self):
        self.assertEqual(regic.city_name("Arranjo Populacional de Petrolina/PE - Juazeiro/BA"), "Petrolina - Juazeiro")
        self.assertEqual(regic.city_name("Arranjo Populacional do Rio de Janeiro/RJ"), "Rio de Janeiro")
        self.assertEqual(
            regic.city_name("Arranjo Populacional Internacional de Foz do Iguaçu/Brasil - Ciudad del Este/Paraguai"),
            "Foz do Iguaçu",
        )


class Joins(unittest.TestCase):
    def setUp(self):
        if not (RAW / "ibge_localidades" / "municipios.json").exists():
            self.skipTest("ibge_localidades not fetched")

    def test_six_digits_join_without_computing_check_digits(self):
        codes = by_prefix6()
        self.assertEqual(len(codes), 5571)
        self.assertEqual(codes["355030"], SP)
        # One of the official codes that break the check-digit rule.
        self.assertEqual(codes["220191"], "2201919")

    def test_names_join_with_the_state(self):
        codes = by_name()
        self.assertEqual(len(codes), 5571)
        self.assertEqual(codes[("RS", fold("SANT´ANA DO LIVRAMENTO"))], "4317103")


class Sidra(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        data = interim("sidra")
        cls.tables, cls.labels = data["tables"], data["labels"]

    def value(self, table, key, code=SP):
        return self.tables[table]["muni"][code][key]

    def total(self, table, keep=lambda key: True):
        return sum(v or 0 for row in self.tables[table]["muni"].values() for k, v in row.items() if keep(k))

    def test_municipalities(self):
        for name in ("pop2022", "jobs_a", "jobs_b", "cempre_a", "faith_units", "gdp", "gdp2021", "race", "pop2010", "cempre_div_a"):
            self.assertEqual(len(self.tables[name]["muni"]), 5570, name)

    def test_national_totals(self):
        self.assertEqual(self.total("pop2022", lambda k: k == "93|-"), 203_080_756)
        self.assertEqual(self.total("pop2010"), 190_755_799)
        self.assertEqual(self.total("faith_units", lambda k: k == "706|-"), 215_537)
        workers = sum(self.total(t, lambda k: k != "4090|95371") for t in ("jobs_a", "jobs_b"))
        self.assertAlmostEqual(workers / 1e6, 88.68, delta=0.05)
        self.assertAlmostEqual(self.total("cempre_a", lambda k: k == "708|117897") / 1e6, 54.2, delta=0.05)
        self.assertEqual(self.total("jobs_b", lambda k: k == "4090|12652"), 862_564)
        self.assertAlmostEqual(self.total("gdp", lambda k: k == "37|-") / 1e9, 10.94, delta=0.01)  # thousand BRL

    def test_sao_paulo(self):
        self.assertEqual(self.value("pop2022", "93|-"), 11_451_999)
        self.assertEqual(self.value("pop2022", "6318|-"), 1521.202)
        self.assertEqual(self.value("popest2026", "9324|-"), 11_911_337)
        self.assertEqual(self.value("age_median", "10613|-"), 37)
        self.assertEqual(self.value("income_pc", "13431|-"), 2713.36)
        self.assertEqual(self.value("income_pc", "13534|-"), 1340)
        self.assertEqual(self.value("gdp", "37|-"), 1_066_825_105)
        self.assertEqual(self.value("gdp2021", "37|-"), 828_980_747)
        self.assertEqual(self.value("cempre_tot", "708|-"), 5_181_603)

    def test_suppressed_and_unavailable(self):
        for name, table in self.tables.items():
            for code, keys in table["x"].items():
                for key in keys:
                    self.assertIsNone(table["muni"][code][key], (name, code, key))
        # Sector value added is not published after 2021: unknown, not zero, and not "suppressed".
        self.assertIsNone(self.value("gdp", "513|-"))
        self.assertNotIn(SP, self.tables["gdp"]["x"])
        self.assertTrue(self.tables["cempre_a"]["x"])

    def test_labels(self):
        for name in ("jobs_a", "religion", "pam_more", "cempre_div_a"):
            used = {k.split("|")[1] for row in self.tables[name]["muni"].values() for k in row}
            self.assertEqual(used - set(self.labels[name]), set(), name)

    def test_resident_military(self):
        # Garrison rule: military are 0.592% of workers nationally.
        military = self.total("position", lambda k: k == "4090|79369")
        workers = self.total("position", lambda k: k == "4090|96165")
        self.assertAlmostEqual(military / workers, 0.00592, delta=0.00002)


class Others(unittest.TestCase):
    def test_localities_seats_and_cities(self):
        muni, seats = interim("ibge_localidades")["muni"], interim("ibge_sedes")
        seats = {k: v for k, v in seats.items() if k.isdigit()}
        self.assertEqual(set(muni), set(seats))
        self.assertEqual(len(muni), 5571)
        self.assertIn("2605459", seats)  # Fernando de Noronha
        cities = interim("regic")["muni"]
        self.assertEqual(len(cities), 5570)
        self.assertEqual(cities[SP], {"city": SP, "city_name": "São Paulo", "tier": "1A"})
        self.assertEqual(len({c["city"] for c in cities.values()}), 4899)

    def test_capes(self):
        data = interim("capes")
        muni = data["muni"]
        self.assertEqual(data["national_faculty"], 74_597)  # distinct people
        self.assertEqual(sum(m["faculty"] for m in muni.values()), 78_977)  # person-municipality pairs
        self.assertEqual(muni["3548906"]["faculty"], 1222)  # São Carlos
        self.assertEqual({k for m in muni.values() for k in m}, {"faculty", "programs"})  # counts only

    def test_inep_cnes_bolsa(self):
        inep, cnes, bolsa = (interim(n)["muni"] for n in ("inep", "cnes", "bolsa"))
        self.assertEqual(sum(m["enrol_inperson"] for m in inep.values()), 5_063_936)
        self.assertEqual(len(cnes), 5571)
        self.assertEqual(len(bolsa), 5571)
        self.assertEqual(bolsa[SP]["families"], 649_143)
        self.assertTrue(all(len(code) == 7 for code in (*inep, *cnes, *bolsa)))


if __name__ == "__main__":
    unittest.main()
