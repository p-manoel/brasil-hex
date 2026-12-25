// Tile improvements: federal highways, railways, waterways, power lines, ports and airports, drawn in code as
// strategy-map art.
//
// Everything here is drawn into the CACHED static map (see ext/layers/, which registers the layers), never per frame:
//   * The lines come from infrastructure.json as links between neighbouring hex centres. prepareNetwork() turns them
//     into Path2D pieces once (bucketed into ~300 km tiles so a draw only strokes what is on screen). Inside a hex a
//     line with exactly two links of its class is a smooth quadratic curve through the centre, so a run of links reads
//     as one winding line rather than a zigzag; junctions and dead ends are straight spokes. Rail and power lines
//     sharing a link with a road are shifted to opposite sides so they read as parallel lines.
//   * Ports and airports are small painted glyphs (sprites, sized in css px by zoom and by rank / traffic).
//
// Exports
//   prepareNetwork(w, infra) → net                     once per data load
//   drawRoads / drawRail / drawWaterways / drawPowerLines (ctx, net, vp, o)   world transform (km), o = static-layer options
//   ROAD_MIN_RPX, MAJOR_MIN_RPX, RAIL2_MIN_RPX         zoom thresholds (hex radius in css px)
//   portTier(port), drawPort(ctx, x, y, sizeKm, opts), airportTier(a), drawAirport(ctx, x, y, sizeKm, opts)
import { bucketPx, deviceScale, getSprite, drawSprite } from "./sprites.js";

const H = Math.sqrt(3) / 2; // edge-midpoint distance in hex radii
const TILE_KM = 300;
const DIR_COS = [0, 1, 2, 3, 4, 5].map((d) => Math.cos((d * Math.PI) / 3));
const DIR_SIN = [0, 1, 2, 3, 4, 5].map((d) => Math.sin((d * Math.PI) / 3));

export const ROAD_MIN_RPX = 10; // Interstates and main-line rail from the region view ("mid") in
export const MAJOR_MIN_RPX = 18; // major highways and secondary rail once hexes are big enough to read them
export const RAIL2_MIN_RPX = 18;
export const STATE_ROAD_MIN_RPX = 14; // paved state roads; the unpaved ones wait for DETAIL_RPX
const DETAIL_RPX = 30; // cobbles, centre dashes, sleepers

// --- network geometry ----------------------------------------------------------------------------------------------

/** Direction 0..5 from cell a to its neighbour b, or -1. */
function dirTo(grid, a, b) {
  for (let d = 0; d < 6; d++) if (grid.neighbour(a, d) === b) return d;
  return -1;
}

/**
 * Build Path2D pieces for a list of links ([a, b, cls, ...]).
 * classes: the class values in drawing order; each tile gets one Path2D per class.
 * offsetOf(a, b) → km to shift the link sideways (0 = on the centre line). The shift goes to one fixed physical side
 * of the line (below it, leaning right), so it is the same seen from either end and a run of links never swaps sides.
 */
