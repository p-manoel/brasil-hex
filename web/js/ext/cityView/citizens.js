// City View "Moradores" rows: the city's people as rows of small figures (citizens.json, Censo 2022), and religion as
// a plain bar row in a fixed order.
//
//   citizensHtml(m, data) → HTML      the rows
//   mountCitizens(host, m, data)      wires the hover / focus / tap read-out
import { T, tx } from "../../i18n.js";
import { compact, esc, fixed, int, pct } from "../../format.js";
import { CITIZEN_KINDS, CITIZEN_ROWS, citizenKind, citizenSVG } from "../../render/art/people.js";
import { noData, share, source } from "./text.js";

export const ROWS = [
  { id: "workforce", title: T("Trabalho", "Workforce"), sub: T("por ocupação", "by occupation"), noun: [T("trabalhador", "worker"), T("trabalhadores", "workers")], n: 20 },
  { id: "age", title: T("Idades", "Ages"), sub: T("moradores por idade", "residents by age"), noun: [T("morador", "resident"), T("moradores", "residents")], n: 10 },
  { id: "commute", title: T("Deslocamento", "Commute"), sub: T("quem sai de casa para trabalhar", "workers who leave home for work"), noun: [T("trabalhador", "worker"), T("trabalhadores", "workers")], n: 10 },
  { id: "education", title: T("Escolaridade", "Education"), sub: T("adultos com 25 anos ou mais", "adults 25 and over"), noun: [T("adulto", "adult"), T("adultos", "adults")], n: 10 },
];

const RELIGION = [
  { key: "catholic", label: "Católica", label_en: "Catholic" },
  { key: "evangelical", label: "Evangélica", label_en: "Evangelical" },
  { key: "spiritist", label: "Espírita", label_en: "Spiritist" },
  { key: "afro", label: "Umbanda e candomblé", label_en: "Umbanda and Candomblé" },
  { key: "other", label: "Outras", label_en: "Other" },
  { key: "none", label: "Sem religião", label_en: "No religion" },
  { key: "undeclared", label: "Não sabe ou não declarou", label_en: "Unknown or not declared" },
];
const AGE_SHORT = { child: T("0 a 14 anos", "0 to 14"), young: T("15 a 29 anos", "15 to 29"), midlife: T("30 a 59 anos", "30 to 59"), elder: T("60 anos ou mais", "60 and over") };
const EDU_SHORT = { edu0: T("Sem fundamental", "Below primary"), edu1: T("Fundamental", "Primary"), edu2: T("Médio", "Secondary"), edu3: T("Superior", "Higher") };

/** Largest-remainder rounding of counts into n figures (for rows without figures). */
export function largestRemainder(counts, keys, n) {
  const tot = keys.reduce((a, k) => a + (counts[k] || 0), 0);
  if (!(tot > 0)) return null;
  const raw = keys.map((k) => ((counts[k] || 0) / tot) * n);
  const out = raw.map(Math.floor);
  const left = n - out.reduce((a, v) => a + v, 0);
  const order = raw.map((v, j) => [v - Math.floor(v), j]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; k < left; k++) out[order[k][1]]++;
  return Object.fromEntries(keys.map((k, j) => [k, out[j]]));
}

/** "1 em cada 7", "3 em cada 10", "menos de 1 em cada 1.000"; null when unknown. */
export function oneIn(x) {
  if (x == null || !Number.isFinite(x)) return null;
  const of = T("em cada", "in");
  if (x <= 0) return { text: T("nenhum", "none"), plural: false };
  if (x < 0.001) return { text: `${T("menos de ", "fewer than ")}1 ${of} ${int(1000)}`, plural: false };
  if (x >= 0.3) {
    const k = Math.round(x * 10);
    return k >= 10 ? { text: T("quase todos os", "nearly all"), plural: true, all: true } : { text: `${k} ${of} 10`, plural: true };
  }
  return { text: `1 ${of} ${int(Math.round(1 / x))}`, plural: false };
}

/** share of a category: the file's, else from its counts; null when unknown. */
export function shareOf(row, key) {
  if (row?.shares && key in row.shares) return row.shares[key];
  const c = row?.counts?.[key];
  return c != null && row.total > 0 ? c / row.total : null;
}

const kindOf = (key) => CITIZEN_KINDS[citizenKind(key)];
const colorOf = (key) => kindOf(key)?.cloth || "#8a8a8a";
const labelOf = (group) => tx(group, "label") || kindOf(group.key)?.label || group.key;
const groupsOf = (data, id) => (data.groups?.[id] || CITIZEN_ROWS[id].map((key) => ({ key }))).map((g) => ({ ...g, label: labelOf(g) }));
const shortOf = (id, g) => (id === "education" ? EDU_SHORT[g.key] : id === "age" ? AGE_SHORT[g.key] : null) || g.label;

