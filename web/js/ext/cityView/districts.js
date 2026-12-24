// City View "Distritos": what the city specialises in (districts.json: formal jobs by workplace, CEMPRE), as
// strategy-game districts. Names, colours and texts come from the file's `catalog`.
//
//   cityDistricts(ddata, id) → [district]      the ranked districts (at most 4), strongest first
//   mapDistricts(ddata, city) → [district]     those plus the civic seat of a state capital and the neighbourhoods
//   badgeOf(ddata, id) → {label, color, …} | null | undefined   the city-type badge
//   districtsHtml(m, ddata) → HTML             the section body
//   badgeHtml(m, ddata) → HTML                 the header badge
import { T, tx } from "../../i18n.js";
import { compact, esc, int, money, pct, signedPct } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { hasIcon } from "../../icons.js";
import { nameOf, noData, source, times } from "./text.js";

export const MAX_DISTRICTS = 4;
const UNRANKED = "homes"; // always drawn, never ranked

const catCache = new WeakMap();
function catalog(ddata) {
  let m = catCache.get(ddata);
  if (!m) catCache.set(ddata, (m = new Map((ddata?.catalog || []).map((c) => [c.id, c]))));
  return m;
}

export function iconFor(id, cat) {
  if (cat?.icon && hasIcon(cat.icon)) return cat.icon;
  return hasIcon(`d-${id}`) ? `d-${id}` : null;
}

function describe(ddata, id) {
  const c = catalog(ddata).get(id) || {};
  return { id, cat: c, name: tx(c, "name") || id, color: c.color || "#5a6a7a", icon: iconFor(id, c) };
}

export function cityDistricts(ddata, id) {
  return (ddata?.cities?.[id]?.districts || [])
    .filter((d) => d.id !== UNRANKED)
    .slice(0, MAX_DISTRICTS)
    .map((d) => {
      const x = describe(ddata, d.id);
      const spec = d.via === "specialty" && d.sub;
      const subName = d.sub ? nameOf(tx(x.cat, "sub")?.[d.sub], "") || nameOf(ddata.industries?.[d.sub], `CNAE ${d.sub}`) : null;
      // The map plaque: a speciality-qualified district is labelled by that speciality.
      return { ...d, ...x, subName, short: spec ? subName : x.name, mapLq: spec ? d.sub_lq : d.lq,
        mapMark: mark(spec ? d.sub_lower_bound : d.lower_bound, spec ? d.sub_approx : d.approx) };
    });
}

export function mapDistricts(ddata, city) {
  const list = cityDistricts(ddata, city.id);
  if (!ddata?.cities?.[city.id]) return list;
  const out = [...list];
  if (city.state_capital && !list.some((d) => d.id === "civic") && catalog(ddata).has("civic")) {
    out.push({ ...describe(ddata, "civic"), short: T("Sede do governo", "Seat of government"), mapLq: null });
  }
  if (catalog(ddata).has(UNRANKED)) {
    const h = describe(ddata, UNRANKED);
    out.push({ ...h, short: h.name, mapLq: null });
  }
  return out;
}

/** The city-type badge (the first district); undefined while loading, null when the city has no district data. */
export function badgeOf(ddata, id) {
  if (!ddata) return ddata;
  const row = ddata.cities?.[id];
  if (!row) return null;
  const first = cityDistricts(ddata, id)[0];
  const b = row.badge;
  const did = b?.district || first?.id;
  if (!did) {
    return { label: T("Economia diversificada", "Diversified economy"), color: "#6a7484", icon: null, district: null,
      text: T("Nenhum setor se destaca em relação à média do Brasil.", "No sector stands out against the Brazilian average.") };
  }
  const x = describe(ddata, did);
  return { district: did, color: x.color, icon: x.icon, label: (b && tx(b, "label")) || x.name, text: (b && tx(b, "text")) || "" };
}

export function badgeHtml(m, ddata) {
  const b = badgeOf(ddata, m.city.id);
  if (!b) return "";
  return `<span class="cv-type${b.district ? "" : " plain"}" style="--tc:${esc(b.color)}" title="${esc(b.text || b.label)}">
    <span class="cv-type-ic">${icon(b.icon, "◆", { size: 13 })}</span>${esc(b.label)}</span>`;
}

// "≥": the true value is at least this (jobs withheld). "≈": a withheld value could not be subtracted.
export const mark = (lb, approx) => (lb ? "≥ " : approx ? "≈ " : "");
const approxTip = () => T("Aproximado: um valor ocultado pelo IBGE não pôde ser descontado; pode ser um pouco maior ou menor.",
  "Approximate: a value withheld by IBGE could not be subtracted; it may be slightly higher or lower.");
