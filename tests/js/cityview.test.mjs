// City View: the HTML builders, on a small city with suppressed data. null must read "sem dados", never 0.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { citizensHtml, largestRemainder, oneIn, shareOf } from "../../web/js/ext/cityView/citizens.js";
import { deepLink } from "../../web/js/ext/cityView/deepLink.js";
import { badgeOf, cityDistricts, districtsHtml, mapDistricts } from "../../web/js/ext/cityView/districts.js";
import { jobSections, memberRows, placeDistricts } from "../../web/js/ext/cityView/model.js";
import { hasMayor, mayorLine, placeOf, votesHtml } from "../../web/js/ui/election.js";
import { compareTable, election, gapNote, health, membersTable, safety, schools } from "../../web/js/ext/cityView/screen.js";
import { cityFull, clearingRow, climateSection, transferRows } from "../../web/js/ui/infoPanel.js";
import { taxSection } from "../../web/js/ui/taxes.js";
import { jobsSection, publicMoneySection } from "../../web/js/ui/cash.js";
import { valueText, chartPoints } from "../../web/js/ext/outlook/panel.js";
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
  assert.match(html, /Mortes no trânsito<\/span><span><b>sem dados/);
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

test("schools: children who can read, municipal schools against Brazil's public ones", () => {
  const n = { nation: { ideb: { year: 2025, early: 6.1, late: 5, high: 4.3 }, child_literacy: { year: 2025, value: 66, goal_2030: 80 } } };
  const of = (value, goal_2030) => schools({ city: { ...city, ideb: undefined, child_literacy: { year: 2025, value, goal_2030 } }, nation: n });
  assert.match(of(53, 80), /<b>53%<\/b><span class="cmp ">▼ Brasil 66%/); // other schools: no better or worse
  assert.match(of(53, 80), /Só escolas municipais\. O número do Brasil inclui as estaduais\. Meta para 2030: 80%/);
  assert.match(of(91.4, 80), /<b>91,4%<\/b>.*ficar em 80% ou mais/s);
  assert.doesNotMatch(of(70, null), /Meta/);
  assert.match(of(null, 80), /<b>sem dados<\/b>.*não publicou resultado.*Meta para 2030: 80%/s);
  noZero(of(null, 80));
});

