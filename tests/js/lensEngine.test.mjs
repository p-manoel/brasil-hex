// node --test "tests/js/*.test.mjs"   (no packages needed)
// lensEngine.js: every calc kind on a tiny world, null handling, and agreement with the Python twin on
// tests/fixtures/lens_cases.json when that file exists.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { computeLens, attachValues, autoDomain, HEX_KM2, SHARE } from "../../web/js/lensEngine.js";

// 5 cells: 0 and 1 are land, 2 is land without people data, 3 water, 4 foreign. Municipality 0 lies in both hexes.
const data = {
  world: { owner: [0, 0, 0, -1, -2], county: [0, 1, 2, -1, -1], biome: [1, 2, 3, 0, 0], cover: [1, 11, 0, 0, 0], pct: { forest: [60, 10, 0, 0, 0], open: [5, 30, 0, 0, 0] } },
  weights: { cells: [0, 1, 2], start: [0, 2, 4, 5], muni: [0, 1, 0, 1, 2], area: [SHARE, 0, 0, SHARE, SHARE], people: [SHARE, 13107, 0, 52428, SHARE] },
  munis: { cols: { population: [100, 1000, null], a: [10, 100, 5], b: [20, null, 5], zero: [0, 0, 0], base: [80, 1000, 10], tier: [3, null, 7], x: [1, 1, null], y: [2, null, null] } },
};
const run = (calc) => computeLens({ calc }, data);
const near = (got, want) => {
  assert.equal(got.length, want.length);
  want.forEach((w, i) => (w == null ? assert.equal(got[i], null, `cell ${i}`) : assert.ok(Math.abs(got[i] - w) < 1e-9, `cell ${i}: ${got[i]} ≠ ${w}`)));
};

test("ratio, with a scale and with lists", () => {
  near(run({ kind: "ratio", num: "a", den: "population", k: 1000 }), [100, 100, null, null, null]);
  near(run({ kind: "ratio", num: ["a", "a"], den: ["a"] }), [2, 2, 2, null, null]);
});
test("a null leaves the municipality out of both sides; no weight or a zero denominator is null", () => {
  near(run({ kind: "ratio", num: "b", den: "population" }), [0.2, null, null, null, null]);
  near(run({ kind: "ratio", num: ["a", "b"], den: "population" }), [0.3, null, null, null, null]);
  near(run({ kind: "ratio", num: "a", den: "zero" }), [null, null, null, null, null]);
});
test("mean weighted by people", () => near(run({ kind: "mean", col: "a", by: "population" }), [(100 * 10 + 200 * 100) / 300, 100, null, null, null]));
test("density", () => near(run({ kind: "density", col: "population" }), [300 / HEX_KM2, 800 / HEX_KM2, null, null, null]));
test("w: area splits by land instead of people", () => {
  near(run({ kind: "density", col: "a", w: "area" }), [10 / HEX_KM2, 100 / HEX_KM2, 5 / HEX_KM2, null, null]);
  near(run({ kind: "ratio", num: "a", den: "base", w: "area" }), [10 / 80, 100 / 1000, 0.5, null, null]);
  assert.throws(() => run({ kind: "density", col: "a", w: "roads" }));
});
test("a lens waits for the municipal columns, then computes", () => {
  const late = { ...data, munis: { cols: {}, loaded: false } };
  const l = attachValues({ calc: { kind: "density", col: "a" } }, late), land = attachValues({ calc: { kind: "cell", path: "biome" } }, late);
  assert.equal(l.pending, true);
  assert.equal(l.values.length, 0);
  assert.equal(land.pending, false);
  Object.assign(late.munis, data.munis, { loaded: true });
  assert.equal(l.pending, false);
  near(l.values, [(10 + 20) / HEX_KM2, 80 / HEX_KM2, 5 / HEX_KM2, null, null]);
});
test("change", () => near(run({ kind: "change", col: "population", base: "base" }), [300 / 280 - 1, 0, null, null, null]));
test("largest: a null skips only that value", () => near(run({ kind: "largest", cols: ["x", "y"] }), [1, 0, null, null, null]));
test("dominant municipality", () => near(run({ kind: "muni", col: "tier" }), [3, null, 7, null, null]));
test("dominant municipality, only where people live; strengths follow the same rule", () => {
  const people = Array.from(data.weights.people), last = data.weights.start.length - 2;
  for (let k = data.weights.start[last]; k < data.weights.start[last + 1]; k++) people[k] = 0;
  const d = { ...data, weights: { ...data.weights, people } };
  const lens = attachValues({ calc: { kind: "muni", col: "tier", peopled: true }, strength: "a" }, d);
  near(lens.values, [3, null, null, null, null]);
  near(lens.strengths, [10, 100, null, null, null]);
  assert.equal(attachValues({ calc: { kind: "muni", col: "tier" } }, d).strengths, null);
});
test("world columns", () => {
  near(run({ kind: "cell", path: ["pct.forest", "pct.open"], k: 0.01 }), [0.65, 0.4, null, null, null]); // cover 0: unknown, not 0%
  near(run({ kind: "cell", path: "biome" }), [1, 2, 3, null, null]);
});
test("missing columns and unknown kinds are errors, not blanks", () => {
  assert.throws(() => run({ kind: "density", col: "nope" }), /nope/);
  assert.throws(() => run({ kind: "cell", path: "pct.nope" }), /nope/);
  assert.throws(() => run({ kind: "magic" }), /magic/);
});
test("attachValues computes once and keeps ready-made values", () => {
  const lens = attachValues({ calc: { kind: "cell", path: "biome" } }, data);
  assert.equal(lens.values, lens.values);
  const own = [1];
  assert.equal(attachValues({ values: own, calc: {} }, data).values, own);
});
test("autoDomain", () => {
  assert.deepEqual(autoDomain([null, 1, 1, 1]), [1, 2]);
  assert.deepEqual(autoDomain([0, 5, 50], "log"), [5, 50]);
});

const fixture = new URL("../fixtures/lens_cases.json", import.meta.url);
test("agrees with the Python builder", { skip: fs.existsSync(fixture) ? false : "tests/fixtures/lens_cases.json not built yet" }, () => {
  const f = JSON.parse(fs.readFileSync(fixture, "utf8"));
  const cases = f.cases || f;
  assert.ok(cases.length > 0);
  for (const c of cases) {
    const d = c.world ? c : f;
    const got = computeLens(c, d), want = c.values || c.expected;
    want.forEach((w, i) => {
      const g = got[i];
      if (w == null || g == null) assert.equal(g ?? null, w ?? null, `${c.id || c.calc.kind} cell ${i}`);
      else assert.ok(Math.abs(g - w) <= 1e-6 * Math.max(1, Math.abs(w)), `${c.id || c.calc.kind} cell ${i}: ${g} ≠ ${w}`);
    });
  }
});
