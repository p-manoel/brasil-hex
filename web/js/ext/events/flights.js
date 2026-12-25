// Air routes: an arc between two cities, as wide as its passengers. The busiest show on the whole country and the rest appear
// on the way in; with a city selected, its own routes stand out and the others fade.
import { compact, esc, fixed, int } from "../../format.js";
import { T, tx } from "../../i18n.js";
import { clamp, lines, muted } from "./lib.js";

const STEPS = 22;
const FIRST = [[400e3, 0], [150e3, 4], [50e3, 7], [10e3, 12], [0, 20]]; // passengers a year → hex radius (css px) from which a route shows
const LINE = "#ffd257", CASING = "rgba(26,16,4,.62)";
export const width = (passengers, Rpx) => clamp(Math.sqrt(passengers / 6.4e6) * 6.5, 0.7, 7) * clamp(0.6 + Rpx / 16, 0.65, 1.6);

export function prepareFlights(w, data) {
  const routes = data.routes.map(([a, b, passengers, flights, legs]) => {
    const A = data.nodes[a], B = data.nodes[b];
    const dx = B.x - A.x, dy = B.y - A.y;
    // The arc bows to the north, or to the east when the route runs north-south.
    const side = Math.abs(dx) > 0.15 * Math.abs(dy) ? (dx > 0 ? 1 : -1) : (dy < 0 ? 1 : -1);
    const cx = (A.x + B.x) / 2 + side * dy * 0.24, cy = (A.y + B.y) / 2 - side * dx * 0.24;
    const pts = [];
    for (let k = 0; k <= STEPS; k++) {
      const t = k / STEPS, u = 1 - t;
      pts.push([u * u * A.x + 2 * u * t * cx + t * t * B.x, u * u * A.y + 2 * u * t * cy + t * t * B.y]);
    }
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return { a, b, A, B, cx, cy, passengers, flights, legs, pts, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys),
      minRpx: FIRST.find(([n]) => passengers >= n)[1] };
  });
  return { ...data, routes, nodeOf: new Map(data.nodes.map((n, i) => [n.id, i])) };
}

/** The busiest routes of a city or municipality: [{name, state, passengers, flights}], or null when it has none. */
export function routesOf(data, id) {
  const i = data.nodes.findIndex((n) => n.id === id);
  if (i < 0) return null;
  return data.routes.filter((r) => r[0] === i || r[1] === i).map((r) => {
    const other = data.nodes[r[0] === i ? r[1] : r[0]];
    return { name: other.name, state: other.state, passengers: r[2], flights: r[3] };
  });
}

