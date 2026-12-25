// The event layers and the panel section they feed, on the built files: what is drawn, hit tests, tooltips and wording.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { skip, start, broken } from "./browser.mjs";

globalThis.Path2D ??= class { moveTo() {} lineTo() {} closePath() {} quadraticCurveTo() {} };

const FILES = ["flights", "reservoirs", "disasters", "works", "prisons", "audit"];
const read = (n) => JSON.parse(fs.readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));
const { makeGrid } = await import("../../web/js/hex.js");
const { createModel, makeLayers, install, TOGGLES } = await import("../../web/js/ext/events/index.js");
const { routesOf, perDay } = await import("../../web/js/ext/events/flights.js");
const { disastersHtml, worksHtml, reservoirsHtml, flightsHtml, prisonsHtml } = await import("../../web/js/ui/records.js");

const raw = read("world"), g = raw.grid;
const grid = makeGrid({ cols: g.cols, rows: g.rows, radius: g.radius ?? g.R, ...g });
const w = { grid, raw };
const model = createModel(w);
for (const n of FILES) model.setData(n, read(n));
const on = Object.fromEntries(TOGGLES.map((t) => [t.id, true]));
const app = { state: { selectedCity: null } };
const layer = Object.fromEntries(makeLayers(model, on, app).map((l) => [l.id, l]));
const at = (geoid) => raw.counties.findIndex((c) => c.geoid === geoid);
const clean = (html) => { assert.ok(html && !/undefined|null|NaN|\[object/.test(html), html); return html; };

test("every mark has a tooltip without holes", () => {
  for (const r of model.flights.routes) clean(layer.flights.tooltip(r));
  for (const r of model.reservoirs.reservoirs) clean(layer.reservoirs.tooltip(r));
  for (const m of model.disasters.marks) clean(layer.disasters.tooltip(m));
  for (const h of model.works.hexes) clean(layer.works.tooltip(h));
  for (const p of model.prisons.munis) clean(layer.prisons.tooltip(p));
});

test("a mark drawn is the mark under the pointer", () => {
  for (const Rpx of [3, 8, 20]) {
    for (const r of model.reservoirs.list(Rpx).slice(0, 40)) assert.ok(layer.reservoirs.hit(r.x, r.y, Rpx));
    for (const m of model.disasters.list(Rpx).slice(0, 40)) assert.ok(layer.disasters.hit(m.x, m.y, Rpx));
  }
  const r = model.flights.routes[0], [x, y] = r.pts[11];
  assert.equal(layer.flights.hit(x, y, 30).passengers > 0, true);
  assert.equal(layer.flights.hit(-9999, -9999, 30), null);
  const h = model.works.hexes[0];
  assert.equal(layer.works.hit(h.x, h.y, 20), h);
});

test("the busiest routes show first, and a selected city shows all of its own", () => {
  const far = model.flights.routes.filter((r) => 3 >= r.minRpx).length;
  assert.ok(far > 20 && far < 120, `${far} routes on the far view`);
  const small = model.flights.routes.at(-1), [x, y] = small.pts[11];
  assert.notEqual(layer.flights.hit(x, y, 3), small);
  app.state.selectedCity = { id: small.A.id };
  assert.equal(layer.flights.hit(x, y, 3), small);
  app.state.selectedCity = null;
});

test("limits are said on screen", () => {
  assert.match(layer.flights.tooltip(model.flights.routes[0]), /conexão conta em cada trecho/);
  assert.match(perDay(0), /escala/);
  const itaipu = model.reservoirs.reservoirs.find((r) => !r.storage);
  assert.match(layer.reservoirs.tooltip(itaipu), /fio d'água/);
  assert.doesNotMatch(layer.reservoirs.tooltip(itaipu), /%/);
  for (const t of TOGGLES) { const l = t.legend(model); clean(l.swatches + l.unit + l.note); }
  assert.match(TOGGLES.find((t) => t.id === "works").legend(model).note, /parcial/);
});

test("panel figures: a municipality, a state, and a place without a record", () => {
  const d = model.disasters, k = model.works;
  const friburgo = clean(disastersHtml(d, [at("3303401")], ["3303401"]));
  assert.match(friburgo, /<b>420<\/b> mortes/);
  const none = d.munis.records.findIndex((n) => n === 0);
  assert.match(disastersHtml(d, [none], [raw.counties[none].geoid]), /Nenhum registro no Atlas/);
  assert.match(disastersHtml(d, [at("3109006")], ["3109006"]), /Brumadinho, em janeiro de 2019, não está no Atlas/);
  const ma = raw.counties.flatMap((c, i) => (c.geoid.startsWith("21") ? [i] : []));
  assert.match(clean(worksHtml(k, ma, k.states.MA)), new RegExp(`<b>${k.states.MA.stalled}</b>`));
  assert.match(worksHtml(k, ma, k.states.MA), /há outras obras paradas fora dele/);
  assert.match(clean(reservoirsHtml(model.reservoirs, [], "MG")), /Furnas/);
  assert.equal(reservoirsHtml(model.reservoirs, ["2111300"]), "");
  const sp = model.flights.nodes.find((n) => n.name === "São Paulo");
  assert.equal(routesOf(read("flights"), sp.id)[0].name, "Rio de Janeiro");
  assert.match(clean(flightsHtml(read("flights"), sp.id)), /Rio de Janeiro \(RJ\)/);
  assert.equal(flightsHtml(read("flights"), "nowhere"), "");
});

test("prisons: one mark per municipality, the whole list in its panel", () => {
  const d = model.prisons, rio = d.byMuni.get(at("3304557"));
  assert.equal(rio.units.length, 32);
  assert.match(layer.prisons.tooltip(rio), /32 presídios.*e mais 26, com/s);
  for (const p of d.munis) assert.ok(layer.prisons.hit(p.x, p.y, 20));
  assert.equal(layer.prisons.hit(rio.x, rio.y, 40), rio);
  assert.equal(layer.prisons.hit(-9999, -9999, 20), null);
  const html = clean(prisonsHtml(d, [at("3304557")]));
  assert.equal(html.match(/<li>/g).length, 32);
  assert.match(html, /vêm de todo o estado/);
  assert.equal(prisonsHtml(d, [d.byMuni.has(0) ? 1 : 0].filter((i) => !d.byMuni.has(i))), "");
  assert.match(TOGGLES.find((t) => t.id === "prisons").legend(model).unit, /2 unidades de GO vêm sem município/);
});

test("the switches start off and load nothing until used", async () => {
  const added = [], layers = [], asked = [];
  install({
    w, requestDraw() {}, registerStaticLayer: (l) => layers.push(l), on() {},
    ui: { addMapToggle: (t) => added.push(t) }, loadData: async (n) => { asked.push(n); return read(n); },
  });
  assert.deepEqual(added.map((t) => t.id), ["flights", "reservoirs", "disasters", "drought", "works", "prisons", "audit"]);
  assert.ok(added.every((t) => !t.get()) && layers.every((l) => !l.visible()) && !asked.length);
  added[1].set(true);
  await new Promise((ok) => setTimeout(ok, 20));
  assert.deepEqual(asked, ["reservoirs"]);
  assert.deepEqual(layers.filter((l) => l.visible()).map((l) => l.id), ["reservoirs"]);
});

test("in the browser: a link opens a layer with its legend; a failed file switches it off again", { skip }, async (t) => {
  const open = await start(t);
  const page = await open("#layers=works");
  await page.waitForSelector("#layer-legend .ll-s");
  assert.match(await page.textContent("#layer-legend"), /Paralisada \(838\)/);
  await page.click("#layer-legend [data-note]");
  assert.match(await page.textContent("#layer-legend"), /11\.469/);
  const b = broken("flights");
  const bad = await open("#layers=flights", { route: b.route });
  await bad.waitForSelector(".toast:not([hidden])");
  assert.equal(await bad.evaluate(() => document.getElementById("layer-legend").hidden), true);
});
