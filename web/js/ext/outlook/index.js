// "Brazil in 2027": the country the next president takes over, in the side panel. A top-bar button opens it as a mode (link key #brasil=2027);
// choosing a place on the map leaves it. The data (outlook.json) and the panel's code load when it first opens.
import { T } from "../../i18n.js";

const KEY = "2027";

export function install(app) {
  let entering = false, token = 0;
  const label = T("Brasil em 2027", "Brazil in 2027");
  const btn = app.ui.addTopButton({
    id: "btn-outlook", icon: "outlook", label, title: T("O país que o próximo presidente recebe: economia, previsões e orçamento", "The country the next president takes over: economy, forecasts and budget"),
    onClick: () => app.setMode(app.mode === "outlook" ? null : "outlook"),
  });
  btn?.setAttribute("aria-pressed", "false");
  app.on("mode", ({ name }) => btn?.setAttribute("aria-pressed", String(name === "outlook")));

  const panelEl = () => app.panels.element;
  const close = app.panels.close;
  // Everything that closes the side panel (its button, a swipe, a click on the sea) also leaves the mode.
  app.panels.close = () => { close(); if (app.mode === "outlook" && !entering) app.setMode(null); };
  app.on("select", (sel) => { if (sel && app.mode === "outlook") app.setMode(null); });

  app.registerMode("outlook", {
    enter() {
      const my = ++token;
      entering = true;
      app.clearSelection();
      entering = false;
      Promise.all([import("./panel.js"), app.loadData("outlook")]).then(([m, d]) => {
        if (my !== token) return;
        if (!d) throw new Error("outlook.json");
        m.openOutlook(d, app.data.nation, { onClose: () => app.setMode(null), onPedia: () => app.pedia.open("outlook"), loadData: app.loadData, openAlmanac: (page) => app.pedia.open(page) });
      }).catch((err) => {
        console.error(err);
        if (my !== token) return;
        app.ui.toast(T("O painel não carregou. Tente de novo.", "The panel did not load. Try again."));
        app.setMode(null);
      });
    },
    exit() {
      token++;
      if (panelEl()?.dataset.kind === "nation") close();
    },
  });
  app.hash.register("brasil", {
    get: () => (app.mode === "outlook" ? KEY : null),
    set: (v) => { if ((v === KEY) !== (app.mode === "outlook")) app.setMode(v === KEY ? "outlook" : null); },
  });
}
