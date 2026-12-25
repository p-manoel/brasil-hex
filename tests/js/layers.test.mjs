// The map-layers extension without a browser: placement, protected shading, tooltips with missing values, switches.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.Path2D ??= class { moveTo() {} lineTo() {} closePath() {} quadraticCurveTo() {} };

const { makeGrid } = await import("../../web/js/hex.js");
const { createModel, visibleSites, hitSites } = await import("../../web/js/ext/layers/model.js");
const { bucketOf } = await import("../../web/js/ext/layers/protected.js");
const { tips } = await import("../../web/js/ext/layers/tips.js");
const { install, TOGGLES } = await import("../../web/js/ext/layers/index.js");

const grid = makeGrid({ cols: 10, rows: 10, radius: 14.4 });
const world = () => ({
  grid, water: new Array(grid.size).fill(0), cityByCell: new Map(), resources: null,
  raw: { owner: new Array(grid.size).fill(0), county: new Array(grid.size).fill(0), counties: [{ name: "Altamira" }], states: [{ name: "Pará" }] },
});
const site = (cell, more) => ({ cell, x: grid.cx(cell), y: grid.cy(cell), ...more });
const infra = {
  roads: [[11, 12, 0]], state_roads: [[12, 13, 0], [13, 14, 1]], ports: [site(22, { id: "p", name: "Porto A", tons: null })],
  airports: [site(33, { id: "SBXX", name: "Aeroporto B", enplanements: null }), site(34, { name: "bad", cell: -1 })],
};
const wonders = { wonders: [site(44, { id: "a", name: "Cataratas", name_en: "Falls", kind: "natural", motif: "waterfall" })] };
const pct = () => { const a = new Array(grid.size).fill(0); a[55] = 80; a[56] = 3; return a; };
const prot = {
  kinds: [{ id: "indigenous", name: "Terra indígena", name_en: "Indigenous land", color: "#a54" }],
  pct: { indigenous: pct() }, items: [{ name: "Área X", kind: "indigenous", cell: 55, km2: null }],
};
const clean = (html) => {
  assert.ok(!/undefined|null|NaN/.test(html), html);
  assert.ok(!/>0<\/b>|\b0 km²/.test(html), html);
  return html;
};

test("sites come from the data, motif included; bad cells are dropped", () => {
  const m = createModel(world());
  m.setData("infrastructure", infra);
  m.setData("wonders", wonders);
  assert.equal(m.airports.length, 1);
  assert.equal(m.airports[0].tier, 3); // unknown passengers: a small field, not the cargo art
  assert.equal(m.wonders[0].motif, "waterfall");
  assert.deepEqual(visibleSites(m, "w", m.wonders, 3).map((i) => i.data.id), ["a"]);
  const it = m.wonders[0];
  assert.equal(hitSites([it], it.x, it.y, 40, grid), it);
});

test("switched-off sites give up their slot", () => {
  const m = createModel(world());
  m.setData("infrastructure", { ports: [site(44, { id: "p", name: "Porto" })] });
  m.setData("wonders", wonders);
  assert.ok(m.wonders[0].k < 1);
  m.setActive({ ports: false, airports: false, wonders: true });
  assert.equal(m.wonders[0].k, 1);
});

test("missing files leave everything empty", () => {
  const m = createModel(world());
  for (const n of ["infrastructure", "wonders", "protected"]) m.setData(n, null);
  assert.ok(TOGGLES.every((t) => !t.has(m)));
});

test("protected shading buckets and tooltip", () => {
  assert.deepEqual([0, 4, 5, 25, 50, 100].map(bucketOf), [-1, -1, 0, 1, 2, 3]);
  const m = createModel(world());
  m.setData("protected", prot);
  const html = clean(tips.protected(55, m.protected.kinds, m));
  assert.match(html, /Altamira, Pará/);
  assert.match(html, /80%/);
  assert.match(html, /Área X/);
});

test("tooltips drop unknown values", () => {
  const m = createModel(world());
  m.setData("wonders", wonders);
  clean(tips.port({ name: "Porto A", tons: null, rank: null, customs_unit: null, detail: "Sem tonelagem atribuída." }));
  clean(tips.airport({ name: "B", enplanements: null }));
  clean(tips.wonder({ name: "C", kind: "landmark", metrics: { visits: null, year: null } }, m));
  assert.match(tips.port({ name: "A", tons: 1500000, year: 2025 }), /1,5\smi/);
});

test("switches only for layers that have data; roads and wonders on by default", async () => {
  const added = [];
  const layers = [];
  const files = { infrastructure: infra, wonders, protected: null };
  const app = {
    w: world(), cam: { scale: 1 }, requestDraw() {},
    registerStaticLayer: (l) => layers.push(l),
    ui: { addMapToggle: (t) => added.push(t) },
    loadData: async (n) => files[n],
  };
  await install(app);
  assert.deepEqual(added.map((t) => t.id), ["roads", "state_roads", "ports", "airports", "wonders"]);
  assert.deepEqual(added.filter((t) => t.get()).map((t) => t.id), ["roads", "state_roads", "wonders"]);
  assert.deepEqual(layers.filter((l) => l.visible()).map((l) => l.id), ["state_roads", "roads", "wonders", "plates"]);
});
