// Points of attention: public-money figures that looked odd, and what the review of each one found (audit.json). For the panels, the City View and the
// Almanac. A slot sits beside the figures it is about; mountAudit() fills it once the file has arrived. Rules of wording (docs/DECISIONS.md, "Points of
// attention"): the page says what was proven and no more, and an explained figure gets no warning. A figure an import refused, or that the map picked
// from two published ones (`misread`), always says what was published.
import { dollars, esc, int } from "../format.js";
import { T, tx } from "../i18n.js";

const SHOWN = 3; // cases a slot lists; the rest are one click away
const OPEN = { 5: 0, 6: 1, 3: 2, 4: 3, 2: 4, 1: 5 }; // the order of the statuses: found by an official body, suspicious, over a legal limit, unexplained
const SUSPICIOUS = 6;
const unconfirmed = () => T("Nenhum órgão oficial confirmou, até onde achamos.", "No official body has confirmed it, as far as we found.");
export const byOrder = (a, b) => OPEN[a.id] - OPEN[b.id];
export const rank = (a, b) => OPEN[a.status] - OPEN[b.status] || (b.money || 0) - (a.money || 0) || (a.id < b.id ? -1 : 1);
const OFFICE = { mayor: ["Prefeito", "Mayor"], deputy: ["Vice-prefeito", "Deputy mayor"], councillor: ["Vereador", "Councillor"] };

/** A place for the cases about the figures next to it. id: a `slot` of audit.json, or "place" (a state's own list). */
export const auditSlot = (id) => `<div data-audit="${id}"></div>`;
/** A panel section with the slot for its cases above its figures; null stays null. */
export const beside = (id, section) => section && { ...section, html: auditSlot(id) + section.html };

const day = (iso) => { const [y, m, d] = iso.split("-"); return T(`${d}/${m}/${y}`, `${y}-${m}-${d}`); };
const statusOf = (file, c) => file.statuses.find((s) => s.id === c.status);
const badge = (file, c) => { const s = statusOf(file, c); return `<span class="au-tag" style="--au:${esc(s.color)}">${esc(c.misread ? T("Dois valores publicados", "Two published amounts") : tx(s, "name"))}</span>`; };
const refused = (c) => c.refused?.length > 0, shows = (c) => c.status > 1 || refused(c) || c.misread;
export const countText = (n) => T(`${int(n)} ${n === 1 ? "caso" : "casos"}`, `${int(n)} ${n === 1 ? "case" : "cases"}`);
const leftOut = () => T("Este valor fica fora das somas, das médias e das lentes.", "This figure is left out of the totals, averages and lenses.");
const replaced = () => T("O mapa usa outro valor, de fonte oficial.", "The map uses another figure, from an official source.");
const onMap = (c) => [c.corrected && replaced(), refused(c) && (c.corrected ? T("O caso diz o que ficou de fora.", "The case says what was left out.") : leftOut())].filter(Boolean).join(" ");
const link = (ids, text) => `<button type="button" class="yr-more au-open" data-cases="${esc(ids.join(" "))}">${esc(text)}</button>`;

/** The short warning of one case. named: say whose it is (a city of several municipalities, a state). */
function warning(file, c, named) {
  return `<div class="au-note${c.status === SUSPICIOUS || c.status === 5 ? " au-strong" : ""}" style="--au:${esc(statusOf(file, c).color)}">${badge(file, c)}<p>${named ? `<b>${esc(tx(c, "place"))}.</b> ` : ""}${esc(tx(c, "published"))}${
    c.status === SUSPICIOUS ? ` ${esc(tx(c, "why"))} ${unconfirmed()}` : c.misread ? ` ${esc(tx(c, "why"))}` : ""}${onMap(c) && ` ${onMap(c)}`}</p>${link([c.id], T("Ver o caso", "See the case"))}</div>`;
}

