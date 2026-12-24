// Brazilian relief as upright sprites: grassy morros, forested hills, granite sugarloaves, the forested walls of the
// serras, rocky quartzite ranges and table mountains (chapadas and tepuis). No snow anywhere.
// Base centre at (0, 0), R units, light from the upper left. These landforms are old and worn: rounded or flat-topped.
import { css, mix, shade } from "../../../color.js";
import { TAU, C, CANOPY, paintCrownRows, softShadow, poly, disc, rng } from "./kit.js";
import { araucaria } from "./flora.js";

const WARM = [255, 241, 196], COOL = [34, 52, 70];

// --- open hills -----------------------------------------------------------------------------------------------------

/** Hill colours from the tile colour under it: a little darker and pulled toward earth, highlights below white. */
function hillPalette(c, dry) {
  const base = shade(mix(c, dry ? [176, 132, 78] : [112, 130, 58], 0.3), -0.07);
  return {
    hi: mix(shade(base, 0.26), WARM, 0.24), light: mix(shade(base, 0.12), WARM, 0.12), base,
    dark: mix(shade(base, -0.26), COOL, 0.12), deep: mix(shade(base, -0.46), COOL, 0.18), dry,
  };
}

/** Rounded mounds in the colour of their tile. arg = "r.g.b.dry" (dry: 1 = scrubby, ochre). */
export function paintHill(g, upx, v, arg) {
  const [cr, cg, cb, dry] = arg.split(".").map(Number);
  const T = hillPalette([cr, cg, cb], !!dry);
  const r = rng(v * 613 + 11);
  const px = 1 / upx, mounds = [];
  if (v % 3 === 0) mounds.push({ x: 0.3 + r() * 0.1, w: 0.3 + r() * 0.06, h: 0.17 + r() * 0.05, y: -0.04 });
  mounds.push({ x: (r() - 0.5) * 0.08, w: 0.44 + r() * 0.1, h: 0.28 + r() * 0.08, y: 0 });
  if (v % 4 === 1) mounds.push({ x: -0.36 - r() * 0.05, w: 0.24, h: 0.13 + r() * 0.04, y: 0.05 });
  for (const m of mounds) softShadow(g, m.x + m.w * 0.35, m.y + 0.02, m.w * 0.95, 0.11, 0.32);
  for (const m of mounds) mound(g, m, T, r, px, upx);
}

/** A half-orange: steeper flanks than a plain hill, a round top. */
function moundPath(x, y, w, h, top) {
  const p = new Path2D();
  p.moveTo(x - w, y);
  p.bezierCurveTo(x - w * 0.72, y - h * 0.86, top - w * 0.34, y - h * 1.02, top, y - h);
  p.bezierCurveTo(top + w * 0.4, y - h * 0.99, x + w * 0.76, y - h * 0.6, x + w, y);
  p.quadraticCurveTo(x, y + h * 0.12, x - w, y);
  p.closePath();
  return p;
}

