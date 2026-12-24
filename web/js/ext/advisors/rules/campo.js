// Campo: farm output, crops, herds and the land they use. `needs`: munis_more.json (crops, herds, residents' farm work).
import { T, b, int, share, reais, words, counted, fixed, esc } from "./engine.js";

function farmShare(c) {
  const h = c.obj.gdp_by_sector, a = c.nat.gdp_by_sector;
  const f = c.total("y_food"), p = c.total("population");
  if (!h || !a || !f || !p) return null;
  const sum = (o) => (["agro", "industry", "services", "public"].some((k) => o[k] == null) ? null : o.agro + o.industry + o.services + o.public);
  const H = sum(h), A = sum(a);
  if (!H || !A) return null;
  const here = h.agro / H, all = a.agro / A;
  const base = { id: "farm-share", title: T("Peso do campo na economia", "Farming's weight in the economy"), src: ["gdp"], year: "2021", basis: "territory", lens: "farmland" };
  const caveat = T("Valor adicionado da agropecuária: lavouras, criação, florestas e pesca. Não inclui a indústria de alimentos. 2021 é o último ano por setor.", "Farm value added: crops, livestock, forestry and fishing. The food industry is not included. 2021 is the last year by sector.");
  if (!c.br) {
    return {
      ...base, caveat,
      html: T(`A agropecuária gera ${b(share(here))} do valor adicionado ${esc(c.of)}, contra ${share(all)} no país (2021). São ${esc(reais(f.here))}, ou ${b(share(f.share))} da produção do campo brasileiro.`,
        `Farming generates ${b(share(here))} of value added ${esc(c.of)}, against ${share(all)} nationally (2021). That is ${esc(reais(f.here))}, or ${b(share(f.share))} of Brazil's farm output.`),
      viz: { type: "bars", rows: [{ label: c.name, v: here, text: share(here), me: true }, { label: T("Brasil", "Brazil"), v: all, text: share(all) }] },
    };
  }
  const col = c.data.levels.states.column("y_food").v;
  const top = [...c.data.levels.states.rows].sort((x, y) => col[y.k] - col[x.k]).slice(0, 5);
  const three = top.slice(0, 3).reduce((s, r) => s + col[r.k], 0) / f.all;
  return {
    ...base, caveat,
    html: T(`A agropecuária gerou ${b(reais(f.here))} em 2021, ${b(share(all))} do valor adicionado do país. ${c.uf(top[0])}, ${c.uf(top[1])} e ${c.uf(top[2])} somam ${b(share(three))} disso.`,
      `Farming generated ${b(reais(f.here))} in 2021, ${b(share(all))} of the country's value added. ${c.uf(top[0])}, ${c.uf(top[1])} and ${c.uf(top[2])} make up ${b(share(three))} of it.`),
    viz: { type: "bars", rows: top.map((r) => ({ label: r.name, v: col[r.k], text: reais(col[r.k]), uf: r.k })) },
  };
}

/** The municipality with the most farm output, and how many of its residents work on farms. */
function farmPlace(c) {
  if (!c.has("y_food") || c.n < 5) return null;
  const f = c.cols.y_food;
  if (c.idx.some((i) => f[i] == null)) return null;
  const list = [...c.idx].sort((x, y) => f[y] - f[x]);
  const t = list[0];
  const rank = c.data.all.filter((i) => f[i] > f[t]).length + 1;
  const work = c.has("j_agriculture") && c.cols.j_agriculture[t] != null && c.cols.workers[t] > 0 ? c.cols.j_agriculture[t] / c.cols.workers[t] : null;
  const jobs = work == null ? "" : T(` Dos moradores ocupados, ${b(share(work))} trabalham no campo (2022).`, ` Of its working residents, ${b(share(work))} work in farming (2022).`);
  return {
    id: "farm-place", title: T("Maior produção do campo", "Largest farm output"), src: work == null ? ["gdp"] : ["gdp", "jobs"], year: work == null ? "2021" : "2021 · 2022", basis: "territory", lens: "farmland",
    explore: { level: "munis", x: "food_pc", y: "j_farm_pct" },
    html: T(`${c.muni(t)} tem a maior produção agropecuária ${esc(c.of)}: ${b(reais(f[t]))} em 2021${c.br ? "" : rank === 1 ? ", também a maior do país" : `, a ${int(rank)}ª do país`}.${jobs}`,
      `${c.muni(t)} has the largest farm output ${esc(c.of)}: ${b(reais(f[t]))} in 2021${c.br ? "" : rank === 1 ? ", also the largest in the country" : `, number ${int(rank)} in the country`}.${jobs}`),
    viz: { type: "bars", rows: list.slice(0, 5).map((i) => ({ label: c.data.names[i], sub: c.br ? c.data.uf[c.data.stateOf[i]] : "", v: f[i], text: reais(f[i]), muni: i })) },
  };
}

