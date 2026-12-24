// Terrain tables, ids and base colours of the map. world.json v3 ships its own `tables` (names and rules); the ones here
// are the fallbacks. Colours are the exception: they belong to the art, so the colours below always win and the tiles,
// the legends and the almanac can never disagree.
//
//   COVER, BIOME, RELIEF, FEATURE   ids fixed by docs/DATA_CONTRACTS.md, "world.json"
//   landRGB(w, i)                   tile colour of a land cell: cover × biome, blended with the cell's mixture
//                                   (world.js terrainColors uses it; hill-shading and fog of war are added there)
import { mix, parseHex } from "./color.js";

// v1 terrain codes of the original project. Only used to derive water/relief from files without those arrays.
export const V1_TERRAIN = [
  { id: 0, name: "Ocean", water: 1 }, { id: 1, name: "Coast", water: 2 }, { id: 2, name: "Lake", water: 3 },
  { id: 3, name: "Lowlands" }, { id: 4, name: "Plains" }, { id: 5, name: "High plains" }, { id: 6, name: "Plateau" },
  { id: 7, name: "Hills", relief: 1 }, { id: 8, name: "Mountains", relief: 2 }, { id: 9, name: "Alpine", relief: 3 },
];

export const COVER = Object.freeze({
  NONE: 0, RAINFOREST: 1, WOODLAND: 2, MOSAIC: 3, SCRUB: 4, GRASSLAND: 5, PASTURE: 6, CROP: 7, WETLAND: 8, URBAN: 9,
  BARE: 10, SAVANNA: 11, PLANTATION: 12,
});
export const BIOME = Object.freeze({ NONE: 0, AMAZONIA: 1, CERRADO: 2, CAATINGA: 3, MATA_ATLANTICA: 4, PAMPA: 5, PANTANAL: 6 });
export const RELIEF = Object.freeze({ FLAT: 0, HILLS: 1, MOUNTAINS: 2, PEAKS: 3 });
export const FEATURE = Object.freeze({
  RAINFOREST: 1, MATA_REMNANT: 2, CERRADO: 4, CAATINGA: 8, CAMPOS: 16, PANTANAL: 32, WETLAND: 64, DUNES: 128, PLATEAU: 256,
  FLOODPLAIN: 512,
});

const row = (id, key, name, name_en, color, rule, rule_en) => ({ id, key, name, name_en, ...(color ? { color } : {}), rule, rule_en });

