// The city screen: a docked dashboard (a bottom sheet on phones) with the header, Moradores (figure rows and member
// municipalities), Distritos, Economia, Escolas, Saúde, Segurança, Desastres e obras, Eleições, Emprego (residents' jobs and formal jobs, apart), Recursos and Comparar.
// Plain HTML strings; render(el, model, handlers) fills `el`. citizens.json, districts.json and munis.json load on
// demand (h.loadData) and fill their sections when they arrive.
import { T, tx } from "../../i18n.js";
import { compact, dollars, esc, int, money, pct, popShort, signedPct, yieldValue } from "../../format.js";
import { icon, glyph } from "../../ui/icon.js";
import { yieldIcon } from "../../yieldIcons.js";
import { css } from "../../color.js";
import { isCapital } from "../../world.js";
import { cityFull, transferRows, clearingRow, climateSection, futureSection } from "../../ui/infoPanel.js";
import { safetySection } from "../../ui/safety.js";
import { electionSection, mountVotes } from "../../ui/election.js";
import { mountPower, powerSection } from "../../ui/power.js";
import { mountPayroll, payrollSection, payrollSlot } from "../../ui/payroll.js";
import { mountSpending, spendingSection } from "../../ui/spending.js";
import { schoolSection } from "../../ui/schools.js";
import { taxSection } from "../../ui/taxes.js";
import { FEDERAL_DISTRICT, jobsSection, publicMoneySection } from "../../ui/cash.js";
import { healthSection } from "../../ui/health.js";
import { miningSection } from "../../ui/mining.js";
import { fiscalSection, povertySection } from "../../ui/fiscal.js";
import { socialSection } from "../../ui/social.js";
import { crashSection, creditSection, dropoutSection, foreignSection, outageSection, womenSection } from "../../ui/everyday.js";
import { exportsSection, mountExports } from "../../ui/exports.js";
import { defenceSection } from "../../ui/defence.js";
import { auditSlot, mountAudit } from "../../ui/audit.js";
import { recordsSection, mountRecords } from "../../ui/records.js";
import { mountServices, servicesSection } from "../../ui/services.js";
import { rankCount, resourceValue, jobSections, memberRows, LAND } from "./model.js";
import { citizensHtml, mountCitizens } from "./citizens.js";
import { badgeHtml, districtsHtml, mapDistricts } from "./districts.js";
import { noData, share, source, tierWords, times, val } from "./text.js";

const TABS = [
  ["citizens", T("Moradores", "Residents"), "pop"],
  ["districts", T("Distritos", "Districts"), "d-civic"],
  ["economy", T("Economia", "Economy"), "y-gold"],
  ["schools", T("Escolas", "Schools"), "l-ideb"],
  ["health", T("Saúde", "Health"), "g-health"],
  ["safety", T("Segurança", "Safety"), "l-violent_deaths"],
  ["election", T("Eleições", "Votes"), "g-politics"],
  ["jobs", T("Emprego", "Jobs"), "y-production"],
  ["resources", T("Recursos", "Resources"), "resources"],
  ["compare", T("Comparar", "Compare"), "layers"],
];

const rankCache = new WeakMap();
function countOf(cities, key) {
  let m = rankCache.get(cities);
  if (!m) rankCache.set(cities, (m = new Map()));
  if (!m.has(key)) m.set(key, rankCount(cities, key));
  return m.get(key);
}

const section = (id, title, ic, body) => `
  <section class="cv-sec" id="cv-${id}" data-sec="${id}" aria-labelledby="cv-h-${id}">
    <h3 id="cv-h-${id}">${icon(ic, "•", { size: 15 })}${title}</h3>${body}
  </section>`;

const bar = (frac, color, tick = null) => `<div class="cv-bar">${frac == null ? "" : `<i style="width:${(Math.max(0, Math.min(1, frac)) * 100).toFixed(1)}%;background:${color}"></i>`}${
  tick != null ? `<b style="left:${(Math.min(1, tick) * 100).toFixed(1)}%" title="${T("Brasil", "Brazil")}"></b>` : ""}</div>`;

const perCapita = (c) => (c.gdp != null && c.population ? c.gdp / c.population : null);

