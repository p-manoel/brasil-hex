// The 5,570 municipalities: munis.json (one array per column, in world.counties order) with the look-ups the map and
// the panels need. createMunis() returns the object at once, able to name places (from world.json); fill() adds the
// file's columns when munis.json and weights.json arrive, after the first frame, and sets `loaded`. munis_more.json folds
// into the same object through merge().
import { computeLens, attachValues, autoDomain } from "./lensEngine.js";
import { tx } from "./i18n.js";

export const GAP_FLAG = 2; // GDP this many times what the residents' income suggests is explained next to Gold

/** weights: an object to be filled with weights.json by fill(). */
export function createMunis({ world, weights, cities }) {
  const munis = { loaded: false, fields: [], cols: {}, extra: [] };
  const cityOf = new Map(cities.flatMap((c) => (c.counties || []).map((g) => [g, c])));
  const stateOf = new Map(world.states.map((s, i) => [s.fips, i]));
  const byGeoid = new Map(world.counties.map((c, i) => [c.geoid, i]));
  const slot = new Map();
  munis.byKey = new Map();
  Object.assign(munis, {
    fill(file, weightsFile) {
      Object.assign(munis, file, { extra: file.extra || [] });
      Object.assign(weights, weightsFile);
      munis.byKey = new Map(munis.fields.map((f) => [f.key, f]));
      weights.cells.forEach((c, h) => slot.set(c, h));
      munis.loaded = true;
    },
    /** Column description ({key, label, format, unit, year, source...}) or undefined. */
    field: (key) => munis.byKey.get(key),
    /** Index of a 7-digit IBGE code, or -1. */
    index: (geoid) => byGeoid.get(String(geoid)) ?? -1,
    /** {index, extra} for a code, also one of a municipality newer than the census (`extra`, shown by its parent), or null. */
    resolve(geoid) {
      const i = munis.index(geoid);
      if (i >= 0) return { index: i, extra: null };
      const extra = munis.extra.find((e) => e.geoid === String(geoid));
      const parent = extra ? munis.index(extra.parents?.[0]) : -1;
      return parent >= 0 ? { index: parent, extra } : null;
    },
    value: (key, i) => munis.cols[key]?.[i] ?? null,
    /** Who and where municipality i is. */
    info(i) {
      const c = world.counties[i];
      if (!c) return null;
      const s = stateOf.get(c.geoid.slice(0, 2)), st = world.states[s];
      return { index: i, geoid: c.geoid, name: c.name, state: s, abbr: st.abbr, stateName: st.name, cell: munis.value("cell", i), city: cityOf.get(c.geoid) || null };
    },
    /** The municipalities on a hex, largest area first: [{index, km2}]. Those squeezed in without area come last. */
    inCell(cell) {
      const h = slot.get(cell);
      if (h == null) return [];
      const out = [];
      for (let k = weights.start[h]; k < weights.start[h + 1]; k++) {
        const m = weights.muni[k];
        out.push({ index: m, km2: (weights.area[k] / 65535) * (munis.cols.area_km2[m] ?? 0) });
      }
      const top = world.county[cell];
      return out.sort((a, b) => (b.index === top) - (a.index === top) || b.km2 - a.km2);
    },
    /**
     * Residents of a hex: true, false (none), or null when the shares are too coarse to tell. A share is a whole number
     * of 1/65535 of the municipality, so in one of over 65,535 people a share of 0 can still hide a few residents.
     */
    peopled(cell) {
      const h = slot.get(cell);
      if (h == null) return null;
      let hidden = 0;
      for (let k = weights.start[h]; k < weights.start[h + 1]; k++) {
        if (weights.people[k] > 0) return true;
        hidden += (munis.cols.population[weights.muni[k]] ?? 0) / 65535;
      }
      return hidden < 1 ? false : null;
    },
    /** Municipal yields in the shape cities and states use. */
    yields: (i) => Object.fromEntries(["food", "production", "gold", "science", "culture", "faith"].map((k) => [k, munis.value(`y_${k}`, i)])),
    /** {ratio, flag, reason}: the same shape as city.gap and state.gap. */
    gap(i) {
      const ratio = munis.value("gap", i);
      return ratio == null ? null : { ratio, flag: ratio >= GAP_FLAG, reason: munis.value("gap_reason", i) };
    },
    /** Fold munis_more.json (same shape) into this object. */
    merge(more) {
      if (!more?.cols || munis.merged) return;
      Object.assign(munis.cols, more.cols);
      for (const f of more.fields || []) if (!munis.byKey.has(f.key)) { munis.byKey.set(f.key, f); munis.fields.push(f); }
      munis.merged = true;
    },
  });
  return munis;
}

const RAMP = ["#1b1035", "#4b2377", "#9a3b8a", "#e0645e", "#f9b24a", "#fff3a8"];

/** Lens tools for extensions (app.computeLens, app.makeLens). */
export function lensTools(data) {
  const compute = (calc) => computeLens(calc, data);
  /**
   * A lens object ready for app.setLens(), from a calc (docs/DATA_CONTRACTS.md, "lenses.json") or just a municipal column:
   *   makeLens({ col: "beds" })                       sums → per km²; means → weighted by people; the rest → the hex's main municipality
   *   makeLens({ name, format, unit, ramp, scale, domain, calc: { kind: "ratio", num: "j_arts", den: "workers" } })
   * Anything not given comes from the column's description; the domain is p2 to p98 of the values.
   */
  const make = (spec) => {
    const key = spec.col ?? spec.calc?.col ?? null;
    const f = (typeof key === "string" && data.munis.field(key)) || {};
    const calc = spec.calc || (f.agg === "sum" ? { kind: "density", col: key }
      : f.agg === "mean" ? { kind: "mean", col: key, by: "population" } : { kind: "muni", col: key });
    const lens = attachValues({
      id: spec.id || `x-${JSON.stringify(calc)}`, group: "custom", name: tx(f, "label") || key, icon: null, emoji: "•", unit: tx(f, "unit") || "",
      format: calc.kind === "density" ? "float" : f.format || "float", scale: calc.kind === "density" ? "log" : "linear", ramp: RAMP, higher_is: "neutral",
      source: f.source, year: f.year, description: tx(f, "description") || "", ...spec, calc,
    }, data);
    lens.domain ||= autoDomain(lens.values, lens.scale);
    return lens;
  };
  return { compute, make };
}
