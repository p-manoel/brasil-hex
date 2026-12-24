// Sites on hexes: wonder tiles (natural wonders, world wonders, landmarks, universities) and their name plaques. All
// original art drawn in code; painted once per (kind, size bucket) into sprites (render/art/sprites.js) and stamped
// into the CACHED static map by ext/layers/ (never per frame).
//
//   WONDER_KINDS, WONDER_MOTIFS, MOTIF_LABELS, drawWonder(ctx, kind, x, y, size, {rank, motif, variant})
//   drawPlaque(ctx, text, x, y, {kind, sub, scale})              screen-space name plate (css px)
import { bucketPx, deviceScale, getSprite, drawSprite } from "./sprites.js";
import { T } from "../../i18n.js";

const TAU = Math.PI * 2;

function stamp(ctx, key, x, y, size, box, paint) {
  const k = size / 2;
  const upx = bucketPx(deviceScale(ctx) * k, { min: 3, max: 220 });
  const spr = getSprite(key, upx, box, paint);
  drawSprite(ctx, spr, x, y, k);
}

function ink(g, upx, wPx = 1.1, col = "rgba(28,20,10,.92)") {
  g.lineWidth = wPx / upx;
  g.strokeStyle = col;
  g.stroke();
}

function groundShadow(g, y = 0.72, rx = 0.95, ry = 0.24, a = 0.3) {
  g.fillStyle = `rgba(18,12,4,${a})`;
  g.beginPath();
  g.ellipse(0, y, rx, ry, 0, 0, TAU);
  g.fill();
}

function star(g, x, y, r, n = 5, inner = 0.45, rot = -Math.PI / 2) {
  for (let k = 0; k < n * 2; k++) {
    const a = rot + (k * Math.PI) / n;
    const rr = k % 2 ? r * inner : r;
    k ? g.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a)) : g.moveTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
  }
  g.closePath();
}

function flag(g, upx, x, y, h, col) {
  g.strokeStyle = "#3a2c1c";
  g.lineWidth = Math.max(1 / upx, 0.05);
  g.beginPath();
  g.moveTo(x, y); g.lineTo(x, y - h);
  g.stroke();
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(x, y - h); g.quadraticCurveTo(x + 0.22, y - h - 0.05, x + 0.4, y - h + 0.05);
  g.lineTo(x + 0.4, y - h + 0.25); g.quadraticCurveTo(x + 0.22, y - h + 0.18, x, y - h + 0.22);
  g.closePath();
  g.fill();
  ink(g, upx, 0.8);
}

// --- wonders --------------------------------------------------------------------------------------------------------

export const WONDER_KINDS = {
  natural: { name: T("Maravilha natural", "Natural wonder"), ring: "#8fd07a", base: "#3f6a34", icon: "w-natural" },
  world: { name: T("Maravilha mundial", "World wonder"), ring: "#f0d27a", base: "#7a5a14", icon: "w-world" },
  landmark: { name: T("Marco nacional", "National landmark"), ring: "#ecc46a", base: "#6a4a1c", icon: "w-landmark" },
  university: { name: T("Grande universidade", "Great university"), ring: "#8fb8ec", base: "#2c4a78", icon: "w-university" },
};

/**
 * Wonder motifs: what stands on the plinth. Each wonder gets the motif that says what the site is (ext/layers/model.js
 * maps wonder ids to motifs); `variant` only picks a fallback for an id it does not know.
 */
export const WONDER_MOTIFS = {
  natural: ["waterfall", "tepui", "sugarloaf", "dunes", "wetland", "reef", "coast", "canyon", "cave", "rainforest", "confluence", "peak"],
  world: ["colonial", "modernist", "sugarloaf", "theatre", "archaeology", "ruins", "statue", "fort"],
  landmark: ["statue", "fort", "theatre", "dam", "bridge", "university", "launch", "synchrotron", "port", "obelisk", "memorial"],
  university: ["university", "spire", "redhall"],
};
export const MOTIF_LABELS = {
  waterfall: T("Cachoeira", "Waterfall"), tepui: T("Tepui", "Tepui"), sugarloaf: T("Pão de Açúcar e estátua", "Sugarloaf and statue"),
  dunes: T("Dunas e lagoas", "Dunes and lagoons"), wetland: T("Área alagada", "Wetland"), reef: T("Ilha e recife", "Reef island"),
  coast: T("Litoral e farol", "Coast and lighthouse"), canyon: T("Cânion", "Canyon"), cave: T("Caverna", "Cave"),
  rainforest: T("Floresta tropical", "Rainforest"), confluence: T("Encontro de rios", "River confluence"), peak: T("Pico", "Peak"),
  colonial: T("Cidade colonial", "Colonial town"), modernist: T("Cidade modernista", "Modernist city"), fort: T("Forte", "Fort"),
  theatre: T("Teatro", "Theatre"), archaeology: T("Sítio arqueológico", "Archaeological site"), ruins: T("Ruínas das missões", "Mission ruins"),
  statue: T("Estátua", "Statue"), dam: T("Usina hidrelétrica", "Dam"), bridge: T("Ponte", "Bridge"), university: T("Universidade", "University"),
  launch: T("Centro de lançamento", "Launch site"), synchrotron: T("Acelerador síncrotron", "Synchrotron"), port: T("Porto", "Port"),
  obelisk: T("Obelisco", "Obelisk"), memorial: T("Arco memorial", "Memorial arch"), spire: T("Torre", "Bell tower"), redhall: T("Salão com cúpula", "Domed hall"),
};
const FALLBACK = {
  natural: ["peak", "rainforest", "waterfall"], world: ["colonial", "ruins", "theatre"],
  university: ["university", "redhall", "spire"], landmark: ["obelisk", "memorial", "fort"],
};

/**
 * A wonder tile: a raised round plinth with a gold rim (the wonder "seal"), and the wonder itself on top, drawn from
 * its `motif` (see WONDER_MOTIFS). Without a motif, `variant` picks one of three generic ones for the kind.
 */
export function drawWonder(ctx, kind, x, y, size, { variant = 0, rank = null, motif = null } = {}) {
  const fb = FALLBACK[kind] || FALLBACK.landmark;
  const mo = motif && MOTIF_LABELS[motif] ? motif : fb[((variant % 3) + 3) % 3];
  const top = rank != null && rank <= 3 ? 1 : 0;
  stamp(ctx, `site:wonder:${kind}:${mo}:${top}`, x, y, size, { x0: -1.2, y0: -1.45, x1: 1.2, y1: 1.1 }, (g, upx) => paintWonder(g, upx, kind, mo, top));
}

