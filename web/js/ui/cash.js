// Credit grade, budget amendments and formal jobs, for the municipality, city, state and country panels and the City View.
// Shapes: the `credit`, `amendments`, `jobs_balance` and `pulse` blocks of docs/DATA_CONTRACTS.md; a municipality passes blocks of the same shape.
import { dollars, esc, fixed, int, money, pct } from "../format.js";
import { T } from "../i18n.js";
import { icon } from "./icon.js";
import { statRow } from "./infoPanel.js";

export const FEDERAL_DISTRICT = "5300108"; // Brasília: its accounts are the Federal District's
export const GRADES = ["A+", "A", "B+", "B", "C", "D"]; // the order of munis.json credit_grade and of town_halls.grades
const MONTHS = [["jan.", "Jan"], ["fev.", "Feb"], ["mar.", "Mar"], ["abr.", "Apr"], ["maio", "May"], ["jun.", "Jun"], ["jul.", "Jul"], ["ago.", "Aug"], ["set.", "Sep"], ["out.", "Oct"], ["nov.", "Nov"], ["dez.", "Dec"]];
/** "2026-10" → "out. de 2026" */
export const monthName = (s) => T(`${MONTHS[+s.slice(5) - 1][0]} de ${s.slice(0, 4)}`, `${MONTHS[+s.slice(5) - 1][1]} ${s.slice(0, 4)}`);
/** "2026-03" → "3º tri. de 2026" */
export const quarterName = (s) => T(`${+s.slice(5)}º tri. de ${s.slice(0, 4)}`, `Q${+s.slice(5)} ${s.slice(0, 4)}`);
const sign = (v, text) => (v > 0 ? "+" : v < 0 ? "−" : "") + text;
export const signedInt = (v) => sign(Math.round(v), int(Math.abs(v)));
const signedOne = (v) => sign(+v.toFixed(1), fixed(Math.abs(v), 1));

const noData = () => T("sem dados", "no data");
const reais = (x) => (x == null ? noData() : dollars(x));
const share = (x) => (x == null ? noData() : pct(x, 1).replace("-", "−"));
const per = (a, b) => (a == null || !(b > 0) ? null : a / b);
const note = (html) => (html ? `<p class="stat-note">${html}</p>` : "");
/** A row whose value takes no arrow against Brazil: a grade, or a number that can be negative. `html` and `aside` are HTML. */
const plain = (ic, emoji, label, html, aside = "") => `<div class="stat-row"><span class="sl">${icon(ic, emoji, { size: 14 })}${esc(label)}</span><span><b>${html}</b>${aside ? `<span class="cmp">${aside}</span>` : ""}</span></div>`;

export const debtRatio = (c) => per(c?.town_halls?.debt, c?.town_halls?.revenue);
export const amendmentsPer = (a) => per(a?.town_halls, a?.population);
export const jobsPer = (j, people) => { const x = per(j?.net, people); return x == null ? null : x * 1000; };

/** The Treasury's grade. kind: "nation" (no grade of its own), "state", "city" or "muni"; core: the name of a city's main municipality; federal: the grade is the Federal District's. */
function creditRows(c, n, kind, core, federal) {
  if (!c) return "";
  const halls = c.town_halls, [known, all] = halls?.covers || [0, 0], group = kind === "city" && all > 1;
  const whose = federal ? T("Nota de crédito do Distrito Federal", "Credit grade of the Federal District") : kind === "state" ? T("Nota de crédito do governo", "State government's credit grade")
    : group ? T(`Nota de crédito de ${core}`, `Credit grade of ${core}`) : T("Nota de crédito da prefeitura", "Town hall's credit grade");
  const parts = [c.debt != null && T(`dívida de ${share(c.debt)} da receita`, `debt at ${share(c.debt)} of revenue`), c.spend != null && T(`gasto corrente de ${share(c.spend)}`, `current spending at ${share(c.spend)}`),
    c.cash != null && (c.cash < 0 ? T(`faltam em caixa ${share(-c.cash)}`, `cash short by ${share(-c.cash)}`) : T(`sobram em caixa ${share(c.cash)}`, `${share(c.cash)} left in cash`))].filter(Boolean);
  const why = c.grade == null ? T("Sem nota: contas incompletas, erradas ou não entregues. Não quer dizer nota ruim.", "No grade: accounts incomplete, wrong or not sent. It does not mean a bad one.")
    : /^[AB]/.test(c.grade) ? T("Pode tomar empréstimo com garantia da União.", "It may borrow with a federal guarantee.") : T("Não pode tomar empréstimo com garantia da União.", "It may not borrow with a federal guarantee.");
  const ratio = debtRatio(c), counts = halls?.grades;
  const total = kind === "state" || kind === "nation" || group ? statRow("l-own_taxes", "🏠", T("Dívida das prefeituras ÷ receita", "Town halls' debt ÷ revenue"), ratio, kind === "nation" ? null : debtRatio(n.credit), share, false)
    + note([halls?.debt != null && T(`${money(halls.debt)} de dívida`, `${money(halls.debt)} of debt`), known < all && T(`conta ${int(known)} de ${int(all)} municípios`, `counts ${int(known)} of ${int(all)} municipalities`),
      counts?.some(Boolean) && `${T("notas", "grades")}: ${GRADES.map((g, i) => counts[i] && `${g} ${int(counts[i])}`).filter(Boolean).join(", ")}`].filter(Boolean).join(" · ")) : "";
  if (kind === "nation") return total;
  return plain("l-credit", "🏅", whose, c.grade == null ? T("sem nota", "no grade") : `<span class="grade">${esc(c.grade)}</span>`)
    + note([parts.join(" · "), why].filter(Boolean).join(". ").replace(/^./, (x) => x.toUpperCase())) + total;
}

