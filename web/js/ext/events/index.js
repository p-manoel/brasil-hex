// Events extension: air routes, reservoirs, disasters, droughts, stalled federal works, prisons and points of attention, as switches in the "Map layers"
// menu. All start off, and each file is loaded the first time its switch goes on (or a panel asks for it), so none of
// this weighs on opening the map. While a layer is on, a small legend says what its marks mean and what they leave out.
import { T } from "../../i18n.js";
import { esc } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { hideTooltip, showHtmlTooltip } from "../../ui/tooltip.js";
import { prepareFlights, flightLayer, flightLegend } from "./flights.js";
import { prepareReservoirs, reservoirLayer, reservoirLegend } from "./reservoirs.js";
import { prepareDisasters, disasterLayers, disasterLegend, droughtLegend } from "./disasters.js";
import { prepareWorks, workLayer, workLegend } from "./works.js";
import { preparePrisons, prisonLayer, prisonLegend } from "./prisons.js";
import { prepareAudit, auditLayer, auditLegend } from "./audit.js";

export const TOGGLES = [
  { id: "flights", file: "flights", label: T("Rotas aéreas", "Air routes"), icon: "t-flight", legend: flightLegend,
    title: T("Passageiros entre cidades em voos domésticos (ANAC)", "Passengers between cities on domestic flights (ANAC)") },
  { id: "reservoirs", file: "reservoirs", label: T("Nível dos reservatórios", "Reservoir levels"), icon: "t-reservoir", legend: reservoirLegend,
    title: T("Volume dos reservatórios de hidrelétricas (ONS)", "Volume of hydroelectric reservoirs (ONS)") },
  { id: "disasters", file: "disasters", label: T("Grandes desastres", "Major disasters"), icon: "t-disaster", legend: disasterLegend,
    title: T("Desastres com mais vítimas de 1991 a 2025 (MIDR)", "The deadliest and most disruptive disasters, 1991 to 2025 (MIDR)") },
  { id: "drought", file: "disasters", label: T("Anos de seca", "Drought years"), icon: "t-drought", legend: droughtLegend,
    title: T("Anos em que o município registrou seca (MIDR)", "Years in which the municipality filed a drought record (MIDR)") },
  { id: "works", file: "works", label: T("Obras paradas", "Stalled works"), icon: "t-works", legend: workLegend,
    title: T("Obras federais paralisadas ou inacabadas no Obrasgov", "Stalled or unfinished federal works in Obrasgov") },
  { id: "prisons", file: "prisons", label: T("Presídios", "Prisons"), icon: "t-prison", legend: prisonLegend,
    title: T("Presos e vagas dos presídios de cada município (SISDEPEN)", "Prisoners and places in the prisons of each municipality (SISDEPEN)") },
  { id: "audit", file: "audit", label: T("Pontos de atenção", "Points of attention"), icon: "t-audit", legend: auditLegend,
    title: T("Números de dinheiro público que chamaram atenção e o que se achou sobre eles", "Public-money figures that stood out, and what was found about them") },
];
export const PREPARE = { flights: prepareFlights, reservoirs: prepareReservoirs, disasters: prepareDisasters, works: prepareWorks, prisons: preparePrisons, audit: prepareAudit };

export function createModel(w) {
  const m = { w, version: 0, flights: null, reservoirs: null, disasters: null, works: null, prisons: null, audit: null };
  m.setData = (name, data) => { m[name] = data ? PREPARE[name](w, data) : null; m.version++; };
  return m;
}
export const makeLayers = (m, on, app) => [flightLayer(m, on, app), reservoirLayer(m, on), ...disasterLayers(m, on), workLayer(m, on), prisonLayer(m, on), auditLayer(m, on, app)];

export function install(app) {
  const model = createModel(app.w), on = Object.fromEntries(TOGGLES.map((t) => [t.id, false]));
  const layers = makeLayers(model, on, app);
  // A finger has no hover: a tap on a mark shows its card, and moving the map takes it away. A layer with open() has a page of its own instead.
  let card = false;
  for (const l of layers) {
    l.click = (item, ev) => {
      if (l.open) { hideTooltip(); l.open(item); return true; }
      const html = ev.pointerType === "mouse" ? null : l.tooltip(item);
      if (!html) return false;
      showHtmlTooltip(ev.x, ev.y, html);
      card = true;
      return true;
    };
    app.registerStaticLayer(l);
  }
  app.on?.("camera", () => { if (card) { card = false; hideTooltip(); } });
  app.mapEvents = { model, on, layers }; // for debugging and tests

  const legend = makeLegend(model, on);
  const load = async (t) => {
    if (model[t.file]) return;
    let data = null;
    try {
      data = await app.loadData(t.file);
      if (data && !model[t.file]) model.setData(t.file, data);
    } catch (err) {
      console.warn(`map events: ${t.file} failed to load`, err);
    }
    if (!model[t.file]) {
      app.ui.toast?.(T(`Não foi possível carregar: ${t.label}`, `Could not load: ${t.label}`));
      app.ui.setMapToggle?.(t.id, false);
    }
    legend.render();
    app.requestDraw();
  };
  for (const t of TOGGLES) {
    app.ui.addMapToggle({
      id: t.id, label: t.label, icon: t.icon, title: t.title, default: false,
      get: () => on[t.id],
      set: (v) => {
        on[t.id] = !!v;
        if (v) load(t);
        legend.render();
        app.requestDraw();
      },
    });
  }
}

/** The legend card above the lens dock: one block per layer that is on. */
function makeLegend(model, on) {
  const area = globalThis.document?.getElementById("lens-area");
  if (!area) return { render() {} };
  const el = document.createElement("div");
  el.id = "layer-legend";
  el.className = "panel layer-legend";
  el.hidden = true;
  el.setAttribute("role", "group");
  el.setAttribute("aria-label", T("Legenda das camadas", "Layer legend"));
  area.insertBefore(el, document.getElementById("legend") || area.firstChild);
  const open = new Set(); // the layers whose notes are open
  el.onclick = (e) => {
    const b = e.target.closest("[data-note]");
    if (!b) return;
    const id = b.dataset.note;
    if (!open.delete(id)) open.add(id);
    render();
    el.querySelector(`[data-note="${id}"]`)?.focus();
  };
  function render() {
    const list = TOGGLES.filter((t) => on[t.id]);
    el.hidden = !list.length;
    el.innerHTML = list.map((t) => {
      if (!model[t.file]) return `<div class="ll-b"><div class="ll-h">${icon(t.icon, "•", { size: 15 })}<b>${t.label}</b></div><p class="ll-u">${T("Carregando…", "Loading…")}</p></div>`;
      const g = t.legend(model), more = open.has(t.id);
      return `<div class="ll-b"><div class="ll-h">${icon(t.icon, "•", { size: 15 })}<b>${t.label}</b>
        <button type="button" class="ll-more" data-note="${t.id}" aria-expanded="${more}">${more ? T("menos", "less") : T("sobre os dados", "about the data")}</button></div>
        <div class="ll-s">${g.swatches}</div><p class="ll-u">${g.unit}</p>${more ? `<p class="ll-n">${esc(g.note)}${g.hint ? ` ${esc(g.hint)}` : ""}</p>` : ""}</div>`;
    }).join("");
  }
  return { render };
}