function sentence(rd, label, sh, natSh, cityName) {
  const a = oneIn(sh);
  if (!a) return `${cityName}: ${label}, ${noData()}.`;
  const br = oneIn(natSh);
  const noun = rd.noun[a.plural || a.text.includes(" ") ? 1 : 0];
  return `${cityName}: ${a.text} ${noun} · ${label}${br ? ` (${T("Brasil", "Brazil")}: ${br.text})` : ""}`;
}

function figureRow(m, rd, data, row, nat, specs) {
  const head = `<div class="cv-cz-h"><b>${esc(rd.title)}</b><span>${esc(rd.sub)}</span></div>`;
  const missing = `<div class="cv-cz-row missing" data-row="${rd.id}">${head}<p class="muted cv-note">${noData()}</p></div>`;
  if (!row) return missing;
  const groups = groupsOf(data, rd.id);
  const keys = groups.map((g) => g.key);
  const n = data.figures?.[rd.id] ?? rd.n;
  const figs = row.figures || largestRemainder(row.counts || {}, keys, n);
  if (!figs) return missing;
  const cells = [];
  for (const g of groups) {
    const svg = citizenSVG(g.key, { size: 24 });
    for (let j = 0; j < (figs[g.key] || 0); j++) {
      // One tab stop per category (its first figure), not one per figure.
      cells.push(`<span class="cv-fig" tabindex="${j ? -1 : 0}" role="img" data-k="${esc(g.key)}" aria-label="${esc(g.label)}: ${share(shareOf(row, g.key))}">${svg}</span>`);
    }
  }
  const legend = groups.map((g) => {
    const sh = shareOf(row, g.key), br = shareOf(nat, g.key);
    const sp = specs.find((s) => s.row === rd.id && s.key === g.key);
    const mark = sp ? `<em class="${sp.ratio >= 1 ? "up" : "down"}" title="${esc(T(`${fixed(sp.ratio, 1)}× a parcela do Brasil`, `${fixed(sp.ratio, 1)}× Brazil's share`))}">${sp.ratio >= 1 ? "▲" : "▼"}</em>` : "";
    return `<span class="cv-cz-k${figs[g.key] ? "" : " zero"}" data-k="${esc(g.key)}" title="${esc(g.label)}: ${sh == null ? noData() : share(sh)}${br != null ? ` (${T("Brasil", "Brazil")} ${share(br)})` : ""}"><i style="background:${colorOf(g.key)}"></i>${esc(shortOf(rd.id, g))} <small>${sh == null ? noData() : share(sh, 0)}</small>${mark}</span>`;
  }).join("");
  const natBar = nat ? `<div class="cv-cz-us" title="${esc(T("Brasil, mesma ordem", "Brazil, same order"))}"><span>BR</span><div>${groups.map((g) => {
    const s = shareOf(nat, g.key) || 0;
    return s > 0 ? `<i style="flex:${s};background:${colorOf(g.key)}" title="${esc(shortOf(rd.id, g))}: ${share(s)}"></i>` : "";
  }).join("")}</div></div>` : "";
  let cap = row.total != null
    ? `${T("Cada figura ≈", "Each figure ≈")} ${compact(row.total / n)} ${rd.noun[1]} · ${compact(row.total)} ${T("no total", "in all")}`
    : "";
  if (rd.id === "age" && row.median != null) {
    cap += ` · ${T("idade mediana", "median age")} ${row.median_approx ? "≈ " : ""}${fixed(row.median, 1)}${nat?.median != null ? ` (${T("Brasil", "Brazil")} ${fixed(nat.median, 1)})` : ""}`;
  }
  return `<div class="cv-cz-row" data-row="${rd.id}" style="--n:${n}">${head}
    <div class="cv-figs" role="group" aria-label="${esc(rd.title)}">${cells.join("")}</div>
    ${natBar}
    <div class="cv-cz-out" aria-live="polite" data-default="${esc(cap)}">${esc(cap)}</div>
    <div class="cv-cz-legend">${legend}</div>
  </div>`;
}

// Religion: one bar per group, always in this order, no ranking and no highlights.
function religionRow(data, row, nat) {
  const head = `<div class="cv-cz-h"><b>${T("Religião", "Religion")}</b><span>${T("pessoas de 10 anos ou mais", "people aged 10 and over")}</span></div>`;
  if (!row) return `<div class="cv-cz-row missing" data-row="religion">${head}<p class="muted cv-note">${noData()}</p></div>`;
  const listed = data.groups?.religion || [];
  const groups = RELIGION.map((r) => ({ ...r, ...listed.find((g) => g.key === r.key) }));
  return `<div class="cv-cz-row" data-row="religion">${head}
    ${groups.map((g) => {
      const sh = shareOf(row, g.key), br = shareOf(nat, g.key);
      return `<div class="cv-rel"><span>${esc(tx(g, "label"))}</span>
        <div class="cv-bar">${sh != null ? `<i style="width:${(sh * 100).toFixed(2)}%"></i>` : ""}${br != null ? `<b style="left:${(br * 100).toFixed(2)}%"></b>` : ""}</div>
        <em>${sh == null ? noData() : share(sh)}</em></div>`;
    }).join("")}
    <div class="cv-cz-out">${T("O traço marca o Brasil.", "The tick marks Brazil.")}</div>
  </div>`;
}

