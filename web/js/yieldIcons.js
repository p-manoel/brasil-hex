// The full-colour drawings of the yields, for the top bar, tiles and reports. On the map the yields keep the one-colour
// set of icons.js, which stays readable at 11 px. Original drawings in a 24x24 box; docs/ICONS.md lists the ids.
const g = (id, a, b) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;

export const YIELD_ART = {
  "c-food": g("cf1","#ffe27a","#dfa32c")+g("cf2","#a8d65a","#4f8a2b")+`<path d="M14.500 2.500c4 .5 6.500 3 6.500 6.500 0 4.500-5 9-10.500 11L8 14c.5-5.500 3-10 6.500-11.500Z" fill="url(#cf1)"/><path d="M11.500 8l7 5M10 11.500l5.500 4M13.500 5l6.500 4.500M13 16.500l3.500-10M16.500 14l3-7.500" stroke="#b97d1c" stroke-width=".8"/><path d="M11 21C5 22 2.500 17 3 11c3 1 4 2.500 4.500 4.500C9 13 11 12 14 12.500c.5 4-.5 7.500-3 8.500Z" fill="url(#cf2)"/>`,
  "c-production": g("cp1","#eef1f5","#8a919d")+g("cp2","#d9784a","#8c3d20")+`<path d="M11.500 9.500 9 12l9.500 9.500a1.700 1.700 0 0 0 2.500-2.500Z" fill="url(#cp2)"/><path d="M3 9.500 9.500 3l1.500.3 3.700 3.700-.4 1.800-5.200 5.200-1.800.4L3 10.500Z" fill="url(#cp1)" stroke="#4f5560" stroke-width=".6"/>`,
  "c-gold": g("cg1","#ffeb8f","#d99a1e")+`<circle cx="13.500" cy="13" r="8" fill="#a86f10"/><circle cx="11.500" cy="11.500" r="8.300" fill="url(#cg1)" stroke="#a86f10" stroke-width=".7"/><circle cx="11.500" cy="11.500" r="6" fill="none" stroke="#b97d1c" stroke-width=".9"/><path d="M11.500 7.500l1.100 2.700 2.900.2-2.200 1.900.7 2.800-2.500-1.500L9 15.100l.7-2.800-2.200-1.900 2.900-.2Z" fill="#b97d1c"/>`,
  "c-science": g("cs1","#7cc4ff","#2467c4")+`<path d="M9.500 3v5.500L4.500 17c-1.200 2.300 0 4.500 2.500 4.500h10c2.500 0 3.700-2.200 2.500-4.500l-5-8.500V3Z" fill="#dcecff" fill-opacity=".45" stroke="#dcecff" stroke-width="1.200"/><path d="M7.500 14h9l2 3.700c.6 1.300 0 2.400-1.500 2.400H7c-1.500 0-2.100-1.100-1.500-2.400Z" fill="url(#cs1)"/><path d="M8.500 2.700h7" stroke="#f2f7ff" stroke-width="1.800" stroke-linecap="round"/>`,
  "c-culture": g("cc1","#c3baff","#6250c8")+`<path d="M4 4c3.500 1.500 12.500 1.500 16 0 .5 9-2.500 16-8 17.500C6.500 20 3.500 13 4 4Z" fill="url(#cc1)" stroke="#41348f" stroke-width=".7"/><path d="M6.800 9.500c1.300-1.200 2.700-1.200 3.700 0M13.500 9.500c1-1.200 2.400-1.200 3.700 0M8 14c2.500 1.300 5.500 1.300 8 0-.8 3-2.300 4-4 4s-3.200-1-4-4Z" fill="#2a2068" stroke="#2a2068" stroke-width="1"/>`,
  "c-approval": g("ca1","#ffd257","#ee6a2c")+`<circle cx="12" cy="12" r="9.300" fill="url(#ca1)"/><path d="M6.500 9.800c.8-1.400 2.400-1.400 3.200 0M14.300 9.800c.8-1.400 2.400-1.400 3.200 0" stroke="#5e2410" stroke-width="1.500" fill="none" stroke-linecap="round"/><path d="M6.300 13h11.400c-.4 3.600-2.800 5.500-5.700 5.500S6.700 16.600 6.300 13Z" fill="#5e2410"/><path d="M7.500 13.700h9l-.4 1.500H7.900Z" fill="#fff"/>`,
  "c-support": g("cu1","#d9f5e8","#6fae93")+`<path d="M3 20h18v1.800H3ZM4.500 17.700h15v1.500h-15ZM5.500 10h2.400v7H5.500ZM10.800 10h2.400v7h-2.400ZM16.100 10h2.400v7h-2.400ZM12 2.500l9 5v1.700H3V7.500Z" fill="url(#cu1)"/>`,
  "c-people": g("ce1","#ffffff","#aab2c2")+`<circle cx="12" cy="7" r="3.500" fill="url(#ce1)"/><path d="M5.500 20c0-5 2.500-8 6.500-8s6.500 3 6.500 8Z" fill="url(#ce1)"/><circle cx="4.800" cy="9.300" r="2.200" fill="#8d96a8"/><circle cx="19.200" cy="9.300" r="2.200" fill="#8d96a8"/><path d="M1 18.500c0-4 1.600-6 4-6 .6 0 1 .1 1.500.3C4.800 14.500 4 16.500 4 18.500ZM23 18.500c0-4-1.600-6-4-6-.6 0-1 .1-1.500.3 1.700 1.700 2.500 3.700 2.500 5.700Z" fill="#8d96a8"/>`,
  "c-faith": g("ch1", "#fff0b8", "#f0932b") + g("ch2", "#fffaf0", "#c9bda0") + `<path d="M8 11.500h8V21H8Z" fill="url(#ch2)"/><path d="M8 13.500c1 1.800 2.200 1.200 2.500 0 .5 1.500 2 1.500 2.500 0 .6 1.200 2 1.400 3 0v-2H8Z" fill="#fff"/><path d="M12 1.500c2.600 3 3.600 4.700 3.600 6.300 0 2-1.600 3.200-3.600 3.200s-3.600-1.200-3.600-3.200c0-1.600 1-3.300 3.600-6.300Z" fill="url(#ch1)"/><path d="M5.500 21h13v1.500h-13Z" fill="#a8833f"/>`,
};

const OF = { population: "c-people" }; // stats whose id is not c-<key>
let serial = 0; // gradients need an id of their own in every copy: a hidden first copy must not take the others with it

/** Inline <svg> of a yield or national stat, or "" when it has no colour drawing. */
export function yieldIcon(key, size = 18) {
  const art = YIELD_ART[OF[key] || `c-${key}`];
  if (!art) return "";
  const n = ++serial;
  return `<svg class="icon yield-art" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${
    art.replace(/id="(\w+)"/g, `id="$1-${n}"`).replace(/url\(#(\w+)\)/g, `url(#$1-${n})`)}</svg>`;
}
