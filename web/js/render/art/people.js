// Citizen figures: little strategy-game person icons for the City View's citizen rows (citizens.json), in one shared
// drawing language so canvas and HTML (SVG) look identical. All original art.
//
// Every figure is a list of shapes in a 24×24 box (ground line at y ≈ 23): {d: SVG path, fill: role|colour,
// stroke?: role|colour, w?: stroke width, ink?: true = gets the dark outline}. Roles resolve per figure and variant:
// skin, hair, cloth (the category colour), accent, light, dark, metal, gold.
//
//   CITIZEN_KINDS                          every kind id with its label and category colour
//   citizenKind(keyOrIcon) → kind | null   accepts citizens.json keys (manager, bus, edu0, …) and icon ids
//                                          (c-manager, c-bus, c-edu0, …); ids are listed in docs/ICONS.md
//   drawCitizen(ctx, kind, x, y, size, opts)   canvas, centred at (x, y), `size` user units tall; sprite-cached
//   citizenSVG(kind, opts) → "<svg …>"       the same figure as an inline SVG string (for HTML)
//   opts: {variant = 0 (hair colour and a slight clothing shade, any integer: never the skin), dim = false (greyed, for
//          a figure that is "not there"), disk = null | colour (a round backing), title = "" (SVG only: accessible
//          name), shadow = true}
// Every figure has the same neutral, stylised skin tone (SKIN): the citizen rows describe occupations, ages, journeys,
// schooling, never race, so figures must not suggest one. Do not vary it by position in a row.
import { bucketPx, deviceScale, getSprite, drawSprite } from "./sprites.js";
import { T } from "../../i18n.js";

