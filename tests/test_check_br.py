"""The quality gate, the builder registry, the offline command line, the dist/ package and a few line and rank rules."""

import copy
import json
import os
import tempfile
import time
import unittest
from pathlib import Path
from types import ModuleType
from unittest import mock

import pipeline.__main__ as cli
import pipeline.build as build_pkg
from pipeline import check, package
from pipeline.build import BUILDERS, _order, cities, infrastructure as infra, resources
from pipeline.core.brgrid import GRID
from pipeline.core.paths import WEB_DATA


def run_dir(files: dict, checks=()):
    with tempfile.TemporaryDirectory() as tmp:
        for name, text in files.items():
            (Path(tmp) / name).write_text(text)
        return check.run(Path(tmp), quiet=True, builder_checks_=list(checks))


def lines(rep, level):
    return [m for lv, m in rep.lines if lv == level]


class BuilderChecksTest(unittest.TestCase):
    def test_lines_carry_the_builder_name(self):
        rep = run_dir({}, [("demo", lambda wd: [("PASS", "file ok"), ("note", "lower case"), ("WARN", "odd")])])
        self.assertIn(("PASS", "demo: file ok"), rep.lines)
        self.assertIn(("NOTE", "demo: lower case"), rep.lines)
        self.assertIn(("WARN", "demo: odd"), rep.lines)

    def test_raising_or_malformed_check_is_a_fail_and_others_still_run(self):
        def boom(wd):
            raise ValueError("bad file")

        rep = run_dir({}, [("a", boom), ("b", lambda wd: ["not a pair"]), ("c", lambda wd: [("MAYBE", "x")]),
                           ("d", lambda wd: [("PASS", "still runs")]), ("e", lambda wd: None)])
        fails = lines(rep, "FAIL")
        self.assertTrue(any(m.startswith("a: check() raised ValueError") for m in fails))
        self.assertTrue(any(m.startswith("b:") for m in fails))
        self.assertTrue(any(m.startswith("c: unknown level") for m in fails))
        self.assertIn(("PASS", "d: still runs"), rep.lines)

    def test_discovery(self):
        found = check.builder_checks()
        self.assertIn("lenses", [n for n, _ in found])
        self.assertTrue(all(callable(fn) for _, fn in found))

    def test_missing_required_fails_and_optional_is_a_note(self):
        rep = run_dir({})
        self.assertTrue(any(m.startswith("world.json: missing") for m in lines(rep, "FAIL")))
        self.assertTrue(any(m.startswith("wonders.json: missing") for m in lines(rep, "NOTE")))
        self.assertFalse(any(m.startswith("wonders.json") for m in lines(rep, "FAIL")))

    def test_bad_json_and_bad_shape_do_not_stop_the_run(self):
        rep = run_dir({"world.json": "[1]", "cities.json": "{", "weights.json": '{"x": NaN}', "lenses.json": "7"})
        fails = lines(rep, "FAIL")
        for name in ("world.json", "cities.json", "weights.json", "lenses.json"):
            self.assertTrue(any(name in m for m in fails), name)


