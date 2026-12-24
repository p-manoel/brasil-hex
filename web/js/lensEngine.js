// Lens values computed in the browser from the municipal columns (munis.json) and the hex weights (weights.json).
// Definitions: docs/DATA_CONTRACTS.md, "lenses.json". The Python twin is pipeline/build/lenses.py hex_values(), and tests/js/lensEngine.test.mjs
// compares both on tests/fixtures/lens_cases.json.
//
// weights.json: hex cells[h] holds the pairs start[h] .. start[h+1]-1; pair k is municipality muni[k] with a share
// people[k]/65535 of its people and area[k]/65535 of its land. ratio, mean and density split municipalities by people,
// or by land when the formula says w: "area".
//
// Unknown (null) values, the one rule for every kind:
//   · a municipality with a null in any column a formula needs is left out of both sides of that formula;
//   · "largest" compares sums, so there a null only leaves out that one value;
//   · a hex with nothing left to use, or a zero denominator, is null. Never 0.

export const SHARE = 65535;
export const HEX_KM2 = 541.27;

const list = (x) => (Array.isArray(x) ? x : [x]);
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : NaN);

/** Municipal column by key as Float64Array, NaN where unknown. A `col` may also be a ready array of values. */
function column(munis, key) {
  if (Array.isArray(key) || ArrayBuffer.isView(key)) return Float64Array.from(key, num);
  const src = munis.cols[key];
  if (!src) throw new Error(`lens needs the municipal column "${key}", which is not loaded`);
  const cache = (munis._num ??= new Map()); // numeric copies, shared by all lenses
  let c = cache.get(key);
  if (!c || c.src !== src) cache.set(key, (c = { src, v: Float64Array.from(src, num) }));
  return c.v;
}

/** Sum of several columns; NaN where any of them is unknown. */
function addColumns(munis, keys) {
  const cols = list(keys).map((k) => column(munis, k));
  if (cols.length === 1) return cols[0];
  const out = Float64Array.from(cols[0]);
  for (const c of cols.slice(1)) for (let m = 0; m < out.length; m++) out[m] += c[m];
  return out;
}

const orNull = (v) => (Number.isFinite(v) ? v : null);

/** Per hex: f(first pair, end pair) for every hex in the weights table; null for all other cells. */
function perHex(weights, n, f) {
  const out = new Array(n).fill(null);
  const { cells, start } = weights;
  for (let h = 0; h < cells.length; h++) out[cells[h]] = orNull(f(start[h], start[h + 1]));
  return out;
}

function shares(weights, w) {
  if (w !== "people" && w !== "area") throw new Error(`unknown lens weights "${w}"`);
  return weights[w];
}

/** sum(w × a) / sum(w × b), skipping municipalities unknown in either. */
function weightedRatio(weights, n, a, b, w = "people") {
  const { muni } = weights, part = shares(weights, w);
  return perHex(weights, n, (s, e) => {
    let x = 0, y = 0;
    for (let k = s; k < e; k++) {
      const m = muni[k], va = a[m], vb = b[m];
      if (va !== va || vb !== vb) continue;
      x += part[k] * va;
      y += part[k] * vb;
    }
    return y > 0 ? x / y : NaN;
  });
}

