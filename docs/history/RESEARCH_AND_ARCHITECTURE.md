# Brazil as a strategy-game map: research and architecture

> **Historical record**, written before the build; current facts are in `docs/DECISIONS.md`. See `docs/history/README.md`.

Tested on 2026-12-23. Nothing has been built yet.

**How to read the evidence.** "Tested" means a real request, computation or code read done that day. "Estimate" and "not tested" are marked where they apply. The five detailed research reports are in [`research/`](research/); where one disagrees with this document, this document wins.

## Contents

1. [Recommendation](#1-recommendation)
2. [Reference teardown](#2-reference-teardown)
3. [Conflicts found and how they were settled](#3-conflicts-found-and-how-they-were-settled)
4. [Data source matrix](#4-data-source-matrix)
5. [Architecture](#5-architecture)
6. [Game rules for Brazil](#6-game-rules-for-brazil)
7. [Data schema, ready for v2](#7-data-schema-ready-for-v2)
8. [Build plan](#8-build-plan)
9. [Risks](#9-risks)
10. [What has not been verified](#10-what-has-not-been-verified)

---

## 1. Recommendation

**Fork the original.** Its full source is public under the MIT licence, including the pipeline, tests and hand-coded art. Its unmodified renderer drew a Brazil-sized test world of about 41,000 cells without errors. A rewrite in Vite, TypeScript and WebGL would rebuild around 25,000 lines of working JavaScript to fix one problem that smaller patches can address.

| Topic | Decision |
|---|---|
| Starting point | Fork `usaciv-source.zip` (MIT) |
| Grid | Pointy-top hexes, 25 km flat to flat (circumradius 14.434 km, 541 km²): about 15,650 land hexes, about 42,000 cells with sea and neighbours |
| Projection | Equal-area azimuthal (LAEA) centred on 13°S 54°W |
| Statistical units | 5,570 municipalities, plus one post-census municipality as a registry entry |
| Cities with banners | 467 cities from IBGE's REGIC 2018 study. All municipalities stay searchable |
| Pipeline | The fork's Python framework, plus shapely, pyproj, rasterio and DuckDB, on Python 3.14 |
| Shipped data | Columnar JSON. Municipality columns plus a hex weight table; lenses are computed in the browser |
| Front end | The fork's plain ES modules and Canvas 2D, plus redraw patches. WebGL only as a fallback |
| Size budget, gzipped | About 1.4 MB to start, 2.9 MB in total (partly estimated) |
| Raw downloads | About 400 MB for the MVP, 120 MB for the first slice, no logins |
| Language | Portuguese first, English second |

### Decisions for you

| # | Question | Default used here |
|---|---|---|
| 1 | Keep the look of the original, or create your own? | Keep it. An original visual identity is the one good reason to rewrite the front end |
| 2 | Is a Faith yield based on registered religious organisations acceptable? | Yes, with its limits stated in the app (section 6.2) |
| 3 | What is the public name? | Avoid "Civilization" and "Civ" in the title and URL. Not legal advice |

---

## 2. Reference teardown

Source: `https://karpathy.ai/usaciv/usaciv-source.zip` (8,008,568 bytes, linked from the "?" dialog). The licence covers code and code-drawn art, not the data. Details: [`research/1_reference.md`](research/1_reference.md).

### 2.1 How it is built

| Part | Finding |
|---|---|
| Front end | Plain ES modules, no framework, bundler or npm. 24,749 lines of JS |
| Renderer | Canvas 2D. One cached off-screen picture slightly larger than the window: panning copies it, zooming scales it and then redraws |
| Art | All procedural. No image files except the social card |
| Pipeline | Python standard library only, 11,263 lines, with a manifest of URL, hash and date for every raw file |
| Data | 15 JSON files, 5.9 MB raw. `null` means unknown, never zero |
| Extensions | City View, Advisors and map layers load as plug-ins through `window.__app` |
| Links | View state lives in the URL hash: lens, city, advisor, position |
| Backend | None |

**Transfer measured live (Brotli):** 804 KB for the first load, 1.27 MB after opening every view.

### 2.2 Grid

- Pointy-top hexes, odd rows shifted right, 117 × 90 = 10,530 cells, of which 4,807 are US land.
- **Its "25 km" is the circumradius**, so hexes are 43.3 km wide. The same setting on Brazil gives only about 5,200 land hexes. Your target of 15,000–20,000 needs hexes that are 25 km wide.
- Each hex samples 7 points to decide its state and county. A county that no sample hits goes whole into the hex holding its centre, so population is conserved.

### 2.3 Features

| Feature | What it does |
|---|---|
| Lenses | 19, with a histogram legend you can brush |
| City View | Citizens, Districts, Economy, Workforce, Resources, Compare |
| Advisors | 10 fixed dashboards of charts and tables. No generated text or recommendations |
| Explorer | One of the 10 advisors: sortable table and scatter plot, linked both ways with the map |
| Yields | Food, Production, Gold, Science, Culture: raw totals per city, state and nation. **No Faith yield and no per-hex yields** |
| Other | Search, share as link or PNG, Almanac generated from the data, minimap, layer toggles |

### 2.4 What must change for Brazil

| Area | Change |
|---|---|
| Projection code | The inverse Albers formula fails for southern parallels: longitude −54 returns −933. Our projection avoids it |
| Relief | US thresholds are absolute. They give Brazil 86 mountain hexes and no peaks |
| Terrain art | US-specific regions are hard-coded in `terrain.js:374-463`. Brazilian biomes need new art |
| Yields | Three of the five formulas mislead in Brazil (section 6.2) |
| Text | US strings, number formats, share text and social tags |

---

## 3. Conflicts found and how they were settled

The research tracks disagreed on several points. I checked these against live data.

| Conflict | Settled as | Why |
|---|---|---|
| **Projection:** IBGE's Albers (EPSG:10857) or a custom LAEA | **LAEA** | Both are equal-area. Worst shape distortion is 2.0° for LAEA and 7.3° for Albers; at Chuí, shapes stretch 3% against 13%. The JavaScript only uses the projection in US-specific art that we replace, so LAEA costs nothing extra |
| **Municipality count:** 5,570 or 5,571 | **5,570 for statistics** | IBGE's registry and v4 boundaries have 5,571; the Censo, GDP and formal-jobs tables have 5,570. The extra is Boa Esperança do Norte (5101837), created in 2025. Use the v3 boundaries (5,570) for weights, and give it its own entry that points to its parents, Sorriso and Nova Ubiratã |
| **City unit:** 510 immediate regions or REGIC cities | **467 REGIC cities** | In the median region, the main city has only 45% of residents, so its name would mislabel the rest. REGIC cities are defined by commuting links, like US metros. Regions remain an Explorer level |
| **Land cover:** rules written for MapBiomas, whose files cannot be downloaded automatically | **IBGE 1 km land cover, 2020** | MapBiomas storage returned 403 on every path tried, and its Drive files returned "Quota exceeded". I re-expressed the rules in IBGE's classes and ran them on every hex (section 6.1) |
| **People inside large municipalities:** area weights are badly wrong in the Amazon | **IBGE 5 km population grid, Censo 2022** | A 17 MB file none of the tracks had found. It holds 203,002,064 people, 99.96% of the census total |
| **Faith:** wait for a 3.7 GB address file, or ship without it | **Ship it with registered religious organisations** | SIDRA table 9528 counts 215,537 locations in one request, with no hidden values. The address file becomes a later upgrade |
| **GDP that does not reach residents:** a cut-off of 2.5 missed Parauapebas | **Flag at 2.0 times the national ratio** | Marks 306 municipalities holding 14.2% of GDP. Parauapebas scores 2.27, Maricá 12.1 |
| **Mineral resources:** rules needed royalties by mineral | **Mined area by mineral, plus total royalties** | ANM's bulk files reset the connection, and its web tables have no mineral column |
| **Harbour district:** needs a port list, but ANTAQ blocks automation | **DNIT's copy of the ANTAQ port layer** | 548 points, tested |

---

## 4. Data source matrix

All sources below work **without a login**. Every test ran from a connection that appears to be Brazilian, so access from a foreign build server is unproven. The pipeline must build from cached copies.

Full matrices, sample rows and rejected sources: [`research/2_socioeconomic.md`](research/2_socioeconomic.md) and [`research/3_geo.md`](research/3_geo.md).

### 4.1 Boundaries, people and economy

SIDRA URL pattern: `https://apisidra.ibge.gov.br/values/{path}/f/c/h/n`. Limit: 100,000 values per request, no key. The full set is 32 queries, 7.3 MB gzipped. Join key: 7-digit IBGE code.

| Data | Source and path | Vintage | Used for |
|---|---|---|---|
| Boundaries | `https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?formato=application/vnd.geo+json&qualidade=intermediaria&intrarregiao=municipio` (3.4 MB) | 5,570 units | Hex weights |
| Municipality registry | `https://servicodados.ibge.gov.br/api/v1/localidades/municipios` (114 KB) | Today, 5,571 | Names, regions |
| City seats | `https://geoftp.ibge.gov.br/organizacao_do_territorio/estrutura_territorial/localidades/Localidades_do_Brasil/2022/Localidades_Brasil_shp.zip` (4.5 MB) | 2022 | City positions |
| City hierarchy | `https://geoftp.ibge.gov.br/organizacao_do_territorio/divisao_regional/regioes_de_influencia_das_cidades/Regioes_de_influencia_das_cidades_2018_Resultados_definitivos/base_tabular/REGIC2018_Municipios_Hierarquia_e_regiao.xlsx` (480 KB) | 2018 | Banners, tiers |
| **Population grid, 5 km** | `https://geoftp.ibge.gov.br/recortes_para_fins_estatisticos/grade_estatistica/censo_2022/grade_5km/BR5KM_20251002.zip` (17 MB; the 1 km version is 397 MB) | 2022 | People per hex |
| Population, area | `t/4714/n6/all/v/93,6318,614/p/2022` | 2022 | Everything |
| Workers by industry, where they live | `t/10262`, two calls, includes informal workers | 2022 | Production, Culture, Workforce |
| Jobs by industry, where they work | `t/9528`, by CNAE section and division, formal jobs | 2024 | Districts |
| Religious organisations | `t/9528/n6/all/v/706/p/2024/c12762/117871` | 2024 | Faith |
| Religion | `t/9537` | 2022 | Religion lens |
| GDP total | `t/5938/n6/all/v/37/p/2023` | 2023 | Gold |
| GDP by sector | `t/5938/n6/all/v/37,543,498,513,517,6575,525/p/2021` | **2021, the last year published** | Food, GDP flag |
| Income, schooling, literacy, internet, sewage, commute, tenure | `t/10295`, `10061`, `9543`, `9936`, `6805`, `10331`, `9929` | 2022 | Lenses |
| Informality | `t/10264` (workers not contributing to social security) | 2022 | Lens, warnings |
| Crops, livestock | `t/5457`, `t/3939` | 2025 | Resources |
| Graduate faculty | CAPES open data, permanent faculty (51.8 MB CSV, link in 4.5) | 2024 | Science |
| University enrolment | `https://download.inep.gov.br/microdados/microdados_censo_da_educacao_superior_2023.zip` (38 MB) | 2023 | City View |
| Hospital beds | `https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br/Leitos_SUS/Leitos_csv_2026.zip` (6 MB) | 2026 | Lens. **6-digit codes** |
| Bolsa Família | `https://aplicacoes.mds.gov.br/sagi/servicos/misocial` (77 KB) | Nov 2026 | Lens. **6-digit codes** |

### 4.2 Land, energy and infrastructure

| Data | Source | Size | Join | Note |
|---|---|---|---|---|
| Elevation and sea floor | `https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/60s/60s_surface_elev_gtif/ETOPO_2022_v1_60s_N90W180_surface.tif` | 25 MB window of a 466 MB file | Hex | About 163 samples per hex |
| Land cover, 1 km | `https://geoftp.ibge.gov.br/informacoes_ambientais/cobertura_e_uso_da_terra/monitoramento/grade_estatistica/serie_revisada_2022/vetores_compactados/Brasil/Cobertura_uso_terra_Brasil_serie_revisada.zip` | 56 MB table inside a 428 MB zip | Hex | 2000–2020. Extracted and parsed: 8,752,566 cells |
| Biomes | `https://geoftp.ibge.gov.br/informacoes_ambientais/estudos_ambientais/biomas/vetores/Biomas_250mil.zip` | 15 MB | Hex | 6 polygons |
| Neighbours, rivers, lakes | `https://naciscdn.org/naturalearth/` (50m countries, 10m rivers, 50m lakes) | 3.2 MB | Hex | Public domain |
| Power plants | ANEEL SIGA CSV at `dadosabertos.aneel.gov.br` | 7.8 MB | Point | 22,857 plants. **ODbL licence, see section 9** |
| Transmission lines | ONS open data on S3 | 0.9 MB | Name | 99% join to substations |
| Oil and gas | ANP fields and production by zone | 4.5 MB | Hex, name | Field shapes date from 2023 |
| Mines | `https://geo.anm.gov.br/arcgis/rest/services/SIGMINE/dados_anm/FeatureServer/0/query` | ~10 MB (estimate) | Hex | 15,698 mining concessions. A right to mine, not proof of mining |
| Mining royalties | `https://sistemas.anm.gov.br/arrecadacao/extra/Relatorios/arrecadacao_cfem_muni.aspx` | ~5 MB (estimate) | Name + state | One page per state |
| Mined area by mineral | MapBiomas Collection 11 mined-substances table | 6.2 MB | Municipality | Separates garimpo from industrial mining |
| Airports and traffic | ANAC aerodromes, plus the 2025 slice of the traffic file | 12.9 MB | Point | 177 airports |
| Ports, rail, waterways | DNIT map service at `servicos.dnit.gov.br/dnitgeo/geoserver/ows` | 5.8 MB | Hex | One request timed out |
| Federal highways | DNIT SNV 2026-10 | 70 MB | Hex | Drop planned roads. Natural Earth (9 MB) is the light option |
| Exports by municipality | `POST https://api-comexstat.mdic.gov.br/cities?language=pt` | 0.24 MB | Name + state | Booked at the company's registered seat |
| Federal conservation units | ICMBio shapefile, plus the MMA unit table | 20 MB | Hex | The file name changes with each release |
| Indigenous lands | FUNAI map service, exact published link only | 22 MB | Hex | Other queries returned 403 |
| Fires | INPE 2025 | 5.9 MB | Point | Hazard lens for the MVP |

### 4.3 Failed or unusable

| Source | Result | Replacement |
|---|---|---|
| MapBiomas rasters | 403, and Drive quota exceeded | IBGE land cover. One manual 1.1 GB download would add mangrove and flooded forest |
| ANM bulk files | Connection reset | ANM's map service and web tables |
| ANTAQ port statistics | Host gone, or Cloudflare challenge | DNIT port layer; foreign-trade tonnage by customs unit |
| INPE TOPODATA | Host does not resolve | ETOPO |
| CNPq | Connection reset on every try | CAPES and INEP |
| Atlas da Violência API | 404 | Skip crime in the MVP (section 6.6) |
| ICMBio visits per park | Only in a Power BI panel | Enter the top 15 by hand, with a citation |
| Municipal rents and home values | Nothing after the 2010 census | Housing tenure |
| `balanca.economia.gov.br` | Expired certificate | `balanca.mdic.gov.br` |

### 4.4 Federal portals or Base dos Dados?

**Federal portals.** Base dos Dados' no-login files stop at 2024, and its current tables need a Google Cloud project. It remains the best fallback for heavy data such as RAIS job records, with 1 TB of free queries a month according to its documentation.

**RAIS microdata is not needed.** The two SIDRA tables cover jobs by industry. The per-establishment RAIS file (144 MB) is the fallback.

### 4.5 Full links for shortened entries

| Data | Link |
|---|---|
| Graduate faculty, CC BY | `https://dadosabertos.capes.gov.br/dataset/0be9cfba-56e8-4da1-b3cc-0a05412eba3d/resource/4b256d1c-9448-4598-bf1d-9d8d8df633de/download/br-capes-colsucup-docente-2024-2025-12-01.csv` |
| Power plants | `https://dadosabertos.aneel.gov.br/dataset/6d90b77c-c5f5-4d81-bdec-7bc619494bb9/resource/11ec447d-698d-4ab8-977f-b424d5deee6a/download/siga-empreendimentos-geracao.csv` |
| Transmission lines, substations | `https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/linha_transmissao/LINHA_TRANSMISSAO.csv`, `.../dataset/subestacao/SUBESTACAO.csv` |
| Oil and gas fields | `https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/arquivos-dados-georreferenciados-das-bacias-sedimentares-brasileiras/campos-producao.zip` |
| Oil and gas output | `https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/arquivos-fase-de-desenvolvimento-e-producao/producao-por-zona/producao_zona_10-2026.csv` |
| Mined area by mineral | `https://brasil.mapbiomas.org/wp-content/uploads/sites/3/2026/10/MAPBIOMAS-BRAZIL-MINED-SUBSTANCES-MUNICIPALITY-COLLECTION_11.xlsx` |
| Airports | `https://sistemas.anac.gov.br/dadosabertos/Aerodromos/Aer%C3%B3dromos%20P%C3%BAblicos/Lista%20de%20aer%C3%B3dromos%20p%C3%BAblicos/AerodromosPublicos.csv` |
| Air traffic | `https://sistemas.anac.gov.br/dadosabertos/Voos%20e%20opera%C3%A7%C3%B5es%20a%C3%A9reas/Dados%20Estat%C3%ADsticos%20do%20Transporte%20A%C3%A9reo/Dados_Estatisticos.csv` |
| Ports, rail, waterways | Layers `vgeo:vw_antaq_portos`, `vgeo:vw_dif_ferrovias`, `vgeo:vw_antaq_vias_navegaveis` on `https://servicos.dnit.gov.br/dnitgeo/geoserver/ows` |
| Federal highways | `https://servicos.dnit.gov.br/dnitcloud/index.php/s/oTpPRmYs5AAdiNr`, file `202610A.zip` |
| Federal conservation units | `https://www.gov.br/icmbio/pt-br/dados-icmbio/dados_geoespaciais/mapa-tematico-e-dados-geoestatisticos-das-unidades-de-conservacao-federais/limite_ucs_federais_22122026.zip` |
| Conservation unit table | `https://dados.mma.gov.br/dataset/44b6dc8a-dc82-4a84-8d95-1b0da7c85dac/resource/72dd3d2d-3cca-4b97-b382-a1c90531e379/download/cnuc_2026_07.csv` |
| Indigenous lands | `https://geoserver.funai.gov.br/geoserver/Funai/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=Funai%3Atis_poligonais&maxFeatures=10000&outputFormat=SHAPE-ZIP` |
| Fires | `https://dataserver-coids.inpe.br/queimadas/queimadas/focos/csv/anual/Brasil_sat_ref/focos_br_ref_2025.zip` |

### 4.6 Traps that would silently corrupt the map

1. **Two kinds of job count.** Table 10262 counts residents and 9528 counts workplaces. Never subtract one from the other for a city.
2. **6-digit codes** in DataSUS, RAIS and Bolsa Família. Match on the first six digits. Never compute the seventh: nine official codes break the rule.
3. **SIDRA symbols.** "-" is zero, "X" is suppressed, "..." is unavailable. Only "-" may become 0.
4. **Comex codes are not IBGE codes** for 970 municipalities. Swap the state prefix once: 34→35, 52→50, 53→52, 54→53.
5. **Names repeat.** 521 municipalities share a name with another. Always join on name plus state.
6. **Trindade island belongs to Vitória** and distorts its shape and centre. Clip it first.
7. **Conservation units overlap** each other and indigenous lands. Merge them before measuring protected area.

---

## 5. Architecture

### 5.1 Overview

```
Public sources ──> fetch ──> raw cache + manifest (URL, SHA-256, date, licence)
                               │
                               v
                    process: clean tables, fix codes, flag gaps
                               │
        ┌──────────────────────┼───────────────────────┐
        v                      v                       v
   hex grid + terrain    municipality table     cities, states, wonders
        └───────> hex-municipality weights <───────────┘
                               │
                 rules (Node, shared with the browser)
                               │
                          checks: totals, coverage, budgets
                               │
                               v
              web/data/*.json ──> static host ──> browser
```

### 5.2 Pipeline

| Concern | Choice |
|---|---|
| Runtime | Python 3.14, locked dependencies. This Mac's default 3.15.2 also has wheels for everything required, but not for the optional `exactextract` |
| Framework | The fork's fetch cache, manifest, builders and `check` command. Its 176 tests pass on 3.14.7 |
| Added libraries | shapely, pyproj, pyogrio, rasterio, numpy, DuckDB |
| Dropped | The fork's standard-library-only rule, H3, workflow tools such as Dagster |
| Offline builds | `build --offline` must reproduce `web/data` byte for byte |

**Why not H3?** No resolution fits: 4,485 hexes at level 4 and 31,392 at level 5.

**Projection:** `+proj=laea +lat_0=-13 +lon_0=-54 +x_0=0 +y_0=0 +ellps=GRS80 +units=m +no_defs`

**Islands.** A 300 km margin on the east side keeps Fernando de Noronha in its true position, with one forced land hex. Atol das Rocas is decorative. Trindade and São Pedro e São Paulo are left out.

### 5.3 From municipalities to hexes

1. Intersect the 5,570 municipality shapes with the hexes, by exact area. A hex is land if at least half of it is.
2. Compute two weights per hex-municipality pair: **area**, for farms and land, and **people**, from the 5 km population grid.
3. Scale each municipality's weights to add up to exactly 1 over its land hexes. This matters on the coast: **5.6% of Brazilians fall in hexes that are mostly sea** and must move to a neighbouring land hex.
4. Three municipalities have no land hex: Raposa, Ilha de Itamaracá and Bombinhas. Assign each to the nearest one.
5. Combine rates through their numerator and denominator. Never average them by area.
6. **Compute state and national totals from municipalities, never from hexes.** About 1,400 hexes cross a state line.

About 2,000 municipalities are not the largest in any hex. They stay reachable by search, the Explorer and the hex tooltip.

### 5.4 Shipped format

| Municipality table, 101 columns | Gzip | Decode |
|---|---|---|
| **Columnar JSON (chosen)** | 932 KB | 7.8 ms |
| Typed arrays, byte-shuffled | 796 KB | 3.7 ms |
| Arrow | 974 KB | 1.1 ms |
| Parquet + zstd | 1,130 KB | 15.2 ms |

These used synthetic values with real names and shapes. JSON is slightly larger, but easy to inspect and compressed by default on every host checked.

**Lenses are computed in the browser.** Shipping columns plus weights costs 370 KB for 25 lenses, against 697 KB for one array per lens. Each lens takes under 0.1 ms, and any column can become a lens.

| File | Loads | Budget, gzip |
|---|---|---|
| `world.json` | Start | 320 KB |
| `weights.json` | Start | 230 KB (estimate, with two weights) |
| `muni_core.json` | Start | 230 KB |
| `cities.json` | Start | 200 KB |
| States, nation, lens definitions | Start | 40 KB |
| JavaScript and CSS | Start | 350 KB |
| **Start total** | | **about 1.4 MB** |
| Other municipality columns, by theme | On demand | 750 KB |
| Municipality outlines | On demand | 320 KB |
| Infrastructure, resources, wonders, districts, sources | On demand | 450 KB |
| **Everything** | | **about 2.9 MB** |

### 5.5 Front end and performance

The unmodified renderer, with a synthetic Brazil world of 40,984 cells, in headless Chrome on an M5 Pro at 2× pixel density:

| | Full speed | CPU slowed 4× |
|---|---|---|
| Panning, animation frames per second | 60 | 55 |
| Longest gap while zooming | 33 ms | **400 ms** |
| Changing lens | 51 ms | **268 ms** |
| Full redraw of the country | 52 ms | 182 ms |

**Panning is fine. Redraws cause the pauses.** Fix them in this order, and stop when the targets are met:

1. Recolour small hexes through a pixel lookup: 11 ms instead of 37 at 4× slowdown.
2. Redraw in strips over several frames while the old picture stays visible.
3. Move the map layer to a worker.
4. Draw tile colours with WebGL2, keeping Canvas as the fallback. It took 1–2 ms on a GPU, but about 600 ms without one.

**60 fps is a target, not a verified result.** The slowdown test does not slow the GPU, and no phone or mid-range laptop was tested. Targets: no gap above 50 ms while panning, and lens changes under 150 ms.

**Libraries rejected:** PixiJS, deck.gl and MapLibre add 166–258 KB and have no place for the existing art.

**Other front-end choices**
- Type checks through JSDoc and `tsc --noEmit`, with no required build step.
- All text in `i18n/pt-BR.json` and `en.json` before any new feature is added.
- The Explorer table doubles as the accessible version of the map.
- Explorer updates with 5,571 points took 2.7 ms, or 12.4 ms at 4× slowdown.

### 5.6 Hosting

**Cloudflare Pages.** It compresses JSON with Brotli by default. GitHub Pages uses gzip only, and its limits page has a clause about copies of existing websites that should be read before hosting a fork there.

### 5.7 Repository layout

```
pipeline/    core/  sources/  build/  check.py
rules/       terrain.json  yields.json  districts.json  wonders.json
web/js/      core  render/  ui/  app/  ext/  rules/
web/i18n/    pt-BR.json  en.json
web/data/    manifest, world, weights, muni_core, cities, states, nation, lenses, lazy/
schemas/     JSON Schema per file
tests/       python/  js/  visual/  fixtures/
data/        raw/ and interim/ (not committed; manifest committed)
LICENSE      original MIT notice, kept
NOTICE       changes, plus data licences
```

---

## 6. Game rules for Brazil

Principle: every number shown is real, dated and traceable. Full rules, thresholds and test tables: [`research/5_domain.md`](research/5_domain.md).

### 6.1 Terrain

Four separate layers: water, relief, biome, cover. **Biome × relief is the base terrain**; cover sits on top, so a soy field in Mato Grosso still reads as Cerrado.

**Relief, tested on every land hex.** "Range" is the 95th minus the 5th percentile of elevation inside the hex.

| Class | Rule | Hexes |
|---|---|---|
| Flat | Everything else | 12,173 |
| Hills | Range of 180 m or more | 3,263 |
| Mountains | Range of 600 m or more, or a maximum of 2,000 m or more | 215 |
| of which peaks | Maximum of 2,000 m or more | 10 |

**Cover, tested on 15,651 land hexes.** Number of hexes by leading cover, from IBGE's 2020 classes:

| Biome | Forest | Open natural | Pasture | Crops | Mosaic | Wetland | Plantation | Bare | Urban | Total |
|---|---|---|---|---|---|---|---|---|---|---|
| Amazônia | 6,338 | 287 | 846 | 76 | 185 | 10 | 6 | 0 | 2 | 7,750 |
| Cerrado | 233 | 1,713 | 977 | 553 | 160 | 8 | 23 | 3 | 3 | 3,673 |
| Mata Atlântica | 185 | 62 | 212 | 460 | 1,048 | 0 | 38 | 0 | 20 | 2,025 |
| Caatinga | 238 | 858 | 70 | 7 | 422 | 0 | 0 | 0 | 1 | 1,596 |
| Pampa | 2 | 141 | 0 | 143 | 40 | 0 | 1 | 0 | 2 | 329 |
| Pantanal | 37 | 203 | 22 | 0 | 0 | 16 | 0 | 0 | 0 | 278 |

**What the test changed**

| Finding | Rule |
|---|---|
| Only 16 Pantanal hexes are led by the wetland class | Define Pantanal wetland by biome plus elevation of 150 m or less |
| The US urban cut of 30% leaves 28 hexes | Use 20%, which gives 50 |
| "Open natural" means different things | Draw it as savanna in the Cerrado, thorn scrub in the Caatinga, and grassland elsewhere |
| IBGE has no mangrove or flooded-forest class | Leave both out until MapBiomas is added by hand |
| Lençóis Maranhenses reads as 75% bare | The dunes rule works |

**Features:** rainforest, Mata Atlântica remnant, Cerrado savanna, Caatinga scrub, Pampa grassland, Pantanal wetland, dunes, floodplain. Also natural cover lost since 2000: 1,001 hexes lost at least 25 percentage points.

### 6.2 Yields

All are totals per municipality that add up to city, state and nation. The app always shows the amount per resident or per worker next to the total.

| Yield | Definition | Year | National total |
|---|---|---|---|
| **Food** | Farm value added, R$ | 2021 | R$591 billion |
| **Production** | Residents working in mining, manufacturing, utilities and construction | 2022 | 17.2 million |
| **Gold** | GDP, R$ | 2023 | R$10.9 trillion |
| **Science** | Permanent faculty in graduate programmes | 2024 | 78,961 |
| **Culture** | Residents working in arts, culture, sport and recreation | 2022 | 862,564 |
| **Faith** | Locations of registered religious organisations | 2024 | 215,537 |

**Why the US formulas change**

| US formula | Problem in Brazil |
|---|---|
| Food = farm workers | Sorriso, a leading soy producer, ranks 94th because farming there is mechanised. By value added it ranks 2nd |
| Science = professional and information jobs | 35% are lawyers and accountants, and only 1% work in R&D |
| Gold = GDP | Kept, but Maricá ranks 4th in Brazil because of offshore oil |

**GDP warning flag.** Compare GDP with residents' total income, and flag a place when that ratio is at least twice Brazil's. This marks 306 municipalities, including Maricá (12.1), Canaã dos Carajás (4.8) and Parauapebas (2.3).

**What Faith does and does not mean**
- It counts registered organisations of any tradition equally.
- It does **not** measure belief, attendance or which religion is larger or better.
- Unregistered places are missed, which likely undercounts Afro-Brazilian, Indigenous and home-based worship. The app must say so.
- People without religion are never shown as a gap.
- Among municipalities above 50,000 people it ranges from 1.5 to 27 per 10,000, so it is not only a copy of population.
- Upgrade later to all 2022 census addresses used for worship (a 3.7 GB download).

**Personal data.** The CAPES file contains names, document numbers and birth years. The pipeline must keep only counts, and the raw file must never be committed.

**Per-hex yields** are not shown in the MVP. v2 can compute them by spreading each municipality's total with the weights in section 5.3.

### 6.3 Cities

A REGIC 2018 city gets a banner if it is in tiers 1A to 3B or has at least 100,000 residents: **467 cities, 70.3% of the population.**

| Tier | Cities | Banner appears |
|---|---|---|
| 1. Metropolis | 15 | Always |
| 2. Regional capital | 97 | Country view |
| 3. Sub-regional centre | 352 | Regional view |
| 4. Large by population only | 3 | Regional view |

State capitals always win label collisions.

### 6.4 Districts

17 types from formal jobs by CNAE division. Every division maps to exactly one district.

| District | CNAE | District | CNAE |
|---|---|---|---|
| Polo Científico | 62, 63, 72, 85.3 | Santuário | 94.91 |
| Polo Industrial | 10–33 | Quartel | 84.22, using resident military |
| Centro Comercial | 45–47 | Centro Cívico | 84, 94, 99 (rest) |
| Centro de Negócios | 64–66, 69–71, 73–75, 77, 78, 80–82 | Polo de Saúde | 86–88 |
| Polo Logístico | 49, 52 (rest), 53 | Agropolo | 01–03 |
| Porto | 50, 52.3 | Distrito Minerador | 05–09 |
| Aeroporto | 51, 52.4 | Energia e Redes | 35–39, 61 |
| Quarteirão Cultural | 58–60, 90, 91 | Bairros | 41–43, 68, 85 (rest), 95–97 |
| Polo de Turismo e Lazer | 55, 56, 79, 92, 93 | | |

- **Rule:** a district appears if its job share is at least 1.25 times the national share, with at least 500 jobs and 1% of city jobs. Commerce, health and civic need 1.5 times.
- **Specialities:** 3 times the national share needs only 300 jobs and 0.5%.
- **Maximum 4 per city**, ranked by jobs above the national norm. A city with none is shown as "Economia diversificada".
- **Tested on 467 cities:** Parauapebas gets mining (21 times the national share), Ouro Preto mining and campus, Macaé mining and harbour, Guaratinguetá with Aparecida the sanctuary.
- **Suppressed data** hides only 0.73% of jobs in these cities, but 9.3% in the median municipality. Compute districts for cities only.
- Quarteirão Cultural appears in just 2 cities. Merge it into leisure if art time is short.

### 6.5 Resources and wonders

| Group | Examples | Rule |
|---|---|---|
| Bonus | Soy, maize, sugarcane, rice, cassava, wheat, cattle, pigs, poultry | At least 0.5–1% of national output, or the top 40 for cattle |
| Luxury | Coffee, cocoa, orange, cotton, grapes, açaí, pepper, tobacco | At least 0.5–1% of national output |
| Strategic, energy | Hydro ≥250 MW, wind and solar ≥300 MW per hex, biomass, nuclear | 68 hydro, 46 wind and 21 solar hexes |
| Strategic, minerals | Iron, niobium, bauxite, gold, copper, nickel, lithium | Mined area by mineral, plus a royalty floor. Not yet tested |
| Oil and gas | By field, on offshore hexes | 1% of output. Not yet tested |

Show luxury and strategic resources by default, and bonus resources on zoom.

| Wonders | Rule |
|---|---|
| Natural, up to 20 | All 10 natural or mixed World Heritage sites, the most visited parks, and physical extremes such as Pico da Neblina |
| World, up to 40 | All 16 cultural World Heritage sites, 12 universities by graduate faculty, the 3 largest dams, the busiest port |
| Landmarks, up to 12 | Hand-picked and labelled as such: Cristo Redentor, Sirius, Alcântara, Ver-o-Peso and others |

The World Heritage list (26 sites) and most coordinates come from Wikidata, because UNESCO's site refused automated requests. Check them by hand before release.

### 6.6 Lenses, Advisors and Explorer

**21 lenses**

| Group | Lenses |
|---|---|
| People | Density, growth, median age, race or colour, city tier |
| Prosperity | Income, GDP per head, GDP-to-income gap, informality, Bolsa Família |
| Knowledge | Degrees, literacy, internet |
| Life | Sewage, commute, hospital beds |
| Faith | Religion |
| Land | Biome, natural vegetation, farmland |
| Hazards | Fires |

Federal disaster records (an 86 MB file) can follow later.

**No homicide lens in the MVP.** São Paulo city's 2024 records show 266 assaults but 2,693 deaths of undetermined intent, so a simple map would mislead.

**6 Advisors:** Economia, Trabalho, Conhecimento, Campo, Território, Cotidiano. They keep the original charts and add sentences built from fixed rules, with no AI model involved. Each sentence gives a value, a comparison and a year. Example:

> O PIB por habitante de Maricá (R$ 679.714 em 2023) é 33 vezes a renda média anual dos moradores (R$ 20.496 em 2022). No Brasil, a razão é 2,8.

**Explorer levels:** 27 states, 467 cities (default), 510 immediate regions, 5,571 municipalities. The municipality view opens on GDP per head against income, which makes the oil and mining towns stand out at once.

---

## 7. Data schema, ready for v2

It extends the fork's existing contracts. Core types:

```ts
type Ibge7 = number;      // 3550308. Never recompute the last digit
type StateIdx = number;   // 0-26, ordered by IBGE state code. Never changes
type CellIdx = number;    // row * cols + col. Valid only for one gridId
type Txt = { pt: string; en: string };

interface Meta {
  schema: string; gridId: string; ruleset: string; builtFrom: string;
  counts: { statistical: 5570; registry: 5571; cities: number; land: number };
}

interface Column {        // describes every numeric column
  id: string; label: Txt; unit: string; scale: number;
  vintage: string; source: string;
  basis: "residence" | "workplace" | "territory";
  agg: "sum" | { num: string; den: string } | "none";   // medians never combine
  estimated?: true;
}

interface World {         // one value per cell
  cols: number; rows: number; projection: object;
  state: number[]; muni: number[];
  elev: number[]; elevRange: number[];
  water: number[]; relief: number[]; biome: number[]; cover: number[];
  features: number[];     // bitmask
  pct: Record<string, number[]>;
}

interface Weights {       // hex-municipality pairs, 16-bit, grouped by land cell
  start: number[]; muni: number[]; area: number[]; people: number[];
}

interface Municipalities {
  id: Ibge7[]; name: string[]; state: StateIdx[];
  city: (number | -1)[]; region: number[]; seat: CellIdx[];
  status: (0 | 1)[];      // 1 = created after the census, facts are null
  parents: Record<Ibge7, Ibge7[]>;
  cols: Record<string, (number | null)[]>;
  flags: Record<string, Record<number, Flag>>;
}
type Flag = "suppressed" | "not_published" | "imputed" | "lower_bound";

type YieldId = "food" | "production" | "gold" | "science" | "culture" | "faith";

interface City {
  id: number; name: string; states: StateIdx[]; tier: string;
  capital?: "state" | "federal"; members: Ibge7[];
  cell: CellIdx; footprint: CellIdx[];
  population: number; yields: Record<YieldId, number | null>;
  gdpGap: { ratio: number; reason: "farm" | "industry" | "offices" } | null;
  districts: { type: string; jobs: number; lq: number; excess: number }[];
  ranks: Record<string, number>; peers: number[];
}

interface State {         // the 27 future civilisations
  idx: StateIdx; uf: string; ibge: number; name: string; region: number;
  capital: Ibge7; capitalCell: CellIdx; neighbors: StateIdx[];
  population: number; yields: Record<YieldId, number | null>;
  biomeShare: number[]; color: string;
}
```

Lenses, resources, wonders, advisor rules and sources are typed in [`research/5_domain.md`](research/5_domain.md), section 8. It also lists all 51 state borders.

**What keeps v2 possible**

| Rule | Why |
|---|---|
| Data files are read-only facts. Game state is a separate object | A save never corrupts the map |
| Saves use only state index, cell index and municipality code, tagged with `gridId` and `ruleset` | Old saves can be detected. **Changing the grid breaks them, so freeze it in phase 1** |
| Formulas live once, in plain JavaScript with no screen, clock or random calls | The build and the game share the same rules |
| Game balance belongs in a future ruleset, not in the data | São Paulo's GDP is about 140 times Roraima's, and DF has roughly 11 hexes against 2,900 for Amazonas |

---

## 8. Build plan

**About the times.** They are estimates of my own working time if you have me build this here, including runs and checks. They leave out your reviews, decisions and testing on real devices. Total: **about 4.5 to 8 hours of work.** Phase 5 is the least certain.

| Phase | Delivers | Raw data | Site size, gzip | Time |
|---|---|---|---|---|
| 0. Fork | Renamed fork, tests passing, US data removed | 8 MB | n/a | 15–20 min |
| **1. First slice** | **Hex grid, states, relief, biomes, population lens** | ~120 MB | ~0.8 MB | 30–60 min |
| 2. Economy | All SIDRA data, six yields, 467 cities, most lenses | +110 MB | ~1.4 MB | 30–60 min |
| 3. Detail views | Districts, City View, Advisors, Explorer, Almanac | +0 | ~2.2 MB | 60–90 min |
| 4. World layers | Energy, mines, transport, protected areas, resources, wonders | +170 MB | ~2.8 MB | 45–90 min |
| 5. Look and speed | Brazilian biome art, redraw fixes, mobile | +0 | ~2.9 MB | 60–120 min |
| 6. Release | Licences, text review, automated checks, hosting | +0 | ~2.9 MB | 30 min |

### Phase 1 in detail

1. Fetch boundaries, seats, population, the 5 km population grid, elevation, land cover and biomes.
2. Build the grid and freeze `gridId`.
3. Build the area and people weights.
4. Classify relief, biome and cover.
5. Ship `world`, `weights`, `muni_core` and one lens: population density.
6. Apply the first two redraw fixes.

**It is done when:**

| Check | Expected |
|---|---|
| Land hexes | About 15,650, then fixed exactly in a test |
| States owning hexes | 27 of 27 |
| Municipalities with weights | 5,570 of 5,570, each adding up to 1 |
| Population summed over hexes | 203,080,756, exactly |
| Relief classes | Within 1% of section 6.1 |
| Spot checks | São Paulo urban, Sorriso crops, Itatiaia mountains, Lençóis dunes, Noronha present |
| Rebuild from cache | Identical files |
| Speed | Measured on one real Android phone and one ordinary laptop |

**Stop and decide here.** If redraw pauses still miss the targets on real devices, add the WebGL layer before phase 2.

### Exit checks for later phases

| Phase | Check |
|---|---|
| 2 | National totals match section 6.2. The 18 test municipalities in `research/5_domain.md` match. GDP flags catch Maricá and Parauapebas |
| 3 | District jobs add up to 68.04 million. Selecting points in the Explorer highlights the right hexes. No advisor sentence uses a missing value |
| 4 | Every icon links to a source. Mineral and oil thresholds give sensible maps. Wonder coordinates checked by hand |
| 5 | No gap above 50 ms while panning and lens changes under 150 ms on real devices. Six reference screenshots approved |
| 6 | Every source lists a licence, date and hash. Works in Chrome, Safari and Firefox |

---

## 9. Risks

| # | Risk | Likelihood | What to do |
|---|---|---|---|
| 1 | Pauses when zooming or changing lens on ordinary devices | High | Fix in phase 1 and test on hardware before adding features |
| 2 | Government servers block, move or time out | High | Build only from cached files. Never let the site depend on a live source |
| 3 | US assumptions hidden in the fork | High | Work through the checklist in `research/1_reference.md`, section 8 |
| 4 | Brazilian terrain art takes longer than planned | Medium | Start with recoloured existing art and replace it biome by biome |
| 5 | **Licences.** ANEEL's power-plant data is under ODbL, which has share-alike terms | Medium | Read the terms before release, and keep plant data in its own file |
| 6 | Other data licences unconfirmed | Medium | Only some, such as CAPES (CC BY), were confirmed. IBGE's download site says its files are public. Check INEP, MTE, DataSUS and MDS |
| 7 | Mixed years mislead: 2020 land, 2021 farm output, 2022 census, 2023 GDP, 2024 jobs | Medium | Show the year beside every number |
| 8 | Sensitive topics: religion, race, Indigenous lands, poverty | Medium | Neutral colours, no value-laden words, limits explained in the Almanac |
| 9 | Real data compresses worse than the synthetic test data | Low | Fail the build above budget. Typed arrays are the way out |

---

## 10. What has not been verified

- **Speed on real phones and mid-range laptops**, and any behaviour in Safari or Firefox.
- **Downloads from outside Brazil**, especially the government FTP servers.
- **Final file sizes with real values.** The format tests used synthetic numbers.
- **A full national build.** Terrain, relief and population were tested on every hex, but the exact weights and the complete pipeline were not run together.
- **Mineral, oil, port and airport rules**, which are proposals.
- **Park visits and World Heritage coordinates**, which come from press reports and Wikidata.
- **The top 12 universities**, not yet computed.
- **Hills near the threshold.** They depend on grid position: Brasília's hex is hilly on the final grid and flat on an earlier one.

### What I re-checked myself

| Claim | Result |
|---|---|
| Source zip and licence | Confirmed, MIT |
| Both SIDRA employment tables | Confirmed, municipal level, right years |
| 5,571 municipalities in the registry and v4 boundaries | Confirmed |
| Projection distortion | Recomputed at 8 cities |
| GDP flag | Recomputed at four cut-offs |
| MapBiomas storage | Six paths tried, all 403 |
| Land-cover class names | Read from IBGE's official legend |
| Relief and cover classes | Run on all 15,651 land hexes |
| Population grid total | 203,002,064 |
