// Health figures for the municipality, city and state panels and the City View: deaths under one year per 1,000 births,
// doctors per 1,000 residents and probable dengue cases per 100,000 residents a year.
import { esc, fixed, int } from "../format.js";
import { T } from "../i18n.js";
import { statRow } from "./infoPanel.js";
import { fewCases, fewNote } from "./safety.js";

const DENGUE = ["2024", "2025"];
const DOCTORS_WHEN = ["novembro de 2026", "November 2026"]; // the month of the CNES file (pipeline/sources/doctors.py)
const per = (n, d, k) => (n == null || !(d > 0) ? null : (n / d) * k);
const one = (x) => (x == null ? T("sem dados", "no data") : fixed(x, 1));
const whole = (x) => (x == null ? T("sem dados", "no data") : x > 0 && x < 1 ? fixed(x, 1) : int(x));

/** Yearly average of the cases; null when a year is unknown. */
const dengueMean = (h) => (DENGUE.every((y) => h?.dengue?.[y] != null) ? DENGUE.reduce((a, y) => a + h.dengue[y], 0) / DENGUE.length : null);

/**
 * A panel section, or null when the place has no figures.
 * h: {births, infant_deaths, doctors, dengue: {"2024", "2025"}} of the place; n: the nation;
 * extra: rows of the caller, shown after the doctors.
 */
export function healthSection(h, people, n, extra = "") {
  if (!h || [h.births, h.infant_deaths, h.doctors, h.dengue?.[2024], h.dengue?.[2025]].every((x) => x == null)) return null;
  const nh = n.health, few = fewCases(h.infant_deaths), y = nh?.years;
  const note = (html) => (html ? `<p class="stat-note">${html}</p>` : "");
  const cases = DENGUE.filter((k) => h.dengue?.[k] != null).map((k) => `${int(h.dengue[k])} ${T("em", "in")} ${k}`).join(" · ");
  return {
    title: T("Saúde", "Health"),
    html: `${statRow("l-infant_mortality", "👶", T("Mortes antes de 1 ano, por mil nascidos", "Deaths under one, per 1,000 births"), per(h.infant_deaths, h.births, 1000),
      few ? null : per(nh?.infant_deaths, nh?.births, 1000), one, false)}${
      note(h.infant_deaths == null ? "" : `${T(`${int(h.infant_deaths)} em três anos`, `${int(h.infant_deaths)} in three years`)}${few ? fewNote() : ""}`)}${
      statRow("l-doctors", "🩺", T("Médicos por mil habitantes", "Doctors per 1,000 people"), per(h.doctors, people, 1000), per(nh?.doctors, n.population, 1000), one, fewCases(h.doctors) ? null : true)}${extra}${
      statRow("l-dengue", "🦟", T("Dengue por 100 mil hab./ano", "Dengue per 100,000 a year"), per(dengueMean(h), people, 1e5), per(dengueMean(nh), n.population, 1e5), whole, false)}${
      note(cases && `${T("Casos prováveis", "Probable cases")}: ${cases}`)}
      <p class="stat-note" style="margin:6px 0 0">${esc([
      T(`Mortes e nascimentos${y ? ` de ${y[0]} a ${y[1]}` : ""} e casos de dengue contam onde a pessoa morava.`, `Deaths and births${y ? ` from ${y[0]} to ${y[1]}` : ""} and dengue cases count where the person lived.`),
      T(`Médicos (${DOCTORS_WHEN[0]}) contam onde atendem, cada um em um só município: cidades pequenas podem ter mais do que aparece.`, `Doctors (${DOCTORS_WHEN[1]}) count where they practise, each in one municipality only: small towns may have more than shown.`),
      T("2024 foi ano de epidemia de dengue, o que eleva a média.", "2024 was a dengue epidemic year, which raises the average."),
    ].join(" "))}</p>`,
  };
}
