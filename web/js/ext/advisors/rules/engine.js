// The advisors' sentences. No model writes them: each rule is a function of real numbers that returns a finding, or
// null when a number it needs is unknown or only a lower bound that would make the comparison unsafe.
//
//   finding = {id, title, html, viz, src: [ids of metrics.js SRC], year, basis, lens, caveat, explore}
//     html    the sentence; <b> marks figures, [data-muni] / [data-uf] mark places the map can show
//     viz     {type: "strip", key}                     the 27 states on one line, for a rate
//             {type: "bars", rows: [{label, v, text, muni?|uf?, me?}]}   {type: "parts", parts: [{label, v, color}]}
//     explore {level, x, y} opens the same measures in the Explorer
// Rules describe and compare. They never name a cause, and never rank religions or colour/race groups.
import { T } from "../../../i18n.js";
import { esc, pct, fixed, int, dollars } from "../../../format.js";
import { placeWords, share, times, reais, words, counted, few } from "../core/grammar.js";

export const MIN_POP = 50000; // rates of smaller municipalities swing with a handful of people
export { T, pct, fixed, int, dollars, share, times, reais, words, counted, few, esc };
export const b = (s) => `<b>${esc(s)}</b>`;

/** What the rules can ask about a scope (a state index, or null for Brazil). */
export function createScope(data, state = null) {
  const s = state == null ? null : data.levels.states.rows[state];
  const idx = s ? s.idx : data.all;
  const cols = data.table.cols;
  const pop = cols.population;
  const c = {
    data, table: data.table, cols, state, br: !s, idx, n: idx.length, abbr: s?.sub ?? null,
    obj: s ? data.states[state] ?? {} : data.nation.nation ?? {}, nat: data.nation.nation ?? {},
    ...placeWords(s ? s.name : T("Brasil", "Brazil"), s?.sub ?? null),
    nSouls: data.table.sum("population", idx).v,
    has: (...keys) => data.table.has(keys),
    /** Measure `key` here and in Brazil: {here, all}, or null unless both are known in full. */
    pair(key) {
      if (!data.metrics.has(key)) return null;
      const h = data.value(key, idx), a = data.value(key, data.all);
      return h.v == null || a.v == null || h.mark === "≥" || a.mark === "≥" ? null : { here: h.v, all: a.v };
    },
    /** Total of a column here and in Brazil, or null if any member is unknown. */
    total(key) {
      if (!data.table.has(key)) return null;
      const h = data.table.sum(key, idx), a = data.table.sum(key, data.all);
      return h.v == null || h.lower || a.lower ? null : { here: h.v, all: a.v, share: a.v ? h.v / a.v : null };
    },
    yearOf: (col) => String(data.table.fields.get(col)?.year ?? ""),
    /** Mean land cover and biome shares over the scope's hexes (`all`: Brazil's), as fractions; approximate at borders. */
    land: (all = false) => landShares(data, all ? null : state),
    biomeTable: () => data.world.tables?.biome || [],
    protectedShare: (all = false) => protectedShares(data, all ? null : state),
    /** Lowest and highest state for a measure, or null if some state is unknown. */
    states(key) {
      if (!data.metrics.has(key)) return null;
      const { v } = data.levels.states.column(key);
      const list = data.levels.states.rows.map((r) => ({ r, v: v[r.k] })).sort((x, y) => x.v - y.v);
      return list.some((x) => Number.isNaN(x.v)) ? null : { lo: list[0], hi: list[list.length - 1] };
    },
    /** Municipalities here with at least `min` people, by a measure, highest first: [{i, v}]. */
    munis(key, min = MIN_POP) {
      const { v } = data.levels.munis.column(key);
      return idx.filter((i) => pop[i] >= min && v[i] === v[i]).map((i) => ({ i, v: v[i] })).sort((x, y) => y.v - x.v || x.i - y.i);
    },
    muni: (i) => `<button type="button" class="adv-place" data-muni="${i}">${esc(!s ? data.fullName(i) : data.names[i] === s.name ? `${s.name} (capital)` : data.names[i])}</button>`,
    uf: (r) => `<button type="button" class="adv-place" data-uf="${r.k}">${esc(r.name)}</button>`,
    stateWords: (r) => placeWords(r.name, r.sub),
  };
  /** "do <button>Paraná</button>": a state inside a sentence, with its preposition ("the", "of", "in"). */
  c.ufWith = (r, w) => c.stateWords(r)[w].replace(r.name, () => c.uf(r));
  return c;
}