function plinth(g, upx, pal, top) {
  groundShadow(g, 0.66, 1.05, 0.3, 0.35);
  // drum
  g.fillStyle = "#5a4a32";
  g.beginPath();
  g.ellipse(0, 0.5, 0.98, 0.34, 0, 0, Math.PI);
  g.lineTo(-0.98, 0.36);
  g.ellipse(0, 0.36, 0.98, 0.34, 0, Math.PI, 0, true);
  g.closePath();
  g.fill();
  ink(g, upx, 1);
  g.beginPath();
  g.ellipse(0, 0.36, 0.98, 0.34, 0, 0, TAU);
  g.fillStyle = pal.base;
  g.fill();
  g.lineWidth = Math.max(1.6 / upx, top ? 0.09 : 0.06);
  g.strokeStyle = top ? "#f2d27a" : "#c9a45c";
  g.stroke();
  ink(g, upx, 0.7, "rgba(40,26,6,.8)");
}

function paintWonder(g, upx, kind, motif, top) {
  const pal = WONDER_KINDS[kind] || WONDER_KINDS.landmark;
  plinth(g, upx, pal, top);
  (MOTIF_PAINT[motif] || MOTIF_PAINT.obelisk)(g, upx);
  if (top) {
    // a small gold star for the top three of a rule
    g.beginPath();
    star(g, 0.82, -1.18, 0.2, 5, 0.45);
    g.fillStyle = "#f2d27a";
    g.fill();
    ink(g, upx, 0.8, "rgba(60,40,6,.9)");
  }
}

function paintPeak(g, upx) {
  // bare granite summits above a belt of cloud and dense cloud forest (no snow, no conifers)
  poly(g, [-0.92, 0.2, -0.6, -0.5, -0.46, -0.74, -0.3, -0.66, -0.14, -0.4, 0.04, -0.66, 0.16, -1.04, 0.34, -1.18, 0.48, -0.96, 0.58, -0.56, 0.92, 0.2]);
  fillInk(g, upx, "#8a7a6c", 1.1);
  poly(g, [0.34, -1.18, 0.48, -0.96, 0.58, -0.56, 0.92, 0.2, 0.3, 0.2, 0.42, -0.5]);
  g.fillStyle = "rgba(40,20,10,.25)"; g.fill();
  line(g, upx, "rgba(52,38,30,.55)", 0.9, 0.035, [[0.24, -0.92, 0.12, -0.34], [0.34, -0.8, 0.32, -0.36], [-0.46, -0.62, -0.58, -0.26], [-0.4, -0.52, -0.34, -0.24]]);
  for (const [x, y, rx] of [[-0.5, -0.12, 0.38], [0.02, -0.18, 0.26], [0.56, -0.1, 0.36]]) blob(g, upx, x, y, rx, 0.1, "#eef2f4", 0.5);
  for (const [x, y, r, c] of [[-0.74, 0.14, 0.22, "#2f6a2c"], [-0.4, 0.08, 0.23, "#46883a"], [-0.02, 0.1, 0.24, "#357a2e"], [0.38, 0.06, 0.23, "#4d923a"], [0.74, 0.14, 0.22, "#2f6a2c"],
    [-0.56, 0.3, 0.2, "#3f7a32"], [-0.18, 0.32, 0.21, "#2c6028"], [0.2, 0.3, 0.2, "#46883a"], [0.56, 0.31, 0.2, "#357a2e"]]) blob(g, upx, x, y, r, r * 0.75, c, 0.8);
}

function paintUniversity(g, upx, v) {
  const stone = "#e8dcc2", shade = "#c8b894", roof = v === 1 ? "#8a3a2a" : v === 2 ? "#4a7650" : "#3e6a8a";
  // main hall
  g.fillStyle = stone;
  g.beginPath();
  g.rect(-0.82, -0.2, 1.3, 0.56);
  g.fill();
  ink(g, upx, 1);
  // portico columns
  g.fillStyle = shade;
  for (let c = 0; c < 5; c++) g.fillRect(-0.68 + c * 0.24, -0.08, 0.08, 0.42);
  // pediment
  g.fillStyle = stone;
  g.beginPath();
  g.moveTo(-0.9, -0.18); g.lineTo(-0.17, -0.52); g.lineTo(0.56, -0.18); g.closePath();
  g.fill();
  ink(g, upx, 1);
  // dome
  g.fillStyle = roof;
  g.beginPath();
  g.moveTo(-0.48, -0.42); g.bezierCurveTo(-0.46, -0.95, 0.12, -0.95, 0.14, -0.42); g.closePath();
  g.fill();
  ink(g, upx, 1);
  g.fillStyle = "#f2d27a";
  g.beginPath(); g.arc(-0.17, -0.86, 0.06, 0, TAU); g.fill();
  // bell tower
  g.fillStyle = stone;
  g.beginPath();
  g.rect(0.52, -0.82, 0.3, 1.18);
  g.fill();
  ink(g, upx, 1);
  g.fillStyle = roof;
  g.beginPath();
  g.moveTo(0.48, -0.8); g.lineTo(0.67, -1.22); g.lineTo(0.86, -0.8); g.closePath();
  g.fill();
  ink(g, upx, 1);
  g.beginPath(); g.arc(0.67, -0.6, 0.09, 0, TAU);
  g.fillStyle = "#fbf4e0"; g.fill(); ink(g, upx, 0.8);
  g.fillStyle = "#3a2e20";
  g.fillRect(0.62, -0.38, 0.1, 0.16);
  // steps
  g.fillStyle = "#d4c6a6";
  g.fillRect(-0.86, 0.32, 1.38, 0.08);
}

function paintLandmark(g, upx, v) {
  const stone = "#ece2cc";
  if (v === 1) {
    // a tall memorial arch
    g.fillStyle = stone;
    g.beginPath();
    g.moveTo(-0.7, 0.36); g.lineTo(-0.7, -0.72); g.lineTo(0.7, -0.72); g.lineTo(0.7, 0.36);
    g.lineTo(0.3, 0.36); g.lineTo(0.3, -0.1); g.bezierCurveTo(0.3, -0.46, -0.3, -0.46, -0.3, -0.1); g.lineTo(-0.3, 0.36);
    g.closePath();
    g.fill();
    ink(g, upx, 1.1);
    g.fillStyle = "#d6c8a8";
    g.fillRect(-0.76, -0.86, 1.52, 0.16);
    g.strokeStyle = "rgba(28,20,10,.9)";
    g.lineWidth = 1 / upx;
    g.strokeRect(-0.76, -0.86, 1.52, 0.16);
  } else if (v === 2) {
    // a domed rotunda memorial
    g.fillStyle = stone;
    g.beginPath();
    g.rect(-0.72, -0.25, 1.44, 0.6);
    g.fill();
    ink(g, upx, 1);
    g.fillStyle = "#cfc0a0";
    for (let c = 0; c < 6; c++) g.fillRect(-0.62 + c * 0.24, -0.18, 0.08, 0.5);
    g.fillStyle = "#e2d6bc";
    g.beginPath();
    g.moveTo(-0.62, -0.25); g.bezierCurveTo(-0.6, -1.0, 0.6, -1.0, 0.62, -0.25); g.closePath();
    g.fill();
    ink(g, upx, 1);
  } else {
    // an obelisk in front of a low colonnade
    g.fillStyle = "#d8ccb0";
    g.beginPath();
    g.rect(-0.85, -0.05, 1.7, 0.4);
    g.fill();
    ink(g, upx, 0.9);
    g.fillStyle = "#c4b694";
    for (let c = 0; c < 7; c++) g.fillRect(-0.78 + c * 0.24, 0.02, 0.07, 0.3);
    g.fillStyle = stone;
    g.beginPath();
    g.moveTo(-0.14, 0.36); g.lineTo(-0.09, -0.98); g.lineTo(0, -1.12); g.lineTo(0.09, -0.98); g.lineTo(0.14, 0.36); g.closePath();
    g.fill();
    ink(g, upx, 1.1);
    g.fillStyle = "rgba(0,0,0,.14)";
    g.beginPath();
    g.moveTo(0, -1.12); g.lineTo(0.09, -0.98); g.lineTo(0.14, 0.36); g.lineTo(0.02, 0.36); g.closePath();
    g.fill();
  }
}

