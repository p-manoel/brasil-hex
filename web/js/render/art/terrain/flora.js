// Brazilian flora as upright sprites: single trees, palms, cacti, shrubs and grass, and the stands (clumps) made of them.
// Each painter draws with its base at (0, 0), sizes in R units, light from the upper left.
import { TAU, softShadow, poly, disc, rng } from "./kit.js";

// --- palettes ----------------------------------------------------------------------------------------------------

const leaf = (dark, mid, light, hi) => ({ dark, mid, light, hi });
const AMZ = [leaf("#143a26", "#22603a", "#3c8449", "#78b062"), leaf("#12402f", "#1f6245", "#38845a", "#6fae78"), leaf("#1e4420", "#377030", "#5e9740", "#a0c564")];
const ATL = [leaf("#1c4a22", "#357a34", "#5ea045", "#a5cb68"), leaf("#17432a", "#2d6f42", "#4f9455", "#90bd74"), leaf("#2b5320", "#4c8434", "#7bab48", "#bcd873")];
const DRY = [leaf("#3a4a1c", "#66772c", "#92a042", "#c5cc74"), leaf("#454819", "#7a7a2c", "#a8a346", "#d6cc7c"), leaf("#33481f", "#5a7332", "#86994a", "#bcc579")];
const SECA = [leaf("#57502f", "#857a48", "#ada46a", "#d3cb98"), leaf("#475034", "#717a4c", "#98a06c", "#c5caa0")];
const IPE = [leaf("#8a6414", "#d9a51c", "#f4cf3c", "#fff0a0"), leaf("#7a2f5c", "#bb5a92", "#e08fbd", "#f8cfe4")];

// --- broadleaf ---------------------------------------------------------------------------------------------------

const LOBES = [[-0.5, 0.18, 0.72], [0.52, 0.22, 0.7], [0.02, -0.42, 0.78], [-0.22, 0.4, 0.66], [0.28, 0.42, 0.64], [0, 0.02, 0.9]];

/** A round-crowned tree of height h with its base at (x, y). wide > 1 flattens the crown into an umbrella. */
export function broadleaf(g, x, y, h, pal, px, { shadow = true, wide = 1, trunk = "#5a4630", crown = 0.3, bare = 0.36 } = {}) {
  if (shadow) softShadow(g, x + h * 0.22, y, h * 0.4 * wide, h * 0.12, 0.34);
  g.strokeStyle = trunk;
  g.lineWidth = Math.max(px, h * 0.07);
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y - h * (bare + 0.14));
  g.stroke();
  const r = h * crown, cy = y - h * bare - r * 0.98;
  const body = (grow) => {
    g.beginPath();
    for (const [dx, dy, f] of LOBES) {
      g.moveTo(x + dx * r * wide + f * r + grow, cy + (dy * r) / wide);
      g.arc(x + dx * r * wide, cy + (dy * r) / wide, f * r + grow, 0, TAU);
    }
  };
  body(px * 1.1);
  g.fillStyle = "rgba(14,24,10,.75)";
  g.fill();
  body(0);
  g.fillStyle = pal.dark;
  g.fill();
  for (const [dx, dy, f] of [...LOBES].sort((p, q) => p[1] - q[1])) {
    const lx = x + dx * r * wide, ly = cy + (dy * r) / wide, lr = f * r;
    const lit = dx + dy < -0.2;
    const gr = g.createRadialGradient(lx - lr * 0.4, ly - lr * 0.45, lr * 0.05, lx, ly, lr * 1.05);
    gr.addColorStop(0, lit ? pal.hi : pal.light);
    gr.addColorStop(0.45, lit ? pal.light : pal.mid);
    gr.addColorStop(1, pal.dark);
    disc(g, lx, ly, lr, gr);
  }
}

