// Seamless pattern tiles of the land art.
//
//   TEXTURES[family](g, size)     fine brush strokes laid over the flat tile colour (css px, about 200 px per tile)
//   PATTERNS[family] = {T, paint(g, dpu)}   world-anchored tiles painted in units of 1/25 hex radius (T units wide,
//                                 dpu = device px per unit): forest canopies, crop patchworks, coffee, tree plantations.
//                                 `turn`: the renderer may rotate the pattern from region to region.
import { css, parseHex, shade } from "../../../color.js";
import { TAU, CANOPY, blotches, speckle, carpetRows, paintCrownRows, pickWeighted, treeLine } from "./kit.js";
import { rng, wrapDraw } from "../sprites.js";

// --- fine textures ------------------------------------------------------------------------------------------------

function strokes(g, S, r, n, light, dark, len0, len1, tilt) {
  for (let k = 0; k < n; k++) {
    const x = r() * S, y = r() * S, len = len0 + r() * (len1 - len0), a = -1.1 + (r() - 0.5) * tilt;
    g.strokeStyle = k % 2 ? light : dark;
    g.lineWidth = 0.9 + r() * 0.5;
    wrapDraw(S, (dx, dy) => {
      g.beginPath();
      g.moveTo(x + dx, y + dy);
      g.lineTo(x + dx + Math.cos(a) * len, y + dy + Math.sin(a) * len);
      g.stroke();
    });
  }
}

export const TEXTURES = {
  grass(g, S) {
    const r = rng(11);
    blotches(g, S, r, 26, 10, 26, "rgba(255,250,210,.05)", "rgba(20,40,0,.05)");
    strokes(g, S, r, 260, "rgba(255,252,200,.13)", "rgba(25,45,5,.13)", 3, 7, 0.7);
  },
  /** Cerrado: tall straw-coloured grass over red earth. */
  drygrass(g, S) {
    const r = rng(17);
    blotches(g, S, r, 26, 8, 22, "rgba(255,226,140,.09)", "rgba(150,70,25,.08)");
    strokes(g, S, r, 340, "rgba(255,240,170,.2)", "rgba(100,70,10,.17)", 4, 8, 0.6);
    speckle(g, S, r, 90, "rgba(120,60,25,.2)", "rgba(255,245,200,.2)");
  },
  /** Caatinga: pale stony soil with low grey scrub. */
  sertao(g, S) {
    const r = rng(37);
    blotches(g, S, r, 24, 10, 26, "rgba(255,246,218,.1)", "rgba(150,90,50,.06)");
    speckle(g, S, r, 260, "rgba(90,66,40,.2)", "rgba(255,248,224,.22)");
    for (let k = 0; k < 90; k++) {
      const x = r() * S, y = r() * S, rr = 1 + r() * 1.5;
      wrapDraw(S, (dx, dy) => {
        g.beginPath();
        g.ellipse(x + dx, y + dy, rr * 1.4, rr, 0, 0, TAU);
        g.fillStyle = k % 3 ? "rgba(104,106,66,.3)" : "rgba(134,104,70,.26)";
        g.fill();
      });
    }
  },
  /** Dry woods: loose dabs of crowns. */
  woods(g, S) {
    const r = rng(23);
    blotches(g, S, r, 30, 8, 22, "rgba(210,220,120,.06)", "rgba(10,20,0,.08)");
    for (let k = 0; k < 190; k++) {
      const x = r() * S, y = r() * S, rr = 2 + r() * 3.2;
      wrapDraw(S, (dx, dy) => {
        g.beginPath();
        g.arc(x + dx, y + dy, rr, 0, TAU);
        g.fillStyle = "rgba(20,32,5,.2)";
        g.fill();
        g.beginPath();
        g.arc(x + dx - rr * 0.3, y + dy - rr * 0.35, rr * 0.6, 0, TAU);
        g.fillStyle = "rgba(226,234,140,.15)";
        g.fill();
      });
    }
  },
  sand(g, S) {
    const r = rng(39);
    blotches(g, S, r, 22, 12, 30, "rgba(255,252,238,.16)", "rgba(190,150,90,.07)");
    for (let k = 0; k < 70; k++) {
      const x = r() * S, y = r() * S, len = 9 + r() * 12;
      wrapDraw(S, (dx, dy) => {
        g.beginPath();
        g.moveTo(x + dx - len, y + dy);
        g.quadraticCurveTo(x + dx, y + dy - 4, x + dx + len, y + dy);
        g.strokeStyle = k % 2 ? "rgba(255,255,244,.3)" : "rgba(180,140,84,.16)";
        g.lineWidth = 1;
        g.stroke();
      });
    }
  },
  rock(g, S) {
    const r = rng(41);
    blotches(g, S, r, 26, 8, 24, "rgba(255,250,235,.05)", "rgba(30,20,10,.06)");
    speckle(g, S, r, 320, "rgba(40,30,20,.17)", "rgba(255,250,235,.15)");
  },
  marsh(g, S) {
    const r = rng(53);
    blotches(g, S, r, 30, 8, 22, "rgba(170,220,200,.08)", "rgba(10,45,35,.09)");
    for (let k = 0; k < 130; k++) {
      const x = r() * S, y = r() * S, len = 4 + r() * 9;
      g.strokeStyle = k % 3 ? "rgba(195,235,230,.16)" : "rgba(15,50,30,.16)";
      g.lineWidth = 1;
      wrapDraw(S, (dx, dy) => {
        g.beginPath();
        g.moveTo(x + dx, y + dy);
        g.lineTo(x + dx + len, y + dy);
        g.stroke();
      });
    }
  },
};

