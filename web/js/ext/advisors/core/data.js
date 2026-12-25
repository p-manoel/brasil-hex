// The advisors' data: one municipal table (model.js), the measures it allows (metrics.js) and the four levels the
// Explorer shows. Every level is a grouping of the same 5,570 municipalities, so all of them add up the same way.
//
//   data = {app, table, metrics, levels: {states, cities, regions, munis}, value(key, idx), loadMore(), ...}
//   level = {id, label, noun, rows, byKey, column(metricKey) → {v: Float64Array, mark: [""|"≥"|"≈"]},
//            highlight(rows, opts), rowAtCell(cell), focus(row)}
//   row = {k (position in rows), key, name, sub, uf, macro, tier, reason, idx: [municipal indices], ref}
import { T, tx } from "../../../i18n.js";
import { createTable, groupBy, evalCalc } from "./model.js";
import { buildMetrics } from "./metrics.js";
import { frameBox } from "./frame.js";

export const MORE = "munis_more";
const TIER_CLASS = {
  1: ["Metrópole", "Metropolis"], 2: ["Capital regional", "Regional capital"], 3: ["Centro sub-regional", "Sub-regional centre"],
  4: ["Centro de zona", "Zone centre"], 5: ["Centro local", "Local centre"],
};
/** REGIC class 1..5: from a city's code ("2B" → 2) or a municipality's category (munis.json counts from 0), or null. */
export const tierClass = (t) => (t == null ? null : typeof t === "number" ? t + 1 : Number(String(t).charAt(0)) || null);
export const tierName = (t) => { const k = tierClass(t); return k ? T(...TIER_CLASS[k]) : null; };
export const REASON = { farm: ["Campo", "Farming"], industry: ["Indústria, petróleo e mineração", "Industry, oil and mining"], offices: ["Serviços e sedes de empresas", "Services and head offices"] };
export const reasonName = (r) => (REASON[r] ? T(...REASON[r]) : null);
export const MACRO = ["Norte", "Nordeste", "Centro-Oeste", "Sudeste", "Sul"];
const MACRO_EN = { Norte: "North", Nordeste: "Northeast", "Centro-Oeste": "Central-West", Sudeste: "Southeast", Sul: "South" };
export const macroName = (m) => T(m, MACRO_EN[m] || m);

// Rates these files give for a place. The panels print the same fields, so both screens always agree.
const RATES = ["income_pc", "unemployment", "informality", "degree_pct", "sewage_pct", "internet_pct", "growth", "ideb_early", "ideb_late", "ideb_high", "child_literacy", "child_literacy_goal",
  "dropout", "dropout_primary", "outage_hours", "outage_times", "outage_hours_all"];
const CLIMATE = ["temp", "warm", "cold", "rain"];
// measure → field of the `services` block; null there (no usable answer) is blank here.
const SERVICES = { water_loss_pct: "water_lost", sewage_treated_pct: "sewage_treated", full_time_pct: "full_time", mobile_4g_pct: "net_4g", mobile_5g_pct: "net_5g" };
/** The publishers' own totals for a state or Brazil: they include the lagoons, withheld cells, the municipality installed in 2025 and votes cast abroad. */
function publishedTotals(o) {
  const out = {}, low = new Set(o.formal_lower || []);
  const put = (k, v, lower = false) => { if (typeof v === "number") out[k] = { v, lower }; };
  put("area_km2", o.area_km2);
  put("formal_total", o.formal_total);
  for (const [k, v] of Object.entries(o.formal_jobs || {})) put(`f_${k}`, v, low.has(k));
  for (const [k, v] of Object.entries(o.survey || {})) put(k, v);
  put("jobs_net", o.jobs_balance?.net);
  for (const k of ["voters", "turnout"]) put(k, o.election?.[k]);
  for (const [k, v] of Object.entries(o.election?.votes || {})) put(`pres_${k}`, v);
  return out;
}

