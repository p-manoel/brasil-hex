// A compact panel for one municipality: its yields, the key indicators against Brazil, and the city, state and other
// municipalities around it. Everything comes from munis.json, so it opens without loading anything; only the mayor arrives later.
import { css } from "../color.js";
import { dollars, esc, fixed, int, pct } from "../format.js";
import { T, tx } from "../i18n.js";
import { capitalMark } from "./cityPanel.js";
import { yieldSection, statRow, transferRows, clearingRow, climateSection, futureSection, popLine, growthSpan, showPanel } from "./infoPanel.js";
import { munisStatus } from "./munisStatus.js";
import { regionName } from "./statePanel.js";
import { safetySection } from "./safety.js";
import { electionSection, mountVotes } from "./election.js";
import { schoolSection } from "./schools.js";
import { taxSection } from "./taxes.js";
import { FEDERAL_DISTRICT, GRADES, jobsSection, publicMoneySection } from "./cash.js";
import { healthSection } from "./health.js";
import { miningSection } from "./mining.js";
import { socialSection } from "./social.js";
import { crashSection, creditSection, dropoutSection, foreignSection, muniBlocks, outageSection, womenSection } from "./everyday.js";
import { fiscalSection, povertySection } from "./fiscal.js";
import { exportsSection, mountExports } from "./exports.js";
import { defenceSection } from "./defence.js";
import { auditSlot, beside, mountAudit } from "./audit.js";
import { recordsSection, mountRecords } from "./records.js";
import { mountServices, servicesSection } from "./services.js";
import { mountPower, powerSection } from "./power.js";
import { mountPayroll, payrollSection, payrollSlot } from "./payroll.js";
import { mountSpending, spendingSection } from "./spending.js";

const share = (a, b) => (a != null && b > 0 ? a / b : null);

/** National figure for a ratio of two municipal columns: sum ÷ sum over the municipalities that have both. */
const natCache = new Map();
function national(munis, num, den) {
  const key = `${num}/${den}`;
  if (!natCache.has(key)) {
    const a = munis.cols[num], b = munis.cols[den];
    let x = 0, y = 0;
    if (a && b) for (let i = 0; i < a.length; i++) if (a[i] != null && b[i] != null) { x += a[i]; y += b[i]; }
    natCache.set(key, y > 0 ? x / y : null);
  }
  return natCache.get(key);
}

/**
 * i: index into world.counties. extra: a munis.json `extra` entry when the panel is of a municipality created after the
 * census: it then shows the entry's own `values`, "no data" where there are none, and never the figures of its parent i.
 * ctx: {w, nation, munis, loadData, onClose, onPedia, onState(idx), onCity(city), onMuni(i)}
 */
