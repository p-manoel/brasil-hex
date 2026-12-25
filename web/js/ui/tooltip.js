import { esc, fixed, int, pct, popShort, compact, royalty } from "../format.js";
import { formatLensValue } from "./lenses.js";
import { glyph } from "./icon.js";
import { capitalNote } from "./cityPanel.js";
import { FOREIGN } from "../world.js";
import { needsPeople } from "../lensEngine.js";
import { fewCases } from "./safety.js";
import { T, tx } from "../i18n.js";

const el = () => document.getElementById("tooltip");
/** Why a hex has no value in a lens weighted by residents. */
const emptyText = (peopled) => (peopled === false ? T("sem moradores", "no residents") : peopled == null ? T("sem moradores ou quase", "no or almost no residents") : T("sem dados", "no data"));
const nameOf = (table, id) => tx(table.find((t) => t.id === id), "name");

const deathsOf = (id) => (id === "infant_mortality" ? "infant_deaths" : /_deaths$/.test(id) ? id : null); // the column a rate counts
/** Marks a rate of deaths that rests on a handful of cases in all the municipalities of the hex together. */
function unstable(lens, munis, i) {
  const col = deathsOf(lens.id);
  if (!col || lens.values[i] == null || !munis?.loaded) return "";
  const n = munis.inCell(i).reduce((a, m) => a + (munis.value(col, m.index) ?? 0), 0);
  return fewCases(n) ? ` <span class="muted">(${T("poucos casos", "few cases")})</span>` : "";
}

/** Hex tooltip. opts: {lens, munis, showResources, opens: "muni" | "state" (what a click on plain land does here)} */
export function showCellTooltip(mx, my, w, i, { lens = null, munis = null, showResources = true, opens = "muni" } = {}) {
  const raw = w.raw, o = raw.owner[i], wt = w.water[i];
  const lines = [];
  const city = w.cityByCell.get(i);
  if (o >= 0) {
    // The hex's main municipality, then every other one that shares it, largest area here first.
    const list = munis?.inCell(i) || [];
    const top = raw.county[i] >= 0 ? raw.counties[raw.county[i]].name : null;
    const others = list.filter((x) => x.index !== raw.county[i]).map((x) => esc(raw.counties[x.index].name));
    lines.push(`<b>${esc(top || raw.states[o].name)}</b>${top ? `, ${esc(raw.states[o].abbr)}` : ""}`);
    if (others.length) lines.push(`<span class="muted">${T("Também neste hexágono", "Also in this hex")}: ${others.join(", ")}</span>`);
    if (city && city.name !== top) lines.push(`${T("Cidade", "City")}: ${esc(city.name)}`);
  }
  if (wt) {
    const depth = raw.elev[i] < 0 ? ` <span class="muted">· ${int(-raw.elev[i])} m ${T("de profundidade", "deep")}</span>` : "";
    lines.push(`<b>${esc(nameOf(w.tables.water, wt) || T("Água", "Water"))}</b>${depth}`);
  } else if (o >= 0) {
    const biome = w.biome[i] > 0 ? nameOf(w.tables.biome, w.biome[i]) : null;
    const cover = w.cover[i] > 0 ? nameOf(w.tables.cover, w.cover[i]) : null;
    if (biome || cover) lines.push([biome && `${T("Bioma", "Biome")}: ${esc(biome)}`, cover && esc(cover)].filter(Boolean).join(" · "));
    lines.push(`${esc(nameOf(w.tables.relief, w.relief[i]))} · ${int(raw.elev[i])} m${raw.elev_max?.[i] > raw.elev[i] ? ` <span class="muted">(${T("até", "up to")} ${int(raw.elev_max[i])} m)</span>` : ""}`);
    const temp = raw.climate?.temp[i], rain = raw.climate?.rain[i]; // the lens line below already says its own
    const air = [temp != null && lens?.id !== "temperature" && T(`${fixed(temp, 0)}\u00a0°C em média`, `${fixed(temp, 0)}\u00a0°C on average`),
      rain != null && lens?.id !== "rain" && T(`${int(rain)} mm de chuva por ano`, `${int(rain)} mm of rain a year`)].filter(Boolean);
    if (air.length) lines.push(air.join(" · "));
  } else if (o === FOREIGN) {
    lines.push(`<span class="muted">${T("Fora do Brasil (não mapeado)", "Outside Brazil (not mapped)")} · ${int(raw.elev[i])} m</span>`);
  }
  if (lens && o >= 0) lines.push(`${glyph(lens, 13)} ${esc(tx(lens, "name"))}: ${lens.pending ? `<span class="muted">${munis?.failed ? T("não carregou", "did not load") : T("carregando…", "loading…")}</span>` : `<b>${esc(lens.values[i] == null && needsPeople(lens) ? emptyText(munis?.peopled(i)) : formatLensValue(lens, lens.values[i]))}${lens.values[i] != null && lens.strengths ? ` · ${pct(lens.strengths[i] / 100, 0)}` : ""}</b>${unstable(lens, munis, i)}`}`);
  const res = showResources && w.resources?.byCell.get(i);
  if (res) {
    for (const it of res.slice(0, 4)) {
      const t = w.resources.typeById.get(it.type);
      const paid = t.source === "cfem";
      const num = it.value == null ? "" : paid ? royalty(it.value) : Math.abs(it.value) < 1e6 ? int(it.value) : compact(it.value);
      const unit = paid ? "" : tx(t, "unit");
      lines.push(`${glyph(t, 13)} ${esc(tx(it, "name") || tx(t, "name"))}${tx(it, "name") ? ` (${esc(tx(t, "name").toLowerCase())})` : ""}${num ? ` · ${num}${unit ? " " + esc(unit) : ""}` : ""}`);
    }
    if (res.length > 4) lines.push(`<span class="muted">${T(`e mais ${res.length - 4}`, `and ${res.length - 4} more`)}</span>`);
  }
  if (o >= 0) {
    const what = city ? T("a cidade", "the city") : opens === "state" ? esc(raw.states[o].name) : T("o município", "the municipality");
    lines.push(`<span class="muted">${T("Clique para abrir", "Click to open")} ${what}</span>`);
  }
  show(mx, my, lines.join("<br>"));
}

/**
 * A tooltip with ready-made content: a string is HTML (escape any data yourself with format.js esc), {text} is
 * plain text. Used for registered static layers' tooltip(item).
 */
export function showHtmlTooltip(mx, my, content) {
  if (content == null || content === "") return hideTooltip();
  const html = typeof content === "string" ? content : esc(content.text ?? "");
  show(mx, my, html);
}

export function showCityTooltip(mx, my, city) {
  show(mx, my, `<b>${esc(city.name)}</b> <span class="muted">· ${popShort(city.population)} ${T("hab.", "people")}</span><br><span class="muted">${esc([capitalNote(city), tx(city, "tier_name")].filter(Boolean).join(" · "))}</span><br><span class="muted">${T("Clique para abrir a cidade", "Click to open the city")}</span>`);
}

function show(mx, my, html) {
  const t = el();
  t.innerHTML = html;
  t.hidden = false;
  const r = t.getBoundingClientRect();
  t.style.left = Math.max(4, Math.min(window.innerWidth - r.width - 8, mx + 16)) + "px";
  t.style.top = Math.max(4, Math.min(window.innerHeight - r.height - 8, my + 16)) + "px";
}

export function hideTooltip() {
  el().hidden = true;
}