@unittest.skipUnless((WEB_DATA / "world.json").exists(), "web/data is not built")
class ContractTest(unittest.TestCase):
    """Break one thing in the built files and the matching check must say so."""

    @classmethod
    def setUpClass(cls):
        cls.docs = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in WEB_DATA.glob("*.json")}

    def fails(self, name, change=None, fn=None):
        if name not in self.docs:
            self.skipTest(f"{name}.json is not built")
        docs = dict(self.docs)
        docs[name] = copy.deepcopy(docs[name])
        if change:
            change(docs[name])
        rep = check.Report(quiet=True)
        ctx = check.Ctx(docs)
        if fn:
            fn(rep, ctx)
        elif name.startswith("munis"):
            check.check_munis(rep, ctx, docs[name], f"{name}.json")
        else:
            check.CHECKS[name](rep, ctx, docs[name])
        return lines(rep, "FAIL")

    def test_violations(self):
        land = next(i for i, o in enumerate(self.docs["world"]["owner"]) if o >= 0)
        cases = [
            ("world", lambda d: d["owner"].pop()),
            ("world", lambda d: d["biome"].__setitem__(land, 0)),
            ("weights", lambda d: d["people"].__setitem__(0, d["people"][0] - 1)),
            ("munis", lambda d: d["cols"]["population"].__setitem__(0, None)),
            ("munis", lambda d: d["cols"]["cbsa"].__setitem__(0, "0000000")),
            ("cities", lambda d: d[0]["ranks"].__setitem__("gdp", 2)),
            ("cities", lambda d: d[0]["peers"].pop()),
            ("states", lambda d: d[0]["neighbors"].append(26)),
            ("nation", lambda d: d["nation"]["yields"].pop("faith")),
            ("lenses", lambda d: d["lenses"][0].__setitem__("icon", "l-none")),
            ("lenses", lambda d: d["lenses"][0]["calc"].__setitem__("col", "no_such_column")),
            ("sources", lambda d: d[0].pop("title_en")),
            ("infrastructure", lambda d: d["roads"].append([0, 500, 0])),
            ("protected", lambda d: d["pct"]["indigenous"].__setitem__(land, 101)),
            ("resources", lambda d: d["items"][0].__setitem__("cbsa", "1")),
            ("wonders", lambda d: d["wonders"][0].__setitem__("motif", "pyramid")),
            ("citizens", lambda d: d["national"]["age"]["figures"].clear()),
            ("districts", lambda d: d["catalog"].pop()),
        ]
        for name, change in cases:
            with self.subTest(name=name):
                self.assertGreater(len(self.fails(name, change)), len(self.fails(name)))

    def test_summary_of_a_type_without_values_is_null(self):
        def blank(d):
            kind = d["items"][0]["type"]
            for it in d["items"]:
                if it["type"] == kind:
                    it["value"] = None
            d["summary"]["national"][kind]["value"] = None

        self.assertEqual(self.fails("resources", blank), self.fails("resources"))

    def test_exit_totals(self):
        def more(d):
            d["cols"]["population"][0] += 1

        fails = self.fails("munis", more, fn=check.check_totals)
        self.assertTrue(any(m.startswith("census 2022") for m in fails))
        self.assertTrue(any("population differs from the sum" in m for m in fails))

    def test_text_rules(self):
        raw = {"lenses": "A Civilopedia entry"}
        self.assertTrue(any("forbidden" in m for m in self.fails("lenses", fn=lambda r, c: check.check_text(r, c, raw))))
        fails = self.fails("lenses", lambda d: d["lenses"][0].pop("description_en") and None,
                           fn=lambda r, c: check.check_text(r, c, {}))
        self.assertTrue(any(m.startswith("lenses.json: text without an English sibling") for m in fails))


def fake(name, requires, produces, run_last=False, file=None, log=None):
    m = ModuleType(name)
    m.REQUIRES, m.PRODUCES = requires, produces
    if run_last:
        m.RUN_LAST = True
    m.__file__ = str(file) if file else __file__

    def build():
        if log is not None:
            log.append(name)
        for out in produces:
            p = cli.output_path(out)
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text("{}")

    m.build = build
    return m


