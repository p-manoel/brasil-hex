# Track 3: geo, energy and infrastructure sources (tested 2026-12-23)

Labels: **V** = verified by a request made today from this machine. **D** = documented by the publisher, not tested. **U** = unverified.
The machine's clock is UTC-3, so results are probably from a Brazilian IP. Nothing here proves that a cloud runner abroad (e.g. GitHub Actions) gets the same access (U).
Sizes are bytes reported by the server, in decimal MB. Scripts: `SCRATCH/tools/3_geo/`; samples: `SCRATCH/3_geo/`; raw probe log: `SCRATCH/3_geo/probe.tsv`.

## 1. Decisions

1. **Projection:** ellipsoidal LAEA, `+proj=laea +lat_0=-13 +lon_0=-54 +x_0=0 +y_0=0 +ellps=GRS80 +units=m +no_defs`. Exactly equal-area. Worst angular distortion 2.0 deg, against 7.3 deg for the IBGE and trial Albers.
2. **Elevation:** ETOPO 2022 60 arc-second GeoTIFF, range-reading only the Brazil window: about 25 MB, land and sea floor together. No 30 m or 90 m DEM needed.
3. **Land cover per hex:** IBGE "Cobertura e uso da terra" 1 km grid. Range-extract only the DBF from the zip: 56 MB instead of 428 MB. The cell ID contains the coordinates.
4. **MapBiomas rasters are not an unattended source today.** The old Google Cloud Storage URLs return 403, and the official Google Drive files for 2023-2025 returned "Quota exceeded". Use MapBiomas for tables, not for the hex raster.
5. **Trade:** the Comex Stat API returns all municipal exports for a year in 236 KB, against 60 MB for the CSV.
6. **ANTAQ and ANM bulk downloads failed.** Both have working substitutes for the MVP (sections 3 and 5), with less detail.
7. **MVP subset: about 270 MB of downloads** (section 4). The terrain-only slice is about 100 MB.

## 2. Projection and datum

Computed with PROJ Tissot factors at 13,036 points: a 0.25 deg grid over mainland Brazil plus the Natural Earth 50m outline. V (computed).

| Candidate | Area scale | Linear scale | Max angular distortion | Mean | Max axis ratio |
|---|---|---|---|---|---|
| **LAEA -13/-54 (recommended)** | 1.0000 | 0.983-1.018 | **2.02 deg** | 0.62 | 1.036 |
| LAEA -12/-54 | 1.0000 | 0.982-1.019 | 2.10 | 0.61 | 1.037 |
| LAEA -14/-53 | 1.0000 | 0.980-1.020 | 2.29 | 0.65 | 1.041 |
| EPSG:5880 Brazil Polyconic | **1.000-1.060** | 1.000-1.060 | 3.35 | 0.65 | 1.060 |
| Best Albers found (0/-28) | 1.0000 | not recorded | 3.81 | 2.29 | not recorded |
| Sinusoidal, lon0 -54 | 1.0000 | 0.958-1.043 | 4.87 | 1.17 | 1.089 |
| IBGE Albers (-2/-22, lat0 -12, lon0 -54) | 1.0000 | 0.939-1.066 | 7.27 | 1.25 | 1.135 |
| Teardown agent's trial Albers (same parameters, sphere) | 1.0000 on the sphere | 0.938-1.066 | 7.31 | 1.26 | 1.136 |
| ESRI:102033 South America Albers | 1.0000 | 0.938-1.066 | 7.32 | 3.11 | 1.136 |

