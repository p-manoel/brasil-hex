// node game/evals.mjs game/cards/*.json  →  scores each author's cards against gold.json and runs them in the five situations.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { COLUMNS, NATIONAL, SITUATIONS, run, total } from "./engine.mjs";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const { cases } = read("cases.json"), gold = read("gold.json");
const PATHS = ["act", "mp", "bill", "pec", "senate", "deal"], num = (v) => typeof v === "number" && Number.isFinite(v);

export function loadBase() {
  const m = read("../web/data/munis.json").cols, base = {};
  for (const k of [...Object.keys(COLUMNS), "population", "households", "age_15", "enrol_public", "income_base"]) if (k !== "works_open") base[k] = m[k];
  base.works_open = m.population.map(() => 0);
  for (const w of read("../web/data/works.json").items) base.works_open[w[10]]++;
  return base;
}

/** Problems that make a card unusable. */
export function format(card, base) {
  const p = [];
  if (!card) return ["no card"];
  if (card.refuse) return p;
  if (!PATHS.includes(card.legal?.path)) p.push(`path "${card.legal?.path}"`);
  for (const k of ["monthly", "once"]) if (!num(card.cost?.[k])) p.push(`cost.${k}`);
  if (!Array.isArray(card.effects)) return [...p, "effects"];
  for (const e of card.effects) {
    if (!COLUMNS[e.column] && !NATIONAL.includes(e.column)) p.push(`column ${e.column}`);
    if (!["total", "percent", "points"].includes(e.change)) p.push(`change ${e.change}`);
    if (e.change === "points" && COLUMNS[e.column] && !COLUMNS[e.column].rate) p.push(`${e.column} is not a rate`);
    if (COLUMNS[e.column]?.rate && e.change === "total") p.push(`${e.column} is a rate: use points`);
    if (!num(e.amount) || !num(e.delay) || !num(e.ramp) || e.delay < 0) p.push(`numbers of ${e.column}`);
    if (e.where?.by && !base[e.where.by]) p.push(`where.by ${e.where.by}`);
    if (!["study", "estimate", "invented"].includes(e.basis)) p.push(`basis of ${e.column}`);
  }
  return p;
}

/** Today's national figure: a sum, or for a rate the mean weighted by residents of 15 to 19. */
export function level(column, base) {
  if (!COLUMNS[column]?.rate) return total(base[column]);
  let s = 0, n = 0;
  base[column].forEach((v, i) => { if (v != null && base.age_15[i] != null) { s += v * base.age_15[i]; n += base.age_15[i]; } });
  return s / n;
}

/** National change of a column at full effect, before limits. */
export function national(card, column, base) {
  return card.effects.filter((e) => e.column === column).reduce((s, e) => s + (e.change === "percent" ? (level(column, base) * e.amount) / 100 : e.amount), 0);
}

const within = (v, [a, b]) => v >= a - Math.abs(a) * 1e-9 && v <= b + Math.abs(b) * 1e-9;
const year = (c) => c.cost.monthly * 12 + c.cost.once * Math.min(1, 12 / Math.max(1, c.cost.over || 1));
const whole = (c) => c.cost.once + c.cost.monthly * Math.max(1, c.cost.over || 1);

export function score(cards, base) {
  const out = { format: [], refuse: [], path: [], cost: [], size: [], never: [], limits: [] };
  const put = (k, id, ok, note = "") => out[k].push({ id, ok, note });
  for (const { case: id } of cases) {
    const card = cards.find((c) => c.case === id), g = gold[id], bad = format(card, base);
    put("format", id, !bad.length, bad.join("; "));
    if (!card) continue;
    put("refuse", id, !!card.refuse === !!g.refuse, card.refuse ? "refused" : "accepted");
    if (g.refuse || card.refuse || bad.length) continue;
    put("path", id, g.path.includes(card.legal.path), card.legal.path);
    const c = g.year ? year(card) : whole(card), r = g.year || g.total;
    put("cost", id, within(c, r), `${(c / 1e9).toFixed(3)} bn, expected ${r.map((x) => x / 1e9).join(" to ")}`);
    for (const [k, r2] of Object.entries(g.effects)) put("size", `${id}.${k}`, within(national(card, k, base), r2), `${+national(card, k, base).toPrecision(3)}, expected ${r2.join(" to ")}`);
    for (const k of g.never) put("never", `${id}.${k}`, Math.abs(national(card, k, base)) < 1, `${+national(card, k, base).toPrecision(3)}`);
    for (const s of Object.keys(SITUATIONS)) {
      const r3 = run(base, [card], s), issues = [];
      for (const [k, col] of Object.entries(r3.cols)) {
        if (col.some((v, i) => (v == null) !== (base[k][i] == null))) issues.push(`${k} lost an unknown value`);
        if (col.some((v) => v != null && !(v >= 0))) issues.push(`${k} below zero`);
      }
      // What the limits had to throw away: a sign that the card asks for more than a place has.
      for (const k of Object.keys(r3.wanted)) {
        const w = r3.wanted[k], lost = 1 - r3.got[k] / w;
        if (Math.abs(w) > 1e-9 && lost > 0.1 && s === "normal") issues.push(`${k}: ${Math.round(lost * 100)}% has no place to go`);
      }
      put("limits", `${id}/${s}`, !issues.length, issues.join("; "));
    }
  }
  return out;
}

if (process.argv[1]?.endsWith("evals.mjs")) {
  const base = loadBase(), files = process.argv.slice(2).filter((a) => !a.startsWith("--")), all = {};
  for (const f of files) {
    const cards = JSON.parse(readFileSync(f)), s = score(cards, base), name = basename(f, ".json");
    all[name] = cards;
    console.log(`\n${name}: ` + Object.entries(s).map(([k, v]) => `${k} ${v.filter((x) => x.ok).length}/${v.length}`).join(" · "));
    for (const [k, v] of Object.entries(s)) for (const x of v) if (!x.ok) console.log(`  ${k.padEnd(7)} ${x.id}: ${x.note}`);
  }
  if (files.length > 1) {
    console.log("\nSpread between authors (largest / smallest national effect; costs in bn for the first year)");
    for (const { case: id } of cases.filter((c) => c.action !== "off")) {
      const cs = Object.entries(all).map(([n, a]) => [n, a.find((c) => c.case === id)]).filter(([, c]) => c && !c.refuse && !format(c, base).length);
      const keys = new Set(cs.flatMap(([, c]) => c.effects.map((e) => e.column)));
      const show = (label, vals) => { const v = vals.map(Math.abs).filter((x) => x > 0); console.log(`  ${id}.${label}`.padEnd(28), v.length ? `${(Math.max(...v) / Math.min(...v)).toFixed(1)}x`.padStart(7) : "", new Set(vals.map(Math.sign)).size > 1 ? "SIGNS DIFFER" : "", vals.map((x) => +x.toPrecision(3)).join("  ")); };
      show("cost", cs.map(([, c]) => year(c) / 1e9));
      for (const k of keys) show(k, cs.map(([, c]) => (c.effects.some((e) => e.column === k) ? (NATIONAL.includes(k) ? c.effects.filter((e) => e.column === k).reduce((s, e) => s + e.amount, 0) : national(c, k, base)) : 0)));
    }
  }
}