function mound(g, { x, y, w, h }, T, r, px, upx) {
  const top = x - w * 0.1 + (r() - 0.5) * 0.08;
  const path = moundPath(x, y, w, h, top);
  g.strokeStyle = css(T.deep, 0.55);
  g.lineWidth = px * 2;
  g.stroke(path);
  let gr = g.createLinearGradient(x - w, y - h, x + w * 0.6, y);
  gr.addColorStop(0, css(T.light));
  gr.addColorStop(0.45, css(T.base));
  gr.addColorStop(1, css(T.dark));
  g.fillStyle = gr;
  g.fill(path);
  g.save();
  g.clip(path);
  gr = g.createLinearGradient(top + w * 0.05, 0, x + w * 0.85, 0);
  gr.addColorStop(0, css(T.dark, 0));
  gr.addColorStop(0.4, css(T.dark, 0.5));
  gr.addColorStop(1, css(T.deep, 0.72));
  g.fillStyle = gr;
  g.fillRect(x - w, y - h * 1.2, w * 2.2, h * 1.4);
  gr = g.createRadialGradient(top - w * 0.25, y - h * 0.85, 0, top - w * 0.2, y - h * 0.7, w * 0.6);
  gr.addColorStop(0, css(T.hi, 0.75));
  gr.addColorStop(1, css(T.hi, 0));
  g.fillStyle = gr;
  g.fillRect(x - w, y - h * 1.2, w * 2.2, h * 1.4);
  gr = g.createLinearGradient(0, y - h * 0.3, 0, y);
  gr.addColorStop(0, css(T.deep, 0));
  gr.addColorStop(1, css(T.deep, 0.3));
  g.fillStyle = gr;
  g.fillRect(x - w, y - h * 0.3, w * 2.2, h * 0.5);
  if (upx * w > 18) {
    const prof = (t) => Math.sin(Math.PI * (0.12 + t * 0.76));
    if (T.dry) {
      for (let k = 0, n = 8 + Math.floor(r() * 6); k < n; k++) {
        const t = r(), gx = x - w * 0.8 + t * w * 1.6, gy = y - h * (0.12 + r() * 0.72) * prof(t), br = Math.max(px * 1.2, 0.014 + r() * 0.012);
        disc(g, gx + br * 0.5, gy + br * 0.35, br, css(T.deep, 0.5));
        disc(g, gx, gy, br, k % 3 ? "#828a4e" : "#62693c");
      }
    } else {
      // cattle paths: faint terraces following the slope
      g.lineWidth = Math.max(px * 0.9, 0.008);
      for (const f of [0.3, 0.5, 0.7]) {
        g.strokeStyle = css(T.deep, 0.16);
        g.beginPath();
        g.moveTo(x - w, y - h * (f - 0.2));
        g.quadraticCurveTo(top, y - h * (f + 0.2), x + w, y - h * (f - 0.25));
        g.stroke();
      }
    }
  }
  g.restore();
  g.beginPath();
  g.moveTo(x - w * 0.84, y - h * 0.42);
  g.bezierCurveTo(x - w * 0.66, y - h * 0.86, top - w * 0.3, y - h * 1.0, top + w * 0.1, y - h * 0.99);
  g.strokeStyle = css(T.hi, 0.75);
  g.lineWidth = Math.max(px * 1.3, 0.012);
  g.stroke();
}

// --- forested slopes -----------------------------------------------------------------------------------------------

/**
 * Cover a silhouette with tree crowns. top(x) → y of the skyline, between x0 and x1; base y = by. light(x, y) → -1 … 1.
 * Crowns stand proud of the skyline, so the outline is bumpy like a real forest edge.
 */
function forestFace(g, { x0, x1, by, top, light, cr = 0.055 }, pal, r, px) {
  let hi = by;
  for (let x = x0; x <= x1; x += 0.04) hi = Math.min(hi, top(x));
  g.beginPath();
  g.moveTo(x0, by);
  for (let x = x0; x <= x1 + 1e-6; x += 0.03) g.lineTo(x, top(x));
  g.lineTo(x1, by);
  g.quadraticCurveTo((x0 + x1) / 2, by + 0.04, x0, by);
  g.closePath();
  g.fillStyle = pal.gap;
  g.fill();
  const size = Math.max(cr, px * 1.5), rows = [];
  for (let y = hi; y <= by + size * 0.2; y += size * 0.95) {
    const crowns = [];
    for (let x = x0 + r() * size; x <= x1; x += size * (1.25 + r() * 0.45)) {
      const t = top(x);
      if (y < t - size * 0.1) continue;
      const l = light(x, y) + (r() - 0.5) * 0.5;
      const tone = l > 0.35 ? (r() < 0.6 ? 2 : 0) : l < -0.45 ? (r() < 0.6 ? 3 : 1) : Math.floor(r() * 2);
      crowns.push([x, size * (0.85 + r() * 0.35), r() < 0.018 ? 4 + Math.floor(r() * 3) : tone, l, Math.max(t + size * 0.2, y + (r() - 0.5) * size * 0.6)]);
    }
    if (crowns.length) rows.push({ y, crowns });
  }
  paintCrownRows(g, rows, pal, px);
}

/** Darken the right of a finished sprite and its foot (drawn over existing pixels only). */
function shadeOver(g, x0, x1, h, a = 0.42) {
  g.save();
  g.globalCompositeOperation = "source-atop";
  let gr = g.createLinearGradient(x0, 0, x1, 0);
  gr.addColorStop(0, "rgba(255,246,190,.12)");
  gr.addColorStop(0.42, "rgba(255,246,190,0)");
  gr.addColorStop(0.56, "rgba(6,22,34,0)");
  gr.addColorStop(1, `rgba(6,22,34,${a})`);
  g.fillStyle = gr;
  g.fillRect(-1.4, -1.6, 2.8, 2);
  gr = g.createLinearGradient(0, -h * 0.3, 0, 0.05);
  gr.addColorStop(0, "rgba(6,20,14,0)");
  gr.addColorStop(1, "rgba(6,20,14,.34)");
  g.fillStyle = gr;
  g.fillRect(-1.4, -h * 0.3, 2.8, h * 0.3 + 0.3);
  g.restore();
}