- The trial Albers has the same parameters as IBGE's own grid. It is usable, but it stretches the far north and south by up to 13.5% in shape, and its inverse needs the sign fix for negative `n`. LAEA has no cone constant, so that bug cannot occur.
- Feeding geodetic latitudes to the trial's spherical formula gives true area scale 1.0004-1.0045 and positions up to 10.5 km from the ellipsoidal version. Harmless only if every layer uses the identical function; never mix it with PROJ output.
- LAEA -13/-54 extent of mainland Brazil: x -2198 to 2111 km, y -2285 to 2005 km.
- **Hex count:** 15,641 hexes of 25 km flat-to-flat have their centre in Brazil (541.3 km2 each). Land bounding box 173 x 198. With the margins below, about 193 x 217 = 42k cells, four times the reference's 10,530, so drop or run-length encode far-ocean cells.
- **IBGE grid CRS, confirmed:** `+proj=aea +lat_0=-12 +lon_0=-54 +lat_1=-2 +lat_2=-22 +x_0=5000000 +y_0=10000000 +ellps=GRS80 +units=m`. Reprojecting the official DF cells gave exact 1,000,000 m2 squares on whole-kilometre corners. `1KME5639N9538` is the cell whose lower-left corner is E 5,639,000 N 9,538,000.

**Datum.** Every Brazilian vector sample opened was EPSG:4674. Treat 4674 and 4326 as identical at this scale (sub-metre, D). The only real risk is old SAD69 (EPSG:4618) or Corrego Alegre files, offset by tens of metres (D): also irrelevant at 25 km, but transform them if the `.prj` says so. No SAD69 file turned up in the recommended set.

**Islands (LAEA km).**

| Place | x, y | From mainland | Do |
|---|---|---|---|
| Fernando de Noronha | 2389, 927 | 364 km | Keep. It is one of IBGE's municipality-level units, so force one land hex. An east margin of 300 km (200 elsewhere) fits it in its true position with no inset |
| Atol das Rocas | 2237, 935 | 233 km | Falls inside that margin. Decorative reef hex, no municipality |
| Trindade / Martim Vaz | 2555, -973 | 1,080 km | Leave out. If the IBGE mesh carries them inside Vitoria/ES (U), clip first or Vitoria's centroid and bounding box break |
| Sao Pedro e Sao Paulo | 2742, 1438 | 958 km | Leave out |

## 3. Source matrix

CRS is EPSG:4674 unless stated. "None" under auth means no login was needed. Join: **hex** = spatial, **mun** = municipality code, **name** = name match.

### Terrain, land cover, context

