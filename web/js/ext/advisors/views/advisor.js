// One advisor: its findings about Brazil or a state, then the 27 states by a measure. The advisors differ only in their
// rules (rules/<id>.js: rules, measures, needs).
import { T, tx } from "../../../i18n.js";
import { esc } from "../../../format.js";
import { icon } from "../../../ui/icon.js";
import { createScope, findingsFor } from "../rules/engine.js";
import { srcName, basisName } from "../core/metrics.js";
import { vizHtml, barRows } from "../core/charts.js";
import { fmtValue, known } from "../core/fmt.js";
import { selectBox } from "../core/view.js";
import { el } from "../core/util.js";

const BRAZIL = "BR";
/** A place name is a button, and a line may break before one: keep "(" and ")" with it. */
const keepBrackets = (html) => html.replace(/\((<button[^>]*>[^<]*<\/button>)\)/g, '<span class="nw">($1)</span>');

export async function mountAdvisor(ctx, { rules, measures, needs = [] }) {
  const { app, data, link, el: host } = ctx;
  const loaded = await Promise.all([
    !needs.includes("more") || data.loadMore(),
    !needs.includes("protected") || !!data.protected || app.loadData("protected").then((p) => !!(data.protected = p), () => false),
  ]);
  const states = data.levels.states;
  let state = states.rows[ctx.params.state] ? ctx.params.state : app.state.selectedState ?? null;
  let measure = null, scope = null;

  const bar = el("div", "adv-scope");
  const live = el("p", "sr-only");
  live.setAttribute("aria-live", "polite");
  const list = el("div", "adv-findings");
  const board = el("section", "adv-board");
  host.append(bar, live, list, board);
  if (loaded.includes(false)) {
    list.before(el("p", "adv-empty", `${T("Parte dos dados não carregou, e faltam observações aqui.", "Some of the data did not load, so findings are missing here.")} <button type="button" class="adv-mini" data-retry>${T("Tentar de novo", "Try again")}</button>`));
  }
  const pick = selectBox(bar, {
    label: T("Lugar", "Place"), value: state ?? BRAZIL,
    options: [{ value: BRAZIL, label: T("Brasil inteiro", "All of Brazil") }, ...[...states.rows].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")).map((r) => ({ value: r.k, label: r.name }))],
    onChange: (v) => setScope(v === BRAZIL ? null : +v, { frame: true }),
  });
  const back = el("button", "adv-mini", T("Ver o Brasil", "Show Brazil"));
  back.type = "button";
  back.addEventListener("click", () => { setScope(null, { frame: true }); pick.select.focus(); });
  bar.append(back);

  const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function finding(f) {
    const lens = f.lens ? app.lensById?.get(f.lens) : null;
    return `<article class="adv-finding"><h3>${esc(f.title)}</h3><p class="say">${keepBrackets(f.html)}</p>${vizHtml(f.viz, scope)}
      ${f.caveat ? `<p class="care">${esc(f.caveat)}</p>` : ""}
      <p class="src">${esc(f.src.map(srcName).join("; "))}, ${esc(f.year)}. ${esc(upper(basisName(f.basis)))}.</p>
      <div class="act">${lens ? `<button type="button" class="adv-lensbtn" data-lens="${esc(f.lens)}">${icon(lens.icon || "layers", lens.emoji || "•", { size: 14 })}<span>${T("Mapa:", "Map:")} ${esc(tx(lens, "name"))}</span></button>` : ""}${f.explore ? `<button type="button" class="adv-link" data-explore="${esc(JSON.stringify(f.explore))}">${T("Abrir no Explorador", "Open in the Explorer")}</button>` : ""}</div></article>`;
  }
  const syncLens = () => list.querySelectorAll("[data-lens]").forEach((b) => b.setAttribute("aria-pressed", String(app.state.lens?.id === b.dataset.lens)));

  function render() {
    scope = createScope(data, state);
    const found = findingsFor(rules, scope);
    list.innerHTML = found.map(finding).join("") || `<p class="adv-empty">${T("Faltam dados para descrever este lugar com segurança.", "There is not enough data to describe this place safely.")}</p>`;
    live.textContent = T(`${found.length} observações: ${scope.name}`, `${found.length} findings: ${scope.name}`);
    pick.set(state ?? BRAZIL);
    back.hidden = state == null;
    syncLens();
    renderBoard();
  }
  function renderBoard() {
    const keys = measures.filter((k) => data.metrics.has(k));
    board.hidden = !keys.length;
    if (!keys.length) return;
    measure = keys.includes(measure) ? measure : keys[0];
    if (!board.firstChild) {
      board.innerHTML = `<h3>${T("Os 27 estados", "The 27 states")}</h3>`;
      selectBox(board, { label: T("Medida", "Measure"), hideLabel: true, value: measure, options: keys.map((k) => ({ value: k, label: data.metrics.get(k).label })), onChange: (v) => { measure = v; renderBoard(); } });
      board.append(el("p", "adv-note"), el("div", "rows"), el("p", "src"));
    }
    const m = data.metrics.get(measure), c = states.column(measure), all = data.value(measure, data.all);
    const order = (r) => (known(c.v[r.k]) ? c.v[r.k] : -Infinity); // places without data go last
    const rows = [...states.rows].sort((a, b) => order(b) - order(a));
    board.querySelector(".adv-note").textContent = `${m.desc} ${T("Brasil:", "Brazil:")} ${fmtValue(m, all.v, all.mark)}.`;
    board.querySelector(".rows").innerHTML = barRows(rows.map((r) => ({ label: r.name, v: c.v[r.k], text: fmtValue(m, c.v[r.k], c.mark[r.k]), uf: r.k, me: r.k === state })));
    board.querySelector(".src").textContent = `${srcName(m.src)}, ${m.year}.`;
  }

  const base = (frame) => link.base(state == null ? null : states.highlight([states.rows[state]]), { frame });
  function setScope(next, { frame = false } = {}) {
    if (next === state) return;
    state = next;
    base(frame);
    render();
    ctx.scrollTop();
  }

  // Places in the text and the charts light up on the map; a click goes there.
  const target = (e) => e.target.closest?.("[data-uf], [data-muni]");
  const hoverOf = (n) => (n.dataset.uf != null ? states.highlight([states.rows[+n.dataset.uf]]) : data.muniHighlight([+n.dataset.muni]));
  let over = null;
  const hover = (n) => { if (n !== over) { over = n; link.hover(n ? hoverOf(n) : null); } };
  host.addEventListener("pointerover", (e) => { if (e.pointerType === "mouse") hover(target(e)); });
  host.addEventListener("pointerleave", () => hover(null));
  host.addEventListener("focusin", (e) => hover(target(e)));
  host.addEventListener("focusout", () => hover(null));
  host.addEventListener("click", (e) => {
    const lens = e.target.closest("[data-lens]"), ex = e.target.closest("[data-explore]"), n = target(e);
    if (lens) ctx.setLens(app.state.lens?.id === lens.dataset.lens ? null : lens.dataset.lens);
    else if (ex) ctx.switchTo("explorer", { ...JSON.parse(ex.dataset.explore), uf: state == null ? "" : states.rows[state].sub });
    else if (n) {
      hover(null);
      if (n.dataset.uf != null) setScope(+n.dataset.uf, { frame: true });
      else data.levels.munis.open(data.levels.munis.rows[+n.dataset.muni]);
    }
  });
  ctx.on("lens", syncLens);
  ctx.on("select", (s) => { if (s?.kind === "state") setScope(s.index); });

  base(false);
  render();
  return {
    // A click on the map asks about that state; the sea means all of Brazil.
    onMapClick(ev) { setScope(ev.state ?? null); return true; },
    onEscape() { if (state == null) return false; setScope(null, { frame: true }); return true; },
  };
}
