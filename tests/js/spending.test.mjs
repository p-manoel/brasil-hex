// What governments spend by area: every place fills its section, and what the accounts leave out is said on screen.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { skip, start, broken } from "./browser.mjs";

const read = (n) => JSON.parse(fs.readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));
const S = await import("../../web/js/ui/spending.js");
const file = read("spending"), world = read("world"), munis = read("munis"), cities = read("cities"), n = read("nation").nation, states = read("states");
const clean = (html, who) => { assert.ok(!/undefined|null|NaN|Infinity|\[object/.test(html), `${who}: ${html}`); return html; };
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const shared = { br: file.places["1"], states: S.allStates(file), brPeople: n.population, year: file.year, core: "", group: false };
const at = (geoid) => world.counties.findIndex((c) => c.geoid === geoid);
const muni = (i, extra = {}) => ({ ...shared, p: S.spendingRow(file, i), people: munis.cols.population[i], ...extra });
const state = (uf) => ({ ...shared, key: uf, p: file.places[uf], s: file.states[uf], people: states[world.states.findIndex((s) => s.abbr === uf)].population, group: true });

test("every state, city and municipality fills its section without holes", () => {
  for (const uf of Object.keys(file.states)) {
    clean(S.governmentSpendingHtml(state(uf)), uf);
    if (uf !== "DF") clean(S.townSpendingHtml(state(uf)), uf);
  }
  for (const c of cities) clean(S.townSpendingHtml({ ...shared, p: file.places[c.id], people: c.population, core: c.counties.length > 1 ? c.name : "", none: c.id === "5300108" ? "df" : "" }), c.name);
  for (let i = 0; i < world.counties.length; i++) clean(S.townSpendingHtml(muni(i)), world.counties[i].name);
  clean(S.townSpendingHtml({ ...shared, p: file.extra["5101837"], people: null }), "5101837");
  clean(S.spendingPage(file), "Almanac");
});

test("the council's total, São Paulo's own audit court, and accounts without the council", () => {
  assert.match(text(S.townSpendingHtml(muni(at("2211001")))), /Câmara: R\$ 134 mi no ano\./);
  assert.match(text(S.townSpendingHtml(muni(at("3550308"), { court: file.audit_court["3550308"] }))), /Câmara: R\$ 1,3 bi no ano\. Inclui R\$ 407 mi do tribunal de contas do município\./);
  const none = file.munis["01"].findIndex((x, i) => x == null && file.munis.all[i] != null);
  assert.match(text(S.townSpendingHtml(muni(none))), /Câmara Municipal sem dados .*As contas entregues ao Tesouro não trazem o gasto completo da câmara/);
  assert.match(S.townSpendingHtml(muni(at("5300108"), { none: "df" })), /Brasília não tem prefeitura/);
});

test("in the browser: the state panel loads the file, and offers to try again when it fails", { skip }, async (t) => {
  const open = await start(t), b = broken("spending"), page = await open("#state=SP", { route: b.route });
  await page.click('[data-spending="government"] [data-again]');
  b.fix();
  await page.click('[data-spending="government"] [data-again]');
  await page.waitForSelector('[data-spending="government"] .stat-row');
  assert.match(await page.textContent('[data-spending="government"]'), /Assembleia e tribunais de contas/);
  assert.match(await page.textContent('[data-spending="towns"]'), /Educação/);
});

test("in the browser, on a phone: municipality, City View and the Almanac's file, in both languages", { skip }, async (t) => {
  const open = await start(t);
  for (const [hash, box, want] of [["#muni=3166600", "#city-panel", /Câmara: R\$\s1,3\smi/], ["?lang=en#city=2211001&view=city", ".cv-dock", /Municipal council/]]) {
    const page = await open(hash, { viewport: { width: 375, height: 740 } });
    await page.waitForSelector(`${box} [data-spending="town"] .stat-row`);
    assert.match(await page.textContent(`${box} [data-spending="town"]`), want);
    assert.equal(await page.locator(box).evaluate((x) => x.scrollWidth <= x.clientWidth + 1), true, `${hash}: nothing runs out of the panel`);
    await page.close();
  }
});