| Dataset and URL | Format, raw size | Vintage, licence | Join | Status | Priority |
|---|---|---|---|---|---|
| **ETOPO 2022 60s** `https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/60s/60s_surface_elev_gtif/ETOPO_2022_v1_60s_N90W180_surface.tif` | GeoTIFF, 256 px tiles, EPSG:9518; 466.0 MB global, **~25 MB** for the Brazil window | 2022, public domain (D) | hex, ~163 samples each | V, window read in 31 s | **MVP** |
| WorldClim 2.1 elevation 2.5m `https://geodata.ucdavis.edu/climate/worldclim/2_1/base/wc2.1_2.5m_elev.zip` | GeoTIFF zip, 17.6 MB (5m: 4.8; 30s: 338) | 2020; **non-commercial, no redistribution** (V, licence page) | hex, ~26 samples | V | Fallback for checks |
| Copernicus GLO-90 `https://copernicus-dem-90m.s3.amazonaws.com/Copernicus_DSM_COG_30_S23_00_W044_00_DEM/...` | COG, EPSG:4326, overviews 2 and 4; 5.5 MB for the tile checked, 812 one-degree tiles touch Brazil | 2021 release (D) | hex | V, coarse read ~0.3 MB | Later, true peaks |
| GEBCO 2024 `https://www.bodc.ac.uk/data/open_download/gebco/gebco_2024/geotiff/` | zip 4,257.8 MB | 2024 | hex | V (header). 2025 URLs guessed: 404 | Skip |
| INPE TOPODATA `http://www.dsr.inpe.br/topodata/` | 30 m tiles | SRTM-derived | hex | **Failed: host does not resolve.** Wayback has a home-page snapshot of 2026-12-05 | Skip |
| SRTM original | 30 m tiles | 2000 | hex | Not tested; ETOPO makes it unnecessary | Skip |
| **IBGE land cover, 1 km** `https://geoftp.ibge.gov.br/informacoes_ambientais/cobertura_e_uso_da_terra/monitoramento/grade_estatistica/serie_revisada_2022/vetores_compactados/Brasil/Cobertura_uso_terra_Brasil_serie_revisada.zip` | Shapefile zip 428 MB; **DBF member 56.3 MB compressed**, 989 MB unpacked | 2000-2020 (`USO2020`) | hex, ~540 cells each | V: central directory read; DF and SE samples opened; every SE ID parsed | **MVP** |
| ESA WorldCover 2021 `https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_S24W048_Map.tif` | COG, EPSG:4326, overviews to 64x; 112 tiles; **~26 MB** estimated for 300 m reads (0.92 MB measured on 4) | 2021, CC BY 4.0 (D) | hex | V. No pasture class | **Fallback** |
| MapBiomas 11, 30 m `https://drive.google.com/drive/folders/1u1pOFM7eV2K5S-FvsfyAGV8UUwlsNHGT` | GeoTIFF per year, 1985-2025, ~1.0-1.1 GB each | Aug 2026, CC BY 4.0 (V) | hex | **Listing V; download failed: "Quota exceeded" on 2023, 2024, 2025.** COG layout therefore untested | Later, by hand |
| MapBiomas on GCS `https://storage.googleapis.com/mapbiomas-public/initiatives/brasil/collection_9/lclu/coverage/brasil_coverage_2023.tif` | n/a | n/a | n/a | **403 AccessDenied**, also for 8, 10 and guessed 11 paths | Dead |
| MapBiomas 11 biome x state `https://brasil.mapbiomas.org/wp-content/uploads/sites/3/2026/08/MAPBIOMAS_BRAZIL-COL.11-BIOME_STATE.xlsx` | 17.9 MB, sheet `COVERAGE_11` | 1985-2025 | state | V, opened. **No municipality column** | Later |
| MapBiomas municipal coverage | xlsx | 10.1, to 2024 (D, search result only) | mun | No link found on the page today; no Collection 11 equivalent found | Later |
| MapBiomas 11 deforestation by municipality `.../2026/10/MAPBIOMAS-BRAZIL-DEFORESTATION-ANNUAL-MUNICIPALITY-COLLECTION_11.xlsx` | 31.8 MB | 2026-10 | mun | V (header) | Later |
| **IBGE biomes 1:250k** `https://geoftp.ibge.gov.br/informacoes_ambientais/estudos_ambientais/biomas/vetores/Biomas_250mil.zip` | Shapefile, 15.0 MB, 6 polygons, `Bioma`, `CD_Bioma` | 2019 | hex | V, valid geometry, total 8,514,377 km2 | **MVP** |
| IBGE biomes 1:5M `.../Biomas_5000mil.zip` | 0.46 MB, 10 polygons incl. sea zones; rename `.prj.txt` to `.prj` | 2004 edition (U) | hex | V | Fallback |
| **Natural Earth 50m countries** `https://naciscdn.org/naturalearth/50m/cultural/ne_50m_admin_0_countries.zip` | 0.80 MB, EPSG:4326 | v5.1.1, public domain | hex | V | **MVP** |
| **Natural Earth 10m rivers, 50m lakes** `https://naciscdn.org/naturalearth/10m/physical/ne_10m_rivers_lake_centerlines.zip`, `.../50m/physical/ne_50m_lakes.zip` | 2.1 MB, 0.25 MB | v5 | hex edges | V (header) | **MVP** |
| HydroRIVERS South America `https://data.hydrosheds.org/file/HydroRIVERS/HydroRIVERS_v10_sa_shp.zip` | 95.3 MB | v1.0, commercial use allowed (V) | hex | V (header) | Later, better rivers |
| HydroLAKES `https://data.hydrosheds.org/file/hydrolakes/HydroLAKES_polys_v10_shp.zip` | 820 MB | v1.0 | hex | V (header) | Skip |
| IBGE BC250 `https://geoftp.ibge.gov.br/cartas_e_mapas/bases_cartograficas_continuas/bc250/versao2025/` | GPKG zip 864 MB; shapefile zip 761 MB (drainage layer alone 407 MB) | 2026-03 | hex | V (listing, zip directory). Single layers can be range-extracted | Later |
| ANA BHO `https://metadados.snirh.gov.br/files/0f57c8a0-6a0f-4283-8ce3-114ba904b9fe/geoft_bho_curso_dagua.gpkg` | GPKG, 787 MB (the full 250k base is 5,894 MB) | files dated 2023-12 | hex | V (header) | Skip for MVP |