// --- forest canopies --------------------------------------------------------------------------------------------------

/** Unbroken rainforest seen from a slant: rows of overlapping crowns over dark gaps. */
function canopy(key, seed, r0, r1, accents) {
  return (g, dpu, T) => {
    const r = rng(seed), px = 1 / dpu, pal = CANOPY[key];
    const a = Math.max(r0, px * 1.35), b = Math.max(r1, a * 1.7);
    g.fillStyle = pal.gap;
    g.fillRect(-1, -1, T + 2, T + 2);
    paintCrownRows(g, carpetRows(T, r, a, b, accents, pal.tones.length), pal, px);
    // broad light and shade, so the carpet is not uniform at country zoom
    for (let k = 0; k < 14; k++) {
      const x = r() * T, y = r() * T, rr = T * (0.1 + r() * 0.14), dark = k % 2;
      wrapDraw(T, (dx, dy) => {
        const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rr);
        gr.addColorStop(0, dark ? "rgba(0,24,24,.3)" : "rgba(214,236,120,.14)");
        gr.addColorStop(1, dark ? "rgba(0,22,20,0)" : "rgba(226,240,140,0)");
        g.fillStyle = gr;
        g.fillRect(x + dx - rr, y + dy - rr, rr * 2, rr * 2);
      });
    }
  };
}

// --- farmland ----------------------------------------------------------------------------------------------------------