/** Hills under unbroken forest. arg = "amz" | "atl". */
export function paintForestHill(g, upx, v, arg) {
  const r = rng(v * 733 + arg.length * 19 + arg.charCodeAt(1));
  const px = 1 / upx, pal = CANOPY[arg];
  const humps = [];
  if (v % 3 !== 1) humps.push({ x: (r() < 0.5 ? -1 : 1) * (0.26 + r() * 0.08), w: 0.36, h: 0.27 + r() * 0.08, y: -0.05 });
  humps.push({ x: (r() - 0.5) * 0.14, w: 0.5 + r() * 0.08, h: 0.32 + r() * 0.1, y: 0.02 });
  softShadow(g, 0.24, 0.05, 0.66, 0.14, 0.42);
  for (const m of humps) {
    const top = (x) => {
      const u = (x - m.x) / m.w;
      return m.y - m.h * Math.max(0, 1 - u * u * (0.75 + 0.25 * u * u));
    };
    forestFace(g, { x0: m.x - m.w, x1: m.x + m.w, by: m.y, top, light: (x, y) => 0.55 - ((x - m.x) / m.w) * 1.15 - (y - m.y + m.h) / m.h * 0.35 }, pal, r, px);
  }
  shadeOver(g, -0.6, 0.65, 0.35, 0.36);
}

// --- granite sugarloaves ---------------------------------------------------------------------------------------------

/** A bare granite loaf: steep polished sides streaked by rain, scrub on the summit. */
function loaf(g, { x, y, w, h, lean }, r, px, upx, pal) {
  const tx = x + lean * w;
  const path = new Path2D();
  path.moveTo(x - w, y);
  path.bezierCurveTo(x - w * 0.95, y - h * 0.62, tx - w * 0.6, y - h * 1.01, tx, y - h);
  path.bezierCurveTo(tx + w * 0.64, y - h * 0.99, x + w * 0.86, y - h * 0.55, x + w, y);
  path.closePath();
  g.strokeStyle = "rgba(34,32,30,.75)";
  g.lineWidth = px * 2;
  g.stroke(path);
  let gr = g.createLinearGradient(x - w, y - h * 0.8, x + w, y - h * 0.3);
  gr.addColorStop(0, "#d2c5b0");
  gr.addColorStop(0.3, "#aca08e");
  gr.addColorStop(0.58, "#7b736a");
  gr.addColorStop(1, "#474546");
  g.fillStyle = gr;
  g.fill(path);
  g.save();
  g.clip(path);
  // rain streaks running down from the rounded summit
  const n = Math.round(Math.min(22, w * upx * 0.6));
  for (let k = 0; k < n; k++) {
    const u = (r() - 0.5) * 1.7, sx = tx + u * w * 0.55, sy = y - h * (0.97 - Math.abs(u) * 0.22);
    g.strokeStyle = k % 3 ? "rgba(40,36,34,.24)" : "rgba(255,248,230,.22)";
    g.lineWidth = Math.max(px, w * (0.02 + r() * 0.04));
    g.beginPath();
    g.moveTo(sx, sy);
    g.quadraticCurveTo(x + u * w * 0.8, y - h * 0.6, x + u * w * (0.95 + r() * 0.05), y - h * (0.1 + r() * 0.35));
    g.stroke();
  }
  gr = g.createRadialGradient(tx - w * 0.35, y - h * 0.78, 0, tx - w * 0.3, y - h * 0.65, w * 0.7);
  gr.addColorStop(0, "rgba(255,246,220,.5)");
  gr.addColorStop(1, "rgba(255,246,220,0)");
  g.fillStyle = gr;
  g.fillRect(x - w, y - h, w * 2, h);
  if (w / px > 5) {
    for (let k = 0; k < 9; k++) {
      const u = -0.55 + (k / 8) * 1.05, br = w * (0.1 + r() * 0.06);
      disc(g, tx + u * w * 0.62, y - h * (0.985 - u * u * 0.2) + br * 0.2, br, pal.tones[0][u < 0 ? 1 : 0]);
    }
  }
  g.restore();
}

