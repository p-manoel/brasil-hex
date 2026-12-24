// Explorer: one table and one scatter plot over 27 states, 467 cities, 510 immediate regions or 5,570 municipalities.
// Filters apply to both; the selection is shared by the table, the plot and the map.
import { T, tx } from "../../../i18n.js";
import { calcColumns } from "../core/model.js";
import { esc, int } from "../../../format.js";
import { words as wordsOf } from "../core/grammar.js";
import { MACRO, macroName, REASON, reasonName, tierClass, tierName } from "../core/data.js";
import { groupName, basisName } from "../core/metrics.js";
import { fmtValue, fmtAxis, known, noData } from "../core/fmt.js";
import { filterRows, sortRows, wantsLog, toCsv, PUBLISHED_NOTE, fmtCell, parseInput, sourceOf } from "../core/explore.js";
import { createTable } from "../core/table.js";
import { createScatter } from "../core/scatter.js";
import { segmented, selectBox } from "../core/view.js";
import { el, extent, robustDomain, rampColor, clamp, rafThrottle } from "../core/util.js";

const START = {
  states: { cols: ["population", "gdp_pc", "income_pc", "informality", "degree_pct"], x: "gdp_pc", y: "income_pc", c: "@macro" },
  cities: { cols: ["population", "income_pc", "degree_pct", "gdp_pc", "informality"], x: "degree_pct", y: "income_pc", c: "@macro" },
  regions: { cols: ["population", "food_pc", "informality", "income_pc", "literacy"], x: "food_pc", y: "informality", c: "@macro" },
  munis: { cols: ["population", "gdp_pc", "income_pc", "gap", "sewage_pct"], x: "gdp_pc", y: "income_pc", c: "@reason" },
};
const RADII = { states: [5, 18], cities: [3, 20], regions: [2.6, 17], munis: [1.8, 17] };
// Categories in a fixed colour order, each with its own shape (scatter.js): colour is never the only cue.
const HUES = ["#3987e5", "#d95926", "#199e70", "#c98500", "#9085e9"];
const NONE = "#8c8778";
const BLUES = ["#274a78", "#3987e5", "#d6e6fb"]; // sequential: one hue, light = more
const DIVERGING = ["#d95926", "#8c8778", "#3987e5"];
const STORE = "brhex.explorer.v1";
const load = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };
const save = (s) => { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* storage blocked: the page works without it */ } };