/** A figure (already formatted) with its mark; "≈" carries the tooltip. */
const fig = (text, lb, approx) => (!lb && approx ? `<abbr title="${esc(approxTip())}">≈ ${text}</abbr>` : mark(lb) + text);

function lqTag(lq, lb, approx, home = false) {
  if (lq == null) return "";
  const what = home ? T("desses moradores", "of these residents") : T("desses empregos", "of these jobs");
  const tip = T(`Quociente locacional: o peso ${what} aqui é ${lb ? "pelo menos " : approx ? "cerca de " : ""}${times(lq, 2)} o do Brasil`,
    `Location quotient: the weight ${what} here is ${lb ? "at least " : approx ? "about " : ""}${times(lq, 2)} Brazil's`)
    + (!lb && approx ? `. ${approxTip()}` : "");
  return `<span class="cv-lq ${lq >= 1.25 ? "hi" : lq <= 0.75 ? "lo" : "mid"}" title="${esc(tip)}">${mark(lb, approx)}${times(lq)}</span>`;
}

function hexCard(x, title, body = "", tag = "") {
  const desc = tx(x.cat, "description") || "";
  const cav = tx(x.cat, "caveat");
  return `<div class="cv-dc" style="--dc:${esc(x.color)}" data-district="${esc(x.id)}">
    <div class="cv-dc-h"><span class="cv-dc-hex">${icon(x.icon, "◆", { size: 18 })}</span>
      <div class="cv-dc-t"><b>${esc(title)}</b><small>${esc(desc)}</small></div>${tag}</div>
    ${body}${cav ? `<p class="cv-dc-cav">${esc(cav)}</p>` : ""}
  </div>`;
}

function districtCard(d) {
  const lb = !!d.lower_bound, ap = !!d.approx;
  const facts = [];
  if (d.emp !== undefined) {
    facts.push(`<div><span>${d.basis === "residence" ? T("Militares residentes", "Resident military") : T("Empregos", "Jobs")}</span><b>${d.emp == null ? noData() : fig(compact(d.emp), lb, ap)}</b></div>`);
  }
  if (d.share != null) facts.push(`<div><span>${d.basis === "residence" ? T("Dos ocupados", "Of workers") : T("Dos empregos", "Of jobs")}</span><b>${fig(pct(d.share, 1), lb, ap)}</b></div>`);
  if (d.strength != null) {
    facts.push(`<div title="${esc(T("Empregos além do que a média do Brasil daria (é a ordem dos distritos)", "Jobs beyond what the Brazilian average would give (districts are ranked by this)"))}"><span>${T("Acima da média", "Above norm")}</span><b>${fig(compact(Math.max(0, d.strength)), lb, ap)}</b></div>`);
  }
  let spec = "";
  if (d.sub && d.subName) {
    const slb = !!d.sub_lower_bound, sap = !!d.sub_approx;
    spec = `<p class="cv-dc-sub">${T("Destaque", "Speciality")}: <b>${esc(d.subName)}</b> ${lqTag(d.sub_lq, slb, sap)}${
      d.sub_emp != null ? ` <small>${fig(compact(d.sub_emp), slb, sap)} ${T("empregos", "jobs")}</small>` : ""}</p>`;
  }
  return hexCard(d, d.name, `${facts.length ? `<div class="cv-dc-f">${facts.join("")}</div>` : ""}${spec}`, lqTag(d.lq, lb, ap, d.basis === "residence"));
}

// The most specialised industries, when the file lists them.
function topTable(row, ddata) {
  const top = row?.top || [];
  if (!top.length) return "";
  const has = (k) => top.some((t) => t[k] != null);
  const cols = [
    [T("Empregos", "Jobs"), (t) => (t.emp == null ? noData() : fig(compact(t.emp), t.lower_bound, t.approx))],
    [T("× Brasil", "× Brazil"), (t) => (t.lq == null ? noData() : `<b>${fig(times(t.lq), t.lower_bound, t.approx)}</b>`)],
    ...(has("avg_pay") ? [[T("Salário", "Pay"), (t) => (t.avg_pay == null ? noData() : money(t.avg_pay))]] : []),
    ...(has("oty_pct") ? [[T("1 ano", "1 yr"), (t) => (t.oty_pct == null ? noData() : signedPct(t.oty_pct))]] : []),
  ];
  return `<h4 class="cv-h4">${T("Atividades mais concentradas", "Most specialised industries")}</h4>
  <div class="cv-top" role="table" style="--cols:${cols.length}">
    <div class="cv-top-r cv-top-hd" role="row"><span role="columnheader">${T("Atividade", "Industry")}</span>${cols.map(([l]) => `<span role="columnheader">${l}</span>`).join("")}</div>
    ${top.map((t) => {
      const title = nameOf(ddata.industries?.[t.naics], `CNAE ${t.naics}`);
      return `<div class="cv-top-r" role="row" title="${esc(title)} (CNAE ${esc(t.naics)})">
        <span role="cell" class="cv-top-n">${esc(title)}</span>${cols.map(([, f]) => `<span role="cell">${f(t)}</span>`).join("")}</div>`;
    }).join("")}
  </div>`;
}

