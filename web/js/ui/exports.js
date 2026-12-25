// What a place sells abroad and to whom, for the municipality, city, state and country panels and the City View. The total comes with the place;
// the products and countries, from exports.json (docs/DATA_CONTRACTS.md), which loads with the first panel that has something to show.
import { esc, int, pct, usd } from "../format.js";
import { T, tx } from "../i18n.js";
import { statRow } from "./infoPanel.js";

const noData = () => T("sem dados", "no data");
const per = (a, b) => (a == null || !(b > 0) ? null : a / b);

/** {title, html} or null. total: US dollars in `year`; whole: the place is Brazil. Call mountExports() once the panel is up. */
export function exportsSection(total, year, people, n, whole = false) {
  if (total == null) return null;
  const title = T("Exportações", "Exports");
  if (total === 0) return { title, html: `<p class="stat-note">${T(`Nenhuma empresa daqui exportou em ${year}.`, `No company here exported in ${year}.`)}</p>` };
  return {
    title,
    html: `${statRow("l-exports", "🚢", T("Por habitante", "Per person"), per(total, people), whole ? null : per(n.exports?.exports, n.population), (x) => (x == null ? noData() : usd(x)), null)}
      <p class="stat-note">${T(`${usd(total)} em ${year}`, `${usd(total)} in ${year}`)}</p>
      <div data-exports></div>
      <p class="stat-note" style="margin:6px 0 0">${T("Conta no endereço da empresa que exporta, e não onde o produto foi colhido ou fabricado. MDIC, Comex Stat.",
        "It counts at the exporting company's address, not where the goods were grown or made. MDIC, Comex Stat.")}</p>`,
  };
}

const LONG = 64;
const short = (s) => (s.length > LONG ? `${s.slice(0, LONG).replace(/[\s,;]+\S*$/, "")}…` : s);
const bars = (rows, names, total) => rows.map(([k, v]) => {
  const name = tx(names[k], "name");
  return `<div class="yr-bar noic"><span class="yr-bl" title="${esc(name)}">${esc(short(name))}</span><span class="yr-bv">${usd(v)} · ${pct(v / total, 0)}</span>
    <span class="yr-track"><i style="width:${((v / total) * 100).toFixed(1)}%"></i></span></div>`;
}).join("");

/** The largest products and destinations. p: a row of `places` or `munis`; file: exports.json. */
export function exportsHtml(p, file) {
  const head = (text) => `<p class="stat-note" style="margin:8px 0 2px"><b>${text}</b></p>`;
  return `<div style="--yc:var(--gold)">${head(p.goods > p.products.length ? T(`O que mais vende, de ${int(p.goods)} produtos`, `Top sellers, of ${int(p.goods)} products`) : T("O que vende", "What it sells"))}${bars(p.products, file.products, p.total)}
    ${head(p.buyers > p.countries.length ? T(`Para onde vai, de ${int(p.buyers)} destinos`, `Where it goes, of ${int(p.buyers)} destinations`) : T("Para onde vai", "Where it goes"))}${bars(p.countries, file.countries, p.total)}</div>`;
}

/** Fills the slot of exportsSection(). at: {kind: "place", key: a key of `places`} or {kind: "muni", key: IBGE code}. */
export function mountExports(root, at, loadData) {
  const slot = root?.querySelector("[data-exports]");
  if (!slot || !loadData) return;
  slot.innerHTML = `<p class="stat-note">${T("Carregando…", "Loading…")}</p>`;
  Promise.resolve(loadData("exports")).then((file) => {
    if (!slot.isConnected) return;
    const p = file?.[at.kind === "muni" ? "munis" : "places"][at.key];
    slot.innerHTML = p ? exportsHtml(p, file) : `<p class="stat-note">${noData()}</p>`;
  }, () => {
    if (!slot.isConnected) return;
    slot.innerHTML = `<p class="stat-note" role="alert">${T("Não foi possível carregar.", "Could not load.")} <button type="button" class="yr-more" data-again>${T("Tentar de novo", "Try again")}</button></p>`;
    slot.querySelector("[data-again]").onclick = () => mountExports(root, at, loadData);
  });
}
