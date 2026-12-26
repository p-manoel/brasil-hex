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
| `outlook` | same name | when the "Brazil in 2027" panel or its Almanac page opens |
| `services` | same name | with the first place panel |
| `exports` | same name | with the first panel of a place that exported |
| `payroll`, `spending` | same names | with the first place panel, or its Almanac page |
| `audit` | same name | when its switch goes on, with the first place panel, or its Almanac page |
| `flights`, `reservoirs`, `disasters`, `works`, `prisons` | same names | when their switch goes on, or with the first place panel (`prisons`: city or municipality) |
| `state_gov` | same name | with the first state panel, or its Almanac page |
| `congress`, `bills` | power | `congress` with the first state panel, the "Brazil in 2027" panel or its Almanac page; `bills` with its Almanac page |
| `powers`, `ministries`, `acts`, `positions`, `amendments` | government | with their Almanac pages (`powers` has two) |

`check` requires world, weights, munis, cities, states, nation, lenses and sources; the others are optional (a missing
file loads as null).

## Pipeline conventions

- **Sources** (`pipeline/sources/*.py`): a `Source` subclass with `info = SourceInfo(...)` in Portuguese and `info_en`
  (`title`, `description`, `used_for`). `process()` returns a dict, optionally with `vintage` and `_files` (raw files used;
  only those are cited).
- **Builders** (`pipeline/build/*.py`): a module with `REQUIRES`, `PRODUCES` and `build()`, run in dependency order.
  Interims made by builders start with `_`. A module that does not import is skipped with a message for named builds;
  building everything refuses to start.
- Every raw file goes through `Source.download()` (or an equivalent) that records URL, SHA-256, bytes and date in
  `data/raw/<id>/manifest.json`. Under `--offline` nothing touches the network. `resume=True` continues a download that the server cuts and keeps
  the file only when it has exactly the declared size.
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
 "climate":{"temp":[], "rain":[]},   // °C (one decimal) and mm a year (to the ten), 1970–2000; null off Brazilian land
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
`attempted_killings`, `undetermined_deaths`, `transport_deaths`, `births`, `infant_deaths` (three-year sums, 2023–2025), `doctors`, `dengue_{2024,2025}`, `water_in`, `water_lost`, `water_used`, `sewage_treated` (thousand m³, 2025; null = no usable answer), `enrol_public`, `full_time_public` (2025, by school), `net_4g`, `net_5g` (residents covered, 2026), `fpm`, `fundeb` (reais, 2025), `iptu`, `iss`, `itbi`, `federal_tax` (reais collected, 2025), `icms_pc` (reais per resident of the **state**, the same on all its municipalities), `prison_crowding` (prisoners per 100 places in all prisons of the **state**, 31/12/2025, the same way), `gov_votes` (0 to 1: share of the votes of the **state's** federal deputies cast as the government asked, contested roll calls of 2023 to 2026, the same way), `approval` (0 to 1: share of the **state's** voters who approve of the federal government in a poll of December 2026, the same way), `labour_force`, `unemployed` (residents, 2022), `favela` (residents, 2022; 0 = none mapped), `public_schools`, `schools_offline` (2025; the second is part of the first), `floods` (records from 1991 to 2025; 0 = none on file), `credit_grade` (0 A+, 1 A, 2 B+, 3 B, 4 C, 5 D; null = no grade, never a bad one), `town_debt`, `town_revenue` (reais to the thousand; consolidated debt and net current revenue), `spend_share`, `cash_share` (%, null without a grade; `cash_share` can be negative), `jobs_net` (formal jobs created minus lost in 12 months, can be negative), `amendments` (reais paid to town halls in 2025; null in Brasília and Fernando de Noronha), `child_literacy`, `child_literacy_goal` (0–100; 2025 result and 2030 goal; `mean`), `cleared` (km², 2021–2025), `temp`, `warm`, `cold` (°C) and `rain` (mm a year), 1970–2000 at the seat (`mean`), `ideb_{early,late,high}` (scores 0–10, 2025; `mean`), `voters`, `turnout`, `fed_lead`, `gov_lead` (index of the leading party in the categories of the party lenses), `fed_share`, `gov_share` (its percentage of valid votes), `pres_13`, `pres_22` (2026 presidential runoff), `race_{white,black,mixed,asian,indigenous}`,
`royalties` (reais, 2025), `garimpo_ha`, `mined_ha` (hectares, 2025), `federal_town`, `inss_paid` (2024), `bolsa_paid`, `federal_money` (their sum; reais), `fiscal_return` (reais received per real of federal tax paid in the
**state**, the same on all its municipalities), `exports` (US dollars, 2025; 0 = no company there exported), `poor`, `very_poor`, `income_base` (people, 2022), `units` (military units on a partial list: 0 = none on it), `defence` (category,
`DEFENCE_CATS` in `lenses.py`: 0 none, 1 military unit, 2 border strip, 3 strip with a unit, 4 twin city), `future_{temp,warm,rain,dry,agree}` (change to 2041–2060 at the seat: °C, °C, %, %, share of the models),
`formal_total` (salaried formal jobs, 2024, by workplace), `age_15` (residents aged 15 to 19), `bolsa_people` (people in Bolsa Família families, 11/2026), `bpc` (people, 09/2026), `pdm_students` (paid for classes in 04/2026), `pdm_paid` (reais, 2025),
`mcmv` (homes contracted 2009–2026 = `mcmv_subsidised` + financed), `mcmv_pending` (subsidised, not delivered), `quilombola` (people, 2022),
`women` (2022), `women_violence` (notifications, 2025; 0 = none on file), `femicides` (2023–2025, part of `violent_deaths`), `foreigners` (foreign and naturalised, 2022), `rural_credit`, `pronaf` (reais contracted, 2025), `dropout`, `dropout_primary` (% of
pupils, 2025), `outage_hours`, `outage_times`, `outage_hours_all` (per customer, 2025; the last with storms and emergencies), `crashes`, `crash_deaths`, `crash_serious` (federal highways, 2025; 0 = none recorded),
`rel_{catholic,evangelical,spiritist,afro,other,none,total}`, `y_{food,production,gold,science,culture,faith}`.

