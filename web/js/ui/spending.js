// What governments spend by area: town halls and state governments, for the panels, the City View and the Almanac. Each section is a slot that mountSpending()
// fills once spending.json has arrived. Shape: spending.json in docs/DATA_CONTRACTS.md. Amounts are per resident, so that places compare.
import { dollars, int, money } from "../format.js";
import { T } from "../i18n.js";
import { statRow } from "./infoPanel.js";
import { NO_TOWN_HALL, brazil, div, fold, foot, line, noData, plain, share } from "./payroll.js";

const COUNCIL = "01", DF = "DF", SHOWN = 8;
const AREAS = {
  "01": ["Câmara Municipal", "Municipal council"], "02": ["Justiça", "Courts"], "03": ["Procuradorias e defensoria", "Public attorneys and defenders"], "04": ["Administração", "Administration"],
  "05": ["Defesa nacional", "National defence"], "06": ["Segurança pública", "Public safety"], "07": ["Relações exteriores", "Foreign affairs"], "08": ["Assistência social", "Social assistance"],
  "09": ["Aposentadorias e pensões", "Pensions"], 10: ["Saúde", "Health"], 11: ["Trabalho", "Labour"], 12: ["Educação", "Education"], 13: ["Cultura", "Culture"], 14: ["Direitos da cidadania", "Citizens' rights"],
  15: ["Urbanismo: ruas, limpeza e iluminação", "Streets, cleaning and lighting"], 16: ["Habitação", "Housing"], 17: ["Saneamento", "Water and sewage"], 18: ["Meio ambiente", "Environment"],
  19: ["Ciência e tecnologia", "Science and technology"], 20: ["Agricultura", "Agriculture"], 21: ["Organização agrária", "Land reform"], 22: ["Indústria", "Industry"], 23: ["Comércio e turismo", "Trade and tourism"],
  24: ["Comunicações", "Communications"], 25: ["Energia", "Energy"], 26: ["Transporte e estradas", "Transport and roads"], 27: ["Esporte e lazer", "Sport and leisure"],
  28: ["Dívida, precatórios e outros encargos", "Debt, court orders and other charges"],
};
const STATE = { "01": ["Assembleia e tribunais de contas", "Legislature and audit courts"], "03": ["Ministério Público e defensoria", "Prosecutors and public defenders"], 14: ["Direitos da cidadania e presídios", "Citizens' rights and prisons"],
  28: ["Dívida, repasses e outros encargos", "Debt, transfers and other charges"] };
const nameOf = (k, state) => T(...((state && STATE[k]) || AREAS[k]));
const TITLES = {
  town: () => T("Gasto da prefeitura por área", "Town hall spending by area"),
  towns: () => T("Gasto das prefeituras por área", "Town halls' spending by area"),
  government: () => T("Gasto do governo do estado por área", "State government spending by area"),
};
export const spendingSection = (id) => ({ title: TITLES[id](), html: `<div data-spending="${id}"></div>` });

const reais = (x) => (x > 0 && x < 0.5 ? T("menos de R$ 1", "under R$ 1") : dollars(x));
const KEYS = Object.keys(AREAS).sort();
/** Reais per resident. The municipality without census population stays out; councils that the accounts left out do too. */
const perHead = (p, k, people) => (p[k] == null || (k === COUNCIL && p.council && !p.council.covers) ? null
  : div(p[k] - (p.new?.[k] || 0), k === COUNCIL && p.council ? p.council.population : p.population ?? people));
const part = (p, k) => (k === COUNCIL && p.council ? (p.council.covers ? div(p[k], p.council.all) : null) : p[k] == null ? null : div(p[k], p.all));

function rowsHtml(p, br, people, brPeople, state) {
  const row = (k) => { const x = perHead(p, k, people), s = part(p, k);
    return plain(nameOf(k, state), s == null ? noData() : x == null ? money(p[k]) : reais(x), [s != null && share(s), brazil(reais(perHead(br, k, brPeople)))].filter(Boolean).join(" · ")); };
  const spent = KEYS.filter((k) => p[k] !== 0).sort((a, b) => (p[b] ?? 0) - (p[a] ?? 0)), top = spent.slice(0, SHOWN);
  if (!state && !top.includes(COUNCIL)) top.push(COUNCIL);
  const rest = spent.filter((k) => !top.includes(k)), none = KEYS.filter((k) => p[k] === 0 && perHead(br, k, brPeople) >= 1);
  return `${top.map(row).join("")}${rest.length || none.length ? fold(T("Outras áreas", "Other areas"), `${rest.map(row).join("")}${
    none.length ? line(T(`Sem gasto registrado: ${none.map((k) => nameOf(k, state)).join("; ")}. O gasto pode estar em outra área: cada governo classifica o seu.`,
      `No spending recorded: ${none.map((k) => nameOf(k, state)).join("; ")}. It may be under another area: each government files its own.`)) : ""}`) : ""}`;
}
const total = (p, br, people, brPeople) => statRow("l-credit", "🏦", T("Gasto por habitante no ano", "Spending per resident in the year"), perHead(p, "all", people), perHead(br, "all", brPeople), (x) => (x == null ? noData() : dollars(x)), null);
const percent = () => T("Valores por habitante. A porcentagem é a parte no gasto total.", "Amounts per resident. The percentage is the share of all spending.");

