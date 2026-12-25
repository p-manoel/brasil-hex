// Advisors: the sentences, on a hand-made country and on the real files.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createData } from "../../web/js/ext/advisors/core/data.js";
import { createScope, findingsFor, rateRule, plain } from "../../web/js/ext/advisors/rules/engine.js";
import { share, few, times, words, placeWords } from "../../web/js/ext/advisors/core/grammar.js";
import { int, pct as pc, fixed, dollars } from "../../web/js/format.js";
import { tinyCountry } from "./explorer_fixture.mjs";

const IDS = ["economia", "trabalho", "conhecimento", "campo", "territorio", "cotidiano"];
const RULES = Object.fromEntries(await Promise.all(IDS.map(async (id) => [id, (await import(`../../web/js/ext/advisors/rules/${id}.js`)).rules])));
const WEB = new URL("../../web/data/", import.meta.url);
const NAMES = ["world", "munis", "munis_more", "cities", "states", "nation", "protected"];
const have = NAMES.every((n) => existsSync(new URL(`${n}.json`, WEB)));
const J = (n) => JSON.parse(readFileSync(new URL(`${n}.json`, WEB)));
function real() {
  const f = Object.fromEntries(NAMES.map((n) => [n, J(n)]));
  const data = createData(f);
  data.addFile(f.munis_more);
  data.protected = f.protected;
  return data;
}
const data = have ? real() : null;
const skip = have ? false : "web/data is not built";
const say = (id, uf) => findingsFor(RULES[id], createScope(data, uf ? data.uf.indexOf(uf) : null), 9).map((f) => ({ ...f, text: plain(f.html).replace(/\u00a0/g, " ") }));

test("Portuguese joins: articles, singular below two, shares", () => {
  assert.equal(placeWords("Bahia", "BA").of, "da Bahia");
  assert.equal(placeWords("São Paulo", "SP").in, "em São Paulo");
  assert.equal(placeWords("Paraná", "PR").The, "O Paraná");
  assert.equal(few(1.6, "foco", "focos"), "foco");
  assert.equal(times(2.74), "2,7 vezes");
  assert.equal(words(1.2e6), "1,2 milhão");
  assert.equal(share(0), "0%");
  assert.equal(share(0.0002), "menos de 0,1%");
  assert.equal(share(null), "–");
});

test("a rule stays silent when an input is unknown or only a lower bound", () => {
  const rule = rateRule({ id: "x", title: ["x", "x"], key: "sewage_pct", sentence: () => "a", national: () => "b", src: ["sewage"], year: "2022", basis: "residence" });
  const f = tinyCountry();
  assert.ok(rule(createScope(createData(f), 0)));
  f.munis.cols.sewage = [null, null, null, null];
  assert.equal(rule(createScope(createData(f), 0)), null);
  f.munis.cols.y_food[0] = null; // the total becomes a lower bound: no share of it may be printed
  assert.equal(createScope(createData(f), 0).total("y_food"), null);
});