// --- header --------------------------------------------------------------------------------------------------------
function rankBadge(rank, of, label) {
  if (rank == null) return "";
  const tier = rank <= 10 ? "gold" : rank <= 50 ? "silver" : "bronze";
  return `<div class="cv-rank ${tier}" title="${esc(T(`${label}: ${rank}º entre ${of} cidades (1º = maior)`, `${label}: #${rank} of ${of} cities (1 = highest)`))}">
    <span class="cv-medal">${T(`${rank}º`, `#${rank}`)}</span><span class="cv-rank-l">${esc(label)}</span></div>`;
}

function header(m) {
  const c = m.city, n = m.nation.nation;
  const cities = m.cityList;
  const chips = m.states.map((s) => (s.index >= 0
    ? `<button type="button" class="chip" data-state="${s.index}" title="${esc(T(`Abrir ${s.name}`, `Open ${s.name}`))}">${esc(s.abbr)}</button>`
    : `<span class="chip">${esc(s.abbr)}</span>`)).join("");
  const g = c.growth ?? null;
  const growth = g == null ? `<span class="cv-growth">${T("Crescimento 2010–2022", "Growth 2010–2022")}: ${noData()}</span>`
    : `<span class="cv-growth ${g >= 0 ? "good" : "bad"}" title="${esc(n.growth != null ? `${T("Brasil", "Brazil")}: ${signedPct(n.growth)}` : "")}">${g >= 0 ? "▲" : "▼"} ${pct(Math.abs(g))} <small>2010–2022</small></span>`;
  const r = c.ranks || {};
  const N = (k) => countOf(cities, k);
  const tier = tierWords(c.tier);
  const official = tx(c, "tier_name");
  return `
  <div class="sheet-grip cv-grip" aria-hidden="true"></div>
  <header class="cv-head" style="--sc:${css(m.stateRGB)}">
    <div class="cv-ribbon" aria-hidden="true"></div>
    <button type="button" class="icon-btn cv-close" data-close aria-label="${T("Fechar a visão da cidade (Esc)", "Close the City View (Esc)")}" title="${T("Voltar ao mapa (Esc)", "Back to the map (Esc)")}">${icon("close", "✕", { size: 13 })}</button>
    <div class="cv-kind">${T("Visão da cidade", "City View")}${c.state_capital ? ` · ${isCapital(c) ? T("capital do país", "national capital") : T("capital de estado", "state capital")}` : ""}</div>
    <div class="cv-title">
      <div class="cv-crest" aria-hidden="true"><span>${esc(popShort(c.population))}</span></div>
      <div class="cv-tt">
        <h2 class="cv-name" tabindex="-1">${isCapital(c) ? `<span class="cv-cap">★</span> ` : ""}${esc(c.name)}</h2>
        <div class="cv-full">${tier ? `<b>${esc(tier.name)}</b>: ${esc(tier.about)}` : esc(official || "")}</div>
        ${(c.counties || []).length > 1 ? `<div class="cv-full">${esc(cityFull(c))}</div>` : ""}
        <div class="cv-typeslot" data-ctype></div>
        ${chips ? `<div class="chips">${chips}</div>` : ""}
      </div>
    </div>
    <div class="cv-headline">
      <div class="cv-big"><span class="lbl">${icon("pop", "•", { size: 13 })} ${T("População 2022", "Population 2022")}</span><b>${val(c.population, int)}</b>${growth}</div>
      <div class="cv-big"><span class="lbl">${icon("y-gold", "•", { size: 13 })} ${T("PIB", "GDP")} ${c.gdp_year || 2023}</span><b>${val(c.gdp, money)}</b>
        <span class="cv-sub">${perCapita(c) == null ? "" : `${money(perCapita(c))} ${T("por habitante", "per person")}`}</span></div>
    </div>
    <div class="cv-ranks" aria-label="${T(`Posição entre ${cities.length} cidades`, `Rank among ${cities.length} cities`)}">
      ${rankBadge(r.population, N("population"), T("População", "Population"))}
      ${rankBadge(r.gdp ?? r.gold, N(r.gdp != null ? "gdp" : "gold"), T("PIB", "GDP"))}
      ${rankBadge(r.gdp_pc ?? r.gdp_per_capita, N(r.gdp_pc != null ? "gdp_pc" : "gdp_per_capita"), T("PIB/hab.", "GDP/person"))}
      ${rankBadge(r.growth, N("growth"), T("Crescimento", "Growth"))}
    </div>
    ${source(T(`IBGE: Censo 2010 e 2022; PIB dos Municípios ${c.gdp_year || 2023}; hierarquia urbana REGIC 2018.`,
      `IBGE: 2010 and 2022 censuses; municipal GDP ${c.gdp_year || 2023}; REGIC 2018 urban hierarchy.`))}
  </header>
  <nav class="cv-tabs" aria-label="${T("Seções da cidade", "City sections")}">
    ${TABS.map(([id, label, ic]) => `<button type="button" data-tab="${id}" title="${label}">${icon(ic, "•", { size: 14 })}<span>${label}</span></button>`).join("")}
  </nav>`;
}

// --- citizens and member municipalities ------------------------------------------------------------------------------
function tileLegend(m) {
  const counts = new Map();
  for (const t of m.tiles) if (t.land) counts.set(t.land.key, (counts.get(t.land.key) || 0) + 1);
  return `<div class="cv-tl">${LAND.filter((g) => counts.has(g.key)).map((g) =>
    `<span class="cv-tl-i"><i style="background:${esc(m.landColor(g.key))}"></i>${esc(g.label)} <small>${counts.get(g.key)}</small></span>`).join("")}</div>`;
}

export function membersTable(m, rows) {
  if (!rows?.length) return `<p class="muted cv-note">${T("Sem dados dos municípios.", "No municipality data.")}</p>`;
  const max = Math.max(...rows.map((r) => r.population || 0), 1);
  const line = (r) => `<div class="cv-cr" role="row">
      <span role="cell" class="cv-cn" title="${esc(r.name)}">${esc(r.name)} <small>${esc(r.state)}</small>${bar(r.population == null ? null : r.population / max, "var(--sc, #c7b28a)")}</span>
      <span role="cell">${val(r.population, compact)}</span><span role="cell">${val(r.density, int)}</span>
      <span role="cell">${val(r.income_pc, dollars)}</span></div>`;
  const head = `<div class="cv-cr cv-cr-h" role="row"><span role="columnheader">${T("Município", "Municipality")}</span><span role="columnheader">${T("Pessoas", "People")}</span><span role="columnheader">/km²</span><span role="columnheader" title="${T("Rendimento domiciliar por pessoa, por mês", "Household income per person, monthly")}">${T("Renda", "Income")}</span></div>`;
  return `<div class="cv-ctable" role="table">${head}${rows.slice(0, 8).map(line).join("")}</div>
    ${rows.length > 8 ? `<details class="cv-more"><summary>${T(`Mais ${int(rows.length - 8)} municípios`, `${int(rows.length - 8)} more`)}</summary><div class="cv-ctable">${rows.slice(8).map(line).join("")}</div></details>` : ""}
    ${source(T("IBGE, Censo 2022. Renda: rendimento domiciliar por pessoa, por mês.", "IBGE, 2022 census. Income: monthly household income per person."))}`;
}

function citizens(m) {
  const c = m.city;
  const n = (c.counties || []).length;
  const tilesNote = m.residentsSum > 0
    ? T(`No mapa, cada hexágono mostra os <b>moradores estimados</b> e o <b>uso da terra</b> principal. Os ${m.tiles.length} hexágonos somam cerca de ${compact(m.residentsSum)} pessoas nessa estimativa, que não é uma contagem.`,
      `On the map each hex shows <b>estimated residents</b> and its main <b>land use</b>. The ${m.tiles.length} hexes hold about ${compact(m.residentsSum)} people by this estimate, which is not a count.`)
    : T("No mapa, cada hexágono mostra o principal uso da terra.", "On the map each hex shows its main land use.");
  return section("citizens", T("Moradores", "Residents"), "pop", `
    <div class="cv-citizens" data-citizens>${citizensHtml(m, undefined)}</div>
    <h4 class="cv-h4">${T("Municípios que formam a cidade", "Member municipalities")} <span class="muted">(${int(n)})</span></h4>
    <div class="cv-counties" data-counties><p class="muted cv-note">${T("Carregando…", "Loading…")}</p></div>
    <div class="cv-legend-tiles">${tileLegend(m)}<p>${tilesNote}</p></div>`);
}

// --- economy -------------------------------------------------------------------------------------------------------
const GAP_REASON = {
  farm: T("A agropecuária pesa muito na produção daqui, e o dono da terra ou da empresa pode morar fora.",
    "Farming weighs heavily here, and the owners of land or firms may live elsewhere."),
  industry: T("Indústrias como petróleo, mineração ou grandes usinas registram aqui uma produção cuja renda em boa parte vai para fora.",
    "Industries such as oil, mining or large plants book output here whose income largely goes elsewhere."),
  offices: T("Sedes de empresas e grandes prestadores de serviço registram aqui uma produção que rende a gente de muitos lugares.",
    "Head offices and large service firms book output here that pays people in many places."),
};

export function gapNote(c) {
  if (!c.gap?.flag) return "";
  const r = c.gap.ratio;
  return `<div class="cv-gap" role="note"><b>${T("PIB não é renda dos moradores", "GDP is not residents' income")}</b>
    <p>${r != null ? T(`Aqui, a relação entre o PIB e a renda das famílias é <strong>${times(r)}</strong> a do Brasil. `, `Here the ratio of GDP to household income is <strong>${times(r)}</strong> Brazil's. `) : ""}${esc(GAP_REASON[c.gap.reason] || "")}</p></div>`;
}

const SECTORS = [
  ["agro", T("Agropecuária", "Farming"), "#7fbf3f", "i-agriculture"],
  ["industry", T("Indústria", "Industry"), "#d9823b", "i-manufacturing"],
  ["services", T("Serviços", "Services"), "#4fa3e0", "i-trade"],
  ["public", T("Administração, saúde e educação públicas", "Public administration, health & education"), "#8fb39a", "i-public_admin"],
];

function sectorRows(m) {
  const c = m.city.gdp_by_sector || {}, n = m.nation.nation.gdp_by_sector || {};
  const sum = (o) => (SECTORS.every(([k]) => o[k] != null) ? SECTORS.reduce((a, [k]) => a + o[k], 0) : null);
  const tc = sum(c), tn = sum(n);
  if (!m.city.gdp_by_sector) return `<p class="muted cv-note">${noData()}</p>`;
  return `<div class="cv-inds">${SECTORS.map(([k, label, color, ic]) => {
    const s = c[k] != null && tc > 0 ? Math.max(0, c[k] / tc) : null;
    const ns = n[k] != null && tn > 0 ? n[k] / tn : null;
    return `<div class="cv-ind"><span class="cv-ind-ic" style="--bg:#24384f">${icon(ic, "•", { size: 13 })}</span>
      <span class="cv-ind-n">${esc(label)}</span><span class="cv-ind-v">${val(c[k], money)}${s != null ? ` <small>${share(s, 0)}</small>` : ""}</span>
      ${bar(s, color, ns)}</div>`;
  }).join("")}</div>`;
}

// [label, key, format, "better" direction (null = neutral)]
const STATS = [
  [T("Renda por pessoa, por mês", "Income per person, monthly"), "income_pc", dollars, "high"],
  [T("Desemprego (Censo 2022)", "Unemployment (2022 census)"), "unemployment", pct, "low"],
  [T("Sem previdência (informalidade)", "Not paying social security"), "informality", pct, "low"],
  [T("Adultos com superior", "Adults with a degree"), "degree_pct", pct, "high"],
  [T("Domicílios com rede de esgoto", "Homes on the sewer network"), "sewage_pct", pct, "high"],
  [T("Domicílios com internet", "Homes with internet"), "internet_pct", pct, "high"],
  [T("Domicílios alugados", "Rented homes"), "tenure_rented", pct, null],
];

function economy(m) {
  const c = m.city, nat = m.nation, n = nat.nation;
  const r = c.ranks || {};
  const yields = nat.yields.map((y) => {
    const v = c.yields?.[y.key] ?? null;
    const rk = r[y.key];
    const unit = tx(y, "unit");
    return `<div class="cv-yield" style="--yc:${esc(y.color)}" title="${esc(tx(y, "description") || "")} ${esc(tx(y, "note") || "")}">
      <div class="ico">${yieldIcon(y.key, 28) || glyph(y, 24)}</div><div class="val">${v == null ? noData() : yieldValue(y, v)}</div>
      <div class="lbl">${esc(tx(y, "label"))}${y.key === "gold" ? ` (${T("PIB", "GDP")})` : ""}${y.key === "gold" && c.gap?.flag ? " *" : ""}</div>
      <div class="meta">${unit && unit !== "brl" ? `${esc(unit)} · ` : ""}${y.year || ""}</div>
      ${rk != null ? `<div class="rk">${T(`${rk}º`, `#${rk}`)} <small>${T("de", "of")} ${countOf(m.cityList, y.key)}</small></div>` : ""}</div>`;
  }).join("");
  const about = nat.yields.map((y) => `<p><b>${esc(tx(y, "label"))} (${y.year || ""}).</b> ${esc(tx(y, "description") || "")} ${esc(tx(y, "note") || "")}</p>`).join("");
  const stats = STATS.map(([label, key, fmt, better]) => {
    const v = c[key] ?? null, br = n[key] ?? null;
    const cls = v == null || br == null || !better ? "" : (better === "high" ? v >= br : v <= br) ? "good" : "bad";
    return `<div class="cv-stat"><span class="sl">${esc(label)}</span><b class="${cls}">${val(v, fmt)}</b><small>${br == null ? "" : `${T("Brasil", "Brazil")} ${fmt(br)}`}</small></div>`;
  }).join("");
  const taxes = taxSection(c.taxes, c.population, n, "city");
  const cash = publicMoneySection(c, n, "city", { core: c.name, federal: c.id === FEDERAL_DISTRICT }), jobs = jobsSection(c.jobs_balance, c.population, n);
  return section("economy", T("Economia", "Economy"), "y-gold", `
    <h4 class="cv-h4">${T("Rendimentos", "Yields")} <span class="muted">${T("posição entre as cidades", "rank among cities")}</span></h4>
    <div class="cv-yields">${yields}</div>
    ${gapNote(c)}
    <details class="cv-more cv-rule"><summary>${T("O que cada rendimento mede", "What each yield measures")}</summary>${about}</details>
    ${source(T("IBGE (PIB dos Municípios, Censo 2022 e Cadastro de Empresas) e CAPES. O ano está em cada quadro.", "IBGE (municipal GDP, 2022 census and business register) and CAPES. Each tile shows its year."))}
    <h4 class="cv-h4">${T("PIB por setor", "GDP by sector")} ${c.gdp_sector_year || 2021} <span class="muted">${T("traço = Brasil", "tick = Brazil")}</span></h4>
    ${sectorRows(m)}
    ${source(T(`IBGE, PIB dos Municípios, tabela 5938: valor adicionado de ${c.gdp_sector_year || 2021}, o último ano publicado por setor. Impostos ficam de fora, por isso a soma é menor que o PIB.`,
      `IBGE municipal GDP, table 5938: value added in ${c.gdp_sector_year || 2021}, the last year published by sector. Taxes are excluded, so the sum is below GDP.`))}
    ${c.transfers ? `<h4 class="cv-h4">${T("Dinheiro recebido pelas prefeituras", "Money the town halls receive")} <span class="muted">${esc(c.transfers.year ?? "")}</span></h4>
    ${transferRows(c.transfers, c.population, n)}${auditSlot("transfers")}
    ${source(T("Tesouro Nacional.", "National Treasury."))}` : ""}
    ${taxes ? `<h4 class="cv-h4">${esc(taxes.title)} <span class="muted">${esc(c.taxes.year ?? "")}</span></h4>
    ${auditSlot("taxes")}${taxes.html}
    ${source(T("Tesouro Nacional (Siconfi, contas das prefeituras) e Receita Federal.", "National Treasury (Siconfi, town halls' accounts) and Receita Federal."))}` : ""}
    ${plainBlock(fiscalSection(c.fiscal, c.population, n, "city"), T("Portal da Transparência, Tesouro Nacional, INSS, MDS e Receita Federal.", "Portal da Transparência, National Treasury, INSS, MDS and Receita Federal."))}
    ${cash ? `<h4 class="cv-h4">${esc(cash.title)}</h4>
    ${auditSlot("cash")}${cash.html}
    ${source(T("Tesouro Nacional (Capag) e Portal da Transparência.", "National Treasury (Capag) and Portal da Transparência."))}` : ""}
    <h4 class="cv-h4">${esc(spendingSection("town").title)}</h4>${auditSlot("areas")}${spendingSection("town").html}
    <h4 class="cv-h4">${esc(payrollSection("town").title)}</h4>${auditSlot("town")}${payrollSlot("town")}
    ${jobs ? `<h4 class="cv-h4">${esc(jobs.title)}</h4>
    ${jobs.html}
    ${source(T("Ministério do Trabalho, Novo Caged.", "Ministry of Labour, Novo Caged."))}` : ""}
    ${plainBlock(exportsSection(c.exports?.exports, c.exports?.year, c.population, n), "MDIC, Comex Stat.")}
    <h4 class="cv-h4">${T("Vida e renda", "Living and income")}</h4>
    <div class="cv-stats">${stats}</div>
    ${source(T("IBGE, Censo 2022.", "IBGE, 2022 census."))}
    ${plainBlock(povertySection(c.poverty, n), T("IBGE, Censo 2022, tabela 10296.", "IBGE, 2022 census, table 10296."))}
    ${plainBlock(socialSection(c.social, c.population, c.formal_total, n), T("MDS, Portal da Transparência, Ministério das Cidades e IBGE.", "MDS, Portal da Transparência, Ministry of Cities and IBGE."))}
    ${plainBlock(creditSection(c, n), T("Banco Central, SICOR.", "Central Bank, SICOR."))}
    ${plainBlock(foreignSection(c, n), T("IBGE, Censo 2022, tabela 10157.", "IBGE, 2022 census, table 10157."))}`);
}