// --- wonder motifs (all in plinth units: ground at y ≈ 0.36, the top of the box at y = -1.45) -----------------------

function poly(g, pts) {
  g.beginPath();
  for (let k = 0; k < pts.length; k += 2) (k ? g.lineTo : g.moveTo).call(g, pts[k], pts[k + 1]);
  g.closePath();
}
function fillInk(g, upx, fill, w = 1) {
  g.fillStyle = fill;
  g.fill();
  ink(g, upx, w);
}
function water(g, upx, y0 = 0.2) {
  g.beginPath();
  g.ellipse(0, 0.36, 0.96, 0.33, 0, 0, TAU);
  g.save();
  g.clip();
  g.fillStyle = "#4f9ccc";
  g.fillRect(-1, y0, 2, 1);
  g.strokeStyle = "rgba(230,245,255,.75)";
  g.lineWidth = 0.9 / upx;
  g.beginPath();
  for (const [x, y] of [[-0.6, y0 + 0.14], [0.1, y0 + 0.24], [0.5, y0 + 0.12], [-0.25, y0 + 0.32]]) {
    g.moveTo(x - 0.14, y); g.quadraticCurveTo(x - 0.07, y - 0.05, x, y); g.quadraticCurveTo(x + 0.07, y + 0.05, x + 0.14, y);
  }
  g.stroke();
  g.restore();
}

function paintCanyon(g, upx) {
  // far butte, then two mesas with a gorge and a river between
  poly(g, [-0.2, 0.1, -0.14, -0.86, 0.12, -0.92, 0.18, 0.1]);
  fillInk(g, upx, "#c98256", 0.9);
  const left = [-0.94, 0.36, -0.94, -0.3, -0.84, -0.44, -0.4, -0.44, -0.3, -0.3, -0.24, -0.1, -0.12, 0.36];
  const right = [0.06, 0.36, 0.16, -0.5, 0.26, -0.66, 0.84, -0.66, 0.94, -0.5, 0.94, 0.36];
  for (const pts of [left, right]) {
    poly(g, pts);
    g.fillStyle = "#b85a34";
    g.fill();
    g.save();
    g.clip();
    g.strokeStyle = "rgba(255,214,160,.6)";
    g.lineWidth = Math.max(1 / upx, 0.05);
    g.beginPath();
    for (const y of [-0.42, -0.24, -0.04, 0.16]) { g.moveTo(-1, y); g.lineTo(1, y + 0.03); }
    g.stroke();
    g.fillStyle = "rgba(60,20,6,.22)";
    g.fillRect(pts === left ? -0.4 : 0.6, -1, 0.4, 2);
    g.restore();
    poly(g, pts);
    ink(g, upx, 1.1);
  }
  // gorge shadow and river
  poly(g, [-0.12, 0.36, -0.2, -0.05, 0.12, -0.05, 0.06, 0.36]);
  g.fillStyle = "#6a2e18";
  g.fill();
  poly(g, [-0.06, 0.36, -0.03, 0.02, 0.02, 0.02, 0.04, 0.36]);
  g.fillStyle = "#5fa8d8";
  g.fill();
}

function paintCoast(g, upx) {
  water(g, upx, 0.24);
  // dune with sea grass
  g.beginPath();
  g.moveTo(-0.95, 0.32); g.bezierCurveTo(-0.6, 0.02, 0.1, 0.0, 0.55, 0.3); g.closePath();
  fillInk(g, upx, "#e2cc96", 0.9);
  g.strokeStyle = "#7a8a3a";
  g.lineWidth = Math.max(0.9 / upx, 0.04);
  g.beginPath();
  for (const x of [-0.7, -0.62, 0.26, 0.34]) { g.moveTo(x, 0.22); g.lineTo(x - 0.05, 0.06); g.moveTo(x, 0.22); g.lineTo(x + 0.05, 0.08); }
  g.stroke();
  // lighthouse
  poly(g, [-0.36, 0.14, -0.28, -0.82, -0.04, -0.82, 0.04, 0.14]);
  g.fillStyle = "#f4f1ea";
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = "#b8402e";
  g.fillRect(-0.4, -0.58, 0.5, 0.16);
  g.fillRect(-0.4, -0.22, 0.5, 0.16);
  g.restore();
  poly(g, [-0.36, 0.14, -0.28, -0.82, -0.04, -0.82, 0.04, 0.14]);
  ink(g, upx, 1);
  g.beginPath(); g.rect(-0.3, -1.02, 0.28, 0.2);
  fillInk(g, upx, "#f2d27a", 0.9);
  poly(g, [-0.36, -1.02, -0.16, -1.22, 0.04, -1.02]);
  fillInk(g, upx, "#3a3430", 0.9);
  // light beams
  g.fillStyle = "rgba(255,236,160,.45)";
  poly(g, [-0.02, -0.96, 0.7, -1.18, 0.7, -0.82]);
  g.fill();
}

