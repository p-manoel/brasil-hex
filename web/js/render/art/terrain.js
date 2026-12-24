// Land-tile art of Brazil: a painterly layer over the flat tile colours, then per-cell "stamps" for vegetation, farms
// and relief, combined by biome.
//
// Interface (used by render/map.js and web/dev/gallery.js):
//
//   drawTerrainGlyphs(ctx, cells, w, {Rpx, s, lod, bridges})
//     ctx    2D context in WORLD transform (1 unit = 1 km; s css px per km already applied, dpr included)
//     cells  iterable of cell indices to decorate (water cells are skipped; pass every visible cell)
//     w      prepared world (world.js prepareWorld) or anything with the same fields:
//              grid, cover[], relief[], water[], biome[], features[], pct? {forest[], ...}, raw.elev[], raw.owner[],
//              raw.states[] {abbr, region}, cityByCell: Map<cell, city>
//     Rpx    hex radius in css px (grid.R * s)
//     s      css px per km
//     lod    "far" | "mid" | "near" | "close" (render/art/lod.js lodFor(Rpx)); optional
//     bridges  join relief across neighbouring hexes (default: on, except when `cells` is a single cell)
//
//   Cells under a full city tile are skipped (render/art/city.js draws them); a city drawn as a dot keeps its
//   relief. Foreign land (owner -2) is painted at 40% opacity ("fog of war").
//
// How it is drawn (fast enough to re-render the static layer on every zoom settle):
//   1. Texture: one repeating pattern of brush strokes per family (terrain/patterns.js TEXTURES).
//   2. World-anchored patterns (PATTERNS): the rainforest canopy, crop patchworks, coffee, small farms and tree
//      plantations run on across neighbouring hexes. Farm patterns get their own direction in every ~170 km region.
//   3. Stamps: every piece of art is a sprite (render/art/sprites.js) painted once per (kind, variant, zoom bucket) in
//      "R units" (1 unit = the hex radius) and blitted with drawImage. Ground stamps (terrain/ground.js) go first;
//      upright stamps (terrain/flora.js, terrain/relief.js) are then sorted by their base line, so nearer things
//      overlap farther ones, also across cells.
//   Sprites are never mirrored: the light always comes from the upper left, so variety comes from variants, jitter,
//   scale and composition. Everything is deterministic per cell (hash01(cell, salt)), so tiles never shimmer.
//   LOD: far = textures, patterns and relief; mid = + one or two stamps per cell; near = full composition; close =
//   denser vegetation, cattle, flowers.
//
// What grows where is decided from the cell's biome, cover, relief, elevation, features and state (see "regional
// rules"). Those rules pick the look of a cell only: which crop is painted is decoration, not data.
import { hash01 } from "../../hex.js";
import { BIOME, COVER, FEATURE, coverColor } from "../../terrain.js";
import { FOREIGN } from "../../world.js";
import { cityIsDot, metroSpill, SUBURB_ART } from "./city.js";
import { lodFor, atLeast } from "./lod.js";
import { bucketPx, deviceScale, getSprite, drawSprite, makePattern, spriteStats } from "./sprites.js";
import { TEXTURES, PATTERNS } from "./terrain/patterns.js";
import { paintTree, paintStand, paintBush, paintTuft, paintJabiru } from "./terrain/flora.js";
import { paintHill, paintForestHill, paintSugarloaf, paintSerra, paintRocky, paintTableland, paintBoulders } from "./terrain/relief.js";
import {
  paintPasture, paintCerrado, paintVereda, paintSertao, paintCampo, paintPantanal, paintMarsh, paintVarzea, paintDunes,
  paintDune, paintTermite, paintPivot, paintFarm,
} from "./terrain/ground.js";

/** Below this hex radius (css px) no terrain art is drawn at all (map.js checks it too). */
export const GLYPHS_MIN_RPX = 7;

/** Sprite cache counters, for profiling ({count, pixels, hits, misses, painted ms}). */
export const terrainArtStats = spriteStats;

const FOREIGN_ALPHA = 0.4;

// --- entry point -------------------------------------------------------------------------------------------------

export function drawTerrainGlyphs(ctx, cells, w, { Rpx, s, lod, bridges } = {}) {
  const R = w.grid.R;
  s = s ?? Rpx / R;
  Rpx = Rpx ?? R * s;
  lod = lod ?? lodFor(Rpx);
  const dev = deviceScale(ctx); // device px per km
  const dpr = dev / s || 1;
  const upx = bucketPx(R * dev, { min: 6, max: 256 });
  ctx.save();
  drawTextures(ctx, cells, w, s, dpr, lod, Rpx);
  drawPatterns(ctx, cells, w, s, dpr, lod, Rpx);
  const ground = [], upright = [];
  // Bridges join relief across neighbouring hexes; a lone specimen hex (the dev gallery) is drawn without them.
  bridges = bridges ?? !(Array.isArray(cells) && cells.length === 1);
  const env = { w, R, Rpx, lod, upx, bridges, ground: null, upright: null, memo: new Map() };
  const plans = planCache(w, `${lod}|${upx}|${Rpx}|${bridges}`);
  for (const i of cells) {
    let pl = plans.get(i);
    if (!pl) {
      env.ground = [];
      env.upright = [];
      planCell(env, i);
      pl = { g: env.ground.length ? env.ground : NONE, u: env.upright.length ? env.upright : NONE };
      plans.set(i, pl);
    }
    for (const st of pl.g) ground.push(st);
    for (const st of pl.u) upright.push(st);
  }
  upright.sort((a, b) => a.z - b.z);
  // Stamps wholly outside the canvas are skipped (the visible range includes a margin of cells).
  const vis = visibleBounds(ctx);
  let alpha = -1;
  for (const list of [ground, upright]) {
    for (const st of list) {
      const spr = st.spr, x0 = st.x + spr.x0 * st.k, y0 = st.y + spr.y0 * st.k;
      if (vis && (x0 > vis.x1 || y0 > vis.y1 || x0 + spr.w * st.k < vis.x0 || y0 + spr.h * st.k < vis.y0)) continue;
      if (st.a !== alpha) ctx.globalAlpha = alpha = st.a;
      drawSprite(ctx, spr, st.x, st.y, st.k);
    }
  }
  ctx.restore();
}