/** Emergent giant (sumaúma, castanheira): a tall pale trunk with buttresses and a wide crown above the canopy. */
function emergent(g, x, y, h, pal, px, r) {
  softShadow(g, x + h * 0.26, y, h * 0.34, h * 0.09, 0.36);
  const tw = Math.max(px * 0.9, h * 0.035);
  g.fillStyle = "#b9ab8e";
  poly(g, [[x - tw * 2.4, y], [x - tw * 0.8, y - h * 0.14], [x - tw * 0.6, y - h * 0.7], [x + tw * 0.6, y - h * 0.7], [x + tw * 0.8, y - h * 0.14], [x + tw * 2.4, y]]);
  g.fill();
  g.fillStyle = "rgba(60,48,34,.6)";
  poly(g, [[x + tw * 0.1, y], [x + tw * 0.1, y - h * 0.7], [x + tw * 0.6, y - h * 0.7], [x + tw * 0.8, y - h * 0.14], [x + tw * 2.4, y]]);
  g.fill();
  const pads = [[0.17, -0.66, 0.15], [-0.18, -0.68, 0.16], [0.02, -0.8, 0.2], [-0.02, -0.68, 0.16]];
  for (const [dx, dy, f] of pads) {
    const X = x + dx * h * (0.9 + r() * 0.2), Y = y + dy * h, R2 = f * h;
    g.save();
    g.translate(X, Y);
    g.scale(1.25, 0.72);
    disc(g, 0, 0, R2 + px * 1.1, "rgba(10,24,12,.8)");
    const gr = g.createRadialGradient(-R2 * 0.4, -R2 * 0.5, R2 * 0.05, 0, 0, R2);
    gr.addColorStop(0, pal.hi);
    gr.addColorStop(0.4, pal.light);
    gr.addColorStop(0.75, pal.mid);
    gr.addColorStop(1, pal.dark);
    disc(g, 0, 0, R2, gr);
    g.restore();
  }
}

// --- palms ---------------------------------------------------------------------------------------------------------

/** Feather palm (açaí, juçara, babaçu, coconut): a thin leaning trunk and arching fronds. */
export function featherPalm(g, x, y, h, px, { lean = 0.08, fronds = 9, spread = 0.3, cols = ["#2c5f2c", "#4d8a3a", "#8fbf58"], trunk = "#8d7a5a", shadow = true } = {}) {
  if (shadow) softShadow(g, x + h * 0.22, y, h * 0.26, h * 0.07, 0.3);
  const tx = x + lean * h, ty = y - h * 0.74;
  g.strokeStyle = trunk;
  g.lineWidth = Math.max(px * 1.1, h * 0.042);
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x + lean * h * 0.2, y - h * 0.4, tx, ty);
  g.stroke();
  const L = h * spread;
  for (let k = 0; k < fronds; k++) {
    const t = k / (fronds - 1), a = Math.PI * (1.12 - 1.24 * t); // from drooping left, over the top, to drooping right
    const ex = tx + Math.cos(a) * L * 1.25, ey = ty - Math.sin(a) * L + L * 0.42 * Math.abs(Math.cos(a));
    const mx = tx + Math.cos(a) * L * 0.7, my = ty - Math.abs(Math.sin(a)) * L * 0.95 - L * 0.28;
    g.strokeStyle = t > 0.62 ? cols[0] : t > 0.3 ? cols[1] : cols[2];
    g.lineWidth = Math.max(px * 1.3, h * 0.055);
    g.beginPath();
    g.moveTo(tx, ty);
    g.quadraticCurveTo(mx, my, ex, ey);
    g.stroke();
  }
}

