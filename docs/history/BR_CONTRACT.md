# Brazil contract (overrides docs/DATA_CONTRACTS.md)

> **Historical record**, superseded by `docs/DATA_CONTRACTS.md`. See `docs/history/README.md`.

`docs/DATA_CONTRACTS.md` describes the original US project and still holds for anything not mentioned here. **Where they
differ, this file wins.** Decisions and numbers come from `RESEARCH_AND_ARCHITECTURE.md` and `research/*.md`.
Change this file only through the coordinator.

## 1. Conventions

- **Names kept from the original on purpose**, to avoid churn: `county`/`counties` = município, `cbsa` = city id,
  `fips` = 2-digit IBGE state code, `geoid` = 7-digit IBGE code. Codes are **strings**. Never compute the last digit of a code.
- **Text:** every human-readable field in a data file is pt-BR, with an English sibling: `name` + `name_en`,
  `label` + `label_en`, `description` + `description_en`, `note`, `rule`, `text`, `unit`... Proper names need no sibling.
  In JS use `T("português", "English")` and `tx(obj, "name")` from `web/js/i18n.js`. No other text mechanism.
- **Numbers in JS** only through `web/js/format.js` (locale-aware). Money is BRL in whole reais (`unit: "brl"`).
- `null` = unknown, never 0. SIDRA: `-` is 0, `X` is suppressed (null), `...` and `..` are null.
- **Statistical units: 5,570 municipalities**, sorted by code; that order is `world.counties` and every municipal array.
  5101837 Boa Esperança do Norte is not in it: it is in `munis.json.extra`, pointing at its parents.
- **Totals for states and the nation are summed from municipalities**, never from hexes.
- Grid and projection: only `pipeline/core/brgrid.py`. 193 x 214 cells, R 14.4338 km.
- Libraries allowed in the pipeline: numpy, shapely, pyproj, pyogrio, geopandas, rasterio, duckdb, openpyxl, remotezip.
- Every raw file goes through `Source.download()` or an equivalent that records URL, sha256, bytes and date in the manifest.
  Range or zip-member downloads and POST responses are saved under data/raw and recorded the same way.
- Outputs must be reproducible: sorted, fixed rounding, no timestamps in web/data.
- The product never uses the words Civilization, Civ, Civilopedia, Eureka, "Theater Square", "Holy Site", "Encampment",
  "Government Plaza" or "Commercial Hub". Working title: **Brasil em Hexágonos** / "Brazil in Hexes".

## 2. world.json (builder `world`)

Original shape, `version: 3`, plus `gridId`, and:

- `grid: {radius, cols, rows}`, `width`, `height`, `margin: 150`, `projection: {proj4, min_x, max_y, margin}`
- `states`: 27, sorted by IBGE code: `{"fips":"35","abbr":"SP","name":"São Paulo","region":"Sudeste"}`
- `counties`: 5,570 `{"geoid","name"}`
- `owner`: -1 water, -2 foreign land, else state index. Land = at least 50% of the hex is Brazilian land. `county` = the
  municipality with the largest area in the hex. Fernando de Noronha has exactly one forced land hex. Trindade, Martim Vaz and
  São Pedro e São Paulo do not exist on the map.
- `biome`: 0 none · 1 amazonia · 2 cerrado · 3 caatinga · 4 mata_atlantica · 5 pampa · 6 pantanal
- `elev`, `elev_max`, `elev_range` (p95 - p5 of land samples, m)
- `relief`: 0 flat · 1 hills (range >= 180) · 2 mountains (range >= 600 or max >= 2000) · 3 peaks (max >= 2000). No easing rule.
- `cover` ids (IBGE 2020 1 km grid; urban if class 1 >= 20% of land, else the largest group):
  0 none · 1 rainforest (class 6 in biomes 1, 4) · 2 woodland (class 6 elsewhere) · 3 mosaic (4, 11) · 4 caatinga scrub (10 in biome 3) ·
  5 grassland (10 in biomes 1, 4, 5, 6) · 6 pasture (3) · 7 cropland (2) · 8 wetland (9) · 9 urban (1) · 10 bare/dunes (14) ·
  11 savanna (10 in biome 2) · 12 plantation forest (5)
  Keys: `rainforest woodland mosaic scrub grassland pasture cropland wetland urban bare savanna plantation`.