**Elevation check (V, computed on all 15,641 land hexes).** Reference rule "flat = standard deviation under 85 m" leaves only 11.7% of Brazil non-flat; 60 m gives 20.9%, 30 m gives 46%, 120 m gives 5.8%, 200 m gives 1.4%. The domain designer should set Brazilian thresholds. WorldClim 2.5m agrees with ETOPO (correlation 0.9996 on mean, 0.994 on ruggedness) but reads lower on maxima. Both cut off summits: Pico da Neblina is 2,995 m (D), its hex maximum is 2,443 m in ETOPO. Use published heights for named peaks.

**IBGE land-cover codes** (D, from memory of the IBGE legend; confirm against `simbologia_cobertura.zip` in the same folder): 1 artificial, 2 cropland, 3 managed pasture, 4 mosaic in forest area, 5 silviculture, 6 forest, 9 wetland, 10 grassland/campestre, 11 mosaic in campestre area, 12 inland water, 13 coastal water, 14 bare. Code 10 covers much of the Cerrado and Caatinga, so combine it with the biome.

### Energy and mines

| Dataset and URL | Format, raw size | Vintage, licence | Join | Status | Priority |
|---|---|---|---|---|---|
| **ANEEL SIGA** `https://dadosabertos.aneel.gov.br/dataset/6d90b77c-c5f5-4d81-bdec-7bc619494bb9/resource/11ec447d-698d-4ab8-977f-b424d5deee6a/download/siga-empreendimentos-geracao.csv` | CSV, UTF-8, `;`, decimal comma, 7.8 MB | 2026-12-01 (a daily file also exists), ODbL | hex by point | V: 22,857 operating plants; 402 lack coordinates (537 MW in all) | **MVP** |
| ANEEL SIGEL `https://sigel.aneel.gov.br/arcgis/rest/services/PORTAL/Camadas_Downloads/MapServer` | ArcGIS REST | live | hex | V: counts returned (2,697 wind, 468 hydro) | Fallback |
| **ONS lines + substations** `https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/linha_transmissao/LINHA_TRANSMISSAO.csv`, `.../subestacao/SUBESTACAO.csv` | CSV, 0.77 + 0.16 MB | live, CC BY | name + state, then hex | V: 1,878 active lines, 197,280 km; **99% join at both ends** | **MVP** |
| EPE webmap `https://gisepeprd2.epe.gov.br/arcgis/rest/services?f=json` | ArcGIS REST | live | hex | Root V; download service answers "499 Token Required" | Skip |
| **ANP fields** `https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/arquivos-dados-georreferenciados-das-bacias-sedimentares-brasileiras/campos-producao.zip` | Shapefile, 0.49 MB, 428 polygons, `NOM_CAMPO`, `COD_CAMPO`, `NOM_BACIA` | file dated 2023-08-08 | hex | V, opened | **MVP** |
| **ANP output by zone** `.../arquivos/arquivos-fase-de-desenvolvimento-e-producao/producao-por-zona/producao_zona_10-2026.csv` | CSV, 2.8 MB a month | Oct 2026 | name (`Campo`) | V, first rows read; join rate to fields not measured | **MVP** |
| **ANP refining** `.../arquivos/pppd/processamento-petroleo-m3-1990-2025.csv` | 1.2 MB | to 2025 | name; geocode refineries by hand | V (header) | **MVP** |
| ANP ethanol `.../arquivos-producao-de-biocombustiveis/producao-etanol-anidro-hidratado-m3-2012-2026.csv` | 0.49 MB | to 2026 | state (U) | V (header) | Later |
| ANM SIGMINE bulk `https://app.anm.gov.br/dadosabertos/SIGMINE/PROCESSOS_MINERARIOS/BRASIL.zip` | shapefile zip, size unknown | n/a | hex | **Failed: connection reset by peer**, repeatedly; HTTP times out | Dead today |
| **ANM SIGMINE by API** `https://geo.anm.gov.br/arcgis/rest/services/SIGMINE/dados_anm/FeatureServer/0/query` | ArcGIS REST, 2,000 a page, 272,312 processes | live | hex | V. Only 15,698 are `CONCESSAO DE LAVRA` (with accents in the data); fetch those, ~8 pages, ~10 MB (U) | **MVP** |
| CFEM bulk CSV `https://app.anm.gov.br/dadosabertos/ARRECADACAO/` | CSV | n/a | mun | **Failed: same reset** | Dead today |
| **CFEM by municipality** `https://sistemas.anm.gov.br/arrecadacao/extra/Relatorios/arrecadacao_cfem_muni.aspx?ano=2025&uf=PA` | HTML table, monthly R$, 0.18 MB; one page per state, ~5 MB for 27 | live | name + state | V for PA (about 70 municipalities listed). **No substance column** | **MVP** |
| **MapBiomas mined substance by municipality** `https://brasil.mapbiomas.org/wp-content/uploads/sites/3/2026/10/MAPBIOMAS-BRAZIL-MINED-SUBSTANCES-MUNICIPALITY-COLLECTION_11.xlsx` | 6.2 MB, `GEOCODE`, class, ha per year | to 2025, CC BY 4.0 | mun | V, opened. Separates garimpo from industrial | **MVP** |

