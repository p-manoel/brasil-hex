// City-tile art: the city-centre hex (a village, or a pseudo-isometric street grid that grows from a small town into
// a dense skyline), the national capital's esplanade, the small marker used for cities when hexes are too small for a
// tile, and the art of the outskirts that terrain.js stamps on urban cells.
//
// Interface (used by render/map.js, render/art/terrain.js and web/dev/gallery.js):
//
//   cityTileVisible(city, Rpx) → bool     is the city drawn at all at this zoom (small towns vanish zoomed out)
//   cityIsDot(city, Rpx) → bool           drawn as a dot (true) or as a full tile (false)
//   cityClass(population) → {id, ...}     size class: village, town, city, metropolis, megalopolis
//   metroSpill(w) → Map(cell → pseudo-city)  urban neighbours of 1.5M+ metros drawn as smaller city tiles (map.js);
//                                         terrain.js leaves them bare like real city cells
//   drawCityTile(ctx, city, x, y, R, {Rpx, s, lod, selected, stateColor, seed})
//     ctx        2D context in WORLD transform (km; s css px per km applied)
//     city       a cities.json record (uses population, capital/id via world.js isCapital)
//     x, y, R    hex centre and radius in km
//     Rpx        hex radius in css px; s css px per km; lod "far"|"mid"|"near"|"close" (optional)
//     selected   true for the selected city; the selection ring itself is drawn by render/map.js drawOverlay
//     stateColor [r, g, b] of the owning state (accent roofs, tower crowns, church doors, water-tank bands)
//     seed       per-city integer for deterministic variation (map.js passes city.cell)
//   Draws a dot or a tile according to cityIsDot(); the caller checks cityTileVisible() first.
//   SUBURB_ART = {ground, build}: sprite definitions {box, paint(g, upx, v, kind)} in R units (1 unit = the hex
//     radius, kind "" or "small"), the same shape as terrain.js SPRITES entries: ground = bare earth and grass, a
//     grid of streets, a football pitch; build = tight rows of terracotta-roofed houses, a few low blocks, trees.
//
// How a city tile is made:
//   village      6-10 houses along one or two country roads, a colonial church or a water tank, garden
//                trees and a few crop fields around it, straight on the terrain (no paving), within ~45% of the hex.
//   town+        the hex gets a lawn base; the built-up area is a paved pad (an asphalt street grid with a lighter
//                kerb and a short soft feather) made of iso blocks packed edge to edge. Each block has a sidewalk
//                and becomes: core (a podium filling the block with one or two towers), mid-rise (1, 2 or 4 parcels
//                of packed buildings), residential (a lawn block with houses at its corners and a tree), a park
//                (paths, trees, a pond), a plaza (fountain) or a civic church. Bigger classes have smaller blocks,
//                a bigger pad and taller towers; outside the pad the hex has scattered houses and trees.
//   Buildings are boxes with a lit top, a half-lit south-west face and a shaded south-east face (light from the
//   upper left), cast shadows to the lower right (one fill, so overlaps don't darken twice), gable roofs, set-backs,
//   crowns in the state colour, a spire on the tallest tower, windows at close zoom. The capital gets a modernist
//   palace (a white slab with a dome, a bowl and twin towers) at the head of a lawn esplanade, and a low skyline.
//
// Every tile is painted once into an offscreen sprite keyed by (city seed, class, colour, capital, zoom bucket,
// device scale) and blitted with drawImage afterwards; an LRU with a pixel budget bounds the memory. Close-zoom tiles
// (over 220 device px of hex radius) have their own smaller LRU; past 480 px they are painted directly.
import { hash01 } from "../../hex.js";
import { css, mix, shade } from "../../color.js";
import { isCapital } from "../../world.js";
import { COVER } from "../../terrain.js";
import { lodFor } from "./lod.js";
import { rng } from "./sprites.js";

/** Cities draw as a dot (on top of the terrain) rather than a full tile when hexes are small. */
export const cityIsDot = (city, Rpx) =>
  Rpx < 9 || (Rpx < 18 && city.population < 2.5e5) || (Rpx < 26 && city.population < 1e5);

// --- metro spill ----------------------------------------------------------------------------------------------
const SPILL_MIN_POP = 1.5e6;
const spills = new WeakMap(); // world → Map(cell → pseudo-city)
/** Neighbour hexes of big metros drawn as smaller city tiles: 1 for 1.5M+, 2 for 5M+, the most developed urban ones. */
export function metroSpill(w) {
  let out = spills.get(w);
  if (out) return out;
  out = new Map();
  const { grid } = w, dev = w.pct?.developed;
  for (const [cell, city] of w.cityByCell) {
    if (!(city.population >= SPILL_MIN_POP)) continue;
    const cand = [];
    for (let d = 0; d < 6; d++) {
      const j = grid.neighbour(cell, d);
      if (j < 0 || w.water[j] || w.cityByCell.has(j) || out.has(j) || w.cover[j] !== COVER.URBAN) continue;
      cand.push([j, dev ? dev[j] || 0 : 50]);
    }
    cand.sort((a, b) => b[1] - a[1]);
    const n = city.population >= 5e6 ? 2 : 1;
    cand.slice(0, n).forEach(([j], k) => {
      out.set(j, { id: `spill-${j}`, name: city.name, capital: false, of: city, population: (city.population >= 5e6 ? 9e5 : 5e5) / (k + 1) });
    });
  }
  spills.set(w, out);
  return out;
}

/** Zoomed far out only the big cities show at all. */
export const cityTileVisible = (city, Rpx) => !(Rpx < 9 && city.population < (Rpx < 6 ? 1e6 : 2.5e5));

// --- size classes --------------------------------------------------------------------------------------------------
//   extent   how far (hex apothem = 1) the paved pad reaches
//   lot      block pitch in R at full zoom (never smaller than LOT_MIN_PX css px)
//   core     centrality (0 edge … 1 centre) above which blocks get towers; mid likewise for mid-rise blocks
//   height   tallest tower in R
//   park     share of blocks that are parks
//   ragged   chance that an outer block is left out (an irregular edge)
//   grey     how grey the lawn base of the hex is (0 green … 1 concrete)
//   fringe   houses and trees on the unpaved rest of the hex
//   civic    one block becomes a church
export const CITY_CLASSES = [
  { id: "village", min: 0, village: true },
  { id: "town", min: 1.5e5, extent: 0.66, lot: 0.2, core: 0.9, mid: 0.55, height: 0.2, park: 0.05, ragged: 0.4, grey: 0.08, fringe: true, civic: true },
  { id: "city", min: 4e5, extent: 0.8, lot: 0.18, core: 0.66, mid: 0.33, height: 0.44, park: 0.06, ragged: 0.32, grey: 0.14, fringe: true, civic: true },
  { id: "metropolis", min: 1.5e6, extent: 0.9, lot: 0.16, core: 0.5, mid: 0.18, height: 0.58, park: 0.06, ragged: 0.25, grey: 0.2, fringe: true },
  { id: "megalopolis", min: 5e6, extent: 0.96, lot: 0.145, core: 0.36, mid: 0.08, height: 0.68, park: 0.05, ragged: 0.12, grey: 0.26, fringe: false },
];
const LOT_MIN_PX = 5.5;

export function cityClass(population) {
  let c = CITY_CLASSES[0];
  for (const k of CITY_CLASSES) if (population >= k.min) c = k;
  return c;
}

// --- palette -------------------------------------------------------------------------------------------------------
const P = {
  asphalt: [74, 72, 70], kerb: [182, 176, 160], walk: [196, 190, 174], concrete: [168, 162, 148],
  lawn: [118, 150, 80], lawnBlock: [128, 160, 88], park: [96, 146, 70], path: [218, 208, 176],
  plaza: [204, 194, 168], plazaInner: [224, 216, 194], pond: [92, 160, 206],
  tree: [60, 108, 50], treeMid: [82, 132, 60], treeLit: [128, 170, 82], palm: [52, 104, 52], palmLit: [124, 168, 78], trunk: [150, 126, 94],
  field: [[214, 186, 104], [176, 178, 86], [196, 160, 92], [150, 172, 80]],
  road: [196, 186, 160], roadEdge: [92, 84, 70],
  walls: [[246, 240, 226], [250, 246, 238], [240, 218, 172], [236, 204, 178], [206, 224, 224], [232, 226, 206]],
  roofs: [[200, 98, 60], [186, 84, 54], [212, 118, 74], [172, 82, 58], [196, 108, 72], [148, 142, 134]],
  stone: [[226, 218, 200], [208, 198, 180], [198, 142, 108], [232, 226, 214], [204, 184, 150]],
  glass: [[118, 160, 190], [96, 128, 158], [150, 178, 196], [196, 170, 112], [128, 170, 176]],
  white: [248, 245, 236], shadeWhite: [214, 214, 208], ministry: [126, 168, 150],
};

// --- geometry ------------------------------------------------------------------------------------------------------
// Iso ground axes (screen units per km along each axis); the up vector is (0, -1).
const AX = 0.866, AY = 0.5;
const iso = (u, v) => [(u - v) * AX, (u + v) * AY]; // ground (u along A, v along B) → screen offset
const CORNERS = [0, 1, 2, 3, 4, 5].map((k) => {
  const a = ((60 * k - 30) * Math.PI) / 180;
  return [Math.cos(a), Math.sin(a)];
});
function hexPath(ctx, x, y, R, f) {
  ctx.beginPath();
  ctx.moveTo(x + R * CORNERS[0][0] * f, y + R * CORNERS[0][1] * f);
  for (let k = 1; k < 6; k++) ctx.lineTo(x + R * CORNERS[k][0] * f, y + R * CORNERS[k][1] * f);
  ctx.closePath();
}
/** Pointy-top hex "radius" of an offset, as a fraction of the apothem (1 on the flat sides). */
const hexRho = (x, y, R) => Math.max(Math.abs(x), 0.5 * Math.abs(x) + 0.866 * Math.abs(y)) / (0.866 * R);

