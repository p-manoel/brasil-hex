// Lens dock: a quick row (Terrain + the 3 most recent lenses), a grouped lens picker, and a rich legend with a
// histogram of hex values whose ramp can be hovered or dragged to highlight a band of values on the map.
import { compact, dollars, esc, fixed, int, money, pct } from "../format.js";
import { lensScale } from "../world.js";
import { rampColor, parseHex } from "../color.js";
import { needsPeople } from "../lensEngine.js";
import { icon, glyph } from "./icon.js";
import { munisStatus } from "./munisStatus.js";
import { T, tx } from "../i18n.js";

export { glyph };

// Whole numbers read as integers, but a real fractional value under 10 keeps 1–2 significant digits so a sparse
// cell (0.34 people/km²) never shows as "0".
const intish = (v) =>
  Number.isInteger(v) || Math.abs(v) >= 10 ? (Math.abs(v) < 10000 ? int(v) : compact(v)) : Math.abs(v) < 1 ? fixed(+v.toPrecision(1), 3, 0) : fixed(v, 1);
const NO_DATA = () => T("sem dados", "no data");
// Units as they read right after the number, where the legend's own wording is too long or too vague for that.
const SHORT_UNIT = {
  density: ["hab./km²", "people/km²"],
  growth: ["de 2010 a 2022", "from 2010 to 2022"],
  income: ["por mês", "a month"],
  gdp_pc: ["por ano", "a year"],
  gap: ["× a razão do Brasil", "× Brazil's ratio"],
  degree: ["dos adultos (25+)", "of adults (25+)"],
  ideb: ["de 10", "out of 10"],
  president: ["dos votos válidos em Lula", "of valid votes for Lula"],
  literacy: ["das pessoas (15+)", "of people (15+)"],
  violent_deaths: ["por 100 mil hab. por ano", "per 100,000 people a year"],
  undetermined_deaths: ["por 100 mil hab. por ano", "per 100,000 people a year"],
  transport_deaths: ["por 100 mil hab. por ano", "per 100,000 people a year"],
  gov_votes: ["dos votos dos deputados do estado", "of votes by the state's deputies"],
  approval: ["dos eleitores do estado aprovam", "of the state's voters approve"],
  unemployment: ["da força de trabalho", "of the labour force"],
  mcmv_pending: ["por mil domicílios", "per 1,000 households"],
  schools_offline: ["das escolas públicas", "of public schools"],
  favela: ["dos moradores", "of residents"],
  floods: ["enchentes desde 1991", "floods since 1991"],
  prison_crowding: ["presos por 100 vagas no estado", "prisoners per 100 places in the state"],
  transfers: ["por habitante em 2025", "per person in 2025"],
  icms: ["por habitante do estado em 2025", "per resident of the state in 2025"],
  own_taxes: ["por habitante em 2025", "per person in 2025"],
  town_payroll: ["por habitante em 2025", "per person in 2025"],
  town_staff: ["por mil habitantes", "per 1,000 people"],
  judge_pay: ["por mês, média de 2025", "a month, average of 2025"],
  federal_taxes: ["por habitante em 2025", "per person in 2025"],
  jobs_balance: ["por mil hab. em 12 meses", "per 1,000 people in 12 months"],
  amendments: ["por habitante em 2025", "per person in 2025"],
  full_time: ["dos alunos das públicas", "of public school pupils"],
  water_loss: ["da água perdida", "of the water lost"],
  child_literacy: ["% dos alunos do 2º ano", "% of year 2 pupils"],
  infant_mortality: ["por mil nascidos vivos", "per 1,000 births"],
  doctors: ["por mil habitantes", "per 1,000 people"],
  dengue: ["casos por 100 mil hab. por ano", "cases per 100,000 people a year"],
  clearing: ["da área, 2021 a 2025", "of the area, 2021 to 2025"],
  royalties: ["por habitante em 2025", "per person in 2025"],
  garimpo: ["ha por 100 km²", "ha per 100 km²"],
  federal_money: ["por habitante por ano", "per person a year"],
  fiscal_return: ["R$ de volta por R$ 1 pago", "R$ back per R$1 paid"],
  exports: ["US$ por habitante em 2025", "US$ per person in 2025"],
  poverty: ["com até ½ salário mínimo", "on up to ½ minimum wage"],
  bolsa_jobs: ["famílias por 100 empregos", "families per 100 jobs"],
  bpc: ["dos moradores", "of residents"],
  pe_de_meia: ["por 100 jovens de 15 a 19", "per 100 aged 15 to 19"],
  mcmv: ["por 100 domicílios", "per 100 households"],
  foreigners: ["por mil hab.", "per 1,000 people"],
  rural_credit: ["por habitante em 2025", "per person in 2025"],
  dropout: ["% dos alunos do ensino médio", "% of secondary pupils"],
  crashes: ["por 100 km² em 2025", "per 100 km² in 2025"],
  women_violence: ["por 10 mil mulheres", "per 10,000 women"],
  outages: ["horas sem energia em 2025", "hours without power in 2025"],
  future_heat: ["°C a mais", "°C more"],
  future_rain: ["% de mudança", "% change"],
  natural: ["da terra", "of the land"], farmland: ["da terra", "of the land"], loss: ["da terra", "of the land"],
};
function lensUnit(lens) {
  if (["category", "years", "celsius"].includes(lens.format)) return "";
  const u = SHORT_UNIT[lens.id] ? T(...SHORT_UNIT[lens.id]) : tx(lens, "unit") || "";
  return /^(brl|r\$|%|pct)$/i.test(u) ? "" : u; // the number already says it
}
const addUnit = (lens, s) => { const u = lensUnit(lens); return !u ? s : /^[×%]/.test(u) ? s + u : `${s}${u.length <= 12 ? "\u00a0" : " "}${u}`; };

