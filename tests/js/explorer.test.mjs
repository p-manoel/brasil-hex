// Explorer: groups of municipalities, unknown values, filters, sorting and the CSV file.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createData, tierClass } from "../../web/js/ext/advisors/core/data.js";
import { filterRows, sortRows, toCsv, parseInput, fmtCell, wantsLog } from "../../web/js/ext/advisors/core/explore.js";
import { calcColumns } from "../../web/js/ext/advisors/core/model.js";
import { fmtValue, fmtAxis } from "../../web/js/ext/advisors/core/fmt.js";
import { tinyCountry } from "./explorer_fixture.mjs";

const data = createData(tinyCountry());
const { munis, regions, states, cities } = data.levels;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const at = (level, metric, key) => { const c = level.column(metric), k = level.byKey.get(key).k; return { v: c.v[k], mark: c.mark[k] }; };
const names = (rows) => rows.map((r) => r.name);

test("a region adds up numerators and denominators; it never averages rates", () => {
  // Alfa Norte = São José (270 of 300 homes) + Água Boa (5 of 50): 275 / 350, not the mean of 90% and 10%.
  near(at(regions, "sewage_pct", "110001").v, 275 / 350);
  near(at(regions, "degree_pct", "110001").v, 185 / 660);
  near(at(regions, "gdp_pc", "110001").v, 14000 / 1000);
  near(at(regions, "income_pc", "110001").v, (1000 * 900 + 500 * 100) / 1000); // weighted by people
  near(at(regions, "population", "110001").v, 1000);
  const gap = (g, inc) => g / inc / (18500 / ((900 * 1000 + 100 * 500 + 50 * 400 + 200 * 1500) * 12));
  near(at(regions, "gap", "110001").v, gap(14000, 950000 * 12));
  assert.equal(at(regions, "median_age", "110001").mark, "≈"); // a mean of medians is not a median
  assert.equal(regions.byKey.get("110001").name, "Alfa Norte");
});

test("health, clearing and children who can read: sum over sum, except the weighted mean", () => {
  near(at(regions, "infant_rate", "110001").v, 3 / 150 * 1000); // not the mean of 10 and 40
  near(at(regions, "dengue_rate", "110001").v, 140 / 1000 * 1e5 / 2);
  assert.ok(Number.isNaN(at(munis, "infant_rate", "1200001").v)); // unknown deaths, no births
  assert.ok(Number.isNaN(at(munis, "dengue_rate", "1200001").v)); // one year unknown: no average
  assert.equal(at(munis, "infant_rate", "1100003").v, 0); // zero is a measurement
  assert.deepEqual(at(regions, "child_literacy", "110001"), { v: (50 * 900 + 90 * 100) / 1000, mark: "≈" });
  assert.equal(fmtCell(munis, data.metrics.get("child_literacy"), munis.byKey.get("1100001")), "50%");
  assert.equal(fmtCell(munis, data.metrics.get("child_literacy"), munis.byKey.get("1100003")), "sem dados");
  assert.deepEqual(data.value("cleared", data.byState.get(0)), { v: 1.5, mark: "≥" });
});

test("a published result that does not exist stays unknown, whatever its municipalities say", () => {
  const f = tinyCountry();
  f.states = [{ child_literacy: { year: 2025, value: 61, goal_2030: 80 } }, { child_literacy: { year: 2025, value: null, goal_2030: null } }];
  const d = createData(f), [a, b] = d.levels.states.rows;
  assert.deepEqual(d.value("child_literacy", a.idx), { v: 61, mark: "" });
  assert.equal(d.value("child_literacy", b.idx).v, null);
});

test("unknown stays unknown: marked in groups, never zero", () => {
  assert.ok(Number.isNaN(at(munis, "sewage_pct", "1100003").v));
  assert.ok(Number.isNaN(at(regions, "sewage_pct", "110002").v));
  // Alfa leaves Zebra out of both sides and says the value is approximate.
  near(at(states, "sewage_pct", "AA").v, 275 / 350);
  assert.equal(at(states, "sewage_pct", "AA").mark, "≈");
  assert.equal(data.value("y_food", data.all).mark, "≥"); // Beta Velha is unknown: a lower bound
  assert.equal(fmtCell(munis, data.metrics.get("sewage_pct"), munis.byKey.get("1100003")), "sem dados");
  assert.equal(fmtValue(data.metrics.get("sewage_pct"), 0), "0,0%");
});

