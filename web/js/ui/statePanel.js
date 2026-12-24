import { css } from "../color.js";
import { esc, int, popShort } from "../format.js";
import { T, tx } from "../i18n.js";
import { capitalMark } from "./cityPanel.js";
import { yieldSection, amenities, industries, gdpRow, popLine, growthSpan, cityFull, showPanel } from "./infoPanel.js";
import { safetySection } from "./safety.js";
import { electionSection, governorLine, mountVotes } from "./election.js";
import { schoolSection } from "./schools.js";

const REGIONS = { Norte: "North", Nordeste: "Northeast", Sudeste: "Southeast", Sul: "South", "Centro-Oeste": "Central-West" };
export const regionName = (r) => T(r, REGIONS[r]);

/**
 * Opens the panel for state `idx` (index into world.json states / states.json).
 * ctx: {w, nation, munis, states (states.json or null), cities, loadData, onClose, onPedia, onCity(city), onMuni(index)}
 */
export function openStatePanel(idx, ctx) {
  const { w, nation, munis } = ctx;
  const n = nation.nation;
  const geo = w.raw.states[idx] || {};
  const st = ctx.states?.[idx] || { ...geo };
  const name = st.name || geo.name;
  const abbr = st.abbr || geo.abbr || "";
  const count = ctx.states?.length || w.raw.states.length;

  const cities = (ctx.cities || []).filter((c) => (c.states || []).includes(abbr)).slice(0, 8);
  const cityRows = cities.length
    ? `<div class="city-list">${cities
        .map((c) => {
          const multi = (c.states || []).length > 1 ? `<span class="muted"> · ${esc(c.states.join("–"))}</span>` : "";
          return `<button class="city-row" data-city="${esc(c.id)}" title="${esc(cityFull(c))}">
            <span class="cr-name">${capitalMark(c)}${esc(c.name)}${multi}</span>
            <span class="cr-pop">${popShort(c.population)}</span><span class="cr-go" aria-hidden="true">›</span></button>`;
        })
        .join("")}</div>`
    : `<p class="muted">${T("Nenhuma cidade do mapa neste estado.", "No mapped cities in this state.")}</p>`;

  const cap = munis && st.capital ? munis.index(st.capital) : -1;
  const capital = cap >= 0 ? munis.info(cap).name : "";
  const sub = [abbr, geo.region && `${T("Região", "Region:")} ${regionName(geo.region)}`, st.area_km2 && `${int(st.area_km2)} km²`].filter(Boolean).map(esc).join(" · ");
  const hasEcon = st.population != null || st.yields;
  showPanel({
    kind: "state",
    kindLabel: abbr === "DF" ? T("Distrito Federal", "Federal District") : undefined,
    stripe: css(w.stateColor[idx] || [190, 190, 190]),
    title: name,
    sub: `${sub}${capital ? `<div class="chips"><button class="chip" data-muni="${cap}">☆ ${T("Capital", "Capital")}: ${esc(capital)}</button></div>` : ""}`,
    headExtra: hasEcon ? popLine(st, growthSpan(st, n)) : "",
    sections: [
      st.yields && { title: T("Rendimentos e posição", "Yields and rank"), html: yieldSection(nation, st, { ranks: st.ranks, rankOf: count }) },
      hasEcon && { title: T("Condições de vida", "Living conditions"), html: amenities(st, n) + gdpRow(st) },
      schoolSection(st.ideb, n, "state"),
      safetySection(st.safety, st.population, n, st.crime),
      electionSection(st.election, nation, governorLine(st.governor)),
      st.jobs && { title: T("No que as pessoas trabalham", "What people work in"), html: industries(st, nation, 8) },
      { title: T("Maiores cidades", "Biggest cities"), html: cityRows },
    ],
    foot: `${T("Fontes", "Sources")}: ${esc(tx(nation, "vintage"))}${nation.gdp_vintage ? `; ${T("PIB", "GDP")}: ${esc(tx(nation, "gdp_vintage"))}` : ""}.
      ${T(`Posições entre as ${count} unidades da federação (1 = maior).`, `Ranks are among the ${count} federal units (1 = largest).`)}`,
    onClose: ctx.onClose,
    onPedia: ctx.onPedia,
    wire(panel) {
      mountVotes(panel, abbr, { kind: "state" }, nation, ctx.loadData);
      panel.querySelectorAll("[data-city]").forEach((b) => {
        b.onclick = () => {
          const c = ctx.cities.find((x) => x.id === b.dataset.city);
          if (c) ctx.onCity(c);
        };
      });
      panel.querySelectorAll("[data-muni]").forEach((b) => (b.onclick = () => ctx.onMuni?.(+b.dataset.muni)));
    },
  });
}