function paintBridge(g, upx) {
  water(g, upx, 0.12);
  // headlands
  poly(g, [-0.96, 0.36, -0.96, -0.12, -0.7, -0.2, -0.5, 0.2, -0.5, 0.36]);
  fillInk(g, upx, "#6f8a4a", 0.9);
  poly(g, [0.96, 0.36, 0.96, -0.06, 0.72, -0.14, 0.52, 0.2, 0.52, 0.36]);
  fillInk(g, upx, "#6f8a4a", 0.9);
  const red = "#5a6672"; // painted steel
  // main cable and hangers
  g.strokeStyle = red;
  g.lineWidth = Math.max(1.2 / upx, 0.05);
  g.beginPath();
  g.moveTo(-0.96, -0.02); g.quadraticCurveTo(-0.66, -0.35, -0.44, -0.92); g.quadraticCurveTo(0, 0.0, 0.44, -0.92); g.quadraticCurveTo(0.66, -0.35, 0.96, -0.02);
  g.stroke();
  g.lineWidth = Math.max(0.7 / upx, 0.025);
  g.beginPath();
  for (let k = -3; k <= 3; k++) {
    const x = k * 0.11, t = (x + 0.44) / 0.88, yc = (1 - t) * (1 - t) * -0.92 + 2 * (1 - t) * t * 0 + t * t * -0.92;
    g.moveTo(x, yc); g.lineTo(x, 0.04);
  }
  g.stroke();
  // deck
  g.beginPath(); g.rect(-0.96, 0.02, 1.92, 0.08);
  fillInk(g, upx, red, 0.9);
  // towers
  for (const tx of [-0.44, 0.44]) {
    g.beginPath(); g.rect(tx - 0.08, -1.02, 0.05, 1.24); g.rect(tx + 0.03, -1.02, 0.05, 1.24);
    g.rect(tx - 0.08, -0.98, 0.16, 0.05); g.rect(tx - 0.08, -0.62, 0.16, 0.05); g.rect(tx - 0.08, -0.28, 0.16, 0.05);
    fillInk(g, upx, red, 0.8);
  }
}

function paintDam(g, upx) {
  // canyon walls, the reservoir behind, the curved wall and the river below
  poly(g, [-0.96, 0.36, -0.96, -0.74, -0.56, -0.8, -0.38, 0.36]);
  fillInk(g, upx, "#b8683e", 1);
  poly(g, [0.96, 0.36, 0.96, -0.74, 0.56, -0.8, 0.38, 0.36]);
  fillInk(g, upx, "#a85a34", 1);
  g.beginPath(); g.moveTo(-0.6, -0.62); g.quadraticCurveTo(0, -0.74, 0.6, -0.62); g.lineTo(0.6, -0.5); g.lineTo(-0.6, -0.5); g.closePath();
  g.fillStyle = "#3f8cc0"; g.fill();
  g.beginPath();
  g.moveTo(-0.6, -0.56); g.quadraticCurveTo(0, -0.36, 0.6, -0.56);
  g.lineTo(0.4, 0.3); g.quadraticCurveTo(0, 0.42, -0.4, 0.3); g.closePath();
  g.fillStyle = "#d8d0c0"; g.fill();
  g.save(); g.clip();
  g.fillStyle = "rgba(0,0,0,.12)";
  g.fillRect(0.1, -1, 0.6, 2);
  g.strokeStyle = "rgba(80,70,60,.4)";
  g.lineWidth = 0.8 / upx;
  g.beginPath();
  for (const y of [-0.3, -0.1, 0.1]) { g.moveTo(-0.6, y); g.quadraticCurveTo(0, y + 0.18, 0.6, y); }
  g.stroke();
  g.restore();
  g.beginPath();
  g.moveTo(-0.6, -0.56); g.quadraticCurveTo(0, -0.36, 0.6, -0.56); g.lineTo(0.4, 0.3); g.quadraticCurveTo(0, 0.42, -0.4, 0.3); g.closePath();
  ink(g, upx, 1.1);
  // intake towers
  for (const tx of [-0.48, 0.42]) { g.beginPath(); g.rect(tx, -0.86, 0.08, 0.32); fillInk(g, upx, "#ece4d2", 0.8); }
  g.beginPath(); g.ellipse(0, 0.38, 0.3, 0.07, 0, 0, TAU);
  g.fillStyle = "#5fa8d8"; g.fill();
}

function paintStatue(g, upx) {
  // a green hill with a figure on a tall plinth, arms open
  g.beginPath(); g.moveTo(-0.95, 0.36); g.bezierCurveTo(-0.55, -0.34, 0.55, -0.34, 0.95, 0.36); g.closePath();
  fillInk(g, upx, "#4a7a3c", 1);
  rect(g, upx, -0.18, -0.46, 0.36, 0.3, "#b8b0a0");
  poly(g, [-0.16, -0.46, -0.09, -1.02, -0.52, -1.0, -0.52, -1.14, 0.52, -1.14, 0.52, -1.0, 0.09, -1.02, 0.16, -0.46]);
  fillInk(g, upx, "#f4f1ea", 1);
  blob(g, upx, 0, -1.25, 0.1, 0.11, "#f4f1ea", 0.9);
  for (const [x, y] of [[-0.66, 0.24], [-0.42, 0.3], [0.44, 0.3], [0.66, 0.22]]) blob(g, upx, x, y, 0.18, 0.14, "#2f6a2c", 0.7);
}

// --- Brazilian motifs (art box: x -1..1, ground at y ≈ 0.36, sky to y ≈ -1.35) ------------------------------------

function line(g, upx, col, wPx, min, pts) {
  g.strokeStyle = col;
  g.lineWidth = Math.max(wPx / upx, min);
  g.beginPath();
  for (const [x0, y0, x1, y1] of pts) { g.moveTo(x0, y0); g.lineTo(x1, y1); }
  g.stroke();
}
function blob(g, upx, x, y, rx, ry, fill, w = 0.9) {
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU);
  fillInk(g, upx, fill, w);
}
function rect(g, upx, x, y, w, h, fill, lw = 0.9) {
  g.beginPath(); g.rect(x, y, w, h);
  fillInk(g, upx, fill, lw);
}
function palm(g, upx, x, y, h) {
  line(g, upx, "#6a4a2a", 1.6, 0.06, [[x, y, x + 0.05, y - h]]);
  const tx = x + 0.05, ty = y - h;
  for (const [dx, dy] of [[-0.3, 0.1], [-0.22, -0.14], [0.02, -0.24], [0.24, -0.12], [0.3, 0.12]]) {
    g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(tx + dx * 0.5, ty + dy - 0.12, tx + dx, ty + dy); g.quadraticCurveTo(tx + dx * 0.4, ty + dy, tx, ty + 0.06);
    g.closePath();
    fillInk(g, upx, "#3f8a3a", 0.6);
  }
}

