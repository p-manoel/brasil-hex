// Painting helpers shared by the terrain art (flora, relief, ground). Everything is painted in "R units" (1 = the hex
// radius) with the light from the upper left; px = one device pixel in those units.
import { parseHex } from "../../../color.js";
import { rng, wrapDraw } from "../sprites.js";

export const TAU = Math.PI * 2;
export const C = parseHex;

export function softShadow(g, x, y, rx, ry, a) {
  g.save();
  g.translate(x, y);
  g.scale(1, ry / rx);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  gr.addColorStop(0, `rgba(12,18,8,${a})`);
  gr.addColorStop(0.55, `rgba(12,18,8,${a * 0.55})`);
  gr.addColorStop(1, "rgba(12,18,8,0)");
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, rx, 0, TAU);
  g.fill();
  g.restore();
}

export function hexClip(g, f) {
  g.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = ((60 * k - 30) * Math.PI) / 180;
    k ? g.lineTo(Math.cos(a) * f, Math.sin(a) * f) : g.moveTo(Math.cos(a) * f, Math.sin(a) * f);
  }
  g.closePath();
  g.clip();
}

export function poly(g, pts) {
  g.beginPath();
  pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

export function disc(g, x, y, r, style) {
  g.fillStyle = style;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}

/** A smooth irregular closed blob (quadratic curves through edge midpoints). */
export function blobPath(g, x, y, rx, ry, r, n = 9, wob = 0.3) {
  const pts = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU, f = 1 - wob / 2 + r() * wob;
    pts.push([x + Math.cos(a) * rx * f, y + Math.sin(a) * ry * f]);
  }
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const m0 = mid(pts[n - 1], pts[0]);
  g.beginPath();
  g.moveTo(m0[0], m0[1]);
  for (let k = 0; k < n; k++) {
    const p = pts[k], m = mid(p, pts[(k + 1) % n]);
    g.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  g.closePath();
}

export function pickWeighted(r, weights) {
  let t = r() * weights.reduce((p, q) => p + q, 0);
  for (let k = 0; k < weights.length; k++) if ((t -= weights[k]) <= 0) return k;
  return weights.length - 1;
}

/** Fade the finished sprite out between r0 and r1 (R units), so ground sprites of neighbouring hexes melt together. */
export function feather(g, r0 = 0.55, r1 = 0.99) {
  g.globalCompositeOperation = "destination-in";
  const fe = g.createRadialGradient(0, 0, r0, 0, 0, r1);
  fe.addColorStop(0, "rgba(0,0,0,1)");
  fe.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = fe;
  g.fillRect(-1.2, -1.2, 2.4, 2.4);
  g.globalCompositeOperation = "source-over";
}

export function blotches(g, S, r, n, r0, r1, light, dark) {
  for (let k = 0; k < n; k++) {
    const x = r() * S, y = r() * S, rr = r0 + r() * (r1 - r0);
    g.fillStyle = k % 2 ? light : dark;
    wrapDraw(S, (dx, dy) => {
      g.beginPath();
      g.ellipse(x + dx, y + dy, rr, rr * 0.7, 0, 0, TAU);
      g.fill();
    });
  }
}

export function speckle(g, S, r, n, dark, light) {
  for (let k = 0; k < n; k++) {
    const x = r() * S, y = r() * S, rr = 0.5 + r() * 0.9;
    g.fillStyle = k % 2 ? dark : light;
    g.fillRect(x, y, rr, rr);
  }
}

/** A soft, continuous line of tree crowns along a polyline (gallery forest, windbreak). cr = crown radius. */
export function treeLine(g, pts, cr, px, r, pal = ["#24451f", "#35602a", "#5f8f3c"]) {
  const stroke = (dx, dy, col, lw) => {
    g.beginPath();
    pts.forEach(([x, y], k) => (k ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy)));
    g.strokeStyle = col;
    g.lineWidth = lw;
    g.stroke();
  };
  stroke(cr * 0.8, cr * 0.6, "rgba(20,30,10,.25)", cr * 2.3);
  stroke(0, -cr * 0.4, pal[0], cr * 1.9);
  const crowns = [];
  let acc = 0;
  for (let k = 1; k < pts.length; k++) {
    const [x0, y0] = pts[k - 1], [x1, y1] = pts[k];
    const d = Math.hypot(x1 - x0, y1 - y0);
    for (; acc < d; acc += cr * (0.6 + r() * 0.4)) {
      const t = acc / d;
      crowns.push([x0 + (x1 - x0) * t + (r() - 0.5) * cr * 0.8, y0 + (y1 - y0) * t + (r() - 0.5) * cr * 0.8, cr * (0.75 + r() * 0.5)]);
    }
    acc -= d;
  }
  crowns.sort((p, q) => p[1] - q[1]);
  const all = (style, ox, oy, f) => {
    g.fillStyle = style;
    g.beginPath();
    for (const [x, y, rr] of crowns) {
      g.moveTo(x + ox * rr + rr * f, y + oy * rr);
      g.arc(x + ox * rr, y + oy * rr, rr * f, 0, TAU);
    }
    g.fill();
  };
  all(pal[1], 0, -0.7, 1);
  if (cr / px > 1.4) all(pal[2], -0.28, -1, 0.55);
}

