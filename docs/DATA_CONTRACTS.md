# Data contracts (Brazil)

What the pipeline (Python) writes into `web/data/` and the browser (`web/js`) reads, **as built**. This is the
only binding contract. Change a shape here first, then on both sides. The reasons behind the numbers: `DECISIONS.md`.
`python -m pipeline check` validates it. Icon, figure and motif ids: `ICONS.md`. Sources and licences: `SOURCES.md`.

## Conventions

- **Names kept from the original** to avoid churn: `county`/`counties` = município, `cbsa` = city id, `fips` = 2-digit
  IBGE state code, `geoid` = 7-digit IBGE code. Codes are **strings**; never compute a code's last digit.
- **Text** is pt-BR with an English sibling: `name`/`name_en`, `label`, `description`, `note`, `rule`, `text`, `detail`,
  `unit`... `{key: text}` maps have a `<map>_en` map. Proper names and language-neutral units (brl, %, km², MW, t, ha) need
  none. JS uses `T(pt, en)` and `tx(obj, key)` from `web/js/i18n.js` (`?lang=pt|en`, then localStorage `brhex-lang`, then pt).
- **Numbers** are formatted only by `web/js/format.js`. Money is BRL in whole reais (`unit: "brl"`). Rates are 0..1.
- `null` = unknown, never 0. SIDRA: `-` is 0; `X` (suppressed), `...` and `..` are null.
- **Statistical units:** 5,570 municipalities, sorted by code; that order is `world.counties` and every municipal array.
  5101837 Boa Esperança do Norte is not one of them: it is in `munis.json.extra`, pointing at its parents.
- State, city and national totals are **summed from municipalities**, never from hexes. A few state and national figures
  use the publisher's own rows instead: see `DECISIONS.md`.
- **Grid** (only `pipeline/core/brgrid.py`): pointy-top, odd-r, 193 × 214 cells, index `row * cols + col`, R = 14.4338 km
  (hex area 541.27 km²), grid id `br-laea-13s54w-w25-v1`. Coordinates are **map km**, origin top-left, y down.
- Outputs are reproducible: sorted, fixed rounding, no timestamps.
- Never in the product: Civilization, Civ, Civilopedia, Eureka, "Theater Square", "Holy Site", "Encampment",
  "Government Plaza", "Commercial Hub".

## Files and loading

| File | Builder | Loaded |
|---|---|---|
| `world`, `cities`, `states`, `nation`, `lenses` | world, cities, states, lenses | first frame |
| `weights`, `munis` | world, counties | right after it (lenses and search wait) |
| `infrastructure`, `protected`, `resources`, `wonders` | same names | after the first frame |
| `munis_more`, `citizens`, `districts`, `sources` | counties, citizens, districts, catalog | on demand |

`check` requires world, weights, munis, cities, states, nation, lenses and sources; the others are optional (a missing
file loads as null). Not built: military, trade, disasters.

## Pipeline conventions

- **Sources** (`pipeline/sources/*.py`): a `Source` subclass with `info = SourceInfo(...)` in Portuguese and `info_en`
  (`title`, `description`, `used_for`). `process()` returns a dict, optionally with `vintage` and `_files` (raw files used;
  only those are cited).
- **Builders** (`pipeline/build/*.py`): a module with `REQUIRES`, `PRODUCES` and `build()`, run in dependency order.
  Interims made by builders start with `_`. A module that does not import is skipped with a message for named builds;
  building everything refuses to start.
- Every raw file goes through `Source.download()` (or an equivalent) that records URL, SHA-256, bytes and date in
  `data/raw/<id>/manifest.json`. Under `--offline` nothing touches the network.
- **Builder checks:** `check(web_dir) -> [(level, message)]`, level `PASS|NOTE|WARN|FAIL`. A missing output of an optional
  file is a NOTE. A check that raises is a FAIL.
- Libraries: numpy, shapely, pyproj, pyogrio, geopandas, rasterio, duckdb, openpyxl, remotezip.

## world.json (version 3)

