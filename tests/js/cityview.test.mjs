// City View: the HTML builders, on a small city with suppressed data. null must read "sem dados", never 0.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { citizensHtml, largestRemainder, oneIn, shareOf } from "../../web/js/ext/cityView/citizens.js";
import { deepLink } from "../../web/js/ext/cityView/deepLink.js";
import { badgeOf, cityDistricts, districtsHtml, mapDistricts } from "../../web/js/ext/cityView/districts.js";
import { jobSections, memberRows, placeDistricts } from "../../web/js/ext/cityView/model.js";
import { hasMayor, mayorLine, placeOf, votesHtml } from "../../web/js/ui/election.js";
import { compareTable, election, gapNote, membersTable, safety, schools } from "../../web/js/ext/cityView/screen.js";
import { cityFull } from "../../web/js/ui/infoPanel.js";
import { tierWords, val } from "../../web/js/ext/cityView/text.js";

const nation = {
  nation: { workers: 100, formal_total: 50, jobs: { trade: 20, mining: 5 }, formal_jobs: { trade: 10, mining: 1 } },
  industries: { trade: "Comércio", mining: "Indústrias extrativas" },
};
const city = {
  id: "1", name: "Pequena", states: ["PA"], counties: ["1500001"], population: 1000, workers: 10, formal_total: null,
  jobs: { trade: 4, mining: 0 }, formal_jobs: { trade: 3, mining: null }, formal_lower: ["trade", "mining"],
  gap: { ratio: 2.4, flag: true, reason: "industry" }, income_pc: null, gdp: null, growth: null,
};
const catalog = ["industry", "commerce", "agro", "mine", "civic", "homes"].map((id) => ({ id, name: id.toUpperCase(), color: "#111111", sub: { "07": "Metais" } }));
const ddata = {
  catalog, industries: { "07": { title: "Metais" } }, rule: { text: "regra" },
  cities: {
    1: {
      emp: 800, lower_bound: true, hidden_share: 0.2, top: [], badge: null,
      districts: ["mine", "industry", "commerce", "agro", "civic"].map((id) => ({ id, lq: 2, emp: null, share: null, lower_bound: id === "mine" })),
    },
    2: { emp: 10, districts: [], top: [] },
  },
};
const noZero = (html) => assert.doesNotMatch(html, /NaN|undefined|>null<|\[object|R\$ 0\b/);

test("unknown values", () => {
  assert.equal(val(null, String), "sem dados");
  assert.equal(val(0, String), "0");
  assert.equal(shareOf({ total: 10, counts: { a: null } }, "a"), null);
  assert.equal(oneIn(null), null);
});

test("a joined city says which municipalities it holds", () => {
  const c = (full, n) => cityFull({ name: "X", full, counties: Array(n).fill("0") });
  assert.equal(c("Santos/SP", 1), "Santos/SP");
  assert.equal(c("Teresina/PI, Timon/MA", 2), "Arranjo populacional: Teresina/PI e Timon/MA");
  assert.equal(c("A/SP, B/SP, C/SP", 3), "Arranjo populacional: A/SP, B/SP e C/SP");
  assert.equal(c("A/SP, B/SP, C/SP", 4), "Arranjo populacional: A/SP, B/SP, C/SP e mais 1 município");
  assert.equal(c("A/SP, B/SP, C/SP", 37), "Arranjo populacional: A/SP, B/SP, C/SP e mais 34 municípios");
});

test("figures add up", () => {
  const f = largestRemainder({ a: 1, b: 1, c: 1 }, ["a", "b", "c"], 10);
  assert.equal(f.a + f.b + f.c, 10);
});

test("residence and formal jobs stay apart, suppressed sections stay null", () => {
  const res = jobSections(city, nation, "residence");
  assert.deepEqual(res.map((d) => [d.key, d.jobs]), [["trade", 4]]);
  const formal = jobSections(city, nation, "workplace");
  assert.equal(formal.find((d) => d.key === "mining").jobs, null);
  assert.equal(formal.find((d) => d.key === "trade").share, null, "no total, no share");
  assert.equal(formal.find((d) => d.key === "trade").lower, true);
});

test("districts: at most 4, ≥ on lower bounds, homes and capital seat only on the map", () => {
  assert.equal(cityDistricts(ddata, "1").length, 4);
  const html = districtsHtml({ city }, ddata);
  noZero(html);
  assert.match(html, /≥ /);
  assert.match(html, /sem dados/);
  assert.match(html, /emprego(s)? formais/i);
  assert.deepEqual(mapDistricts(ddata, { id: "1", state_capital: true }).map((d) => d.id).slice(4), ["civic", "homes"]);
  assert.equal(badgeOf(ddata, "2").label, "Economia diversificada");
  assert.equal(badgeOf(ddata, "3"), null);
  const m = { free: [7], city };
  placeDistricts(m, cityDistricts(ddata, "1"));
  assert.equal(m.placed.length + m.inCity.length, 4);
});

test("citizens: missing rows say sem dados; religion keeps a fixed order", () => {
  const data = {
    year: 2022, national: {},
    cities: { 1: { workforce: null, age: { total: 1000, counts: { child: 300, young: 300, midlife: 300, elder: 100 } }, commute: null, education: null,
      religion: { total: null, counts: { none: 900, catholic: 50, evangelical: null }, shares: { none: 0.9, catholic: 0.05, evangelical: null } } } },
  };
  const html = citizensHtml({ city }, data);
  noZero(html);
  assert.match(html, /sem dados/);
  const at = ["Católica", "Evangélica", "Espírita", "Umbanda", "Outras", "Sem religião"].map((s) => html.indexOf(s));
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  assert.match(citizensHtml({ city: { ...city, id: "9" } }, data), /Sem dados sobre os moradores/);
});

test("members, GDP note and compare with unknowns", () => {
  const world = { counties: [{ geoid: "1500001", name: "Vila" }], states: [{ abbr: "PA" }] };
  const rows = memberRows(city, world, { cols: { state: [0], population: [1000], income_pc: [null], area_km2: [0] } });
  assert.equal(rows[0].density, null);
  const html = membersTable({}, rows);
  assert.match(html, /sem dados/);
  assert.match(gapNote(city), /2,4×/);
  assert.equal(gapNote({ gap: { flag: false } }), "");
  noZero(compareTable({ city, peers: [] }));
});

test("safety: rates per year, few cases marked and not compared, unknown is not zero", () => {
  const n = { nation: { population: 1e6, safety: { years: [2023, 2025], violent_deaths: 600, attempted_killings: 600, undetermined_deaths: 300 } } };
  const of = (s) => safety({ city: { ...city, population: 100000, safety: s }, nation: n });
  const html = of({ violent_deaths: 90, attempted_killings: 4, undetermined_deaths: 60 });
  assert.match(html, /<b>30,0<\/b><span class="cmp bad">▲ Brasil 20,0/);
  assert.match(html, /<b>1,3<\/b><\/span><\/div><p class="stat-note">4 em três anos · <b>poucos casos/);
  assert.match(html, /Leia com cautela/);
  assert.doesNotMatch(html, /Só existem por estado/);
  assert.match(of(undefined), /sem dados/);
  noZero(html);
});

test("schools: compared with Brazil, unknown is not zero, a mean of several municipalities says so", () => {
  const n = { nation: { ideb: { year: 2025, early: 6.1, late: 5, high: 4.3 } } };
  const of = (ideb, counties) => schools({ city: { ...city, counties, ideb }, nation: n });
  const html = of({ early: 7, late: null, high: 4 }, ["1", "2"]);
  assert.match(html, /<b>7,0<\/b><span class="cmp good">▲ Brasil 6,1/);
  assert.match(html, /<b>sem nota<\/b><\/span>/);
  assert.match(html, /<b>4,0<\/b><span class="cmp bad">▼ Brasil 4,3/);
  assert.match(html, /uma aproximação/);
  assert.match(html, /não publicou resultado/);
  assert.doesNotMatch(of({ early: 7, late: 6, high: 4 }, ["1"]), /aproximação|sem nota/);
  assert.match(of({ early: null, late: null, high: null }, ["1"]), /sem dados/);
  assert.match(of(undefined, ["1"]), /sem dados/);
  noZero(html);
});

test("elections: shares of valid votes, blank votes apart", () => {
  const e = (voters, turnout, a, b) => ({ year: 2026, voters, turnout, votes: { 13: a, 22: b } });
  const n = { nation: { election: e(1000, 800, 390, 360) }, candidates: [{ number: "13", name: "Lula", party: "PT", color: "#ef8a62" }, { number: "22", name: "Flávio Bolsonaro", party: "PL", color: "#67a9cf" }] };
  const of = (x) => election({ city: { ...city, counties: ["1"], election: e(100, 80, 30, 45), ...x }, nation: n });
  const html = of({});
  assert.ok(html.indexOf("Flávio Bolsonaro (PL)") < html.indexOf("Lula (PT)")); // most votes first
  assert.match(html, /<b>60,0%<\/b><span class="cmp ">▲ Brasil 48,0%/);
  assert.match(html, /<b>80,0%<\/b><span class="cmp ">≈ Brasil 80,0%/); // turnout
  assert.match(html, /<b>6,3%<\/b>/); // 5 of 80 blank or spoiled
  assert.match(of({ election: undefined }), /sem dados/);
});

test("a city and its main municipality share a code but not their votes", () => {
  const file = { state: "s", cities: { 1: "whole city" }, munis: { 1: "main municipality", 2: "alone" } };
  assert.deepEqual(placeOf(file, { kind: "muni", id: "1" }), { kind: "muni", p: "main municipality" });
  assert.deepEqual(placeOf(file, { kind: "city", id: "1" }), { kind: "city", p: "whole city" });
  assert.deepEqual(placeOf(file, { kind: "city", id: "2" }), { kind: "muni", p: "alone" }); // a city of one municipality
  assert.equal(placeOf(file, { kind: "state" }).p, "s");
});

test("every formatter a panel module uses is imported", () => {
  for (const f of ["ui/tooltip.js", "ui/pedia.js", "ui/election.js"]) {
    const s = readFileSync(new URL(`../../web/js/${f}`, import.meta.url), "utf8"), from = s.match(/import \{([^}]*)\} from "\.\.\/format\.js"/)[1];
    for (const k of ["pct", "int", "esc", "fixed", "compact"]) if (new RegExp(`[^.\\w]${k}\\(`).test(s)) assert.match(from, new RegExp(`\\b${k}\\b`), `${f}: ${k}`);
  }
});

