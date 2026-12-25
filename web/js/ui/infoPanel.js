// Shared building blocks for the city, state and municipality panels (all render into #city-panel).
import { compact, dollars, esc, fixed, int, money, pct, signedPct, yieldValue } from "../format.js";
import { icon, glyph } from "./icon.js";
import { T, tx } from "../i18n.js";

// Industry (CNAE section) → a "district" glyph: SVG icons i-<key> from icons.js; these emoji are only the fallback.
export const DISTRICT_ICON = {
  agriculture: "🌾", mining: "⛏️", manufacturing: "🏭", electricity: "⚡", water: "🚰", construction: "🏗️", trade: "🛍️",
  transport: "🚚", accommodation: "🍽️", information: "📡", finance: "🏦", real_estate: "🏘️", professional: "🔬", admin: "🗂️",
  public_admin: "🏛️", education: "🎓", health: "🏥", arts: "🎭", other: "🔧", domestic: "🧹", international: "🌐", undefined: "❔",
};

const panelEl = () => document.getElementById("city-panel");

/** An industry's name in the current language. */
export const industryName = (nation, k) => T(nation.industries?.[k], nation.industries_en?.[k]) || k;

// Yield tiles; `ranks` (optional) adds "3º de 27" under each. `gap` (optional) marks Gold when GDP and income part ways.
export function yieldGrid(nation, yields, ranks = null, rankOf = 0, gap = null) {
  return nation.yields
    .map((y) => {
      const v = yields?.[y.key];
      const r = ranks?.[y.key];
      const gold = y.key === "gold", name = tx(y, "label");
      return `<div class="yield-tile" title="${esc(name)}${gold ? ` (${T("PIB", "GDP")})` : ""}: ${esc(tx(y, "description") || "")}">
        <div class="ico" style="color:${esc(y.color)}">${glyph(y, 20)}</div>
        <div class="val" style="color:${esc(y.color)}">${yieldValue(y, v)}${gold && gap?.flag ? `<sup class="gap-mark" aria-hidden="true">!</sup>` : ""}</div>
        <div class="lbl">${esc(name)}${gold ? ` · ${T("PIB", "GDP")}` : ""}</div>
        ${r ? `<div class="rank" title="${T("Posição entre as unidades da federação (1 = maior)", "Rank among the federal units (1 = largest)")}">${T(`${r}º de ${rankOf}`, `#${r} of ${rankOf}`)}</div>` : ""}</div>`;
    })
    .join("");
}

/** Why Gold is far above what residents earn; empty unless the gap is flagged. */
export function gapNote(gap) {
  if (!gap?.flag) return "";
  const why = {
    farm: T("A maior parte vem de agropecuária em grande escala.", "Most of it comes from large-scale farming."),
    industry: T("A maior parte vem de indústria, extração ou energia.", "Most of it comes from industry, extraction or energy."),
    offices: T("A maior parte vem de empresas e serviços registrados aqui.", "Most of it comes from companies and services registered here."),
  }[gap.reason] || "";
  return `<p class="gap-note"><b>${icon("y-gold", "💰", { size: 13 })} ${T("PIB não é renda.", "GDP is not income.")}</b> ${T(
    `O PIB daqui é ${fixed(gap.ratio, 1)}× o que a renda dos moradores faria esperar, na comparação com o país. Ele conta onde a produção é registrada, não quem fica com o dinheiro.`,
    `GDP here is ${fixed(gap.ratio, 1)}× what residents' income would suggest, compared with the country. It counts where output is booked, not who keeps the money.`)} ${why}</p>`;
}

/** The yields section every panel opens with. */
export const yieldSection = (nation, o, { ranks = null, rankOf = 0 } = {}) =>
  `<div class="yield-grid">${yieldGrid(nation, o.yields, ranks, rankOf, o.gap)}</div>${gapNote(o.gap)}`;

// One "value ▲ Brazil value" row. higherIsGood: true / false / null (neutral).
export function statRow(ic, fallback, label, v, nv, fmt, higherIsGood) {
  let cmp = "";
  if (v != null && nv != null && nv !== 0) {
    const ratio = v / nv;
    const cls = Math.abs(ratio - 1) < 0.03 || higherIsGood == null ? "" : (higherIsGood ? ratio >= 1 : ratio <= 1) ? "good" : "bad";
    // Within 3% of the national value reads as level: no arrow, no colour (the colour uses the same band).
    const arrow = Math.abs(ratio - 1) < 0.03 ? "≈" : ratio > 1 ? "▲" : "▼";
    cmp = `<span class="cmp ${cls}">${arrow} ${T("Brasil", "Brazil")} ${fmt(nv)}</span>`;
  }
  return `<div class="stat-row"><span class="sl">${icon(ic, fallback, { size: 14 })}${esc(label)}</span><span><b>${fmt(v)}</b>${cmp}</span></div>`;
}

