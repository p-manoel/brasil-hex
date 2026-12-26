// icons.js — single-source vector icon set for canvas and DOM.
//
// Every icon is drawn in a 24x24 box as one or more SVG path strings. Filled
// paths use the even-odd rule, so a sub-path inside another one cuts a hole
// (that is how flasks get empty glass, books get spines, etc.). Overlapping
// solid parts are kept in separate path entries so they never cancel out.
//
// Glyphs are two-tone. Each path entry is one of three layers, painted in this order:
//   tone   (T / TS)  secondary parts (the person behind, smoke, a box's shaded side) at ~55% of the glyph colour
//   main   (F / S)   the glyph itself, in the glyph colour (a soft top-lit gradient on canvas)
//   detail (D)       thin "engraved" lines on top of the glyph (dark ink on light glyphs)
// Main strokes use one of two weights (2.2 primary, 1.6 secondary) so the set reads as one family.
//
//   svgIcon(id, {size, title})              -> inline <svg> string (currentColor)
//   drawIcon(ctx, id, x, y, size, opts)     -> canvas, centred at x,y (cached sprites, see below)
//   hasIcon(id)                             -> boolean
//
// All drawings are original.

// ---------------------------------------------------------------- helpers
const f = (n) => +n.toFixed(2);

/** Full circle as a path string. */
function circle(cx, cy, r) {
  return `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
}

/** Ellipse rotated by deg around its centre. */
function ellipse(cx, cy, rx, ry, deg = 0) {
  const a = (deg * Math.PI) / 180;
  const dx = Math.cos(a) * rx, dy = Math.sin(a) * rx;
  const x1 = cx - dx, y1 = cy - dy, x2 = cx + dx, y2 = cy + dy;
  return `M${f(x1)} ${f(y1)}A${f(rx)} ${f(ry)} ${f(deg)} 1 0 ${f(x2)} ${f(y2)}A${f(rx)} ${f(ry)} ${f(deg)} 1 0 ${f(x1)} ${f(y1)}Z`;
}

/** Polygon from [x,y] pairs. */
function poly(pts) {
  return 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
}

/** Rotate a list of points around (cx,cy). */
function rot(pts, cx, cy, deg) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return pts.map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
}

/** Rounded rectangle. */
function rrect(x, y, w, h, r) {
  return `M${f(x + r)} ${f(y)}H${f(x + w - r)}a${r} ${r} 0 0 1 ${r} ${r}V${f(y + h - r)}a${r} ${r} 0 0 1 ${-r} ${r}H${f(x + r)}a${r} ${r} 0 0 1 ${-r} ${-r}V${f(y + r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
}

function gear(cx, cy, teeth, rOut, rIn, hole) {
  const pts = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step - Math.PI / 2;
    const t = step * 0.22; // half tooth width (angle)
    const v = step * 0.30; // half valley shoulder
    pts.push([cx + Math.cos(a - v) * rIn, cy + Math.sin(a - v) * rIn]);
    pts.push([cx + Math.cos(a - t) * rOut, cy + Math.sin(a - t) * rOut]);
    pts.push([cx + Math.cos(a + t) * rOut, cy + Math.sin(a + t) * rOut]);
    pts.push([cx + Math.cos(a + v) * rIn, cy + Math.sin(a + v) * rIn]);
  }
  return poly(pts) + circle(cx, cy, hole);
}

/** Star polygon with n points, outer radius r, inner radius r·inner (first point straight up). */
function star(cx, cy, r, inner = 0.45, n = 5) {
  const pts = [];
  for (let k = 0; k < n * 2; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / n, rr = k % 2 ? r * inner : r;
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  return poly(pts);
}

const S = (d, width = 2.2) => ({ d, stroke: 'currentColor', width });
const F = (d) => ({ d });
/** Secondary-tone fill / stroke (drawn behind the main glyph, lighter). */
const T = (d) => ({ d, tone: true });
const TS = (d, width = 2.2) => ({ d, stroke: 'currentColor', width, tone: true });
/** Engraved detail line, drawn over the glyph. */
const D = (d, width = 1.1) => ({ d, detail: true, width });

// Shared shapes ---------------------------------------------------------
const BOLT = (ox = 0, oy = 0, k = 1) =>
  poly([[13.2, 7.5], [8.6, 14], [11.6, 14], [10.6, 19], [15.4, 12.2], [12.4, 12.2], [13.2, 7.5]]
    .map(([x, y]) => [ox + 12 + (x - 12) * k, oy + 13 + (y - 13) * k]));

const DROP = 'M12 2.2C12 2.2 4.8 10.4 4.8 15.2a7.2 7.2 0 0 0 14.4 0C19.2 10.4 12 2.2 12 2.2Z';
const FLAME = 'M12.6 1.8c.4 3.6 5.9 6.2 5.9 12.4a6.5 6.5 0 0 1-13 0c0-3.2 1.8-5.4 3.1-6.6-.1 2.2.8 3.6 2 4-.6-3.6.3-7.1 2-9.8Z';

const PERSON_A = [
  F(circle(8.6, 7.2, 3.3)),
  F('M2.4 20.5v-1.2a6.2 6.2 0 0 1 12.4 0v1.2Z'),
];
const PERSON_B = [
  F(circle(17.2, 8.4, 2.7)),
  F('M16.1 20.5v-1.6c0-1.9-.6-3.7-1.7-5a5.2 5.2 0 0 1 7.2 4.8v1.8Z'),
];

const HOUSE = 'M12 2.6L22.4 11.6H19.4V21.4H14.4V15.4H9.6V21.4H4.6V11.6H1.6Z';

// ---------------------------------------------------------------- icons
// Small building blocks for glyphs that share parts.
const WAVES = (y) => `M2 ${y}q2.5-1.7 5 0t5 0 5 0 5 0`;
const RAYS = (cx, cy, r0, r1, degs) => degs.map((a) => {
  const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180);
  return `M${f(cx + r0 * c)} ${f(cy + r0 * s)}L${f(cx + r1 * c)} ${f(cy + r1 * s)}`;
}).join('');
const dots = (pts, r) => pts.map(([x, y]) => circle(x, y, r)).join('');
const PERSON = (cx, cy, k = 1) => // head and shoulders, base at cy + 9k
  circle(cx, cy, 2.7 * k) + `M${f(cx - 4.2 * k)} ${f(cy + 9 * k)}v${f(-1 * k)}a${f(4.2 * k)} ${f(4.6 * k)} 0 0 1 ${f(8.4 * k)} 0v${f(k)}Z`;
const LEAF = (x, y, k, deg) => {
  const [a, b, c, d, e] = rot([[0, 0], [5, -5], [10, 0], [5, 5], [0, 0]].map(([u, v]) => [u * k, v * k]), x, y, deg);
  return `M${f(a[0])} ${f(a[1])}Q${f(b[0])} ${f(b[1])} ${f(c[0])} ${f(c[1])}Q${f(d[0])} ${f(d[1])} ${f(e[0])} ${f(e[1])}Z`;
};
const TREE = [T('M10.6 14h2.8v8h-2.8Z'), F('M12 1.8a5.6 5.6 0 0 1 5.3 4 5.2 5.2 0 0 1-.8 10.2H7.5a5.2 5.2 0 0 1-.8-10.2A5.6 5.6 0 0 1 12 1.8Z')];
const PYLON = [
  S('M7 22L10.6 3h2.8L17 22', 1.8), S('M3.4 7h17.2M5 12h14', 2),
  TS('M9.2 16l6.6 4M14.8 16l-6.6 4', 1.4), F(dots([[3.6, 9], [20.4, 9]], 1.3)),
];
const ANCHOR = [
  S('M12 7.4V21', 2.4), S(circle(12, 4.8, 2.4), 2), S('M7.6 10.4h8.8', 2.2),
  S('M4 14.4c.6 4.4 4 6.8 8 6.8s7.4-2.4 8-6.8', 2.4),
  F(poly([[2, 16], [3.6, 11.6], [7, 15]])), F(poly([[22, 16], [20.4, 11.6], [17, 15]])),
];
const HEART = 'M12 21.4C5 16.6 2 12.8 2 8.6a5.2 5.2 0 0 1 10-2 5.2 5.2 0 0 1 10 2c0 4.2-3 8-10 12.8Z';

const RAW = {
  // ---- yields
  'y-food': {
    bg: '#4f7a22',
    paths: [
      T('M12 21.6C8.7 21.1 6.6 18.8 6 15.9c2.8.6 5 2.5 6 5.7Z'),
      T('M12 21.6c3.3-.5 5.4-2.8 6-5.7-2.8.6-5 2.5-6 5.7Z'),
      S('M12 22V7.5', 1.6),
      F(ellipse(12, 4.6, 1.6, 2.8)),
      F(ellipse(9.4, 8.6, 3.1, 1.7, 55)), F(ellipse(14.6, 8.6, 3.1, 1.7, 125)),
      F(ellipse(9.4, 12.8, 3.1, 1.7, 55)), F(ellipse(14.6, 12.8, 3.1, 1.7, 125)),
      F(ellipse(9.4, 17, 3.1, 1.7, 55)), F(ellipse(14.6, 17, 3.1, 1.7, 125)),
    ],
  },
  'y-production': {
    bg: '#7a4a24',
    paths: [F(gear(12, 12, 8, 10.6, 7.6, 3.4)), D(circle(12, 12, 5.6), 1.2)],
  },
  'y-gold': {
    bg: '#9a7414',
    paths: [
      F(ellipse(12, 5, 8, 2.8)),
      F('M4 7A8 2.6 0 0 0 20 7V9.6A8 2.6 0 0 1 4 9.6Z'),
      F('M4 11.6A8 2.6 0 0 0 20 11.6V14.2A8 2.6 0 0 1 4 14.2Z'),
      F('M4 16.2A8 2.6 0 0 0 20 16.2V18.8A8 2.6 0 0 1 4 18.8Z'),
      D(ellipse(12, 5, 5, 1.4), 1),
      D('M7 9.1v1.4M12 9.7v1.4M17 9.1v1.4M7 13.7v1.4M12 14.3v1.4M17 13.7v1.4', 0.9),
    ],
  },
  'y-science': {
    bg: '#245d92',
    paths: [
      F('M8.4 1.8h7.2v2.4h-1.3v5l6.1 10a2 2 0 0 1-1.7 3H5.3a2 2 0 0 1-1.7-3l6.1-10v-5H8.4Z' +
        'M11.6 4.2h.8v5.6l3 4.9H8.6l3-4.9Z'),
      T(circle(11.2, 13, 0.9) + circle(12.6, 11.4, 0.6)),
      D('M6.4 18.8h11.2', 1),
    ],
  },
  'y-culture': {
    bg: '#6a3488',
    paths: [
      F('M3.6 3.6C9 1.8 15 1.8 20.4 3.6c.5 9.4-2.6 16.6-8.4 18.6C6.2 20.2 3.1 13 3.6 3.6Z' +
        ellipse(8.4, 9.2, 2.4, 1.5, 15) + ellipse(15.6, 9.2, 2.4, 1.5, -15) +
        'M7.2 13.6Q12 20 16.8 13.6Q12 16.2 7.2 13.6Z'),
    ],
  },
  'y-faith': {
    // neutral on purpose: a flame and radiating light, no symbol of any one religion
    bg: '#8a5418',
    paths: [
      F('M12.5 7c.3 2.800 4.300 4.600 4.300 9a4.8 5 0 0 1-9.600 0c0-2.400 1.400-4 2.400-4.900-.1 1.700.6 2.700 1.500 3-.4-2.700.2-5 1.400-7.100Z'),
      S(RAYS(12, 14.6, 9, 11.4, [180, 222, 270, 318, 360]), 1.8),
    ],
  },

  // ---- UI
  pop: { bg: '#2f4a6b', paths: [...PERSON_B.map((p) => T(p.d)), ...PERSON_A] },
  unemployment: {
    bg: '#6b3a2f',
    paths: [
      TS('M8.8 7.4V5.6a1.4 1.4 0 0 1 1.4-1.4h3.6a1.4 1.4 0 0 1 1.4 1.4v1.8', 2.2),
      F(rrect(2.4, 7.4, 19.2, 13.6, 2) + poly([[10.8, 9.6], [13.2, 9.6], [13.2, 13.6], [16, 13.6], [12, 18.6], [8, 13.6], [10.8, 13.6]])),
    ],
  },
  outlook: {
    // a line that rises past today, on its two axes
    bg: '#1f6b45',
    paths: [
      S('M3 2.600V21h18.400', 2), S('M6.400 16.600l4-5 3 2.600', 2.2), TS('M13.400 14.200l3.200-4.600 4.400-4.800', 2.2), F(circle(13.4, 14.2, 2.2)),
    ],
  },
  pedia: {
    bg: '#5a3d22',
    paths: [
      F('M1.8 5.2c3.2-1.6 6.6-1.6 9.4.6V21c-2.8-1.8-6.2-1.9-9.4-.6Z'),
      F('M22.2 5.2c-3.2-1.6-6.6-1.6-9.4.6V21c2.8-1.8 6.2-1.9 9.4-.6Z'),
      D('M3.8 8.4c1.8-.6 3.6-.5 5.4.4M3.8 11.6c1.8-.6 3.6-.5 5.4.4M3.8 14.8c1.8-.6 3.6-.5 5.4.4' +
        'M20.2 8.4c-1.8-.6-3.6-.5-5.4.4M20.2 11.6c-1.8-.6-3.6-.5-5.4.4M20.2 14.8c-1.8-.6-3.6-.5-5.4.4', 1),
    ],
  },
  search: { paths: [T(circle(10, 10, 5)), S(circle(10, 10, 6.2), 2.6), S('M14.8 14.8L20.8 20.8', 3.4)] },
  share: {
    paths: [TS('M17.6 5.4L6.4 12L17.6 18.6', 2.2), F(circle(18, 5, 3)), F(circle(6, 12, 3)), F(circle(18, 19, 3))],
  },
  help: { paths: [S('M8.4 8.6a3.7 3.7 0 1 1 5.4 3.3c-1.1.6-1.8 1.4-1.8 2.6v1', 2.8), F(circle(12, 19.6, 1.8))] },
  close: { paths: [S('M5.5 5.5L18.5 18.5M18.5 5.5L5.5 18.5', 3.2)] },
  resources: {
    bg: '#2c5f6b',
    paths: [
      T('M8.2 10.6h7.6L12 17.2Z'),
      F('M7 3h10l5 6-10 12.4L2 9Z' + 'M3.7 8.3h16.6v1.2H3.7Z' + 'M8.2 10.6h7.6L12 17.2Z'),
      D('M9.4 3.4L8 8.2M14.6 3.4L16 8.2M12 3.4V8.2', 0.9),
    ],
  },
  terrain: {
    bg: '#4e6a2e',
    paths: [
      F('M2 6l6-2.2 8 2.2 6-2.2v14.4l-6 2.2-8-2.2-6 2.2Z' + 'M7.4 4.2h1.2V18h-1.2Z' + 'M15.4 6.2h1.2V20h-1.2Z'),
      D('M3.6 15.4l2.6-2.4 2.6 1.6 3.4-4.2 2.6 1.4 3.6-3.6', 1.1),
    ],
  },
  layers: {
    paths: [F('M12 2.6L22 7.8 12 13 2 7.8Z'), S('M2.6 12.2L12 17.1L21.4 12.2', 2.2), TS('M2.6 16.4L12 21.3L21.4 16.4', 2.2)],
  },

  // ---- lens groups
  'g-people': {
    bg: '#2f4a6b',
    paths: [
      T(circle(5.4, 9.6, 2.3)), T('M1.2 20.5v-1.4a4.2 4.2 0 0 1 6.4-3.6 7 7 0 0 0-1.4 5Z'),
      T(circle(18.6, 9.6, 2.3)), T('M22.8 20.5v-1.4a4.2 4.2 0 0 0-6.4-3.6 7 7 0 0 1 1.4 5Z'),
      F(circle(12, 7.2, 3.3)), F('M5.8 20.5v-1.2a6.2 6.2 0 0 1 12.4 0v1.2Z'),
    ],
  },
  'g-prosperity': {
    bg: '#7a5a14',
    paths: [
      T('M3 15h3.6v6H3Z' + 'M8.8 12h3.6v9H8.8Z' + 'M14.6 9h3.6v12h-3.6Z'),
      S('M3 10.6L9 5.6L12.6 8L19.6 2.8', 2.2),
      F(poly([[21.6, 1.4], [21.2, 6.6], [16.6, 3.2]])),
    ],
  },
  'g-knowledge': {
    bg: '#245d92',
    paths: [
      F('M12 1.8a7 7 0 0 0-4.2 12.6v2.4h8.4v-2.4A7 7 0 0 0 12 1.8Z' + 'M11.1 15.6V11h-1.6V9.6h5V11h-1.6v4.6Z'),
      T(rrect(8.2, 18, 7.6, 1.8, 0.6)), T(rrect(9.4, 20.6, 5.2, 1.8, 0.6)),
    ],
  },
  'g-life': {
    bg: '#2e6b5a',
    paths: [
      T(circle(12, 12, 7.9)), F(circle(12, 12, 10) + circle(12, 12, 7.8)),
      S('M12 6.6V12L15.8 14.4', 2.2), F(circle(12, 12, 1.4)),
    ],
  },
  'g-land': {
    bg: '#4e6a2e',
    paths: [
      T(circle(17.6, 4.8, 2.4)),
      F('M1.4 20.6L8.8 7.6L13.2 14.4L16.2 10.2L22.6 20.6Z'),
      D('M6.4 11.8l1.6 1.2 1.4-1.3 1.6 1.4', 1),
    ],
  },
  'g-politics': {
    // a ballot dropping into its box
    bg: '#5b3f7d',
    paths: [
      T('M7.600 1.800h8.800v9H7.600Z'), F('M2.600 11.800h18.800v9.600H2.600ZM6.800 13.800v1.800h10.400v-1.800Z'),
      D('M9.600 5.800l1.700 1.700 3.200-3.400', 1.4),
    ],
  },
  'g-faith': {
    bg: '#8a5418',
    paths: [F(FLAME), T('M12.3 12c.5 2 2.800 2.800 2.800 5a2.8 2.8 0 0 1-5.600 0c0-1.700 1.700-2.900 2.800-5Z')],
  },

  // ---- lenses
  'l-density': {
    bg: '#2f4a6b',
    paths: [F(dots([[12, 12], [12, 6.6], [12, 17.4], [7.2, 9.3], [16.8, 9.3], [7.2, 14.7], [16.8, 14.7]], 2.5)),
      T(dots([[6.4, 3.8], [17.6, 3.8], [2.4, 12], [21.6, 12], [6.4, 20.2], [17.6, 20.2]], 1.6))],
  },
  'l-growth': {
    bg: '#2f6b3a',
    paths: [S('M3 19.4l6.4-6.6 3.8 3.4 6.6-8.4', 3), F(poly([[22, 3.4], [21.6, 12], [14.4, 6.6]]))],
  },
  'l-age': {
    bg: '#5a4a2a',
    paths: [
      F('M5.4 1.8h13.2v2.4h-1.4V7c0 2.2-2 3.8-3.6 5 1.6 1.2 3.6 2.8 3.6 5v2.8h1.4v2.4H5.4v-2.4h1.4V17c0-2.2 2-3.8 3.6-5C8.8 10.8 6.8 9.2 6.8 7V4.2H5.4Z' +
        'M9 4.2h6V7c0 1.1-1.5 2.5-3 3.6C10.5 9.5 9 8.1 9 7Z'),
      T('M9.9 7h4.2c-.5.9-1.2 1.6-2.1 2.4-.9-.8-1.6-1.5-2.1-2.4Z'),
    ],
  },
  'l-race': {
    // three figures of equal size: groups counted side by side, with no colour or feature of anyone
    bg: '#4a4a6e',
    paths: [F(PERSON(12, 5, 1.05)), T(PERSON(4.8, 11, 1) ), T(PERSON(19.2, 11, 1))],
  },
  'l-tier': {
    bg: '#4a5a6e',
    paths: [
      F('M8.6 2h6.8v20H8.6Z' + 'M10.4 4.6h3.2v2h-3.2Z' + 'M10.4 8.6h3.2v2h-3.2Z' + 'M10.4 12.6h3.2v2h-3.2Z'),
      T('M1.8 9.6h5.4V22H1.8Z'), T('M16.8 14h5.4v8h-5.4Z'),
    ],
  },
  'l-income': {
    bg: '#2f6b3a',
    paths: [
      F(rrect(1.8, 5.4, 20.4, 13.2, 1.6) + circle(12, 12, 3.6) + circle(5.2, 12, 1.3) + circle(18.8, 12, 1.3)),
      F(circle(12, 12, 1.6)),
    ],
  },
  'l-gdp_pc': {
    bg: '#8a6a14',
    paths: [
      F(PERSON(8, 8, 1.45)), F(circle(17.6, 7, 5.4) + circle(17.6, 7, 3.2)), T(circle(17.6, 7, 1.6)),
    ],
  },
  'l-gap': {
    // two unequal columns and the distance between their tops
    bg: '#7a4a2a',
    paths: [F('M2.6 3h7v19h-7Z'), T('M14.4 14h7v8h-7Z'), S('M17.9 3.4v7.6', 1.8),
      F(poly([[14.9, 5.6], [17.9, 2], [20.9, 5.6]])), F(poly([[14.9, 8.8], [17.9, 12.4], [20.9, 8.8]]))],
  },
  'l-informality': {
    bg: '#6b4a2f',
    paths: [F(circle(12, 7, 3.6)), F('M8 22v-4.600a4 4.800 0 0 1 8 0V22Z'),
      S('M3 21v-2M3 15.500v-2M3 10V8M3 4.500V3h2.500M9 3h2M15 3h2M19 3h2v1.500M21 8v2M21 13.500v2M21 19v2', 1.6)],
  },
  'l-bolsa_familia': {
    bg: '#2e6b5a',
    paths: [
      S('M2.200 11L12 3l9.800 8', 2.6),
      F(circle(8.4, 12.6, 2.2) + 'M5 21.800v-2.400a3.400 3.800 0 0 1 6.800 0v2.400Z'),
      F(circle(15.8, 12.6, 2.2) + 'M12.400 21.800v-2.400a3.400 3.800 0 0 1 6.800 0v2.400Z'),
    ],
  },
  'l-transfers': {
    // money coming in: an arrow down onto a stack of coins
    bg: '#2a6b6b',
    paths: [
      S('M12 2.400v4', 3), F(poly([[6.8, 6.200], [17.2, 6.200], [12, 12]])),
      F(rrect(4.4, 13.4, 15.2, 3.6, 1.8)), T(rrect(2.6, 18.2, 18.8, 3.8, 1.9)),
    ],
  },
  'l-icms': {
    // tax on what is bought: a shopping basket with a coin above it
    bg: '#6a3f86',
    paths: [
      F(circle(12, 5.4, 3.2)),
      F(rrect(2.6, 10, 18.8, 3, 1.4)), F('M4.400 14.600h15.200l-1.600 7h-12Z'),
      T('M8.200 15.800h1.800v4.600h-1.800ZM11.100 15.800h1.800v4.600h-1.800ZM14 15.800h1.800v4.600h-1.800Z'),
    ],
  },
  'l-own_taxes': {
    // tax on property and services in town: a house with a coin at its door
    bg: '#8a6420',
    paths: [
      S('M2.400 11.400L12 3.200l9.600 8.200', 2.6),
      F('M4.800 12.600L12 6.600l7.200 6v8.800H4.800Z'), T(circle(12, 15.4, 3.6)), F(circle(12, 15.4, 1.8)),
    ],
  },
  'l-federal_taxes': {
    // the treasury: a building with columns on a stack of coins
    bg: '#2a4f86',
    paths: [
      F(poly([[12, 1.8], [21.4, 7.4], [2.6, 7.4]])),
      F(rrect(5, 8.8, 2.6, 6, 0.6)), F(rrect(10.7, 8.8, 2.6, 6, 0.6)), F(rrect(16.4, 8.8, 2.6, 6, 0.6)),
      F(rrect(3.4, 16, 17.2, 2.4, 1.2)), T(rrect(2.2, 19.6, 19.6, 2.6, 1.3)),
    ],
  },
  'l-town_payroll': {
    // a pay slip: a sheet with lines and a coin at its corner
    bg: '#2a5a7a',
    paths: [
      F('M4 2.400h12.400v8.200a6 6 0 0 0-5.200 9.400l-1.400 1.600-1.900-1.800L6 21.600 4 19.800Z'), T(rrect(6.4, 6, 7.4, 1.8, 0.9) + rrect(6.4, 9.6, 5, 1.8, 0.9)),
      F(circle(17, 16.8, 4.8)), T(circle(17, 16.8, 2.1)),
    ],
  },
  'l-town_staff': {
    // two people behind a counter
    bg: '#2f6b46',
    paths: [
      F(circle(8, 6.2, 3) + 'M3.600 14.600v-1.200a4.400 3.800 0 0 1 8.800 0v1.200Z'), F(circle(16.4, 6.2, 3) + 'M13.600 14.600v-1.600a5 5 0 0 0-.5-2.200a4.200 3.600 0 0 1 7.700 2.600v1.200Z'),
      F(rrect(1.8, 16, 20.4, 5.6, 1.2)), T(rrect(4.4, 17.8, 15.2, 1.8, 0.9)),
    ],
  },
  'l-judge_pay': {
    // scales with a coin in one pan
    bg: '#5a3f86',
    paths: [
      F(rrect(10.9, 3, 2.2, 16, 0.8)), F(rrect(6.6, 19, 10.8, 2.6, 1.2)), S('M4.400 6.400h15.200', 2.2),
      F('M1.600 13.400h6.800a3.400 3.400 0 0 1-6.800 0Z'), F('M15.600 13.400h6.800a3.400 3.400 0 0 1-6.800 0Z'), F(circle(19, 10.2, 2.4)), S('M5 7.200v5.400', 1.4),
    ],
  },
  'l-credit': {
    // a grade: a rosette with its two ribbons
    bg: '#7a5a1c',
    paths: [
      T('M7.200 13.600L5.400 22.400l4-2.200 2 1.400V14ZM16.800 13.600l1.800 8.800-4-2.200-2 1.400V14Z'),
      F(star(12, 8.800, 7.600, 0.82, 12) + circle(12, 8.8, 4)), F(circle(12, 8.8, 2.2)),
    ],
  },
  'l-jobs_balance': {
    // a briefcase between an arrow up and an arrow down
    bg: '#3a4f7a',
    paths: [
      F('M2.400 9.600h19.200v5H2.400ZM2.400 16h7.800v1.800h3.600V16h7.800v5.600H2.400Z'), S('M8.600 9.200V7.600h6.800v1.600', 1.8),
      T(poly([[5, 1.4], [8, 5.8], [2, 5.8]])), T(poly([[19, 5.8], [16, 1.4], [22, 1.4]])),
    ],
  },
  'l-amendments': {
    // an envelope with a coin coming out
    bg: '#5a3f86',
    paths: [
      F(circle(12, 5.4, 3.6)), F('M2.400 10.400L12 16.600l9.600-6.200v11.200H2.400Z'), TS('M2.800 21.200l6.400-6M21.200 21.200l-6.400-6', 1.4),
    ],
  },
  'l-degree': {
    bg: '#2a3f7a',
    paths: [
      F('M12 3.4L23.2 8.6 12 13.8 0.8 8.6Z'),
      F('M5.6 11.4v4.8c0 1.6 3 3.4 6.4 3.4s6.4-1.8 6.4-3.4v-4.8L12 14.4Z'),
      TS('M21 9.6v6.6', 1.6), T(circle(21, 17.2, 1.5)),
    ],
  },
  'l-literacy': {
    // a capital A on an open page: reading
    bg: '#245d7a',
    paths: [
      F('M10.200 2.400h3.600l4.600 12.200h-3.200l-.9-2.800H9.700l-.9 2.800H5.600ZM10.600 9h2.8L12 4.800Z'),
      F('M1.600 15.800c3.400-1.200 7-1 9.800 1.2V22c-2.800-1.700-6.400-2-9.800-1Z'),
      F('M22.400 15.800c-3.400-1.200-7-1-9.800 1.2V22c2.800-1.700 6.400-2 9.800-1Z'),
    ],
  },
  'l-ideb': {
    // a school: tower with a flag, two wings with a window each
    bg: '#2f6b45',
    paths: [
      F('M8.800 21.600V10.400L12 7.600l3.200 2.800v11.200h-1.700v-4.800h-3v4.800Z'),
      F('M1.800 21.600v-8.800h5.800v8.800ZM3.500 15v2.600h2.400V15Z'),
      F('M16.400 21.600v-8.800h5.800v8.800ZM18.100 15v2.600h2.400V15Z'),
      S('M12 8V2.200', 1.5), T('M12.600 1.800h5.200v3.400h-5.200Z'),
    ],
  },
  'l-child_literacy': {
    // a pencil and the line it writes
    bg: '#2f6b45',
    paths: [
      F(poly(rot([[-2.700, -6.200], [2.7, -6.200], [2.7, 5], [0, 9.8], [-2.700, 5]], 12.6, 9.800, 45))),
      T(poly(rot([[-2.700, -9.800], [2.7, -9.800], [2.7, -7.200], [-2.700, -7.200]], 12.6, 9.800, 45))),
      S('M3 21.200c2.200-2.200 3.800-2.200 5.200-.6s3 1.600 4.600 0 3-1.600 4.400 0 2.600 1.200 3.800.2', 1.8),
    ],
  },
  'l-full_time': {
    // a school bag with a clock on it
    bg: '#2f6b45',
    paths: [
      S('M8.400 5.400V4.200a3.600 2.600 0 0 1 7.200 0v1.200', 2), T(rrect(1.6, 12.4, 3, 7, 1.2) + rrect(19.4, 12.4, 3, 7, 1.2)),
      F(rrect(5.4, 5.2, 13.2, 17, 3.4) + circle(12, 14, 5)), S('M12 11v3.200l2.200 1.600', 1.6),
    ],
  },
  'l-mobile_5g': {
    // a mast and the waves it sends
    bg: '#245d92',
    paths: [
      F('M10.800 9.600h2.400L17 22h-2.600l-.8-2.800h-3.200L9.600 22H7ZM11 17h2l-1-3.600Z'), F(circle(12, 7, 2.2)),
      S('M7.600 11a6 6 0 0 1 0-8M16.400 11a6 6 0 0 0 0-8', 2), TS('M4.200 13.400a10 10 0 0 1 0-12.400M19.800 13.400a10 10 0 0 0 0-12.400', 1.8),
    ],
  },
  'l-internet': {
    bg: '#2a5a7a',
    paths: [S('M2.400 9.200a13.600 13.6 0 0 1 19.200 0', 2.6), S('M5.900 13a8.6 8.6 0 0 1 12.200 0', 2.6),
      S('M9.200 16.600a4 4 0 0 1 5.6 0', 2.6), F(circle(12, 20.4, 2))],
  },
  'l-sewage': {
    bg: '#2a6b6b',
    paths: [F('M2 3h11a4 4 0 0 1 4 4v5h-6V9H2Z'), F(rrect(9.8, 12, 8.4, 2.4, 0.6)),
      F('M14 15.6s-3.200 3-3.200 4.500a3.200 2.900 0 0 0 6.4 0c0-1.500-3.200-4.500-3.2-4.500Z')],
  },
  'l-sewage_treated': {
    // a drop that comes out clean: a tick in it, over the water of a tank
    bg: '#1f6b6b',
    paths: [
      F('M12 1.600S5.800 8 5.800 12a6.200 5.800 0 0 0 12.400 0C18.200 8 12 1.600 12 1.600Z'), D('M8.800 11.800l2.400 2.600 4.200-5', 2.2),
      S(WAVES(20.6), 2),
    ],
  },
  'l-water_loss': {
    // a pipe cracked in the middle, dripping
    bg: '#6b2f3a',
    paths: [
      F('M1.600 5h8.800l1.200 3-1.800 2 1.200 3H1.600Z'), F('M22.400 5h-9.200l1.200 3-1.800 2 1.200 3h8.600Z'),
      T(rrect(3.4, 3.4, 3, 11.2, 0.8) + rrect(17.6, 3.4, 3, 11.2, 0.8)), F('M12 15.200s-2.800 2.900-2.800 4.500a2.800 2.700 0 0 0 5.600 0c0-1.600-2.800-4.500-2.800-4.500Z'),
    ],
  },
  'l-commute': {
    bg: '#5a4a6e',
    paths: [
      F(rrect(3.6, 2, 16.8, 17, 3) + rrect(5.8, 5, 12.4, 6.4, 0.8) + circle(7.4, 15, 1.4) + circle(16.6, 15, 1.4)),
      F(rrect(5.2, 18.4, 3.4, 4, 0.8)), F(rrect(15.4, 18.4, 3.4, 4, 0.8)),
    ],
  },
  'l-beds': {
    bg: '#2f6b7a',
    paths: [
      F('M1.600 4.800h2.6v10h18.2v5.600h-2.400v-2.400H4.200v2.400H1.600Z'),
      F(circle(7.6, 11.2, 2.5)), F('M11 14v-3.800a1.600 1.6 0 0 1 1.6-1.6h5.8a4 4 0 0 1 4 4V14Z'),
    ],
  },
  'l-infant_mortality': {
    // an empty pram
    bg: '#7a2f38',
    paths: [
      F('M10.800 2.400a9 9 0 0 1 9 9h-9Z'), F('M2.400 12.800h17.4c0 3.600-2.800 6-6.400 6H8.800c-3.600 0-6.400-2.400-6.400-6Z'),
      S('M3 12.400L1.800 8.600', 2), T(circle(6.800, 20.600, 2)), T(circle(15.4, 20.600, 2)),
    ],
  },
  'l-doctors': {
    // a stethoscope
    bg: '#2f5f8a',
    paths: [
      S('M5.600 2.800H3.200V8a5 5 0 0 0 10 0V2.800h-2.400', 2.3), S('M8.200 13.200v3a5.300 5.300 0 0 0 10.600 0v-1.800', 2.3),
      F(circle(18.8, 11.200, 3.4) + circle(18.8, 11.200, 1.3)),
    ],
  },
  'l-dengue': {
    // a mosquito from above
    bg: '#8a6a14',
    paths: [
      T(ellipse(6.4, 10.6, 5.4, 2.2, 28)), T(ellipse(17.6, 10.6, 5.4, 2.2, -28)),
      F(circle(12, 6.200, 2.2)), F(ellipse(12, 14, 1.9, 6)), S('M12 5V1.200', 1.4),
      S('M10.600 11.600L6.200 16l-1.600 5.600M13.400 11.600l4.400 4.400 1.600 5.600M10.400 8L6.600 5.800 5.600 2.200M13.600 8l3.800-2.200 1-3.600', 1.4),
    ],
  },
  'l-violent_deaths': {
    // a lit candle
    bg: '#7a2f38',
    paths: [
      F(rrect(8.4, 10.2, 7.2, 9.4, 1)), F(rrect(4.4, 19.4, 15.2, 2.8, 1.2)),
      F('M12 1.400c2 2.500 2.900 3.700 2.900 5.200a2.900 2.900 0 0 1-5.800 0c0-1.500.9-2.700 2.900-5.200Z'), D('M10.6 12.600v5', 1.1),
    ],
  },
  'l-undetermined_deaths': {
    // a question mark
    bg: '#564a7c',
    paths: [S('M7.2 8.200a4.900 4.900 0 1 1 7.500 4.100c-1.900 1.200-2.700 2.100-2.700 4', 2.6), F(circle(12, 20.4, 1.7))],
  },
  'l-transport_deaths': {
    // a car and the star of a crash
    bg: '#7a2f38',
    paths: [
      F('M1 17.800v-4.200c0-1.100.7-1.900 1.800-2.100l2.100-.4 2.300-3.700c.5-.8 1.200-1.200 2.100-1.200h3.400c.8 0 1.500.3 2 .9l3.300 4.100V17.800Z' + 'M7.300 11h3V8.200H9.500c-.4 0-.7.2-.9.500Z' + 'M11.900 11h3.700l-2-2.500c-.2-.2-.4-.3-.7-.3h-1Z'),
      F(circle(5.6, 18.2, 2.6)), F(circle(14, 18.2, 2.6)), S('M20.400 11.200l2-2.200M20.800 14.400h2.400M20.400 17.600l2 2.200', 2),
    ],
  },
  'l-prison_crowding': {
    // a padlock
    bg: '#5a4a52',
    paths: [S('M7.400 11V7.600a4.600 4.600 0 0 1 9.200 0V11', 2.6), F(rrect(3.8, 10.4, 16.4, 11.4, 2) + circle(12, 15, 1.9) + 'M11.200 16.200h1.600v3.200h-1.600Z')],
  },
  'l-president': {
    // a rosette with a star
    bg: '#5b3f7d',
    paths: [
      T('M7.600 13.400L5.400 22l4-1.800 2.200 2.200 1-7Z'), T('M16.400 13.400L18.600 22l-4-1.800-2.200 2.200-1-7Z'),
      F(circle(12, 8.8, 7.2) + poly(Array.from({ length: 10 }, (_, i) => {
        const a = (i * 36 - 90) * Math.PI / 180, r = i % 2 ? 1.7 : 4.2;
        return [12 + r * Math.cos(a), 8.8 + r * Math.sin(a)];
      }))),
    ],
  },
  'l-turnout': {
    // a voter and a tick
    bg: '#5b3f7d',
    paths: [F(circle(8.4, 7, 4.2)), F('M1.400 21.200v-1.600a7 7 0 0 1 14 0v1.600Z'), S('M14.800 8.800l2.600 2.800 5-6', 2.4)],
  },
  'l-governor': {
    // a palace with columns under a flag
    bg: '#5b3f7d',
    paths: [
      F('M12 6L22 11.400v1.800H2v-1.800Z'), F('M4 14.600h2.800v5H4ZM10.600 14.600h2.800v5h-2.800ZM17.200 14.600H20v5h-2.800Z'), F('M2 20.600h20v1.800H2Z'),
      S('M12 6V1.400', 1.4), T('M12.400 1.400h5l-1.400 1.500 1.400 1.500h-5Z'),
    ],
  },
  'l-deputies': {
    // a half circle of seats
    bg: '#5b3f7d',
    paths: [
      F([0, 30, 60, 90, 120, 150, 180].map((a) => circle(12 - 9.4 * Math.cos(a * Math.PI / 180), 17 - 9.4 * Math.sin(a * Math.PI / 180), 1.9)).join('')),
      T([0, 45, 90, 135, 180].map((a) => circle(12 - 4.6 * Math.cos(a * Math.PI / 180), 17 - 4.6 * Math.sin(a * Math.PI / 180), 1.6)).join('')),
      F('M2 20.600h20v1.600H2Z'),
    ],
  },
  'l-gov_votes': {
    // two speech marks, one answering the other with a tick
    bg: '#5b3f7d',
    paths: [
      T('M2 3.600h12.400v8.400H7.200L4 15v-3H2Z'),
      F('M9.600 9.200H22v8.600h-2v3.200l-3.400-3.200H9.600Z' + 'M12.300 13.300l2.500 2.800 5-5-1.100-1.100-3.800 3.800-1.400-1.600Z'),
    ],
  },
  'l-religion': {
    bg: '#8a5418',
    paths: [F(FLAME), T('M12.3 12c.5 2 2.800 2.800 2.800 5a2.8 2.8 0 0 1-5.600 0c0-1.700 1.700-2.900 2.800-5Z'), S(RAYS(12, 11, 9, 11, [188, 215, 325, 352]), 1.6)],
  },
  'l-biome': {
    // one broad leaf
    bg: '#3f6a34',
    paths: [F('M21.6 2.400C22.600 13 16.400 21 6.600 19 3.600 9.600 10.600 2.600 21.6 2.400Z'),
      D('M4 21.400L16.400 8M9 16l-.6-5M12.4 12.4l-.4-4.600M9 16l5.400-.2M12.4 12.4l4.8-.4', 1.4), S('M2.400 22L7 17.400', 2.4)],
  },
  'l-temperature': {
    // a thermometer
    bg: '#8c3a5c',
    paths: [
      F('M12 1.600a3.400 3.400 0 0 1 3.400 3.400v8.600a5.200 5.200 0 1 1-6.800 0V5A3.400 3.400 0 0 1 12 1.600Z'),
      D(circle(12, 17.4, 2.2), 1.6), D('M12 15V7', 1.8), TS('M18.400 5h3M18.400 8.600h3M18.400 12.200h3', 1.6),
    ],
  },
  'l-rain': {
    // a cloud and drops
    bg: '#2a6a86',
    paths: [
      F('M6.600 13.400a4.400 4.400 0 0 1-.4-8.780 6 6 0 0 1 11.200-.4 4.700 4.700 0 0 1 .2 9.180Z'),
      TS('M7.400 16.200l-1.800 5M12.400 16.200l-1.800 5M17.400 16.200l-1.800 5', 2),
    ],
  },
  'l-natural': { bg: '#2e6b3a', paths: TREE },
  'l-farmland': {
    bg: '#7a6a14',
    paths: [
      T(circle(12, 6.4, 3.6)),
      F('M2 12.600c6.6-2 13.400-2 20 0V22H2Z' + 'M10.700 12.400h2.6L18 22h-3.400Z' + 'M7.200 12.600l1.800-.200L5.400 22H2v-1.400Z' + 'M16.800 12.600l-1.8-.200L18.600 22H22v-1.400Z'),
    ],
  },
  'l-loss': {
    bg: '#7a3a2a',
    paths: [
      F('M6 9v9.400L2.400 22h6l1.600-2 2 2 2-2 1.600 2h6L18 18.400V9Z'), F(ellipse(12, 9, 6, 2.8)),
      D(ellipse(12, 9, 3, 1.3), 1.1), TS('M14 2l6 4M19.600 2.400l-5.200 3.200', 2),
    ],
  },
  'l-clearing': {
    // an axe before a tree
    bg: '#7a3a2a',
    paths: [
      T('M15.600 1.600l4 6h-2l3.600 5.600h-2.200l3.200 5.200h-5.200V22h-2.800v-3.600h-4.600l3-5.200h-1.800l3.200-5.600h-2Z'),
      S('M10.600 8.400L4.600 21.400', 2.4), F('M6.400 4.800l7.4 3.400-2 4.300-4.300-2c-2 .5-3.800 0-5.300-1.300 1.900-.6 3.300-2 4.200-4.400Z'),
    ],
  },
  'l-fires': {
    bg: '#9a3414',
    paths: [F(FLAME + 'M12.200 11.600c.6 2.2 3 3 3 5.400a3.2 3.2 0 0 1-6.4 0c0-1.800 2-3.200 3.4-5.400Z'), TS('M2 22.400h20', 2)],
  },
  'l-royalties': {
    // a pickaxe over a coin
    bg: '#6b4a1c',
    paths: [
      T(circle(17.4, 17.2, 4.8) + circle(17.4, 17.2, 2.2)), S('M14.200 8.600L3.400 20.600', 2.6),
      F('M4.600 4.400C10 1.800 17.400 4 20.800 12.200c-2.800-3.600-5.800-5.400-8.800-6-2.600-.6-5-.8-7.400-1.800Z'),
    ],
  },
  'l-garimpo': {
    // a gold pan with grains in it, over water
    bg: '#7a5a1c',
    paths: [
      F('M1.800 7.400h20.400l-4 8.200H5.800Z'), D('M5.400 9.600h13.200', 1.4), F(circle(8.6, 4.4, 1.5) + circle(13, 3, 1.5) + circle(16.4, 5, 1.2)), S(WAVES(19.8), 2),
    ],
  },

  'l-federal_money': {
    // a domed building with a coin coming down from it
    bg: '#2c5a7a',
    paths: [
      F('M12 1.600c3 0 5 2 5.200 4.600H6.800C7 3.600 9 1.600 12 1.600Z' + 'M3 7.400h18v2.200H3Z'), T('M5 10.600h2.400v4H5ZM10.800 10.600h2.400v2h-2.400ZM16.600 10.600H19v4h-2.400Z'),
      F(circle(12, 18, 4.400) + circle(12, 18, 2)), S('M2.600 15.800h4M17.400 15.800h4', 1.6),
    ],
  },
  'l-fiscal_return': {
    // a coin going out and a coin coming back
    bg: '#4a4a7a',
    paths: [F(circle(6, 6.600, 3.600)), T(circle(18, 17.400, 3.600)), S('M11.600 6.600h9M17.400 3.200l3.400 3.400-3.400 3.400', 2), S('M12.400 17.400h-9M6.600 14l-3.400 3.400 3.400 3.400', 2)],
  },
  'l-exports': {
    // a container ship
    bg: '#1c6a6a',
    paths: [
      F('M1.800 13.600h20.400l-2.800 5.800H4.800Z'), T('M4.600 8.600h4v4.200h-4ZM9.400 8.600h4v4.200h-4ZM9.400 3.800h4V8h-4Z'), F('M15.600 5.200h4v7.600h-4Z'), D('M16.600 7.400h2', 1.2), S(WAVES(21.6), 1.6),
    ],
  },
  'l-poverty': {
    // an empty bowl under a coin
    bg: '#5a3a6a',
    paths: [T(circle(12, 5.400, 3.400) + circle(12, 5.400, 1.400)), F('M2 11.600h20c0 4.600-2.600 7.600-6 8.800v1.400H8v-1.400c-3.400-1.200-6-4.200-6-8.800Z'), D('M5 14h14', 1.2)],
  },
  'l-bolsa_jobs': {
    // a pair of scales: a family on one side, a briefcase on the other
    bg: '#2e5f6b',
    paths: [S('M12 2.400v18M7 21h10M3.600 6.400h16.800', 2), F(circle(5.600, 10.400, 1.700) + 'M2.600 17.200v-1.800a3 3 0 0 1 6 0v1.800Z'), T('M14.800 11.400h7.200v5.800h-7.200ZM16.800 9.400h3.200v2h-3.200Z')],
  },
  'l-bpc': {
    // a person with a walking stick, beside a coin
    bg: '#5a4a7a',
    paths: [F(circle(8.400, 4.600, 2.800) + 'M4.400 21.800v-8.400a4 4.400 0 0 1 8 0v8.400Z'), S('M15.600 21.800v-9a1.900 1.900 0 0 1 3.800 0', 1.8), T(circle(18.600, 5.400, 3))],
  },
  'l-pe_de_meia': {
    // a sock with a coin going in
    bg: '#1f6a5a',
    paths: [F('M8 8h7.600v7.200l-5.400 5.400a3.800 3.800 0 0 1-5.400-5.400L8 12Z'), T('M7.400 5.600h8.800v2.800H7.400Z'), T(circle(18.800, 4.200, 2.600))],
  },
  'l-mcmv': {
    // two small houses of the same design
    bg: '#8a5a1c',
    paths: [F('M1.600 12.600L7 7.400l5.400 5.200v8.600H1.600Z'), T('M12.800 9.200L17.600 4.800l4.800 4.400v12H13.800v-9.200Z'), D('M5.600 21v-4.600h2.800V21M17 21v-4.600h2.600V21', 1.3)],
  },
  'l-mcmv_pending': {
    // a house still inside its scaffolding
    bg: '#7a4a6a',
    paths: [F('M5.600 11.400L12 5.600l6.400 5.800v9.800H5.600Z'), D('M10 21v-5.600h4V21', 1.4), S('M2.600 3v18.800M21.400 3v18.800M2.600 8.600h5M16.400 8.600h5M2.600 15h2.600M18.800 15h2.600', 1.7)],
  },
  'l-unemployment': {
    // a briefcase with an empty circle over it
    bg: '#7a3434',
    paths: [F('M2 8.400h15.600v11.400H2Z'), S('M6.800 8V5.400h6V8', 2), D('M2 13h15.600', 1.4), T(circle(18, 16.400, 4.600) + circle(18, 16.400, 2.200))],
  },
  'l-schools_offline': {
    // a schoolhouse under a struck-out signal
    bg: '#34507a',
    paths: [F('M3 21.400v-7.800l9-4.600 9 4.600v7.800Z'), D('M10 21.400v-4.800h4v4.800', 1.4), S('M7.400 5.800a7 7 0 0 1 9.200 0', 1.9), S('M7 1.800l10 7', 1.9)],
  },
  'l-favela': {
    // small houses stacked up a hillside
    bg: '#8a4a2c',
    paths: [F('M1.600 15.600h6.800v6H1.600ZM9 11.600h6.400v10H9Z'), T('M16 6.800h6.400v14.800H16ZM5.200 9.800h3.200v5.200H5.200Z'), D('M4 18h2M11 14.400h2.200M11 18h2.200M18 10h2.200M18 14h2.200M18 18h2.200', 1.4)],
  },
  'l-approval': {
    // a thumb up
    bg: '#2c5a72',
    paths: [T('M2.600 10.800h4v10.400h-4Z'), F('M7.800 11l4.200-8.600c2 0 3 1.200 2.600 3.200l-.8 3.800h5.400c1.600 0 2.600 1.200 2.200 2.800l-1.800 7.200c-.4 1.200-1.200 1.800-2.400 1.800H7.800Z')],
  },
  'l-floods': {
    // a house standing in the water
    bg: '#1f5a78',
    paths: [F('M5.400 9.200L12 3.200l6.600 6v5.400H5.400Z'), S(WAVES(17.4), 1.9), S(WAVES(21.2), 1.9)],
  },
  'l-quilombola': {
    // a drum
    bg: '#7a3f1c',
    paths: [F('M4.400 6.400h15.200l-2 15H6.400Z'), T('M12 2.800c4.600 0 8 1.400 8 3.400s-3.400 3.400-8 3.400-8-1.400-8-3.400 3.400-3.400 8-3.400Z'), D('M6 11l3 9M12 11.400v9.400M18 11l-3 9', 1.3)],
  },
  'l-foreigners': {
    // a suitcase with a globe on it
    bg: '#2a6470',
    paths: [S('M8.400 7V4.600a1.600 1.600 0 0 1 1.600-1.600h4a1.600 1.600 0 0 1 1.600 1.600V7', 2.2), F(rrect(2.6, 6.8, 18.8, 14.4, 2.4) + circle(12, 14, 4.6)), S('M7.600 14h8.800M12 9.600c-2.400 2.600-2.400 6.200 0 8.800M12 9.600c2.400 2.600 2.400 6.200 0 8.800', 1.3)],
  },
  'l-rural_credit': {
    // a coin with a sprout growing out of it
    bg: '#4a6a24',
    paths: [F(circle(12, 16.4, 5.800) + circle(12, 16.4, 2.200)), S('M12 10.600V6.400', 2), T('M12 7c0-3 2.200-4.800 6.200-4.800C18.200 5.400 16 7 12 7Z'), T('M12 9c0-2.400-1.900-4-5.400-4C6.600 7.600 8.400 9 12 9Z')],
  },
  'l-dropout': {
    // a schoolbook and an arrow leaving it
    bg: '#7a3a34',
    paths: [F('M2.400 4.400h10.400v15.200H2.400Z'), D('M5 8.400h5.200M5 11.600h5.200M5 14.800h3', 1.3), S('M14.600 12h6M18 8.800l3.200 3.200-3.200 3.200', 2.2)],
  },
  'l-crashes': {
    // a road going to the horizon under a warning triangle
    bg: '#7a5a1c',
    paths: [T('M8.600 12.400h6.800L20.800 22H3.200Z'), D('M12 14v1.800M12 18v2.600', 1.6), F('M12 1.600l6.400 10H5.600Z'), D('M12 5v3M12 9.400v.8', 1.6)],
  },
  'l-women_violence': {
    // the Venus symbol, inside a ribbon loop
    bg: '#5d3a78',
    paths: [S(circle(12, 8.4, 5.600), 2.6), S('M12 14v8M8.200 18.400h7.600', 2.6)],
  },
  'l-outages': {
    // a light bulb struck through
    bg: '#44505e',
    paths: [F('M12 2.200a6.600 6.600 0 0 0-3.800 12c.8.600 1.200 1.400 1.200 2.400h5.200c0-1 .4-1.800 1.200-2.400a6.600 6.600 0 0 0-3.800-12Z'), T('M9.400 17.800h5.200v3H9.400Z'), S('M3.400 3.400l17.200 17.200', 2)],
  },
  'l-future_heat': {
    // a sun over a rising line
    bg: '#9a3a1a',
    paths: [F(circle(8, 8, 3.800)), S('M8 1.400v1.400M1.400 8h1.400M3.400 3.400l1 1M12.600 3.400l-1 1M3.400 12.600l1-1', 1.6), S('M2.400 21.400l6-3.400 4 1.600 8-9.200M15.400 9.600l5.400.400.400 5.200', 2.2)],
  },
  'l-future_rain': {
    // a cloud between an up and a down arrow
    bg: '#2a5a8a',
    paths: [F('M6.600 11.800a4 4 0 0 1 .2-8 5.200 5.200 0 0 1 9.800-.4 4.200 4.200 0 0 1 .8 8.400Z'), S('M7.400 21.600v-6.400M4.800 17.400l2.600-2.600 2.600 2.600', 2), T('M15.600 14.800h2v3.600h2.400l-3.400 3.800-3.400-3.800h2.400Z')],
  },
  'l-defence': {
    // a shield with a border line across it
    bg: '#4e5a2e',
    paths: [F('M12 1.600l8.600 3v6.600c0 5.400-3.400 9.200-8.600 11.200-5.200-2-8.600-5.800-8.600-11.200V4.600Z'), D('M5 14.600l3-2 3 2 3-2.600 5 2.200', 1.4), D('M12 5.200l1 2.200 2.400.2-1.800 1.600.600 2.300L12 10.300l-2.200 1.200.6-2.300-1.800-1.600 2.400-.2Z', 1)],
  },

  // ---- districts (districts.json catalog `icon` ids)
  'd-campus': {
    bg: '#2c5a9a',
    paths: [
      T('M6.2 10.6v4.6c3.6 2.6 8 2.6 11.6 0v-4.6L12 13.4Z'), F('M12 3.2L22.8 8.4 12 13.6 1.2 8.4Z'),
      S('M20.6 9.4v6.2', 1.6), F(circle(20.6, 16.6, 1.4)), D('M6.8 8.4L12 6l5.2 2.4', 1),
    ],
  },
  'd-industry': {
    bg: '#8a4424',
    paths: [
      T(circle(18.2, 3.4, 1.9)), T(circle(14.8, 2.4, 1.3)),
      F('M1.6 22V11.4l5.2 3.4v-3.4l5.2 3.4v-3.4l5.2 3.4V6h4.2v16Z' +
        'M3.8 17.2h2.6v2.4H3.8Z' + 'M9 17.2h2.6v2.4H9Z' + 'M14.2 17.2h2.6v2.4h-2.6Z'),
    ],
  },
  'd-commerce': {
    bg: '#8a6a14',
    paths: [
      F('M4 3h16l2.400 6.400a2.600 2.600 0 0 1-5.200 0 2.600 2.600 0 0 1-5.200 0 2.600 2.600 0 0 1-5.200 0 2.600 2.6 0 0 1-5.200 0Z'),
      F('M4 13.400h16V22H4Z' + 'M6.400 14.600h5V18h-5Z' + 'M13.600 14.600h4V22h-4Z'),
    ],
  },
  'd-business': {
    bg: '#3a4a7a',
    paths: [
      F('M3 6.400h9V22H3Z' + 'M5 9h2v2H5Z' + 'M8 9h2v2H8Z' + 'M5 13h2v2H5Z' + 'M8 13h2v2H8Z' + 'M5 17h2v2H5Z' + 'M8 17h2v2H8Z'),
      T('M13.200 2.400h7.8V22h-7.8Z'), D('M15 6h4M15 9.500h4M15 13h4M15 16.500h4', 1),
    ],
  },
  'd-logistics': {
    bg: '#4a5a6a',
    paths: [
      F(rrect(1.2, 5.4, 13.4, 11, 1)), F('M15.800 9h3.8l3.2 4v3.400h-7Z' + 'M17.200 10.400h2l1.6 2.2h-3.6Z'),
      F(circle(6, 18.2, 2.7) + circle(6, 18.2, 1)), F(circle(18, 18.2, 2.7) + circle(18, 18.2, 1)),
    ],
  },
  'd-harbor': {
    bg: '#1f5f86',
    paths: [
      T('M4.6 8.8h4.2v4.6H4.6Z' + 'M9.4 8.8h4.2v4.6H9.4Z' + 'M7 4.6h4.2v3.8H7Z'),
      F('M15 6.4h4.2v7.2H15Z' + 'M16 7.6h2.2v1.8H16Z'),
      F('M1.4 13.6h21.2l-3 5.4H4.4Z'), S(WAVES(21.6), 1.6),
    ],
  },
  'd-airfield': {
    bg: '#3a5a86',
    paths: [F(poly(rot([[0, -10.4], [1.7, -8.8], [1.7, -3], [10, 2], [10, 4.6], [1.7, 2], [1.5, 6.6], [4.4, 8.8], [4.4, 10.8],
      [0, 9.6], [-4.4, 10.8], [-4.4, 8.8], [-1.5, 6.6], [-1.7, 2], [-10, 4.6], [-10, 2], [-1.7, -3], [-1.7, -8.8]], 12, 12, 45)))],
  },
  'd-culture': {
    bg: '#5e3480',
    paths: [
      T('M1.8 19.4h20.4v2.6H1.8Z'), F('M1.6 2.2h20.8v3.2H1.6Z'),
      F('M2.4 5.4h5.8c-.8 5-2.4 9.6-1.4 14H2.4Z'), F('M21.6 5.4h-5.8c.8 5 2.4 9.6 1.4 14h4.4Z'),
      F(star(12, 12.4, 3.8, 0.45)),
    ],
  },
  'd-leisure': {
    bg: '#1f7a86',
    paths: [
      F('M2 11.600C2.600 6 6.800 2.600 12 2.600s9.400 3.400 10 9a3.400 3.4 0 0 0-5 0 3.400 3.4 0 0 0-5 0 3.400 3.4 0 0 0-5 0 3.400 3.4 0 0 0-5 0Z'),
      S('M12 11V21', 2), T('M3 22.600c3-3 15-3 18 0Z'),
    ],
  },
  'd-sanctuary': {
    bg: '#8a5418',
    paths: [
      F('M12 1.600L22.600 8.400H1.400Z'), F('M4 9.600h2.8v9H4Z'), F('M17.200 9.600H20v9h-2.8Z'), F(rrect(1.6, 19.4, 20.8, 3, 0.6)),
      F('M12.400 9.800c.3 2 2.8 3 2.8 5.400a3.2 3.2 0 0 1-6.4 0c0-2 2.400-3 3.600-5.4Z'),
    ],
  },
  'd-garrison': {
    bg: '#4e5a2e',
    paths: [
      T('M13.4 21.8l5.2-9 4.2 9Z'), F('M1.4 21.8L10.4 6.6l9 15.2Z' + 'M10.4 13.4l-3.2 8.4h6.4Z'),
      S('M10.4 6.8V1.4', 1.6), F('M10.4 1.4h6.6l-1.6 1.8 1.6 1.8h-6.6Z'),
    ],
  },
  'd-civic': {
    bg: '#4e5a6a',
    paths: [
      F(poly([[12, 1.8], [22.6, 8.4], [1.4, 8.4]])),
      F('M3.4 9.6h3v8.6h-3Z' + 'M10.500 9.6h3v8.6h-3Z' + 'M17.600 9.6h3v8.6h-3Z'),
      F(rrect(1.6, 19.2, 20.8, 3.2, 0.6)),
    ],
  },
  'd-health': {
    bg: '#8a2f3a',
    paths: [F(HEART), D('M3 11.400h5l1.8-3.400 3.200 7 2-3.600h6', 2)],
  },
  'd-agro': {
    bg: '#6a7a1e',
    paths: [
      F('M2 11l6-5.400 6 5.400V22H2Z' + 'M6 15h4v7H6Z'),
      F('M15.200 6.400a3.400 3.400 0 0 1 6.8 0V22h-6.8Z'), D('M15.200 10h6.8M15.200 14h6.8M15.200 18h6.8', 1),
    ],
  },
  'd-mine': {
    bg: '#5a4a44',
    paths: [
      S('M13.6 8.4L4 20.4', 2.6), F('M4.8 5.2c5-3.6 11.2-2.8 15.4 1.2 1.8 1.8 2.6 4.2 2.4 6.6l-2.2-.6c-.6-3.6-3.4-6.2-6.6-6.6-3-.6-6-.4-9-.6Z'),
      T('M12.4 21.8l2.8-5.6 4.4-1.2 3 4-1.4 2.8Z'),
    ],
  },
  'd-utilities': { bg: '#22706e', paths: PYLON },
  'd-homes': {
    bg: '#6b4a2f',
    paths: [
      F('M8 4.400L15.400 11h-1.8v10.4H10V16H6v5.4H2.400V11H.6Z'),
      T('M17 8.600l6.400 5.800h-1.6v7h-6.6v-10l-1-1Z'),
    ],
  },

  // ---- resources: farm and herd
  'r-soy': {
    bg: '#5a7a22',
    paths: [F('M2.600 18.400C3 9.400 10 3 21.400 2.600 21 13.600 14 21 4.600 21.400Z'), D(dots([[8, 16], [12, 12], [16, 8]], 2.6), 1.3),
      S('M2 22l3-3', 2)],
  },
  'r-corn': {
    bg: '#8a6a10',
    paths: [F('M12 1.600c3.6 2 5 6.4 5 10.4s-2 8-5 8-5-4-5-8 1.4-8.400 5-10.400Z'),
      D('M12 3v16M8 8h8M7.400 12h9.2M8 16h8', 1.1),
      T('M11.6 22.600C5 21.600 3 15 3.400 9.600c3.200 2.6 7 6.6 8.2 13Z'), T('M12.4 22.600c6.600-1 8.6-7.6 8.2-13-3.200 2.6-7 6.600-8.200 13Z')],
  },
  'r-sugarcane': {
    bg: '#3f6a2a',
    paths: [S('M6.400 22L8.400 4M13 22V8M19.600 22L17.200 5', 3), D('M5.600 17h3M6.400 12h3M11.400 17h3.200M11.400 12.500h3.200M17.600 16.5h3M17 11h3', 1.4),
      T(LEAF(8.4, 4.4, 0.8, -150)), T(LEAF(13, 8.4, 0.75, -60)), T(LEAF(17.2, 5.4, 0.7, -20))],
  },
  'r-rice': {
    bg: '#7a6a1e',
    paths: [S('M5 22C6 12 9 5 16 4.400', 1.8),
      F([[17.4, 5.4, 40], [13.4, 7.4, 75], [19, 9.6, 65], [11, 11, 85], [15.6, 11.4, 70], [18.4, 14.6, 80], [13, 15, 75]]
        .map(([x, y, a]) => ellipse(x, y, 2.6, 1.3, a)).join('')),
      T(LEAF(5.4, 19, 1.2, -20))],
  },
  'r-cassava': {
    // three fat tubers hanging from one stem
    bg: '#7a4a24',
    paths: [
      F(ellipse(5.8, 15.6, 2.9, 7.2, 36)), F(ellipse(12, 16, 2.9, 7.4, 0)), F(ellipse(18.2, 15.6, 2.9, 7.2, -36)),
      S('M12 10V2', 2.6), T(LEAF(12, 5.4, 0.8, -165)), T(LEAF(12, 5.4, 0.8, -15)),
      D('M4.400 15.400l2.8 1.600M10.600 15h2.8M10.600 19h2.8M16.800 17l2.800-1.600', 1),
    ],
  },
  'r-wheat': {
    bg: '#8a6a1e',
    paths: [S('M12 22L6 6M12 22V5M12 22l6-16', 1.6),
      F([[6, 6, 70], [12, 4.6, 90], [18, 6, 110]].map(([x, y, a]) => ellipse(x, y, 4, 2.2, a)).join('')),
      T(ellipse(8.6, 11, 3, 1.4, 45) + ellipse(15.4, 11, 3, 1.4, 135)), F(rrect(8.6, 15.6, 6.8, 2.8, 1))],
  },
  'r-cattle': {
    bg: '#6b3a24',
    paths: [
      S('M7.400 8C3.600 8 2 5.800 2.200 2.600M16.600 8c3.800 0 5.400-2.200 5.200-5.4', 2.4),
      F('M7 6.600h10c1 4-.2 8-1.400 10.400H8.400C7.200 14.600 6 10.600 7 6.600Z' + circle(9.6, 10.6, 1.1) + circle(14.4, 10.6, 1.1)),
      F(ellipse(5, 10.6, 2.8, 1.4, 20)), F(ellipse(19, 10.6, 2.8, 1.4, -20)),
      F(rrect(7.2, 15.6, 9.6, 6.4, 3.2) + circle(10, 18.8, 1) + circle(14, 18.8, 1)),
    ],
  },
  'r-pigs': {
    bg: '#8a3a5a',
    paths: [
      F(circle(12, 13, 8.4) + circle(8.6, 10.4, 1.2) + circle(15.4, 10.4, 1.2) + ellipse(12, 15.6, 4.4, 3.2)),
      F(ellipse(12, 15.6, 3.6, 2.5) + circle(10.6, 15.6, 0.9) + circle(13.4, 15.6, 0.9)),
      F('M3.600 9L3 2.400l6.8 2.800Z'), F('M20.4 9L21 2.400l-6.8 2.800Z'),
    ],
  },
  'r-poultry': {
    bg: '#8a5a24',
    paths: [
      F('M14 4.600a3.800 3.8 0 0 1 4 3.8V10c0 5.600-3 9-7.4 9S3 15.6 2 7.400c3 3 6 4 8.200 3.4C10.200 7 11.6 4.6 14 4.6Z' + circle(14.8, 8, 1)),
      F('M13 4.800c-.6-2 .8-3.200 2-2 .6-1.400 2.800-1 2.6.8 1.400 0 1.6 2 .2 2.8-1-1.200-3-2-4.8-1.6Z'),
      F(poly([[17.6, 7.6], [22.4, 9.4], [17.6, 11]])), S('M9 18.600V22M13 18.600V22', 1.8),
    ],
  },
  'r-buffalo': {
    bg: '#3a3a44',
    paths: [
      S('M8.6 7.400C3.200 5.600 1.400 9.4 2 13.600c.2 1.600 1.400 2.400 2.800 2M15.400 7.400c5.400-1.800 7.2 2 6.600 6.200-.2 1.6-1.4 2.4-2.8 2', 2.8),
      F('M8 5.600h8c1 4.400 0 9-1 12H9c-1-3-2-7.6-1-12Z' + circle(10, 10.8, 1.1) + circle(14, 10.8, 1.1)),
      F(rrect(8, 16, 8, 6, 3) + circle(10.4, 19, 0.9) + circle(13.6, 19, 0.9)),
    ],
  },
  'r-coffee_arabica': {
    bg: '#5a3220',
    paths: [
      F(ellipse(8, 9, 5, 7, -30)), F(ellipse(16, 15, 5, 7, -30)),
      D('M11.2 3.6C6.6 6 11.6 11.4 4.8 14.4M19.2 9.6c-4.6 2.4.4 7.8-6.4 10.8', 1.8),
    ],
  },
  'r-coffee_canephora': {
    // conilon / robusta: a cluster of round cherries under two leaves
    bg: '#8a2a24',
    paths: [
      F(dots([[7.6, 12.4], [16.4, 12.4], [12, 14.4], [8.6, 18.4], [15.4, 18.4]], 3.3)),
      S('M12 2v9', 2), T(LEAF(12, 6, 1, -160)), T(LEAF(12, 6, 1, -20)),
    ],
  },
  'r-cocoa': {
    bg: '#6a3a18',
    paths: [F('M18.4 4.6c2.4 2.4 1.200 8.800-3.200 13.2S5.600 22.600 3 22c-.6-2.600-.2-7.800 4.200-12.2S16 2.200 18.4 4.600Z'),
      D('M17.400 6C12 9 7 15 4.400 20.600M13.6 5.400C10 8 6 13 4.600 17.400M19 9c-2 5-7 10-11.6 11.6', 1.3), S('M18 5l3.600-3', 2.2)],
  },
  'r-orange': {
    // a half fruit: rind and segments
    bg: '#a45a0e',
    paths: [
      F(circle(12, 12, 10.4) + circle(12, 12, 8.2)),
      F([0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
        const p = (r, d) => `${f(12 + r * Math.cos((d * Math.PI) / 180))} ${f(12 + r * Math.sin((d * Math.PI) / 180))}`;
        return `M${p(1.6, k * 45 + 22)}L${p(6.8, k * 45 + 6)}A6.8 6.8 0 0 1 ${p(6.8, k * 45 + 38)}Z`;
      }).join('')),
    ],
  },
  'r-cotton': {
    bg: '#4a5a72',
    paths: [
      F(circle(12, 6.6, 4.6)), F(circle(6.8, 11.6, 4.6)), F(circle(17.2, 11.6, 4.6)), F(circle(12, 12, 4)),
      T('M12 22.4l-6-7 4 .8 2-1.6 2 1.6 4-.8Z'), D('M12 7v5l-4 2.4M12 12l4 2.4', 1),
    ],
  },
  'r-grapes': {
    bg: '#5a2a6a',
    paths: [F(dots([[7, 8.6], [12, 8.6], [17, 8.6], [9.5, 13], [14.5, 13], [12, 17.4], [12, 21]], 2.55)),
      S('M12 6V2', 2), T(LEAF(12.6, 3.8, 0.85, -12))],
  },
  'r-apple': {
    bg: '#8a1e24',
    paths: [F('M12 7.400c2.400-2 8.4-1.600 9 4.600.4 5-3 10.400-5.600 10.4-1.400 0-2-.8-3.4-.8s-2 .8-3.4.8C6 22.400 2.6 17 3 12c.6-6.200 6.600-6.6 9-4.600Z'),
      S('M12 7.400c0-2.400.6-4 2-5.4', 1.8), T(LEAF(12.4, 4.8, 0.75, -160))],
  },
  'r-acai': {
    // drooping strands of dark berries under palm fronds
    bg: '#46205e',
    paths: [
      F(LEAF(12, 6, 1.1, -170)), F(LEAF(12, 6, 1.1, -10)), F(LEAF(12, 6, 0.55, -90)),
      S('M12 6C8 8 6.400 11 6 14M12 6v8M12 6c4 2 5.600 5 6 8', 1.4),
      F(dots([[5.6, 13], [6.4, 16.6], [5.2, 20], [12, 13], [11, 16.8], [13, 19.2], [18.4, 13], [17.6, 16.6], [18.8, 20]], 2.1)),
    ],
  },
  'r-pepper': {
    bg: '#3a5a2a',
    paths: [
      S('M7.600 3v5M16.4 3v7M2 3h20', 1.6),
      F(dots([[6.4, 9], [8.8, 11.4], [6.4, 13.8], [8.8, 16.2], [6.6, 18.8], [15.2, 11.2], [17.6, 13.6], [15.2, 16], [17.6, 18.4], [15.6, 20.8]], 2)),
    ],
  },
  'r-tobacco': {
    bg: '#6a5a22',
    paths: [F('M12 1.600c6 3.4 8.4 8.800 6.6 14C17.400 19 14.400 20 12 20s-5.4-1-6.6-4.400C3.600 10.400 6 5 12 1.600Z'),
      D('M12 4v15M12 9L8 6.800M12 9l4-2.2M12 13.400L6.800 11M12 13.400L17.200 11', 1.2), S('M12 19v3.600', 2)],
  },

  // ---- resources: energy
  'r-hydro': { bg: '#1f5f86', paths: [F(DROP + BOLT(0, 1.4, 0.95)), D('M7.6 13.4a5 5 0 0 0 1.6 4.6', 1.1)] },
  'r-wind': {
    bg: '#2a6b8a',
    paths: [
      T('M11 12h2l1.400 10.400H9.6Z'),
      F([0, 120, 240].map((a) => poly(rot([[0, -0.6], [-2.4, -4.2], [-0.8, -9.2], [1, -8.8], [2, -1.8]], 12, 9.6, a))).join('')),
      F(circle(12, 9.6, 2.1)),
    ],
  },
  'r-solar': {
    bg: '#9a6410',
    paths: [
      F(circle(12, 6, 3.4)), S(RAYS(12, 6, 5, 6.6, [180, 225, 270, 315, 360]), 1.6),
      F('M5.400 12.400h13.200L22.4 21H1.6Z'), D('M9.400 12.600L7.800 20.800M14.6 12.600l1.6 8.2M3.6 16.6h16.8', 1.2), TS('M12 21v2', 2),
    ],
  },
  'r-thermal': {
    bg: '#8a4a10',
    paths: [
      F('M3 22l1.800-13h4.4L11 22Z'), F('M12.400 22V12h4v3l5-3v10Z'),
      F('M7 1c.4 1.600 2.4 2.400 2.400 4.4a2.400 2.4 0 0 1-4.8 0C4.6 3.600 6.2 2.800 7 1Z'),
    ],
  },
  'r-biomass': {
    // stacked logs and a flame
    bg: '#4a6a1e',
    paths: [
      F(circle(6.6, 18, 4.2) + circle(6.6, 18, 2)), F(circle(17.4, 18, 4.2) + circle(17.4, 18, 2)), F(circle(12, 18.6, 1.4)),
      F('M12.400 1.600c.3 2.400 4.400 4.200 4.400 8.200a4.800 4.6 0 0 1-9.6 0c0-2 1.2-3.400 2.200-4.200 0 1.400.6 2.200 1.400 2.400-.4-2.400.2-4.400 1.6-6.400Z'),
    ],
  },
  'r-nuclear': {
    bg: '#6b6a14',
    paths: [
      F([-90, 30, 150].map((a) => {
        const p = (r, d) => `${f(12 + r * Math.cos((d * Math.PI) / 180))} ${f(12 + r * Math.sin((d * Math.PI) / 180))}`;
        return `M${p(3.8, a - 30)}L${p(10.4, a - 30)}A10.4 10.4 0 0 1 ${p(10.4, a + 30)}L${p(3.8, a + 30)}A3.8 3.8 0 0 0 ${p(3.8, a - 30)}Z`;
      }).join('')),
      F(circle(12, 12, 2.2)),
    ],
  },

  // ---- resources: minerals, oil and gas
  'r-iron': {
    bg: '#8a3a22',
    paths: [F('M2 5h14c.4 2.6 2.800 4 6 4-1 3-3.8 4.4-7.2 4.4V16l3 2.4V22H4.800v-3.600l3-2.4v-2.800C5 12.600 2.600 10 2 5Z')],
  },
  'r-niobium': {
    // an octahedral crystal, the habit of pyrochlore
    bg: '#3a5a7a',
    paths: [F('M12 1.600L21 12l-9 10.400L3 12Z'), T('M12 1.6L21 12l-9 3.4Z'), D('M3 12l9 3.4 9-3.4M12 1.600v13.8v7', 1.1)],
  },
  'r-bauxite': {
    bg: '#8a4a34',
    paths: [F('M7 4.400l8-2 6 5.600.8 8.4-6 6H7.6l-5.4-5.200L3 9Z' + circle(8.4, 9.4, 2.1) + circle(15, 8, 1.6) + circle(13.6, 14.6, 2.4) + circle(7.6, 16.4, 1.5) + circle(18.2, 14, 1.3))],
  },
  'r-gold': {
    bg: '#9a7410',
    paths: [F(poly([[2, 21], [4.6, 13.4], [9.8, 13.4], [11.6, 21]])), F(poly([[12.4, 21], [14.2, 13.4], [19.4, 13.4], [22, 21]])),
      F(poly([[7.2, 11.8], [9.6, 4.4], [14.4, 4.4], [16.8, 11.8]])), D('M10.4 6.6h3.2M5.4 15.6h3.4M15.200 15.600h3.4', 1)],
  },
  'r-copper': {
    bg: '#9a4e22',
    paths: [F(rrect(3, 2, 18, 4, 1.2)), F(rrect(3, 18, 18, 4, 1.2)), F('M6.400 6h11.2v12H6.4Z'), D('M6.400 9l11.2 1.600M6.400 12.200l11.2 1.6M6.4 15.400L17.600 17', 1.4), TS('M17.6 14c4 0 4.4 3 3.4 6', 1.8)],
  },
  'r-nickel': {
    bg: '#5a6a66',
    paths: [F(circle(12, 12, 10) + circle(12, 12, 7.4)), T(circle(12, 12, 6)),
      F('M7.800 16.600V7.400h2.4l3.8 5.400V7.400h2.2v9.2h-2.4L10 11.200v5.400Z')],
  },
  'r-manganese': {
    bg: '#3f3446',
    paths: [F(poly([[2, 20], [3.6, 12.6], [8.4, 10.4], [12.4, 13.4], [12, 20.6]])), F(poly([[13, 21], [13.6, 14.6], [18, 12.4], [22, 15.4], [21.4, 21]])),
      F(poly([[7.6, 9.4], [9, 3.6], [14.4, 2.4], [17.4, 6.4], [16, 11], [12.6, 11.8]])), D('M9 3.6l3.4 3.6 5-.8M3.6 12.6l4.6 3 4.2-2.2M13.6 14.6l4 2.2 4.4-1.4', 1)],
  },
  'r-lithium': {
    bg: '#2f7a62',
    paths: [F('M9 1.600h6V4h3.600v18.4H5.400V4H9Z' + 'M7.800 6.400h8.4V20H7.8Z'), F(poly([[13.6, 7], [8.8, 14], [11.6, 14], [10.4, 19.4], [15.2, 12.2], [12.4, 12.2]]))],
  },
  'r-oil': {
    bg: '#2e2a26',
    paths: [
      F(ellipse(12, 4.4, 7.4, 2.4)), F('M4.6 6.4A7.4 2.4 0 0 0 19.4 6.4V10H4.6Z'), F('M4.6 11.4h14.8V15H4.6Z'),
      F('M4.6 16.4h14.8v3.4A7.4 2.4 0 0 1 4.6 19.8Z'), D(ellipse(12, 4.4, 4.6, 1.3), 0.9),
    ],
  },
  'r-gas': { bg: '#2f5a7a', paths: [F(FLAME + 'M12.2 12.4c.6 2.2 3 2.8 3 5.2a3.2 3.2 0 0 1-6.4 0c0-1.8 2-3 3.4-5.2Z')] },

  // ---- industries (nation / state / city economy rows, CNAE sections); more are aliases
  'i-construction': {
    // tower crane
    bg: '#8a6a14',
    paths: [F('M5 3h3v19H5Z'), F('M2 3h20v2.8H2Z'), F('M2 6h3v3H2Z'), S('M18.400 6v6', 1.4), F(rrect(15.4, 11.6, 6, 4.4, 0.6)), F('M2.400 20h8.2v2.4H2.4Z')],
  },
  'i-water': { bg: '#1f6b86', paths: [F(DROP), D('M7.6 13.4a5 5 0 0 0 1.6 4.6', 1.4)] },
  'i-trade': {
    bg: '#2f6b5a',
    paths: [F('M4 8h16l1.400 14H2.6Z'), S('M8 10V6.400a4 4 0 0 1 8 0V10', 2)],
  },
  'i-accommodation': {
    // fork and knife
    bg: '#8a4a2a',
    paths: [
      F('M3.800 2h1.6v6h1.4V2h1.6v6h1.4V2h1.6v7.200c0 1.600-1 2.800-2.4 3.200V22H6.600v-9.600c-1.4-.4-2.8-1.6-2.8-3.2Z'),
      F('M19.800 1.800V22h-2.6v-7h-2.4C14.600 9 16 4 19.8 1.800Z'),
    ],
  },
  'i-information': {
    bg: '#3a4a7a',
    paths: [F(rrect(2, 3.4, 20, 13.6, 1.6) + rrect(4.4, 5.8, 15.2, 8.8, 0.6)), T(rrect(4.4, 5.8, 15.2, 8.8, 0.6)), F('M9 17.600h6l1.4 3.4H7.6Z')],
  },
  'i-finance': {
    bg: '#2a5a4a',
    paths: [F(rrect(2, 4, 20, 16, 2) + circle(13, 12, 4.6)), F(circle(13, 12, 2.6)), D('M13 7.600v8.8M8.600 12h8.8', 1.2), F('M4.800 7h1.8v10H4.8Z'), F('M4 20h3v2.400H4ZM17 20h3v2.4h-3Z')],
  },
  'i-professional': {
    bg: '#4a4a66',
    paths: [F(rrect(2.4, 7.4, 19.2, 13.6, 2)), S('M8.8 7.4V5.6a1.4 1.4 0 0 1 1.4-1.4h3.6a1.4 1.4 0 0 1 1.4 1.4v1.8', 2), D('M2.6 13h18.8M12 11.4v3.4', 1.4)],
  },
  'i-admin': {
    bg: '#5a5a4a',
    paths: [F('M5 4h3v2.400h8V4h3v18H5Z' + 'M8 9.400h8v1.8H8Z' + 'M8 13h8v1.800H8Z' + 'M8 16.600h5v1.8H8Z'), F(rrect(8.8, 1.8, 6.4, 3.6, 1))],
  },
  'i-other': { bg: '#5a5a5a', paths: [F(dots([[5, 12], [12, 12], [19, 12]], 2.6))] },
  'i-domestic': { bg: '#6a4a5a', paths: [F(HOUSE + 'M12 18c-4-2.600-4-6.600-1.6-6.6 1 0 1.6.8 1.6 1.4 0-.6.6-1.4 1.6-1.4C16 11.4 16 15.400 12 18Z')] },
  'i-international': { bg: '#245d7a', paths: [T(circle(12, 12, 8.4)), S(circle(12, 12, 9.4), 2.2), S(ellipse(12, 12, 4.2, 9.4), 1.6), S('M2.8 12h18.4', 1.6)] },
  'i-undefined': { bg: '#555555', paths: [S('M8.4 8.6a3.7 3.7 0 1 1 5.4 3.3c-1.1.6-1.8 1.4-1.8 2.6v1', 2.8), F(circle(12, 19.6, 1.8))] },

  // ---- wonder kinds
  'w-natural': {
    bg: '#2e6b3a',
    paths: [F(poly([[1.4, 20.6], [9, 6], [13, 13], [16, 9], [22.6, 20.6]])), T(circle(17.4, 4.8, 2.6)), D('M6.6 10.600l1.600 1.400 1.400-1.400 1.400 1.2', 1.1)],
  },
  'w-world': {
    // a laurel around a star
    bg: '#7a5a14',
    paths: [F(star(12, 11.6, 6.6, 0.45)), S('M7 3.6C1.600 7.400 1.600 16 9.6 20.6M17 3.6c5.400 3.8 5.4 12.4-2.6 17', 2), T('M8 20h8v2.600H8Z')],
  },
  'w-university': {
    bg: '#2c4a78',
    paths: [F('M12 2a6 6 0 0 1 6 6H6a6 6 0 0 1 6-6Z'), F(rrect(3, 9, 18, 2.4, 0.4)), F('M4.4 12.4h2.8v6.8H4.4Z' + 'M10.6 12.4h2.8v6.8h-2.8Z' + 'M16.8 12.4h2.8v6.8h-2.8Z'), F(rrect(2, 20, 20, 2.6, 0.5))],
  },
  'w-landmark': {
    bg: '#6a4a1c',
    paths: [F(poly([[9.8, 18], [10.8, 4.6], [12, 1.6], [13.2, 4.6], [14.2, 18]])), F(rrect(6, 18.6, 12, 3.6, 0.6)), T('M3 22.400h18v1.200H3Z')],
  },

  // ---- map layers
  't-road': {
    bg: '#5a4a32',
    paths: [F('M8.4 2h7.2L22 22H2Z' + 'M11.2 4h1.6v3.4h-1.6Z' + 'M11 10h2v4.2h-2Z' + 'M10.7 17h2.6v5h-2.6Z')],
  },
  't-state_road': {
    // a narrow winding road
    bg: '#6a5030',
    paths: [S('M6 21.600c0-5.600 12-5.200 12-10.400 0-4.200-8-3.600-8-8.800', 3.4), D('M6 21.600c0-5.600 12-5.200 12-10.400 0-4.200-8-3.600-8-8.800', 0.9)],
  },
  't-rail': {
    bg: '#4a4a4a',
    paths: [S('M7.6 2L5 22M16.4 2L19 22', 2.2), S('M6.8 5.4h10.4M6 11.4h12M5 17.8h14', 2)],
  },
  't-port': { bg: '#1f5f86', paths: ANCHOR },
  't-waterway': {
    bg: '#1f6b86',
    paths: [F('M2 11h20l-2.600 5H5Z'), F('M4.600 7.400h9.4v2.8H4.6Z' + 'M15.6 5h4.200v5.200h-4.2Z'), S(WAVES(18.6), 1.8), TS(WAVES(22), 1.6)],
  },
  't-power': { bg: '#7a6414', paths: PYLON },
  't-flight': {
    // two cities and the arc between them
    bg: '#2b5f8a',
    paths: [S('M4 17.5C5.500 7 15 4.500 20 11.500', 2), F(circle(4, 18.5, 2.8)), F(circle(20, 13.5, 2.8)), TS('M2 22.600h20', 1.4)],
  },
  't-reservoir': {
    // a tank with its water
    bg: '#1f6b9a',
    paths: [S('M4 3.500V20.500H20V3.500', 2.2), F('M5.600 12.500q1.6-1.600 3.200 0t3.200 0 3.200 0 3.200 0V19H5.600Z'), TS('M4 8h3', 1.6)],
  },
  't-disaster': {
    bg: '#9a3a22',
    paths: [F('M12 2.500L22.600 21.500H1.400ZM10.900 9l.4 6h1.400l.4-6ZM12 16.600a1.300 1.300 0 1 0 0 2.600a1.300 1.300 0 1 0 0-2.600Z')],
  },
  't-drought': {
    // the sun over cracked ground
    bg: '#a8622a',
    paths: [F(circle(12, 6.800, 3.4)), TS('M12 .9v.9M5.200 6.800h1M17.800 6.800h1M7.200 2l.7.7M16.800 2l-.7.7', 1.6),
      S('M1.500 13.500h21', 1.8), S('M7 13.500l2 3.500-2.500 5M15 13.500l-1.500 3.500 3 2-.5 3.500M9 17l4.500 0', 1.5)],
  },
  't-works': {
    // a road-works barrier
    bg: '#b8452a',
    paths: [F('M2 6.500H22V13.500H2ZM6.800 8L4.200 12h2.800L9.600 8ZM12.800 8L10.200 12H13L15.600 8ZM18.800 8L16.200 12H19L21 9V8Z'), S('M6 14v7.500M18 14v7.500', 2), S('M6 3v3M18 3v3', 2), TS('M3.500 21.500h5M15.500 21.500h5', 1.6)],
  },
  't-prison': {
    // a window with bars
    bg: '#5a4a52',
    paths: [F(rrect(2.6, 2.6, 18.8, 18.8, 1.6) + rrect(5.2, 5.2, 13.6, 13.6, .6)), S('M8.600 5v14M12 5v14M15.400 5v14', 1.7), TS('M5 12h14', 1.5)],
  },
  't-audit': {
    // a magnifying glass over an exclamation mark
    bg: '#7a5a1e',
    paths: [S(circle(10.2, 10.2, 7.4), 2.2), S('M15.800 15.800L21.500 21.500', 2.8), F('M9 5.800h2.400l-.5 5.400H9.500ZM10.200 12.200a1.300 1.300 0 1 0 0 2.600a1.300 1.300 0 1 0 0-2.600Z')],
  },
  'e-flood': { bg: '#2f7fb8', paths: [S(WAVES(7), 2.4), S(WAVES(13), 2.4), S(WAVES(19), 2.4)] },
  'e-landslide': {
    bg: '#8a5a33',
    paths: [F('M1.500 20.500L9 4l4.500 7L16 20.500Z'), F(circle(18, 13, 2)), F(circle(20.500, 18.500, 2.2)), F(circle(16.800, 8.200, 1.3))],
  },
  'e-storm': {
    bg: '#6a5aa8',
    paths: [F('M6.500 13a4.200 4.200 0 0 1 0-8.400 5.600 5.600 0 0 1 10.600 1.200A3.700 3.700 0 0 1 17.600 13Z'), F('M13 13.500l-4.500 5h3l-1.300 4.500 5-6h-3l2-3.500Z')],
  },
};