Real production by municipality and substance is not available in one open file today. Combine CFEM (value), mined area (substance) and concessions (location), and say so in the source note.

### Transport and trade

| Dataset and URL | Format, raw size | Vintage, licence | Join | Status | Priority |
|---|---|---|---|---|---|
| **ANAC public aerodromes** `https://sistemas.anac.gov.br/dadosabertos/Aerodromos/Aer%C3%B3dromos%20P%C3%BAblicos/Lista%20de%20aer%C3%B3dromos%20p%C3%BAblicos/AerodromosPublicos.csv` | CSV, **Latin-1**, one line above the header, 0.10 MB | 2026-12-15 | hex by point; ICAO | V | **MVP** |
| **ANAC traffic** `https://sistemas.anac.gov.br/dadosabertos/Voos%20e%20opera%C3%A7%C3%B5es%20a%C3%A9reas/Dados%20Estat%C3%ADsticos%20do%20Transporte%20A%C3%A9reo/Dados_Estatisticos.csv` | CSV, UTF-8, 363 MB; **2025 alone is a 12.8 MB byte range** | 2000 to Nov 2026 | ICAO | V: sorted by year; 37,912 rows for 2025, 177 airports, 97 above 10,000 passengers; ICAO codes missing from the list carry 0.03% of traffic | **MVP** |
| ANTAQ bulk `https://web3.antaq.gov.br/ea/txt/2025.zip` | zip | n/a | port code | **Failed: host does not resolve.** `web.` and `estatistica.antaq.gov.br` answer 403 with a Cloudflare challenge | Dead for automation |
| **Port locations (DNIT WFS, ANTAQ layer)** `https://servicos.dnit.gov.br/dnitgeo/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=vgeo:vw_antaq_portos&outputFormat=application/json` | GeoJSON, 0.30 MB, 548 points | undated | hex | V: 196 private terminals, 36 organised ports | **MVP** |
| **Foreign tonnage by customs unit** `POST https://api-comexstat.mdic.gov.br/general?language=pt`, details `urf`,`via` | JSON, 16 KB per flow and year | 2025 | hand table of ~29 maritime units to ports | V: Sao Luis 195.6 Mt, Itaguai 154.2, Santos 133.4 (exports) | **MVP** |
| ANTAQ yearbook 2025 `https://www.gov.br/antaq/pt-br/central-de-conteudos/publicacoes-da-antaq/arquivos-plone-4-0-publicacoes-da-antaq/Anuario2025.pdf/@@download/file` | PDF, 6.3 MB, 24 pages | 2025 | by hand | V. Has selected figures; no full port table found in its text | Cross-check |
| **DNIT SNV** `https://servicos.dnit.gov.br/dnitcloud/index.php/s/oTpPRmYs5AAdiNr`, file `202610A.zip` | Shapefile zip, 70.4 MB | 2026-10 | hex links | V: listed through the public share's WebDAV, zip directory read | **MVP** |
| SNV by WFS, layer `vgeo:vw_snv_rod` | GeoJSON | all versions | hex links | V: 343,892 rows across versions; `CQL_FILTER=Versao_SNV='202610A'` gives 7,685. One request timed out at 60 s | Fallback |
| Natural Earth 10m roads, railways `https://naciscdn.org/naturalearth/10m/cultural/ne_10m_roads.zip`, `.../ne_10m_railroads.zip` | 9.1, 15.1 MB | v5 | hex links | V (header) | Fallback |
| **DNIT railways**, layer `vgeo:vw_dif_ferrovias` on the same WFS | GeoJSON, 4.6 MB, 2,093 lines | undated | hex links | V: 29,969 km; 23,510 km without `Interrompido` | **MVP** |
| **Waterways**, layer `vgeo:vw_antaq_vias_navegaveis` | GeoJSON, 0.87 MB, 302 lines | undated | hex links | V: 253 `Navegavel` | **MVP** |
| ANTT rail freight (SIADE) `https://dados.antt.gov.br/api/3/action/package_show?id=sistema-de-acompanhamento-do-desempenho-operacional-das-concessionarias-siade` | CSV per year, 0.60 MB for 2025 | 2006-2026, CC BY | origin/destination, station (D) | V (catalogue) | Later: closest thing to the US freight-flow layer |
| **Comex Stat municipal API** `POST https://api-comexstat.mdic.gov.br/cities?language=pt`, detail `city` | JSON, 0.24 MB per flow and year | 2025; 2026 to date | name + state | V (exports) | **MVP** |
| Comex Stat municipal CSV `https://balanca.mdic.gov.br/balanca/bd/comexstat-bd/mun/EXP_2025_MUN.csv` (and `IMP_`) | 60.1 and 89.7 MB; 2026: 55.1 and 84.4 | to Nov 2026 (file dates) | mun, **after remapping** | V, valid TLS | Fallback; needed for products (SH4) |
| Same on `balanca.economia.gov.br` | same bytes | n/a | n/a | **Broken TLS: certificate expired 2026-10-03 and intermediate not sent.** Works only with checks off | Do not use |