/** Footprint corners [N, E, S, W] of a lot/box centred at screen (x, y) with half sizes a (along A), b (along B). */
function foot(x, y, a, b) {
  const [ax, ay] = iso(a, 0), [bx, by] = iso(0, b);
  return [
    [x - ax - bx, y - ay - by], // N (back)
    [x + ax - bx, y + ay - by], // E
    [x + ax + bx, y + ay + by], // S (front)
    [x - ax + bx, y - ay + by], // W
  ];
}
const up = (p, h) => [p[0], p[1] - h];
function poly(ctx, pts) {
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
  ctx.closePath();
}
function fillPoly(g, pts, style) {
  g.beginPath();
  poly(g, pts);
  g.fillStyle = style;
  g.fill();
}
// Convex hull (monotone chain) for shadows.
function hull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const q of p) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
    lo.push(q);
  }
  for (let k = p.length - 1; k >= 0; k--) {
    const q = p[k];
    while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop();
    hi.push(q);
  }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}
/** Shadow polygon of a box of height h on footprint F (light from the upper left, so cast to the lower right). */
const shadowOf = (F, h) => hull(F.concat(F.map((p) => [p[0] + h * 0.62, p[1] + h * 0.26])));
const pick = (arr, t) => arr[Math.min(arr.length - 1, Math.floor(t * arr.length))];

/** A gabled house body on footprint F: walls of height hw, roof rise hr; ridge along A (along = 0) or B (1). */
function gable(g, F, hw, hr, wall, roof, along, lineW) {
  const [N, E, S, W] = F;
  const [Nt, Et, St, Wt] = F.map((p) => up(p, hw));
  const lit = css(wall), dark = css(shade(wall, -0.32));
  fillPoly(g, [W, S, St, Wt], lit);
  fillPoly(g, [S, E, Et, St], dark);
  const rLit = css(shade(roof, 0.14)), rDark = css(shade(roof, -0.28)), rBack = css(shade(roof, 0.26));
  if (along === 0) {
    const r0 = up([(Nt[0] + Wt[0]) / 2, (Nt[1] + Wt[1]) / 2], hr), r1 = up([(Et[0] + St[0]) / 2, (Et[1] + St[1]) / 2], hr);
    fillPoly(g, [Nt, Et, r1, r0], rBack); // back slope (faces NE, catches the light from above)
    fillPoly(g, [St, Et, r1], dark); // gable end on the SE face
    fillPoly(g, [Wt, St, r1, r0], rLit); // front slope
    if (lineW) {
      g.beginPath();
      g.moveTo(r0[0], r0[1]);
      g.lineTo(r1[0], r1[1]);
      g.strokeStyle = css(shade(roof, 0.45), 0.8);
      g.lineWidth = lineW;
      g.stroke();
    }
  } else {
    const r0 = up([(Nt[0] + Et[0]) / 2, (Nt[1] + Et[1]) / 2], hr), r1 = up([(Wt[0] + St[0]) / 2, (Wt[1] + St[1]) / 2], hr);
    fillPoly(g, [Wt, St, r1], lit); // gable end on the SW face
    fillPoly(g, [Nt, Wt, r1, r0], rBack);
    fillPoly(g, [Et, St, r1, r0], rDark);
    if (lineW) {
      g.beginPath();
      g.moveTo(r0[0], r0[1]);
      g.lineTo(r1[0], r1[1]);
      g.strokeStyle = css(shade(roof, 0.45), 0.8);
      g.lineWidth = lineW;
      g.stroke();
    }
  }
  if (lineW) {
    g.beginPath();
    poly(g, [W, Wt, Nt, Et, E, S]);
    g.strokeStyle = "rgba(40,28,18,.35)";
    g.lineWidth = lineW;
    g.stroke();
  }
}

/** A round leafy tree (dark underside, mid canopy, lit crown) or a palm; base at (x, y). */
function treeShape(g, x, y, r, palm, shadowToo = true) {
  if (shadowToo) {
    g.beginPath();
    g.ellipse(x + r * 0.6, y + r * 0.1, r * 1.05, r * 0.5, 0, 0, Math.PI * 2);
    g.fillStyle = "rgba(20,30,10,.26)";
    g.fill();
  }
  if (palm) {
    const top = y - r * 2.3;
    g.lineCap = "round";
    g.strokeStyle = css(P.trunk);
    g.lineWidth = r * 0.26;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + r * 0.12, y - r * 1.2, x, top);
    g.stroke();
    for (const [dx, dy, lit] of [[1.15, 0.35, 0], [0.95, -0.4, 0], [0.1, -0.75, 1], [-0.95, -0.4, 1], [-1.15, 0.35, 1]]) {
      g.strokeStyle = css(lit ? P.palmLit : P.palm);
      g.lineWidth = r * 0.4;
      g.beginPath();
      g.moveTo(x, top);
      g.quadraticCurveTo(x + dx * r * 0.6, top - r * 0.5 + dy * r * 0.2, x + dx * r, top + dy * r);
      g.stroke();
    }
    return;
  }
  g.beginPath();
  g.arc(x + r * 0.12, y - r * 0.62, r, 0, Math.PI * 2);
  g.fillStyle = css(P.tree);
  g.fill();
  g.beginPath();
  g.arc(x - r * 0.08, y - r * 0.78, r * 0.82, 0, Math.PI * 2);
  g.fillStyle = css(P.treeMid);
  g.fill();
  g.beginPath();
  g.arc(x - r * 0.34, y - r * 1.02, r * 0.42, 0, Math.PI * 2);
  g.fillStyle = css(P.treeLit);
  g.fill();
}

// --- painter -------------------------------------------------------------------------------------------------------
// A painter draws in km around the hex centre (0, 0) into context g. `px(n)` converts css px to km.

class Painter {
  constructor(g, R, sCss, dev, detail, accent) {
    this.g = g;
    this.R = R;
    this.s = sCss; // css px per km (bucketed)
    this.dev = dev; // device px per km of the target (for shadowBlur)
    this.detail = detail; // 0 mid, 1 near, 2 close
    this.accent = accent;
    this.shadows = new Path2D();
  }
  px(n) {
    return n / this.s;
  }
  /** Ground shadow of a box (cast to the lower right). */
  shadow(F, h) {
    poly(this.shadows, shadowOf(F, h));
  }
  /** A box on footprint F (from foot()), from height z0 to z0 + h. Colours: base [r,g,b]. */
  box(F, z0, h, base, { glass = false, outline = true, top = null } = {}) {
    const g = this.g;
    const [N, E, S, W] = F.map((p) => up(p, z0));
    const [Nt, Et, St, Wt] = [N, E, S, W].map((p) => up(p, h));
    const lit = base, dark = shade(base, glass ? -0.38 : -0.34), topC = top || shade(base, 0.2);
    // South-west face (half lit) and south-east face (shaded), with a gentle vertical gradient on taller boxes.
    if (h > this.px(6)) {
      const gr = g.createLinearGradient(0, Wt[1], 0, W[1]);
      gr.addColorStop(0, css(shade(lit, glass ? 0.16 : 0.06)));
      gr.addColorStop(1, css(shade(lit, -0.14)));
      fillPoly(g, [W, S, St, Wt], gr);
      const gd = g.createLinearGradient(0, Et[1], 0, E[1]);
      gd.addColorStop(0, css(shade(dark, 0.08)));
      gd.addColorStop(1, css(shade(dark, -0.18)));
      fillPoly(g, [S, E, Et, St], gd);
    } else {
      fillPoly(g, [W, S, St, Wt], css(lit));
      fillPoly(g, [S, E, Et, St], css(dark));
    }
    fillPoly(g, [Nt, Et, St, Wt], css(topC));
    if (outline && this.detail >= 1) {
      g.lineJoin = "round";
      // crisp lit edges: the front vertical edge and the top's front edges
      g.beginPath();
      g.moveTo(Wt[0], Wt[1]);
      g.lineTo(St[0], St[1]);
      g.lineTo(Et[0], Et[1]);
      g.moveTo(St[0], St[1]);
      g.lineTo(S[0], S[1]);
      g.strokeStyle = "rgba(255,250,235,.35)";
      g.lineWidth = this.px(0.6);
      g.stroke();
      g.beginPath();
      poly(g, [W, Wt, Nt, Et, E, S]);
      g.strokeStyle = "rgba(28,22,16,.45)";
      g.lineWidth = this.px(0.6);
      g.stroke();
    }
    return { N: Nt, E: Et, S: St, W: Wt, base: [N, E, S, W] };
  }
  /** Rows of windows on both visible faces of a box placed with box(). */
  windows(F, z0, h, glass) {
    if (this.detail < 2) return;
    const g = this.g;
    const floor = Math.max(this.px(3.2), this.R * 0.022);
    const nf = Math.floor((h - floor * 0.6) / floor);
    if (nf < 1) return;
    const [, E, S, W] = F.map((p) => up(p, z0));
    const faces = [
      [W, S, glass ? "rgba(225,240,250,.42)" : "rgba(70,78,92,.55)"],
      [S, E, glass ? "rgba(160,200,230,.22)" : "rgba(30,34,44,.5)"],
    ];
    for (const [a, b, style] of faces) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nCol = Math.max(1, Math.floor(len / this.px(3)));
      const path = new Path2D();
      for (let f = 0; f < nf; f++) {
        const z = floor * (f + 0.45), zh = floor * 0.45;
        for (let c = 0; c < nCol; c++) {
          const t0 = (c + 0.22) / nCol, t1 = (c + 0.78) / nCol;
          const p0 = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0 - z];
          const p1 = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1 - z];
          poly(path, [p0, p1, [p1[0], p1[1] - zh], [p0[0], p0[1] - zh]]);
        }
      }
      g.fillStyle = style;
      g.fill(path);
    }
  }
  /** A small house with a gable roof; `along` = 0 ridge along A, 1 along B. */
  house(x, y, a, b, wall, roof, along) {
    const hw = Math.max(this.R * 0.03, this.px(2)), hr = Math.max(this.R * 0.026, this.px(1.6));
    const F = foot(x, y, a, b);
    gable(this.g, F, hw, hr, wall, roof, along, this.detail >= 1 ? this.px(0.5) : 0);
    this.shadow(F, hw + hr * 0.6);
  }
  tree(x, y, r, palm = false) {
    treeShape(this.g, x, y, r, palm);
  }
  /** Feathered fill: a soft dark halo of `blur` km around path P, then P itself. */
  feather(P, style, blur, haloStyle) {
    const g = this.g;
    g.save();
    g.shadowColor = haloStyle;
    g.shadowBlur = Math.max(1, blur * this.dev);
    g.fillStyle = style;
    g.fill(P);
    g.restore();
  }
}