/** Everything that needs no map, so tests can build it from the data files alone. `files` = {world, munis, cities, states, nation}. */
export function createData(files) {
  const { world, munis, cities = [], states = [], nation = {} } = files;
  const table = createTable(munis);
  const all = Array.from({ length: table.n }, (_, i) => i);
  const uf = world.states.map((s) => s.abbr);
  const names = world.counties.map((c) => c.name);
  const stateOf = munis.cols.state;
  const gapNational = table.ratio("gdp", "income_mass", all).v;
  const data = {
    world, table, all, names, uf, stateOf, geoids: world.counties.map((c) => c.geoid), states, nation, cities, gapNational,
    metrics: buildMetrics(table), more: false,
    byState: groupBy(stateOf),
    given: new Map(), // idx array → {metric: value} as published in the data files
    /** The municipalities of several rows as one group. States keep their published totals when added up. */
    union(rows) {
      if (rows.length === 1) return rows[0].idx;
      const idx = [...new Set(rows.flatMap((r) => r.idx))];
      if (idx.length === table.n) return all;
      const pubs = rows.map((r) => table.publishedFor(r.idx));
      if (pubs.length && pubs.every(Boolean)) {
        const keys = Object.keys(pubs[0]).filter((k) => pubs.every((p) => p[k]));
        table.publish(idx, Object.fromEntries(keys.map((k) => [k, { v: pubs.reduce((s, p) => s + p[k].v, 0), lower: pubs.some((p) => p[k].lower) }])));
      }
      return idx;
    },
    /** The value of a measure for a set of municipalities: {v, mark}. */
    value(key, idx) {
      const m = data.metrics.get(key), given = data.given.get(idx)?.[key];
      if (m && (typeof given === "number" || given === null)) return { v: given, mark: "" }; // null: the panels say "no data" too
      return m ? evalCalc(table, m.calc, idx, data) : { v: null, mark: "" };
    },
    addFile(f) {
      table.add(f);
      data.metrics = buildMetrics(table);
      data.more = true;
    },
    fullName: (i) => `${names[i]} (${uf[stateOf[i]]})`,
  };
  const c = munis.cols;
  const regionName = (code) => tx(munis.regions?.[code], "name") ?? (typeof munis.regions?.[code] === "string" ? munis.regions[code] : null);
  const state = (i) => world.states[i];
  const pop = table.col("population");
  const largest = (idx) => idx.reduce((a, b) => ((pop[b] || 0) > (pop[a] || 0) ? b : a));
  const topTier = (idx) => idx.reduce((a, i) => (c.tier[i] != null && (a == null || c.tier[i] < a) ? c.tier[i] : a), null);

  const level = (id, label, noun, rows, extra = {}) => {
    rows.forEach((r, k) => (r.k = k));
    const cache = new Map();
    return {
      id, label, noun, rows, byKey: new Map(rows.map((r) => [r.key, r])),
      column(key) {
        if (!cache.has(key)) {
          const v = new Float64Array(rows.length), mark = new Array(rows.length);
          rows.forEach((r, k) => { const x = data.value(key, r.idx); v[k] = typeof x.v === "number" ? x.v : NaN; mark[k] = x.mark; });
          cache.set(key, { v, mark });
        }
        return cache.get(key);
      },
      ...extra,
    };
  };
  data.levels = {
    states: level("states", T("Estados", "States"), T("estados", "states"), world.states.map((s, i) => ({
      key: s.abbr, code: s.fips, name: s.name, sub: s.abbr, uf: [s.abbr], macro: s.region, tier: null, reason: null, idx: data.byState.get(i) || [], ref: i,
    }))),
    cities: (() => {
      const members = groupBy(c.cbsa);
      return level("cities", T("Cidades", "Cities"), T("cidades", "cities"), cities.map((o) => ({
        key: String(o.id), code: String(o.id), name: o.name, full: o.full, sub: (o.states || []).join("–"), uf: o.states || [],
        macro: world.states.find((s) => s.abbr === o.states?.[0])?.region ?? null, tier: o.tier ?? null,
        reason: o.gap?.flag ? o.gap.reason : null, idx: members.get(String(o.id)) || members.get(o.id) || [], ref: o,
      })).filter((r) => r.idx.length));
    })(),
    regions: level("regions", T("Regiões imediatas", "Immediate regions"), T("regiões imediatas", "immediate regions"), [...groupBy(c.region)].sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1)).map(([code, idx]) => {
      const s = state(stateOf[idx[0]]);
      return { key: String(code), code: String(code), name: regionName(code) ?? T(`Região de ${names[largest(idx)]}`, `${names[largest(idx)]} region`), sub: s.abbr, uf: [s.abbr], macro: s.region, tier: topTier(idx), reason: null, idx, ref: String(code) };
    })),
    munis: level("munis", T("Municípios", "Municipalities"), T("municípios", "municipalities"), names.map((name, i) => {
      const s = state(stateOf[i]);
      return { key: world.counties[i].geoid, code: world.counties[i].geoid, name, sub: s.abbr, uf: [s.abbr], macro: s.region, tier: c.tier[i] ?? null, reason: c.gap_reason?.[i] ?? null, idx: [i], ref: i };
    })),
  };
  // What the files leave blank for a place (Brasília's city has no municipal Fundeb and no result of municipal schools) is blank here too.
  const blank = (o) => ({
    ...Object.fromEntries(["fpm", "fundeb"].filter((k) => o.transfers && o.transfers[k] == null).flatMap((k) => [[k, null], [`${k}_pc`, null]])),
    ...(o.taxes?.municipal && o.taxes.municipal.iptu == null ? Object.fromEntries(["iptu", "iss", "itbi", "own_taxes_pc"].map((k) => [k, null])) : {}), // no usable accounts of the main municipality
    ...(o.amendments && o.amendments.town_halls == null ? { amendments: null, amendments_pc: null } : {}),
    ...Object.fromEntries([["child_literacy", "value"], ["child_literacy_goal", "goal_2030"]].filter(([, f]) => o.child_literacy && o.child_literacy[f] == null).map(([k]) => [k, null])),
  });
  const give = (idx, o, file = o) => data.given.set(idx, { ...Object.fromEntries(RATES.map((k) => [k, o[k]])), ...Object.fromEntries(CLIMATE.map((k) => [k, file.climate?.[k]])),
    ...Object.fromEntries(Object.entries(SERVICES).map(([k, f]) => [k, file.services?.[f]])), ...blank(file) });
  // INEP's own scores and rates, and ANEEL's hours; a city's are a mean of its municipalities, which the table computes and marks "≈".
  const scores = (o) => ({ ...Object.fromEntries(["early", "late", "high"].map((k) => [`ideb_${k}`, o.ideb?.[k]])), child_literacy: o.child_literacy?.value, child_literacy_goal: o.child_literacy?.goal_2030,
    dropout: o.dropout?.secondary, dropout_primary: o.dropout?.primary, ...Object.fromEntries(["hours", "times", "hours_all"].map((k) => [`outage_${k}`, o.outages?.[k]])) });
  const publish = (idx, o) => { if (o) { table.publish(idx, publishedTotals(o)); give(idx, { ...o, ...scores(o) }, o); } };
  publish(all, nation.nation);
  for (const r of data.levels.states.rows) publish(r.idx, states[r.ref]);
  // A city whose main municipality is unknown has no value: its suburbs' would pass for its own.
  const rowAt = new Map(world.counties.map((x, i) => [x.geoid, i]));
  const headless = (id) => Object.fromEntries([["town_payroll", "town_payroll_pc"], ["town_staff", "town_staff_rate"]].filter(([k]) => c[k] && c[k][rowAt.get(String(id))] == null).flatMap((p) => p.map((k) => [k, null])));
  for (const r of data.levels.cities.rows) { give(r.idx, r.ref); Object.assign(data.given.get(r.idx), headless(r.ref.id)); }
  // What newer sources already count apart from the 5,570 columns (Boa Esperança do Norte, MT).
  data.extra = munis.extra || [];
  return data;
}