/** ddata: districts.json (undefined while loading, null when missing). */
export function districtsHtml(m, ddata) {
  if (ddata === undefined) return `<p class="muted cv-note">${T("Carregando distritos…", "Loading districts…")}</p>`;
  if (!ddata) return `<p class="muted cv-note">${T("Os dados dos distritos não estão disponíveis.", "District data is not available.")}</p>`;
  const city = m.city;
  const row = ddata.cities?.[city.id] || null;
  const src = tx(ddata, "vintage") || `IBGE, CEMPRE ${ddata.year || ""}`;
  const basis = `<p class="cv-lead">${T(
    "Os distritos mostram em que esta cidade se destaca. Vêm de <b>empregos formais, contados onde fica o trabalho</b>, não onde a pessoa mora. Informalidade e trabalho por conta própria ficam de fora.",
    "Districts show what this city stands out in. They come from <b>formal jobs, counted at the workplace</b>, not where people live. Informal work and self-employment are left out.")}</p>`;
  if (!row) {
    return `${basis}<p class="muted cv-note">${T("Sem dados de empregos para os distritos desta cidade.", "No job data for this city's districts.")}</p>${source(src)}`;
  }
  const list = cityDistricts(ddata, city.id);
  const cards = list.length ? `<div class="cv-dcs">${list.map(districtCard).join("")}</div>`
    : `<p class="cv-lead"><b>${T("Economia diversificada", "Diversified economy")}.</b> ${T(
      "Nenhum setor passa da regra: os empregos daqui se distribuem quase como no Brasil.",
      "No sector passes the rule: jobs here are spread much as in Brazil.")}</p>`;
  const extra = [];
  if (city.state_capital && !list.some((d) => d.id === "civic") && catalog(ddata).has("civic")) {
    const x = describe(ddata, "civic");
    extra.push(hexCard(x, T("Sede do governo estadual", "Seat of the state government"),
      `<p class="cv-dc-sub">${T("Toda capital leva este marcador no mapa; ele não conta como destaque.", "Every state capital gets this marker on the map; it is not a speciality.")}</p>`));
  }
  if (catalog(ddata).has(UNRANKED)) {
    const h = describe(ddata, UNRANKED);
    extra.push(hexCard(h, h.name, `<p class="cv-dc-sub">${T("Presentes em toda cidade; não entram no ranking.", "Found in every city; never ranked.")}</p>`));
  }
  const hidden = row.hidden_share != null ? pct(row.hidden_share, 0) : null;
  const lowerCity = row.lower_bound === true
    ? `<p class="cv-warn">${T(`O IBGE ocultou ${hidden ? `${hidden} dos` : "parte dos"} empregos desta cidade por sigilo: leia os números como mínimos.`, `IBGE withheld ${hidden ? `${hidden} of` : "part of"} this city's jobs for confidentiality: read the figures as minimums.`)}</p>` : "";
  const totals = row.emp == null ? "" : `<p class="cv-note" title="${esc(tx(ddata.rule, "pay_note") || "")}"><b>${int(row.emp)}</b> ${T("empregos formais", "formal jobs")}${
    row.avg_pay != null ? ` · ${T("salário médio", "average pay")} <b>${money(row.avg_pay)}</b> ${T("por mês", "a month")}` : ""}</p>`;
  return `${basis}${totals}${lowerCity}
    ${cards}
    ${extra.length ? `<div class="cv-dcs cv-dcs-extra">${extra.join("")}</div>` : ""}
    ${topTable(row, ddata)}
    <div class="cv-schematic"><p>${T(
      "<b>No mapa</b>, cada distrito aparece em um hexágono da cidade. A posição é esquemática: mostra no que a cidade se destaca, não onde ficam os empregos.",
      "<b>On the map</b>, each district stands on a hex of the city. The position is schematic: it shows what the city stands out in, not where the jobs are.")}</p></div>
    <details class="cv-more cv-rule"><summary>${T("Como os distritos são escolhidos", "How districts are chosen")}</summary>
      <p>${esc(tx(ddata.rule, "text") || "")}</p>
      <p>${T("No máximo 4 por cidade. “≥” é um valor mínimo: o IBGE ocultou parte dos dados.", "At most 4 per city. “≥” is a minimum: IBGE withheld part of the data.")} ${T("“≈” é aproximado: um valor ocultado não pôde ser descontado.", "“≈” is approximate: a withheld value could not be subtracted.")}</p>
    </details>
    ${source(src)}`;
}
