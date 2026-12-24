// Art gallery: every piece of tile art side by side, drawn by the REAL art modules (render/art/*, icons.js,
// banners.js), so an artist's change shows up on reload. Open http://127.0.0.1:8765/dev/art.html.
//
// Sections: terrain specimens (biome and cover × relief at four zoom tiers), a synthetic landscape rendered by map.js
// drawStatic (coast, lake, river, borders, cities), real regions of the map, city tiles by population, water pieces,
// the static map layers (roads, rail, waterways, power lines, ports, airports, protected land, wonders) on the
// landscape, every site glyph, citizen figures, every icon, banners.
// Everything here is synthetic except the real regions and the banners, which read data/*.json.
import { prepareWorld, applyLens, terrainColors } from "../js/world.js";
import { resolveTables, COVER, BIOME, FEATURE } from "../js/terrain.js";
import { STATE_PALETTE } from "../js/color.js";
import { drawStatic } from "../js/render/map.js";
import { drawTerrainGlyphs, GLYPHS_MIN_RPX, terrainArtStats } from "../js/render/art/terrain.js";
import { drawCityTile, cityTileVisible, cityIsDot, cityClass } from "../js/render/art/city.js";
import { drawOceanTexture, drawWaterGlyphs, drawRivers } from "../js/render/art/water.js";
import { lodFor } from "../js/render/art/lod.js";
import { drawIcon, ICON_IDS, ALIASES } from "../js/icons.js";
import { drawBanners } from "../js/render/banners.js";
import { drawPort, drawAirport } from "../js/render/art/improvements.js";
import { drawWonder, drawPlaque, WONDER_KINDS, WONDER_MOTIFS, MOTIF_LABELS } from "../js/render/art/sites.js";
import { drawCitizen, citizenSVG, CITIZEN_KINDS, CITIZEN_ROWS } from "../js/render/art/people.js";
import { createModel, SITE_RULES } from "../js/ext/layers/model.js";
import { makeLayers } from "../js/ext/layers/layers.js";
import { tx } from "../js/i18n.js";

const R = 14.4338; // km, as in world.json
const TIERS = [8, 14, 28, 60]; // hex radius in css px: far, mid, near, close
const DPR = Math.min(2, window.devicePixelRatio || 1);
const opts = { outline: false, lodLabels: true };
const LABEL = "600 11px -apple-system, system-ui, sans-serif";
const SERIF = '12px "Palatino Linotype", Palatino, Georgia, serif';
const inkColor = () => getComputedStyle(document.body).getPropertyValue("--ink").trim() || "#efe4c6";
const dimColor = () => getComputedStyle(document.body).getPropertyValue("--ink-dim").trim() || "#b9ab88";

// --- helpers -----------------------------------------------------------------------------------------------------

function makeCanvas(host, cssW, cssH) {
  const cv = document.createElement("canvas");
  cv.width = Math.ceil(cssW * DPR);
  cv.height = Math.ceil(cssH * DPR);
  cv.style.width = `${cssW}px`;
  cv.style.height = `${cssH}px`;
  const wrap = document.createElement("div");
  wrap.className = "scroll";
  wrap.appendChild(cv);
  host.appendChild(wrap);
  const ctx = cv.getContext("2d");
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  return ctx;
}

function section(id, title, text) {
  const s = document.createElement("section");
  s.id = id;
  s.innerHTML = `<h2>${title}</h2>${text ? `<p>${text}</p>` : ""}`;
  document.getElementById("gallery").appendChild(s);
  return s;
}

function tierBlock(host, title, note = "") {
  const d = document.createElement("div");
  d.className = "tier";
  d.innerHTML = `<h3>${title}${note ? `<span class="muted">${note}</span>` : ""}</h3>`;
  host.appendChild(d);
  return d;
}

const tierName = (Rpx) => `${lodFor(Rpx)} · R ${Rpx}px`;

function text(ctx, str, x, y, { font = LABEL, color = inkColor(), align = "center", base = "middle" } = {}) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = base;
  ctx.fillText(str, x, y);
}

/** Put world point (wx, wy) at css (px, py) with `s` css px per km. */
function worldAt(ctx, px, py, wx, wy, s) {
  ctx.setTransform(DPR * s, 0, 0, DPR * s, DPR * (px - wx * s), DPR * (py - wy * s));
}

function hexPathAt(ctx, grid, i, f = 1) {
  const x = grid.cx(i), y = grid.cy(i);
  ctx.beginPath();
  ctx.moveTo(x + grid.corners[0][0] * f, y + grid.corners[0][1] * f);
  for (let k = 1; k < 6; k++) ctx.lineTo(x + grid.corners[k][0] * f, y + grid.corners[k][1] * f);
  ctx.closePath();
}

// States of the synthetic worlds: the art picks trees, crops and mountains by region.
const STATES = [["AM", "Norte"], ["MA", "Nordeste"], ["PE", "Nordeste"], ["BA", "Nordeste"], ["MG", "Sudeste"], ["RJ", "Sudeste"],
  ["SP", "Sudeste"], ["SC", "Sul"], ["RS", "Sul"], ["MS", "Centro-Oeste"], ["MT", "Centro-Oeste"], ["GO", "Centro-Oeste"]];
const st = (abbr) => STATES.findIndex((x) => x[0] === abbr);