test("findings for Brazil and three states read as reviewed", { skip }, () => {
  const text = (id, uf, k) => say(id, uf).find((f) => f.id === k)?.text;
  const c = data.table;
  const uf = (s) => data.byState.get(data.uf.indexOf(s));
  const sum = (k, idx) => idx.reduce((a, i) => a + c.cols[k][i], 0);
  // Each expected number is added up here from the raw columns, or read from states.json as the state panel does.
  for (const s of ["SP", "MT", "AM"]) {
    const i = uf(s), o = data.states[data.uf.indexOf(s)];
    assert.ok(text("economia", s, "gdp-share").includes(`${pc(sum("gdp", i) / sum("gdp", data.all))} do PIB do Brasil`));
    assert.ok(text("trabalho", s, "informality").startsWith(pc(o.informality)));
    assert.ok(text("conhecimento", s, "degree").startsWith(pc(o.degree_pct)));
    assert.ok(text("campo", s, "farm-share").includes(`gera ${pc(sum("va_agro", i) / sum("va_total", i))} do valor adicionado`));
    assert.ok(text("cotidiano", s, "sewage").startsWith(pc(o.sewage_pct)));
    assert.ok(text("territorio", s, "growth").includes(`cresceu ${pc(o.growth)}`));
  }
  for (const s of ["SP", "MT", "AM"]) {
    const o = data.states[data.uf.indexOf(s)], h = o.health;
    assert.ok(text("cotidiano", s, "infant").startsWith(`De 2023 a 2025, morreram ${fixed(h.infant_deaths / h.births * 1000, 1)} crianças`));
    assert.ok(text("conhecimento", s, "child-literacy").includes(`${fixed(o.child_literacy.value, 1, 0)}% dos alunos do 2º ano`));
    assert.ok(text("economia", s, "fpm").includes(`repassou ${dollars(o.transfers.fpm / o.population)} por habitante`.replace(/\u00a0/g, " ")));
    const own = o.taxes.municipal;
    assert.ok(text("economia", s, "own-taxes").includes(`arrecadaram ${dollars((own.iptu + own.iss + own.itbi) / own.population)} por habitante`.replace(/\u00a0/g, " ")));
    assert.ok(text("trabalho", s, "jobs-balance").includes(`${o.jobs_balance.net < 0 ? "perdeu" : "ganhou"} ${int(Math.abs(o.jobs_balance.net))} vagas de nov. de 2025 a out. de 2026`));
    assert.ok(text("territorio", s, "clearing").includes(`${share(o.clearing.km2 / o.area_km2)} do território`));
  }
  assert.match(text("trabalho", "RS", "jobs-balance"), /perdeu 247 vagas/); // the only state that lost jobs
  assert.match(text("trabalho", null, "informality"), /^No Brasil, 32,[78]% das pessoas ocupadas não contribuem para a previdência/);
  // Brazil and Mato Grosso include the municipality installed in 2025; no text may say it is missing.
  assert.match(text("campo", null, "crops"), /165 milhões de toneladas de soja em 2025\. Mato Grosso respondeu por 30,4%\./);
  assert.match(text("campo", "MT", "cattle"), /^Mato Grosso tem 31,6 milhões de bovinos/);
  assert.match(text("trabalho", null, "formal-work"), /: 18,3% deles \(9,9 milhões\)/);
  assert.match(text("territorio", "RS", "half-people"), /A média é de 38,6 moradores por km²/); // 281,707 km² with the lagoons
  assert.match(text("territorio", "AM", "biomes"), /^Todo o território do Amazonas está no bioma Amazônia, em 2019\.$/);
});

test("where people, GDP and formal jobs concentrate: the share the group really holds", { skip }, () => {
  const c = data.table.cols;
  for (const s of [null, ...data.uf]) {
    const idx = s ? data.byState.get(data.uf.indexOf(s)) : data.all;
    const o = s ? data.states[data.uf.indexOf(s)] : data.nation.nation;
    const reach = (k, total, by = (i) => c[k][i]) => {
      const order = [...idx].sort((x, y) => by(y) - by(x));
      let sum = 0, n = 0;
      while (sum < total / 2) sum += c[k][order[n++]];
      return { part: pc(sum / total), n };
    };
    const check = (id, rule, r) => {
      const text = say(id, s).find((f) => f.id === rule)?.text;
      if (!text) return assert.ok(idx.length < 10, `${s} ${rule} is missing`);
      assert.ok(text.includes(r.part), `${s} ${rule}: ${r.part} in ${text}`);
      if (r.n > 1) assert.ok(text.includes(`em ${r.n} dos `), `${s} ${rule}: ${r.n} in ${text}`);
    };
    check("territorio", "half-people", reach("population", o.population, (i) => c.population[i] / c.area_km2[i]));
    check("economia", "concentration", reach("gdp", o.gdp));
    check("trabalho", "formal-places", reach("formal_total", o.formal_total));
  }
  assert.match(say("territorio", "RO").find((f) => f.id === "half-people").text, /^57,6% da população de Rondônia vive em \d+ dos 52 municípios/);
});