/** Fan palm (buriti, carnaúba, carandá): a straight trunk and a round burst of fan leaves over a dead skirt. */
export function fanPalm(g, x, y, h, px, { ball = 0.2, cols = ["#2f5f2f", "#5d9340", "#a5cc62"], trunk = "#9a8a70", skirt = "#a8803f", shadow = true } = {}) {
  if (shadow) softShadow(g, x + h * 0.22, y, h * 0.26, h * 0.07, 0.32);
  const cy = y - h * (1 - ball), R2 = h * ball;
  g.strokeStyle = trunk;
  g.lineWidth = Math.max(px * 1.2, h * 0.055);
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, cy);
  g.stroke();
  if (skirt) {
    g.fillStyle = skirt;
    poly(g, [[x - R2 * 0.55, cy + R2 * 0.15], [x + R2 * 0.55, cy + R2 * 0.15], [x + R2 * 0.3, cy + R2 * 1.05], [x - R2 * 0.3, cy + R2 * 1.05]]);
    g.fill();
  }
  const star = (n, r1, r0, rot, style, ox = 0, oy = 0) => {
    const pts = [];
    for (let k = 0; k < n * 2; k++) {
      const a = rot + (k * Math.PI) / n, rr = k % 2 ? r0 : r1;
      pts.push([x + ox + Math.cos(a) * rr, cy + oy + Math.sin(a) * rr * 0.92]);
    }
    poly(g, pts);
    g.fillStyle = style;
    g.fill();
  };
  star(11, R2 * 1.12 + px, R2 * 0.7 + px, 0.1, "rgba(16,32,14,.75)");
  star(11, R2 * 1.12, R2 * 0.66, 0.1, cols[0]);
  star(9, R2 * 0.86, R2 * 0.46, 0.3, cols[1], -R2 * 0.14, -R2 * 0.16);
  if (R2 / px > 3) star(7, R2 * 0.52, R2 * 0.22, 0.1, cols[2], -R2 * 0.28, -R2 * 0.32);
}

// --- araucaria, eucalyptus -------------------------------------------------------------------------------------------

/** Araucaria: a straight bare trunk under a flat candelabra of upturned branches with dark needle pads. */
export function araucaria(g, x, y, h, px, shadow = true) {
  if (shadow) softShadow(g, x + h * 0.26, y, h * 0.34, h * 0.09, 0.34);
  const top = y - h * 0.94;
  g.strokeStyle = "#4b392b";
  g.lineWidth = Math.max(px * 1.1, h * 0.05);
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, top);
  g.stroke();
  const tiers = [[0.62, 0.3], [0.74, 0.36], [0.86, 0.27]]; // [height on the trunk, reach]
  g.lineWidth = Math.max(px * 0.9, h * 0.026);
  const pads = [];
  for (const [t, reach] of tiers) {
    for (const sx of [-1, -0.55, 0.55, 1]) {
      const ex = x + sx * reach * h, ey = y - h * t - h * (0.1 - 0.03 * Math.abs(sx));
      g.beginPath();
      g.moveTo(x, y - h * t);
      g.quadraticCurveTo(x + sx * reach * h * 0.7, y - h * t + h * 0.045, ex, ey);
      g.stroke();
      pads.push([ex, ey, h * (Math.abs(sx) < 1 ? 0.085 : 0.075), sx]);
    }
  }
  pads.push([x, top - h * 0.01, h * 0.1, 0]);
  pads.sort((p, q) => p[1] - q[1]);
  const pad = (style, ox, oy, f, list = pads) => {
    g.fillStyle = style;
    g.beginPath();
    for (const [X, Y, R2] of list) {
      g.moveTo(X + ox * R2 + R2 * f * 1.5, Y + oy * R2);
      g.ellipse(X + ox * R2, Y + oy * R2, R2 * f * 1.5, R2 * f * 0.85, 0, 0, TAU);
    }
    g.fill();
  };
  pad("#10261a", 0.05, 0.15, 1.12);
  pad("#1f4a31", 0, 0, 1);
  pad("#3b7348", -0.25, -0.25, 0.62, pads.filter((p) => p[3] < 0.8));
  if (h / px > 22) pad("#7fa86c", -0.45, -0.45, 0.26, pads.filter((p) => p[3] <= 0));
}

export function eucalypt(g, x, y, h, px, shadow = true) {
  if (shadow) softShadow(g, x + h * 0.18, y, h * 0.2, h * 0.06, 0.3);
  g.strokeStyle = "#d8cdb6";
  g.lineWidth = Math.max(px, h * 0.035);
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y - h * 0.7);
  g.stroke();
  for (const [dx, dy, a, b] of [[0.05, -0.56, 0.1, 0.16], [-0.04, -0.7, 0.12, 0.2], [0.03, -0.86, 0.085, 0.14]]) {
    const X = x + dx * h, Y = y + dy * h;
    g.beginPath();
    g.ellipse(X, Y, a * h + px, b * h + px, 0, 0, TAU);
    g.fillStyle = "rgba(16,40,32,.75)";
    g.fill();
    const gr = g.createLinearGradient(X - a * h, Y - b * h, X + a * h, Y + b * h);
    gr.addColorStop(0, "#9cc7a0");
    gr.addColorStop(0.45, "#5a9276");
    gr.addColorStop(1, "#2b5a4a");
    g.beginPath();
    g.ellipse(X, Y, a * h, b * h, 0, 0, TAU);
    g.fillStyle = gr;
    g.fill();
  }
}