- `pct` (0..100 ints of land): `forest, open, pasture, crop, mosaic, wetland, developed, bare, plantation`, plus
  `loss` = natural cover (6, 9, 10) lost 2000-2020 in percentage points, floor 0
- `features`: bitmask. 1 rainforest (forest >= 50 in biomes 1, 4) · 2 mata_remnant (forest 10-50 in biome 4) · 4 cerrado (open >= 40, biome 2) ·
  8 caatinga (open >= 40, biome 3) · 16 campos (open >= 40, biome 5) · 32 pantanal (biome 6 and elev <= 150) · 64 wetland (>= 20) ·
  128 dunes (bare >= 10) · 256 plateau (flat and elev >= 800) · 512 floodplain (flat, wetland + open + forest >= 40, on a major river)
- `tables`: water, relief, cover, biome, features: `{id, key, name, name_en, color, rule, rule_en}`
- `rivers` as in the original.

`_world` interim: `gridId, owner, county, water, cover, biome, pct, states, counties`, and `pairs` = parallel lists `cell, muni, area, people`
(weights as fractions; per municipality each sums to 1 over its land hexes). Municipalities with no land hex get their nearest land hex.

## 3. weights.json (builder `world`), eager

`{"version":1,"gridId","cells":[land cell ids],"start":[n+1 offsets],"muni":[index],"area":[uint16],"people":[uint16]}`
Weights are scaled so that each municipality sums to exactly 65535 in each column (largest remainder).

## 4. munis.json (builder `counties`), eager; munis_more.json, lazy

```jsonc
{"version":1,"vintage":"...","fields":[{"key":"population","label":"População","label_en":"Population","format":"int","unit":"pessoas",
  "unit_en":"people","year":2022,"basis":"residence|workplace|territory","agg":"sum|mean|none","source":"ibge_censo","description":"...","description_en":"..."}],
 "cols":{"population":[...5570], "...": []},
 "extra":[{"geoid":"5101837","name":"Boa Esperança do Norte","state":"MT","parents":["5106240","5107925"],"note":"...","note_en":"..."}]}
```
`munis.json` holds every column a lens or top-level panel uses, target <= 330 KB gzip; everything else goes to `munis_more.json`, same shape.
Fixed keys in munis.json (add numerators as needed): `cell` (its land hex: seat), `state` (index), `cbsa` (city id or null), `region` (immediate region code),
`tier`, `population, area_km2, pop2010, median_age, income_pc, gdp, gdp_pc, gap, gap_reason, workers, uninsured_workers, bolsa_familias, households,
adults25, degree, pop15, literate, internet, sewage, commuters, commute_long, beds, violent_deaths, attempted_killings, undetermined_deaths, race_white, race_black, race_mixed, race_asian, race_indigenous,
rel_catholic, rel_evangelical, rel_spiritist, rel_afro, rel_other, rel_none, rel_total, y_food, y_production, y_gold, y_science, y_culture, y_faith`.
`gap` = (GDP / (income_pc x population x 12)) / national ratio. Flag when >= 2.0. `gap_reason`: farm | industry | offices | null.
`munis_more.json`: the 21 CNAE sections by residence (`j_*`) and formal jobs (`f_*`), GDP by sector 2021, tenure, unemployment, crops, herds and the rest.

## 5. lenses.json (builder `lenses`): definitions only, eager

No per-hex values. Original fields (id, group, name, icon, emoji, unit, format, scale, domain, ramp, higher_is, source, description, note, year) plus `calc`:

| `calc` | Hex value |
|---|---|
| `{"kind":"ratio","num":"degree","den":"adults25","k":1}` | sum(w_people x num) / sum(w_people x den) x k. `num`/`den` may be a list of keys to add |
| `{"kind":"mean","col":"income_pc","by":"population"}` | mean weighted by w_people x by. Nulls skipped in both |
| `{"kind":"density","col":"population"}` | sum(w_people x col) / 541.27 |
| `{"kind":"change","col":"population","base":"pop2010"}` | sum(new) / sum(old) - 1 |
| `{"kind":"largest","cols":["rel_catholic", "..."]}` | index of the largest summed column (category) |
| `{"kind":"muni","col":"tier"}` | value of the hex's dominant municipality |
| `{"kind":"cell","path":"pct.forest","k":0.01}` | world.json column. `path` may be a list to add; `biome` allowed |

