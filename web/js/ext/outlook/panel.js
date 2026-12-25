// The panel of "Brazil in 2027": one small chart per national indicator (published figures as a line, the market's forecasts as a dashed
// line), the federal budget, and Brazil's own credit, jobs and amendments. d: outlook.json (docs/DATA_CONTRACTS.md).
import { esc, fixed, int, money, pct } from "../../format.js";
import { T, tx } from "../../i18n.js";
import { futureSection, showPanel } from "../../ui/infoPanel.js";
import { fiscalSection, povertySection } from "../../ui/fiscal.js";
import { socialSection } from "../../ui/social.js";
import { crashSection, creditSection, dropoutSection, foreignSection, outageSection, womenSection } from "../../ui/everyday.js";
import { exportsSection, mountExports } from "../../ui/exports.js";
import { miningSection } from "../../ui/mining.js";
import { defenceSection } from "../../ui/defence.js";
import { jobsSection, monthName, publicMoneySection } from "../../ui/cash.js";
import { mountPower, powerSection } from "../../ui/power.js";
import { day } from "../events/lib.js";

const minus = (s) => s.replace("-", "−");
/** A value of an indicator in words: "4,8%", "déficit de 0,4% do PIB". `short`: without the words around it. */
export function valueText(r, v, short = false) {
  switch (r.format) {
    case "pct": return minus(pct(v / 100, 1));
    case "pct2": return minus(`${fixed(v, 2, 1)}%`);
    case "gdp": return short ? pct(v / 100, 1) : T(`${pct(v / 100, 1)} do PIB`, `${pct(v / 100, 1)} of GDP`);
    case "balance": {
      const zero = Math.abs(v) < 0.005, x = `${fixed(Math.abs(v), 2, 1)}%`;
      return zero ? T("equilíbrio", "balanced") : short ? T(`${v < 0 ? "déficit" : "superávit"} ${x}`, `${v < 0 ? "deficit" : "surplus"} ${x}`)
        : T(`${v < 0 ? "déficit" : "superávit"} de ${x} do PIB`, `${v < 0 ? "deficit" : "surplus"} of ${x} of GDP`);
    }
    case "brl": return T(`R$\u00a0${fixed(v, 2)}`, `R$${fixed(v, 2)}`);
    case "brl0": return T(`R$\u00a0${int(v)}`, `R$${int(v)}`);
    case "usd": return T(`US$\u00a0${fixed(v / 1000, 0)}\u00a0bi`, `US$${fixed(v / 1000, 0)}B`);
    default: return int(v);
  }
}

const W = 320, H = 56, PAD = 5;
const at = (ym) => +ym.slice(0, 4) + (+ym.slice(5) - 0.5) / 12;
/** The points of one chart: [{t, v, text, ahead}], the forecast of a year placed at its December. */
export const chartPoints = (r, years) => [
  ...r.points.map(([m, v]) => ({ t: at(m), v, when: monthName(m) })),
  ...(r.forecast || []).map((v, i) => ({ t: years[i] + 11.5 / 12, v, when: String(years[i]), ahead: true })),
];
function chart(r, d) {
  const pts = chartPoints(r, d.years), t0 = 2016, t1 = d.years.at(-1) + 1, zero = r.format === "balance" || r.key === "gdp";
  const vs = pts.map((p) => p.v), lo = Math.min(...vs, ...(zero ? [0] : [])), hi = Math.max(...vs, ...(zero ? [0] : []));
  const x = (t) => ((t - t0) / (t1 - t0)) * W, y = (v) => H - PAD - ((v - lo) / (hi - lo || 1)) * (H - 2 * PAD);
  const path = (list) => list.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join("");
  const past = pts.filter((p) => !p.ahead), ahead = pts.filter((p) => p.ahead), now = past.at(-1);
  return `<div class="ol-plot" data-chart="${esc(r.key)}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    ${zero ? `<path class="ol-zero" d="M0 ${y(0).toFixed(1)}H${W}"/>` : ""}
    <path class="ol-line" d="${path(past)}"/>${ahead.length ? `<path class="ol-ahead" d="${path([now, ...ahead])}"/>` : ""}<path class="ol-cursor" d="" hidden/></svg>
    <span class="ol-dot" style="left:${((x(now.t) / W) * 100).toFixed(2)}%;top:${((y(now.v) / H) * 100).toFixed(2)}%"></span>
    <span class="ol-x"><i>2016</i><i>${d.years.at(-1)}</i></span></div>`;
}