`gap` = GDP ÷ (income_pc × population × 12), divided by the national ratio; flagged at ≥ 2.0. `gap_reason`: `farm`,
`industry`, `offices` or null.

`munis_more.json`: `j_<section>` (residents working, by CNAE section), `f_<section>` (formal jobs),
`formal_wages`, `va_{total,agro,industry,services,public}` (GDP 2021; value added may be negative), income median, military, tenure, water network, education levels, `age_0` … `age_85` (without `age_15`), graduate programmes,
undergraduate enrolment, `border`, `border_line`, `twin` (1 or 0), `crop_*` and `herd_*`. `app.loadCounties()` merges its columns into `app.munis`.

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
groups: people, prosperity, knowledge, life, health, politics, faith, land.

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

`w` is the `people` weight; `ratio`, `mean` and `density` may say `"w":"area"` (the fires and clearing lenses do, so empty land has
values). Columns a calc reads must be numbers or null. Ids: density, growth, age, race, tier, income, gdp_pc, gap,
informality, bolsa_familia, transfers, icms, own_taxes, federal_taxes, degree, literacy, ideb, child_literacy, full_time, internet, mobile_5g, sewage, sewage_treated, water_loss, commute, beds, infant_mortality, doctors,
dengue, violent_deaths, undetermined_deaths, transport_deaths, prison_crowding, president, turnout, governor, deputies, gov_votes, approval, religion, biome, temperature, rain, natural, farmland, loss,
clearing, fires, royalties, garimpo, federal_money, fiscal_return, exports, poverty, future_heat, future_rain, defence, bolsa_jobs, bpc, pe_de_meia, mcmv, quilombola, foreigners, rural_credit, dropout, crashes, women_violence, outages, unemployment, mcmv_pending, schools_offline, favela, floods. `web/js/lensEngine.js` computes them; `pipeline/build/lenses.py: hex_values` is its Python twin, and a shared test
compares the two. Domains are the 2nd–98th percentiles of hex values; `sewage_treated` can pass 1, so its domain stops at 1.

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
safety{years [2023,2025], violent_deaths, attempted_killings, undetermined_deaths, transport_deaths}` (three-year sums), `health{years [2023,2025], births, infant_deaths, doctors,
dengue{"2024","2025"}}` (`doctors` leaves unknown members out, so it can be a lower bound), `child_literacy{year 2025, value, goal_2030}` (0–100 or null; public schools for the nation and states, municipal schools for cities, null
when most residents live where there is no result),
`transfers{year 2025, fpm, fundeb, fundeb_population}` (reais received by town halls; null for a city with an unknown member; residents of the
municipalities whose Fundeb is known),
`taxes{year 2025, state{icms, ipva, itcmd}|null, municipal{iptu, iss, itbi, covers [with accounts, all], population}, federal{total, parts|null}}` (reais collected, net of
refunds and waived tax. `state`: the state government's own, null for cities. `municipal`: null amounts for a city whose main municipality has no usable accounts; `population` =
residents of those that did, to divide by. `parts{prev, ir, cofins_pis, csll, ipi, import, iof, other}`: Brazil and the states only, adding up to `total`),
`credit{year 2025, grade, debt, spend, cash, town_halls{debt, revenue, covers [with accounts, all], grades?}}` (`grade` A+ to D or null: a state's is its government's, a city's its main
municipality's, Brazil has none; the three shares are fractions, `cash` can be negative; `town_halls` adds up the municipalities, in reais; `grades` counts them from A+ to D, Brazil and states only),
`jobs_balance{months [first, last], net, by{farm, industry, construction, trade, services}, unplaced?}` (`unplaced`: Brazil only, jobs without a municipality; Brazil = states + `unplaced`; a few jobs
have no sector), `amendments{year 2025, town_halls, population, state?}` (reais; `town_halls` null where the main municipality has no town hall; `population` = residents to divide by; `state`, Brazil and
states only: paid to the state government, apart), `clearing{years [2021,2025], km2, by_year{year: km²}}`,
`climate{years [1970,2000], temp, warm, cold, rain}` (°C: yearly mean, average daily high of the hottest month, average daily low of the coldest; mm a year. A city's
are those of its main municipality's seat; a state's and Brazil's, the mean of their land hexes),
`climate_future{years [2041,2060], models, temp, warm, rain, dry, agree}` (changes from 1970–2000, placed as `climate` is; `dry`, the driest three months, is null where they have under 30 mm; `agree`: share of the models whose `rain` has the median's sign),
`fiscal{year 2025, inss_year 2024, federal_town, inss_paid, bolsa_paid, state_gov?, received, paid}` (reais. `state_gov`: paid to the state government, Brazil and the states only; `received` adds the parts present; `paid` = federal taxes. Not all federal spending),
`exports{year 2025, exports, unplaced?}` (US dollars; `unplaced`: Brazil only, without a municipality and not in `exports`),
`poverty{year 2022, poor, very_poor, income_base, gini}` (people with up to half and up to a quarter of a minimum wage each, of `income_base`; `gini` null for cities),
`social{bpc_month, pdm_month, pdm_year, mcmv_years, bolsa_familias, bolsa_people, bpc, pdm_students, pdm_paid, mcmv, mcmv_subsidised, mcmv_pending, mcmv_financed, young, households}` (people, homes and reais; `young` = residents aged 15 to 19; sums of municipalities, so without Boa
Esperança do Norte), `quilombola` (people, 2022),
`rural_credit{year 2025, total, pronaf}` (reais; sums of municipalities), `dropout{year 2025, secondary, primary}` (%; INEP's own for Brazil and the states, for a city the mean by residents aged 15 to 19),
`outages{year 2025, hours, times, hours_all}` (weighted by customers for Brazil and the states, by residents for a city), `crashes{year 2025, crashes, deaths, serious}`,
`women{year 2025, women, notified, femicides, years [2023, 2025]}`, `foreigners` (people, 2022),
`mining{year 2025, royalties, area_year 2025, garimpo_ha, mined_ha}`,
`defence{year 2024, list_year 2020, munis, border, border_line, twin, units, by_force{navy, army, air}}` (municipalities in the strip, on the line and twin cities, of `munis`; military units on a partial list),
`services{water_lost, sewage_treated, full_time, net_4g, net_5g}` (shares, 0–1; `sewage_treated` up to 1.2. Water and sewage of Brazil and the states are the ministry's own rows; null
for a city whose main municipality has no usable figure, or where most residents live in municipalities without one),
`ideb{year 2025, early, late, high}` (0–10 or null: years 1–5, years 6–9, secondary),
`election{year 2026, voters, turnout, votes{"13","22"}}` (runoff; ballot number → valid votes; Brazil includes voters abroad). Nation and states also
have `crime{year, vehicle_robbery, cargo_robbery, rape, police_killings}`, each `{n, rate}` (per 100,000 residents) or null,
`pulse{quarter "2026-03", unemployment, unemployment_before, month "2026-11", building, building_before}` (% and R$/m²; `_before` = the same period a year earlier),
and `survey{bolsa_familias, crop_<id>, crop_value, herd_<id>}`: farm totals from IBGE's own rows, and Bolsa Família with Boa
Esperança do Norte included.

`jobs` keys: `agriculture mining manufacturing electricity water construction trade transport accommodation information
finance real_estate professional admin public_admin education health arts other domestic international undefined`
(`formal_jobs` has no `undefined`).

## nation.json

`{"vintage"(_en), "year":2022, "gdp_vintage"(_en), "nation":{shape}, "candidates":[{number, name, party, color}], "congress":{year, first_round[[number, name, party, votes]], fed[[party, seats, votes]], sen[[party, seats]]} or null, "yields":[{key, icon "y-<key>", emoji, color, format,
unit(_en), label(_en), year, basis, source, industries, column, description(_en), note(_en)}], "industries"(_en),
"sectors"(_en), "gap":{national_ratio, flag, text(_en), reasons(_en)}, "notes":{median_age(_en), ideb(_en), formal_lower(_en), area_km2(_en), credit(_en), jobs_balance(_en), amendments(_en)}}`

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
"roads":[[a,b,class,route]], "state_road_classes":[{id paved|unpaved, name(_en)}], "state_roads":[[a,b,class]] (never a link that `roads` has; paved if any stretch is), "rail":[[a,b,tier]], "waterways":[[a,b]], "power_lines":[[a,b,kV]], "ports":[...], "airports":[...]}`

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