/** Pay published with a different amount every month: no case, but the "no data" on screen is not for want of a figure. */
function unsettledHtml(file, geoids, offices) {
  if (geoids.length !== 1) return "";
  const u = file.unsettled.munis[geoids[0]];
  return offices.filter((k) => u?.[k]).map((k) => { const [lo, hi, months, why] = u[k];
    return `<div class="au-note"><p><b>${T(...OFFICE[k])}.</b> ${why === "page" ? T(`O portal mostra ${dollars(hi)}, com líquido zero. Essa coluna não é o salário, então o mapa fica sem dado e fora das médias.`, `The website shows ${dollars(hi)}, with net pay of zero. That column is not the pay, so the map shows no data and leaves it out of the averages.`)
      : why === "two" ? T(`O portal publica valores diferentes no mesmo mês, como ${dollars(lo)} e ${dollars(hi)}. O arquivo não diz qual é o do cargo, então o mapa fica sem dado e fora das médias.`, `The website publishes different amounts in the same month, such as ${dollars(lo)} and ${dollars(hi)}. The file does not say which is the office's, so the map shows no data and leaves it out of the averages.`)
      : months === 1 ? T(`Só há um mês publicado (${dollars(hi)}), pouco para saber o salário normal. O mapa fica sem dado e fora das médias.`, `Only one month is published (${dollars(hi)}), too little to know the normal pay. The map shows no data and leaves it out of the averages.`)
      : lo === hi ? T(`Só há ${int(months)} meses publicados (${dollars(hi)}), pouco para saber o salário normal. O mapa fica sem dado e fora das médias.`, `Only ${int(months)} months are published (${dollars(hi)}), too few to know the normal pay. The map shows no data and leaves it out of the averages.`)
      : T(`Há valores publicados, mas eles mudam de um mês para o outro (de ${dollars(lo)} a ${dollars(hi)}). O mapa não escolhe um: fica sem dado e fora das médias.`,
      `There are published amounts, but they change from month to month (from ${dollars(lo)} to ${dollars(hi)}). The map does not pick one: it shows no data and leaves it out of the averages.`)}</p></div>`; }).join("");
}

/** The cases of a slot. at: {geoids} of a municipality or city, or {uf} of a state. */
export function slotHtml(file, id, at) {
  const here = file.cases.filter(at.uf ? (c) => c.uf === at.uf && !c.geoid : (c) => (c.geoids || [c.geoid]).some((g) => at.geoids.includes(g)));
  if (id === "place") return stateHtml(file, at.uf, here);
  // one case of several town halls: what was published for this one, or the whole case in a city that has two or more of them
  const own = (c) => { const mine = c.each ? c.geoids.filter((g) => at.geoids.includes(g)) : []; return mine.length === 1 ? { ...c, ...c.each[mine[0]], place_en: null } : c; };
  // a case told beside the taxes or the payroll may also have changed the spending by area: one line there, not the whole warning again
  const also = id === "areas" ? here.filter((c) => c.slot !== id && [...(c.corrected || []), ...(c.refused || [])].includes("areas")) : [];
  const list = here.filter((c) => c.slot === id && shows(c)).sort(rank).map(own), named = !!at.uf || at.geoids.length > 1;
  const more = list.slice(SHOWN);
  const loose = at.uf ? "" : unsettledHtml(file, at.geoids, id === "town" ? ["mayor", "deputy"] : id === "council" ? ["councillor"] : []);
  return `${list.slice(0, SHOWN).map((c) => warning(file, c, named)).join("")}${more.length ? link(list.map((c) => c.id), T(`Ver os ${int(list.length)} casos`, `See all ${int(list.length)} cases`)) : ""}${also.length ? `<p class="stat-note">${also.some((c) => c.corrected?.includes("areas")) ? replaced() : leftOut()}</p>${link(also.map((c) => c.id), T("Ver o caso", "See the case"))}` : ""}${loose}`;
}

/** A state's list: the cases of bodies there that have no figure on the panel, and how many its municipalities have. */
function stateHtml(file, uf, here) {
  const bodies = here.filter((c) => !c.slot && shows(c)).sort(rank), munis = file.cases.filter((c) => c.uf === uf && c.geoid && c.status > 1).sort(rank);
  const by = file.statuses.filter((s) => munis.some((c) => c.status === s.id)).sort((a, b) => OPEN[a.id] - OPEN[b.id])
    .map((s) => `${tx(s, "name").toLowerCase()}: ${int(munis.filter((c) => c.status === s.id).length)}`).join("; ");
  return `${bodies.slice(0, SHOWN).map((c) => warning(file, c, true)).join("")}${bodies.length > SHOWN ? link(bodies.map((c) => c.id), T(`Ver os ${int(bodies.length)} casos`, `See all ${int(bodies.length)} cases`)) : ""}${
    munis.length ? `<p class="stat-note vr-sub">${esc(T(`Em municípios do estado, ${countText(munis.length)}: ${by}.`, `In the state's municipalities, ${countText(munis.length)}: ${by}.`))}</p>${link(munis.map((c) => c.id), T("Ver a lista", "See the list"))}`
      : `<p class="stat-note vr-sub">${T("Nenhum caso registrado em municípios do estado. Só os casos mais fortes foram investigados: isso não é um atestado.", "No case on record in the state's municipalities. Only the strongest cases were investigated: this is not a clean bill.")}</p>`}`;
}

/** Fills the slots. at: {geoids} or {uf}; open(ids) shows those cases in the Almanac. */
export function mountAudit(root, at, loadData, open) {
  const slots = [...(root?.querySelectorAll("[data-audit]") || [])];
  if (!slots.length || !loadData) return;
  Promise.resolve(loadData("audit")).then((file) => {
    if (!file || !root.isConnected) return;
    for (const s of slots) {
      s.innerHTML = slotHtml(file, s.dataset.audit, at);
      s.querySelectorAll("[data-cases]").forEach((b) => (b.onclick = () => open?.(b.dataset.cases.split(" "))));
    }
  }, () => {
    if (!root.isConnected) return;
    slots[0].innerHTML = `<p class="stat-note" role="alert">${T("Não foi possível carregar os pontos de atenção.", "Could not load the points of attention.")} <button type="button" class="yr-more" data-again>${T("Tentar de novo", "Try again")}</button></p>`;
    slots[0].querySelector("[data-again]").onclick = () => mountAudit(root, at, loadData, open);
  });
}

// --- the Almanac -----------------------------------------------------------------------------------------------------------
const where = (c) => (c.geoid && c.uf ? `${tx(c, "place")} (${c.uf})` : tx(c, "place"));
const row = (label, html) => (html ? `<tr><th scope="row">${esc(label)}</th><td>${html}</td></tr>` : "");
const anchor = (s) => (/^https?:\/\//.test(s.url || "") ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(tx(s, "title"))}</a>` : esc(tx(s, "title")));

const list = (xs, html) => (xs?.length ? `<ol class="au-list">${xs.map((x) => `<li>${html(x)}</li>`).join("")}</ol>` : "");

export function caseHtml(file, c, open = false) {
  const o = c.official, rule = file.rules.find((r) => r.id === c.rule);
  return `<details class="au-case" id="case-${esc(c.id)}"${open ? " open" : ""}><summary>${badge(file, c)} <b>${esc(where(c))}</b> <span class="muted">${esc(tx(c, "subject"))} · ${esc(tx(c, "period"))}</span></summary>
    <table>${row(T("Valor publicado", "Published figure"), esc(tx(c, "published")))}${row(T("Valor esperado ou limite", "Expected figure or limit"), esc(tx(c, "expected") || ""))}${
    row(T("Regra que apontou", "Rule that caught it"), rule ? esc(tx(rule, "name")) : "")}${row(T("O que se sabe", "What is known"), `${esc(tx(c, "why"))}${c.status === SUSPICIOUS ? ` ${unconfirmed()}` : ""}`)}${
    row(T("Provas encontradas", "Evidence found"), list(c.evidence, (x) => `${esc(tx(x, "text"))} ${anchor(x)}`))}${
    row(T("Explicações testadas", "Explanations tested"), list(c.tested, (x) => esc(tx(x, "text"))))}${row(T("O que falta saber", "What is still unknown"), esc(tx(c, "unknown") || ""))}${
    o ? row(T("Órgão oficial", "Official body"), `${esc(tx(o, "body"))}, ${esc(o.date.length === 10 ? day(o.date) : o.date)}. ${T("Fase", "Stage")}: ${esc(tx(o, "stage").replace(/\.$/, ""))}. ${anchor({ title: "Documento oficial", title_en: "Official document", url: o.url })}`) : ""}${
    row(T("O que foi conferido", "What was checked"), esc(tx(c, "checked")))}${row(T("No mapa", "On the map"), onMap(c))}${
    row(T("Fontes", "Sources"), c.links.map(anchor).join("<br>"))}${row(T("Conferido em", "Checked on"), day(c.date))}</table></details>`;
}

/** The Almanac's page. ids: the cases a panel or a mark asked for, shown first and open. */
export function auditPage(file, ids = null) {
  const cases = [...file.cases].sort(rank), order = [...file.statuses].sort(byOrder), p = (pt, en) => `<p>${T(pt, en)}</p>`;
  const asked = ids?.length ? cases.filter((c) => ids.includes(c.id)) : [];
  if (asked.length) return `<p><button type="button" class="chip" data-all-cases>${T("Ver todos os casos e o método", "See every case and the method")}</button></p>${asked.map((c) => caseHtml(file, c, asked.length < 4)).join("")}`;
  const left = file.rules.reduce((a, r) => a + r.not_investigated, 0);
  return `${p("Alguns números de dinheiro público chamam atenção: passam de um limite da lei, fogem do comum ou não batem com outra fonte. Esta página guarda os que foram investigados, um a um, com o que se achou.",
    "Some public-money figures stand out: they pass a legal limit, are far from the usual or disagree with another source. This page keeps the ones that were investigated, one by one, with what was found.")}
    ${p("<b>Um número estranho não prova nada sozinho.</b> Pode ter explicação, ser erro de quem preencheu ou merecer apuração. Cada caso diz só o que foi provado. Não achar decisão de um órgão oficial não quer dizer que o caso foi considerado regular.",
      "<b>An odd figure proves nothing by itself.</b> It may have an explanation, be a mistake of whoever filled it in, or deserve a closer look. Each case says only what was proven. Finding no decision by an official body does not mean the case was cleared.")}
    <h4>${T("O que cada situação quer dizer", "What each status means")}</h4>
    <table>${order.map((s) => `<tr><td class="nm au-name"><span class="au-tag" style="--au:${esc(s.color)}">${esc(tx(s, "name"))}</span></td><td>${esc(tx(s, "description"))}</td><td class="num">${int(cases.filter((c) => c.status === s.id).length)}</td></tr>`).join("")}</table>
    <h4>${T("Como os casos foram escolhidos", "How the cases were chosen")}</h4>
    ${p(`Regras escritas apontaram os valores. Os de mais dinheiro e com indício mais forte foram investigados à mão até ${day(file.date)}, e os que ficariam nas situações mais sérias passaram por uma segunda leitura, que tentou derrubá-los. Os que eram só altos, sem mais nada, saíram da lista. Outros <b>${int(left)}</b> valores apontados ainda não foram investigados e não têm marca no mapa.`,
      `Written rules picked the figures. Those with the most money and the strongest signs were investigated by hand up to ${day(file.date)}, and those headed for the more serious statuses had a second reading that tried to knock them down. Those that were only high, with nothing else to them, were taken off the list. Another <b>${int(left)}</b> figures that were picked have not been investigated and have no mark on the map.`)}
    <table><tr><th>${T("Regra", "Rule")}</th><th class="num">${T("Apontados", "Picked")}</th><th class="num">${T("Não investigados", "Not investigated")}</th></tr>${
      file.rules.map((r) => `<tr><td>${esc(tx(r, "name"))}</td><td class="num">${int(r.found)}</td><td class="num">${int(r.not_investigated)}</td></tr>`).join("")}</table>
    ${order.map((s) => [s, cases.filter((c) => c.status === s.id)]).filter(([, l]) => l.length).map(([s, l]) => `<h4>${esc(tx(s, "name"))} · ${int(l.length)}</h4>${l.map((c) => caseHtml(file, c)).join("")}`).join("")}`;
}