const indicator = (r, d) => `<div class="ol-item"><div class="ol-top"><span class="ol-name">${esc(tx(r, "name"))}</span><b>${esc(valueText(r, r.value))}</b></div>
  <p class="ol-when" data-read="${esc(r.key)}">${esc(tx(r, "when"))}</p>${chart(r, d)}${
  r.forecast ? `<dl class="ol-fc" aria-label="${T("Previsão do mercado", "Market forecast")} ${esc(tx(r, "ahead"))}">${r.forecast.map((v, i) => `<div><dt>${d.years[i]}</dt><dd>${esc(valueText(r, v, true))}</dd></div>`).join("")}</dl>` : ""}
  <p class="stat-note ol-what">${esc(tx(r, "description"))}</p></div>`;

const PARTS = {
  pensions: ["Aposentadorias e pensões (INSS)", "Pensions (INSS)"], staff: ["Servidores ativos e aposentados", "Civil servants, active and retired"], other_mandatory: ["Outros gastos obrigatórios", "Other mandatory spending"],
  controlled: ["Obrigatórios com controle, como Bolsa Família e saúde", "Mandatory but managed, such as Bolsa Família and health"], discretionary: ["Livre (discricionário)", "Free (discretionary)"],
};
export const freeShare = (b, i) => b.millions.discretionary[i] / b.millions.spending[i];
function budget(b) {
  const k = b.years.length - 1, m = b.millions, all = m.spending[k];
  const rows = [...b.parts].sort((x, y) => m[y][k] - m[x][k]).map((p) => `<div class="yr-bar noic${p === "discretionary" ? " strong" : ""}"><span class="yr-bl">${esc(T(...PARTS[p]))}</span>
    <span class="yr-bv">${money(m[p][k] * 1e6)} · ${pct(m[p][k] / all, 1)}</span><span class="yr-track"><i style="width:${((m[p][k] / all) * 100).toFixed(1)}%"></i></span></div>`).join("");
  const primary = m.primary[k];
  return `<p class="ol-lead">${T(`De cada R$ 100 gastos, o governo escolheu onde pôr <b>${dolar(freeShare(b, k))}</b>. Em ${b.years[0]}, eram ${dolar(freeShare(b, 0))}.`,
    `Out of every R$100 spent, the government chose where to put <b>${dolar(freeShare(b, k))}</b>. In ${b.years[0]} it was ${dolar(freeShare(b, 0))}.`)}</p>
    <div style="--yc:var(--gold)">${rows}</div>
    <p class="stat-note" style="margin:6px 0 0">${T(`Gastou ${money(all * 1e6)}. Arrecadou ${money(m.revenue[k] * 1e6)}, dos quais ${money(m.shared[k] * 1e6)} foram para estados e municípios. Resultado: ${primary < 0 ? "déficit" : "superávit"} de ${money(Math.abs(primary) * 1e6)}, antes dos juros da dívida.`,
      `It spent ${money(all * 1e6)}. It collected ${money(m.revenue[k] * 1e6)}, of which ${money(m.shared[k] * 1e6)} went to states and municipalities. Result: a ${primary < 0 ? "deficit" : "surplus"} of ${money(Math.abs(primary) * 1e6)}, before interest on the debt.`)}</p>
    <p class="stat-note" style="margin:4px 0 0">${esc(tx(b, "note"))}</p>`;
}
const dolar = (share) => T(`R$\u00a0${fixed(share * 100, 1)}`, `R$${fixed(share * 100, 1)}`);

