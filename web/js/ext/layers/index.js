// Map-layers extension: federal highways, state roads, railways, waterways, power lines, ports, airports, wonders, conservation
// units and Indigenous lands, each a static layer drawn into the cached map (nothing animates; an idle map draws no
// frames), with a switch in the "Map layers" menu.
//
// Data: infrastructure.json, wonders.json and protected.json (app.loadData). A missing file, or a part of a file with
// nothing in it, gets no switch. Lines and hubs appear from the region view in (see each layer's minRpx), so the
// country view stays clean; switching one on while further out says so.
import { createModel } from "./model.js";
import { makeLayers } from "./layers.js";
import { tips } from "./tips.js";
import { T, tx } from "../../i18n.js";

export const TOGGLES = [
  { id: "roads", label: T("Rodovias federais", "Federal highways"), icon: "t-road", def: true, layer: "roads",
    title: T("Rodovias federais (DNIT), ligando hexágonos", "Federal highways (DNIT), as hex links"), note: (m) => tx(m.data.infrastructure?.rules, "roads"), has: (m) => m.net?.counts.roads > 0 },
  { id: "state_roads", label: T("Rodovias estaduais", "State roads"), icon: "t-state_road", def: true, layer: "state_roads",
    title: T("Rodovias estaduais (IBGE), ligando hexágonos", "State roads (IBGE), as hex links"), note: (m) => tx(m.data.infrastructure?.rules, "state_roads"), has: (m) => m.net?.counts.state_roads > 0 },
  { id: "rail", label: T("Ferrovias", "Railways"), icon: "t-rail", layer: "rail",
    title: T("Ferrovias (DNIT)", "Railways (DNIT)"), note: (m) => tx(m.data.infrastructure?.rules, "rail"), has: (m) => m.net?.counts.rail > 0 },
  { id: "water", label: T("Hidrovias", "Waterways"), icon: "t-waterway", layer: "water",
    title: T("Vias navegáveis (DNIT)", "Navigable waterways (DNIT)"), note: (m) => tx(m.data.infrastructure?.rules, "waterways"), has: (m) => m.net?.counts.waterways > 0 },
  { id: "power", label: T("Linhas de transmissão", "Power lines"), icon: "t-power", layer: "power",
    title: T("Linhas de transmissão de energia (ONS)", "Electricity transmission lines (ONS)"), note: (m) => tx(m.data.infrastructure?.rules, "power_lines"), has: (m) => m.net?.counts.power_lines > 0 },
  { id: "ports", label: T("Portos", "Ports"), icon: "t-port", layer: "hubs",
    title: T("Portos", "Ports"), note: (m) => tx(m.data.infrastructure?.rules, "ports"), has: (m) => m.ports.length > 0 },
  { id: "airports", label: T("Aeroportos", "Airports"), icon: "t-airport", layer: "hubs",
    title: T("Aeroportos (ANAC)", "Airports (ANAC)"), note: (m) => tx(m.data.infrastructure?.rules, "airports"), has: (m) => m.airports.length > 0 },
  { id: "wonders", label: T("Maravilhas e marcos", "Wonders and landmarks"), icon: "w-landmark", def: true, layer: "wonders",
    title: T("Maravilhas naturais, maravilhas mundiais e marcos nacionais", "Natural wonders, world wonders and national landmarks"), has: (m) => m.wonders.length > 0 },
  { id: "conservation", label: T("Unidades de conservação", "Conservation units"), icon: "l-natural", layer: "protected",
    title: T("Parcela de cada hexágono em unidades de conservação", "Share of each hex inside conservation units"),
    note: (m) => tx(m.data.protected, "note"),
    has: (m) => !!m.protected?.kinds.some((k) => k.id !== "indigenous") },
  { id: "indigenous", label: T("Terras indígenas", "Indigenous lands"), icon: "terrain", layer: "protected",
    title: T("Parcela de cada hexágono em terras indígenas", "Share of each hex inside Indigenous lands"),
    note: (m) => tx(m.data.protected, "note"),
    has: (m) => !!m.protected?.kinds.some((k) => k.id === "indigenous") },
];

export async function install(app) {
  const model = createModel(app.w);
  const on = Object.fromEntries(TOGGLES.map((t) => [t.id, !!t.def]));
  const layers = makeLayers(model, on, { tips, app });
  for (const l of layers) app.registerStaticLayer(l);
  // For debugging and tests: the model and switches.
  app.mapArt = { model, on, layers };

  // Switched-off sites give up their slot in the hex. Set while the menu is being filled, so it runs once.
  const placeSites = () => model.setActive({ ports: on.ports, airports: on.airports, wonders: on.wonders });
  let ready = false;
  const hintZoom = (t) => {
    const min = layers.find((l) => l.id === t.layer)?.minRpx;
    if (min > app.w.grid.R * app.cam.scale) app.ui.toast?.(T(`Aproxime o mapa para ver: ${t.label}`, `Zoom in to see: ${t.label}`));
  };

  const fill = () => {
    ready = false;
    for (const t of TOGGLES) {
      if (t.added || !t.has(model)) continue;
      t.added = true;
      app.ui.addMapToggle({
        id: t.id, label: t.label, icon: t.icon, title: t.note?.(model) || t.title, default: !!t.def,
        get: () => on[t.id],
        set: (v) => {
          on[t.id] = !!v;
          if (!ready) return;
          placeSites();
          if (v) hintZoom(t);
          app.requestDraw();
        },
      });
    }
    placeSites();
    ready = true;
    app.requestDraw();
  };
  for (const t of TOGGLES) t.added = false;

  // All three together, so the menu keeps its order.
  const names = ["infrastructure", "wonders", "protected"];
  const files = await Promise.all(names.map((n) => app.loadData(n).catch((err) => {
    console.warn(`map layers: ${n} failed to load`, err);
    return null;
  })));
  names.forEach((n, k) => {
    try {
      model.setData(n, files[k]);
    } catch (err) {
      console.error(`map layers: ${n} is unreadable`, err);
    }
  });
  fill();
}