// --- landmarks -----------------------------------------------------------------------------------------------------

/** A colonial church: whitewashed walls, a terracotta nave and two bell towers framing a curved front (south-west). */
function drawChurch(p, x, y, sz, accent) {
  const g = p.g, roof = P.roofs[0];
  const F = foot(x, y, sz * 0.62, sz), hw = sz * 0.78;
  p.shadow(F, hw + sz * 0.4);
  gable(g, F, hw, sz * 0.42, P.white, roof, 1, p.detail >= 1 ? p.px(0.5) : 0);
  const [, , S, W] = F, t = sz * 0.24, th = sz * 1.35;
  // the front: a scrolled gable a little higher than the roof, a door in the state colour, a round window
  const at = (k, h) => up([W[0] + (S[0] - W[0]) * k, W[1] + (S[1] - W[1]) * k], h);
  const [a, b, tip] = [at(0, hw), at(1, hw), at(0.5, hw + sz * 0.72)];
  g.beginPath();
  g.moveTo(...at(0, 0));
  g.lineTo(...a);
  g.quadraticCurveTo(...at(0.36, hw + sz * 0.1), ...tip);
  g.quadraticCurveTo(...at(0.64, hw + sz * 0.1), ...b);
  g.lineTo(...at(1, 0));
  g.closePath();
  g.fillStyle = css(P.white);
  g.fill();
  if (p.detail >= 1) {
    g.strokeStyle = "rgba(196,156,84,.9)";
    g.lineWidth = Math.max(p.px(0.6), sz * 0.05);
    g.stroke();
    fillPoly(g, [at(0.4, 0), at(0.6, 0), at(0.6, hw * 0.55), at(0.4, hw * 0.55)], css(shade(accent, -0.25)));
    const [ox, oy] = at(0.5, hw * 1.02);
    g.beginPath();
    g.arc(ox, oy, sz * 0.1, 0, Math.PI * 2);
    g.fillStyle = "rgba(60,70,84,.8)";
    g.fill();
  }
  for (const c of [W, S]) {
    const Ft = foot(c[0], c[1] - t * 0.3, t, t);
    p.shadow(Ft, th);
    const top = p.box(Ft, 0, th, P.white);
    if (p.detail >= 1) {
      const [, E2, S2, W2] = Ft.map((q) => up(q, th * 0.7));
      const m = (u, v, k) => [u[0] + (v[0] - u[0]) * k, u[1] + (v[1] - u[1]) * k], bh = th * 0.17;
      for (const [u, v, style] of [[W2, S2, "rgba(66,58,50,.75)"], [S2, E2, "rgba(34,30,28,.8)"]]) {
        fillPoly(g, [m(u, v, 0.28), m(u, v, 0.72), up(m(u, v, 0.72), bh), up(m(u, v, 0.28), bh)], style);
      }
    }
    const peak = [top.S[0], (top.N[1] + top.S[1]) / 2 - sz * 0.42];
    fillPoly(g, [top.W, top.S, peak], css(shade(roof, 0.14)));
    fillPoly(g, [top.S, top.E, peak], css(shade(roof, -0.28)));
  }
}