### Protected areas, military, climate, disasters

| Dataset and URL | Format, raw size | Vintage, licence | Join | Status | Priority |
|---|---|---|---|---|---|
| **ICMBio federal units** `https://www.gov.br/icmbio/pt-br/dados-icmbio/dados_geoespaciais/mapa-tematico-e-dados-geoestatisticos-das-unidades-de-conservacao-federais/limite_ucs_federais_22122026.zip` | Shapefile, 18.6 MB, 351 polygons, `cd_cnuc` | 2026-12-22 | hex | V, opened. **Date in the file name changes; scrape the page for the link** | **MVP** |
| **CNUC table** `https://dados.mma.gov.br/dataset/44b6dc8a-dc82-4a84-8d95-1b0da7c85dac/resource/72dd3d2d-3cca-4b97-b382-a1c90531e379/download/cnuc_2026_07.csv` | CSV, **Latin-1**, 1.4 MB, 3,576 units | 2026-07, CC BY | CNUC code; also lists municipalities, UNESCO and Ramsar sites | V | **MVP** |
| CNUC polygons `.../resource/6ba9a557-87e8-4882-acb7-b3e0f0ea192d/download/shp_cnuc_2025_08.zip` | Shapefile, 45.9 MB | 2025-08 | hex | V but slow: 6.2 MB in 40 s, no range support seen | Later, state parks |
| WDPA Brazil `https://d1gam3xoknrgr2.cloudfront.net/current/WDPA_WDOECM_Dec2026_Public_BRA_shp.zip` | 77.6 MB | Dec 2026; non-commercial terms (D) | hex | V (header) | Fallback |
| ICMBio visitor numbers | Power BI panels; dados.gov.br page `visitacao-em-unidades-de-conservacao-federais` | 2025 | name | **No direct file found.** Press: 28.5 million visits in 2025; Tijuca 4.9 M, Iguacu 2.2 M, Jericoacoara 1.3 M (D, secondary) | **MVP by hand**, top ~15 |
| **FUNAI indigenous lands** `https://geoserver.funai.gov.br/geoserver/Funai/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=Funai%3Atis_poligonais&maxFeatures=10000&outputFormat=SHAPE-ZIP` | Shapefile, 22.3 MB, 668 polygons, `fase_ti` | live | hex | V, opened. **Use this exact published link**; other parameter combinations returned 403 | **MVP** |
| Same through DNIT WFS, `vgeo:vw_funai_terras_indigenas` | 627 features | undated | hex | V (count) | Fallback |
| Military areas `https://geo.anm.gov.br/arcgis/rest/services/SIGMINE/informacao_militar/MapServer/0` | ArcGIS REST, 102 polygons, `NMAreaMilitar` | undated | hex | V. Names and shapes only: no branch, size or staff | Later, optional |
| **INPE fires, reference satellite** `https://dataserver-coids.inpe.br/queimadas/queimadas/focos/csv/anual/Brasil_sat_ref/focos_br_ref_2025.zip` | CSV zip, 5.9 MB, ~136,400 rows with lat, lon, municipality, biome | 2025 | hex | V, opened | **MVP** |
| Atlas Digital de Desastres `https://atlasdigital.mdr.gov.br/arquivos/2026/BD_Atlas_1991_2025_v1.1_2026.08.06_Consolidado.csv` | CSV, 86.1 MB (xlsx 71.5) | 1991-2025 | mun (U: columns not opened) | V (header) | Later, first disaster lens |
| S2iD `https://s2id.mi.gov.br/` | JSF web app | live | mun | V, reachable; no direct file. The Atlas is the clean version | Skip |
| CEMADEN `https://mapainterativo.cemaden.gov.br/` | web map | live | mun | V, reachable; no bulk file found | Skip |
| INPE PRODES `https://terrabrasilis.dpi.inpe.br/geoserver/ows`, `prodes-legal-amz:yearly_deforestation` | WFS | annual | hex | V: 835,364 polygons (Cerrado 2,388,715). Too heavy; use the MapBiomas table | Skip |
| CHIRPS v3 annual rain `https://data.chc.ucsb.edu/products/CHIRPS/v3.0/annual/global/tifs/chirps-v3.0.2025.tif` | GeoTIFF, 69.1 MB global | 2025; licence not checked | hex | V (header). Range reads likely (U) | Later |
| INMET station year `https://portal.inmet.gov.br/uploads/dadoshistoricos/2025.zip` | zip, 90.9 MB | 2025 | station points | V (header) | Skip |
| INMET normals `https://portal.inmet.gov.br/uploads/normais/30-Precipita%C3%A7%C3%A3o-Acumulada-NCB_1981-2010.xls` | xls, 0.14 MB per variable | 1981-2010 | station points | V (header) | Skip |
| WorldClim 2.1 climate `https://geodata.ucdavis.edu/climate/worldclim/2_1/base/wc2.1_10m_bio.zip` | 49.9 MB (10m rain 7.3) | 1970-2000 (D) | hex | V, but **licence bars redistribution** | Avoid |