## flights.json, reservoirs.json, disasters.json, works.json, prisons.json

The event layers (`web/js/ext/events/`) and the section that starts with "Desastres" in the panels (`web/js/ui/records.js`). All have
`version`, `sources`, `note(_en)` (the limits, shown in the legend). Columns under `munis` follow the order of `world.counties`.

- `flights`: `{"year", "total", "left_out":{same_city, unplaced, small}, "nodes":[{id, name, state, x, y, cell, cbsa|null, county}],
  "airports":{ICAO: name}, "routes":[[node, node, passengers, flights, [[ICAO, ICAO, passengers], …]], …]}`, busiest first, both directions added.
  A node is a city, or a municipality outside them (`id` = its code). Routes plus `left_out` = `total`. `flights` 0 = only flights with a stop.
- `reservoirs`: `{"date", "date_before", "stored_energy":{subsystem or "SIN": %}, "unplaced": count, "reservoirs":[{id, name, river, storage,
  pct|null, pct_before|null, level_m|null, useful_hm3|null, x, y, cell, county, state, cbsa}]}`. `storage` false = run-of-river: `pct` is always null.
  `pct` is as published: it can pass 100 or be negative.
- `disasters`: `{"years":[first, last], "min_deaths", "min_displaced", "drought_note(_en)", "groups":[{id, name(_en), color, records, deaths, displaced}],
  "types":[{name(_en), group}], "by_year":[[year, records, deaths, displaced]], "without_record", "events":[[municipality index, cell, date, type,
  deaths, displaced]], "munis":{records, deaths, displaced, floods, drought_years}}`. `events` holds only records at or above either minimum, most deaths
  first. `records` 0 = nothing in the Atlas, which is not "no disaster".