test("elections: the other offices, from a state's file", () => {
  const mayor = { date: "2026-04-12", round: 1, valid: 50, votes: [["Ana <b>", "X", 30, 1], ["Bia", "Y", 15, 0]] };
  const file = { uf: "SP", people: [["Caio", "X", 1], ["Duda", "Y", 0]] };
  const place = { pres1: [100, [["13", 60], ["22", 40]]], gov1: [100, [[1, 45], [0, 40]]], gov2: [90, [[0, 50], [1, 40]]], fed: [80, [[0, 20]]], fed_parties: [["Y", 32], ["X", 28]] };
  const nation = { congress: { first_round: [["13", "Lula", "PT", 6], ["22", "Flávio Bolsonaro", "PL", 4]] } };
  const council = { date: "2024-10-06", elected: [["Eva", "X", 9], ["Gil", "X", 8], ["Iná", "Y", 7]] };
  const html = votesHtml(place, file, nation, "muni", { mayor, council, name: "Alfa" });
  assert.match(html, /Governador<\/span><span class="vr-lead"><b>Caio<\/b> <span class="cmp">X<\/span> 56%/); // the runoff decides
  assert.match(html, /Os demais somam 15,0%/); // first round: 45 + 40 of 100
  assert.match(html, /Deputado federal<\/span><span class="vr-lead"><b>Y<\/b> 40%/);
  assert.match(html, /Ana &lt;b&gt;.*eleito\(a\)/s);
  assert.match(html, /X 2 · Y 1/);
  assert.doesNotMatch(html, /Senador|undefined|NaN/);
  assert.match(votesHtml(place, file, nation, "city", { mayor, council, name: "Alfa" }), /Câmara de Alfa/);
  assert.match(votesHtml({ pres1: place.pres1 }, file, nation, "city"), /mais de um estado/);
  const state = votesHtml({ ...place, fed_parties: [["X", 28, 1], ["Y", 32, 0]] }, file, nation, "state");
  assert.match(state, /<b>1<\/b> eleitos/);
  assert.match(state, /1 cadeira<\/b> · 35,0%/);
  assert.match(mayorLine(mayor, "Alfa"), /Prefeitura de Alfa.*Eleição suplementar de 12\/04\/2026/s);
  assert.match(mayorLine(undefined), /sem eleito no arquivo do TSE/);
  assert.equal(hasMayor("5300108"), false);
});