/** A concrete water tank shaped like a chalice, with a band in the state colour. */
function drawWaterTank(p, x, y, sz, accent) {
  const g = p.g;
  const H = sz * 2.5, rx = sz * 0.66, ry = rx * 0.45, neck = sz * 0.17, lip = y - H, waist = y - H * 0.5;
  g.beginPath();
  g.ellipse(x + H * 0.42, y + H * 0.16, rx * 1.1, ry * 0.9, 0, 0, Math.PI * 2);
  g.fillStyle = "rgba(22,18,12,.22)";
  g.fill();
  const body = g.createLinearGradient(x - rx, 0, x + rx, 0);
  body.addColorStop(0, "#fbf8f0");
  body.addColorStop(0.5, "#dcd8cd");
  body.addColorStop(1, "#928e86");
  g.beginPath();
  g.moveTo(x - neck * 1.5, y);
  g.quadraticCurveTo(x - neck, waist + H * 0.2, x - neck, waist);
  g.quadraticCurveTo(x - neck, lip + H * 0.24, x - rx, lip);
  g.ellipse(x, lip, rx, ry, 0, Math.PI, 0, true);
  g.quadraticCurveTo(x + neck, lip + H * 0.24, x + neck, waist);
  g.quadraticCurveTo(x + neck, waist + H * 0.2, x + neck * 1.5, y);
  g.closePath();
  g.fillStyle = body;
  g.fill();
  if (p.detail >= 1) {
    g.strokeStyle = "rgba(60,54,46,.4)";
    g.lineWidth = p.px(0.6);
    g.stroke();
  }
  const band = H * 0.075;
  g.beginPath();
  g.ellipse(x, lip, rx, ry, 0, Math.PI, 0, true);
  g.lineTo(x + rx * 0.93, lip + band);
  g.ellipse(x, lip + band, rx * 0.93, ry, 0, 0, Math.PI);
  g.closePath();
  g.fillStyle = css(accent);
  g.fill();
  g.beginPath();
  g.ellipse(x, lip, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = "#efece3";
  g.fill();
}

// --- village -------------------------------------------------------------------------------------------------------

/** A village: one or two country roads, 6-10 houses along them, a landmark, garden trees and fields around. */
function paintVillage(p, seed, accent, Rpx) {
  const g = p.g, R = p.R;
  const r = rng(seed * 7919 + 101);
  const roadW = Math.max(R * 0.05, p.px(2.6)), roadIn = Math.max(R * 0.03, p.px(1.4));
  const hs = Math.max(R * 0.048, p.px(2.6)); // house half size
  const S = hs * 2.35; // spacing along a road
  const side = roadW / 2 + hs * 0.9 + Math.max(R * 0.012, p.px(0.8));
  const v0 = (r() - 0.5) * 0.08 * R; // main road along A at v = v0
  const cross = r() < 0.7 ? { u: (r() - 0.5) * 0.2 * R, v1: (0.26 + r() * 0.12) * R } : null; // road along B at u
  const nHouses = Rpx < 34 ? 6 : Rpx < 56 ? 8 : 10;

  // House spots along the roads, nearest the crossroads first (a compact cluster).
  const spots = [];
  const cu = cross ? cross.u : 0;
  for (let u = -0.44 * R; u <= 0.44 * R; u += S) {
    if (cross && Math.abs(u - cross.u) < S * 0.8) continue;
    for (const sg of [-1, 1]) spots.push({ u, v: v0 + sg * side, along: 0 });
  }
  if (cross) {
    for (let v = -cross.v1; v <= cross.v1; v += S) {
      if (Math.abs(v - v0) < S * 0.8) continue;
      for (const sg of [-1, 1]) spots.push({ u: cross.u + sg * side, v, along: 1 });
    }
  }
  for (const sp of spots) sp.d = Math.hypot(sp.u - cu, sp.v - v0) * (0.8 + r() * 0.4);
  spots.sort((a, b) => a.d - b.d);

  // The landmark sits behind the main road near the crossroads; spots too close to it are dropped.
  const church = r() < 0.62;
  const lm = { u: cu + S * 1.1, v: v0 - side - hs * (church ? 0.5 : 0.2) };
  const free = spots.filter((sp) => Math.hypot(sp.u - lm.u, sp.v - lm.v) > hs * 3.2);
  const houses = free.slice(0, nHouses);

  const items = [];
  for (const sp of houses) {
    const [x, y] = iso(sp.u, sp.v);
    const wall = pick(P.walls, r()), roof = r() < 0.2 ? mix(P.roofs[0], accent, 0.55) : pick(P.roofs, r());
    const a = hs * (sp.along === 0 ? 1.05 : 0.75) * (0.9 + r() * 0.2), b = hs * (sp.along === 0 ? 0.75 : 1.05) * (0.9 + r() * 0.2);
    items.push({ y, draw: () => p.house(x, y, a, b, wall, roof, sp.along) });
  }
  {
    const [x, y] = iso(lm.u, lm.v);
    items.push({ y, draw: () => (church ? drawChurch(p, x, y, hs * 1.35, accent) : drawWaterTank(p, x, y, hs * 1.1, accent)) });
  }
  // Garden trees between and behind the houses, away from the roads and the buildings.
  const roadDist = (u, v) => Math.min(Math.abs(v - v0), cross && Math.abs(v) <= cross.v1 + S ? Math.abs(u - cross.u) : Infinity);
  const nTrees = 7 + Math.floor(r() * 4);
  const treeR = Math.max(R * 0.042, p.px(2.2));
  const placed = houses.map((sp) => [sp.u, sp.v]).concat([[lm.u, lm.v]]);
  for (let k = 0, tries = 0; k < nTrees && tries < 140; tries++) {
    const ang = r() * Math.PI * 2, rad = (0.12 + r() * 0.46) * R;
    const u = cu + Math.cos(ang) * rad, v = v0 + Math.sin(ang) * rad * 0.8;
    const [x, y] = iso(u, v);
    if (hexRho(x, y, R) > 0.7) continue;
    if (roadDist(u, v) < roadW + treeR) continue;
    if (placed.some(([pu, pv]) => Math.hypot(pu - u, pv - v) < hs * 1.7)) continue;
    placed.push([u, v]);
    const palm = r() < 0.3, tr = treeR * (0.85 + r() * 0.3);
    items.push({ y, draw: () => p.tree(x, y, tr, palm) });
    k++;
  }

  // Fields (near+): a few striped patches in the outer ring, away from the main road.
  if (p.detail >= 1) {
    const nF = 3 + Math.floor(r() * 2);
    for (let k = 0, tries = 0; k < nF && tries < 30; tries++) {
      const ang = r() * Math.PI * 2, rad = (0.52 + r() * 0.16) * R;
      const u = Math.cos(ang) * rad, v = Math.sin(ang) * rad;
      const fa = (0.1 + r() * 0.07) * R, fb = (0.07 + r() * 0.05) * R;
      const F = foot(...iso(u, v), fa, fb);
      if (F.some(([fx, fy]) => hexRho(fx, fy, R) > 0.84)) continue;
      if (Math.abs(v - v0) < fb + roadW * 2 || (cross && Math.abs(u - cross.u) < fa + roadW * 2 && Math.abs(v) < cross.v1)) continue;
      if (placed.some(([pu, pv]) => Math.abs(pu - u) < fa + hs * 1.5 && Math.abs(pv - v) < fb + hs * 1.5)) continue;
      placed.push([u, v]);
      const col = pick(P.field, r());
      fillPoly(g, F, css(col, 0.9));
      // furrows along the long side
      g.beginPath();
      const [N, E, S2, W] = F;
      const nS = Math.max(3, Math.round((fb * 2 * p.s) / 2.4));
      for (let q = 1; q < nS; q++) {
        const t = q / nS;
        g.moveTo(N[0] + (W[0] - N[0]) * t, N[1] + (W[1] - N[1]) * t);
        g.lineTo(E[0] + (S2[0] - E[0]) * t, E[1] + (S2[1] - E[1]) * t);
      }
      g.strokeStyle = css(shade(col, -0.25), 0.5);
      g.lineWidth = p.px(0.6);
      g.stroke();
      g.beginPath();
      poly(g, F);
      g.strokeStyle = "rgba(70,60,30,.35)";
      g.lineWidth = p.px(0.6);
      g.stroke();
    }
  }

  // A warm, light patch of trodden ground under the houses (lighter, not a dark vignette).
  const [gx, gy] = iso(cu, v0);
  const gr = g.createRadialGradient(gx, gy, 0, gx, gy, R * 0.5);
  gr.addColorStop(0, "rgba(236,226,186,.2)");
  gr.addColorStop(1, "rgba(236,226,186,0)");
  g.fillStyle = gr;
  g.fillRect(gx - R * 0.5, gy - R * 0.5, R, R);

  // Roads: the main road runs on to the hex edge (fading), the cross road stops in the village.
  const road = new Path2D();
  const [m0x, m0y] = iso(-0.6 * R, v0), [m1x, m1y] = iso(0.6 * R, v0);
  road.moveTo(m0x, m0y);
  road.lineTo(m1x, m1y);
  if (cross) {
    const [c0x, c0y] = iso(cross.u, -cross.v1), [c1x, c1y] = iso(cross.u, cross.v1);
    road.moveTo(c0x, c0y);
    road.lineTo(c1x, c1y);
  }
  const tail = new Path2D();
  for (const sg of [-1, 1]) {
    const [ax, ay] = iso(sg * 0.6 * R, v0), [bx, by] = iso(sg * 0.8 * R, v0);
    tail.moveTo(ax, ay);
    tail.lineTo(bx, by);
  }
  g.lineCap = "round";
  for (const [P2, a] of [[road, 1], [tail, 0.5]]) {
    g.strokeStyle = css(P.roadEdge, 0.5 * a);
    g.lineWidth = roadW;
    g.stroke(P2);
    g.strokeStyle = css(P.road, 0.95 * a);
    g.lineWidth = roadIn;
    g.stroke(P2);
  }
  return items;
}

// --- street-grid layout ----------------------------------------------------------------------------------------------

/** Blocks of the tile: {L (pitch), sw (street width), bh (block half size), lots: [{x, y, u, v, c, id, type}],
 *  fringe: [{x, y, id}]} (km). */
function gridLayout(cls, seed, R, Rpx, capital) {
  const L = Math.max(cls.lot * R, (LOT_MIN_PX / Rpx) * R);
  const sw = Math.max(L * 0.19, (1.3 / Rpx) * R);
  const half = L / 2, bh = half - sw / 2;
  const n = Math.ceil((R * 1.2) / L) + 1;
  const lots = [], fringe = [];
  const H = (id, salt) => hash01(seed * 7919 + id, salt);
  const capR = capital ? esplanadeExtent(R, Rpx) : null;
  for (let u = -n; u <= n; u++) {
    for (let v = -n; v <= n; v++) {
      const [x, y] = iso(u * L, v * L);
      const id = (u + 64) * 131 + (v + 64);
      const rho = Math.max(...foot(x, y, half, half).map((q) => hexRho(q[0], q[1], R)));
      const rc = hexRho(x, y, R);
      const reserved = capR && reservedForEsplanade(u * L, v * L, L, capR);
      const cut = !reserved && rc > cls.extent * 0.68 && H(id, 10) < cls.ragged;
      if (rho <= cls.extent && !cut) {
        const c = Math.max(0, Math.min(1, 1 - rc / cls.extent + (H(id, 11) - 0.5) * 0.16));
        lots.push({ x, y, u, v, c, id, type: reserved ? "reserved" : null });
      } else if (cls.fringe && rho <= 0.86) {
        fringe.push({ x, y, id });
      }
    }
  }
  // Types: towers in the core, mid-rise around it, houses at the edge; a park, a plaza, a civic building.
  const free = lots.filter((l) => !l.type);
  const best = (ok, salt) => {
    let b = null, bv = -1;
    for (const l of free) {
      if (l.type || !ok(l)) continue;
      const h = H(l.id, salt);
      if (h > bv) { b = l; bv = h; }
    }
    return b;
  };
  if (free.length >= 4) {
    const park = best((l) => l.c > 0.2 && l.c < 0.7, 12);
    if (park) park.type = "park";
  }
  if (free.length > 12 && cls.core < 1) {
    const plaza = best((l) => l.c > 0.45 && l.c < 0.82, 14);
    if (plaza) plaza.type = "plaza";
  }
  if (cls.civic && free.length >= 8 && !capital) {
    const civ = best((l) => l.c > 0.3 && l.c < 0.75, 16);
    if (civ) civ.type = "civic";
  }
  for (const l of free) {
    if (l.type) continue;
    if (H(l.id, 13) < cls.park) l.type = "park";
    else if (l.c > cls.core && H(l.id, 15) < 0.9) l.type = "core";
    else if (l.c > cls.mid) l.type = "mid";
    else l.type = "res";
  }
  return { L, sw, half, bh, lots, fringe };
}

// --- the capital: palace and esplanade ------------------------------------------------------------------------------

function esplanadeExtent(R, Rpx) {
  const q = R * 0.1 * Math.max(1, Math.min(1.5, 26 / Rpx)); // grows a bit when zoomed out, to stay legible
  return { q, half: q * 2.7, from: q * 2.7, to: Math.min(R * 0.82, q * 8.5), wide: q * 1.7 };
}
function reservedForEsplanade(u, v, L, C) {
  const h = L * 0.5;
  const square = Math.abs(u) - h < C.half && Math.abs(v) - h < C.half;
  const lawn = u + h > C.from && u - h < C.to && Math.abs(v) - h < C.wide;
  return square || lawn;
}

function paintEsplanadeGround(p, C) {
  const g = p.g, q = C.q, green = [126, 164, 84];
  fillPoly(g, foot(0, 0, C.half, C.half), css(green));
  // the lawn between two avenues
  const mid = (C.half * -0.2 + C.to) / 2, len = (C.to + C.half * 0.2) / 2;
  fillPoly(g, foot(...iso(mid, 0), len, C.wide), css(P.asphalt, 0.85));
  fillPoly(g, foot(...iso(mid, 0), len, C.wide * 0.94), css(green));
  g.lineWidth = Math.max(p.px(1.2), q * 0.17);
  g.strokeStyle = css(P.path, 0.95);
  g.beginPath();
  for (const sv of [-0.42, 0.42]) {
    g.moveTo(...iso(q * 1.9, sv * C.wide));
    g.lineTo(...iso(C.to, sv * C.wide));
  }
  g.stroke();
  // the reflecting pool before the palace
  fillPoly(g, foot(...iso(q * 1.75, 0), q * 0.52, q * 2.1), css(P.path));
  fillPoly(g, foot(...iso(q * 1.75, 0), q * 0.42, q * 2.0), "#6fb3d2");
  if (p.detail >= 1) {
    g.beginPath();
    g.moveTo(...iso(q * 1.6, -q * 1.5));
    g.lineTo(...iso(q * 1.6, -q * 0.5));
    g.strokeStyle = "rgba(240,252,255,.7)";
    g.lineWidth = p.px(0.9);
    g.stroke();
  }
}

/** Items to draw in depth order for the capital: [{y, draw()}]. */
function esplanadeItems(p, C) {
  const items = [], q = C.q, g = () => p.g;
  // rows of identical low blocks along the lawn
  const from = C.from + q * 0.6, n = p.detail === 0 ? 3 : 5, step = (C.to - from - q * 1.4) / (n - 1);
  for (let k = 0; k < n; k++) {
    for (const sv of [-0.74, 0.74]) {
      const [x, y] = iso(from + step * k, sv * C.wide);
      items.push({
        y,
        draw: () => {
          const F = foot(x, y, q * 0.16, q * 0.36), h = q * 0.62;
          p.shadow(F, h);
          p.box(F, 0, h, P.ministry, { top: P.white });
        },
      });
    }
  }
  // a crown of white ribs at the far end
  const [cx, cy] = iso(C.to - q * 0.5, 0);
  items.push({
    y: cy,
    draw: () => {
      const r = q * 0.52, h = q * 0.95;
      p.shadow(foot(cx, cy, r * 0.7, r * 0.7), h * 0.7);
      const c = g();
      c.beginPath();
      c.ellipse(cx, cy, r, r * 0.5, 0, 0, Math.PI * 2);
      c.fillStyle = "#7fb6cc";
      c.fill();
      c.lineCap = "round";
      c.lineWidth = Math.max(p.px(0.9), q * 0.1);
      for (let k = 0; k < 9; k++) {
        const a = -Math.PI + (k * 2 * Math.PI) / 9, bx = Math.cos(a) * r, by = Math.sin(a) * r * 0.5;
        c.strokeStyle = css(bx > 0 ? P.shadeWhite : P.white);
        c.beginPath();
        c.moveTo(cx + bx, cy + by);
        c.quadraticCurveTo(cx + bx * 0.16, cy + by * 0.2 - h * 0.62, cx + bx * 0.62, cy + by * 0.6 - h);
        c.stroke();
      }
    },
  });
  // the palace: twin towers behind a long white slab that carries a dome and an upturned bowl
  items.push({
    y: 0,
    draw: () => {
      const c = g(), slabH = q * 0.34;
      const T = [-0.3, 0.3].map((v) => iso(-q * 0.75, v * q));
      const th = q * 2.9;
      T.forEach(([x, y]) => p.shadow(foot(x, y, q * 0.42, q * 0.15), th));
      T.forEach(([x, y], k) => {
        const F = foot(x, y, q * 0.42, q * 0.15);
        p.box(F, 0, th, P.white);
        p.windows(F, 0, th, true);
        if (k === 0) p.box(foot(...iso(-q * 0.75, 0), q * 0.16, q * 0.16), th * 0.46, q * 0.2, P.shadeWhite, { outline: false }); // the link
      });
      const F = foot(0, 0, q * 0.62, q * 2.25);
      p.shadow(F, slabH);
      p.box(F, 0, slabH, P.white);
      if (p.detail >= 1) {
        const [, E, S] = F;
        fillPoly(c, [up(S, slabH * 0.2), up(E, slabH * 0.2), up(E, slabH * 0.68), up(S, slabH * 0.68)], "rgba(56,84,104,.55)");
      }
      const shell = (x) => {
        const gr = c.createLinearGradient(x - q * 0.7, 0, x + q * 0.7, 0);
        gr.addColorStop(0, "#ffffff");
        gr.addColorStop(0.55, "#e4e2da");
        gr.addColorStop(1, "#9d9c98");
        return gr;
      };
      const edge = () => {
        c.strokeStyle = "rgba(60,56,50,.4)";
        c.lineWidth = p.px(0.6);
        c.stroke();
      };
      // dome (far end of the slab)
      const [dx, dy] = iso(0, -q * 1.35), dr = q * 0.56, dz = dy - slabH;
      c.beginPath();
      c.ellipse(dx, dz, dr, dr * 0.4, 0, 0, Math.PI);
      c.ellipse(dx, dz, dr, dr * 0.74, 0, Math.PI, 0);
      c.closePath();
      c.fillStyle = shell(dx);
      c.fill();
      edge();
      // bowl (near end)
      const [bx, by] = iso(0, q * 1.2), br = q * 0.78, rim = by - slabH - q * 0.46;
      c.beginPath();
      c.moveTo(bx - br, rim);
      c.bezierCurveTo(bx - br * 0.8, rim + q * 0.4, bx - br * 0.4, rim + q * 0.56, bx, rim + q * 0.56);
      c.bezierCurveTo(bx + br * 0.4, rim + q * 0.56, bx + br * 0.8, rim + q * 0.4, bx + br, rim);
      c.ellipse(bx, rim, br, br * 0.38, 0, 0, Math.PI, true);
      c.closePath();
      c.fillStyle = shell(bx);
      c.fill();
      edge();
      c.beginPath();
      c.ellipse(bx, rim, br, br * 0.38, 0, 0, Math.PI * 2);
      c.fillStyle = "#f4f2ea";
      c.fill();
      edge();
    },
  });
  return items;
}

// --- painting a whole tile ---------------------------------------------------------------------------------------

function paintTile(g, city, R, Rpx, dev, detail, col, seed, capital) {
  const cls = cityClass(city.population);
  const sCss = Rpx / R;
  const p = new Painter(g, R, sCss, dev, detail, col);
  const items = cls.village ? paintVillage(p, seed, col, Rpx) : paintGrid(p, cls, seed, Rpx, capital);
  items.sort((a, b) => a.y - b.y);

  // All cast shadows first, as one fill so overlapping shadows don't darken twice, then the buildings. The
  // shadow geometry comes from a dry run of the same draw calls against a context that paints nothing.
  prepassShadows(p, items);
  g.fillStyle = "rgba(22,18,12,.3)";
  g.fill(p.shadows);
  p.shadows = new Path2D(); // the real pass adds the same shapes again; they are dropped
  for (const it of items) it.draw();

  // No hex rim: the built-up area fades into the land around it, and the state shows only through accents (roof
  // trims, crowns, church doors, water-tank bands). Up close a faint hairline keeps the city hex findable.
  if (detail >= 2 && !cls.village) {
    hexPath(g, 0, 0, R, 0.95);
    g.lineJoin = "round";
    g.strokeStyle = css(shade(col, 0.1), 0.25);
    g.lineWidth = p.px(1);
    g.stroke();
  }
}

/** Town and bigger: lawn base, paved street grid, block fills; returns the standing items. */
function paintGrid(p, cls, seed, Rpx, capital) {
  const g = p.g, R = p.R;
  const lay = gridLayout(cls, seed, R, Rpx, capital);
  const { L, half, bh, lots, fringe } = lay;
  const ci = CITY_CLASSES.indexOf(cls);
  const accent = p.accent;
  const r0 = (id, salt) => hash01(seed * 7919 + id, salt);

  // 1. A lawn base, opaque in the middle and feathered out to nothing near the hex edge, so the built-up
  //    land blends into the forest, fields or suburbs around it (no pad, no rim).
  g.save();
  hexPath(g, 0, 0, R, 0.97);
  g.clip();
  const lawn = mix(mix(P.lawn, [96, 128, 66], 0.4), P.concrete, cls.grey * 0.6);
  const lg = g.createRadialGradient(-R * 0.08, -R * 0.1, 0, 0, 0, R * 0.97);
  lg.addColorStop(0, css(shade(lawn, 0.04)));
  lg.addColorStop(0.5, css(lawn, 0.96));
  lg.addColorStop(0.7, css(shade(lawn, -0.06), 0.5));
  lg.addColorStop(0.88, css(shade(lawn, -0.08), 0));
  g.fillStyle = lg;
  g.fillRect(-R, -R, 2 * R, 2 * R);
  // a little mottling so the base isn't flat (kept inside the opaque middle)
  for (let k = 0; k < 6; k++) {
    const mx = (hash01(seed, 40 + k) - 0.5) * 0.9 * R, my = (hash01(seed, 50 + k) - 0.5) * 0.9 * R, mr = R * (0.16 + hash01(seed, 60 + k) * 0.2);
    const mg = g.createRadialGradient(mx, my, 0, mx, my, mr);
    const c = k % 2 ? "40,60,20" : "230,236,190";
    mg.addColorStop(0, `rgba(${c},.12)`);
    mg.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = mg;
    g.fillRect(mx - mr, my - mr, 2 * mr, 2 * mr);
  }
  g.restore();

  // 2. The pad: kerb (with a soft feather) and asphalt, the union of the blocks' street cells.
  const kw = Math.max(p.px(0.9), L * 0.05);
  const pad = new Path2D(), kerb = new Path2D();
  for (const l of lots) {
    poly(pad, foot(l.x, l.y, half, half));
    poly(kerb, foot(l.x, l.y, half + kw, half + kw));
  }
  g.save();
  hexPath(g, 0, 0, R, 0.95); // keep the feather off the neighbouring hexes
  g.clip();
  p.feather(kerb, css(P.kerb), R * 0.05, "rgba(40,36,28,.55)");
  g.fillStyle = css(shade(P.asphalt, ci * 0.03));
  g.fill(pad);
  g.restore();

  // 3. Blocks: a sidewalk, then the block's own surface.
  const swk = Math.max(p.px(0.55), L * 0.035);
  const paths = { walk: new Path2D(), paved: new Path2D(), lawn: new Path2D(), park: new Path2D(), plaza: new Path2D() };
  const parkWalks = new Path2D();
  for (const l of lots) {
    if (l.type === "reserved") {
      poly(paths.lawn, foot(l.x, l.y, half, half)); // the esplanade is painted over this
      continue;
    }
    poly(paths.walk, foot(l.x, l.y, bh, bh));
    const kind = l.type === "res" ? "lawn" : l.type === "park" ? "park" : l.type === "plaza" ? "plaza" : "paved";
    const F = foot(l.x, l.y, bh - swk, bh - swk);
    poly(paths[kind], F);
    if (l.type === "park" && p.detail >= 1) {
      const [N, E, S, W] = F;
      parkWalks.moveTo(N[0], N[1]);
      parkWalks.lineTo(S[0], S[1]);
      parkWalks.moveTo(W[0], W[1]);
      parkWalks.lineTo(E[0], E[1]);
    }
  }
  g.fillStyle = css(P.walk);
  g.fill(paths.walk);
  g.fillStyle = css(P.concrete);
  g.fill(paths.paved);
  g.fillStyle = css(P.lawnBlock);
  g.fill(paths.lawn);
  g.fillStyle = css(P.park);
  g.fill(paths.park);
  g.fillStyle = css(P.plazaInner);
  g.fill(paths.plaza);
  if (p.detail >= 1) {
    g.strokeStyle = css(P.path, 0.9);
    g.lineWidth = Math.max(p.px(0.8), L * 0.04);
    g.stroke(parkWalks);
  }
  // 4. Lane markings on the two main avenues (close).
  if (p.detail >= 2 && ci >= 2) {
    const avenue = new Path2D();
    const reach = R * 1.2;
    for (const off of [0.5, -0.5]) {
      const [ax, ay] = iso(-reach, off * L), [bx, by] = iso(reach, off * L);
      avenue.moveTo(ax, ay);
      avenue.lineTo(bx, by);
      const [cx, cy] = iso(off * L, -reach), [dx, dy] = iso(off * L, reach);
      avenue.moveTo(cx, cy);
      avenue.lineTo(dx, dy);
    }
    g.save();
    g.clip(pad);
    g.setLineDash([p.px(2.2), p.px(2.2)]);
    g.strokeStyle = "rgba(240,214,130,.6)";
    g.lineWidth = p.px(0.7);
    g.stroke(avenue);
    g.setLineDash([]);
    g.restore();
  }
  const C = capital ? esplanadeExtent(R, Rpx) : null;
  if (C) paintEsplanadeGround(p, C);

  // 5. Everything that stands up.
  const items = [];
  const hMax = R * (capital ? Math.min(cls.height, 0.24) : cls.height);
  const big = bh * p.s >= 6; // blocks big enough to subdivide (css px)
  let tallest = null;
  for (const l of lots) {
    const r = (salt) => r0(l.id, salt);
    const { x, y } = l;
    if (l.type === "core") {
      const h = Math.max(p.px(7), hMax * (0.3 + 0.7 * l.c ** 1.4 * (0.55 + 0.45 * r(21))));
      const it = { y, h, draw: () => drawCore(p, x, y, bh, h, r, it === tallest) };
      if (!tallest || h > tallest.h) tallest = it;
      items.push(it);
    } else if (l.type === "mid") {
      const h = Math.max(p.px(3.5), R * (0.045 + 0.06 * r(24)) * (0.8 + ci * 0.12) * (0.6 + 0.6 * l.c));
      const split = !big ? 1 : r(25) < 0.3 ? 1 : r(25) < 0.55 ? 2 : r(25) < 0.8 ? 3 : 4;
      for (const pc of parcels(split, bh)) {
        const [ox, oy] = iso(pc.u, pc.v);
        const gap = Math.max(p.px(0.45), L * 0.018);
        const k = pc.k;
        items.push({
          y: y + oy,
          draw: () => drawBlock(p, x + ox, y + oy, pc.a - gap, pc.b - gap, h * (0.7 + 0.55 * r(26 + k)), r, k),
        });
      }
    } else if (l.type === "res") {
      const spots = big ? [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] : [[0, 0]];
      spots.forEach(([su, sv], k) => {
        const [hx, hy] = iso(su * bh, sv * bh);
        const sz = big ? 0.34 : 0.55;
        const along = r(100 + k) < 0.5 ? 0 : 1;
        const a = bh * sz * (along === 0 ? 1 : 0.75) * (0.9 + r(50 + k) * 0.2);
        const b = bh * sz * (along === 0 ? 0.75 : 1) * (0.9 + r(60 + k) * 0.2);
        const wall = pick(P.walls, r(70 + k));
        const roof = r(80 + k) < 0.2 ? mix(P.roofs[0], accent, 0.6) : pick(P.roofs, r(90 + k));
        items.push({ y: y + hy, draw: () => p.house(x + hx, y + hy, a, b, wall, roof, along) });
      });
      if (big && p.detail >= 1 && r(105) < 0.7) {
        items.push({ y: y + 0.001, draw: () => p.tree(x, y, Math.max(bh * 0.2, p.px(1.6)), r(106) < 0.2) });
      }
    } else if (l.type === "park") {
      const nT = p.detail === 0 ? 2 : big ? 6 : 3;
      if (p.detail >= 2 && big) {
        const [px2, py2] = iso(bh * 0.3, -bh * 0.25);
        g.beginPath();
        g.ellipse(x + px2, y + py2, bh * 0.32, bh * 0.17, 0, 0, Math.PI * 2);
        g.fillStyle = css(P.pond);
        g.fill();
        g.strokeStyle = "rgba(240,250,255,.6)";
        g.lineWidth = p.px(0.6);
        g.stroke();
      }
      for (let k = 0; k < nT; k++) {
        const [tx, ty] = iso((r(110 + k) - 0.5) * bh * 1.5, (r(120 + k) - 0.5) * bh * 1.5);
        items.push({ y: y + ty, draw: () => p.tree(x + tx, y + ty, Math.max(bh * 0.2, p.px(1.6)), r(130 + k) < 0.3) });
      }
    } else if (l.type === "plaza") {
      items.push({ y, draw: () => drawPlaza(p, x, y, bh, accent) });
    } else if (l.type === "civic") {
      items.push({ y, draw: () => drawChurch(p, x, y, bh * 0.5, accent) });
    }
  }
  // Fringe: houses and trees on the lawn outside the pad.
  for (const f of fringe) {
    const r = (salt) => r0(f.id, salt);
    const n = 1 + (r(200) < 0.6 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const [ox, oy] = iso((r(201 + k) - 0.5) * L * 0.6, (r(211 + k) - 0.5) * L * 0.6);
      const hx = f.x + ox, hy = f.y + oy;
      if (r(221 + k) < 0.45) {
        items.push({ y: hy, draw: () => p.tree(hx, hy, Math.max(L * 0.1, p.px(1.6)), r(231 + k) < 0.3) });
      } else {
        const a = Math.max(L * 0.14, p.px(2)), b = a * 0.75;
        const wall = pick(P.walls, r(241 + k)), roof = pick(P.roofs, r(251 + k));
        items.push({ y: hy, draw: () => p.house(hx, hy, a, b, wall, roof, r(261 + k) < 0.5 ? 0 : 1) });
      }
    }
  }
  if (C) items.push(...esplanadeItems(p, C));
  return items;
}

/** Parcels of a block (half size bh): 1 whole, 2 split along A, 3 split along B, 4 a 2x2 grid. */
function parcels(split, bh) {
  if (split === 1) return [{ u: 0, v: 0, a: bh, b: bh, k: 0 }];
  if (split === 2) return [-1, 1].map((sg, k) => ({ u: (sg * bh) / 2, v: 0, a: bh / 2, b: bh, k }));
  if (split === 3) return [-1, 1].map((sg, k) => ({ u: 0, v: (sg * bh) / 2, a: bh, b: bh / 2, k }));
  const out = [];
  for (const su of [-1, 1]) for (const sv of [-1, 1]) out.push({ u: (su * bh) / 2, v: (sv * bh) / 2, a: bh / 2, b: bh / 2, k: out.length });
  return out;
}

/** Run each item's draw with a context that swallows paint, so only the shadow geometry is collected. */
function prepassShadows(p, items) {
  const real = p.g;
  p.g = NULL_CTX;
  for (const it of items) it.draw();
  p.g = real;
}
const NULL_CTX = new Proxy(
  {},
  {
    get(_, key) {
      if (key === "createLinearGradient" || key === "createRadialGradient") return () => ({ addColorStop() {} });
      return () => {};
    },
    set() {
      return true;
    },
  },
);

/** A downtown block: a podium filling the block, then one tower or two (side by side along A). */
function drawCore(p, x, y, bh, h, r, tallest) {
  const podH = Math.max(p.px(2.2), p.R * 0.028);
  const F = foot(x, y, bh * 0.95, bh * 0.95);
  const podC = pick(P.stone, r(230));
  p.shadow(F, podH);
  p.box(F, 0, podH, podC);
  if (p.detail >= 1) {
    // shop fronts: a dark band along the two visible faces
    const [, E, S, W] = F;
    const bandH = podH * 0.45;
    fillPoly(p.g, [W, S, up(S, bandH), up(W, bandH)], "rgba(40,48,60,.45)");
    fillPoly(p.g, [S, E, up(E, bandH), up(S, bandH)], "rgba(20,24,32,.45)");
  }
  const twin = bh * p.s >= 7 && r(231) < 0.35 && !tallest;
  if (twin) {
    for (const [sg, k] of [[-1, 0], [1, 1]]) {
      const [ox, oy] = iso(sg * bh * 0.46, 0);
      drawTower(p, x + ox, y + oy, bh * 0.4, bh * 0.66, h * (k ? 0.72 : 1), (salt) => r(salt + k * 50), false, podH);
    }
  } else {
    const a = bh * (0.6 + r(22) * 0.2), b = bh * (0.6 + r(23) * 0.2);
    drawTower(p, x, y, a, b, h, r, tallest, podH);
  }
}

function drawTower(p, x, y, a, b, h, r, tallest, z0 = 0) {
  const glass = r(201) < 0.65;
  const base = glass ? pick(P.glass, r(202)) : pick(P.stone, r(203));
  const F = foot(x, y, a, b);
  p.shadow(F, z0 + h);
  const setback = h > p.R * 0.3 && r(204) < 0.45;
  const h1 = setback ? h * (0.55 + r(205) * 0.15) : h;
  p.box(F, z0, h1, base, { glass });
  p.windows(F, z0, h1, glass);
  let top = { F, z: z0 + h1, a, b };
  if (setback) {
    const F2 = foot(x, y, a * 0.68, b * 0.68);
    p.box(F2, z0 + h1, h - h1, shade(base, 0.04), { glass });
    p.windows(F2, z0 + h1, h - h1, glass);
    top = { F: F2, z: z0 + h, a: a * 0.68, b: b * 0.68 };
  }
  const g = p.g;
  // roof: parapet inset, a crown band in the state colour on some, a rooftop box or a spire on the tallest
  const [, E, S, W] = top.F.map((q) => up(q, top.z));
  const ins = foot(x, y - top.z, top.a * 0.72, top.b * 0.72);
  if (p.detail >= 1) fillPoly(g, ins, css(shade(base, -0.05)));
  if (r(206) < 0.4 || tallest) {
    const band = Math.max(p.px(1), h * 0.035);
    fillPoly(g, [W, S, up(S, -band), up(W, -band)], css(p.accent));
    fillPoly(g, [S, E, up(E, -band), up(S, -band)], css(shade(p.accent, -0.3)));
  }
  if (tallest && h > p.R * 0.3) {
    const sh = h * 0.22;
    g.beginPath();
    g.moveTo(x, y - top.z);
    g.lineTo(x, y - top.z - sh);
    g.strokeStyle = "rgba(235,235,230,.95)";
    g.lineWidth = Math.max(p.px(0.9), top.a * 0.12);
    g.stroke();
    g.beginPath();
    g.arc(x, y - top.z - sh, Math.max(p.px(0.9), top.a * 0.1), 0, Math.PI * 2);
    g.fillStyle = "#ffe08a";
    g.fill();
  } else if (p.detail >= 1 && r(207) < 0.6) {
    const Fb = foot(x + (r(208) - 0.5) * top.a * 0.6, y - top.z + (r(209) - 0.5) * top.b * 0.3, top.a * 0.28, top.b * 0.28);
    p.box(Fb, 0, Math.max(p.px(1.2), h * 0.04), [150, 148, 140], { outline: false });
  }
}

function drawBlock(p, x, y, a, b, h, r, k) {
  const base = pick(P.stone, r(220 + k));
  const F = foot(x, y, a, b);
  const tiled = r(234 + k) < 0.42; // a low terracotta roof on many
  p.shadow(F, h);
  p.box(F, 0, h, base, tiled ? { top: pick(P.roofs, r(236 + k)) } : {});
  p.windows(F, 0, h, false);
  if (p.detail >= 1 && tiled) {
    const [N, E, S, W] = foot(x, y - h, a, b), roof = pick(P.roofs, r(236 + k)), mid = [x, y - h - Math.min(a, b) * 0.3];
    fillPoly(p.g, [N, E, mid], css(shade(roof, 0.06)));
    fillPoly(p.g, [N, W, mid], css(shade(roof, 0.28)));
    fillPoly(p.g, [W, S, mid], css(shade(roof, 0.12)));
    fillPoly(p.g, [S, E, mid], css(shade(roof, -0.24)));
  } else if (p.detail >= 1) {
    // parapet + a green roof on some, a roof hatch at close
    const ins = foot(x, y - h, a * 0.8, b * 0.8);
    fillPoly(p.g, ins, r(224 + k) < 0.2 ? css(mix(P.park, P.concrete, 0.3)) : css(shade(base, 0.08)));
    if (p.detail >= 2 && r(228 + k) < 0.5) p.box(foot(x - a * 0.2, y - h - b * 0.05, a * 0.22, b * 0.22), 0, p.px(1.4), [150, 146, 138], { outline: false });
  }
}

function drawPlaza(p, x, y, bh, accent) {
  const g = p.g;
  fillPoly(g, foot(x, y, bh * 0.72, bh * 0.72), css(P.plaza));
  const r = Math.max(bh * 0.24, p.px(1.4));
  g.beginPath();
  g.ellipse(x, y, r, r * 0.55, 0, 0, Math.PI * 2);
  g.fillStyle = p.detail >= 1 ? "#6fb0d8" : css(accent);
  g.fill();
  g.strokeStyle = "rgba(255,255,255,.7)";
  g.lineWidth = p.px(0.6);
  g.stroke();
  if (p.detail >= 2) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x, y - r * 1.2);
    g.strokeStyle = "rgba(235,248,255,.85)";
    g.lineWidth = p.px(0.8);
    g.stroke();
  }
}