/**
 * Canopy palettes: shadow between crowns, then per tone [body, lit side, highlight]. Used by the forest carpets, the
 * wooded hills and the mountains, so a forest looks the same on the flat and on a slope.
 */
export const CANOPY = {
  amz: {
    gap: "#0b2a1b",
    tones: [["#1b4f31", "#2f7443", "#5b9c58"], ["#174a35", "#286b48", "#4d9163"], ["#265a2c", "#40803a", "#79aa50"], ["#13402c", "#215d3c", "#417f51"]],
    accents: ["#9cbf52", "#86b05a", "#5fa06a"],
  },
  atl: {
    gap: "#17361a",
    tones: [["#2c6732", "#478c3f", "#83b458"], ["#25592f", "#3c7c40", "#6ca255"], ["#3c7335", "#5c9743", "#9cc062"], ["#1f4f33", "#336f45", "#5c935b"]],
    accents: ["#c4d0b0", "#a96bb6", "#e0c24a"], // embaúba, quaresmeira, ipê
  },
};

/**
 * Rows of overlapping crowns, back to front. rows: [{y, crowns: [[x, r, tone, light]]}] with light -1 (shade) … 1 (sun).
 * Each row is a handful of batched fills, so thousands of crowns stay cheap to paint.
 */
export function paintCrownRows(g, rows, pal, px) {
  for (const { y, crowns } of rows) {
    const fill = (style, list, ox, oy, f, grow = 0) => {
      if (!list.length) return;
      g.fillStyle = style;
      g.beginPath();
      for (const [x, r, , , yy] of list) {
        const rr = r * f + grow, X = x + ox * r, Y = (yy ?? y) + oy * r;
        g.moveTo(X + rr, Y);
        g.arc(X, Y, rr, 0, TAU);
      }
      g.fill();
    };
    fill(pal.gap, crowns, 0.12, 0.16, 1, px * 0.6);
    pal.tones.forEach((tone, t) => {
      const own = crowns.filter((c) => c[2] === t);
      fill(tone[0], own, 0, 0, 0.94);
      fill(tone[1], own.filter((c) => c[3] > -0.5), -0.2, -0.24, 0.64);
      if (own.length && own[0][1] / px > 2) fill(tone[2], own.filter((c) => c[3] > 0.1), -0.36, -0.42, 0.3);
    });
    const acc = crowns.filter((c) => c[2] >= pal.tones.length);
    for (const c of acc) {
      const col = pal.accents[(c[2] - pal.tones.length) % pal.accents.length];
      fill(pal.tones[0][0], [c], 0, 0, 0.94);
      fill(col, [c], -0.12, -0.16, 0.7);
    }
  }
}

/** Crown rows filling a T × T tile seamlessly (paint with 3×3 wrapping built in). r0, r1 = crown radius range. */
export function carpetRows(T, r, r0, r1, accentShare, nTones) {
  const step = r0 * 1.15, nRows = Math.max(4, Math.round(T / step));
  const rows = [];
  for (let k = 0; k < nRows; k++) {
    const y = ((k + 0.5) * T) / nRows, crowns = [];
    for (let x = r() * r1; x < T; ) {
      const cr = r0 + (r1 - r0) * r() ** 2;
      const tone = r() < accentShare ? nTones + Math.floor(r() * 3) : Math.floor(r() * nTones);
      const c = [x, cr, tone, r() * 2 - 0.7, y + (r() - 0.5) * step * 0.9];
      crowns.push(c);
      if (x < r1 * 1.5) crowns.push([x + T, ...c.slice(1)]);
      if (x > T - r1 * 1.5) crowns.push([x - T, ...c.slice(1)]);
      x += cr * (1.25 + r() * 0.5);
    }
    rows.push({ y, crowns });
  }
  // rows just above and below the tile, so crowns overlap across the seam in the same order
  const pad = Math.ceil((r1 * 1.6) / step) + 1;
  const shift = (row, dy) => ({ y: row.y + dy, crowns: row.crowns.map((c) => [c[0], c[1], c[2], c[3], c[4] + dy]) });
  return [...rows.slice(-pad).map((q) => shift(q, -T)), ...rows, ...rows.slice(0, pad).map((q) => shift(q, T))];
}

export { rng };
