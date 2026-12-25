// Power cuts, crashes on federal highways, violence against women, dropout, rural credit and foreign residents. For the municipality, city, state and
// country panels and the City View. Shapes: `outages`, `crashes`, `women`, `dropout`, `rural_credit` and `foreigners` of docs/DATA_CONTRACTS.md; a
// municipality passes blocks of the same shape (muniBlocks). Each function gives {title, html}, or null when the place has no figure.
import { compact, dollars, esc, fixed, int, money, pct } from "../format.js";
import { T } from "../i18n.js";
import { statRow } from "./infoPanel.js";
import { fewCases, fewNote } from "./safety.js";

const noData = () => T("sem dados", "no data");
const per = (a, b, k = 1) => (a == null || !(b > 0) ? null : (a / b) * k);
const one = (x) => (x == null ? noData() : x > 0 && x < 0.1 ? `<${fixed(0.1, 1)}` : fixed(x, 1));
const percent = (x) => (x == null ? noData() : pct(x / 100));
const hours = (x) => (x == null ? noData() : `${fixed(x, 1)}\u00a0h`);
const note = (html) => (html ? `<p class="stat-note">${html}</p>` : "");
const foot = (text) => `<p class="stat-note" style="margin:6px 0 0">${esc(text)}</p>`;
/** Brazil's figure, or none when the place is Brazil itself. */
const against = (o, n) => (x) => (o.population === n.population ? null : x);

/** The blocks of a municipality. v: key -> its value in munis.json. */
export const muniBlocks = (v) => ({
  population: v("population"), area_km2: v("area_km2"), foreigners: v("foreigners"),
  rural_credit: { total: v("rural_credit"), pronaf: v("pronaf") }, dropout: { secondary: v("dropout"), primary: v("dropout_primary") },
  outages: { hours: v("outage_hours"), times: v("outage_times"), hours_all: v("outage_hours_all") },
  crashes: { crashes: v("crashes"), deaths: v("crash_deaths"), serious: v("crash_serious") },
  women: { women: v("women"), notified: v("women_violence"), femicides: v("femicides") },
});

export function outageSection(o, n) {
  const p = o.outages, br = against(o, n);
  if (p?.hours == null) return null;
  return {
    title: T("Quedas de energia", "Power cuts"),
    html: `${statRow("l-outages", "🔌", T("Horas sem energia por cliente em 2025", "Hours without power per customer in 2025"), p.hours, br(n.outages?.hours), hours, false)}
      ${statRow(null, "◆", T("Vezes sem energia no ano", "Power cuts in the year"), p.times, br(n.outages?.times), one, false)}
      ${statRow(null, "◆", T("Horas, com temporais e emergências", "Hours, storms and emergencies included"), p.hours_all, br(n.outages?.hours_all), hours, false)}
      ${foot(T("Média por cliente (ANEEL). A medição é por rede de distribuição: municípios vizinhos podem ter o mesmo número. O indicador oficial deixa de fora temporais, dias críticos e racionamento.",
        "Average per customer (ANEEL). It is measured by distribution network: neighbouring municipalities can have the same figure. The official indicator leaves out storms, critical days and rationing."))}`,
  };
}

export function crashSection(o, n) {
  const c = o.crashes, br = against(o, n);
  if (c?.crashes == null) return null;
  const text = c.crashes === 0 ? T("Nenhum acidente registrado em 2025. Pode não haver rodovia federal aqui.", "No crash recorded in 2025. There may be no federal highway here.")
    : T(`${int(c.crashes)} acidentes, ${int(c.deaths)} mortos e ${int(c.serious)} feridos graves em 2025`, `${int(c.crashes)} crashes, ${int(c.deaths)} deaths and ${int(c.serious)} serious injuries in 2025`);
  return {
    title: T("Rodovias federais", "Federal highways"),
    html: `${statRow("l-crashes", "🛣️", T("Acidentes por 100 km²", "Crashes per 100 km²"), per(c.crashes, o.area_km2, 100), br(per(n.crashes?.crashes, n.area_km2, 100)), one, fewCases(c.crashes) ? null : false)}
      ${note(text)}
      ${foot(T("Conta onde foi o acidente (PRF). Ruas e rodovias estaduais ficam fora. O número também reflete quanta gente passa pela estrada.", "Counted where the crash was (PRF). Streets and state roads are left out. The figure also reflects how many people drive through."))}`,
  };
}