// --- outskirts (for terrain.js urban cells) ------------------------------------------------------------------------
// Drawn in R units (1 = hex radius) around the cell centre; upx = device px per unit; v = variant; kind "small" is the
// compact version used on hills. The plan (streets, houses, trees, pitch) is shared by the ground and build sprites.

const suburbPlans = new Map();

/** A grid of small blocks packed with low houses, with gaps, a few three-storey blocks and a football pitch. */
function suburbPlan(v, small) {
  const key = `${v}|${small ? 1 : 0}`;
  let plan = suburbPlans.get(key);
  if (plan) return plan;
  const r = rng(v * 5077 + (small ? 91 : 13));
  const lim = small ? 0.42 : 0.98, L = 0.24, half = (L - 0.042) / 2;
  const n = Math.ceil(1.4 / L), blocks = [], houses = [], trees = [], flats = [];
  const ox = (r() - 0.5) * L, oy = (r() - 0.5) * L;
  const spot = small ? null : { u: Math.round((r() - 0.5) * 3), v: Math.round((r() - 0.5) * 3) };
  let pitch = null;
  for (let u = -n; u <= n; u++) {
    for (let w = -n; w <= n; w++) {
      const [x, y] = iso(u * L + ox, w * L + oy), rho = hexRho(x, y, 1);
      if (rho > lim - 0.06) continue;
      const edge = Math.max(0, (rho - lim * 0.55) / (lim * 0.45));
      blocks.push([x, y]);
      if (spot && spot.u === u && spot.v === w) { pitch = [x, y]; continue; }
      if (r() < 0.06 + edge * 0.3) {
        for (let k = 0; k < 3; k++) trees.push({ x: x + (r() - 0.5) * 0.18, y: y + (r() - 0.5) * 0.1, r: 0.03 + r() * 0.012, palm: r() < 0.3 });
        continue;
      }
      if (r() < 0.05) { flats.push({ x, y, h: 0.09 + r() * 0.07, wall: pick(P.stone, r()) }); continue; }
      const cols = 2, rowsN = 3, a = half / cols, b = half / rowsN;
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rowsN; j++) {
          if (r() < 0.1 + edge * 0.18) {
            if (r() < 0.6) {
              const [tx, ty] = iso((2 * i + 1) * a - half, (2 * j + 1) * b - half);
              trees.push({ x: x + tx, y: y + ty, r: 0.024 + r() * 0.01, palm: r() < 0.25 });
            }
            continue;
          }
          const [hx, hy] = iso((2 * i + 1) * a - half, (2 * j + 1) * b - half);
          houses.push({ x: x + hx, y: y + hy, a: a * (0.8 + r() * 0.14), b: b * (0.82 + r() * 0.12), wall: pick(P.walls, r()), roof: shade(pick(P.roofs, r()), (r() - 0.5) * 0.14), ridge: r() < 0.7 ? 0 : 1 });
        }
      }
    }
  }
  plan = { lim, L, half, blocks, houses, trees, flats, pitch, earth: mix([164, 156, 104], [182, 156, 118], r()) };
  suburbPlans.set(key, plan);
  return plan;
}