export const ALIASES = {
  'l-people': 'pop',
  'l-degrees': 'l-degree',
  people: 'pop',
  map: 'terrain',
  // CNAE sections that reuse a glyph
  'i-agriculture': 'y-food',
  'i-mining': 'd-mine',
  'i-manufacturing': 'd-industry',
  'i-electricity': 'd-utilities',
  'i-transport': 'd-logistics',
  'i-real_estate': 'd-homes',
  'i-public_admin': 'd-civic',
  'i-education': 'l-degree',
  'i-health': 'd-health',
  'g-health': 'd-health',
  'i-arts': 'y-culture',
  // map art and older spellings
  't-airport': 'd-airfield',
};
export const ICONS = { ...RAW };
for (const [a, t] of Object.entries(ALIASES)) ICONS[a] = RAW[t];

const resolve = (id) => (RAW[id] ? id : ALIASES[id] && RAW[ALIASES[id]] ? ALIASES[id] : null);

export function hasIcon(id) {
  return resolve(id) !== null;
}

// ---------------------------------------------------------------- SVG
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Paths of an icon in paint order: tone, main, detail (each group keeps its authored order). */
const layer = (p) => (p.tone ? 0 : p.detail ? 2 : 1);
const ordered = (paths) => [...paths].sort((a, b) => layer(a) - layer(b));
const TONE_ALPHA = 0.55;

