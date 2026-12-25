// What is mined in a place, for the municipality, city, state and country panels and the City View: the royalties paid on it and the land
// that mines and garimpos take. Shape: the `mining` block of docs/DATA_CONTRACTS.md; a municipality passes a block of the same shape.
import { dollars, esc, fixed, int, money } from "../format.js";
import { T } from "../i18n.js";
import { statRow } from "./infoPanel.js";

const noData = () => T("sem dados", "no data");
const per = (a, b, k = 1) => (a == null || !(b > 0) ? null : (a / b) * k);
const reais = (x) => (x == null ? noData() : dollars(x));
/** Hectares per 100 km²: a trace is not zero. */
const share = (x) => (x == null ? noData() : x > 0 && x < 0.1 ? `<${fixed(0.1, 1)}` : fixed(x, x < 100 ? 1 : 0));
const ha = (x) => `${x > 0 && x < 10 ? fixed(x, 1) : int(x)} ha`;

/** {title, html} or null. m: {year, royalties, area_year, garimpo_ha, mined_ha}; area in km². */
export function miningSection(m, people, area, n) {
  if (!m || (m.royalties == null && m.garimpo_ha == null)) return null;
  const b = n.mining, whole = people === n.population, br = (x) => (whole ? null : x);
  const year = m.year ?? b?.year ?? "", seen = m.area_year ?? b?.area_year ?? "";
  const label = T("Garimpo, hectares por 100 km²", "Garimpo, hectares per 100 km²");
  const land = [m.garimpo_ha != null && T(`${ha(m.garimpo_ha)} de garimpo`, `${ha(m.garimpo_ha)} of garimpo`), m.mined_ha != null && T(`${ha(m.mined_ha)} de mina industrial`, `${ha(m.mined_ha)} of industrial mines`)].filter(Boolean).join(" · ");
  return {
    title: T("Mineração", "Mining"),
    html: `${statRow("l-royalties", "⛏️", T("Royalties por habitante", "Royalties per person"), per(m.royalties, people), br(per(b?.royalties, n.population)), reais, null)}
      <p class="stat-note">${m.royalties === 0 ? T(`Nenhum royalty de mineração pago em ${year}.`, `No mining royalty paid in ${year}.`) : m.royalties == null ? "" : T(`${money(m.royalties)} pagos em ${year}`, `${money(m.royalties)} paid in ${year}`)}</p>
      ${statRow("l-garimpo", "🟡", label, per(m.garimpo_ha, area, 100), br(per(b?.garimpo_ha, n.area_km2, 100)), share, null)}
      <p class="stat-note">${land}${land ? T(`, nas imagens de ${seen}`, `, in ${seen} images`) : ""}</p>
      <p class="stat-note" style="margin:6px 0 0">${esc(T("O royalty (CFEM) é o que as mineradoras pagam pelo que extraem, dividido entre município, estado e União; petróleo e gás ficam fora. A área de garimpo inclui o legal e o ilegal: a imagem não distingue.",
        "The royalty (CFEM) is what mining companies pay for what they extract, shared by the municipality, the state and the federal government; oil and gas are left out. The garimpo area includes legal and illegal sites: the image cannot tell them apart."))}</p>`,
  };
}