// Per-cell stamp plans depend only on the world, the cell and the zoom (lod, sprite bucket, Rpx for city tiles),
// so while the map pans at one zoom the static layer re-renders without re-planning the cells it has seen. A few
// zooms are kept (main.js warms sprites for the next zoom steps in idle time, which plans those too), least
// recently used first out, each capped at PLAN_CACHE_CELLS cells. Plans hold their sprites, so a palette change
// that clears the sprite cache (sprites.js clearSprites, unused today) would also need to clear this one.
const NONE = [];
const PLAN_CACHE_ZOOMS = 3, PLAN_CACHE_CELLS = 40000;
const planCaches = new WeakMap(); // world → Map<zoom key, Map<cell, {g, u}>> (Map order = recency)
function planCache(w, key) {
  let byKey = planCaches.get(w);
  if (!byKey) planCaches.set(w, (byKey = new Map()));
  let map = byKey.get(key);
  if (map) byKey.delete(key);
  if (!map || map.size > PLAN_CACHE_CELLS) map = new Map();
  byKey.set(key, map);
  while (byKey.size > PLAN_CACHE_ZOOMS) byKey.delete(byKey.keys().next().value);
  return map;
}

/** The canvas rectangle in ctx user units ({x0, y0, x1, y1}), or null when it cannot be worked out. */
function visibleBounds(ctx) {
  const cv = ctx.canvas;
  if (!cv || !(cv.width > 0) || !(cv.height > 0)) return null;
  const m = ctx.getTransform();
  if (!m.is2D || m.b || m.c) return null; // only plain scale + translate (the world transform)
  const inv = m.inverse();
  if (!Number.isFinite(inv.a) || !Number.isFinite(inv.d)) return null;
  const p = inv.transformPoint({ x: 0, y: 0 }), q = inv.transformPoint({ x: cv.width, y: cv.height });
  return { x0: Math.min(p.x, q.x), y0: Math.min(p.y, q.y), x1: Math.max(p.x, q.x), y1: Math.max(p.y, q.y) };
}

// --- regional rules ----------------------------------------------------------------------------------------------

const stateOf = (w, i) => w.raw.states?.[w.raw.owner[i]];
const biomeOf = (w, i) => w.biome?.[i] || 0;
const hasFeature = (w, i, bit) => ((w.features?.[i] || 0) & bit) !== 0;
const forestPctOf = (w, i) => w.pct?.forest?.[i] || 0;

/** Araucaria country: the cool highlands of the southern Mata Atlântica. */
function araucariaLand(w, i) {
  if (biomeOf(w, i) !== BIOME.MATA_ATLANTICA) return false;
  return w.raw.elev[i] >= (stateOf(w, i)?.region === "Sul" ? 600 : 1300);
}

/** The farm pattern of a cell: what the fields look like in its part of the country. */
function farmFamily(w, i) {
  const b = biomeOf(w, i), region = stateOf(w, i)?.region, elev = w.raw.elev[i];
  switch (w.cover[i]) {
    case COVER.PLANTATION: return "euca";
    case COVER.MOSAIC: return b === BIOME.CAATINGA || (b === BIOME.CERRADO && region === "Nordeste") ? "mosaicdry" : "mosaic";
    default:
  }
  if (b === BIOME.CAATINGA) return "sertao";
  if (b === BIOME.PAMPA) return elev < 110 ? "rice" : "sul";
  if (region === "Sul") return "sul";
  if (region === "Sudeste") return w.relief[i] === 1 && elev >= 600 ? "coffee" : "cane";
  if (region === "Nordeste" && b === BIOME.MATA_ATLANTICA) return "cane";
  return "soy";
}

/** Tree kinds scattered over open land: [single tree, stand of trees]. */
function scatterOf(w, i) {
  const st = stateOf(w, i);
  switch (biomeOf(w, i)) {
    case BIOME.AMAZONIA: return st?.abbr === "MA" ? ["palm", "amz"] : hash01(i, 401) < 0.4 ? ["castanha", "amz"] : ["amz", "amz"];
    case BIOME.CERRADO: return st?.abbr === "MA" || st?.abbr === "PI" ? ["palm", "wood"] : hash01(i, 401) < 0.25 ? ["ipe", "wood"] : ["cerr", "wood"];
    case BIOME.CAATINGA: return ["seca", "seca"];
    case BIOME.PAMPA: return ["field", "mata"];
    case BIOME.PANTANAL: return ["carnauba", "capao"];
    default: return araucariaLand(w, i) ? ["arauc", "arauc"] : hash01(i, 401) < 0.2 ? ["palm", "atl"] : ["field", "atl"];
  }
}

/** Centre pivots: irrigated grain on the high cerrado. */
const pivotLand = (w, i) => biomeOf(w, i) === BIOME.CERRADO && w.raw.elev[i] >= 650 && farmFamily(w, i) === "soy";

