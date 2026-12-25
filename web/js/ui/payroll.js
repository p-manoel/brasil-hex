// What governments spend on their own people: town halls, elected offices, the state government, judges and prosecutors, deputies and senators, federal
// civil servants. For the panels and the City View. Each section is a slot that mountPayroll() fills once payroll.json has arrived: it loads with the first
// panel, not with the map. Shape: payroll.json in docs/DATA_CONTRACTS.md. Base pay and what is paid on top of it are always shown apart.
import { dollars, esc, fixed, int, money, pct } from "../format.js";
import { T } from "../i18n.js";
import { statRow } from "./infoPanel.js";

const FULL = "2025", NOW = "2026";
const DF = "DF";
export const NO_TOWN_HALL = { 5300108: "df", 2605459: "noronha" };
const TITLES = {
  town: () => T("Folha e servidores da prefeitura", "Town hall payroll and staff"),
  towns: () => T("Folha e servidores das prefeituras", "Town halls' payroll and staff"),
  mandates: () => T("Quanto custam os deputados federais e senadores", "What the federal deputies and senators cost"),
  federal: () => T("Servidores federais no estado", "Federal civil servants in the state"),
};
/** A slot to put inside another section: "councillor" (council), "government" (state government), "judges" (courts). */
export const payrollSlot = (id) => `<div data-payroll="${id}"></div>`;
export const payrollSection = (id) => ({ title: TITLES[id](), html: payrollSlot(id) });

export const noData = () => T("sem dados", "no data");
export const line = (text) => (text ? `<p class="stat-note">${esc(text)}</p>` : "");
export const foot = (parts) => `<p class="stat-note" style="margin:6px 0 0">${esc(parts.filter(Boolean).join(" "))}</p>`;
export const plain = (label, value, aside = "") => `<div class="stat-row"><span class="sl">${esc(label)}</span><span><b>${esc(value)}</b>${aside ? `<span class="cmp">${esc(aside)}</span>` : ""}</span></div>`;
const head = (text) => `<h4 class="pay-h">${esc(text)}</h4>`;
export const fold = (title, html, open = false) => `<details class="pr-list"${open ? " open" : ""}><summary>${esc(title)}</summary>${html}</details>`;
export const share = (x) => (x == null ? noData() : x > 0 && x < 0.0005 ? `<${pct(0.001)}` : pct(x, x < 0.1 && x > 0 ? 1 : 0)), cash = (x) => (x == null ? noData() : dollars(x)), one = (x) => (x == null ? noData() : fixed(x, 1));
const reais = (x) => (x > 0 && x < 0.5 ? T("menos de R$ 1", "under R$ 1") : cash(x));
export const brazil = (text) => `${T("Brasil", "Brazil")} ${text}`;
export const div = (a, b) => (a == null || !(b > 0) ? null : a / b);
const MONTHS = [["janeiro", "January"], ["fevereiro", "February"], ["março", "March"], ["abril", "April"], ["maio", "May"], ["junho", "June"], ["julho", "July"], ["agosto", "August"],
  ["setembro", "September"], ["outubro", "October"], ["novembro", "November"], ["dezembro", "December"]];
const monthName = (m) => T(...MONTHS[m - 1]);
/** "2026-10" → "outubro de 2026". */
const period = (t) => T(`${monthName(+t.slice(5))} de ${t.slice(0, 4)}`, `${monthName(+t.slice(5))} ${t.slice(0, 4)}`);

// --- town halls --------------------------------------------------------------------------------------------------------
/** Payroll of people at work, without pensions. The municipality that is not in the census list has no residents to divide by: it stays out of the rates. */
const active = (a) => a.payroll - a.retired - a.survivors;
const perHead = (a, people) => div(active(a) - (a.new?.active || 0), a.population ?? people);
const perThousand = (s, people) => (s?.total == null ? null : div((s.total - (s.new?.total || 0)) * 1000, s.population ?? people));

const PAID = [["fixed", "Salários e vantagens fixas", "Salaries and fixed supplements"], ["variable", "Horas extras e outras parcelas variáveis", "Overtime and other variable items"],
  ["temporary", "Contratados por tempo determinado", "Temporary contracts"]];
const BESIDE = [["food", "Auxílio-alimentação", "Food allowance"], ["transport", "Auxílio-transporte", "Transport allowance"], ["daily", "Diárias de viagem", "Daily travel allowances"],
  ["travel", "Passagens e locomoção", "Tickets and transport"], ["indemnity", "Indenizações e restituições", "Indemnities and refunds"]];