// A world.json-shaped object for prepareWorld(). cell(c, r) → {owner, water, relief, cover, biome, features, elev, pct}.
function synthWorld(cols, rows, cell, { rivers = [] } = {}) {
  const n = cols * rows;
  const W = Math.sqrt(3) * R, H = 1.5 * R;
  const keys = ["forest", "open", "pasture", "crop", "mosaic", "wetland", "developed", "bare", "plantation", "loss"];
  const list = (v) => new Array(n).fill(v);
  const world = {
    version: 3, grid: { radius: R, cols, rows }, width: cols * W + W / 2, height: (rows - 1) * H + 2 * R, margin: 0,
    owner: list(0), county: list(-1), elev: list(200), elev_max: list(200), elev_range: list(0), water: list(0), relief: list(0),
    biome: list(0), cover: list(0), features: list(0), pct: Object.fromEntries(keys.map((k) => [k, list(0)])),
    tables: resolveTables(null), states: STATES.map(([abbr, region], k) => ({ fips: String(90 + k), abbr, name: abbr, region })),
    counties: [], rivers,
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c, d = cell(c, r), land = !d.water;
      world.owner[i] = d.owner ?? 0;
      world.water[i] = d.water ?? 0;
      world.relief[i] = land ? d.relief ?? 0 : 0;
      world.cover[i] = land ? d.cover ?? 0 : 0;
      world.biome[i] = land ? d.biome ?? 0 : 0;
      world.features[i] = land ? d.features ?? 0 : 0;
      world.elev[i] = d.elev ?? 200;
      world.elev_range[i] = [40, 220, 600, 1200][world.relief[i]];
      world.elev_max[i] = world.elev[i] + world.elev_range[i] / 2;
      for (const [k, v] of Object.entries(d.pct || {})) world.pct[k][i] = v;
    }
  }
  return world;
}

const PCT_KEY = { 1: "forest", 2: "forest", 3: "mosaic", 4: "open", 5: "open", 6: "pasture", 7: "crop", 8: "wetland", 9: "developed", 10: "bare", 11: "open", 12: "plantation" };
const RELIEF_ELEV = [250, 700, 1100, 2100];

// --- 1. terrain specimens --------------------------------------------------------------------------------------

const { AMAZONIA, CERRADO, CAATINGA, MATA_ATLANTICA, PAMPA, PANTANAL } = BIOME;
const FOREIGN_SPEC = { name: "Foreign land", owner: -2 };
const SPECIMENS = {
  "Natural cover": [
    { name: "Amazon forest", cover: COVER.RAINFOREST, biome: AMAZONIA, uf: "AM" },
    { name: "Atlantic Forest", cover: COVER.RAINFOREST, biome: MATA_ATLANTICA, uf: "RJ" },
    { name: "Araucaria (Sul)", cover: COVER.RAINFOREST, biome: MATA_ATLANTICA, uf: "SC", elev: 800 },
    { name: "Woodland, Cerrado", cover: COVER.WOODLAND, biome: CERRADO, uf: "GO" },
    { name: "Savanna, Cerrado", cover: COVER.SAVANNA, biome: CERRADO, uf: "GO", features: FEATURE.CERRADO },
    { name: "Scrub, Caatinga", cover: COVER.SCRUB, biome: CAATINGA, uf: "PE", features: FEATURE.CAATINGA },
    { name: "Grassland, Pampa", cover: COVER.GRASSLAND, biome: PAMPA, uf: "RS", features: FEATURE.CAMPOS },
    { name: "Grassland, Amazônia", cover: COVER.GRASSLAND, biome: AMAZONIA, uf: "AM" },
    { name: "Pantanal", cover: COVER.GRASSLAND, biome: PANTANAL, uf: "MS", features: FEATURE.PANTANAL },
    { name: "Wetland", cover: COVER.WETLAND, biome: AMAZONIA, uf: "AM", features: FEATURE.WETLAND },
    { name: "Dunes (Lençóis)", cover: COVER.BARE, biome: CERRADO, uf: "MA", features: FEATURE.DUNES },
    { name: "Bare", cover: COVER.BARE, biome: CAATINGA, uf: "BA" },
  ],
  "Worked land": [
    { name: "Pasture, Amazônia", cover: COVER.PASTURE, biome: AMAZONIA, uf: "AM" },
    { name: "Pasture, Cerrado", cover: COVER.PASTURE, biome: CERRADO, uf: "GO" },
    { name: "Pasture, Atlantic", cover: COVER.PASTURE, biome: MATA_ATLANTICA, uf: "MG" },
    { name: "Crops, Centro-Oeste", cover: COVER.CROP, biome: CERRADO, uf: "MT" },
    { name: "Crops, Sudeste", cover: COVER.CROP, biome: MATA_ATLANTICA, uf: "SP" },
    { name: "Crops, Sul", cover: COVER.CROP, biome: MATA_ATLANTICA, uf: "RS", elev: 400 },
    { name: "Crops, low Pampa", cover: COVER.CROP, biome: PAMPA, uf: "RS", elev: 40 },
    { name: "Crops, Caatinga", cover: COVER.CROP, biome: CAATINGA, uf: "PE" },
    { name: "Mosaic, humid", cover: COVER.MOSAIC, biome: MATA_ATLANTICA, uf: "SC" },
    { name: "Mosaic, dry", cover: COVER.MOSAIC, biome: CAATINGA, uf: "PE" },
    { name: "Plantation", cover: COVER.PLANTATION, biome: MATA_ATLANTICA, uf: "BA" },
    { name: "Urban", cover: COVER.URBAN, biome: MATA_ATLANTICA, uf: "SP" },
    FOREIGN_SPEC,
  ],
};