/** What stands on a mountain cell: [sprite, arg]. t = the cell's random number, so a range mixes its forms. */
function mountainStyle(w, i, t) {
  const st = stateOf(w, i), elev = w.raw.elev[i];
  if (!st) return ["rocky", "andes"];
  const alto = w.relief[i] === 3;
  switch (biomeOf(w, i)) {
    case BIOME.AMAZONIA: return (elev >= 600 || alto) && t < 0.62 ? ["table", "tepui"] : ["serra", "amz"];
    case BIOME.CERRADO: return t < 0.5 ? ["table", "chapada"] : ["rocky", "seca"];
    case BIOME.CAATINGA: return t < 0.6 ? ["table", "chapada"] : ["rocky", "seca"];
    default:
      if (alto) return ["serra", "alto"];
      if (st.region === "Sul") return ["serra", elev >= 600 ? "sul" : "atl"];
      if (st.region === "Sudeste" && t < (st.abbr === "RJ" || st.abbr === "ES" ? 0.6 : 0.2)) return ["loaf", t < 0.3 ? "a" : "b"];
      return ["serra", "atl"];
  }
}

// --- 1. textures ---------------------------------------------------------------------------------------------------

const TEX_SIZE = 200; // css px per pattern tile
const TEX_ALPHA = { far: 0.6, mid: 0.85, near: 1, close: 1 };

function texFamily(w, i) {
  const b = biomeOf(w, i);
  switch (w.cover[i]) {
    case COVER.RAINFOREST: case COVER.WOODLAND: return "woods";
    case COVER.SCRUB: return "sertao";
    case COVER.SAVANNA: return "drygrass";
    case COVER.WETLAND: return "marsh";
    case COVER.BARE: return "sand";
    case COVER.NONE: return w.raw.elev[i] > 1500 ? "rock" : "grass";
    default:
      if (b === BIOME.PANTANAL) return "marsh";
      return b === BIOME.CAATINGA ? "sertao" : b === BIOME.CERRADO ? "drygrass" : "grass";
  }
}

function drawTextures(ctx, cells, w, s, dpr, lod, Rpx) {
  const owner = w.raw.owner;
  const groups = new Map(); // family key → cells
  for (const i of cells) {
    if (w.water[i] || patternOf(w, i, Rpx)) continue; // the world patterns are opaque: no texture under them
    const key = texFamily(w, i) + (owner[i] === FOREIGN ? "|f" : "");
    let list = groups.get(key);
    if (!list) groups.set(key, (list = []));
    list.push(i);
  }
  // Pattern pixels are device pixels at the nearest power-of-two zoom, so brush strokes keep roughly the same
  // screen size at every zoom while staying anchored to the ground.
  const sb = 2 ** Math.round(Math.log2(s));
  const m = new DOMMatrix([1 / (sb * dpr), 0, 0, 1 / (sb * dpr), 0, 0]);
  const base = TEX_ALPHA[lod] ?? 1;
  for (const [key, list] of groups) {
    const [fam, f] = key.split("|");
    // The LOD opacity is baked into the tile (see bakedAlpha), so the common case fills at globalAlpha 1.
    const pat = makePattern(ctx, `terrain-tex:${fam}@${base}`, TEX_SIZE, dpr, bakedAlpha(base, (g, size) => TEXTURES[fam](g, size)));
    pat.setTransform(m);
    ctx.globalAlpha = f ? FOREIGN_ALPHA : 1;
    ctx.fillStyle = pat;
    ctx.fill(hexRunsPath(w.grid, list));
  }
  ctx.globalAlpha = 1;
}

// Perf helpers for the big pattern fills (textures and world patterns), which dominate the static-layer cost at mid zoom.
// Both keep the output the same (within ±2 levels of 8-bit rounding):
//  - hexRunsPath outlines each horizontal run of neighbouring cells as one polygon instead of one hexagon per cell
//    (same union, a third fewer edges and far fewer contours for the rasterizer);
//  - bakedAlpha multiplies the tile's alpha by the LOD opacity once, since filling a complex path with a pattern at
//    globalAlpha < 1 is markedly slower in Chrome than at 1.

/** Path2D covering the hexes of `list`; consecutive same-row neighbours (i, i + 1, ...) become one polygon. */
function hexRunsPath(grid, list) {
  const K = grid.corners, cols = grid.cols, p = new Path2D();
  // Corners (pointy-top, y down): 0 upper right, 1 lower right, 2 bottom, 3 lower left, 4 upper left, 5 top.
  for (let a = 0; a < list.length; ) {
    let b = a;
    while (b + 1 < list.length && list[b + 1] === list[b] + 1 && list[b] % cols !== cols - 1) b++;
    let i = list[a];
    p.moveTo(grid.cx(i) + K[4][0], grid.cy(i) + K[4][1]);
    for (let k = a; k <= b; k++) {
      i = list[k];
      const x = grid.cx(i), y = grid.cy(i);
      p.lineTo(x + K[5][0], y + K[5][1]);
      p.lineTo(x + K[0][0], y + K[0][1]);
    }
    p.lineTo(grid.cx(i) + K[1][0], grid.cy(i) + K[1][1]);
    for (let k = b; k >= a; k--) {
      i = list[k];
      const x = grid.cx(i), y = grid.cy(i);
      p.lineTo(x + K[2][0], y + K[2][1]);
      p.lineTo(x + K[3][0], y + K[3][1]);
    }
    p.closePath();
    a = b + 1;
  }
  return p;
}

/** Wrap a pattern painter so the finished tile's alpha is multiplied by `a` (no-op for a = 1). */
function bakedAlpha(a, paint) {
  if (a >= 1) return paint;
  return (g, size) => {
    g.save();
    paint(g, size);
    g.restore();
    g.save();
    g.globalCompositeOperation = "destination-in";
    g.globalAlpha = 1;
    g.fillStyle = `rgba(0,0,0,${a})`;
    g.fillRect(-1, -1, size + 2, size + 2);
    g.restore();
  };
}

