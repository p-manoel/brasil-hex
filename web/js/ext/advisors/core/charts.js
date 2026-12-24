// The small charts inside findings, as HTML. Places carry data-uf / data-muni, which the advisor view links to the map.
//   vizHtml(viz, scope)   {type: "strip" | "bars" | "parts", ...} (see rules/engine.js)
//   barRows(rows)         [{label, sub?, v, text, uf?, muni?, me?}]
import { T } from "../../../i18n.js";
import { esc } from "../../../format.js";
import { fmtValue, fmtAxis } from "./fmt.js";

const place = (r) => (r.muni != null ? ` data-muni="${r.muni}"` : r.uf != null ? ` data-uf="${r.uf}"` : "");

/** Bars from zero. A row that is a place is a button; "me" marks the scope's own row. */
export function barRows(rows) {
  const max = Math.max(...rows.map((r) => r.v || 0), 0) || 1;
  return `<div class="adv-vbars">${rows.map((r) => {
    const tag = place(r) ? "button" : "div";
    return `<${tag}${tag === "button" ? ' type="button"' : ""} class="vb${r.me ? " me" : ""}"${place(r)}><span class="l">${esc(r.label)}${r.sub ? ` <small>${esc(r.sub)}</small>` : ""}</span><span class="t"><i style="width:${(Math.max(0, (r.v || 0) / max) * 100).toFixed(1)}%"></i></span><b>${esc(r.text)}</b></${tag}>`;
  }).join("")}</div>`;
}

/** The 27 states as dots on one axis, with Brazil's value as a line and the scope's state picked out. */
function strip(key, scope) {
  const { data, state } = scope;
  const m = data.metrics.get(key), level = data.levels.states;
  const { v } = level.column(key), br = data.value(key, data.all).v;
  const known = [...v].filter((x) => x === x);
  if (!m || known.length < 2 || br == null) return "";
  const lo = Math.min(...known), hi = Math.max(...known);
  const at = (x) => (hi > lo ? ((x - lo) / (hi - lo)) * 100 : 50).toFixed(2);
  const dots = level.rows.filter((r) => v[r.k] === v[r.k]).map((r) => `<i class="d${r.k === state ? " me" : ""}" data-uf="${r.k}" style="left:${at(v[r.k])}%" title="${esc(`${r.name}: ${fmtValue(m, v[r.k])}`)}"></i>`).join("");
  const me = state != null ? `${level.rows[state].name} ${fmtValue(m, v[state])}; ` : "";
  return `<div class="adv-strip" role="img" aria-label="${esc(`${m.label}: ${me}${T("Brasil", "Brazil")} ${fmtValue(m, br)}; ${T("estados de", "states from")} ${fmtValue(m, lo)} ${T("a", "to")} ${fmtValue(m, hi)}`)}">
    <div class="track"><span class="br" style="left:${at(br)}%"><em>${T("Brasil", "Brazil")}</em></span>${dots}</div>
    <div class="ends" aria-hidden="true"><span>${esc(fmtAxis(m, lo))}</span><span>${T("cada ponto é um estado", "each dot is a state")}</span><span>${esc(fmtAxis(m, hi))}</span></div></div>`;
}

/** Parts of a whole: one bar plus a legend that spells out every value. */
function parts(list) {
  const text = (p) => fmtValue({ format: "pct" }, p.v);
  return `<div class="adv-parts"><div class="bar" aria-hidden="true">${list.filter((p) => p.v > 0.002).map((p) => `<i style="flex:${p.v.toFixed(4)} 1 0;background:${p.color}" title="${esc(`${p.label}: ${text(p)}`)}"></i>`).join("")}</div>
    <ul>${list.map((p) => `<li><i style="background:${p.color}"></i>${esc(p.label)} <b>${text(p)}</b></li>`).join("")}</ul></div>`;
}

export const vizHtml = (viz, scope) => (!viz ? "" : viz.type === "strip" ? strip(viz.key, scope) : viz.type === "parts" ? parts(viz.parts) : barRows(viz.rows));