/** Sugarloaves rising from the forest. arg "a": tall landmark pair, "b": a low cluster. */
export function paintSugarloaf(g, upx, v, arg) {
  const r = rng(v * 977 + arg.charCodeAt(0));
  const px = 1 / upx, pal = CANOPY.atl;
  softShadow(g, 0.3, 0.05, 0.72, 0.16, 0.42);
  const s = v % 2 ? 1 : -1;
  const loaves = arg === "a"
    ? [{ x: s * 0.34, y: -0.05, w: 0.24 + r() * 0.05, h: 0.4 + r() * 0.12, lean: 0.05 }, { x: -s * 0.12, y: 0, w: 0.25 + r() * 0.04, h: 0.76 + r() * 0.16, lean: -s * 0.12 }]
    : [{ x: -s * 0.36, y: -0.06, w: 0.2 + r() * 0.05, h: 0.32 + r() * 0.1, lean: 0 }, { x: s * 0.3, y: -0.03, w: 0.24 + r() * 0.05, h: 0.38 + r() * 0.12, lean: s * 0.1 }, { x: -s * 0.03, y: 0, w: 0.27, h: 0.52 + r() * 0.1, lean: s * 0.06 }];
  for (const L of loaves) loaf(g, L, r, px, upx, pal);
  // the forest skirt
  const p1 = r() * TAU;
  const top = (x) => -0.13 * Math.pow(Math.max(0, 1 - (x / 0.72) ** 2), 0.6) * (1 + 0.3 * Math.sin(x * 9 + p1));
  forestFace(g, { x0: -0.7, x1: 0.72, by: 0.06, top, light: (x) => 0.5 - x * 1.2, cr: 0.05 }, pal, r, px);
  shadeOver(g, -0.75, 0.8, 0.4, 0.22);
}

// --- serras ------------------------------------------------------------------------------------------------------------

/**
 * A mountain wall under forest, with spurs running down from a rounded skyline and slabs of bare rock near the top.
 * arg: "amz" | "atl" (forest to the top), "sul" (araucarias on the crest), "alto" (the peaks above 2,000 m: high
 * grassland and bare rock towers above the forest).
 */
export function paintSerra(g, upx, v, arg) {
  const r = rng(v * 4243 + arg.length * 77 + arg.charCodeAt(0));
  const px = 1 / upx, pal = CANOPY[arg === "amz" ? "amz" : "atl"], alto = arg === "alto";
  const H = (alto ? 1.02 : 0.68) * (0.9 + r() * 0.22);
  softShadow(g, 0.3, 0.05, 0.86, 0.18, 0.42);
  const s = r() < 0.5 ? -1 : 1;
  const masses = [
    { x: s * 0.36, y: -0.07, w: 0.5, h: H * (0.62 + r() * 0.14) },
    { x: -s * 0.06, y: 0, w: 0.62 + r() * 0.08, h: H },
  ];
  if (v % 2) masses.push({ x: -s * 0.44, y: 0.06, w: 0.36, h: H * (0.36 + r() * 0.1) });
  masses.forEach((m, q) => {
    const k1 = 4 + r() * 3, p1 = r() * TAU;
    const top = (x) => {
      const u = Math.min(1, Math.abs((x - m.x) / m.w));
      const body = Math.pow(1 - Math.pow(u, 1.5), 1.05);
      return m.y - m.h * body * (1 + 0.07 * Math.sin(x * k1 * 2.2 + p1)) - 0.001;
    };
    // spurs: the light flips at a few ridge lines that fan out from the summit
    const spurs = [-0.42, 0.02 + (r() - 0.5) * 0.12, 0.44];
    const light = (x, y) => {
      const d = Math.max(0.02, (y - (m.y - m.h)) / m.h), u = (x - m.x) / m.w / (0.25 + d);
      let l = -0.75;
      for (const sp of spurs) if (u < sp + 0.001 && u > sp - 0.34) l = 0.8;
      if (u < -0.42) l = 0.75;
      return l - d * 0.25;
    };
    forestFace(g, { x0: m.x - m.w, x1: m.x + m.w, by: m.y, top, light, cr: 0.047 }, pal, r, px);
    if (q === 1 && alto) summit(g, m, top, r, px, upx);
    else if (q <= 1 && r() < 0.75) slab(g, m, top, r, px);
    if (arg === "sul" && q === 1 && upx > 16) {
      const xs = [-0.34, -0.16, 0.02, 0.2, 0.36].map((t) => m.x + t * m.w * 1.5 + (r() - 0.5) * 0.05);
      for (const x of xs) araucaria(g, x, top(x) + 0.03, 0.2 + r() * 0.05, px, false);
    }
  });
  shadeOver(g, -0.8, 0.95, H * 0.5, 0.36);
}