// --- 2. world-anchored patterns ----------------------------------------------------------------------------------------

const PATTERN_UNIT = 1 / 25; // hex radii per pattern unit
const PATTERN_MAX_PX = 1536;
const PATTERN_ALPHA = { far: 0.62, mid: 0.88, near: 0.94, close: 0.94 };
const REGION_R = 11.5; // hex radii: size of the regions that share a field direction

/** The world pattern under a cell (key of PATTERNS), or null. No fields under mountains, nothing under a city tile. */
function patternOf(w, i, Rpx) {
  const cv = w.cover[i];
  if (w.water[i] || (w.relief[i] > 1 && cv !== COVER.RAINFOREST)) return null;
  if (cv !== COVER.RAINFOREST && cv !== COVER.CROP && cv !== COVER.MOSAIC && cv !== COVER.PLANTATION) return null;
  const city = w.cityByCell.get(i);
  if (city && !cityIsDot(city, Rpx)) return null;
  if (cv === COVER.RAINFOREST) return biomeOf(w, i) === BIOME.AMAZONIA ? "amz" : "atl";
  return farmFamily(w, i);
}

/** Direction and offset of the farm patterns around a cell: {key, ang (deg), ox, oy (hex radii)}. */
function fieldRegion(w, i) {
  const { grid } = w, size = REGION_R * grid.R;
  const bx = Math.floor(grid.cx(i) / size), by = Math.floor(grid.cy(i) / size), id = bx * 7919 + by * 104729;
  const ang = [-24, -11, 7, 17, 30, -5][Math.floor(hash01(id, 5) * 6)];
  return { key: `${bx},${by}`, ang, ox: hash01(id, 6) * 10, oy: hash01(id, 7) * 10 };
}

function drawPatterns(ctx, cells, w, s, dpr, lod, Rpx) {
  const groups = new Map();
  for (const i of cells) {
    const fam = patternOf(w, i, Rpx);
    if (!fam) continue;
    const reg = PATTERNS[fam].turn ? fieldRegion(w, i) : null, foreign = w.raw.owner[i] === FOREIGN;
    const key = `${fam}|${reg ? reg.key : ""}|${foreign}`;
    let gr = groups.get(key);
    if (!gr) groups.set(key, (gr = { fam, reg, foreign, cells: [] }));
    gr.cells.push(i);
  }
  // Pattern pixels per unit: the power-of-two bucket of the zoom, capped so the tile canvas stays small.
  const unit = w.grid.R * PATTERN_UNIT, base = PATTERN_ALPHA[lod] ?? 1;
  for (const { fam, reg, foreign, cells: list } of groups.values()) {
    const { T, paint } = PATTERNS[fam];
    let ub = 2 ** Math.round(Math.log2(s * unit)); // css px per unit
    while (T * ub * dpr > PATTERN_MAX_PX) ub /= 2;
    const n = Math.max(1, Math.round(T * ub * dpr)), dpu = n / T; // whole px, so the repeats stay seamless
    const pat = makePattern(ctx, `terrain-world:${fam}@${base}`, n / dpr, dpr, bakedAlpha(base, (g, size) => {
      g.scale(size / T, size / T);
      paint(g, dpu, T);
    }));
    const m = new DOMMatrix();
    if (reg) m.translateSelf(reg.ox * w.grid.R, reg.oy * w.grid.R).rotateSelf(reg.ang);
    pat.setTransform(m.scaleSelf(unit / dpu));
    ctx.globalAlpha = foreign ? FOREIGN_ALPHA : 1;
    ctx.fillStyle = pat;
    ctx.fill(hexRunsPath(w.grid, list));
  }
  ctx.globalAlpha = 1;
}

// --- 3. stamp planning ---------------------------------------------------------------------------------------------

// Candidate spots for small stamps (R units): centre, an inner ring and an outer ring.
const ring = (n, a0, rx, ry, dy) => Array.from({ length: n }, (_, k) => [Math.cos((k * 2 * Math.PI) / n + a0) * rx, Math.sin((k * 2 * Math.PI) / n + a0) * ry + dy]);
const SPOTS = [[0, 0.05], ...ring(6, Math.PI / 6, 0.38, 0.34, 0.08), ...ring(6, 0, 0.62, 0.5, 0.1)];

// Midpoints of the edges shared with the E, SE and SW neighbours (R units): where "bridge" stamps go, so a range
// runs on across hexes. Each pair of cells is bridged once (by the cell to the west / north).
const BRIDGE = [[Math.sqrt(3) / 2, 0], [Math.sqrt(3) / 4, 0.75], [-Math.sqrt(3) / 4, 0.75]];
const NV_MTN = 8, NV_HILL = 10, NV_GROUND = 8;

