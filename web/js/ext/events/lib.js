// Small helpers shared by the event layers: which marks fit at a zoom, hit tests, tooltip lines and dates.
import { esc } from "../../format.js";
import { T } from "../../i18n.js";

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const muted = (s) => `<span class="muted">${s}</span>`;
export const has = (v) => v != null && v !== "" && !Number.isNaN(v);
export const lines = (list) => list.filter(Boolean).join("<br>");
export const title = (name, sub) => `<b>${esc(name)}</b>${sub ? ` ${muted(esc(sub))}` : ""}`;
export const day = (iso) => { const [y, m, d] = iso.split("-"); return T(`${d}/${m}/${y}`, `${y}-${m}-${d}`); };
export const month = (iso) => { const [y, m] = iso.split("-"); return T(`${m}/${y}`, `${y}-${m}`); };
export const inView = (it, vp, padKm) => it.x > vp.x0 - padKm && it.x < vp.x1 + padKm && it.y > vp.y0 - padKm && it.y < vp.y1 + padKm;
/** Marks grow a little as the map zooms in: factor for a size given at the region view. */
export const zoomSize = (Rpx) => clamp(0.62 + Rpx / 24, 0.7, 1.5);

/**
 * The marks drawn at a zoom: `items` come most important first, and one is left out where it would cover a mark already
 * kept. It depends on the zoom only, never on the view, so hit tests agree with what was drawn.
 */
export function makeDeclutter(R, items, sizeOf, minRpx, overlap = 0.8) {
  const cache = new Map();
  return (Rpx) => {
    const b = Math.round(Rpx * 4) / 4;
    let out = cache.get(b);
    if (out) return out;
    out = [];
    const s = b / R, kept = [];
    for (const it of items) {
      if (b < minRpx(it)) continue;
      const r = sizeOf(it, b) / 2, x = it.x * s, y = it.y * s;
      if (kept.some(([kx, ky, kr]) => (kx - x) ** 2 + (ky - y) ** 2 < ((kr + r) * overlap) ** 2)) continue;
      kept.push([x, y, r]);
      out.push(it);
    }
    if (cache.size > 200) cache.clear();
    cache.set(b, out);
    return out;
  };
}

/** The mark under (x, y) km, or null. */
export function hitMark(list, x, y, Rpx, R, sizeOf) {
  const s = Rpx / R;
  for (const it of list) {
    const r = Math.max(7, sizeOf(it, Rpx) / 2 + 1) / s;
    if ((it.x - x) ** 2 + (it.y - y) ** 2 <= r * r) return it;
  }
  return null;
}
