// The Explorer's scatter plot. Two canvases: the points are drawn once per change, and the hover ring and brush go on a
// second one above, so moving the pointer never redraws 5,570 marks. Hit tests use a coarse grid of buckets.
//
// createScatter(host, {onHover(key|null), onPick(key, {add}), onBrush([keys], {add}), tip(key) → html}) →
//   {update(opts), setHot(key), setSelected(Set), destroy()}
// opts: {points: [{key, x, y, s, c}], x: {title, fmt, log, ref}, y: {...}, color(p) → css, shape(p) → 0..4, label(key),
//        labels: [key], rMin, rMax, height, aria}
// Shapes repeat what the colours say (circle, square, triangle, diamond, down triangle), so a category never depends
// on colour alone. On touch screens a tap picks and a swipe scrolls the page; brushing needs a mouse.
import { T } from "../../../i18n.js";
import { int } from "../../../format.js";
import { clamp, scale, ticks, logTicks, pad, extent, sizeCanvas, onWidth } from "./util.js";

const M = { l: 58, r: 12, t: 26, b: 42 };
const BUCKET = 24;
const SANS = "-apple-system, 'Segoe UI', system-ui, sans-serif";

/** Add a mark of radius r to the current path. Areas are close to a circle's, so size reads the same in every shape. */
export function tracePath(c, shape, x, y, r) {
  if (shape === 1) { const h = r * 0.88; c.rect(x - h, y - h, h * 2, h * 2); return; }
  if (shape === 2 || shape === 4) {
    const h = r * 1.3, s = shape === 2 ? 1 : -1;
    c.moveTo(x, y - s * h); c.lineTo(x + h * 0.95, y + s * h * 0.68); c.lineTo(x - h * 0.95, y + s * h * 0.68); c.closePath();
    return;
  }
  if (shape === 3) { const h = r * 1.25; c.moveTo(x, y - h); c.lineTo(x + h, y); c.lineTo(x, y + h); c.lineTo(x - h, y); c.closePath(); return; }
  c.moveTo(x + r, y);
  c.arc(x, y, r, 0, Math.PI * 2);
}

