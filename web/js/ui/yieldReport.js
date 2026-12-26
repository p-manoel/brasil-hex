// Top-bar reports: click a national stat (population, a yield, unemployment) for a dropdown with its definition, what
// makes it up, and state / city leaderboards.
//
// The first half is pure data (statDefs, buildReport): plain objects from nation.json, states.json, cities.json and
// lenses.json, no DOM, so it is easy to check from the console (`window.__app.reports`). The second half renders.
import { compact, dollars, esc, fixed, int, money, pct, signedPct } from "../format.js";
import { hasIcon } from "../icons.js";
import { yieldIcon } from "../yieldIcons.js";
import { icon, glyph } from "./icon.js";
import { DISTRICT_ICON, SECTORS, industryName } from "./infoPanel.js";
import { T, tx } from "../i18n.js";

export { signedPct };
export const CITY_MIN = 250000; // cities in growth / specialisation / per-person rankings
export const BIG_CITY_MIN = 500000; // cities in the unemployment rankings
const TOP = 8;
// A related map lens for some reports (shown only when lenses.json has it). These are related measures, not the
// report's own total, and the button says so.
const LENS_FOR = { population: "density", gold: "gdp_pc", food: "farmland", science: "degree", faith: "religion", unemployment: "informality" };
// The industries behind a yield that counts workers (CNAE B-F and R).
const YIELD_INDUSTRIES = { production: ["mining", "manufacturing", "electricity", "water", "construction"], culture: ["arts"] };
// The advisor dashboard (ext/advisors) that explores each report further; `industry` preselects the Economy
// advisor's specialisation ranking. Buttons show only when the advisors extension is installed.
const ADVISOR_FOR = {
  population: [{ id: "territorio", label: T("Território", "Land") }],
  gold: [{ id: "economia", label: T("Economia", "Economy") }],
  food: [{ id: "campo", label: T("Campo", "Farming") }],
  production: [{ id: "economia", label: T("Economia", "Economy") }],
  science: [{ id: "conhecimento", label: T("Conhecimento", "Knowledge") }],
  culture: [{ id: "trabalho", label: T("Trabalho", "Work") }],
  unemployment: [{ id: "trabalho", label: T("Trabalho", "Work") }],
};
const advisorApp = () => (typeof window !== "undefined" && window.__app?.hasMode?.("advisor") ? window.__app : null);

const BR = () => T("Brasil", "Brazil");
const fin = Number.isFinite;
const ratio = (a, b) => (fin(a) && fin(b) && b > 0 ? a / b : null);
const PEOPLE = 1e5; // "per 100,000 people"

// Counts for leaderboards: every digit up to a million, then two decimals (1,12 mi vs 1,11 mi rather than 1,1 mi twice).
export function count3(n) {
  if (!fin(n)) return "–";
  const a = Math.abs(n);
  if (a >= 1e12) return fixed(n / 1e12, 2) + T("\u00a0tri", "T");
  if (a >= 1e9) return fixed(n / 1e9, a >= 1e11 ? 0 : a >= 1e10 ? 1 : 2) + T("\u00a0bi", "B");
  if (a >= 1e6) return fixed(n / 1e6, a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2) + T("\u00a0mi", "M");
  return int(n);
}

// Formats a value of a stat ("brl" → R$, "rate" → %, anything else → compact count).
export function fmtStat(def, v) {
  if (!fin(v)) return "–";
  if (def.unit === "brl") return money(v);
  if (def.unit === "rate") return pct(v);
  return compact(v);
}

// Every top-bar stat in display order: population, the yields from nation.json, unemployment.
export function statDefs(nation) {
  const n = nation?.nation || {}, vintage = tx(nation, "vintage") || "";
  const yields = (nation?.yields || []).map((y) => ({
    key: y.key,
    label: tx(y, "label"),
    name: y.key === "gold" ? `${tx(y, "label")} (${T("PIB", "GDP")})` : tx(y, "label"),
    color: y.color,
    yield: y,
    unit: y.unit,
    description: tx(y, "description") || "",
    source: y.key === "gold" ? tx(nation, "gdp_vintage") || "" : YIELD_INDUSTRIES[y.key] ? vintage : "", // the others name theirs in the description
    value: n.yields?.[y.key] ?? null,
  }));
  return [
    {
      key: "population", label: T("População", "Population"), name: T("População", "Population"), color: "#e8dcc0", iconId: "pop", emoji: "👥", unit: "people",
      description: T("Moradores no Censo 2022.", "Residents in the 2022 census."), source: vintage, value: n.population ?? null,
    },
    ...yields,
    {
      key: "unemployment", label: T("Desemprego", "Unemployment"), name: T("Taxa de desemprego", "Unemployment rate"), color: "#e8dcc0", iconId: "unemployment", emoji: "😐",
      unit: "rate", description: T("Pessoas que procuram trabalho ÷ força de trabalho.", "People looking for work ÷ labour force."), source: vintage, value: n.unemployment ?? null,
    },
  ];
}

