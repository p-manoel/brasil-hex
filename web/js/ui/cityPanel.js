import { css } from "../color.js";
import { esc, int } from "../format.js";
import { isCapital } from "../world.js";
import { T, tx } from "../i18n.js";
import { yieldSection, amenities, industries, gdpRow, transferRows, clearingRow, climateSection, futureSection, popLine, growthSpan, cityFull, showPanel, hidePanel } from "./infoPanel.js";
import { safetySection } from "./safety.js";
import { electionSection, mountVotes } from "./election.js";
import { schoolSection } from "./schools.js";
import { taxSection } from "./taxes.js";
import { FEDERAL_DISTRICT, jobsSection, publicMoneySection } from "./cash.js";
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
import { mountPower, powerSection } from "./power.js";
import { mountPayroll, payrollSection, payrollSlot } from "./payroll.js";
import { mountSpending, spendingSection } from "./spending.js";

/** "Capital do país" / "Capital de estado" / "", for a city. */
export const capitalNote = (city) => (isCapital(city) ? T("Capital do país", "National capital") : city.state_capital ? T("Capital de estado", "State capital") : "");
export const capitalMark = (city) => (isCapital(city) ? "★ " : city.state_capital ? "☆ " : "");

/**
 * ctx: {w, nation, munis, loadData, onClose, onPedia, onState(stateIndex), onMuni(index)}
 */