// --- cerrado and caatinga --------------------------------------------------------------------------------------------

/** Twisted cerrado tree: a crooked corky trunk forking into a few branches, each ending in a loose pad of leaves. */
export function cerradoTree(g, x, y, h, pal, px, r, shadow = true) {
  if (shadow) softShadow(g, x + h * 0.24, y, h * 0.4, h * 0.11, 0.3);
  const s = r() < 0.5 ? -1 : 1;
  const k1 = [x + s * h * 0.1, y - h * 0.24], k2 = [x - s * h * 0.05, y - h * 0.44];
  const tips = [[x + s * h * 0.34, y - h * (0.6 + r() * 0.08)], [x - s * h * 0.3, y - h * (0.62 + r() * 0.1)], [x + s * h * 0.04, y - h * (0.82 + r() * 0.08)]];
  const limb = (style, w) => {
    g.strokeStyle = style;
    g.lineWidth = Math.max(px * 1.1, h * w);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(k1[0] + s * h * 0.05, k1[1] + h * 0.08, k1[0], k1[1]);
    g.lineTo(k2[0], k2[1]);
    g.stroke();
    g.lineWidth = Math.max(px * 0.9, h * w * 0.6);
    g.beginPath();
    g.moveTo(k1[0], k1[1]);
    g.quadraticCurveTo(k1[0] + s * h * 0.18, k1[1] - h * 0.1, tips[0][0], tips[0][1]);
    g.moveTo(k2[0], k2[1]);
    g.quadraticCurveTo(k2[0] - s * h * 0.16, k2[1] - h * 0.02, tips[1][0], tips[1][1]);
    g.moveTo(k2[0], k2[1]);
    g.quadraticCurveTo(k2[0] + s * h * 0.1, k2[1] - h * 0.14, tips[2][0], tips[2][1]);
    g.stroke();
  };
  limb("#3c2a1b", 0.085);
  for (const [tx, ty] of tips) {
    const a = h * (0.19 + r() * 0.05), b = a * 0.62;
    g.save();
    g.translate(tx, ty);
    g.scale(1, b / a);
    disc(g, 0, 0, a + px, "rgba(34,36,12,.7)");
    const gr = g.createRadialGradient(-a * 0.4, -a * 0.5, a * 0.05, 0, 0, a);
    gr.addColorStop(0, pal.hi);
    gr.addColorStop(0.45, pal.light);
    gr.addColorStop(0.8, pal.mid);
    gr.addColorStop(1, pal.dark);
    disc(g, 0, 0, a, gr);
    if (a / px > 7) {
      // leaf clusters breaking the outline
      for (let k = 0; k < 6; k++) {
        const an = r() * TAU, rr = a * (0.75 + r() * 0.3);
        disc(g, Math.cos(an) * rr, Math.sin(an) * rr, a * 0.24, an > Math.PI && an < 5.5 ? pal.light : pal.mid);
      }
    }
    g.restore();
  }
}

/** Leafless white-barked caatinga tree: a spray of thorny branches with a haze of small grey-green leaves. */
export function thornTree(g, x, y, h, px, r, shadow = true) {
  if (shadow) softShadow(g, x + h * 0.2, y, h * 0.34, h * 0.09, 0.24);
  const tips = [];
  const branch = (x0, y0, a, len, w, depth) => {
    const x1 = x0 + Math.cos(a) * len, y1 = y0 - Math.sin(a) * len;
    g.strokeStyle = depth ? "#8a7860" : "#6c5a46";
    g.lineWidth = Math.max(px * 0.8, w);
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
    if (depth >= 2) return tips.push([x1, y1]);
    const n = depth ? 2 : 3;
    for (let k = 0; k < n; k++) branch(x1, y1, a + (k - (n - 1) / 2) * 0.75 + (r() - 0.5) * 0.35, len * (0.68 + r() * 0.14), w * 0.6, depth + 1);
  };
  branch(x, y, Math.PI / 2 + (r() - 0.5) * 0.3, h * 0.3, h * 0.055, 0);
  const cols = ["rgba(98,106,62,.85)", "rgba(136,142,84,.85)", "rgba(178,176,120,.8)"];
  for (const [tx, ty] of tips) for (let k = 0; k < 3; k++) disc(g, tx + (r() - 0.5) * h * 0.14, ty + (r() - 0.5) * h * 0.11, Math.max(px * 0.8, h * (0.035 + r() * 0.025)), cols[k]);
}

