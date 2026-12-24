// Fast flat tiles for small hexes. Below TILES_MAX_RPX a hex is a few pixels wide and 40,000 path fills cost more
// than writing the pixels: every device row crosses the hexes in straight spans, so the colours go straight into an
// ImageData, and rows through the middle of a hex row are copies of each other.
// Colours come from w.packed (Uint32, one per cell, see world.js applyLens).

export const TILES_MAX_RPX = 4.5;

let scratch = null; // {cv, ctx, img, buf}: holds the land image until it is drawn over the water
function getScratch(W, H) {
  if (!scratch) {
    const cv = document.createElement("canvas");
    scratch = { cv, ctx: cv.getContext("2d"), img: null, buf: null };
  }
  if (!scratch.img || scratch.img.width !== W || scratch.img.height !== H) {
    scratch.cv.width = W;
    scratch.cv.height = H;
    scratch.img = scratch.ctx.createImageData(W, H);
    scratch.buf = new Uint32Array(scratch.img.data.buffer);
  }
  return scratch;
}

/**
 * Draw the tiles of a view, a generator that yields between slabs of rows.
 *   land = false   every cell, written straight into ctx (replaces what is there inside the world)
 *   land = true    only cells with w.water[i] === 0, painted over what is there
 */
export function* tileSteps(ctx, vp, w, land) {
  const { grid, packed, water } = w;
  const { W, H, R, cols, rows } = grid;
  const k = vp.s * vp.dpr; // device px per km
  const cw = ctx.canvas.width, ch = ctx.canvas.height;
  // Device rectangle of the grid inside the canvas.
  const X0 = Math.max(0, Math.floor((-W / 2 - vp.x0) * k)), X1 = Math.min(cw, Math.ceil((W * cols - vp.x0) * k));
  const Y0 = Math.max(0, Math.floor((-R - vp.y0) * k)), Y1 = Math.min(ch, Math.ceil(((rows - 1) * H + R - vp.y0) * k));
  const iw = X1 - X0, ih = Y1 - Y0;
  if (iw <= 0 || ih <= 0) return;
  const sc = getScratch(iw, ih), buf = sc.buf;
  const ox = vp.x0 * k + X0 + 0.5; // device x of world 0, minus the half-pixel sample offset
  buf.fill(0);
  // One span of row r: hexes of half width h (km) around their centres.
  const spans = (r, h, off) => {
    if (r < 0 || r >= rows || h <= 0) return;
    const shift = 0.5 * (r & 1), base = r * cols;
    const c0 = Math.max(0, Math.floor(vp.x0 / W + X0 / k / W - shift - 0.5)), c1 = Math.min(cols - 1, Math.ceil((vp.x0 + X1 / k) / W - shift + 0.5));
    for (let c = c0; c <= c1; c++) {
      const i = base + c;
      if (land && water[i]) continue;
      const x = W * (c + shift);
      let a = Math.ceil((x - h) * k - ox), b = Math.ceil((x + h) * k - ox);
      if (a < 0) a = 0;
      if (b > iw) b = iw;
      const col = packed[i];
      for (a += off, b += off; a < b; a++) buf[a] = col;
    }
  };
  let flat = -1; // the hex row whose middle band the previous device row was in
  for (let py = 0; py < ih; py++) {
    const y = vp.y0 + (py + Y0 + 0.5) / k, off = py * iw;
    const r = Math.floor(y / H), t = y - r * H; // t: 0 .. 1.5 R below the centres of row r
    const mid = t < R / 2 ? r : t >= R ? r + 1 : -2;
    if (mid !== -2) {
      if (mid === flat) buf.copyWithin(off, off - iw, off);
      else spans(mid, W / 2, off);
      flat = mid;
    } else {
      const u = (t - R / 2) / (R / 2); // 0..1 through the zigzag between two hex rows
      spans(r, (W / 2) * (1 - u), off);
      spans(r + 1, (W / 2) * u, off);
      flat = -1;
    }
    if ((py & 255) === 255) yield;
  }
  yield;
  if (land) {
    sc.ctx.putImageData(sc.img, 0, 0);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(sc.cv, X0, Y0);
    ctx.restore();
  } else ctx.putImageData(sc.img, X0, Y0);
  yield;
}

/** The whole world at two pixels per hex (bricks), for the minimap and as a stand-in under a map being redrawn.
 *  Draw it with drawThumb(). */
export function makeThumb(w, cv = document.createElement("canvas")) {
  const { cols, rows } = w.grid;
  const ctx = cv.getContext("2d");
  if (cv.width !== 2 * cols + 1 || cv.height !== rows) {
    cv.width = 2 * cols + 1;
    cv.height = rows;
  }
  const img = ctx.createImageData(cv.width, rows), buf = new Uint32Array(img.data.buffer);
  for (let r = 0, i = 0; r < rows; r++) {
    let o = r * cv.width + (r & 1);
    if (r & 1) buf[o - 1] = w.packed[i];
    for (let c = 0; c < cols; c++, i++) buf[o++] = buf[o++] = w.packed[i];
    if (!(r & 1)) buf[o] = w.packed[i - 1];
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

/** Draw a makeThumb() canvas into ctx, whose user units put world (0, 0) at (ox, oy) with k units per km. */
export function drawThumb(ctx, cv, grid, ox, oy, k) {
  ctx.drawImage(cv, ox - (grid.W / 2) * k, oy - (grid.H / 2) * k, (cv.width * grid.W * k) / 2, cv.height * grid.H * k);
}