function renderTerrain() {
  const sec = section("terrain", "Terrain: biome and cover × relief",
    "Each hex: the tile colour from world.js, then <code>drawTerrainGlyphs()</code> from <code>render/art/terrain.js</code>. " +
    "Rows are relief; the last column of worked land is foreign land. Crop rows, tree kinds and mountain shapes follow the " +
    "biome, region and altitude; they are decoration, not crop data. Hex shading is off so every specimen is lit the same.");
  const reliefs = resolveTables(null).relief;
  for (const [title, specs] of Object.entries(SPECIMENS)) {
    const world = synthWorld(specs.length, 4, (c, relief) => {
      const q = specs[c];
      return { ...q, owner: q.owner ?? st(q.uf), relief, elev: Math.max(q.elev ?? 0, relief ? RELIEF_ELEV[relief] : q.elev ?? RELIEF_ELEV[0]), pct: { [PCT_KEY[q.cover] || "open"]: 85 } };
    });
    const w = prepareWorld(world, []);
    w.shadeK.fill(0); // even lighting for specimens
    w.terrainColors = terrainColors(w);
    applyLens(w, null);
    const { grid } = w;
    for (const Rpx of TIERS) {
      const s = Rpx / R;
      const colW = Math.max(Math.sqrt(3) * Rpx + 26, 92), rowH = Math.max(2 * Rpx + 30, 44);
      const left = 90, top = 40;
      const cssW = left + colW * specs.length + 10, cssH = top + rowH * 4 + 8;
      const ctx = makeCanvas(tierBlock(sec, `${title} · ${tierName(Rpx)}`, Rpx <= GLYPHS_MIN_RPX ? "glyphs are off at this size (flat colour only)" : ""), cssW, cssH);
      specs.forEach((q, c) => {
        const cut = q.name.lastIndexOf(" ");
        const lines = cut > 0 && q.name.length > 12 ? [q.name.slice(0, cut), q.name.slice(cut + 1)] : [q.name];
        lines.forEach((ln, k) => text(ctx, ln, left + colW * (c + 0.5), 12 + k * 13));
      });
      for (let r = 0; r < 4; r++) {
        text(ctx, tx(reliefs.find((t) => t.id === r) || { name: String(r) }, "name"), 8, top + rowH * (r + 0.5), { align: "left", color: dimColor() });
        specs.forEach((_, c) => {
          const i = r * grid.cols + c;
          worldAt(ctx, left + colW * (c + 0.5), top + rowH * (r + 0.5), grid.cx(i), grid.cy(i), s);
          hexPathAt(ctx, grid, i);
          ctx.fillStyle = w.colors[i];
          ctx.fill();
          if (opts.outline || Rpx > 11) {
            ctx.strokeStyle = opts.outline ? "rgba(255,240,200,.5)" : "rgba(0,0,0,.14)";
            ctx.lineWidth = 1 / s;
            ctx.stroke();
          }
          if (Rpx > GLYPHS_MIN_RPX) drawTerrainGlyphs(ctx, [i], w, { Rpx, s, lod: lodFor(Rpx) });
        });
      }
    }
  }
}

// --- 2. landscape scene (map.js drawStatic on a synthetic world) ----------------------------------------------------

function sceneWorld() {
  const cols = 26, rows = 16;
  const cityCells = new Map([[11 * cols + 20, 5.2e6], [8 * cols + 14, 3.1e5], [10 * cols + 9, 2.9e6], [4 * cols + 12, 7e4]]);
  const lake = new Set([6 * cols + 10, 6 * cols + 11, 7 * cols + 10, 5 * cols + 11]);
  const urban = new Set([10 * cols + 20, 11 * cols + 19, 12 * cols + 20, 12 * cols + 19, 11 * cols + 10]);
  const world = synthWorld(cols, rows, (c, r) => {
    const i = r * cols + c;
    if (c >= 23 || (c === 22 && (r < 5 || r > 12))) return { owner: -1, water: 1, elev: -300 - (c - 22) * 900 };
    if (c === 22 || (c === 21 && (r < 4 || r > 13))) return { owner: -1, water: 2, elev: -40 };
    if (c <= 1 || r === 0) return { owner: -2, relief: c === 0 && r > 6 ? 2 : 0, elev: c === 0 ? 1800 : 300 };
    if (lake.has(i)) return { owner: st("GO"), water: 3, elev: -20 };
    const north = r < 8;
    if (urban.has(i) || cityCells.has(i)) return { owner: st(c < 14 ? "GO" : north ? "BA" : "RJ"), biome: c < 14 ? CERRADO : MATA_ATLANTICA, cover: COVER.URBAN, pct: { developed: 75 } };
    if (r >= 14) return { owner: st("RS"), biome: PAMPA, cover: c % 5 ? COVER.GRASSLAND : COVER.CROP, features: FEATURE.CAMPOS, relief: c > 14 ? 1 : 0, elev: 180, pct: { open: 80 } };
    if (north) {
      if (c <= 6) return { owner: st("AM"), biome: AMAZONIA, cover: COVER.RAINFOREST, relief: r < 3 ? 2 : 0, elev: r < 3 ? 1200 : 90, pct: { forest: 95 } };
      if (c <= 9) return { owner: st("MT"), biome: AMAZONIA, cover: r % 3 ? COVER.PASTURE : COVER.RAINFOREST, pct: { pasture: 60, forest: 30 } };
      if (c <= 13) return { owner: st("GO"), biome: CERRADO, cover: COVER.SAVANNA, features: FEATURE.CERRADO, relief: r % 3 === 1 ? 1 : 0, elev: 600, pct: { open: 80 } };
      if (c >= 20 && r < 6) return { owner: st("MA"), biome: CERRADO, cover: COVER.BARE, features: FEATURE.DUNES, elev: 10, pct: { bare: 90 } };
      return { owner: st("PE"), biome: CAATINGA, cover: c % 4 ? COVER.SCRUB : COVER.MOSAIC, features: FEATURE.CAATINGA, relief: c === 17 ? 2 : 0, elev: 500, pct: { open: 80 } };
    }
    if (c <= 5) return { owner: st("MS"), biome: PANTANAL, cover: COVER.GRASSLAND, features: FEATURE.PANTANAL, elev: 110, pct: { wetland: 60 } };
    if (c <= 9) return { owner: st("MT"), biome: CERRADO, cover: c === 6 ? COVER.PASTURE : COVER.CROP, elev: 700, pct: { crop: 80 } };
    if (c <= 13) return { owner: st("SP"), biome: MATA_ATLANTICA, cover: r % 4 ? COVER.CROP : COVER.PLANTATION, elev: 600, pct: { crop: 80 } };
    if (c <= 16) return { owner: st("MG"), biome: MATA_ATLANTICA, cover: r % 2 ? COVER.CROP : COVER.PASTURE, relief: 1, elev: 900, pct: { pasture: 60 } };
    return { owner: st("RJ"), biome: MATA_ATLANTICA, cover: COVER.RAINFOREST, relief: c <= 19 ? 2 : 0, elev: 700, pct: { forest: 85 } };
  });
  const g = { W: Math.sqrt(3) * R, H: 1.5 * R };
  const at = (c, r) => [g.W * (c + 0.5 * (r & 1)), g.H * r];
  world.rivers = [
    { name: "Amazonas/Solimões", rank: 2, pts: [...at(1, 5), ...at(4, 4.2), ...at(7, 4.6), ...at(9, 6.2), ...at(10.6, 6.4)] },
    { name: "Outflow", rank: 3, pts: [...at(11, 7.4), ...at(13, 8.8), ...at(16, 8.4), ...at(19, 9.2), ...at(22, 9)] },
    { name: "Creek", rank: 6, pts: [...at(6.4, 12.6), ...at(5, 11), ...at(3, 9.6)] },
  ];
  const cities = [...cityCells].map(([cell, population], k) => ({
    id: `9000${k}`, name: ["Porto", "Campo", "Capital", "Vila"][k], cell, population, capital: k === 2,
  }));
  const w = prepareWorld(world, cities);
  applyLens(w, null);
  return w;
}