const f = (n) => +n.toFixed(2);
const circle = (cx, cy, r) => `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
const rrect = (x, y, w, h, r) =>
  `M${f(x + r)} ${f(y)}H${f(x + w - r)}a${r} ${r} 0 0 1 ${r} ${r}V${f(y + h - r)}a${r} ${r} 0 0 1 ${-r} ${r}H${f(x + r)}a${r} ${r} 0 0 1 ${-r} ${-r}V${f(y + r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
const ellipse = (cx, cy, rx, ry) => `M${f(cx - rx)} ${f(cy)}a${f(rx)} ${f(ry)} 0 1 0 ${f(2 * rx)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-2 * rx)} 0Z`;

const SKIN = "#d9a982"; // one neutral tone for every figure (see the header)
const HAIR = ["#2a1d14", "#5a3a22", "#1c1a18", "#8a5a2a", "#3a2a1c", "#c9a060"];
const CLOTH_SHADE = [0, -0.1, 0.08, -0.05, 0.12]; // variant → a slight darken (−) / lighten (+) of the category colour

function shade(hex, amt) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || "");
  if (!m || !amt) return hex;
  const n = parseInt(m[1], 16);
  const ch = (v) => Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt);
  const r = ch(n >> 16), g = ch((n >> 8) & 255), b = ch(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
const INK = "rgba(28,20,12,.92)";

// --- body parts ---------------------------------------------------------------------------------------------------

const HEAD = (cx = 12, cy = 6.9, r = 3.5) => ({ d: circle(cx, cy, r), fill: "skin", ink: true });
const BODY = "M4.8 23V18.4C4.8 14.1 7.9 11.4 12 11.4S19.2 14.1 19.2 18.4V23Z";
const body = (fill = "cloth") => ({ d: BODY, fill, ink: true });
const HAIR_SHORT = { d: "M8.5 6.6c0-2.6 1.6-4 3.5-4s3.5 1.4 3.5 4c-.8-1-2-1.6-3.5-1.6S9.3 5.6 8.5 6.6Z", fill: "hair" };
const HAIR_LONG = { d: "M8.3 7.2c-.2-3 1.4-4.7 3.7-4.7s3.9 1.7 3.7 4.7l.4 3.8-1.6-.4-.2-3.6c-.8-.9-2-1.4-2.3-1.6-.6.8-2.1 1.4-3.3 1.6l-.2 3.6-1.6.4Z", fill: "hair" };
const HAIR_GREY = { d: "M8.4 7.4c-.3-3 1.6-4.8 3.6-4.8s3.9 1.8 3.6 4.8c-.5-.6-.8-1.6-1-2.2-1.4.6-3.8.6-5.2 0-.2.6-.5 1.6-1 2.2Z", fill: "#e6e2da" };

const person = (extra = {}) => {
  const hair = extra.hair === "long" ? HAIR_LONG : extra.hair === "grey" ? HAIR_GREY : extra.hair === "none" ? null : HAIR_SHORT;
  return [...(extra.back || []), body(extra.cloth || "cloth"), ...(extra.torso || []), HEAD(), ...(hair ? [hair] : []), ...(extra.head || []), ...(extra.front || [])];
};

// --- the figures --------------------------------------------------------------------------------------------------

/** kind → {label, row, cloth, accent, shapes(variant)} */
export const CITIZEN_KINDS = {
  // workforce: occupation groups (SIDRA 10264)
  manager: {
    label: T("Direção e gerência", "Directors & managers"), row: "workforce", cloth: "#2c3e66", accent: "#c0392b",
    shapes: () => person({
      torso: [
        { d: "M9.7 11.8L12 16.4l2.3-4.6Z", fill: "#f4f1ea" },
        { d: "M11.4 12.6h1.2l.6 3.6-1.2 1.6-1.2-1.6Z", fill: "accent" },
      ],
      front: [
        { d: rrect(14.6, 17.6, 6.4, 4.6, 0.7), fill: "#7a4a24", ink: true },
        { d: "M16.4 17.6v-1a1 1 0 0 1 1-1h1.2a1 1 0 0 1 1 1v1", fill: "none", stroke: "#3a2412", w: 0.9 },
      ],
    }),
  },
  professional: {
    label: T("Profissionais das ciências e intelectuais", "Science & intellectual professionals"), row: "workforce", cloth: "#6a4c9c", accent: "#f4efe2",
    shapes: () => person({
      hair: "long",
      front: [
        { d: "M6.6 16.6l5.4 1.2 5.4-1.2v5.4l-5.4 1.2-5.4-1.2Z", fill: "accent", ink: true },
        { d: "M12 17.8v5.2", fill: "none", stroke: "#8a7a5a", w: 0.8 },
      ],
    }),
  },
  technician: {
    label: T("Técnicos de nível médio", "Technicians"), row: "workforce", cloth: "#2f7f86", accent: "#f2d27a",
    shapes: () => person({
      torso: [{ d: "M12 14.2l.9 1.1 1.4-.2-.4 1.4 1 1-1.4.4-.2 1.4-1.3-.7-1.3.7-.2-1.4-1.4-.4 1-1-.4-1.4 1.4.2Z", fill: "accent" }],
      head: [{ d: `${circle(10.3, 7.2, 1.25)}${circle(13.7, 7.2, 1.25)}M11.55 7.2h.9`, fill: "none", stroke: "#1c1a18", w: 0.8 }],
    }),
  },
  clerk: {
    label: T("Apoio administrativo", "Administrative support"), row: "workforce", cloth: "#3f7a4a", accent: "#7ec85a",
    shapes: () => person({
      torso: [{ d: "M10.2 11.8L12 15l1.8-3.2Z", fill: "#f4f1ea" }],
      head: [{ d: "M7.6 5.6h8.8l1.4 1.6H6.2Z", fill: "accent", ink: true }],
      front: [
        { d: rrect(13.6, 15.2, 5.2, 6.8, 0.6), fill: "#d8c08a", ink: true },
        { d: "M15 17.4h2.4M15 18.8h2.4M15 20.2h1.6", fill: "none", stroke: "#6a5a3a", w: 0.7 },
        { d: rrect(15.2, 14.6, 2, 1.2, 0.3), fill: "#8a8f96" },
      ],
    }),
  },
  service: {
    label: T("Serviços e vendas", "Services & sales"), row: "workforce", cloth: "#9a3a3a", accent: "#f6f4ee",
    shapes: () => person({
      torso: [
        { d: "M9.4 15.2h5.2l.8 7.8H8.6Z", fill: "accent", ink: true },
        { d: "M9.4 15.4l-2.4-1.6M14.6 15.4l2.4-1.6", fill: "none", stroke: "accent", w: 0.8 },
      ],
      head: [{ d: "M8.4 5.6a2.1 2.1 0 0 1 1.4-3.6 2.4 2.4 0 0 1 4.4 0 2.1 2.1 0 0 1 1.4 3.6v1.2H8.4Z", fill: "accent", ink: true }],
    }),
  },
  farmer: {
    label: T("Agropecuária, floresta e pesca", "Farming, forestry & fishing"), row: "workforce", cloth: "#b5483a", accent: "#e0c36a",
    shapes: () => person({
      torso: [{ d: "M8.4 15.6h7.2V23H8.4Z M9.4 12.4v3.2M14.6 12.4v3.2", fill: "#3d6aa8", stroke: "#3d6aa8", w: 1.2 }],
      head: [
        { d: "M3.8 6.4q8.2-2.6 16.4 0l-.2 1.1H4Z", fill: "accent", ink: true },
        { d: "M8.6 6c.4-3.2 1.6-4 3.4-4s3 .8 3.4 4Z", fill: "accent", ink: true },
      ],
      front: [
        { d: "M18.8 23V12.6", fill: "none", stroke: "#b8902e", w: 0.9 },
        { d: `${ellipse(18.8, 12.2, 0.7, 1.4)}${ellipse(18.1, 14, 0.6, 1.1)}${ellipse(19.5, 14, 0.6, 1.1)}`, fill: "accent", ink: true },
      ],
    }),
  },
  builder: {
    label: T("Construção e ofícios", "Construction & crafts"), row: "workforce", cloth: "#e8792b", accent: "#f2c230",
    shapes: () => person({
      torso: [
        { d: "M5.6 18.6h12.8", fill: "none", stroke: "#f6f0d0", w: 1.1 },
        { d: "M9.4 12v11M14.6 12v11", fill: "none", stroke: "#f6f0d0", w: 1.1 },
      ],
      head: [
        { d: "M8 6.2a4 4 0 0 1 8 0Z", fill: "accent", ink: true },
        { d: "M6.8 6.2h10.4v1.2H6.8Z", fill: "accent", ink: true },
      ],
    }),
  },
  operator: {
    label: T("Operadores de máquinas", "Plant & machine operators"), row: "workforce", cloth: "#44658f", accent: "#9aa3ad",
    shapes: () => person({
      head: [{ d: "M8.2 5.8c.4-2.4 2-3.4 3.8-3.4s3.4 1 3.8 3.4l1.8.6v.8H8.2Z", fill: "#5a5a5e", ink: true }],
      front: [
        { d: "M16.2 21.6l3.2-6.2", fill: "none", stroke: "accent", w: 1.6 },
        { d: "M18.6 13.4a2 2 0 1 0 2.4 3l-1-.2-.4-1.2.8-.8Z", fill: "accent", ink: true },
      ],
    }),
  },
  elementary: {
    label: T("Ocupações elementares", "Elementary occupations"), row: "workforce", cloth: "#7a6a58", accent: "#e0c36a",
    shapes: () => person({
      head: [{ d: "M8.2 5.8c.2-2.400 1.8-3.600 3.8-3.6s3.6 1.200 3.8 3.6Z", fill: "#4a86a8", ink: true }],
      front: [
        { d: "M18.200 10.600V19", fill: "none", stroke: "#8a5a2a", w: 1.2 },
        { d: "M15.800 23l1-4.400h2.800l1 4.400Z", fill: "accent", ink: true },
      ],
    }),
  },
  military: {
    label: T("Militares e policiais", "Military & police"), row: "workforce", cloth: "#4f5e36", accent: "#d8c27a",
    shapes: () => person({
      torso: [{ d: "M12 14.400l.9 1.900 2.100.200-1.600 1.400.5 2-1.900-1.100-1.9 1.1.5-2-1.6-1.400 2.100-.2Z", fill: "accent" }],
      head: [{ d: "M8 6c0-2.800 1.8-4.200 4-4.2s4 1.400 4 4.2l1 .8H7Z", fill: "#3a4628", ink: true }],
    }),
  },

  // age (SIDRA 9514)
  child: {
    label: T("Crianças (0 a 17)", "Children (0-17)"), row: "age", cloth: "#e0a33a", accent: "#f4efe2",
    shapes: () => [
      { d: "M7.4 23v-3.6c0-2.8 2-4.8 4.6-4.8s4.6 2 4.6 4.8V23Z", fill: "cloth", ink: true },
      HEAD(12, 11, 3.4),
      { d: "M8.8 10.4c0-2.4 1.4-3.4 3.2-3.4s3.2 1 3.2 3.4c-.8-.8-1.8-1.2-3.2-1.2s-2.4.4-3.2 1.2Z", fill: "hair" },
    ],
  },
  young: {
    label: T("Jovens (18 a 34)", "Young adults (18-34)"), row: "age", cloth: "#4f8fcf", accent: "#2a4a6a",
    shapes: () => person({
      hair: "long",
      back: [{ d: rrect(14.4, 13.2, 5.6, 7.4, 1.4), fill: "accent", ink: true }],
      torso: [{ d: "M9.6 12.2c.6 2.4 1.4 3.4 2.4 3.4s1.8-1 2.4-3.4", fill: "none", stroke: "#2a4a6a", w: 0.9 }],
    }),
  },
  midlife: {
    label: T("Adultos (35 a 64)", "Adults (35-64)"), row: "age", cloth: "#7a6a52", accent: "#f4f1ea",
    shapes: () => person({ torso: [{ d: "M10 11.8L12 15.4l2-3.6Z", fill: "accent" }, { d: "M12 15.4V23", fill: "none", stroke: "#5a4c3a", w: 0.8 }] }),
  },
  elder: {
    label: T("Idosos (65+)", "Elders (65+)"), row: "age", cloth: "#8a8f9a", accent: "#7a4a24",
    shapes: () => person({
      hair: "grey",
      front: [{ d: "M18.4 23v-8.2c0-1.2 1.6-1.2 1.6 0", fill: "none", stroke: "accent", w: 1.4 }],
    }),
  },

  // commute: means of transport (SIDRA 10332)
  car: {
    label: T("Automóvel", "Car"), row: "commute", cloth: "#c8483a", accent: "#bfe0f2",
    shapes: () => car(),
  },
  motorcycle: {
    label: T("Motocicleta", "Motorcycle"), row: "commute", cloth: "#d0703a", accent: "#2a2a2e",
    shapes: () => [
      { d: `${circle(4.8, 18.6, 3.6)}${circle(19.2, 18.6, 3.6)}`, fill: "#2a2a2e", ink: true },
      { d: `${circle(4.8, 18.6, 1.3)}${circle(19.2, 18.6, 1.3)}`, fill: "#b9bec6" },
      { d: "M19.200 18.600L15.8 10.800M14.4 10.800h2.800", fill: "none", stroke: "#9aa3ad", w: 1.4 },
      { d: "M4.800 18.400L6.400 14.200h5l1.6-1.800 3.4.6 1.200 3-3.6 3.400H8.600Z", fill: "cloth", ink: true },
      { d: "M8.200 14.200l1-6.200 3.400-.6 3.200 3.4-1 1.400-2.6-1.800-.2 3.800 1.800 3.6h-2.2L10 14.800Z", fill: "#3a4a6a", ink: true },
      HEAD(11.8, 4.6, 2.8),
      { d: "M8.800 4.800c0-2.400 1.3-3.600 3-3.6s3.200 1.200 3.200 3Z", fill: "cloth", ink: true },
    ],
  },
  bus: {
    label: T("Ônibus", "Bus"), row: "commute", cloth: "#2f8f6a", accent: "#bfe0f2",
    shapes: () => [
      { d: rrect(1.6, 6.4, 20.8, 13.4, 2.2), fill: "cloth", ink: true },
      { d: `${rrect(3.2, 8.4, 4.2, 4.4, 0.6)}${rrect(8.4, 8.4, 4.2, 4.4, 0.6)}${rrect(13.6, 8.4, 4.2, 4.4, 0.6)}`, fill: "accent" },
      { d: rrect(18.8, 8.4, 2.4, 9.6, 0.4), fill: "#e8f2f6", ink: true },
      { d: `${circle(5.3, 11.6, 1.2)}${circle(10.5, 11.2, 1.2)}${circle(15.7, 11.6, 1.2)}`, fill: "skin" },
      { d: "M1.600 15.200h17.2", fill: "none", stroke: "#f2d27a", w: 1 },
      { d: `${circle(6.2, 20.2, 2.4)}${circle(17.2, 20.2, 2.4)}`, fill: "#2a2a2e", ink: true },
    ],
  },
  rail: {
    label: T("Metrô ou trem", "Metro or train"), row: "commute", cloth: "#3a6ab0", accent: "#bfe0f2",
    shapes: () => [
      { d: "M7.400 19.600L4.600 23M16.600 19.600L19.400 23M6 21.400h12", fill: "none", stroke: "#8a8f96", w: 1.3 },
      { d: "M4.4 18V7c0-3.600 2.800-5.400 7.6-5.4S19.600 3.400 19.600 7v11c0 1.200-.8 2-2 2H6.400c-1.200 0-2-.8-2-2Z", fill: "cloth", ink: true },
      { d: rrect(6.2, 6, 11.6, 6.4, 1.2), fill: "accent", ink: true },
      { d: "M12 6v6.4", fill: "none", stroke: "cloth", w: 0.9 },
      { d: `${circle(8.2, 16.2, 1.5)}${circle(15.8, 16.2, 1.5)}`, fill: "#f6e8a0", ink: true },
      { d: rrect(9.2, 3, 5.6, 1.8, 0.6), fill: "#22262e" },
    ],
  },
  bicycle: {
    label: T("Bicicleta", "Bicycle"), row: "commute", cloth: "#8a4ab0", accent: "#2a2a2e",
    shapes: () => [
      { d: `${circle(5.4, 18.4, 4)}${circle(18.6, 18.4, 4)}`, fill: "#d8d4c8", stroke: "accent", w: 1.6 },
      { d: "M5.400 18.400l4.4-6h6l2.8 6M9.800 12.400l3 6 3-6M8.600 11h2.600M15.800 12.400l-1-2.4", fill: "none", stroke: "#3a3a42", w: 1.3 },
      { d: "M9.600 10.800c.4-3.400 2-5 4-5l1.800 1 2 3.8-1.600.8-2-3-.8 3.6Z", fill: "cloth", ink: true },
      HEAD(15.2, 3.6, 2.6),
    ],
  },
  walk: {
    label: T("A pé", "On foot"), row: "commute", cloth: "#7a8a3a", accent: "#4a3a2a",
    shapes: () => [
      { d: "M10.6 17.6l-3.4 5.2M13.2 17.6l3.6 5", fill: "none", stroke: "accent", w: 2.2 },
      { d: "M8.4 18.4c-.2-4.6 1.2-7.4 3.8-7.4s4 2.8 3.6 7.4Z", fill: "cloth", ink: true },
      { d: "M9.2 13.4l-3 3.6M15 13.4l2.8 3.2", fill: "none", stroke: "cloth", w: 1.8 },
      HEAD(12.2, 6.9, 3.4),
      { ...HAIR_SHORT },
    ],
  },
  van: {
    label: T("Van ou kombi", "Van or minibus"), row: "commute", cloth: "#d8d4c8", accent: "#bfe0f2",
    shapes: () => [
      { d: "M2 19V9c0-1.600 1-2.600 2.600-2.6H15l6.2 6.400c.5.5.8 1.200.8 2V19Z", fill: "cloth", ink: true },
      { d: `${rrect(3.8, 8.4, 4.6, 4.4, 0.6)}${rrect(9.6, 8.4, 4.4, 4.4, 0.6)}M15.2 8.4l4 4.400h-4Z`, fill: "accent", ink: true },
      { d: "M2 15.600h20", fill: "none", stroke: "#c8483a", w: 1.4 },
      { d: `${circle(6.6, 19.4, 2.4)}${circle(17.2, 19.4, 2.4)}`, fill: "#2a2a2e", ink: true },
    ],
  },
  taxi: {
    label: T("Táxi ou aplicativo", "Taxi or ride app"), row: "commute", cloth: "#e8b820", accent: "#bfe0f2",
    shapes: () => [...car(), { d: rrect(9.4, 5.2, 5.2, 3.4, 0.6), fill: "#22262e", ink: true }],
  },
  boat: {
    label: T("Embarcação", "Boat"), row: "commute", cloth: "#a85a32", accent: "#f4efe2",
    shapes: () => [
      { d: "M5 8.600h11V15H5Z", fill: "accent", ink: true },
      { d: "M3.600 6.400h13.8v2.4H3.600Z", fill: "#3a78a8", ink: true },
      { d: `${circle(8, 12, 1.4)}${circle(12.6, 12, 1.4)}`, fill: "skin" },
      { d: "M1.200 14.600h21.6l-3.4 5.6H4.8Z", fill: "cloth", ink: true },
      { d: "M1.200 21.800q2.700-1.800 5.4 0t5.4 0 5.4 0 5.4 0", fill: "none", stroke: "#4f8fcf", w: 1.6 },
    ],
  },
  other: {
    label: T("Outro meio", "Other means"), row: "commute", cloth: "#8a8f9a", accent: "#f4f1ea",
    shapes: () => [
      { d: circle(12, 12.4, 9.6), fill: "cloth", ink: true },
      { d: `${circle(7, 12.4, 1.8)}${circle(12, 12.4, 1.8)}${circle(17, 12.4, 1.8)}`, fill: "accent" },
    ],
  },
  home: {
    label: T("Em casa", "At home"), row: "commute", cloth: "#8a5a3a", accent: "#bfe0f2",
    shapes: () => [
      { d: "M2 12.4L12 3.4l10 9V23H2Z", fill: "#e8dcc4", ink: true },
      { d: "M1.2 12.8L12 3l10.8 9.8-1.2 1.2L12 5.4 2.4 14Z", fill: "cloth", ink: true },
      { d: rrect(6, 13, 12, 8.4, 0.6), fill: "accent", ink: true },
      { d: circle(12, 15.8, 1.7), fill: "skin" },
      { d: "M9.2 21.4c.2-2 1.2-3.2 2.8-3.2s2.6 1.2 2.8 3.2Z", fill: "#3a78a8" },
      { d: rrect(10, 19.6, 4, 1.8, 0.3), fill: "#5a5a62" },
    ],
  },

  // education (SIDRA 10061), adults 25+
  edu0: {
    label: T("Sem instrução ou fundamental incompleto", "No schooling or incomplete primary"), row: "education", cloth: "#8a7a64", accent: "#c9b99a",
    shapes: () => person(),
  },
  edu1: {
    label: T("Fundamental completo ou médio incompleto", "Primary complete"), row: "education", cloth: "#5a6a9a", accent: "#c0392b",
    shapes: () => person({
      front: [
        { d: rrect(13.8, 18.4, 6.6, 1.8, 0.3), fill: "accent", ink: true },
        { d: rrect(14.2, 16.6, 6, 1.8, 0.3), fill: "#3a78a8", ink: true },
        { d: rrect(13.6, 20.2, 7, 1.8, 0.3), fill: "#e0a33a", ink: true },
      ],
    }),
  },
  edu2: {
    label: T("Médio completo ou superior incompleto", "Secondary complete"), row: "education", cloth: "#4a7a9a", accent: "#f4efe2",
    shapes: () => person({
      front: [
        { d: "M14.2 19.8l5.6-3.2 1 1.6-5.6 3.2Z", fill: "accent", ink: true },
        { d: "M16.6 19.4l.6 1", fill: "none", stroke: "#c0392b", w: 1.2 },
      ],
    }),
  },
  edu3: {
    // a coloured gown (not black) with a light collar, and a small cap set high, so the face stays clear at 20 px
    label: T("Superior completo", "Higher degree"), row: "education", cloth: "#2f4f8f", accent: "#f2d27a",
    shapes: () => person({
      torso: [{ d: "M10.2 10.9l1.8 2.3 1.8-2.3-.6-.3-1.2 1.4-1.2-1.4Z", fill: "#f2ead6", ink: true }],
      head: mortar(false, "#24365e"),
    }),
  },
};

function mortar(tassel, col = "#24365e") {
  // a flat board and a shallow band above the brow: the head (top at y 3.4) shows its face below y ≈ 5
  return [
    { d: "M8.4 4.6v-1.2h7.2v1.2c-1 .6-2.2.9-3.6.9s-2.6-.3-3.6-.9Z", fill: col, ink: true },
    { d: "M12 0.6l6.6 1.9-6.6 1.9-6.6-1.9Z", fill: col, ink: true },
    { d: tassel ? "M12 2.5l5.4.9v3.6" : "M12 2.5l4.8.8v3", fill: "none", stroke: "accent", w: 0.9 },
    { d: circle(tassel ? 17.4 : 16.8, tassel ? 7.4 : 6.6, 0.7), fill: "accent" },
  ];
}

function car() {
  return [
    { d: "M1.6 19.2v-3.4c0-1.2.8-2 2-2.2l2.6-.4 2.4-4.4c.4-.8 1.2-1.2 2-1.2h5.2c.8 0 1.6.4 2.1 1.1l3 4.4 1.5.4c.9.3 1.5 1.1 1.5 2v3.7Z", fill: "cloth", ink: true },
    { d: "M7.6 13.2l1.8-3.4c.2-.4.6-.6 1-.6h5.4c.4 0 .8.2 1 .5l2.2 3.5Z", fill: "accent" },
    { d: circle(13.2, 11, 1.7), fill: "skin" },
    { d: `${circle(6.4, 19.4, 2.4)}${circle(17.6, 19.4, 2.4)}`, fill: "#2a2a2e", ink: true },
    { d: `${circle(6.4, 19.4, 0.9)}${circle(17.6, 19.4, 0.9)}`, fill: "#b9bec6" },
  ];
}

// Data keys and suggested icon ids → kinds (several spellings of one group share a figure).
const ALIAS = {
  managers: "manager", directors: "manager", executive: "manager",
  professionals: "professional", scholar: "professional", healer: "professional", engineer: "professional",
  technicians: "technician", support: "clerk", services: "service", agriculture: "farmer", crafts: "builder",
  operators: "operator", maker: "operator", armed_forces: "military",
  adult: "midlife", senior: "elder",
  drove_alone: "car", motorbike: "motorcycle", metro: "rail", train: "rail", metro_train: "rail", brt: "bus", transit: "bus",
  bike: "bicycle", foot: "walk", app: "taxi",
  no_school: "edu0", less_than_hs: "edu0", fundamental: "edu1", medio: "edu2", high_school: "edu2", superior: "edu3", bachelors: "edu3",
};

export function citizenKind(id) {
  if (id == null) return null;
  const k = String(id).replace(/^c-/, "");
  return CITIZEN_KINDS[k] ? k : ALIAS[k] || null;
}

// --- colours ------------------------------------------------------------------------------------------------------

function grey(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const l = Math.round(0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255));
  const v = Math.round(110 + l * 0.35);
  return `rgb(${v},${v},${v - 4})`;
}

