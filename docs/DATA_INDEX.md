# Data index

Every subject the app has data on: where the numbers are, where a person sees them, and whether a president could change them.
Start here to find a dataset, then read its exact shape in `DATA_CONTRACTS.md` and its limits in `DECISIONS.md`.
`tests/test_data_index.py` fails when a file, colour map or municipal column is missing from this page.

Checked against `web/data` on 25/12/2026.

## How to read the tables

- **Columns** are arrays of 5,570 municipalities in `munis.json`, or in `munis_more.json` where marked †. `x_*` means every column with that prefix.
- **State** after a column: one state figure repeated on all its municipalities. Never add these up, and change them for the whole state at once.
- **Colour maps** are ids in `lenses.json`. Cities, states and Brazil have the same subject as a block in `cities.json`, `states.json` and `nation.json`.
- **Panel** is the module in `web/js/ui/` that draws the section in the municipality, city or state panel. **Almanac** is the page id in `pedia.js`.
- **Lever** is how far a federal decision could move the number within one term. It is a design judgement for the game, not a published fact:
  - **direct**: the federal government sets the amount, the reach or the rule, usually with money Congress approved;
  - **shared**: federal money or rules matter, but states, towns or companies deliver;
  - **indirect**: it follows from the economy or from other results, so the game should compute it, not let the player set it;
  - **none**: fixed, too slow for four years, or decided by somebody else.

Nearly every numeric column is also in the Explorer (Advisors, `web/js/ext/advisors/core/metrics.js`), so "Explorer only" below means there
is no colour map and no panel for it.

## Files

| Subject | File in `web/data` |
|---|---|
| Map cells, terrain, land cover, rivers, state borders | `world.json` |
| How each cell splits among municipalities | `weights.json` |
| Municipal columns | `munis.json`, `munis_more.json` |
| Totals and rates of places | `cities.json` (467), `states.json` (27), `nation.json` |
| Colour map definitions (73) | `lenses.json` |
| Economy now and forecast to 2030, federal budget 2016–2025 | `outlook.json` |
| Congress of 2027, past votes with the government | `congress.json` |
| 52 bills ready for the floor | `bills.json` |
| Votes of 2024 and 2026, by state file | `votes-<uf>.json` |
| Spending by area: towns, states, Union | `spending.json` |
| Payroll, elected pay, judges, federal staff | `payroll.json` |
| State governments: staff, police, courts, policies | `state_gov.json` |
| Water, schools, favelas, town rules | `services.json` |
| Exports by product and country | `exports.json` |
| Federal works stalled, unfinished, under way | `works.json` |
| Disasters 1991–2025 and drought years | `disasters.json` |
| Reservoirs, prisons, air routes | `reservoirs.json`, `prisons.json`, `flights.json` |
| Roads, rail, waterways, power lines, ports, airports | `infrastructure.json` |
| Indigenous Lands and federal conservation units | `protected.json` |
| Crops, minerals, oil, gas and power plants (843 sites, 36 types) | `resources.json` |
| Natural and built landmarks | `wonders.json` |
| Who lives in a city, and what its districts do | `citizens.json`, `districts.json` |
| Odd public-money values and what was found | `audit.json` |
| Origin, licence and date of each source (95) | `sources.json` |

## National government

This is what the president handles most directly, and most of it has no municipal column.

| Subject | Data | Colour maps | Where shown | Lever |
|---|---|---|---|---|
| Inflation, growth, unemployment, interest rate, dollar, debt, balances, formal jobs, minimum wage, reserves | `outlook.json` `indicators`; 8 of the 11 have market forecasts for 2027–2030 | none | "Brazil in 2027" panel (`web/js/ext/outlook/`); Almanac `outlook` | indirect; the minimum wage is direct |
| Federal budget: pensions, staff, other mandatory, controlled, discretionary | `outlook.json` `budget`, 2016–2025 | none | same panel | direct for the discretionary part, 8.6% of 2025 spending |
| Federal spending by area | `spending.json` `union`, 28 areas, 2025; area 28 is mostly debt | none | Almanac `spending` | direct, with Congress |
| Seats by party, majorities, votes with the government | `congress.json`; column `gov_votes` (**state**) | `gov_votes` | `power.js`; Almanac `congress` | none: it limits the player. Votes of 2023–2026 do not predict 2027 |
| Bills | `bills.json` | none | Almanac `bills` | direct at the end: sign or veto. Amendments to the Constitution are never signed or vetoed |
| Budget amendments | `amendments` | `amendments` | `cash.js`; Almanac `cash` | shared |
| Federal staff by state | `payroll.json` `states.<UF>.federal` | none | `payroll.js`; Almanac `payroll` | direct |
| Federal works | `works.json` | none; layer `works` | `records.js`; Almanac `events` | direct |