function renderScene() {
  const sec = section("scene", "Landscape",
    "A synthetic map drawn by <code>render/map.js drawStatic()</code> exactly as the app draws the real one: ocean, coast, a lake, " +
    "rivers, the six biomes, states with their border bands, foreign land in the west, urban fringe and four cities (one is the capital). " +
    "Edge fog is off.");
  const w = sceneWorld();
  const W = w.raw.width, H = w.raw.height;
  for (const Rpx of TIERS) {
    const s = Rpx / R;
    // The close tier shows the middle of the scene only.
    const crop = Rpx >= 44 ? { x0: W * 0.18, y0: H * 0.18, x1: W * 0.68, y1: H * 0.92 } : { x0: 0, y0: 0, x1: W, y1: H };
    const cssW = Math.ceil((crop.x1 - crop.x0) * s), cssH = Math.ceil((crop.y1 - crop.y0) * s);
    const ctx = makeCanvas(tierBlock(sec, tierName(Rpx), Rpx >= 44 ? "centre crop" : ""), cssW, cssH);
    drawStatic(ctx, { ...crop, s, dpr: DPR, cssW, cssH }, w, { lens: null, showResources: false, edgeFog: false, labels: true });
    if (opts.outline) {
      ctx.setTransform(DPR * s, 0, 0, DPR * s, -crop.x0 * DPR * s, -crop.y0 * DPR * s);
      ctx.beginPath();
      for (let i = 0; i < w.grid.size; i++) {
        const x = w.grid.cx(i), y = w.grid.cy(i);
        ctx.moveTo(x + w.grid.corners[0][0], y + w.grid.corners[0][1]);
        for (let k = 1; k < 6; k++) ctx.lineTo(x + w.grid.corners[k][0], y + w.grid.corners[k][1]);
        ctx.closePath();
      }
      ctx.strokeStyle = "rgba(255,240,200,.35)";
      ctx.lineWidth = 1 / s;
      ctx.stroke();
    }
  }
}

// --- real regions -------------------------------------------------------------------------------------------------

const REGIONS = [ // name, x, y (km in the world plane)
  ["Manaus: meeting of the waters", 1674, 1072], ["Lençóis Maranhenses", 3588, 1054], ["Pantanal", 2112, 2569],
  ["Sorriso: grain belt", 2175, 2071], ["Sertão, Pernambuco", 4025, 1682], ["Chapada Diamantina", 3700, 2244],
  ["São Paulo and Serra do Mar", 3110, 3380], ["Rio de Janeiro", 3440, 3270], ["Planalto Catarinense", 2700, 3800], ["Pampa", 2162, 4041],
];

async function renderRegions() {
  const sec = section("regions", "Real regions",
    "The real map (<code>data/world.json</code>, <code>data/cities.json</code>) through <code>drawStatic()</code> at R 28px, to judge the art in its real surroundings.");
  let world, cities;
  try {
    [world, cities] = await Promise.all(["world", "cities"].map(getData));
  } catch (err) {
    sec.insertAdjacentHTML("beforeend", `<p class="err">Could not load the map (${err.message}).</p>`);
    return;
  }
  const w = prepareWorld(world, cities);
  applyLens(w, null);
  const cssW = 560, cssH = 380, s = 28 / w.grid.R;
  const host = document.createElement("div");
  host.className = "regions";
  sec.appendChild(host);
  for (const [name, x, y] of REGIONS) {
    const ctx = makeCanvas(tierBlock(host, name), cssW, cssH);
    const vp = { x0: x - cssW / 2 / s, y0: y - cssH / 2 / s, x1: x + cssW / 2 / s, y1: y + cssH / 2 / s, s, dpr: DPR, cssW, cssH };
    drawStatic(ctx, vp, w, { lens: null, showResources: false, edgeFog: true, labels: false });
  }
}

const getData = (name) => fetch(`../data/${name}.json`).then((r) => {
  if (!r.ok) throw new Error(`data/${name}.json: HTTP ${r.status}`);
  return r.json();
});

// --- 3. city tiles ------------------------------------------------------------------------------------------------