// --- schools -------------------------------------------------------------------------------------------------------
export function schools(m) {
  const s = schoolSection(m.city.ideb, m.nation.nation, m.city.counties?.length > 1 ? "city" : "muni", m.city.child_literacy);
  const more = servicesSection("schools");
  return section("schools", T("Escolas", "Schools"), "l-ideb", `${!s ? `<p class="muted cv-note">${noData()}</p>` : `<h4 class="cv-h4">${esc(s.title)}</h4>${s.html}
    ${source(T(`INEP, Ideb ${m.nation.nation.ideb?.year ?? ""} e Indicador Criança Alfabetizada ${m.city.child_literacy?.year ?? ""}.`, `INEP, Ideb ${m.nation.nation.ideb?.year ?? ""} and Literate Child Indicator ${m.city.child_literacy?.year ?? ""}.`))}`}
    ${plainBlock(dropoutSection(m.city, m.nation.nation, m.city.counties?.length > 1 ? "city" : ""), T("INEP, Taxas de Rendimento 2025.", "INEP, 2025 school flow rates."))}
    <h4 class="cv-h4">${more.title}</h4>${more.html}
    ${source(T("INEP, Censo Escolar 2025; IBGE, Censo 2022, tabelas 10057 e 9514.", "INEP, 2025 School Census; IBGE, 2022 census, tables 10057 and 9514."))}`);
}

