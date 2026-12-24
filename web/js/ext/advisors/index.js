// Advisors: findings about Brazil and its states, and the Explorer, docked beside the map and linked both ways with it.
//
//   app mode "advisor", params {id, ...}   id = an advisor below, or none for the list of advisors
//   URL hash: #advisor=<id> ("lista" for the list)      top-bar button "Conselheiros"
// An advisor is a module with mount(ctx) → {onMapHover?, onMapClick?, onEscape?, destroy?} (the Explorer) or with
// {rules, measures, needs}, shown by views/advisor.js. ctx = {app, data, el, link, params, on, setLens, switchTo,
// scrollTop, cleanup}: everything registered through it is undone when the view goes away.
//
// This file imports only what the page has already loaded, and registers the URL key as soon as it runs: the hash is rewritten
// a moment after the first frame, and install() may come later than that. The dock (panel.js), the data and the views follow.
import { T } from "../../i18n.js";

const byRules = (load) => () => Promise.all([import("./views/advisor.js"), load()]).then(([v, m]) => ({ mount: (ctx) => v.mountAdvisor(ctx, m) }));
export const ADVISORS = [
  { id: "economia", name: T("Economia", "Economy"), color: "#c9a43a", blurb: T("PIB, renda e a distância entre os dois.", "GDP, income and the distance between them."), load: byRules(() => import("./rules/economia.js")) },
  { id: "trabalho", name: T("Trabalho", "Work"), color: "#c46a4f", blurb: T("Em que as pessoas trabalham e onde ficam os empregos formais.", "What people work in and where the formal jobs are."), load: byRules(() => import("./rules/trabalho.js")) },
  { id: "conhecimento", name: T("Conhecimento", "Knowledge"), color: "#4a86d6", blurb: T("Escolaridade, leitura e pós-graduação.", "Schooling, literacy and graduate programmes."), load: byRules(() => import("./rules/conhecimento.js")) },
  { id: "campo", name: T("Campo", "Farming"), color: "#6e9a3c", blurb: T("Lavouras, gado e a terra que ocupam.", "Crops, cattle and the land they use."), load: byRules(() => import("./rules/campo.js")) },
  { id: "territorio", name: T("Território", "Land"), color: "#3f9c82", blurb: T("Biomas, vegetação, fogo e onde a população se concentra.", "Biomes, vegetation, fire and where people concentrate."), load: byRules(() => import("./rules/territorio.js")) },
  { id: "cotidiano", name: T("Cotidiano", "Daily life"), color: "#c25b9a", blurb: T("Esgoto, internet, trajeto, saúde e quem vive aqui.", "Sewage, internet, commuting, health and who lives here."), load: byRules(() => import("./rules/cotidiano.js")) },
  { id: "explorer", name: T("Explorador", "Explorer"), color: "#9a7bc9", blurb: T("Compare estados, cidades, regiões e municípios em tabela, gráfico e mapa.", "Compare states, cities, regions and municipalities in a table, a chart and the map."), load: () => import("./views/explorer.js") },
];
const byId = new Map(ADVISORS.map((a) => [a.id, a]));
// Ids of the original project, still used by links elsewhere.
const ALIAS = { economy: "economia", energy: "economia", people: "territorio", prosperity: "trabalho", knowledge: "conhecimento", land: "campo", culture: "cotidiano" };
const resolve = (id) => (byId.has(id) ? id : ALIAS[id] || null);
const LIST = "lista";

function injectCss() {
  if (document.getElementById("advisors-css")) return;
  const l = document.createElement("link");
  Object.assign(l, { id: "advisors-css", rel: "stylesheet", href: new URL("../../../css/advisors.css", import.meta.url).href });
  document.head.appendChild(l);
}

// --- the URL key ----------------------------------------------------------------------------------------------------
let current = null; // advisor id or LIST, null while closed
let wanted = null; // what the URL asked for before install()
let openFromUrl = (v) => { wanted = v; };
let keyOf = null; // the app that has the key
function registerKey(app) {
  if (keyOf === app) return;
  keyOf = app;
  app.hash.register("advisor", { get: () => current || wanted, set: (v) => openFromUrl(v || null) });
}
if (globalThis.__app?.hash) registerKey(globalThis.__app);