function palette(def, variant, dim) {
  const v = Math.abs(variant | 0);
  const p = {
    skin: SKIN, hair: HAIR[(v * 3 + 1) % HAIR.length], cloth: shade(def.cloth, CLOTH_SHADE[v % CLOTH_SHADE.length]), accent: def.accent || "#f2d27a",
    light: "#f4f1ea", dark: "#22262e", metal: "#9aa3ad", gold: "#f2d27a",
  };
  if (dim) for (const k of Object.keys(p)) p[k] = grey(p[k]);
  return p;
}

const resolve = (c, pal, dim) => (c == null || c === "none" ? null : pal[c] || (dim && c.startsWith("#") ? grey(c) : c));

// --- canvas -------------------------------------------------------------------------------------------------------

const pathCache = new Map();
const path2d = (d) => {
  let p = pathCache.get(d);
  if (!p) pathCache.set(d, (p = new Path2D(d)));
  return p;
};

function paintFigure(g, kind, pal, dim, { disk = null, shadow = true, upx = 2 } = {}) {
  const def = CITIZEN_KINDS[kind];
  if (disk) {
    g.beginPath();
    g.arc(12, 12.4, 11.6, 0, Math.PI * 2);
    g.fillStyle = disk;
    g.fill();
  }
  if (shadow) {
    g.beginPath();
    g.ellipse(12, 23, 8, 1.1, 0, 0, Math.PI * 2);
    g.fillStyle = dim ? "rgba(0,0,0,.12)" : "rgba(0,0,0,.25)";
    g.fill();
  }
  g.lineJoin = "round";
  g.lineCap = "round";
  for (const sh of def.shapes()) {
    const p = path2d(sh.d);
    const fill = resolve(sh.fill, pal, dim);
    if (fill) {
      g.fillStyle = fill;
      g.fill(p, "evenodd");
    }
    if (sh.stroke) {
      g.strokeStyle = resolve(sh.stroke, pal, dim);
      g.lineWidth = sh.w || 1;
      g.stroke(p);
    }
    if (sh.ink) {
      g.strokeStyle = dim ? "rgba(60,60,60,.6)" : INK;
      g.lineWidth = Math.max(0.85, 1.4 / upx); // at least ~1.4 device px
      g.stroke(p);
    }
  }
}

