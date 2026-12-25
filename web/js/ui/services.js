// Water, sewage and rubbish; what schools have; favelas and mobile coverage; the rules of the city hall. For the municipality, city and state panels and
// the City View. Each section is a slot that mountServices() fills once services.json has arrived: it loads with the first panel, not with the map.
// Shapes: services.json and the `services` block of docs/DATA_CONTRACTS.md; a municipality passes a block of the same shape.
import { esc, int, pct } from "../format.js";
import { T, tx } from "../i18n.js";
import { icon } from "./icon.js";
import { statRow } from "./infoPanel.js";

const SECTIONS = {
  water: () => T("Água, esgoto e lixo", "Water, sewage and rubbish"),
  schools: () => T("O que as escolas têm", "What schools have"),
  homes: () => T("Favelas e sinal de celular", "Favelas and mobile coverage"),
  rules: () => T("Regras da prefeitura", "Rules of the city hall"),
};
export const servicesSection = (id) => ({ title: SECTIONS[id](), html: `<div data-services="${id}"></div>` });

const noData = () => T("sem dados", "no data");
const unusable = () => T("sem número utilizável", "no usable figure");
/** A share: "<0,1%" for a trace and ">99,9%" for almost all, never a false zero or a false whole. */
const share = (none) => (x) => (x == null ? none() : x > 0 && x < 0.0005 ? `<${pct(0.001)}` : x < 1 && x >= 0.9995 ? `>${pct(0.999)}` : pct(x));
const note = (parts) => { const t = parts.filter(Boolean).join(" "); return t ? `<p class="stat-note">${esc(t)}</p>` : ""; };
const foot = (parts) => `<p class="stat-note" style="margin:6px 0 0">${esc(parts.filter(Boolean).join(" "))}</p>`;
/** A row without an arrow against Brazil: a count, or a yes or no. */
const plain = (ic, label, value, aside = "") => `<div class="stat-row"><span class="sl">${icon(ic, "•", { size: 14 })}${esc(label)}</span><span><b>${esc(value)}</b>${aside ? `<span class="cmp">${esc(aside)}</span>` : ""}</span></div>`;

/**
 * p: the place's row of services.json; br: Brazil's; own, brOwn: the `services` blocks of the two; core: a city's main municipality, when it has others.
 * All four functions below take these and give HTML.
 */
export function waterHtml({ p, br, own, brOwn, kind, core, limit }) {
  const usable = share(unusable), state = kind === "state", sells = !state && p.sold != null && p.sold > limit;
  // No public network is 0% treated, also where the water consumed, which the lens needs, is unknown.
  const treated = own.sewage_treated ?? (!state && !p.covers && p.network === 0 ? 0 : null);
  const whose = core || T("Este município", "This municipality");
  // A city's shares that leave some of its municipalities out say so.
  const of = ([k, all]) => T(`${int(k)} de ${int(all)}`, `${int(k)} of ${int(all)}`);
  const few = !p.covers ? [] : [["water_lost", T("na água perdida", "for water lost")], ["sewage_treated", T("no esgoto tratado", "for sewage treated")]]
    .filter(([k]) => own[k] != null && p.covers[k][0] < p.covers[k][1]).map(([k, what]) => `${of(p.covers[k])} ${what}`);
  return `${statRow("i-water", "🚰", T("Moradores com rede de água", "People with piped water"), p.water, br.water, usable, true)}${
    statRow("l-water_loss", "💧", T("Água perdida no caminho", "Water lost on the way"), own.water_lost, brOwn.water_lost, usable, false)}${
    own.water_lost == null && sells ? note([T(`${whose} vende ${pct(p.sold / 100, 0)} da água a outros municípios. A perda publicada ficaria perto de zero sem que os canos sejam bons, por isso não é mostrada.`,
      `${whose} sells ${pct(p.sold / 100, 0)} of its water to other municipalities. The published loss would look close to zero without the pipes being good, so it is not shown.`)]) : ""}${
    statRow("l-sewage", "🚿", T("Moradores com rede de esgoto", "People with a sewer"), p.sewer, br.sewer, usable, true)}${
    statRow("l-sewage_treated", "🧪", T("Esgoto tratado", "Sewage treated"), treated, brOwn.sewage_treated, usable, true)}${
    note([!state && p.network === 0 && T(`${core ? `A prefeitura de ${core}` : "A prefeitura"} declarou que não há rede pública de esgoto.`, `The city hall${core ? ` of ${core}` : ""} declared that there is no public sewer network.`),
      own.sewage_treated > 1 && T("Passa de 100% porque a rede também recebe chuva e água de poço.", "It passes 100% because the sewer also takes in rain and well water.")])}${
    statRow("d-utilities", "🗑️", T("Lixo em lixão ou aterro controlado", "Rubbish to dumps or controlled landfills"), p.dumped, br.dumped, usable, false)}${
    foot([T("Ano de 2025, declarado por empresas e prefeituras ao Ministério das Cidades (Sinisa). Sem número utilizável: não responderam, ou o número é impossível. Aterro controlado não tem forro no solo.",
      "Year 2025, declared by companies and city halls to the Ministry of Cities (Sinisa). No usable figure: they did not answer, or the figure is impossible. A controlled landfill has no lining."),
    T("A rede de esgoto do Censo 2022, mais acima, é outra conta: a resposta do morador, que inclui fossa ligada à rede e rede de chuva.",
      "The 2022 census sewer network, further up, is another count: the resident's answer, which includes septic tanks linked to the network and storm drains."),
    few.length > 0 && `${T("Municípios na conta", "Municipalities counted")}: ${few.join(T(" e ", " and "))}.`,
    state && T("Água, perda e esgoto são os totais do ministério; o lixo soma os municípios.", "Water, loss and sewage are the ministry's totals; rubbish adds up the municipalities.")])}`;
}