const industryIcon = (k) => (hasIcon(`i-${k}`) ? `i-${k}` : null);

// Areas the leaderboards rank: states (index into states.json = world.json states) and cities.
function areas(states, cities) {
  const st = (Array.isArray(states) ? states : [])
    .map((o, i) => (o ? { kind: "state", ref: i, name: o.name || o.abbr || "?", sub: o.abbr || "", o } : null))
    .filter(Boolean);
  const cs = (Array.isArray(cities) ? cities : []).map((c) => ({ kind: "city", ref: c.id, name: c.name, sub: (c.states || []).join("–"), o: c }));
  return { st, cs };
}

// Sorted [{r, v}] of every area with a value (null values are skipped, never ranked as 0).
const sorted = (list, valueOf, min = 0) => list
  .filter((r) => !min || (r.o.population ?? 0) >= min)
  .map((r) => ({ r, v: valueOf(r.o) }))
  .filter((x) => fin(x.v))
  .sort((a, b) => b.v - a.v);

// Top TOP rows by valueOf(o). opts: {asc, min (population), fmt, exact (full-precision text for the tooltip), subOf}
function rank(list, valueOf, { asc = false, min = 0, fmt = count3, exact = int, subOf = null } = {}) {
  const all = sorted(list, valueOf, min);
  if (asc) all.reverse();
  return all.slice(0, TOP)
    .map(({ r, v }, i) => ({ rank: i + 1, kind: r.kind, ref: r.ref, name: r.name, sub: subOf ? subOf(r.o) : r.sub, value: v, text: fmt(v), exact: exact ? exact(v) : "" }));
}

const citiesFrom = (min) => T(`Cidades com ${compact(min)} habitantes ou mais.`, `Cities of ${compact(min)}+ people.`);

/**
 * The report for one stat, as plain data:
 * {key, def, total, totalText, context: [str], definition, source,
 *  breakdown: {title, note, groups: [{title, rows: [{label, full, iconId, emoji, value, text, sub, tone, strong}]}],
 *              collapseAfter} | null,
 *  boards: {modes: [{id, label, hint, states: [row], cities: [row]}]},   row: {rank, kind, ref, name, sub, value, text}
 *  lens: {id, name, unit, year} | null}
 */
export function buildReport(key, { nation, states, cities, lenses } = {}) {
  const def = statDefs(nation).find((d) => d.key === key);
  if (!def) return null;
  const n = nation.nation || {};
  const { st, cs } = areas(states, cities);
  const rep = {
    key, def, total: def.value, totalText: fmtStat(def, def.value), context: [], definition: def.description, source: def.source,
    breakdown: null, boards: { modes: [] }, lens: null,
  };
  const lens = (lenses || []).find((l) => l.id === LENS_FOR[key]);
  if (lens) rep.lens = { id: lens.id, name: tx(lens, "name") || lens.id, unit: tx(lens, "unit") || "", year: lens.year || "" };

  if (def.yield?.note) rep.definition += ` ${tx(def.yield, "note")}`;
  if (key === "population") reportPopulation(rep, n, st, cs);
  else if (key === "unemployment") reportUnemployment(rep, n, st, cs);
  else if (def.unit === "brl") reportMoney(rep, def, n, st, cs);
  else if (YIELD_INDUSTRIES[key]) reportJobs(rep, def, nation, n, st, cs);
  else reportCount(rep, def, n, st, cs);
  return rep;
}

