// Public school scores (INEP's Ideb, 0 to 10) and the share of second-year pupils who can read, for the municipality, city and state panels and the City View.
import { esc, fixed, pct } from "../format.js";
import { T } from "../i18n.js";
import { statRow } from "./infoPanel.js";

const STAGES = [
  ["early", "Anos iniciais (1º ao 5º)", "Years 1 to 5"],
  ["late", "Anos finais (6º ao 9º)", "Years 6 to 9"],
  ["high", "Ensino médio", "Secondary school"],
];
const score = (x) => (x == null ? T("sem nota", "no score") : fixed(x, 1));

const percent = (x) => (x == null ? T("sem dados", "no data") : pct(x / 100, Number.isInteger(x) ? 0 : 1));

/**
 * Second-year pupils who read and write as expected, with the goal for 2030. INEP's figure is for the municipal schools in a
 * municipality and for all public schools in a state and Brazil, so only a state is called better or worse than Brazil.
 * c: {value, goal_2030}, 0 to 100.
 */
function literacyRow(c, n, kind) {
  const goal = c.goal_2030, met = goal != null && c.value >= goal, state = kind === "state", br = n.child_literacy?.value;
  const text = [
    state ? T("Escolas estaduais e municipais.", "State and municipal schools.") : T("Só escolas municipais.", "Municipal schools only."),
    c.value == null && (kind === "city" ? T("O INEP não publicou resultado para onde vive a maior parte dos moradores.", "INEP published no result for where most residents live.")
      : T("O INEP não publicou resultado.", "INEP published no result.")),
    !state && c.value != null && br != null && T("O número do Brasil inclui as estaduais.", "Brazil's figure includes state-run schools."),
    // INEP's goal stays at 80% for places already above it
    goal != null && (met ? T(`Meta: ficar em ${percent(goal)} ou mais até 2030.`, `Goal: stay at ${percent(goal)} or above until 2030.`) : T(`Meta para 2030: ${percent(goal)}.`, `Goal for 2030: ${percent(goal)}.`)),
  ].filter(Boolean).join(" ");
  return `${statRow("l-child_literacy", "✏️", T("Crianças alfabetizadas (2º ano)", "Children who can read (year 2)"), c.value, br, percent, state ? true : null)}<p class="stat-note">${esc(text)}</p>`;
}

/**
 * A panel section, or null when there is neither a score nor a literacy figure.
 * c: the place's child_literacy; s: {early, late, high} of the place; n: the nation; kind: "muni" | "city" (several municipalities) | "state".
 */
export function schoolSection(s, n, kind, c = null) {
  s ||= {};
  const scored = STAGES.some(([k]) => s[k] != null), literacy = c?.value != null || c?.goal_2030 != null;
  if (!scored && !literacy) return null;
  const notes = [
    T("Ideb: nota de 0 a 10 que junta a taxa de aprovação e as provas de português e matemática.", "Ideb: a score from 0 to 10 that combines the pass rate with Portuguese and mathematics tests."),
    kind === "city" && T("Média dos municípios da cidade, ponderada pela população: uma aproximação.", "Mean of the city's municipalities, weighted by population: an approximation."),
    kind === "state" && scored && T("No ensino médio, a nota do estado é a da rede estadual.", "For secondary school, the state's score is that of state-run schools."),
    STAGES.some(([k]) => s[k] == null) && T("Sem nota: o INEP não publicou resultado para esta etapa.", "No score: INEP published no result for this stage."),
  ].filter(Boolean);
  return {
    title: `${T("Escolas públicas", "Public schools")}${n.ideb?.year ? ` · Ideb ${esc(n.ideb.year)}` : ""}`,
    html: `${STAGES.map(([k, pt, en]) => statRow("l-ideb", "🏫", T(pt, en), s[k], n.ideb?.[k], score, true)).join("")}${c ? literacyRow(c, n, kind) : ""}
      <p class="stat-note" style="margin:6px 0 0">${notes.map(esc).join(" ")}</p>`,
  };
}