export function openOutlook(d, nation, { onClose, onPedia, loadData, openAlmanac }) {
  const n = nation.nation, by = new Map(d.indicators.map((r) => [r.key, r]));
  showPanel({
    kind: "nation", kindLabel: T("O país que o presidente recebe", "The country the president takes over"), stripe: "#1f6b45",
    title: T("Brasil em 2027", "Brazil in 2027"),
    sub: `<p class="ol-key"><span class="ol-k1"></span>${T("dado publicado", "published figure")} <span class="ol-k2"></span>${T(`previsão do mercado em ${day(d.forecast_date)}`, `market forecast on ${day(d.forecast_date)}`)}</p>`,
    sections: [
      { title: T("Economia", "Economy"), html: d.indicators.map((r) => indicator(r, d)).join("") + `<p class="stat-note" style="margin:6px 0 0">${esc(tx(d, "note"))}</p>` },
      { title: T(`Orçamento federal de ${d.budget.year}`, `Federal budget of ${d.budget.year}`), html: budget(d.budget) },
      powerSection("nation"),
      jobsSection(n.jobs_balance, n.population, n, n.pulse),
      publicMoneySection(n, n, "nation"),
      fiscalSection(n.fiscal, n.population, n, "nation"),
      povertySection(n.poverty, n),
      socialSection(n.social, n.population, n.formal_total, n),
      dropoutSection(n, n),
      womenSection(n, n),
      crashSection(n, n),
      outageSection(n, n),
      creditSection(n, n),
      foreignSection(n, n),
      exportsSection(n.exports?.exports, n.exports?.year, n.population, n, true),
      miningSection(n.mining, n.population, n.area_km2, n),
      defenceSection(n.defence),
      futureSection(n.climate_future, n),
    ],
    foot: `${T("Fontes: Banco Central (SGS e Focus), IBGE, Tesouro Nacional, Ministério do Trabalho, Portal da Transparência, MDS, Ministério das Cidades, INEP, Ministério da Saúde, Ministério da Justiça, PRF, ANEEL, INSS, MDIC, ANM, MapBiomas, Ministério da Defesa, WorldClim, TSE e Senado", "Sources: Banco Central (SGS and Focus), IBGE, National Treasury, Ministry of Labour, Portal da Transparência, MDS, Ministry of Cities, INEP, Ministry of Health, Ministry of Justice, PRF, ANEEL, INSS, MDIC, ANM, MapBiomas, Ministry of Defence, WorldClim, TSE and Senate")}.`,
    onClose, onPedia,
    wire(panel) {
      mountPower(panel, {}, loadData, openAlmanac);
      mountExports(panel, { kind: "place", key: "1" }, loadData);
      // Pointing at a chart reads its nearest month in the line under the name; the forecasts are also written out below it.
      panel.querySelectorAll("[data-chart]").forEach((el) => {
        const r = by.get(el.dataset.chart), pts = chartPoints(r, d.years), read = panel.querySelector(`[data-read="${r.key}"]`), cursor = el.querySelector(".ol-cursor");
        const move = (e) => {
          const box = el.getBoundingClientRect(), t = 2016 + ((e.clientX - box.left) / box.width) * (d.years.at(-1) + 1 - 2016);
          const p = pts.reduce((a, q) => (Math.abs(q.t - t) < Math.abs(a.t - t) ? q : a)), cx = (((p.t - 2016) / (d.years.at(-1) + 1 - 2016)) * W).toFixed(1);
          read.textContent = `${p.when}${p.ahead ? T(" (previsão)", " (forecast)") : ""}: ${valueText(r, p.v)}`;
          cursor.setAttribute("d", `M${cx} 0V${H}`);
          cursor.removeAttribute("hidden");
        };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerdown", move);
        el.addEventListener("pointerleave", () => { read.textContent = tx(r, "when"); cursor.setAttribute("hidden", ""); });
      });
    },
  });
}