```jsonc
{"version":3, "gridId", "grid":{"radius","cols","rows"}, "width":4800, "height":4595, "margin":150,
 "projection":{"proj4","min_x","max_y","margin"},
 // one value per cell:
 "owner":[], "county":[], "elev":[], "elev_max":[], "elev_range":[], "water":[], "relief":[], "biome":[], "cover":[],
 "features":[], "pct":{"forest":[], "open":[], "pasture":[], "crop":[], "mosaic":[], "wetland":[], "developed":[],
                       "bare":[], "plantation":[], "loss":[]},
 "tables":{"water":[], "relief":[], "cover":[], "biome":[], "features":[]},   // {id,key,name,name_en,color,rule,rule_en}
 "states":[{"fips","abbr","name","region"}],        // 27, sorted by code
 "counties":[{"geoid","name"}],                     // 5,570
 "rivers":[{"name","rank","pts":[x0,y0,x1,y1,...]}]}
```

- `owner`: -1 water, -2 foreign land, else state index. Land = at least 50% Brazilian land. `county` = the municipality with
  the largest area in the hex (-1 off Brazil). Fernando de Noronha has one forced land hex; Trindade, Martim Vaz and São
  Pedro e São Paulo are not on the map.
- `water`: 0 land, 1 ocean, 2 coast, 3 lake. `relief`: 0 flat, 1 hills (range ≥ 180 m), 2 mountains (range ≥ 600 or max ≥
  2,000), 3 peaks. `elev_range` = p95 − p5 of land samples.
- `biome`: 0 none, 1 amazonia, 2 cerrado, 3 caatinga, 4 mata_atlantica, 5 pampa, 6 pantanal.
- `cover` (IBGE 2020, 1 km): 0 none, 1 rainforest, 2 woodland, 3 mosaic, 4 scrub (caatinga), 5 grassland, 6 pasture,
  7 cropland, 8 wetland, 9 urban (≥ 20% of land), 10 bare, 11 savanna, 12 plantation.
- `pct`: 0..100 of the hex's land; `loss` = natural cover lost 2000–2020, percentage points.
- `features` bitmask: 1 rainforest, 2 mata_remnant, 4 cerrado, 8 caatinga, 16 campos, 32 pantanal, 64 wetland, 128 dunes,
  256 plateau, 512 floodplain.

## weights.json

`{"version":1, "gridId", "cells":[land cell ids], "start":[cells+1 offsets], "muni":[index], "area":[uint16], "people":[uint16]}`

The pairs of cell `cells[k]` are `start[k] .. start[k+1]-1`. Each municipality's `area` column adds up to exactly 65535,
and so does its `people` column (largest remainder). `people` comes from the Census 2022 5 km grid.

## munis.json and munis_more.json

```jsonc
{"version":1, "vintage", "vintage_en",
 "fields":[{"key","label","label_en","format","unit","unit_en","year","basis":"residence|workplace|territory",
            "agg":"sum|mean|none","source","description","description_en"}],
 "cols":{key:[5570 values]},
 "regions":{code:name},                                   // munis.json only: immediate regions
 "extra":[{"geoid","name","state","parents":[],"note","note_en"}]}   // munis.json only
```

`munis.json` holds what lenses and top panels use:
`cell` (seat hex), `state` (index), `cbsa` (city id or null), `region`, `tier`, `population`, `area_km2`, `pop2010` (on 2022
boundaries), `median_age`, `income_pc`, `income_mass`, `gdp`, `gdp_pc`, `gap`, `gap_reason`, `workers`,
`uninsured_workers`, `bolsa_familias`, `households`, `sewage`, `net_homes`, `internet`, `adults25`, `degree`, `pop15`,
`literate`, `commuters`, `commute_long`, `beds`, `fires`, `violent_deaths`,
`attempted_killings`, `undetermined_deaths` (three-year sums, 2023–2025), `ideb_{early,late,high}` (scores 0–10, 2025; `mean`), `voters`, `turnout`, `fed_lead`, `gov_lead` (index of the leading party in the categories of the party lenses), `fed_share`, `gov_share` (its percentage of valid votes), `pres_13`, `pres_22` (2026 presidential runoff), `race_{white,black,mixed,asian,indigenous}`,
`rel_{catholic,evangelical,spiritist,afro,other,none,total}`, `y_{food,production,gold,science,culture,faith}`.