/**
 * Draw a citizen centred at (x, y), `size` user units tall (and wide). Unknown kinds draw nothing and return false.
 * Cached as a sprite per (kind, variant, dim, disk, size bucket), so a row of 20 figures costs 20 blits.
 */
export function drawCitizen(ctx, kind, x, y, size, opts = {}) {
  const k = citizenKind(kind);
  if (!k || !(size > 0)) return false;
  const { variant = 0, dim = false, disk = null, shadow = true } = opts;
  const def = CITIZEN_KINDS[k];
  const pal = palette(def, variant, dim);
  const unitsPerPx = size / 24; // user units per art unit
  const upx = bucketPx(deviceScale(ctx) * unitsPerPx, { min: 0.5, max: 24 });
  const key = `cit:${k}:${Math.abs(variant | 0) % 30}:${dim ? 1 : 0}:${disk || ""}:${shadow ? 1 : 0}`;
  const spr = getSprite(key, upx, { x0: -0.6, y0: -0.6, x1: 24.6, y1: 24.6 }, (g, u) => paintFigure(g, k, pal, dim, { disk, shadow, upx: u }));
  drawSprite(ctx, spr, x - size / 2, y - size / 2, unitsPerPx);
  return true;
}

// --- SVG ----------------------------------------------------------------------------------------------------------