function renderCities() {
  const sec = section("cities", "City tiles",
    "<code>render/art/city.js drawCityTile()</code> on a grassland hex, by population, plus the national capital. " +
    "At small zoom a city is a dot (<code>cityIsDot</code>) or hidden (<code>cityTileVisible</code>).");
  // One population per size class (render/art/city.js cityClass), labelled with the class.
  const pops = [8e4, 2.5e5, 8e5, 3e6, 2e7];
  const specs = pops.map((p, k) => ({ id: `c${k}`, name: `${p}`, population: p, capital: false, label: `${cityClass(p).id} · ${fmtPop(p)}` }));
  specs.push({ id: "cap", name: "Capital", population: 2.9e6, capital: true, label: "Capital (2.9M)" });
  const grass = "rgb(150,170,92)";
  for (const Rpx of TIERS) {
    const s = Rpx / R;
    const colW = Math.max(Math.sqrt(3) * Rpx + 40, 110), rowH = Math.max(2 * Rpx + 34, 60);
    const cssW = colW * specs.length + 10, cssH = rowH + 26;
    const ctx = makeCanvas(tierBlock(sec, tierName(Rpx)), cssW, cssH);
    specs.forEach((city, k) => {
      const px = colW * (k + 0.5), py = 22 + rowH / 2;
      text(ctx, city.label, px, 10, { color: dimColor() });
      // A plain land hex under the city (world units around (0, 0)).
      worldAt(ctx, px, py, 0, 0, s);
      ctx.beginPath();
      for (let j = 0; j < 6; j++) {
        const a = ((60 * j - 30) * Math.PI) / 180;
        const x = R * Math.cos(a), y = R * Math.sin(a);
        j ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = grass;
      ctx.fill();
      ctx.strokeStyle = opts.outline ? "rgba(255,240,200,.5)" : "rgba(0,0,0,.2)";
      ctx.lineWidth = 1 / s;
      ctx.stroke();
      if (!cityTileVisible(city, Rpx)) {
        text(ctx, "hidden", px, py, { color: "rgba(30,20,10,.7)" });
        return;
      }
      worldAt(ctx, px, py, 0, 0, s);
      drawCityTile(ctx, city, 0, 0, R, { Rpx, s, lod: lodFor(Rpx), stateColor: STATE_PALETTE[k % STATE_PALETTE.length], seed: 1000 + k * 37 });
      if (opts.lodLabels) text(ctx, cityIsDot(city, Rpx) ? "dot" : "tile", px, py + rowH / 2 - 2, { color: dimColor(), font: "10px -apple-system, system-ui, sans-serif" });
    });
  }
}

const fmtPop = (p) => (p >= 1e6 ? `${p / 1e6}M` : `${p / 1e3}K`);

// --- 4. water ----------------------------------------------------------------------------------------------------

function renderWater() {
  const sec = section("water", "Water",
    "Water tiles (deep ocean, ocean, coast, lake) with the wave texture and <code>drawWaterGlyphs()</code> from " +
    "<code>render/art/water.js</code>, and rivers by rank (1 = biggest) over land. Coast foam is visible in the landscape above.");
  const kinds = [
    { name: "Deep ocean", water: 1, elev: -4000 }, { name: "Ocean", water: 1, elev: -900 },
    { name: "Coast", water: 2, elev: -60 }, { name: "Lake", water: 3, elev: -20 }, { name: "Land", water: 0, elev: 200 },
  ];
  const world = synthWorld(kinds.length, 1, (c) => {
    const k = kinds[c];
    return k.water ? { owner: -1, water: k.water, elev: k.elev } : { owner: 0, cover: COVER.GRASSLAND, biome: PAMPA, elev: k.elev, pct: { open: 80 } };
  });
  const w = prepareWorld(world, []);
  w.shadeK.fill(0);
  w.terrainColors = terrainColors(w);
  applyLens(w, null);
  const { grid } = w;
  for (const Rpx of TIERS) {
    const s = Rpx / R;
    const colW = Math.max(Math.sqrt(3) * Rpx + 30, 100), rowH = Math.max(2 * Rpx + 26, 50);
    const riverW = Math.max(240, 8 * Rpx);
    const cssW = colW * kinds.length + riverW + 30, cssH = rowH + 26;
    const ctx = makeCanvas(tierBlock(sec, tierName(Rpx)), cssW, cssH);
    kinds.forEach((k, c) => {
      const px = colW * (c + 0.5), py = 22 + rowH / 2;
      text(ctx, k.name, px, 10, { color: dimColor() });
      const i = c;
      worldAt(ctx, px, py, grid.cx(i), grid.cy(i), s);
      hexPathAt(ctx, grid, i);
      ctx.fillStyle = w.colors[i];
      ctx.fill();
      if (k.water) {
        ctx.save();
        ctx.clip();
        // The texture is screen-space: give it a viewport whose origin puts this hex where it is on the canvas.
        const vp = { x0: grid.cx(i) - px / s, y0: grid.cy(i) - py / s, s, dpr: DPR };
        drawOceanTexture(ctx, vp);
        ctx.restore();
        worldAt(ctx, px, py, grid.cx(i), grid.cy(i), s);
        drawWaterGlyphs(ctx, [i], w, { Rpx, s, lod: lodFor(Rpx) });
      }
      if (opts.outline) {
        worldAt(ctx, px, py, grid.cx(i), grid.cy(i), s);
        hexPathAt(ctx, grid, i);
        ctx.strokeStyle = "rgba(255,240,200,.5)";
        ctx.lineWidth = 1 / s;
        ctx.stroke();
      }
    });
    // Rivers by rank on a land strip.
    const x0 = colW * kinds.length + 20, y0 = 22, h = rowH;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = w.colors[kinds.length - 1];
    ctx.fillRect(x0, y0, riverW, h);
    text(ctx, "Rivers, rank 1 · 3 · 5 · 8", x0 + riverW / 2, 10, { color: dimColor() });
    const ranks = [1, 3, 5, 8];
    const fake = {
      raw: {
        rivers: ranks.map((rank, k) => {
          const ry = (y0 + (h * (k + 0.6)) / (ranks.length + 0.2)) / s;
          const pts = [];
          for (let t = 0; t <= 12; t++) pts.push((x0 + 6 + (t / 12) * (riverW - 12)) / s, ry + Math.sin(t * 0.9 + k) * (h * 0.06) / s);
          return { name: `rank ${rank}`, rank, pts };
        }),
      },
    };
    ctx.setTransform(DPR * s, 0, 0, DPR * s, 0, 0);
    drawRivers(ctx, fake, { s, Rpx, lod: lodFor(Rpx), lens: false });
  }
}

// --- 5. icons ------------------------------------------------------------------------------------------------------

function renderIcons() {
  const ids = ICON_IDS.filter((id) => !(id in ALIASES)).sort();
  const sec = section("icons", `Icons (${ids.length})`,
    "Every icon in <code>icons.js</code> as drawn on the map by <code>drawIcon()</code>: medallions at 14, 20 and 32 px, then the bare glyph at 32 px. " +
    "Aliases are left out.");
  const cellW = 150, cellH = 64, perRow = Math.max(1, Math.floor((Math.min(window.innerWidth, 1800) - 60) / cellW));
  const rows = Math.ceil(ids.length / perRow);
  const ctx = makeCanvas(sec, cellW * perRow + 10, rows * cellH + 10);
  ids.forEach((id, k) => {
    const x = (k % perRow) * cellW + 8, y = Math.floor(k / perRow) * cellH + 6;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    let cx = x + 10;
    for (const size of [14, 20, 32]) {
      drawIcon(ctx, id, cx, y + 22, size);
      cx += size + 8;
    }
    drawIcon(ctx, id, cx + 12, y + 22, 32, { medallion: false, color: "#f8f0d8" });
    text(ctx, id, x + cellW / 2 - 8, y + 50, { color: dimColor(), font: "10.5px ui-monospace, Menlo, monospace" });
  });
  // Resource medallions with the value-pip ring (map.js passes 1–5 pips from the site's size within its type).
  const pipIds = ["r-nuclear", "r-wind", "r-solar", "r-iron", "r-oil"].filter((id) => ICON_IDS.includes(id));
  if (pipIds.length) {
    const c2 = makeCanvas(tierBlock(sec, "value pips (1–5) at 24 px"), 5 * 44 * pipIds.length / 2 + 40, 6 + 40 * Math.ceil(pipIds.length / 2));
    c2.setTransform(DPR, 0, 0, DPR, 0, 0);
    pipIds.forEach((id, k) => {
      for (let p = 1; p <= 5; p++) drawIcon(c2, id, 24 + ((k % 2) * 5 + p - 1) * 44, 24 + Math.floor(k / 2) * 40, 24, { pips: p });
    });
  }
}

// --- 6. banners ----------------------------------------------------------------------------------------------------

async function renderBanners() {
  const sec = section("banners", "City banners",
    "<code>render/banners.js drawBanners()</code> with real cities: short and long names, with and without a growth figure, " +
    "the capital and a selected city; first as seen zoomed out (name plate), then zoomed in (with the yield strip).");
  let cities, nation;
  try {
    [cities, nation] = await Promise.all(["cities", "nation"].map(getData));
  } catch (err) {
    sec.insertAdjacentHTML("beforeend", `<p class="err">Could not load the data for the banners (${err.message}).</p>`);
    return;
  }
  const big = cities.filter((c) => c.population >= 1e5 && c.cell != null);
  const byLen = [...big].sort((a, b) => a.name.length - b.name.length);
  const pick = [
    { c: byLen[0], note: "short name" },
    { c: byLen[byLen.length - 1], note: "long name" },
    { c: big.find((c) => Number.isFinite(c.growth) && c.growth > 0.05) || big[3], note: "fast growth" },
    { c: big.find((c) => Number.isFinite(c.growth) && c.growth < 0) || big[5], note: "shrinking" },
    { c: big[1] && { ...big[1], id: `${big[1].id}-nogrowth`, growth: null }, note: "no growth data" },
    { c: cities.find((c) => c.capital), note: "capital" },
    { c: big[0], note: "selected", selected: true },
  ].filter((p) => p.c);
  for (const Rpx of [6, 16, 30]) {
    const colW = Rpx > 24 ? 300 : Rpx < 8 ? 200 : 250, rowH = Rpx > 24 ? 92 : 70;
    const perRow = Math.max(1, Math.floor((Math.min(window.innerWidth, 1800) - 60) / colW));
    const rows = Math.ceil(pick.length / perRow);
    const cssW = colW * Math.min(perRow, pick.length) + 10, cssH = rows * rowH + 10;
    const ctx = makeCanvas(tierBlock(sec, Rpx > 24 ? "zoomed in (R 30px)" : Rpx < 8 ? "national view (R 6px, compact plates)" : "zoomed out (R 16px)"), cssW, cssH);
    // A fake world/camera: city k sits at "cell" k, whose centre is where its banner should stand.
    const pos = pick.map((p, k) => [colW * ((k % perRow) + 0.5), Math.floor(k / perRow) * rowH + rowH - 18]);
    const list = pick.map((p, k) => ({ ...p.c, cell: k, population: Math.max(p.c.population, 1e5) }));
    const w = {
      grid: { R: Rpx, cx: (i) => pos[i][0], cy: (i) => pos[i][1] },
      raw: { owner: pick.map((_, k) => k % STATE_PALETTE.length) },
      stateColor: STATE_PALETTE, dim: null,
    };
    const cam = { scale: 1, w: cssW, h: cssH, toScreen: (x, y) => [x, y] };
    const selected = list.find((c, k) => pick[k].selected) || null;
    const order = [...list].sort((a, b) => b.population - a.population);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    drawBanners(ctx, cam, w, { cities: order, selectedCity: selected }, nation.yields, nation);
    pick.forEach((p, k) => {
      text(ctx, p.note, pos[k][0], pos[k][1] + 6, { color: dimColor(), font: "10.5px -apple-system, system-ui, sans-serif" });
    });
  }
}

// --- 7. map layers (transport, power, protected land, wonders) ----------------------------------------------------

// Synthetic map-layer data on the landscape scene, drawn through the real layer factories (ext/layers/layers.js), so the
// gallery shows exactly what the app draws.
function sceneLayerData(w) {
  const { grid } = w;
  const cols = grid.cols;
  const at = (r, c) => r * cols + c;
  const walk = (start, dirs) => {
    const cells = [start];
    for (const d of dirs) cells.push(grid.neighbour(cells[cells.length - 1], d));
    return cells.filter((c) => c >= 0);
  };
  const links = (cells, cls, name) => cells.slice(1).map((b, k) => {
    const a = cells[k];
    return a < b ? [a, b, cls, name] : [b, a, cls, name];
  });
  const roads = [
    ...links(walk(at(11, 3), Array(18).fill(0)), 0, "BR-1"),
    ...links(walk(at(11, 14), [5, 5, 4, 5, 5, 4, 5]), 0, "BR-2"),
  ];
  const rail = [
    ...links(walk(at(9, 5), [0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 5, 5]), 0),
    ...links(walk(at(11, 12), [0, 0, 0, 0]), 0),
  ];
  const site = (cell, o) => ({ cell, x: grid.cx(cell), y: grid.cy(cell), state: "RJ", county: null, cbsa: null, ...o });
  const infrastructure = {
    roads, rail,
    waterways: links(walk(at(5, 2), [0, 0, 0, 0, 0, 0, 0, 0]), 0).map(([a, b]) => [a, b]),
    power_lines: [
      ...links(walk(at(13, 3), Array(16).fill(0)), 500),
      ...links(walk(at(13, 9), [5, 5, 5, 0, 5, 5]), 230),
    ].map(([a, b, kv]) => [a, b, kv]),
    ports: [
      site(at(11, 21), { id: "p1", name: "Porto", type: "coastal", rank: 1, tons: 1.6e8, year: 2025 }),
      site(at(5, 7), { id: "p2", name: "Porto fluvial", type: "inland", rank: 12, tons: 3e7, year: 2025 }),
    ],
    airports: [
      site(at(12, 18), { id: "AAA", name: "Porto", hub: "L", enplanements: 3e7, year: 2025 }),
      site(at(8, 15), { id: "BBB", name: "Campo", hub: "M", enplanements: 5e6, year: 2025 }),
      site(at(4, 13), { id: "CCC", name: "Vila", hub: "N", enplanements: 4e4, year: 2025 }),
    ],
  };
  const pct = (cells, v) => {
    const a = new Array(grid.size).fill(0);
    for (const c of cells) a[c] = v;
    return a;
  };
  const protectedLand = {
    kinds: [
      { id: "uc_integral", name: "Proteção integral", name_en: "Strict protection", color: "#2e8b57" },
      { id: "indigenous", name: "Terra Indígena", name_en: "Indigenous Land", color: "#b5651d" },
    ],
    pct: { uc_integral: pct([at(12, 17), at(13, 17), at(13, 18), at(12, 16)], 90), indigenous: pct([at(3, 3), at(3, 4), at(4, 3), at(4, 4), at(2, 4)], 95) },
    items: [],
  };
  const wonders = {
    rules: [], wonders: [
      site(at(4, 20), { id: "w1", name: "Dunas", short: "Dunas", kind: "natural", motif: "dunes", rule: "r", rank: 1, metrics: {} }),
      site(at(9, 18), { id: "w2", name: "Cidade colonial", short: "Cidade colonial", kind: "world", motif: "colonial", rule: "r", rank: 4, metrics: {} }),
      site(at(9, 12), { id: "w3", name: "Usina", short: "Usina", kind: "landmark", motif: "dam", rule: "r", rank: 2, metrics: {} }),
      site(at(13, 12), { id: "w4", name: "Universidade", short: "Universidade", kind: "university", motif: "university", rule: "r", rank: 6, metrics: {} }),
    ],
  };
  return { infrastructure, protected: protectedLand, wonders };
}

function renderLayers() {
  const sec = section("layers", "Map layers",
    "The static map layers (<code>ext/layers/layers.js</code> over <code>render/art/improvements.js</code> and " +
    "<code>render/art/sites.js</code>) on the synthetic landscape with made-up data: federal highways, rail (beside the road where " +
    "they share links), a waterway, power lines (500 kV heavier than 230 kV), ports, airports, protected and Indigenous land, " +
    "and the four wonder kinds with plaques (from R 30px). Lines start at R 10px.");
  const w = sceneWorld();
  const model = createModel(w);
  for (const [name, data] of Object.entries(sceneLayerData(w))) model.setData(name, data);
  const on = { roads: true, rail: true, water: true, power: true, ports: true, airports: true, conservation: true, indigenous: true, wonders: true };
  const layers = makeLayers(model, on);
  const W = w.raw.width, H = w.raw.height;
  for (const Rpx of TIERS) {
    const s = Rpx / R;
    const crop = Rpx >= 44 ? { x0: W * 0.12, y0: H * 0.3, x1: W * 0.62, y1: H * 0.98 } : { x0: 0, y0: 0, x1: W, y1: H };
    const cssW = Math.ceil((crop.x1 - crop.x0) * s), cssH = Math.ceil((crop.y1 - crop.y0) * s);
    const ctx = makeCanvas(tierBlock(sec, tierName(Rpx), Rpx >= 44 ? "centre crop" : ""), cssW, cssH);
    const T = {};
    drawStatic(ctx, { ...crop, s, dpr: DPR, cssW, cssH }, w, { lens: null, showResources: false, edgeFog: false, labels: true, layers, timings: T });
    const ms = Object.entries(T).filter(([k]) => k.startsWith("layer:")).map(([k, v]) => `${k.slice(6)} ${v.toFixed(1)}`).join(" · ");
    ctx.canvas.title = `layer ms (first paint, includes sprite painting): ${ms}`;
  }
}

function renderSites() {
  const sec = section("sites", "Sites",
    "Every site glyph at the four zoom tiers, at the size the map uses (<code>ext/layers/model.js SITE_RULES</code>): " +
    "wonders by kind and motif (<code>WONDER_MOTIFS</code>; gold star = top three of its rule), ports by tonnage tier, " +
    "airports by hub class, and plaques.");
  const grass = "rgb(150,170,92)";
  const groups = [
    ...Object.entries(WONDER_MOTIFS).map(([k, motifs]) => ({
      name: WONDER_KINDS[k]?.name || k,
      items: motifs.map((mo, j) => ({ label: MOTIF_LABELS[mo] || mo, kind: "wonder", w: k, motif: mo, rank: j === 0 ? 1 : 9 })),
    })),
    { name: "Ports & airports", items: [
      ...[0, 1, 2].map((t) => ({ label: `port tier ${t}`, kind: "port", tier: t, type: "coastal" })),
      { label: "river port", kind: "port", tier: 2, type: "inland" },
      ...["L", "M", "S", "N"].map((h, t) => ({ label: `airport ${h}`, kind: "airport", tier: t })),
    ] },
  ];
  for (const Rpx of TIERS) {
    const block = tierBlock(sec, tierName(Rpx));
    for (const grp of groups) {
      const colW = Math.max(Math.sqrt(3) * Rpx + 26, 124), rowH = Math.max(2.2 * Rpx + 30, 62);
      const perRow = Math.max(1, Math.floor((Math.min(window.innerWidth, 1800) - 60) / colW));
      const rows = Math.ceil(grp.items.length / perRow);
      block.insertAdjacentHTML("beforeend", `<h3 class="sub">${grp.name}</h3>`);
      const ctx = makeCanvas(block, colW * Math.min(perRow, grp.items.length) + 10, rows * rowH + 8);
      const s = Rpx / R;
      grp.items.forEach((it, k) => {
        const px = colW * ((k % perRow) + 0.5), py = Math.floor(k / perRow) * rowH + rowH / 2 + 2;
        worldAt(ctx, px, py, 0, 0, s);
        ctx.beginPath();
        for (let j = 0; j < 6; j++) {
          const a = ((60 * j - 30) * Math.PI) / 180;
          j ? ctx.lineTo(R * Math.cos(a), R * Math.sin(a)) : ctx.moveTo(R * Math.cos(a), R * Math.sin(a));
        }
        ctx.closePath();
        ctx.fillStyle = grass;
        ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,.2)";
        ctx.lineWidth = 1 / s;
        ctx.stroke();
        let px2 = 0;
        if (it.kind === "wonder") {
          px2 = SITE_RULES.wonder.size(it.rank, Rpx);
          drawWonder(ctx, it.w, 0, 0, px2 / s, { motif: it.motif, rank: it.rank });
        } else if (it.kind === "port") {
          px2 = SITE_RULES.port.size(it.tier, Rpx);
          drawPort(ctx, 0, 0, px2 / s, { tier: it.tier, type: it.type });
        } else {
          px2 = SITE_RULES.airport.size(it.tier, Rpx);
          drawAirport(ctx, 0, 0, px2 / s, { tier: it.tier });
        }
        text(ctx, it.label, px, py + rowH / 2 - 7, { color: dimColor(), font: "10px -apple-system, system-ui, sans-serif" });
      });
    }
  }
  // plaques
  const ctx = makeCanvas(tierBlock(sec, "Plaques", "drawPlaque at scale 1 and 1.2"), 640, 60);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawPlaque(ctx, "Lençóis Maranhenses", 110, 8, { kind: "natural" });
  drawPlaque(ctx, "Ouro Preto", 290, 8, { kind: "world", scale: 1.2 });
  drawPlaque(ctx, "Itaipu", 410, 8, { kind: "landmark" });
  drawPlaque(ctx, "USP", 520, 8, { kind: "university" });
}