function buildPieces(w, links, classes, offsetOf = null) {
  const { grid } = w;
  const R = grid.R;
  const byCell = new Map(); // cell → [{d, cls, vx, vy}]
  const add = (i, d, cls, vx, vy) => {
    let l = byCell.get(i);
    if (!l) byCell.set(i, (l = []));
    l.push({ d, cls, vx, vy });
  };
  for (const [a, b, cls] of links) {
    const d = dirTo(grid, a, b);
    if (d < 0) continue;
    const off = offsetOf ? offsetOf(a, b) : 0;
    let px = -DIR_SIN[d], py = DIR_COS[d];
    if (py + 0.3 * px < 0) { px = -px; py = -py; }
    add(a, d, cls, off * px, off * py);
    add(b, (d + 3) % 6, cls, off * px, off * py);
  }
  const tiles = new Map(); // "tx,ty" → {x0, y0, x1, y1, paths: {cls: Path2D}}
  for (const [i, list] of byCell) {
    const cx = grid.cx(i), cy = grid.cy(i);
    const key = `${Math.floor(cx / TILE_KM)},${Math.floor(cy / TILE_KM)}`;
    let t = tiles.get(key);
    if (!t) tiles.set(key, (t = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, paths: {} }));
    t.x0 = Math.min(t.x0, cx - R); t.y0 = Math.min(t.y0, cy - R);
    t.x1 = Math.max(t.x1, cx + R); t.y1 = Math.max(t.y1, cy + R);
    for (const cls of classes) {
      const mine = list.filter((p) => p.cls === cls);
      if (!mine.length) continue;
      const p = t.paths[cls] || (t.paths[cls] = new Path2D());
      // end of a piece: the shared edge midpoint (+ the link's sideways shift); hub: the centre + the mean shift
      const ends = mine.map((q) => [cx + R * H * DIR_COS[q.d] + q.vx, cy + R * H * DIR_SIN[q.d] + q.vy]);
      let hx = 0, hy = 0;
      for (const q of mine) { hx += q.vx; hy += q.vy; }
      hx = cx + hx / mine.length; hy = cy + hy / mine.length;
      if (mine.length === 2) {
        // a through road: one smooth curve, tangent to both links where it crosses the hex edges
        p.moveTo(ends[0][0], ends[0][1]);
        p.quadraticCurveTo(hx, hy, ends[1][0], ends[1][1]);
      } else {
        for (const e of ends) { p.moveTo(hx, hy); p.lineTo(e[0], e[1]); }
      }
    }
  }
  return [...tiles.values()];
}

/**
 * infrastructure.json → {roads, stateRoads, rail, water, power: tiles, roadLinks: Set, counts}.
 * Road classes: 0 federal highway (br), 1 other. Rail tiers: 0 main, 1 secondary.
 */
export function prepareNetwork(w, infra) {
  const roads = Array.isArray(infra?.roads) ? infra.roads : [];
  const rail = Array.isArray(infra?.rail) ? infra.rail : [];
  const roadLinks = new Map(); // "a,b" → class
  for (const [a, b, cls] of roads) roadLinks.set(a < b ? `${a},${b}` : `${b},${a}`, cls);
  const R = w.grid.R;
  // Rail on a road link runs alongside it (a fifth of a hex to the side); elsewhere on the centre line.
  const railOff = (a, b) => (roadLinks.has(a < b ? `${a},${b}` : `${b},${a}`) ? 0.2 * R : 0);
  const powerOff = (a, b) => (roadLinks.has(a < b ? `${a},${b}` : `${b},${a}`) ? -0.22 * R : 0);
  const pylons = [];
  for (const [a, b, kv] of infra?.power_lines || []) {
    const d = dirTo(w.grid, a, b);
    if (d < 0) continue;
    let px = -DIR_SIN[d], py = DIR_COS[d];
    if (py + 0.3 * px < 0) { px = -px; py = -py; }
    const off = powerOff(a, b);
    pylons.push([(w.grid.cx(a) + w.grid.cx(b)) / 2 + off * px, (w.grid.cy(a) + w.grid.cy(b)) / 2 + off * py, kv >= 500 ? 0 : 1]);
  }
  return {
    pylons,
    roads: buildPieces(w, roads, [1, 0]),
    stateRoads: buildPieces(w, infra?.state_roads || [], [1, 0]), // class 0 paved, 1 unpaved
    rail: buildPieces(w, rail, [1, 0], railOff),
    roadLinks,
    // waterways [[a, b]] and power lines [[a, b, kV]]; class 0 = 500 kV and up, 1 = below
    water: buildPieces(w, (infra?.waterways || []).map(([a, b]) => [a, b, 0]), [0]),
    power: buildPieces(w, (infra?.power_lines || []).map(([a, b, kv]) => [a, b, kv >= 500 ? 0 : 1]), [1, 0], powerOff),
    counts: { roads: roads.length, state_roads: infra?.state_roads?.length || 0, rail: rail.length, waterways: infra?.waterways?.length || 0, power_lines: infra?.power_lines?.length || 0 },
  };
}

