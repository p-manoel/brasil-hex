// Ground-level sprites of the land art (whole-hex underlays that fade out toward the hex edge, so neighbours melt
// together) and the small things standing on them: dunes, termite mounds, farm buildings.
// R units, hex centre (or base point) at (0, 0), light from the upper left.
import { TAU, softShadow, hexClip, poly, disc, blobPath, feather, treeLine, rng } from "./kit.js";

const patch = (g, r, col, sx = 1.4, sy = 1.5, a = 0.2, b = 0.13) => {
  blobPath(g, (r() - 0.5) * sx, (r() - 0.5) * sy, a * (0.7 + r() * 0.8), b * (0.7 + r() * 0.8), r);
  g.fillStyle = col;
  g.fill();
};

/** Short grass strokes; cols are cycled. */
function blades(g, r, n, cols, px, len = 0.04) {
  g.lineWidth = Math.max(px * 1.1, 0.008);
  for (let c = 0; c < cols.length; c++) {
    g.strokeStyle = cols[c];
    g.beginPath();
    for (let k = c; k < n; k += cols.length) {
      const x = (r() - 0.5) * 1.8, y = (r() - 0.5) * 2, l = len * (0.6 + r() * 0.9), lean = (r() - 0.6) * 0.5;
      g.moveTo(x, y);
      g.lineTo(x + Math.sin(lean) * l, y - Math.cos(lean) * l);
    }
    g.stroke();
  }
}

/** Water with a bank, a lighter middle and glints. */
function pool(g, shape, { x, y, rx, ry }, px, { deep = "#2f6f7c", light = "#62a9ae", bank = "rgba(150,170,96,.6)", glint = true } = {}) {
  shape();
  g.strokeStyle = bank;
  g.lineWidth = Math.max(px * 2.5, 0.028);
  g.stroke();
  const gr = g.createLinearGradient(0, y - ry, 0, y + ry);
  gr.addColorStop(0, deep);
  gr.addColorStop(1, light);
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = "rgba(24,50,40,.5)";
  g.lineWidth = Math.max(px, 0.008);
  g.stroke();
  if (!glint) return;
  g.strokeStyle = "rgba(240,252,255,.75)";
  g.lineWidth = Math.max(px * 1.1, 0.01);
  g.beginPath();
  g.moveTo(x - rx * 0.5, y - ry * 0.3);
  g.lineTo(x - rx * 0.1, y - ry * 0.3);
  g.moveTo(x + rx * 0.05, y + ry * 0.2);
  g.lineTo(x + rx * 0.3, y + ry * 0.2);
  g.stroke();
}

function reeds(g, r, cx, cy, px, n = 7, h = 0.12) {
  g.lineWidth = Math.max(px * 1.1, 0.009);
  for (let k = 0; k < n; k++) {
    const bx = cx + (r() - 0.5) * 0.09, hh = h * (0.7 + r() * 0.7), lean = (r() - 0.5) * 0.05;
    g.strokeStyle = k % 3 ? "#7ba045" : "#466b2c";
    g.beginPath();
    g.moveTo(bx, cy);
    g.quadraticCurveTo(bx + lean * 0.3, cy - hh * 0.6, bx + lean, cy - hh);
    g.stroke();
  }
}

/** A white zebu: humped back, long ears, dewlap. */
function zebu(g, x, y, s, px, flip) {
  softShadow(g, x + s * 0.4, y + 0.004, s * 1.3, s * 0.4, 0.32);
  const d = flip ? -1 : 1;
  g.strokeStyle = "rgba(90,78,66,.95)";
  g.lineWidth = Math.max(px * 0.9, s * 0.16);
  g.beginPath();
  for (const lx of [-0.62, -0.4, 0.42, 0.62]) {
    g.moveTo(x + lx * s, y - s * 0.4);
    g.lineTo(x + lx * s, y);
  }
  g.stroke();
  g.beginPath();
  g.moveTo(x + d * s * 0.95, y - s * 0.95);
  g.quadraticCurveTo(x + d * s * 0.6, y - s * 1.55, x + d * s * 0.34, y - s * 1.12); // hump
  g.lineTo(x - d * s * 0.8, y - s * 1.02);
  g.quadraticCurveTo(x - d * s * 0.95, y - s * 0.6, x - d * s * 0.74, y - s * 0.34);
  g.lineTo(x + d * s * 0.7, y - s * 0.3);
  g.closePath();
  g.fillStyle = "#f7f3ea";
  g.fill();
  g.strokeStyle = "rgba(70,60,50,.6)";
  g.lineWidth = Math.max(px * 0.7, 0.003);
  g.stroke();
  g.beginPath();
  g.ellipse(x + d * s * 1.18, y - s * 0.86, s * 0.3, s * 0.2, d * 0.5, 0, TAU);
  g.fill();
  g.stroke();
  g.fillStyle = "rgba(120,110,100,.35)";
  g.beginPath();
  g.ellipse(x - d * s * 0.05, y - s * 0.44, s * 0.7, s * 0.14, 0, 0, TAU);
  g.fill();
}