const LACKS = [["no_water", "Públicas sem água", "Public ones without water"], ["no_power", "Públicas sem energia", "Public ones without power"],
  ["no_sewage", "Públicas sem esgoto", "Public ones without sewage"], ["no_internet", "Públicas sem internet", "Public ones without internet"]];
export function schoolsHtml({ p, br, own, brOwn }) {
  const usable = share(noData);
  if (p.schools == null) return note([noData()]);
  const part = (o, k) => (o.public_schools ? o[k] / o.public_schools : null);
  return `${plain("l-ideb", T("Escolas em atividade", "Active schools"), int(p.schools), T(`${int(p.public_schools)} públicas`, `${int(p.public_schools)} public`))}${
    statRow("l-full_time", "🕓", T("Alunos em tempo integral, públicas", "Full-time pupils, public schools"), own.full_time, brOwn.full_time, usable, true)}${
    LACKS.map(([k, pt, en]) => plain("l-ideb", T(pt, en), p[k] === 0 ? T("nenhuma", "none") : int(p[k]), p[k] === 0 ? "" : `${usable(part(p, k))} · ${T("Brasil", "Brazil")} ${usable(part(br, k))}`)).join("")}${
    statRow("l-age", "🧸", T("Crianças de 0 a 3 na creche (2022)", "Children aged 0 to 3 in nursery (2022)"), p.nursery_home, br.nursery_home, usable, true)}${
    plain("l-ideb", T("Matrículas em creche (2025)", "Nursery enrolments (2025)"), int(p.nursery), p.nursery ? T(`${pct(p.nursery_full_time / p.nursery, 0)} em tempo integral`, `${pct(p.nursery_full_time / p.nursery, 0)} full-time`) : "")}${
    foot([T("Escolas e matrículas: Censo Escolar 2025, contadas onde fica a escola. Tempo integral são 7 horas por dia ou mais. O que falta é o que a escola declarou: poço conta como água e fossa como esgoto.",
      "Schools and enrolments: 2025 School Census, counted where the school is. Full-time is 7 hours a day or more. What is missing is what the school declared: a well counts as water and a septic tank as sewage."),
    T("Crianças na creche: Censo 2022, onde a criança mora, em escola pública ou privada. As duas contas não se dividem.", "Children in nursery: 2022 census, where the child lives, in public or private care. The two counts are not to be divided.")])}`;
}

