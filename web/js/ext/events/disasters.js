// Disasters 1991-2025: one mark per municipality with a large event, coloured by the worst one, and a second layer that
// shades each hex by the number of years with a drought record.
import { compact, esc, int } from "../../format.js";
import { T, tx } from "../../i18n.js";
import { drawIcon } from "../../icons.js";
import { clamp, day, hitMark, inView, lines, makeDeclutter, muted, title, zoomSize } from "./lib.js";

export const DROUGHT = [[1, "#f3d9a0"], [5, "#eab765"], [10, "#da8a39"], [15, "#b85a24"], [20, "#7d2f17"]]; // from N years
const bucket = (v) => { let k = -1; DROUGHT.forEach(([from], i) => { if (v >= from) k = i; }); return k; };
const ICON = { flood: "e-flood", landslide: "e-landslide", storm: "e-storm", drought: "t-drought", fire: "l-fires", disease: "l-dengue", other: "t-disaster" };
const sizeOf = (it, Rpx) => clamp(12 + 4.4 * Math.log2(it.severity), 12, 36) * zoomSize(Rpx);
const minRpx = (it) => (it.severity >= 2 ? 0 : 4);

export function prepareDisasters(w, data) {
  const severity = ([, , , , deaths, displaced]) => Math.max(deaths / data.min_deaths, displaced / data.min_displaced);
  const byMuni = new Map();
  for (const e of data.events) {
    if (!byMuni.has(e[0])) byMuni.set(e[0], []);
    byMuni.get(e[0]).push(e);
  }
  const marks = [...byMuni].map(([muni, events]) => {
    events.sort((a, b) => severity(b) - severity(a));
    const [top] = events, cell = top[1];
    return { muni, events, cell, x: w.grid.cx(cell), y: w.grid.cy(cell), severity: severity(top), group: data.types[top[3]].group };
  }).sort((a, b) => b.severity - a.severity || a.muni - b.muni);
  const years = data.munis.drought_years, cells = DROUGHT.map(() => []);
  w.raw.county.forEach((c, i) => { const k = c >= 0 ? bucket(years[c]) : -1; if (k >= 0) cells[k].push(i); });
  return { ...data, marks, list: makeDeclutter(w.grid.R, marks, sizeOf, minRpx, 0.72), drought: cells, colors: Object.fromEntries(data.groups.map((g) => [g.id, g.color])) };
}

export const eventText = (e, d) => {
  const [, , when, type, deaths, displaced] = e;
  return `${day(when)}, ${esc(tx(d.types[type], "name").toLowerCase())}: ${[
    deaths > 0 && `<b>${int(deaths)}</b> ${deaths === 1 ? T("morte", "death") : T("mortes", "deaths")}`,
    displaced > 0 && `<b>${compact(displaced)}</b> ${T("fora de casa", "out of their homes")}`].filter(Boolean).join(", ")}`;
};