const PASTURE = {
  g: { patches: ["rgba(176,206,100,.42)", "rgba(120,160,66,.34)", "rgba(206,214,122,.34)"], blades: ["rgba(70,104,32,.4)", "rgba(190,208,104,.5)"] },
  d: { patches: ["rgba(222,204,116,.42)", "rgba(150,146,62,.32)", "rgba(196,130,72,.26)"], blades: ["rgba(110,92,30,.38)", "rgba(236,218,132,.55)"] },
};

/** Zebu pasture: patchy grass, cattle trails to a pond, a fence, white cattle. arg "g" green, "d" dry. */
export function paintPasture(g, upx, v, arg) {
  const r = rng(v * 389 + 17 + arg.charCodeAt(0)), px = 1 / upx, S = PASTURE[arg];
  hexClip(g, 0.98);
  for (let k = 0; k < 9; k++) patch(g, r, S.patches[k % 3], 1.5, 1.6, 0.3, 0.2);
  blades(g, r, Math.min(200, upx * 1.4), S.blades, px, 0.032);
  const pond = v % 4 === 1 ? { x: (r() - 0.5) * 0.7, y: (r() - 0.5) * 0.7, rx: 0.1 + r() * 0.04, ry: 0.045 + r() * 0.02 } : null;
  const hub = pond || { x: (r() - 0.5) * 0.4, y: (r() - 0.5) * 0.4 };
  g.strokeStyle = "rgba(170,110,64,.42)";
  g.lineWidth = Math.max(px * 0.9, 0.011);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + r() * 1.2;
    g.beginPath();
    g.moveTo(hub.x, hub.y);
    g.quadraticCurveTo(hub.x + Math.cos(a + 0.5) * 0.4, hub.y + Math.sin(a + 0.5) * 0.35, Math.cos(a) * 0.95, Math.sin(a) * 0.95);
    g.stroke();
  }
  if (pond) {
    const seed = Math.floor(r() * 1e6);
    pool(g, () => blobPath(g, pond.x, pond.y, pond.rx, pond.ry, rng(seed), 9, 0.3), pond, px, { bank: "rgba(176,118,70,.7)", deep: "#4c8790", light: "#86b6ae" });
  }
  if (upx > 28 && v % 2 === 0) {
    const a = -0.35 + r() * 0.7, oy = (r() - 0.5) * 0.7;
    g.strokeStyle = "rgba(104,78,48,.7)";
    g.lineWidth = Math.max(px * 0.8, 0.006);
    g.beginPath();
    for (let t = -0.9; t <= 0.9; t += 0.09) {
      const y = oy + t * Math.tan(a);
      g.moveTo(t, y);
      g.lineTo(t, y - 0.04);
    }
    g.moveTo(-0.9, oy - 0.9 * Math.tan(a) - 0.028);
    g.lineTo(0.9, oy + 0.9 * Math.tan(a) - 0.028);
    g.stroke();
  }
  feather(g, 0.6, 0.98);
  if (upx < 14) return;
  const cx = (r() - 0.5) * 0.7, cy = (r() - 0.5) * 0.6, herd = [];
  for (let k = 0, n = 4 + Math.floor(r() * 4); k < n; k++) herd.push([cx + (r() - 0.5) * 0.55, cy + (r() - 0.5) * 0.4]);
  herd.sort((p, q) => p[1] - q[1]);
  if (upx < 30) for (const [x, y] of herd) disc(g, x, y, 0.024, "#f7f3ea");
  else for (const [x, y] of herd) zebu(g, x, y, 0.036, px, r() < 0.5);
}

