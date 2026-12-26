"""docs/DATA_INDEX.md names every data file, colour map and municipal column, so that it cannot fall behind web/data."""

import json
import re
import unittest
from fnmatch import fnmatchcase

from pipeline.core.paths import WEB_DATA

INDEX = WEB_DATA.parents[1] / "docs" / "DATA_INDEX.md"


def load(name):
    return json.loads((WEB_DATA / name).read_text(encoding="utf-8"))


class DataIndex(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.text = INDEX.read_text(encoding="utf-8")
        cls.names = set(re.findall(r"`([^`\n]+)`", cls.text))
        # Third cell of the subject tables: the ids of the colour maps.
        cls.maps = {i for row in cls.text.splitlines() if row.startswith("|") and len(row.split("|")) == 7
                    for i in re.findall(r"`([^`]+)`", row.split("|")[3])}

    def test_files(self):
        files = {re.sub(r"^votes-..\.json$", "votes-<uf>.json", p.name) for p in WEB_DATA.glob("*.json")}
        self.assertEqual(files - self.names, set())

    def test_municipal_columns(self):
        patterns = [n for n in self.names if n.endswith("_*")]
        for name in ("munis.json", "munis_more.json"):
            missing = [c for c in load(name)["cols"] if c not in self.names and not any(fnmatchcase(c, p) for p in patterns)]
            self.assertEqual(missing, [], name)

    def test_colour_maps(self):
        self.assertEqual({x["id"] for x in load("lenses.json")["lenses"]} - self.maps, set())


if __name__ == "__main__":
    unittest.main()