test("cities hold only their own municipalities; municipal tiers count from zero", () => {
  assert.equal(cities.rows.length, 2);
  near(at(cities, "population", "1100001").v, 1000);
  assert.equal(tierClass("2B"), 2);
  assert.equal(tierClass(1), 2);
  assert.equal(tierClass(null), null);
});

test("sorting: unknown last both ways, names by Portuguese order", () => {
  assert.equal(names(sortRows(munis, munis.rows, { key: "sewage_pct", dir: "desc" })).join(), "São José,Beta Velha,Água Boa,Zebra");
  assert.equal(names(sortRows(munis, munis.rows, { key: "sewage_pct", dir: "asc" })).join(), "Água Boa,Beta Velha,São José,Zebra");
  assert.equal(names(sortRows(munis, munis.rows, { key: "name", dir: "asc" })).join(), "Água Boa,Beta Velha,São José,Zebra");
});

test("filters: accents, state, tier and value ranges", () => {
  assert.deepEqual(names(filterRows(munis, { search: "sao jose" })), ["São José"]);
  assert.deepEqual(names(filterRows(munis, { search: "AGUA" })), ["Água Boa"]);
  assert.deepEqual(names(filterRows(munis, { search: "beta bb" })), ["Beta Velha"]);
  assert.deepEqual(names(filterRows(munis, { uf: "BB" })), ["Beta Velha"]);
  assert.deepEqual(names(filterRows(munis, { tier: "5" })), ["Água Boa", "Zebra"]);
  assert.deepEqual(names(filterRows(munis, { ranges: [{ key: "sewage_pct", max: 0.6 }] })), ["Água Boa", "Beta Velha"]); // Zebra is unknown, not zero
});

test("typed values follow the language", () => {
  const pct = { format: "pct" }, n = { format: "int" };
  assert.equal(parseInput("25%", pct), 0.25);
  assert.equal(parseInput("12,5", pct), 0.125);
  assert.equal(parseInput("1,5 mi", n), 1.5e6);
  assert.equal(parseInput("R$ 2.000", n), 2000);
  assert.equal(parseInput("1.5M", n, "en"), 1.5e6);
  assert.equal(parseInput("muito", n), null);
  assert.equal(fmtAxis(pct, 0.25), "25%");
});

test("CSV: codes, raw numbers, empty for unknown, bounds noted, a source line", () => {
  const ms = ["population", "sewage_pct"].map((k) => data.metrics.get(k));
  const csv = toCsv(states, states.rows, ms, { lang: "pt", date: new Date("2026-12-23T12:00:00Z") });
  const lines = csv.replace("\ufeff", "").split("\r\n");
  assert.ok(csv.startsWith("\ufeff"));
  assert.match(lines[0], /^codigo_ibge;nome;uf;/);
  assert.match(lines[1], /^11;Alfa;AA;;1050;0,785714285714;aproximação$/);
  assert.match(lines.at(-2), /^Fonte: IBGE, Censo 2022, tabela 4714 \| .*tabela 6805.*2026-12-23\. Nos estados, .* publicados pelo IBGE\. O Ideb e as crianças alfabetizadas são os resultados publicados pelo INEP .*, e os votos são os totais do TSE\.$/);
  const m = toCsv(munis, munis.rows, ms, { lang: "en" }).split("\r\n");
  assert.match(m[1], /^1100001,São José,AA,[^,]*,900,0\.9$/);
  assert.match(m[3], /,50,$/);
});

test("log axes only for positive, uneven amounts", () => {
  assert.equal(wantsLog({ format: "money" }, [1, 10, 100, 1000, 10000]), true);
  assert.equal(wantsLog({ format: "pct" }, [0.01, 0.1, 0.5, 0.9, 1]), false);
  assert.equal(wantsLog({ format: "float" }, [0, 0, 0, 1, 100]), false);
});

test("published totals replace sums for a state, for Brazil and for several states together", () => {
  const f = tinyCountry();
  f.munis.cols.area_km2 = [10, 10, 10, 20];
  f.munis.cols.f_mining = [5, null, null, null];
  for (const key of ["area_km2", "f_mining"]) f.munis.fields.push({ key, label: key, format: "int", unit: "", year: 2022, basis: "territory", agg: "sum", source: "sidra" });
  const st = (area, mining, low, informality) => ({ area_km2: area, formal_jobs: { mining }, formal_lower: low, informality });
  f.states = [st(40, 9, []), st(25, 2, ["mining"])];
  f.nation = { nation: st(65, 12, []) };
  const d = createData(f), [a, b] = d.levels.states.rows;
  near(d.value("density", a.idx).v, 1050 / 40); // the lagoon counts: 40 km², not 30
  near(d.value("density", d.all).v, 1250 / 65);
  assert.deepEqual(d.value("f_mining", a.idx), { v: 9, mark: "" });
  assert.deepEqual(d.value("f_mining", b.idx), { v: 2, mark: "≥" });
  assert.deepEqual(d.value("f_mining", d.union([a, b])), { v: 12, mark: "" }); // every state together is Brazil
  assert.equal(d.union([a]), a.idx);
  assert.deepEqual(d.value("f_mining", d.levels.regions.rows[0].idx), { v: 5, mark: "≥" }); // regions still add up
});