/** The rows. data = citizens.json (undefined while loading, null when missing). */
export function citizensHtml(m, data) {
  if (data === undefined) return `<p class="muted cv-note">${T("Carregando os moradores…", "Loading residents…")}</p>`;
  if (!data?.cities) return `<p class="muted cv-note">${T("Os dados dos moradores não estão disponíveis.", "Resident data is not available.")}</p>`;
  const src = tx(data, "vintage") || `IBGE, ${T("Censo", "Census")} ${data.year || 2022}`;
  const src2 = `${/IBGE/.test(src) ? src : `IBGE, ${src}`} (SIDRA 10264, 9514, 10332, 10061, 9537)`;
  const row0 = data.cities[m.city.id];
  if (!row0) return `<p class="muted cv-note">${T("Sem dados sobre os moradores desta cidade.", "No data on this city's residents.")}</p>${source(src2)}`;
  const nat = data.national || {};
  const specs = row0.specialists || [];
  const rough = row0.reliable === false
    ? `<p class="cv-warn">${T("Cidade pequena: trabalho, deslocamento e escolaridade vêm da amostra do Censo, com margem de erro maior.", "Small city: work, commute and schooling come from the census sample, with a larger margin of error.")}</p>` : "";
  return `${rough}
    <div class="cv-cz">${ROWS.map((rd) => figureRow(m, rd, data, row0[rd.id], nat[rd.id], specs)).join("")}${religionRow(data, row0.religion, nat.religion)}</div>
    <p class="cv-note">${T(
      "As figuras são arredondadas para cada linha fechar; toque ou passe o mouse para ver a parcela. A barra BR mostra o Brasil.",
      "Figures are rounded so each row adds up; tap or hover one for its share. The BR bar shows Brazil.")} ${specs.length ? T("▲▼ = pelo menos 1,5× ou no máximo 0,67× a parcela do Brasil.", "▲▼ = at least 1.5× or at most 0.67× Brazil's share.") : ""}</p>
    ${source(src2)}`;
}

export function mountCitizens(host, m, data) {
  const row0 = data?.cities?.[m.city.id];
  if (!host || !row0) return;
  const nat = data.national || {};
  host.querySelectorAll(".cv-cz-row[data-row]").forEach((rowEl) => {
    const rid = rowEl.dataset.row;
    const rd = ROWS.find((r) => r.id === rid);
    const row = row0[rid];
    const out = rowEl.querySelector(".cv-cz-out");
    if (!rd || !row || !out) return;
    const groups = groupsOf(data, rid);
    const show = (k) => {
      rowEl.querySelectorAll("[data-k]").forEach((el) => el.classList.toggle("lit", el.dataset.k === k));
      rowEl.classList.toggle("focus", !!k);
      out.classList.toggle("on", !!k);
      if (!k) { out.textContent = out.dataset.default; return; }
      const g = groups.find((x) => x.key === k);
      const sh = shareOf(row, k), br = shareOf(nat[rid], k), c = row.counts?.[k];
      out.innerHTML = `${esc(sentence(rd, g.label, sh, br, m.city.name))}<small>${sh == null ? noData() : pct(sh, 1)}${br != null ? ` · ${T("Brasil", "Brazil")} ${pct(br, 1)}` : ""}${c != null ? ` · ≈${compact(c)} ${T("pessoas", "people")}` : ""}</small>`;
    };
    let pinned = null;
    const at = (e) => e.target.closest("[data-k]");
    rowEl.addEventListener("pointerover", (e) => { if (at(e)) show(at(e).dataset.k); });
    rowEl.addEventListener("pointerleave", () => show(pinned));
    rowEl.addEventListener("focusin", (e) => { if (at(e)) show(at(e).dataset.k); });
    rowEl.addEventListener("focusout", () => show(pinned));
    // A tap pins the category (phones have no hover); another tap on it lets go.
    const pin = (el) => { pinned = pinned === el.dataset.k ? null : el.dataset.k; show(pinned); };
    rowEl.addEventListener("click", (e) => { if (at(e)) pin(at(e)); });
    rowEl.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && at(e)) { e.preventDefault(); pin(at(e)); }
    });
  });
}