/** A bare granite face high on the sunny side. */
function slab(g, m, top, r, px) {
  const x = m.x - m.w * (0.1 + r() * 0.16), y0 = top(x) + m.h * 0.1, w = m.w * (0.13 + r() * 0.06), h = m.h * (0.24 + r() * 0.1);
  const pts = [[x - w * 0.7, y0 + h * 0.35], [x - w * 0.1, y0], [x + w * 0.7, y0 + h * 0.12], [x + w, y0 + h * 0.6], [x + w * 0.4, y0 + h], [x - w * 0.5, y0 + h * 0.85]];
  poly(g, pts);
  const gr = g.createLinearGradient(x - w, y0, x + w, y0 + h);
  gr.addColorStop(0, "#cfc4b0");
  gr.addColorStop(1, "#8b8276");
  g.strokeStyle = "rgba(24,36,20,.6)";
  g.lineWidth = px * 1.4;
  g.stroke();
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = "rgba(60,54,48,.4)";
  g.lineWidth = Math.max(px * 0.8, 0.006);
  g.beginPath();
  for (const t of [-0.25, 0.1, 0.45]) {
    g.moveTo(x + t * w, y0 + h * 0.12);
    g.lineTo(x + t * w * 1.2, y0 + h * 0.85);
  }
  g.stroke();
}

/** The high summit: golden-green campos de altitude and a crown of fluted granite needles. */
function summit(g, m, top, r, px, upx) {
  const line = m.y - m.h * 0.6;
  g.save();
  g.beginPath();
  g.moveTo(m.x - m.w, line - 2);
  for (let x = m.x - m.w; x <= m.x + m.w; x += 0.05) g.lineTo(x, Math.max(top(x) - 0.05, line + (r() - 0.5) * 0.08));
  g.lineTo(m.x + m.w, line - 2);
  g.closePath();
  g.clip();
  g.beginPath();
  g.moveTo(m.x - m.w, m.y);
  for (let x = m.x - m.w; x <= m.x + m.w; x += 0.03) g.lineTo(x, top(x) - 0.02);
  g.lineTo(m.x + m.w, m.y);
  g.closePath();
  const gr = g.createLinearGradient(m.x - m.w * 0.5, 0, m.x + m.w * 0.5, 0);
  gr.addColorStop(0, "#c3bd77");
  gr.addColorStop(0.5, "#959255");
  gr.addColorStop(1, "#5a5f3c");
  g.fillStyle = gr;
  g.fill();
  g.restore();
  const n = 5;
  for (let k = 0; k < n; k++) {
    const t = (k / (n - 1) - 0.5) * 0.62, x = m.x + t * m.w, by = m.y - m.h * (0.8 - Math.abs(t) * 0.55);
    const h = m.h * (0.36 - Math.abs(t) * 0.4) * (0.85 + r() * 0.3), w = m.w * 0.1;
    const tip = [x + (r() - 0.5) * w * 0.6, by - h];
    const L = [[x - w, by], [x - w * 0.62, by - h * 0.7], tip, [x + w * 0.1, by]];
    const D = [tip, [x + w * 0.7, by - h * 0.62], [x + w * 1.1, by], [x + w * 0.1, by]];
    poly(g, [...L.slice(0, 3), ...D.slice(1, 3)]);
    g.strokeStyle = "rgba(34,32,30,.8)";
    g.lineWidth = px * 1.8;
    g.stroke();
    poly(g, L);
    g.fillStyle = "#c5baa8";
    g.fill();
    poly(g, D);
    g.fillStyle = "#6b655f";
    g.fill();
    if (upx * w > 5) {
      g.strokeStyle = "rgba(70,62,54,.5)";
      g.lineWidth = Math.max(px * 0.8, 0.006);
      g.beginPath();
      g.moveTo(x - w * 0.35, by);
      g.lineTo(x - w * 0.25, by - h * 0.65);
      g.moveTo(x + w * 0.5, by);
      g.lineTo(x + w * 0.35, by - h * 0.55);
      g.stroke();
    }
  }
}

// --- rocky ranges ------------------------------------------------------------------------------------------------------

const ROCK = {
  // seca: quartzite ridges of the Espinhaço and the dry interior; andes: the bare cordillera across the border
  seca: { lit: "#d0bd9c", lit2: "#a69a6c", sh: "#7a6d58", sh2: "#565236", line: "#33291d", h: 0.56, green: "#7d8648" },
  andes: { lit: "#b9a58c", lit2: "#8d7f68", sh: "#625649", sh2: "#463e34", line: "#2a231c", h: 0.82, green: null },
};