// crops: [colour, weight]; w, h: size range of the fields; split: chance of [2, 3] strips; woods, houses: chance per field;
// breaks: chance of a tree line; look: how a field is filled (rows, bush, flood, trees, plain).
const FARMS = {
  // Soy and maize on the red earth of the central plateau: huge fields beside legal-reserve woods.
  soy: {
    lane: "#b4703f", w: [24, 46], h: [20, 42], split: 0.25, woods: 0.1, breaks: 0.05, look: "rows",
    crops: [["#8aa93b", 3], ["#6e9634", 3], ["#a7b648", 2], ["#d6b752", 2], ["#ad6a41", 1.5], ["#c98f58", 0.8], ["#d5c98d", 0.8]],
  },
  // Sugarcane: long narrow blocks between dirt tracks.
  cane: {
    lane: "#c58752", w: [18, 32], h: [12, 24], split: 0.7, woods: 0.05, breaks: 0.05, look: "rows",
    crops: [["#a0c24f", 3], ["#88b246", 3], ["#b9d166", 2], ["#76a23f", 1.5], ["#cfc07a", 1], ["#a4633f", 0.7]],
  },
  // Soy, wheat and maize on the smaller farms of the South.
  sul: {
    lane: "#9a7a4c", w: [11, 21], h: [9, 18], split: 0.35, woods: 0.1, breaks: 0.16, look: "rows",
    crops: [["#7ea03c", 3], ["#dcbf5b", 2.2], ["#94b54d", 2.5], ["#c7a54c", 1.3], ["#8c5237", 1.2], ["#bcc66c", 1.2]],
  },
  // Coffee: dark bushes in rows on red soil.
  coffee: {
    lane: "#a99a58", w: [13, 24], h: [10, 18], split: 0.2, woods: 0.12, breaks: 0.06, look: "bush",
    crops: [["#b0764a", 3], ["#a4a04c", 2], ["#9c6a42", 2]],
  },
  // Flooded rice in the lowlands of the South, with curved levees.
  rice: {
    lane: "#7f9358", w: [16, 30], h: [12, 22], split: 0.2, woods: 0.03, breaks: 0.04, look: "flood",
    crops: [["#b4cd57", 3], ["#9bc25b", 3], ["#d2ca62", 1.6], ["#7eb3a4", 1.4], ["#90c2b6", 0.8]],
  },
  // Irrigated and rain-fed plots of the sertão.
  sertao: {
    lane: "#cfb98c", w: [9, 19], h: [8, 16], split: 0.3, woods: 0.05, breaks: 0.05, look: "rows",
    crops: [["#8fb04a", 2.4], ["#a9b95c", 2], ["#d3bc7e", 2.2], ["#c3a56d", 1.4], ["#7ea346", 1.6]],
  },
  // Small family farms: plots, pasture, woods and houses.
  mosaic: {
    lane: "#8fa257", w: [10, 20], h: [8, 16], split: 0.25, woods: 0.15, houses: 0.09, breaks: 0.12, look: "plain",
    crops: [["#9cba5b", 3], ["#b3c269", 2.4], ["#86a84a", 2.4], ["#c9b55f", 1.2], ["#ab7c4c", 0.8], ["#6f9641", 1.4]],
  },
  // The same in the dry Northeast.
  mosaicdry: {
    lane: "#b9a56a", w: [10, 20], h: [8, 16], split: 0.25, woods: 0.13, houses: 0.09, breaks: 0.08, look: "plain", dry: true,
    crops: [["#b7ab62", 3], ["#c9b577", 2.4], ["#a3a255", 2.4], ["#d3bf86", 1.4], ["#b07f50", 1], ["#8d9a4c", 1.2]],
  },
  // Eucalyptus and pine in even-aged blocks.
  euca: {
    lane: "#bd9166", w: [18, 34], h: [16, 28], split: 0.15, woods: 0, breaks: 0, look: "trees",
    crops: [["#3f7a5e", 3], ["#4f8c6b", 3], ["#35694f", 2], ["#6ba37c", 1.2], ["#a8835a", 0.5]],
  },
};
for (const F of Object.values(FARMS)) F.crops = F.crops.map(([c, w]) => [parseHex(c), w]);

const DRYWOOD = { gap: "#4a4a22", tones: [["#66702f", "#8b9444", "#bcc070"], ["#737a34", "#99a04e", "#c9cc80"]], accents: ["#d9b93a", "#d9b93a", "#d9b93a"] };

function farmTile(key, seed) {
  const F = FARMS[key];
  return (g, dpu, T) => {
    const r = rng(seed), px = 1 / dpu;
    g.fillStyle = F.lane;
    g.fillRect(0, 0, T, T);
    const lane = Math.max(0.6, px * 0.9);
    const breaks = [], houses = [];
    const span = ([a, b]) => a + r() * (b - a);
    for (let x = 0; x < T; ) {
      let cw = span(F.w);
      if (T - x - cw < F.w[0] * 0.7) cw = T - x;
      for (let y = 0; y < T; ) {
        let rh = span(F.h);
        if (T - y - rh < F.h[0] * 0.7) rh = T - y;
        if (r() < F.woods) woodlot(g, r, x + lane / 2, y + lane / 2, cw - lane, rh - lane, px, F.dry || key === "sertao" ? DRYWOOD : CANOPY.atl);
        else {
          const split = r() < F.split ? 2 + (r() < 0.5) : 1, vert = cw > rh;
          for (let k = 0; k < split; k++) {
            const fw = vert ? cw / split : cw, fh = vert ? rh : rh / split;
            field(g, r, F, x + (vert ? fw * k : 0) + lane / 2, y + (vert ? 0 : fh * k) + lane / 2, fw - lane, fh - lane, px);
          }
          if (r() < (F.houses || 0)) houses.push([x + cw * (0.3 + r() * 0.4), y + rh * (0.4 + r() * 0.3)]);
        }
        if (r() < F.breaks) breaks.push([x, y + rh, cw, true]);
        y += rh;
      }
      if (r() < F.breaks * 1.5) breaks.push([x + cw, r() * T * 0.6, 24 + r() * 50, false]);
      x += cw;
    }
    if (dpu < 1) return;
    for (const [x0, y0, len, horiz] of breaks) {
      const pts = [];
      for (let t = 0; t <= len; t += 0.7) {
        const p = horiz ? [x0 + t, y0] : [x0, y0 + t];
        if (p[0] > 2 && p[0] < T - 2 && p[1] > 2 && p[1] < T - 2) pts.push(p);
      }
      if (pts.length > 3) treeLine(g, pts, Math.max(0.9, px * 0.9), px, r);
    }
    for (const [x, y] of houses) house(g, x, y, Math.max(2.2, px * 2.6), px, r);
  };
}

