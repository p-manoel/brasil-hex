// Stalled and unfinished federal works: a dot each on the far view, and one sign per hex with their number close up.
import { dollars, esc, fixed, int } from "../../format.js";
import { T, tx } from "../../i18n.js";
import { drawIcon } from "../../icons.js";
import { clamp, inView, lines, month, muted, title } from "./lib.js";

const SIGN_RPX = 11; // hex radius (css px) from which the works of a hex share one sign
const dot = (Rpx) => clamp(1.5 + Rpx * 0.3, 1.7, 3.6);
const signSize = (Rpx) => clamp(Rpx * 0.8, 15, 26);
const clip = (s, n = 84) => (s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, "")}…` : s);

export function prepareWorks(w, data) {
  const at = Object.fromEntries(data.fields.map((f, k) => [f, k]));
  const items = data.items.map((t) => ({ t, get: (f) => t[at[f]], x: t[at.x], y: t[at.y], cell: t[at.cell], situation: t[at.situation] }));
  const hexes = new Map();
  for (const it of items) {
    if (!hexes.has(it.cell)) hexes.set(it.cell, { cell: it.cell, items: [], x: w.grid.cx(it.cell), y: w.grid.cy(it.cell) + 0.52 * w.grid.R });
    hexes.get(it.cell).items.push(it); // stalled ones come first in the file
  }
  return { ...data, places: items, hexes: [...hexes.values()], colors: data.situations.map((s) => s.color) };
}

export function workName(it, d) {
  const contract = it.get("contract");
  return it.get("name") || (contract ? T(`Obra em rodovia, contrato ou ação ${contract}`, `Highway work, contract or budget line ${contract}`) : tx(d.kinds[it.get("kind")], "name"));
}

function workLines(it, d) {
  const due = it.get("due"), since = it.get("since"), done = it.get("done"), value = it.get("value");
  const facts = [
    done != null && T(`${fixed(done, 0)}% executada`, `${fixed(done, 0)}% done`),
    due && T(`prazo era ${month(due)}`, `was due ${month(due)}`),
    since && T(`parada no sistema desde ${month(since)}`, `stalled in the system since ${month(since)}`),
    value != null && T(`previsão de ${dollars(value)}`, `planned at ${dollars(value)}`),
  ].filter(Boolean).join(" · ");
  const s = d.situations[it.situation];
  return `<span style="color:${s.color}">■</span> <b>${esc(clip(workName(it, d)))}</b><br>${muted(`${esc(tx(s, "name"))}${facts ? ` · ${facts}` : ""} · ${esc(d.agencies[it.get("agency")])}`)}`;
}

export function workLayer(m, on) {
  const place = (i) => { const c = m.w.raw.counties[i]; return [c.name, m.w.raw.states.find((s) => s.fips === String(c.geoid).slice(0, 2))?.abbr]; };
  return {
    id: "works", z: 84,
    visible: () => !!on.works && !!m.works,
    sig: () => `v${m.version}`,
    draw(ctx, vp, w, o) {
      const s = vp.s, d = m.works;
      if (o.Rpx < SIGN_RPX) {
        const r = dot(o.Rpx) / s;
        for (const situation of [1, 0]) { // the stalled ones on top
          const list = d.places.filter((p) => p.situation === situation && inView(p, vp, 8 / s));
          for (const [grow, color] of [[1 / s, "rgba(24,14,6,.75)"], [0, d.colors[situation]]]) {
            ctx.beginPath();
            for (const p of list) { ctx.moveTo(p.x + r + grow, p.y); ctx.arc(p.x, p.y, r + grow, 0, Math.PI * 2); }
            ctx.fillStyle = color;
            ctx.fill();
          }
        }
        return;
      }
      const px = signSize(o.Rpx);
      o.screen();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `700 ${Math.round(px * 0.5)}px system-ui, sans-serif`;
      for (const h of d.hexes) {
        if (!inView(h, vp, 40 / s)) continue;
        const [x, y] = o.toScreen(h.x, h.y);
        ctx.beginPath();
        ctx.roundRect(x - px / 2, y - px / 2, px, px, px * 0.24);
        ctx.fillStyle = d.colors[h.items[0].situation];
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = "rgba(24,14,6,.9)";
        ctx.stroke();
        drawIcon(ctx, "t-works", x, y, px * 0.82, { medallion: false, shadow: false, color: "#fff8e6" });
        if (h.items.length < 2) continue;
        const text = String(h.items.length), half = Math.max(px * 0.3, ctx.measureText(text).width / 2 + 3), bx = x + px * 0.5, by = y - px * 0.42;
        ctx.beginPath();
        ctx.roundRect(bx - half, by - px * 0.3, half * 2, px * 0.6, px * 0.3);
        ctx.fillStyle = "#1a1208";
        ctx.fill();
        ctx.fillStyle = "#ffe9b0";
        ctx.fillText(text, bx, by + 0.5);
      }
      o.world();
    },
    hit(x, y, Rpx) {
      const s = Rpx / m.w.grid.R, d = m.works;
      if (Rpx >= SIGN_RPX) {
        const r = (signSize(Rpx) / 2 + 3) / s;
        return d.hexes.find((h) => Math.hypot(h.x - x, h.y - y) <= r) ?? null;
      }
      const r = Math.max(5, dot(Rpx) + 2) / s;
      const near = d.places.filter((p) => Math.hypot(p.x - x, p.y - y) <= r);
      return near.length ? { items: near } : null;
    },
    tooltip(h) {
      const d = m.works, munis = [...new Set(h.items.map((it) => it.get("muni")))], n = h.items.length, SHOWN = 3;
      const near = h.items.slice(0, SHOWN);
      return lines([
        munis.length === 1 ? title(...place(munis[0])) : `<b>${munis.slice(0, 3).map((i) => esc(place(i)[0])).join(", ")}${munis.length > 3 ? "…" : ""}</b>`,
        n > 1 && T(`${int(n)} obras paradas ou inacabadas`, `${int(n)} stalled or unfinished works`),
        ...near.map((it) => workLines(it, d)),
        n > SHOWN && muted(T(`e mais ${int(n - SHOWN)}`, `and ${int(n - SHOWN)} more`)),
        near.some((it) => !it.get("exact")) && muted(T("Local aproximado: o registro só dá o município.", "Approximate location: the register only gives the municipality.")),
      ]);
    },
  };
}

export function workLegend(m) {
  const d = m.works, total = d.situations.reduce((a, s) => a + s.total, 0), missing = total - d.items.length;
  return {
    swatches: d.situations.map((s) => `<span class="ll-i"><i class="ll-dot" style="background:${s.color}"></i>${esc(tx(s, "name"))} (${int(s.total)})</span>`).join(""),
    unit: T(`obras no registro do Obrasgov; ${int(missing)} sem local confiável, fora do mapa`, `works in the Obrasgov register; ${int(missing)} have no reliable location and are not drawn`),
    note: tx(d, "note"),
  };
}