const escAttr = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** The figure as an inline SVG string, `size` css px square. Same options as drawCitizen, plus title / className. */
export function citizenSVG(kind, { size = 24, variant = 0, dim = false, disk = null, shadow = true, title = "", className = "" } = {}) {
  const k = citizenKind(kind);
  if (!k) return "";
  const def = CITIZEN_KINDS[k];
  const pal = palette(def, variant, dim);
  const a11y = title ? `role="img" aria-label="${escAttr(title)}"` : 'aria-hidden="true" focusable="false"';
  const parts = [];
  if (title) parts.push(`<title>${escAttr(title)}</title>`);
  if (disk) parts.push(`<circle cx="12" cy="12.4" r="11.6" fill="${escAttr(disk)}"/>`);
  if (shadow) parts.push(`<ellipse cx="12" cy="23" rx="8" ry="1.1" fill="rgba(0,0,0,${dim ? 0.12 : 0.25})"/>`);
  for (const sh of def.shapes()) {
    const fill = resolve(sh.fill, pal, dim) || "none";
    const attrs = [`d="${sh.d}"`, `fill="${escAttr(fill)}"`, 'fill-rule="evenodd"'];
    if (sh.stroke) attrs.push(`stroke="${escAttr(resolve(sh.stroke, pal, dim))}"`, `stroke-width="${sh.w || 1}"`);
    parts.push(`<path ${attrs.join(" ")}/>`);
    if (sh.ink) parts.push(`<path d="${sh.d}" fill="none" stroke="${dim ? "rgba(60,60,60,.6)" : INK}" stroke-width="${size < 20 ? 1.3 : 1.05}"/>`);
  }
  return `<svg class="citizen${className ? ` ${escAttr(className)}` : ""}" xmlns="http://www.w3.org/2000/svg" viewBox="-0.6 -0.6 25.2 25.2" width="${size}" height="${size}" stroke-linecap="round" stroke-linejoin="round" ${a11y}>${parts.join("")}</svg>`;
}

/** Kinds of one citizens.json row, in display order (for galleries and legends). The religion row has no figures. */
export const CITIZEN_ROWS = {
  workforce: ["manager", "professional", "technician", "clerk", "service", "farmer", "builder", "operator", "elementary", "military"],
  age: ["child", "young", "midlife", "elder"],
  commute: ["car", "motorcycle", "bus", "rail", "bicycle", "walk", "van", "taxi", "boat", "other", "home"],
  education: ["edu0", "edu1", "edu2", "edu3"],
};