function suburbStreets(g, plan, px) {
  const H = plan.L / 2 + 0.008, street = new Path2D(), yard = new Path2D();
  for (const [x, y] of plan.blocks) {
    poly(street, foot(x, y, H, H));
    poly(yard, foot(x, y, plan.half + 0.004, plan.half + 0.004));
  }
  g.fillStyle = "#b3a893";
  g.fill(street);
  g.strokeStyle = "rgba(90,80,62,.3)";
  g.lineWidth = px;
  g.fillStyle = css(shade(plan.earth, -0.06));
  g.fill(yard);
  g.stroke(yard);
}

function paintSuburbGround(g, upx, v, kind) {
  const plan = suburbPlan(v, kind === "small"), small = kind === "small", px = 1 / upx;
  g.save();
  hexPath(g, 0, 0, 1, small ? 0.92 : 1.01);
  g.clip();
  g.save();
  g.shadowColor = css(plan.earth, 0.85);
  g.shadowBlur = Math.max(1, 0.07 * upx);
  hexPath(g, 0, 0, 1, small ? plan.lim + 0.05 : 0.97);
  g.fillStyle = css(plan.earth, 0.9);
  g.fill();
  g.restore();
  const rr = rng(v * 131 + 7);
  for (let k = 0; k < 7; k++) {
    const mx = (rr() - 0.5) * 1.7 * plan.lim, my = (rr() - 0.5) * 1.7 * plan.lim, mr = 0.18 + rr() * 0.2;
    const mg = g.createRadialGradient(mx, my, 0, mx, my, mr), c = k % 3 ? "96,136,60" : "196,120,76";
    mg.addColorStop(0, `rgba(${c},.34)`);
    mg.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = mg;
    g.fillRect(mx - mr, my - mr, 2 * mr, 2 * mr);
  }
  suburbStreets(g, plan, px);
  if (plan.pitch) {
    const [x, y] = plan.pitch, a = plan.half * 0.94, b = plan.half * 0.62;
    fillPoly(g, foot(x, y, a, b), "#79ac4c");
    g.strokeStyle = "rgba(255,255,248,.85)";
    g.lineWidth = Math.max(px * 0.9, 0.005);
    g.beginPath();
    poly(g, foot(x, y, a * 0.9, b * 0.86));
    g.moveTo(...[x + iso(0, -b * 0.86)[0], y + iso(0, -b * 0.86)[1]]);
    g.lineTo(...[x + iso(0, b * 0.86)[0], y + iso(0, b * 0.86)[1]]);
    g.moveTo(x + 0.024, y);
    g.ellipse(x, y, 0.024, 0.014, 0, 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();
}

function paintSuburbBuild(g, upx, v, kind) {
  const plan = suburbPlan(v, kind === "small"), px = 1 / upx;
  if (kind === "small") suburbStreets(g, plan, px); // the hill version has no ground sprite under it
  const items = [], shadows = new Path2D();
  for (const h of plan.houses) {
    const F = foot(h.x, h.y, h.a, h.b), hw = Math.max(0.024, px * 1.2), hr = Math.max(0.017, px * 0.9);
    poly(shadows, shadowOf(F, hw + hr * 0.5));
    items.push({ y: h.y, draw: () => gable(g, F, hw, hr, h.wall, h.roof, h.ridge, upx > 70 ? px * 0.7 : 0) });
  }
  for (const f of plan.flats) {
    const F = foot(f.x, f.y, plan.half * 0.62, plan.half * 0.5);
    poly(shadows, shadowOf(F, f.h));
    items.push({
      y: f.y,
      draw: () => {
        const [N, E, S, W] = F, [Nt, Et, St, Wt] = F.map((q) => up(q, f.h));
        fillPoly(g, [W, S, St, Wt], css(f.wall));
        fillPoly(g, [S, E, Et, St], css(shade(f.wall, -0.32)));
        fillPoly(g, [Nt, Et, St, Wt], css(shade(f.wall, 0.25)));
        for (let z = 0.028; z < f.h - 0.01; z += 0.034) {
          fillPoly(g, [up(W, z), up(S, z), up(S, z + 0.014), up(W, z + 0.014)], "rgba(70,84,100,.5)");
          fillPoly(g, [up(S, z), up(E, z), up(E, z + 0.014), up(S, z + 0.014)], "rgba(30,38,50,.45)");
        }
      },
    });
  }
  for (const t of plan.trees) items.push({ y: t.y, draw: () => treeShape(g, t.x, t.y, Math.max(t.r, px * 1.4), t.palm, true) });
  g.fillStyle = "rgba(32,24,12,.26)";
  g.fill(shadows);
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();
}

/** Outskirts sprites for terrain.js (same shape as its SPRITES entries; boxes in R units). */
export const SUBURB_ART = Object.freeze({
  ground: { box: { x0: -0.92, y0: -1.02, x1: 0.92, y1: 1.02 }, paint: paintSuburbGround },
  build: { box: { x0: -0.92, y0: -1.1, x1: 0.92, y1: 1.0 }, paint: paintSuburbBuild },
});

// --- sprite cache --------------------------------------------------------------------------------------------------
// Sprites cover x ∈ [-SX·R, SX·R] and y ∈ [-SY0·R, SY1·R] around the hex centre (towers rise above the hex).
const SX = 1.0, SY0 = 1.55, SY1 = 1.0;
const MAX_SPRITE_RPX = 220; // device px; tiles up to this size share the main sprite cache
// Bigger tiles (close zoom on a dpr-2/3 screen) get their own small cache, so panning there blits instead of
// repainting every building, without pushing the zoomed-out sprites out. Past MAX_BIG_RPX, or when the big cache
// is full of sprites used in the last BIG_KEEP_MS (a huge window), the tile is painted directly as before.
const MAX_BIG_RPX = 480;
const BUDGET_PX = 14e6; // total sprite pixels kept (~56 MB)
const BIG_BUDGET_PX = 12e6; // ~48 MB, 10-25 close-zoom tiles
const BIG_KEEP_MS = 500;
const makeCache = (budget) => ({ map: new Map(), px: 0, budget }); // map: key -> {cv, k, t}; insertion order = LRU
const spriteCache = makeCache(BUDGET_PX), bigSpriteCache = makeCache(BIG_BUDGET_PX);

const newCanvas = (wd, ht) => {
  if (typeof document !== "undefined") {
    const cv = document.createElement("canvas");
    cv.width = wd;
    cv.height = ht;
    return cv;
  }
  return new OffscreenCanvas(wd, ht);
};

/** Drop every cached city sprite (e.g. after changing the art at runtime). */
export function clearCitySprites() {
  for (const c of [spriteCache, bigSpriteCache]) {
    c.map.clear();
    c.px = 0;
  }
  suburbPlans.clear();
}

const spriteSize = (k, R) => [Math.ceil(2 * SX * R * k), Math.ceil((SY0 + SY1) * R * k)];

/** The cached sprite for key, or a newly painted one; null when the cache is too full of fresh sprites (only for a
 *  cache with keepMs: then nothing used in the last keepMs is evicted and the caller paints directly). */
function getSprite(cache, key, k, R, paint, keepMs = 0) {
  const now = keepMs ? performance.now() : 0;
  let sp = cache.map.get(key);
  if (sp) {
    cache.map.delete(key);
    cache.map.set(key, sp);
    sp.t = now;
    return sp;
  }
  const [wd, ht] = spriteSize(k, R);
  for (const [kk, old] of cache.map) {
    if (cache.px + wd * ht <= cache.budget) break;
    if (keepMs && old.t > now - keepMs) return null;
    cache.map.delete(kk);
    cache.px -= old.cv.width * old.cv.height;
  }
  if (keepMs && cache.px + wd * ht > cache.budget) return null;
  const cv = newCanvas(wd, ht);
  const g = cv.getContext("2d");
  g.setTransform(k, 0, 0, k, SX * R * k, SY0 * R * k);
  paint(g, k);
  sp = { cv, k, t: now };
  cache.map.set(key, sp);
  cache.px += wd * ht;
  return sp;
}

const bucket = (v, steps) => 2 ** (Math.ceil(Math.log2(v) * steps - 1e-9) / steps);

// --- public drawing --------------------------------------------------------------------------------------------------

export function drawCityTile(ctx, city, x, y, R, opts = {}) {
  const { Rpx = R, s = 1, stateColor = [200, 200, 200] } = opts;
  const seed = opts.seed ?? city.cell ?? 0;
  const col = stateColor;
  if (cityIsDot(city, Rpx)) {
    drawCityDot(ctx, x, y, R, { Rpx, s, stateColor: col, capital: isCapital(city), population: city.population });
    return;
  }
  const lod = opts.lod ?? lodFor(Rpx);
  const detail = lod === "close" ? 2 : lod === "near" ? 1 : 0;
  const capital = isCapital(city);
  const RpxB = bucket(Rpx, 4); // layout zoom bucket (css px)
  const m = ctx.getTransform ? ctx.getTransform() : null;
  const kDev = m && m.a > 0 ? m.a : s; // device px per km
  const kB = bucket(kDev, 6); // ≤ 12% downscale when blitted
  const flat = m && !m.b && !m.c;
  const isBig = !flat || R * kB > MAX_SPRITE_RPX;
  if (isBig && ctx.canvas && flat) {
    // Big tiles are painted directly or into the small big-sprite cache: skip one that lands wholly off the canvas
    // (the caller's margin around the viewport, and warmSprites' tiny scratch canvas, where every stamp is
    // off-canvas), so it neither costs a paint nor pushes the visible tiles out of the cache.
    const cvs = ctx.canvas;
    const ax = m.a * (x - SX * R) + m.e, bx = m.a * (x + SX * R) + m.e;
    const ay = m.d * (y - SY0 * R) + m.f, by = m.d * (y + SY1 * R) + m.f;
    if (Math.max(ax, bx) < 0 || Math.min(ax, bx) > cvs.width || Math.max(ay, by) < 0 || Math.min(ay, by) > cvs.height) return;
  }
  // Big sprites are painted at the exact device scale (no bucket, so they match a direct paint); they are only
  // reused while panning at one zoom, which is when the static layer re-renders the most.
  const kS = isBig ? kDev : kB;
  let sp = null;
  if (flat && R * kS <= MAX_BIG_RPX) {
    const key = `${seed}|${cityClass(city.population).id}|${col.join(",")}|${capital ? 1 : 0}|${RpxB.toFixed(3)}|${detail}|${kS.toFixed(4)}|${R}`;
    const paint = (g, k) => paintTile(g, city, R, RpxB, k, detail, col, seed, capital);
    sp = isBig ? getSprite(bigSpriteCache, key, kS, R, paint, BIG_KEEP_MS) : getSprite(spriteCache, key, kS, R, paint);
  }
  if (!sp) {
    ctx.save();
    ctx.translate(x, y);
    paintTile(ctx, city, R, RpxB, kDev, detail, col, seed, capital);
    ctx.restore();
    return;
  }
  // Snap the sprite's corner to a device pixel; it is drawn at its own resolution or a hair smaller.
  const x0 = x - SX * R, y0 = y - SY0 * R;
  const dx = (Math.round(m.a * x0 + m.e) - m.e) / m.a, dy = (Math.round(m.d * y0 + m.f) - m.f) / m.d;
  ctx.drawImage(sp.cv, dx, dy, sp.cv.width / sp.k, sp.cv.height / sp.k);
}

/** The marker used for a city at small zoom: a neutral cream-and-bronze disc on a dark rim (so dots never read as
 *  state-coloured confetti or as resources), ringed for big cities; a gold star for the capital. */
export function drawCityDot(ctx, x, y, R, { Rpx, s, capital = false, population = 0 }) {
  const big = population >= 1.5e6;
  const r = Math.max((big ? 2.8 : 2.1) / s, R * (Rpx < 9 ? (big ? 0.34 : 0.27) : 0.19));
  ctx.beginPath();
  ctx.arc(x + 0.6 / s, y + 0.9 / s, r * 1.1, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,.38)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  const gr = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  gr.addColorStop(0, "#fff6dc");
  gr.addColorStop(0.6, "#e6d2a2");
  gr.addColorStop(1, "#a9844a");
  ctx.fillStyle = gr;
  ctx.fill();
  ctx.strokeStyle = "rgba(28,20,10,.9)";
  ctx.lineWidth = 1 / s;
  ctx.stroke();
  if (big) {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(70,50,22,.75)";
    ctx.fill();
  }
  if (capital) drawCapitalLandmark(ctx, x, y - r * 0.05, r * 4.2, { s });
}

/** The capital marker used with dots: a small gold star (the full tile has the palace and esplanade instead). */
export function drawCapitalLandmark(ctx, x, y, R, { s = 1 } = {}) {
  ctx.beginPath();
  star(ctx, x, y, Math.max(R * 0.2, 3.2 / s));
  ctx.fillStyle = "#ffe08a";
  ctx.fill();
  ctx.strokeStyle = "rgba(60,40,0,.85)";
  ctx.lineWidth = 1 / s;
  ctx.stroke();
}

function star(ctx, x, y, r) {
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const rr = k % 2 ? r * 0.45 : r;
    k ? ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}
