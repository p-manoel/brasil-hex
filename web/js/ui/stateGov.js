// What the state government runs: staff, rules and services, police, prisons and the state court. For the state panel. Each section is
// a slot that mountStateGov() fills once state_gov.json has arrived: it loads with the first state panel, not with the map.
// These figures belong to the state and exist for no municipality. Shape: state_gov.json in docs/DATA_CONTRACTS.md.
import { dollars, esc, fixed, int, pct } from "../format.js";
import { T, tx } from "../i18n.js";
import { statRow } from "./infoPanel.js";
import { day } from "../ext/events/lib.js";

const DF = "DF";
const TITLES = {
  staff: (uf) => (uf === DF ? T("Governo do Distrito Federal", "Government of the Federal District") : T("Governo do estado", "State government")),
  tools: () => T("Regras e serviços do governo", "Rules and services of the government"),
  police: () => T("Polícia e bombeiros", "Police and firefighters"),
  prisons: () => T("Presídios", "Prisons"),
  court: () => T("Justiça estadual", "State courts"),
};
export const stateGovSection = (id, abbr) => ({ title: TITLES[id](abbr), html: `<div data-state-gov="${id}"></div>` });

const line = (text) => (text ? `<p class="stat-note">${esc(text)}</p>` : "");
const foot = (parts) => `<p class="stat-note" style="margin:6px 0 0">${esc(parts.filter(Boolean).join(" "))}</p>`;
const plain = (label, value, aside = "", cls = "") => `<div class="stat-row"><span class="sl">${esc(label)}</span><span><b${cls ? ` class="${cls}"` : ""}>${esc(value)}</b>${aside ? `<span class="cmp">${esc(aside)}</span>` : ""}</span></div>`;
const one = (x) => (x == null ? T("sem dados", "no data") : fixed(x, 1)), whole = (x) => (x == null ? T("sem dados", "no data") : int(x)), share = (x) => (x == null ? T("sem dados", "no data") : pct(x, 0));
const brazil = (text) => `${T("Brasil", "Brazil")} ${text}`;
const union = () => T("No Distrito Federal, quem mantém e paga é a União.", "In the Federal District, the federal government keeps and pays it.");

const TIES = [["statutory", "Estatutários (concursados)", "Tenured (hired by public exam)"], ["temporary", "Temporários e outros sem vínculo permanente", "Temporary and others without a permanent post"],
  ["appointed", "Só em cargo de confiança", "Political appointees only"], ["clt", "Com carteira assinada (CLT)", "Under private-sector contracts (CLT)"]];
/** p: the state's row; br: Brazil's; people, brPeople: residents. The same for the functions below. */
export function staffHtml({ p, br, people, brPeople, years }) {
  const s = p.staff, b = br.staff, all = b.direct[0];
  return `${statRow("i-public_admin", "🏛️", T("Servidores por mil habitantes", "Staff per 1,000 people"), (s.direct / people) * 1000, (all / brPeople) * 1000, one, null)}${
    line(T(`${int(s.direct)} pessoas nas secretarias e órgãos ligados ao governador.`, `${int(s.direct)} people in the departments and bodies under the governor.`))}${
    TIES.map(([k, pt, en]) => plain(T(pt, en), share(s[k] / s.direct), brazil(share(b[k][0] / all)))).join("")}${
    plain(T("Em autarquias, fundações e empresas do estado", "In state agencies, foundations and companies"), s.indirect == null ? T("não respondeu", "did not answer") : int(s.indirect))}${
    foot([T(`Resposta do governo à pesquisa Estadic ${years.staff}, do IBGE. Conta só o Poder Executivo: Assembleia Legislativa e tribunais ficam fora. Estagiários também.`,
      `The government's answer to IBGE's Estadic ${years.staff} survey. Executive branch only: the legislature and the courts are left out. So are interns.`)])}`;
}
// The payroll of the state government follows in the same section: governmentHtml in payroll.js.