export async function mount(ctx) {
  const { app, data, link, el: host, params } = ctx;
  const saved = load();
  const setup = Object.fromEntries(Object.keys(START).map((k) => [k, { ...START[k], ...(saved.setup?.[k] || {}) }]));
  const st = {
    level: data.levels[params.level] ? params.level : data.levels[saved.level] ? saved.level : "cities",
    uf: params.uf || "", tier: "", search: "", ranges: [], sel: new Set(), sort: { key: "population", dir: "desc" },
  };
  if (params.x && params.y) Object.assign(setup[st.level], { x: params.x, y: params.y, logx: undefined, logy: undefined });
  const L = () => data.levels[st.level], S = () => setup[st.level], M = (k) => data.metrics.get(k);
  const persist = () => save({ level: st.level, setup });
  let sources = [];
  app.loadData("sources").then((s) => { if (Array.isArray(s)) { sources = s; notes(); } }).catch(() => {});
  // A remembered setup or a link may use columns of the second file.
  if (Object.values(setup).some((s) => [...s.cols, s.x, s.y, s.c].some((k) => !k.startsWith("@") && !M(k)))) await data.loadMore();
  for (const [id, s] of Object.entries(setup)) {
    s.cols = s.cols.filter(M);
    if (!M(s.x)) s.x = START[id].x;
    if (!M(s.y)) s.y = START[id].y;
    if (!s.c.startsWith("@") && !M(s.c)) s.c = START[id].c;
  }

  // --- the page -----------------------------------------------------------------------------------------------------
  const node = (cls, parent = host, tag = "div") => parent.appendChild(el(tag, cls));
  const button = (parent, cls, html, fn) => { const b = node(cls, parent, "button"); b.type = "button"; b.innerHTML = html; b.addEventListener("click", fn); return b; };
  segmented(node("ex-levels"), {
    label: T("Nível", "Level"), value: st.level, options: Object.values(data.levels).map((l) => ({ value: l.id, label: l.id === "regions" ? T("Regiões", "Regions") : l.label })),
    onChange: (v) => { st.level = v; st.sel = new Set(); st.ranges = []; if (v === "states") { st.tier = ""; tier.set(""); } st.sort = { key: "population", dir: "desc" }; persist(); setLevel(); },
  });
  const filters = node("ex-filters");
  const search = node("ex-search", filters, "input");
  search.type = "search";
  search.spellcheck = false;
  search.addEventListener("input", rafThrottle(() => { st.search = search.value; refresh(); }));
  const uf = selectBox(filters, {
    label: T("Estado", "State"), hideLabel: true, value: st.uf, options: [{ value: "", label: T("Todos os estados", "All states") }, ...[...data.levels.states.rows].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")).map((r) => ({ value: r.sub, label: r.name }))],
    onChange: (v) => { st.uf = v; refresh({ frame: true }); },
  });
  const tier = selectBox(filters, {
    label: T("Classe da cidade (REGIC)", "City class (REGIC)"), hideLabel: true, value: "", options: [{ value: "", label: T("Todas as classes", "All classes") }, ...[1, 2, 3, 4, 5].map((k) => ({ value: k, label: tierName(`${k}`) }))],
    onChange: (v) => { st.tier = v; refresh({ frame: true }); },
  });
  const more = node("ex-range", host, "details");
  more.innerHTML = `<summary>${T("Filtrar por valor", "Filter by value")}</summary>`;
  const form = node("", more, "form");
  const rangeKey = selectBox(form, { label: T("Medida", "Measure"), options: [], value: "", onChange: () => {} });
  const bound = (label, ph) => { const w = node("ex-num", form, "label"); w.innerHTML = `<span>${label}</span><input type="text" inputmode="decimal" placeholder="${ph}">`; return w.querySelector("input"); };
  const lo = bound(T("de", "from"), T("mínimo", "min")), hi = bound(T("até", "to"), T("máximo", "max"));
  const add = node("adv-mini", form, "button");
  add.type = "submit";
  add.textContent = T("Aplicar", "Apply");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const m = M(rangeKey.select.value);
    const read = (i) => { const v = i.value.trim() ? parseInput(i.value, m) : undefined; i.setCustomValidity(v === null ? T("Escreva um número, como 25% ou 1,5 mi", "Type a number, such as 25% or 1.5M") : ""); if (v === null) i.reportValidity(); return v; };
    const min = read(lo), max = read(hi);
    if (min === null || max === null || (min === undefined && max === undefined)) return;
    st.ranges = [...st.ranges.filter((r) => r.key !== m.key), { key: m.key, min, max }];
    lo.value = hi.value = "";
    refresh({ frame: true });
  });
  for (const i of [lo, hi]) i.addEventListener("input", () => i.setCustomValidity(""));
  const chips = node("ex-chips");
  const count = node("ex-count", host, "p");
  count.setAttribute("aria-live", "polite");

  const axes = node("ex-axes");
  const axis = (id, label) => {
    const w = node("ex-axis", axes);
    const box = selectBox(w, { label, options: [], value: "", onChange: (v) => { S()[id] = v; S()[`log${id}`] = undefined; persist(); plot(); notes(); } });
    if (id === "c") return { box };
    const log = node("adv-check", w, "label");
    log.innerHTML = `<input type="checkbox"> ${T("escala log", "log scale")}`;
    log.firstChild.addEventListener("change", (e) => { S()[`log${id}`] = e.target.checked; persist(); plot(); });
    return { box, log: log.firstChild };
  };
  const ax = { x: axis("x", T("Eixo horizontal", "Horizontal axis")), y: axis("y", T("Eixo vertical", "Vertical axis")), c: axis("c", T("Cor", "Colour")) };
  const plotHost = node("ex-plot");
  const legend = node("ex-legend");
  const picked = node("ex-sel");
  const tools = node("ex-tools");
  const cols = node("ex-cols", tools, "details");
  button(tools, "adv-mini", T("Baixar CSV", "Download CSV"), download);
  const tableHost = node("ex-table");
  const about = node("ex-notes", host, "details");

  const byKey = (k) => L().byKey.get(k) || null;
  const light = (r) => link.hover(r ? L().highlight([r]) : null);
  const scatter = createScatter(plotHost, {
    onHover: (k) => { const r = byKey(k); light(r); table.setHot(k, !!r); },
    onPick: (k, o) => pick(byKey(k), o),
    onBrush: (keys, { add: join }) => { if (!keys.length && !st.sel.size) return; st.sel = new Set(join ? [...st.sel, ...keys] : keys); showSelection({ frame: true }); },
    tip: tipHtml,
  });
  const table = createTable(tableHost, {
    caption: T("Tabela do Explorador. Setas percorrem as linhas, espaço seleciona e Enter abre no mapa.", "Explorer table. Arrows move between rows, space selects and Enter opens the place on the map."),
    onHover: (r) => { light(r); scatter.setHot(r?.key ?? null); },
    onPick: pick,
    onOpen: open,
    onSort: (key) => { st.sort = st.sort.key === key ? { key, dir: st.sort.dir === "desc" ? "asc" : "desc" } : { key, dir: key === "name" ? "asc" : "desc" }; drawTable(); },
  });

  // --- selection ----------------------------------------------------------------------------------------------------
  function open(r) {
    if (L().open) L().open(r);
    else L().focus(r);
  }
  function pick(r, { add: join } = {}) {
    if (!r) return;
    const only = st.sel.size === 1 && st.sel.has(r.key);
    if (join) { st.sel = new Set(st.sel); if (!st.sel.delete(r.key)) st.sel.add(r.key); } else st.sel = only ? new Set() : new Set([r.key]);
    showSelection({ frame: !join });
  }
  let visible = [], mapHot = null;
  function showSelection({ frame = false } = {}) {
    const rows = [...st.sel].map(byKey).filter(Boolean);
    const filtered = st.uf || st.tier || st.search || st.ranges.length;
    // With nothing selected, a filter that leaves a readable number of places is outlined instead.
    const shown = rows.length ? rows : filtered && visible.length && visible.length <= 1500 ? visible : null;
    link.base(shown ? L().highlight(shown, { dim: true }) : null, { frame: frame && !!shown });
    scatter.setSelected(st.sel);
    table.setSelected(st.sel);
    picked.hidden = !rows.length;
    if (!rows.length) return;
    const idx = data.union(rows);
    const both = [...new Set([S().x, S().y])].map((k) => { const m = M(k), v = data.value(k, idx); return `${esc(m.label)} <b>${esc(fmtValue(m, v.v, v.mark))}</b>`; });
    picked.innerHTML = `<p><b>${rows.length === 1 ? esc(nameOf(rows[0])) : T(`${int(rows.length)} selecionados, juntos`, `${int(rows.length)} selected, combined`)}</b>: ${both.join(" · ")}</p><div></div>`;
    const row = picked.lastChild;
    if (rows.length === 1 && L().open) button(row, "adv-mini", T("Abrir ficha", "Open details"), () => open(rows[0]));
    button(row, "adv-mini", T("Ver no mapa", "Show on map"), () => link.frame());
    button(row, "adv-mini", T("Limpar seleção", "Clear selection"), () => { st.sel = new Set(); showSelection(); search.focus({ preventScroll: true }); });
  }
  const nameOf = (r) => (st.level === "states" ? r.name : `${r.name} (${r.sub})`);

  // --- filters, table, plot -----------------------------------------------------------------------------------------
  function refresh({ frame = false } = {}) {
    visible = filterRows(L(), st);
    const pop = data.table.sum("population", data.union(visible)).v || 0;
    const n = L().rows.length;
    count.textContent = visible.length === n
      ? T(`${int(n)} ${L().noun}, ${wordsOf(pop)} de moradores`, `${int(n)} ${L().noun}, ${wordsOf(pop)} residents`)
      : T(`${int(visible.length)} de ${int(n)} ${L().noun}, ${wordsOf(pop)}${pop >= 999500 ? " de" : ""} moradores`, `${int(visible.length)} of ${int(n)} ${L().noun}, ${wordsOf(pop)} residents`);
    const inView = new Set(visible.map((r) => r.key));
    st.sel = new Set([...st.sel].filter((k) => inView.has(k)));
    drawChips();
    drawTable();
    plot();
    showSelection({ frame });
  }
  function drawChips() {
    const text = (r) => { const m = M(r.key); const f = (v) => fmtValue(m, v); return `${m.label}: ${r.min != null && r.max != null ? T(`${f(r.min)} a ${f(r.max)}`, `${f(r.min)} to ${f(r.max)}`) : r.min != null ? `≥ ${f(r.min)}` : `≤ ${f(r.max)}`}`; };
    chips.innerHTML = st.ranges.map((r, i) => `<span class="adv-fchip">${esc(text(r))}<button type="button" data-rm="${i}" aria-label="${esc(T(`Remover filtro ${text(r)}`, `Remove filter ${text(r)}`))}">✕</button></span>`).join("")
      + (st.uf || st.tier || st.search || st.ranges.length ? `<button type="button" class="adv-mini" data-rm="all">${T("Limpar filtros", "Clear filters")}</button>` : "");
  }
  chips.addEventListener("click", (e) => {
    const i = e.target.closest("[data-rm]")?.dataset.rm;
    if (i == null) return;
    if (i === "all") { Object.assign(st, { uf: "", tier: "", search: "", ranges: [] }); uf.set(""); tier.set(""); search.value = ""; } else st.ranges = st.ranges.filter((_, k) => k !== +i);
    refresh({ frame: true });
    search.focus({ preventScroll: true });
  });

  function columns() {
    const name = { key: "name", label: T("Nome", "Name"), head: esc(L().label), title: T("Ordenar por nome", "Sort by name"), width: 152, text: nameOf, html: (r) => `<span title="${esc(nameOf(r))}">${esc(r.name)}${st.level === "states" ? "" : ` <small>${esc(r.sub)}</small>`}</span>` };
    return [name, ...S().cols.filter(M).map((k) => {
      const m = M(k), c = L().column(k), top = Math.max(...[...c.v].filter(known).map(Math.abs), 0);
      return {
        key: k, label: m.label, head: m.raw ? esc(m.short) : m.short, title: `${m.label}, ${m.unit} (${m.year}). ${T("Clique para ordenar.", "Click to sort.")}`, width: 98,
        text: (r) => fmtCell(L(), m, r), dim: (r) => !known(c.v[r.k]), bar: st.sort.key === k && top > 0 ? (r) => (known(c.v[r.k]) ? Math.abs(c.v[r.k]) / top : 0) : null,
      };
    })];
  }
  function drawTable() {
    if (st.sort.key !== "name" && !S().cols.includes(st.sort.key)) st.sort = S().cols.length ? { key: S().cols[0], dir: "desc" } : { key: "name", dir: "asc" };
    visible = sortRows(L(), visible, st.sort);
    table.setView(visible, { columns: columns(), sort: st.sort });
    table.setSelected(st.sel);
  }

  /** How marks are coloured: {color(row), shape(row), html} for "@macro", "@tier", "@reason", "@none" or a measure. */
  function colouring(rows) {
    const c = S().c;
    const item = (color, shape, label) => `<li><svg width="12" height="12" viewBox="-6 -6 12 12" aria-hidden="true"><path d="${["M4.6 0A4.6 4.6 0 1 1-4.6 0 4.6 4.6 0 1 1 4.6 0", "M-4-4H4V4H-4z", "M0-5.4 5 3.6H-5z", "M0-5.4 5.4 0 0 5.4-5.4 0z", "M0 5.4 5-3.6H-5z"][shape]}" fill="${color}"/></svg>${esc(label)}</li>`;
    const cats = (keys, of, name, rest) => ({
      color: (r) => HUES[keys.indexOf(of(r))] || NONE, shape: (r) => Math.max(0, keys.indexOf(of(r))),
      html: `<ul>${keys.map((k, i) => item(HUES[i], i, name(k))).join("")}${rest ? item(NONE, 0, rest) : ""}</ul>`,
    });
    if (c === "@macro") return cats(MACRO, (r) => r.macro, macroName);
    if (c === "@reason") return cats(Object.keys(REASON), (r) => r.reason, reasonName, T("Razão entre PIB e renda abaixo de 2 vezes a do Brasil", "Ratio of GDP to income below twice Brazil's"));
    if (c === "@tier") {
      const ramp = [1, 2, 3, 4, 5].map((k) => rampColor(BLUES, 1 - (k - 1) / 4)); // an order, so one hue
      return { color: (r) => ramp[tierClass(r.tier) - 1] || NONE, shape: () => 0, html: `<ul>${ramp.map((x, i) => item(x, 0, tierName(`${i + 1}`))).join("")}</ul>` };
    }
    const m = M(c);
    if (!m) return { color: () => HUES[0], shape: () => 0, html: "" };
    const { v } = L().column(c), all = [...v].filter(known), log = wantsLog(m, all), two = m.format === "signed";
    let [a, b] = robustDomain(all, 0.02, log) || [0, 1];
    if (two) { b = Math.max(Math.abs(a), Math.abs(b)); a = -b; }
    const t = (x) => clamp(log ? Math.log(Math.max(x, a) / a) / Math.log(b / a) : (x - a) / (b - a), 0, 1);
    const ramp = two ? DIVERGING : BLUES;
    return {
      color: (r) => (known(v[r.k]) ? rampColor(ramp, t(v[r.k])) : NONE), shape: () => 0,
      html: `<div class="ramp"><span>${esc(m.label)}</span><em>${esc(fmtAxis(m, a))}</em><i style="background:linear-gradient(90deg,${ramp.join(",")})"></i><em>${esc(fmtAxis(m, b))}</em></div>${rows.some((r) => !known(v[r.k])) ? `<ul>${item(NONE, 0, noData())}</ul>` : ""}`,
    };
  }
  function plot() {
    const lv = L(), s = S(), mx = M(s.x), my = M(s.y);
    const X = lv.column(s.x).v, Y = lv.column(s.y).v, pop = lv.column("population").v;
    const logx = s.logx ?? wantsLog(mx, X), logy = s.logy ?? wantsLog(my, Y);
    ax.x.log.checked = logx;
    ax.y.log.checked = logy;
    const look = colouring(visible);
    const [rMin, rMax] = RADII[lv.id];
    const title = (m, log) => `${m.label}${m.unit ? `, ${m.unit}` : ""}${log ? T(" (escala log)", " (log scale)") : ""}`;
    scatter.update({
      points: visible.map((r) => ({ key: r.key, x: X[r.k], y: Y[r.k], s: pop[r.k], r })),
      x: { title: title(mx, logx), fmt: (v) => fmtAxis(mx, v), log: logx, ref: data.value(s.x, data.all).v },
      y: { title: title(my, logy), fmt: (v) => fmtAxis(my, v), log: logy, ref: data.value(s.y, data.all).v },
      color: (p) => look.color(p.r), shape: (p) => look.shape(p.r), label: (k) => byKey(k)?.name || "",
      labels: [...visible].sort((a, b) => pop[b.k] - pop[a.k]).slice(0, lv.id === "states" ? 27 : 7).map((r) => r.key),
      sMax: (extent(pop) || [0, 1])[1], rMin, rMax, height: innerWidth <= 700 ? 280 : 340, aria: `${title(my, logy)} × ${title(mx, logx)}`,
    });
    const lost = Number(scatter.el.dataset.lost);
    legend.innerHTML = `${look.html}<p>${T("O tamanho acompanha a população.", "Size follows population.")} ${matchMedia("(pointer: fine)").matches ? T("Arraste para selecionar um grupo.", "Drag to select a group.") : T("Toque em um ponto para selecionar.", "Tap a point to select it.")}${lost ? ` ${T(`${int(lost)} ficam fora do gráfico: sem dados${logx || logy ? " ou zero na escala log" : ""}.`, `${int(lost)} are off the chart: no data${logx || logy ? " or zero on the log scale" : ""}.`)}` : ""}</p>`;
    scatter.setSelected(st.sel);
  }
  function tipHtml(k) {
    const r = byKey(k), s = S();
    const line = (key) => `${esc(M(key).label)}: <b>${esc(fmtCell(L(), M(key), r))}</b>`;
    const extra = s.c === "@reason" && r.reason ? `<br>${esc(T("Peso maior na produção:", "Largest part of output:"))} <b>${esc(reasonName(r.reason))}</b>` : s.c === "@tier" && r.tier != null ? `<br>${esc(tierName(r.tier))}` : "";
    return `<b>${esc(nameOf(r))}</b><br>${[...new Set([s.x, s.y, "population", ...(M(s.c) ? [s.c] : [])])].map(line).join("<br>")}${extra}`;
  }

  // --- pickers, notes, file -----------------------------------------------------------------------------------------
  const metricOptions = () => [...data.metrics.values()].map((m) => ({ value: m.key, label: m.label, group: groupName(m.group) }));
  function drawPickers() {
    const list = metricOptions(), s = S();
    ax.x.box.setOptions(list, s.x);
    ax.y.box.setOptions(list, s.y);
    const cats = [["@macro", T("Região do país", "Part of the country")], ...(st.level === "states" ? [] : [["@tier", T("Classe da cidade (REGIC)", "City class (REGIC)")]]),
      ...(st.level === "cities" || st.level === "munis" ? [["@reason", T("Origem do PIB acima da renda", "Source of GDP above income")]] : []), ["@none", T("Uma cor só", "One colour")]];
    ax.c.box.setOptions([...cats.map(([value, label]) => ({ value, label, group: T("Grupos", "Groups") })), ...list], s.c);
    rangeKey.setOptions(list, "population");
    const groups = new Map();
    for (const m of data.metrics.values()) groups.set(m.group, [...(groups.get(m.group) || []), m]);
    cols.innerHTML = `<summary class="adv-mini">${T("Colunas", "Columns")} (${s.cols.length})</summary><div class="pop">${data.more ? "" : `<button type="button" class="adv-mini" data-more>${T("Carregar mais colunas", "Load more columns")}</button>`}${[...groups].map(([g, ms]) => `<fieldset><legend>${esc(groupName(g))}</legend>${ms.map((m) => `<label title="${esc(m.desc)}"><input type="checkbox" value="${esc(m.key)}"${s.cols.includes(m.key) ? " checked" : ""}> <span>${esc(m.label)}</span></label>`).join("")}</fieldset>`).join("")}</div>`;
  }
  cols.addEventListener("change", (e) => {
    const k = e.target.value;
    S().cols = e.target.checked ? [...S().cols, k] : S().cols.filter((x) => x !== k);
    cols.querySelector("summary").textContent = `${T("Colunas", "Columns")} (${S().cols.length})`;
    persist();
    drawTable();
    notes();
  });
  cols.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-more]");
    if (!b) return;
    b.disabled = true;
    b.textContent = T("Carregando…", "Loading…");
    if (await data.loadMore()) { drawPickers(); cols.querySelector("input")?.focus(); } else { b.disabled = false; b.textContent = T("Não carregou. Tentar de novo", "Could not load. Try again"); }
  });
  cols.addEventListener("keydown", (e) => { if (e.key === "Escape" && cols.open) { cols.open = false; cols.querySelector("summary").focus(); e.stopPropagation(); } });
  const outside = (e) => { if (cols.open && !cols.contains(e.target)) cols.open = false; };
  document.addEventListener("pointerdown", outside);
  ctx.cleanup(() => document.removeEventListener("pointerdown", outside));

  const used = () => [...new Set([...S().cols, S().x, S().y, ...(M(S().c) ? [S().c] : [])])].map(M).filter(Boolean);
  function notes() {
    about.innerHTML = `<summary>${T("O que é cada medida e de onde vem", "What each measure is and where it comes from")}</summary><dl>${used().map((m) => `<dt>${esc(m.label)} <small>${esc([m.unit, m.year].filter(Boolean).join(", "))}</small></dt><dd>${esc(m.desc)} ${m.basis ? `<em>${esc(basisName(m.basis).replace(/^./, (c) => c.toUpperCase()))}.</em> ` : ""}${esc(sourceOf(m, sources))}.</dd>`).join("")}</dl>
      <p>${T("Cidades, regiões e estados somam numeradores e denominadores dos seus municípios; nenhuma taxa é média de taxas, salvo a idade mediana (≈). ≥ marca um limite mínimo: parte dos dados é desconhecida.", "Cities, regions and states add up their municipalities' numerators and denominators; no rate is an average of rates except median age (≈). ≥ marks a lower bound: part of the data is unknown.")}${st.level === "states" ? ` ${PUBLISHED_NOTE()}` : ""}</p>${st.level === "states" ? "" : data.extra.filter((e) => used().some((m) => calcColumns(m.calc).some((k) => k in (e.values || {})))).map((e) => `<p>${esc(e.name)} (${esc(e.state)}): ${esc(tx(e, "note"))}</p>`).join("")}`;
  }
  function download() {
    const text = toCsv(L(), visible, S().cols.map(M).filter(Boolean), { sources });
    const a = el("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    a.download = `brasil-${L().id}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function setLevel() {
    search.placeholder = T(`Buscar entre ${int(L().rows.length)} ${L().noun}`, `Search ${int(L().rows.length)} ${L().noun}`);
    search.setAttribute("aria-label", search.placeholder);
    tier.el.hidden = st.level === "states";
    drawPickers();
    notes();
    refresh();
  }
  setLevel();

  return {
    onMapHover(h) {
      const k = (h.cell >= 0 && L().rowAtCell(h.cell)?.key) || null;
      if (k === mapHot) return; // the camera moving under a still pointer must not drop the table's own row
      mapHot = k;
      scatter.setHot(k);
      table.setHot(k);
    },
    onMapClick(ev) {
      const r = ev.cell >= 0 ? L().rowAtCell(ev.cell) : null;
      if (!r) { if (st.sel.size) { st.sel = new Set(); showSelection(); } return true; }
      pick(r, { add: false });
      table.setHot(r.key, true);
      return true;
    },
    onEscape() {
      if (cols.open) { cols.open = false; return true; }
      if (!st.sel.size) return false;
      st.sel = new Set();
      showSelection();
      return true;
    },
    destroy() { scatter.destroy(); table.destroy(); },
  };
}