function reportPopulation(rep, n, st, cs) {
  const yrs = Array.isArray(n.growth_years) && n.growth_years.length === 2 ? n.growth_years : null;
  const since = yrs ? T(` desde ${yrs[0]}`, ` since ${yrs[0]}`) : "";
  if (fin(n.growth)) rep.context.push(`${signedPct(n.growth)}${since} (${T("Censos", "censuses")})`);
  const emp = ratio(n.workers, n.population);
  if (emp != null) rep.context.push(T(`${compact(n.workers)} ocupados, ${pct(emp)} dos moradores`, `${compact(n.workers)} working, ${pct(emp)} of residents`));

  const g = (o) => o.growth;
  const row = (x) => ({ label: x.r.name, sub: x.r.kind === "city" ? x.r.sub : "", value: x.v, text: signedPct(x.v), tone: x.v >= 0 ? "good" : "bad" });
  const groups = [];
  if (fin(n.growth)) groups.push({ rows: [{ label: BR(), value: n.growth, text: signedPct(n.growth), tone: n.growth >= 0 ? "good" : "bad", strong: true }] });
  const extremes = (list, up, down) => {
    if (list.length < 2) return;
    const k = Math.min(3, Math.floor(list.length / 2));
    groups.push({ title: up, rows: list.slice(0, k).map(row) });
    groups.push({ title: down, rows: list.slice(-k).reverse().map(row) });
  };
  extremes(sorted(st, g), T("Estados que mais cresceram", "Fastest-growing states"), T("Estados que menos cresceram", "Slowest-growing states"));
  const plus = `(${compact(CITY_MIN)}+)`;
  extremes(sorted(cs, g, CITY_MIN), T(`Cidades que mais cresceram ${plus}`, `Fastest-growing cities ${plus}`), T(`Cidades que menos cresceram ${plus}`, `Slowest-growing cities ${plus}`));
  if (groups.length) rep.breakdown = { title: `${T("Variação da população", "Population change")}${yrs ? ` ${yrs[0]}–${yrs[1]}` : ""}`, groups };

  const o = { fmt: signedPct, exact: (v) => signedPct(v, 2) };
  rep.boards.modes = [
    { id: "abs", label: T("Maiores", "Largest"), states: rank(st, (x) => x.population), cities: rank(cs, (x) => x.population) },
    { id: "rel", label: T("Maior crescimento", "Fastest growing"), hint: citiesFrom(CITY_MIN), states: rank(st, g, o), cities: rank(cs, g, { ...o, min: CITY_MIN }) },
  ];
}

function reportUnemployment(rep, n, st, cs) {
  const u = (o) => o.unemployment;
  if (n.unemployment > 0) {
    const k = Math.round(1 / n.unemployment);
    rep.context.push(T(`Cerca de 1 em cada ${k} pessoas na força de trabalho procura emprego`, `About 1 in ${k} people in the labour force is looking for work`));
  }
  const ss = sorted(st, u);
  if (ss.length >= 2) rep.context.push(T(`Entre os estados, de ${pct(ss.at(-1).v)} a ${pct(ss[0].v)}`, `States range from ${pct(ss.at(-1).v)} to ${pct(ss[0].v)}`));

  const tone = (v) => (!fin(n.unemployment) || Math.abs(v / n.unemployment - 1) < 0.03 ? null : v > n.unemployment ? "bad" : "good");
  const row = (label, x) => ({ label: `${label}: ${x.r.name}`, sub: x.r.kind === "city" ? x.r.sub : "", value: x.v, text: pct(x.v), tone: tone(x.v) });
  const spread = (list) => (list.length >= 3 ? [row(T("Maior", "Highest"), list[0]), row(T("Mediana", "Median"), list[Math.floor(list.length / 2)]), row(T("Menor", "Lowest"), list.at(-1))] : []);
  const groups = [];
  if (fin(n.unemployment)) groups.push({ rows: [{ label: BR(), value: n.unemployment, text: pct(n.unemployment), strong: true }] });
  const sRows = spread(ss), cRows = spread(sorted(cs, u, BIG_CITY_MIN));
  if (sRows.length) groups.push({ title: T("Estados", "States"), rows: sRows });
  if (cRows.length) groups.push({ title: `${T("Cidades grandes", "Large cities")} (${compact(BIG_CITY_MIN)}+)`, rows: cRows });
  if (groups.length) rep.breakdown = { title: T("Diferenças", "Spread"), groups };

  const hint = citiesFrom(BIG_CITY_MIN), o = { fmt: pct, exact: (v) => pct(v, 2) };
  rep.boards.modes = [
    { id: "abs", label: T("Maiores", "Highest"), hint, states: rank(st, u, o), cities: rank(cs, u, { ...o, min: BIG_CITY_MIN }) },
    { id: "rel", label: T("Menores", "Lowest"), hint, states: rank(st, u, { ...o, asc: true }), cities: rank(cs, u, { ...o, asc: true, min: BIG_CITY_MIN }) },
  ];
}