function planCell(env, i) {
  const { w, R, lod } = env;
  if (w.water[i]) return;
  const city = w.cityByCell.get(i);
  const spill = metroSpill(w).get(i);
  const tiled = (city && !cityIsDot(city, env.Rpx)) || (spill && !cityIsDot(spill, env.Rpx) && !cityIsDot(spill.of, env.Rpx));
  const x = w.grid.cx(i), y = w.grid.cy(i);
  const a = w.raw.owner[i] === FOREIGN ? FOREIGN_ALPHA : 1;
  const rel = w.relief[i], cv = w.cover[i], biome = biomeOf(w, i);
  const h = (salt) => hash01(i, salt);
  const vary = (salt, n) => Math.floor(h(salt) * n) % n;
  const put = (list, name, arg, v, px, py, f = 1, z = py) =>
    list.push({ spr: sprite(env, name, arg, v), x: x + px * R, y: y + py * R, k: R * f, a, z: y + z * R });
  const up = (name, arg, v, px, py, f, z) => put(env.upright, name, arg, v, px, py, f, z);
  const flat = (name, arg = "", px = 0, py = 0, f = 1) => put(env.ground, name, arg, vary(110, NV_GROUND), px, py, f);
  const mid = atLeast(lod, "mid"), near = atLeast(lod, "near"), close = lod === "close";
  if (tiled) {
    // A full city tile covers the middle of the cell; its feathered edge fades into the outskirts.
    if (cv === COVER.URBAN && mid) flat("suburbGround");
    return;
  }
  const c = { w, i, h, vary, up, rel, cv, biome, near, lod, city, bridges: env.bridges };
  if (rel >= 2) return planMountains(c);
  const forest = cv === COVER.RAINFOREST ? Math.max(50, forestPctOf(w, i)) : forestPctOf(w, i);
  // tops: spots on the hills where small stamps can sit ([x, y, z, spread]); null on flat ground.
  const tops = rel === 1 ? planHills(c) : null;
  if (city || !mid) return; // a city dot keeps only its relief; far zoom: textures, patterns and relief

  const pick = (lo, md, hi) => (close ? hi : near ? md : lo); // by zoom tier: mid, near, close
  /** n stamps on random spots (from the hill tops when the cell is hilly). fn(x, y, z, k) */
  const strew = (n, salt, fn, start = 0) => {
    if (tops) {
      for (let k = 0; k < Math.min(n, tops.length * 3); k++) {
        const t = tops[k % tops.length];
        fn(t[0] + (h(salt + k) - 0.5) * t[3] * 1.6, t[1] + (h(salt + 20 + k) - 0.5) * 0.1 + (k >= tops.length ? 0.08 : 0), t[2] + 0.001 * (k + 1), k);
      }
      return;
    }
    const idx = SPOTS.map((_, k) => k).slice(start).sort((p, q) => h(salt + p) - h(salt + q));
    idx.slice(0, n).forEach((q, k) => {
      const py = SPOTS[q][1] + (h(salt + 60 + k) - 0.5) * 0.12;
      fn(SPOTS[q][0] + (h(salt + 40 + k) - 0.5) * 0.16, py, py, k);
    });
  };
  const stands = (kind, n, salt, f = 1) => strew(n, salt, (px, py, z, k) => up("stand", kind, vary(salt + 80 + k, 8), px, py, (f * (0.85 + h(salt + 90 + k) * 0.25)) * (tops ? 0.7 : 1), z));
  const trees = (kind, n, salt, f = 1, start = 0) => strew(n, salt, (px, py, z, k) => up("tree", kind, vary(salt + 80 + k, 6), px, py, (f * (0.82 + h(salt + 90 + k) * 0.3)) * (tops ? 0.8 : 1), z), start);

  switch (cv) {
    case COVER.RAINFOREST: {
      if (tops) break; // forest hills carry their own canopy
      const amz = biome === BIOME.AMAZONIA;
      if (amz && near && (hasFeature(w, i, FEATURE.FLOODPLAIN) || hasFeature(w, i, FEATURE.WETLAND))) flat("varzea");
      if (araucariaLand(w, i)) trees("arauc", pick(3, 6, 9), 300, 0.9);
      else if (amz) {
        // the canopy breaks up in rows of crowns; giants and palms rise above it
        trees("giant", pick(1, 2, 3), 300, 0.8);
        trees("palm", pick(h(302) < 0.25 ? 1 : 0, 1, 3), 340, 0.62, 1);
        if (near) trees("amz", pick(0, 1, 2), 380, 0.6); // the canopy pattern already draws the crowns
        if (h(303) < 0.12) trees("ipe", 1, 420, 0.7);
      } else {
        trees("palm", pick(1, 2, 3), 300, 0.62);
        trees("atl", pick(1, 3, 6), 340, 0.62, 1);
        if (h(303) < 0.3) trees("ipe", 1, 420, 0.66);
      }
      fringe(c, tops, amz ? "amz" : araucariaLand(w, i) ? "arauc" : "atl");
      return;
    }
    case COVER.WOODLAND: {
      const kind = biome === BIOME.CAATINGA ? "seca" : biome === BIOME.PANTANAL ? "capao" : biome === BIOME.PAMPA ? "mata" : "wood";
      if (biome === BIOME.PANTANAL && !tops) flat("pantanal");
      stands(kind, forest >= 60 ? pick(3, 6, 8) : pick(2, 4, 6), 300, 0.92);
      if (near && kind === "wood") trees("cerr", pick(0, 1, 3), 420, 0.9, 7);
      return;
    }
    case COVER.CROP: {
      const fam = farmFamily(w, i);
      if (!tops && pivotLand(w, i) && h(105) < 0.3) {
        const two = h(106) < 0.35;
        for (const [px, py] of two ? [[-0.3, -0.16], [0.3, 0.24]] : [[0, 0.04]]) flat("pivot", "", px + (h(109) - 0.5) * 0.3, py + (h(111) - 0.5) * 0.24, 0.85 + h(113) * 0.3);
      }
      if (near && h(101) < 0.3) strew(1, 115, (px, py, z) => up("farm", fam === "soy" || fam === "sul" ? "silo" : "fazenda", vary(102, 4), px, py, tops ? 0.75 : 0.95, z));
      break;
    }
    case COVER.MOSAIC:
      if (near) strew(pick(0, 1, 2), 115, (px, py, z, k) => up("farm", "sitio", vary(102 + k, 4), px, py, 0.72, z));
      break;
    case COVER.PLANTATION:
      stands("euca", pick(1, 2, 3), 300, 0.8);
      return;
    case COVER.PASTURE:
      if (!tops) flat("pasture", biome === BIOME.CERRADO || biome === BIOME.CAATINGA ? "d" : "g");
      if (near && h(111) < 0.2) strew(1, 115, (px, py, z) => up("farm", "fazenda", vary(112, 4), px, py, 0.8, z));
      if (near && biome === BIOME.CERRADO) strew(pick(0, 1, 3), 130, (px, py, z, k) => up("termite", "", vary(135 + k, 4), px, py, 1, z));
      if (forest < 20) trees(scatterOf(w, i)[0], pick(h(400) < 0.6 ? 1 : 0, 2, 3), 400, 0.8, 7);
      break;
    case COVER.SAVANNA: {
      if (!tops && h(190) < 0.24) {
        // vereda: buritis along a wet swale
        flat("vereda");
        strew(pick(2, 4, 6), 200, (px, py, z, k) => up("tree", "buriti", vary(210 + k, 6), px * 0.8, py * 0.5, 0.85 + h(220 + k) * 0.3, z * 0.5));
        trees("cerr", pick(0, 2, 3), 240, 0.9, 7);
        break;
      }
      if (near && !tops) flat("cerrado");
      if (!tops && h(191) < 0.02 && w.raw.elev[i] >= 400) up("table", "morro", vary(192, 6), (h(193) - 0.5) * 0.4, 0.25, 0.9);
      // Mostly groups of trees: one stamp each, so the savanna costs no more to draw than a forest.
      stands("cerr", tops ? 1 : pick(1, 2, 2), 230, pick(0.95, 0.85, 0.85));
      trees(h(194) < 0.1 ? "ipe" : "cerr", pick(1, 2, 3), 240, pick(1.05, 0.95, 0.95), 7);
      if (near) strew(pick(0, 2, 5), 260, (px, py, z, k) => up(k % 4 === 3 ? "termite" : "tuft", k % 4 === 3 ? "" : "dry", vary(270 + k, 6), px + 0.13, py + 0.09, 0.95, z + 0.09));
      break;
    }
    case COVER.SCRUB: {
      if (near && !tops) flat("sertao");
      stands("thorn", pick(2, 3, 5), 240, 1);
      trees("thorn", pick(1, 2, 3), 260, 0.95, 7);
      if (h(199) < 0.65) trees("cactus", pick(1, 1, 2), 280, 1, 1);
      if (near) {
        strew(pick(0, 2, 4), 320, (px, py, z, k) => up("bush", h(330 + k) < 0.35 ? "dry" : "", vary(335 + k, 5), px + 0.1, py + 0.1, 1, z + 0.1), 3);
        if (h(195) < 0.4) strew(1, 350, (px, py, z) => up("rocks", "", vary(351, 6), px, py, 1, z));
      }
      if (["CE", "PI", "RN"].includes(stateOf(w, i)?.abbr) && w.raw.elev[i] < 160) trees("carnauba", pick(1, 2, 3), 360, 0.95, 7);
      break;
    }
    case COVER.GRASSLAND: {
      if (biome === BIOME.PANTANAL) { planPantanal(c, flat, trees, stands, strew, pick); break; }
      if (!tops) flat("campo", close ? "c" : "");
      const dry = biome === BIOME.AMAZONIA || biome === BIOME.CERRADO;
      strew(pick(1, 3, 7), 280, (px, py, z, k) => up("tuft", dry && k % 2 ? "dry" : "green", vary(290 + k, 6), px, py, 0.9 + h(300 + k) * 0.2, z));
      if (dry) trees("buriti", pick(h(400) < 0.5 ? 1 : 0, 2, 3), 400, 0.85, 7);
      else if (biome === BIOME.PAMPA) {
        if (h(196) < 0.4) stands("mata", 1, 400, 0.62);
        else if (h(196) < 0.6) trees("field", 1, 400, 0.85, 7);
      }
      break;
    }
    case COVER.WETLAND:
      if (biome === BIOME.PANTANAL) { planPantanal(c, flat, trees, stands, strew, pick); break; }
      if (!tops) flat("marsh");
      if (biome === BIOME.AMAZONIA || biome === BIOME.CERRADO) trees("buriti", pick(1, 2, 3), 400, 0.85, 7);
      if (near) strew(pick(0, 3, 6), 280, (px, py, z, k) => up("tuft", "reed", vary(290 + k, 6), px, py, 1, z));
      break;
    case COVER.URBAN:
      // Outskirts (render/art/city.js SUBURB_ART): dense low houses on a grid of streets.
      if (!tops) {
        flat("suburbGround");
        up("suburbBuild", "", vary(110, NV_GROUND), 0, 0, 1, 0);
      } else if (near) strew(1, 132, (px, py, z) => up("suburbBuild", "small", vary(110, NV_GROUND), px, py + 0.1, 0.7, z));
      return;
    case COVER.BARE:
      if (hasFeature(w, i, FEATURE.DUNES)) {
        flat("dunes");
        return;
      }
      strew(pick(2, 3, 5), 160, (px, py, z, k) => up("rocks", "", vary(170 + k, 6), px, py, 0.9 + h(180 + k) * 0.3, z));
      return;
    default:
      break;
  }
  if (hasFeature(w, i, FEATURE.DUNES) && !tops) strew(pick(1, 2, 3), 440, (px, py, z, k) => up("dune", "", vary(445 + k, 6), px, py, 0.9, z));
  // Coconut palms on the north-eastern shore.
  if (stateOf(w, i)?.region === "Nordeste" && !tops && seaside(w, i)) trees("coco", pick(1, 3, 5), 460, 0.8, 1);
  // Woods scattered over open land.
  if (forest >= 20 && cv !== COVER.NONE) {
    const [single, stand] = scatterOf(w, i);
    stands(stand, forest >= 32 ? pick(1, 2, 3) : 1, 500, 0.62);
    if (near) trees(single, 2, 540, 0.75, 7);
  }
}