Ids: density, growth, age, race, tier, income, gdp_pc, gap, informality, bolsa_familia, degree, literacy, internet, sewage, commute, beds,
violent_deaths, undetermined_deaths, religion, biome, natural, farmland, loss, fires. Domains are p2-p98 of hex values, computed in Python with the same formulas.
`web/js/lensEngine.js` exports `computeLens(def, {world, weights, munis}) -> (number|null)[]`; the Python twin is `pipeline/build/lenses.py: hex_values`.
`fires` uses `munis.cols.fires` (count 2025, ratio to area_km2). They must agree: a shared test compares both.

## 6. Yields, nation.json, states.json, cities.json

Yields, in order: `food` (farm value added 2021, brl) · `production` (residents working in CNAE B-F, 2022, workers) · `gold` (GDP 2023, brl) ·
`science` (CAPES permanent faculty 2024, distinct people, `docentes`) · `culture` (residents working in CNAE R, 2022) ·
`faith` (local units of CNAE 94.91, CEMPRE 2024, `locais`). Icon ids `y-food y-production y-gold y-science y-culture y-faith`.
Expected national totals: 591.1 bn · 17.23 M · 10.94 tn · 78,961 · 862,564 · 215,537.

`industries` keys, one per CNAE section A-U: `agriculture mining manufacturing electricity water construction trade transport accommodation information finance
real_estate professional admin public_admin education health arts other domestic international`, plus `undefined`.

Economic shape shared by nation, state and city: `population, pop2010, growth, growth_years:[2010,2022], yields, workers, jobs{} (residence), formal_jobs{} (workplace),
formal_total, income_pc, unemployment, informality, tenure_rented, gdp, gdp_year:2023, gdp_by_sector{agro,industry,services,public} with gdp_sector_year:2021,
gap{ratio,flag,reason}, area_km2, degree_pct, sewage_pct, internet_pct, safety{years, violent_deaths, attempted_killings, undetermined_deaths}`. Rates are 0..1; `safety`
holds three-year sums. Nation and states also have `crime{year, vehicle_robbery, cargo_robbery, rape, police_killings}`, each `{n, rate}` or null.

- **cities.json**: 467 REGIC cities (tier 1A-3B, or >= 100,000 people), sorted by population. `id` = REGIC city code (string), `name, full, states[], capital`
  (Brasília only), `state_capital`, `tier`, `tier_name`, `x, y, cell, footprint[], counties[]` (member codes), `ranks`, `peers` + the shape above.
  Dropped: median_income, median_rent, home_value, rent_burden, pop_series, metro.
- **states.json**: world order; shape above + `fips, abbr, name, region, capital` (geoid), `capital_cell`, `neighbors[]` (indices, land borders), `cells`, `biomes{}` shares,
  `land{}` shares, `energy`, `label`, `ranks`.

## 7. Lazy city files

- **citizens.json**: original shape. Rows `workforce` (occupation groups, 10264), `age` (9514), `commute` (mode, 10332), `education` (10061), `religion` (9537, no specialists, no ranking).
- **districts.json**: original shape. `naics` keys hold CNAE divisions. 17 ids: `campus industry commerce business logistics harbor airfield culture leisure sanctuary garrison
  civic health agro mine utilities homes`. Mapping, rules and Portuguese names: `research/5_domain.md` section 4 (max 4 per city; `homes` never ranked). `counties` map omitted.
  Harbor needs a port from infrastructure.json within the footprint or one hex away. `icon` = `d-<id>`.

## 8. Map layers

- **infrastructure.json**: original shape. `road_classes`: `br` (federal highway). `ports.tons` metric tonnes of foreign trade where known, else null.
  `airports.enplanements` = 2025 boarded passengers. Also `power_lines: [[a, b, kV]]` hex links, `waterways: [[a, b]]`.