const ANSWER = { 1: ["Sim", "Yes", "rule-yes"], 0: ["Não", "No", "rule-no"], p: ["Em elaboração", "Being written", "rule-na"], "?": ["Não respondeu", "Did not answer", "rule-na"] };
export function toolsHtml({ p, br, list }) {
  return `${list.map((t, k) => {
    const [pt, en, cls] = ANSWER[p.tools[k]], [yes, all] = br.tools[k];
    return plain(`${tx(t, "label")} · ${t.year}`, T(pt, en), T(`${int(yes)} de ${int(all)}`, `${int(yes)} of ${int(all)}`), cls);
  }).join("")}${foot([T("À direita, quantos estados disseram sim, entre os que responderam. O ano é o da pesquisa.", "On the right, how many states said yes, among those that answered. The year is the survey's."),
    T("Resposta do próprio governo à pesquisa Estadic, do IBGE. Diz se existe, não se funciona.", "The government's own answer to IBGE's Estadic survey. It says whether the thing exists, not whether it works.")])}`;
}

const FORCES = [["military", "Policiais militares por 100 mil habitantes", "Military police per 100,000 people"], ["civil", "Policiais civis por 100 mil habitantes", "Civil police per 100,000 people"],
  ["fire", "Bombeiros por 100 mil habitantes", "Firefighters per 100,000 people"]];
export function policeHtml({ p, br, people, brPeople, years, abbr }) {
  const s = p.police, b = br.police;
  return `${FORCES.map(([k, pt, en]) => statRow(k === "fire" ? "t-disaster" : "d-civic", "•", T(pt, en), (s[k] / people) * 1e5, (b[k] / brPeople) * 1e5, whole, null) + line(T(`${int(s[k])} na ativa`, `${int(s[k])} on active duty`))).join("")}${
    plain(T("Câmeras corporais da Polícia Militar", "Body cameras of the military police"), int(s.cameras), brazil(int(b.cameras)))}${
    line(s.cameras ? T(`Uma para cada ${fixed(s.military / s.cameras, 1)} policiais militares.`, `One for every ${fixed(s.military / s.cameras, 1)} military police officers.`)
      : T("Zero é o número que o estado informou ao ministério.", "Zero is the figure the state reported to the ministry."))}${
    foot([T(`Informado pelos estados ao Ministério da Justiça, ano de ${years.police}, dividido pelos moradores do Censo 2022. A perícia não entra.`,
      `Reported by the states to the Ministry of Justice for ${years.police}, divided by the residents of the 2022 census. Forensic staff are left out.`), abbr === DF && union()])}`;
}

export function prisonsHtml({ p, br, people, brPeople, years }) {
  const s = p.prisons, b = br.prisons, per = (x) => (x.held / x.places) * 100, rate = (x, n) => (x.held / n) * 1e5, part = ([k, held]) => (held ? k / held : null);
  const blank = (k) => s.held - s[k][1];
  return `${statRow("l-prison_crowding", "🔒", T("Presos para cada 100 vagas", "Prisoners per 100 places"), per(s), per(b), whole, false)}${
    line(T(`${int(s.held)} presos e ${int(s.places)} vagas em ${int(s.units)} unidades.`, `${int(s.held)} prisoners and ${int(s.places)} places in ${int(s.units)} prisons.`))}${
    statRow("l-prison_crowding", "🔒", T("Presos por 100 mil habitantes", "Prisoners per 100,000 people"), rate(s, people), rate(b, brPeople), whole, null)}${
    statRow("l-undetermined_deaths", "•", T("Presos ainda sem condenação", "Prisoners not yet convicted"), part(s.pretrial), part(b.pretrial), share, null)}${
    line(blank("pretrial") > 0 && T(`Sem contar unidades com ${int(blank("pretrial"))} presos que não informaram este número.`, `Leaves out prisons with ${int(blank("pretrial"))} prisoners that did not give this figure.`))}${
    statRow("l-jobs_balance", "•", T("Presos que trabalham", "Prisoners who work"), part(s.working), part(b.working), share, true)}${
    line(blank("working") > 0 && T(`Sem contar unidades com ${int(blank("working"))} presos que não informaram quantos trabalham.`, `Leaves out prisons with ${int(blank("working"))} prisoners that did not say how many work.`))}${
    foot([T(`Declarado por cada unidade ao SISDEPEN em ${day(years.prisons)}. Prisão domiciliar não entra.`, `Declared by each prison to SISDEPEN on ${day(years.prisons)}. House arrest is left out.`),
      s.federal > 0 && T("Inclui uma penitenciária federal, que não é do governo do estado.", "Includes one federal prison, which the state government does not run."),
      s.unplaced > 0 && T(`${int(s.unplaced)} unidades vêm sem município: contam aqui e não aparecem no mapa.`, `${int(s.unplaced)} prisons come without a municipality: they count here and are not on the map.`),
      T("Para ver onde ficam, ligue a camada Presídios no botão Mapa.", "To see where they are, turn on the Prisons layer in the Map button.")])}`;
}