## People and elections

| Subject | Columns | Colour maps | Panel / Almanac | Lever |
|---|---|---|---|---|
| Population, growth, age | `population`, `pop2010`, `area_km2`, `median_age`, `age_15`, `age_*` †, `women` | `density`, `growth`, `age` | `infoPanel.js`; five-year age bands are Explorer only | none |
| Race and Quilombola population | `race_*`, `quilombola` | `race`, `quilombola` | none | none |
| Religion | `rel_*` | `religion` | City View (`citizens.json`) | none |
| Immigrants | `foreigners` | `foreigners` | `everyday.js` | shared |
| Urban network | `tier` | `tier` | city panel | none |
| Presidential runoff, turnout | `pres_13`, `pres_22`, `voters`, `turnout` | `president`, `turnout` | `election.js`; Almanac `elections` | none: starting support |
| Deputies and governors | `fed_lead`, `fed_share`, `gov_lead`, `gov_share` | `deputies`, `governor` | `election.js`, `power.js` | none |

Codes, not measures: `cell`, `state`, `cbsa` (city id), `region`.

## Income, work and social programmes

| Subject | Columns | Colour maps | Panel / Almanac | Lever |
|---|---|---|---|---|
| Bolsa Família | `bolsa_familias`, `bolsa_people`, `bolsa_paid`, `households` | `bolsa_familia`, `bolsa_jobs` | `social.js`; Almanac `social` | direct |
| BPC | `bpc` | `bpc` | `social.js` | direct, but the right to it is in the Constitution |
| Pé-de-Meia | `pdm_students`, `pdm_paid` | `pe_de_meia` | `social.js` | direct |
| Minha Casa, Minha Vida | `mcmv`, `mcmv_subsidised`, `mcmv_pending` | `mcmv` | `social.js`; homes still to be delivered have no colour map | direct |
| Poverty | `poor`, `very_poor`, `income_base` | `poverty` | `fiscal.js`; Almanac `poverty` | indirect |
| Income | `income_pc`, `income_mass`, `income_median` † | `income` | `infoPanel.js`; the median is Explorer only | indirect |
| GDP | `gdp`, `gdp_pc`, `gap`, `gap_reason`, `va_*` † | `gdp_pc`, `gap` | `infoPanel.js` | indirect |
| Formal jobs | `formal_total`, `jobs_net`, `f_*` †, `formal_wages` † | `jobs_balance` | `cash.js`; Almanac `cash`; wages are Explorer only | indirect |
| Work of residents | `workers`, `uninsured_workers`, `j_*` †, `labour_force` †, `unemployed` †, `military` † | `informality` | `infoPanel.js`; municipal unemployment is from 2022 and has no colour map | indirect |
| Rural credit | `rural_credit`, `pronaf` | `rural_credit` | `everyday.js` | direct |
| Farming | `y_food`, `crop_*` †, `herd_*` † | `farmland` | farming advisor, `resources.json` marks; crop value is Explorer only | indirect |
| Exports | `exports` | `exports` | `exports.js`; Almanac `exports` | indirect |
| Yields of the top bar | `y_production`, `y_gold`, `y_science`, `y_culture`, `y_faith` | none | `yieldReport.js`; Almanac `yields` | indirect |

## Taxes and public money