- `works`: `{"date", "situations":[{id, name(_en), color, total}], "kinds":[{id, name(_en)}], "agencies":[name], "states":{UF:{stalled, unfinished,
  running, overdue, unplaced_stalled, unplaced_unfinished, unplaced_running}}, "munis":{stalled, unfinished, running, overdue}, "fields", "items":[[…]]}`,
  one item per stalled or unfinished work with a place, in the order of `fields`. `exact` 0 = placed at the town its name cites; `since` = when the system
  recorded the stop; `value` null = missing or a token amount. A state = its municipalities + `unplaced_*`.
- `prisons`: `{"date", "total":{units, held, places}, "unplaced":{units, held, places, states}, "unit_fields", "munis":[{muni, held, places, x, y, cell,
  units:[[name, held, places, sex, federal]]}]}`, one item per municipality with a prison, most prisoners first. `muni` = index in `world.counties`; `sex` `m`, `f`
  or `mf`; `federal` 0 or 1. `total` = `munis` + `unplaced`. The position is the municipality's seat, not the prison's.

## outlook.json

`{"version", "sources", "note"(_en), "years":[2027 … 2030], "forecast_date", "indicators":[…], "budget"}`: national figures only.

- An indicator: `{key, name(_en), format, higher_is_good (true, false or null), description(_en), source, when(_en), value, points:[["2026-10", x]], forecast:[4 values]|null, ahead(_en)}`.
  `value` is the last point, `when` its period in words, `ahead` what the forecast measures. Formats of its own: `pct2`, `balance` (% of GDP, negative = deficit), `gdp`, `brl0`, `usd`.
- `budget`: `{year, note(_en), years:[2016 …], parts:[keys], millions:{key:[one per year]}}`, millions of reais at each year's prices. `parts` add up to `spending`; `bpc` is inside `other_mandatory`.

## services.json

`{"version", "sources", "years":{water, schools, census, rules, mobile}, "sold_limit": 20, "rules":[{key, label(_en)} × 12], "munis":{column:[5570 values]}, "extra":{code:{same keys}}, "places":{"1"|UF|city id:{same keys}}}`

- Shares (0–1 or null): `water`, `sewer` (residents served by the network, SINISA), `dumped` (rubbish sent to open dumps or controlled landfills), `nursery_home` (children aged 0 to 3 in nursery, 2022 census, by home).
- `network`: 1 or 0, the city hall's answer on a public sewer network; null = no answer. `sold`: % of the water sold to other municipalities. Neither exists for Brazil and the states.
- Counts, where the school is: `schools`, `public_schools`, `no_water`, `no_power`, `no_sewage`, `no_internet` (public schools only), `enrol`, `nursery`, `nursery_full_time`. `favela`: residents, 2022.
- `rules`: a string with one character for each of `rules`: `1` yes, `0` no, `?` not answered. Brazil and the states: `[[yes, answered], …]`. A city has its main municipality's `rules`, `network` and `sold`.
- `covers{water_lost:[known, all], sewage_treated:[known, all]}`: only cities of several municipalities.
- Counts of Brazil = the states = the municipalities plus `extra`. `water`, `sewer` and `nursery_home` of Brazil and the states are the publishers' own.

## exports.json

What each place sells abroad, loaded when a panel with exports opens. Optional. US dollars, at the address of the exporting company.
`{version, sources, year, unplaced, "products":{sh4:{name, name_en}}, "countries":{code:{name, name_en}}, "places":{key:{row}}, "munis":{geoid:{row}}}`.
`places`: `"1"` (Brazil), the states by abbreviation and the cities by id; `munis`: only those that exported, so an absent one exported nothing.
A row is `{total, goods, buyers, products [[sh4, dollars]], countries [[code, dollars]]}`: how many products and destinations, and the 5 largest of each.

## spending.json

`{"version", "sources", "year", "areas":["01"…"28"], "audit_court":{code: reais}, "munis":{"all", "01"…"28": [5570 values]}, "extra":{code: row}, "places":{"1"|UF|city id: row | null}, "states":{UF: row}, "union": row}`

What town halls, state governments and the Union spent by area in the year (Siconfi annex I-E, "Despesas Liquidadas"), whole reais. A row = `{all, "01"…"28"}`; `all` = the sum of the areas, without money moved inside the same
government. The ids are the official function numbers; `web/js/ui/spending.js` has their names (10 health, 12 education, 01 council or legislature with audit courts).

- null = unknown. In delivered accounts an area that is missing is 0, except a town's `01`: every municipality has a council, so it is null. A negative area is null.
- `places` add up the municipalities and leave unknown areas out. Each also has `covers:[municipalities known, all]`, `population` of the known, `new` = the row of the municipality without census population (take it out before
  dividing by `population`) or null, and `council:{covers, all, population}` of the municipalities whose council is known: divide `01` by these. null = the city's main municipality is unknown. `places.DF` is null; the Federal District is in `states`.
- `audit_court`: the part of `01` that is the municipality's own audit court. Only São Paulo and Rio de Janeiro have one.

## payroll.json

