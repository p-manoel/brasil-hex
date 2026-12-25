// What governments spend on their own people: every place fills its sections, base pay and extras stay apart, and limits are said on screen.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { skip, start, broken } from "./browser.mjs";

const read = (n) => JSON.parse(fs.readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));
const P = await import("../../web/js/ui/payroll.js");
const file = read("payroll"), world = read("world"), munis = read("munis"), cities = read("cities"), n = read("nation").nation, states = read("states");
const people = new Map(world.states.map((s, i) => [s.abbr, states[i].population]));
const clean = (html, who) => { assert.ok(!/undefined|null|NaN|Infinity|\[object/.test(html), `${who}: ${html}`); return html; };
const shared = { br: file.places["1"], nation: file.nation, brPeople: n.population, years: file.years, monthly: file.monthly, core: "", group: null };
const state = (key) => ({ ...shared, p: file.places[key], s: file.states[key], key, people: people.get(key), group: "state" });
const muni = (i, extra = {}) => ({ ...shared, p: P.payrollRow(file, i), people: munis.cols.population[i], ...extra });
const at = (geoid) => world.counties.findIndex((c) => c.geoid === geoid);
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("every state, city and municipality fills its sections without holes", () => {
  for (const uf of Object.keys(file.states)) {
    for (const f of [P.governmentHtml, P.judgesHtml, P.mandatesHtml, P.federalHtml]) clean(f(state(uf)), uf);
    if (uf !== "DF") clean(P.townHtml(state(uf)), uf);
  }
  for (const c of cities) for (const f of [P.townHtml, P.councillorHtml]) clean(f({ ...shared, p: file.places[c.id], people: c.population, core: c.counties.length > 1 ? c.name : "" }), c.name);
  for (let i = 0; i < world.counties.length; i++) for (const f of [P.townHtml, P.councillorHtml]) clean(f(muni(i)), world.counties[i].name);
  for (const f of [P.townHtml, P.councillorHtml]) clean(f({ ...shared, p: file.extra["5101837"], people: null }), "5101837");
  clean(P.payrollPage(file, (uf) => uf), "Almanac");
});

test("base pay and extras are apart, and wrong months are named", () => {
  const sp = text(P.judgesHtml(state("SP")));
  assert.match(sp, /Salário-base por mês R\$ 39\.120/);
  assert.match(sp, /Além do salário, por mês R\$ 109\.491/);
  assert.match(sp, /não é tudo penduricalho/);
  assert.match(text(P.judgesHtml(state("PI"))), /Ficou de fora 1 mês de 2025 com erro na fonte/);
  const rr = text(P.judgesHtml(state("RR")));
  assert.match(rr, /Salário dos juízes · 2026/);
  assert.match(rr, /Ficaram de fora 10 meses de 2025/);
  assert.match(rr, /não tem meses utilizáveis deste Ministério Público/);
});

test("limits are said on screen", () => {
  assert.match(P.townHtml(muni(at("5300108"), { none: "df" })), /Brasília não tem prefeitura/);
  assert.match(P.governmentHtml(state("DF")), /a União paga/);
  assert.match(P.governmentHtml(state("SP")), /Não achamos uma fonte nacional/);
  const town = text(P.townHtml(muni(at("2211001"))));
  assert.match(town, /Não é uma publicação oficial/);
  assert.match(town, /não separa o salário das vantagens fixas/);
  assert.match(town, /Auxílio-alimentação R\$ 60,1 mi/);
  assert.match(town, /R\$ 26\.081/);
  assert.match(text(P.councillorHtml(muni(at("2211001")))), /Salário de vereador sem dados/);
  const none = file.munis.accounts.payroll.findIndex((x, i) => x == null && !["5300108", "2605459"].includes(world.counties[i].geoid));
  assert.match(text(P.townHtml(muni(none))), /Folha por habitante no ano sem dados/);
});

test("the council's payroll is there, and a missing report is not a zero", () => {
  const c = file.munis.council, shown = (i) => text(P.councillorHtml(muni(i))), town = (test_) => world.counties.findIndex((w, i) => !["5300108", "2605459"].includes(w.geoid) && test_(i));
  assert.match(shown(at("2211001")), /Folha no ano R\$ [\d,]+\smi R\$ \d+ por habitante · Brasil R\$ \d+/);
  assert.match(shown(town((i) => !c.filed[i])), /sem dados O Tesouro não tem o relatório de pessoal de 2025 desta câmara/);
  const refused = town((i) => c.filed[i] && c.active[i] == null);
  assert.match(shown(refused), /não é utilizável/);
  assert.match(text(P.townHtml(state("SP"))), /Câmaras municipais Folha no ano R\$/);
});

test("in the browser: the panel loads the file, and offers to try again when it fails", { skip }, async (t) => {
  const open = await start(t), b = broken("payroll");
  const page = await open("#state=SP", { route: b.route });
  await page.click('[data-payroll="judges"] [data-again]');
  b.fix();
  await page.click('[data-payroll="judges"] [data-again]');
  await page.waitForSelector('[data-payroll="judges"] .stat-row');
  assert.match(await page.textContent('[data-payroll="judges"]'), /109\.491/);
  assert.match(await page.textContent('[data-payroll="government"]'), /Folha por Poder/);
});

test("in the browser, on a phone: municipality, City View and state, in both languages", { skip }, async (t) => {
  const open = await start(t), fits = (page, sel) => page.locator(sel).evaluate((x) => x.scrollWidth <= x.clientWidth + 1);
  for (const [hash, slot, box, want] of [["#muni=3550308", "councillor", "#city-panel", /Salário de vereador/], ["?lang=en#state=MG", "mandates", "#city-panel", /federal deputies/],
    ["#city=2211001&view=city", "town", ".cv-dock", /Auxílio-alimentação/]]) {
    const page = await open(hash, { viewport: { width: 375, height: 740 } });
    await page.waitForSelector(`${box} [data-payroll="${slot}"] .stat-row`);
    assert.match(await page.textContent(`${box} [data-payroll="${slot}"]`), want);
    assert.equal(await fits(page, box), true, `${hash}: nothing runs out of the panel`);
    await page.close();
  }
});
