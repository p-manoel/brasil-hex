// Protected areas (protected.json): conservation units and Indigenous lands as translucent hex shading.
// pct[kind][cell] is the share of the hex inside that kind of area (0..100). Darker means a larger share; the outline
// encloses the hexes that are at least half inside. Paths are built once per data arrival, in ~300 km tiles.

const TILE_KM = 300;
const SHADE_MIN = 5; // % below which a hex is left clear (slivers along boundaries)
const LINE_MIN = 50;
export const BUCKETS = [SHADE_MIN, 25, 50, 75];
const ALPHA = [0.2, 0.3, 0.4, 0.48];
export const bucketOf = (p) => (p >= 75 ? 3 : p >= 50 ? 2 : p >= 25 ? 1 : p >= SHADE_MIN ? 0 : -1);
// Chosen to stand apart from the terrain (forest green, savanna tan, water blue), which a green wash vanishes into.
// They override the file's colours; the file's are used only for a kind not listed here.
export const KIND_COLOR = { uc_integral: "#5ff2e0", uc_sustentavel: "#f4f06a", indigenous: "#e58cff" };

function hexPath(path, grid, i) {
  const x = grid.cx(i), y = grid.cy(i), C = grid.corners;
  path.moveTo(x + C[0][0], y + C[0][1]);
  for (let k = 1; k < 6; k++) path.lineTo(x + C[k][0], y + C[k][1]);
  path.closePath();
}

/** → {kinds: [{id, name, name_en, color, tiles}], pct, itemsByCell} */
export function prepareProtected(w, data) {
  const { grid } = w;
  const kinds = [];
  for (const kind of data.kinds || []) {
    const pct = data.pct?.[kind.id];
    if (!Array.isArray(pct)) continue;
    const tiles = new Map();
    for (let i = 0; i < grid.size && i < pct.length; i++) {
      const b = bucketOf(pct[i]);
      if (b < 0) continue;
      const x = grid.cx(i), y = grid.cy(i);
      const key = `${Math.floor(x / TILE_KM)},${Math.floor(y / TILE_KM)}`;
      let t = tiles.get(key);
      if (!t) tiles.set(key, (t = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, fill: [], edges: null }));
      t.x0 = Math.min(t.x0, x - grid.R); t.y0 = Math.min(t.y0, y - grid.R);
      t.x1 = Math.max(t.x1, x + grid.R); t.y1 = Math.max(t.y1, y + grid.R);
      hexPath((t.fill[b] ||= new Path2D()), grid, i);
      if (pct[i] < LINE_MIN) continue;
      for (let d = 0; d < 6; d++) {
        const j = grid.neighbour(i, d);
        if (j >= 0 && pct[j] >= LINE_MIN) continue;
        const e = (t.edges ||= new Path2D()), C = grid.corners; // edge d runs from corner d to corner d+1
        e.moveTo(x + C[d][0], y + C[d][1]);
        e.lineTo(x + C[(d + 1) % 6][0], y + C[(d + 1) % 6][1]);
      }
    }
    if (tiles.size) kinds.push({ ...kind, color: KIND_COLOR[kind.id] || kind.color || "#ffffff", pct, tiles: [...tiles.values()] });
  }
  const itemsByCell = new Map();
  for (const it of data.items || []) {
    if (!Number.isInteger(it?.cell) || !it.name) continue;
    if (!itemsByCell.has(it.cell)) itemsByCell.set(it.cell, []);
    itemsByCell.get(it.cell).push(it);
  }
  for (const list of itemsByCell.values()) list.sort((a, b) => (b.km2 || 0) - (a.km2 || 0));
  return { kinds, itemsByCell };
}

/** Shade and outline the given kinds (world transform). Under a lens only the outlines, so its colours stay true. */
export function drawProtectedKinds(ctx, kinds, vp, o) {
  const s = vp.s, pad = o.Rpx / s;
  const inView = (t) => !(t.x1 < vp.x0 - pad || t.x0 > vp.x1 + pad || t.y1 < vp.y0 - pad || t.y0 > vp.y1 + pad);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const a0 = ctx.globalAlpha;
  for (const k of kinds) {
    const tiles = k.tiles.filter(inView);
    if (!o.lens) {
      ctx.fillStyle = k.color;
      BUCKETS.forEach((_, b) => {
        ctx.globalAlpha = a0 * ALPHA[b];
        for (const t of tiles) if (t.fill[b]) ctx.fill(t.fill[b]);
      });
      ctx.globalAlpha = a0;
    }
    const lw = Math.max(0.9, Math.min(2.4, o.Rpx * 0.07));
    const dash = k.id === "indigenous" ? [(lw * 2.6) / s, (lw * 2) / s] : []; // told apart by line style, not only colour
    if (o.Rpx >= 6) {
      ctx.setLineDash(dash);
      ctx.strokeStyle = "rgba(12,16,10,.55)";
      ctx.lineWidth = (lw + 1.6) / s;
      for (const t of tiles) if (t.edges) ctx.stroke(t.edges);
    }
    ctx.setLineDash(dash);
    ctx.strokeStyle = k.color;
    ctx.lineWidth = lw / s;
    for (const t of tiles) if (t.edges) ctx.stroke(t.edges);
    ctx.setLineDash([]);
  }
}