/** Living conditions of a city or a state against Brazil. */
export function amenities(o, n) {
  const p = (x) => pct(x);
  return `
    ${statRow("l-income", "💵", T("Renda mensal por pessoa", "Monthly income per person"), o.income_pc, n.income_pc, dollars, true)}
    ${statRow("unemployment", "😐", T("Desemprego (Censo 2022)", "Unemployment (2022 census)"), o.unemployment, n.unemployment, p, false)}
    ${statRow("l-informality", "🧾", T("Trabalho sem previdência", "Uninsured workers"), o.informality, n.informality, p, false)}
    ${statRow("l-degree", "🎓", T("Superior completo (25+)", "University degree (25+)"), o.degree_pct, n.degree_pct, p, true)}
    ${statRow("l-sewage", "🚿", T("Rede de esgoto (Censo 2022)", "Sewer network (2022 census)"), o.sewage_pct, n.sewage_pct, p, true)}
    ${statRow("l-internet", "📶", T("Internet em casa", "Internet at home"), o.internet_pct, n.internet_pct, p, true)}
    ${statRow("i-real_estate", "🔑", T("Domicílios alugados", "Rented homes"), o.tenure_rented, n.tenure_rented, p, null)}`;
}

// Workforce by industry with location quotients vs. the nation ("specialisation"). limit = max rows (0 = all).
export function industries(o, nation, limit = 0) {
  const n = nation.nation;
  const total = o.workers || 1;
  const nTotal = n.workers || 1;
  let rows = Object.entries(o.jobs || {})
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);
  if (limit) rows = rows.slice(0, limit);
  if (!rows.length) return `<p class="muted">${T("Sem dados de trabalho.", "No industry data.")}</p>`;
  const maxShare = rows[0][1] / total;
  return rows
    .map(([k, v]) => {
      const share = v / total;
      const nShare = (n.jobs?.[k] || 0) / nTotal;
      const lq = nShare > 0 ? share / nShare : 1;
      const x = fixed(lq, 1);
      const tip = T(`A participação é ${x}× a do país`, `Share of workers is ${x}× the national share`);
      const badge = k === "undefined" ? "" : lq >= 1.3 ? `<span class="lq hi" title="${tip}">×${x}</span>`
        : lq <= 0.6 ? `<span class="lq lo" title="${tip}">×${x}</span>` : "";
      return `<div class="ind"><span aria-hidden="true">${icon(`i-${k}`, DISTRICT_ICON[k] || "•")}</span>
        <span>${esc(industryName(nation, k))}${badge}</span><span class="n">${compact(v)} · ${pct(share, 0)}</span>
        <div class="bar"><i style="width:${(share / maxShare) * 100}%;background:${lq >= 1.3 ? "#9fd76a" : "#c9a45c"}"></i></div></div>`;
    })
    .join("");
}

export const SECTORS = [["agro", "Agropecuária", "Farming"], ["industry", "Indústria", "Industry"], ["services", "Serviços", "Services"], ["public", "Administração pública", "Public sector"]];

export function gdpRow(o) {
  if (o.gdp == null) return "";
  const perHead = o.population ? `<span class="cmp">${T(`${money(o.gdp / o.population)} por habitante`, `${money(o.gdp / o.population)} per person`)}</span>` : "";
  const sec = o.gdp_by_sector || {}, tot = SECTORS.reduce((a, [k]) => a + (sec[k] || 0), 0);
  const parts = tot > 0 ? SECTORS.filter(([k]) => sec[k] != null).sort((a, b) => sec[b[0]] - sec[a[0]])
    .map(([k, pt, en]) => `${T(pt, en)} ${pct(sec[k] / tot, 0)}`).join(" · ") : "";
  return `<div class="stat-row"><span class="sl">${icon("y-gold", "💰", { size: 14 })}${T("PIB", "GDP")}${o.gdp_year ? ` (${o.gdp_year})` : ""}</span><span><b>${money(o.gdp)}</b>${perHead}</span></div>${
    parts ? `<p class="sector-line muted">${T("Valor adicionado", "Value added")}${o.gdp_sector_year ? ` (${o.gdp_sector_year})` : ""}: ${esc(parts)}</p>` : ""}`;
}