const CROP = {
  crop_soy: ["soja", "soya"], crop_maize: ["milho", "maize"], crop_sugarcane: ["cana-de-açúcar", "sugar cane"], crop_coffee: ["café", "coffee"],
  crop_rice: ["arroz", "rice"], crop_wheat: ["trigo", "wheat"], crop_beans: ["feijão", "beans"],
};
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** Soya nationwide; for a state, the crop of which it grows the largest part. Totals are IBGE's own for Brazil and states. */
function crops(c) {
  const keys = Object.keys(CROP).filter((k) => c.has(k));
  if (!keys.length) return null;
  const base = { id: "crops", title: T("Lavouras", "Crops"), src: ["crops"], year: "2025", basis: "territory", lens: "farmland" };
  const rows = keys.map((k) => ({ k, ...c.total(k) })).filter((r) => r.here > 0 && r.all > 0).sort((x, y) => y.share - x.share);
  if (c.br) {
    const t = rows.find((r) => r.k === "crop_soy");
    if (!t) return null;
    const v = c.data.levels.states.rows.map((r) => ({ r, ...c.table.sum(t.k, r.idx) })).sort((x, y) => y.v - x.v);
    if (v.some((x) => x.v == null || x.lower)) return null;
    return {
      ...base,
      html: T(`O Brasil colheu ${b(counted(t.all, "tonelada", "toneladas"))} de ${T(...CROP[t.k])} em 2025. ${c.ufWith(v[0].r, "The")} respondeu por ${b(share(v[0].v / t.all))}.`, `Brazil harvested ${b(`${words(t.all)} tonnes`)} of ${T(...CROP[t.k])} in 2025. ${c.ufWith(v[0].r, "The")} accounted for ${b(share(v[0].v / t.all))}.`),
      viz: { type: "bars", rows: v.slice(0, 5).map((x) => ({ label: x.r.name, v: x.v, text: share(x.v / t.all), uf: x.r.k })) },
    };
  }
  const t = rows[0];
  if (!t || t.share < 0.02) return null; // a sliver of the crop says little about the place
  return {
    ...base,
    html: T(`${esc(c.The)} colheu ${b(share(t.share))} da safra brasileira de ${T(...CROP[t.k])} em 2025: ${b(counted(t.here, "tonelada", "toneladas"))}.`, `${esc(c.The)} harvested ${b(share(t.share))} of Brazil's ${T(...CROP[t.k])} crop in 2025: ${b(`${words(t.here)} tonnes`)}.`),
    viz: { type: "bars", rows: rows.slice(0, 5).map((r) => ({ label: cap(T(...CROP[r.k])), v: r.share, text: share(r.share) })) },
  };
}

function cattle(c) {
  const h = c.total("herd_cattle"), p = c.total("population");
  if (!h || !p) return null;
  const per = h.here / p.here, all = h.all / p.all;
  const more = (r) => T(`${fixed(r, r < 0.1 ? 2 : 1)} por habitante`, `${fixed(r, r < 0.1 ? 2 : 1)} per resident`);
  return {
    id: "cattle", title: T("Gado bovino", "Cattle"), src: ["herds", "pop"], year: "2025 · 2022", basis: "territory", lens: "farmland",
    explore: { level: "munis", x: "cattle_pc", y: "food_pc" },
    html: c.br
      ? T(`O país tem ${b(counted(h.here, "bovino", "bovinos"))}: ${b(more(per))}.`, `The country has ${b(`${words(h.here)} cattle`)}: ${b(more(per))}.`)
      : T(`${esc(c.The)} tem ${b(counted(h.here, "bovino", "bovinos"))}: ${b(more(per))}, contra ${fixed(all, 1)} no país.`, `${esc(c.The)} has ${b(`${words(h.here)} cattle`)}: ${b(more(per))}, against ${fixed(all, 1)} nationally.`),
    viz: { type: "strip", key: "cattle_pc" },
  };
}
function farmland(c) {
  const h = c.land(), a = c.land(true);
  if (!h || !a) return null;
  const f = (l) => l.crop + l.pasture + l.plantation + l.mosaic;
  const cmp = share(f(h)) === share(f(a)) ? T("a mesma parte do país", "the same share as the country") : T(`contra ${share(f(a))} no país`, `against ${share(f(a))} nationally`);
  return {
    id: "farmland", title: T("Terra em uso agropecuário", "Land in farm use"), src: ["land"], year: "2020", basis: "territory", lens: "farmland",
    html: T(`Em 2020, lavouras, pastagens com manejo, florestas plantadas e mosaicos rurais ocupavam ${b(share(f(h)))} da área ${esc(c.of)}${c.br ? "" : `, ${esc(cmp)}`}. As lavouras sozinhas, ${b(share(h.crop))}.`,
      `In 2020, cropland, managed pasture, planted forest and rural mosaics covered ${b(share(f(h)))} of the area ${esc(c.of)}${c.br ? "" : `, ${esc(cmp)}`}. Cropland alone, ${b(share(h.crop))}.`),
    viz: { type: "parts", parts: [
      { label: T("Lavouras", "Cropland"), v: h.crop, color: "#c98500" }, { label: T("Pastagem com manejo", "Managed pasture"), v: h.pasture, color: "#199e70" },
      { label: T("Floresta plantada", "Planted forest"), v: h.plantation, color: "#3987e5" }, { label: T("Mosaico rural", "Rural mosaic"), v: h.mosaic, color: "#9085e9" }, { label: T("Outros usos", "Other"), v: Math.max(0, 1 - f(h)), color: "#5b6673" },
    ] },
    caveat: T("Média dos hexágonos do mapa: um valor aproximado. O mosaico reúne as áreas de ocupação mista em região de floresta ou de campo; a vegetação campestre natural fica fora.", "Average of the map's hexes: an approximate value. Mosaics are areas of mixed occupation in forest or grassland; natural grassland is not included."),
  };
}

export const rules = [farmShare, farmPlace, crops, cattle, farmland];
export const measures = ["food_pc", "y_food", "j_farm_pct", "cattle_pc"];
export const needs = ["more"];