function visibleTiles(tiles, vp, pad) {
  const out = [];
  for (const t of tiles) {
    if (t.x1 < vp.x0 - pad || t.x0 > vp.x1 + pad || t.y1 < vp.y0 - pad || t.y0 > vp.y1 + pad) continue;
    out.push(t);
  }
  return out;
}

function strokeAll(ctx, tiles, cls) {
  for (const t of tiles) if (t.paths[cls]) ctx.stroke(t.paths[cls]);
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Navigable waterways: a pale wake dashed along the river (world transform, like drawRoads). */
export function drawWaterways(ctx, net, vp, o) {
  if (!net?.water || o.Rpx < ROAD_MIN_RPX) return;
  const s = vp.s, w = clamp(o.Rpx * 0.07, 1.4, 6);
  const tiles = visibleTiles(net.water, vp, 2 * (o.Rpx / s));
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(14,44,70,.75)";
  ctx.lineWidth = (w + 2) / s;
  strokeAll(ctx, tiles, 0);
  ctx.strokeStyle = "#4fa4d0";
  ctx.lineWidth = w / s;
  strokeAll(ctx, tiles, 0);
  ctx.strokeStyle = "#e4f6ff";
  ctx.lineWidth = (w * 0.32) / s;
  ctx.setLineDash([(w * 1.2) / s, (w * 1.8) / s]);
  strokeAll(ctx, tiles, 0);
  ctx.setLineDash([]);
}

/**
 * Power transmission lines: a hairline in pale violet-white, unlike any road or track, with a small pylon every few
 * links (closer together when zoomed in). Below 500 kV they show only from closer in.
 */
export function drawPowerLines(ctx, net, vp, o) {
  if (!net?.power || o.Rpx < ROAD_MIN_RPX) return;
  const s = vp.s, Rpx = o.Rpx;
  const pad = 2 * (Rpx / s);
  const tiles = visibleTiles(net.power, vp, pad);
  const classes = Rpx >= MAJOR_MIN_RPX ? [1, 0] : [0];
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const cls of classes) {
    const w = cls ? 0.8 : clamp(Rpx * 0.022, 0.9, 1.6);
    ctx.strokeStyle = "rgba(40,20,70,.55)";
    ctx.lineWidth = (w + 1.1) / s;
    strokeAll(ctx, tiles, cls);
    ctx.strokeStyle = "#ece4ff";
    ctx.lineWidth = w / s;
    strokeAll(ctx, tiles, cls);
  }
  // pylons: a tapering mast with two cross-arms
  const h = clamp(Rpx * 0.2, 4, 11) / s;
  const every = Rpx >= DETAIL_RPX ? 1 : Rpx >= MAJOR_MIN_RPX ? 2 : 4;
  let k = 0;
  const mast = new Path2D();
  for (const [x, y, cls] of net.pylons) {
    if (!classes.includes(cls) || k++ % every || x < vp.x0 - pad || x > vp.x1 + pad || y < vp.y0 - pad || y > vp.y1 + pad) continue;
    mast.moveTo(x - h * 0.34, y + h * 0.4); mast.lineTo(x, y - h * 0.6); mast.lineTo(x + h * 0.34, y + h * 0.4);
    mast.moveTo(x - h * 0.42, y - h * 0.3); mast.lineTo(x + h * 0.42, y - h * 0.3);
    mast.moveTo(x - h * 0.3, y - h * 0.02); mast.lineTo(x + h * 0.3, y - h * 0.02);
  }
  ctx.strokeStyle = "rgba(40,20,70,.85)";
  ctx.lineWidth = 2 / s;
  ctx.stroke(mast);
  ctx.strokeStyle = "#f6f2ff";
  ctx.lineWidth = 0.8 / s;
  ctx.stroke(mast);
}