// Gold (GDP) and Food (farm value added): reais.
function reportMoney(rep, def, n, st, cs) {
  const key = def.key, gold = key === "gold", y = (o) => o.yields?.[key];
  const year = gold ? n.gdp_year : def.yield?.year;
  const pp = ratio(rep.total, n.population);
  if (pp != null) rep.context.push(T(`${dollars(pp)} por habitante`, `${dollars(pp)} per person`));
  if (year) rep.context.push(T(`Ano ${year}, em reais daquele ano`, `Year ${year}, in that year's reais`));
  const sec = n.gdp_by_sector || {}, tot = SECTORS.reduce((a, [k]) => a + (sec[k] || 0), 0);
  if (!gold && fin(ratio(rep.total, tot))) rep.context.push(T(`${pct(rep.total / tot)} de todo o valor adicionado`, `${pct(rep.total / tot)} of all value added`));
  if (gold && tot > 0) {
    const ICON = { agro: ["i-agriculture", "🌾"], industry: ["i-manufacturing", "🏭"], services: ["i-trade", "🛍️"], public: ["i-public_admin", "🏛️"] };
    const rows = SECTORS.filter(([k]) => fin(sec[k])).sort((a, b) => sec[b[0]] - sec[a[0]])
      .map(([k, pt, en]) => ({ label: T(pt, en), iconId: ICON[k][0], emoji: ICON[k][1], value: sec[k], text: money(sec[k]), sub: pct(sec[k] / tot) }));
    rep.breakdown = {
      title: `${T("Valor adicionado por setor", "Value added by sector")}${n.gdp_sector_year ? ` (${n.gdp_sector_year})` : ""}`,
      note: T("O IBGE publica os setores só até este ano; o total do PIB é mais novo e inclui impostos.", "IBGE publishes sectors only up to this year; the GDP total is newer and includes taxes."), groups: [{ rows }],
    };
    rep.definition += ` ${T("O PIB conta onde a produção é registrada, não a renda de quem mora ali.", "GDP counts where output is booked, not what residents earn.")}`;
  }
  const o = { fmt: money, exact: dollars }, perPerson = (x) => ratio(y(x), x.population);
  rep.boards.modes = [
    { id: "abs", label: T("Maior valor", "Largest"), states: rank(st, y, o), cities: rank(cs, y, o) },
    {
      id: "rel", label: T("Por habitante", "Per person"), hint: `${T("Dividido pela população de 2022.", "Divided by the 2022 population.")} ${citiesFrom(CITY_MIN)}`,
      states: rank(st, perPerson, { fmt: dollars, exact: dollars }), cities: rank(cs, perPerson, { fmt: dollars, exact: dollars, min: CITY_MIN }),
    },
  ];
}

// Production and Culture: residents working in some industries.
function reportJobs(rep, def, nation, n, st, cs) {
  const key = def.key, y = (o) => o.yields?.[key];
  const nShare = ratio(rep.total, n.workers);
  if (nShare != null) rep.context.push(T(`${pct(nShare)} dos ${compact(n.workers)} ocupados`, `${pct(nShare)} of the ${compact(n.workers)} working`));
  const per1k = ratio(rep.total, n.population);
  if (per1k != null) rep.context.push(T(`${fixed(per1k * 1000, 0)} por mil habitantes`, `${fixed(per1k * 1000, 0)} per 1,000 residents`));
  const rows = YIELD_INDUSTRIES[key].filter((k) => fin(n.jobs?.[k])).map((k) => ({
    label: industryName(nation, k), iconId: industryIcon(k), emoji: DISTRICT_ICON[k] || "•", value: n.jobs[k], text: compact(n.jobs[k]),
    sub: n.workers ? T(`${pct(n.jobs[k] / n.workers)} dos ocupados`, `${pct(n.jobs[k] / n.workers)} of workers`) : "",
  })).sort((a, b) => b.value - a.value);
  if (rows.length) rep.breakdown = { title: T("Ocupados por atividade", "Workers by industry"), note: T("Contados onde moram.", "Counted where they live."), groups: [{ rows }] };

  const lq = (o) => (nShare ? ratio(ratio(y(o), o.workers), nShare) : null);
  const subOf = (o) => { const s = ratio(y(o), o.workers); return s != null ? T(`${pct(s)} dos ocupados`, `${pct(s)} of workers`) : ""; };
  const o = { fmt: (v) => `×${fixed(v, 2)}`, exact: (v) => `×${fixed(v, 3)}`, subOf };
  rep.boards.modes = [
    { id: "abs", label: T("Mais gente", "Most workers"), states: rank(st, y), cities: rank(cs, y) },
    {
      id: "rel", label: T("Especialização", "Specialisation"),
      hint: `${T(`Parcela dos ocupados do lugar ÷ a do país (${pct(nShare)}).`, `The area's share of workers ÷ the national share (${pct(nShare)}).`)} ${citiesFrom(CITY_MIN)}`,
      states: rank(st, lq, o), cities: rank(cs, lq, { ...o, min: CITY_MIN }),
    },
  ];
}