function renderCitizens() {
  const sec = section("citizens", "Citizens",
    "<code>render/art/people.js</code>: every citizen kind of citizens.json, by row, drawn by <code>drawCitizen()</code> on canvas at " +
    "16, 24, 40 and 64 px (one neutral skin tone for every figure), then five variants (hair colour and a slight clothing shade only), greyed (<code>dim</code>) and on a disk; the last line is the HTML " +
    "version (<code>citizenSVG()</code>) at 28 px.");
  for (const [row, kinds] of Object.entries(CITIZEN_ROWS)) {
    const block = tierBlock(sec, row);
    const sizes = [16, 24, 40, 64];
    const colW = 210, rowH = 86;
    const perRow = Math.max(1, Math.floor((Math.min(window.innerWidth, 1800) - 60) / colW));
    const rows = Math.ceil(kinds.length / perRow);
    const ctx = makeCanvas(block, colW * Math.min(perRow, kinds.length) + 10, rows * rowH + 6);
    kinds.forEach((kind, k) => {
      const x0 = (k % perRow) * colW + 8, y0 = Math.floor(k / perRow) * rowH + 4;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      let x = x0;
      for (const sz of sizes) {
        drawCitizen(ctx, kind, x + sz / 2, y0 + 66 - sz / 2, sz);
        x += sz + 4;
      }
      text(ctx, CITIZEN_KINDS[kind].label, x0, y0 + 76, { color: dimColor(), align: "left", font: "10.5px -apple-system, system-ui, sans-serif" });
    });
    // variants, dim and disk
    const c2 = makeCanvas(block, kinds.length * 7 * 30 + 20, 40);
    c2.setTransform(DPR, 0, 0, DPR, 0, 0);
    kinds.forEach((kind, k) => {
      const bx = 12 + k * 7 * 30;
      for (let v = 0; v < 5; v++) drawCitizen(c2, kind, bx + v * 26, 20, 26, { variant: v });
      drawCitizen(c2, kind, bx + 5 * 26 + 4, 20, 26, { variant: 1, dim: true });
      drawCitizen(c2, kind, bx + 6 * 26 + 8, 20, 26, { variant: 2, disk: "#2c3a4a" });
    });
    const html = document.createElement("div");
    html.className = "scroll";
    html.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:4px";
    html.innerHTML = kinds.map((kind, k) => citizenSVG(kind, { size: 28, title: CITIZEN_KINDS[kind].label })).join("");
    block.appendChild(html);
  }
}

