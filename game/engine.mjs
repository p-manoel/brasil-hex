// Applies effect cards (game/FORMAT.md) to the country, month by month. Pure arithmetic: no screen, clock, network or chance, so the
// same cards always give the same country. A prototype to test cards written by an AI; the site does not load it.

export const COLUMNS = {
  bolsa_paid: {}, bolsa_familias: { max: "households" }, bolsa_people: { max: "population" }, poor: { max: "income_base" }, very_poor: { max: "poor" },
  pdm_students: { max: "age_15" }, pdm_paid: {}, dropout: { rate: true }, mcmv: {}, mcmv_subsidised: {}, mcmv_pending: {},
  full_time_public: { max: "enrol_public" }, works_open: {},
};
export const NATIONAL = ["popularity", "support", "budget_free"];

// Five countries to try each card in. free: reais a month for new spending; majority: does Congress pass a bill; speed: how fast the state delivers.
export const SITUATIONS = {
  normal: { free: 6e9, majority: true, speed: 1 },
  recession: { free: 2e9, majority: true, speed: 1, shock: { poor: 1.08, very_poor: 1.12 } },
  no_money: { free: 0, majority: true, speed: 1 },
  no_majority: { free: 6e9, majority: false, speed: 1 },
  disaster: { free: 3e9, majority: true, speed: 0.5 },
};

const known = (v) => typeof v === "number" && Number.isFinite(v);
export const total = (col) => col.reduce((s, v) => (known(v) ? s + v : s), 0);

export function start(base, situation = "normal") {
  const s = SITUATIONS[situation], cols = {};
  for (const k of Object.keys(COLUMNS)) cols[k] = base[k].map((v) => (known(v) ? v * (s.shock?.[k] ?? 1) : null));
  return { cols, base, situation: s, national: { popularity: 0, support: 0, budget_free: 0 }, funded: {}, spent: 0 };
}

/** Share of the national change that belongs to each municipality; sums to 1 over those with a known value. */
function shares(state, e) {
  const target = state.cols[e.column], by = e.where?.by ? (state.base[e.where.by] ?? state.cols[e.where.by]) : target;
  const only = e.where?.muni != null ? new Set([].concat(e.where.muni)) : null;
  const w = target.map((v, i) => (known(v) && known(by[i]) && by[i] > 0 && (!only || only.has(i)) ? by[i] : 0)), sum = total(w);
  return sum > 0 ? w.map((x) => x / sum) : w;
}

/** How much of an effect is in force `month` months after the decision, 0 to 1. */
export function progress(e, month, speed = 1) {
  const m = month * speed - e.delay;
  return m <= 0 ? 0 : Math.min(1, m / Math.max(1, e.ramp));
}

export function fundedShare(card, situation) {
  const need = (card.cost?.monthly || 0) + (card.cost?.once || 0) / Math.max(1, card.cost?.over || 1);
  return need <= 0 ? 1 : Math.min(1, situation.free / need);
}

/** Is the measure in force in that month? A bill waits for Congress; an MP starts at once and lapses after four months without a majority. */
export function inForce(card, month, situation) {
  if (card.refuse) return false;
  const path = card.legal.path;
  if (path === "bill") return situation.majority && month > 6;
  if (path === "pec") return situation.majority && month > 12;
  if (path === "mp") return situation.majority || month <= 4;
  return true;
}

/** The country `months` after taking all the decisions in `cards` at once. */
export function run(base, cards, situation = "normal", months = 24) {
  const state = start(base, situation), s = state.situation, add = {};
  let free = s.free;
  // Money goes to the cards in the order of their ids, so the order of the clicks inside a month changes nothing.
  for (const card of [...cards].sort((a, b) => (a.case < b.case ? -1 : 1))) {
    const share = fundedShare(card, { free });
    state.funded[card.case] = share;
    // Money that an MP already spent is not undone when the MP lapses: a one-time cost keeps what happened until then.
    const lapsed = card.legal?.path === "mp" && !s.majority && months > 4 && card.cost.once > 0 && !card.cost.monthly;
    const at = lapsed ? 4 : months;
    if (!inForce(card, at, s)) continue;
    const need = (card.cost?.monthly || 0) + (card.cost?.once || 0) / Math.max(1, card.cost?.over || 1);
    free -= Math.max(0, need * share);
    state.spent += share * ((card.cost?.monthly || 0) * at + (card.cost?.once || 0) * Math.min(1, at / Math.max(1, card.cost?.over || 1)));
    for (const e of card.effects) {
      // Opinion goes on moving, and fading, after a measure lapses.
      if (NATIONAL.includes(e.column)) { state.national[e.column] += e.amount * progress(e, months, s.speed) * share; continue; }
      const p = progress(e, at, s.speed) * share;
      const col = state.cols[e.column], d = (add[e.column] ??= new Float64Array(col.length));
      if (e.change === "total") shares(state, e).forEach((w, i) => { d[i] += w * e.amount * p; });
      else if (e.change === "percent") col.forEach((v, i) => { if (known(v)) d[i] += v * (e.amount / 100) * p; });
      else { // points of a rate, on the national mean; a place moves more where it has more of `by` for each resident
        const by = e.where?.by && state.base[e.where.by], pop = state.base.population;
        const mean = by ? total(by) / total(pop) : 1;
        col.forEach((v, i) => { if (known(v)) d[i] += e.amount * p * (by ? (by[i] ?? 0) / pop[i] / mean : 1); });
      }
    }
  }
  const wanted = {}, got = {};
  for (const [k, d] of Object.entries(add)) {
    const rule = COLUMNS[k], cap = rule.max && (state.cols[rule.max] ?? base[rule.max]);
    const before = state.cols[k];
    const after = before.map((v, i) => (!known(v) ? null : Math.max(0, Math.min(v + d[i], rule.rate ? 100 : known(cap?.[i]) ? Math.max(cap[i], v) : Infinity))));
    wanted[k] = total([...d]);
    got[k] = total(after) - total(before);
    state.cols[k] = after;
  }
  return { ...state, wanted, got };
}