test("services: no usable figure is not zero, no network is a real zero, water sellers get a reason", async () => {
  const { waterHtml, schoolsHtml, homesHtml, rulesHtml } = await import("../../web/js/ui/services.js");
  const br = { water: 0.85, sewer: 0.6, dumped: 0.2, public_schools: 100, no_water: 1, no_power: 1, no_sewage: 1, no_internet: 5, nursery_home: 0.34, favela: 10, rules: [[50, 100], [20, 80]] }, brOwn = { water_lost: 0.4, sewage_treated: 0.5, full_time: 0.24, net_4g: 0.94, net_5g: 0.74 };
  const water = (p, own, more = {}) => waterHtml({ p: { water: 0.9, sewer: 0.5, dumped: 0, network: 1, sold: 0, ...p }, br, own: { water_lost: 0.3, sewage_treated: 0.4, ...own }, brOwn, kind: "muni", core: "", limit: 20, ...more });
  assert.match(water(), /<b>30,0%<\/b><span class="cmp good">▼ Brasil 40,0%/);
  const none = water({ water: null, sewer: null, dumped: null }, { water_lost: null, sewage_treated: null });
  assert.equal(none.match(/<b>sem número utilizável<\/b>/g).length, 5);
  assert.doesNotMatch(none, /vende|<b>0/);
  assert.match(water({ sold: 94.9 }, { water_lost: null }), /Este município vende 95% da água a outros municípios/);
  assert.doesNotMatch(water({ sold: 15.5 }, { water_lost: null }), /vende/);
  assert.match(water({ network: 0, sewer: 0 }, { sewage_treated: 0 }), /<b>0,0%<\/b>[^]*declarou que não há rede pública/);
  assert.match(water({ network: 0 }, { sewage_treated: null }), /Esgoto tratado<\/span><span><b>0,0%/);
  assert.match(water({}, { sewage_treated: 1.1265 }), /<b>112,7%<\/b>[^]*chuva e água de poço/);
  const city = { covers: { water_lost: [18, 23], sewage_treated: [22, 23] } };
  assert.match(water(city, { water_lost: null }, { kind: "city", core: "X" }), /Municípios na conta: 22 de 23 no esgoto tratado\./);
  assert.match(water(city, {}, { kind: "city", core: "X" }), /18 de 23 na água perdida e 22 de 23 no esgoto tratado/);

  const p = { schools: 12, public_schools: 10, no_water: 0, no_power: 0, no_sewage: 1, no_internet: 2, enrol: 900, nursery: 40, nursery_full_time: 10, nursery_home: null };
  const s = schoolsHtml({ p, br, own: { full_time: 0 }, brOwn });
  assert.match(s, /Públicas sem água<\/span><span><b>nenhuma<\/b><\/span>/);
  assert.match(s, /Públicas sem internet<\/span><span><b>2<\/b><span class="cmp">20,0% · Brasil 5,0%/);
  assert.match(s, /tempo integral, públicas<\/span><span><b>0,0%/);
  assert.match(s, /na creche \(2022\)<\/span><span><b>sem dados/);
  assert.match(s, /<b>40<\/b><span class="cmp">25% em tempo integral/);
  assert.match(homesHtml({ p: { favela: 0 }, br, own: { net_4g: 1, net_5g: 0 }, brOwn, people: 100, brPeople: 1000 }), /<b>0,0%<\/b>[^]*não mapeou nenhuma favela[^]*sinal 5G<\/span><span><b>0,0%/);
  assert.match(homesHtml({ p: { favela: null }, br, own: {}, brOwn, people: 100, brPeople: 1000 }), /<b>sem dados<\/b>/);

  const list = [{ label: "Plano", label_en: "Plan" }, { label: "Lixo", label_en: "Rubbish" }], rules = (r, core = "") => rulesHtml({ p: { rules: r }, br, core, list });
  assert.match(rules("1?"), />Sim<\/b><span class="cmp">Brasil 50%[^]*>Sem resposta<\/b><span class="cmp">Brasil 25%/);
  assert.match(rules("01", "Santos"), />Não<\/b>[^]*Respostas de Santos/);
  assert.match(rules([[3, 4], [0, 0]]), /<b>75%<\/b>/);
  assert.match(rules(null), /sem dados/);
});

test("health: few deaths are not compared, an unknown year leaves no average, zero stays zero", () => {
  const n = { nation: { population: 1e6, health: { years: [2023, 2025], births: 40000, infant_deaths: 480, doctors: 3000, dengue: { 2024: 30000, 2025: 10000 } } } };
  const of = (h) => health({ city: { ...city, population: 100000, health: { births: 4000, infant_deaths: 60, doctors: 150, dengue: { 2024: 900, 2025: 100 }, ...h } }, nation: n });
  const html = of({});
  assert.match(html, /<b>15,0<\/b><span class="cmp bad">▲ Brasil 12,0/);
  assert.match(html, /<b>1,5<\/b><span class="cmp bad">▼ Brasil 3,0/);
  assert.match(html, /<b>500<\/b><span class="cmp good">▼ Brasil 2\.000/);
  assert.match(html, /900 em 2024 · 100 em 2025/);
  assert.match(of({ infant_deaths: 3 }), /<b>0,8<\/b><\/span><\/div>\s*<p class="stat-note">3 em três anos · <b>poucos casos/);
  assert.match(of({ dengue: { 2024: null, 2025: 100 } }), /Dengue[^]*?<b>sem dados<\/b>[^]*?100 em 2025/);
  assert.match(of({ doctors: 0 }), /<b>0,0<\/b>/);
  assert.match(health({ city, nation: n }), /sem dados/);
  noZero(of({ infant_deaths: null, births: null, doctors: null }));
});

