import { css } from "../color.js";
import { esc, int, popShort } from "../format.js";
import { T, tx } from "../i18n.js";
import { capitalMark } from "./cityPanel.js";
import { yieldSection, amenities, industries, gdpRow, transferRows, clearingRow, climateSection, futureSection, popLine, growthSpan, cityFull, showPanel } from "./infoPanel.js";
import { safetySection } from "./safety.js";
import { electionSection, governorLine, mountVotes } from "./election.js";
import { schoolSection } from "./schools.js";
import { taxSection } from "./taxes.js";
import { jobsSection, publicMoneySection } from "./cash.js";
import { healthSection } from "./health.js";
import { miningSection } from "./mining.js";
import { socialSection } from "./social.js";
import { crashSection, creditSection, dropoutSection, foreignSection, outageSection, womenSection } from "./everyday.js";
import { fiscalSection, povertySection } from "./fiscal.js";
import { exportsSection, mountExports } from "./exports.js";
import { defenceSection } from "./defence.js";
import { auditSlot, beside, mountAudit } from "./audit.js";
import { recordsSection, mountRecords } from "./records.js";
import { mountServices, servicesSection } from "./services.js";
import { mountStateGov, stateGovSection } from "./stateGov.js";
import { mountPower, powerSection } from "./power.js";
import { mountPayroll, payrollSection, payrollSlot } from "./payroll.js";
import { mountSpending, spendingSection } from "./spending.js";

const REGIONS = { Norte: "North", Nordeste: "Northeast", Sudeste: "Southeast", Sul: "South", "Centro-Oeste": "Central-West" };
const withSlot = (section, id) => ({ ...section, html: section.html + payrollSlot(id) }); // a part of payroll.json below the section's own figures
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
      hasEcon && { title: T("Condições de vida", "Living conditions"), html: amenities(st, n) + gdpRow(st) + transferRows(st.transfers, st.population, n, true) + clearingRow(st.clearing, st.area_km2, n) },
      beside("taxes", taxSection(st.taxes, st.population, n, "state")),
      fiscalSection(st.fiscal, st.population, n, "state"),
      beside("cash", publicMoneySection(st, n, "state")),
      beside("areas", spendingSection("government")),
      beside("government", withSlot(stateGovSection("staff", abbr), "government")),
      payrollSection("federal"),
      abbr !== "DF" && spendingSection("towns"),
      abbr !== "DF" && payrollSection("towns"),
      stateGovSection("tools", abbr),
      jobsSection(st.jobs_balance, st.population, n, st.pulse),
      servicesSection("water"),
      servicesSection("homes"),
      outageSection(st, n),
      povertySection(st.poverty, n),
      socialSection(st.social, st.population, st.formal_total, n),
      creditSection(st, n),
      foreignSection(st, n),
      exportsSection(st.exports?.exports, st.exports?.year, st.population, n),
      miningSection(st.mining, st.population, st.area_km2, n),
      climateSection(st.climate, n, "land"),
      futureSection(st.climate_future, n),
      defenceSection(st.defence),
      schoolSection(st.ideb, n, "state", st.child_literacy),
      dropoutSection(st, n),
      servicesSection("schools"),
      healthSection(st.health, st.population, n),
      safetySection(st.safety, st.population, n, st.crime),
      womenSection(st, n),
      crashSection(st, n),
      stateGovSection("police", abbr),
      stateGovSection("prisons", abbr),
      beside("courts", withSlot(stateGovSection("court", abbr), "judges")),
      recordsSection(true),
      servicesSection("rules"),
      electionSection(st.election, nation, governorLine(st.governor)),
      st.governor && powerSection("assembly", abbr),
      powerSection("delegation"),
      powerSection("alignment"),
      payrollSection("mandates"),
      { title: T("Pontos de atenção", "Points of attention"), html: auditSlot("place") },
      st.jobs && { title: T("No que as pessoas trabalham", "What people work in"), html: industries(st, nation, 8) },
      { title: T("Maiores cidades", "Biggest cities"), html: cityRows },
    ],
    foot: `${T("Fontes", "Sources")}: ${esc(tx(nation, "vintage"))}${nation.gdp_vintage ? `; ${T("PIB", "GDP")}: ${esc(tx(nation, "gdp_vintage"))}` : ""}.
      ${T(`Posições entre as ${count} unidades da federação (1 = maior).`, `Ranks are among the ${count} federal units (1 = largest).`)}`,
    onClose: ctx.onClose,
    onPedia: ctx.onPedia,
    wire(panel) {
      mountVotes(panel, abbr, { kind: "state" }, nation, ctx.loadData);
      mountPower(panel, { uf: abbr, governor: st.governor?.party }, ctx.loadData);
      mountRecords(panel, { abbr, fips: String(geo.fips) }, w.raw.counties, ctx.loadData);
      mountPayroll(panel, { kind: "state", key: abbr, people: st.population }, n, ctx.loadData);
      mountSpending(panel, { kind: "state", key: abbr, people: st.population }, n, ctx.loadData);
      mountStateGov(panel, { abbr, people: st.population }, n, ctx.loadData);
      mountAudit(panel, { uf: abbr }, ctx.loadData, ctx.onCases);
      mountExports(panel, { kind: "place", key: abbr }, ctx.loadData);
      mountServices(panel, { kind: "state", key: abbr, own: st.services, people: st.population }, n, ctx.loadData);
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