test("every sentence, for every state: a number, a year, a source, clean words", { skip }, () => {
  for (const uf of [null, ...data.uf]) for (const id of IDS) {
    const list = say(id, uf);
    assert.ok(list.length >= 3, `${uf} ${id}: ${list.length} findings`);
    for (const f of list) {
      const at = `${uf} ${f.id}: ${f.text}`;
      assert.match(f.text, /\d/, at);
      assert.match(f.text, /\b(19|20)\d\d\b/, at);
      assert.doesNotMatch(f.text, /NaN|undefined|null|Infinity|–|sem dados/, at);
      assert.doesNotMatch(f.text, /atrasad|pobre|melhor|pior|porque|por causa|devido/i, at);
      assert.ok(f.src.length && f.year && f.basis, at);
      assert.ok(f.text.endsWith("."), at);
    }
  }
});

test("no sentence reads violent or traffic deaths as they are, and the states where they run too low are named", { skip }, () => {
  for (const uf of [null, ...data.uf]) for (const id of IDS) for (const f of say(id, uf)) assert.ok(!/^(violent|undetermined|transport)_deaths$/.test(f.lens), `${uf} ${f.id}`);
  const unclear = data.states.filter(({ safety: s }) => s.undetermined_deaths >= 10 && s.undetermined_deaths >= s.violent_deaths / 2).map((s) => s.name);
  for (const name of unclear) assert.ok(data.metrics.get("transport_rate").desc.includes(name), name); // the list of the 27 states prints this text
});

test("activities still withheld in part are named, and never lead a sentence", { skip }, () => {
  for (const [k, o] of data.states.entries()) {
    const f = say("trabalho", o.abbr).find((x) => x.id === "formal-work");
    assert.ok(f, o.abbr);
    assert.equal(/sigilo/.test(f.caveat), o.formal_lower.length > 0, o.abbr);
    if (o.formal_lower.includes("mining")) assert.doesNotMatch(f.text, /mineração/i, `${k}`);
  }
});

test("each advisor asks for the files its rules read", { skip }, async () => {
  const f = Object.fromEntries(NAMES.map((n) => [n, J(n)]));
  for (const id of IDS) {
    const { needs = [] } = await import(`../../web/js/ext/advisors/rules/${id}.js`);
    const cold = createData(f);
    if (needs.includes("more")) cold.addFile(f.munis_more);
    if (needs.includes("protected")) cold.protected = f.protected;
    assert.equal(findingsFor(RULES[id], createScope(cold), 9).length, say(id, null).length, id);
  }
});

test("race and religion are compositions: fixed order, no ranking, no comparison", { skip }, () => {
  const order = (uf, k) => say("cotidiano", uf).find((f) => f.id === k).viz.parts.map((p) => p.label);
  for (const k of ["race", "religion"]) {
    assert.deepEqual(order("BA", k), order("SC", k));
    for (const uf of [null, "BA", "SC"]) assert.doesNotMatch(say("cotidiano", uf).find((f) => f.id === k).text, /contra|maior|menor|no país/);
  }
});

test("years written in the measures match the columns they use", { skip }, async () => {
  const { calcColumns } = await import("../../web/js/ext/advisors/core/model.js");
  for (const m of data.metrics.values()) {
    if (m.raw) continue;
    const years = new Set(calcColumns(m.calc).flatMap((k) => String(data.table.fields.get(k).year).match(/\d{4}/g) ?? [])); // a column may span years: "2023–2025"
    for (const y of m.year.match(/\d{4}/g)) assert.ok(years.has(y), `${m.key}: ${m.year} against ${[...years]}`);
    assert.ok(m.year.match(/\d{4}/g).length, m.key);
  }
});

test("no US advisor is left, and no forbidden name", () => {
  const dir = new URL("../../web/js/ext/advisors/", import.meta.url);
  const files = ["", "core/", "rules/", "views/"].flatMap((d) => readdirSync(new URL(d, dir)).filter((f) => f.endsWith(".js")).map((f) => d + f));
  assert.ok(!files.some((f) => /military|commerce/.test(f)));
  for (const f of files) assert.doesNotMatch(readFileSync(new URL(f, dir), "utf8"), /\bCiv\b|Civilization|Civilopedia|Eureka|Encampment|en-US"\)/, f);
});