| Subject | Columns | Colour maps | Panel / Almanac | Lever |
|---|---|---|---|---|
| Federal money received | `federal_money` = `federal_town` + `inss_paid` + `bolsa_paid` | `federal_money` | `fiscal.js`; Almanac `fiscal` | direct in part; leaves out federal payroll, purchases and works |
| Return on federal tax | `fiscal_return` (**state**) | `fiscal_return` | `fiscal.js` | indirect |
| Federal taxes paid | `federal_tax` | `federal_taxes` | `taxes.js`; Almanac `taxes` | shared: most changes need Congress |
| Transfers to towns | `fpm`, `fundeb` | `transfers` | `infoPanel.js`; Almanac `transfers` | none: set by law |
| State and town taxes | `icms_pc` (**state**), `iptu`, `iss`, `itbi` | `icms`, `own_taxes` | `taxes.js` | none |
| Town finances | `credit_grade`, `town_debt`, `town_revenue`, `spend_share`, `cash_share` | `credit` | `cash.js` | shared: the grade opens federal guarantees |
| Town payroll and staff | `town_payroll`, `town_staff` | `town_payroll`, `town_staff` | `payroll.js` | none |
| Judges' pay | `judge_pay` (**state**) | `judge_pay` | `payroll.js` | none |

## Education, health and safety

| Subject | Columns | Colour maps | Panel / Almanac | Lever |
|---|---|---|---|---|
| Dropout | `dropout`, `dropout_primary` | `dropout` | `everyday.js`; Almanac `everyday` | shared |
| School scores and literacy at 7 | `ideb_early`, `ideb_late`, `ideb_high`, `child_literacy`, `child_literacy_goal` | `ideb`, `child_literacy` | `schools.js`; Almanac `schools` | shared, slow |
| Full-time school | `enrol_public`, `full_time_public` | `full_time` | `services.js` | shared |
| Schools without water, power, sewage or internet; nurseries | `services.json` | none | `services.js`; Almanac `services` | shared |
| Adult schooling | `adults25`, `degree`, `pop15`, `literate`, `edu_*` † | `degree`, `literacy` | `infoPanel.js` | none within a term |
| Universities | `programs` †, `institutions` †, `enrol_inperson` † | none | Explorer only; the biggest are in `wonders.json` | direct for federal ones, which the data does not separate |
| Hospital beds and doctors | `beds`, `doctors` | `beds`, `doctors` | `health.js`; Almanac `health` | shared |
| Infant mortality, dengue | `births`, `infant_deaths`, `dengue_2024`, `dengue_2025` | `infant_mortality`, `dengue` | `health.js` | shared |
| Violent deaths | `violent_deaths`, `attempted_killings`, `undetermined_deaths` | `violent_deaths`, `undetermined_deaths` | `safety.js`; Almanac `safety` | shared: governors run most police |
| Violence against women | `women_violence`, `femicides` | `women_violence` | `everyday.js` | shared |
| Traffic and federal highways | `transport_deaths`, `crashes`, `crash_deaths`, `crash_serious` | `transport_deaths`, `crashes` | `safety.js`, `everyday.js` | shared; federal highways are direct |
| Prisons | `prison_crowding` (**state**), `prisons.json` | `prison_crowding`; layer `prisons` | `stateGov.js`, `records.js` | shared |

## Homes, services and networks

| Subject | Columns | Colour maps | Panel / Almanac | Lever |
|---|---|---|---|---|
| Sewage and water | `sewage`, `sewage_treated`, `water_in`, `water_lost`, `water_used`, `water_network` † | `sewage`, `sewage_treated`, `water_loss` | `services.js`; homes on the water network are Explorer only | shared |
| Housing | `homes` †, `rented` †, `owned` †; favelas in `services.json` | none | `services.js` | shared |
| Internet and mobile | `internet`, `net_homes`, `net_4g`, `net_5g` | `internet`, `mobile_5g` | `services.js` | shared: licences carry coverage duties |
| Trips to work | `commuters`, `commute_long` | `commute` | City View, Explorer | none |
| Power cuts | `outage_hours`, `outage_times`, `outage_hours_all` | `outages` | `everyday.js` | shared: federal regulator |
| Transport and power networks | `infrastructure.json` | none; layers `roads`, `state_roads`, `rail`, `water`, `power`, `ports`, `airports` | map | direct, except state roads |
| Reservoirs | `reservoirs.json` | none; layer `reservoirs` | `records.js` | none: rain, a source of crises |
| Town and state rules | `services.json` `rules`, `state_gov.json` `tools` | none | `services.js`, `stateGov.js`; Almanac `stategov` | none |

## Land, climate and defence