class RegistryTest(unittest.TestCase):
    def test_discovered_builders_run_after_what_they_require(self):
        self.assertIn("world", BUILDERS)
        self.assertNotIn("yields", BUILDERS, "helpers without build() are not builders")
        names = list(BUILDERS)
        producer = {out: n for n, m in BUILDERS.items() for out in m.PRODUCES}
        for n, m in BUILDERS.items():
            for req in m.REQUIRES:
                if producer.get(req, n) != n:
                    self.assertLess(names.index(producer[req]), names.index(n), f"{producer[req]} before {n}")

    def test_a_broken_module_refuses_build_all_only(self):
        with mock.patch.dict(build_pkg.BROKEN, {"half": "SyntaxError: x"}), mock.patch("builtins.print"):
            with self.assertRaises(SystemExit) as cm:
                cli.cmd_build([])
            self.assertIn("half", str(cm.exception.code))
            with mock.patch.object(cli, "cmd_fetch") as fetch, self.assertRaises(SystemExit):
                cli.main(["all"])
            fetch.assert_not_called()
            with mock.patch.object(cli, "is_stale", return_value=False):
                cli.cmd_build(["catalog"], builders={"catalog": fake("catalog", [], [])})
            self.assertIn(("FAIL", "half: module does not import: SyntaxError: x"),
                          run_dir({}, check.builder_checks()).lines)


class PlanningTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        root = Path(self.tmp.name)
        for p in (mock.patch.object(cli, "INTERIM", root / "interim"), mock.patch.object(cli, "WEB_DATA", root / "web")):
            p.start()
            self.addCleanup(p.stop)
        self.root, self.log, code = root, [], root / "code"
        code.mkdir()
        (code / "helper.py").write_text("X = 1\n")
        (code / "a.py").write_text("from .helper import X\n")
        (code / "b.py").write_text("import json\n")
        (code / "c.py").write_text("from . import helper\n")
        mods = {
            "c": fake("c", ["_b", "src2"], ["c.json"], file=code / "c.py", log=self.log),
            "cat": fake("cat", [], ["sources.json"], run_last=True, file=code / "b.py", log=self.log),
            "a": fake("a", ["src1"], ["_a", "a.json"], file=code / "a.py", log=self.log),
            "b": fake("b", ["_a"], ["_b"], file=code / "b.py", log=self.log),
        }
        self.builders = {n: mods[n] for n in _order(mods)}
        self.code = code
        for src in ("src1", "src2"):
            self._touch(cli.output_path(src), -100)

    def _touch(self, path, age=0.0):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("{}")
        os.utime(path, (time.time() + age,) * 2)

    def _build(self, names=(), **kw):
        self.log.clear()
        with mock.patch("builtins.print"):
            cli.cmd_build(list(names), builders=self.builders, **kw)
        return list(self.log)

    def test_order_cycle_and_selection(self):
        self.assertEqual(list(self.builders), ["a", "b", "c", "cat"])
        with self.assertRaises(RuntimeError):
            _order({"x": fake("x", ["_y"], ["_x"]), "y": fake("y", ["_x"], ["_y"])})
        self.assertEqual(cli.select_builders(["c", "a"], self.builders), ["a", "c"])
        self.assertEqual(cli.select_builders(["c"], self.builders, with_deps=True), ["a", "b", "c"])
        with self.assertRaises(SystemExit), mock.patch("sys.stderr"):
            cli.select_builders(["nope"], self.builders)

    def test_paths_and_helpers(self):
        self.assertEqual(cli.output_path("_world"), self.root / "interim" / "_world.json")
        self.assertEqual(cli.output_path("sidra"), self.root / "interim" / "sidra.json")
        self.assertEqual(cli.output_path("world.json"), self.root / "web" / "world.json")
        self.assertEqual(cli.helper_files(self.code / "a.py"), {self.code / "a.py", self.code / "helper.py"})
        self.assertEqual(cli.helper_files(self.code / "b.py"), {self.code / "b.py"})

    def test_staleness(self):
        for f in self.code.iterdir():
            os.utime(f, (time.time() - 200,) * 2)
        self.assertEqual(self._build(), ["a", "b", "c", "cat"])
        self.assertEqual(self._build(), ["cat"], "up to date; RUN_LAST always runs")
        self.assertEqual(self._build(force=True), ["a", "b", "c", "cat"])
        self._touch(cli.output_path("src2"), +50)  # newer input for c only
        self.assertEqual(self._build(), ["c", "cat"])
        os.utime(self.code / "helper.py", (time.time() + 100,) * 2)  # helper changed: a and c
        self.assertEqual(self._build(), ["a", "b", "c", "cat"])
        cli.output_path("c.json").unlink()
        self.assertEqual(self._build(["c"]), ["c"])
        cli.output_path("src1").unlink()
        self.assertTrue(cli.is_stale(self.builders["a"]))