function seaside(w, i) {
  for (let d = 0; d < 6; d++) {
    const j = w.grid.neighbour(i, d);
    if (j >= 0 && (w.water[j] === 1 || w.water[j] === 2)) return true;
  }
  return false;
}

/** Trees along the edges a forest shares with open land, so the canopy does not end in a ruled line. */
function fringe(c, tops, kind) {
  const { w, i, h, vary, up, lod } = c;
  if (tops || !c.bridges) return;
  for (let d = 0; d < 6; d++) {
    const j = w.grid.neighbour(i, d);
    if (j < 0 || w.water[j] || w.cover[j] === COVER.RAINFOREST || w.relief[j] > 0) continue;
    const [ax, ay] = w.grid.corners[d], [bx, by] = w.grid.corners[(d + 1) % 6], R = w.grid.R;
    for (let k = 0, n = lod === "mid" ? 1 : 2; k < n; k++) {
      const t = (k + 0.5) / n + (h(600 + d * 4 + k) - 0.5) * 0.3, f = 0.9 + (h(630 + d * 4 + k) - 0.5) * 0.12;
      up("stand", kind, vary(660 + d * 4 + k, 8), ((ax + (bx - ax) * t) / R) * f, ((ay + (by - ay) * t) / R) * f + 0.08, 0.42 + h(690 + d * 4 + k) * 0.12);
    }
  }
}