export function install(app) {
  registerKey(app);
  injectCss();
  let data = null, dataP = null, panel = null, panelP = null;
  let leaving = false, token = 0, lastId = null;
  let prevCam = null; // the camera when the advisors opened
  // A failed download is forgotten, so that it can be tried again.
  const ensureData = () => (dataP ??= import("./core/data.js").then((m) => m.buildData(app)).then((d) => (data = d), (err) => { dataP = null; throw err; }));
  const loadPanel = () => (panelP ??= import("./panel.js").then((m) => (panel = m.createPanel(app, { ADVISORS, LIST, switchTo, ensureData })), (err) => { panelP = null; throw err; }));

  const btn = app.ui.addTopButton({
    id: "btn-advisors", icon: "g-people", label: T("Conselheiros", "Advisors"), title: T("Conselheiros: os dados por trás do mapa", "Advisors: the data behind the map"),
    onClick: () => (app.mode === "advisor" ? app.setMode(null) : app.setMode("advisor", { id: lastId })),
  });
  if (btn) {
    btn.innerHTML = `<svg class="icon" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.5 3 7v2h18V7z" fill="currentColor"/><path d="M5 10.5h2.6v7H5zM10.7 10.5h2.6v7h-2.6zM16.4 10.5H19v7h-2.6zM3.5 19h17v2.5h-17z" fill="currentColor"/></svg><span class="lbl">${T("Conselheiros", "Advisors")}</span>`;
    btn.setAttribute("aria-pressed", "false");
  }
  app.on("mode", ({ name }) => btn?.setAttribute("aria-pressed", String(name === "advisor")));

  function switchTo(id, params = {}) {
    if (app.mode === "advisor" && (id || LIST) === current && !Object.keys(params).length) return;
    app.setMode("advisor", { ...params, id: id || null });
  }
  app.on("mapclick", (ev) => app.mode === "advisor" && !!panel?.mapClick(ev));

  app.registerMode("advisor", {
    enter(params) {
      // Where the camera was when the advisors opened (not on a switch between them), to fly back on exit.
      if (!leaving && !current) prevCam = { x: app.cam.x, y: app.cam.y, scale: app.cam.scale };
      leaving = false;
      const id = resolve(params?.id), my = ++token;
      current = id || LIST;
      if (id) lastId = id;
      const show = () => panel.show(byId.get(id) || null, params);
      if (panel) return void show();
      loadPanel().then(() => { if (my === token) show(); }, (err) => {
        console.error(err);
        if (my !== token) return;
        app.ui.toast(T("Os conselheiros não carregaram. Tente de novo.", "The advisors did not load. Try again."));
        app.setMode(null);
      });
    },
    exit() {
      // A switch between advisors is exit() + enter() in one go: keep the dock and only rebuild its content.
      leaving = true;
      token++;
      panel?.cancel();
      queueMicrotask(() => {
        if (!leaving) return;
        leaving = false;
        current = null;
        const p = prevCam;
        prevCam = null;
        if (p && app.mode == null && app.state.selectedState == null && app.state.selectedMuni == null && !app.state.selectedCity) {
          const fs = app.cam.fitScale;
          if (fs > 0 && Math.abs(p.scale / fs - 1) < 0.03) app.home();
          else { app.cam.flyTo(p.x, p.y, p.scale, 650); app.requestDraw(); }
        }
        panel?.close();
      });
    },
    onEscape: () => !!panel?.escape(),
  });
  openFromUrl = (v) => {
    if (!v) { if (app.mode === "advisor") app.setMode(null); return; }
    const id = resolve(v);
    if (app.mode !== "advisor" || (id || LIST) !== current) app.setMode("advisor", { id });
  };
  const asked = wanted;
  wanted = null;
  if (asked && !app.mode) openFromUrl(asked);
  loadPanel().catch(() => {}); // ready for the first click
  app.advisors = { list: ADVISORS, open: (id, params) => switchTo(resolve(id), params), get current() { return current; }, data: () => data, ensureData };
}
