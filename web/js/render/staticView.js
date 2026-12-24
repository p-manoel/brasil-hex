// The cached static map (tiles, glyphs, rivers, borders, labels, icons) around the current view, redrawn a slice per
// frame. The finished picture is blitted every frame; when it no longer fits (a pan nears its edge, a zoom settled,
// another lens), the next one is painted into a second canvas within a time budget while the old one stays on screen.
// Where neither covers the view, a two-pixels-per-hex picture of the whole country shows through.
import { staticSteps, OCEAN_BG } from "./map.js";
import { makeThumb, drawThumb } from "./tiles.js";

export const CACHE_MARGIN = 160; // css px of map rendered beyond each edge of the viewport, so short pans are a blit
const PAN_LEAD = 0.6; // a redraw during a pan is shifted this share of the margin ahead
const BUDGET_MOVING = 6, BUDGET_IDLE = 26; // ms of redraw work per frame

export class StaticView {
  /** opts: cam, w, dpr() , key() → a string of everything but the camera that changes the picture, options(hits) → the
   *  drawStatic options, onDone(ms of work, settled) */
  constructor({ cam, w, dpr, key, options, onDone }) {
    Object.assign(this, { cam, w, dpr, keyOf: key, options, onDone });
    const layer = () => { const cv = document.createElement("canvas"); return { cv, ctx: cv.getContext("2d") }; };
    this.front = layer();
    this.back = layer(); // always the canvas that is painted on: the art caches patterns per context
    this.vp = null; // viewport of the picture in `front`
    this.key = null;
    this.hits = { resources: [] };
    this.job = null; // {steps, vp, key, hits, ms, t0}
    this.wall = 120; // how long the last redraws took on the clock (ms), to start the next one in time
    this.last = null; // camera of the previous frame, for the pan speed
    this.thumb = null;
    this.thumbOf = null;
  }

  /** Forget the picture (its content changed in a way key() does not show). It stays on screen until redrawn. */
  invalidate() { this.key = null; this.job = null; }
  get busy() { return !!this.job; }

  start(lead) {
    const { cam } = this, dpr = this.dpr(), s = cam.scale, v = cam.view(), m = CACHE_MARGIN / s;
    const ox = lead ? lead[0] * PAN_LEAD * m : 0, oy = lead ? lead[1] * PAN_LEAD * m : 0;
    const vp = {
      x0: v.x0 - m + ox, y0: v.y0 - m + oy, x1: v.x1 + m + ox, y1: v.y1 + m + oy, s, dpr,
      cssW: cam.w + 2 * CACHE_MARGIN, cssH: cam.h + 2 * CACHE_MARGIN,
    };
    const W = Math.ceil(vp.cssW * dpr), H = Math.ceil(vp.cssH * dpr), { cv, ctx } = this.back;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    // An abandoned redraw leaves its clip and transforms behind, and they would cut the next picture.
    if (ctx.reset) ctx.reset();
    else cv.width = W;
    const hits = {};
    this.job = { steps: staticSteps(ctx, vp, this.w, this.options(hits)), vp, key: this.keyOf(), hits, ms: 0, t0: performance.now() };
  }

  /** Work on the redraw for up to `budget` ms. */
  run(budget, settled) {
    const j = this.job, t0 = performance.now();
    if (!j) return;
    let done = false;
    do done = j.steps.next().done; while (!done && performance.now() - t0 < budget);
    j.ms += performance.now() - t0;
    if (!done) return;
    const { cv, ctx } = this.front;
    if (cv.width !== this.back.cv.width || cv.height !== this.back.cv.height) { cv.width = this.back.cv.width; cv.height = this.back.cv.height; }
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(this.back.cv, 0, 0);
    this.vp = j.vp;
    this.key = j.key;
    this.hits = { resources: j.hits.resources || [] };
    this.job = null;
    this.wall = 0.5 * this.wall + 0.5 * (performance.now() - j.t0);
    this.onDone?.(j.ms, settled);
  }

  /** Finish the redraw in progress now (before anything else draws a static map, e.g. a share image). */
  finish() { this.run(Infinity, false); }

  /** Once per frame: decide whether the picture still fits, and work on the next one. moving: a zoom, flight or pinch
   *  is under way, so the scale is not final. Returns true while more frames are needed. */
  update(moving) {
    const { cam, vp } = this, v = cam.view(), key = this.keyOf(), now = performance.now();
    const covers = (p) => p && v.x0 >= p.x0 && v.y0 >= p.y0 && v.x1 <= p.x1 && v.y1 <= p.y1;
    const same = (p) => p && Math.abs(cam.scale / p.s - 1) <= 1e-3 && p.dpr === this.dpr() && p.cssW === cam.w + 2 * CACHE_MARGIN && p.cssH === cam.h + 2 * CACHE_MARGIN;
    const L = this.last;
    const pan = L && L.s === cam.scale ? [cam.x - L.x, cam.y - L.y] : [0, 0]; // km since the previous frame
    const dt = L ? Math.max(8, Math.min(100, now - L.t)) : 16;
    this.last = { x: cam.x, y: cam.y, s: cam.scale, t: now };

    let j = this.job;
    // Drop a redraw that is no longer wanted: other content, or a settled view it does not fit.
    if (j && (j.key !== key || (!moving && (!same(j.vp) || !covers(j.vp)) && !(pan[0] || pan[1])))) j = this.job = null;
    if (!j) {
      const fits = vp && this.key === key && covers(vp) && (moving ? cam.scale / vp.s <= 2 : same(vp));
      let lead = null, soon = false;
      if (fits && !moving && (pan[0] || pan[1])) {
        // Panning: start early enough that the new picture is ready before the view reaches the edge.
        const ahead = (d, lo, hi) => (d < 0 ? lo : d > 0 ? hi : Infinity) / Math.max(1e-9, Math.abs(d) / dt); // ms to the edge
        const t = Math.min(ahead(pan[0], v.x0 - vp.x0, vp.x1 - v.x1), ahead(pan[1], v.y0 - vp.y0, vp.y1 - v.y1));
        soon = t < this.wall * 1.4 + 60;
      }
      if (!fits || soon) {
        if (pan[0] || pan[1]) lead = pan.map((d) => (Math.abs(d) * cam.scale < 0.5 ? 0 : Math.sign(d)));
        this.start(lead);
      }
    }
    const busy = moving || pan[0] || pan[1];
    this.run(busy ? BUDGET_MOVING : BUDGET_IDLE, !busy);
    return !!this.job;
  }

  /** Paint the map into ctx (css px units). */
  blit(ctx) {
    const { cam, vp } = this, v = cam.view();
    ctx.fillStyle = OCEAN_BG;
    ctx.fillRect(0, 0, cam.w, cam.h);
    ctx.imageSmoothingEnabled = true;
    if (!vp || v.x0 < vp.x0 || v.y0 < vp.y0 || v.x1 > vp.x1 || v.y1 > vp.y1) {
      if (this.thumbOf !== this.w.packed) { this.thumb = makeThumb(this.w, this.thumb || undefined); this.thumbOf = this.w.packed; }
      drawThumb(ctx, this.thumb, this.w.grid, ...cam.toScreen(0, 0), cam.scale);
    }
    if (!vp) return;
    const k = cam.scale / vp.s, [dx, dy] = cam.toScreen(vp.x0, vp.y0);
    ctx.drawImage(this.front.cv, dx, dy, vp.cssW * k, vp.cssH * k);
  }
}
