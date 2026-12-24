// A compact panel for one municipality: its yields, the key indicators against Brazil, and the city, state and other
// municipalities around it. Everything comes from munis.json, so it opens without loading anything; only the mayor arrives later.
import { css } from "../color.js";
import { dollars, esc, fixed, int, pct } from "../format.js";
import { T, tx } from "../i18n.js";
import { capitalMark } from "./cityPanel.js";
import { yieldSection, statRow, popLine, growthSpan, showPanel } from "./infoPanel.js";
import { munisStatus } from "./munisStatus.js";
import { regionName } from "./statePanel.js";
import { safetySection } from "./safety.js";
import { electionSection, mountVotes } from "./election.js";
import { schoolSection } from "./schools.js";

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
 * i: index into world.counties. extra: a munis.json `extra` entry when the panel stands in for a municipality created
 * after the census (its parents hold the numbers).
 * ctx: {w, nation, munis, loadData, onClose, onPedia, onState(idx), onCity(city), onMuni(i)}
 */
export function openMuniPanel(i, ctx, extra = null) {
  const { w, nation, munis } = ctx;
  if (!munis.loaded) return openWaiting(munis.info(i), ctx);
  const m = munis.info(i), v = (k) => munis.value(k, i), n = nation.nation;
  const population = v("population"), pop2010 = v("pop2010");
  const o = {
    population, workers: v("workers"), yields: munis.yields(i), gap: munis.gap(i),
    growth: pop2010 ? population / pop2010 - 1 : null, growth_years: n.growth_years,
  };
  const per = (num, den, k = 1) => { const x = share(v(num), v(den)); return x == null ? null : x * k; };
  const nat = (num, den, k = 1) => { const x = national(munis, num, den); return x == null ? null : x * k; };
  const row = (ic, fb, pt, en, num, den, good, fmt = (x) => pct(x), k = 1) => statRow(ic, fb, T(pt, en), per(num, den, k), nat(num, den, k), fmt, good);

  const chips = [
    m.city ? `<button class="chip" data-city>${icon0(m.city)}${esc(m.city.name)}</button>` : "",
    `<button class="chip" data-state="${m.state}">${esc(m.stateName)}</button>`,
  ].join("");
  const cityLine = !m.city ? T("Fora das cidades mapeadas", "Outside the mapped cities")
    : m.city.counties.length > 1 ? T(`Parte da cidade de ${m.city.name}`, `Part of the city of ${m.city.name}`) : "";
  const st = w.raw.states[m.state], yearOf = (k) => munis.field(k)?.year ?? "";

  // Whoever shares its seat hex.
  const mates = munis.inCell(m.cell).filter((x) => x.index !== i).slice(0, 6);
  const notes = munis.extra.filter((e) => e === extra || (e.parents || []).includes(m.geoid));

  showPanel({
    kind: "muni",
    stripe: css(w.stateColor[m.state] || [190, 190, 190]),
    title: m.name,
    sub: `${[cityLine, `${T("Região", "Region:")} ${regionName(st.region)}`, `${T("IBGE", "IBGE code")} ${m.geoid}`].filter(Boolean).map(esc).join(" · ")}<div class="chips">${chips}</div>`,
    headExtra: `${popLine(o, growthSpan(o, n))}${notes.map((e) => `<p class="gap-note"><b>${esc(e.name)}.</b> ${esc(tx(e, "note"))}</p>`).join("")}`,
    sections: [
      { title: T("Rendimentos", "Yields"), html: yieldSection(nation, o) },
      {
        title: T("Indicadores", "Indicators"),
        html: [
          statRow("l-income", "💵", T("Renda mensal por pessoa", "Monthly income per person"), v("income_pc"), n.income_pc, dollars, true),
          row("y-gold", "💰", "PIB por habitante", "GDP per person", "gdp", "population", null, dollars),
          v("gdp") == null || !population ? "" : `<p class="stat-note">${T(`PIB de ${yearOf("gdp")} dividido pelos moradores do Censo ${yearOf("population")}.`, `${yearOf("gdp")} GDP divided by residents in the ${yearOf("population")} census.`)}</p>`,
          row("l-informality", "🧾", "Trabalho sem previdência", "Uninsured workers", "uninsured_workers", "workers", false),
          row("l-bolsa_familia", "👪", "Bolsa Família por domicílio", "Bolsa Família per household", "bolsa_familias", "households", null),
          row("l-degree", "🎓", "Superior completo (25+)", "University degree (25+)", "degree", "adults25", true),
          row("l-literacy", "📖", "Alfabetização (15+)", "Literacy (15+)", "literate", "pop15", true),
          row("l-sewage", "🚿", "Rede de esgoto", "Sewer network", "sewage", "households", true),
          row("l-internet", "📶", "Internet em casa", "Internet at home", "internet", "households", true),
          row("l-beds", "🏥", "Leitos por mil habitantes", "Hospital beds per 1,000", "beds", "population", true, (x) => fixed(x, 1), 1000),
          statRow("l-age", "🎂", T("Idade mediana", "Median age"), v("median_age"), null, (x) => (x == null ? "–" : `${fixed(x, 0)} ${T("anos", "years")}`), null),
          `<div class="stat-row"><span class="sl">${T("Área", "Area")}</span><span><b>${int(v("area_km2"))} km²</b></span></div>`,
        ].join(""),
      },
      schoolSection({ early: v("ideb_early"), late: v("ideb_late"), high: v("ideb_high") }, n, "muni"),
      safetySection({ violent_deaths: v("violent_deaths"), attempted_killings: v("attempted_killings"), undetermined_deaths: v("undetermined_deaths") }, population, n),
      electionSection({ voters: v("voters"), turnout: v("turnout"), votes: Object.fromEntries((nation.candidates || []).map((c) => [c.number, v(`pres_${c.number}`)])) }, nation),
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