export function createScatter(host, cb) {
  const root = document.createElement("div");
  root.className = "adv-plot";
  root.innerHTML = `<canvas class="base" aria-hidden="true"></canvas><canvas class="top" role="application" tabindex="0"></canvas><div class="adv-ptip" hidden></div>`;
  host.appendChild(root);
  const [base, top] = root.querySelectorAll("canvas");
  const tip = root.querySelector(".adv-ptip");
  let o = { points: [], x: {}, y: {} }, W = 0, H = 0, sx = null, sy = null, tc = null;
  let marks = [], byKey = new Map(), buckets = new Map(), byX = null;
  let hot = null, sel = new Set(), drag = null, brush = null;

  function layout() {
    W = Math.max(240, Math.round(root.clientWidth));
    H = o.height || 320;
    root.style.height = `${H}px`;
    const ok = o.points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && (!o.x.log || p.x > 0) && (!o.y.log || p.y > 0));
    const dom = (k, log) => {
      const e = extent(ok.map((p) => p[k])) || (log ? [1, 10] : [0, 1]);
      return pad(e[1] > e[0] ? e : log ? [e[0] / 2, e[0] * 2] : [e[0] - 1, e[0] + 1], 0.04, log);
    };
    sx = scale(dom("x", o.x.log), [M.l, W - M.r], { log: !!o.x.log });
    sy = scale(dom("y", o.y.log), [H - M.b, M.t], { log: !!o.y.log });
    // Size is relative to every row of the level, not to the filtered ones, so filters do not inflate the marks.
    marks = ok.map((p) => ({ p, key: p.key, x: sx(p.x), y: sy(p.y), r: o.rMin + (o.rMax - o.rMin) * Math.sqrt(clamp((p.s || 0) / (o.sMax || 1), 0, 1)) }))
      .sort((a, b) => b.r - a.r);
    byKey = new Map(marks.map((m) => [m.key, m]));
    byX = null;
    buckets = new Map();
    for (const m of marks) {
      const k = `${Math.floor(m.x / BUCKET)}:${Math.floor(m.y / BUCKET)}`;
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(m);
    }
    const lost = o.points.length - ok.length;
    root.dataset.lost = lost;
    top.setAttribute("aria-label", `${o.aria}. ${T(`${int(ok.length)} pontos`, `${int(ok.length)} points`)}. ${T("Setas esquerda e direita percorrem os pontos; Enter seleciona.", "Left and right arrows step through the points; Enter selects.")}`);
    tc = sizeCanvas(top, W, H);
    drawBase();
    drawTop();
  }

  function axis(c) {
    c.fillStyle = "rgba(0,0,0,.22)";
    c.fillRect(M.l, M.t, W - M.l - M.r, H - M.t - M.b);
    c.font = `11px ${SANS}`;
    c.lineWidth = 1;
    const tick = (s, n) => (s.log ? logTicks(...s.domain) : ticks(...s.domain, n));
    const line = (x0, y0, x1, y1, style) => { c.strokeStyle = style; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
    c.textBaseline = "middle";
    c.textAlign = "center";
    let last = -Infinity;
    for (const v of tick(sx, W < 420 ? 4 : 6)) {
      const x = Math.round(sx(v)) + 0.5, t = o.x.fmt(v), w = c.measureText(t).width;
      line(x, M.t, x, H - M.b, "rgba(201,164,92,.13)");
      if (x - w / 2 < last + 6 || x + w / 2 > W) continue; // no room for this label
      c.fillStyle = "rgba(232,220,192,.75)";
      c.fillText(t, x, H - M.b + 11);
      last = x + w / 2;
    }
    c.textAlign = "right";
    for (const v of tick(sy, 5)) {
      const y = Math.round(sy(v)) + 0.5;
      line(M.l, y, W - M.r, y, "rgba(201,164,92,.13)");
      c.fillStyle = "rgba(232,220,192,.75)";
      c.fillText(o.y.fmt(v), M.l - 6, y);
    }
    // Brazil's value on each axis: the only reference that means the same at every level.
    c.setLineDash([4, 4]);
    c.fillStyle = "rgba(236,208,142,.85)";
    const bx = sx(o.x.ref), by = sy(o.y.ref);
    if (bx > M.l && bx < W - M.r) { line(bx, M.t, bx, H - M.b, "rgba(236,208,142,.5)"); c.textAlign = bx > W - 60 ? "right" : "left"; c.fillText(T("Brasil", "Brazil"), bx + (bx > W - 60 ? -4 : 4), M.t + 8); }
    if (by > M.t && by < H - M.b) line(M.l, by, W - M.r, by, "rgba(236,208,142,.5)");
    c.setLineDash([]);
    c.fillStyle = "rgba(236,208,142,.95)";
    c.font = `12px ${SANS}`;
    c.textAlign = "center";
    const fit = (t, w) => { if (c.measureText(t).width <= w) return t; while (t.length > 4 && c.measureText(`${t}…`).width > w) t = t.slice(0, -1); return `${t.trim()}…`; };
    c.fillText(fit(`${o.x.title} →`, W - M.l - M.r), (M.l + W - M.r) / 2, H - 10);
    c.textAlign = "left"; // the vertical axis is named above the plot, where it reads without turning the head
    c.fillText(fit(`↑ ${o.y.title}`, W - 8), 4, 11);
  }

  function drawBase() {
    const c = sizeCanvas(base, W, H);
    c.clearRect(0, 0, W, H);
    axis(c);
    c.save();
    c.beginPath();
    c.rect(M.l - 1, M.t - 1, W - M.l - M.r + 2, H - M.t - M.b + 2);
    c.clip();
    const paint = (list, faded) => {
      // Marks of one colour and shape that follow each other share a path; order (big first) is kept.
      let i = 0;
      while (i < list.length) {
        const color = faded ? "#8c8778" : o.color(list[i].p), shape = o.shape(list[i].p);
        c.beginPath();
        let n = 0;
        do { const m = list[i]; tracePath(c, shape, m.x, m.y, m.r); i++; n++; } while (i < list.length && n < 60 && o.shape(list[i].p) === shape && (faded || o.color(list[i].p) === color));
        c.globalAlpha = faded ? 0.22 : 0.82;
        c.fillStyle = color;
        c.fill();
        if (!faded) { c.lineWidth = 0.8; c.strokeStyle = "#16222f"; c.globalAlpha = 0.9; c.stroke(); }
      }
      c.globalAlpha = 1;
    };
    if (sel.size) { paint(marks.filter((m) => !sel.has(m.key)), true); paint(marks.filter((m) => sel.has(m.key)), false); } else paint(marks, false);
    drawLabels(c, sel.size && sel.size <= 12 ? [...sel] : (o.labels || []).filter((k) => !sel.size || sel.has(k)));
    c.restore();
  }

  // Names of a few marks, each placed right, left, above or below; dropped when no spot is free.
  function drawLabels(c, keys) {
    c.font = `600 11px ${SANS}`;
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.lineJoin = "round";
    const list = keys.map((k) => byKey.get(k)).filter(Boolean);
    const taken = list.map((m) => ({ m, x0: m.x - m.r, y0: m.y - m.r, x1: m.x + m.r, y1: m.y + m.r }));
    for (const m of list) {
      const t = o.label(m.key), w = c.measureText(t).width, g = m.r + 4;
      for (const [x, y] of [[m.x + g, m.y], [m.x - g - w, m.y], [m.x - w / 2, m.y - g - 6], [m.x - w / 2, m.y + g + 6]]) {
        const b = { x0: x - 1, y0: y - 7, x1: x + w + 1, y1: y + 7 };
        if (b.x0 < M.l || b.x1 > W - M.r || b.y0 < M.t || b.y1 > H - M.b) continue;
        if (taken.some((a) => a.m !== m && b.x0 < a.x1 && b.x1 > a.x0 && b.y0 < a.y1 && b.y1 > a.y0)) continue;
        taken.push(b);
        c.lineWidth = 3;
        c.strokeStyle = "rgba(10,14,20,.9)";
        c.strokeText(t, x, y);
        c.fillStyle = "#f3e7c8";
        c.fillText(t, x, y);
        break;
      }
    }
  }

  function drawTop() {
    tc.clearRect(0, 0, W, H);
    const m = byKey.get(hot);
    if (m) for (const [w, s] of [[4.5, "rgba(8,6,2,.9)"], [2, "#fff3c4"]]) {
      tc.beginPath();
      tc.arc(m.x, m.y, m.r + 4, 0, Math.PI * 2);
      tc.lineWidth = w;
      tc.strokeStyle = s;
      tc.stroke();
    }
    if (brush) {
      const [x, y, w, h] = [Math.min(brush.x0, brush.x1), Math.min(brush.y0, brush.y1), Math.abs(brush.x1 - brush.x0), Math.abs(brush.y1 - brush.y0)];
      tc.fillStyle = "rgba(236,208,142,.12)";
      tc.strokeStyle = "rgba(236,208,142,.9)";
      tc.lineWidth = 1;
      tc.fillRect(x, y, w, h);
      tc.strokeRect(x + 0.5, y + 0.5, w, h);
    }
  }
  function showTip() {
    const m = byKey.get(hot);
    tip.hidden = !m;
    if (!m) return;
    tip.innerHTML = cb.tip(m.key);
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = `${clamp(m.x + 14 + tw > W ? m.x - tw - 14 : m.x + 14, 0, Math.max(0, W - tw))}px`;
    tip.style.top = `${clamp(m.y - th / 2, 0, Math.max(0, H - th))}px`;
  }
  function hit(x, y, slack = 5) {
    let best = null, bd = Infinity;
    const reach = Math.ceil((o.rMax + slack) / BUCKET), bx = Math.floor(x / BUCKET), by = Math.floor(y / BUCKET);
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) for (const m of buckets.get(`${bx + i}:${by + j}`) || []) {
      if (sel.size && !sel.has(m.key) && best && sel.has(best.key)) continue;
      const d = Math.hypot(m.x - x, m.y - y) - m.r;
      if (d <= slack && (d < bd || (d <= 0 && bd <= 0 && m.r < best.r))) { best = m; bd = d; }
    }
    return best;
  }
  function setHot(key, tell) {
    if ((key ?? null) === hot) return;
    hot = key ?? null;
    drawTop();
    showTip();
    if (tell) cb.onHover(hot);
  }

  const at = (e) => { const r = top.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  top.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const [x, y] = at(e);
    drag = { x, y, mouse: e.pointerType === "mouse" };
    if (drag.mouse) { try { top.setPointerCapture(e.pointerId); } catch { /* synthetic event */ } }
  });
  top.addEventListener("pointermove", (e) => {
    const [x, y] = at(e);
    if (drag?.mouse && (brush || Math.hypot(x - drag.x, y - drag.y) > 5)) {
      brush = { x0: clamp(drag.x, M.l, W - M.r), y0: clamp(drag.y, M.t, H - M.b), x1: clamp(x, M.l, W - M.r), y1: clamp(y, M.t, H - M.b) };
      setHot(null, true);
      drawTop();
    } else if (e.pointerType === "mouse") setHot(hit(x, y)?.key, true);
  });
  top.addEventListener("pointerup", (e) => {
    const d = drag, b = brush;
    drag = brush = null;
    if (!d) return;
    const add = e.metaKey || e.ctrlKey || e.shiftKey;
    if (b) {
      const [x0, x1] = [Math.min(b.x0, b.x1), Math.max(b.x0, b.x1)], [y0, y1] = [Math.min(b.y0, b.y1), Math.max(b.y0, b.y1)];
      drawTop();
      return cb.onBrush(marks.filter((m) => m.x >= x0 && m.x <= x1 && m.y >= y0 && m.y <= y1).map((m) => m.key), { add });
    }
    const [x, y] = at(e);
    const m = hit(x, y, d.mouse ? 5 : 14);
    if (m) { setHot(m.key, true); cb.onPick(m.key, { add }); } else if (!add) { setHot(null, true); cb.onBrush([], {}); }
  });
  top.addEventListener("pointercancel", () => { drag = brush = null; drawTop(); });
  top.addEventListener("pointerleave", (e) => { if (!drag && e.pointerType === "mouse") setHot(null, true); });
  top.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      byX ||= [...marks].sort((a, b) => a.x - b.x);
      const i = byX.findIndex((m) => m.key === hot), n = byX.length;
      if (n) setHot(byX[e.key === "ArrowRight" ? Math.min(n - 1, i + 1) : Math.max(0, (i < 0 ? n : i) - 1)].key, true);
    } else if ((e.key === "Enter" || e.key === " ") && hot != null) cb.onPick(hot, { add: e.key === " " });
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  top.addEventListener("blur", () => setHot(null, true));
  const stop = onWidth(root, () => layout());

  return {
    el: root,
    update(next) { o = next; hot = null; tip.hidden = true; layout(); },
    setHot: (key) => setHot(key, false),
    setSelected(set) { sel = set; if (sx) drawBase(); },
    destroy() { stop(); root.remove(); },
  };
}