// --- health --------------------------------------------------------------------------------------------------------
export function health(m) {
  const s = healthSection(m.city.health, m.city.population, m.nation.nation);
  return section("health", T("Saúde", "Health"), "g-health", !s ? `<p class="muted cv-note">${noData()}</p>` : `${s.html}
    ${source(T("Ministério da Saúde: SIM (mortes), Sinasc (nascimentos), CNES (médicos) e Sinan (dengue).", "Ministry of Health: SIM (deaths), Sinasc (births), CNES (doctors) and Sinan (dengue)."))}`);
}

// --- safety --------------------------------------------------------------------------------------------------------
export function safety(m) {
  const s = safetySection(m.city.safety, m.city.population, m.nation.nation);
  return section("safety", T("Segurança", "Safety"), "l-violent_deaths", `${!s ? `<p class="muted cv-note">${noData()}</p>` : `${s.html}
    ${source(T("Ministério da Justiça, Sinesp VDE (mortes violentas e tentativas, onde ocorreram); Ministério da Saúde, SIM (intenção indeterminada e trânsito, onde a pessoa morava).",
      "Ministry of Justice, Sinesp VDE (violent deaths and attempts, where they happened); Ministry of Health, SIM (undetermined intent and traffic, where the person lived)."))}`}
    ${plainBlock(womenSection(m.city, m.nation.nation), T("Ministério da Saúde, Sinan (notificações); Ministério da Justiça, Sinesp (feminicídios); IBGE, Censo 2022.", "Ministry of Health, Sinan (notifications); Ministry of Justice, Sinesp (femicides); IBGE, 2022 census."))}
    ${plainBlock(crashSection(m.city, m.nation.nation), T("Polícia Rodoviária Federal, 2025.", "Federal highway police (PRF), 2025."))}`);
}

