// The dock beside the map: tabs, the list of advisors, and one open view at a time. Loaded by index.js, which owns the mode
// and the URL key.
import { T } from "../../i18n.js";
import { createLinker } from "./core/link.js";
import { emblem } from "./core/emblems.js";
import { frameNation } from "./core/frame.js";
import { esc, el } from "./core/util.js";
import { icon } from "../../ui/icon.js";

// Narrower below 1200 px so the country still fits beside the dock; the Explorer takes more on wide screens.
const dockW = (id) => (innerWidth >= 1400 && id === "explorer" ? 600 : innerWidth >= 1200 ? 460 : Math.round(Math.min(460, Math.max(340, innerWidth * 0.38))));

/** nav = {ADVISORS, LIST, switchTo(id, params), ensureData()} → {show(advisor | null, params), cancel(), close(), mapClick(ev), escape()} */
export function createPanel(app, { ADVISORS, LIST, switchTo, ensureData }) {
  let dock = null, token = 0;
  let shown = null; // the advisor on screen, null for the list
  let active = null; // {adv, api, cleanup: [fn]}
  let framedFor = null; // the advisor the map was last framed for
  const link = createLinker(app);

  // --- the dock -----------------------------------------------------------------------------------------------------
  function shell(id) {
    dock = app.ui.dock("right", { width: dockW(id), label: T("Conselheiros", "Advisors") });
    const old = dock.querySelector(".adv-root");
    if (old) return old;
    dock.innerHTML = "";
    dock.classList.add("adv-dock");
    const root = el("div", "adv-root", `
      <div class="adv-grip" aria-hidden="true"></div>
      <header class="adv-head">
        <nav class="adv-tabs" role="tablist" aria-label="${T("Conselheiros", "Advisors")}">${ADVISORS.map((a) => `<button type="button" role="tab" data-adv="${a.id}" aria-selected="false" title="${esc(a.name)}" style="--adv:${a.color}">${emblem(a, 30)}<span class="sr-only">${esc(a.name)}</span></button>`).join("")}</nav>
        <button type="button" class="icon-btn adv-close" aria-label="${T("Fechar (Esc)", "Close (Esc)")}" title="${T("Fechar (Esc)", "Close (Esc)")}">${icon("close", "✕", { size: 12 })}</button>
      </header>
      <div class="adv-main" tabindex="-1"></div>`);
    dock.appendChild(root);
    root.addEventListener("click", (e) => {
      const t = e.target.closest("button");
      if (t?.classList.contains("adv-close")) app.setMode(null);
      else if (t?.dataset.adv) switchTo(t.dataset.adv);
      else if (t?.hasAttribute("data-retry")) show(shown, {});
    });
    root.querySelector(".adv-tabs").addEventListener("keydown", (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity }[e.key];
      if (step == null) return;
      const tabs = [...root.querySelectorAll(".adv-tabs [role=tab]")], n = tabs.length;
      const i = Number.isFinite(step) ? (tabs.indexOf(document.activeElement) + step + n) % n : step < 0 ? 0 : n - 1;
      e.preventDefault();
      tabs[i].focus();
      switchTo(tabs[i].dataset.adv);
    });
    return root;
  }

  // --- views --------------------------------------------------------------------------------------------------------
  const attempt = (fn) => { try { fn?.(); } catch (err) { console.error("advisor cleanup failed", err); } };
  function dispose(a) {
    attempt(() => a.api?.destroy?.());
    for (const f of a.cleanup.splice(0).reverse()) attempt(f);
  }
  function teardownView() {
    if (!active) return;
    const a = active;
    active = null;
    dispose(a);
    link.clear();
  }

  async function show(adv, params) {
    const my = ++token, id = adv?.id || LIST;
    const root = shell(adv?.id);
    shown = adv;
    root.style.setProperty("--adv", adv?.color || "#c7b28a");
    root.querySelectorAll(".adv-tabs [role=tab]").forEach((b, i) => {
      const on = b.dataset.adv === id;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on || (!adv && i === 0) ? 0 : -1;
      if (on) b.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    teardownView();
    // Frame the country when an advisor opens, unless a selected state is what it will talk about.
    if (id !== framedFor) {
      framedFor = id;
      if (app.state.selectedState == null) requestAnimationFrame(() => { if (my === token && app.mode === "advisor") frameNation(app); });
    }
    const main = root.querySelector(".adv-main");
    dock.scrollTop = 0;
    if (!adv) { main.innerHTML = listHtml(); return; }
    main.innerHTML = `<div class="adv-title" style="--adv:${adv.color}">${emblem(adv, 52)}<div class="adv-titles"><h2>${esc(adv.name)}</h2><p>${esc(adv.blurb)}</p></div></div><div class="adv-body"><p class="adv-loading" role="status">${T("Carregando os dados…", "Loading the data…")}</p></div>`;
    const body = main.querySelector(".adv-body");
    let mod, data;
    try {
      [mod, data] = await Promise.all([adv.load(), ensureData()]);
    } catch (err) {
      console.error(err);
      if (my === token) body.innerHTML = `<p class="adv-empty pad">${T("Os dados não carregaram.", "The data did not load.")} <button type="button" class="adv-mini" data-retry>${T("Tentar de novo", "Try again")}</button></p>`;
      return;
    }
    if (my !== token || app.mode !== "advisor") return;
    const a = { adv, api: null, cleanup: [] };
    active = a;
    const ctx = {
      app, data, el: el("div", `adv-view adv-view-${adv.id}`), link, params: params || {}, switchTo,
      on(name, fn) { const off = app.on(name, fn); a.cleanup.push(off); return off; },
      /** Colour the map with a lens while this view is open. The viewer's own lens comes back on exit, unless they
       *  have picked another one since. */
      setLens(ref) {
        if (!a.lens) {
          a.lens = { before: app.state.lens, ours: new Set() };
          a.cleanup.push(() => { const now = app.state.lens; if (now !== a.lens.before && (!now || a.lens.ours.has(now))) app.setLens(a.lens.before || null); });
        }
        app.setLens(ref);
        if (app.state.lens) a.lens.ours.add(app.state.lens);
      },
      scrollTop: () => { dock?.scrollTo({ top: 0 }); },
      cleanup: (fn) => a.cleanup.push(fn),
    };
    body.appendChild(ctx.el);
    try {
      a.api = (await mod.mount(ctx)) || {};
    } catch (err) {
      console.error(`advisor "${adv.id}" failed`, err);
      ctx.el.innerHTML = `<p class="adv-empty pad">${T("Algo deu errado ao montar esta página.", "Something went wrong drawing this page.")}</p>`;
      a.api = {};
    }
    body.querySelector(".adv-loading")?.remove();
    if (active !== a) return dispose(a); // switched away while it was loading
    if (a.api.onMapHover) ctx.on("hover", (h) => { try { a.api.onMapHover(h); } catch (err) { console.error(err); } });
  }

  const listHtml = () => `<div class="adv-title"><div class="adv-titles"><h2>${T("Conselheiros", "Advisors")}</h2>
      <p>${T("Cada um lê uma parte dos dados e mostra o que se destaca no país ou em um estado. O texto sai direto dos números, com fonte e ano.", "Each one reads a part of the data and shows what stands out in the country or a state. The text comes straight from the numbers, with source and year.")}</p></div></div>
    <div class="adv-council">${ADVISORS.map((a) => `<button type="button" class="adv-card" data-adv="${a.id}" style="--adv:${a.color}">${emblem(a, 44)}<span class="t"><b>${esc(a.name)}</b><span class="d">${esc(a.blurb)}</span></span></button>`).join("")}</div>`;

  return {
    show,
    /** Stop a view that is still loading. */
    cancel: () => { token++; },
    close() {
      teardownView();
      framedFor = null;
      // Leave the left dock alone if another mode has already put its own content there.
      const d = dock, root = d?.querySelector(".adv-root");
      dock = null;
      if (!root) return;
      root.remove();
      d.classList.remove("adv-dock");
      if (!d.children.length) app.ui.undock("right");
    },
    mapClick: (ev) => active?.api?.onMapClick?.(ev) === true,
    escape: () => active?.api?.onEscape?.() === true,
  };
}