// Science and Faith: things counted (graduate faculty, religious organisations' units).
function reportCount(rep, def, n, st, cs) {
  const y = (o) => o.yields?.[def.key], unit = tx(def.yield, "unit_label") || tx(def.yield, "unit") || "";
  const per = (o) => { const x = ratio(y(o), o.population); return x == null ? null : x * PEOPLE; };
  const all = per(n);
  if (all != null) rep.context.push(T(`${fixed(all, 1)} ${unit} por 100 mil habitantes`, `${fixed(all, 1)} per 100,000 residents`));
  if (def.yield?.year) rep.context.push(`${T("Ano", "Year")} ${def.yield.year}`);
  const f = { fmt: (v) => fixed(v, 1), exact: (v) => fixed(v, 2) };
  rep.boards.modes = [
    { id: "abs", label: T("Maior número", "Most"), states: rank(st, y), cities: rank(cs, y) },
    {
      id: "rel", label: T("Por 100 mil hab.", "Per 100,000"), hint: citiesFrom(CITY_MIN),
      states: rank(st, per, f), cities: rank(cs, per, { ...f, min: CITY_MIN }),
    },
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// DOM

const defIcon = (def, size) => yieldIcon(def.key, size) || (def.yield ? glyph(def.yield, size) : icon(def.iconId, def.emoji, { size }));

function barsHtml(bd, expanded) {
  const all = bd.groups.flatMap((g) => g.rows);
  const max = Math.max(0, ...all.map((r) => Math.abs(r.value)));
  let shown = 0;
  const limit = bd.collapseAfter && !expanded ? bd.collapseAfter : Infinity;
  const groups = bd.groups
    .map((g) => {
      const rows = g.rows
        .filter(() => shown++ < limit)
        .map((r) => {
          const w = max > 0 ? (Math.abs(r.value) / max) * 100 : 0;
          const ic = r.iconId || r.emoji ? `<span class="yr-bic" aria-hidden="true">${icon(r.iconId, r.emoji, { size: 15 })}</span>` : "";
          const tip = [r.full || r.label, r.sub, r.text].filter(Boolean).join(" · ");
          return `<div class="yr-bar${r.strong ? " strong" : ""}${ic ? "" : " noic"}" title="${esc(tip)}">
            ${ic}<span class="yr-bl">${esc(r.label)}${r.sub ? ` <span class="muted">${esc(r.sub)}</span>` : ""}</span>
            <span class="yr-bv${r.tone ? " " + r.tone : ""}">${esc(r.text)}</span>
            <span class="yr-track"><i class="${r.tone || ""}" style="width:${w.toFixed(1)}%"></i></span></div>`;
        })
        .join("");
      if (!rows) return "";
      return `${g.title ? `<h4>${esc(g.title)}</h4>` : ""}${rows}`;
    })
    .join("");
  const more = bd.collapseAfter && all.length > bd.collapseAfter
    ? `<button class="yr-more" data-more aria-expanded="${expanded}">${expanded ? T("Mostrar menos", "Show fewer") : T(`Mostrar todos (${all.length})`, `Show all ${all.length}`)}</button>` : "";
  return groups + more;
}

function boardHtml(rows) {
  if (!rows?.length) return `<p class="muted yr-empty">${T("Sem dados.", "No data.")}</p>`;
  const max = Math.max(0, ...rows.map((r) => Math.abs(r.value)));
  return `<ol class="yr-list">${rows
    .map((r) => {
      const w = max > 0 ? (Math.abs(r.value) / max) * 100 : 0;
      const tip = `${T("Abrir", "Open")} ${r.name}${r.exact && r.exact !== r.text ? ` (${r.exact})` : ""}`;
      return `<li><button class="yr-row" data-kind="${r.kind}" data-ref="${esc(r.ref)}" title="${esc(tip)}">
        <span class="yr-rk">${r.rank}</span>
        <span class="yr-nm">${esc(r.name)}${r.sub ? ` <span class="muted">${esc(r.sub)}</span>` : ""}</span>
        <span class="yr-v">${esc(r.text)}</span>
        <span class="yr-track"><i style="width:${w.toFixed(1)}%"></i></span></button></li>`;
    })
    .join("")}</ol>`;
}

/**
 * Wire the top-bar buttons (rendered by topbar.js with data-report="<key>") to the dropdown #yield-report.
 * opts: {nation, states, cities, lenses (array), onState(index), onCity(city), onLens(lensId)}
 */
export function initYieldReports(opts) {
  const bar = document.getElementById("yields");
  const pop = document.getElementById("yield-report");
  const none = { open() {}, close() {}, toggle() {}, get isOpen() { return false; }, build: () => null };
  if (!bar || !pop) return none;
  const data = { nation: opts.nation, states: opts.states, cities: opts.cities, lenses: opts.lenses };
  const cityById = new Map((opts.cities || []).map((c) => [String(c.id), c]));
  const cache = new Map();
  const build = (key) => {
    if (!cache.has(key)) cache.set(key, buildReport(key, data));
    return cache.get(key);
  };
  let current = null; // {key, btn, rep}
  let tab = opts.states?.length ? "states" : "cities"; // remembered across reports
  let mode = "abs";
  let expanded = false;

  const buttons = () => [...bar.querySelectorAll("[data-report]")];
  const isMobile = () => matchMedia("(max-width: 700px)").matches;

  function position() {
    if (!current) return;
    const top = document.getElementById("topbar")?.getBoundingClientRect().bottom ?? 40;
    pop.style.top = Math.round(top) + (isMobile() ? 0 : 6) + "px";
    if (isMobile()) {
      pop.style.left = "";
      return;
    }
    const r = current.btn.getBoundingClientRect();
    const w = pop.offsetWidth || 440;
    const left = Math.max(8, Math.min(innerWidth - w - 8, r.left - 14));
    pop.style.left = Math.round(left) + "px";
  }

  function render() {
    const { rep } = current;
    const def = rep.def;
    const modes = rep.boards.modes;
    if (!modes.some((m) => m.id === mode)) mode = modes[0]?.id || "abs";
    const m = modes.find((x) => x.id === mode);
    const hasStates = modes.some((x) => x.states.length), hasCities = modes.some((x) => x.cities.length);
    if (tab === "states" && !hasStates && hasCities) tab = "cities";
    pop.style.setProperty("--yc", def.color || "var(--gold-bright)");
    pop.innerHTML = `
      <div class="yr-head">
        <span class="yr-ic" style="color:${esc(def.color)}">${defIcon(def, 30)}</span>
        <div class="yr-titles"><div class="yr-kind">${T("Relatório nacional", "National report")}</div><h2 id="yr-title">${esc(def.name)}</h2></div>
        <button class="icon-btn yr-close" aria-label="${T("Fechar relatório (Esc)", "Close report (Esc)")}" title="${T("Fechar (Esc)", "Close (Esc)")}">${icon("close", "✕", { size: 12 })}</button>
      </div>
      <div class="yr-total"><b style="color:${esc(def.color)}">${esc(rep.totalText)}</b>
        ${rep.context.length ? `<ul class="yr-ctx">${rep.context.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}</div>
      ${rep.definition ? `<p class="yr-def">${esc(rep.definition)}</p>` : ""}
      ${rep.source ? `<div class="yr-src">${T("Fonte", "Source")}: ${esc(rep.source)}</div>` : ""}
      ${rep.breakdown ? `<section class="yr-sec"><h3>${esc(rep.breakdown.title)}</h3>
        ${rep.breakdown.note ? `<p class="yr-note">${esc(rep.breakdown.note)}</p>` : ""}
        <div class="yr-bars">${barsHtml(rep.breakdown, expanded)}</div></section>` : ""}
      ${modes.length ? `<section class="yr-sec"><h3>${T("Classificação", "Leaderboards")}</h3>
        <div class="yr-controls">
          <div class="yr-tabs" role="tablist" aria-label="${T("Lugares", "Areas")}">
            <button role="tab" id="yr-tab-states" data-tab="states" aria-controls="yr-board" aria-selected="${tab === "states"}" tabindex="${tab === "states" ? 0 : -1}" ${hasStates ? "" : "disabled"}>${T("Estados", "States")}</button>
            <button role="tab" id="yr-tab-cities" data-tab="cities" aria-controls="yr-board" aria-selected="${tab === "cities"}" tabindex="${tab === "cities" ? 0 : -1}" ${hasCities ? "" : "disabled"}>${T("Cidades", "Cities")}</button>
          </div>
          ${modes.length > 1 ? `<div class="yr-modes" role="group" aria-label="${T("Classificação", "Ranking")}">${modes
            .map((x) => `<button data-mode="${x.id}" aria-pressed="${x.id === mode}">${esc(x.label)}</button>`).join("")}</div>` : ""}
        </div>
        <p class="yr-note yr-hint">${esc(m?.hint || "")}</p>
        <div id="yr-board" role="tabpanel" aria-labelledby="yr-tab-${tab}">${boardHtml(m?.[tab])}</div></section>` : ""}
      ${rep.lens ? `<div class="yr-foot"><p class="yr-note yr-lens-note">${T("Medida relacionada, não este total:", "Related measure, not this total:")} ${esc(rep.lens.unit || rep.lens.name)}${rep.lens.year ? ` (${esc(rep.lens.year)})` : ""}.</p>
        <button class="btn yr-lens" data-lens="${esc(rep.lens.id)}">${icon("layers", "🗺️", { size: 14 })}${T("Ver no mapa:", "On the map:")} ${esc(rep.lens.name)}</button></div>` : ""}
      ${advisorButtons(rep.key)}`;
  }

  // "Open advisor" buttons (ext/advisors): a full dashboard on the report's subject.
  function advisorButtons(key) {
    const list = advisorApp() ? ADVISOR_FOR[key] || [] : [];
    if (!list.length) return "";
    return `<div class="yr-foot yr-adv">${list.map((a) => `<button class="btn yr-advisor" data-advisor="${esc(a.id)}"${a.industry ? ` data-industry="${esc(a.industry)}"` : ""}
      title="${T("Gráficos, tabelas e o mapa ligados entre si", "Charts, tables and the map linked together")}">${icon("g-people", "👥", { size: 14 })}${T("Conselheiro:", "Open advisor:")} ${esc(a.label)}</button>`).join("")}</div>`;
  }

  // Re-render the leaderboard only (keeps focus on the control that changed it).
  function renderBoard() {
    const m = current.rep.boards.modes.find((x) => x.id === mode);
    pop.querySelectorAll("[data-tab]").forEach((b) => {
      const on = b.dataset.tab === tab;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    });
    pop.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
    const hint = pop.querySelector(".yr-hint");
    if (hint) hint.textContent = m?.hint || "";
    const board = pop.querySelector("#yr-board");
    if (board) {
      board.setAttribute("aria-labelledby", `yr-tab-${tab}`);
      board.innerHTML = boardHtml(m?.[tab]);
    }
  }

  function open(key, btn) {
    const rep = build(key);
    if (!rep) return;
    if (current && current.btn !== btn) current.btn.setAttribute("aria-expanded", "false");
    if (!current || current.key !== key) {
      expanded = false;
      mode = "abs"; // each report opens on its main ranking; the States / Cities tab is remembered
    }
    current = { key, btn, rep };
    for (const b of buttons()) b.classList.toggle("open", b === btn);
    btn.setAttribute("aria-expanded", "true");
    pop.setAttribute("aria-labelledby", "yr-title");
    render();
    pop.hidden = false;
    pop.scrollTop = 0;
    position();
    // Keep the anchor visible when the bar has scrolled (narrow screens).
    btn.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    pop.focus({ preventScroll: true });
  }

  function close(restoreFocus = true) {
    if (!current) return;
    const { btn } = current;
    btn.setAttribute("aria-expanded", "false");
    btn.classList.remove("open");
    current = null;
    pop.hidden = true;
    pop.innerHTML = "";
    if (restoreFocus && document.contains(btn)) btn.focus();
  }

  bar.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-report]");
    if (!btn) return;
    if (current?.btn === btn) close();
    else open(btn.dataset.report, btn);
  });

  pop.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t || !current) return;
    if (t.classList.contains("yr-close")) return close();
    if (t.dataset.tab) {
      tab = t.dataset.tab;
      return renderBoard();
    }
    if (t.dataset.mode) {
      mode = t.dataset.mode;
      return renderBoard();
    }
    if (t.hasAttribute("data-more")) {
      expanded = !expanded;
      const bars = pop.querySelector(".yr-bars");
      if (bars) bars.innerHTML = barsHtml(current.rep.breakdown, expanded);
      pop.querySelector("[data-more]")?.focus();
      return;
    }
    if (t.dataset.advisor) {
      const app = advisorApp();
      const params = { id: t.dataset.advisor, ...(t.dataset.industry ? { industry: t.dataset.industry } : {}) };
      close(false);
      return app?.setMode("advisor", params);
    }
    if (t.dataset.lens) {
      const id = t.dataset.lens;
      close();
      return opts.onLens?.(id);
    }
    if (t.dataset.kind === "state") {
      close(false);
      return opts.onState?.(Number(t.dataset.ref));
    }
    if (t.dataset.kind === "city") {
      const city = cityById.get(t.dataset.ref);
      if (!city) return close();
      close(false);
      return opts.onCity?.(city);
    }
  });

  // The report is a non-modal popover that logically follows its stat button: Shift+Tab from its first control
  // goes back to the button, Tab past its last control closes it and moves on to whatever follows the button.
  const FOCUSABLE = "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";
  const visible = (el) => el.getClientRects().length > 0 && !el.closest("[hidden]");
  pop.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey || !current) return;
    const inside = [...pop.querySelectorAll(FOCUSABLE)].filter(visible);
    const first = inside[0], last = inside.at(-1);
    if (e.shiftKey && (e.target === pop || e.target === first)) {
      e.preventDefault();
      current.btn.focus();
    } else if (!e.shiftKey && (e.target === last || !inside.length)) {
      const all = [...document.querySelectorAll(FOCUSABLE)].filter((el) => visible(el) && !pop.contains(el));
      const next = all[all.indexOf(current.btn) + 1];
      e.preventDefault();
      close(!next);
      next?.focus();
    }
  });
  // From the button, Tab goes into the open report rather than to the next stat.
  bar.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || !current || e.target !== current.btn) return;
    const first = [...pop.querySelectorAll(FOCUSABLE)].find(visible);
    if (!first) return;
    e.preventDefault();
    first.focus();
  });
  // Focus moving anywhere else (search via "/" or Cmd+K, the share button, Tab elsewhere) closes the report, so
  // only one popover is ever open.
  document.addEventListener("focusin", (e) => {
    if (current && !pop.contains(e.target) && e.target !== current.btn) close(false);
  });

  // Tabs: arrow keys move between them (WAI-ARIA tabs pattern).
  pop.addEventListener("keydown", (e) => {
    const t = e.target.closest?.("[role=tab]");
    if (!t || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const tabs = [...pop.querySelectorAll("[role=tab]:not([disabled])")];
    let i = tabs.indexOf(t);
    if (i < 0 || tabs.length < 2) return;
    i = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    e.preventDefault();
    tab = tabs[i].dataset.tab;
    renderBoard();
    tabs[i].focus();
  });

  document.addEventListener("pointerdown", (e) => {
    if (current && !pop.contains(e.target) && !e.target.closest?.("[data-report]")) close(false);
  });
  window.addEventListener("resize", position);
  bar.addEventListener("scroll", position, { passive: true });
  document.getElementById("topbar")?.addEventListener("scroll", position, { passive: true });

  return {
    open(key) {
      const btn = buttons().find((b) => b.dataset.report === key);
      if (btn) open(key, btn);
    },
    close,
    toggle(key) {
      if (current?.key === key) close();
      else this.open(key);
    },
    build,
    get isOpen() { return !!current; },
    get key() { return current?.key ?? null; },
  };
}
