// Top-bar search over cities, states and all municipalities, without regard to accents: prefix matches first, then
// word-prefix, then substring; ties by population. "são carlos sp" narrows a name to a state.
import { esc, popShort } from "../format.js";
import { icon } from "../ui/icon.js";
import { munisStatus } from "../ui/munisStatus.js";
import { T, tx } from "../i18n.js";

const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const MAX = 8;
const ICONS = { state: () => icon("terrain", "🗺️", { size: 16 }), city: () => icon("pop", "🏙️", { size: 16 }), muni: () => icon("d-homes", "🏘️", { size: 16 }) };

/**
 * opts: {cities, states (list of {name, abbr, population?}), munis (createMunis()), counties (world.counties),
 *        onPick({kind: "city" | "state" | "muni", city?, index?, extra?})}
 */
export function initSearch(opts) {
  const input = document.getElementById("search-input");
  const box = document.getElementById("search-results");
  if (!input || !box) return { focus() {}, close() {}, get isOpen() { return false; } };
  // The full placeholder only fits the wide search box; narrower ones say just "Search".
  const narrow = matchMedia("(max-width: 1120px)");
  const setPlaceholder = () => (input.placeholder = narrow.matches ? T("Buscar", "Search") : T("Buscar cidade, município ou estado", "Search cities, towns and states"));
  setPlaceholder();
  narrow.addEventListener?.("change", setPlaceholder);

  const entries = [];
  for (const c of opts.cities || []) {
    entries.push({ kind: "city", item: { city: c }, n: norm(c.name), full: norm(`${c.full} ${(c.states || []).join(" ")}`), pop: c.population || 0,
      sub: `${T("Cidade", "City")} · ${(c.states || []).join("–")}${tx(c, "tier_name") ? ` · ${tx(c, "tier_name")}` : ""}`, label: c.name });
  }
  (opts.states || []).forEach((s, index) => {
    entries.push({ kind: "state", item: { index }, n: norm(s.name), full: norm(s.abbr), abbr: s.abbr.toLowerCase(),
      pop: s.population || 0, sub: `${T("Estado", "State")} · ${s.abbr}`, label: s.name });
  });
  // Municipalities join once munis.json has arrived (addMunis()); until then the list says they are coming.
  const { munis } = opts;
  function addMunis() {
    // A city of one municipality would show up twice under the same name: the city entry stands for both.
    const alone = new Set((opts.cities || []).filter((c) => c.counties?.length === 1).map((c) => c.counties[0]));
    (opts.counties || []).forEach((c, index) => {
      if (alone.has(c.geoid)) return;
      const st = opts.states[munis.cols.state[index]];
      entries.push({ kind: "muni", item: { index }, n: norm(c.name), full: norm(`${c.name} ${st.abbr} ${c.geoid}`), pop: munis.cols.population[index] || 0,
        sub: `${T("Município", "Municipality")} · ${st.abbr}`, label: c.name });
    });
    for (const e of munis?.extra || []) {
      entries.push({ kind: "muni", item: munis.resolve(e.geoid), n: norm(e.name), full: norm(`${e.name} ${e.state} ${e.geoid}`), pop: 0,
        sub: `${T("Município novo", "New municipality")} · ${e.state}`, label: e.name });
    }
    refresh();
  }
  /** Run the open query again: the municipalities arrived, or failed to. */
  const refresh = () => { if (document.activeElement === input && input.value.trim()) input.dispatchEvent(new Event("input")); };
  const waiting = () => { const s = munisStatus(munis); return s && `<div class="sr-empty">${s}</div>`; };
  const KIND_RANK = { state: 0, city: 1, muni: 2 };

  let results = [];
  let sel = -1;

  function score(e, q) {
    if (e.abbr && e.abbr === q) return 0;
    if (e.n.startsWith(q)) return e.n === q ? 0 : 1;
    if ((" " + e.n).includes(" " + q)) return 2;
    if ((" " + e.full).includes(" " + q)) return 3;
    if (e.n.includes(q)) return 4;
    if (e.full.includes(q)) return 5;
    return -1;
  }

  function query(q) {
    q = norm(q);
    if (!q) return [];
    const out = [];
    for (const e of entries) {
      const s = score(e, q);
      if (s >= 0) out.push([s, e]);
    }
    out.sort((a, b) => a[0] - b[0] || b[1].pop - a[1].pop || KIND_RANK[a[1].kind] - KIND_RANK[b[1].kind]);
    return out.slice(0, MAX).map((x) => x[1]);
  }

  function position() {
    const r = input.getBoundingClientRect();
    const width = Math.min(Math.max(r.width, 320), window.innerWidth - 16);
    box.style.top = r.bottom + 6 + "px";
    box.style.left = Math.max(8, Math.min(window.innerWidth - width - 8, r.left)) + "px";
    box.style.width = width + "px";
  }

  function render() {
    if (!results.length) {
      box.innerHTML = input.value.trim() ? waiting() || `<div class="sr-empty">${T("Nada encontrado para", "Nothing matches")} “${esc(input.value.trim())}”</div>` : "";
      box.hidden = !input.value.trim();
      input.setAttribute("aria-expanded", String(!box.hidden));
      input.removeAttribute("aria-activedescendant");
      if (!box.hidden) position();
      return;
    }
    box.innerHTML = results
      .map((e, i) => `<div class="sr-item ${i === sel ? "sel" : ""}" role="option" id="sr-${i}" aria-selected="${i === sel}" data-i="${i}">
        <span class="sr-ic">${ICONS[e.kind]()}</span>
        <span class="sr-main"><b>${esc(e.label)}</b><span class="sr-sub">${esc(e.sub)}</span></span>
        <span class="sr-pop">${e.pop ? popShort(e.pop) : ""}</span></div>`)
      .join("") + waiting();
    box.hidden = false;
    input.setAttribute("aria-expanded", "true");
    if (sel >= 0) input.setAttribute("aria-activedescendant", `sr-${sel}`);
    else input.removeAttribute("aria-activedescendant");
    position();
  }

  function choose(i) {
    const e = results[i];
    if (!e) return;
    close();
    input.value = "";
    input.blur();
    opts.onPick({ kind: e.kind, ...e.item });
  }

  function close() {
    box.hidden = true;
    results = [];
    sel = -1;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }

  input.addEventListener("input", () => {
    results = query(input.value);
    sel = results.length ? 0 : -1;
    render();
  });
  input.addEventListener("focus", () => {
    if (input.value.trim()) {
      results = query(input.value);
      sel = results.length ? 0 : -1;
      render();
    }
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!results.length) return;
      sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
      render();
      box.querySelector(".sel")?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (results.length) choose(Math.max(0, sel));
      else box.querySelector(".retry-btn")?.click();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (!box.hidden && input.value) { input.value = ""; close(); }
      else { close(); input.blur(); }
    }
  });
  input.addEventListener("blur", () => setTimeout(() => {
    if (document.activeElement !== input) close();
  }, 150));
  box.addEventListener("pointerdown", (e) => e.preventDefault()); // keep focus in the input
  box.addEventListener("click", (e) => {
    const it = e.target.closest(".sr-item");
    if (it) choose(+it.dataset.i);
  });
  box.addEventListener("pointermove", (e) => {
    const it = e.target.closest(".sr-item");
    if (it && +it.dataset.i !== sel) {
      sel = +it.dataset.i;
      box.querySelectorAll(".sr-item").forEach((x, i) => {
        x.classList.toggle("sel", i === sel);
        x.setAttribute("aria-selected", String(i === sel));
      });
    }
  });
  window.addEventListener("resize", () => !box.hidden && position());

  return {
    focus() {
      input.focus();
      input.select();
    },
    close() {
      close();
      input.blur();
    },
    query,
    addMunis,
    refresh,
    get isOpen() { return document.activeElement === input || !box.hidden; },
  };
}