/** Open cerrado: straw grass, red-earth openings and a trail. */
export function paintCerrado(g, upx, v) {
  const r = rng(v * 811 + 23), px = 1 / upx;
  hexClip(g, 0.98);
  for (let k = 0; k < 9; k++) patch(g, r, ["rgba(230,202,104,.34)", "rgba(136,132,48,.24)", "rgba(192,104,56,.26)"][k % 3], 1.5, 1.6, 0.22, 0.13);
  blades(g, r, Math.min(420, upx * 2.4), ["rgba(116,92,24,.45)", "rgba(244,222,130,.6)", "rgba(168,152,60,.5)"], px, 0.05);
  feather(g, 0.62, 0.99);
}

/** Vereda: a wet, bright green swale with a thread of water winding through the cerrado. */
export function paintVereda(g, upx, v) {
  const r = rng(v * 463 + 5), px = 1 / upx;
  const a = -0.5 + r(), bend = (r() - 0.5) * 0.5, c = Math.cos(a), s = Math.sin(a);
  const at = (t) => {
    const u = bend * Math.sin(t * 2.4);
    return [t * c - u * s, t * s + u * c];
  };
  const run = (w, style, from = -0.95, to = 0.95) => {
    g.beginPath();
    for (let t = from; t <= to; t += 0.05) t === from ? g.moveTo(...at(t)) : g.lineTo(...at(t));
    g.strokeStyle = style;
    g.lineWidth = w;
    g.stroke();
  };
  run(0.36, "rgba(120,150,56,.35)");
  run(0.27, "rgba(112,160,62,.65)");
  run(0.15, "rgba(74,134,62,.7)");
  run(Math.max(px * 1.6, 0.036), "#3d7f86");
  run(Math.max(px * 0.8, 0.012), "rgba(196,232,230,.8)");
  for (let k = 0; k < 12; k++) {
    const [x, y] = at(-0.8 + r() * 1.6);
    reeds(g, r, x + (r() - 0.5) * 0.14, y + (r() - 0.3) * 0.12, px, 4, 0.06);
  }
  feather(g, 0.6, 0.97);
}

/** Caatinga floor: pale sandy openings, dry litter and a dry creek bed on some. */
export function paintSertao(g, upx, v) {
  const r = rng(v * 149 + 61), px = 1 / upx;
  hexClip(g, 0.98);
  for (let k = 0; k < 8; k++) patch(g, r, ["rgba(244,226,186,.42)", "rgba(168,150,98,.28)", "rgba(202,142,96,.24)"][k % 3], 1.5, 1.6, 0.24, 0.14);
  if (v % 3 === 0) {
    g.beginPath();
    g.moveTo(-0.95, (r() - 0.5) * 0.8);
    g.bezierCurveTo(-0.3, (r() - 0.5) * 1.2, 0.3, (r() - 0.5) * 1.2, 0.95, (r() - 0.5) * 0.8);
    g.strokeStyle = "rgba(150,112,70,.4)";
    g.lineWidth = 0.075;
    g.stroke();
    g.strokeStyle = "rgba(246,230,194,.85)";
    g.lineWidth = 0.05;
    g.stroke();
  }
  for (let k = 0, n = Math.min(60, upx); k < n; k++) disc(g, (r() - 0.5) * 1.7, (r() - 0.5) * 1.8, Math.max(px * 0.8, 0.007 + r() * 0.008), k % 3 ? "rgba(122,104,70,.6)" : "rgba(255,246,222,.8)");
  feather(g, 0.6, 0.99);
}

