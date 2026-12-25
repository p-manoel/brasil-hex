// The state panel's sections on what the state government runs, and the panel of the municipality newer than the census.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { skip, start, broken } from "./browser.mjs";

const read = (n) => JSON.parse(fs.readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));
const G = await import("../../web/js/ui/stateGov.js");
const file = read("state_gov"), states = read("states"), brPeople = read("nation").nation.population;
const abbrOf = (s) => s.abbr ?? read("world").states.find((x) => x.fips === String(s.fips ?? s.id))?.abbr;
const people = new Map(states.map((s) => [abbrOf(s), s.population]));
const at = (abbr) => ({ p: file.places[abbr], br: file.places["1"], people: people.get(abbr), brPeople, years: file.years, list: file.tools, abbr });
const clean = (html) => { assert.ok(html && !/undefined|null|NaN|Infinity|\[object/.test(html), html); return html; };

test("every state fills every section without holes", () => {
  const all = Object.keys(file.places).filter((k) => k !== "1");
  assert.equal(all.length, 27);
  for (const uf of all) {
    assert.ok(people.get(uf) > 0, uf);
    for (const f of [G.staffHtml, G.toolsHtml, G.policeHtml, G.prisonsHtml, G.courtHtml]) clean(f(at(uf)));
  }
});

test("limits are said on screen", () => {
  assert.match(G.staffHtml(at("SP")), /Assembleia Legislativa e tribunais ficam fora/);
  assert.match(G.staffHtml(at("RR")), /não respondeu/);
  const ro = G.toolsHtml(at("RO"));
  assert.match(ro, /Não respondeu/);
  assert.ok(file.tools.every((t) => ro.includes(`${t.label} · ${t.year}`)));
  const zero = Object.keys(file.places).find((k) => k !== "1" && file.places[k].police.cameras === 0);
  assert.match(G.policeHtml(at(zero)), /Zero é o número que o estado informou ao ministério/);
  assert.match(G.prisonsHtml(at("GO")), /2 unidades vêm sem município/);
  assert.match(G.prisonsHtml(at("RO")), /penitenciária federal/);
  assert.doesNotMatch(G.prisonsHtml(at("SP")), /penitenciária federal|sem município/);
  for (const f of [G.policeHtml, G.courtHtml]) { assert.match(f(at("DF")), /mantém e paga é a União/); assert.doesNotMatch(f(at("SP")), /União/); }
});

test("in the browser: the state panel loads it, and offers to try again when it fails", { skip }, async (t) => {
  const open = await start(t), b = broken("state_gov");
  const page = await open("#state=PE", { route: b.route });
  await page.click('[data-state-gov="prisons"] [data-again]');
  b.fix();
  await page.click('[data-state-gov="prisons"] [data-again]');
  await page.waitForSelector('[data-state-gov="prisons"] .stat-row');
  assert.match(await page.textContent('[data-state-gov="prisons"]'), /221/);
});

test("in the browser: the municipality newer than the census shows its own figures, never its parent's", { skip }, async (t) => {
  const page = await (await start(t))("#muni=5101837");
  await page.waitForSelector(".cp-section");
  const text = await page.evaluate(() => document.body.innerText);
  assert.match(text, /IBGE 5101837/);
  assert.match(text, /R\$\s12,8\smi do FPM/);
  assert.doesNotMatch(text, /IBGE 5106240/);
});