// "▲ 6,5% desde 2010" from growth / growth_years, compared with Brazil in the tooltip.
// Empty when growth is missing (null means "not measured", never zero).
export function growthSpan(o, n = null) {
  if (!Number.isFinite(o?.growth)) return "";
  const yrs = Array.isArray(o.growth_years) && o.growth_years.length === 2 ? o.growth_years : null;
  const period = yrs ? ` ${yrs[0]}–${yrs[1]}` : "";
  const br = Number.isFinite(n?.growth) ? ` (${T("Brasil", "Brazil")} ${signedPct(n.growth)})` : "";
  const tip = `${T("Variação da população, Censos", "Population change between censuses,")}${period}: ${signedPct(o.growth)}${br}`;
  const cls = o.growth >= 0 ? "good" : "bad";
  return `<span class="growth ${cls}" title="${esc(tip)}">${o.growth >= 0 ? "▲" : "▼"} ${pct(Math.abs(o.growth))}${
    yrs ? ` <span class="since">${T("desde", "since")} ${yrs[0]}</span>` : ""}</span>`;
}

const NONE = () => T("sem dados", "no data");
const reais = (x) => (x == null ? NONE() : dollars(x));
/** A share of an area that may be tiny: "<0,1%", never a false zero. */
const areaShare = (x) => (x == null ? NONE() : x > 0 && x < 0.0005 ? `<${pct(0.001)}` : pct(x));

/**
 * What the town halls received per resident. t: {fpm, fundeb} in reais. FPM is federal money, net of the part withheld for
 * Fundeb; Fundeb is all they got from the fund, mostly state taxes. More money per head is neither good nor bad.
 * paidAsState: a missing Fundeb is the Federal District's; false for a new municipality, whose Fundeb is just not there.
 */
export function transferRows(t, people, n, state = false, paidAsState = true) {
  if (!t) return "";
  const nt = n.transfers, per = (x, p) => (x == null || !(p > 0) ? null : x / p), year = nt?.year ?? t.year ?? "";
  const row = (k, label) => statRow("l-transfers", "🏦", label, per(t[k], people), per(nt?.[k], (k === "fundeb" && nt?.fundeb_population) || n.population), reais, null);
  const sums = [
    t.fpm != null && T(`${money(t.fpm)} do FPM (pago pela União)`, `${money(t.fpm)} from FPM (paid by the federal government)`),
    t.fundeb != null && T(`${money(t.fundeb)} do Fundeb (o fundo da educação básica)`, `${money(t.fundeb)} from Fundeb (the basic education fund)`),
  ].filter(Boolean).join(T(" e ", " and "));
  return `${row("fpm", T("FPM por habitante", "FPM per person"))}${row("fundeb", T("Fundeb por habitante", "Fundeb per person"))}
    <p class="stat-note">${[
    sums && `${T(`Recebido em ${year}`, `Received in ${year}`)}: ${sums}.`,
    state ? t.fundeb != null && T("Soma das prefeituras; não inclui o governo do estado.", "Town halls added up, without the state government.")
      : T("O FPM garante um mínimo a cada município, por isso os menores recebem mais por habitante.", "FPM guarantees each municipality a minimum, so the smallest receive more per person."),
    paidAsState && t.fpm != null && t.fundeb == null && T("O Fundeb do Distrito Federal é pago como o de um estado e não entra aqui.", "The Federal District's Fundeb is paid as a state's and is not counted here."),
  ].filter(Boolean).join(" ")}</p>`;
}

/** Natural vegetation cleared, as a share of the place's area. c: {km2, by_year (optional)}. */
export function clearingRow(c, area, n) {
  if (!c || c.km2 == null) return "";
  const nc = n.clearing, y = nc?.years ?? c.years, last = y && c.by_year?.[y[1]], per = (x, a) => (x == null || !(a > 0) ? null : x / a);
  const km = (x) => `${x > 0 && x < 10 ? fixed(x, x < 0.1 ? 2 : 1) : int(x)} km²`;
  return `${statRow("l-clearing", "🌲", y ? T(`Área desmatada, ${y[0]}–${y[1]}`, `Area cleared, ${y[0]}–${y[1]}`) : T("Área desmatada", "Area cleared"), per(c.km2, area), per(nc?.km2, n.area_km2), areaShare, false)}
    <p class="stat-note">${km(c.km2)} ${T("de vegetação primária em cinco anos", "of primary vegetation in five years")}${last != null ? T(`, ${km(last)} em ${y[1]}`, `, ${km(last)} in ${y[1]}`) : ""}. ${
      T("Cada ano vai de agosto a julho. Soma o desmate legal e o ilegal; não é a taxa oficial da Amazônia.", "Each year runs from August to July. Legal and illegal clearing together; not the official Amazon rate.")}</p>`;
}