export function homesHtml({ p, br, own, brOwn, people, brPeople }) {
  const usable = share(noData), part = p.favela == null || !(people > 0) ? null : p.favela / people;
  return `${statRow("d-homes", "🏘️", T("Moradores de favelas (2022)", "People in favelas (2022)"), part, br.favela / brPeople, usable, null)}${
    note([p.favela === 0 ? T("O IBGE não mapeou nenhuma favela aqui.", "IBGE mapped no favela here.") : p.favela > 0 && T(`${int(p.favela)} pessoas em favelas e comunidades urbanas.`, `${int(p.favela)} people in favelas and urban communities.`)])}${
    statRow("l-mobile_5g", "📶", T("Moradores com sinal 4G", "People with a 4G signal"), own.net_4g, brOwn.net_4g, usable, true)}${
    statRow("l-mobile_5g", "📶", T("Moradores com sinal 5G", "People with a 5G signal"), own.net_5g, brOwn.net_5g, usable, true)}${
    foot([T("Favelas: Censo 2022. Sinal: moradores que vivem onde pelo menos uma operadora chega, em setembro de 2026, segundo o modelo da Anatel. Não é medição do sinal nem da velocidade.",
      "Favelas: 2022 census. Signal: residents who live where at least one operator reaches, in September 2026, according to Anatel's model. It is not a measurement of signal or speed.")])}`;
}

const ANSWER = { 1: () => T("Sim", "Yes"), 0: () => T("Não", "No"), "?": () => T("Sem resposta", "No answer") };
/** p.rules: "10?…", one character a rule, or for a state [[yes, answered], …], as Brazil's always is. */
export function rulesHtml({ p, br, core, list }) {
  if (!p.rules) return note([noData()]);
  const state = Array.isArray(p.rules), of = ([yes, all]) => (all ? yes / all : null);
  return `${list.map((r, k) => {
    const nat = `${T("Brasil", "Brazil")} ${pct(of(br.rules[k]), 0)}`, label = esc(tx(r, "label"));
    const value = state ? `<b>${pct(of(p.rules[k]), 0)}</b>` : `<b class="rule rule-${{ 1: "yes", 0: "no", "?": "na" }[p.rules[k]]}">${ANSWER[p.rules[k]]()}</b>`;
    return `<div class="stat-row"><span class="sl">${label}</span><span>${value}<span class="cmp">${nat}</span></span></div>`;
  }).join("")}${foot([core && T(`Respostas de ${core}, o município principal.`, `Answers of ${core}, the main municipality.`),
    state ? T("Parcela das prefeituras que responderam sim, entre as que responderam.", "Share of the city halls that answered yes, among those that answered.")
      : T("Brasil: parcela das prefeituras que responderam sim.", "Brazil: share of the city halls that answered yes."),
    T("Resposta da própria prefeitura à pesquisa Munic 2025, do IBGE. Diz se a regra existe, não se funciona.", "The city hall's own answer to IBGE's Munic 2025 survey. It says whether the rule exists, not whether it works.")])}`;
}

const DRAW = { water: waterHtml, schools: schoolsHtml, homes: homesHtml, rules: rulesHtml };

/** The figures of one municipality (its position in world.counties) as a row of the same shape as `places`. */
export const rowOf = (file, i) => Object.fromEntries(Object.entries(file.munis).map(([k, col]) => [k, col[i]]));

/**
 * Fills the slots of servicesSection(). at: {kind: "muni", i, extra: the code of a municipality of `extra`} or {kind: "city" | "state", key: a key of `places`}, with own (its `services` block),
 * people and, for a city with several municipalities, core (the name of the main one). n: nation.json's nation.
 */
export function mountServices(root, at, n, loadData) {
  const slots = [...(root?.querySelectorAll("[data-services]") || [])];
  if (!slots.length || !loadData) return;
  slots.forEach((s) => (s.innerHTML = note([T("Carregando…", "Loading…")])));
  const failed = () => {
    slots.forEach((s) => (s.innerHTML = `<p class="stat-note" role="alert">${T("Não foi possível carregar.", "Could not load.")} <button type="button" class="yr-more" data-again>${T("Tentar de novo", "Try again")}</button></p>`));
    slots.forEach((s) => (s.querySelector("[data-again]").onclick = () => mountServices(root, at, n, loadData)));
  };
  Promise.resolve(loadData("services")).then((file) => {
    if (!root.isConnected) return;
    const p = file && (at.extra ? file.extra[at.extra] : at.kind === "muni" ? rowOf(file, at.i) : file.places[at.key]);
    if (!p) return slots.forEach((s) => (s.innerHTML = note([noData()])));
    const all = { p, br: file.places["1"], own: at.own || {}, brOwn: n.services || {}, kind: at.kind, core: at.core || "", limit: file.sold_limit, people: at.people, brPeople: n.population, list: file.rules };
    slots.forEach((s) => (s.innerHTML = DRAW[s.dataset.services](all)));
  }, () => root.isConnected && failed());
}