/** Road widths in css px at a zoom (exported for the legend / gallery). */
export function roadWidths(Rpx) {
  return { inter: clamp(Rpx * 0.095, 1.7, 9), major: clamp(Rpx * 0.06, 1.1, 5.5) };
}

/** Paved Interstates (stone kerbs, pale paving, cobble joints when close) and dirt-track major highways. */
export function drawRoads(ctx, net, vp, o) {
  if (!net || o.Rpx < ROAD_MIN_RPX) return;
  const s = vp.s, Rpx = o.Rpx;
  const tiles = visibleTiles(net.roads, vp, 2 * (o.Rpx / s));
  if (!tiles.length) return;
  const { inter, major } = roadWidths(Rpx);
  const fade = clamp((Rpx - ROAD_MIN_RPX) / 4, 0.55, 1); // softer while just switched on
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const a0 = ctx.globalAlpha;
  ctx.globalAlpha = a0 * fade;
  // Major highways: a packed-earth track with a darker rut edge.
  if (Rpx >= MAJOR_MIN_RPX) {
    ctx.strokeStyle = "rgba(74,56,34,.55)";
    ctx.lineWidth = (major + 1.4) / s;
    strokeAll(ctx, tiles, 1);
    ctx.strokeStyle = "#c9ab78";
    ctx.lineWidth = major / s;
    strokeAll(ctx, tiles, 1);
    if (Rpx >= DETAIL_RPX) {
      ctx.strokeStyle = "rgba(120,92,56,.45)";
      ctx.lineWidth = Math.max(0.6, major * 0.18) / s;
      ctx.setLineDash([major * 0.9 / s, major * 1.6 / s]);
      strokeAll(ctx, tiles, 1);
      ctx.setLineDash([]);
    }
  }
  // Interstates: dark stone kerb, pale paving, then (close) a cobble rhythm and a faint crown line.
  ctx.strokeStyle = "rgba(52,40,26,.8)";
  ctx.lineWidth = (inter + 2.2) / s;
  strokeAll(ctx, tiles, 0);
  ctx.strokeStyle = "#a98f63";
  ctx.lineWidth = (inter + 0.8) / s;
  strokeAll(ctx, tiles, 0);
  ctx.strokeStyle = "#e6d6ad";
  ctx.lineWidth = inter / s;
  strokeAll(ctx, tiles, 0);
  if (Rpx >= DETAIL_RPX) {
    ctx.lineCap = "butt";
    ctx.strokeStyle = "rgba(138,112,72,.5)";
    ctx.lineWidth = inter * 0.92 / s;
    ctx.setLineDash([0.7 / s, inter * 0.75 / s]);
    strokeAll(ctx, tiles, 0);
    ctx.setLineDash([]);
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(255,250,232,.55)";
    ctx.lineWidth = Math.max(0.6, inter * 0.16) / s;
    strokeAll(ctx, tiles, 0);
  }
  ctx.globalAlpha = a0;
}

/** State roads: a thin line under the federal highways, solid where paved and dashed where not. From closer in than the highways, and unpaved ones closer still. */
export function drawStateRoads(ctx, net, vp, o) {
  if (!net?.stateRoads || o.Rpx < STATE_ROAD_MIN_RPX) return;
  const s = vp.s, Rpx = o.Rpx;
  const tiles = visibleTiles(net.stateRoads, vp, 2 * (Rpx / s));
  if (!tiles.length) return;
  const w = clamp(Rpx * 0.042, 1, 3.6);
  const a0 = ctx.globalAlpha;
  ctx.globalAlpha = a0 * clamp((Rpx - STATE_ROAD_MIN_RPX) / 8, 0.55, 1);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (Rpx >= DETAIL_RPX) {
    ctx.lineCap = "butt";
    ctx.setLineDash([(w * 2.6) / s, (w * 2.2) / s]);
    ctx.strokeStyle = "rgba(52,36,18,.85)";
    ctx.lineWidth = (w + 0.9) / s;
    strokeAll(ctx, tiles, 1);
    ctx.strokeStyle = "#c79a5e";
    ctx.lineWidth = (w * 0.8) / s;
    strokeAll(ctx, tiles, 1);
    ctx.setLineDash([]);
    ctx.lineCap = "round";
  }
  ctx.strokeStyle = "rgba(52,36,18,.85)";
  ctx.lineWidth = (w + 1.6) / s;
  strokeAll(ctx, tiles, 0);
  ctx.strokeStyle = "#efcf95";
  ctx.lineWidth = w / s;
  strokeAll(ctx, tiles, 0);
  ctx.globalAlpha = a0;
}