test("money received and land cleared: neutral money, a trace is not zero, unknown is not zero", () => {
  const n = { population: 1e6, area_km2: 1000, transfers: { year: 2025, fpm: 9e8, fundeb: 1e9 }, clearing: { years: [2021, 2025], km2: 10 } };
  const money = transferRows({ fpm: 5e6, fundeb: null }, 1000, n);
  assert.match(money, /<b>R\$\s5\.000<\/b><span class="cmp ">▲ Brasil R\$\s900/);
  assert.match(money, /<b>sem dados<\/b>/);
  noZero(money);
  assert.match(money, /Fundeb do Distrito Federal é pago como o de um estado/);
  assert.match(clearingRow({ km2: 0.05 }, 1000, n), /<b>&lt;0,1%<\/b>|<b><0,1%<\/b>/);
  assert.match(clearingRow({ km2: 0 }, 1000, n), /<b>0,0%<\/b>.*0 km²/s);
  assert.match(clearingRow({ km2: 30, by_year: { 2025: 4 } }, 1000, n), /<b>3,0%<\/b><span class="cmp bad">.*30 km².*4,0 km² em 2025/s);
  assert.equal(clearingRow({ km2: null }, 1000, n), "");
});

test("taxes: who collects them, neutral, unknown is not zero", () => {
  const nation = { population: 1e6, taxes: { year: 2025, state: { icms: 4e9, ipva: 5e8, itcmd: 1e8 }, municipal: { iptu: 3e8, iss: 5e8, itbi: 1e8, covers: [900, 1000], population: 9e5 }, federal: { total: 1e10, parts: null } } };
  const t = (o = {}, f = {}) => ({ year: 2025, state: null, municipal: { iptu: 1e6, iss: 2e6, itbi: 5e5, covers: [1, 1], population: 1000, ...o }, federal: { total: 2e7, parts: null, ...f } });
  const muni = taxSection(t(), 1000, nation, "muni").html;
  assert.match(muni, /Impostos municipais por habitante[^]*?<b>R\$\s3\.500<\/b><span class="cmp ">▲ Brasil R\$\s1\.000/); // divided by the residents of the 900
  assert.match(muni, /Tributos federais por habitante[^]*?<b>R\$\s20\.000<\/b><span class="cmp ">▲ Brasil R\$\s10\.000/);
  assert.match(muni, /onde foi pago[^]*ICMS é do governo do estado/);
  assert.doesNotMatch(muni, /ICMS por habitante/);
  const none = { iptu: null, iss: null, itbi: null, population: 0 };
  assert.match(taxSection(t({ ...none, covers: [0, 1] }), 1000, nation, "muni").html, /<b>sem dados<\/b>[^]*não tem contas de 2025 utilizáveis desta prefeitura/);
  assert.match(taxSection(t({ ...none, covers: [1, 3] }), 1000, nation, "city").html, /contas de 2025 utilizáveis do município principal/);
  assert.match(taxSection(t({ covers: [2, 3] }), 1000, nation, "city").html, /Conta 2 de 3 municípios/);
  const state = taxSection({ ...t(), state: { icms: 6e6, ipva: 1e6, itcmd: 0 } }, 1000, nation, "state").html;
  assert.match(state, /ICMS por habitante[^]*?<b>R\$\s6\.000<\/b>/);
  assert.doesNotMatch(state, /ICMS é do governo do estado/);
  noZero(muni);
  assert.equal(taxSection(t({ ...none }, { total: null }), 1000, nation, "muni"), null);
  assert.equal(taxSection(undefined, 1000, nation, "city"), null);
});