/** Open campo: soft rolling swells (the coxilhas of the Pampa), grass strokes; flowers in arg "c" (close zoom). */
export function paintCampo(g, upx, v, arg) {
  const r = rng(v * 677 + 3), px = 1 / upx;
  hexClip(g, 0.99);
  const swells = [[-0.35, -0.42, 0.75], [0.4, -0.05, 0.8], [-0.25, 0.42, 0.85]];
  for (const [x, y, w] of swells) {
    const cx = x + (r() - 0.5) * 0.3, cy = y + (r() - 0.5) * 0.2, h = 0.26 + r() * 0.1;
    g.save();
    g.beginPath();
    g.moveTo(cx - w, cy + h * 0.7);
    g.bezierCurveTo(cx - w * 0.45, cy - h * 0.35, cx + w * 0.25, cy - h * 0.55, cx + w, cy + h * 0.7);
    g.closePath();
    g.clip();
    const gr = g.createLinearGradient(cx - w * 0.2, cy - h * 0.4, cx + w * 0.12, cy + h * 0.75);
    gr.addColorStop(0, "rgba(238,244,166,.62)");
    gr.addColorStop(0.4, "rgba(186,214,104,.3)");
    gr.addColorStop(1, "rgba(70,112,38,0)");
    g.fillStyle = gr;
    g.fillRect(cx - w, cy - h, w * 2, h * 2);
    g.restore();
    // shade in the hollow behind the crest
    g.beginPath();
    g.moveTo(cx - w * 0.7, cy + h * 0.28);
    g.bezierCurveTo(cx - w * 0.35, cy - h * 0.38, cx + w * 0.25, cy - h * 0.55, cx + w * 0.85, cy + h * 0.42);
    g.strokeStyle = "rgba(66,100,34,.28)";
    g.lineWidth = 0.028;
    g.stroke();
  }
  blades(g, r, Math.min(260, upx * 1.6), ["rgba(70,108,34,.42)", "rgba(214,226,128,.55)", "rgba(130,164,60,.45)"], px, 0.032);
  if (arg === "c") for (let k = 0; k < 14; k++) disc(g, (r() - 0.5) * 1.3, (r() - 0.5) * 1.4, Math.max(px * 1.1, 0.009), ["#f6e27a", "#fbf6ea", "#d79ac8"][k % 3]);
  feather(g, 0.66, 1);
}

/** Pantanal: round bays rimmed with green, flooded grass and a winding corixo. */
export function paintPantanal(g, upx, v) {
  const r = rng(v * 211 + 41), px = 1 / upx;
  hexClip(g, 0.98);
  for (let k = 0; k < 8; k++) patch(g, r, ["rgba(120,186,170,.36)", "rgba(166,196,96,.34)", "rgba(66,126,84,.28)"][k % 3], 1.5, 1.6, 0.26, 0.16);
  if (v % 2) {
    g.beginPath();
    g.moveTo(-0.95, (r() - 0.5) * 0.9);
    g.bezierCurveTo(-0.4, -0.5 + r(), 0.2, -0.5 + r(), 0.95, (r() - 0.5) * 0.9);
    g.strokeStyle = "rgba(120,158,84,.7)";
    g.lineWidth = 0.075;
    g.stroke();
    g.strokeStyle = "#4b93a0";
    g.lineWidth = 0.042;
    g.stroke();
  }
  const pools = [];
  for (let tries = 0; tries < 40 && pools.length < 5 + (v % 3); tries++) {
    const rx = 0.07 + r() * 0.13, p = { x: (r() - 0.5) * 1.25, y: (r() - 0.5) * 1.3, rx, ry: rx * (0.62 + r() * 0.12) };
    if (pools.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > p.rx + q.rx + 0.06)) pools.push(p);
  }
  for (const p of pools) {
    const seed = Math.floor(r() * 1e6);
    pool(g, () => blobPath(g, p.x, p.y, p.rx, p.ry, rng(seed), 10, 0.14), p, px, { deep: "#2f7f98", light: "#7cc4c8", bank: "rgba(112,158,72,.85)" });
    if (upx > 36) for (let k = 0; k < 4; k++) disc(g, p.x + (r() - 0.3) * p.rx, p.y + (r() - 0.1) * p.ry * 0.8, 0.012, "#84b552");
  }
  blades(g, r, Math.min(180, upx * 1.2), ["rgba(54,104,52,.45)", "rgba(196,218,120,.55)"], px, 0.035);
  for (const p of pools) reeds(g, r, p.x + p.rx * 0.8, p.y + p.ry * 0.95, px, 5, 0.08);
  feather(g, 0.64, 0.99);
}

