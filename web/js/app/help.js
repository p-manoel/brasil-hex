// Keyboard & mouse cheat-sheet.
import { icon } from "../ui/icon.js";
import { T } from "../i18n.js";

export const ORIGINAL = "https://karpathy.ai/usaciv/";

const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
const MOD = isMac ? "⌘" : "Ctrl";

const ROWS = [
  [T("Mover", "Move"), [
    [[T("Arrastar", "Drag"), "←↑→↓", "WASD"], T("Mover o mapa", "Pan the map")],
    [[T("Rolar", "Scroll"), "+", "–"], T("Aproximar e afastar", "Zoom in and out")],
    [[T("Clique duplo", "Double-click")], T("Aproximar num ponto", "Zoom in on a spot")],
    [[T("Dois dedos", "Two fingers")], T("Pinça para zoom, arraste para mover", "Pinch to zoom, drag to pan (touch)")],
    [[T("Toque duplo", "Double tap")], T("Aproximar num ponto (celular)", "Zoom in on a spot (touch)")],
    [[T("Minimapa", "Minimap")], T("Clique ou arraste para ir direto", "Click or drag to jump")],
  ]],
  [T("Explorar", "Explore"), [
    [[T("Clique na cidade", "Click a city")], T("Abrir a cidade", "Open the city screen")],
    [[T("Clique na terra", "Click land")], T("De perto, abre o município; de longe, o estado", "Close up opens the municipality, far out the state")],
    [["/", `${MOD} K`], T("Buscar cidade, município ou estado", "Search cities, towns and states")],
    [["L", "Shift L"], T("Próxima lente / anterior", "Next / previous lens")],
    [[T("Legenda", "Legend")], T("Passe ou arraste na escala para ver só aquela faixa", "Hover or drag the scale to show only that range")],
    [["R"], T("Mostrar ou esconder recursos", "Show or hide resources")],
  ]],
  [T("Painéis", "Panels"), [
    [["?"], T("Esta ajuda", "This help")],
    [["Esc"], T("Fechar ajuda, busca, Almanaque e, por fim, o painel", "Close help, search, Almanac, then the panel")],
  ]],
];

/** The credit every copy of this project carries. */
export const creditHtml = () => T(
  `Baseado em <a href="${ORIGINAL}" target="_blank" rel="noopener">usaciv</a>, de Andrej Karpathy (© 2026), código sob licença MIT. Adaptado para o Brasil; este projeto não é afiliado ao original.`,
  `Based on <a href="${ORIGINAL}" target="_blank" rel="noopener">usaciv</a> by Andrej Karpathy (© 2026), code under the MIT licence. Adapted to Brazil; this project is not affiliated with the original.`);

export function initHelp() {
  const modal = document.getElementById("help");
  if (!modal) return { open() {}, close() {}, get isOpen() { return false; } };
  const card = modal.querySelector(".help-card");
  let restore = null;
  card.innerHTML = `
    <button class="icon-btn help-close" data-close aria-label="${T("Fechar ajuda", "Close help")}">${icon("close", "✕", { size: 13 })}</button>
    <h2 id="help-title">${icon("help", "?", { size: 22 })}<span>${T("Controles", "Controls")}</span></h2>
    <div class="help-cols">${ROWS.map(([title, rows]) => `
      <section><h3>${title}</h3>${rows.map(([keys, what]) => `
        <div class="help-row"><span class="keys">${keys.map((k) => `<kbd>${k}</kbd>`).join("")}</span><span>${what}</span></div>`).join("")}
      </section>`).join("")}</div>
    <p class="help-foot">${T(`Todo número vem de dados públicos: as fontes estão no <b>Almanaque</b>. O link na barra de endereço sempre
      reabre esta mesma vista.`, `Every number traces back to public data: open the <b>Almanac</b> for sources. The link in the address bar always
      reopens this exact view.`)}<br>${creditHtml()}</p>`;

  const close = () => {
    if (modal.hidden) return;
    modal.hidden = true;
    if (restore && document.contains(restore)) restore.focus();
    restore = null;
  };
  modal.addEventListener("click", (e) => {
    if (e.target === modal || e.target.closest("[data-close]")) close();
  });
  modal.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    e.preventDefault(); // cycle through the close button and the credit link
    const f = [...card.querySelectorAll("button, a[href]")], k = f.indexOf(document.activeElement);
    f[(k + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
  });

  return {
    open() {
      if (!modal.hidden) return;
      restore = document.activeElement;
      modal.hidden = false;
      card.querySelector("[data-close]").focus();
    },
    close,
    toggle() { modal.hidden ? this.open() : close(); },
    get isOpen() { return !modal.hidden; },
  };
}