export function openCityPanel(city, ctx) {
  const { w, nation, munis } = ctx;
  const n = nation.nation;
  const owner = city.cell != null ? w.raw.owner[city.cell] : -1;
  const col = css(w.stateColor[owner] || [190, 190, 190]);

  // The city's states as links to their state panels.
  const states = (city.states || [])
    .map((abbr) => ({ abbr, i: w.raw.states.findIndex((s) => s.abbr === abbr) }))
    .map(({ abbr, i }) => (i >= 0 && ctx.onState
      ? `<button class="chip" data-state="${i}" title="${T("Abrir", "Open")} ${esc(w.raw.states[i].name)}">${esc(abbr)}</button>`
      : `<span class="chip">${esc(abbr)}</span>`))
    .join("");

  // Member municipalities, biggest first.
  const members = munis?.loaded ? (city.counties || []).map((g) => munis.index(g)).filter((i) => i >= 0)
    .sort((a, b) => (munis.value("population", b) ?? 0) - (munis.value("population", a) ?? 0)) : [];
  const SHOWN = 12;
  const rows = (list) => list.map((i) => `<button class="city-row" data-muni="${i}"><span class="cr-name">${esc(munis.info(i).name)}</span>
    <span class="cr-pop">${int(munis.value("population", i))}</span><span class="cr-go" aria-hidden="true">›</span></button>`).join("");
  const more = members.length - SHOWN;
  const list = members.length > 1 ? `<div class="city-list">${rows(members.slice(0, SHOWN))}${
    more > 0 ? `<button class="yr-more" data-more>${T(`Mostrar os outros ${more}`, `Show the other ${more}`)}</button>` : ""}</div>` : "";

  const cap = capitalNote(city), tier = tx(city, "tier_name");
  showPanel({
    kind: "city",
    stripe: col,
    title: city.name,
    titleHtml: `${cap ? `<span class="cap" title="${esc(cap)}">${capitalMark(city).trim()}</span> ` : ""}${esc(city.name)}`,
    sub: `${esc([city.counties?.length > 1 ? cityFull(city) : "", cap, tier].filter(Boolean).join(" · "))}${states ? `<div class="chips">${states}</div>` : ""}`,
    headExtra: popLine(city, growthSpan(city, n)),
    sections: [
      { title: T("Rendimentos", "Yields"), html: yieldSection(nation, city) },
      { title: T("Condições de vida", "Living conditions"), html: amenities(city, n) + gdpRow(city) + transferRows(city.transfers, city.population, n) + auditSlot("transfers") + clearingRow(city.clearing, city.area_km2, n) },
      beside("taxes", taxSection(city.taxes, city.population, n, "city")),
      fiscalSection(city.fiscal, city.population, n, "city"),
      beside("cash", publicMoneySection(city, n, "city", { core: city.name, federal: city.id === FEDERAL_DISTRICT })),
      beside("areas", spendingSection("town")),
      beside("town", payrollSection("town")),
      jobsSection(city.jobs_balance, city.population, n),
      servicesSection("water"),
      servicesSection("homes"),
      outageSection(city, n),
      povertySection(city.poverty, n),
      socialSection(city.social, city.population, city.formal_total, n),
      creditSection(city, n),
      foreignSection(city, n),
      exportsSection(city.exports?.exports, city.exports?.year, city.population, n),
      miningSection(city.mining, city.population, city.area_km2, n),
      climateSection(city.climate, n),
      futureSection(city.climate_future, n),
      defenceSection(city.defence),
      schoolSection(city.ideb, n, city.counties?.length > 1 ? "city" : "muni", city.child_literacy),
      dropoutSection(city, n, city.counties?.length > 1 ? "city" : ""),
      servicesSection("schools"),
      healthSection(city.health, city.population, n),
      safetySection(city.safety, city.population, n),
      womenSection(city, n),
      crashSection(city, n),
      beside("works", recordsSection()),
      servicesSection("rules"),
      electionSection(city.election, nation),
      { ...powerSection("council", city.counties?.length > 1 ? city.name : ""), html: powerSection("council").html + payrollSlot("councillor") + auditSlot("council") },
      { title: T("No que as pessoas trabalham", "What people work in"), html: industries(city, nation) },
      list && { title: T(`Municípios · ${members.length}`, `Municipalities · ${members.length}`), html: list },
    ],
    foot: `${T("Fontes", "Sources")}: ${esc(tx(nation, "vintage"))}${nation.gdp_vintage ? `; ${T("PIB", "GDP")}: ${esc(tx(nation, "gdp_vintage"))}` : ""}.
      ${T("×N em verde = a atividade ocupa aqui N vezes a parcela que ocupa no país.", "Green ×N = this industry's share of workers is N× the national share.")}`,
    onClose: ctx.onClose,
    onPedia: ctx.onPedia,
    wire(panel) {
      mountVotes(panel, city.states[0], { kind: "city", id: city.id, name: city.name }, nation, ctx.loadData);
      mountPower(panel, { uf: city.states[0], id: city.id }, ctx.loadData);
      mountRecords(panel, { geoids: city.counties || [], id: city.id }, w.raw.counties, ctx.loadData);
      mountPayroll(panel, { kind: "city", key: city.id, people: city.population, core: city.counties?.length > 1 ? city.name : "" }, n, ctx.loadData);
      mountSpending(panel, { kind: "city", key: city.id, people: city.population, core: city.counties?.length > 1 ? city.name : "" }, n, ctx.loadData);
      mountAudit(panel, { geoids: city.counties?.length ? city.counties : [city.id] }, ctx.loadData, ctx.onCases);
      mountExports(panel, { kind: "place", key: city.id }, ctx.loadData);
      mountServices(panel, { kind: "city", key: city.id, own: city.services, people: city.population, core: city.counties?.length > 1 ? city.name : "" }, n, ctx.loadData);
      panel.querySelectorAll("[data-state]").forEach((b) => (b.onclick = () => ctx.onState(+b.dataset.state)));
      const wireMunis = () => panel.querySelectorAll("[data-muni]").forEach((b) => (b.onclick = () => ctx.onMuni?.(+b.dataset.muni)));
      wireMunis();
      const m = panel.querySelector("[data-more]");
      if (m) m.onclick = () => { m.parentElement.innerHTML = rows(members); wireMunis(); };
    },
  });
}

export const closeCityPanel = hidePanel;