/** The value with its unit: "5,4 hab./km²", "42% dos trabalhadores". */
export const formatLensValue = (lens, v) => (v == null || !Number.isFinite(v) ? NO_DATA()
  : addUnit(lens, lens.format === "pct" && v > 0 && v < 0.0005 ? `<${pct(0.001)}` : formatLensNumber(lens, v))); // a trace is not zero

/** The number alone. */
export function formatLensNumber(lens, v) {
  if (v == null || !Number.isFinite(v)) return NO_DATA();
  switch (lens.format) {
    case "category": return tx(lens.categories?.[Math.round(v)], "name") || NO_DATA();
    case "brl": return Math.abs(v) < 1e5 ? dollars(v) : money(v);
    case "pct": return pct(v, Math.abs(v) < 0.1 ? 1 : 0);
    case "years": return `${fixed(v, 1)} ${T("anos", "years")}`;
    case "celsius": return `${fixed(v, 1)}\u00a0°C`;
    case "int": return intish(v);
  }
  return Math.abs(v) < 10 ? fixed(v, Math.abs(v) < 1 ? 2 : 1) : compact(v);
}

// A legend tick: the number alone (a long unit such as "adherents per 100 residents" is printed once on the legend's
// unit line instead, so five ticks never overprint), "0" rather than "≤ 0.0" when the scale starts at zero, and
// ≤ / ≥ on the ends because the ramp clamps values beyond its domain.
export function formatLensTick(lens, t, k = -1) {
  const raw = lensValueAt(lens, t);
  const v = lens.format === "int" && Number.isFinite(raw) && raw >= 10 ? Math.round(raw) : raw;
  const zero = Number.isFinite(v) && Math.abs(v) < (lens.format === "pct" ? 0.0005 : 1e-9); // 0.05% and under would print as "0.0%"
  const s = zero ? (lens.format === "pct" ? "0%" : lens.format === "brl" ? "R$ 0" : "0") : formatLensNumber(lens, v);
  return k === 0 && !zero ? "≤ " + s : k === 4 ? "≥ " + s : s;
}

/** An end of the scale with its unit (t = 0 or 1): "≥ R$ 2.100 por mês". */
export const formatLensEnd = (lens, t) => addUnit(lens, formatLensTick(lens, t, t ? 4 : 0));