/** Railroads: a ballast bed, sleepers (near), a steel line with a bright edge. Secondary lines thinner, nearer. */
export function drawRail(ctx, net, vp, o) {
  if (!net || o.Rpx < ROAD_MIN_RPX) return;
  const s = vp.s, Rpx = o.Rpx;
  const tiles = visibleTiles(net.rail, vp, 2 * (Rpx / s));
  if (!tiles.length) return;
  const fade = clamp((Rpx - ROAD_MIN_RPX) / 4, 0.55, 1);
  const a0 = ctx.globalAlpha;
  ctx.globalAlpha = a0 * fade;
  ctx.lineJoin = "round";
  const tiers = Rpx >= RAIL2_MIN_RPX ? [1, 0] : [0];
  for (const tier of tiers) {
    const k = tier === 0 ? 1 : 0.72;
    const tie = clamp(Rpx * 0.11, 2.6, 9) * k; // sleeper length (css px)
    const steel = clamp(Rpx * 0.022, 0.9, 2.4) * k;
    // ballast bed: a pale casing, so the line reads on dark forest as well as on pale plains
    ctx.lineCap = "round";
    ctx.strokeStyle = Rpx >= 16 ? "rgba(168,154,132,.55)" : "rgba(226,214,190,.5)";
    ctx.lineWidth = (Rpx >= 16 ? tie + 1 : steel + 2.6) / s;
    strokeAll(ctx, tiles, tier);
    if (Rpx >= 16) {
      // sleepers: a dashed line as wide as a sleeper is long
      ctx.lineCap = "butt";
      ctx.strokeStyle = tier === 0 ? "#4a3424" : "rgba(74,52,36,.85)";
      ctx.lineWidth = tie / s;
      const gap = clamp(Rpx * 0.06, 2.2, 6);
      ctx.setLineDash([Math.max(0.9, gap * 0.45) / s, gap / s]);
      strokeAll(ctx, tiles, tier);
      ctx.setLineDash([]);
    }
    ctx.lineCap = "round";
    ctx.strokeStyle = "#2a2522";
    ctx.lineWidth = (steel + (Rpx >= 16 ? 0 : 0.5)) / s;
    strokeAll(ctx, tiles, tier);
    if (Rpx >= DETAIL_RPX) {
      ctx.strokeStyle = "rgba(210,214,222,.7)";
      ctx.lineWidth = Math.max(0.5, steel * 0.35) / s;
      strokeAll(ctx, tiles, tier);
    }
  }
  ctx.globalAlpha = a0;
}

// --- shared sprite helpers -------------------------------------------------------------------------------------------

/** Stamp a sprite of an art box (art units: 1 = half the glyph's size) at (x, y), sizeU user units across. */
function stamp(ctx, key, x, y, size, box, paint) {
  const k = size / 2; // user units per art unit
  const upx = bucketPx(deviceScale(ctx) * k, { min: 3, max: 200 });
  const spr = getSprite(key, upx, box, paint);
  drawSprite(ctx, spr, x, y, k);
}

const BOX = { x0: -1.25, y0: -1.25, x1: 1.25, y1: 1.25 };