const duration = (m) => {
  const y = Math.floor(m / 12), r = m % 12;
  return [y && T(`${y} ${y === 1 ? "ano" : "anos"}`, `${y} ${y === 1 ? "year" : "years"}`), r && T(`${r} ${r === 1 ? "mês" : "meses"}`, `${r} ${r === 1 ? "month" : "months"}`)].filter(Boolean).join(T(" e ", " and "));
};
export function courtHtml({ p, br, people, brPeople, years, abbr }) {
  const s = p.court, b = br.court;
  return `${statRow("d-civic", "⚖️", T("Tempo médio até a sentença", "Average time to a judgment"), s.ruling_months, b.ruling_months, duration, false)}${
    statRow("d-civic", "⚖️", T("Anos para esvaziar a fila", "Years to clear the queue"), s.pending / s.closed, b.pending / b.closed, one, false)}${
    line(T(`${int(s.pending)} processos à espera; ${int(s.closed)} encerrados no ano. A conta supõe o ritmo de ${years.court} e nenhum processo novo.`,
      `${int(s.pending)} cases waiting; ${int(s.closed)} closed in the year. The sum assumes the pace of ${years.court} and no new cases.`))}${
    statRow("l-icms", "•", T("Custo da Justiça por habitante", "Cost of the courts per person"), s.cost / people, b.cost / brPeople, dollars, null)}${
    statRow("i-public_admin", "•", T("Juízes por 100 mil habitantes", "Judges per 100,000 people"), (s.judges / people) * 1e5, (b.judges / brPeople) * 1e5, one, null)}${
    foot([T(`Tribunal de Justiça, ano de ${years.court} (CNJ), dividido pelos moradores do Censo 2022. O tempo vai da entrada do processo até a sentença, na primeira instância; cobrar o que foi decidido leva mais tempo.`,
      `State court, ${years.court} (CNJ), divided by the residents of the 2022 census. The time runs from the start of a case to the judgment, in the first instance; enforcing it takes longer.`),
    T("A Justiça é um poder separado: o governador não manda nela.", "The courts are a separate branch: the governor does not run them."),
    abbr === DF ? union() : T("O dinheiro sai do orçamento do estado.", "The money comes out of the state budget.")])}`;
}
// The pay of judges and prosecutors follows in the same section: judgesHtml in payroll.js.

const DRAW = { staff: staffHtml, tools: toolsHtml, police: policeHtml, prisons: prisonsHtml, court: courtHtml };

/** Fills the slots of stateGovSection(). at: {abbr, people} of the state; n: nation.json's nation. */
export function mountStateGov(root, at, n, loadData) {
  const slots = [...(root?.querySelectorAll("[data-state-gov]") || [])];
  if (!slots.length || !loadData) return;
  slots.forEach((s) => (s.innerHTML = line(T("Carregando…", "Loading…"))));
  const failed = () => slots.forEach((s) => {
    s.innerHTML = `<p class="stat-note" role="alert">${T("Não foi possível carregar.", "Could not load.")} <button type="button" class="yr-more" data-again>${T("Tentar de novo", "Try again")}</button></p>`;
    s.querySelector("[data-again]").onclick = () => mountStateGov(root, at, n, loadData);
  });
  Promise.resolve(loadData("state_gov")).then((file) => {
    if (!root.isConnected) return;
    const p = file?.places[at.abbr];
    if (!p) return failed();
    const all = { p, br: file.places["1"], people: at.people, brPeople: n.population, years: file.years, list: file.tools, abbr: at.abbr };
    slots.forEach((s) => (s.innerHTML = DRAW[s.dataset.stateGov](all)));
  }, () => root.isConnected && failed());
}