- **protected.json**: `{"version":1,"sources":[],"kinds":[{id: uc_integral | uc_sustentavel | indigenous, name, name_en, color}],"pct":{kind: [int per cell, 0-100]},"items":[{name, kind, cell, km2}]}`
- **resources.json**: original shape; `category: energy|mineral|agri` plus `class: bonus|luxury|strategic`. `state` = abbr, `cbsa` = city id.
- **wonders.json**: original shape; `kind: natural|world|landmark`, `curated` true for hand-picked.
- Not built: military, trade, disasters.

## 9. Interims of the municipal sources

- **`sidra`**: `{"tables": {NAME: {"period":"2022","muni":{"3550308":{"<v>|<cat>":number|null}}, "x":{"3550308":["<v>|<cat>"]}}}}`. `<cat>` = the category code of the
  classification that varies, `-` if none does (join with `;` if two vary). NAME as in `SCRATCH/tools/socio/pull.py`.
- **`ibge_localidades`**: `{"muni":{code:{name, uf, region_immediate, region_immediate_name}}}` · **`ibge_sedes`**: `{code:[lon,lat]}`
- **`regic`**: `{"muni":{code:{city, city_name, tier}}}` · **`capes`**: `{"muni":{code:{faculty, programs}}}` (counts only, no personal data)
- **`inep`**: `{"muni":{code:{enrol_inperson, institutions}}}` · **`cnes`**: `{"muni":{code:{beds}}}` · **`bolsa`**: `{"muni":{code:{families, registered}}}`

## 10. File ownership

Edit only files you own. If you need a change elsewhere, say so in your final report. Nobody commits.

Extra interim: **`inpe_fires`** `{"muni":{code:{fires}}}` (reference-satellite detections in 2025, by point in polygon or name match).

## 11. Additions (coordinator)

- Icon, figure and motif ids: `docs/ICONS.md`. Resource type ids = the `r-` ids without the prefix.
- **citizens.json** group keys = the figure keys in ICONS.md (`icon` = `c-<key>`): workforce manager…military, age child…elder, commute car…home, education edu0…edu3.
  The `religion` row has no `figures`. No `nativity` or `carpool`.
- **wonders.json** items carry `motif` (an id from ICONS.md). The browser uses it directly; there is no id-to-motif map in JS. Universities use `kind: "landmark"`, `motif: "university"`.
- Extension ownership: `web/js/ext/layers/**` (layers agent), `web/js/ext/cityView/**` (City View agent), `web/js/ext/advisors/**` (Advisors agent).
- **Science**: `y_science` counts permanent graduate faculty per municipality; a person active in two municipalities counts in each. National sum of municipalities 78,977;
  distinct people 74,597. Unit "docentes" / "faculty"; the description says a person can count in more than one municipality. This replaces 78,961 "distinct people" in section 6.
- **pop2010** is on 2022 boundaries (IBGE 4709), so municipalities created after 2010 have values; sum 190,755,799.
- **Lens weights**: any `calc` of kind `ratio`, `mean` or `density` may carry `"w": "area"`; the municipality weights are then the `area` column instead of `people`. Default `people`.
  `fires` uses `"w": "area"`, so uninhabited hexes have values.
- **Loading order**: the first frame needs only world, cities, states, nation and lenses. `weights.json` and `munis.json` (521 KB gzip as built) load right after it; lenses,
  search and tooltips that need them wait or show a loading state.
- **citizens.json as built**: ages 0-14, 15-29, 30-59, 60+; the commute row has no `home` group (not in the source table).
- **Published totals**: state and national `area_km2` (4714) and formal jobs by section (9528) use IBGE's own state and national rows, because municipal sums miss the big lagoons and
  withheld cells. Everything else is still summed from municipalities. `formal_lower` lists cells that remain partial. This overrides section 1.
- `munis.json.extra[].values` holds what newer sources report for Boa Esperança do Norte; `survey` in nation and states includes it. `districts.json` has `approx` / `sub_approx`.
- Ranks: equal values share a rank; zero has none (except growth).