export function openMuniPanel(i, ctx, extra = null) {
  const { w, nation, munis } = ctx;
  if (!munis.loaded) return openWaiting(munis.info(i), ctx);
  const m = extra ? { ...munis.info(i), geoid: extra.geoid, name: extra.name, city: null } : munis.info(i);
  const v = extra ? (k) => extra.values?.[k] ?? null : (k) => munis.value(k, i), n = nation.nation;
  const population = v("population"), pop2010 = v("pop2010");
  const o = {
    population, workers: v("workers"), yields: extra ? null : munis.yields(i), gap: extra ? null : munis.gap(i),
    growth: pop2010 ? population / pop2010 - 1 : null, growth_years: n.growth_years,
  };
  const blocks = muniBlocks(v);
  const pc = (k) => (v(k) == null ? null : v(k) / 100);
  const per = (num, den, k = 1) => { const x = share(v(num), v(den)); return x == null ? null : x * k; };
  const nat = (num, den, k = 1) => { const x = national(munis, num, den); return x == null ? null : x * k; };
  const row = (ic, fb, pt, en, num, den, good, fmt = (x) => pct(x), k = 1) => statRow(ic, fb, T(pt, en), per(num, den, k), nat(num, den, k), fmt, good);

  const chips = [
    m.city ? `<button class="chip" data-city>${icon0(m.city)}${esc(m.city.name)}</button>` : "",
    `<button class="chip" data-state="${m.state}">${esc(m.stateName)}</button>`,
  ].join("");
  const cityLine = extra ? T("Município novo", "New municipality") : !m.city ? T("Fora das cidades mapeadas", "Outside the mapped cities")
    : m.city.counties.length > 1 ? T(`Parte da cidade de ${m.city.name}`, `Part of the city of ${m.city.name}`) : "";
  const st = w.raw.states[m.state], yearOf = (k) => munis.field(k)?.year ?? "";

  // Whoever shares its seat hex.
  const mates = extra ? [] : munis.inCell(m.cell).filter((x) => x.index !== i).slice(0, 6);
  const parents = extra ? extra.parents.map((g) => munis.index(g)).filter((x) => x >= 0) : [];
  const notes = munis.extra.filter((e) => e === extra || (e.parents || []).includes(m.geoid));

  showPanel({
    kind: "muni",
    stripe: css(w.stateColor[m.state] || [190, 190, 190]),
    title: m.name,
    sub: `${[cityLine, `${T("Região", "Region:")} ${regionName(st.region)}`, `${T("IBGE", "IBGE code")} ${m.geoid}`].filter(Boolean).map(esc).join(" · ")}<div class="chips">${chips}</div>`,
    headExtra: `${extra ? "" : popLine(o, growthSpan(o, n))}${notes.map((e) => `<p class="gap-note"><b>${esc(e.name)}.</b> ${esc(tx(e, "note"))}</p>`).join("")}`,
    sections: [
      !extra && { title: T("Rendimentos", "Yields"), html: yieldSection(nation, o) },
      parents.length && { title: T("Municípios de origem", "Municipalities it came from"), html: `<div class="chips">${parents.map((x) => `<button class="chip" data-muni="${x}">${esc(munis.info(x).name)}</button>`).join("")}</div>` },
      {
        title: T("Indicadores", "Indicators"),
        html: [
          statRow("l-income", "💵", T("Renda mensal por pessoa", "Monthly income per person"), v("income_pc"), n.income_pc, dollars, true),
          row("y-gold", "💰", "PIB por habitante", "GDP per person", "gdp", "population", null, dollars),
          v("gdp") == null || !population ? "" : `<p class="stat-note">${T(`PIB de ${yearOf("gdp")} dividido pelos moradores do Censo ${yearOf("population")}.`, `${yearOf("gdp")} GDP divided by residents in the ${yearOf("population")} census.`)}</p>`,
          transferRows({ fpm: v("fpm"), fundeb: v("fundeb") }, population, n, false, !extra), auditSlot("transfers"),
          row("l-informality", "🧾", "Trabalho sem previdência", "Uninsured workers", "uninsured_workers", "workers", false),
          row("l-bolsa_familia", "👪", "Bolsa Família por domicílio", "Bolsa Família per household", "bolsa_familias", "households", null),
          row("l-degree", "🎓", "Superior completo (25+)", "University degree (25+)", "degree", "adults25", true),
          row("l-literacy", "📖", "Alfabetização (15+)", "Literacy (15+)", "literate", "pop15", true),
          row("l-sewage", "🚿", "Rede de esgoto (Censo 2022)", "Sewer network (2022 census)", "sewage", "households", true),
          row("l-internet", "📶", "Internet em casa", "Internet at home", "internet", "households", true),
          statRow("l-age", "🎂", T("Idade mediana", "Median age"), v("median_age"), null, (x) => (x == null ? "–" : `${fixed(x, 0)} ${T("anos", "years")}`), null),
          extra ? "" : `<div class="stat-row"><span class="sl">${T("Área", "Area")}</span><span><b>${int(v("area_km2"))} km²</b></span></div>`,
          clearingRow({ km2: v("cleared") }, v("area_km2"), n),
        ].join(""),
      },
      beside("taxes", taxSection({ municipal: { iptu: v("iptu"), iss: v("iss"), itbi: v("itbi"), covers: [v("iptu") == null ? 0 : 1, 1], population }, federal: { total: v("federal_tax") } }, population, n, "muni")),
      fiscalSection({
        year: n.fiscal?.year, inss_year: n.fiscal?.inss_year, received: v("federal_money"), paid: v("federal_tax"),
        federal_town: v("federal_town"), inss_paid: v("inss_paid"), bolsa_paid: v("bolsa_paid"),
      }, population, n, "muni"),
      beside("cash", publicMoneySection({
        credit: { year: n.credit?.year, grade: GRADES[v("credit_grade")] ?? null, debt: share(v("town_debt"), v("town_revenue")), spend: pc("spend_share"), cash: pc("cash_share") },
        amendments: { year: n.amendments?.year, town_halls: v("amendments"), population },
      }, n, "muni", { federal: m.geoid === FEDERAL_DISTRICT })),
      beside("areas", spendingSection("town")),
      beside("town", payrollSection("town")),
      jobsSection({ months: n.jobs_balance?.months, net: v("jobs_net") }, population, n),
      servicesSection("water"),
      servicesSection("homes"),
      outageSection(blocks, n),
      povertySection({ poor: v("poor"), very_poor: v("very_poor"), income_base: v("income_base") }, n),
      socialSection({ ...Object.fromEntries(["bolsa_familias", "bolsa_people", "bpc", "pdm_students", "pdm_paid", "mcmv", "mcmv_subsidised", "mcmv_pending", "households"].map((k) => [k, v(k)])), young: v("age_15") }, population, v("formal_total"), n),
      creditSection(blocks, n),
      foreignSection(blocks, n),
      exportsSection(v("exports"), n.exports?.year, population, n),
      miningSection({ royalties: v("royalties"), garimpo_ha: v("garimpo_ha"), mined_ha: v("mined_ha") }, population, v("area_km2"), n),
      climateSection({ temp: v("temp"), warm: v("warm"), cold: v("cold"), rain: v("rain") }, n),
      futureSection(Object.fromEntries(["temp", "warm", "rain", "dry", "agree"].map((k) => [k, v(`future_${k}`)])), n),
      defenceSection(v("defence") == null ? null : { category: v("defence"), units: v("units") }),
      schoolSection({ early: v("ideb_early"), late: v("ideb_late"), high: v("ideb_high") }, n, "muni", { value: v("child_literacy"), goal_2030: v("child_literacy_goal") }),
      dropoutSection(blocks, n),
      servicesSection("schools"),
      healthSection({ births: v("births"), infant_deaths: v("infant_deaths"), doctors: v("doctors"), dengue: { 2024: v("dengue_2024"), 2025: v("dengue_2025") } }, population, n,
        row("l-beds", "🏥", "Leitos por mil habitantes", "Hospital beds per 1,000", "beds", "population", true, (x) => fixed(x, 1), 1000)),
      safetySection({ violent_deaths: v("violent_deaths"), attempted_killings: v("attempted_killings"), undetermined_deaths: v("undetermined_deaths"), transport_deaths: v("transport_deaths") }, population, n),
      womenSection(blocks, n),
      crashSection(blocks, n),
      !extra && beside("works", recordsSection()),
      servicesSection("rules"),
      electionSection({ voters: v("voters"), turnout: v("turnout"), votes: Object.fromEntries((nation.candidates || []).map((c) => [c.number, v(`pres_${c.number}`)])) }, nation),
      { ...powerSection("council"), html: powerSection("council").html + payrollSlot("councillor") + auditSlot("council") },
      mates.length && {
        title: T("No mesmo hexágono", "On the same hex"),
        html: `<div class="chips">${mates.map((x) => `<button class="chip" data-muni="${x.index}">${esc(munis.info(x.index).name)}</button>`).join("")}</div>`,
      },
    ],
    foot: `${T("Fontes", "Sources")}: ${esc(tx(munis, "vintage"))}.`,
    onClose: ctx.onClose,
    onPedia: ctx.onPedia,
    wire(panel) {
      mountVotes(panel, st.abbr, { kind: "muni", id: m.geoid, name: m.name }, nation, ctx.loadData);
      mountPower(panel, { uf: st.abbr, id: m.geoid }, ctx.loadData);
      mountRecords(panel, { geoids: [m.geoid], id: m.geoid }, w.raw.counties, ctx.loadData);
      const own = {
        water_lost: per("water_lost", "water_in"), sewage_treated: per("sewage_treated", "water_used"), full_time: per("full_time_public", "enrol_public"),
        net_4g: per("net_4g", "population"), net_5g: per("net_5g", "population"),
      };
      mountPayroll(panel, { kind: "muni", i, geoid: m.geoid, extra: extra?.geoid, people: population }, n, ctx.loadData);
      mountSpending(panel, { kind: "muni", i, geoid: m.geoid, extra: extra?.geoid, people: population }, n, ctx.loadData);
      mountAudit(panel, { geoids: [m.geoid] }, ctx.loadData, ctx.onCases);
      mountExports(panel, { kind: "muni", key: m.geoid }, ctx.loadData);
      mountServices(panel, { kind: "muni", i, extra: extra?.geoid, own, people: population }, n, ctx.loadData);
      panel.querySelector("[data-city]")?.addEventListener("click", () => ctx.onCity(m.city));
      panel.querySelectorAll("[data-state]").forEach((b) => (b.onclick = () => ctx.onState(+b.dataset.state)));
      panel.querySelectorAll("[data-muni]").forEach((b) => (b.onclick = () => ctx.onMuni(+b.dataset.muni)));
    },
  });
}

/** Until munis.json has arrived (main.js opens the panel again then, or when it fails). */
const openWaiting = (m, ctx) => showPanel({
  kind: "muni", stripe: css(ctx.w.stateColor[m.state] || [190, 190, 190]), title: m.name, sub: esc(m.stateName),
  sections: [{ title: "", html: `<p class="muted">${munisStatus(ctx.munis)}</p>` }], foot: "", onClose: ctx.onClose, onPedia: ctx.onPedia,
});

const icon0 = (city) => capitalMark(city) || `${T("Cidade", "City")}: `;