/** p: the town's row or a sum of `places`; br: Brazil's; core: a city's main municipality, when it has others; court: what the municipal audit court cost. */
export function townSpendingHtml({ p, br, people, core, group, year, none, court }) {
  if (none) return line(none === "df" ? T("Brasília não tem prefeitura. O gasto do governo local está no painel do Distrito Federal.", "Brasília has no town hall. The local government's spending is in the panel of the Federal District.")
    : T("Fernando de Noronha é um distrito do estado de Pernambuco e não tem prefeitura.", "Fernando de Noronha is a district of the state of Pernambuco and has no town hall."));
  if (!p) return `${plain(T("Gasto por habitante no ano", "Spending per resident in the year"), noData())}${line(core ? T(`O Tesouro não tem contas utilizáveis de ${core}, o município principal.`, `The Treasury has no usable accounts for ${core}, the main municipality.`)
    : T(`O Tesouro não tem contas utilizáveis por área de ${year}.`, `The Treasury has no usable accounts by area for ${year}.`))}`;
  const missing = p.council ? p.covers[0] - p.council.covers : p[COUNCIL] == null ? 1 : 0, known = p.council ? p.council.covers : 1 - missing;
  const council = [known > 0 && T(`${p.council?.covers > 1 ? "Câmaras" : "Câmara"}: ${money(p[COUNCIL])} no ano.`, `${p.council?.covers > 1 ? "Councils" : "Council"}: ${money(p[COUNCIL])} in the year.`),
    court && T(`Inclui ${money(court)} do tribunal de contas do município.`, `Includes ${money(court)} for the municipality's own audit court.`),
    missing > 0 && (p.council && (group || p.covers[1] > 1) ? T(`${missing === 1 ? "Uma prefeitura entregou" : `${int(missing)} prefeituras entregaram`} as contas sem o gasto completo da câmara e ${missing === 1 ? "fica" : "ficam"} fora dessa linha.`,
      `${missing === 1 ? "One town hall" : `${int(missing)} town halls`} sent accounts without all of the council's spending and ${missing === 1 ? "is" : "are"} left out of that line.`)
      : T("As contas entregues ao Tesouro não trazem o gasto completo da câmara.", "The accounts sent to the Treasury leave out some or all of the council's spending."))].filter(Boolean).join(" ");
  return `${total(p, br, people)}${line(`${money(p.all)} ${T("em", "in")} ${year}.`)}${rowsHtml(p, br, people)}${line(council)}${foot([percent(),
    core && T("Soma dos municípios da cidade.", "Sum of the city's municipalities."),
    p.covers && p.covers[0] < p.covers[1] && T(`${int(p.covers[0])} de ${int(p.covers[1])} municípios na conta; os outros não têm dado utilizável.`, `${int(p.covers[0])} of ${int(p.covers[1])} municipalities counted; the others have no usable figure.`),
    T(`Contas que a prefeitura entregou ao Tesouro (${year}), com a Câmara e os demais órgãos. Inclui o dinheiro do SUS e do Fundeb que passa por ela. O que o estado e a União gastam direto na cidade fica fora.`,
      `Accounts the town hall sent to the Treasury (${year}), council and other bodies included. Money from the health system (SUS) and Fundeb that goes through it is included. What the state and the Union spend directly in the city is not.`)])}`;
}

export function governmentSpendingHtml({ s, states, key, people, brPeople, year }) {
  return `${total(s, states, people, brPeople)}${line(`${money(s.all)} ${T("em", "in")} ${year}.`)}${rowsHtml(s, states, people, brPeople, true)}${foot([percent(),
    T("Brasil é a soma dos 26 estados e do Distrito Federal.", "Brazil is the sum of the 26 states and the Federal District."),
    key === DF && T("O Distrito Federal faz também o trabalho de uma prefeitura, e parte da polícia, da saúde e da educação é paga por um fundo da União: não compare direto com os estados.",
      "The Federal District also does the work of a town hall, and a fund of the Union pays for part of its police, health and schools: do not compare it directly with the states."),
    T(`Contas que o governo entregou ao Tesouro (${year}), com todos os Poderes. O repasse de impostos às prefeituras entra em alguns estados e em outros não.`,
      `Accounts the government sent to the Treasury (${year}), every branch included. Some states count the taxes they pass on to town halls, others do not.`)])}`;
}