export function flightLayer(m, on, app) {
  const selected = () => (app?.state?.selectedCity ? m.flights.nodeOf.get(app.state.selectedCity.id) ?? -1 : -1);
  const touches = (r, i) => r.a === i || r.b === i;
  /** The routes drawn, smallest first. */
  const shown = (Rpx, sel) => m.flights.routes.filter((r) => Rpx >= r.minRpx || (sel >= 0 && touches(r, sel))).reverse();
  return {
    id: "flights", z: 58,
    visible: () => !!on.flights && !!m.flights,
    sig: () => `v${m.version}`,
    draw(ctx, vp, w, o) {
      const s = vp.s, sel = selected(), list = shown(o.Rpx, sel);
      ctx.lineCap = "round";
      const arc = (r) => { ctx.beginPath(); ctx.moveTo(r.A.x, r.A.y); ctx.quadraticCurveTo(r.cx, r.cy, r.B.x, r.B.y); ctx.stroke(); };
      const ends = new Set();
      for (const strong of sel >= 0 ? [false, true] : [true]) {
        for (const r of list) {
          if (sel >= 0 && touches(r, sel) !== strong) continue;
          if (r.x1 < vp.x0 || r.x0 > vp.x1 || r.y1 < vp.y0 || r.y0 > vp.y1) continue;
          const px = width(r.passengers, o.Rpx) + (sel >= 0 && strong ? 0.6 : 0);
          ctx.globalAlpha = strong ? clamp(0.55 + px / 8, 0.6, 0.95) : 0.13;
          ctx.strokeStyle = CASING;
          ctx.lineWidth = (px + 1.5) / s;
          arc(r);
          ctx.strokeStyle = LINE;
          ctx.lineWidth = px / s;
          arc(r);
          if (strong) { ends.add(r.A); ends.add(r.B); }
        }
      }
      ctx.globalAlpha = 1;
      for (const n of ends) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, 2.6 / s, 0, Math.PI * 2);
        ctx.fillStyle = "#fff6da";
        ctx.fill();
        ctx.lineWidth = 1 / s;
        ctx.strokeStyle = "rgba(26,16,4,.9)";
        ctx.stroke();
      }
    },
    hit(x, y, Rpx) {
      const s = Rpx / m.w.grid.R, sel = selected();
      let best = null, bestD = Infinity;
      for (const r of shown(Rpx, sel)) {
        if (sel >= 0 && !touches(r, sel)) continue;
        const reach = (width(r.passengers, Rpx) / 2 + 4) / s;
        if (x < r.x0 - reach || x > r.x1 + reach || y < r.y0 - reach || y > r.y1 + reach) continue;
        let d = Infinity;
        for (let k = 0; k < STEPS; k++) {
          const [ax, ay] = r.pts[k], [bx, by] = r.pts[k + 1], ux = bx - ax, uy = by - ay;
          const t = clamp(((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1), 0, 1);
          d = Math.min(d, Math.hypot(ax + t * ux - x, ay + t * uy - y));
        }
        if (d <= reach && d <= bestD) { best = r; bestD = d; }
      }
      return best;
    },
    tooltip: (r) => flightTip(r, m.flights),
  };
}

/** How often a route is flown. 0: ANAC has its passengers, all aboard flights that stopped on the way. */
export const perDay = (flights) => {
  if (!flights) return T("só voos com escala", "only flights with a stop");
  if (flights < 365) return T("menos de 1 por dia", "less than 1 a day");
  const n = fixed(flights / 365, flights < 3650 ? 1 : 0);
  return T(`${n} por dia`, `${n} a day`);
};

export function flightTip(r, data) {
  const name = (code) => esc(data.airports[code] || code);
  const legs = r.legs.length > 1 || data.airports[r.legs[0]?.[0]] ? r.legs.slice(0, 3).map(([a, b, n]) => muted(`${name(a)} – ${name(b)}: ${compact(n)}`)) : [];
  return lines([
    `<b>${esc(r.A.name)} – ${esc(r.B.name)}</b>`,
    T(`<b>${compact(r.passengers)}</b> passageiros em ${data.year}, nos dois sentidos`, `<b>${compact(r.passengers)}</b> passengers in ${data.year}, both ways`),
    r.flights ? `${T(`${int(r.flights)} voos`, `${int(r.flights)} flights`)} (${perDay(r.flights)})` : perDay(0),
    ...legs,
    muted(T("Quem faz conexão conta em cada trecho.", "A connecting passenger counts on each leg.")),
  ]);
}

export function flightLegend(m) {
  const d = m.flights;
  const sample = (n) => `<span class="ll-i"><svg width="26" height="10" aria-hidden="true"><path d="M2 5H24" stroke="#1a1004" stroke-width="${(width(n, 6) + 2).toFixed(1)}" stroke-linecap="round"/><path d="M2 5H24" stroke="${LINE}" stroke-width="${width(n, 6).toFixed(1)}" stroke-linecap="round"/></svg>${compact(n)}</span>`;
  return { swatches: [500e3, 2e6, 6e6].map(sample).join(""), unit: T(`passageiros em ${d.year}, ida e volta`, `passengers in ${d.year}, both ways`), note: tx(d, "note"),
    hint: T("Aproxime para ver rotas menores; escolha uma cidade para destacar as dela.", "Zoom in for smaller routes; pick a city to bring out its own.") };
}