// --- disasters, federal works, reservoirs and air routes (loaded on demand; no tab of its own: ten fill the two rows) ---
function records() {
  const s = recordsSection();
  return section("records", s.title, "t-disaster", `${auditSlot("works")}${s.html}
    ${source(T("MIDR, Atlas Digital de Desastres; Obrasgov.br; ONS; ANAC.", "MIDR, Digital Atlas of Disasters; Obrasgov.br; ONS; ANAC."))}`);
}

// --- water, sewage and rubbish, favelas and mobile coverage, rules of the city hall (loaded on demand; no tabs of their own) ---
function services(m) {
  const block = (id, src) => { const s = servicesSection(id); return `<h4 class="cv-h4">${s.title}</h4>${s.html}${source(src)}`; };
  return section("services", T("Serviços e regras", "Services and rules"), "i-water", `${
    block("water", T("Ministério das Cidades, Sinisa 2026 (ano de 2025).", "Ministry of Cities, Sinisa 2026 (year 2025)."))}${
    block("homes", T("IBGE, Censo 2022, tabela 9888; Anatel, cobertura móvel de setembro de 2026.", "IBGE, 2022 census, table 9888; Anatel, mobile coverage of September 2026."))}${
    plainBlock(outageSection(m.city, m.nation.nation), T("ANEEL, DEC e FEC de 2025.", "ANEEL, DEC and FEC of 2025."))}${
    block("rules", T("IBGE, Munic 2025.", "IBGE, Munic 2025."))}`);
}

// --- elections -----------------------------------------------------------------------------------------------------
export function election(m) {
  const c = m.city, s = electionSection(c.election, m.nation), council = powerSection("council", c.counties?.length > 1 ? c.name : "");
  return section("election", T("Eleições", "Elections"), "g-politics", !s ? `<p class="muted cv-note">${noData()}</p>` : `${s.html}<h4 class="cv-h4">${esc(council.title)}</h4>${council.html}${payrollSlot("councillor")}${auditSlot("council")}
    ${source(T("TSE, eleições de 2024 e 2026.", "TSE, 2024 and 2026 elections."))}`);
}

