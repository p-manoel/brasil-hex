// Extension loader. Each entry is a folder under web/js/ext/ whose index.js exports install(app) (sync or async).
// A missing folder is fine: it is reported with console.info and skipped. A failing install() is logged as an error and
// does not stop the others. Modules are fetched in parallel and installed in list order, after the first frame.
//
// THE APP API (built in main.js, also window.__app). These names are stable.
//
// Data (docs/DATA_CONTRACTS.md for the shapes)
//   app.data            {world, cities, nation, states, lenses} at start; {munis, weights} and then {infrastructure, protected,
//                       resources, wonders} soon after the first frame (null until then, and null when the file is missing);
//                       every other file after loadData(name). `sources` is [] until something asks for it.
//   app.loadData(name)  → Promise<data | null>, fetched once. null = there is no such file; a failed download rejects, and
//                       the next call tries it again. Emits "data" {name, data}. munis_more, citizens, districts, sources...
//   app.loadCounties()  → loadData("munis_more"); its columns are then also in app.munis.cols
//   app.w               prepared world (world.js): grid, water, relief, cover, biome, features, pct, tables, rgb, resources, raw
//   app.weights         weights.json; app.munis and app.weights are null until both have arrived, together: use
//                       `await app.loadData("munis")` before the first use, or the "data" event
//   app.munis           munis.json plus field(key), index(geoid), value(key, i), info(i) → {index, geoid, name, state, abbr,
//                       stateName, cell, city}, inCell(cell) → [{index, km2}], yields(i), gap(i)
//   app.cityById, app.lensById      Maps by id
// Lenses
//   app.setLens(id | lens | null), app.setBand([t0, t1] | null)
//   app.computeLens(calc) → value per cell for any `calc` of docs/DATA_CONTRACTS.md, "lenses.json", null = unknown (needs app.munis)
//   app.makeLens({col} | {calc, name, format, unit, ramp, scale, domain...}) → a lens for setLens(), from any municipal
//                       column (munis.js lensTools explains the defaults)
// Selection and camera
//   app.state           live state; read it, change it through the methods: lens, band, hoverCell, selectedCity, selectedState,
//                       selectedMuni (index or null), showResources, highlight, resourceFilter. bannerFocus and cityBadges are
//                       written by extensions (render/banners.js).
//   app.selectCity(city | id, {fly}), app.selectState(index | abbr | fips, {fly}), app.selectMuni(index | geoid, {fly}),
//   app.clearSelection()
//   app.cam, app.flyTo(x, y, scale, ms), app.fitBounds(x0, y0, x1, y1, opts), app.home(), app.visibleArea(), app.isMobile()
// Drawing
//   app.requestDraw(), app.invalidate()     invalidate() also redraws the cached static map
//   app.registerStaticLayer({id, z, draw(ctx, vp, w, o), visible, sig, warm, hit, tooltip, click, minRpx, maxRpx}) → unregister,
//   app.unregisterStaticLayer(id), app.staticLayers(), app.layerZ, app.hitLayer(mx, my)      (render/map.js staticSteps)
//   app.registerOverlay({id, z, space, draw}) → unregister, app.unregisterOverlay(id)          (render/overlays.js)
//   app.setHighlight(h | null), app.highlightBounds(h), app.setResourceFilter(f | null), app.setShowResources(on)
//   The static map is drawn a slice per frame, so draw() may run some frames after a change; draw only from sig()-ed state.
// Hit tests (screen css px)
//   app.cellAt(mx, my), app.hitCity(mx, my), app.hitResource(mx, my)
// Events: app.on(name, fn) → off, app.off(name, fn), app.emit(name, payload)
//   "select" null | {kind: "city", city} | {kind: "state", index, state, info} | {kind: "muni", index, muni: info(i)}
//   "lens" lens | null · "data" {name, data} · "mode" {name, prev, params} · "camera" · "resize" · "extensions" [specs]
//   "hover" {cell, city, resource, x, y, layer, item}
//   "mapclick" {cell, city, resource, state, muni, x, y, pointerType, layer, item} and "escape": return true to consume
// Modes and URL
//   app.registerMode(name, {enter(params), exit(), onEscape()}), app.setMode(name | null, params), app.hasMode(name), app.mode,
//   app.modeParams · app.hash.register(key, {get, set}), .update(), .soon(), .flush(), .value(key)
// Interface
//   app.ui.dock(side, {width, label}), undock(side), dockWidth(side), isDockOpen(side), addTopButton({id, icon, label, onClick, title}),
//   toast(msg), addMapToggle({id, label, icon, get, set, title, default}), setMapToggle(id, on), mapToggles()
//   app.panels {city, state, muni, close, element}   the panel functions; an extension may replace them
//   app.search, app.share, app.help, app.lensDock, app.reports, app.pedia, app.minimap, app.url, app.perf, app.stats()
// Text and numbers: T("pt", "en"), tx(obj, "name") from ../i18n.js; compact, money, dollars (whole reais), int, pct, signedPct,
//   fixed(n, decimals), yieldValue(yield, v), popShort, esc from ../format.js.
const MODULES = ["./cityView/index.js", "./advisors/index.js", "./events/index.js", "./layers/index.js", "./outlook/index.js"];

export async function installExtensions(app, list = MODULES) {
  const loads = list.map((spec) => import(spec).then((m) => ({ m }), (err) => ({ err })));
  const installed = [];
  for (let k = 0; k < list.length; k++) {
    const spec = list[k];
    const { m, err } = await loads[k];
    if (err) {
      console.info(`extension ${spec} not loaded (${err.message || err})`);
      continue;
    }
    if (typeof m.install !== "function") {
      console.info(`extension ${spec} has no install(app); skipped`);
      continue;
    }
    try {
      await m.install(app);
      installed.push(spec);
    } catch (e) {
      console.error(`extension ${spec} failed to install`, e);
    }
  }
  app.extensions = installed;
  app.emit?.("extensions", installed);
  return installed;
}
