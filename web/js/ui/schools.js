// Public school scores (INEP's Ideb, 0 to 10) for the municipality, city and state panels and the City View.
import { esc, fixed } from "../format.js";
import { T } from "../i18n.js";
import { statRow } from "./infoPanel.js";

const STAGES = [
  ["early", "Anos iniciais (1º ao 5º)", "Years 1 to 5"],
  ["late", "Anos finais (6º ao 9º)", "Years 6 to 9"],
  ["high", "Ensino médio", "Secondary school"],
];
const score = (x) => (x == null ? T("sem nota", "no score") : fixed(x, 1));

/**
 * A panel section, or null when no stage has a score.
 * s: {early, late, high} of the place; n: the nation; kind: "muni" | "city" (several municipalities) | "state".
 */
export function schoolSection(s, n, kind) {
  if (!s || STAGES.every(([k]) => s[k] == null)) return null;
  const notes = [
    T("Nota de 0 a 10: junta a taxa de aprovação e as provas de português e matemática.", "Score from 0 to 10: it combines the pass rate with Portuguese and mathematics tests."),
    kind === "city" && T("Média dos municípios da cidade, ponderada pela população: uma aproximação.", "Mean of the city's municipalities, weighted by population: an approximation."),
    kind === "state" && T("No ensino médio, a nota do estado é a da rede estadual.", "For secondary school, the state's score is that of state-run schools."),
    STAGES.some(([k]) => s[k] == null) && T("Sem nota: o INEP não publicou resultado para esta etapa.", "No score: INEP published no result for this stage."),
  ].filter(Boolean);
  return {
    title: `${T("Escolas públicas", "Public schools")}${n.ideb?.year ? ` · Ideb ${esc(n.ideb.year)}` : ""}`,
    html: `${STAGES.map(([k, pt, en]) => statRow("l-ideb", "🏫", T(pt, en), s[k], n.ideb?.[k], score, true)).join("")}
      <p class="stat-note" style="margin:6px 0 0">${notes.map(esc).join(" ")}</p>`,
  };
}