export const DEFAULT_TABLES = {
  water: [
    row(0, "land", "Terra", "Land", null, "Pelo menos metade do hexágono é terra brasileira.", "At least half of the hex is Brazilian land."),
    row(1, "ocean", "Oceano", "Ocean", "#174a6e", "Mar com mais de 200 m de profundidade, longe da terra.", "Sea deeper than 200 m, away from land."),
    row(2, "coast", "Costa", "Coast", "#2b7899", "Mar junto à terra ou com menos de 200 m de profundidade.", "Sea next to land or shallower than 200 m."),
    row(3, "lake", "Lago", "Lake", "#3f93b8", "Água interior na maior parte do hexágono.", "Inland water covers most of the hex."),
  ],
  relief: [
    row(0, "flat", "Plano", "Flat", null, "Variação de altitude menor que 180 m.", "Elevation range under 180 m."),
    row(1, "hills", "Morros", "Hills", null, "Variação de altitude de 180 m ou mais.", "Elevation range of 180 m or more."),
    row(2, "mountains", "Serras", "Mountains", null, "Variação de altitude de 600 m ou mais.", "Elevation range of 600 m or more."),
    row(3, "peaks", "Picos", "Peaks", null, "Ponto mais alto a 2.000 m ou mais.", "Highest point at 2,000 m or more."),
  ],
  cover: [
    row(0, "none", "Sem dados", "Unknown", null, "", ""),
    row(1, "rainforest", "Floresta tropical", "Rainforest", "#1f5f3a", "Vegetação florestal na Amazônia ou na Mata Atlântica.", "Forest vegetation in Amazônia or the Mata Atlântica."),
    row(2, "woodland", "Mata", "Woodland", "#6f8638", "Vegetação florestal nos outros biomas.", "Forest vegetation in the other biomes."),
    row(3, "mosaic", "Mosaico de usos", "Farm mosaic", "#8faa50", "Pequenas lavouras, pastos e matas misturados.", "Small crops, pasture and woods mixed together."),
    row(4, "scrub", "Caatinga", "Thorn scrub", "#cbb488", "Vegetação campestre ou arbustiva na Caatinga.", "Open natural vegetation in the Caatinga."),
    row(5, "grassland", "Campo", "Grassland", "#9cc257", "Vegetação campestre fora do Cerrado e da Caatinga.", "Open natural vegetation outside the Cerrado and the Caatinga."),
    row(6, "pasture", "Pastagem", "Pasture", "#b3b85c", "Pastagem com manejo.", "Managed pasture."),
    row(7, "cropland", "Lavoura", "Cropland", "#a9ad3f", "Área agrícola.", "Cropland."),
    row(8, "wetland", "Área úmida", "Wetland", "#5f9a80", "Vegetação de áreas úmidas.", "Wetland vegetation."),
    row(9, "urban", "Área urbana", "Urban", "#a5968a", "Área artificial em pelo menos 20% da terra.", "Built-up on at least 20% of the land."),
    row(10, "bare", "Dunas e solo exposto", "Dunes and bare ground", "#efe3c4", "Areia, rocha ou solo exposto.", "Sand, rock or bare soil."),
    row(11, "savanna", "Cerrado", "Savanna", "#c0a14e", "Vegetação campestre ou savânica no Cerrado.", "Open natural vegetation in the Cerrado."),
    row(12, "plantation", "Silvicultura", "Tree plantation", "#4b8767", "Floresta plantada, como eucalipto e pinus.", "Planted forest, such as eucalyptus and pine."),
  ],
  biome: [
    row(0, "none", "Sem bioma", "No biome", null, "", ""),
    row(1, "amazonia", "Amazônia", "Amazônia", "#1f5f3a", "Bioma do IBGE com a maior área no hexágono.", "The IBGE biome with the largest area in the hex."),
    row(2, "cerrado", "Cerrado", "Cerrado", "#c0a14e", "Bioma do IBGE com a maior área no hexágono.", "The IBGE biome with the largest area in the hex."),
    row(3, "caatinga", "Caatinga", "Caatinga", "#cbb488", "Bioma do IBGE com a maior área no hexágono.", "The IBGE biome with the largest area in the hex."),
    row(4, "mata_atlantica", "Mata Atlântica", "Mata Atlântica", "#3a8246", "Bioma do IBGE com a maior área no hexágono.", "The IBGE biome with the largest area in the hex."),
    row(5, "pampa", "Pampa", "Pampa", "#9cc257", "Bioma do IBGE com a maior área no hexágono.", "The IBGE biome with the largest area in the hex."),
    row(6, "pantanal", "Pantanal", "Pantanal", "#6ba388", "Bioma do IBGE com a maior área no hexágono.", "The IBGE biome with the largest area in the hex."),
  ],
  features: [
    row(1, "rainforest", "Floresta densa", "Dense rainforest", "#1f5f3a", "Floresta em 50% ou mais da terra, na Amazônia ou na Mata Atlântica.", "Forest on 50% or more of the land, in Amazônia or the Mata Atlântica."),
    row(2, "mata_remnant", "Remanescente de Mata Atlântica", "Mata Atlântica remnant", "#3a8246", "Floresta em 10% a 50% da terra na Mata Atlântica.", "Forest on 10% to 50% of the land in the Mata Atlântica."),
    row(4, "cerrado", "Cerrado nativo", "Native cerrado", "#c0a14e", "Vegetação aberta em 40% ou mais da terra no Cerrado.", "Open vegetation on 40% or more of the land in the Cerrado."),
    row(8, "caatinga", "Caatinga nativa", "Native caatinga", "#cbb488", "Vegetação aberta em 40% ou mais da terra na Caatinga.", "Open vegetation on 40% or more of the land in the Caatinga."),
    row(16, "campos", "Campos do Pampa", "Pampa grassland", "#9cc257", "Vegetação aberta em 40% ou mais da terra no Pampa.", "Open vegetation on 40% or more of the land in the Pampa."),
    row(32, "pantanal", "Planície pantaneira", "Pantanal floodplain", "#6ba388", "Pantanal até 150 m de altitude.", "Pantanal at 150 m or lower."),
    row(64, "wetland", "Área úmida", "Wetland", "#5f9a80", "Áreas úmidas em 20% ou mais da terra.", "Wetland on 20% or more of the land."),
    row(128, "dunes", "Dunas", "Dunes", "#efe3c4", "Areia ou solo exposto em 10% ou mais da terra.", "Sand or bare soil on 10% or more of the land."),
    row(256, "plateau", "Planalto", "Plateau", "#b98f5a", "Terreno plano a 800 m ou mais de altitude.", "Flat land at 800 m or higher."),
    row(512, "floodplain", "Várzea", "Floodplain", "#4f8f73", "Terreno plano à beira de um grande rio.", "Flat land on a major river."),
  ],
};

// Merge the file's tables over the defaults (by id), so a missing name never breaks rendering. Colours stay ours.
export function resolveTables(tables) {
  const out = {};
  for (const key of Object.keys(DEFAULT_TABLES)) {
    const byId = new Map(DEFAULT_TABLES[key].map((t) => [t.id, { ...t }]));
    for (const t of tables?.[key] || []) {
      const d = byId.get(t.id) || {};
      byId.set(t.id, { ...d, ...t, ...(d.color ? { color: d.color } : {}) });
    }
    out[key] = [...byId.values()].sort((a, b) => a.id - b.id);
  }
  return out;
}

// --- base colours ----------------------------------------------------------------------------------------------

