# Track 4: stack, performance and data format

2026-12-23. Labels: **M** = measured today by me (scripts in `SCRATCH/tools/4_stack`, outputs in `SCRATCH/4_stack`), **D** = documented by the vendor, **T1** = from `1_reference.md`, **E** = my estimate, **U** = unverified.
SCRATCH = `<temporary folder, deleted>`. KB = 1,024 B. "gz" = gzip -9, "br" = brotli 11.

## 0. Decision table

| Topic | Decision | Main alternative, and why it lost | Deciding number |
|---|---|---|---|
| Starting point | **Fork and adapt the MIT reference** | Rewrite in Vite+TS+WebGL: discards ~25k lines of working JS and a tested pipeline, to fix a problem that small patches address | M: its unmodified renderer ran a 40,984-cell Brazil world with 0 page errors, 41 MB heap or less |
| Grid | **Pointy-top lattice, 25 km flat-to-flat (R = 14.434 km), EPSG:10857** | H3: no resolution fits; cell area varies 1.58x inside Brazil | M: 15,697 land hexes. H3 res 4 = 4,485, res 5 = 31,392 |
| ETL | **Keep the reference's pipeline framework, drop its stdlib-only rule**, add a small geo stack | Stdlib only: cannot do true area weights or 30 m rasters sensibly. Full GeoPandas/dbt/Dagster rewrite: no benefit | M: exact crosswalk in 1.7 s with shapely |
| Python | **Pin 3.14** | 3.15.2 (this Mac's default) has no exactextract wheel | M: see 1.1 |
| Tables | **DuckDB** for large microdata; pandas/GeoPandas at the edges | Polars is fine too, but two engines is one too many | judgement |
| Values on the map | **Municipality columns + sparse hex-municipality weights; lenses computed in the browser** | Per-hex lens arrays (the reference's way) | M: 370 KB vs 697 KB gz for 25 lenses; 0.08 ms per lens |
| File format | **Columnar JSON, scaled integers** | Typed-array binary: 7-21% smaller, but needs a decoder and is not compressed by default on some hosts | M: 932 vs 796 KB gz for 101 columns |
| Renderer | **Canvas 2D with cached static layer (as forked)**, plus three patches | Raw WebGL2 underlay is the fallback plan; Pixi, deck.gl and MapLibre rejected | M: pan holds 60 rAF/s at 4x CPU throttle; hitches come from cache misses |
| Front-end tooling | **Vanilla ES modules, `// @ts-check` + `tsc --noEmit`; optional esbuild step for release** | Vite + TS + Svelte/Preact: defensible for a new app, not for a fork | judgement |
| Hosting | **Cloudflare Pages** | GitHub Pages: gzip only, and a terms clause to read first (section 4.3) | D/M |

## 1. ETL

### 1.1 Python and wheels (M: `pip download --only-binary=:all:` on macOS arm64)
| Package | Version | 3.14.7 | 3.15.2 |
|---|---|---|---|
| numpy, pandas, scipy | 2.5.5, 3.1.2, 1.18.1 | yes | yes |
| pyarrow, polars, duckdb | 27.0.0, 2.2.0, 2.0.1 | yes | yes |
| shapely, pyproj, pyogrio, geopandas | 2.2.0, 3.8.0, 0.13.0, 1.2.1 | yes | yes |
| rasterio, h3 | 1.5.2, 4.5.1 | yes | yes |
| **exactextract** | 0.3.0 | yes | **no wheel** |

- On 3.14 I imported the geo stack together: GDAL 3.12.2, PROJ 9.8.1, GEOS 3.14.1. The DuckDB `spatial` and community `h3` extensions installed and loaded.
- Linux x86_64 wheels for 3.14 exist for rasterio, exactextract, h3, shapely and pyogrio, so CI needs no system GDAL.
- `uv` is not installed on this Mac; the reference README uses it. Python 3.14 is at `/opt/homebrew/bin/python3.14`.
- The reference's 176 unit tests pass on 3.14.7 (1.3 s).

### 1.2 Fork vs new pipeline
| | Keep the reference as is | Fork framework + geo stack (**chosen**) | New GeoPandas/DuckDB project |
|---|---|---|---|
| Fetch cache, manifest (url, sha256, date), atomic writes, builders with REQUIRES/PRODUCES, `check` | have | have | rebuild |
| Hex-municipality weights | 7 samples per hex; T1: 143 municipalities missed | exact areas; 3 municipalities without a land hex | exact |
| MapBiomas 30 m | relied on a US server that resampled to 2 km text; needs an equivalent | windowed rasterio | windowed rasterio |
| RAIS-size microdata | slow in pure Python (E) | DuckDB | DuckDB |
| Install | nothing | ~10 wheels, locked | same |

Task runner: the reference CLI is enough. Snakemake, Dagster and DVC add concepts without solving a problem we have.

### 1.3 Raster method (M, synthetic 8,000 x 8,000 px 30 m class raster, 80 hexes)
| Method | Time | Largest error in a class share |
|---|---|---|
| exactextract | 0.83 s | reference |
| `rasterize` hex ids + `bincount` | 0.36 s | 0.0001 |
| Same, read at 120 m | 0.05 s | 0.0006 |
| ~2 km point lattice (the reference's density) | n/a | 0.069 |

Use rasterize + bincount, at 120 m or full resolution. exactextract is then optional, a cross-check in tests. Full-resolution Brazil extrapolates to about 1-2 min of compute on this Mac, excluding download and real-file decompression (E).

### 1.4 Grid numbers (M, IBGE intermediate-quality mesh, EPSG:10857)
| Option | Hex km² | Land hexes (>=50% land) | Hex-municipality pairs | Municipalities per hex, mean / max | Municipalities that dominate no hex |
|---|---|---|---|---|---|
| R = 25 km (reference) | 1,624 | 5,231 | 22,126 | 4.01 / 28 | 3,522 |
| R = 15 | 585 | 14,537 | 39,339 | 2.62 / 16 | 2,121 |
| **R = 14.434 (25 km flat-to-flat)** | **541** | **15,697** | **41,347** | **2.55 / 16** | **2,029** |
| R = 13 | 439 | 19,355 | 47,282 | 2.37 / 14 | 1,714 |
| H3 res 4 | 1,353-2,136 | 4,485 (centre) | 20,467 | 4.30 / 30 | 3,706 |
| H3 res 5 | 192-305 | 31,392 (centre) | 65,881 | 2.05 / 11 | 1,031 |

T1 gets 15,769 land hexes (majority of 7 samples, slightly different origin). The two agree within 0.5%; the grid origin and the rule must be fixed in code once.

Projection:
| | Max / mean angular distortion | Note |
|---|---|---|
| **EPSG:10857 SIRGAS 2000 / Brazil Albers** | 7.2° / 1.3° | official code; parallels -2/-22, origin -12/-54. **Chosen** |
| Lambert azimuthal, centre -14/-54 | 2.4° / 0.75° | better shapes, but a custom definition |
| ESRI:102033 | 6.9° / 4.1° | worse on average |

- The reference's spherical Albers differs from EPSG:10857 by up to 10.7 km (mean 5.9 km) at our hex size. Use its `AlbersEllipsoid` class instead, which matches pyproj to under a micrometre with Brazil's parameters. M.
- I reproduced T1's `Albers.inverse` bug: (-54,-12) returns longitude -933.1.

### 1.5 Crosswalk rules
1. Intersect hexes with municipality polygons in EPSG:10857. Land hex = at least 50% land.
2. Each municipality's weights are normalised over its **land** hexes, so nothing is lost at the coast. Without this, 0.67% of area falls in dropped coastal hexes. M.
3. Municipalities with no land hex go whole to the nearest one: Raposa (MA), Ilha de Itamaracá (PE), Bombinhas (SC). M.
4. Counts: `hex = sum(count_m * w_hm)`. Rates: weighted by their own denominator (population, workers), never averaged by area.
5. Area weights spread Altamira's people evenly over ~160,000 km². For people-based values, replace area with population from the IBGE statistical grid when available (T2/T3 to confirm source). The file format does not change.
6. Hover shows the dominant municipality plus "and N others".
7. Conservation check: population summed over hexes equalled the national total to 1e-7 people. M.

**Traps found**
- **5,571 vs 5,570**: the localities API lists Boa Esperança do Norte (5101837, MT); the default mesh does not. Requesting `periodo=2025` returned HTTP 500. Keep one municipality vintage and an explicit alias table.
- **Trindade island belongs to Vitória (3205309)** and Fernando de Noronha is 2605459. Together they push the bounding box ~470 km east. Clip parts east of 34.7°W and treat them as insets.
- 5,571 municipalities have only 5,298 distinct names. Never join on name.
- 1,397 hexes touch more than one state.

### 1.6 Which places are cities
One hex can hold up to 8 municipal seats (M, using interior points as a proxy for seats), so 5,571 banners cannot work.
- **City = IBGE immediate region (510)**, named for its main municipality. They partition the country, so totals add up, and the count matches the reference's 524. Median 9 municipalities, max 47. M.
- Banners by zoom using the reference's population floors. State capitals always win collisions.
- Every municipality stays reachable through search, Explorer and the City View member list.

### 1.7 Provenance and reproducibility
- Manifest per raw file: URL, sha256, bytes, retrieved date, vintage, licence. A changed hash fails the build until accepted.
- `uv.lock` or a hashed requirements file; `build --offline` must reproduce `web/data` byte for byte. That needs sorted keys, fixed rounding and no timestamps in outputs.
- Validation in the existing `check` command; pandera is optional.

## 2. Compiled format

Test data: real crosswalk, names and codes; **synthetic values** with multi-scale spatial correlation. 26 hex columns x 15,697; 101 municipality columns x 5,569, including all 21 CNAE sections (A-U; the brief says 20). Real columns may compress better or worse.

### 2.1 Size and decode time (M; Node 22, M5 Pro, median)
| Municipality table, 101 columns | Raw KB | gz KB | br KB | Decode ms | Reader, gz KB |
|---|---|---|---|---|---|
| **Columnar JSON** | 2,499 | 932 | 835 | 7.8 | 0 |
| JSON, 4 significant digits | 2,499 | 894 | 809 | 8.0 | 0 |
| Array of objects | 7,257 | 1,844 | 1,154 | 19.6 | 0 |
| Typed arrays, plain | 1,327 | 914 | 760 | 0.2 | <1 (E) |
| Typed arrays, byte-shuffled | 1,329 | **796** | **731** | 3.7 | <1 (E) |
| Arrow IPC | 1,467 | 974 | 810 | 1.1 | 49 |
| Parquet + brotli | 1,095 | 1,073 | 1,062 | 40.6 | 92 |
| Parquet + zstd | 1,177 | 1,130 | 1,067 | 15.2 | 92 |
| FlatBuffers | 1,325 | 894 | 760 | 0.2 | 1 |

| Hex table, 26 columns | Raw KB | gz KB | br KB | Decode ms |
|---|---|---|---|---|
| **Dense columnar JSON** | 2,180 | 292 | 247 | 6.0 |
| Land-only JSON | 1,396 | 372 | 324 | 3.9 |
| Typed arrays, byte-shuffled | 589 | 270 | 238 | 1.3 |

**Check on the reference's real data:** 14 world columns, 72 KB gz as JSON vs 57 shuffled; 19 lenses, 160 vs 127. So binary saves about 20% there.

**Reading:** the values themselves dominate, not the encoding. JSON costs at most ~140 KB more on our biggest table, stays readable in diffs and is compressed by every host checked. Move a file to typed arrays only if it exceeds its budget. Dense JSON beats land-only because runs of ocean compress well.

### 2.2 Lenses in the browser instead of per-hex arrays (M)
| 25 lenses | gz KB | br KB |
|---|---|---|
| Per-hex arrays, dense JSON | 697 | 580 |
| Municipality columns | 227 | 203 |
| + weights table (count, municipality, 16-bit weight) | 143 | 122 |
| **Total, client-side** | **370** | **325** |

- The gap widens with each lens, since the weights ship once. All 101 columns become possible lenses, and the same columns feed the Explorer.
- One weighted lens over 41,345 pairs takes 0.08 ms (Node, M5 Pro).
- **Use 16-bit weights.** Worst per-hex population error is 0.08% and 0.01 points on a rate. With 8 bits the worst cases are 45% and 5.7 points.
- Raster-derived lenses (forest, crops, elevation) stay as per-hex columns.

### 2.3 Boundaries (M, real IBGE meshes)
| File | Raw KB | gz KB |
|---|---|---|
| 27 states, intermediate, TopoJSON | 64 | 18 |
| Municipalities, IBGE "minima", TopoJSON | 1,161 | 314 |
| Municipalities, intermediate | 2,513 | 540 |

The map needs none of these: state borders follow hex edges, as in the reference. Load municipality outlines only when a user zooms in or opens City View.

### 2.4 Budgets (gzip, the worst-case host)
| File | Load | Budget KB | Basis |
|---|---|---|---|
| `world.json` (cells, rivers, names, projection) | eager | 320 | M: 303 synthetic, 40,984 cells |
| `weights.json` | eager | 150 | M: 143 |
| `muni_core.json` (20 columns) | eager | 230 | M: 221 |
| `cities.json` (510) | eager | 220 | T1: 208 for 524 |
| states, nation, lens definitions | eager | 40 | E |
| JS + CSS | eager | 350 | E; T1: 348 KB brotli unminified, all views |
| **Eager total** | | **~1.3 MB** | |
| `muni_more/*.json` by theme, CNAE | lazy | 750 | M: 932 for all 101, less core |
| `muni_shapes.topo.json` | lazy | 320 | M: 314 |
| infrastructure, resources, wonders, districts, citizens, disasters, sources | lazy | 450 | E from T1 |
| **Everything** | | **~2.9 MB** | |

## 3. Front end

### 3.1 The reference renderer at Brazil scale (M)
**Method.** I put the reference's unmodified JS in front of a benchmark world: real Brazil and South America outlines, states and rivers, synthetic terrain, 40,984 cells, 510 cities. Tests ran in installed Chrome 159, headless, with the Apple GPU (Metal) at 1440x900, DPR 2. This avoids the browser pane's throttling. A mobile run used 390x844 at DPR 3.

**Limits.**
- An M5 Pro is far above a mid-range device. "CPU/4" and "CPU/6" slow only the page's main thread, not the GPU.
- Cadence is `requestAnimationFrame` intervals, not screen presentation times.
- Other agents were using the machine, so expect noise. **No physical phone or mid-range laptop was tested; 60 fps on those is unverified.**

| Measurement | No throttle | CPU/4 desktop | CPU/6 mobile | Software raster, CPU/4 mobile |
|---|---|---|---|---|
| Navigation to first frame, local server | 167-342 ms | 1,361 ms | 1,573 ms | 1,055 ms |
| Continuous pan, 4 s: rAF/s, worst gap | 60, 17 ms | 55, 133 ms | 59.5, 33 ms | 37, 483 ms |
| Zoom out-in-out, 3 s: rAF/s, worst gap | 58.5, 33 ms | **26, 400 ms** | **36, 217 ms** | 10, 1,100 ms |
| Lens switch, call to third frame | 51 ms | **268 ms** | **218 ms** | 634 ms |
| Whole country, JS only | 20 ms | 98 ms | 88 ms | 262 ms |
| Whole country, JS + forced raster | 52 ms | 182 ms | 157 ms | 460 ms |
| Radius 12 px, JS + forced raster | 33 ms | 120 ms | 85 ms | 665 ms |
| Radius 48 px, JS + forced raster | 20 ms | 58 ms | 89 ms | 724 ms |

The US version at the same whole-country scale (10,530 cells, no throttle) took 9 ms JS and 41 ms with raster. Four times the cells costs about 2x the JS and 1.3x the total.

**Verdict:** panning is fine because it copies a cached picture. The problem is the 100-400 ms pause when the cache must be redrawn: zoom settle, lens change, first view. This is a scheduling problem, not a Canvas limit.

### 3.2 Patches, in order
Whole-country redraw at CPU/4: land tiles 37 ms, water 15, rivers and borders 13. M.

1. **Recolour through a pixel-to-hex lookup when hexes are under ~4 px.** 11 ms instead of 37 at CPU/4 for tile colours. M, at 1x resolution, so edges are slightly softer.
2. **Redraw in strips across frames** while the old picture stays up. The reference already warms sprites this way. Removes the pause rather than shrinking it. E.
3. **Move the static layer to a worker with OffscreenCanvas.** The sprite code already has an OffscreenCanvas path; labels and layers need checking. U.
4. **Fallback: WebGL2 underlay for tile colours only**, Canvas art on top. 40,984 instanced hexes took 1.0-2.2 ms on the GPU, but **587-690 ms with software GL**, so Canvas must remain as a fallback. M.

Also cap DPR at 2 on phones (the reference does not cap it) and cut the map margin from 200 km to 4 hexes: 36,285 cells instead of 40,984. M.

### 3.3 Libraries considered (M: esbuild, minified, imports used only)
| Library | gz KB | Verdict |
|---|---|---|
| regl | 40 | Not needed for one draw call |
| PixiJS | 166 | Sprites and text, but the art would need rebuilding as textures |
| deck.gl core + layers | 258 | Good for data layers; the procedural art has no home in it |
| MapLibre | 256 | Built for tiled Mercator maps |
| Preact / Svelte | 5 / 19 | Fine; no need in a fork |

### 3.4 Fork vs Vite + TypeScript
| | Fork (**chosen**) | New Vite + TS app |
|---|---|---|
| Time to a playable Brazil map | days (E): the benchmark world already renders | weeks to match the art and interactions (E) |
| Explorer, City View, search, share, URL state, almanac | included | rebuild |
| Type safety for coding agents | weaker; add `// @ts-check`, JSDoc types and `tsc` in CI | strong |
| Debt | `main.js` is 1,279 lines; US assumptions in art and strings | none inherited |

Choose the new app only if the goal is an original visual identity. If so, still reuse `hex.js`, `camera.js` and the data contracts.

### 3.5 Features
| Feature | Plan |
|---|---|
| Hit testing | Keep O(1) `cellAt`, then banner boxes, then layer hits |
| Labels | Keep the reference's banner and state-name logic; benchmark dense São Paulo and the Northeast coast |
| City View | Keep the dock; lazy-load districts and municipality outlines |
| Explorer | Keep it. With 5,571 points: update 2.7 ms (12.4 at CPU/4), hover 1.8 (7.8), re-sort a 12-column virtual table 1.3 (6.7). M |
| Accessibility | Canvas map needs a DOM twin: the Explorer table, search and a live region for the selection. Keep reduced-motion support. Test ramps for colour blindness |
| Language | **pt-BR first, English second.** Move strings to `i18n/{pt-BR,en}.json`; replace the hard-coded `en-US` formatters with one `Intl` module. Do this before adding features |
| URL state | Keep the hash format; use IBGE codes, never array positions; add `lang` |
| Mobile | Bottom sheets exist. The country fits width-first, with empty sea above and below: fit to Brazil's outline instead |

## 4. Testing and deployment

### 4.1 Pipeline checks
- Keep the reference suite and its shared hex fixture for Python and JS; add southern-hemisphere projection round trips.
- Golden totals: population, GDP and area by state and nation equal the published values. Weights sum to 1 per municipality.
- Coverage: every municipality has a weight, every state owns hexes (DF is the smallest, with 7 in my run), 510 cities, no join on names.
- Golden facts for ~10 places, such as São Paulo, Altamira, Brasília, Fernando de Noronha and Boa Esperança do Norte.

### 4.2 Front-end checks
- Playwright screenshots of 6 fixed views, on one pinned Chrome and OS image. Small pixel tolerance: fonts differ across systems.
- Bundle budgets from 2.4, failing the build at +5%.
- Frame time: shared CI machines are too noisy for absolute limits. Compare **JS milliseconds per static redraw** against the base branch and warn at +25%. Before each release, run by hand on one mid-range Android phone and one ordinary laptop. Target: no gap over 50 ms while panning, lens change under 150 ms.

### 4.3 Hosting
| Host | JSON | `.bin` (octet-stream) | Limits | Label |
|---|---|---|---|---|
| **Cloudflare Pages** | br, gzip, zstd | not in the default list; needs a compression rule or a listed type | 25 MiB per file, 20,000 files | D |
| Vercel | br, gzip | not in the listed types (list "not exhaustive") | not checked | D |
| GitHub Pages | gzip only | gzip | 1 GB site, 100 GB/month soft | M headers, D limits |

- All three compress JSON without setup.
- **GitHub Pages terms**: its limits page discusses creating "a copy of an existing website" and says you must write the code yourself. A fork may conflict even though the MIT licence allows it. Read the clause before choosing it; Cloudflare avoids the question.
- Put a content hash in data filenames, with long cache times; keep `index.html` and the manifest short-lived.

## 5. Boundaries for v2

1. **Facts are read-only.** `web/data` never holds game state. v2 state is a separate object keyed by ids, with `factsVersion` and `rulesVersion` in every save.
2. **Ids.** Municipality: IBGE 7-digit code. State: IBGE 2-digit code. City: immediate-region code. Hex: `row*cols+col`, valid only with a `gridId` such as `br-albers-14.434-v1`. Array positions stay internal.
3. **Rules are data plus pure functions.** `rules/*.json` holds thresholds and yield coefficients. `web/js/rules/` holds pure ES modules with no DOM, clock or `Math.random`; randomness comes from a passed seed.
4. **One implementation.** Python cannot import those modules. Run them with Node as a build step (`node tools/apply-rules.mjs`) rather than writing the formulas twice. Python produces facts; JS produces yields.
5. **Per-hex yields**: the reference has none (T1). Compute them at load from facts + rules, so v2 can change rules without a data rebuild.
6. **Schema version** in each file, with JSON Schema checks. Adding a column is a minor version; changing meaning or grid is major.
7. The renderer reads a view object, not raw files, so v2 can overlay owners and improvements.

## 6. Repo layout
```
pipeline/   core/ (fork + EPSG:10857, crosswalk, raster)  sources/  build/  check.py
rules/      terrain.json  yields.json  districts.json  wonders.json
web/js/     core: hex, camera, world, lensEngine   render/   ui/   app/   ext/   rules/
web/i18n/   pt-BR.json  en.json
web/data/   manifest.json  world  weights  muni_core  cities  states  nation  lenses   lazy/
schemas/    *.schema.json
tests/      python/  js/  visual/  fixtures/
tools/      apply-rules.mjs  bench.mjs  budgets.json
data/       raw/  interim/  (git-ignored; manifest committed)
LICENSE     keep the MIT notice; add NOTICE for changes and data licences
```

## 7. Top technical risks
| # | Risk | Mitigation |
|---|---|---|
| 1 | Redraw pauses on real mid-range devices (100-400 ms simulated) | Patches 1-2 in the first slice; test on hardware before building features |
| 2 | Hidden US assumptions: projection inverse, terrain regions, relief thresholds, formats, strings | Search-and-replace checklist from T1; Brazil-only fixtures |
| 3 | Municipality vintages disagree (5,570 / 5,571) and silently drop rows | Pinned vintage, alias table, failing coverage check |
| 4 | Area weights mislead in the Amazon | Population-grid weights; label the method in the lens |
| 5 | Real data compresses worse than synthetic | Budgets in CI; themed lazy files; typed arrays as the escape hatch |
| 6 | Rules drift between Python and JS | One JS implementation, run at build time |
| 7 | 1,397 hexes touch two or more states, so state totals from hexes are wrong | Always total from municipalities, never from hexes |

## 8. Corrections to the brief
- 15-20k hexes describes **land** cells. The renderer handles 36-41k once sea and neighbouring countries are included.
- H3 cells over Brazil average 1,902 km² (res 4) and 272 km² (res 5), not the global 1,770 and 253. The conclusion stands.
- 5,570 or 5,571 depends on the IBGE product.

## 9. Not verified
Physical devices; Safari and Firefox; sizes with real Brazilian values; OffscreenCanvas worker port; real MapBiomas files (synthetic raster only); Cloudflare and Vercel behaviour beyond their docs; every time estimate marked E.