/** Credit grade and amendments: {title, html} or null. */
export function publicMoneySection(o, n, kind, { core = "", federal = false } = {}) {
  const c = o.credit, a = o.amendments;
  if (!c && !a) return null;
  const amend = a && (a.town_halls == null && a.state == null ? plain("l-amendments", "✉️", T("Emendas por habitante", "Amendments per person"), noData())
    + note(T("Não há prefeitura no município principal: o dinheiro conta no governo do estado ou do Distrito Federal.", "The main municipality has no town hall: the money counts in the government of the state or of the Federal District.")) : `${
    a.town_halls == null ? "" : statRow("l-amendments", "✉️", T("Emendas por habitante", "Amendments per person"), amendmentsPer(a), kind === "nation" ? null : amendmentsPer(n.amendments), reais, null)
      + note(a.town_halls === 0 ? T("Nenhuma emenda paga à prefeitura em 2025.", "No amendment paid to the town hall in 2025.") : T(`${money(a.town_halls)} pagos às prefeituras em ${a.year}`, `${money(a.town_halls)} paid to town halls in ${a.year}`))}${
    a.state != null ? plain("l-amendments", "✉️", kind === "nation" ? T("Emendas aos governos estaduais", "Amendments to state governments") : T("Emendas ao governo do estado", "Amendments to the state government"), money(a.state), String(a.year)) : ""}`);
  return {
    title: T("Crédito e emendas", "Credit and amendments"),
    html: `${creditRows(c, n, kind, core, federal)}${amend || ""}<p class="stat-note" style="margin:6px 0 0">${esc([
      c && T(`Nota do Tesouro Nacional (Capag) sobre as contas de ${c.year ?? 2025}: vai de A+ a D. É uma prévia e não obriga o Tesouro.`, `National Treasury grade (Capag) on the ${c.year ?? 2025} accounts, from A+ to D. It is a preview and does not bind the Treasury.`),
      a && T("Emendas são dinheiro que deputados e senadores destinam no orçamento federal; mudam com a política e com o ano eleitoral.", "Amendments are money that members of Congress steer in the federal budget; they change with politics and with election years."),
    ].filter(Boolean).join(" "))}</p>`,
  };
}

export const SECTORS = {
  services: ["serviços", "services"], trade: ["comércio", "trade"], construction: ["construção", "construction"], industry: ["indústria", "industry"], farm: ["agropecuária", "farming"],
};
/** Formal jobs created minus lost and, for a state, unemployment and the cost of building: {title, html} or null. */
export function jobsSection(j, people, n, pulse = null) {
  if (j?.net == null && !pulse) return null;
  const whole = people === n.population, nat = n.jobs_balance, mine = jobsPer(j, people), br = jobsPer(nat, n.population);
  const by = Object.keys(SECTORS).filter((k) => j?.by?.[k]).map((k) => `${T(...SECTORS[k])} ${signedInt(j.by[k])}`).join(" · ");
  return {
    title: pulse ? T("Emprego e construção em 2026", "Jobs and building in 2026") : T("Empregos com carteira", "Formal jobs"),
    html: `${j?.net == null ? "" : plain("l-jobs_balance", "💼", j.net < 0 ? T("Empregos perdidos em 12 meses", "Jobs lost in 12 months") : T("Empregos criados em 12 meses", "Jobs created in 12 months"), j.net < 0 ? int(-j.net) : int(j.net))
      + plain("l-jobs_balance", "💼", T("Saldo por mil habitantes", "Balance per 1,000 people"), mine == null ? noData() : signedOne(mine), whole || br == null ? "" : `${T("Brasil", "Brazil")} ${signedOne(br)}`) + note(esc(by))}${
      pulse?.unemployment == null ? "" : statRow("unemployment", "😐", T(`Desemprego, ${quarterName(pulse.quarter)}`, `Unemployment, ${quarterName(pulse.quarter)}`), pulse.unemployment / 100, whole ? null : n.pulse?.unemployment / 100, share, false)
        + note(T(`Um ano antes: ${share(pulse.unemployment_before / 100)}`, `A year before: ${share(pulse.unemployment_before / 100)}`))}${
      pulse?.building == null ? "" : statRow("i-construction", "🧱", T(`Construir 1 m², ${monthName(pulse.month)}`, `Building 1 m², ${monthName(pulse.month)}`), pulse.building, whole ? null : n.pulse?.building, reais, null)
        + note(T(`Um ano antes: ${dollars(pulse.building_before)}`, `A year before: ${dollars(pulse.building_before)}`))}${
      j?.net == null ? "" : `<p class="stat-note" style="margin:6px 0 0">${esc(T(`Admissões menos desligamentos com carteira, de ${monthName(j.months[0])} a ${monthName(j.months[1])} (Novo Caged). Conta onde fica o empregador; não inclui trabalho informal nem servidores estatutários.`,
        `Hirings minus separations under a formal contract, ${monthName(j.months[0])} to ${monthName(j.months[1])} (Novo Caged). Counted where the employer is; informal work and tenured civil servants are not included.`))}</p>`}`,
  };
}