const coverRGB = DEFAULT_TABLES.cover.map((t) => (t.color ? parseHex(t.color) : null));

// Covers that look different from one biome to the next: [Amazônia, Cerrado, Caatinga, Mata Atlântica, Pampa, Pantanal].
const byBiome = (...hex) => [null, ...hex.map(parseHex)];
const BIOME_COVER = {
  [COVER.RAINFOREST]: byBiome("#1f5f3a", "#1f5f3a", "#1f5f3a", "#35793f", "#35793f", "#1f5f3a"),
  [COVER.WOODLAND]: byBiome("#4f7f3c", "#7d8a3a", "#a39a5a", "#4c8443", "#5f9147", "#548a5c"),
  [COVER.MOSAIC]: byBiome("#6f9a4b", "#a8a551", "#b9ab6c", "#7fa84d", "#93b553", "#7fa566"),
  [COVER.GRASSLAND]: byBiome("#aab25c", "#b5b055", "#bfb06c", "#a3b95b", "#9cc257", "#7db07a"),
  [COVER.PASTURE]: byBiome("#8fae50", "#bfae57", "#c9b679", "#a4b957", "#a2c05a", "#8db171"),
  [COVER.CROP]: byBiome("#98a93f", "#b0a83f", "#b0ac58", "#9fae42", "#a9bb4d", "#9bb060"),
};

/** The colour of a cover in a biome ([r, g, b]), or null for "no data". */
export const coverColor = (cover, biome = 0) => BIOME_COVER[cover]?.[biome] || coverRGB[cover] || null;

// pct group → the cover whose colour stands for it. Open vegetation and forest depend on the biome.
const OPEN = [COVER.GRASSLAND, COVER.GRASSLAND, COVER.SAVANNA, COVER.SCRUB, COVER.GRASSLAND, COVER.GRASSLAND, COVER.GRASSLAND];
const FOREST = [COVER.WOODLAND, COVER.RAINFOREST, COVER.WOODLAND, COVER.WOODLAND, COVER.RAINFOREST, COVER.WOODLAND, COVER.WOODLAND];
const PCT_COVER = [
  ["forest", (b) => FOREST[b]], ["open", (b) => OPEN[b]], ["pasture", () => COVER.PASTURE], ["crop", () => COVER.CROP],
  ["mosaic", () => COVER.MOSAIC], ["wetland", () => COVER.WETLAND], ["developed", () => COVER.URBAN], ["bare", () => COVER.BARE],
  ["plantation", () => COVER.PLANTATION],
];
const HIGHLAND = [170, 150, 108], ROCK = [122, 116, 98];

/** Tile colour ([r, g, b]) of land cell i before hill-shading. Works on a prepared world or anything with cover[],
 *  biome[], relief[], pct and raw.elev[] (biome may also sit in w.raw). */
export function landRGB(w, i) {
  const elev = w.raw.elev[i], cv = w.cover[i], b = (w.biome || w.raw.biome)?.[i] || 0;
  let c = coverColor(cv, b);
  if (!c) c = elevColor(elev);
  else {
    if (w.pct) {
      // Blend in the cell's mixture, so a farm cell with 40% forest reads greener than a pure one.
      let tot = 0, r = 0, g = 0, bl = 0;
      for (const [key, id] of PCT_COVER) {
        const p = w.pct[key]?.[i] || 0;
        const col = p ? coverColor(id(b), b) : null;
        if (!col) continue;
        tot += p; r += col[0] * p; g += col[1] * p; bl += col[2] * p;
      }
      if (tot > 0) c = mix(c, [r / tot, g / tot, bl / tot], cv === COVER.URBAN ? 0.15 : 0.35);
    }
    // High ground a little dustier.
    c = mix(c, HIGHLAND, Math.max(0, Math.min(1, (elev - 500) / 1000)) * 0.12);
  }
  return w.relief[i] >= 2 ? mix(c, ROCK, 0.16) : c;
}

// Elevation colour ramp for land without land-cover data (the neighbouring countries). No snow, even on the Andes.
const ELEV_STOPS = [
  [-100, "#4d8548"], [250, "#6b9350"], [700, "#949a5c"], [1400, "#a88f66"], [2600, "#94806a"], [4200, "#887c74"],
].map(([e, c]) => [e, parseHex(c)]);

export function elevColor(elev) {
  if (elev <= ELEV_STOPS[0][0]) return ELEV_STOPS[0][1];
  for (let k = 1; k < ELEV_STOPS.length; k++) {
    const [e1, c1] = ELEV_STOPS[k];
    if (elev <= e1) {
      const [e0, c0] = ELEV_STOPS[k - 1];
      return mix(c0, c1, (elev - e0) / (e1 - e0));
    }
  }
  return ELEV_STOPS[ELEV_STOPS.length - 1][1];
}

export const OCEAN_DEEP = parseHex("#0d2f4a");
export const OCEAN_DEEP_CSS = "#0d2f4a";