export function svgIcon(id, { size = 18, title = '' } = {}) {
  const key = resolve(id);
  const icon = key ? RAW[key] : null;
  const a11y = title ? `role="img" aria-label="${esc(title)}"` : 'role="img" aria-hidden="true" focusable="false"';
  const head = `<svg class="icon icon-${esc(id)}" ${a11y} width="${size}" height="${size}" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style="vertical-align:middle;flex:none">`;
  const t = title ? `<title>${esc(title)}</title>` : '';
  if (!icon) return `${head}${t}</svg>`;
  // Detail lines are hairlines at DOM sizes; below 16px they only add mud, so leave them out.
  const body = ordered(icon.paths).filter((p) => !(p.detail && size < 16)).map((p) => {
    const op = p.tone ? ` opacity="${TONE_ALPHA}"` : '';
    if (p.detail) {
      return `<path d="${p.d}" fill="none" stroke="#000" stroke-opacity=".38" stroke-width="${p.width}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    if (p.stroke) {
      return `<path d="${p.d}" fill="none" stroke="${p.stroke}" stroke-width="${p.width ?? 2}" stroke-linecap="round" stroke-linejoin="round"${op}/>`;
    }
    return `<path d="${p.d}" fill="${p.fill ?? 'currentColor'}" fill-rule="evenodd"${op}/>`;
  }).join('');
  return `${head}${t}${body}</svg>`;
}

// ---------------------------------------------------------------- colour helpers
const TAU = Math.PI * 2;

/** '#rgb' | '#rrggbb' | 'rgb(a)(r,g,b[,a])' -> [r,g,b] or null. */
function parseColor(c) {
  if (Array.isArray(c)) return c;
  if (typeof c !== 'string') return null;
  let m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim());
  if (m) {
    let h = m[1];
    if (h.length === 3) h = h.split('').map((ch) => ch + ch).join('');
    const n = parseInt(h, 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(c.trim());
  return m ? [+m[1], +m[2], +m[3]] : null;
}

function luminance(c) {
  const rgb = parseColor(c);
  if (!rgb) return 0;
  const lin = (v) => { v /= 255; return v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
}

/** k > 0 lightens toward white, k < 0 darkens toward black. */
const shade = (c, k) => (k >= 0 ? c.map((v) => v + (255 - v) * k) : c.map((v) => v * (1 + k)));
const rgba = (c, a = 1) => (a >= 1 ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`);

const GLYPH_LIGHT = '#f8f0d8';
const GLYPH_DARK = '#1c1710';
const DEFAULT_BG = '#24384f';
const DEFAULT_RING = '#c9a45c';

// ---------------------------------------------------------------- canvas painting
const compiledCache = new Map();
function compiled(key) {
  let c = compiledCache.get(key);
  if (!c) {
    c = ordered(RAW[key].paths).map((p) => ({ ...p, p2d: new Path2D(p.d) }));
    compiledCache.set(key, c);
  }
  return c;
}

/**
 * Paint the bare glyph of `key` in a gs x gs box centred at (x, y).
 * g: {color, ink, shadowColor, shadowOff (px), halo (px blur, 0 = none)}
 */
function paintGlyph(c, key, x, y, gs, g) {
  const k = gs / 24;
  const paths = compiled(key);
  const rgb = parseColor(g.color);
  c.save();
  c.translate(x - gs / 2, y - gs / 2);
  c.scale(k, k);
  c.lineCap = 'round';
  c.lineJoin = 'round';

  const pass = (fill, { tone = true, main = true } = {}) => {
    for (const p of paths) {
      if (p.detail || (p.tone && !tone) || (!p.tone && !main)) continue;
      c.globalAlpha = p.tone && fill === null ? TONE_ALPHA : 1;
      const style = fill ?? (p.tone ? toneFill : mainFill);
      if (p.stroke) {
        c.strokeStyle = style;
        c.lineWidth = p.width ?? 2;
        c.stroke(p.p2d);
      } else {
        c.fillStyle = p.fill && p.fill !== 'currentColor' ? p.fill : style;
        c.fill(p.p2d, 'evenodd');
      }
    }
    c.globalAlpha = 1;
  };

  // Top-lit gradient on the glyph: a touch brighter at the top, a touch deeper at the foot.
  let mainFill = g.color, toneFill = g.color;
  if (rgb && gs >= 11 && !g.flat) {
    const lg = c.createLinearGradient(0, 1, 0, 23);
    lg.addColorStop(0, rgba(shade(rgb, 0.3)));
    lg.addColorStop(0.55, rgba(rgb));
    lg.addColorStop(1, rgba(shade(rgb, -0.16)));
    mainFill = toneFill = lg;
  }

  // Drop shadow: the main silhouette in an opaque dark tone, offset down-right (opaque so overlaps don't stack).
  if (g.shadowColor && g.shadowOff > 0) {
    c.save();
    c.translate(g.shadowOff / k, g.shadowOff * 1.3 / k);
    pass(g.shadowColor, { tone: false });
    c.restore();
  }
  if (g.halo > 0) {
    c.shadowColor = 'rgba(0,0,0,0.85)';
    c.shadowBlur = g.halo;
  }
  pass(null);
  c.shadowColor = 'transparent';
  c.shadowBlur = 0;

  // Engraved details (skipped when the glyph is too small to resolve them).
  if (gs >= 10 && g.ink) {
    c.strokeStyle = g.ink;
    for (const p of paths) {
      if (!p.detail) continue;
      c.lineWidth = Math.max(p.width, 0.9 * 24 / Math.max(gs, 1)); // never thinner than ~0.9 device px
      c.stroke(p.p2d);
    }
  }
  c.restore();
}

/** Bevelled metal medallion with the glyph. Draws directly into c, centred at (x, y). */
function paintMedallion(c, key, x, y, size, o) {
  const r = size / 2;
  const bgRGB = parseColor(o.bg || RAW[key].bg || DEFAULT_BG) || parseColor(DEFAULT_BG);
  // Bright type colours are deepened so a cream glyph always reads; the highlight keeps the original hue.
  const face = luminance(bgRGB) > 0.3 ? shade(bgRGB, -0.32) : bgRGB;
  const ring = parseColor(o.ring || DEFAULT_RING) || parseColor(DEFAULT_RING);
  if (size < 15) {
    paintSmallMedallion(c, key, x, y, size, bgRGB, face, ring, o);
    return;
  }
  const rimW = size * 0.105;

  // soft cast shadow
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.55)';
  c.shadowBlur = Math.max(1.5, size * 0.12);
  c.shadowOffsetY = Math.max(0.6, size * 0.05);
  c.beginPath();
  c.arc(x, y, r - 0.4, 0, TAU);
  c.fillStyle = rgba(shade(ring, -0.8));
  c.fill();
  c.restore();

  // metal rim, lit from the upper left
  const rg = c.createLinearGradient(x - r, y - r, x + r * 0.8, y + r);
  rg.addColorStop(0, rgba(shade(ring, 0.6)));
  rg.addColorStop(0.4, rgba(ring));
  rg.addColorStop(1, rgba(shade(ring, -0.55)));
  c.beginPath();
  c.arc(x, y, r - Math.max(0.55, size * 0.035), 0, TAU);
  c.fillStyle = rg;
  c.fill();

  // inner bevel: the face sits in a recess, so its edge is dark at the top-left and lit at the bottom-right
  const ri = r - rimW;
  const bg2 = c.createLinearGradient(x - ri, y - ri, x + ri, y + ri);
  bg2.addColorStop(0, rgba(shade(ring, -0.7)));
  bg2.addColorStop(1, rgba(shade(ring, 0.35)));
  c.beginPath();
  c.arc(x, y, ri, 0, TAU);
  c.fillStyle = bg2;
  c.fill();

  // face: radial gradient in the type colour, light falling from the upper left
  const rf = ri - Math.max(0.55, size * 0.03);
  const fg = c.createRadialGradient(x - rf * 0.35, y - rf * 0.45, rf * 0.05, x, y, rf * 1.08);
  fg.addColorStop(0, rgba(shade(bgRGB, 0.18)));
  fg.addColorStop(0.5, rgba(face));
  fg.addColorStop(1, rgba(shade(face, -0.45)));
  c.beginPath();
  c.arc(x, y, rf, 0, TAU);
  c.fillStyle = fg;
  c.fill();

  const color = o.color || (luminance(face) > 0.36 ? GLYPH_DARK : GLYPH_LIGHT);
  const lightGlyph = luminance(color) > 0.3;
  const gs = size * (size < 20 ? 0.64 : 0.6); // a slightly bigger glyph where the rim takes a bigger share
  paintGlyph(c, key, x, y, gs, {
    color,
    ink: lightGlyph ? rgba(shade(face, -0.35), 0.8) : 'rgba(255,255,255,0.45)',
    shadowColor: size >= 12 ? rgba(shade(face, -0.7)) : null,
    shadowOff: Math.max(0.45, size * 0.03),
    halo: 0,
  });

  // glass sheen across the upper face
  c.save();
  c.beginPath();
  c.arc(x, y, rf, 0, TAU);
  c.clip();
  const sg = c.createLinearGradient(0, y - rf, 0, y);
  sg.addColorStop(0, 'rgba(255,255,255,0.22)');
  sg.addColorStop(1, 'rgba(255,255,255,0)');
  c.beginPath();
  c.ellipse(x - rf * 0.12, y - rf * 0.52, rf * 0.92, rf * 0.58, 0, 0, TAU);
  c.fillStyle = sg;
  c.fill();
  c.restore();
  // specular glint on the rim
  c.beginPath();
  c.arc(x, y, r - rimW * 0.55, Math.PI * 1.1, Math.PI * 1.42);
  c.strokeStyle = 'rgba(255,252,235,0.8)';
  c.lineWidth = Math.max(0.7, size * 0.032);
  c.lineCap = 'round';
  c.stroke();

  // value pips: up to 5 studs along the bottom of the rim, the first `pips` of them lit
  const pips = Math.max(0, Math.min(5, Math.round(o.pips || 0)));
  if (pips > 0 && size >= 16) {
    const pr = Math.max(0.9, size * 0.045), rr = r - rimW * 0.5;
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + (i - 2) * 0.36;
      const px = x - Math.cos(a) * rr, py = y + Math.sin(a) * rr; // left to right
      c.beginPath();
      c.arc(px, py, pr, 0, TAU);
      c.fillStyle = i < pips ? '#fff1b0' : rgba(shade(ring, -0.6));
      c.fill();
      c.lineWidth = Math.max(0.5, pr * 0.45);
      c.strokeStyle = 'rgba(30,20,6,0.85)';
      c.stroke();
    }
  }
}

/**
 * Medallions under 15px: the full bevel, sheen and engraving turn to mush at that size, so this is a filled disk
 * with a thin metal rim and a large, flat, single-colour glyph (tone parts kept, details dropped), clipped to the face.
 */
function paintSmallMedallion(c, key, x, y, size, bgRGB, face, ring, o) {
  const r = size / 2;
  const rimW = Math.max(1, size * 0.075);
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.6)';
  c.shadowBlur = 1.2;
  c.shadowOffsetY = 0.6;
  c.beginPath();
  c.arc(x, y, r - 0.3, 0, TAU);
  const rg = c.createLinearGradient(x - r, y - r, x + r * 0.7, y + r);
  rg.addColorStop(0, rgba(shade(ring, 0.5)));
  rg.addColorStop(0.5, rgba(ring));
  rg.addColorStop(1, rgba(shade(ring, -0.55)));
  c.fillStyle = rg;
  c.fill();
  c.restore();

  const rf = r - 0.3 - rimW;
  const fg = c.createLinearGradient(0, y - rf, 0, y + rf);
  fg.addColorStop(0, rgba(shade(bgRGB, 0.1)));
  fg.addColorStop(0.5, rgba(face));
  fg.addColorStop(1, rgba(shade(face, -0.35)));
  c.beginPath();
  c.arc(x, y, rf, 0, TAU);
  c.fillStyle = fg;
  c.fill();
  c.lineWidth = 0.6;
  c.strokeStyle = 'rgba(0,0,0,0.55)';
  c.stroke();

  const color = o.color || (luminance(face) > 0.36 ? GLYPH_DARK : GLYPH_LIGHT);
  c.save();
  c.beginPath();
  c.arc(x, y, rf, 0, TAU);
  c.clip();
  paintGlyph(c, key, x, y, size * 0.72, {
    color,
    flat: true,
    ink: null,
    shadowColor: luminance(color) > 0.3 ? rgba(shade(face, -0.75)) : null,
    shadowOff: 0.5,
    halo: 0,
  });
  c.restore();
}