export function womenSection(o, n) {
  const w = o.women, br = against(o, n);
  if (!w || (w.notified == null && w.femicides == null)) return null;
  const few = fewCases(w.femicides);
  return {
    title: T("Violência contra a mulher", "Violence against women"),
    html: `${statRow("l-women_violence", "🟣", T("Notificações por 10 mil mulheres em 2025", "Notifications per 10,000 women in 2025"), per(w.notified, w.women, 1e4), br(per(n.women?.notified, n.women?.women, 1e4)), one, null)}
      ${note(w.notified == null ? "" : w.notified === 0 ? T("Nenhum caso notificado por serviços de saúde, o que não quer dizer que não houve violência", "No case notified by health services, which does not mean there was no violence") : T(`${int(w.notified)} casos notificados por serviços de saúde`, `${int(w.notified)} cases notified by health services`))}
      ${statRow(null, "◆", T("Feminicídios por 100 mil mulheres por ano", "Femicides per 100,000 women a year"), per(w.femicides, w.women, 1e5 / 3), few ? null : br(per(n.women?.femicides, n.women?.women, 1e5 / 3)), one, few ? null : false)}
      ${note(w.femicides == null ? "" : `${T(`${int(w.femicides)} vítimas de 2023 a 2025`, `${int(w.femicides)} victims from 2023 to 2025`)}${few ? fewNote() : ""}`)}
      ${foot(T("Mais notificações podem querer dizer mais violência ou uma rede de saúde que registra melhor: valor baixo não quer dizer lugar seguro. Dado de 2025 sujeito a revisão. Os feminicídios já fazem parte das mortes violentas. O Ligue 180 recebe denúncias.",
        "More notifications can mean more violence or a health service that records better: a low value does not mean a safe place. The 2025 figures are subject to revision. Femicides are already part of violent deaths. In Brazil, the 180 helpline takes reports."))}`,
  };
}

/** kind: "city" when the figure is a mean of several municipalities. */
export function dropoutSection(o, n, kind = "") {
  const d = o.dropout, br = against(o, n);
  if (!d || (d.secondary == null && d.primary == null)) return null;
  return {
    title: T("Abandono escolar", "School dropout"),
    html: `${statRow("l-dropout", "🎒", T("Ensino médio", "Secondary school"), d.secondary, br(n.dropout?.secondary), percent, false)}
      ${statRow("l-dropout", "🎒", T("Ensino fundamental", "Primary school"), d.primary, br(n.dropout?.primary), percent, false)}
      ${foot(`${T("Alunos que deixaram a escola antes do fim de 2025, em escolas públicas e particulares (INEP). Não conta quem terminou o ano e não voltou no seguinte.", "Pupils who left school before the end of 2025, in public and private schools (INEP). It leaves out those who finished the year and did not come back for the next.")}${
        kind === "city" ? ` ${T("Média dos municípios da cidade, uma aproximação.", "Mean of the city's municipalities, an approximation.")}` : ""}`)}`,
  };
}

export function creditSection(o, n) {
  const c = o.rural_credit, br = against(o, n);
  if (c?.total == null) return null;
  return {
    title: T("Crédito rural", "Rural credit"),
    html: c.total === 0 ? note(T("Nenhum contrato assinado em 2025.", "No contract signed in 2025."))
      : `${statRow("l-rural_credit", "🚜", T("Contratado por habitante em 2025", "Contracted per resident in 2025"), per(c.total, o.population), br(per(n.rural_credit?.total, n.population)), dollars, null)}
      ${note(T(`${money(c.total)} no total, ${money(c.pronaf)} pelo Pronaf, da agricultura familiar`, `${money(c.total)} in all, ${money(c.pronaf)} under Pronaf, for family farming`))}
      ${foot(T("Conta onde fica o empreendimento (Banco Central). Contratos grandes de cooperativas e indústrias aparecem na cidade delas. É o valor contratado, e não o que já foi liberado.",
        "Counted where the project is (Central Bank). Large contracts of cooperatives and factories show in their town. It is the value contracted, not what was already released."))}`,
  };
}

export function foreignSection(o, n) {
  if (o.foreigners == null) return null;
  const br = against(o, n);
  return {
    title: T("Imigrantes", "Immigrants"),
    html: `${statRow("l-foreigners", "🧳", T("Estrangeiros e naturalizados por mil habitantes", "Foreigners and naturalised Brazilians per 1,000 residents"), per(o.foreigners, o.population, 1000), br(per(n.foreigners, n.population, 1000)), one, null)}
      ${note(T(`${o.foreigners < 1e5 ? int(o.foreigners) : compact(o.foreigners)} pessoas no Censo 2022`, `${o.foreigners < 1e5 ? int(o.foreigners) : compact(o.foreigners)} people in the 2022 census`))}
      ${foot(T("Estimativa por amostra: em cidades pequenas é aproximada. Quem chegou depois de 2022 não aparece.", "Estimated from a sample: rough in small towns. Whoever arrived after 2022 is not in it."))}`,
  };
}