const degrees = (x) => (x == null ? NONE() : `${fixed(x, 1)}\u00a0°C`);

/** Climate normals of a place, as a panel section or null. c: {temp, warm, cold, rain}; where: "seat" (one town) or "land" (a mean over the territory). */
export function climateSection(c, n, where = "seat") {
  if (!c || c.temp == null) return null;
  const nc = n.climate, y = nc?.years, whole = (x) => `${fixed(x, 0)}\u00a0°C`;
  return { title: T("Clima", "Climate"), html: `${statRow("l-temperature", "🌡️", T("Temperatura média", "Mean temperature"), c.temp, nc?.temp, degrees, null)}${
    statRow("l-rain", "🌧️", T("Chuva por ano", "Rain per year"), c.rain, nc?.rain, (x) => (x == null ? NONE() : `${int(x)} mm`), null)}
    <p class="stat-note">${c.warm == null || c.cold == null ? "" : T(`As máximas do mês mais quente ficam em torno de ${whole(c.warm)}; as mínimas do mês mais frio, de ${whole(c.cold)}. `,
      `Highs in the hottest month are around ${whole(c.warm)}; lows in the coldest month, around ${whole(c.cold)}. `)}${
      y ? T(`Médias de ${y[0]} a ${y[1]}${where === "land" ? " em todo o território" : ""}: hoje faz mais calor.`, `Averages for ${y[0]} to ${y[1]}${where === "land" ? " over the whole territory" : ""}: today is warmer.`) : ""}</p>` };
}