## 4. Recommended MVP subset

| Group | Files | MB |
|---|---|---|
| Terrain | ETOPO window 25.1, IBGE land-cover DBF 56.3, biomes 15.0, Natural Earth countries/rivers/lakes 3.2 | **99.6** |
| Energy and mines | SIGA 7.8, ONS 0.9, ANP 4.5, SIGMINE concessions ~10 (U), CFEM pages ~5, MapBiomas mined 6.2 | ~34 |
| Transport and trade | ANAC 12.9, SNV 70.4, rail/ports/waterways 5.8, Comex API ~0.8 | ~90 |
| Protected areas and fires | ICMBio 18.6, CNUC table 1.4, FUNAI 22.3, INPE fires 5.9 | ~48 |
| **Total** | | **~272** |

Swapping SNV for Natural Earth roads (9.1 MB) brings it to about 211 MB, at the cost of official BR numbers. Vertical slice: the terrain group only, plus the IBGE municipal mesh from track 2.

## 5. Fragile sources and what to use instead

| Fragile | Failure seen | Use |
|---|---|---|
| `app.anm.gov.br` (SIGMINE, CFEM) | connection reset | `geo.anm.gov.br` API; `sistemas.anm.gov.br` CFEM pages; MapBiomas mined table |
| ANTAQ | DNS failure, Cloudflare challenge | Comex API by customs unit (foreign trade only, no cabotage); yearbook PDF for headline totals; someone downloads the file in a browser once |
| MapBiomas raster | GCS 403, Drive quota | IBGE 1 km grid, then WorldCover overviews; one manual 1.1 GB download if 30 m classes are wanted |
| `balanca.economia.gov.br` | expired certificate | `balanca.mdic.gov.br` or the API |
| FUNAI WFS | 403 on most query shapes | exact link above; DNIT copy |
| DNIT WFS | one 60 s timeout | SNV zip; Natural Earth |
| CNUC polygons | ~0.15 MB/s | ICMBio (federal only); WDPA |
| TOPODATA | host does not resolve | ETOPO; Copernicus GLO-90 |