`{"version", "sources", "years":{accounts, staff, courts:[2025, 2026], federal:"2026-10", cabinet:"2026-11"}, "monthly", "types", "munis", "extra":{code:{…}}, "places":{"1"|UF|city id:{…}}, "states":{UF:{…}}, "nation"}`

What governments spend on their own people. Whole reais of the year unless said otherwise. No names. null = unknown; in delivered accounts a line that is missing is 0.

- `munis` = `{accounts, staff, pay, council}`, each `{column:[5570 values]}`; `extra` has the same shape with single values.
  - `accounts` (Siconfi annex I-D, "Despesas Liquidadas"): `spending` (all, without money moved inside the same government), `payroll` (3.1.90, paid directly), of which `retired`, `survivors`, `temporary`,
    `fixed` (salary **and** fixed supplements, 13th salary and holidays), `variable` (overtime and the like), `employer` (INSS and FGTS); outside the payroll `daily`, `travel`, `consulting`, `outsourced`, `food`, `transport`, `indemnity`
    (also refunds to people who are not staff). People at work = `payroll - retired - survivors`. A single line is null when only the total is known (`corrections_br.json`).
  - `staff` (Munic): `statutory`, `clt`, `appointed`, `interns`, `temporary`, `total` = their sum; `direct` + `indirect` = `total`. `total` is null when one part was not answered.
  - `pay`: `mayor`, `deputy`, `councillor`: `[reais a month, month of 2026, 1 = the amount repeats | 0 = the median of months that vary]` or null.
  - `council` (RGF, annex 1, the report the council sends itself, 12 months to December): `active` (councillors, aides and staff at work, employer's contributions included), `retired` (pensions the council pays itself);
    null = no usable report; `retired` alone can be null too. The municipal audit courts of São Paulo and Rio de Janeiro are left out. `filed`: 1 = the Treasury has a report, 0 = it has none. It is also inside `accounts.payroll`: do not add the two.
- `places`: `council{active, retired, covers:[councils known, all], filed, population, new}`, null when a city's main municipality is unknown. `accounts` and `staff` as above plus `covers:[municipalities known, all]`, `population` of the known, and `new`, the part of the municipality that has no census population (take it out before dividing by `population`).
  null = the city's main municipality is unknown. `pay`: a city has its main municipality's; Brazil and the states `[median, municipalities with a value]`.
- `states`: `accounts` as above for the state government plus `branches{executive, legislature, courts, prosecutors}` = `{gross, active, retired}` (fiscal report, 12 months; another definition: they do not add up to `payroll`; null = paid by the Union);
  `court` and `prosecutors` = `{name, years:{"2025"|"2026": {months, dropped, members, member_months, base, extras, types, comparable} | null}, same}`. Averages are `base / member_months` and `extras / member_months`. `types` adds up to `extras`.
  `dropped` = months with an error in the source: impossible amounts, or a copy of the month before. `comparable` = December and at least 10 months. `same` = the months both years have: `{months, "2025":{member_months, base, extras}, "2026":{…}}`;
  `congress{deputies{year:{seats, salary, allowance, cabinet, housing, aided, flats}}, senators{year:{seats, salary, allowance, outside, no_page}, cabinet{pay, staff} (one month), homes{flats, aided}}}`;
  `federal{people, base, indemnities, occasional, thirteenth, holidays}` (one month).
- `nation`: `accounts` of the Union, `states` (the 27 state governments added up), `groups{state_courts, state_prosecutors, federal_courts, labour_courts, higher_courts, military_courts, union_prosecutors}`, `congress`, `federal`, `federal_unplaced` (people without a single state).

`munis.json` has three columns: `town_payroll` (people at work, to the thousand), `town_staff`, and `judge_pay` (base plus extras a month in 2025, the state's value repeated; null when not `comparable`).

## audit.json

`{"version", "sources", "date", "note", "note_en", "statuses", "rules", "cases", "unsettled":{"munis"}}`

Public-money figures that looked odd, with what the review found (`docs/DECISIONS.md`, "Points of attention"). Built from `pipeline/data/audit_br.json`, same shape without `cell` and `corrected`. Every text has its `_en`. No names.

- `statuses`: `{id, name, color, description}`; 1 explained, 2 filing error, 3 over a legal limit, 4 unexplained, 5 official finding, 6 suspicious. The order on screen is 5, 6, 3, 4, 2, 1.
- `rules`: how figures were picked: `{id, name, found, investigated?, not_investigated}`.
- `cases`: `{id, geoid | null, uf | null, cell | null, slot, place, subject, period, published, expected | null, rule, status, refused, why, checked, links:[{title, url}], official, money | null, date, second_reading}`.
  - `published` and `expected` are text, never a number to add up. `money` = whole reais involved, or null.
  - `slot` = the figure it sits beside in a panel: `areas`, `taxes`, `cash`, `town`, `council`, `transfers`, `works`, `courts`, `government`, or null (state's list and Almanac only).
  - `refused` = figures an import left out because of it: `mayor`, `deputy`, `councillor`, `payroll`, `staff`, `taxes`, `areas` (spending by area), `area` (one area of it), `council_payroll`, `council_retired` (its pensions alone), `grade` (credit grade), `revenue` (net current revenue, and debt with it), `line` (one line of the accounts), `months` (months of a court). The map must have null there.
  - `corrected` (optional) = figures the map shows from another official source (`pipeline/data/corrections_br.json`): same words, with `consulting` and `daily` for single lines of the accounts and `council` for the council's area.
  - `geoids` (optional) = one case for several town halls with the same problem: `geoid`, `uf` and `cell` are null, the map has no mark, and each town's panel shows it with its own `each:{code:{place, published}}`.
  - `misread` (optional) = true when the source has two amounts for one office and the map's reading may have picked the wrong one: the panel gives both even though the case is explained. The text calls one right only with a second official source.
  - `official` (status 5 only) = `{body, date, stage, url}`, on the body's own site.
  - Status 6 also has `evidence:[{text, title, url}]` (two or more different links), `tested:[{text}]` and `unknown`.
  - `cell` = the seat, or the state capital when only `uf` is given; null for national cases.
- `unsettled.munis`: `{code:{mayor | deputy | councillor:[lowest, highest, months, why?]}}`: amounts of 2026 that vary too much, or are too few, to give a normal month. `why`: `two` = different amounts in the same month; `page` = the website's column is not the pay. The pay is null in `payroll.json`.

## state_gov.json

`{"version", "sources", "years":{staff, police, prisons, court}, "tools":[{key, year, label(_en)} × 13], "places":{"1"|UF:{…}}}`: figures of the state, which no municipality has.

- `staff`: `direct` (executive branch), of which `statutory`, `clt`, `appointed`, `interns`, `temporary`; `indirect` (agencies, foundations, companies). null = not answered. Brazil: `[sum, states counted]`.
- `tools`: a string with one character for each of `tools`: `1` yes, `0` no, `p` being written, `?` not answered. Brazil: `[[yes, answered], …]`.
- `police{military, civil, fire, cameras}`: people on active duty and body cameras. `cameras` 0 = the state reported zero.
- `prisons{units, held, places, pretrial:[people, prisoners in the prisons that answered], working:[same], federal, unplaced}`; `federal` and `unplaced` count prisons.
- `court{pending, new, closed, cost (reais), judges, staff, ruling_months}`. Brazil's `ruling_months` is the publisher's; every other figure of Brazil is the sum of the 27.

## congress.json and bills.json

`congress.json`: `{"version", "sources", "years", "checked", "listed", "majorities", "seats", "states", "votes", "assemblies", "councils"}`. Counts of votes are `[as the government asked, votes counted]`. A null party = no party.

- `majorities{absolute, three_fifths, two_thirds}`: `[Chamber, Senate]`. `seats{camara, senado}`: `[[party, seats]]` from 1 February 2027, most seats first.
- `states{UF:{camara:[[party, seats]], senado:[[name, party, last year of the term, 1 if the seat is under dispute on `checked`]] × 3}}`.
- `votes{camara, senado}`: `{years:{year:{roll_calls, guided, all, contested}}, nation:{all, contested}, uf:{UF:{all, contested}}}`; in `years` and `nation`, `all` and `contested` are `{votes: roll calls, count}`.
  The Chamber also has `party{party:{all, contested}}`, for parties with at least `listed` counted votes.
- `assemblies{UF:[seats of the governor's party, seats]}`; `councils{councils, councillors, both, median, majority, none}`: the share of the mayor's party in the `both` places with a mayor and a council.
  The seats of each assembly and council are in `votes-<uf>.json`.

`approval` in `congress.json` is the poll behind the column of the same name: `{poll, start, end, interviews, margin:[low, high], url, nation:[approve, disapprove], states:{uf: approve}}`, in whole percent. It is private, not official.

`bills.json`: `{"version", "sources", "day", "majorities", "groups":[{id, name(_en)}], "bills":[{house, kind, number, year, last, group, passed, majority, name(_en), url|null}]}`. `kind` is PEC, PLP, PL or PDL; `passed` is the
house that already approved it, `both` when it came back with changes, or null; `majority` is `simple` or a key of `majorities`. The texts are written by hand in `pipeline/data/bills_br.json`; the build stops when a selected bill has none.

## powers.json, ministries.json, acts.json, positions.json and amendments.json

What a president governs with, from `pipeline/build/government.py`. Each loads when its Almanac page opens (`web/js/ui/government.js`). All have `version` and `sources`. Money is in whole reais.

- `powers.json` (hand-written, `pipeline/data/powers_br.json`): `groups:[{id, name(_en)}]`, `powers:[{id, group, art, needs, name(_en), how(_en), limit(_en)}]`, `laws:[{id, kind, number, year, url, ministries:[id], name(_en), says(_en), change(_en)}]`.
  `art` is the article of the Constitution, or a law when it starts with LC. `needs` is `alone`, `senate`, `congress` or `never`; `kind` is `LC` (complementary law) or `Lei`.
- `ministries.json`: `year`, `day`, `nation:{total, debt}`, `budgets:{code:{total, groups:{staff|debt|running|investment|lending|reserve: money}, of:[ministry id]}}`, `ministries:[{id, short, name(_en), does(_en), duties:[{name(_en)}], art, budget, bodies:[[short, name, kind]], actions:[{name(_en), fixed, money}]}]`.
  `money` and `total` are `[approved, in force, committed, paid]`. A budget with more than one id in `of` is shared and must not be counted once per ministry. `art` is the article of Law 14.600 (null: the text is outside it); `kind` is `company`, `foundation` or `agency`.
- `acts.json`: `day`, `measures:{rules, credits, open}`, `vetoes:{years, open}`, `authors:{years, bills:{PL|PLP|PEC:{deputies|senate|president|courts|others:[presented, already law]}}}`. `rules`, `credits` and `years` are `{year:{result: n}}`; a result that did not happen is absent.
  Measures end as `law`, `lapsed`, `rejected`, `revoked` or `open`; vetoes as `kept`, `partly`, `overturned`, `moot` or `open`. `measures.open:[{number, year, date, until, credit, money|null, name(_en)}]`, `vetoes.open:[{number, year, date, total, name(_en)}]` (`total`: the whole bill was vetoed).
- `positions.json`: `years`, `listed`, `subjects:[{id, name(_en), votes, nation:[with the government, counted], party:{name:[with, counted]}}]`. A party with fewer than `listed` votes in a subject is absent from it. A roll call can be in several subjects: never add them up.
- `amendments.json`: `years`, `kinds:{year:{direct|individual|state|committee:[committed, paid]}}`, `subject_year`, `subjects:[{name(_en), money:[committed, paid], kinds:{kind: committed}}]`, `party_years:[first, last]`, `parties:[[name|null, committed, paid]]` (individual ones only).

## sources.json

`[{id, title(_en), publisher, homepage, license, description(_en), used_for(_en), vintage, files:[{file, url, retrieved,
sha256, bytes}]}]`

## Interims of the municipal sources

`data/interim/<source>.json`, never published.

- `sidra`: `{"tables":{NAME:{"period", "muni":{code:{"<variable>|<category>": number|null}}, "x":{code:[suppressed keys]}}}}`
- `ibge_localidades`: `{"muni":{code:{name, uf, region_immediate, region_immediate_name}}}`; `ibge_sedes`: `{code:[lon,lat]}`
- `regic`: `{"muni":{code:{city, city_name, tier}}}`; `capes`: `{"muni":{code:{faculty, programs}}}` (counts only)
- `inep`: `{enrol_inperson, institutions}`; `cnes`: `{beds}`; `bolsa`: `{families, people, registered}`; `bpc`: `{people, elderly, disabled}`; `pe_de_meia`: `{students, paid}`; `mcmv`: `{subsidised, pending, financed}`; `quilombola`: people; `inpe_fires`: `{fires}`
- `sicor`: `{total, pronaf, contracts}`; `prf`: `{crashes, deaths, serious}`; `women_violence`: `{women, notified}`, with `unplaced` and `new`; `inep_flow`: `{primary, secondary}`, `foreigners`: `{naturalised, foreign}` and `aneel_outages`: `{hours, times, hours_all}`,
  these three with `published` ("1" = Brazil, and the state codes)
- `sinesp`: `{"years", "muni":{code:{homicide, femicide, robbery_death, assault_death, attempted_homicide, attempted_femicide}},
  "unplaced", "state_year", "state":{UF:{vehicle_robbery, cargo_robbery, rape, rape_vulnerable, police_killings}}}`; municipal
  values add the years up; a state value is null when any month was left blank
- `infant`: `{"years", "muni":{code:{births, deaths}}, "unplaced", "total"}`; `doctors`: `{"month", "muni":{code:{doctors}}, "total"}`, a municipality not
  listed is unknown; `dengue`: `{"years", "muni":{code:{"2024", "2025"}}, "unplaced", "total"}`, not listed = no case
- `siconfi`: `{"year", "state":{UF:{icms, ipva, itcmd, gross{…}}}, "muni":{code:{iptu, iss, itbi, gross{…}}|null}}` (reais; null = no usable accounts)
- `receita`: `{"year", "state":{UF:{ir, cofins_pis, csll, ipi, import, iof}}, "muni":{code:{total, prev}}, "abroad":{total, prev}}` (reais)
- `capag`: `{"year", "position", "grades", "muni":{code:{grade, why, debt, spend, cash, debt_brl, revenue_brl}}, "state":{UF:{grade, debt, spend, cash}}}` (fractions; Brasília only as a state)
- `caged`: `{"months", "muni":{code:{net, farm, industry, construction, trade, services}}, "unplaced":{same}, "by_month"}`; every municipality is listed, zero is a measurement
- `amendments`: `{"year", "muni":{code: reais}, "state":{UF: reais}}` (sums only: the download names beneficiaries)
- `bcb`: `{"asof", "series":{key:{last, points}}}`; `focus`: `{"date", "years", "median", "asked"}`; `rtn`: `{"year", "millions"}`; `ibge_econ`: `{"gdp", "unemployment", "building"}`
- `sinisa`: `{"year", "muni":{code:{residents, water_served, water_in, water_lost, water_used, water_sold, sewer_network, sewer_served, sewage_treated, waste, waste_bad, waste_served}},
  "published":{"1" or state code}}` (thousand m³, tonnes, %); `school_census`: `{"year", "muni":{code: counts}}`; `census_city`: `{"year", "muni":{code:{favela, children_0_3,
  nursery_attend}}, "published":{…:{nursery_rate}}}`; `anatel`: `{"period", …}`, residents covered; `city_rules`: `{"year", "muni":{code:{12 rules: 1, 0 or null}}}`
- `transfers`: `{"year", "muni":{code:{fpm, fundeb}}, "total"}`; `child_literacy`: `{"year", "muni":{code:{"2023", "2024", "2025", "goals":{"2026" … "2030"}}},
  "published":{"1" or state code: same}}`; `prodes`: `{"years", "muni":{code:{"2021" … "2025"}}, "biomes", "total"}`, km²
- `anac_airports`: also `routes:[{a, b, passengers, paid, flights}]`, domestic, `a` <= `b`; `ons_reservoirs`: `{date, date_before, reservoirs, unplaced:[name],
  stored_energy}`; `disasters`: `{years, group_of, fields, records:[[code, date, type, deaths, displaced]]}`; `works`: `{date, works:[{id, situation, name, uf,
  system, agency, type, due, stalled_on, done, value, points}]}`
- `sisdepen`: `{"year", "half", "date", "prisons":[{name, uf, code|null, federal, sex, places, held, pretrial, working|null}]}`; `estadic`: `{"year", "states":{UF:{direct, indirect:{staff, statutory,
  clt, appointed, interns, temporary}, tools:{key: "yes", "no", "preparing" or null}}}}`; `cnj`: `{"year", "nation", "states":{UF:{pending, new, closed, cost, judges, staff, ruling_months}}}`;
  `mjsp_perfil`: `{"year", "nation", "states":{UF:{military, civil, fire, cameras}}}`
- `sim`: `{"years", "muni":{code:{assault, undetermined, transport}}, "unplaced", "total"}`; a municipality not listed had no such death
- `ideb`: `{"year", "muni":{code:{early, late, high}}, "published":{"1" or state code:{early, late, high}}}`; null = no published
  score. Includes 5101837, which is in no column
- `tse`: `{"year", "candidates":[{number, name, party}], "muni":{code:{voters, turnout, "13", "22"}}, "published":{"1" or state
  code: same}, "codes":{TSE code: IBGE code}, "governors":{UF:{name, party}}}`; `muni` includes 5101837; only `published["1"]` has
  voters abroad
- `tse_votes`: `{"year", "president":{people, muni, total}, "states":{UF:{"people":[[name, party, office, elected]],
  "muni":{code:{gov1, gov2, sen, fed, loc: {index: votes}}}, "parties":{code:{fed, loc: {party: votes}}}, "annulled":{office: votes}}},
  "mayors", "councils"}`: every vote, before the builder cuts the lists
- `camara_votes`, `senado_votes`: `{"years":{year:{roll_calls, guided, all, contested}}}`, where `all` and `contested` are `{votes, nation, party, uf}` with `[as asked, counted]` pairs (`pipeline/sources/_votes.py`); the Chamber adds
  `left_out:[roll call]`, the Senate `secret`, `senators:[{uf, name, party}]` (term to 2031) and `bills`. `camara_bills`: `{"day", "bills":[{house, id, kind, number, year, last, official}]}`
- `camara_themes`: `{"subjects":{id:{votes, nation, party}}}`; `camara_authors`: `{"day", "years", "bills":{kind:{author:[presented, law]}}}`; `congress_acts`: `{"day", "measures":[{number, year, date, decided, result, changed, credit, money, official}], "vetoes":[{number, year, date, result, total, subject}]}`
- `federal_budget`: `{"year", "day", "bodies":{code:{name, total, groups, bodies, actions, titles}}}`; `siorg`: `{"day", "bodies":{code:{name, short, bodies:[[short, name, kind]]}}}`; `amendment_kinds`: `{"years", "subject_year", "kinds", "subjects", "parties"}`, rows ending in committed and paid; `approval_poll`: the poll, with `states`
- `_world` (made by `world`): `gridId, owner, county, water, cover, biome, pct, states, counties, pairs{cell, muni, area,
  people}` with fractional weights.

## Browser

**Modules.** `main.js` owns input, state and wiring; `world.js` prepares the world (`WATER = -1`, `FOREIGN = -2`);
`camera.js`; `render/*` draws; `ui/*` owns panels; `munis.js` and `lensEngine.js` compute; `ext/<name>/index.js` exports
`install(app)` (`cityView`, `advisors`, `events`, `layers`, `outlook`).

**Extension API** (`window.__app`). The list of methods and events is the header of `web/js/ext/index.js`; keep it there.
Rules beyond it:

- `app.data.<name>` is null until loaded and when missing; `app.loadData(name)` fetches once and emits `"data"`.
- Static layers are drawn into the cached map. Built-in z: water 10, land 20, grid 30, terrain glyphs 40, rivers and
  borders 50, city tiles 60, fog 70, resources 80, state names 90. Suggested: 45 improvements, 55 roads and rail, 58
  protected land and air routes, 65 sites, 82 to 84 event marks (above the resource medallions, which stand on the same spots).
- Nothing animates continuously; keep a layer under about 3 ms per cache render; `draw` may run some frames after a change,
  so draw only from state covered by `sig()`.
- A layer's `tooltip` string is HTML: escape data.
- **URL:** `#lens=&city=&state=&muni=&at=x,y,z` plus extension keys (`brasil=2027` opens the national panel). `at` = map-km centre and log2 of the zoom relative to
  the whole-country view.
- A lens's `unit` should be a plain phrase; legends print it once under the ticks.

**Publishing.** `pipeline package` moves `js/`, `css/` and `data/` under `a/<version>/`. Keep paths relative to the module
that asks; the only rewritten ones are the two in `index.html` and `fetch(\`data/` in `js/app/data.js`
(`pipeline/package.py`).