function paintIcon(c, key, x, y, size, o) {
  if (o.medallion) {
    paintMedallion(c, key, x, y, size, o);
    return;
  }
  const color = o.color || GLYPH_LIGHT;
  paintGlyph(c, key, x, y, size, {
    color,
    ink: luminance(color) > 0.3 ? 'rgba(0,0,0,0.42)' : 'rgba(255,255,255,0.4)',
    shadowColor: null,
    shadowOff: 0,
    halo: o.shadow ? Math.max(2, size * 0.15) : 0,
  });
}

// ---------------------------------------------------------------- sprite cache
// Every (icon, size, device scale, colours, options) combination is painted once into an offscreen canvas and
// then blitted with drawImage, so a map full of medallions costs one image draw each.
const SPRITE_MAX = 1200;
const sprites = new Map(); // key -> {canvas, logical}

function newCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    return cv;
  }
  return null;
}

function sprite(key, size, scale, o) {
  const id = `${key}|${size}|${scale}|${o.medallion ? 1 : 0}|${o.shadow ? 1 : 0}|${o.bg || ''}|${o.ring || ''}|${o.color || ''}|${o.pips || 0}`;
  let sp = sprites.get(id);
  if (sp) {
    sprites.delete(id); // LRU: move to the end
    sprites.set(id, sp);
    return sp;
  }
  const pad = Math.ceil(o.medallion ? size * 0.14 + 2 : o.shadow ? size * 0.18 + 2 : 1);
  const logical = size + pad * 2;
  const px = Math.max(1, Math.ceil(logical * scale));
  const canvas = newCanvas(px, px);
  const c = canvas && canvas.getContext('2d');
  if (!c) return null;
  c.scale(px / logical, px / logical);
  paintIcon(c, key, logical / 2, logical / 2, size, o);
  sp = { canvas, logical };
  sprites.set(id, sp);
  if (sprites.size > SPRITE_MAX) sprites.delete(sprites.keys().next().value);
  return sp;
}