/** A tiny white farmhouse under a terracotta roof, with a tree beside it. */
function house(g, x, y, s, px, r) {
  g.fillStyle = "rgba(40,30,10,.3)";
  g.fillRect(x + s * 0.2, y - s * 0.1, s * 1.2, s * 0.5);
  g.fillStyle = "#f4ead6";
  g.fillRect(x, y - s * 0.35, s * 1.1, s * 0.55);
  g.fillStyle = "#c8613a";
  g.beginPath();
  g.moveTo(x - s * 0.12, y - s * 0.3);
  g.lineTo(x + s * 0.15, y - s * 0.75);
  g.lineTo(x + s * 0.95, y - s * 0.75);
  g.lineTo(x + s * 1.22, y - s * 0.3);
  g.closePath();
  g.fill();
  const tx = x - s * (0.6 + r() * 0.3);
  g.fillStyle = "#2f5a2a";
  g.beginPath();
  g.arc(tx, y - s * 0.35, s * 0.5, 0, TAU);
  g.fill();
  if (s / px < 4) return;
  g.fillStyle = "#6fa048";
  g.beginPath();
  g.arc(tx - s * 0.12, y - s * 0.48, s * 0.28, 0, TAU);
  g.fill();
}

function woodlot(g, r, x, y, w, h, px, pal) {
  const cr = Math.max(1.5, px * 1.4), rows = [];
  g.fillStyle = pal.gap;
  g.fillRect(x, y, w, h);
  for (let yy = y + cr * 0.6; yy < y + h - cr * 0.3; yy += cr * 1.1) {
    const crowns = [];
    for (let xx = x + cr * 0.5 + r() * cr; xx < x + w - cr * 0.3; xx += cr * (1.2 + r() * 0.5)) {
      crowns.push([xx, cr * (0.85 + r() * 0.35), Math.floor(r() * pal.tones.length), r() * 2 - 0.7]);
    }
    rows.push({ y: yy, crowns });
  }
  paintCrownRows(g, rows, pal, px);
}

function field(g, r, F, x, y, fw, fh, px) {
  const c = F.crops[pickWeighted(r, F.crops.map((q) => q[1]))][0];
  g.fillStyle = css(c);
  g.fillRect(x, y, fw, fh);
  const gr = g.createLinearGradient(x, y, x + fw, y + fh);
  gr.addColorStop(0, "rgba(255,248,215,.16)");
  gr.addColorStop(0.6, "rgba(255,248,215,0)");
  gr.addColorStop(1, "rgba(40,30,0,.12)");
  g.fillStyle = gr;
  g.fillRect(x, y, fw, fh);
  const alongX = fw > fh ? r() < 0.8 : r() < 0.2;
  if (F.look === "trees") plantationRows(g, r, c, x, y, fw, fh, px);
  else if (F.look === "bush") bushRows(g, r, x, y, fw, fh, px, alongX);
  else if (F.look === "flood" && px < 0.7) levees(g, r, c, x, y, fw, fh, px);
  else if (px < 0.6 && (F.look === "rows" || r() < 0.4)) {
    const step = Math.max(1.1, px * 3.2);
    g.strokeStyle = css(shade(c, -0.28), 0.38);
    g.lineWidth = Math.max(px * 0.9, step * 0.28);
    lines(g, x, y, fw, fh, step, alongX);
  }
  g.lineWidth = Math.max(px, 0.25);
  g.strokeStyle = "rgba(255,246,210,.28)";
  g.beginPath();
  g.moveTo(x, y + fh);
  g.lineTo(x, y);
  g.lineTo(x + fw, y);
  g.stroke();
  g.strokeStyle = "rgba(70,50,20,.3)";
  g.beginPath();
  g.moveTo(x + fw, y);
  g.lineTo(x + fw, y + fh);
  g.lineTo(x, y + fh);
  g.stroke();
}