class OfflineCliTest(unittest.TestCase):
    def test_offline_fetch_checks_the_cache(self):
        calls = []

        def ok(force=False):
            calls.append(("ok", cli.fetch.OFFLINE, force))

        def missing(force=False):
            calls.append(("missing", cli.fetch.OFFLINE, force))
            raise cli.fetch.OfflineError("--offline: m/x.csv is not cached")

        good = mock.Mock(fetch=ok)
        with mock.patch.dict(cli.BY_ID, {"x": good}, clear=True), mock.patch("builtins.print"), \
                mock.patch.object(cli.fetch, "OFFLINE", False):
            cli.main(["fetch", "--offline"])
            self.assertEqual(calls, [("ok", True, False)])
            with self.assertRaises(SystemExit):
                cli.main(["fetch", "--offline", "--force"])
        calls.clear()
        with mock.patch.dict(cli.BY_ID, {"m": mock.Mock(fetch=missing), "x": good}, clear=True), \
                mock.patch("builtins.print"), mock.patch.object(cli.fetch, "OFFLINE", False), \
                mock.patch.object(cli, "cmd_process") as proc:
            with self.assertRaises(SystemExit) as cm:
                cli.main(["all", "--offline"])
            self.assertIn("m", str(cm.exception.code))
            proc.assert_not_called()
            self.assertEqual([c[0] for c in calls], ["missing", "ok"])  # every source is checked


class PackageTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.web, self.raw, self.dist = root / "web", root / "raw", root / "dist"
        self.licence = root / "LICENSE"
        files = {"index.html": '<link href="css/s.css"><script src="js/main.js"></script>', "css/s.css": "a{}",
                 "js/main.js": "x()", "js/app/data.js": "await fetch(`data/${name}.json`)", "dev/art.html": "dev", ".DS_Store": "x",
                 **{f"data/{n}.json": f'{{"n":"{n}"}}' for n in package.DATA}}
        for name, text in files.items():
            (self.web / name).parent.mkdir(parents=True, exist_ok=True)
            (self.web / name).write_text(text)
        (self.raw / "capes").mkdir(parents=True)
        (self.raw / "capes" / "people.csv").write_text("NM_DOCENTE;x\nsomeone;1\n")
        self.licence.write_text("MIT")

    def build(self):
        return package.build_dist(self.web, self.dist, (self.raw,), self.licence)

    def test_versioned_site_without_dev_pages(self):
        v = self.build()
        got = {p.relative_to(self.dist).as_posix() for p in self.dist.rglob("*") if p.is_file()}
        self.assertEqual(got, {"index.html", "LICENSE", f"a/{v}/css/s.css", f"a/{v}/js/main.js", f"a/{v}/js/app/data.js",
                               *(f"a/{v}/data/{n}.json" for n in package.DATA)})
        self.assertIn(f'src="a/{v}/js/main.js"', (self.dist / "index.html").read_text())
        self.assertIn(f"fetch(`a/{v}/data/", (self.dist / f"a/{v}/js/app/data.js").read_text())
        self.assertEqual(self.build(), v, "same input, same version")
        (self.web / "css/s.css").write_text("b{}")
        self.assertNotEqual(self.build(), v)

    def test_refuses_raw_data(self):
        raw = (self.raw / "capes" / "people.csv").read_text()
        cases = {"copy of raw": ("data/world.json", raw.replace("NM_DOCENTE", "name")),
                 "personal column": ("js/x.js", "// NM_DOCENTE"),
                 "file type": ("people.csv", "a;b"),
                 "not in the contract": ("data/people.json", "[]")}
        (self.raw / "capes" / "plain.csv").write_text(cases["copy of raw"][1])
        for what, (name, text) in cases.items():
            with self.subTest(what=what):
                path = self.web / name
                before = path.read_text() if path.exists() else None
                path.write_text(text)
                with self.assertRaises(SystemExit) as cm:
                    self.build()
                self.assertIn("refused", str(cm.exception.code))
                self.assertFalse(self.dist.exists())
                path.unlink() if before is None else path.write_text(before)
        (self.web / "data" / "lenses.json").unlink()
        (self.web / "data" / "lenses.json").symlink_to(self.raw / "capes" / "people.csv")
        with self.assertRaises(SystemExit):
            self.build()