const HIRED = [["outsourced", "Mão de obra terceirizada", "Outsourced labour"], ["consulting", "Consultoria", "Consultancy"], ["employer", "Contribuição ao INSS e ao FGTS", "Contributions to social security and FGTS"]];
/** The lines the accounts keep apart, each next to its size against the payroll of people at work. br null: no comparison. */
function linesHtml(a, br) {
  const rows = (list) => list.map(([k, pt, en]) => plain(T(pt, en), a[k] === 0 ? T("nada", "none") : a[k] == null ? noData() : money(a[k]),
    [a[k] > 0 && share(div(a[k], active(a))), br && brazil(share(div(br[k], active(br))))].filter(Boolean).join(" · "))).join("");
  return `${head(T("Salário e o que vem além dele", "Salary and what comes on top"))}${rows(PAID)}${rows(BESIDE)}${
    line(T("As porcentagens comparam cada linha com a folha de quem trabalha. As cinco últimas são pagas fora da folha.", "The percentages compare each line with the payroll of people at work. The last five are paid outside the payroll."))}${
    line(T("A conta não separa o salário das vantagens fixas: a primeira linha inclui também 13º e férias. Por isso não dá para saber quanto ali é penduricalho. Indenizações e restituições incluem pagamentos a empresas e a moradores.",
      "The accounts do not separate salary from fixed supplements: the first line also holds the 13th salary and holidays. So there is no telling how much of it is perks. Indemnities and refunds include payments to companies and residents."))}${
    fold(T("Empresas contratadas e contribuições", "Contracted companies and contributions"), rows(HIRED))}`;
}

const TIES = [["statutory", "Estatutários (concursados)", "Tenured (hired by public exam)"], ["temporary", "Temporários e outros sem vínculo permanente", "Temporary and others without a permanent post"],
  ["appointed", "Só em cargo de confiança", "Political appointees only"], ["clt", "Com carteira assinada (CLT)", "Under private-sector contracts (CLT)"], ["interns", "Estagiários", "Interns"]];
const COLLECTED = () => T("Não é uma publicação oficial: um projeto aberto, o Orçamento Brasileiro, lê o portal de cada prefeitura e câmara.", "Not an official publication: an open project, Orçamento Brasileiro, reads the website of each town hall and council.");
/** x: [reais, month, 1 exact or 0 median] or null. */
const payRow = (label, x, br) => plain(label, x ? `${x[2] ? "" : "≈ "}${dollars(x[0])}` : noData(), br ? T(`mediana ${dollars(br[0])}`, `median ${dollars(br[0])}`) : "");
const payMonth = (x) => (x ? T(`Valor bruto por mês, sem 13º e férias, em ${monthName(x[1])} de 2026.`, `Gross amount a month, without the 13th salary and holidays, in ${monthName(x[1])} 2026.`) : "");
const approximate = (list) => (list.some((x) => x && !x[2]) ? T("≈ é a mediana de meses que variam pouco.", "≈ is the median of months that vary little.") : "");