/** The categories of a categorical lens that some hex of Brazil has: [{index, name, color, count}]. */
export function usedCategories(lens, owner) {
  const count = new Array(lens.categories.length).fill(0);
  lens.values.forEach((v, i) => { if (v != null && owner[i] >= 0 && count[Math.round(v)] != null) count[Math.round(v)]++; });
  return lens.categories.map((c, index) => ({ index, name: tx(c, "name"), title: tx(c, "description") || tx(c, "name"), color: c.color || lens.ramp[index] || "#888", count: count[index] })).filter((c) => c.count);
}

// Value at position t (0..1) along the lens ramp: the inverse of world.js lensScale().
export function lensValueAt(lens, t) {
  const [d0, d1] = lens.domain;
  if (lens.scale === "log") return Math.exp(Math.log(d0) + t * (Math.log(d1) - Math.log(d0)));
  return d0 + t * (d1 - d0);
}

const TERRAIN = { id: null, icon: "terrain", emoji: "🗺️", name: "Terreno", name_en: "Terrain" };
const RECENT_KEY = "brhex.recentLenses";
const DEFAULT_RECENT = ["density", "income", "biome"];
const CAT_HINT = () => T("Clique numa categoria para ver só ela", "Click a category to show only it");
const BAND_HINT = () => T("Passe na escala para ver só uma faixa; arraste para fixar", "Hover the scale to see one range; drag to keep it");
const BINS = 40;
const HOVER_HALF = 0.08; // half-width of the hover band, in ramp units
const QUANT = 80; // band edges snap to 1/80 of the ramp so tiny mouse moves don't re-render the map

const loadRecent = () => {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) || "null");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : null;
  } catch {
    return null;
  }
};
const saveRecent = (ids) => {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(ids)); } catch { /* private mode: fine */ }
};

/**
 * opts: {lenses (lenses.json), loadSources() → Promise<sources.json list>, w (prepared world), onPick(lens|null), onBand(band|null)}
 */
