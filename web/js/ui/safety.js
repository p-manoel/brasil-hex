// Safety figures for the municipality, city and state panels. Killings, attempts and deaths of undetermined intent are
// three-year sums, shown as a yearly rate per 100,000 residents. Robbery, rape and killings by the police exist by state only.
import { esc, fixed, int } from "../format.js";
import { T } from "../i18n.js";
import { statRow } from "./infoPanel.js";

const FEW = 10; // under this many cases in three years, one more or one less moves the rate too much to compare
const YEARS = 3;
export const fewCases = (n) => n != null && n < FEW;
const rate = (n, people) => (n == null || !(people > 0) ? null : (n / people) * (1e5 / YEARS));
const one = (x) => (x == null ? T("sem dados", "no data") : fixed(x, 1));

/** s: {violent_deaths, attempted_killings, undetermined_deaths} of the place; n: the nation. */
function rows(s, people, n) {
  const row = (ic, fb, label, key, good) => {
    const few = fewCases(s[key]);
    const count = s[key] == null ? "" : `<p class="stat-note">${T(`${int(s[key])} em três anos`, `${int(s[key])} in three years`)}${
      few ? ` · <b>${T("poucos casos, taxa instável", "few cases, unstable rate")}</b>` : ""}</p>`;
    return statRow(ic, fb, label, rate(s[key], people), few ? null : rate(n.safety?.[key], n.population), one, good) + count;
  };
  return row("l-violent_deaths", "🕯️", T("Mortes violentas", "Violent deaths"), "violent_deaths", false)
    + row(null, "◆", T("Tentativas de homicídio", "Attempted homicides"), "attempted_killings", null)
    + row("l-undetermined_deaths", "❔", T("Intenção indeterminada", "Undetermined intent"), "undetermined_deaths", null);
}

/** Many deaths nobody classified: the violent deaths figure may then be too low. */
const warning = (s) => (s.undetermined_deaths >= FEW && s.undetermined_deaths >= s.violent_deaths / 2
  ? `<p class="gap-note"><b>${T("Leia com cautela.", "Read with care.")}</b> ${T(
    "Aqui há muitas mortes em que não se apurou se foi acidente, suicídio ou agressão. Parte delas pode ser homicídio e não aparece nas mortes violentas.",
    "Many deaths here were never established as accident, suicide or assault. Some may be homicides that are missing from the violent deaths figure.")}</p>` : "");

const CRIMES = [
  ["vehicle_robbery", "◆", ["Roubo de veículo", "Vehicle robbery"], false],
  ["cargo_robbery", "◆", ["Roubo de carga", "Cargo robbery"], false],
  ["rape", "◆", ["Estupro", "Rape"], null], // more reports can mean more trust in the police: no better or worse
  ["police_killings", "◆", ["Mortes causadas por policiais", "Killings by the police"], null],
];
function stateCrimes(c, n) {
  if (!c?.year) return "";
  return `<p class="stat-note" style="margin:10px 0 2px"><b>${T(`Só existem por estado · ${c.year}`, `Published by state only · ${c.year}`)}</b></p>${
    CRIMES.map(([k, fb, label, good]) => statRow(null, fb, T(...label), c[k]?.rate ?? null, c[k] ? n.crime?.[k]?.rate : null, one, good)).join("")}`;
}

/** A panel section, or null when the place has no figures. crime: the state's own block. */
export function safetySection(s, people, n, crime = null) {
  if (!s || s.violent_deaths == null) return null;
  const y = n.safety?.years, span = y ? T(`média de ${y[0]} a ${y[1]}`, `average of ${y[0]} to ${y[1]}`) : "";
  return {
    title: T("Segurança", "Safety"),
    html: `<p class="stat-note" style="margin-left:0">${esc(T(`Por 100 mil habitantes por ano, ${span}.`, `Per 100,000 residents per year, ${span}.`))}</p>${
      rows(s, people, n)}${warning(s)}${stateCrimes(crime, n)}
      <p class="stat-note" style="margin:6px 0 0">${T("Conta só o que foi registrado pela polícia ou pela saúde. Assalto na rua e agressão sem morte não têm dado nacional comparável.",
        "Counts only what the police or the health service recorded. Street robbery and non-fatal assault have no comparable national data.")}</p>`,
  };
}