test("REGIC tiers in plain words", () => {
  assert.equal(tierWords("2C").name, "Capital regional");
  assert.equal(tierWords("1A").name, "Grande metrópole nacional");
  assert.equal(tierWords(null), null);
});

test("approximate figures read ≈ with a tooltip; lower bounds keep ≥", () => {
  const d = { id: "industry", lq: 2, emp: 500, share: 0.5, strength: 100, approx: true, lower_bound: false, sub: "07", sub_lq: 3, sub_emp: 40, sub_approx: true };
  const one = { ...ddata, cities: { 1: { emp: 900, top: [{ naics: "07", emp: 40, lq: 3, approx: true }], districts: [d] } } };
  const html = districtsHtml({ city: { id: "1" } }, one);
  assert.match(html, /title="Aproximado[^"]*">≈ 500/);
  assert.match(html, />≈ 2,0×</);
  assert.doesNotMatch(html, /≥ \d/);
  assert.equal(cityDistricts(one, "1")[0].mapMark, "≈ ");
});

test("a view=city link waits for the data, and is dropped if the viewer moves on", () => {
  const make = (url = "http://x/#city=1&view=city") => {
    let key, onSelect;
    const app = { mode: null, state: { selectedCity: { id: "1" } }, hash: { register: (_, h) => (key = h) }, on: (_, f) => (onSelect = f) };
    const opened = [];
    const ready = deepLink(app, url);
    const load = () => ready({ get: () => null, set: (v) => opened.push(v) });
    const select = (city) => { app.state.selectedCity = city; onSelect(city ? { kind: "city", city } : null); };
    key.set("city"); // what the hash does right after register()
    return { app, key: () => key, opened, load, select };
  };
  const slow = make();
  assert.equal(slow.key().get(), "city", "the key stays in the URL while loading");
  slow.load();
  assert.deepEqual(slow.opened, ["city"]);
  const closed = make();
  const first = closed.app.state.selectedCity;
  closed.select(null);
  assert.equal(closed.key().get(), null);
  closed.select(first); // picked again by hand: the old link is not revived
  closed.load();
  assert.deepEqual(closed.opened, []);
  const other = make();
  other.select({ id: "2" });
  other.load();
  assert.deepEqual(other.opened, []);
  const kept = make("http://x/#city=2&view=city"); // another city was picked before the module loaded
  kept.load();
  assert.deepEqual(kept.opened, []);
});