export function initLensDock(opts) {
  const { lenses: lensFile, w } = opts;
  const lenses = lensFile?.lenses || [];
  let sources = null; // fetched when the first legend needs a source title
  const byId = new Map(lenses.map((l) => [l.id, l]));
  const quick = document.getElementById("lens-quick");
  const moreBtn = document.getElementById("btn-lenses");
  const picker = document.getElementById("lens-picker");
  const legend = document.getElementById("legend");
  let active = null;
  let band = null;
  let pinned = false; // the band stays when the pointer leaves the scale, until it is cleared
  let recent = (loadRecent() || DEFAULT_RECENT).filter((id) => byId.has(id));
  for (const l of lenses) if (recent.length < 3 && !recent.includes(l.id)) recent.push(l.id);
  recent = recent.slice(0, 3);
  let restoreFocus = null;
  const histCache = new Map();

  // ---- quick row + picker -------------------------------------------------------------------------------------
  // CSS gradient stops: a smooth ramp, or hard-edged blocks for a categorical lens.
  const rampStops = (l) => (l.format === "category"
    ? l.ramp.map((c, k, a) => `${esc(c)} ${(k / a.length) * 100}% ${((k + 1) / a.length) * 100}%`).join(",")
    : l.ramp.map(esc).join(","));
  const isActive = (l) => (l.id ?? null) === (active?.id ?? null);
  const quickBtn = (l) =>
    `<button class="lens-btn ${isActive(l) ? "active" : ""}" data-id="${esc(l.id ?? "")}" aria-pressed="${isActive(l)}"
      title="${l.id ? `${T("Lente", "Lens")}: ` : ""}${esc(tx(l, "name"))}">${glyph(l, 15)}<span>${esc(tx(l, "name"))}</span></button>`;

  function renderQuick() {
    const row = [TERRAIN, ...recent.map((id) => byId.get(id)).filter(Boolean)];
    quick.innerHTML = row.map(quickBtn).join("");
    const inRow = !active || recent.includes(active.id);
    moreBtn.classList.toggle("active", !inRow);
    moreBtn.innerHTML = `${icon("layers", "▤", { size: 15 })}<span>${inRow ? T("Lentes", "Lenses") : esc(tx(active, "name"))}</span><span class="caret" aria-hidden="true">▾</span>`;
    moreBtn.title = T("Todas as lentes (L alterna)", "All lenses (L cycles)");
    moreBtn.hidden = !lenses.length;
  }

  function renderPicker() {
    const groups = [...(lensFile?.groups || [])];
    const known = new Set(groups.map((g) => g.id));
    if (lenses.some((l) => !known.has(l.group))) groups.push({ id: "__other", name: "Outras", name_en: "Other" });
    const tile = (l) => `<button class="lp-tile ${isActive(l) ? "active" : ""}" data-id="${esc(l.id ?? "")}" aria-pressed="${isActive(l)}"
        title="${esc(tx(l, "description") || tx(l, "name"))}">
        <span class="lp-ic">${glyph(l, 20)}</span><span class="lp-nm">${esc(tx(l, "name"))}</span>
        ${l.ramp ? `<i class="lp-ramp" style="background:linear-gradient(90deg, ${rampStops(l)})"></i>` : `<i class="lp-ramp terrain"></i>`}
      </button>`;
    const sec = (g, items) => !items.length ? "" : `<section class="lp-group"><h4>${icon(g.icon || `g-${g.id}`, "", { size: 14 })}${esc(tx(g, "name"))}</h4>
        <div class="lp-tiles">${items.map(tile).join("")}</div></section>`;
    picker.innerHTML = `<div class="lp-head"><span>${T("Escolha uma lente", "Choose a lens")}</span><button class="icon-btn lp-close" aria-label="${T("Fechar", "Close lens picker")}">${icon("close", "✕", { size: 12 })}</button></div>
      <div class="lp-body">
      ${sec({ id: "base", name: "Mapa base", name_en: "Base map", icon: "terrain" }, [TERRAIN])}
      ${groups.map((g) => sec(g, lenses.filter((l) => (g.id === "__other" ? !known.has(l.group) : l.group === g.id)))).join("")}
      </div>`;
  }

  function pick(id, fromPicker) {
    const lens = id ? byId.get(id) || null : null;
    if (lens && fromPicker && !recent.includes(lens.id)) {
      recent = [lens.id, ...recent].slice(0, 3);
      saveRecent(recent);
    }
    opts.onPick(lens);
  }

  quick.onclick = (e) => {
    const b = e.target.closest("button[data-id]");
    if (b) pick(b.dataset.id, false);
  };
  picker.onclick = (e) => {
    if (e.target.closest(".lp-close")) return closePicker();
    const b = e.target.closest("button[data-id]");
    if (!b) return;
    pick(b.dataset.id, true);
    closePicker();
  };
  moreBtn.onclick = () => (picker.hidden ? openPicker() : closePicker());
  document.addEventListener("pointerdown", (e) => {
    if (!picker.hidden && !picker.contains(e.target) && !moreBtn.contains(e.target)) closePicker(false);
  });
  picker.addEventListener("keydown", (e) => {
    const tiles = [...picker.querySelectorAll(".lp-tile")];
    const i = tiles.indexOf(document.activeElement);
    if (i < 0) return;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      tiles[(i + step + tiles.length) % tiles.length].focus();
    }
  });

  function openPicker() {
    renderPicker();
    restoreFocus = document.activeElement;
    picker.hidden = false;
    legend.classList.add("behind");
    moreBtn.setAttribute("aria-expanded", "true");
    (picker.querySelector(".lp-tile.active") || picker.querySelector(".lp-tile"))?.focus();
  }
  function closePicker(restore = true) {
    if (picker.hidden) return;
    picker.hidden = true;
    legend.classList.remove("behind");
    moreBtn.setAttribute("aria-expanded", "false");
    if (restore && restoreFocus && document.contains(restoreFocus)) restoreFocus.focus();
    else if (restore) moreBtn.focus();
  }

  // ---- legend ---------------------------------------------------------------------------------------------------
  function histogram(lens) {
    if (histCache.has(lens.id)) return histCache.get(lens.id);
    const counts = new Array(BINS).fill(0);
    const t = lensScale(lens);
    const owner = w.raw.owner;
    let n = 0;
    for (let i = 0; i < lens.values.length; i++) {
      const v = lens.values[i];
      if (v == null || owner[i] < 0) continue;
      const tv = t(v);
      if (!Number.isFinite(tv)) continue;
      counts[Math.max(0, Math.min(BINS - 1, Math.floor(tv * BINS)))]++;
      n++;
    }
    const h = { counts, n, max: Math.max(1, ...counts) };
    histCache.set(lens.id, h);
    return h;
  }

  // Publisher or title, and year. The title needs sources.json, so the first legend shows the year and fills in the rest.
  function sourceLine(lens) {
    if (!sources) {
      sources = [];
      opts.loadSources?.().then((list) => { sources = list || []; if (active) renderLegend(), showBand(); });
    }
    const src = sources.find((s) => s.id === lens.source), title = src && tx(src, "title");
    const name = src ? (src.publisher && title.length > 44 ? src.publisher : title) : "";
    return [name, lens.year || src?.vintage || ""].filter(Boolean).map((x) => esc(String(x))).join(" · ");
  }

  // Categorical lenses (format "category"): values are indices into lens.categories, whose colours are the ramp
  // stops (domain [0, n-1], linear), so world.js colours them exactly. The legend is a row of swatches; clicking
  // one shows only that category (the same band mechanism as the histogram).
  const isCategorical = (l) => l?.format === "category" && Array.isArray(l.categories) && l.categories.length > 0;
  const catBand = (l, k) => {
    const n = l.categories.length;
    if (n < 2) return [-Infinity, Infinity];
    const h = 0.5 / (n - 1);
    return [k === 0 ? -Infinity : k / (n - 1) - h, k === n - 1 ? Infinity : k / (n - 1) + h];
  };
  const catsOf = (l) => {
    const key = `cat:${l.id}`;
    if (!histCache.has(key)) histCache.set(key, usedCategories(l, w.raw.owner));
    return histCache.get(key);
  };
  // What the grey hexes mean, when there are any.
  const greyCache = new Map();
  function greyHtml(l) {
    if (!greyCache.has(l)) {
      let empty = 0, unsure = 0, unknown = 0;
      for (let i = 0; i < l.values.length; i++) {
        if (l.values[i] != null || w.raw.owner[i] < 0) continue;
        const p = needsPeople(l) ? opts.munis.peopled(i) : true;
        if (p === true) unknown++;
        else if (p === false) empty++;
        else unsure++;
      }
      greyCache.set(l, [unsure ? T("sem moradores ou quase", "no or almost no residents") : empty && T("sem moradores", "no residents"), unknown && T("sem dados", "no data")].filter(Boolean).join(T(" ou ", " or ")));
    }
    const text = greyCache.get(l);
    return text ? `<div class="lg-grey"><i></i>${T("Cinza", "Grey")}: ${text}</div>` : "";
  }
  // The line under the scale: how to pick a range, or which one is shown and a button that clears it.
  const hintHtml = (text) => `<div class="lg-hint"><span aria-live="polite">${text}</span><button type="button" class="lg-clear" hidden>${T("Mostrar tudo", "Show all")}</button></div>`;
  function setHint(text, on) {
    const hint = legend.querySelector(".lg-hint");
    if (!hint) return;
    hint.classList.toggle("on", on);
    hint.classList.toggle("pinned", on && pinned);
    hint.firstChild.textContent = text;
    hint.lastChild.hidden = !(on && pinned);
  }
  legend.addEventListener("click", (e) => {
    if (!e.target.closest(".lg-clear")) return;
    setBand(null);
    (legend.querySelector(".lg-scale") || legend.querySelector(".lg-cat"))?.focus({ preventScroll: true });
  });
  const noteHtml = (l) => (tx(l, "note") ? `<div class="lg-note">${esc(tx(l, "note"))}</div>` : "");

  function renderCategoricalLegend(l) {
    const sw = catsOf(l).map((c) => `<button type="button" class="lg-cat" data-k="${c.index}" aria-pressed="false"
        title="${esc(c.title)} (${int(c.count)} ${T("hexágonos", "hexes")})"><i style="background:${esc(c.color)}"></i><span>${esc(c.name)}</span></button>`).join("");
    legend.hidden = false;
    legend.innerHTML = `
      <div class="lg-head"><span class="lg-ic">${glyph(l, 18)}</span><span class="title">${esc(tx(l, "name"))}</span>
        <button class="icon-btn lg-more" aria-expanded="${legendExpanded}" aria-label="${T("Mostrar a legenda completa", "Show the full legend")}" title="${T("Detalhes", "Details")}">${legendExpanded ? "−" : "+"}</button>
        <button class="icon-btn lg-close" aria-label="${T("Desligar a lente (voltar ao terreno)", "Turn the lens off (back to terrain)")}" title="${T("Voltar ao terreno", "Back to terrain")}">${icon("close", "✕", { size: 11 })}</button></div>
      <div class="desc">${esc(tx(l, "description") || tx(l, "unit") || "")}</div>
      ${noteHtml(l)}
      <div class="lg-cats" role="group" aria-label="${esc(tx(l, "name"))}: ${CAT_HINT()}">${sw}</div>
      ${greyHtml(l)}
      <div class="lg-meta"><span class="src">${sourceLine(l)}</span></div>
      ${hintHtml(CAT_HINT())}`;
    legend.querySelector(".lg-close").onclick = () => opts.onPick(null);
    legend.classList.toggle("expanded", legendExpanded);
    legend.querySelector(".lg-more").onclick = () => {
      legendExpanded = !legendExpanded;
      renderLegend();
    };
    legend.querySelector(".lg-cats").onclick = (e) => {
      const b = e.target.closest(".lg-cat");
      if (!b) return;
      const nb = catBand(l, +b.dataset.k), off = same(nb, band);
      pinned = !off;
      setBand(off ? null : nb);
    };
  }

  function showCategoricalBand() {
    const l = active;
    let picked = -1;
    legend.querySelectorAll(".lg-cat").forEach((b) => {
      const on = !!band && same(catBand(l, +b.dataset.k), band);
      if (on) picked = +b.dataset.k;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", String(on));
    });
    legend.querySelector(".lg-cats")?.classList.toggle("filtered", !!band);
    setHint(picked >= 0 ? `${T("Mostrando só", "Showing only")} ${tx(l.categories[picked], "name")}` : CAT_HINT(), picked >= 0);
  }

  let legendExpanded = false;
  function renderLegend() {
    if (!active) {
      legend.hidden = true;
      legend.innerHTML = "";
      return;
    }
    const l = active;
    if (l.pending) {
      legend.hidden = false;
      legend.innerHTML = `<div class="lg-head"><span class="lg-ic">${glyph(l, 18)}</span><span class="title">${esc(tx(l, "name"))}</span>
        <button class="icon-btn lg-close" aria-label="${T("Desligar a lente (voltar ao terreno)", "Turn the lens off (back to terrain)")}">${icon("close", "✕", { size: 11 })}</button></div>
        <div class="desc">${munisStatus(opts.munis)}</div>`;
      legend.querySelector(".lg-close").onclick = () => opts.onPick(null);
      return;
    }
    if (isCategorical(l)) return renderCategoricalLegend(l);
    // Five ticks, or three when the numbers are long (R$ 1.695).
    const all = [0, 0.25, 0.5, 0.75, 1].map((t, k) => [t, formatLensTick(l, t, k)]);
    const long = all.slice(1, 4).some(([, s]) => s.length > 6);
    const ticks = all.filter((_, k) => !long || k % 2 === 0)
      .map(([t, s]) => `<span style="left:${t * 100}%;transform:translateX(-${t * 100}%)">${esc(s)}</span>`).join("");
    const hib = l.higher_is === "good" ? `<span class="hib good">▲ ${T("Maior é melhor", "Higher is better")}</span>`
      : l.higher_is === "bad" ? `<span class="hib bad">▲ ${T("Maior é pior", "Higher is worse")}</span>` : "";
    legend.hidden = false;
    legend.innerHTML = `
      <div class="lg-head"><span class="lg-ic">${glyph(l, 18)}</span><span class="title">${esc(tx(l, "name"))}</span>
        <button class="icon-btn lg-more" aria-expanded="${legendExpanded}" aria-label="${T("Mostrar a legenda completa", "Show the full legend")}" title="${T("Detalhes", "Details")}">${legendExpanded ? "−" : "+"}</button>
        <button class="icon-btn lg-close" aria-label="${T("Desligar a lente (voltar ao terreno)", "Turn the lens off (back to terrain)")}" title="${T("Voltar ao terreno", "Back to terrain")}">${icon("close", "✕", { size: 11 })}</button></div>
      <div class="desc">${esc(tx(l, "description") || tx(l, "unit") || "")}</div>
      ${noteHtml(l)}
      <div class="lg-scale" role="slider" tabindex="0" aria-label="${esc(tx(l, "name"))}: ${T("destaque uma faixa de valores. Passe ou arraste; as setas movem o destaque, Escape limpa.", "highlight a range of values. Hover or drag; arrow keys move the highlight, Escape clears it.")}"
        aria-valuemin="0" aria-valuemax="100" aria-valuenow="50">
        <canvas class="lg-hist" aria-hidden="true"></canvas>
        <div class="ramp" style="background:linear-gradient(90deg, ${l.ramp.map(esc).join(",")})"><div class="band-mark" hidden></div></div>
      </div>
      <div class="ticks">${ticks}</div>
      ${tx(l, "unit") ? `<div class="lg-unit">${esc(tx(l, "unit"))}</div>` : ""}
      ${greyHtml(l)}
      <div class="lg-meta">${hib}<span class="src">${tx(l, "unit") ? esc(tx(l, "unit")) + " · " : ""}${sourceLine(l)}</span></div>
      ${hintHtml(BAND_HINT())}`;
    legend.querySelector(".lg-close").onclick = () => opts.onPick(null);
    legend.classList.toggle("expanded", legendExpanded);
    legend.querySelector(".lg-more").onclick = () => {
      // Beside a docked dashboard the legend is a compact strip; this expands it (and remembers it for the session).
      legendExpanded = !legendExpanded;
      renderLegend();
    };
    wireScale(legend.querySelector(".lg-scale"));
    drawHist();
  }

  function drawHist() {
    const cv = legend.querySelector(".lg-hist");
    if (!cv || !active) return;
    const dpr = window.devicePixelRatio || 1;
    const cssW = cv.clientWidth || 256, cssH = cv.clientHeight || 38;
    if (cv.width !== Math.round(cssW * dpr)) cv.width = Math.round(cssW * dpr);
    if (cv.height !== Math.round(cssH * dpr)) cv.height = Math.round(cssH * dpr);
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!active.ramp) return;
    ctx.clearRect(0, 0, cssW, cssH);
    const h = histogram(active);
    const stops = active.ramp.map(parseHex);
    const bw = cssW / BINS;
    for (let b = 0; b < BINS; b++) {
      const c = h.counts[b];
      if (!c) continue;
      const tc = (b + 0.5) / BINS;
      const hh = Math.max(1.5, Math.sqrt(c / h.max) * (cssH - 2));
      const inBand = !band || (tc >= band[0] && tc <= band[1]);
      const [r, g, bl] = rampColor(stops, tc);
      ctx.fillStyle = `rgba(${r | 0},${g | 0},${bl | 0},${inBand ? 1 : 0.22})`;
      ctx.fillRect(b * bw + 0.5, cssH - hh, Math.max(1, bw - 1), hh);
    }
    ctx.fillStyle = "rgba(201,164,92,.45)";
    ctx.fillRect(0, cssH - 1, cssW, 1);
  }

  function showBand() {
    if (active?.pending) return;
    if (isCategorical(active)) return showCategoricalBand();
    const mark = legend.querySelector(".band-mark");
    const scale = legend.querySelector(".lg-scale");
    if (!mark || !active) return;
    if (!band) {
      mark.hidden = true;
      setHint(BAND_HINT(), false);
    } else {
      const a = Math.max(0, band[0]), b = Math.min(1, band[1]);
      mark.hidden = false;
      mark.style.left = a * 100 + "%";
      mark.style.width = Math.max(0.5, (b - a) * 100) + "%";
      const lo = band[0] <= 0 ? "≤ " + formatLensNumber(active, lensValueAt(active, b)) : null;
      const hi = band[1] >= 1 ? "≥ " + formatLensNumber(active, lensValueAt(active, a)) : null;
      const txt = band[0] <= 0 && band[1] >= 1 ? T("todos os valores", "all values")
        : lo || hi || `${formatLensNumber(active, lensValueAt(active, a))} – ${formatLensNumber(active, lensValueAt(active, b))}`;
      setHint(`${T("Mostrando só", "Showing only")} ${addUnit(active, txt)}`, true);
      scale.setAttribute("aria-valuenow", String(Math.round(((a + b) / 2) * 100)));
    }
    drawHist();
  }

  // Normalise a raw [t0, t1] into a quantised band that reaches past the ends of the ramp when it touches them
  // (so "the top" includes values above the domain).
  function normBand(t0, t1) {
    let a = Math.min(t0, t1), b = Math.max(t0, t1);
    a = Math.round(a * QUANT) / QUANT;
    b = Math.round(b * QUANT) / QUANT;
    if (b - a < 1 / QUANT) b = a + 1 / QUANT;
    return [a <= 0 ? -Infinity : a, b >= 1 ? Infinity : b];
  }
  const same = (p, q) => (p === q) || (p && q && p[0] === q[0] && p[1] === q[1]);
  function setBand(b) {
    if (!b) pinned = false;
    const moved = !same(b, band);
    band = b;
    showBand();
    if (!moved) return;
    opts.onBand(b);
  }

  function wireScale(el) {
    let dragFrom = null, dragged = false;
    let center = 0.5;
    // Around t; near either end the band runs off the ramp, so "the top" includes values above the domain.
    const around = (t) => normBand(t - HOVER_HALF < 0.04 ? 0 : t - HOVER_HALF, t + HOVER_HALF > 0.96 ? 1 : t + HOVER_HALF);
    const pin = (b) => { pinned = true; setBand(b); };
    const tAt = (e) => {
      const r = el.getBoundingClientRect();
      return Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
    };
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      dragFrom = tAt(e);
      dragged = false;
    });
    el.addEventListener("pointermove", (e) => {
      const t = tAt(e);
      center = t;
      if (dragFrom != null) {
        if ((dragged ||= Math.abs(t - dragFrom) > 0.01)) pin(normBand(dragFrom, t));
      } else if (e.pointerType === "mouse" && !pinned) setBand(around(t));
    });
    const end = (e) => {
      if (dragFrom == null) return;
      const t = dragFrom;
      dragFrom = null;
      // A click or tap without a drag keeps the band around that point, or clears the one being kept.
      if (!dragged) pinned ? setBand(null) : pin(around(t));
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", () => (dragFrom = null));
    el.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse" && dragFrom == null && !pinned) setBand(null);
    });
    el.addEventListener("keydown", (e) => {
      const step = { ArrowRight: 0.05, ArrowUp: 0.05, ArrowLeft: -0.05, ArrowDown: -0.05 }[e.key];
      if (step) {
        e.preventDefault();
        center = Math.max(0, Math.min(1, center + step));
        pin(around(center));
      } else if (e.key === "Escape" && band) {
        e.stopPropagation();
        setBand(null);
      }
    });
  }

  window.addEventListener("resize", () => drawHist());

  return {
    // Called by main whenever the lens changes (band is reset by main at the same time).
    render(lens, b = null) {
      active = lens;
      band = b;
      pinned = !!b;
      if (sources && !sources.length) sources = null; // sources.json did not arrive the last time: ask again
      renderQuick();
      if (!picker.hidden) renderPicker();
      renderLegend();
      showBand();
    },
    remember(id) {
      if (!byId.has(id) || recent.includes(id)) return;
      recent = [id, ...recent].slice(0, 3);
      saveRecent(recent);
      renderQuick();
    },
    openPicker,
    closePicker,
    clearBand() { setBand(null); },
    /** Esc in main.js: true if a kept band was cleared. */
    escape() { const had = pinned; if (had) setBand(null); return had; },
    get pickerOpen() { return !picker.hidden; },
    get band() { return band; },
  };
}