/** Other wetlands: irregular dark pools between reeds. */
export function paintMarsh(g, upx, v) {
  const r = rng(v * 223 + 47), px = 1 / upx;
  hexClip(g, 0.98);
  for (let k = 0; k < 8; k++) patch(g, r, ["rgba(38,84,54,.32)", "rgba(142,184,98,.3)"][k % 2], 1.4, 1.5, 0.26, 0.17);
  const pools = [];
  for (let k = 0, n = 3 + Math.floor(r() * 3); k < n; k++) pools.push({ x: (r() - 0.5) * 1.1, y: (r() - 0.5) * 1.2, rx: 0.12 + r() * 0.14, ry: 0.05 + r() * 0.05 });
  for (const p of pools) {
    const seed = Math.floor(r() * 1e6);
    pool(g, () => blobPath(g, p.x, p.y, p.rx, p.ry, rng(seed), 10, 0.4), p, px, { deep: "#2a5a5c", light: "#4f8f88" });
  }
  for (const p of pools) {
    reeds(g, r, p.x - p.rx * 0.9, p.y + p.ry * 0.7, px);
    reeds(g, r, p.x + p.rx * 0.8, p.y + p.ry, px);
  }
  feather(g, 0.62, 0.98);
}

/** Várzea: oxbow lakes of a big river showing through the canopy. */
export function paintVarzea(g, upx, v) {
  const r = rng(v * 331 + 19);
  for (let k = 0, n = 1 + (v % 3); k < n; k++) {
    const x = (r() - 0.5) * 0.9, y = (r() - 0.5) * 0.9, R2 = 0.13 + r() * 0.12, a0 = r() * TAU, a1 = a0 + 2 + r() * 1.8;
    const arc = (w, style) => {
      g.beginPath();
      g.ellipse(x, y, R2, R2 * 0.7, 0, a0, a1);
      g.strokeStyle = style;
      g.lineWidth = w;
      g.stroke();
    };
    arc(0.1, "rgba(72,118,54,.75)");
    arc(0.06, "#35605a");
    arc(0.036, "#4f7f74");
  }
}

/** Dune field with rain lagoons (Lençóis): long crescent ridges of white sand, turquoise water in the hollows. */
export function paintDunes(g, upx, v) {
  const r = rng(v * 541 + 3), px = 1 / upx;
  hexClip(g, 0.99);
  const sand = g.createLinearGradient(-0.8, -0.9, 0.8, 0.9);
  sand.addColorStop(0, "#fdf6e4");
  sand.addColorStop(1, "#eeddb8");
  g.fillStyle = sand;
  g.fillRect(-1, -1.1, 2, 2.2);
  const rows = 6;
  for (let k = 0; k < rows; k++) {
    const y = -0.95 + (k * 1.9) / (rows - 1), p = r() * TAU, amp = 0.05 + r() * 0.03, f = 6 + r() * 2.5;
    const crest = (x) => y + Math.sin(x * f + p) * amp + Math.sin(x * f * 0.45 + p * 2) * 0.035;
    // lagoons in the hollow below the ridge
    for (let x = -0.95 + r() * 0.2; x < 0.95; x += 0.26 + r() * 0.24) {
      if (r() < 0.25) continue;
      const rx = 0.09 + r() * 0.07, q = { x, y: crest(x) + 0.155, rx, ry: 0.034 + r() * 0.018 };
      const gr = g.createRadialGradient(q.x, q.y, 0, q.x, q.y, rx);
      gr.addColorStop(0, "#1f9fb4");
      gr.addColorStop(0.65, "#4fc7c8");
      gr.addColorStop(1, "#a8e8dc");
      blobPath(g, q.x, q.y, q.rx, q.ry, r, 8, 0.3);
      g.fillStyle = gr;
      g.fill();
    }
    // slip face in shade, then the bright crest
    g.beginPath();
    for (let x = -1; x <= 1.001; x += 0.05) x === -1 ? g.moveTo(x, crest(x)) : g.lineTo(x, crest(x));
    for (let x = 1; x >= -1.001; x -= 0.05) g.lineTo(x, crest(x) + 0.035 + 0.05 * (0.5 + 0.5 * Math.sin(x * f + p + 1.2)));
    g.closePath();
    const sh = g.createLinearGradient(0, y - 0.05, 0, y + 0.14);
    sh.addColorStop(0, "rgba(176,138,84,.75)");
    sh.addColorStop(1, "rgba(214,184,132,.1)");
    g.fillStyle = sh;
    g.fill();
    g.beginPath();
    for (let x = -1; x <= 1.001; x += 0.05) x === -1 ? g.moveTo(x, crest(x)) : g.lineTo(x, crest(x));
    g.strokeStyle = "#fffdf4";
    g.lineWidth = Math.max(px * 1.2, 0.014);
    g.stroke();
  }
  feather(g, 0.84, 1);
}