/** Mandacaru: a candelabra cactus, several ribbed columns rising from one trunk. */
export function mandacaru(g, x, y, h, px, r, shadow = true) {
  if (shadow) softShadow(g, x + h * 0.22, y, h * 0.3, h * 0.09, 0.32);
  const W = h * 0.13;
  const stems = [[[0, 0], [0, -h]]];
  const arm = (sx, y0, up) => stems.push([[0, -h * y0], [sx * h * 0.17, -h * (y0 + 0.02)], [sx * h * 0.2, -h * (y0 + 0.1)], [sx * h * 0.2, -h * up]]);
  arm(-1, 0.34 + r() * 0.06, 0.76 + r() * 0.12);
  arm(1, 0.44 + r() * 0.06, 0.84 + r() * 0.12);
  if (r() < 0.6) stems.push([[0, -h * 0.26], [h * 0.3, -h * 0.28], [h * 0.36, -h * 0.36], [h * 0.36, -h * (0.58 + r() * 0.1)]]);
  const all = (w, style, ox = 0) => {
    g.strokeStyle = style;
    g.lineWidth = w;
    for (const s of stems) {
      g.beginPath();
      s.forEach(([sx, sy], k) => (k ? g.lineTo(x + sx + ox, y + sy) : g.moveTo(x + sx + ox, y + sy)));
      g.stroke();
    }
  };
  all(W + px * 2, "#1d3a2a");
  all(W, "#3f7a52");
  all(W * 0.46, "#6da36b", -W * 0.18);
  if (W / px > 3) all(Math.max(px * 0.8, W * 0.12), "rgba(214,236,178,.7)", -W * 0.28);
  if (h / px > 20) disc(g, x, y - h, W * 0.32, "#e8566a"); // fruit
}

// --- registry painters -----------------------------------------------------------------------------------------------

const pick = (arr, t) => arr[Math.floor(t * arr.length) % arr.length];

/** One tree of a kind, height h, base at (x, y). */
function plant(g, kind, x, y, h, px, r, shadow) {
  const t = r();
  switch (kind) {
    case "amz": return broadleaf(g, x, y, h, pick(AMZ, t), px, { shadow });
    case "atl": return broadleaf(g, x, y, h, pick(ATL, t), px, { shadow });
    case "wood": return broadleaf(g, x, y, h, pick(DRY, t), px, { shadow });
    case "seca": return broadleaf(g, x, y, h * 0.9, pick(SECA, t), px, { shadow, bare: 0.3 });
    case "field": return broadleaf(g, x, y, h, pick(ATL, t), px, { shadow, wide: 1.3, crown: 0.28 });
    case "ipe": return broadleaf(g, x, y, h, IPE[t < 0.65 ? 0 : 1], px, { shadow, bare: 0.42, crown: 0.27 });
    case "giant": return emergent(g, x, y, h * 1.25, pick(AMZ, t), px, r);
    case "castanha": return emergent(g, x, y, h * 1.2, pick(ATL, t), px, r);
    case "palm": return featherPalm(g, x, y, h * 1.05, px, { lean: (t - 0.5) * 0.24, shadow });
    case "coco": return featherPalm(g, x, y, h * 1.05, px, { lean: (t - 0.5) * 0.5, spread: 0.34, shadow });
    case "buriti": return fanPalm(g, x, y, h * 1.15, px, { shadow, ball: 0.22 });
    case "carnauba": return fanPalm(g, x, y, h * 1.15, px, { shadow, ball: 0.16, cols: ["#3f6a4c", "#7ba578", "#bcd6a4"], skirt: null, trunk: "#7d6c58" });
    case "arauc": return araucaria(g, x, y, h * 1.25, px, shadow);
    case "euca": return eucalypt(g, x, y, h * 1.15, px, shadow);
    case "cerr": return cerradoTree(g, x, y, h, pick(DRY, t), px, r, shadow);
    case "thorn": return thornTree(g, x, y, h, px, r, shadow);
    case "cactus": return mandacaru(g, x, y, h * 0.8, px, r, shadow);
    default: return broadleaf(g, x, y, h, pick(ATL, t), px, { shadow });
  }
}

