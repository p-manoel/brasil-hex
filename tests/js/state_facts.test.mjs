// The sections on federal money, exports, poverty, mining, defence and the projected climate, and their Almanac pages.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { skip, start, broken } from "./browser.mjs";

const read = (n) => JSON.parse(fs.readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));
const ui = (f) => import(`../../web/js/ui/${f}.js`);
const { socialSection } = await ui("social");
const everyday = await ui("everyday");
const [{ fiscalSection, povertySection }, { exportsSection, exportsHtml }, { miningSection }, { defenceSection }, { futureSection }, pages] =
  await Promise.all(["fiscal", "exports", "mining", "defence", "infoPanel", "almanacPages"].map(ui));
const n = read("nation").nation, states = read("states"), cities = read("cities"), file = read("exports");
const clean = (html) => { assert.ok(html && !/undefined|null|NaN|Infinity|\[object/.test(html), html); return html; };
const st = (abbr) => states.find((s) => s.abbr === abbr);

test("Brazil, every state and every city fill the sections without holes", () => {
  for (const [o, kind] of [[n, "nation"], ...states.map((s) => [s, "state"]), ...cities.map((c) => [c, "city"])]) {
    clean(fiscalSection(o.fiscal, o.population, n, kind).html);
    clean(povertySection(o.poverty, n).html);
    clean(exportsSection(o.exports.exports, o.exports.year, o.population, n, kind === "nation").html);
    clean(miningSection(o.mining, o.population, o.area_km2, n).html);
    clean(futureSection(o.climate_future, n).html);
    clean(socialSection(o.social, o.population, o.formal_total, n).html);
    for (const f of ["outageSection", "crashSection", "womenSection", "dropoutSection", "creditSection", "foreignSection"]) clean(everyday[f](o, n, kind).html);
    const d = defenceSection(o.defence);
    if (d) clean(d.html); else assert.ok(!o.defence.border && !o.defence.units);
  }
  for (const p of [...Object.values(file.places), ...Object.values(file.munis)]) if (p.total) clean(exportsHtml(p, file));
});

test("what came back per real is said for states and Brazil only, with what it leaves out", () => {
  assert.match(fiscalSection(st("SP").fiscal, st("SP").population, n, "state").html, /R\$\u00a00,34<\/b> voltou/);
  assert.match(fiscalSection(st("MA").fiscal, st("MA").population, n, "state").html, /R\$\u00a04,60<\/b> voltaram/);
  const city = fiscalSection(cities[0].fiscal, cities[0].population, n, "city").html;
  assert.doesNotMatch(city, /Para cada R\$ 1|governo do estado/);
  assert.match(city, /Não é todo o gasto federal/);
  assert.equal(fiscalSection({ received: null, paid: 1 }, 10, n, "muni"), null);
});

test("nothing exported is a real zero, unknown shows no section", () => {
  assert.match(exportsSection(0, 2025, 100, n).html, /Nenhuma empresa daqui exportou em 2025/);
  assert.equal(exportsSection(null, 2025, 100, n), null);
});

test("Gini only where IBGE publishes it", () => {
  assert.match(povertySection(st("SP").poverty, n).html, /Gini/);
  assert.doesNotMatch(povertySection(cities[0].poverty, n).html, /Gini/);
  assert.equal(povertySection({ poor: null, income_base: null }, n), null);
});

test("the list of military units is called partial wherever it is used", () => {
  assert.match(defenceSection({ category: 1, units: 2 }).html, /lista parcial/);
  assert.match(defenceSection({ category: 4, units: 0 }).html, /sim, cidade gêmea/);
  assert.equal(defenceSection({ category: 0, units: 0 }), null);
});

test("the projection says when the models disagree about rain", () => {
  const c = { temp: 1, warm: 1, rain: 1, dry: null };
  assert.match(futureSection({ ...c, agree: 0.5 }, n).html, /é incerto/);
  assert.doesNotMatch(futureSection({ ...c, agree: 0.9 }, n).html, /é incerto/);
  assert.equal(futureSection({ temp: null }, n), null);
});

test("social programmes: a real zero is said, and reliance says what it does not mean", () => {
  const s = { ...n.social, bolsa_familias: 50, bolsa_people: 120, mcmv: 0, mcmv_subsidised: 0, mcmv_pending: 0 };
  const html = socialSection(s, 1000, 100, n).html;
  assert.match(html, /Nenhuma moradia contratada desde 2009/);
  assert.match(html, /<b>50,0<\/b>/);
  assert.match(html, /também trabalham/);
  assert.match(socialSection(s, 1000, null, n).html, /sem dados/);
  assert.equal(socialSection({ bolsa_people: null }, 1000, 100, n), null);
});

test("everyday figures: unknown shows no section, zero is said, few femicides get no comparison", () => {
  const { muniBlocks, outageSection, crashSection, womenSection, creditSection, foreignSection, dropoutSection } = everyday;
  const none = muniBlocks(() => null);
  for (const f of [outageSection, crashSection, womenSection, creditSection, foreignSection, dropoutSection]) assert.equal(f(none, n), null);
  const o = muniBlocks((k) => ({ population: 9000, area_km2: 300, crashes: 0, rural_credit: 0, pronaf: 0, women: 4500, women_violence: 9, femicides: 1 })[k] ?? null);
  assert.match(crashSection(o, n).html, /Nenhum acidente registrado/);
  assert.match(creditSection(o, n).html, /Nenhum contrato/);
  assert.match(womenSection(o, n).html, /<b>20,0<\/b>/);
  assert.match(womenSection(o, n).html, /poucos casos/);
  assert.match(womenSection(o, n).html, /não quer dizer lugar seguro/);
});

test("the Almanac pages have no holes", () => {
  for (const f of Object.values(pages)) clean(f({ title: "x", h2: (_, __, t) => `<h2>${t}</h2>`, nation: n, states }));
});

test("in the browser: a state's exports load, and offer to try again when they fail", { skip }, async (t) => {
  const open = await start(t), b = broken("exports");
  const page = await open("#state=PA", { route: b.route });
  await page.waitForSelector("[data-exports] [data-again]");
  b.fix();
  await page.click("[data-exports] [data-again]");
  await page.waitForSelector("[data-exports] .yr-bar");
  assert.match(await page.textContent("[data-exports]"), /Minérios de ferro/);
});