/** createData() plus the links to the hex map: row → cells, cell → row, fly to a row. */
export async function buildData(app) {
  const munis = app.data.munis?.cols ? app.data.munis : await app.loadData("munis");
  if (!munis?.cols) throw new Error("munis.json");
  const world = app.w.raw;
  const data = createData({ world, munis, cities: app.data.cities || [], states: app.data.states || [], nation: app.data.nation || {} });
  data.app = app;
  const { grid } = app.w;
  const cellsOfMuni = new Map();
  world.county.forEach((m, cell) => {
    if (m < 0 || world.owner[cell] < 0) return;
    if (!cellsOfMuni.has(m)) cellsOfMuni.set(m, []);
    cellsOfMuni.get(m).push(cell);
  });
  // A municipality that leads no hex is shown on the hex of its seat.
  const muniCells = (i) => cellsOfMuni.get(i) || (Number.isInteger(munis.cols.cell[i]) ? [munis.cols.cell[i]] : []);
  const rowOfMuni = {};
  for (const id of ["cities", "regions"]) {
    rowOfMuni[id] = new Array(data.table.n).fill(null);
    for (const r of data.levels[id].rows) for (const i of r.idx) rowOfMuni[id][i] = r;
  }
  const cityOfCell = new Map();
  for (const r of [...data.levels.cities.rows].reverse()) for (const cell of r.ref.footprint || []) cityOfCell.set(cell, r);
  for (const r of data.levels.cities.rows) if (r.ref.cell != null) cityOfCell.set(r.ref.cell, r);

  const flyTo = (cells) => {
    if (!cells.length) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const c of cells) {
      const x = grid.cx(c), y = grid.cy(c);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const m = grid.R * 6;
    frameBox(app, { x0: x0 - m, y0: y0 - m, x1: x1 + m, y1: y1 + m }, { pad: 24, maxScale: 2.4 });
  };
  const link = (id, cellsOf, rowAtCell, open) => Object.assign(data.levels[id], {
    cellsOf, rowAtCell, open,
    focus: (row) => flyTo(cellsOf(row)),
    highlight(rows, { dim = false, ringMax = 30 } = {}) {
      const label = rows.length === 1 ? rows[0].name : "";
      if (id === "states") return { states: new Set(rows.map((r) => r.ref)), dimOthers: dim, label };
      const cells = new Set(rows.flatMap(cellsOf));
      return { cells, cities: id === "cities" && rows.length <= ringMax ? new Set(rows.map((r) => r.key)) : undefined, dimOthers: dim, label };
    },
  });
  const land = (cell) => cell >= 0 && world.owner[cell] >= 0;
  const stateCells = groupBy(world.owner.map((o) => (o >= 0 ? o : null)));
  link("states", (r) => stateCells.get(r.ref) || [], (cell) => (land(cell) ? data.levels.states.rows[world.owner[cell]] : null), (r) => app.selectState(r.ref, { fly: true }));
  link("cities", (r) => (r.ref.footprint?.length ? r.ref.footprint : [r.ref.cell]), (cell) => cityOfCell.get(cell) || null, (r) => app.selectCity(r.ref, { fly: true }));
  link("regions", (r) => r.idx.flatMap((i) => cellsOfMuni.get(i) || []), (cell) => (land(cell) ? rowOfMuni.regions[world.county[cell]] : null), null);
  link("munis", (r) => muniCells(r.ref), (cell) => (land(cell) ? data.levels.munis.rows[world.county[cell]] || null : null), (r) => app.selectMuni?.(r.ref, { fly: true }));
  data.muniHighlight = (list) => ({ cells: new Set(list.flatMap(muniCells)), label: list.length === 1 ? data.fullName(list[0]) : "" });
  data.loadMore = async () => {
    if (data.more) return true;
    const f = await app.loadData(MORE).catch(() => null);
    if (!f?.cols) return false;
    if (!data.more) data.addFile(f);
    return true;
  };
  return data;
}