/** Single plants. arg = kind. */
export function paintTree(g, upx, v, kind) {
  plant(g, kind, 0, 0, 0.46, 1 / upx, rng(v * 7307 + kind.length * 89 + kind.charCodeAt(0)), true);
}

// Stands: [species, weight] and the number and spread of the plants.
const STANDS = {
  amz: { n: [6, 8], h: 0.4, mix: [["amz", 8], ["palm", 1.5]] },
  atl: { n: [6, 8], h: 0.38, mix: [["atl", 8], ["palm", 1], ["ipe", 0.4]] },
  wood: { n: [5, 7], h: 0.38, mix: [["wood", 6], ["cerr", 1.5], ["ipe", 0.12]] },
  seca: { n: [5, 7], h: 0.34, mix: [["seca", 5], ["thorn", 2]] },
  capao: { n: [5, 6], h: 0.36, mix: [["atl", 5], ["carnauba", 1.6], ["ipe", 0.2]] }, // tree islands of the Pantanal
  mata: { n: [4, 6], h: 0.34, mix: [["atl", 1]] }, // riverside woods of the Pampa
  arauc: { n: [4, 5], h: 0.42, mix: [["arauc", 4], ["atl", 1.5]] },
  euca: { n: [6, 8], h: 0.42, mix: [["euca", 1]] },
  buriti: { n: [3, 5], h: 0.42, mix: [["buriti", 1]] },
  carnauba: { n: [3, 4], h: 0.4, mix: [["carnauba", 1]] },
  cerr: { n: [3, 4], h: 0.34, mix: [["cerr", 1]], loose: 1.4 },
  thorn: { n: [3, 5], h: 0.31, mix: [["thorn", 6], ["bush", 5], ["cactus", 0.35]], loose: 1.45 },
};

/** A stand of plants. arg = key of STANDS. */
export function paintStand(g, upx, v, key) {
  const S = STANDS[key];
  const r = rng(v * 7919 + key.length * 131 + key.charCodeAt(0) * 7 + 7);
  const px = 1 / upx, loose = S.loose || 1;
  const n = S.n[0] + Math.floor(r() * (S.n[1] - S.n[0] + 1));
  const total = S.mix.reduce((a, m) => a + m[1], 0);
  const plants = [];
  for (let k = 0; k < n; k++) {
    const ang = (k / n) * TAU + r() * 0.7, rad = k === 0 && loose === 1 ? 0 : 0.6 + r() * 0.4;
    let t = r() * total, kind = S.mix[0][0];
    for (const [q, w] of S.mix) if ((t -= w) <= 0) { kind = q; break; }
    plants.push({ x: Math.cos(ang) * 0.27 * rad * loose, y: Math.sin(ang) * 0.12 * rad * loose, kind, h: S.h * (0.82 + r() * 0.34) });
  }
  plants.sort((p, q) => p.y - q.y);
  if (loose === 1) softShadow(g, 0.12, 0.03, 0.44, 0.14, 0.34);
  for (const p of plants) {
    if (p.kind === "bush") bush(g, p.x, p.y, 0.065 + r() * 0.03, r() < 0.3 ? "dry" : "", px, r);
    else plant(g, p.kind, p.x, p.y, p.h, px, r, loose !== 1);
  }
}

const BUSH = {
  "": ["#4f5633", "#7d8450", "#b4b886"],
  dry: ["#6b5636", "#9a8055", "#cdb588"],
  green: ["#33551f", "#5b8434", "#98b95a"],
};