function lines(g, x, y, fw, fh, step, alongX) {
  g.beginPath();
  if (alongX) for (let yy = y + step / 2; yy < y + fh; yy += step) { g.moveTo(x + 0.3, yy); g.lineTo(x + fw - 0.3, yy); }
  else for (let xx = x + step / 2; xx < x + fw; xx += step) { g.moveTo(xx, y + 0.3); g.lineTo(xx, y + fh - 0.3); }
  g.stroke();
}

function bushRows(g, r, x, y, fw, fh, px, alongX) {
  const step = Math.max(2, px * 2.6);
  g.save();
  g.lineCap = "round";
  g.strokeStyle = "rgba(40,30,10,.35)";
  g.lineWidth = step * 0.68;
  g.translate(step * 0.1, step * 0.14);
  lines(g, x + 0.6, y + 0.6, fw - 1.2, fh - 1.2, step, alongX);
  g.translate(-step * 0.1, -step * 0.14);
  g.strokeStyle = "#4f7d35";
  lines(g, x + 0.6, y + 0.6, fw - 1.2, fh - 1.2, step, alongX);
  if (step / px > 5) {
    g.strokeStyle = "#86b252";
    g.lineWidth = step * 0.26;
    g.setLineDash([step * 0.12, step * 0.42]);
    g.translate(-step * 0.1, -step * 0.12);
    lines(g, x + 0.6, y + 0.6, fw - 1.2, fh - 1.2, step, alongX);
  }
  g.restore();
}

function levees(g, r, c, x, y, fw, fh, px) {
  g.save();
  g.beginPath();
  g.rect(x, y, fw, fh);
  g.clip();
  g.strokeStyle = css(shade(c, -0.32), 0.5);
  g.lineWidth = Math.max(px, 0.35);
  const p = r() * TAU, amp = 1.2 + r() * 1.6;
  for (let yy = y - 2; yy < y + fh + 2; yy += 3 + r() * 1.6) {
    g.beginPath();
    for (let t = 0; t <= 1.001; t += 0.125) {
      const X = x + fw * t, Y = yy + Math.sin(t * 5 + p) * amp;
      t ? g.lineTo(X, Y) : g.moveTo(X, Y);
    }
    g.stroke();
  }
  g.restore();
}

/** Even rows of slim crowns in a block. */
function plantationRows(g, r, c, x, y, fw, fh, px) {
  const cr = Math.max(1.05, px * 1.1), step = cr * 2.05;
  const spots = [];
  for (let yy = y + cr; yy < y + fh - cr * 0.5; yy += step) for (let xx = x + cr; xx < x + fw - cr * 0.5; xx += step * 0.86) spots.push([xx, yy]);
  const all = (style, ox, oy, f) => {
    g.fillStyle = style;
    g.beginPath();
    for (const [X, Y] of spots) {
      g.moveTo(X + ox * cr + cr * f, Y + oy * cr);
      g.arc(X + ox * cr, Y + oy * cr, cr * f, 0, TAU);
    }
    g.fill();
  };
  g.fillStyle = css(shade(c, -0.3));
  g.fillRect(x, y, fw, fh);
  all(css(shade(c, -0.5), 0.6), 0.25, 0.3, 0.95);
  all(css(c), 0, 0, 0.9);
  if (cr / px > 1.6) all(css(shade(c, 0.28)), -0.25, -0.3, 0.48);
}

export const PATTERNS = {
  amz: { T: 232, paint: canopy("amz", 7001, 2.9, 5.6, 0.003) },
  atl: { T: 232, paint: canopy("atl", 7013, 2.5, 4.6, 0.012) },
  ...Object.fromEntries(Object.keys(FARMS).map((k, n) => [k, { T: 240, turn: true, paint: farmTile(k, 4021 + n * 97) }])),
};
