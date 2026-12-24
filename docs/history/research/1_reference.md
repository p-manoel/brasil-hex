# Track 1: teardown of karpathy.ai/usaciv

Date 2026-12-23. Labels: **V** = VERIFIED today (method given), **D** = DOCUMENTED (project's own docs), **E** = my estimate, **U** = UNVERIFIED.
Paths are relative to `SCRATCH/refsrc/usaciv/` (the official source zip, extracted), where SCRATCH = `<temporary folder, deleted>`.

## 0. Bottom line

1. **The full source is public and MIT-licensed**: `https://karpathy.ai/usaciv/usaciv-source.zip` (8,008,568 B, sha256 `52b3b2c3cf189b8ceff2376c48188db7ec88634d6a0f73ae254077ed50306314`), linked from the "?" dialog (`web/js/app/help.js`). It includes the Python pipeline, tests, data contracts and site. V (downloaded, opened). **Recommendation: fork it; do not rewrite.** Keep the MIT notice. The licence covers code only, not data (`README.md:218`).
2. **No framework, bundler, npm, WebGL or backend.** Vanilla ES modules + Canvas 2D; Python standard-library-only pipeline; plain JSON. V (code + live).
3. **"25 km" is the hex circumradius**, not its width: 43.3 km flat-to-flat, 1,624 km² per hex. The same grid on Brazil gives **5,244 land hexes**, not 15-20k. For 15-20k use R = 14.43 km (25 km flat-to-flat): **15,769 land hexes, 188x219 = 41,172 cells**. V (ran the project's own grid code on IBGE meshes). **The user must choose.**
4. **Porting bug found:** `Albers.inverse` is wrong for southern-hemisphere parallels (returns lon -933 for -54). Same formula in `terrain.js:405`. The forward projection is fine. Fix in section 2. V.
5. **At any candidate size many municipalities own no hex** (1,887 of 5,570 at R=14.43). The reference already has the needed mechanism (section 2.4).
6. Advisors are hand-written data dashboards, not AI and not recommendations. **Explorer is one of the advisors.** V.

## 1. Architecture

| Item | Finding | Evidence |
|---|---|---|
| Size | web/js 24,749 lines; pipeline 11,263; tests 2,639; css 1,381 | V `wc -l` |
| Entry | `index.html` loads one module, `js/main.js` | V |
| Boot data | `Promise.all` of world, cities, nation (required), lenses, sources, resources, states (optional) | `web/js/main.js:53` |
| After first frame | infrastructure, military, wonders, trade | `main.js:38`, `:1266` |
| Lazy | citizens, districts, counties, disasters through `app.loadData(name)`; a 404 loads as null | `main.js:1139` |
| Extensions | cityView, advisors, layers via dynamic `import()`; a failing one is skipped | `main.js:1270`, `web/js/ext/index.js:9` |
| Extension API | `window.__app`: registerStaticLayer, registerOverlay, registerMode/setMode, ui.dock, ui.addMapToggle, setHighlight, setLens, setBand, setResourceFilter, selectCity/State, flyTo, on/off/emit, hash.register, perf/stats | `main.js:1136-1254`, `docs/DATA_CONTRACTS.md:743` |
| URL state | `#lens= &city= &state= &at=x,y,z` + `view=city`, `advisor=`, `layers=`; z = log2(scale / home scale); lens/selection/mode push history, camera replaces | `web/js/app/urlstate.js`, `app/api.js:68`; V live |
| Pipeline | `Source` classes (fetch/process, manifest with url, sha256, date) -> interim JSON -> builders declaring `REQUIRES`/`PRODUCES` -> `web/data` -> `check()` | `pipeline/core/source.py`, `pipeline/build/*` |
| CLI | `uv run` ... list, fetch, process, build, check, all [--offline], serve, package; Python >= 3.11; first run ~500 MB | D README |
| Tests | 15 Python test files; hex maths tested against a shared fixture for Python and JS | V listing; **I did not run the suite** |

Module groups: core (`camera hex world terrain color format icons`), `render/` (map, banners, overlays, snapshot, `art/*`), `ui/`, `app/`, `ext/{cityView,advisors,layers}`.

## 2. Hex geometry

### 2.1 Reference grid (V, from code and world.json)
| Property | Value | Evidence |
|---|---|---|
| Layout | pointy-top, odd-r (odd rows shifted right), index = row*cols+col | `web/js/hex.js`, `pipeline/core/hexgrid.py` |
| Radius | R = 25.0 km circumradius; width sqrt(3)R = 43.3; row step 1.5R = 37.5; area 1,623.8 km² | `pipeline/build/world.py:19` |
| Projection | spherical Albers, R 6371.0088, parallels 29.5/45.5, lat0 37.5, lon0 -96 | `pipeline/core/geo.py:20` |
| Frame | country bbox + 200 km margin; origin top-left, y down; 5,002 x 3,302 km | `world.py:20`, `:272` |
| Cells | 117x90 = 10,530: 4,807 US land, 3,590 water, 2,133 foreign | world.json |

### 2.2 Ownership (`world.py:312-400`)
- 7 samples per hex: centre + 6 points at 60% of the way to each corner (`:317`). Land if more than half are land; owner = majority state, centre breaks ties. Tidal exception `:29`; sliver repair `:361`.
- County = centre sample if in the owner state, else most common in-state sample. All 7 are kept in `county_samples` for weighting.
- The Almanac says the hex belongs to the state "under its centre"; the code uses the majority. Follow the code.
- DC owns no hex.

### 2.3 Cities (`pipeline/build/cities.py`)
- 524 metro/micro areas with ACS 1-year data, not all places. True x,y at the principal city.
- `cell`: snapped to land (`:96`), moved up to 2 rings if taken (`:113`); larger cities choose first (`:268`).
- `footprint`: land cells with >=4 of 7 samples in member counties, always including its own cell (`:126-131`). 1,849 cells in total, max 44; 180 cities have one hex.

### 2.4 County values to hexes (`pipeline/build/lenses.py:215-262`). **Key for Brazil**
- County population is spread over hexes by its share of sample hits.
- **A county that no sample hits goes whole into the hex holding its centre** (`:234`), so population is conserved.
- Lens value = population-weighted mean. Density = people / hex land area.

### 2.5 Brazil test (V)
Script `SCRATCH/tools/1ref/brgrid.py`, using the project's `hexgrid.py`/`geo.py` on IBGE intermediate-quality meshes:
`https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?formato=application/vnd.geo+json&qualidade=intermediaria&intrarregiao=municipio` (HTTP 200; 3,382,388 B transferred, 12,307,459 B raw) and `...&intrarregiao=UF` (76,102 B / 251,135 B).
Trial Albers: parallels -2/-22, lat0 -12, lon0 -54. Mainland + 200 km margin = 4,669 x 4,708 km.

| R (km) | Flat-to-flat | Hex km² | Grid | Land hexes | Municipalities owning a hex | Hit by any of 7 samples | Smallest state |
|---|---|---|---|---|---|---|---|
| 25.00 | 43.3 | 1,624 | 109x127 = 13,843 | 5,244 | 2,146 / 5,570 | 4,710 | DF 3 |
| **14.43** | **25.0** | 541 | 188x219 = 41,172 | **15,769** | 3,683 / 5,570 | 5,427 | DF 11 |
| 12.50 | 21.7 | 406 | 217x253 = 54,901 | 21,009 | 4,110 / 5,570 | 5,487 | 13 |

- All 27 states own hexes at every size, so DF does not vanish as DC does. At 14.43: DF 11, SE 41, AL 52, RJ 82, AM 2,896 (max).
- Municipality area: p10 114, median 419, p90 2,744, max 160,214 km². The median is smaller than a 541 km² hex.
- 143 municipalities are missed by every sample at 14.43; the section 2.4 rule covers them. More samples (19) or true polygon weights would be better.
- "Land" here means inside IBGE polygons; lakes and estuaries were not subtracted.
- Oceanic islands: including them stretches the bbox east from 2,093 to 2,381 km. Keep them out of the main frame; use an inset or an info entry.
- **5,570 vs 5,571:** the IBGE localities API returns 5,571 municipalities; the mesh above has 5,570. The extra one is 5101837 Boa Esperança do Norte. Pin one vintage and map it.
- IBGE API also returns 510 immediate and 133 intermediate regions. **510 is close to the reference's 524 cities**: a natural "city" unit for the MVP.

### 2.6 Projection bug
With negative n, `rho0 - y` is negative, so `atan2(x, dy)` lands about 180° off.
Shipped output: (-54,-12) -> (-933.108,-12.0). Fix: `g = -1 if n < 0 else 1; theta = atan2(g*x, g*dy)`. Round-trip error after the fix 1.0e-13° (Brazil) and 3.6e-14° (US) on a 41x41 test lattice. V (`tools/1ref/invfix.py`).
Apply in `pipeline/core/geo.py:35-41` and `web/js/render/art/terrain.js:397-409`. Also ship `projection` parameters in world.json; today JS falls back to a constant keyed to the US grid (`terrain.js:382`).

## 3. Data files

All are plain JSON column arrays, integers rounded, percentages 0-100, `null` = no data (never 0). No binary, delta coding or typed arrays. Schemas: `docs/DATA_CONTRACTS.md` (line in table). V: parsed locally; Brotli sizes from the live Performance API.

| File | Raw B | gzip-6 B | Live br B | Load | Records | Schema line |
|---|---|---|---|---|---|---|
| world | 556,059 | 120,171 | 94,416 | boot | 10,530 cells, 3,109 counties, 60 river lines | 40 |
| cities | 899,352 | 212,769 | 135,872 | boot | 524 | 76 |
| nation | 4,585 | 1,543 | 1,252 | boot | 1 | 171 |
| lenses | 1,084,748 | 178,871 | 142,499 | boot | 19 lenses x cells | 184 |
| sources | 59,032 | 19,257 | 15,351 | boot | 31 | 722 |
| resources | 150,612 | 30,780 | 24,288 | boot | 618 sites, 21 types | 247 |
| states | 102,689 | 21,088 | 13,416 | boot | 49 (48 states + DC) | 139 |
| infrastructure | 190,150 | 49,029 | 35,332 | after frame 1 | 2,392 road + 1,357 rail links, 136 ports, 368 airports | 469 |
| military | 288,616 | 59,026 | 42,842 | after frame 1 | 660 sites, 30 ranges | 553 |
| trade | 71,047 | 18,828 | 14,043 | after frame 1 | 40 routes, 115 zones | 512 |
| wonders | 20,943 | 5,037 | 3,840 | after frame 1 | 52 | 632 |
| citizens | 954,558 | 157,056 | 93,817 | lazy | 524 | 332 |
| counties | 653,213 | 240,478 | 196,111 | lazy | 3,109 x 32 columns | 279 |
| disasters | 160,619 | 28,213 | 21,444 | lazy | counties + 60 recent | 681 |
| districts | 699,890 | 114,505 | 83,164 | lazy | 524 | 385 |
| **Total** | **5,896,113** | **1,256,651** | **917,687** | | | |

| Transfer | Encoded | Decoded | Basis |
|---|---|---|---|
| First load, idle (extensions included) | **803,945 B** | 4,422,414 B | V Performance API, 69 resources, no third-party hosts |
| Boot-blocking data only | ~427 KB | 2.86 MB | V sum of rows |
| Full session (City View + all 10 advisors opened) | **~1.27 MB** (data 917,687 + JS 337,517 + CSS 18,942) | ~7.1 MB | V Performance API after opening every view |

JS heap after the full session: 28 MB (V, `performance.memory`). Host: Brotli, `cache-control: max-age=3600`.

**Brazil at 15.8k land hexes (E):** per-hex lenses cost ~2 B gz per land hex each, so 19 lenses ~0.55-0.6 MB gz. Better: ship municipality columns once plus hex -> municipality weights and compute lenses in the browser; the same columns feed the Explorer.

## 4. Rendering

- **One offscreen canvas** = viewport + 160 css px margin (`main.js:46`). Pan = blit; zoom = scaled blit, re-rendered on settle; re-render leads the pan (`:47`). Idle warm-up of the next zoom's sprites (`:155`). Draws only on demand.
- **Z order** (`render/map.js:35`): water 10, land 20, grid 30, glyphs 40, rivers/borders 50, roads 55, rail 56, protected 57, restricted 58, cities 60, hubs 65, forts 66, wonders 67, plates 68, fog 70, resources 80, trade 85, labels 90. Hover, selection, highlight, banners and minimap are drawn per frame on top.
- **LOD** by hex radius in css px (`art/lod.js:14`): far <10, mid 10, near 22, close 44. Terrain glyphs from 7 (`terrain.js:57`); resource icons from 11, state headline sites below that (`map.js:355`); roads from 10, major roads 18 (`improvements.js:29-31`); yield row on banners >24; banner population floor 2M -> 0 (`banners.js:561`).
- **All art is procedural Canvas 2D**; no image assets except the social card. Sprites are cached with a 24M px (~96 MB) budget (`art/sprites.js:23`). Art + icon modules are ~9,700 lines.
- Hit testing: O(1) `cellAt` (`hex.js:30`) + banner rectangles + layer `hit()`. Minimap: pre-rendered. DPR: uncapped (`main.js:350`). Zoom range: 0.6x fit to 6 px/km (`camera.js:20`, `:39`).
- Mobile: below 700 px panels become bottom sheets, pinch supported (code); home view at 375x812 renders cleanly (V). Touch gestures not tested.

**Measured CPU time** (V; `app.perf`; Apple M5 Pro, 1440x900 @2x, high-end machine):

| Hex radius px | Cold static ms | Warm static ms | Per-frame median ms |
|---|---|---|---|
| 6.4 (home) | 12.4 | 13.0 | 0.5 |
| 12 | 75.9 | 20.4 | 0.6 |
| 24 | 91.7 | 7.4 | 1.0 |
| 48 | 60.3 | 5.1 | 1.7 |
| 90 | 39.5 | 5.4 | 1.3 |

These exclude rasterisation. A full render with forced pixel readback took 28-350 ms, very noisy. **Real FPS was not measured**: the browser pane throttles animation frames. Do not quote "60 fps verified".
**Brazil (E):** home view draws ~4x the cells, so ~50 ms JS per cache miss; panning remains a blit. Canvas 2D should be enough, but prove it with a 41k-cell prototype on a mid-range laptop and phone before considering WebGL.

## 5. Features

### 5.1 Lenses (19; V count, live check of Income)
Domains are the 2nd-98th percentile, rounded. Legend = histogram with a brushable band.

| id | Unit | Scale and domain | Source |
|---|---|---|---|
| density | people/km² | log 0.34-390 | acs_5yr |
| income | $ median household | linear 41k-110k | acs_5yr |
| home | $ median value | log 89k-690k | acs_5yr |
| poverty | % | 6.5-30 | acs_5yr |
| age | years | 31-54 | acs_5yr |
| foreign_born | % | 0.7-25 | acs_5yr |
| bachelors | % | 12-51 | acs_5yr |
| broadband | % | 72-95 | acs_5yr |
| commute | minutes | 13-33 | acs_5yr |
| homeownership | % | 55-84 | acs_5yr |
| uninsured | % | 3.6-22 | acs_5yr |
| veterans | % | 3.4-16 | acs_5yr |
| forest / farmland / developed | % of land | 0-84 / 0-87 / 0-27 | nlcd |
| faith | adherents per 100 | 0-100 | usrc_2020 |
| faith_tradition | 7 categories | n/a | usrc_2020 |
| amenities ("Wellbeing") | index, 100 = average county | 85-120 | cdc_places |
| disasters | declarations since 2000 | 0-18 | fema_declarations |

### 5.2 Other features
| Feature | What it is | Status |
|---|---|---|
| City View | Right dock, `#city=ID&view=city`: Citizens, Districts, Economy, Workforce, Resources, Compare (5 peers); rank medals, badge, member counties, sources under each block. Map shows the footprint and schematic district plaques | V live (San Jose) |
| Advisors | Left dock, `#advisor=ID`, 10 entries: energy, economy, people, prosperity, knowledge, land, military, commerce, culture, explorer (`ext/advisors/index.js:17`). Charts and tables with fixed prose; **no LLM text, no recommendations** | V live (all opened; Culture and Explorer inspected) |
| Explorer | `ext/advisors/views/explorer.js`. Levels: States / Metros / Counties. 63 metro fields + name, 56 numeric. Filters, sortable virtualised table, canvas scatter (X, Y, size, colour, log axes) | V live |
| Linking | Brushing the scatter selected 10 metros / 68 cells, dimmed the map and marked table rows; hover links both ways; "show as lens" button | V live |
| Yield reports | Click a top-bar yield: definition, breakdown, leaderboards (`ui/yieldReport.js`) | code |
| Search | `/`: cities + states, accent-insensitive (`app/search.js`), max 8 results | code |
| Map toggles | Roads, rail, ports and airports, military, wonders, trade routes + Resources | V live |
| Share | Copy link or 1600x900 PNG (`render/snapshot.js`, `app/share.js`) | code |
| Almanac | 7 pages: About, Yields, States, Terrain, Lenses, Resources, Sources; generated from data, every file URL listed | V live |
| Tooltips | Terrain, elevation, county/state, lens value, resources (`ui/tooltip.js:10`) | code |

## 6. Rules

**Yields** (`pipeline/build/yields.py:67`). Raw absolute numbers per city/state/nation. **No per-hex yields, no game scaling, no Faith yield.**

| Yield | Formula | National total |
|---|---|---|
| Food | agriculture workers | 1.73M |
| Production | manufacturing + construction + mining workers | 27.9M |
| Gold | GDP, current $ | $29.3T |
| Science | professional + information workers | 17.3M |
| Culture | arts, entertainment, recreation workers | 3.8M |

Withheld GDP cells are filled by accounting identities, then national proportions, and flagged (`yields.py:210`; 213 of 524 cities).

**Terrain** (`world.py:96-135`)
| Layer | Rule |
|---|---|
| Relief | peaks: mean >=2,700 m; mountains: std >=260 m or mean >=2,300 m; hills: std >=85 m; else flat. Easing when the lower 60% of samples is <400 m and spans <60 m. ETOPO1 every ~9 km |
| Cover | NLCD on a 2 km lattice (`:93`); urban if developed >=30% (`:60`), else largest group; forest split 3 ways; 11 classes |
| Water | ocean, coast (next to land or shallower than 200 m, `:30`), lake |

**Resources** (`pipeline/build/resources.py`; V counts)
| Group | Thresholds (count) |
|---|---|
| Power plants | nuclear all (54); hydro >=250 MW (56); coal >=1,000 (70); gas >=1,500 (35); pumped storage >=1,000 (10) |
| Summed per hex | wind >=500 MW (97); solar >=500 (66); battery >=400 (41); geothermal >=100 (5) |
| Mines | coal >=2M short tons/yr (53); metals >=100 employees (42); rare earths, uranium >=10 employees (3) |
| Oil and gas | shale plays thinned to ~1 hex in 4 (38 + 48) |

No agricultural resources exist; Brazil needs soy, coffee, cattle, cane etc. as new types.

**Wonders** (`pipeline/build/wonders.py:26`): 15 most-visited National Parks, 5 other park units, 20 universities by R&D (max 2 per metro), 12 hand-picked landmarks flagged `curated`. Rule text ships with the data.

**Districts** (`pipeline/build/districts.py:39-50`, table at `DATA_CONTRACTS.md:429`): 10 types from NAICS groups.
- Location quotient = metro share / national share. Shown if LQ >=1.25 and (>=1,000 jobs or >=1% of jobs), or a speciality has LQ >=3 with >=5,000 jobs or >=0.5%.
- Ranked by jobs above the national norm; max 5 per city; Harbor needs water. City badge from the strongest district.
- Doc mismatch: the contract prose says speciality ">= 1,000 jobs"; code uses 5,000 / 0.5%.

**Others:** Encampment = qualifying base + armed forces >=1% of 16+ population, or >=2,000 and >=0.3%. Citizens = largest-remainder figures (20 workforce, 10 age, 10 commute), specialists >=1.5x or <=0.67x national (`citizens.py:28`). Trade = 40 largest interstate flows >=250 km (`trade.py:38`). Per city: ranks, 5 peers, rent burden, growth, population series.

## 7. Sources and the Brazilian checklist
31 sources, all public, no API keys, 495 MB in total (V, sources.json). Candidates in the last column are leads for tracks 2 and 3, **U here**.

| Reference source | Contributes | Brazilian equivalent to verify |
|---|---|---|
| acs_1yr, acs_5yr, pep_population | people, income, housing, education, commute, industry | IBGE Censo 2022, PNAD, estimates (SIDRA) |
| bea_gdp | Gold | IBGE PIB dos Municípios |
| bls_qcew | districts, pay | RAIS / Novo CAGED by CNAE |
| cbsa_delineation | city definition | IBGE immediate regions or population arrangements |
| census_boundaries, census_gazetteer | polygons, points, area | IBGE malhas, localidades |
| etopo | relief, depth | same global source, or SRTM/TOPODATA |
| nlcd | land cover | MapBiomas + IBGE biomes |
| natural_earth, natural_earth_roads | neighbours, rivers, roads, rail | same; DNIT/ANTT for detail |
| eia_860m, eia_coal, eia_shale_plays | plants, coal, oil and gas | ANEEL SIGA/SIGEL, ANP, ANM |
| msha_mines | metals | ANM SIGMINE and production reports |
| usace_ports, faa_airports | ports, airports | ANTAQ, ANAC |
| faf5 | freight routes | no obvious equal (hardest) |
| nps_boundaries, nps_visits, nhl_landmarks | natural wonders, landmarks | ICMBio units and visits, IPHAN |
| ipeds, herd | universities, research | INEP, CAPES/CNPq |
| cdc_places | wellbeing | DataSUS |
| fema_declarations, noaa_billions | disasters | S2iD, CEMADEN |
| usrc_2020 | faith | Censo 2022 religion |
| mirta, dmdc_personnel, oldcc_spending | military | likely drop from the MVP |

## 8. Verdict

### Copy as is
Engine (hex, camera, cached static layer, sprites, LOD, hit testing), extension API, URL state, lens dock, Explorer, City View shell, Almanac, share, pipeline framework (sources, manifest, builders, checks), data-contract discipline, "null is not zero", rule text shipped with data.

### Change for Brazil
| Area | Change |
|---|---|
| Grid | Decide R = 14.43 (15.8k land hexes) or 25 (5.2k). Fits the user's 15-20k target: 14.43 |
| Projection | Brazil Albers parameters, inverse fix, `projection` in world.json |
| Units | Counties -> municipalities with area weights + centre rule; "cities" -> ~510 immediate regions, not 5,570 banners |
| Terrain rules | Relief thresholds are absolute and US-tuned; retune. The 2,700 m mean is unlikely to yield any peak in Brazil (U) |
| Terrain art | Remove US geography at `terrain.js:374-463` (Colorado Plateau, Great Basin, pivots west of 98°W, township fields). New art for Cerrado, Caatinga, Pantanal, Amazônia |
| Lenses | Municipality columns + weights, computed client-side; move sources.json out of boot |
| Faith | A yield must be newly defined; the reference only has a lens |
| Strings | `SITE_URL` and `CREDIT` (`app/share.js:7`, `:28`), social tags in index.html, capital fallback id 47900 (`world.js:113`), US Capitol art (`art/city.js:668`), pt-BR number and text formats. This list is not exhaustive |
| v2 | Keep stable IBGE ids and integer state index; neighbours derive from the grid; keep game state out of data files |

### Hard to replicate
1. Procedural art tuned to Brazilian biomes (~9,700 lines exist to adapt, not recreate).
2. Establishment jobs by CNAE per municipality, for districts.
3. Freight flows between regions.
4. Render cost at 4x the cells on phones.

### Licence
Code MIT, © 2026 Andrej Karpathy: reuse and modification allowed if the notice stays. README says all glyphs, icons and textures are original and drawn in code (`:224`), so the art is covered too. Do not reuse the US data files, name or social image. Religion data has its own terms (`:220`).

## 9. Not verified
Real FPS; behaviour on physical phones or low-end laptops; touch gestures; the upstream test suite; the pipeline end to end (I ran only its grid and projection modules); Share and yield reports (read in code only). All "E" numbers are estimates.
