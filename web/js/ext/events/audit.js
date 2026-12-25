// Points of attention: one disc per place with a case of audit.json, at the municipality's seat (a state body: the state capital),
// coloured by the status of its first case. Explained figures get no mark, and national bodies have no place on the map.
import { esc } from "../../format.js";
import { T, tx } from "../../i18n.js";
import { drawIcon } from "../../icons.js";
import { byOrder, countText, rank } from "../../ui/audit.js";
import { clamp, inView, lines, muted, zoomSize } from "./lib.js";

const SHOWN = 4;
const radius = (Rpx) => clamp(7.5 * zoomSize(Rpx), 6, 11), big = (k) => (k.cases[0].status > 4 ? 1.35 : 1); // an official finding or a suspicious value stands out

export function prepareAudit(w, data) {
  const by = new Map();
  for (const c of [...data.cases].sort(rank)) if (c.cell != null && c.status > 1) (by.get(c.cell) || by.set(c.cell, []).get(c.cell)).push(c);
  const marks = [...by].map(([cell, cases]) => ({ cell, x: w.grid.cx(cell), y: w.grid.cy(cell), cases }));
  marks.sort((a, b) => rank(b.cases[0], a.cases[0])); // the most serious are drawn last, on top
  return { ...data, marks, color: Object.fromEntries(data.statuses.map((s) => [s.id, s.color])) };
}

export function auditLayer(m, on, app) {
  return {
    id: "audit", z: 86,
    visible: () => !!on.audit && !!m.audit,
    sig: () => `v${m.version}`,
    draw(ctx, vp, w, o) {
      const s = vp.s, list = m.audit.marks.filter((k) => inView(k, vp, 30 / s));
      o.screen();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "700 10px system-ui, sans-serif";
      for (const k of list) {
        const [x, y] = o.toScreen(k.x, k.y), r = radius(o.Rpx) * big(k);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = m.audit.color[k.cases[0].status];
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = "#fff8e6";
        ctx.stroke();
        drawIcon(ctx, "t-audit", x, y, r * 1.35, { medallion: false, shadow: false, color: "#fff8e6" });
        if (k.cases.length < 2) continue;
        ctx.beginPath();
        ctx.arc(x + r * 0.85, y - r * 0.85, 6, 0, Math.PI * 2);
        ctx.fillStyle = "#1a1208";
        ctx.fill();
        ctx.fillStyle = "#ffe9b0";
        ctx.fillText(String(k.cases.length), x + r * 0.85, y - r * 0.85 + 0.5);
      }
      o.world();
    },
    hit(x, y, Rpx) {
      const s = Rpx / m.w.grid.R;
      return m.audit.marks.findLast((k) => Math.hypot(k.x - x, k.y - y) <= Math.max(8, radius(Rpx) * big(k) + 1) / s) ?? null;
    },
    tooltip(k) {
      const label = (c) => `<b>${esc(tx(c, "place"))}</b>${c.uf ? ` ${muted(esc(c.uf))}` : ""}`, status = (c) => tx(m.audit.statuses.find((s) => s.id === c.status), "name");
      return lines([
        ...k.cases.slice(0, SHOWN).flatMap((c) => [`${label(c)}: ${esc(status(c))}`, muted(esc(tx(c, "published")))]),
        k.cases.length > SHOWN && muted(T(`e mais ${countText(k.cases.length - SHOWN)}`, `and ${countText(k.cases.length - SHOWN)} more`)),
        muted(T("Clique para ver o que foi conferido.", "Click to see what was checked.")),
      ]);
    },
    open: (k) => app?.pedia?.open?.("audit", k.cases.map((c) => c.id)),
  };
}

export function auditLegend(m) {
  const d = m.audit, count = (id) => d.cases.filter((c) => c.status === id).length, off = d.cases.filter((c) => c.status > 1 && c.cell == null).length;
  return {
    swatches: d.statuses.filter((s) => s.id > 1).sort(byOrder).map((s) => `<span class="ll-i"><i class="ll-dot" style="background:${s.color}"></i>${esc(tx(s, "name"))} (${count(s.id)})</span>`).join(""),
    unit: T("Números de dinheiro público que chamaram atenção e foram investigados. Um número alto sozinho não prova irregularidade; clique para ver cada caso",
      "Public-money figures that stood out and were investigated. A high figure alone proves no wrongdoing; click to see each case"),
    note: `${tx(d, "note")}${off ? ` ${T(`Fora do mapa: ${countText(off)} de órgãos nacionais.`, `Not on the map: ${countText(off)} of national bodies.`)}` : ""}`,
  };
}
