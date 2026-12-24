// What the legend, the search and the panels say while munis.json and weights.json are on their way, or did not arrive.
import { T } from "../i18n.js";

/** "" once loaded; else a loading line, or an error with a button that main.js wires to a new download. */
export function munisStatus(munis) {
  if (!munis || munis.loaded) return "";
  if (!munis.failed) return `<span role="status">${T("Carregando os dados dos municípios…", "Loading municipal data…")}</span>`;
  return `<span role="alert">${T("Os dados dos municípios não carregaram.", "Municipal data did not load.")}</span>
    <button type="button" class="retry-btn" data-retry-munis>${T("Tentar de novo", "Try again")}</button>`;
}