const KINDS = {
  ratio({ num: a, den, k = 1, w }, { munis, weights }, n) {
    const v = weightedRatio(weights, n, addColumns(munis, a), addColumns(munis, den), w);
    return k === 1 ? v : v.map((x) => (x == null ? null : x * k));
  },
  change({ col, base }, { munis, weights }, n) {
    return weightedRatio(weights, n, addColumns(munis, col), addColumns(munis, base)).map((x) => (x == null ? null : x - 1));
  },
  mean({ col, by = "population", w }, { munis, weights }, n) {
    const v = column(munis, col), b = column(munis, by);
    return weightedRatio(weights, n, v.map((x, m) => x * b[m]), b.map((x, m) => (v[m] === v[m] ? x : NaN)), w);
  },
  density({ col, w = "people" }, { munis, weights }, n) {
    const v = column(munis, col), { muni } = weights, part = shares(weights, w);
    return perHex(weights, n, (s, e) => {
      let sum = 0, any = false;
      for (let k = s; k < e; k++) {
        const x = v[muni[k]];
        if (x === x) { sum += (x * part[k]) / SHARE; any = true; }
      }
      return any ? sum / HEX_KM2 : NaN;
    });
  },
  largest({ cols }, { munis, weights }, n) {
    const vs = cols.map((c) => column(munis, c)), { muni, people } = weights;
    return perHex(weights, n, (s, e) => {
      let best = NaN, top = 0;
      for (let c = 0; c < vs.length; c++) {
        let sum = 0;
        for (let k = s; k < e; k++) {
          const x = vs[c][muni[k]];
          if (x === x) sum += people[k] * x;
        }
        if (sum > top) { top = sum; best = c; } // ties go to the first column
      }
      return best;
    });
  },
  muni({ col, peopled = false }, { munis, world, weights }, n) {
    const v = column(munis, col), { county, owner } = world;
    const lived = peopled && perHex(weights, n, (s, e) => { let sum = 0; for (let k = s; k < e; k++) sum += weights.people[k]; return sum; });
    const out = new Array(n).fill(null);
    for (let i = 0; i < n; i++) if (owner[i] >= 0 && county[i] >= 0 && (!lived || lived[i] > 0)) out[i] = orNull(v[county[i]]);
    return out;
  },
  cell({ path, k = 1 }, { world }, n) {
    const cols = list(path).map((p) => p.split(".").reduce((o, key) => o?.[key], world));
    cols.forEach((c, j) => { if (!c) throw new Error(`world.json has no column "${list(path)[j]}"`); });
    // cover 0 = the land-use source has no data there (Fernando de Noronha): its pct columns hold 0, which means unknown.
    const needsCover = list(path).some((p) => p.startsWith("pct."));
    const out = new Array(n).fill(null);
    for (let i = 0; i < n; i++) {
      if (world.owner[i] < 0 || (needsCover && world.cover?.[i] === 0)) continue;
      let sum = 0;
      for (const c of cols) sum += num(c[i]);
      out[i] = orNull(sum * k);
    }
    return out;
  },
};

/** The value of every cell for a lens definition (or a bare `calc`): numbers, null = unknown or not Brazilian land. */
export function computeLens(def, { world, weights, munis }) {
  const calc = def.calc || def;
  const kind = KINDS[calc.kind];
  if (!kind) throw new Error(`unknown lens calc "${calc.kind}"`);
  return kind(calc, { world, weights, munis }, world.owner.length);
}

/** Does this formula weigh by residents, so that a hex nobody lives in has no value? */
export const needsPeople = (lens) => !!lens?.calc?.peopled || ["ratio", "mean", "change", "largest"].includes(lens?.calc?.kind) && lens.calc.w !== "area";

const EMPTY = [];
/** Give a lens definition a `values` array that is computed on first use and kept. Lenses that already carry values
 *  (extensions can pass their own) are left alone. Until munis.json and weights.json have arrived (munis.loaded) a lens that needs them has `pending`
 *  true and no values. A category lens with `strength` (a column of percentages) also gets `strengths`: how large the category's
 *  share is, which world.js paints as the strength of the colour. Returns the lens. */
export function attachValues(lens, data) {
  if (lens.values || !lens.calc) return lens;
  let cached = null, strengths = null;
  const pending = () => lens.calc.kind !== "cell" && data.munis.loaded === false;
  Object.defineProperties(lens, {
    pending: { get: pending, configurable: true },
    values: { get: () => cached ?? (pending() ? EMPTY : (cached = computeLens(lens, data))), configurable: true },
    strengths: { get: () => (!lens.strength || pending() ? null : (strengths ??= computeLens({ ...lens.calc, col: lens.strength }, data))), configurable: true },
  });
  return lens;
}

/** [p2, p98] of the known values, for lenses made at run time. Log scales start at the smallest positive value. */
export function autoDomain(values, scale = "linear") {
  const v = values.filter((x) => x != null && (scale !== "log" || x > 0)).sort((a, b) => a - b);
  if (!v.length) return scale === "log" ? [1, 10] : [0, 1];
  const q = (p) => v[Math.round(p * (v.length - 1))];
  const d0 = q(0.02), d1 = q(0.98);
  return d1 > d0 ? [d0, d1] : [d0, scale === "log" ? d0 * 10 : d0 + 1];
}