/** A few free-standing dunes with a lagoon, for cells with sand among other cover. */
export function paintDune(g, upx, v) {
  const r = rng(v * 223 + 7), px = 1 / upx;
  const w = 0.32 + r() * 0.08, h = 0.12 + r() * 0.04, cx = (r() - 0.5) * 0.08;
  softShadow(g, 0.1, 0.03, w * 1.1, 0.05, 0.18);
  if (v % 2) {
    blobPath(g, w * 0.55, 0.055, 0.13, 0.035, r, 8, 0.25);
    g.fillStyle = "#45bcc4";
    g.fill();
  }
  g.beginPath();
  g.moveTo(-w, 0.02);
  g.quadraticCurveTo(cx - w * 0.4, -h * 1.1, cx + 0.04, -h);
  g.quadraticCurveTo(cx + w * 0.5, -h * 0.6, w, 0.03);
  g.quadraticCurveTo(0, 0.07, -w, 0.02);
  let gr = g.createLinearGradient(-w, -h, w * 0.3, 0.05);
  gr.addColorStop(0, "#fdf4dc");
  gr.addColorStop(1, "#e6d0a0");
  g.fillStyle = gr;
  g.fill();
  g.beginPath();
  g.moveTo(cx + 0.04, -h);
  g.quadraticCurveTo(cx + w * 0.5, -h * 0.6, w, 0.03);
  g.quadraticCurveTo(cx + w * 0.35, 0.02, cx + 0.1, -h * 0.25);
  g.closePath();
  gr = g.createLinearGradient(cx, -h, w, 0);
  gr.addColorStop(0, "#b8935c");
  gr.addColorStop(1, "#d5b680");
  g.fillStyle = gr;
  g.fill();
  g.beginPath();
  g.moveTo(-w * 0.6, -h * 0.55);
  g.quadraticCurveTo(cx - w * 0.3, -h * 1.05, cx + 0.04, -h);
  g.quadraticCurveTo(cx + w * 0.5, -h * 0.6, w * 0.9, 0.02);
  g.strokeStyle = "rgba(255,253,240,.9)";
  g.lineWidth = Math.max(px * 1.2, 0.01);
  g.stroke();
}

/** Red termite mound (cupinzeiro), a landmark of cerrado and pasture. */
export function paintTermite(g, upx, v) {
  const r = rng(v * 91 + 7), px = 1 / upx, w = 0.036 + r() * 0.012, h = 0.085 + r() * 0.04;
  softShadow(g, w * 0.9, 0, w * 1.8, w * 0.5, 0.35);
  g.beginPath();
  g.moveTo(-w, 0);
  g.bezierCurveTo(-w, -h * 0.7, -w * 0.4, -h, w * 0.05, -h);
  g.bezierCurveTo(w * 0.6, -h, w, -h * 0.6, w, 0);
  g.closePath();
  g.strokeStyle = "rgba(70,30,14,.8)";
  g.lineWidth = px * 1.5;
  g.stroke();
  const gr = g.createLinearGradient(-w, -h, w, 0);
  gr.addColorStop(0, "#e29a63");
  gr.addColorStop(0.5, "#b9653a");
  gr.addColorStop(1, "#743820");
  g.fillStyle = gr;
  g.fill();
}

/** Centre-pivot irrigation laid over the fields of the western Bahia and the high cerrado. */
export function paintPivot(g, upx, v) {
  const r = rng(v * 557 + 19), px = 1 / upx, pr = 0.3, ripe = v % 3 === 2;
  disc(g, 0.012, 0.012, pr + Math.max(px, 0.008), "rgba(84,44,20,.4)");
  const gr = g.createRadialGradient(-pr * 0.35, -pr * 0.35, pr * 0.05, 0, 0, pr);
  gr.addColorStop(0, ripe ? "#e6cd72" : "#a4ca58");
  gr.addColorStop(1, ripe ? "#c19c45" : "#5c8d33");
  disc(g, 0, 0, pr, gr);
  if (upx * pr <= 10) return;
  g.strokeStyle = ripe ? "rgba(110,80,20,.3)" : "rgba(30,60,10,.3)";
  g.lineWidth = Math.max(px, 0.005);
  for (const f of [0.3, 0.52, 0.74, 0.92]) {
    g.beginPath();
    g.arc(0, 0, pr * f, 0, TAU);
    g.stroke();
  }
  const a = r() * TAU;
  g.strokeStyle = "rgba(245,245,235,.8)";
  g.lineWidth = Math.max(px * 1.2, 0.007);
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(Math.cos(a) * pr, Math.sin(a) * pr);
  g.stroke();
}