function paintWaterfall(g, upx) {
  // a wide horseshoe of falls between forested shoulders, with spray and a rainbow
  poly(g, [-0.94, 0.36, -0.94, -0.72, -0.5, -0.86, 0, -0.74, 0.5, -0.86, 0.94, -0.72, 0.94, 0.36]);
  fillInk(g, upx, "#5a4636", 1.1);
  for (const [x, w, top] of [[-0.72, 0.3, -0.76], [-0.3, 0.62, -0.74], [0.46, 0.28, -0.8]]) {
    rect(g, upx, x, top, w, 0.3 - top, "#d8f0fa", 0.6);
    line(g, upx, "#6fb8dc", 0.9, 0.035, [[x + w * 0.3, top + 0.08, x + w * 0.3, 0.2], [x + w * 0.68, top, x + w * 0.68, 0.14]]);
  }
  for (const [x, y] of [[-0.84, -0.78], [-0.56, -0.86], [0.26, -0.82], [0.82, -0.8]]) blob(g, upx, x, y, 0.18, 0.13, "#3f7a36", 0.7);
  blob(g, upx, 0, 0.34, 0.9, 0.14, "#4f9ac4", 0.6);
  for (const [x, y, r] of [[-0.45, 0.22, 0.16], [-0.12, 0.26, 0.2], [0.24, 0.22, 0.17], [0.54, 0.28, 0.12]]) {
    g.fillStyle = "#f6fbff"; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  for (const [r, c] of [[0.52, "#e86a5a"], [0.45, "#f2d25a"], [0.38, "#6ab8e8"]]) {
    g.strokeStyle = c; g.lineWidth = Math.max(1.2 / upx, 0.05); g.beginPath(); g.arc(0.34, 0.18, r, Math.PI * 1.08, Math.PI * 1.75); g.stroke();
  }
}

function paintTepui(g, upx) {
  // a flat-topped sandstone table rising out of cloud and forest
  poly(g, [-0.74, 0.3, -0.62, -0.1, -0.66, -0.84, -0.44, -0.96, 0.52, -0.92, 0.66, -0.76, 0.6, -0.08, 0.8, 0.3]);
  fillInk(g, upx, "#b06a44", 1.1);
  poly(g, [-0.66, -0.84, -0.44, -0.96, 0.52, -0.92, 0.66, -0.76]);
  fillInk(g, upx, "#6f8a4a", 0.8);
  line(g, upx, "rgba(60,24,10,.55)", 1, 0.04, [[-0.4, -0.76, -0.42, -0.1], [-0.08, -0.74, -0.04, -0.2], [0.3, -0.76, 0.28, -0.08]]);
  line(g, upx, "#eaf6ff", 1.1, 0.045, [[0.48, -0.76, 0.46, 0.0]]);
  for (const [x, y, rx] of [[-0.66, 0.02, 0.3], [-0.3, 0.08, 0.26], [0.58, 0.04, 0.32]]) blob(g, upx, x, y, rx, 0.12, "#eef2f4", 0.5);
  for (const x of [-0.74, -0.46, -0.18, 0.1, 0.38, 0.68]) blob(g, upx, x, 0.3, 0.19, 0.15, "#356a34", 0.7);
}

function paintSugarloaf(g, upx) {
  // bay, the rounded granite loaf, and behind it a hill carrying a statue with open arms
  water(g, upx, 0.18);
  poly(g, [-0.96, 0.24, -0.62, -0.34, -0.46, -0.62, -0.3, -0.34, 0.06, 0.24]);
  fillInk(g, upx, "#3f6a3a", 0.9);
  line(g, upx, "#f4f1ea", 2.2, 0.09, [[-0.46, -0.6, -0.46, -1.2], [-0.72, -1.04, -0.2, -1.04]]);
  blob(g, upx, -0.46, -1.24, 0.08, 0.08, "#f4f1ea", 0.7);
  g.beginPath();
  g.moveTo(-0.08, 0.28); g.bezierCurveTo(0.14, -0.2, 0.14, -0.98, 0.46, -0.98); g.bezierCurveTo(0.82, -0.98, 0.8, -0.1, 0.96, 0.28); g.closePath();
  fillInk(g, upx, "#9a8a7c", 1.1);
  line(g, upx, "rgba(50,40,34,.45)", 0.9, 0.035, [[0.4, -0.8, 0.34, 0.1], [0.62, -0.66, 0.66, 0.12]]);
  blob(g, upx, 0.16, 0.24, 0.26, 0.1, "#4a7a3c", 0.6);
  line(g, upx, "#3a2c1c", 0.8, 0.02, [[0.46, -0.96, -0.3, -0.36]]);
  rect(g, upx, 0.02, -0.64, 0.16, 0.12, "#e8b020", 0.7);
}

function paintDunes(g, upx) {
  g.fillStyle = "#f6d06a"; g.beginPath(); g.arc(-0.56, -0.92, 0.18, 0, TAU); g.fill();
  // white dunes with blue rain lagoons between them
  g.beginPath(); g.moveTo(-0.95, 0.36); g.lineTo(-0.95, -0.08); g.quadraticCurveTo(-0.5, -0.62, 0.02, -0.18); g.quadraticCurveTo(0.45, -0.84, 0.95, -0.2); g.lineTo(0.95, 0.36); g.closePath();
  fillInk(g, upx, "#f4ead0", 1);
  blob(g, upx, -0.36, -0.04, 0.34, 0.1, "#2f9ac4", 0.7);
  g.beginPath(); g.moveTo(-0.95, 0.36); g.quadraticCurveTo(-0.2, -0.16, 0.3, 0.16); g.quadraticCurveTo(0.6, -0.08, 0.95, 0.1); g.lineTo(0.95, 0.4); g.lineTo(-0.95, 0.4); g.closePath();
  fillInk(g, upx, "#fbf5e2", 0.9);
  blob(g, upx, 0.34, 0.26, 0.42, 0.11, "#35b0cc", 0.7);
}

function paintWetland(g, upx) {
  // flooded plain: water, grass tufts, a palm and a tall white wading bird (jabiru)
  blob(g, upx, 0, 0.24, 0.94, 0.24, "#5f9ab4", 0.8);
  for (const [x, y] of [[-0.66, 0.3], [0.1, 0.42], [0.66, 0.24], [-0.2, 0.12]]) {
    blob(g, upx, x, y, 0.2, 0.07, "#7a9a3a", 0.5);
    line(g, upx, "#4a6a20", 0.9, 0.035, [[x, y, x - 0.08, y - 0.18], [x, y, x, y - 0.22], [x, y, x + 0.08, y - 0.17]]);
  }
  palm(g, upx, -0.6, 0.18, 0.92);
  line(g, upx, "#22201c", 1.2, 0.045, [[0.22, 0.26, 0.26, -0.18], [0.42, 0.26, 0.36, -0.18]]);
  blob(g, upx, 0.32, -0.34, 0.28, 0.18, "#f6f4ee", 1);
  line(g, upx, "#22201c", 2, 0.09, [[0.14, -0.42, 0.04, -0.84]]);
  blob(g, upx, 0.05, -0.9, 0.11, 0.1, "#22201c", 0.7);
  line(g, upx, "#22201c", 1.4, 0.06, [[0.1, -0.92, 0.46, -0.8]]);
  blob(g, upx, 0.1, -0.66, 0.06, 0.06, "#d8402e", 0.3);
}

function paintReef(g, upx) {
  blob(g, upx, 0, 0.22, 0.94, 0.26, "#1f7aa8", 0.8);
  blob(g, upx, 0, 0.2, 0.7, 0.16, "#48c4c4", 0.4);
  // island with the sharp rock spire of Noronha
  poly(g, [-0.66, 0.2, -0.3, -0.06, -0.12, -0.26, 0.02, -1.14, 0.16, -0.92, 0.24, -0.3, 0.62, 0.18]);
  fillInk(g, upx, "#6f6a5a", 1.1);
  poly(g, [-0.66, 0.2, -0.34, -0.1, -0.1, 0.0, 0.3, -0.12, 0.66, 0.2]);
  fillInk(g, upx, "#4a8a3c", 0.8);
  line(g, upx, "#eef8ff", 0.9, 0.035, [[-0.82, 0.32, -0.56, 0.32], [0.48, 0.36, 0.76, 0.36], [-0.2, 0.4, 0.14, 0.4]]);
}

function paintCave(g, upx) {
  g.beginPath(); g.moveTo(-0.95, 0.36); g.bezierCurveTo(-0.95, -0.9, -0.4, -1.1, 0.02, -1.08); g.bezierCurveTo(0.6, -1.08, 0.95, -0.7, 0.95, 0.36); g.closePath();
  fillInk(g, upx, "#9a8a70", 1.1);
  g.beginPath(); g.moveTo(-0.62, 0.36); g.bezierCurveTo(-0.66, -0.78, 0.66, -0.78, 0.62, 0.36); g.closePath();
  fillInk(g, upx, "#22160e", 1);
  g.fillStyle = "#d8c49a";
  for (const [x, h] of [[-0.36, 0.3], [-0.14, 0.44], [0.1, 0.24], [0.32, 0.36]]) { poly(g, [x - 0.08, -0.38 + Math.abs(x) * 0.4, x + 0.08, -0.38 + Math.abs(x) * 0.4, x, -0.38 + h]); g.fill(); }
  for (const [x, h] of [[-0.3, 0.26], [0.24, 0.34]]) { poly(g, [x - 0.1, 0.34, x + 0.1, 0.34, x, 0.34 - h]); g.fill(); }
  for (const x of [-0.6, 0.52]) blob(g, upx, x, -0.86 + Math.abs(x) * 0.2, 0.2, 0.11, "#4f8a3a", 0.7);
}

function paintRainforest(g, upx) {
  // one emergent giant above a dense canopy
  line(g, upx, "#6a4a30", 2.4, 0.11, [[0.02, 0.3, 0.02, -0.8]]);
  blob(g, upx, 0, -0.96, 0.5, 0.24, "#4f9a3a", 1);
  blob(g, upx, -0.28, -0.82, 0.24, 0.15, "#3f8432", 0.8);
  blob(g, upx, 0.3, -0.8, 0.24, 0.15, "#5aa640", 0.8);
  for (const [x, y, r, c] of [[-0.66, -0.2, 0.28, "#2f6a2c"], [0.62, -0.24, 0.3, "#357a2e"], [-0.32, -0.08, 0.28, "#46883a"], [0.28, -0.06, 0.3, "#2f7030"], [-0.72, 0.14, 0.24, "#3f7a32"], [0, 0.1, 0.3, "#4d923a"], [0.7, 0.12, 0.24, "#2c6028"]]) blob(g, upx, x, y, r, r * 0.8, c, 0.8);
  blob(g, upx, 0, 0.34, 0.8, 0.1, "#4f8fb4", 0.5);
}

function paintConfluence(g, upx) {
  // seen from above: a dark river and a sandy one meet at a forested point and run on side by side without mixing
  blob(g, upx, 0, -0.28, 0.95, 0.72, "#3f7a36", 1);
  g.save();
  g.beginPath(); g.ellipse(0, -0.28, 0.93, 0.7, 0, 0, TAU); g.clip();
  const river = (col, pts) => { poly(g, pts); g.fillStyle = col; g.fill(); };
  river("#2b1c14", [-0.82, -1.05, -0.36, -1.05, 0.02, -0.46, 0.34, -0.3, 1, -0.64, 1, -0.2, 0.3, 0.02, 0.06, 0.5, -0.04, 0.5, -0.1, -0.2]);
  river("#e2b468", [-1, -0.04, -1, 0.34, -0.3, 0.06, -0.02, 0.5, 0.5, 0.5, 0.36, 0.04, 1, -0.16, 1, -0.24, 0.3, -0.02, -0.1, -0.2]);
  g.restore();
  line(g, upx, "#fff2d0", 1, 0.035, [[-0.1, -0.2, 0.3, -0.02], [0.3, -0.02, 0.95, -0.24]]);
  for (const [x, y] of [[-0.56, -0.52], [-0.34, -0.42], [0.4, -0.7], [0.62, -0.66], [0.62, 0.18]]) blob(g, upx, x, y, 0.16, 0.12, "#2c5e28", 0.6);
  rect(g, upx, 0.42, -0.26, 0.26, 0.12, "#f4f1ea", 0.8);
}

function paintColonial(g, upx) {
  // a whitewashed church with two bell towers above a row of coloured houses on a slope
  rect(g, upx, -0.3, -0.72, 0.6, 0.66, "#f6f2e8");
  poly(g, [-0.3, -0.72, 0, -1.0, 0.3, -0.72]);
  fillInk(g, upx, "#f6f2e8", 0.9);
  for (const x of [-0.56, 0.3]) {
    rect(g, upx, x, -0.94, 0.26, 0.88, "#f6f2e8");
    g.beginPath(); g.moveTo(x - 0.02, -0.94); g.quadraticCurveTo(x + 0.13, -1.34, x + 0.28, -0.94); g.closePath();
    fillInk(g, upx, "#c8602e", 0.9);
    rect(g, upx, x + 0.08, -0.82, 0.1, 0.14, "#2a3a5a", 0.5);
  }
  rect(g, upx, -0.08, -0.42, 0.16, 0.34, "#2a4a7a", 0.6);
  for (const [x, y, c] of [[-0.94, -0.12, "#e8b23a"], [-0.56, -0.02, "#3a86b0"], [-0.18, 0.04, "#d8604a"], [0.2, -0.02, "#4f9a6a"], [0.58, -0.12, "#e8d08a"]]) {
    rect(g, upx, x, y, 0.36, 0.42, c);
    poly(g, [x - 0.04, y, x + 0.1, y - 0.16, x + 0.26, y - 0.16, x + 0.4, y]);
    fillInk(g, upx, "#a8462c", 0.7);
    g.fillStyle = "#2e2218"; g.fillRect(x + 0.07, y + 0.1, 0.09, 0.15); g.fillRect(x + 0.21, y + 0.1, 0.09, 0.15);
  }
}

function paintModernist(g, upx) {
  // Brasília's idea in simple shapes: a slab pair, a dish and a dome on a white esplanade, with a water mirror
  rect(g, upx, -0.2, -1.2, 0.17, 1.24, "#eef0f2");
  rect(g, upx, 0.05, -1.2, 0.17, 1.24, "#dfe4ea");
  line(g, upx, "#6a8aa8", 0.9, 0.03, [[-0.16, -1.05, -0.07, -1.05], [-0.16, -0.8, -0.07, -0.8], [-0.16, -0.55, -0.07, -0.55], [0.09, -1.05, 0.18, -1.05], [0.09, -0.8, 0.18, -0.8], [0.09, -0.55, 0.18, -0.55]]);
  rect(g, upx, -0.94, 0.02, 1.88, 0.16, "#f6f4ee");
  g.beginPath(); g.moveTo(-0.9, 0.02); g.bezierCurveTo(-0.86, -0.46, -0.34, -0.46, -0.28, 0.02); g.closePath();
  fillInk(g, upx, "#f6f4ee", 1);
  g.beginPath(); g.moveTo(0.28, -0.36); g.lineTo(0.96, -0.36); g.bezierCurveTo(0.9, 0.08, 0.36, 0.08, 0.28, -0.36); g.closePath();
  fillInk(g, upx, "#f6f4ee", 1);
  blob(g, upx, 0, 0.32, 0.6, 0.09, "#4f9ac4", 0.6);
}

function paintStoneFort(g, upx) {
  water(g, upx, 0.24);
  // a squat stone bastion with sentry boxes and a flag
  poly(g, [-0.88, 0.26, -0.74, -0.34, 0.74, -0.34, 0.88, 0.26]);
  fillInk(g, upx, "#c8b488", 1.1);
  rect(g, upx, -0.8, -0.46, 1.6, 0.14, "#e0cfa4");
  for (const x of [-0.82, 0.62]) {
    rect(g, upx, x, -0.66, 0.2, 0.24, "#e0cfa4");
    poly(g, [x - 0.03, -0.66, x + 0.1, -0.86, x + 0.23, -0.66]);
    fillInk(g, upx, "#a8462c", 0.8);
  }
  g.fillStyle = "#2e2418";
  for (const x of [-0.48, -0.16, 0.16, 0.48]) g.fillRect(x - 0.05, -0.18, 0.1, 0.1);
  g.beginPath(); g.arc(0, 0.26, 0.17, Math.PI, 0); g.fill();
  flag(g, upx, 0, -0.46, 0.72, "#3f8a4a");
}

function paintTheatre(g, upx) {
  // an opera house: tiled dome, pediment and an arcade
  g.beginPath(); g.moveTo(-0.4, -0.68); g.bezierCurveTo(-0.4, -1.26, 0.4, -1.26, 0.4, -0.68); g.closePath();
  fillInk(g, upx, "#3a8a6a", 1);
  line(g, upx, "#e8b83a", 1, 0.04, [[-0.2, -1.04, -0.24, -0.7], [0, -1.1, 0, -0.7], [0.2, -1.04, 0.24, -0.7]]);
  rect(g, upx, -0.05, -1.3, 0.1, 0.18, "#e8b83a", 0.7);
  poly(g, [-0.62, -0.46, 0, -0.78, 0.62, -0.46]);
  fillInk(g, upx, "#f2d8a8", 1);
  rect(g, upx, -0.88, -0.46, 1.76, 0.82, "#d8827a", 1.1);
  rect(g, upx, -0.92, -0.5, 1.84, 0.1, "#f6ead0", 0.8);
  g.fillStyle = "#3a2428";
  for (const x of [-0.66, -0.33, 0, 0.33, 0.66]) { g.beginPath(); g.moveTo(x - 0.1, 0.3); g.lineTo(x - 0.1, 0.02); g.arc(x, 0.02, 0.1, Math.PI, 0); g.lineTo(x + 0.1, 0.3); g.closePath(); g.fill(); g.fillRect(x - 0.06, -0.32, 0.12, 0.16); }
}

function paintArchaeology(g, upx) {
  // a rock shelter wall with red-ochre paintings (deer, figures, hands)
  poly(g, [-0.94, 0.36, -0.9, -0.66, -0.56, -1.06, 0.3, -1.12, 0.92, -0.74, 0.94, 0.36]);
  fillInk(g, upx, "#d8a876", 1.1);
  const ochre = "#8a2a1a";
  g.fillStyle = ochre;
  g.beginPath(); g.ellipse(-0.3, -0.42, 0.28, 0.13, 0, 0, TAU); g.fill();
  line(g, upx, ochre, 1.6, 0.07, [[-0.48, -0.36, -0.56, -0.06], [-0.34, -0.34, -0.34, -0.04], [-0.18, -0.34, -0.1, -0.06], [-0.1, -0.46, 0.02, -0.66], [0.02, -0.66, -0.02, -0.86], [0.02, -0.66, 0.18, -0.82],
    [0.46, -0.66, 0.46, -0.3], [0.32, -0.66, 0.46, -0.52], [0.6, -0.66, 0.46, -0.52], [0.46, -0.3, 0.34, -0.08], [0.46, -0.3, 0.58, -0.08]]);
  g.beginPath(); g.arc(0.46, -0.76, 0.09, 0, TAU); g.arc(0.03, -0.66, 0.09, 0, TAU); g.fill();
  blob(g, upx, 0.6, 0.28, 0.22, 0.12, "#a88058", 0.8);
}

function paintRuins(g, upx) {
  // the roofless sandstone front of a mission church: arch door, broken gable, side tower
  poly(g, [-0.62, 0.34, -0.62, -0.5, -0.46, -0.56, -0.42, -0.78, -0.16, -0.86, -0.08, -1.1, 0.12, -0.96, 0.28, -0.74, 0.3, 0.34]);
  fillInk(g, upx, "#b05a3a", 1.1);
  poly(g, [0.36, 0.34, 0.36, -0.92, 0.5, -1.04, 0.56, -0.9, 0.7, -0.98, 0.72, 0.34]);
  fillInk(g, upx, "#a04e30", 1.1);
  g.fillStyle = "#2a140c";
  for (const [x, y, r, h] of [[-0.17, 0.02, 0.15, 0.34], [-0.45, 0.02, 0.07, 0.2], [0.13, 0.02, 0.07, 0.2], [0.54, -0.52, 0.08, 0.2], [-0.17, -0.5, 0.09, 0.12]]) {
    g.beginPath(); g.moveTo(x - r, y + h); g.lineTo(x - r, y); g.arc(x, y, r, Math.PI, 0); g.lineTo(x + r, y + h); g.closePath(); g.fill();
  }
  line(g, upx, "#e0a078", 1, 0.04, [[-0.62, -0.26, 0.3, -0.26]]);
  for (const x of [-0.82, 0.86]) blob(g, upx, x, 0.28, 0.14, 0.12, "#4a7a36", 0.7);
}

function paintLaunch(g, upx) {
  // a rocket lifting off beside its service tower, palms on the coast
  line(g, upx, "#b8402e", 1.4, 0.05, [[0.3, 0.3, 0.3, -1.0], [0.52, 0.3, 0.52, -1.0], [0.3, -0.9, 0.52, -0.66], [0.3, -0.56, 0.52, -0.32], [0.3, -0.22, 0.52, 0.02], [0.02, -0.7, 0.3, -0.7]]);
  rect(g, upx, -0.3, -0.92, 0.28, 0.94, "#f4f1ea", 1);
  poly(g, [-0.3, -0.92, -0.16, -1.34, -0.02, -0.92]);
  fillInk(g, upx, "#c8402e", 1);
  for (const [a, b] of [[-0.3, -0.5], [-0.02, 0.18]]) { poly(g, [a, -0.28, b, 0.04, a, 0.02]); fillInk(g, upx, "#2f4a6a", 0.8); }
  g.fillStyle = "#2f4a6a"; g.beginPath(); g.arc(-0.16, -0.66, 0.07, 0, TAU); g.fill();
  poly(g, [-0.28, 0.02, -0.04, 0.02, -0.16, 0.34]);
  g.fillStyle = "#f6a02a"; g.fill();
  for (const [x, r] of [[-0.42, 0.13], [-0.16, 0.16], [0.1, 0.13]]) blob(g, upx, x, 0.32, r, r * 0.8, "#eeeae2", 0.6);
  palm(g, upx, -0.72, 0.32, 0.5);
}

function paintSynchrotron(g, upx) {
  // a ring-shaped light source seen from above and a beam leaving it
  blob(g, upx, 0, -0.14, 0.92, 0.5, "#d8dee6", 1.1);
  blob(g, upx, 0, -0.2, 0.72, 0.36, "#f4f6f8", 0.8);
  blob(g, upx, 0, -0.18, 0.42, 0.2, "#4a6a4a", 0.9);
  g.strokeStyle = "#8a4ad0"; g.lineWidth = Math.max(1.6 / upx, 0.07); g.beginPath(); g.ellipse(0, -0.2, 0.57, 0.28, 0, 0, TAU); g.stroke();
  line(g, upx, "#fff2a0", 2.2, 0.09, [[0.46, -0.38, 0.9, -1.12]]);
  for (const [x, y] of [[-0.57, -0.2], [0, -0.48], [0.57, -0.2], [0, 0.08]]) rect(g, upx, x - 0.07, y - 0.05, 0.14, 0.1, "#3a6ab0", 0.7);
  blob(g, upx, 0.46, -0.38, 0.09, 0.09, "#f6e060", 0.7);
}

function paintPortMotif(g, upx) {
  water(g, upx, 0.12);
  // a container ship under a gantry crane
  line(g, upx, "#d86a2a", 2, 0.08, [[-0.62, 0.14, -0.62, -1.04], [-0.3, 0.14, -0.3, -1.04], [-0.74, -1.04, 0.66, -1.04], [-0.46, -1.26, -0.74, -1.04], [-0.46, -1.26, 0.6, -1.04]]);
  line(g, upx, "#3a2c1c", 0.9, 0.03, [[0.4, -1.04, 0.4, -0.6]]);
  rect(g, upx, 0.24, -0.6, 0.32, 0.18, "#3a78a8");
  for (const [x, y, c] of [[-0.3, -0.14, "#c2553a"], [0.02, -0.14, "#d8a23a"], [0.34, -0.14, "#4a8a4a"], [-0.14, -0.36, "#3a78a8"], [0.18, -0.36, "#c2553a"]]) rect(g, upx, x, y, 0.3, 0.2, c);
  poly(g, [-0.62, 0.06, 0.9, 0.06, 0.72, 0.38, -0.46, 0.38]);
  fillInk(g, upx, "#34465a", 1.1);
  rect(g, upx, -0.5, -0.26, 0.18, 0.32, "#f4f1ea");
}

const MOTIF_PAINT = {
  waterfall: paintWaterfall, tepui: paintTepui, sugarloaf: paintSugarloaf, dunes: paintDunes, wetland: paintWetland, reef: paintReef,
  coast: paintCoast, canyon: paintCanyon, cave: paintCave, rainforest: paintRainforest, confluence: paintConfluence, peak: paintPeak,
  colonial: paintColonial, modernist: paintModernist, fort: paintStoneFort, theatre: paintTheatre, archaeology: paintArchaeology,
  ruins: paintRuins, statue: paintStatue, dam: paintDam, bridge: paintBridge, university: (g, upx) => paintUniversity(g, upx, 0),
  launch: paintLaunch, synchrotron: paintSynchrotron, port: paintPortMotif,
  obelisk: (g, upx) => paintLandmark(g, upx, 0),
  memorial: (g, upx) => paintLandmark(g, upx, 1),
  redhall: (g, upx) => paintUniversity(g, upx, 1),
  spire: (g, upx) => paintUniversity(g, upx, 2),
};

// --- plaques --------------------------------------------------------------------------------------------------------

const PLAQUE_FONT = '"Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';

/**
 * A name plate centred under (x, y) in screen css px (call with a screen transform): dark bronze plate, gold rim, the
 * name in small caps-ish serif and an optional second line (sub). `kind` tints the rim (wonder kinds).
 * Returns the plate's box [x0, y0, x1, y1] (css px) for decluttering.
 */
export function drawPlaque(ctx, text, x, y, { kind = "landmark", sub = "", scale = 1, measureOnly = false } = {}) {
  const fs = 10.5 * scale, fs2 = 9 * scale;
  ctx.font = `600 ${fs.toFixed(1)}px ${PLAQUE_FONT}`;
  const tw = ctx.measureText(text).width;
  let sw = 0;
  if (sub) {
    ctx.font = `${fs2.toFixed(1)}px -apple-system, system-ui, sans-serif`;
    sw = ctx.measureText(sub).width;
  }
  const w = Math.max(tw, sw) + 14 * scale, h = (sub ? 27 : 16) * scale;
  const x0 = x - w / 2, y0 = y;
  if (measureOnly) return [x0, y0, x0 + w, y0 + h];
  const rim = WONDER_KINDS[kind]?.ring || "#c9a45c";
  const r = 4 * scale;
  ctx.beginPath();
  ctx.moveTo(x0 + r, y0); ctx.lineTo(x0 + w - r, y0); ctx.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
  ctx.lineTo(x0 + w, y0 + h - r); ctx.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
  ctx.lineTo(x0 + r, y0 + h); ctx.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
  ctx.lineTo(x0, y0 + r); ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, y0, 0, y0 + h);
  grad.addColorStop(0, "rgba(46,34,20,.95)");
  grad.addColorStop(1, "rgba(22,16,8,.95)");
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = rim;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 ${fs.toFixed(1)}px ${PLAQUE_FONT}`;
  ctx.fillStyle = "#f6e7bf";
  ctx.fillText(text, x, y0 + 8.4 * scale);
  if (sub) {
    ctx.font = `${fs2.toFixed(1)}px -apple-system, system-ui, sans-serif`;
    ctx.fillStyle = "#c9b98f";
    ctx.fillText(sub, x, y0 + 19.6 * scale);
  }
  return [x0, y0, x0 + w, y0 + h];
}