/** Tilted rocky ridges with worn crests and scrub on the lower slopes. arg = key of ROCK. */
export function paintRocky(g, upx, v, arg) {
  const S = ROCK[arg] || ROCK.seca, r = rng(v * 10473 + arg.length * 31 + 3), px = 1 / upx;
  const s = r() < 0.5 ? -1 : 1, H = S.h * (0.9 + r() * 0.2);
  softShadow(g, 0.28, 0.04, 0.8, 0.16, 0.38);
  const ridges = [{ x: s * 0.34, y: -0.05, w: 0.42, h: H * (0.6 + r() * 0.15) }, { x: -s * 0.08, y: 0, w: 0.56 + r() * 0.08, h: H }];
  if (v % 2) ridges.push({ x: -s * 0.42, y: 0.06, w: 0.32, h: H * 0.42 });
  for (const m of ridges) {
    const N = 7, sky = [];
    for (let k = 0; k <= N; k++) {
      const u = (k / N) * 2 - 1;
      sky.push([m.x + u * m.w, m.y - m.h * Math.pow(1 - Math.abs(u) ** 1.35, 0.95) * (0.9 + r() * 0.18)]);
    }
    const outline = () => poly(g, [...sky, [m.x + m.w, m.y], [m.x - m.w, m.y]]);
    outline();
    g.strokeStyle = S.line;
    g.globalAlpha = 0.75;
    g.lineWidth = px * 2;
    g.stroke();
    g.globalAlpha = 1;
    const gr = g.createLinearGradient(0, m.y - m.h, 0, m.y);
    gr.addColorStop(0, S.lit);
    gr.addColorStop(1, S.lit2);
    g.fillStyle = gr;
    g.fill();
    g.save();
    g.clip();
    // shaded facets to the right of each spur
    for (const u of [-0.45, 0.02, 0.4]) {
      const k = Math.round(((u + 1) / 2) * N), [tx, ty] = sky[k], fx = m.x + u * m.w * 1.35 + (r() - 0.5) * 0.06;
      const wd = m.w * (0.3 + r() * 0.12);
      poly(g, [[tx, ty - 0.02], [tx + wd * 0.75, ty + m.h * 0.1], [fx + wd, m.y + 0.02], [fx + 0.02, m.y + 0.02], [(tx + fx) / 2 - 0.03, (ty + m.y) / 2]]);
      const gs = g.createLinearGradient(0, ty, 0, m.y);
      gs.addColorStop(0, S.sh);
      gs.addColorStop(1, S.sh2);
      g.fillStyle = gs;
      g.fill();
    }
    // tilted bedding
    g.lineWidth = Math.max(px * 0.8, 0.007);
    g.strokeStyle = "rgba(60,44,28,.16)";
    g.beginPath();
    for (let y = m.y - m.h; y < m.y; y += 0.075) {
      g.moveTo(m.x - m.w, y + 0.12);
      g.lineTo(m.x + m.w, y - 0.1);
    }
    g.stroke();
    g.restore();
    g.beginPath();
    sky.slice(1, 5).forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.strokeStyle = "rgba(255,244,214,.55)";
    g.lineWidth = Math.max(px * 1.2, 0.011);
    g.stroke();
  }
  if (S.green && upx > 14) {
    for (let k = 0; k < 16; k++) {
      const x = (r() - 0.5) * 1.1, y = 0.03 - r() * 0.2 * (1 - Math.abs(x)), br = Math.max(px * 1.2, 0.016 + r() * 0.014);
      disc(g, x + br * 0.4, y + br * 0.4, br, "rgba(40,44,20,.5)");
      disc(g, x, y, br, k % 3 ? S.green : "#5f6a38");
    }
  }
}

// --- table mountains ---------------------------------------------------------------------------------------------------

// Cliff bedding top to bottom ([lit, shade]), the apron below and the vegetation on top.
const TABLE = {
  chapada: {
    beds: [["#e9b98a", "#94664a"], ["#d07f4e", "#7d412a"], ["#dd9a63", "#8b5538"], ["#c26a42", "#713722"]],
    apron: ["#a8693f", "#9c9148"], top: ["#d2bf68", "#a39a48"], tree: "#5f7431", tree2: "#8a9b48", line: "rgba(62,28,14,.8)", green: 0.5,
  },
  tepui: {
    beds: [["#d9c3b0", "#85776f"], ["#c39f8c", "#6d5b57"], ["#d0b3a0", "#7a6a65"], ["#ab8878", "#5b4c4b"]],
    apron: ["#54704a", "#2c5a38"], top: ["#7c9a58", "#4a7446"], tree: "#1f5535", tree2: "#3c7a46", line: "rgba(34,28,28,.8)", green: 1,
  },
};

