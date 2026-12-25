// The border strip and the armed forces in a place, for the municipality, city, state and country panels and the City View.
// Shape: the `defence` block of docs/DATA_CONTRACTS.md. A municipality has only its category and how many units: {category, units}.
import { esc, int } from "../format.js";
import { T } from "../i18n.js";
import { icon } from "./icon.js";

const line = (label, value) => `<div class="stat-row"><span class="sl">${icon("l-defence", "🛡️", { size: 14 })}${esc(label)}</span><span><b>${esc(value)}</b></span></div>`;
const FORCES = [["army", "Exército", "Army"], ["navy", "Marinha", "Navy"], ["air", "Aeronáutica", "Air Force"]];
const STRIP = () => T("A faixa vai até 150 km da fronteira. Nela, vender terras a estrangeiros, abrir estradas e minerar exige aval federal.",
  "The strip goes 150 km in from the border. Inside it, selling land to foreigners, opening roads and mining need federal consent.");
const LIST = () => T("Unidades militares: lista parcial do Ministério da Defesa, de 2020, com 218 unidades. Quem não está nela pode ter quartel.",
  "Military units: a partial list of the Ministry of Defence, 2020, with 218 units. A place that is not on it may have a barracks.");

/** {title, html} or null. d: the block of a city, a state or Brazil; or {category, units} of a municipality (categories: DEFENCE_CATS in pipeline/build/lenses.py). */
export function defenceSection(d) {
  if (!d) return null;
  const rows = [], muni = d.category !== undefined;
  const strip = muni ? d.category >= 2 : d.border > 0, twins = muni ? d.category === 4 : d.twin > 0;
  if (muni && strip) rows.push(line(T("Faixa de fronteira", "Border strip"), twins ? T("sim, cidade gêmea", "yes, twin city") : T("sim", "yes")));
  if (!muni && strip) {
    rows.push(line(T("Municípios na faixa de fronteira", "Municipalities in the border strip"), T(`${int(d.border)} de ${int(d.munis)}`, `${int(d.border)} of ${int(d.munis)}`)));
    if (d.border_line) rows.push(line(T("Encostam em outro país", "Touch another country"), int(d.border_line)));
    if (d.twin) rows.push(line(T("Cidades gêmeas", "Twin cities"), int(d.twin)));
  }
  if (d.units > 0) {
    const by = d.by_force && FORCES.filter(([k]) => d.by_force[k]).map(([k, pt, en]) => `${T(pt, en)} ${int(d.by_force[k])}`).join(" · ");
    rows.push(line(T("Unidades militares na lista", "Military units on the list"), int(d.units)), by ? `<p class="stat-note">${esc(by)}</p>` : "");
  }
  if (!rows.length) return null;
  const notes = [strip && STRIP(), twins && T("Cidade gêmea é a que forma uma área só com a cidade do outro lado.", "A twin city forms a single town with the one across the border."), d.units > 0 && LIST()];
  return { title: T("Defesa e fronteiras", "Defence and borders"), html: `${rows.join("")}<p class="stat-note" style="margin:6px 0 0">${esc(notes.filter(Boolean).join(" "))}</p>` };
}
