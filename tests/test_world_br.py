"""The built map: world.json, weights.json and "_world" against known places and totals, plus the partial-download helpers."""

import http.server
import json
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

import numpy as np

from pipeline.core import brgrid, fetch
from pipeline.core.paths import INTERIM, WEB_DATA

UNIT = 65535
CENSO = 203_080_756


def interim(name):
    return json.loads((INTERIM / f"{name}.json").read_text())["data"]


@unittest.skipUnless((WEB_DATA / "world.json").exists() and (WEB_DATA / "weights.json").exists() and (INTERIM / "_world.json").exists(), "run: python -m pipeline all")
class BuiltMap(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.w = json.loads((WEB_DATA / "world.json").read_text())
        cls.ww = json.loads((WEB_DATA / "weights.json").read_text())
        cls._w = interim("_world")
        cls.owner = np.array(cls.w["owner"])
        cls.land = cls.owner >= 0
        cls.cell = np.repeat(cls.ww["cells"], np.diff(cls.ww["start"]))
        cls.muni = np.array(cls.ww["muni"])

    def hex_at(self, lon, lat):
        return int(brgrid.cells_at(*brgrid.to_map(lon, lat))[0])

    def key(self, table, i):
        return next(r["key"] for r in self.w["tables"][table] if r["id"] == self.w[table][i])

    def features(self, i):
        return {r["key"] for r in self.w["tables"]["features"] if self.w["features"][i] & r["id"]}

    def test_shape(self):
        w = self.w
        self.assertEqual((w["version"], w["gridId"], w["grid"]["cols"], w["grid"]["rows"]), (3, brgrid.GRID_ID, 193, 214))
        columns = ["owner", "county", "elev", "elev_max", "elev_range", "water", "relief", "biome", "cover", "features"]
        for name, col in [(k, w[k]) for k in columns] + list(w["pct"].items()):
            self.assertEqual(len(col), brgrid.GRID.size, name)
            self.assertTrue(all(type(v) is int for v in col), name)
        for col in w["pct"].values():
            self.assertTrue(0 <= min(col) and max(col) <= 100)
        for table in w["tables"].values():
            for r in table:
                self.assertTrue(all(r[k] for k in ("key", "name", "name_en", "color", "rule", "rule_en")), r)

    def test_land_and_water_agree(self):
        solid = self.owner != -1
        self.assertTrue(((np.array(self.w["water"]) == 0) == solid).all())
        for k in ("biome", "features", "cover"):
            self.assertFalse(np.array(self.w[k])[~self.land].any(), k)
        self.assertTrue((np.array(self.w["biome"])[self.land] > 0).all())
        self.assertTrue(((np.array(self.w["county"]) >= 0) == self.land).all())
        self.assertAlmostEqual(self.land.sum() / 15_651, 1, delta=0.01)

    def test_states_own_hexes(self):
        fips = [s["fips"] for s in self.w["states"]]
        self.assertEqual((len(fips), fips), (27, sorted(fips)))
        self.assertEqual(set(self.owner[self.land].tolist()), set(range(27)))
        for i in np.flatnonzero(self.land):  # a hex's municipality lies in the state that owns it
            self.assertEqual(self.w["counties"][self.w["county"][i]]["geoid"][:2], fips[self.owner[i]])

    def test_weights_add_up(self):
        self.assertEqual(len(self.w["counties"]), 5570)
        self.assertEqual([c["geoid"] for c in self.w["counties"]], self._w["counties"])
        self.assertTrue(self.land[self.cell].all())
        self.assertEqual(self.ww["cells"], np.flatnonzero(self.land).tolist())
        for k in ("area", "people"):
            v = np.array(self.ww[k])
            self.assertTrue(0 <= v.min() and v.max() <= UNIT)
            self.assertEqual(set(np.bincount(self.muni, v, minlength=5570).tolist()), {UNIT}, k)

    def test_interim_pairs_match(self):
        p = self._w["pairs"]
        self.assertEqual((p["cell"], p["muni"]), (self.cell.tolist(), self.muni.tolist()))
        for k in ("area", "people"):
            np.testing.assert_allclose(np.bincount(p["muni"], p[k]), 1, atol=1e-6)
            np.testing.assert_allclose(p[k], np.array(self.ww[k]) / UNIT, atol=1e-9)

    @unittest.skipUnless((INTERIM / "sidra.json").exists(), "needs the sidra interim")
    def test_censo_population_is_kept(self):
        table = interim("sidra")["tables"]["pop2022"]["muni"]
        pop = np.array([table[c]["93|-"] for c in self._w["counties"]], float)
        self.assertEqual(pop.sum(), CENSO)
        per_hex = np.bincount(self.cell, np.array(self.ww["people"]) / UNIT * pop[self.muni], minlength=brgrid.GRID.size)
        self.assertAlmostEqual(per_hex.sum(), CENSO, delta=1)
        self.assertEqual(self.w["states"][self.owner[per_hex.argmax()]]["abbr"], "SP")

    def test_relief_counts(self):
        flat, hills, mountains, peaks = np.bincount(np.array(self.w["relief"])[self.land], minlength=4)
        for got, expected in ((flat, 12_173), (hills, 3_263), (mountains + peaks, 215)):
            self.assertAlmostEqual(got / expected, 1, delta=0.01)

    def test_places(self):
        sp, sorriso = self.hex_at(-46.63, -23.55), self.hex_at(-55.71, -12.54)
        self.assertEqual((self.key("cover", sp), self.key("cover", sorriso)), ("urban", "cropland"))
        self.assertIn(self.key("relief", self.hex_at(-44.66, -22.38)), ("mountains", "peaks"))  # Itatiaia
        lencois = self.hex_at(-43.1, -2.55)
        self.assertEqual(self.key("cover", lencois), "bare")
        self.assertIn("dunes", self.features(lencois))
        self.assertIn("pantanal", self.features(self.hex_at(-57, -17.5)))
        self.assertEqual(self.key("biome", self.hex_at(-54.1, -31.33)), "pampa")
        self.assertEqual(self.key("relief", self.hex_at(-47.88, -15.79)), "hills")

    def test_noronha(self):
        k = self._w["counties"].index("2605459")
        cells = np.flatnonzero(np.array(self.w["county"]) == k)
        self.assertEqual(cells.tolist(), [self.hex_at(-32.42, -3.85)])
        self.assertLess(self.w["elev_max"][cells[0]], 330)  # Morro do Pico is 323 m; ETOPO says 2,003
        self.assertEqual(set(self.cell[self.muni == k].tolist()), set(cells.tolist()))

    def test_islands_left_out(self):
        lon, _ = brgrid.to_lonlat(*brgrid.centers())
        self.assertEqual(int((lon[self.land] > -34.6).sum()), 1)  # only Noronha lies east of the mainland

    def test_lakes(self):
        for name, lon, lat in (("Patos", -51.2, -31.0), ("Mirim", -52.8, -32.7), ("Sobradinho", -41.68, -9.64), ("Tucuruí", -49.55, -4.3)):
            self.assertEqual(self.key("water", self.hex_at(lon, lat)), "lake", name)
        self.assertEqual(self.key("water", self.hex_at(-43.19, -22.78)), "coast")  # Guanabara bay

    def test_rivers(self):
        names = {r["name"] for r in self.w["rivers"]}
        self.assertLessEqual({"Amazonas/Solimões", "Negro", "Madeira", "Tapajós", "Xingu", "Tocantins", "Araguaia", "São Francisco",
                              "Paraná", "Paraguai", "Uruguai", "Parnaíba"}, names)
        for r in self.w["rivers"]:
            x, y = r["pts"][::2], r["pts"][1::2]
            self.assertTrue(len(x) == len(y) >= 2 and 0 <= min(x) and max(x) <= brgrid.WIDTH and 0 <= min(y) and max(y) <= brgrid.HEIGHT)


class Rounding(unittest.TestCase):
    def test_largest_remainder(self):
        from pipeline.build.world import largest_remainder

        out = largest_remainder(np.array([1.0, 1, 1, 5, 0]), np.array([0, 0, 0, 1, 1]), 100)
        self.assertEqual(out.tolist(), [34, 33, 33, 100, 0])


class Partial(unittest.TestCase):
    """Byte ranges, POST and adopted files: cached and recorded in the manifest."""

    class Handler(http.server.BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def _send(self, code, body):
            self.send_response(code)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            r = self.headers.get("Range")
            if not r or self.path == "/norange":
                return self._send(200, b"0123456789")
            a, b = map(int, r.removeprefix("bytes=").split("-"))
            self._send(206, b"0123456789"[a : b + 1])

        def do_POST(self):
            self._send(200, b"got " + self.rfile.read(int(self.headers["Content-Length"])))

    def setUp(self):
        self.srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), self.Handler)
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.srv.server_port}"
        self.tmp = tempfile.TemporaryDirectory()
        patch = mock.patch.object(fetch, "RAW", Path(self.tmp.name))
        patch.start()
        self.addCleanup(self.tmp.cleanup)
        self.addCleanup(patch.stop)
        self.addCleanup(self.srv.server_close)
        self.addCleanup(self.srv.shutdown)

    def test_range(self):
        self.assertEqual(fetch.download_range("s", self.url + "/x", "r", 2, 4).read_bytes(), b"234")
        self.assertEqual(fetch.read_manifest("s")["r"]["partial"], "bytes 2-4")
        with self.assertRaises(fetch.UnexpectedContentError):
            fetch.download_range("s", self.url + "/norange", "n", 2, 4)
        self.assertNotIn("n", fetch.read_manifest("s"))

    def test_post(self):
        self.assertEqual(fetch.download_post("s", self.url, {"b": 1}, "p").read_bytes(), b'got {"b": 1}')
        self.assertEqual(fetch.read_manifest("s")["p"]["method"], "POST")

    def test_adopt(self):
        local = Path(self.tmp.name) / "local"
        local.write_bytes(b"abc")
        self.assertEqual(fetch.adopt("s", self.url, "a", local).read_bytes(), b"abc")
        self.assertEqual((fetch.read_manifest("s")["a"]["bytes"], fetch.read_manifest("s")["a"]["url"]), (3, self.url))


if __name__ == "__main__":
    unittest.main()