/** Bays, flooded grass, tree islands and storks. */
function planPantanal({ h, vary, up }, flat, trees, stands, strew, pick) {
  flat("pantanal");
  stands("capao", h(197) < 0.55 ? 1 : pick(0, 1, 2), 400, 0.68);
  trees("carnauba", pick(1, 2, 3), 440, 0.8, 7);
  strew(pick(0, 4, 7), 280, (px, py, z, k) => up("tuft", "reed", vary(290 + k, 6), px, py, 0.8, z));
  if (h(198) < 0.35) strew(pick(0, 1, 2), 470, (px, py, z) => up("jabiru", "", 0, px, py, 1.1, z), 1);
}

/** Mountains and peaks: 1–3 massifs per cell (jittered, rescaled) and bridges toward mountain neighbours. */
function planMountains({ w, i, h, vary, up, cv, biome, near, city, lod, bridges }) {
  const hf = Math.min(1.16, Math.max(0.86, 0.82 + (w.raw.elev_max?.[i] ?? w.raw.elev[i]) / 7000));
  const [name, arg] = mountainStyle(w, i, h(3));
  const jx = (h(1) - 0.5) * 0.4, jy = (h(2) - 0.5) * 0.2;
  up(name, arg, vary(4, NV_MTN), jx, 0.32 + jy, (0.86 + h(5) * 0.24) * hf);
  const extra = lod === "far" ? 0 : h(8) < 0.35 ? 0 : h(8) < 0.85 ? 1 : 2, side = h(9) < 0.5 ? -1 : 1;
  for (let k = 0; k < extra; k++) {
    const [n2, a2] = mountainStyle(w, i, h(50 + k));
    const ex = jx * 0.4 + (k ? -side : side) * (0.44 + h(10 + k) * 0.2), ey = k ? 0.56 + (h(12 + k) - 0.5) * 0.1 : -0.02 + (h(12 + k) - 0.5) * 0.14;
    up(n2, a2, vary(16 + k, NV_MTN), ex, ey, (0.5 + h(14 + k) * 0.2) * hf);
  }
  for (let d = 0; d < (bridges ? 3 : 0); d++) {
    const j = w.grid.neighbour(i, d);
    if (j < 0 || w.water[j] || w.relief[j] < 2 || h(20 + d) > 0.75) continue;
    const [n2, a2] = mountainStyle(w, i, h(53 + d)), [bx, by] = BRIDGE[d];
    up(n2, a2, vary(24 + d, NV_MTN), bx + (h(27 + d) - 0.5) * 0.2, by + 0.2 + (h(30 + d) - 0.5) * 0.1, (0.54 + h(33 + d) * 0.18) * hf);
  }
  if (!near || city || cv === COVER.NONE) return;
  const foot = (k) => [(h(40 + k) - 0.5) * 1.2, 0.62 + h(42 + k) * 0.14];
  if (biome === BIOME.CAATINGA) {
    up("tree", "cactus", vary(45, 6), ...foot(0), 0.9);
    up("bush", "", vary(47, 5), ...foot(1), 1.1);
  } else for (let k = 0; k < 2; k++) up("stand", scatterOf(w, i)[1], vary(45 + k, 8), ...foot(k), 0.46 + h(47 + k) * 0.14);
}