// --- jobs: residence and workplace, side by side but never added -------------------------------------------------------
function jobList(rows) {
  if (!rows.length) return `<p class="muted cv-note">${noData()}</p>`;
  const max = Math.max(...rows.map((d) => d.share || 0), 0.01);
  const line = (d) => `<div class="cv-ind" title="${esc(d.label)}">
      <span class="cv-ind-ic" style="--bg:${d.color}">${icon(d.icon, "•", { size: 13 })}</span>
      <span class="cv-ind-n">${esc(d.label)}${d.lq != null && d.jobs > 0 ? ` <span class="cv-lq ${d.lq >= 1.25 ? "hi" : d.lq <= 0.75 ? "lo" : "mid"}">${times(d.lq)}</span>` : ""}</span>
      <span class="cv-ind-v">${d.jobs == null ? noData() : `${d.lower ? "≥ " : ""}${compact(d.jobs)} <small>${share(d.share, 0)}</small>`}</span>
      ${bar(d.share == null ? null : d.share / max, d.lq >= 1.25 ? "#9fd76a" : "#c7b28a", d.natShare == null ? null : d.natShare / max)}
    </div>`;
  return `<div class="cv-inds">${rows.slice(0, 7).map(line).join("")}</div>
    ${rows.length > 7 ? `<details class="cv-more"><summary>${T(`Todas as ${rows.length} atividades`, `All ${rows.length} industries`)}</summary><div class="cv-inds">${rows.slice(7).map(line).join("")}</div></details>` : ""}`;
}

function jobs(m) {
  const c = m.city;
  return section("jobs", T("Emprego", "Jobs"), "y-production", `
    <p class="cv-lead">${T("Duas contagens diferentes, que não devem ser somadas. <b>×</b> compara o peso da atividade aqui com o do Brasil (traço nas barras).",
      "Two different counts that should not be added. <b>×</b> compares an industry's weight here with Brazil's (tick on the bars).")}</p>
    <div class="cv-basis" data-basis="residence">
      <h4 class="cv-h4">${T("Onde os moradores trabalham", "Where residents work")}</h4>
      <p class="cv-note"><b>${val(c.workers, int)}</b> ${T("moradores ocupados, contados onde moram, com ou sem carteira.", "employed residents, counted where they live, formal or not.")}</p>
      ${jobList(jobSections(c, m.nation, "residence"))}
      ${source(T("IBGE, Censo 2022, tabela 10262 (local de residência).", "IBGE, 2022 census, table 10262 (place of residence)."))}
    </div>
    <div class="cv-basis" data-basis="workplace">
      <h4 class="cv-h4">${T("Empregos formais nas empresas daqui", "Formal jobs at employers here")}</h4>
      <p class="cv-note"><b>${val(c.formal_total, int)}</b> ${T("pessoas em empresas e órgãos registrados, contadas onde fica o trabalho.", "people in registered businesses and public bodies, counted at the workplace.")}</p>
      ${jobList(jobSections(c, m.nation, "workplace"))}
      ${source(T("IBGE, Cadastro Central de Empresas 2024, tabela 9528 (local de trabalho). “≥” = mínimo: há dados ocultos por sigilo.", "IBGE, Central Register of Enterprises 2024, table 9528 (place of work). “≥” = a minimum: some data is withheld."))}
    </div>`);
}

// --- resources -----------------------------------------------------------------------------------------------------
function resources(m) {
  const list = m.sites.map((s, k) => {
    const t = s.type;
    const value = resourceValue(s.item, t, compact);
    const name = tx(s.item, "name") || tx(t, "name") || s.item.type;
    const detail = tx(s.item, "detail");
    return `<button type="button" class="cv-site" data-site="${k}" title="${esc(T(`Ir até ${name}`, `Fly to ${name}`))}">
      <span class="cv-med" style="--bg:${esc(t?.color || "#3a4a5e")}">${glyph(t, 16)}</span>
      <span class="cv-site-t"><b>${esc(name)}</b><small>${esc(tx(t, "name") || s.item.type)}${s.item.state ? ` · ${esc(s.item.state)}` : ""}</small>
        ${detail ? `<small class="cv-site-d">${esc(detail)}</small>` : ""}</span>
      <span class="cv-site-v">${esc(value)}<i aria-hidden="true">›</i></span>
    </button>`;
  }).join("");
  const srcs = [...new Set(m.sites.map((s) => s.type?.source).filter(Boolean))].map((id) => {
    const s = m.sources.find((x) => x.id === id);
    return s ? `${tx(s, "title") || id}${s.vintage ? ` (${s.vintage})` : ""}` : id;
  });
  return section("resources", T("Recursos", "Resources"), "resources", `
    ${m.sites.length
    ? `<p class="cv-lead">${m.sites.length === 1 ? T("1 local no mapa. Toque para ir até lá.", "1 mapped site. Select it to fly there.") : T(`${int(m.sites.length)} locais no mapa. Toque em um para ir até lá.`, `${int(m.sites.length)} mapped sites. Select one to fly there.`)}</p>`
    : `<p class="muted cv-note">${T("Nenhum recurso mapeado nos municípios desta cidade. O mapa só mostra locais acima de um porte mínimo.", "No mapped resource sites in this city. The map only shows sites above a minimum size.")}</p>`}
    <div class="cv-sites">${list}</div>
    ${srcs.length ? source(srcs.join("; ")) : ""}
    ${miningBlock(m)}
    ${clearingBlock(m)}
    ${climateBlock(m)}
    ${plainBlock(futureSection(m.city.climate_future, m.nation.nation), "WorldClim 2.1, CMIP6.")}
    ${plainBlock(defenceSection(m.city.defence), T("IBGE, Ministério da Defesa.", "IBGE, Ministry of Defence."))}`);
}

/** Royalties on what is mined in the city, and the land mines and garimpos take. */
function miningBlock(m) {
  const s = miningSection(m.city.mining, m.city.population, m.city.area_km2, m.nation.nation);
  return s ? `<h4 class="cv-h4">${s.title}</h4>${s.html}
    ${source(T("ANM, CFEM; MapBiomas, Coleção 11.", "ANM, CFEM; MapBiomas, Collection 11."))}` : "";
}

/** A section of the side panel, under its own heading. */
const plainBlock = (s, src) => (s ? `<h4 class="cv-h4">${s.title}</h4>${s.html}\n    ${source(src)}` : "");