/** p: {accounts, staff, pay} of the place; br: Brazil's; people: residents; core: a city's main municipality, when it has others; group: a state or Brazil. */
export function townHtml({ p, br, people, core, group, years, none }) {
  if (none) return line(none === "df" ? T("Brasília não tem prefeitura. A folha do governo local está no painel do Distrito Federal.", "Brasília has no town hall. The local government's payroll is in the panel of the Federal District.")
    : T("Fernando de Noronha é um distrito do estado de Pernambuco e não tem prefeitura.", "Fernando de Noronha is a district of the state of Pernambuco and has no town hall."));
  const a = p.accounts, s = p.staff, b = br.accounts;
  const short = (o) => o?.covers && o.covers[0] < o.covers[1], of = (o) => T(`${int(o.covers[0])} de ${int(o.covers[1])}`, `${int(o.covers[0])} of ${int(o.covers[1])}`);
  const covers = [short(a) && `${T("folha", "payroll")} ${of(a)}`, short(s) && `${T("servidores", "staff")} ${of(s)}`].filter(Boolean).join(T(" e ", " and "));
  const accounts = a ? `${statRow("l-town_payroll", "🧾", T("Folha por habitante no ano", "Payroll per resident in the year"), perHead(a, people), perHead(b), cash, null)}${
    line(T(`${money(active(a))} em ${years.accounts} com quem está na ativa. Aposentados e pensionistas: ${a.retired + a.survivors ? money(a.retired + a.survivors) : "nada nesta conta"}.`,
      `${money(active(a))} in ${years.accounts} on people at work. Retired staff and survivors: ${a.retired + a.survivors ? money(a.retired + a.survivors) : "none in these accounts"}.`))}${
    statRow("l-credit", "•", T("Pessoal no gasto total", "Staff in total spending"), div(a.payroll, a.spending), div(b.payroll, b.spending), share, null)}${linesHtml(a, group === "nation" ? null : b)}`
    : `${plain(T("Folha por habitante no ano", "Payroll per resident in the year"), noData())}${line(core ? T(`O Tesouro não tem contas utilizáveis de ${core}, o município principal.`, `The Treasury has no usable accounts for ${core}, the main municipality.`)
      : T(`O Tesouro não tem contas utilizáveis de ${years.accounts}.`, `The Treasury has no usable accounts for ${years.accounts}.`))}`;
  const known = s?.total != null, parts = known && (s.direct || 0) + (s.indirect || 0) > 0;
  const staff = `${head(T("Quem trabalha para a prefeitura", "Who works for the town hall"))}${statRow("l-town_staff", "🧑‍💼", T("Servidores por mil habitantes", "Staff per 1,000 residents"), perThousand(s, people), perThousand(br.staff), one, null)}${
    known ? `${line(T(`${int(s.total)} pessoas em ${years.staff}${parts && s.indirect ? `, ${int(s.indirect)} delas em autarquias e fundações` : ""}.`, `${int(s.total)} people in ${years.staff}${parts && s.indirect ? `, ${int(s.indirect)} of them in agencies and foundations` : ""}.`))}${
      TIES.map(([k, pt, en]) => plain(T(pt, en), share(div(s[k], s.total)), group === "nation" ? "" : brazil(share(div(br.staff[k], br.staff.total))))).join("")}`
      : line(s?.direct != null ? T(`Só respondeu sobre as secretarias: ${int(s.direct)} pessoas.`, `It only answered for its departments: ${int(s.direct)} people.`) : T("A prefeitura não respondeu a esta pergunta do IBGE.", "The town hall did not answer this question from IBGE."))}`;
  const pay = group ? `${head(T("Salário dos eleitos: valor do meio", "Pay of those elected: the middle value"))}${[["mayor", "Prefeito", "Mayor"], ["deputy", "Vice-prefeito", "Deputy mayor"], ["councillor", "Vereador", "Councillor"]].map(([k, pt, en]) =>
    plain(T(pt, en), p.pay[k] ? dollars(p.pay[k][0]) : noData(), p.pay[k] ? T(`${int(p.pay[k][1])} municípios`, `${int(p.pay[k][1])} municipalities`) : "")).join("")}${
    line(`${T("Metade dos municípios com dado paga mais, metade paga menos. Valor bruto por mês, sem 13º e férias, em 2026.", "Half of the municipalities with a figure pay more, half pay less. Gross amount a month, without the 13th salary and holidays, in 2026.")} ${COLLECTED()}`)}${head(T("Câmaras municipais", "Municipal councils"))}${councilPay({ p, br, people, group, years })}`
    : `${head(T("Salário dos eleitos", "Pay of those elected"))}${payRow(T("Prefeito", "Mayor"), p.pay.mayor, br.pay.mayor)}${payRow(T("Vice-prefeito", "Deputy mayor"), p.pay.deputy, br.pay.deputy)}${
      line([payMonth(p.pay.mayor || p.pay.deputy), approximate([p.pay.mayor, p.pay.deputy]), COLLECTED()].filter(Boolean).join(" "))}`;
  return `${accounts}${staff}${pay}${foot([core && T(`Valores somados dos municípios da cidade; o salário dos eleitos é o de ${core}.`, `Amounts added up over the city's municipalities; the pay of those elected is that of ${core}.`),
    covers && T(`Municípios na conta: ${covers}; os outros não têm dado utilizável.`, `Municipalities counted: ${covers}; the others have no usable figure.`),
    T(`Folha: contas que a prefeitura entregou ao Tesouro (${years.accounts}), com a Câmara e os demais órgãos. Servidores: resposta da prefeitura ao IBGE (Munic ${years.staff}), sem a Câmara. Por isso uma conta não se divide pela outra.`,
      `Payroll: the accounts the town hall sent to the Treasury (${years.accounts}), council and other bodies included. Staff: the town hall's answer to IBGE (Munic ${years.staff}), without the council. So one is not to be divided by the other.`)])}`;
}

/** The council's payroll, from the report it sends to the Treasury itself. c: {active, retired, filed} of a town or a sum of `places`, null when the main municipality has none. */
const councilHead = (c, people) => div(c.active - (c.new || 0), c.population ?? people);
function councilPay({ p, br, people, core, group, years }) {
  const c = p.council, many = c?.covers?.[1] > 1, label = T("Folha no ano", "Payroll in the year");
  if (c?.active == null) return `${plain(label, noData())}${line(c?.filed ? T(`O relatório de ${years.council} que a câmara entregou ao Tesouro não é utilizável.`, `The ${years.council} report that the council sent to the Treasury is not usable.`)
    : T(`O Tesouro não tem o relatório de pessoal de ${years.council} ${core ? `da câmara de ${core}` : "desta câmara"}.`, `The Treasury has no ${years.council} staff report ${core ? `from the council of ${core}` : "from this council"}.`))}`;
  return `${plain(label, money(c.active), `${T(`${reais(councilHead(c, people))} por habitante`, `${reais(councilHead(c, people))} per resident`)} · ${brazil(reais(councilHead(br.council)))}`)}${
    line([T(`Vereadores, assessores e servidores na ativa em ${years.council}, com encargos.`, `Councillors, aides and staff at work in ${years.council}, employer's contributions included.`),
      c.retired > 0 && T(`Aposentados e pensionistas: mais ${money(c.retired)}.`, `Retired staff and survivors: another ${money(c.retired)}.`),
      many && c.covers[0] < c.covers[1] && T(`${int(c.covers[0])} de ${int(c.covers[1])} câmaras na conta; as outras não têm relatório utilizável no Tesouro.`, `${int(c.covers[0])} of ${int(c.covers[1])} councils counted; the Treasury has no usable report from the others.`),
      !group && (many ? T("Relatórios que as próprias câmaras entregam ao Tesouro.", "From the reports the councils themselves send to the Treasury.") : T("Relatório que a própria câmara entrega ao Tesouro.", "From the report the council itself sends to the Treasury."))].filter(Boolean).join(" "))}`;
}

/** The council's payroll and the councillor's pay, next to the seats. */
export function councillorHtml(all) {
  const { p, br, core, none } = all;
  if (none) return "";
  const x = p.pay.councillor;
  return `${councilPay(all)}${payRow(T("Salário de vereador", "Councillor's pay"), x, br.pay.councillor)}${line([core && T(`Valor de ${core}.`, `Amount in ${core}.`), payMonth(x), approximate([x]), x && T("O presidente da câmara costuma ganhar mais.", "The council's president usually earns more."), COLLECTED()].filter(Boolean).join(" "))}`;
}

// --- the state government ------------------------------------------------------------------------------------------------
const BRANCHES = [["executive", "Governo (Executivo)", "Government (executive)"], ["legislature", "Assembleia e tribunais de contas", "Legislature and audit courts"], ["courts", "Justiça", "Courts"], ["prosecutors", "Ministério Público", "Prosecutors"]];
export function governmentHtml({ s, nation, key, people, brPeople, years }) {
  const a = s.accounts, all = nation.states, sum = BRANCHES.reduce((t, [k]) => t + (a.branches[k]?.gross || 0), 0);
  return `${head(T("Folha de pagamento", "Payroll"))}${statRow("l-town_payroll", "🧾", T("Folha por habitante no ano", "Payroll per resident in the year"), active(a) / people, active(all) / brPeople, cash, null)}${
    line(T(`${money(active(a))} em ${years.accounts} com quem está na ativa. Aposentados e pensionistas: ${money(a.retired + a.survivors)}.`, `${money(active(a))} in ${years.accounts} on people at work. Retired staff and survivors: ${money(a.retired + a.survivors)}.`))}${
    statRow("l-credit", "•", T("Pessoal no gasto total", "Staff in total spending"), a.payroll / a.spending, all.payroll / all.spending, share, null)}${linesHtml(a, null)}${
    head(T("Folha por Poder", "Payroll by branch"))}${BRANCHES.map(([k, pt, en]) => plain(T(pt, en), a.branches[k] ? money(a.branches[k].gross) : key === DF ? T("a União paga", "the Union pays") : noData(), a.branches[k] ? share(a.branches[k].gross / sum) : "")).join("")}${
    foot([T(`Contas que o governo entregou ao Tesouro. A folha por Poder vem de outro relatório, o de gestão fiscal, que soma também a contribuição do governo ao próprio fundo de previdência: por isso não fecha com o total acima.`,
      `Accounts the government sent to the Treasury. The payroll by branch comes from another report, on fiscal management, which also counts the government's contribution to its own pension fund: so it does not match the total above.`),
    T("A folha cobre todos os Poderes, e a contagem de servidores acima só o Executivo: uma não se divide pela outra.", "The payroll covers every branch, and the staff count above only the executive: one is not to be divided by the other."),
    T("Não achamos uma fonte nacional com o salário de governadores e deputados estaduais.", "We found no national source with the pay of governors and state deputies.")])}`;
}

// --- judges and prosecutors ----------------------------------------------------------------------------------------------
const KINDS = {
  thirteenth: ["13º salário", "13th salary"], holiday: ["Férias: adicional, venda e indenização", "Holidays: bonus, sale and indemnity"], leave: ["Licenças pagas em dinheiro", "Leave paid in cash"],
  duties: ["Acúmulo de funções, plantões e gratificações", "Extra duties, on-call work and bonuses"], allowances: ["Auxílios e diárias", "Allowances"], seniority: ["Tempo de serviço e abono de permanência", "Seniority and permanence bonus"],
  arrears: ["Atrasados (PAE e URV)", "Back pay (PAE and URV)"], other: ["Outros, com nome", "Others, named"], unidentified: ["Sem identificação clara", "Not clearly identified"],
};
const per = (r, k) => r[k] / r.member_months;
const listed = (ms) => (ms.length === 12 ? T("12 meses", "12 months") : T(`${ms.length} ${ms.length === 1 ? "mês" : "meses"}`, `${ms.length} ${ms.length === 1 ? "month" : "months"}`));
/** The pay of one group: base, extras, the kinds of extras. r: a year of a body or of a group; br: the same of all states. */
export const kindsHtml = (r) => Object.entries(KINDS).map(([k, label]) => [label, r.types[k] / r.member_months]).filter(([, v]) => Math.round(v) > 0).sort((a, b) => b[1] - a[1])
  .map(([label, v]) => plain(T(...label), dollars(v), share(v / per(r, "extras")))).join("");
const ENOUGH = 5; // months: fewer say nothing about a year

function bodyHtml(x, br, title, who, open) {
  const y = [FULL, NOW].find((k) => x.years[k]?.months.length >= ENOUGH), r = y && x.years[y], wrong = x.years[FULL]?.dropped || [], b = br?.years[y];
  if (!r) return `${head(title)}${plain(T("Remuneração média", "Average pay"), noData())}${line(T(`O DadosJusBr não tem meses utilizáveis ${who[0]} em 2025 e 2026.`, `DadosJusBr has no usable months ${who[1]} in 2025 and 2026.`))}`;
  const total = per(r, "base") + per(r, "extras"), same = x.same;
  return `${head(`${title} · ${y}`)}${plain(T("Salário-base por mês", "Base pay a month"), dollars(per(r, "base")), b && brazil(dollars(per(b, "base"))))}${
    plain(T("Além do salário, por mês", "On top of the salary, a month"), dollars(per(r, "extras")), b && brazil(dollars(per(b, "extras"))))}${
    plain(T("Total bruto por mês", "Gross total a month"), dollars(total), b && brazil(dollars(per(b, "base") + per(b, "extras"))))}${
    line(T(`Média de ${int(r.members)} pessoas em ${listed(r.months)}.${r.months.includes(12) ? "" : " Sem dezembro, que concentra o 13º: não compare com outros estados."}`,
      `Average of ${int(r.members)} people over ${listed(r.months)}.${r.months.includes(12) ? "" : " Without December, when most of the 13th salary is paid: do not compare with other states."}`))}${
    wrong.length ? line(T(`${wrong.length === 1 ? "Ficou" : "Ficaram"} de fora ${listed(wrong)} de 2025 com erro na fonte.`, `${listed(wrong)} of 2025 with an error in the source ${wrong.length === 1 ? "is" : "are"} left out.`)) : ""}${
    fold(T("O que vem além do salário", "What comes on top of the salary"), kindsHtml(r), open)}${
    same ? line(T(`Nos ${listed(same.months)} que os dois anos têm em comum, o que vem além do salário foi de ${dollars(per(same[FULL], "extras"))} em 2025 e ${dollars(per(same[NOW], "extras"))} em 2026.`,
      `Over the ${listed(same.months)} both years have in common, what comes on top of the salary was ${dollars(per(same[FULL], "extras"))} in 2025 and ${dollars(per(same[NOW], "extras"))} in 2026.`)) : ""}`;
}
export function judgesHtml({ s, nation, key }) {
  const g = nation.groups;
  return `${bodyHtml(s.court, g.state_courts, T("Salário dos juízes", "Judges' pay"), ["do tribunal", "of this court"], true)}${
    bodyHtml(s.prosecutors, g.state_prosecutors, T("Salário dos promotores", "Prosecutors' pay"), ["deste Ministério Público", "of this prosecutors' office"])}${
    foot([T("Valores brutos, antes dos descontos e do corte no teto. “Além do salário” não é tudo penduricalho: entram 13º, férias e atrasados. Abra a lista para ver os tipos.",
      "Amounts before deductions and before the cut at the ceiling. “On top of the salary” is not all perks: it includes the 13th salary, holidays and back pay. Open the list to see the types."),
    T("Em março de 2026 o Supremo limitou esses pagamentos.", "In March 2026 the Supreme Court limited these payments."),
    key === DF && T("O tribunal e o Ministério Público do Distrito Federal são pagos pela União.", "The Union pays the court and the prosecutors of the Federal District."),
    T("Fonte: DadosJusBr, da Transparência Brasil, com as folhas que os próprios órgãos publicam. A contagem é de quem está na folha e difere da de juízes do CNJ.",
      "Source: DadosJusBr, by Transparência Brasil, from the pay sheets the bodies themselves publish. It counts who is on the pay sheet and differs from CNJ's count of judges.")])}`;
}

// --- deputies and senators -----------------------------------------------------------------------------------------------
export function mandatesHtml({ s, nation, years, monthly }) {
  const d = s.congress.deputies[FULL], b = nation.congress.deputies[FULL], v = s.congress.senators[FULL], vb = nation.congress.senators[FULL], c = s.congress.senators.cabinet, h = s.congress.senators.homes;
  const each = (o, x) => dollars(x / o.seats / 12), whole = (o) => o.salary + o.allowance + o.cabinet + o.housing;
  const row = (o, br, k, pt, en) => plain(T(pt, en), o[k] ? each(o, o[k]) : T("nada", "none"), k === "salary" ? "" : brazil(each(br, br[k])));
  return `${head(T(`${d.seats} deputados federais: por mês, cada um, em ${FULL}`, `${d.seats} federal deputies: a month, each, in ${FULL}`))}${
    row(d, b, "salary", "Salário, com 13º", "Salary, with the 13th")}${row(d, b, "cabinet", "Assessores do gabinete", "Cabinet staff")}${
    row(d, b, "allowance", "Cota parlamentar", "Parliamentary allowance")}${row(d, b, "housing", "Auxílio-moradia, em média", "Housing aid, on average")}${
    plain(T("Total por mês", "Total a month"), each(d, whole(d)), brazil(each(b, whole(b))))}${
    line(T(`No ano, os ${d.seats} mandatos do estado custaram ${money(whole(d))}. ${int(d.aided)} deputados receberam auxílio-moradia e ${int(d.flats)} usaram apartamento da Câmara, incluindo suplentes. O custo dos apartamentos não é publicado.`,
      `Over the year, the state's ${d.seats} mandates cost ${money(whole(d))}. ${int(d.aided)} deputies received housing aid and ${int(d.flats)} used a flat of the Chamber, substitutes included. The cost of the flats is not published.`))}${
    head(T(`3 senadores: por mês, cada um, em ${FULL}`, `3 senators: a month, each, in ${FULL}`))}${row(v, vb, "salary", "Salário, com 13º", "Salary, with the 13th")}${row(v, vb, "allowance", "Cota dos senadores", "Senators' allowance")}${
    row(v, vb, "outside", "Passagens e diárias fora da cota", "Tickets and daily allowances outside it")}${
    plain(T(`Assessores, só em ${period(years.cabinet)}`, `Cabinet staff, ${period(years.cabinet)} only`), dollars(c.pay / 3), brazil(dollars(nation.congress.senators.cabinet.pay / 81)))}${
    line([T(`${int(c.staff)} assessores ao todo. Senadores em apartamento do Senado hoje: ${int(h.flats)}; com auxílio-moradia: ${int(h.aided)}. O valor por senador não é publicado.`,
      `${int(c.staff)} staff in all. Senators in a flat of the Senate today: ${int(h.flats)}; with housing aid: ${int(h.aided)}. The amount per senator is not published.`),
      v.no_page > 0 && T("Falta o gasto fora da cota de quem já deixou o Senado.", "Spending outside the allowance is missing for those who have left the Senate.")].filter(Boolean).join(" "))}${
    foot([T(`São custos do mandato. Só o salário é renda do parlamentar: a lei fixa ${dollars(monthly)} por mês desde fevereiro de 2025, 13 vezes por ano. Assessores, cota e passagens pagam o trabalho.`,
      `These are costs of the mandate. Only the salary is income of the member: the law sets ${dollars(monthly)} a month since February 2025, 13 times a year. Staff, allowance and tickets pay for the work.`),
    T("Os assessores da Câmara aparecem sem 13º, férias e auxílio-alimentação, pagos à parte. Fontes: Câmara dos Deputados e Senado Federal.", "The Chamber's cabinet staff are shown without their 13th salary, holidays and food allowance, paid apart. Sources: Chamber of Deputies and Federal Senate.")])}`;
}

// --- federal civil servants ------------------------------------------------------------------------------------------------
export function federalHtml({ s, nation, people, brPeople, years }) {
  const f = s.federal, b = nation.federal;
  return `${statRow("i-public_admin", "🏛️", T("Servidores federais por mil habitantes", "Federal staff per 1,000 residents"), (f.people / people) * 1000, (b.people / brPeople) * 1000, one, null)}${
    line(T(`${int(f.people)} pessoas na folha de ${period(years.federal)}.`, `${int(f.people)} people on the pay sheet of ${period(years.federal)}.`))}${
    plain(T("Remuneração básica média", "Average basic pay"), dollars(f.base / f.people), brazil(dollars(b.base / b.people)))}${
    plain(T("Verbas indenizatórias, em média", "Indemnities, on average"), dollars(f.indemnities / f.people), brazil(dollars(b.indemnities / b.people)))}${
    foot([T("Verbas indenizatórias são auxílios de alimentação, transporte, creche e moradia, diárias e semelhantes, que não pagam imposto de renda.", "Indemnities are food, transport, nursery and housing aid, daily allowances and the like, which pay no income tax."),
      T("Conta os servidores civis do Executivo no estado onde trabalham. Ficam fora militares, Justiça, Ministério Público, Congresso, Banco Central e estatais. Fonte: Portal da Transparência (SIAPE).",
        "Counts civil servants of the executive in the state where they work. The armed forces, courts, prosecutors, Congress, Central Bank and state companies are left out. Source: Portal da Transparência (SIAPE).")])}`;
}

// ---------------------------------------------------------------------------------------------------------------------------
const DRAW = { town: townHtml, towns: townHtml, councillor: councillorHtml, government: governmentHtml, judges: judgesHtml, mandates: mandatesHtml, federal: federalHtml };

/** The figures of one municipality (its position in world.counties) as a row of the same shape as `places`. */
export const payrollRow = (file, i) => Object.fromEntries(Object.entries(file.munis).map(([part, cols]) => {
  const row = Object.fromEntries(Object.entries(cols).map(([k, col]) => [k, col[i]]));
  return [part, part === "pay" || part === "council" || Object.values(row).some((x) => x != null) ? row : null];
}));

/**
 * Fills the slots. at: {kind: "muni", i, geoid, extra: the code of a municipality of `extra`} or {kind: "city" | "state", key: a key of `places`}, with people and,
 * for a city with several municipalities, core (the name of the main one). n: nation.json's nation.
 */
export function mountPayroll(root, at, n, loadData) {
  const slots = [...(root?.querySelectorAll("[data-payroll]") || [])];
  if (!slots.length || !loadData) return;
  slots.forEach((s) => (s.innerHTML = line(T("Carregando…", "Loading…"))));
  const failed = () => slots.forEach((s) => {
    s.innerHTML = `<p class="stat-note" role="alert">${T("Não foi possível carregar.", "Could not load.")} <button type="button" class="yr-more" data-again>${T("Tentar de novo", "Try again")}</button></p>`;
    s.querySelector("[data-again]").onclick = () => mountPayroll(root, at, n, loadData);
  });
  Promise.resolve(loadData("payroll")).then((file) => {
    if (!root.isConnected) return;
    const p = file && (at.extra ? file.extra[at.extra] : at.kind === "muni" ? payrollRow(file, at.i) : file.places[at.key]);
    if (!p) return failed();
    const all = { p, br: file.places["1"], s: file.states[at.key], nation: file.nation, key: at.key, people: at.people, brPeople: n.population, core: at.core || "", years: file.years, monthly: file.monthly,
      group: at.kind === "state" ? "state" : null, none: NO_TOWN_HALL[at.geoid || at.key] };
    slots.forEach((s) => (s.innerHTML = DRAW[s.dataset.payroll](all)));
  }, () => root.isConnected && failed());
}

// --- the Almanac -----------------------------------------------------------------------------------------------------------
const GROUPS = [["state_courts", "Tribunais de Justiça dos estados", "State courts"], ["state_prosecutors", "Ministérios Públicos dos estados", "State prosecutors"], ["federal_courts", "Justiça Federal", "Federal courts"],
  ["labour_courts", "Justiça do Trabalho", "Labour courts"], ["military_courts", "Tribunais militares estaduais", "State military courts"], ["higher_courts", "STF, TST e STM", "STF, TST and STM"], ["union_prosecutors", "Ministério Público da União", "The Union's prosecutors"]];
/** The Almanac's page. nameOf(uf) → the state's name. */
export function payrollPage(file, nameOf) {
  const b = file.places["1"], n = file.nation, u = n.accounts, g = n.groups, d = n.congress.deputies[FULL], v = n.congress.senators[FULL];
  const cell = (x) => `<td class="num">${esc(x)}</td>`, row = (label, ...xs) => `<tr><td>${esc(label)}</td>${xs.map(cell).join("")}</tr>`, th = (...xs) => `<tr>${xs.map((x, i) => `<th${i ? ' class="num"' : ""}>${esc(x)}</th>`).join("")}</tr>`;
  const avg = (r, k) => (r ? dollars(per(r, k)) : noData());
  const states = Object.entries(file.states).map(([uf, s]) => [uf, s.court.years[FULL]]).filter(([, r]) => r?.comparable).sort((x, y) => per(y[1], "extras") - per(x[1], "extras"));
  const p = (pt, en) => `<p>${T(pt, en)}</p>`, h = (pt, en) => `<h4>${T(pt, en)}</h4>`;
  return `${p("Quanto os governos gastam com a própria gente: folha, número de servidores e o que é pago além do salário, os chamados penduricalhos. <b>Salário-base e extras aparecem sempre separados</b> onde a fonte separa.",
    "What governments spend on their own people: payroll, number of staff and what is paid on top of the salary, known in Brazil as <i>penduricalhos</i>. <b>Base pay and extras always appear apart</b> where the source separates them.")}
    ${h(`Folha de ${file.years.accounts}`, `Payroll of ${file.years.accounts}`)}
    <table>${th("", T("Folha, com aposentados", "Payroll, with pensions"), T("Só aposentados e pensionistas", "Pensions only"))}
    ${row(T("União", "Union"), money(u.payroll), money(u.retired + u.survivors))}${row(T("Estados e Distrito Federal", "States and Federal District"), money(n.states.payroll), money(n.states.retired + n.states.survivors))}
    ${row(T(`Municípios (${int(b.accounts.covers[0])} com contas utilizáveis)`, `Municipalities (${int(b.accounts.covers[0])} with usable accounts)`), money(b.accounts.payroll), money(b.accounts.retired + b.accounts.survivors))}</table>
    ${h(`Juízes e promotores: média por mês em ${FULL}`, `Judges and prosecutors: monthly average in ${FULL}`)}
    <table>${th("", T("Salário-base", "Base pay"), T("Além dele", "On top"), T("Pessoas", "People"))}
    ${GROUPS.map(([k, pt, en]) => { const r = g[k].years[FULL]; return row(`${T(pt, en)}${r && r.bodies < g[k].bodies ? ` (${r.bodies} ${T("de", "of")} ${g[k].bodies})` : ""}`, avg(r, "base"), avg(r, "extras"), r ? int(r.members) : noData()); }).join("")}</table>
    ${h("Do que é feito o “além do salário” dos juízes estaduais", "What makes up “on top of the salary” for state judges")}${kindsHtml(g.state_courts.years[FULL])}
    ${h("Os tribunais estaduais, do maior extra ao menor", "The state courts, from the largest extras to the smallest")}
    <table>${th("", T("Salário-base", "Base pay"), T("Além dele", "On top"))}${states.map(([uf, r]) => row(nameOf(uf), avg(r, "base"), avg(r, "extras"))).join("")}</table>
    ${p("Roraima e Piauí ficam fora da lista: a fonte tem meses de 2025 com valores impossíveis nesses dois tribunais.", "Roraima and Piauí are left out of the list: the source has months of 2025 with impossible amounts for these two courts.")}
    ${g.state_courts.same ? p(`Em março de 2026 o Supremo limitou esses pagamentos. Nos meses que 2025 e 2026 têm em comum em cada tribunal estadual, o extra médio foi de ${dollars(per(g.state_courts.same[FULL], "extras"))} em 2025 e ${dollars(per(g.state_courts.same[NOW], "extras"))} em 2026.`,
      `In March 2026 the Supreme Court limited these payments. Over the months that 2025 and 2026 have in common in each state court, average extras were ${dollars(per(g.state_courts.same[FULL], "extras"))} in 2025 and ${dollars(per(g.state_courts.same[NOW], "extras"))} in 2026.`) : ""}
    ${h(`Congresso em ${FULL}`, `Congress in ${FULL}`)}
    <table>${th("", T("513 deputados", "513 deputies"), T("81 senadores", "81 senators"))}${row(T("Salário (valor da lei)", "Salary (set by law)"), money(d.salary), money(v.salary))}${row(T("Cota parlamentar", "Allowance"), money(d.allowance), money(v.allowance))}
    ${row(T("Passagens e diárias fora da cota", "Tickets and daily allowances outside it"), T("já na cota", "in the allowance"), money(v.outside))}${row(T("Assessores do gabinete", "Cabinet staff"), money(d.cabinet), T(`${money(n.congress.senators.cabinet.pay)} em um mês`, `${money(n.congress.senators.cabinet.pay)} in one month`))}
    ${row(T("Auxílio-moradia", "Housing aid"), money(d.housing), T("não publicado", "not published"))}</table>
    ${p("São custos do mandato. Só o salário é renda do parlamentar.", "These are costs of the mandate. Only the salary is income of the member.")}
    ${h("Servidores", "Staff")}
    ${p(`As prefeituras declararam ao IBGE ${int(b.staff.total)} pessoas em ${file.years.staff} (${int(b.staff.covers[0])} municípios responderam). A folha civil do Executivo federal tinha ${int(n.federal.people)} em ${period(file.years.federal)}: em média, ${dollars(n.federal.base / n.federal.people)} de remuneração básica e ${dollars(n.federal.indemnities / n.federal.people)} de verbas indenizatórias.`,
      `Town halls declared ${int(b.staff.total)} people to IBGE in ${file.years.staff} (${int(b.staff.covers[0])} municipalities answered). The civil pay sheet of the federal executive had ${int(n.federal.people)} in ${period(file.years.federal)}: on average, ${dollars(n.federal.base / n.federal.people)} of basic pay and ${dollars(n.federal.indemnities / n.federal.people)} of indemnities.`)}
    ${h("Prefeitos, vices e vereadores", "Mayors, deputy mayors and councillors")}
    ${p(`Valor do meio entre os municípios com dado: prefeito ${dollars(b.pay.mayor[0])} (${int(b.pay.mayor[1])} municípios), vice ${dollars(b.pay.deputy[0])} (${int(b.pay.deputy[1])}), vereador ${dollars(b.pay.councillor[0])} (${int(b.pay.councillor[1])}). ${COLLECTED()} Comparamos com os tribunais de contas de cinco estados e 98% dos valores bateram; nos outros estados não há conferência. É o valor do cargo em um mês normal, sem nomes.`,
      `Middle value among municipalities with a figure: mayor ${dollars(b.pay.mayor[0])} (${int(b.pay.mayor[1])} municipalities), deputy ${dollars(b.pay.deputy[0])} (${int(b.pay.deputy[1])}), councillor ${dollars(b.pay.councillor[0])} (${int(b.pay.councillor[1])}). ${COLLECTED()} We compared it with the audit courts of five states and 98% of the values matched; the other states are unchecked. It is the amount of the office in a normal month, without names.`)}
    ${h("Câmaras municipais", "Municipal councils")}
    ${p(`${int(b.council.covers[0])} câmaras declararam ao Tesouro ${money(b.council.active)} em ${file.years.council} com vereadores, assessores e servidores na ativa. Em ${int(b.council.covers[1] - b.council.filed)} municípios o Tesouro não tem o relatório. Essas pessoas já estão na folha das prefeituras, que inclui a câmara: os dois valores não se somam.`,
      `${int(b.council.covers[0])} councils declared ${money(b.council.active)} to the Treasury in ${file.years.council} for councillors, aides and staff at work. For ${int(b.council.covers[1] - b.council.filed)} municipalities the Treasury has no report. These people are already in the town halls' payroll, which includes the council: the two amounts are not to be added.`)}
    ${h("O que os números não dizem", "What the numbers do not say")}
    ${p("<b>Além do salário não é tudo penduricalho.</b> Entram 13º, férias e atrasados. Parte vem com nome genérico e aparece como “sem identificação clara”. Os valores são brutos, antes do corte no teto.",
      "<b>On top of the salary is not all perks.</b> It includes the 13th salary, holidays and back pay. Part of it comes under a generic name and appears as “not clearly identified”. Amounts are gross, before the cut at the ceiling.")}
    ${p("<b>As contas das prefeituras não separam salário de vantagens fixas.</b> Só mostram à parte horas extras, auxílios, diárias e indenizações, e estas últimas incluem pagamentos a quem não é servidor.",
      "<b>Town halls' accounts do not separate salary from fixed supplements.</b> They only show overtime, allowances, daily travel money and indemnities apart, and the last include payments to people who are not staff.")}
    ${p("<b>Folha não é o custo da máquina.</b> Prédios, contratos e empresas terceirizadas ficam fora. Quem contrata organizações para tocar hospitais e escolas aparece com folha menor.",
      "<b>Payroll is not the cost of running the government.</b> Buildings, contracts and outsourced companies are left out. Those that hire organisations to run hospitals and schools show a smaller payroll.")}
    ${p("<b>Falta uma fonte nacional</b> para governadores, deputados estaduais, militares e estatais.", "<b>There is no national source</b> for governors, state deputies, the armed forces and state companies.")}`;
}
