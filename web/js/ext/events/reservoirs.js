// Reservoirs: a round gauge filled to the useful volume of the day. Run-of-river plants hold their level, so they get a small
// mark and their level in metres, never a percentage.
import { fixed, int } from "../../format.js";
import { T, tx } from "../../i18n.js";
import { clamp, day, hitMark, inView, lines, makeDeclutter, muted, title, zoomSize } from "./lib.js";

export const LEVELS = [
  { below: 20, color: "#d8492b", name: T("abaixo de 20%", "below 20%") },
  { below: 40, color: "#e39a2d", name: T("20% a 40%", "20% to 40%") },
  { below: Infinity, color: "#2c86cf", name: T("40% ou mais", "40% or more") },
];
const colorOf = (pct) => LEVELS.find((l) => pct < l.below).color;
export const pctText = (v) => `${fixed(v, 1).replace("-", "−")}%`;
const sizeOf = (r, Rpx) => (r.storage ? clamp(14 + 18 * Math.sqrt((r.useful_hm3 || 0) / 41500), 14, 32) : 10) * zoomSize(Rpx);
const minRpx = (r) => (!r.storage ? 9 : r.useful_hm3 >= 5000 ? 0 : r.useful_hm3 >= 1000 ? 4 : 7);

export const prepareReservoirs = (w, data) => ({ ...data, list: makeDeclutter(w.grid.R, data.reservoirs, sizeOf, minRpx) });

export function reservoirLayer(m, on) {
  return {
    id: "reservoirs", z: 82, // above the resource medallions: a hydro plant stands on the same spot
    visible: () => !!on.reservoirs && !!m.reservoirs,
    sig: () => `v${m.version}`,
    draw(ctx, vp, w, o) {
      const s = vp.s, list = m.reservoirs.list(o.Rpx).filter((r) => inView(r, vp, 40 / s));
      for (const r of list) {
        const rad = sizeOf(r, o.Rpx) / 2 / s;
        if (!r.storage) {
          ctx.beginPath();
          ctx.moveTo(r.x, r.y - rad); ctx.lineTo(r.x + rad, r.y); ctx.lineTo(r.x, r.y + rad); ctx.lineTo(r.x - rad, r.y);
          ctx.closePath();
          ctx.fillStyle = "#a9cfe6";
        } else {
          ctx.beginPath();
          ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(247,240,220,.96)";
        }
        ctx.fill();
        if (r.storage && r.pct != null) {
          const level = clamp(r.pct, 0, 100) / 100; // the gauge stops at its rim; the number does not
          if (level > 0) {
            const a = Math.acos(clamp(2 * level - 1, -1, 1)); // the water is the part of the disc below its surface
            ctx.beginPath();
            ctx.arc(r.x, r.y, rad, -Math.PI / 2 + a, 1.5 * Math.PI - a);
            ctx.closePath();
            ctx.fillStyle = colorOf(r.pct);
            ctx.fill();
          }
          ctx.beginPath();
          ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
        }
        ctx.lineWidth = (r.storage ? 1.8 : 1.2) / s;
        ctx.strokeStyle = "rgba(20,26,34,.92)";
        ctx.stroke();
      }
      o.screen();
      ctx.font = "700 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.lineJoin = "round";
      ctx.lineWidth = 3;
      for (const r of list) {
        if (!r.storage || r.pct == null || (o.Rpx < 7 && r.useful_hm3 < 10000)) continue;
        const [x, y] = o.toScreen(r.x, r.y), text = `${fixed(r.pct, 0).replace("-", "−")}%`, ty = y + sizeOf(r, o.Rpx) / 2 + 2;
        ctx.strokeStyle = "rgba(12,16,22,.85)";
        ctx.strokeText(text, x, ty);
        ctx.fillStyle = "#fdf6e0";
        ctx.fillText(text, x, ty);
      }
      o.world();
    },
    hit: (x, y, Rpx) => hitMark(m.reservoirs.list(Rpx), x, y, Rpx, m.w.grid.R, sizeOf),
    tooltip: (r) => reservoirTip(r, m.reservoirs),
  };
}

export function reservoirTip(r, d) {
  const river = r.river && T(`rio ${r.river}`, `${r.river} river`);
  const change = r.pct != null && r.pct_before != null ? r.pct - r.pct_before : null;
  return lines([
    title(r.name, [river, r.state].filter(Boolean).join(", ")),
    r.storage && r.pct != null && T(`<b>${pctText(r.pct)}</b> do volume útil em ${day(d.date)}`, `<b>${pctText(r.pct)}</b> of useful volume on ${day(d.date)}`),
    change != null && T(`Um ano antes: ${pctText(r.pct_before)}`, `A year before: ${pctText(r.pct_before)}`),
    r.level_m != null && T(`Nível da água: ${fixed(r.level_m, 2)} m acima do mar${r.storage ? "" : `, em ${day(d.date)}`}`, `Water level: ${fixed(r.level_m, 2)} m above sea level${r.storage ? "" : `, on ${day(d.date)}`}`),
    r.useful_hm3 != null && muted(T(`Guarda até ${int(r.useful_hm3)} milhões de m³ de volume útil`, `Holds up to ${int(r.useful_hm3)} million m³ of useful volume`)),
    !r.storage && muted(T("Usina a fio d'água: o nível fica quase constante, por isso não há porcentagem.", "Run-of-river plant: its level stays nearly constant, so there is no percentage.")),
    r.pct < 0 && muted(T("Negativo: a água está abaixo do nível mínimo de operação.", "Negative: the water is below the lowest operating level.")),
    r.pct > 100 && muted(T("Acima de 100%: a água passou do nível normal.", "Above 100%: the water is over its normal level.")),
  ]);
}

export function reservoirLegend(m) {
  const d = m.reservoirs;
  return {
    swatches: LEVELS.map((l) => `<span class="ll-i"><i class="ll-dot" style="background:${l.color}"></i>${l.name}</span>`).join("")
      + `<span class="ll-i"><i class="ll-dia"></i>${T("a fio d'água", "run-of-river")}</span>`,
    unit: T(`do volume útil em ${day(d.date)}. Energia guardada no país: ${pctText(d.stored_energy.SIN)}`, `of useful volume on ${day(d.date)}. Energy stored nationwide: ${pctText(d.stored_energy.SIN)}`),
    note: tx(d, "note"),
  };
}
