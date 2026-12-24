// Totals and rates over groups of municipalities. No DOM and no text, so Node tests can use it directly.
//
// table = createTable({munis, more})     columns of munis.json (and munis_more.json once loaded), by key
//   table.sum(keys, idx)       {v, lower}  total; lower = some member is unknown, so v is a lower bound
//   table.ratio(a, b, idx, k)  {v, partial}  sum(a) / sum(b) × k over the members where both are known
//   table.floor(a, b, idx)     {v, lower}  sum of the known a / sum(b): a lower bound when some a is suppressed
//   table.mean(a, by, idx)     {v, partial}  mean weighted by `by`
// idx = array of municipal indices. `keys` may be a list of columns to add. Every v is a number or null, never NaN.
// Rates of a group always come from its numerators and denominators, never from averaging the members' rates.

const list = (x) => (Array.isArray(x) ? x : [x]);
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : NaN);

export function createTable(file) {
  const cols = {}, fields = new Map(), cache = new Map(), published = new WeakMap();
  const table = {
    n: 0, cols, fields,
    /** Add the columns of a file with the shape of munis.json (docs/DATA_CONTRACTS.md). */
    add(f) {
      if (!f?.cols) return table;
      for (const fd of f.fields || []) if (!fields.has(fd.key)) fields.set(fd.key, fd);
      for (const [k, v] of Object.entries(f.cols)) if (!cols[k]) cols[k] = v;
      table.n ||= f.cols.population?.length ?? 0;
      if (!cols.income_mass && cols.income_pc && cols.population) {
        // Residents' yearly income: the denominator of the GDP-to-income ratio.
        cols.income_mass = cols.income_pc.map((v, i) => (v == null || cols.population[i] == null ? null : v * cols.population[i] * 12));
      }
      return table;
    },
    /** Totals IBGE publishes for a group, {column: {v, lower}}: sums over this very `idx` array use them. */
    publish: (idx, totals) => { published.set(idx, totals); },
    publishedFor: (idx) => published.get(idx) || null,
    has: (keys) => list(keys).every((k) => !!cols[k]),
    /** One column, or several added up, as numbers with NaN for unknown. */
    col(keys) {
      const id = list(keys).join("+");
      if (!cache.has(id)) {
        const src = list(keys).map((k) => {
          if (!cols[k]) throw new Error(`no municipal column "${k}"`);
          return cols[k];
        });
        const out = Float64Array.from(src[0], num);
        for (const c of src.slice(1)) for (let i = 0; i < out.length; i++) out[i] += num(c[i]);
        cache.set(id, out);
      }
      return cache.get(id);
    },
    sum(keys, idx) {
      const pub = published.get(idx), ks = list(keys);
      if (pub && ks.some((k) => pub[k])) {
        const parts = ks.map((k) => pub[k] || table.sum(k, idx));
        return parts.some((x) => x.v == null) ? { v: null, lower: false } : { v: parts.reduce((s, x) => s + x.v, 0), lower: parts.some((x) => x.lower) };
      }
      const c = table.col(keys);
      let v = 0, known = 0;
      for (const i of idx) if (c[i] === c[i]) { v += c[i]; known++; }
      return known ? { v, lower: known < idx.length } : { v: null, lower: false };
    },
    ratio(a, b, idx, k = 1) {
      const pub = published.get(idx);
      if (pub && [...list(a), ...list(b)].some((c) => pub[c])) {
        const p = table.sum(a, idx), q = table.sum(b, idx);
        return p.v != null && q.v > 0 ? { v: (p.v / q.v) * k, partial: p.lower || q.lower } : { v: null, partial: false };
      }
      const x = table.col(a), y = table.col(b);
      let p = 0, q = 0, used = 0;
      for (const i of idx) if (x[i] === x[i] && y[i] === y[i]) { p += x[i]; q += y[i]; used++; }
      return q > 0 ? { v: (p / q) * k, partial: used < idx.length } : { v: null, partial: false };
    },
    floor(a, b, idx) {
      const p = table.sum(a, idx), q = table.sum(b, idx);
      // An unknown denominator could push the share either way: no bound can be given.
      return p.v == null || q.v == null || q.lower || !(q.v > 0) ? { v: null, lower: false } : { v: p.v / q.v, lower: p.lower };
    },
    mean(a, by, idx) {
      const x = table.col(a), w = table.col(by);
      let p = 0, q = 0, used = 0;
      for (const i of idx) if (x[i] === x[i] && w[i] === w[i]) { p += x[i] * w[i]; q += w[i]; used++; }
      return q > 0 ? { v: p / q, partial: used < idx.length } : { v: null, partial: false };
    },
  };
  return table.add(file);
}

/** Municipal indices by the value of a column (nulls left out): Map value → [index]. */
export function groupBy(values) {
  const m = new Map();
  values.forEach((v, i) => {
    if (v == null) return;
    if (!m.has(v)) m.set(v, []);
    m.get(v).push(i);
  });
  return m;
}

/** The value of a metric's `calc` (see metrics.js) for one group: {v, mark} with mark "" | "≥" | "≈". */
export function evalCalc(table, calc, idx, ctx = {}) {
  if (calc.num) {
    const r = table.ratio(calc.num, calc.den, idx, calc.k ?? 1);
    return { v: r.v, mark: r.partial && r.v != null ? "≈" : "" };
  }
  if (calc.floor) {
    const r = table.floor(calc.floor, calc.den, idx);
    return { v: r.v, mark: r.lower ? "≥" : "" };
  }
  if (calc.change) {
    const r = table.ratio(calc.change, calc.base, idx);
    return { v: r.v == null ? null : r.v - 1, mark: r.partial && r.v != null ? "≈" : "" };
  }
  if (calc.mean) {
    const r = table.mean(calc.mean, calc.by || "population", idx);
    const approx = idx.length > 1 && calc.approx; // the mean of members' medians is not the group's median
    return { v: r.v, mark: r.v != null && (r.partial || approx) ? "≈" : "" };
  }
  if (calc.gap) {
    const r = table.ratio("gdp", "income_mass", idx);
    return { v: r.v == null ? null : r.v / ctx.gapNational, mark: r.partial && r.v != null ? "≈" : "" };
  }
  if (calc.sum) {
    const r = table.sum(calc.sum, idx);
    return { v: r.v, mark: r.lower && r.v != null ? "≥" : "" };
  }
  if (calc.own) return { v: idx.length === 1 ? table.cols[calc.own]?.[idx[0]] ?? null : null, mark: "" };
  throw new Error("unknown calc");
}
export const calcColumns = (c) => [c.num, c.den, c.floor, c.change, c.base, c.mean, c.mean && (c.by || "population"), c.sum, c.own, c.gap && ["gdp", "income_mass"]].flat().filter(Boolean);

/** Lower case without accents, for searching: "São José" → "sao jose". */
export const fold = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’'´`-]/g, " ").toLowerCase().trim();