test("credit: a grade belongs to one government, no grade is not a bad grade", () => {
  const halls = (debt, revenue, covers) => ({ debt, revenue, covers }), n = { credit: { town_halls: halls(20, 100, [9, 10]) }, amendments: { year: 2025, town_halls: 1000, population: 10 } };
  const place = (credit, amendments) => ({ credit: { year: 2025, grade: null, debt: null, spend: null, cash: null, ...credit }, amendments });
  const city = publicMoneySection(place({ grade: "C", debt: 0.5, spend: 0.97, cash: -0.02, town_halls: halls(30, 100, [3, 4]) }, { year: 2025, town_halls: 0, population: 5 }), n, "city", { core: "Alfa" }).html;
  assert.match(city, /Nota de crédito de Alfa[^]*?class="grade">C</);
  assert.match(city, /faltam em caixa 2,0%\. Não pode tomar empréstimo/);
  assert.match(city, /Dívida das prefeituras ÷ receita[^]*?30,0%[^]*?▲ Brasil 20,0%[^]*?conta 3 de 4 municípios/);
  assert.match(city, /Nenhuma emenda paga à prefeitura em 2025/); // zero is a measurement
  const none = publicMoneySection(place({ town_halls: halls(null, null, [0, 1]) }, { year: 2025, town_halls: null, population: 0 }), n, "muni").html;
  assert.match(none, /sem nota[^]*?Não quer dizer nota ruim/);
  assert.match(none, /Emendas por habitante[^]*?sem dados[^]*?Não há prefeitura/);
  assert.doesNotMatch(none, /Dívida das prefeituras/); // one town hall: its own debt is in the grade's line
  assert.match(publicMoneySection(place({ grade: "B", debt: 0.1, spend: 0.9, cash: 0.02, town_halls: halls(1, 10, [1, 2]) }), n, "city", { core: "Brasília", federal: true }).html, /Nota de crédito do Distrito Federal/);
});

test("jobs: lost jobs say so, and each unemployment figure carries its period", () => {
  const j = (net) => ({ months: ["2025-11", "2026-10"], net, by: { farm: net, industry: 0, construction: 0, trade: 0, services: 0 } }), p = (u) => ({ quarter: "2026-03", unemployment: u, unemployment_before: 7, month: "2026-11", building: 2100, building_before: 2000 });
  const n = { population: 1e6, jobs_balance: j(3500), pulse: p(5.2) };
  const s = jobsSection(j(-247), 1e5, n, p(8.6)).html;
  assert.match(s, /Empregos perdidos em 12 meses[^]*?<b>247</);
  assert.match(s, /Saldo por mil habitantes[^]*?−2,5[^]*?Brasil \+3,5/);
  assert.match(s, /Desemprego, 3º tri\. de 2026[^]*?8,6%[^]*?▲ Brasil 5,2%/);
  assert.equal(jobsSection({ net: null }, 1e5, n), null);
  assert.match(jobsSection(j(0), 1e5, n).html, /Empregos criados em 12 meses[^]*?<b>0</);
});

test("Brazil in 2027: deficit and surplus in words, forecasts apart from facts", () => {
  const r = { format: "balance", points: [["2026-10", -0.4]], forecast: [-0.2, 0.0001, 0.2] };
  assert.deepEqual([valueText(r, -0.4), valueText(r, 0.0001, true), valueText(r, 0.2, true)], ["déficit de 0,4% do PIB", "equilíbrio", "superávit 0,2%"]);
  const pts = chartPoints(r, [2027, 2028, 2029]);
  assert.deepEqual(pts.map((p) => !!p.ahead), [false, true, true, true]);
  assert.ok(pts.every((p, i) => !i || p.t > pts[i - 1].t));
});

test("climate: seat or whole territory, no good or bad side, nothing without data", () => {
  const n = { climate: { years: [1970, 2000], temp: 24.4, warm: 31.8, cold: 16.5, rain: 1755 } }, c = { temp: 27.7, warm: 36.3, cold: 20.5, rain: 1447 };
  const { html } = climateSection(c, n);
  assert.match(html, /<b>27,7\s°C<\/b><span class="cmp ">▲ Brasil 24,4\s°C/);
  assert.match(html, /<b>1\.447 mm<\/b><span class="cmp ">▼ Brasil 1\.755 mm/);
  assert.match(html, /mais quente ficam em torno de 36\s°C; as mínimas do mês mais frio, de 2[01]\s°C/);
  assert.doesNotMatch(html, /território/);
  assert.match(climateSection(c, n, "land").html, /1970 a 2000 em todo o território/);
  assert.equal(climateSection({ temp: null, rain: null }, n), null);
  assert.equal(climateSection(undefined, n), null);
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