const WEB = new URL("../../web/data/", import.meta.url);
const files = ["world", "munis", "munis_more", "cities", "states", "nation"];
test("the real files: 27, 467, 510 and 5,570 rows that agree with states.json, cities.json and nation.json", { skip: files.every((n) => existsSync(new URL(`${n}.json`, WEB))) ? false : "web/data is not built" }, async () => {
  const f = Object.fromEntries(files.map((n) => [n, JSON.parse(readFileSync(new URL(`${n}.json`, WEB)))]));
  const d = createData(f);
  assert.deepEqual(Object.values(d.levels).map((l) => l.rows.length), [27, 467, 510, 5570]);
  const close = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`);
  const compare = (level, obj) => {
    for (const r of level.rows) {
      const o = obj(r), v = (k) => level.column(k).v[r.k];
      close(v("population"), o.population, 0, r.name);
      close(v("gdp"), o.gdp, 1, r.name);
      for (const [k, x] of [["informality", o.informality], ["degree_pct", o.degree_pct], ["sewage_pct", o.sewage_pct], ["internet_pct", o.internet_pct], ["growth", o.growth]]) close(v(k), x, 0.0001, `${r.name} ${k}`);
      close(v("income_pc"), o.income_pc, 0.06, `${r.name} income`);
      close(v("gap"), o.gap.ratio, 0.006, `${r.name} gap`);
    }
  };
  compare(d.levels.states, (r) => f.states[r.ref]);
  compare(d.levels.cities, (r) => r.ref);
  for (const l of [d.levels.states, d.levels.regions, d.levels.munis]) assert.equal(l.column("population").v.reduce((a, b) => a + b, 0), f.nation.nation.population);
  // The Explorer prints what the state and city panels print.
  const { pct, dollars, int } = await import("../../web/js/format.js");
  for (const [l, of] of [[d.levels.states, (r) => f.states[r.ref]], [d.levels.cities, (r) => r.ref]]) for (const r of l.rows) {
    for (const k of ["informality", "degree_pct", "sewage_pct", "internet_pct", "growth"]) assert.equal(pct(l.column(k).v[r.k]), pct(of(r)[k]), `${r.name} ${k}`);
    assert.equal(dollars(l.column("income_pc").v[r.k]), dollars(of(r).income_pc), r.name);
    const e = of(r).election, valid = e.votes[13] + e.votes[22];
    assert.equal(l.column("turnout_pct").v[r.k], e.turnout / e.voters, r.name);
    assert.equal(l.column("pres_13_pct").v[r.k], e.votes[13] / valid, r.name);
    for (const k of ["early", "late", "high"]) {
      const x = l.column(`ideb_${k}`), o = of(r);
      if (o.ideb[k] == null) assert.ok(Number.isNaN(x.v[r.k]), r.name);
      else close(x.v[r.k], o.ideb[k], 0.0501, `${r.name} ideb ${k}`); // panels hold one decimal
      if (l === d.levels.states) assert.equal(x.mark[r.k], ""); // INEP's own score, not a mean
      else if (o.ideb[k] != null) assert.equal(x.mark[r.k], r.idx.length > 1 ? "≈" : "", r.name);
    }
  }
  const payroll = JSON.parse(readFileSync(new URL("payroll.json", WEB))).places;
  for (const l of [d.levels.states, d.levels.cities]) for (const r of l.rows) {
    const { accounts: a, staff: s } = payroll[r.key], v = (k) => d.value(k, r.idx).v;
    if (!a) assert.equal(v("town_payroll_pc"), null, r.name);
    else close(v("town_payroll_pc"), (a.payroll - a.retired - a.survivors - a.new.active) / a.population, 500 * r.idx.length / a.population + 0.01, `${r.name} payroll`);
    if (!s) assert.equal(v("town_staff_rate"), null, r.name); else close(v("town_staff_rate"), (s.total - s.new.total) / s.population * 1000, 1e-6, `${r.name} staff`);
  }
  // The new columns against the figures the panels read. A fund a panel leaves blank is blank here too.
  for (const [l, of] of [[d.levels.states, (r) => f.states[r.ref]], [d.levels.cities, (r) => r.ref]]) for (const r of l.rows) {
    const o = of(r), h = o.health, v = (k) => d.value(k, r.idx), full = (...keys) => r.idx.every((i) => keys.every((k) => f.munis.cols[k][i] != null));
    for (const [k, x] of [["births", h.births], ["infant_deaths", h.infant_deaths], ["doctors", h.doctors], ["dengue_2024", h.dengue[2024]], ["dengue_2025", h.dengue[2025]], ["transport_deaths", o.safety.transport_deaths]]) assert.equal(v(k).v, x, `${r.name} ${k}`);
    for (const k of ["fpm", "fundeb"]) if (o.transfers[k] == null) assert.equal(v(k).v, null, r.name); else close(v(k).v, o.transfers[k], r.idx.length, `${r.name} ${k}`);
    const own = o.taxes.municipal, taxes = ["iptu", "iss", "itbi"], paid = taxes.reduce((s, k) => s + own[k], 0);
    for (const k of taxes) if (own[k] == null) assert.equal(v(k).v, null, r.name); else close(v(k).v, own[k], r.idx.length, `${r.name} ${k}`);
    if (own.iptu == null) assert.equal(v("own_taxes_pc").v, null, r.name); else close(v("own_taxes_pc").v, paid / own.population, 0.01, `${r.name} own taxes`);
    close(v("federal_tax").v, o.taxes.federal.total, r.idx.length, `${r.name} federal taxes`);
    if (full("federal_tax")) close(v("federal_tax_pc").v, o.taxes.federal.total / o.population, 0.01, r.name);
    if (o.amendments.town_halls == null) assert.equal(v("amendments_pc").v, null, r.name); else close(v("amendments_pc").v, o.amendments.town_halls / o.amendments.population, 0.01, `${r.name} amendments`);
    const halls = o.credit.town_halls;
    if (halls.debt == null) assert.equal(v("town_debt_pct").v, null, r.name); else close(v("town_debt_pct").v, halls.debt / halls.revenue, 1e-4, `${r.name} town halls' debt`);
    assert.equal(v("jobs_net").v, o.jobs_balance.net, `${r.name} jobs`);
    for (const [k, x] of [["water_loss_pct", "water_lost"], ["sewage_treated_pct", "sewage_treated"], ["full_time_pct", "full_time"], ["mobile_4g_pct", "net_4g"], ["mobile_5g_pct", "net_5g"]]) assert.deepEqual(v(k), { v: o.services[x], mark: "" }, `${r.name} ${k}`);
    close(v("jobs_net_rate").v, o.jobs_balance.net / o.population * 1000, 1e-9, `${r.name} jobs per 1,000`);
    if (l === d.levels.states) close(v("icms_pc").v, o.taxes.state.icms / o.population, 0.51, r.name);
    close(v("cleared").v, o.clearing.km2, 0.06 + 0.005 * r.idx.length, `${r.name} cleared`);
    for (const k of ["temp", "warm", "cold", "rain"]) assert.deepEqual(v(k), { v: o.climate[k], mark: "" }, `${r.name} ${k}`);
    if (full("births", "infant_deaths")) close(v("infant_rate").v, h.infant_deaths / h.births * 1000, 1e-9, r.name);
    if (full("doctors")) close(v("doctors_rate").v, h.doctors / o.population * 1000, 1e-9, r.name);
    if (full("fpm")) close(v("fpm_pc").v, o.transfers.fpm / o.population, 0.01, r.name);
    const x = v("child_literacy"), y = o.child_literacy.value;
    if (y == null) assert.equal(x.v, null, r.name);
    else close(x.v, y, 0.0501, `${r.name} child literacy`);
    if (l === d.levels.states) assert.equal(x.mark, "");
    else if (y != null && r.idx.length > 1) assert.equal(x.mark, "≈", r.name);
  }
  for (const r of d.levels.states.rows) assert.equal(int(d.levels.states.column("area_km2").v[r.k]), int(f.states[r.ref].area_km2), r.name);
  // No measure mixes the census (home) with formal jobs (workplace).
  d.addFile(f.munis_more);
  for (const m of d.metrics.values()) {
    const keys = calcColumns(m.calc);
    assert.ok(!(keys.some((k) => /^(f_|formal)/.test(k)) && keys.some((k) => /^(j_|workers|y_production|y_culture)/.test(k))), m.key);
  }
});