def centre(cell):
    return GRID.center(*GRID.col_row(cell))


class HexLineTest(unittest.TestCase):
    def test_walk_steps_are_neighbours_and_ends_are_kept(self):
        for a, b in [(0, GRID.size - 1), (13, 58), (5, 5), (40, 41), (GRID.index(11, 0), GRID.index(0, 9))]:
            path = infra.hex_walk(GRID, a, b)
            self.assertEqual((path[0], path[-1]), (a, b))
            self.assertEqual(len(path), infra.hex_distance(GRID, a, b) + 1)
            for u, v in zip(path, path[1:]):
                self.assertIn(v, GRID.neighbours(u))

    def test_straighten_drops_corner_clips(self):
        a, b, c = GRID.index(2, 2), GRID.index(2, 3), GRID.index(3, 2)
        self.assertIn(c, GRID.neighbours(a))
        self.assertEqual(infra.straighten(GRID, [a, b, c]), [a, c])

    def test_line_along_a_row_boundary_does_not_zigzag(self):
        y = (centre(GRID.index(0, 2))[1] + centre(GRID.index(0, 3))[1]) / 2
        links = {l for run in infra.sample_cells(GRID, [(1.0, y), (180.0, y)]) for l in infra.links_of(GRID, run)}
        cells = {c for l in links for c in l}
        self.assertGreater(len(links), 5)
        self.assertLessEqual(len(links), len(cells) - 1)


class RanksAndTotalsTest(unittest.TestCase):
    def test_ranks_and_peers(self):
        def city(id, pop, gdp, growth, food):
            return {"id": id, "population": pop, "gdp": gdp, "growth": growth,
                    "yields": {"food": food, "production": 1, "gold": gdp, "science": None, "culture": 1, "faith": 1}}

        cs = [city("A", 1000, 100.0, 0.01, 5), city("B", 500, 100.0, None, 9),
              city("C", 450, None, 0.05, 1), city("D", 100, 1.0, 0.02, 1)]
        cities.add_ranks(cs)
        r = {c["id"]: c["ranks"] for c in cs}
        self.assertEqual([r[i]["gdp_per_capita"] for i in "ABCD"], [2, 1, None, 3])
        self.assertEqual([r[i]["growth"] for i in "ABCD"], [3, None, 1, 2])
        self.assertEqual([r[i]["food"] for i in "ABCD"], [2, 1, 3, 3])  # equal values share a rank
        self.assertIsNone(r["A"]["science"])
        self.assertEqual(cs[1]["peers"][:2], ["C", "A"])  # by ratio

    def test_resource_summary_never_turns_unknown_into_zero(self):
        types = [{"id": i, "unit": "t"} for i in ("soy", "oil")]
        items = [{"type": "soy", "state": "MT", "value": 5}, {"type": "soy", "state": "MT", "value": None},
                 {"type": "oil", "state": None, "value": 7}]
        s = resources.summarize(items, types)
        self.assertEqual(s["national"]["soy"], {"count": 2, "value": 5, "unit": "t"})
        self.assertIsNone(s["national"]["oil"]["value"])
        self.assertEqual(s["states"]["MT"]["soy"]["count"], 2)


if __name__ == "__main__":
    unittest.main()