export function disasterLayers(m, on) {
  const place = (i) => { const c = m.w.raw.counties[i]; return [c.name, m.w.raw.states.find((s) => s.fips === String(c.geoid).slice(0, 2))?.abbr]; };
  let lensOn = false, last = null;
  const marks = {
    id: "disasters", z: 83,
    visible: () => !!on.disasters && !!m.disasters,
    sig: () => `v${m.version}`,
    draw(ctx, vp, w, o) {
      const s = vp.s, list = m.disasters.list(o.Rpx).filter((it) => inView(it, vp, 40 / s));
      for (const it of [...list].reverse()) {
        const px = sizeOf(it, o.Rpx), r = px / 2 / s;
        ctx.beginPath();
        ctx.arc(it.x, it.y, r, 0, Math.PI * 2);
        ctx.globalAlpha = 0.93;
        ctx.fillStyle = m.disasters.colors[it.group];
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1.5 / s;
        ctx.strokeStyle = "rgba(255,246,222,.95)";
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(it.x, it.y, r + 1.2 / s, 0, Math.PI * 2);
        ctx.lineWidth = 1 / s;
        ctx.strokeStyle = "rgba(20,14,8,.8)";
        ctx.stroke();
      }
      o.screen();
      for (const it of list) {
        const px = sizeOf(it, o.Rpx);
        if (px < 13) continue;
        const [x, y] = o.toScreen(it.x, it.y);
        drawIcon(ctx, ICON[it.group], x, y, px * 0.68, { medallion: false, shadow: false, color: "#fff8e6" });
      }
      o.world();
    },
    hit: (x, y, Rpx) => hitMark(m.disasters.list(Rpx), x, y, Rpx, m.w.grid.R, sizeOf),
    tooltip(it) {
      const d = m.disasters, col = d.munis, more = it.events.length - 4;
      return lines([
        title(...place(it.muni)),
        ...it.events.slice(0, 4).map((e) => `<span style="color:${d.colors[d.types[e[3]].group]}">●</span> ${eventText(e, d)}`),
        more > 0 && muted(T(`e mais ${more}`, `and ${more} more`)),
        muted(T(`De ${d.years[0]} a ${d.years[1]}, ${int(col.records[it.muni])} ${col.records[it.muni] === 1 ? "registro" : "registros"} e ${int(col.deaths[it.muni])} ${col.deaths[it.muni] === 1 ? "morte" : "mortes"} neste município`,
          `${d.years[0]} to ${d.years[1]}: ${int(col.records[it.muni])} ${col.records[it.muni] === 1 ? "record" : "records"} and ${int(col.deaths[it.muni])} ${col.deaths[it.muni] === 1 ? "death" : "deaths"} in this municipality`)),
      ]);
    },
  };
  const drought = {
    id: "drought", z: 46,
    visible: () => !!on.drought && !!m.disasters,
    sig: () => `v${m.version}`,
    draw(ctx, vp, w, o) {
      lensOn = !!o.lens;
      const g = w.grid, pad = 2 * g.R;
      m.disasters.drought.forEach((cells, k) => {
        ctx.beginPath();
        for (const i of cells) {
          const x = g.cx(i), y = g.cy(i);
          if (x < vp.x0 - pad || x > vp.x1 + pad || y < vp.y0 - pad || y > vp.y1 + pad) continue;
          g.corners.forEach(([cx, cy], c) => (c ? ctx.lineTo(x + cx, y + cy) : ctx.moveTo(x + cx, y + cy)));
          ctx.closePath();
        }
        ctx.globalAlpha = 0.5 + 0.08 * k;
        ctx.fillStyle = DROUGHT[k][1];
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    },
    hit(x, y) {
      if (lensOn) return null; // the hex tooltip, with the lens value, matters more then
      const cell = m.w.grid.cellAt(x, y), c = cell >= 0 ? m.w.raw.county[cell] : -1;
      if (c < 0 || !m.disasters.munis.drought_years[c]) return null;
      if (last?.muni !== c) last = { muni: c };
      return last;
    },
    tooltip(it) {
      const d = m.disasters, n = d.munis.drought_years[it.muni], all = d.years[1] - d.years[0] + 1;
      return lines([title(...place(it.muni)),
        T(`Registrou seca em <b>${n}</b> ${n === 1 ? "ano" : "anos"} dos ${all} de ${d.years[0]} a ${d.years[1]}`, `Filed a drought record in <b>${n}</b> of the ${all} years from ${d.years[0]} to ${d.years[1]}`)]);
    },
  };
  return [drought, marks];
}

export function disasterLegend(m) {
  const d = m.disasters, shown = new Set(d.marks.map((k) => k.group));
  return {
    swatches: d.groups.filter((g) => shown.has(g.id)).map((g) => `<span class="ll-i"><i class="ll-dot" style="background:${g.color}"></i>${esc(tx(g, "name"))}</span>`).join(""),
    unit: T(`eventos com ${d.min_deaths} mortes ou mais, ou ${compact(d.min_displaced)} pessoas ou mais fora de casa, ${d.years[0]} a ${d.years[1]}`,
      `events with ${d.min_deaths} or more deaths, or ${compact(d.min_displaced)} or more people out of their homes, ${d.years[0]} to ${d.years[1]}`),
    note: tx(d, "note"),
  };
}

export function droughtLegend(m) {
  const d = m.disasters;
  return {
    swatches: DROUGHT.map(([from, color], k) => `<span class="ll-i"><i class="ll-sq" style="background:${color}"></i>${DROUGHT[k + 1] ? `${from}–${DROUGHT[k + 1][0] - 1}` : `${from}+`}</span>`).join(""),
    unit: T(`anos com registro de seca, ${d.years[0]} a ${d.years[1]}`, `years with a drought record, ${d.years[0]} to ${d.years[1]}`),
    note: tx(d, "drought_note"),
  };
}
