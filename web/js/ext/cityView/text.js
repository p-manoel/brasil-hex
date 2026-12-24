// Small shared pieces of the City View's text: "sem dados", names from data files, source lines, plain-words tiers.
import { T, tx } from "../../i18n.js";
import { esc, fixed, pct } from "../../format.js";

export const noData = () => T("sem dados", "no data");
/** fmt(v), or "sem dados" for an unknown value (never 0). */
export const val = (v, fmt) => (v == null || Number.isNaN(v) ? noData() : fmt(v));
/** A ratio such as a location quotient: "2,4×". */
export const times = (x, d = 1) => `${fixed(x, d)}×`;
/** A share that may be tiny: "<0,1%". */
export const share = (x, d = 1) => (x != null && x > 0 && x < 10 ** -(d + 2) ? `<${pct(10 ** -(d + 2), d)}` : pct(x, d));

/** A data-file entry that is either a string or {name|label|title, …_en}. */
export function nameOf(entry, fallback = "") {
  if (entry == null) return fallback;
  if (typeof entry === "string") return entry;
  return tx(entry, "name") ?? tx(entry, "label") ?? tx(entry, "title") ?? fallback;
}

export const source = (text) => `<p class="cv-src"><span>${T("Fonte", "Source")}:</span> ${esc(text)}</p>`;

// REGIC 2018 levels in plain words.
const TIERS = {
  "1A": [["Grande metrópole nacional", "Great national metropolis"], ["o maior alcance do país", "the widest reach in the country"]],
  "1B": [["Metrópole nacional", "National metropolis"], ["influência em todo o país", "reaches the whole country"]],
  "1C": [["Metrópole", "Metropolis"], ["comanda uma grande região do país", "leads a large part of the country"]],
  2: [["Capital regional", "Regional capital"], ["referência para muitas cidades ao redor", "the reference for many cities around it"]],
  3: [["Centro sub-regional", "Sub-regional centre"], ["atende as cidades vizinhas", "serves the neighbouring towns"]],
  4: [["Centro de zona", "Zone centre"], ["atende poucos municípios próximos", "serves a few nearby municipalities"]],
  5: [["Centro local", "Local centre"], ["influência restrita ao próprio município", "little reach beyond itself"]],
};
export function tierWords(tier) {
  const t = TIERS[tier] || TIERS[String(tier || "")[0]];
  return t ? { name: T(...t[0]), about: T(...t[1]) } : null;
}
