// Prisons: one disc per municipality that has any, sized by its prisoners and coloured by how full its prisons are. The register
// gives no address, so prisons of one municipality share the disc: the card lists them, and the municipality's panel lists them all.
import { esc, int } from "../../format.js";
import { T, tx } from "../../i18n.js";
import { drawIcon } from "../../icons.js";
import { clamp, day, inView, lines, muted, title, zoomSize } from "./lib.js";

/** Prisoners per 100 places. */
export const BANDS = [
  { upTo: 100, color: "#4f9d8c", name: T("até 100", "up to 100") },
  { upTo: 150, color: "#e6bf4c", name: T("101 a 150", "101 to 150") },
  { upTo: 200, color: "#d9692f", name: T("151 a 200", "151 to 200") },
  { upTo: Infinity, color: "#8f1d33", name: T("mais de 200", "over 200") },
];
export const per100 = (held, places) => Math.round((held / places) * 100);
const colorOf = (p) => BANDS.find((b) => per100(p.held, p.places) <= b.upTo).color;
const radius = (p, Rpx) => clamp(0.085 * Math.sqrt(p.held), 2.4, 15) * zoomSize(Rpx);
const ICON_RPX = 14, SHOWN = 6;

/** "Presídio Central · 1.200 presos, 800 vagas", with what sets the prison apart. */
export function unitText([name, held, places, sex, federal]) {
  const tags = [federal && T("federal", "federal"), sex === "f" && T("feminino", "women's")].filter(Boolean).join(", ");
  return `${esc(name)}${tags ? ` (${tags})` : ""}: ${T(`${int(held)} ${held === 1 ? "preso" : "presos"}, ${int(places)} ${places === 1 ? "vaga" : "vagas"}`,
    `${int(held)} ${held === 1 ? "prisoner" : "prisoners"}, ${int(places)} ${places === 1 ? "place" : "places"}`)}`;
}
export const unitCount = (n) => T(`${int(n)} ${n === 1 ? "presídio" : "presídios"}`, `${int(n)} ${n === 1 ? "prison" : "prisons"}`);

/** The file comes with the most prisoners first, so the small discs are drawn over the large ones. */
export const preparePrisons = (w, data) => ({ ...data, byMuni: new Map(data.munis.map((p) => [p.muni, p])) });

export function prisonLayer(m, on) {
  return {
    id: "prisons", z: 83,
    visible: () => !!on.prisons && !!m.prisons,
    sig: () => `v${m.version}`,
    draw(ctx, vp, w, o) {
      const s = vp.s, list = m.prisons.munis.filter((p) => inView(p, vp, 40 / s));
      ctx.lineWidth = 1.2 / s;
      ctx.strokeStyle = "rgba(20,14,10,.9)";
      for (const p of list) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius(p, o.Rpx) / s, 0, Math.PI * 2);
        ctx.fillStyle = colorOf(p);
        ctx.fill();
        ctx.stroke();
      }
      if (o.Rpx < ICON_RPX) return;
      o.screen();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "700 10px system-ui, sans-serif";
      for (const p of list) {
        const r = radius(p, o.Rpx), [x, y] = o.toScreen(p.x, p.y);
        if (r >= 8) drawIcon(ctx, "t-prison", x, y, r * 1.3, { medallion: false, shadow: false, color: "#fff8e6" });
        if (p.units.length < 2) continue;
        const text = String(p.units.length), half = Math.max(6, ctx.measureText(text).width / 2 + 3), bx = x + r * 0.8, by = y - r * 0.8;
        ctx.beginPath();
        ctx.roundRect(bx - half, by - 6, half * 2, 12, 6);
        ctx.fillStyle = "#1a1208";
        ctx.fill();
        ctx.fillStyle = "#ffe9b0";
        ctx.fillText(text, bx, by + 0.5);
      }
      o.world();
    },
    /** The disc on top under the pointer: the last drawn. */
    hit(x, y, Rpx) {
      const s = Rpx / m.w.grid.R;
      return m.prisons.munis.findLast((p) => Math.hypot(p.x - x, p.y - y) <= Math.max(5, radius(p, Rpx) + 1) / s) ?? null;
    },
    tooltip(p) {
      const c = m.w.raw.counties[p.muni], uf = m.w.raw.states.find((s) => s.fips === String(c.geoid).slice(0, 2))?.abbr, n = p.units.length, rest = p.units.slice(SHOWN);
      return lines([
        title(c.name, uf),
        T(`<b>${unitCount(n)}</b>: ${int(p.held)} presos, ${int(p.places)} vagas`, `<b>${unitCount(n)}</b>: ${int(p.held)} prisoners, ${int(p.places)} places`),
        T(`${int(per100(p.held, p.places))} presos para cada 100 vagas`, `${int(per100(p.held, p.places))} prisoners per 100 places`),
        ...p.units.slice(0, SHOWN).map((u) => muted(unitText(u))),
        rest.length > 0 && muted(T(`e mais ${int(rest.length)}, com ${int(rest.reduce((a, u) => a + u[1], 0))} presos: a lista está no painel do município`,
          `and ${int(rest.length)} more, with ${int(rest.reduce((a, u) => a + u[1], 0))} prisoners: the municipality's panel lists them`)),
      ]);
    },
  };
}

export function prisonLegend(m) {
  const d = m.prisons, u = d.unplaced, where = u.states.join(", ");
  return {
    swatches: BANDS.map((b) => `<span class="ll-i"><i class="ll-dot" style="background:${b.color}"></i>${b.name}</span>`).join(""),
    unit: T(`presos para cada 100 vagas em ${day(d.date)}; quanto maior o círculo, mais presos. ${int(u.units)} unidades de ${where} vêm sem município e ficam fora do mapa`,
      `prisoners per 100 places on ${day(d.date)}; the larger the circle, the more prisoners. ${int(u.units)} prisons in ${where} come without a municipality and are not drawn`),
    note: tx(d, "note"),
  };
}
