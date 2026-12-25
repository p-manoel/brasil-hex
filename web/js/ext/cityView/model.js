// City View data model: everything the city screen and its map layer show, derived from cities.json, nation.json,
// world.json, resources.json and (when loaded) munis.json + weights.json. Pure functions over app.data / app.w.
import { royalty } from "../../format.js";
import { T, tx } from "../../i18n.js";
import { computeLens, HEX_KM2 } from "../../lensEngine.js";
import { nameOf } from "./text.js";

// Industry (CNAE section) → medallion colour. Icons are i-<key> (icons.js).
export const INDUSTRY_COLOR = {
  agriculture: "#4f7a2a", mining: "#6a5038", manufacturing: "#9a5a22", electricity: "#2a5f86", water: "#2a6f86",
  construction: "#8a5426", trade: "#8a6a1e", transport: "#3d5f73", accommodation: "#6e3a5e", information: "#25557e",
  finance: "#7a6420", real_estate: "#6b4a2f", professional: "#2b4f8a", admin: "#4b5a68", public_admin: "#3a5a4a",
  education: "#2a3f7a", health: "#7a2f2f", arts: "#5b3a7e", other: "#4b4b4b", domestic: "#5a4a5e",
  international: "#3a5a6a", undefined: "#4a5260",
};

// Land-use groups of a hex (world.json pct keys); `cover` gives the map colour.
export const LAND = [
  { key: "built", label: T("Área urbana", "Built-up"), icon: "l-density", cover: 9, keys: ["developed"] },
  { key: "crop", label: T("Lavouras", "Cropland"), icon: "l-farmland", cover: 7, keys: ["crop"] },
  { key: "pasture", label: T("Pastagem", "Pasture"), icon: null, cover: 6, keys: ["pasture"] },
  { key: "forest", label: T("Floresta", "Forest"), icon: "l-natural", cover: 1, keys: ["forest", "plantation"] },
  { key: "mosaic", label: T("Uso misto", "Mixed use"), icon: null, cover: 3, keys: ["mosaic"] },
  { key: "open", label: T("Campo e áreas úmidas", "Open land and wetland"), icon: null, cover: 5, keys: ["open", "wetland", "bare"] },
];

export const industryName = (nation, key) => {
  const e = tx(nation, "industries")?.[key];
  return nameOf(e, key);
};

/**
 * CNAE sections of one job basis, biggest first. kind "residence" = city.jobs / city.workers, "workplace" =
 * city.formal_jobs / city.formal_total. The two are never mixed. A null count stays null ("sem dados").
 */
export function jobSections(city, nation, kind = "residence") {
  const n = nation?.nation || {};
  const [field, totalKey] = kind === "workplace" ? ["formal_jobs", "formal_total"] : ["jobs", "workers"];
  const total = city[totalKey] ?? null;
  const nTotal = n[totalKey] ?? null;
  const lower = new Set(kind === "workplace" ? city.formal_lower || [] : []);
  return Object.entries(city[field] || {})
    .filter(([, v]) => v !== 0)
    .map(([key, jobs]) => {
      const share = jobs != null && total > 0 ? jobs / total : null;
      const natShare = nTotal > 0 && n[field]?.[key] != null ? n[field][key] / nTotal : null;
      return {
        key, jobs, share, natShare, lq: share != null && natShare > 0 ? share / natShare : null,
        lower: lower.has(key) && jobs != null, label: industryName(nation, key),
        color: INDUSTRY_COLOR[key] || "#3a4a5e", icon: `i-${key}`,
      };
    })
    .sort((a, b) => (b.jobs ?? -1) - (a.jobs ?? -1));
}

/** Member municipalities from munis.json (columns in world.counties order), biggest first. */
export function memberRows(city, world, munis) {
  if (!munis?.cols || !world?.counties) return null;
  const at = new Map(world.counties.map((c, i) => [c.geoid, i]));
  const col = (k, i) => munis.cols[k]?.[i] ?? null;
  return (city.counties || [])
    .filter((g) => at.has(g))
    .map((g) => {
      const i = at.get(g), pop = col("population", i), area = col("area_km2", i);
      return {
        geoid: g, name: world.counties[i].name, state: world.states[col("state", i)]?.abbr ?? "",
        population: pop, income_pc: col("income_pc", i), density: pop != null && area > 0 ? pop / area : null,
      };
    })
    .sort((a, b) => (b.population ?? -1) - (a.population ?? -1));
}

function landOf(w, cell) {
  if (!w.pct) return null;
  let best = null, tot = 0;
  for (const g of LAND) {
    const v = g.keys.reduce((a, k) => a + (w.pct[k]?.[cell] || 0), 0);
    tot += v;
    if (!best || v > best.share) best = { ...g, share: v };
  }
  if (!best || tot <= 0) return null;
  return { ...best, share: best.share / 100 };
}

