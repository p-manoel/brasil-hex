// The "view" hash key (#city=<id>&view=city). It is registered before the extension loads its data, so a link opened
// on a slow network keeps the key and opens the City View once everything is ready, unless the viewer has closed the
// city or picked another one meanwhile.
//
// The core may have kept "view=city" in the hash while the viewer moved to another city before this module even
// loaded, so a link from page load only counts for the city it named.
//
//   deepLink(app) → ready(handlers)      handlers {get, set} take over the key; a pending link is then opened
const loadUrl = () => globalThis.performance?.getEntriesByType?.("navigation")?.[0]?.name || "";

export function deepLink(app, url = loadUrl()) {
  const boot = new URLSearchParams(url.split("#")[1] || "");
  const asked = boot.get("view") === "city" ? boot.get("city") : null;
  const fits = (city) => (city && (!asked || String(city.id) === asked) ? city : null);
  let wanted = null; // the city the link asked for, while loading
  let live = null;
  app.hash.register("view", {
    get: () => (live ? live.get() : wanted && app.state.selectedCity === wanted ? "city" : null),
    set(v) {
      if (live) live.set(v);
      else wanted = v === "city" ? fits(app.state.selectedCity) : null;
    },
  });
  app.on("select", (sel) => { if (sel?.city !== wanted) wanted = null; });
  return (handlers) => {
    live = handlers;
    const city = wanted;
    wanted = null;
    if (city && app.state.selectedCity === city && !app.mode) live.set("city");
    app.hash.update?.(); // drops a "view" kept from page load that no longer applies
  };
}