`gap` = GDP ÷ (income_pc × population × 12), divided by the national ratio; flagged at ≥ 2.0. `gap_reason`: `farm`,
`industry`, `offices` or null.

`munis_more.json`: `j_<section>` (residents working, by CNAE section), `f_<section>` (formal jobs), `formal_total`,
`formal_wages`, `va_{total,agro,industry,services,public}` (GDP 2021; value added may be negative), income median, labour
force, unemployment, military, tenure, water network, education levels, `age_0` … `age_85`, graduate programmes,
undergraduate enrolment, `crop_*` and `herd_*`. `app.loadCounties()` merges its columns into `app.munis`.

## votes-<uf>.json

One per state (`votes-ac.json` … `votes-to.json`), loaded when a panel of the state opens. Optional.
`{version, vintage(_en), uf, "state":{place}, "cities":{id:{place}}, "munis":{geoid:{place}}, "people":[[name, party, elected 0/1]]}`.
`cities` holds only cities of several municipalities; `munis` includes 5101837.

A race is `[valid votes, [[index into people, votes], ...]]`, most votes first. A place has:

- `pres1`: first round for president, with ballot numbers instead of indexes (names in `nation.congress.first_round`);
- `gov1`, `gov2` (absent without a runoff), `sen` (each voter had two votes): the 5 most voted;
- `fed`, `loc` (state assembly; the Federal District's chamber): the 5 most voted, or in `state` everybody elected. The valid votes
  include those for the party itself;
- `fed_parties`, `loc_parties`: `[[party, votes]]`, the 6 most voted; in `state` every party, `[[party, votes, seats]]`;
- municipalities only: `mayor{date, round, valid, votes[[name, party, votes, elected 0/1]]}` (the deciding round, 5 most voted) and
  `council{date, elected[[name, party, votes]]}`. No key = nobody elected in TSE's file.

A city in more than one state has only `pres1`, `fed_parties` and `fed` with an empty list, and is in the file of its main municipality's state.

## lenses.json: definitions only

`{"version":1, "vintage", "vintage_en", "hex_km2", "note", "note_en", "groups":[{"id","name","name_en"}], "lenses":[...]}`;
groups: people, prosperity, knowledge, life, politics, faith, land.

A lens: `id, group, name(_en), icon "l-<id>", emoji, unit(_en), format int|brl|pct|float|years|minutes|category,
scale log|linear, domain [lo, hi], ramp [colours], higher_is good|bad|neutral, source (a sources.json id), year, calc,
description(_en)`, optional `note(_en)`, `center`, `categories [{id,name,name_en,color}]` (then `ramp` lists their colours
and `domain` is `[0, n-1]`), `strength` (a column of percentages: the category's share, painted as the strength of the colour). There are no per-hex values.

| `calc` | Hex value |
|---|---|
| `{"kind":"ratio","num","den","k"}` | Σ(w·num) / Σ(w·den) × k; `num`/`den` may be lists of columns to add |
| `{"kind":"mean","col","by"}` | mean of `col` weighted by w·`by`; nulls skipped in both |
| `{"kind":"density","col"}` | Σ(w·col) / 541.27 |
| `{"kind":"change","col","base"}` | Σ new / Σ old − 1 |
| `{"kind":"largest","cols"}` | index of the largest weighted column (category) |
| `{"kind":"muni","col","peopled"}` | the hex's dominant municipality's value; `peopled: true` = null where nobody lives |
| `{"kind":"cell","path","k"}` | a world.json column (`pct.forest`, `biome`); `path` may be a list to add |

`w` is the `people` weight; `ratio`, `mean` and `density` may say `"w":"area"` (the fires lens does, so empty land has
values). Columns a calc reads must be numbers or null. Ids: density, growth, age, race, tier, income, gdp_pc, gap,
informality, bolsa_familia, degree, literacy, ideb, internet, sewage, commute, beds, violent_deaths,
undetermined_deaths, president, turnout, governor, deputies, religion, biome, natural, farmland, loss,
fires. `web/js/lensEngine.js` computes them; `pipeline/build/lenses.py: hex_values` is its Python twin, and a shared test
compares the two. Domains are the 2nd–98th percentiles of hex values.

## Yields and the economic shape

| Yield | Meaning | Unit | National total |
|---|---|---|---|
| food | farm value added, 2021 | brl | 591.1 bn |
| production | residents working in CNAE B–F, 2022 | workers | 17.23 M |
| gold | GDP, 2023 | brl | 10.94 tn |
| science | CAPES permanent graduate faculty, 2024 | faculty | 78,977 |
| culture | residents working in CNAE R, 2022 | workers | 862,564 |
| faith | local units of CNAE 94.91, CEMPRE 2024 | units | 215,537 |

`science` counts faculty per municipality, so a person active in two counts in each (74,597 distinct people).
Census 2022 population: 203,080,756; 2010: 190,755,799.

**Economic shape** (nation.nation, every state and city): `population, pop2010, growth, growth_years [2010,2022], yields{},
workers, jobs{} (by residence), formal_jobs{} (by workplace), formal_lower[] (sections with a suppressed part), formal_total,
income_pc, median_age, unemployment, informality, tenure_rented, gdp, gdp_year 2023, gdp_by_sector{agro,industry,services,
public}, gdp_sector_year 2021, gap{ratio,flag,reason}, area_km2, degree_pct, sewage_pct, internet_pct,
safety{years [2023,2025], violent_deaths, attempted_killings, undetermined_deaths}` (three-year sums), `ideb{year 2025, early, late, high}` (0–10 or null: years 1–5, years 6–9, secondary),
`election{year 2026, voters, turnout, votes{"13","22"}}` (runoff; ballot number → valid votes; Brazil includes voters abroad). Nation and states also
have `crime{year, vehicle_robbery, cargo_robbery, rape, police_killings}`, each `{n, rate}` (per 100,000 residents) or null,
and `survey{bolsa_familias, crop_<id>, crop_value, herd_<id>}`: farm totals from IBGE's own rows, and Bolsa Família with Boa
Esperança do Norte included.

`jobs` keys: `agriculture mining manufacturing electricity water construction trade transport accommodation information
finance real_estate professional admin public_admin education health arts other domestic international undefined`
(`formal_jobs` has no `undefined`).

## nation.json

`{"vintage"(_en), "year":2022, "gdp_vintage"(_en), "nation":{shape}, "candidates":[{number, name, party, color}], "congress":{year, first_round[[number, name, party, votes]], fed[[party, seats, votes]], sen[[party, seats]]} or null, "yields":[{key, icon "y-<key>", emoji, color, format,
unit(_en), label(_en), year, basis, source, industries, column, description(_en), note(_en)}], "industries"(_en),
"sectors"(_en), "gap":{national_ratio, flag, text(_en), reasons(_en)}, "notes":{median_age(_en), ideb(_en), formal_lower(_en), area_km2(_en)}}`

## states.json

27 entries in world order: the economic shape plus `fips, abbr, name, region, capital` (geoid), `capital_cell, neighbors[]`
(state indices, land borders), `counties` (count), `cells` (hex count), `biomes{key: share}`, `land{pct key: share}`,
`energy{unit "MW", total, by_type, sites, note(_en)}|null`, `ranks`, `label{x,y,angle,size}|null`, `governor{name, party}` (elected in 2026).

## cities.json

467 REGIC 2018 city units (tier 1A–3B, or ≥ 100,000 residents), sorted by population: the economic shape plus `id` (REGIC
code, a string), `name, full (the main municipality and
the two most populous others, "Teresina/PI, Timon/MA"; `cityFull()` in JS turns it into a phrase), states[], capital` (Brasília only), `state_capital, tier, tier_name(_en), x, y, cell,
footprint[]` (land hexes, sorted, including `cell`), `counties[]` (member codes; no municipality is in two cities),
`ranks`, `peers` (5 ids), `mayor{name, party, date}|null` (of the main municipality; last one elected).

`ranks`: `population, gdp, gdp_per_capita, growth` and the six yields; 1 = largest; null where the value is unknown.

## citizens.json

`{"version", "vintage"(_en), "year", "sources", "figures":{row: n}, "rows"(_en), "groups":{row:[{key, label(_en), icon
"c-<key>", lines}]}, "rule":{..., text(_en)}, "national":{row: R, specialists}, "cities":{id: {row: R, specialists[],
reliable} | null}}`

Rows: `workforce` (occupation groups), `age` (0–14, 15–29, 30–59, 60+), `commute` (no `home` group), `education`, `religion`
(no figures, specialists or ranking). `R` = `{total, counts, shares, figures?, median?}`; `figures` add up to
`figures[row]`. Figure keys are listed in `ICONS.md`.

## districts.json

`{"version", "vintage"(_en), "year", "sources", "rule":{thresholds, max_per_city 4, text(_en), none(_en), pay_note(_en)},
"catalog":[{id, name(_en), icon "d-<id>", color, naics (CNAE divisions), minus, sub(_en), badge, ranked, basis, min_lq,
description(_en), caveat(_en)}], "industries":{division:{title(_en), us_emp (national jobs)}}, "national", "cities":{id:
{emp, avg_pay, counties:[with data, members], hidden_share, lower_bound, top[], districts[], badge|null} | null}}`

17 ids: `campus industry commerce business logistics harbor airfield culture leisure sanctuary garrison civic health agro
mine utilities homes`. A district row: `id, lq, emp, share, basis, sub, sub_lq, sub_emp, sub_lower_bound, via, strength,
suppressed, lower_bound`. At most 4; `homes` is never ranked; a harbor needs a port in the city's footprint or one hex
away. `lower_bound` = some values were withheld, show "≥". There is no `counties` map.

## infrastructure.json

`{"version", "vintage":{per layer}, "sources", "rules"{layer(_en)}, "road_classes":[{"id":"br",...}], "rail_tiers", "hubs"(_en),
"roads":[[a,b,class,route]], "rail":[[a,b,tier]], "waterways":[[a,b]], "power_lines":[[a,b,kV]], "ports":[...], "airports":[...]}`

`a < b` are neighbouring cells. Ports: `id, name, type, rank, tons|null` (foreign trade, metric tonnes), `domestic, foreign,
imports, exports, year, x, y, cell, county, state, cbsa`. Airports: `id, name, city, hub L|M|S|N, enplanements` (boarded
passengers 2025), `year, x, y, cell, county, state, cbsa`.

## protected.json

`{"version":1, "sources", "note"(_en), "kinds":[{id uc_integral|uc_sustentavel|indigenous, name(_en), color}],
"pct":{kind:[0..100 per cell]}, "items":[{name, kind, cell, km2}]}`. Federal conservation units and Indigenous Lands only.

## resources.json

`{"types":[{id (the r- icon id without prefix), name(_en), category energy|mineral|agri, class bonus|luxury|strategic, emoji,
icon "r-<id>", color, unit(_en), source, description(_en)}], "items":[{type, name, value|null, detail(_en), source, x, y,
cell, state|null, cbsa|null}], "summary":{note(_en), national:{type:{count, value|null, unit}}, states:{abbr:{type:…}}}}`

Offshore oil and gas items stand on sea cells with `state: null`. A summary `value` is null for oil and gas (field areas are
not additive) and for a type with no known values (niobium: locations only). Totals are of the mapped sites only. A mining
concession is a right to mine, not proof of output.

## wonders.json

`{"version", "vintage", "sources", "rules":[{id, kind, text(_en), curated}], "national", "wonders":[{id, name(_en), short,
kind natural|world|landmark, motif (ICONS.md), rule, rank, metrics, text(_en), source, x, y, cell, cells[], county, state,
cbsa|null, curated}]}`. `curated` = picked by hand.
`metrics.whc_id` = number on the UNESCO list; `metrics.iphan` = code in Iphan's register, for the picks that are listed. Universities are `landmark` with motif `university`.

## sources.json

`[{id, title(_en), publisher, homepage, license, description(_en), used_for(_en), vintage, files:[{file, url, retrieved,
sha256, bytes}]}]`

## Interims of the municipal sources

`data/interim/<source>.json`, never published.

- `sidra`: `{"tables":{NAME:{"period", "muni":{code:{"<variable>|<category>": number|null}}, "x":{code:[suppressed keys]}}}}`
- `ibge_localidades`: `{"muni":{code:{name, uf, region_immediate, region_immediate_name}}}`; `ibge_sedes`: `{code:[lon,lat]}`
- `regic`: `{"muni":{code:{city, city_name, tier}}}`; `capes`: `{"muni":{code:{faculty, programs}}}` (counts only)
- `inep`: `{enrol_inperson, institutions}`; `cnes`: `{beds}`; `bolsa`: `{families, registered}`; `inpe_fires`: `{fires}`
- `sinesp`: `{"years", "muni":{code:{homicide, femicide, robbery_death, assault_death, attempted_homicide, attempted_femicide}},
  "unplaced", "state_year", "state":{UF:{vehicle_robbery, cargo_robbery, rape, rape_vulnerable, police_killings}}}`; municipal
  values add the years up; a state value is null when any month was left blank
- `sim`: `{"years", "muni":{code:{assault, undetermined}}, "unplaced", "total"}`; a municipality not listed had no such death
- `ideb`: `{"year", "muni":{code:{early, late, high}}, "published":{"1" or state code:{early, late, high}}}`; null = no published
  score. Includes 5101837, which is in no column
- `tse`: `{"year", "candidates":[{number, name, party}], "muni":{code:{voters, turnout, "13", "22"}}, "published":{"1" or state
  code: same}, "codes":{TSE code: IBGE code}, "governors":{UF:{name, party}}}`; `muni` includes 5101837; only `published["1"]` has
  voters abroad
- `tse_votes`: `{"year", "president":{people, muni, total}, "states":{UF:{"people":[[name, party, office, elected]],
  "muni":{code:{gov1, gov2, sen, fed, loc: {index: votes}}}, "parties":{code:{fed, loc: {party: votes}}}, "annulled":{office: votes}}},
  "mayors", "councils"}`: every vote, before the builder cuts the lists
- `_world` (made by `world`): `gridId, owner, county, water, cover, biome, pct, states, counties, pairs{cell, muni, area,
  people}` with fractional weights.

## Browser

**Modules.** `main.js` owns input, state and wiring; `world.js` prepares the world (`WATER = -1`, `FOREIGN = -2`);
`camera.js`; `render/*` draws; `ui/*` owns panels; `munis.js` and `lensEngine.js` compute; `ext/<name>/index.js` exports
`install(app)` (`cityView`, `advisors`, `layers`).

**Extension API** (`window.__app`). The list of methods and events is the header of `web/js/ext/index.js`; keep it there.
Rules beyond it:

- `app.data.<name>` is null until loaded and when missing; `app.loadData(name)` fetches once and emits `"data"`.
- Static layers are drawn into the cached map. Built-in z: water 10, land 20, grid 30, terrain glyphs 40, rivers and
  borders 50, city tiles 60, fog 70, resources 80, state names 90. Suggested: 45 improvements, 55 roads and rail, 58
  protected land, 65 sites.
- Nothing animates continuously; keep a layer under about 3 ms per cache render; `draw` may run some frames after a change,
  so draw only from state covered by `sig()`.
- A layer's `tooltip` string is HTML: escape data.
- **URL:** `#lens=&city=&state=&muni=&at=x,y,z` plus extension keys. `at` = map-km centre and log2 of the zoom relative to
  the whole-country view.
- A lens's `unit` should be a plain phrase; legends print it once under the ticks.

**Publishing.** `pipeline package` moves `js/`, `css/` and `data/` under `a/<version>/`. Keep paths relative to the module
that asks; the only rewritten ones are the two in `index.html` and `fetch(\`data/` in `js/app/data.js`
(`pipeline/package.py`).