// Residents per hex (the hex's share of each municipality's people), computed once per loaded pair of files.
const peopleCache = new WeakMap();
function residentsByCell(world, weights, munis) {
  if (!weights || !munis) return null;
  let v = peopleCache.get(munis);
  if (!v) {
    const d = computeLens({ calc: { kind: "density", col: "population" } }, { world, weights, munis });
    peopleCache.set(munis, (v = d.map((x) => (x == null ? null : x * HEX_KM2))));
  }
  return v;
}

/** Everything the City View shows for one city. */
export function buildModel(app, city, { munis, weights } = {}) {
  const { w } = app;
  const { nation, resources } = app.data;
  const grid = w.grid;
  const owner = w.raw.owner;
  const stateIdx = city.cell != null ? owner[city.cell] : -1;
  const stateRGB = w.stateColor[stateIdx] || [201, 164, 92];

  const footprint = (Array.isArray(city.footprint) && city.footprint.length ? city.footprint : [city.cell])
    .filter((c) => c != null && c >= 0);
  const mask = new Set(footprint);

  // Resource sites of the city (resources.json items tagged with this city id), biggest first per category.
  const typeById = new Map((resources?.types || []).map((t) => [t.id, t]));
  const sites = [];
  (resources?.items || []).forEach((it, index) => {
    if (it.cbsa === city.id) sites.push({ item: it, index, type: typeById.get(it.type) || null });
  });
  const catRank = { energy: 0, mineral: 1, agri: 2 };
  sites.sort((a, b) => (catRank[a.type?.category] ?? 3) - (catRank[b.type?.category] ?? 3)
    || (b.item.value ?? 0) - (a.item.value ?? 0));
  const siteCells = new Map(); // cell -> [site]
  for (const s of sites) {
    if (s.item.cell == null) continue;
    if (!siteCells.has(s.item.cell)) siteCells.set(s.item.cell, []);
    siteCells.get(s.item.cell).push(s);
  }

  const people = residentsByCell(w.raw, weights, munis);
  const tiles = footprint.map((cell) => ({
    cell, x: grid.cx(cell), y: grid.cy(cell), residents: people?.[cell] ?? null, land: landOf(w, cell),
    isCity: cell === city.cell,
  }));

  // District plaques go on footprint hexes near the centre with no resource site and no other city; the rest sit
  // in a row inside the city's own hex. The city's banner stands over the hexes just north of it.
  const cx = grid.cx(city.cell), cy = grid.cy(city.cell), R = grid.R;
  const cost = (c) => {
    const dx = grid.cx(c) - cx, dy = grid.cy(c) - cy;
    return Math.hypot(dx, dy) + (dy < -0.5 * R && dy > -3.2 * R && Math.abs(dx) < 3 * R ? 3 * R : 0);
  };
  const free = footprint
    .filter((c) => c !== city.cell && !siteCells.has(c) && !w.cityByCell.has(c))
    .sort((a, b) => cost(a) - cost(b) || a - b);

  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of footprint) {
    const x = grid.cx(c), y = grid.cy(c);
    x0 = Math.min(x0, x - R); x1 = Math.max(x1, x + R);
    y0 = Math.min(y0, y - R); y1 = Math.max(y1, y + R);
  }

  const peers = (city.peers || []).map((id) => app.cityById.get(id)).filter(Boolean);
  const states = (city.states || []).map((abbr) => {
    const i = w.raw.states.findIndex((s) => s.abbr === abbr);
    return { abbr, index: i, name: i >= 0 ? w.raw.states[i].name : abbr };
  });

  return {
    city, nation, counties: w.raw.counties, stateIdx, stateRGB, states, footprint, mask, tiles,
    residentsSum: tiles.reduce((a, t) => a + (t.residents || 0), 0),
    sites, siteCells, free, districts: [], placed: [], inCity: [], peers,
    bbox: Number.isFinite(x0) ? { x0, y0, x1, y1 } : null,
  };
}

/**
 * Put the city's districts on the map (schematic positions): the first ones on the free footprint hexes nearest
 * the city, the rest in a row inside the city's own hex. list = [{id, short, mapLq, color, icon, …}].
 */
export function placeDistricts(m, list) {
  const ds = (list || []).map((d) => ({ ...d, lq: d.mapLq ?? null, mark: d.mapMark || "" }));
  m.districts = ds;
  m.placed = [];
  m.inCity = [];
  ds.forEach((d, k) => {
    if (k < m.free.length) m.placed.push({ ...d, cell: m.free[k] });
    else m.inCity.push(d);
  });
}

/** How many cities have a non-null rank for this key (the "of N"). */
export function rankCount(cities, key) {
  let n = 0;
  for (const c of cities) if (c.ranks?.[key] != null) n++;
  return n;
}

/** A resource value with its unit, short ("3,9 GW", "120 mil t"). */
export function resourceValue(item, type, compact) {
  const v = item.value;
  if (!Number.isFinite(v)) return "";
  if (type?.source === "cfem") return royalty(v);
  const u = (type && tx(type, "unit")) || "";
  if (u === "MW") return v >= 1000 ? `${compact(Math.round(v / 100) / 10)} GW` : `${compact(Math.round(v))} MW`;
  return `${compact(v)} ${u}`.trim();
}
