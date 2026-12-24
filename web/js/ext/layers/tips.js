// Hover tooltips for the map layers (HTML strings; every data value is escaped). A missing value drops its line: it is
// never shown as 0 or "undefined". Wording about protected areas and Indigenous lands states what the data says.
import { esc, compact, int, fixed } from "../../format.js";
import { T, tx } from "../../i18n.js";
import { WONDER_KINDS } from "../../render/art/sites.js";

const muted = (s) => `<span class="muted">${s}</span>`;
const has = (v) => v != null && v !== "" && !Number.isNaN(v);
const join = (parts) => parts.filter(has).join(", ");
const title = (name, sub) => `<b>${esc(name)}</b>${sub ? ` ${muted(esc(sub))}` : ""}`;

// "PORTO DE SAO LUIS (0317903)" → São Luís: the code and office prefix dropped, accents taken from the municipality of
// that name (in the port's state first), else plain title case.
const plain = (s) => String(s).normalize("NFD").replace(/\p{M}/gu, "").toUpperCase();
function customsPlace(p, m) {
  let raw = String(p.customs_unit || "").replace(/\s*\(\d+\)\s*$/, "").replace(/^(ALF|IRF)\b\s*-?\s*/, "");
  const of = /^PORTO DO /.test(raw) ? "do" : "de";
  raw = raw.replace(/^PORTO D[EOA] /, "").trim();
  if (!raw) return null;
  const same = (m?.w.raw.counties || []).filter((c) => plain(c.name) === plain(raw));
  const county = same.find((c) => String(c.geoid).slice(0, 2) === String(p.county).slice(0, 2)) || same[0];
  const name = county?.name || raw.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/ D([aeo]s?) /g, " d$1 ");
  return { name, of };
}

export const tips = {
  port(p, m) {
    const lines = [title(tx(p, "name") || T("Porto", "Port"), join([p.city, p.state]))];
    const type = { coastal: T("Porto marítimo", "Seaport"), inland: T("Porto fluvial", "River port") }[p.type];
    if (type) lines.push(type);
    // The tonnage belongs to a whole customs unit (its name, never its code), not to this terminal.
    if (has(p.tons)) {
      const unit = customsPlace(p, m);
      const by = unit
        ? T(`Comércio exterior pela alfândega ${unit.of} ${esc(unit.name)}`, `Foreign trade cleared by ${esc(unit.name)} customs`)
        : T("Comércio exterior pela alfândega", "Foreign trade cleared by customs");
      lines.push(`${by}: <b>${compact(p.tons)} t</b>${has(p.year) ? ` (${esc(p.year)})` : ""}`);
      if (has(p.rank)) lines.push(T(`${esc(p.rank)}º maior volume entre os portos do mapa`, `No. ${esc(p.rank)} by volume among the ports shown`));
      lines.push(muted(T("Vale para toda a alfândega, não só este porto.", "Covers the whole customs unit, not just this port.")));
    } else if (has(tx(p, "detail"))) lines.push(muted(esc(tx(p, "detail"))));
    return lines.join("<br>");
  },
  airport(a, m) {
    const name = [a.id, tx(a, "name")].filter(has).join(" · ");
    const lines = [title(name || T("Aeroporto", "Airport"), join([a.city, a.state]))];
    const hubs = m?.data.infrastructure?.[T("hubs", "hubs_en")];
    if (has(hubs?.[a.hub])) lines.push(`${T("Porte", "Size")}: ${esc(hubs[a.hub])}`);
    if (has(a.enplanements)) {
      lines.push(`<b>${compact(a.enplanements)}</b> ${T("passageiros embarcados", "passengers boarded")} (${esc(a.year ?? 2025)})`);
    }
    return lines.join("<br>");
  },
  wonder(x, m) {
    const kind = WONDER_KINDS[x.kind]?.name || T("Maravilha", "Wonder");
    const lines = [title(tx(x, "name"), x.state), esc(kind) + (x.curated ? ` · ${T("escolha editorial", "editorial pick")}` : "")];
    const rule = m.data.wonders?.rules?.find((r) => r.id === x.rule);
    // The data's own sentence already gives visits, faculty and capacity; only what it may not say is added here.
    const mt = x.metrics || {};
    if (has(tx(x, "text"))) lines.push(esc(tx(x, "text")));
    if (has(mt.elevation_m)) lines.push(`${T("Altitude", "Elevation")}: <b>${int(mt.elevation_m)} m</b>`);
    if (has(mt.height_m)) lines.push(`${T("Queda", "Drop")}: <b>${int(mt.height_m)} m</b>`);
    if (has(mt.whc_id)) lines.push(`${T("Patrimônio Mundial (UNESCO)", "World Heritage (UNESCO)")} nº ${esc(mt.whc_id)}`);
    if (has(mt.iphan)) lines.push(`${T("Patrimônio tombado (Iphan)", "Federally listed heritage (Iphan)")} ${muted(esc(mt.iphan))}`);
    if (has(tx(rule, "text"))) lines.push(muted(esc(tx(rule, "text"))));
    return lines.join("<br>");
  },
  /** A hex with some share in the shown kinds of protected area: where it is, the shares, and areas labelled here. */
  protected(cell, kinds, m) {
    const raw = m.w.raw;
    const county = raw.counties?.[raw.county?.[cell]]?.name;
    const state = raw.states?.[raw.owner?.[cell]]?.name;
    const lines = [];
    if (county || state) lines.push(`<b>${esc(join([county, state]))}</b>`);
    for (const k of kinds) {
      const p = k.pct[cell];
      if (p > 0) lines.push(`<span style="color:${esc(k.color)}">⬢</span> ${esc(tx(k, "name") || k.id)}: <b>${fixed(p, 0)}%</b> ${T("do hexágono", "of the hex")}`);
    }
    const shown = new Set(kinds.map((k) => k.id));
    const items = (m.protected?.itemsByCell.get(cell) || []).filter((it) => shown.has(it.kind));
    const colour = new Map(kinds.map((k) => [k.id, k.color]));
    for (const it of items.slice(0, 4)) lines.push(`<span style="color:${esc(colour.get(it.kind))}">•</span> ${esc(tx(it, "name"))}${has(it.km2) ? ` ${muted(`${int(it.km2)} km²`)}` : ""}`);
    if (items.length > 4) lines.push(muted(`+${int(items.length - 4)}`));
    return lines.join("<br>");
  },
};