const change = (v, unit) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${fixed(Math.abs(v), 1)}${unit}`;
/** Rows of the projected climate, or null. c: the `climate_future` block. The rain's sign is only as good as the models' agreement, so it is always beside it. */
export function futureSection(c, n) {
  if (c?.temp == null) return null;
  const b = n.climate_future, whole = c === b, years = b?.years || [2041, 2060], line = (ic, em, label, v, nv, unit) =>
    `<div class="stat-row"><span class="sl">${icon(ic, em, { size: 14 })}${esc(label)}</span><span><b>${change(v, unit)}</b>${whole || nv == null ? "" : `<span class="cmp">${T("Brasil", "Brazil")} ${change(nv, unit)}</span>`}</span></div>`;
  const deg = "\u00a0°C";
  return { title: T("Clima em 2050", "Climate in 2050"), html: `${line("l-future_heat", "🔥", T("Temperatura média", "Mean temperature"), c.temp, b?.temp, deg)}${
    line("l-future_heat", "🔥", T("Máximas do mês mais quente", "Highs of the hottest month"), c.warm, b?.warm, deg)}${
    line("l-future_rain", "🌦️", T("Chuva no ano", "Rain in the year"), c.rain, b?.rain, "%")}${
    c.dry == null ? "" : line("l-future_rain", "🌦️", T("Chuva nos três meses mais secos", "Rain in the driest three months"), c.dry, b?.dry, "%")}
    <p class="stat-note" style="margin:6px 0 0">${T(`Projeção para ${years[0]} a ${years[1]}, comparada com 1970 a 2000, se as emissões do mundo ficarem no meio do caminho (SSP2-4.5). Parte desse calor já chegou. Mediana de ${b?.models ?? 24} modelos do clima.`,
      `Projection for ${years[0]} to ${years[1]}, against 1970 to 2000, if the world's emissions take a middle path (SSP2-4.5). Part of this warming is already here. Median of ${b?.models ?? 24} climate models.`)}${
      c.agree == null ? "" : ` ${T(`Sobre chover mais ou menos no ano, ${pct(c.agree, 0)} deles concordam${c.agree < 0.67 ? ": é incerto" : ""}.`, `On whether the year gets wetter or drier, ${pct(c.agree, 0)} of them agree${c.agree < 0.67 ? ": it is uncertain" : ""}.`)}`}</p>` };
}

export const popLine = (o, extra = "") =>
  `<div class="cp-pop">${icon("pop", "👥", { size: 16 })} <span><b>${int(o.population)}</b> ${T("habitantes", "people")}</span>${o.workers != null ? `<span>${T(`${compact(o.workers)} ocupados`, `${compact(o.workers)} working`)}</span>` : ""}${extra}</div>`;

/** What a city is made of: "Santos/SP", or "Arranjo populacional: Teresina/PI e Timon/MA" for several municipalities. */
export function cityFull(city) {
  const total = city.counties?.length ?? 1;
  if (total < 2 || !city.full) return city.full || city.name;
  const parts = city.full.split(", "), more = total - parts.length;
  if (more > 0) parts.push(T(more > 1 ? `mais ${int(more)} municípios` : "mais 1 município", more > 1 ? `${int(more)} more municipalities` : "1 more municipality"));
  return `${T("Arranjo populacional", "Population arrangement")}: ${parts.slice(0, -1).join(", ")} ${T("e", "and")} ${parts.at(-1)}`;
}

const KIND = { nation: () => T("País", "Country"), city: () => T("Cidade", "City"), state: () => T("Estado", "State"), muni: () => T("Município", "Municipality") };

/**
 * Fill and show the panel.
 * spec: {kind: "city"|"state"|"muni", kindLabel, stripe, title, sub, headExtra, sections: [{title, html}], foot, onClose, onPedia, wire(panel)}
 */
export function showPanel(spec) {
  const panel = panelEl();
  const kind = spec.kindLabel || KIND[spec.kind]?.() || "";
  panel.dataset.kind = spec.kind;
  panel.setAttribute("aria-label", `${kind}: ${spec.title}`);
  panel.innerHTML = `
    <div class="sheet-grip" aria-hidden="true"></div>
    <div class="cp-head">
      <div class="stripe" style="background:${spec.stripe}"></div>
      <button class="icon-btn cp-close" aria-label="${T("Fechar painel (Esc)", "Close panel (Esc)")}" title="${T("Fechar (Esc)", "Close (Esc)")}">${icon("close", "✕", { size: 13 })}</button>
      <div class="cp-kind">${esc(kind)}</div>
      <h2 class="cp-name">${spec.titleHtml ?? esc(spec.title)}</h2>
      ${spec.sub ? `<div class="cp-full">${spec.sub}</div>` : ""}
      ${spec.headExtra || ""}
    </div>
    ${spec.sections.filter(Boolean).map((s) => `<section class="cp-section"><h3>${s.title}</h3>${s.html}</section>`).join("")}
    <div class="cp-foot">${spec.foot || ""} <a href="#" data-pedia>${T("Almanaque", "Almanac")} ›</a></div>`;
  panel.hidden = false;
  panel.scrollTop = 0;
  panel.classList.remove("dragging-sheet");
  panel.style.transform = "";
  document.body.classList.add("panel-open");
  panel.querySelector(".cp-close").onclick = spec.onClose;
  panel.querySelector("[data-pedia]").onclick = (e) => {
    e.preventDefault();
    spec.onPedia?.();
  };
  spec.wire?.(panel);
}

export function hidePanel() {
  const panel = panelEl();
  panel.hidden = true;
  panel.innerHTML = "";
  delete panel.dataset.kind;
  document.body.classList.remove("panel-open");
}

// Bottom-sheet swipe-down to close (mobile). Installed once.
export function installSheetSwipe(onClose) {
  const panel = panelEl();
  let start = null;
  panel.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" || !matchMedia("(max-width: 700px)").matches) return;
    // Only from the grip/head, or anywhere while the sheet is scrolled to the top.
    const fromHead = e.target.closest(".sheet-grip, .cp-head");
    if (!fromHead && panel.scrollTop > 0) return;
    if (e.target.closest("button, a, input")) return;
    start = { y: e.clientY, id: e.pointerId, dy: 0, head: !!fromHead };
  });
  panel.addEventListener("pointermove", (e) => {
    if (!start || e.pointerId !== start.id) return;
    start.dy = Math.max(0, e.clientY - start.y);
    if (start.dy > 6 && (start.head || panel.scrollTop <= 0)) {
      panel.classList.add("dragging-sheet");
      panel.style.transform = `translateY(${start.dy}px)`;
    }
  });
  const end = (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dy = start.dy;
    start = null;
    panel.classList.remove("dragging-sheet");
    panel.style.transform = "";
    if (dy > 80) onClose();
  };
  panel.addEventListener("pointerup", end);
  panel.addEventListener("pointercancel", end);
}