/** Table mountains. arg = "chapada" | "tepui" | "morro" (a small red butte, as in the Jalapão). */
export function paintTableland(g, upx, v, arg) {
  const r = rng(v * 331 + arg.length * 17 + 5), px = 1 / upx;
  const S = TABLE[arg === "tepui" ? "tepui" : "chapada"];
  const s = v % 2 ? 1 : -1;
  let forms;
  if (arg === "morro") forms = [{ x: (r() - 0.5) * 0.1, tw: 0.16 + r() * 0.08, h: 0.36 + r() * 0.1, y: 0 }];
  else if (arg === "tepui") forms = [{ x: s * 0.42, tw: 0.24 + r() * 0.05, h: 0.5 + r() * 0.1, y: -0.05 }, { x: -s * 0.16, tw: 0.36 + r() * 0.08, h: 0.74 + r() * 0.12, y: 0.02 }];
  else if (v % 3 === 0) forms = [{ x: s * 0.52, tw: 0.13 + r() * 0.04, h: 0.36 + r() * 0.06, y: -0.02 }, { x: -s * 0.16, tw: 0.4 + r() * 0.06, h: 0.44 + r() * 0.08, y: 0.02 }];
  else forms = [{ x: s * 0.22, tw: 0.42 + r() * 0.06, h: 0.5 + r() * 0.08, y: -0.08 }, { x: -s * 0.24, tw: 0.36 + r() * 0.06, h: 0.32 + r() * 0.06, y: 0.05 }];
  softShadow(g, 0.26, 0.05, arg === "morro" ? 0.42 : 0.86, 0.16, 0.42);
  forms.forEach((f, k) => table(g, f, S, r, px, upx, arg === "tepui" && k === forms.length - 1));
}