/** A low rounded shrub. */
export function bush(g, x, y, br, tone, px, r) {
  const [dark, mid, light] = BUSH[tone] || BUSH[""];
  softShadow(g, x + br * 0.8, y + 0.004, br * 1.6, br * 0.5, 0.28);
  for (const [dx, f] of [[-0.6, 0.72], [0.62, 0.68], [0, 1]]) {
    const X = x + dx * br, R2 = br * f * (0.9 + r() * 0.2), Y = y - R2 * 0.72;
    disc(g, X, Y, R2 + px, "rgba(44,42,22,.7)");
    const gr = g.createRadialGradient(X - R2 * 0.4, Y - R2 * 0.45, R2 * 0.05, X, Y, R2);
    gr.addColorStop(0, light);
    gr.addColorStop(0.45, mid);
    gr.addColorStop(1, dark);
    disc(g, X, Y, R2, gr);
  }
}

export function paintBush(g, upx, v, tone) {
  const r = rng(v * 151 + tone.length * 7 + 9);
  bush(g, 0, 0, 0.055 + r() * 0.02, tone, 1 / upx, r);
}

const TUFT = {
  green: ["#3f6420", "#6f9a36", "#aecb62"],
  dry: ["#7d6a2a", "#b3983f", "#e2cc7a"],
  reed: ["#2f5a30", "#5c8a42", "#9dbb5e"],
};

/** Grass tuft: "green", "dry" (capim-dourado and other cerrado grass) or "reed"; flowers on some. */
export function paintTuft(g, upx, v, arg) {
  const r = rng(v * 97 + arg.length * 13 + 3);
  const px = 1 / upx, cols = TUFT[arg] || TUFT.green, tall = arg === "reed" ? 1.35 : 1;
  softShadow(g, 0.05, 0.005, 0.13, 0.035, 0.24);
  const n = 11, tips = [];
  for (let k = 0; k < n; k++) {
    const bx = (r() - 0.5) * 0.13, lean = bx * 0.9 + (r() - 0.5) * 0.1, hh = (0.1 + r() * 0.09) * tall, wd = Math.max(0.01, px * 1.2);
    g.beginPath();
    g.moveTo(bx - wd, 0);
    g.quadraticCurveTo(bx + lean * 0.25, -hh * 0.6, bx + lean, -hh);
    g.quadraticCurveTo(bx + lean * 0.25 + wd * 0.6, -hh * 0.55, bx + wd, 0);
    g.closePath();
    g.fillStyle = cols[k < n * 0.4 ? 0 : k < n * 0.75 ? 1 : 2];
    g.fill();
    tips.push([bx + lean, -hh]);
  }
  if (v % 3 === 0) {
    const dot = arg === "dry" ? "#fff2c0" : arg === "reed" ? "#7a4a2a" : "#f3e27a";
    for (let k = 1; k <= 4; k++) disc(g, tips[n - k][0], tips[n - k][1], Math.max(0.011, px * 1.1), dot);
  }
}

/** A lone jabiru (tuiuiú), the stork of the Pantanal. */
export function paintJabiru(g, upx) {
  const px = 1 / upx;
  softShadow(g, 0.03, 0.002, 0.07, 0.02, 0.35);
  g.lineWidth = Math.max(px, 0.007);
  g.strokeStyle = "#2a2420";
  g.beginPath();
  g.moveTo(-0.008, 0); g.lineTo(-0.004, -0.07);
  g.moveTo(0.014, 0); g.lineTo(0.01, -0.07);
  g.stroke();
  g.fillStyle = "#fbfaf4";
  g.beginPath();
  g.ellipse(0.01, -0.088, 0.045, 0.024, -0.25, 0, TAU);
  g.fill();
  g.strokeStyle = "#c8352c";
  g.lineWidth = Math.max(px * 1.4, 0.014);
  g.beginPath();
  g.moveTo(-0.024, -0.104); g.lineTo(-0.032, -0.122);
  g.stroke();
  g.strokeStyle = "#231d1a";
  g.beginPath();
  g.moveTo(-0.032, -0.122); g.lineTo(-0.036, -0.15);
  g.stroke();
  g.lineWidth = Math.max(px, 0.01);
  g.beginPath();
  g.moveTo(-0.038, -0.152); g.lineTo(-0.076, -0.138);
  g.stroke();
}