function cellsOf(data, state) {
  const m = (data.cellsByState ??= new Map());
  if (!m.has(state)) {
    const list = [];
    data.world.owner.forEach((o, i) => { if (state == null ? o >= 0 : o === state) list.push(i); });
    m.set(state, list);
  }
  return m.get(state);
}
const LAND = ["forest", "open", "pasture", "crop", "mosaic", "wetland", "developed", "bare", "plantation", "loss"];
function landShares(data, state) {
  const { pct: p, biome, cover } = data.world;
  if (!p || !biome || !cover || LAND.some((k) => !p[k])) return null;
  const cells = cellsOf(data, state);
  if (!cells.length) return null;
  const seen = cells.filter((i) => cover[i]); // hexes without land-cover data say nothing about it
  if (!seen.length) return null;
  const out = Object.fromEntries(LAND.map((k) => [k, seen.reduce((s, i) => s + p[k][i], 0) / seen.length / 100]));
  out.biomes = {};
  for (const i of cells) if (biome[i]) out.biomes[biome[i]] = (out.biomes[biome[i]] || 0) + 1 / cells.length;
  return out;
}
/** Shares of the hexes' land in Indigenous Lands and in federal conservation units (protected.json, once loaded). */
function protectedShares(data, state) {
  const p = data.protected?.pct;
  if (!p?.indigenous || !p.uc_integral || !p.uc_sustentavel) return null;
  const cells = cellsOf(data, state);
  const mean = (f) => cells.reduce((s, i) => s + f(i), 0) / cells.length / 100;
  return { indigenous: mean((i) => p.indigenous[i] || 0), uc: mean((i) => Math.min(100, (p.uc_integral[i] || 0) + (p.uc_sustentavel[i] || 0))) };
}

/** "contra 6,1% no país", or that both are the same once rounded. */
export const versus = (p, f) => (f(p.here) === f(p.all) ? T("o mesmo valor do país", "the same as the country") : T(`contra ${f(p.all)} no país`, `against ${f(p.all)} nationally`));

/** Most common rule: a rate here against Brazil's; for Brazil, the national rate and the lowest and highest state. */
export function rateRule({ id, title, key, f = share, sentence, national, src, year, basis, lens, caveat, explore }) {
  return (c) => {
    const p = c.pair(key);
    if (!p) return null;
    const base = { id, title: T(...title), viz: { type: "strip", key }, src, year: typeof year === "function" ? year(c) : year, basis, lens, caveat: caveat && T(...caveat), explore };
    if (!c.br) return { ...base, html: `${sentence(c, b(f(p.here)), p)}${T(",", ",")} ${esc(versus(p, f))}.` };
    const r = c.states(key);
    if (!r) return null;
    return { ...base, html: `${national(c, b(f(p.here)), p)}. ${T("Entre os estados, vai de", "Among states, it ranges from")} ${b(f(r.lo.v))} ${T(`(${c.uf(r.lo.r)}) a`, `(${c.uf(r.lo.r)}) to`)} ${b(f(r.hi.v))} (${c.uf(r.hi.r)}).` };
  };
}

/** The spread between municipalities of 50,000+ people. Needs at least three of them. */
export function rangeRule({ id, title, key, f, what, src, year, basis, lens, caveat, explore }) {
  return (c) => {
    if (!c.data.metrics.has(key)) return null;
    const m = c.munis(key);
    if (m.length < 3) return null;
    const hi = m[0], lo = m[m.length - 1];
    if (f(hi.v) === f(lo.v)) return null;
    return {
      id, title: T(...title), src, year, basis, lens, explore, caveat: caveat && T(...caveat),
      html: T(`Entre os ${int(m.length)} municípios ${c.br ? "do país" : c.of} com 50 mil habitantes ou mais, ${T(...what)} vai de ${b(f(lo.v))} em ${c.muni(lo.i)} a ${b(f(hi.v))} em ${c.muni(hi.i)}.`,
        `Among the ${int(m.length)} municipalities ${c.of} with 50,000 people or more, ${T(...what)} ranges from ${b(f(lo.v))} in ${c.muni(lo.i)} to ${b(f(hi.v))} in ${c.muni(hi.i)}.`),
      viz: { type: "bars", rows: [hi, m[Math.floor(m.length / 2)], lo].map((x, k) => ({ label: c.data.names[x.i], sub: k === 1 ? T("no meio da lista", "middle of the list") : "", v: x.v, text: f(x.v), muni: x.i })) },
    };
  };
}

/** Every sentence states its year: adds the finding's (first) year at the end when the text has none. */
function withYear(f) {
  const y = /\d{4}/.exec(f.year)?.[0];
  return !y || /\b(19|20)\d\d\b/.test(plain(f.html)) ? f.html : f.html.replace(/\.$/, `, ${T("em", "in")} ${y}.`);
}
/** Runs an advisor's rules for a scope. A rule that fails is reported and skipped; the others still show. */
export function findingsFor(rules, scope, max = 6) {
  const out = [];
  for (const rule of rules) {
    try {
      const f = rule(scope);
      if (f) out.push({ ...f, html: withYear(f) });
    } catch (err) {
      console.error("advisor rule failed", err);
    }
  }
  return out.slice(0, max);
}
export const plain = (html) => html.replace(/<[^>]+>/g, "").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