function table(g, { x, tw, h, y: by }, S, r, px, upx, falls) {
  const top = by - h, foot = by - h * 0.42; // cliff above, vegetated apron below
  const out = 0.05 + h * 0.3, xl = x - tw, xr = x + tw, split = x + tw * 0.42;
  const d = Math.min(0.085, tw * 0.26); // depth of the flat top seen from above
  const line = Math.max(px * 1.3, 0.009);
  // Apron: a concave skirt that greens toward the plain.
  const apron = new Path2D();
  apron.moveTo(xl - 0.004, foot - 0.008);
  apron.bezierCurveTo(xl - out * 0.3, foot + (by - foot) * 0.6, xl - out * 0.7, by - 0.004, xl - out, by);
  apron.quadraticCurveTo(x, by + 0.05, xr + out * 1.1, by);
  apron.bezierCurveTo(xr + out * 0.7, by - 0.004, xr + out * 0.3, foot + (by - foot) * 0.6, xr + 0.01, foot - 0.008);
  apron.closePath();
  let gr = g.createLinearGradient(0, foot, 0, by);
  gr.addColorStop(0, S.apron[0]);
  gr.addColorStop(0.7, S.apron[1]);
  gr.addColorStop(1, css(C(S.apron[1]), 0.5));
  g.fillStyle = gr;
  g.fill(apron);
  g.save();
  g.clip(apron);
  poly(g, [[split, foot - 0.02], [xr + out * 0.2, by + 0.06], [xr + out * 2, by + 0.06], [xr + 0.3, foot - 0.02]]);
  g.fillStyle = "rgba(30,26,20,.3)";
  g.fill();
  for (let k = 0, n = Math.round((tw * 60 + 14) * S.green); k < n && upx > 12; k++) {
    const t = r(), ty = foot + (by - foot) * (0.2 + 0.78 * r()), wd = tw + out * ((ty - foot) / (by - foot)) * 0.9;
    const tx = x + (t * 2 - 1) * wd, br = Math.max(px * 1.1, 0.014 + r() * 0.016);
    disc(g, tx + br * 0.4, ty + br * 0.4, br, "rgba(16,24,12,.45)");
    disc(g, tx, ty, br, tx > split ? S.tree : k % 3 ? S.tree2 : S.tree);
  }
  g.restore();
  // Cliff: a scalloped front edge, lit front and shaded side, horizontal beds, vertical joints.
  const lip = [];
  const n = Math.max(6, Math.round(tw * 28));
  for (let k = 0; k <= n; k++) lip.push([xl + ((xr - xl) * k) / n, top + (k > 0 && k < n && r() < 0.3 ? 0.012 + r() * 0.016 : (r() - 0.5) * 0.006)]);
  const block = new Path2D();
  [...lip, [xr + 0.01, foot], [xl - 0.004, foot]].forEach(([qx, qy], k) => (k ? block.lineTo(qx, qy) : block.moveTo(qx, qy)));
  block.closePath();
  g.strokeStyle = S.line;
  g.lineWidth = line * 1.3;
  g.stroke(block);
  g.save();
  g.clip(block);
  const H = foot - top, bands = [0, 0.2 + r() * 0.06, 0.46 + r() * 0.08, 0.74 + r() * 0.06, 1];
  for (let b = 0; b < 4; b++) {
    const y0 = top - 0.02 + H * bands[b], hh = H * (bands[b + 1] - bands[b]) + 0.024;
    g.fillStyle = S.beds[b][0];
    g.fillRect(xl - 0.02, y0, split - xl + 0.02, hh);
    g.fillStyle = S.beds[b][1];
    g.fillRect(split, y0, xr - split + 0.02, hh);
  }
  gr = g.createLinearGradient(xl, 0, split, 0);
  gr.addColorStop(0, "rgba(255,240,206,.16)");
  gr.addColorStop(1, "rgba(50,20,10,.2)");
  g.fillStyle = gr;
  g.fillRect(xl - 0.02, top - 0.03, split - xl + 0.02, H + 0.04);
  g.lineWidth = Math.max(px * 0.9, 0.006);
  for (let fx = xl + 0.02; fx < xr; fx += 0.026 + r() * 0.034) {
    g.strokeStyle = fx < split ? "rgba(70,30,16,.26)" : "rgba(20,10,8,.28)";
    g.beginPath();
    g.moveTo(fx, top + 0.012);
    g.lineTo(fx + (r() - 0.5) * 0.008, foot - r() * H * 0.4);
    g.stroke();
  }
  if (falls && H / px > 12) {
    const fx = xl + tw * 0.62;
    g.strokeStyle = "rgba(240,250,252,.9)";
    g.lineWidth = Math.max(px * 1.2, 0.013);
    g.beginPath();
    g.moveTo(fx, top);
    g.lineTo(fx + 0.004, foot);
    g.stroke();
  }
  g.restore();
  // The flat top, seen a little from above, with scrub or forest on it.
  const cap = [[xl, top], [xl + d * 0.7, top - d * 0.75], [x - tw * 0.15, top - d], [xr - d * 0.5, top - d * 0.8], [xr, top], ...lip.slice(1, -1).reverse()];
  poly(g, cap);
  gr = g.createLinearGradient(xl, top - d, xr, top);
  gr.addColorStop(0, S.top[0]);
  gr.addColorStop(1, S.top[1]);
  g.strokeStyle = S.line;
  g.lineWidth = line;
  g.stroke();
  g.fillStyle = gr;
  g.fill();
  if (upx * tw > 6) {
    for (let k = 0, m = Math.round(tw * 46); k < m; k++) {
      const u = r() * 1.7 - 0.85, br = Math.max(px * 1.1, 0.012 + r() * 0.012);
      const ty = top - d * (0.15 + r() * 0.72) * (1 - Math.abs(u) * 0.25);
      disc(g, x + u * tw, ty, br, k % 2 ? S.tree : S.tree2);
    }
  }
  g.beginPath();
  lip.filter(([lx]) => lx <= split).forEach(([lx, ly], k) => (k ? g.lineTo(lx, ly) : g.moveTo(lx, ly)));
  g.strokeStyle = "rgba(255,244,218,.8)";
  g.lineWidth = Math.max(px, 0.007);
  g.stroke();
}

// --- boulders ------------------------------------------------------------------------------------------------------------

/** Rounded granite boulders (the lajedos and inselberg rubble of the sertão). */
export function paintBoulders(g, upx, v) {
  const r = rng(v * 199 + 31), px = 1 / upx;
  const rocks = [];
  for (let k = 0, n = 2 + Math.floor(r() * 3); k < n; k++) rocks.push([(r() - 0.5) * 0.22, -r() * 0.05, 0.035 + r() * 0.045]);
  rocks.sort((p, q) => p[1] - q[1]);
  for (const [x, y, br] of rocks) softShadow(g, x + br * 0.7, y + 0.005, br * 1.4, br * 0.4, 0.3);
  for (const [x, y, br] of rocks) {
    g.beginPath();
    g.ellipse(x, y - br * 0.55, br * 1.08, br * 0.8, 0, 0, TAU);
    g.strokeStyle = "rgba(44,36,30,.7)";
    g.lineWidth = px * 1.6;
    g.stroke();
    const gr = g.createRadialGradient(x - br * 0.45, y - br, br * 0.05, x, y - br * 0.5, br * 1.15);
    gr.addColorStop(0, "#e6dac6");
    gr.addColorStop(0.5, "#b3a592");
    gr.addColorStop(1, "#6c6156");
    g.fillStyle = gr;
    g.fill();
  }
}