/** The land the city lost: the one figure about its vegetation, kept with what the land gives. */
function clearingBlock(m) {
  const row = clearingRow(m.city.clearing, m.city.area_km2, m.nation.nation);
  return row && `<h4 class="cv-h4">${T("Vegetação nativa", "Native vegetation")}</h4>${row}
    ${source("INPE, PRODES.")}`;
}

/** Temperature and rain at the city's seat. */
function climateBlock(m) {
  const s = climateSection(m.city.climate, m.nation.nation);
  return s ? `<h4 class="cv-h4">${s.title}</h4>${s.html}
    ${source("WorldClim 2.1.")}` : "";
}

// --- compare -------------------------------------------------------------------------------------------------------
const COMPARE = {
  size: [
    [T("População", "Population"), (c) => c.population, popShort],
    [T("PIB/hab.", "GDP/person"), perCapita, money],
    [T("Renda/mês", "Income/month"), (c) => c.income_pc, money],
    [T("Cresc.", "Growth"), (c) => c.growth, signedPct],
  ],
  life: [
    [T("Superior", "Degree"), (c) => c.degree_pct, (v) => pct(v, 0)],
    [T("Esgoto", "Sewer"), (c) => c.sewage_pct, (v) => pct(v, 0)],
    [T("Desemp.", "Jobless"), (c) => c.unemployment, pct],
    [T("Informal.", "Informal"), (c) => c.informality, (v) => pct(v, 0)],
  ],
};

export function compareTable(m, set = "size") {
  const rows = [m.city, ...m.peers];
  const cols = COMPARE[set] || COMPARE.size;
  const max = cols.map(([, f]) => Math.max(...rows.map((c) => Math.abs(f(c) ?? 0))) || 1);
  return `<div class="cv-cmp" role="table">
    <div class="cv-cmp-r cv-cmp-h" role="row"><span role="columnheader">${T("Cidade", "City")}</span>${cols.map(([l]) => `<span role="columnheader">${esc(l)}</span>`).join("")}</div>
    ${rows.map((c, k) => `<div class="cv-cmp-r${k === 0 ? " me" : ""}" role="row">
      <span role="cell">${k === 0 ? `<b class="cv-cmp-n">${esc(c.name)}</b>` : `<button type="button" class="cv-cmp-n" data-peer="${esc(c.id)}" title="${esc(T(`Abrir ${c.name}`, `Open ${c.name}`))}">${esc(c.name)}</button>`}<small>${esc((c.states || []).join("–"))}</small></span>
      ${cols.map(([, f, fmt], j) => {
        const v = f(c) ?? null;
        const col = v != null && v < 0 ? "#f08a6a" : k === 0 ? "#ecd08e" : "#8fa6bd";
        return `<span role="cell"><em>${val(v, fmt)}</em>${bar(v == null ? null : Math.abs(v) / max[j], col)}</span>`;
      }).join("")}
    </div>`).join("")}
  </div>`;
}

function compare(m) {
  if (!m.peers.length) return section("compare", T("Comparar", "Compare"), "layers", `<p class="muted cv-note">${noData()}</p>`);
  return section("compare", T("Comparar", "Compare"), "layers", `
    <p class="cv-lead">${T("Cidades parecidas. Toque em uma para abri-la.", "Similar cities. Select one to open it.")}</p>
    <div class="cv-seg" role="group">
      <button type="button" data-set="size" aria-pressed="true">${T("Porte e renda", "Size & wealth")}</button>
      <button type="button" data-set="life" aria-pressed="false">${T("Vida e trabalho", "Life & work")}</button>
    </div>
    <div data-compare>${compareTable(m, "size")}</div>
    ${source(T("IBGE: Censo 2022 (população, renda, escolaridade, esgoto, trabalho); PIB dos Municípios 2023.", "IBGE: 2022 census (population, income, schooling, sewer, work); municipal GDP 2023."))}`);
}

const footer = () => `<div class="cv-foot">${T("“sem dados” = valor desconhecido ou ocultado pelo IBGE; não é zero.", "“no data” = unknown or withheld by IBGE; it is not zero.")}
  <a href="#" data-pedia>${T("Almanaque", "Almanac")} ›</a></div>`;

/**
 * Scrolls the dock to a section (its tab id, e.g. "districts"). Citizens and districts arrive later and change the
 * heights above, so the section is re-aligned as they do, for up to 4 s or until the user scrolls themselves.
 */
export function goToSection(el, id) {
  const sec = el?.querySelector(`[data-sec="${id}"]`);
  if (!sec) return false;
  const align = () => {
    const nav = el.querySelector(".cv-tabs");
    el.scrollTop = Math.max(0, sec.offsetTop - (nav?.offsetHeight || 0) - 4);
    el.onscroll?.(); // the tab spy (a scroll event is not always sent for a programmatic jump)
  };
  align();
  let ro = null;
  const stop = () => {
    ro?.disconnect();
    ro = null;
    for (const t of ["wheel", "touchstart", "keydown", "pointerdown"]) el.removeEventListener(t, stop);
  };
  for (const t of ["wheel", "touchstart", "keydown", "pointerdown"]) el.addEventListener(t, stop, { passive: true });
  if (typeof ResizeObserver === "function") {
    ro = new ResizeObserver(() => { if (sec.isConnected) align(); else stop(); });
    for (const c of el.children) ro.observe(c);
  }
  setTimeout(stop, 4000);
  return true;
}

const LOAD_ERRORS = {
  citizens: T("Não foi possível carregar os dados dos moradores.", "Could not load the residents data."),
  districts: T("Não foi possível carregar os distritos.", "Could not load the districts."),
  munis: T("Não foi possível carregar os municípios.", "Could not load the municipalities."),
};
export const loadError = (name) => `<div class="cv-error" role="alert"><p>${LOAD_ERRORS[name]}</p>
  <button type="button" class="cv-retry">${T("Tentar de novo", "Try again")}</button></div>`;