// --- farm buildings ------------------------------------------------------------------------------------------------------

/** A block in the same slanted view as the city art: front gable or wall, side wall and roof. */
function shed(g, x, y, w, h, d, wall, roof, px) {
  const D = [d, -d * 0.42];
  const quad = (pts, fill) => {
    poly(g, pts);
    g.strokeStyle = "rgba(44,26,16,.75)";
    g.lineWidth = px * 1.5;
    g.stroke();
    g.fillStyle = fill;
    g.fill();
  };
  const rise = h * 0.6, mid = y - h - rise;
  quad([[x + w, y], [x + w + D[0], y + D[1]], [x + w + D[0], y - h + D[1]], [x + w, y - h]], wall[1]);
  quad([[x + w, y - h], [x + w / 2, mid], [x + w / 2 + D[0], mid + D[1]], [x + w + D[0], y - h + D[1]]], roof[1]);
  quad([[x, y], [x + w, y], [x + w, y - h], [x + w / 2, mid], [x, y - h]], wall[0]);
  g.strokeStyle = roof[0];
  g.lineWidth = Math.max(px * 1.6, 0.014);
  g.beginPath();
  g.moveTo(x - w * 0.06, y - h + 0.004);
  g.lineTo(x + w / 2, mid);
  g.lineTo(x + w * 1.06, y - h + 0.004);
  g.stroke();
}

const TERRA = ["#df7d4c", "#b9532f"], WHITE = ["#f8f0de", "#cfc1a8"];

/** Farmsteads. arg "sitio": white house with a terracotta roof; "silo": grain silos and a shed; "fazenda": a big house. */
export function paintFarm(g, upx, v, arg) {
  const r = rng(v * 71 + arg.length), px = 1 / upx;
  softShadow(g, 0.1, 0.01, 0.3, 0.075, 0.34);
  if (arg === "silo") {
    for (let k = 0; k < 3; k++) {
      const sx = -0.24 + k * 0.105, w = 0.045, h = 0.2, y = -0.02 - k * 0.012;
      const gr = g.createLinearGradient(sx - w, 0, sx + w, 0);
      gr.addColorStop(0, "#fbfaf4");
      gr.addColorStop(0.5, "#cdd0cf");
      gr.addColorStop(1, "#858b8d");
      g.beginPath();
      g.moveTo(sx - w, y);
      g.lineTo(sx - w, y - h);
      g.lineTo(sx, y - h - 0.055);
      g.lineTo(sx + w, y - h);
      g.lineTo(sx + w, y);
      g.closePath();
      g.strokeStyle = "rgba(40,44,48,.7)";
      g.lineWidth = px * 1.4;
      g.stroke();
      g.fillStyle = gr;
      g.fill();
      if (upx > 40) {
        g.strokeStyle = "rgba(60,66,70,.25)";
        g.lineWidth = px * 0.8;
        g.beginPath();
        for (let t = 0.2; t < 1; t += 0.2) {
          g.moveTo(sx - w, y - h * t);
          g.lineTo(sx + w, y - h * t);
        }
        g.stroke();
      }
    }
    shed(g, 0.07, 0.02, 0.13, 0.07, 0.15, ["#e9e6dc", "#b3b0a6"], ["#a9bcc4", "#7d919b"], px);
    return;
  }
  const big = arg === "fazenda";
  shed(g, -0.17, 0, big ? 0.17 : 0.13, big ? 0.085 : 0.07, big ? 0.2 : 0.13, WHITE, TERRA, px);
  if (upx > 34) {
    g.fillStyle = "#3f6f94";
    const w = big ? 0.17 : 0.13;
    g.fillRect(-0.17 + w * 0.4, -0.05, w * 0.2, 0.05);
    g.fillRect(-0.17 + w * 0.12, -0.052, w * 0.15, 0.024);
    g.fillRect(-0.17 + w * 0.72, -0.052, w * 0.15, 0.024);
  }
  const pts = [];
  for (let k = 0; k <= 6; k++) pts.push([0.16 + k * 0.022, 0.03 + (r() - 0.5) * 0.02]);
  treeLine(g, pts, 0.05, px, r);
}