**Rule for the pipeline:** cache every raw file with its date and hash, and build from the cache. Never let the build depend on a gov.br server being up.

## 6. Traps

1. **Comex municipality codes are not IBGE codes.** 970 of 5,570 differ (SP 645, GO 246, MS 78, DF 1). Swap the first two digits: 34 to 35, 52 to 50, 53 to 52, 54 to 53. After that only `EXTERIOR` and `NAO DECLARADO` fail to match (V). The remap must be applied once, from the original code, since 52 and 53 are both sources and targets.
2. **Comex exports are booked where the exporter is registered, not where goods are made** (D). Rio de Janeiro city tops 2025 with US$ 40.0 bn. Label it "exports by company seat".
3. **IBGE's API lists 5,571 municipalities today** (V), not 5,570. Agree one list with track 2.
4. **SNV includes planned roads.** Drop `Superficie_Federal = 'PLA'`; the WFS layer also mixes every version since at least 2015. State roads are not covered.
5. **`CONCESSAO DE LAVRA` is a right to mine, not proof of mining.** Do not present it as production.
6. **CFEM tables carry names, not codes.** Match on normalised name plus state.
7. **Encodings differ:** SIGA is UTF-8; ANAC aerodromes, CNUC and Comex tables are Latin-1. Decimal commas are common.
8. **Conservation units overlap** each other and indigenous lands, and some are marine. Union before computing a protected share.
9. **ONS lines have no geometry.** They are straight links between substations. Itaipu in SIGA is the Brazilian half only (7,000 MW).
10. **SIGA has 17,330 solar entries, mostly small.** Set a size threshold: 227 operating plants are 100 MW or more, 1,549 are 30 MW or more.
11. **ANP field polygons date from 2023**, so newer fields in the 2026 production file may not match.
12. **ODbL (SIGA) has share-alike terms for derived databases** (D). Check this before choosing the licence of the published JSON.
13. **Natural Earth and IBGE coastlines differ.** Use IBGE for Brazil and Natural Earth only for neighbours, or slivers of "foreign" land appear on the border.

## 7. Not done

- No full national build was run. Per-hex land-cover shares were not computed; only DF and SE samples were opened.
- Not opened, only checked by header: Atlas de Desastres, SNV attributes (seen through WFS), INMET, CHIRPS, HydroRIVERS, Natural Earth rivers and lakes, ANP refining.
- Import calls to the Comex API, CFEM states other than PA, and paged SIGMINE downloads were not tried.
- Licences marked D come from general knowledge of the publisher, not a page read today.