/**
 * Fill the dock. handlers: {onClose, onState(idx), onPeer(id), onSite(site), onSiteHover(site|null), onPedia, onCases(ids),
 * loadData(name) → Promise<data|null> (rejects on a failed download), onDistricts(list)} (the districts, for the map plaques).
 */
export function render(el, m, h) {
  el.classList.add("cv-dock");
  el.style.setProperty("--sc", css(m.stateRGB));
  el.innerHTML = header(m) + citizens(m) + section("districts", T("Distritos", "Districts"), "d-civic", `<div data-districts>${districtsHtml(m, undefined)}</div>`)
    + economy(m) + schools(m) + health(m) + safety(m) + services(m) + records() + election(m) + jobs(m) + resources(m) + compare(m) + footer();
  el.scrollTop = 0;

  el.querySelector("[data-close]").onclick = () => h.onClose();
  el.querySelectorAll("[data-state]").forEach((b) => (b.onclick = () => h.onState(+b.dataset.state)));
  el.querySelector("[data-pedia]").onclick = (e) => { e.preventDefault(); h.onPedia(); };

  // Sites: hover lights the hex on the map, click flies there.
  el.querySelectorAll("[data-site]").forEach((b) => {
    const s = m.sites[+b.dataset.site];
    b.onclick = () => h.onSite(s);
    b.onmouseenter = b.onfocus = () => h.onSiteHover(s);
    b.onmouseleave = b.onblur = () => h.onSiteHover(null);
  });

  // Compare: metric sets and peer links (delegated, the table is re-rendered).
  const cmp = el.querySelector("[data-compare]");
  el.querySelectorAll("[data-set]").forEach((b) => (b.onclick = () => {
    el.querySelectorAll("[data-set]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    cmp.innerHTML = compareTable(m, b.dataset.set);
  }));
  cmp?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-peer]");
    if (b) h.onPeer(b.dataset.peer);
  });

  // Tabs scroll to their section; the active tab follows the scroll position.
  const nav = el.querySelector(".cv-tabs");
  const tabs = [...el.querySelectorAll("[data-tab]")];
  const secs = tabs.map((t) => el.querySelector(`[data-sec="${t.dataset.tab}"]`));
  tabs.forEach((t, k) => (t.onclick = () => {
    const top = secs[k].offsetTop - nav.offsetHeight - 4;
    el.scrollTo({ top, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }));
  const spy = () => {
    const y = el.scrollTop + nav.offsetHeight + 24;
    let k = 0;
    secs.forEach((s, j) => { if (s.offsetTop <= y) k = j; });
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) k = secs.length - 1;
    tabs.forEach((t, j) => t.classList.toggle("on", j === k));
  };
  el.onscroll = spy;
  spy();

  // The lazy files (each loaded once).
  // A failed download (the promise rejects; null means there is no such file) offers a new request.
  const lazy = (sel, name, html, after) => {
    const host = el.querySelector(sel);
    const load = (retried) => {
      const show = (content, data) => {
        if (!host.isConnected) return;
        const held = retried && host.contains(document.activeElement);
        host.innerHTML = content;
        if (data !== undefined) after?.(host, data);
        if (held) { // the button the viewer used is gone: keep the focus in the section
          const next = host.querySelector(".cv-retry") || host;
          if (next === host) host.tabIndex = -1;
          next.focus({ preventScroll: true });
        }
      };
      Promise.resolve(h.loadData?.(name)).then(
        (d) => show(html(d ?? null), d ?? null),
        () => {
          show(loadError(name));
          const b = host.querySelector(".cv-retry");
          if (b) b.onclick = () => {
            b.setAttribute("aria-disabled", "true");
            b.onclick = null;
            b.textContent = T("Carregando…", "Loading…");
            load(true);
          };
        });
    };
    load(false);
  };
  mountVotes(el.querySelector('[data-sec="election"]'), m.city.states[0], { kind: "city", id: m.city.id, name: m.city.name }, m.nation, h.loadData);
  mountPower(el, { uf: m.city.states[0], id: m.city.id }, h.loadData);
  mountPayroll(el, { kind: "city", key: m.city.id, people: m.city.population, core: m.city.counties?.length > 1 ? m.city.name : "" }, m.nation.nation, h.loadData);
  mountSpending(el, { kind: "city", key: m.city.id, people: m.city.population, core: m.city.counties?.length > 1 ? m.city.name : "" }, m.nation.nation, h.loadData);
  mountAudit(el, { geoids: m.city.counties?.length ? m.city.counties : [m.city.id] }, h.loadData, h.onCases);
  mountExports(el, { kind: "place", key: m.city.id }, h.loadData);
  mountServices(el, { kind: "city", key: m.city.id, own: m.city.services, people: m.city.population, core: m.city.counties?.length > 1 ? m.city.name : "" }, m.nation.nation, h.loadData);
  mountRecords(el.querySelector('[data-sec="records"]'), { geoids: m.city.counties || [], id: m.city.id }, m.counties, h.loadData);
  lazy("[data-citizens]", "citizens", (d) => citizensHtml(m, d), (host, d) => mountCitizens(host, m, d));
  const typeSlot = el.querySelector("[data-ctype]");
  lazy("[data-districts]", "districts", (d) => districtsHtml(m, d), (_, d) => {
    typeSlot.innerHTML = badgeHtml(m, d);
    h.onDistricts?.(d ? mapDistricts(d, m.city) : []);
  });
  lazy("[data-counties]", "munis", (d) => membersTable(m, memberRows(m.city, m.world, d)));
}