| Subject | Columns | Colour maps | Panel / Almanac | Lever |
|---|---|---|---|---|
| Recent clearing, fires | `cleared`, `fires` | `clearing`, `fires` | `infoPanel.js`; Almanac `clearing` | shared, fast: federal enforcement |
| Land cover and biome | `world.json` | `biome`, `natural`, `farmland`, `loss` | tooltip; Almanac `terrain` | none |
| Protected land | `protected.json` | none; layers `conservation`, `indigenous` | map | direct to create or confirm; a law is needed to shrink a conservation unit |
| Mining | `royalties`, `garimpo_ha`, `mined_ha` | `royalties`, `garimpo` | `mining.js`; Almanac `mining` | shared |
| Climate | `temp`, `warm`, `cold`, `rain` | `temperature`, `rain` | `infoPanel.js`; Almanac `climate` | none |
| Projected climate | `future_*` | `future_heat`, `future_rain` | `infoPanel.js` | none |
| Disasters and drought | `disasters.json` | none; layers `disasters`, `drought` | `records.js`; Almanac `events` | direct for the response, none for the event |
| Borders and military units | `defence`, `units`, `border` †, `border_line` †, `twin` † | `defence` | `defence.js`; Almanac `defence` | direct; the list of units is partial and from 2020 |

## In the data, but hardly shown

These need no download. Those outside the municipal columns need a builder change before they can be a colour map.

1. Homes contracted and not delivered (`mcmv_pending`): a clear target for the player.
2. Municipal unemployment (`unemployed` ÷ `labour_force`), from the 2022 census.
3. Schools without water, power, sewage or internet, and residents of favelas (`services.json`).
4. Federal works under way and past their date (`works.json` `munis.running`, `munis.overdue`): shown in panels as counts; the map marks only
   stalled and unfinished ones.
5. Floods by municipality (`disasters.json` `munis.floods`): the map has a layer for droughts, not for floods.
6. Weight of the public sector in the local economy (`va_public` ÷ `va_total`), from 2021.
7. Value of crops (`crop_value`) and formal wages (`formal_wages`).

## Not in the data yet

Ideas for the president game, in suggested order. None is approved. "Open" means the file or service answered on 25/12/2026.

| # | Data | What it gives the game | Source and state |
|---|---|---|---|
| 1 | Federal budget by ministry, programme and action | What each ministry can spend and on what | Portal da Transparência, "Orçamento da despesa": open. The 2026 file has 26,513 rows, 38 top bodies and 1,270 actions, with approved, updated, committed and paid amounts. The Presidency's own bodies are one entry |
| 2 | Ministries and what each controls | The cabinet, the one large power used alone | Federal organisation register (SIORG): host not allowed in the cloud, not tried. The legal duties need reading by hand |
| 3 | Approval of the government by state | A starting popularity on the map | Genial/Quaest, 16–20/12/2026, all 27 states. A private poll quoted by the press, about the sitting president. No official series exists |
| 4 | Party positions by subject | How each party votes on each reform | Chamber roll calls, already used by `camara_votes.py`, would need a subject for each vote. An estimate, to be labelled so |
| 5 | Provisional measures and vetoes, with their outcome | How often Congress approves, lets lapse or overturns | Senate open data lists vetoes and provisional measures: host not allowed in the cloud, format not checked |
| 6 | Quarterly unemployment and yearly inequality by state | Indicators that move within a term, unlike the census | IBGE SIDRA tables 6468 (3rd quarter of 2026) and 7435 (2025): open. Unemployment is already in `states.json` `pulse`; the series over time is not |
| 7 | Novo PAC projects | Works the player can speed up, beyond the stalled ones | Casa Civil shows a dashboard; no file to download was found |
| 8 | Fuel prices | A crisis every government faces | ANP weekly survey page: open, file not checked |
| 9 | Vaccination by municipality | Health campaigns with a visible result | The open tables tried stop in 2022; the ministry's newer panels were not checked for a download |
| 10 | Monthly clearing alerts (DETER) | A monthly signal, to match monthly turns | INPE TerraBrasilis: host not allowed in the cloud |
| 11 | Imports, partners, treaties, embassies | Foreign policy, almost absent today | Comex Stat has imports and is already used for exports. Treaties and embassies: no source checked |
| 12 | Ibama fines, BNDES loans, Incra settlements | Environment, industry and land reform | Tried on 25/12/2026 and not reachable |

Rules that link a decision to a change in a number are not data. They need studies, and an invented one must be labelled as invented.