// --- go ------------------------------------------------------------------------------------------------------------

async function renderAll() {
  const main = document.getElementById("gallery");
  main.innerHTML = '<p class="muted" id="status">Rendering…</p>';
  const t0 = performance.now();
  const steps = [renderTerrain, renderScene, renderRegions, renderCities, renderWater, renderLayers, renderSites, renderCitizens, renderIcons, renderBanners];
  for (const step of steps) {
    try {
      await step();
    } catch (err) {
      console.error(err);
      main.insertAdjacentHTML("beforeend", `<p class="err">${step.name} failed: ${String(err.message || err)}</p>`);
    }
  }
  const st = document.getElementById("status");
  const ts = terrainArtStats();
  const mb = ((ts.pixels || 0) * 4) / 1e6;
  if (st) st.textContent = `Rendered in ${Math.round(performance.now() - t0)} ms · device pixel ratio ${DPR} · terrain sprites: ${ts.count ?? "?"} (${mb.toFixed(1)} MB, ${Math.round(ts.painted || 0)} ms painting). Edit render/art/*.js or icons.js and press Reload art.`;
}

const bind = (id, fn) => document.getElementById(id)?.addEventListener("change", (e) => fn(e.target.checked));
bind("opt-outline", (v) => { opts.outline = v; renderAll(); });
bind("opt-light", (v) => { document.body.classList.toggle("light", v); renderAll(); });
bind("opt-lod", (v) => { opts.lodLabels = v; renderAll(); });
document.getElementById("btn-reload")?.addEventListener("click", () => location.reload());
renderAll();