/** Drop every cached sprite (e.g. after changing the art at runtime). */
export function clearIconCache() {
  sprites.clear();
}

/**
 * Draw an icon centred at (x, y), `size` px across (in the context's current units).
 * opts: medallion (default true), bg (face colour), ring (rim metal colour), color (glyph colour; auto-contrasts
 *       with the face when omitted), shadow (soft halo when medallion is false, default true),
 *       pips (0..5: lit value studs along the bottom of the rim; medallions of 16px and up).
 * Medallions under 15px switch to a simpler filled disk with a thin rim and a large flat glyph, so they stay legible.
 * Returns false when the id is unknown.
 */
export function drawIcon(ctx, id, x, y, size, opts = {}) {
  const key = resolve(id);
  if (!key || !(size > 0)) return !!key;
  const o = {
    medallion: opts.medallion ?? true,
    shadow: opts.shadow ?? true,
    bg: opts.bg || RAW[key].bg || DEFAULT_BG,
    ring: opts.ring || DEFAULT_RING,
    color: opts.color || '',
    pips: opts.pips || 0,
  };
  const t = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
  const scale = t ? Math.hypot(t.a, t.b) || 1 : 1;
  const sizeB = Math.max(4, Math.round(size * 2) / 2);
  const scaleB = Math.max(0.25, Math.round(scale * 4) / 4);
  const sp = sizeB * scaleB <= 256 ? sprite(key, sizeB, scaleB, o) : null;
  if (!sp) {
    paintIcon(ctx, key, x, y, size, o); // huge or no offscreen canvas: paint directly
    return true;
  }
  let dx = x - sp.logical / 2, dy = y - sp.logical / 2;
  if (t && t.b === 0 && t.c === 0 && t.a > 0 && t.d > 0) {
    // snap to the device pixel grid so the sprite stays crisp
    dx = (Math.round(t.a * dx + t.e) - t.e) / t.a;
    dy = (Math.round(t.d * dy + t.f) - t.f) / t.d;
  }
  ctx.drawImage(sp.canvas, dx, dy, sp.logical, sp.logical);
  return true;
}

/** Ids of all drawable icons (canonical + aliases). */
export const ICON_IDS = Object.keys(ICONS);
