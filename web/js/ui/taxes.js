// Taxes collected in 2025, for the municipality, city and state panels and the City View, by who collects them:
// the state (ICMS, IPVA, ITCMD), the town hall (IPTU, ISS, ITBI) and the federal government.
import { dollars, esc, int, money } from "../format.js";
import { T } from "../i18n.js";
import { statRow } from "./infoPanel.js";

export const STATE_TAXES = ["icms", "ipva", "itcmd"], OWN_TAXES = ["iptu", "iss", "itbi"];
/** A state or town tax by its acronym; in English with what it is charged on. */
export const taxName = (k) => k.toUpperCase() + T("", ` (${{ icms: "sales", ipva: "vehicles", itcmd: "inheritance", iptu: "property", iss: "services", itbi: "property sales" }[k]})`);
/** Federal taxes in plain words, in the order the panels list them. */
export const federalName = (k) => ({
  prev: T("previdência", "social security"), ir: T("imposto de renda", "income tax"), cofins_pis: T("Cofins e PIS", "Cofins and PIS (revenue)"), csll: T("CSLL", "CSLL (profit)"),
  ipi: T("IPI", "IPI (industrial goods)"), import: T("imposto de importação", "import duty"), iof: T("IOF", "IOF (credit and currency)"), other: T("outros", "other"),
}[k]);

const add = (o, keys) => (!o || keys.some((k) => o[k] == null) ? null : keys.reduce((s, k) => s + o[k], 0));
const per = (x, people) => (x == null || !(people > 0) ? null : x / people);
const reais = (x) => (x == null ? T("sem dados", "no data") : dollars(x));
const note = (html) => (html ? `<p class="stat-note">${html}</p>` : "");
const list = (o, keys, name) => keys.map((k) => `${name(k)} ${money(o[k])}`).join(" · ");

/** Total of the town halls' own taxes, and per resident of the municipalities with usable accounts. */
export const ownTotal = (t) => add(t?.municipal, OWN_TAXES);
export const ownPer = (t) => per(ownTotal(t), t?.municipal?.population);

/**
 * A panel section, or null when nothing is known.
 * t: the `taxes` block of a city, state or nation (docs/DATA_CONTRACTS.md); a municipality passes one of the same shape.
 * n: the nation. kind: "state", "city" or "muni".
 */
export function taxSection(t, people, n, kind) {
  const own = ownTotal(t), federal = t?.federal?.total ?? null, nt = n.taxes;
  if (!t || (own == null && federal == null && !t.state)) return null;
  const [known, all] = t.municipal?.covers || [0, 0], parts = t.federal?.parts;
  const gaps = own == null ? (kind === "city" && all > 1 ? T("O Tesouro não tem contas de 2025 utilizáveis do município principal.", "The Treasury has no usable 2025 accounts of the main municipality.")
    : T("O Tesouro não tem contas de 2025 utilizáveis desta prefeitura: não foram entregues ou têm erro.", "The Treasury has no usable 2025 accounts of this town hall: not sent, or wrong."))
    : known < all ? T(`Conta ${int(known)} de ${int(all)} municípios; os outros não têm contas utilizáveis.`, `Counts ${int(known)} of ${int(all)} municipalities; the others have no usable accounts.`) : "";
  const state = t.state && `${statRow("l-icms", "🛒", T("ICMS por habitante", "ICMS per person"), per(t.state.icms, people), per(nt?.state?.icms, n.population), reais, null)}${
    note(`${T("Imposto do estado", "State tax")}: ${list(t.state, STATE_TAXES, taxName)}`)}`;
  return {
    title: T("Impostos arrecadados", "Taxes collected"),
    html: `${state || ""}${
      statRow("l-own_taxes", "🏠", T("Impostos municipais por habitante", "Municipal taxes per person"), ownPer(t), ownPer(nt), reais, null)}${
      note([own != null && list(t.municipal, OWN_TAXES, taxName), gaps].filter(Boolean).join(". "))}${
      statRow("l-federal_taxes", "🏛️", T("Tributos federais por habitante", "Federal taxes per person"), per(federal, people), per(nt?.federal?.total, n.population), reais, null)}${
      note(federal != null && `Total ${money(federal)}${parts ? `: ${esc(list(parts, Object.keys(parts), federalName))}` : ""}`)}
      <p class="stat-note" style="margin:6px 0 0">${esc([
      T(`Valores de ${nt?.year ?? 2025}, já sem restituições e sem o imposto dispensado por incentivos.`, `${nt?.year ?? 2025} amounts, net of refunds and of tax waived by incentives.`),
      T("O tributo federal conta onde foi pago, em geral a sede da empresa, e não onde ela produz ou vende.", "Federal tax counts where it was paid, usually the company's head office, not where it produces or sells."),
      kind !== "state" && T("O ICMS é do governo do estado e não tem valor por município.", "ICMS (sales tax) belongs to the state government and has no municipal figure."),
    ].filter(Boolean).join(" "))}</p>`,
  };
}