/** The areas of one municipality (its position in world.counties), or null without usable accounts. */
export const spendingRow = (file, i) => (file.munis.all[i] == null ? null : Object.fromEntries(Object.entries(file.munis).map(([k, col]) => [k, col[i]])));
/** The 27 governments of states and the Federal District together. */
export const allStates = (file) => Object.fromEntries(["all", ...KEYS].map((k) => [k, Object.values(file.states).reduce((a, s) => a + (s[k] || 0), 0)]));

/** Fills the slots. The same `at` as mountPayroll() in payroll.js. */
export function mountSpending(root, at, n, loadData) {
  const slots = [...(root?.querySelectorAll("[data-spending]") || [])];
  if (!slots.length || !loadData) return;
  slots.forEach((s) => (s.innerHTML = line(T("Carregando…", "Loading…"))));
  const failed = () => slots.forEach((s) => {
    s.innerHTML = `<p class="stat-note" role="alert">${T("Não foi possível carregar.", "Could not load.")} <button type="button" class="yr-more" data-again>${T("Tentar de novo", "Try again")}</button></p>`;
    s.querySelector("[data-again]").onclick = () => mountSpending(root, at, n, loadData);
  });
  Promise.resolve(loadData("spending")).then((file) => {
    if (!root.isConnected) return;
    if (!file) return failed();
    const code = at.geoid || at.key, own = file.munis.all;
    const all = { p: at.extra ? file.extra[at.extra] : at.kind === "muni" ? own && spendingRow(file, at.i) : file.places[at.key], br: file.places["1"], s: file.states[at.key], states: allStates(file), key: at.key, people: at.people,
      brPeople: n.population, core: at.core || "", year: file.year, group: at.kind === "state", none: NO_TOWN_HALL[code], court: at.kind === "state" ? 0 : file.audit_court[code] };
    slots.forEach((s) => (s.innerHTML = (s.dataset.spending === "government" ? governmentSpendingHtml : townSpendingHtml)(all)));
  }, () => root.isConnected && failed());
}

/** The Almanac's page: what each level of government spends on. */
export function spendingPage(file) {
  const u = file.union, s = allStates(file), t = file.places["1"], p = (pt, en) => `<p>${T(pt, en)}</p>`;
  const cell = (x, k) => `<td class="num">${x[k] ? `${money(x[k])}<br><span class="muted">${share(part(x, k))}</span>` : T("nada", "none")}</td>`;
  const order = [...KEYS].sort((a, b) => u[b] + s[b] + t[b] - u[a] - s[a] - t[a]);
  return `${p(`Quanto cada nível de governo gastou por área em ${file.year}. Os três não se somam: parte do dinheiro da União e dos estados é repassada às prefeituras e aparece de novo nas contas delas.`,
    `How much each level of government spent by area in ${file.year}. The three do not add up: part of the Union's and the states' money is passed on to town halls and appears again in their accounts.`)}
    <table><tr><th></th><th class="num">${T("União", "Union")}</th><th class="num">${T("Estados e DF", "States and FD")}</th><th class="num">${T("Municípios", "Municipalities")}</th></tr>
    <tr><td><b>${T("Total", "Total")}</b></td>${[u, s, t].map((x) => `<td class="num"><b>${money(x.all)}</b></td>`).join("")}</tr>
    ${order.map((k) => `<tr><td>${k === COUNCIL ? T("Legislativo e tribunais de contas", "Legislatures and audit courts") : k === "28" ? nameOf(k, true) : nameOf(k)}</td>${[u, s, t].map((x) => cell(x, k)).join("")}</tr>`).join("")}</table>
    ${p(`<b>Municípios:</b> ${int(t.covers[0])} de ${int(t.covers[1])} com contas utilizáveis. ${int(t.covers[0] - t.council.covers)} delas vieram sem o gasto completo da câmara e ficam fora dessa linha.`,
      `<b>Municipalities:</b> ${int(t.covers[0])} of ${int(t.covers[1])} with usable accounts. ${int(t.covers[0] - t.council.covers)} of them came without all of the council's spending and are left out of that line.`)}
    ${p("<b>Na União, dívida e encargos</b> incluem a troca de dívida antiga por nova, que não é gasto com serviço nenhum.", "<b>For the Union, debt and charges</b> include old debt replaced by new, which pays for no service.")}
    ${p("<b>Cada governo classifica o próprio gasto.</b> Um hospital de servidores pode estar em saúde ou em previdência, e a coleta de lixo em urbanismo ou em saneamento. Gasto maior não é serviço melhor.",
      "<b>Each government files its own spending.</b> A hospital for staff may be under health or pensions, and rubbish collection under streets or sanitation. More spending is not a better service.")}
    ${p("Fonte: Tesouro Nacional (Siconfi), contas anuais, despesas liquidadas: o que foi entregue e é devido, pago ou não. O dinheiro que circula dentro do mesmo governo fica fora.",
      "Source: National Treasury (Siconfi), annual accounts, spending at the stage when the good or service was delivered and is owed, paid or not. Money that moves inside the same government is left out.")}`;
}