/** Hills: forest-clad mounds, red buttes or 1–3 mounds in the colour of the tile, plus bridges. Returns their tops. */
function planHills({ w, i, h, vary, up, cv, biome, lod, bridges }) {
  const tops = [], owned = w.raw.owner[i] >= 0;
  const forest = cv === COVER.RAINFOREST;
  let name = "hill", arg;
  if (forest) [name, arg] = ["fhill", biome === BIOME.AMAZONIA ? "amz" : "atl"];
  else {
    const dry = biome === BIOME.CAATINGA || biome === BIOME.CERRADO || cv === COVER.SCRUB || cv === COVER.SAVANNA;
    const base = coverColor(cv, biome) || (owned ? [150, 160, 100] : [138, 136, 110]);
    arg = `${base.map((q) => q | 0).join(".")}.${dry ? 1 : 0}`;
    if (dry && owned && h(3) < (cv === COVER.SAVANNA ? 0.13 : 0.07)) {
      up("table", h(6) < 0.6 ? "morro" : "chapada", vary(4, 6), (h(1) - 0.5) * 0.4, 0.28 + (h(2) - 0.5) * 0.16, 0.7 + h(5) * 0.2);
      return tops;
    }
    if (biome === BIOME.MATA_ATLANTICA && ["RJ", "ES", "MG"].includes(stateOf(w, i)?.abbr) && h(3) < 0.1) {
      up("loaf", "b", vary(4, 6), (h(1) - 0.5) * 0.4, 0.28 + (h(2) - 0.5) * 0.16, 0.62 + h(5) * 0.15);
      return tops;
    }
  }
  const mound = (v, px, py, f) => {
    up(name, arg, v, px, py, f, py);
    tops.push([px - 0.04 * f, py - 0.17 * f, py, 0.34 * f]);
  };
  const jx = (h(1) - 0.5) * 0.4, jy = (h(2) - 0.5) * 0.2;
  mound(vary(4, NV_HILL), jx, 0.24 + jy, 0.85 + h(5) * 0.25);
  const extra = lod === "far" ? 0 : h(8) < 0.3 ? 0 : h(8) < 0.8 ? 1 : 2, side = h(9) < 0.5 ? -1 : 1;
  for (let k = 0; k < extra; k++) {
    mound(vary(16 + k, NV_HILL), jx * 0.4 + (k ? -side : side) * (0.44 + h(10 + k) * 0.16), k ? 0.52 + (h(12 + k) - 0.5) * 0.1 : -0.08 + (h(12 + k) - 0.5) * 0.12, 0.55 + h(14 + k) * 0.22);
  }
  for (let d = 0; d < (bridges ? 3 : 0); d++) {
    const j = w.grid.neighbour(i, d);
    if (j < 0 || w.water[j] || w.relief[j] < 1 || h(20 + d) > 0.6) continue;
    const [bx, by] = BRIDGE[d], py = by + 0.15 + (h(30 + d) - 0.5) * 0.1;
    up(name, arg, vary(24 + d, NV_HILL), bx + (h(27 + d) - 0.5) * 0.2, py, 0.5 + h(33 + d) * 0.18, py);
  }
  return tops;
}

// --- sprite registry ----------------------------------------------------------------------------------------------

// Boxes are in R units around the stamp's anchor (base point for upright art, hex centre for ground art).
const HEX_BOX = { x0: -1, y0: -1.04, x1: 1, y1: 1.04 };
const box = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
const SPRITES = {
  tree: { box: box(-0.3, -0.72, 0.36, 0.1), paint: paintTree },
  stand: { box: box(-0.66, -0.74, 0.76, 0.24), paint: paintStand },
  bush: { box: box(-0.16, -0.16, 0.24, 0.06), paint: paintBush },
  tuft: { box: box(-0.19, -0.3, 0.22, 0.06), paint: paintTuft },
  jabiru: { box: box(-0.1, -0.18, 0.12, 0.03), paint: paintJabiru },
  hill: { box: box(-0.76, -0.5, 0.94, 0.2), paint: paintHill },
  fhill: { box: box(-0.86, -0.56, 1, 0.24), paint: paintForestHill },
  loaf: { box: box(-0.86, -1.06, 1.08, 0.26), paint: paintSugarloaf },
  serra: { box: box(-1, -1.5, 1.2, 0.28), paint: paintSerra },
  rocky: { box: box(-0.96, -1.2, 1.12, 0.24), paint: paintRocky },
  table: { box: box(-1.06, -1.04, 1.16, 0.26), paint: paintTableland },
  rocks: { box: box(-0.22, -0.2, 0.32, 0.07), paint: paintBoulders },
  dune: { box: box(-0.46, -0.24, 0.74, 0.12), paint: paintDune },
  termite: { box: box(-0.08, -0.16, 0.16, 0.05), paint: paintTermite },
  farm: { box: box(-0.32, -0.32, 0.44, 0.1), paint: paintFarm },
  pivot: { box: box(-0.38, -0.38, 0.42, 0.4), paint: paintPivot },
  pasture: { box: HEX_BOX, paint: paintPasture },
  cerrado: { box: HEX_BOX, paint: paintCerrado },
  vereda: { box: HEX_BOX, paint: paintVereda },
  sertao: { box: HEX_BOX, paint: paintSertao },
  campo: { box: HEX_BOX, paint: paintCampo },
  pantanal: { box: HEX_BOX, paint: paintPantanal },
  marsh: { box: HEX_BOX, paint: paintMarsh },
  varzea: { box: HEX_BOX, paint: paintVarzea },
  dunes: { box: HEX_BOX, paint: paintDunes },
  suburbGround: SUBURB_ART.ground,
  suburbBuild: SUBURB_ART.build,
};

function sprite(env, name, arg, v) {
  const key = `terrain:${name}:${arg}:${v}`;
  let spr = env.memo.get(key);
  if (!spr) {
    const def = SPRITES[name];
    spr = getSprite(key, env.upx, def.box, (g, upx) => def.paint(g, upx, v, arg));
    env.memo.set(key, spr);
  }
  return spr;
}