function shadow(g, y = 0.78, rx = 0.9, ry = 0.22, a = 0.32) {
  g.fillStyle = `rgba(20,14,6,${a})`;
  g.beginPath();
  g.ellipse(0, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

function inkStroke(g, upx, wPx = 1.1, col = "rgba(28,20,10,.9)") {
  g.lineWidth = wPx / upx;
  g.strokeStyle = col;
  g.stroke();
}

// --- ports ----------------------------------------------------------------------------------------------------------

/** 0: 100M+ short tons, 1: 25–100M, 2: under 25M (the research's tonnage tiers). */
export function portTier(p) {
  const t = p?.tons;
  return t == null ? 2 : t >= 1e8 ? 0 : t >= 2.5e7 ? 1 : 2;
}

/**
 * A harbour: timber quay on the water line, a gantry crane (big ports) or a derrick (small ones), and containers
 * for coastal ports or a coal barge for Great Lakes / river ports. Painted upright; size = glyph width (user units).
 */
export function drawPort(ctx, x, y, size, { tier = 1, type = "coastal" } = {}) {
  const river = /inland|river|fluvial|great_lakes/i.test(type);
  stamp(ctx, `imp:port:${tier}:${river ? "r" : "c"}`, x, y, size, BOX, (g, upx) => paintPort(g, upx, tier, river));
}

function paintPort(g, upx, tier, river) {
  // water strip under the quay
  g.fillStyle = "#3f7fa6";
  g.beginPath();
  g.moveTo(-1.05, 0.45); g.lineTo(1.05, 0.45); g.lineTo(0.95, 0.95); g.lineTo(-0.95, 0.95); g.closePath();
  g.fill();
  g.strokeStyle = "rgba(220,240,255,.75)";
  g.lineWidth = 1 / upx;
  g.beginPath();
  g.moveTo(-0.8, 0.72); g.quadraticCurveTo(-0.65, 0.64, -0.5, 0.72);
  g.moveTo(0.1, 0.84); g.quadraticCurveTo(0.25, 0.76, 0.4, 0.84);
  g.stroke();
  // timber quay
  g.fillStyle = "#8a6238";
  g.beginPath();
  g.rect(-1.0, 0.28, 2.0, 0.2);
  g.fill();
  inkStroke(g, upx, 1);
  g.strokeStyle = "rgba(40,24,10,.6)";
  g.lineWidth = 0.8 / upx;
  g.beginPath();
  for (let k = -0.8; k <= 0.85; k += 0.27) { g.moveTo(k, 0.48); g.lineTo(k, 0.6); }
  g.stroke();
  if (river) {
    // barge with coal heaps on the water
    g.fillStyle = "#5a4a3a";
    g.beginPath();
    g.moveTo(-0.95, 0.56); g.lineTo(0.15, 0.56); g.lineTo(0.05, 0.78); g.lineTo(-0.85, 0.78); g.closePath();
    g.fill();
    inkStroke(g, upx, 1);
    g.fillStyle = "#24211f";
    g.beginPath();
    g.ellipse(-0.6, 0.57, 0.18, 0.12, 0, Math.PI, 0); g.ellipse(-0.22, 0.57, 0.18, 0.12, 0, Math.PI, 0);
    g.fill();
  } else {
    // stacked containers on the quay
    const box = (bx, by, c) => {
      g.fillStyle = c;
      g.beginPath();
      g.rect(bx, by, 0.36, 0.2);
      g.fill();
      inkStroke(g, upx, 0.9);
    };
    box(-0.95, 0.08, "#c2553a"); box(-0.57, 0.08, "#3a78a8");
    if (tier <= 1) { box(-0.76, -0.12, "#d8a23a"); box(-0.19, 0.08, "#4a8a4a"); }
    if (tier === 0) box(-0.38, -0.12, "#c2553a");
  }
  // crane
  const col = "#d86a2a";
  g.strokeStyle = col;
  g.lineCap = "butt";
  if (tier <= 1) {
    // gantry: two legs, a girder, a boom out over the water
    const h = tier === 0 ? -0.95 : -0.72;
    g.lineWidth = Math.max(1.6 / upx, 0.09);
    g.beginPath();
    g.moveTo(0.25, 0.3); g.lineTo(0.3, h); g.moveTo(0.75, 0.3); g.lineTo(0.7, h);
    g.stroke();
    g.fillStyle = col;
    g.beginPath();
    g.rect(0.12, h - 0.08, 1.0, 0.14);
    g.fill();
    inkStroke(g, upx, 0.9);
    g.strokeStyle = "rgba(30,20,10,.8)";
    g.lineWidth = 0.9 / upx;
    g.beginPath();
    g.moveTo(1.0, h + 0.06); g.lineTo(1.0, 0.1);
    g.stroke();
    g.fillStyle = "#3a3a3a";
    g.fillRect(0.93, 0.08, 0.14, 0.08);
    // cross bracing
    g.strokeStyle = "rgba(150,60,20,.9)";
    g.lineWidth = 0.9 / upx;
    g.beginPath();
    g.moveTo(0.27, -0.1); g.lineTo(0.73, h + 0.2); g.moveTo(0.73, -0.1); g.lineTo(0.27, h + 0.2);
    g.stroke();
  } else {
    // derrick: mast, jib and a hook
    g.lineWidth = Math.max(1.4 / upx, 0.08);
    g.beginPath();
    g.moveTo(0.45, 0.3); g.lineTo(0.45, -0.55); g.lineTo(0.95, -0.2);
    g.stroke();
    g.strokeStyle = "rgba(30,20,10,.8)";
    g.lineWidth = 0.9 / upx;
    g.beginPath();
    g.moveTo(0.95, -0.2); g.lineTo(0.95, 0.2);
    g.stroke();
  }
  // bollards
  g.fillStyle = "#2a2520";
  for (const bx of [-0.2, 0.55]) { g.beginPath(); g.arc(bx, 0.3, 0.05, 0, Math.PI * 2); g.fill(); }
}

// --- airports -------------------------------------------------------------------------------------------------------

const HUB_ORDER = { L: 0, M: 1, S: 2, N: 3 };
/** 0 large … 3 small, 4 unknown. From a hub class if present, else from passengers boarded in a year. */
export const airportTier = (a) => {
  if (a?.hub && HUB_ORDER[a.hub] != null) return HUB_ORDER[a.hub];
  const n = a?.enplanements;
  if (n == null) return 4;
  return n >= 5e6 ? 0 : n >= 1.5e6 ? 1 : n >= 3e5 ? 2 : 3;
};

/**
 * An airfield: a diagonal runway with threshold bars and centre dashes, a terminal and tower for hubs, a hangar for
 * small and cargo fields, a parked plane for large and medium hubs.
 */
export function drawAirport(ctx, x, y, size, { tier = 2 } = {}) {
  stamp(ctx, `imp:air:${tier}`, x, y, size, BOX, (g, upx) => paintAirport(g, upx, tier));
}

function plane(g, upx, x, y, k, rot, col = "#f4f1ea") {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(k, k);
  g.beginPath();
  g.moveTo(0, -1); g.quadraticCurveTo(0.12, -0.9, 0.12, -0.55);
  g.lineTo(0.12, -0.2); g.lineTo(0.95, 0.15); g.lineTo(0.95, 0.32); g.lineTo(0.12, 0.12);
  g.lineTo(0.1, 0.62); g.lineTo(0.38, 0.8); g.lineTo(0.38, 0.92); g.lineTo(0, 0.84);
  g.lineTo(-0.38, 0.92); g.lineTo(-0.38, 0.8); g.lineTo(-0.1, 0.62); g.lineTo(-0.12, 0.12);
  g.lineTo(-0.95, 0.32); g.lineTo(-0.95, 0.15); g.lineTo(-0.12, -0.2); g.lineTo(-0.12, -0.55);
  g.quadraticCurveTo(-0.12, -0.9, 0, -1);
  g.closePath();
  g.fillStyle = col;
  g.fill();
  g.lineWidth = 0.9 / upx / k;
  g.strokeStyle = "rgba(28,24,30,.9)";
  g.stroke();
  g.restore();
}

function paintAirport(g, upx, tier) {
  shadow(g, 0.7, 1.0, 0.26, 0.22);
  // grass apron
  g.fillStyle = "rgba(120,140,80,.55)";
  g.beginPath();
  g.ellipse(0, 0.25, 1.08, 0.62, -0.42, 0, Math.PI * 2);
  g.fill();
  // runway
  const len = tier <= 1 ? 1.12 : tier <= 3 ? 0.95 : 0.88, wid = tier <= 1 ? 0.2 : 0.15;
  g.save();
  g.translate(0, 0.25);
  g.rotate(-0.42);
  g.fillStyle = "#4a4a4e";
  g.beginPath();
  g.rect(-len, -wid / 2, 2 * len, wid);
  g.fill();
  inkStroke(g, upx, 0.9, "rgba(20,20,24,.8)");
  g.strokeStyle = "#f2efe4";
  g.lineWidth = Math.max(0.8 / upx, wid * 0.12);
  g.setLineDash([0.12, 0.09]);
  g.beginPath();
  g.moveTo(-len + 0.22, 0); g.lineTo(len - 0.22, 0);
  g.stroke();
  g.setLineDash([]);
  g.lineWidth = 0.8 / upx;
  g.beginPath();
  for (const e of [-1, 1]) for (let k = -2; k <= 2; k++) {
    const yy = (k / 2.6) * (wid / 2);
    g.moveTo(e * (len - 0.04), yy); g.lineTo(e * (len - 0.15), yy);
  }
  g.stroke();
  // second runway for large hubs
  if (tier === 0) {
    g.fillStyle = "#55555a";
    g.beginPath();
    g.rect(-len * 0.7, -0.42, 1.4 * len, wid * 0.8);
    g.fill();
    inkStroke(g, upx, 0.8, "rgba(20,20,24,.7)");
  }
  g.restore();
  if (tier <= 2) {
    // terminal block with blue glazing and a control tower
    const tw = tier === 0 ? 0.95 : tier === 1 ? 0.75 : 0.5;
    g.fillStyle = "#e7e2d6";
    g.beginPath();
    g.rect(-0.95, -0.55, tw, 0.34);
    g.fill();
    inkStroke(g, upx, 1);
    g.fillStyle = "#4a86b8";
    g.fillRect(-0.9, -0.48, tw - 0.1, 0.1);
    g.fillStyle = "#d9d3c4";
    g.beginPath();
    g.rect(-0.95 + tw + 0.04, -0.95, 0.16, 0.74);
    g.fill();
    inkStroke(g, upx, 1);
    g.fillStyle = "#4a86b8";
    g.beginPath();
    g.moveTo(-0.95 + tw - 0.01, -1.02); g.lineTo(-0.95 + tw + 0.25, -1.02);
    g.lineTo(-0.95 + tw + 0.22, -0.88); g.lineTo(-0.95 + tw + 0.02, -0.88); g.closePath();
    g.fill();
    inkStroke(g, upx, 0.9);
  } else {
    // hangar: a curved roof shed (cargo fields get a crate beside it)
    g.fillStyle = tier === 4 ? "#8a8f96" : "#b9a888";
    g.beginPath();
    g.moveTo(-0.95, -0.2); g.lineTo(-0.95, -0.4); g.quadraticCurveTo(-0.65, -0.78, -0.35, -0.4); g.lineTo(-0.35, -0.2);
    g.closePath();
    g.fill();
    inkStroke(g, upx, 1);
    if (tier === 4) {
      g.fillStyle = "#b8874a";
      g.beginPath();
      g.rect(-0.28, -0.42, 0.24, 0.22);
      g.fill();
      inkStroke(g, upx, 0.9);
    }
  }
  if (tier <= 1 || tier === 4) plane(g, upx, 0.55, -0.35, tier === 0 ? 0.48 : 0.4, 0.55, tier === 4 ? "#d9dee6" : "#f4f1ea");
}
