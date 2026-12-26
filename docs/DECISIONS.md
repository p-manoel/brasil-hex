# Decisions

Why the map is the way it is, and what each number can and cannot say. Shapes and field names: `DATA_CONTRACTS.md`.

## Geography

**Hexes are 25 km across, about 541 km² each, on an equal-area projection** (LAEA centred on 13°S 54°W). Equal area makes
densities comparable; this centre distorts shapes by at most 2°, against 7.3° for IBGE's Albers. The grid is frozen because
every layer and every saved link depends on it.

**The unit of every statistic is the municipality: 5,570 of them.** IBGE's registry has 5,571. Boa Esperança do Norte (MT)
was created after the census, and the census, GDP and jobs tables do not have it, so it is listed in `munis.json.extra` and
points to its parents.

**A hex belongs to one state but can mix several municipalities.** `weights.json` says how each municipality spreads over
hexes, in two ways: by land area, and by people. People come from IBGE's 5 km census grid, because spreading residents
evenly over a large Amazon municipality puts them in empty forest. Lenses about people use the people weights; the fires
and clearing lenses use area. A hex with almost no residents has no value in people lenses and is drawn grey.

**State borders follow hex edges, rivers are drawn near their real path.** So a border that is a river in reality, such as
the Parnaíba between Piauí and Maranhão, shows as two separate lines. State colours (`STATE_PALETTE` in
`web/js/color.js`) contain no blue or teal, because a border in those was mistaken for a second river.

**A municipality is its whole territory, not its built-up area.** Timon (1,763 km², 174 thousand people) covers more land
than Teresina (1,391 km², 866 thousand).

### Cities

**A "city" is a unit of IBGE's REGIC 2018 study**, which is either one municipality or a *population arrangement*:
neighbouring municipalities that work as one city because many people travel between them for work or study, or because their
built-up areas touch. State lines play no part. **Teresina therefore includes Timon (MA)**; Brasília and Petrolina–Juazeiro
also cross state lines.

- **Which ones get a banner:** tiers 1A to 3B, or at least 100,000 residents: 467 cities, 165 of them with more than one
  municipality, 16 across a state line. Every other municipality opens from the map or the search.
- **Name:** the main municipality's, so the map says just "Teresina". The panel, City View and
  search also use the other members ("Arranjo populacional: Teresina/PI e Timon/MA").
- **Numbers:** the sum of the member municipalities, whole and exact.
- **Hexes (`footprint`):** those where members hold at least half of the municipal land, plus the hex of the banner. Used for
  drawing, for linking a hex to a city, and for deciding whether a port is near enough for a harbour district. No statistic
  is summed from them.
- **Why not immediate regions:** in the median region the main city has only 45% of the residents, so its name would
  mislabel the rest. They remain a level in the Explorer.

## Statistics

**Counts are stored and rates are computed.** A rate for a group is the sum of numerators ÷ the sum of denominators.
Averaging rates would give a village the weight of a capital.

**Exceptions to "totals are sums of municipalities":** state and national area, formal jobs by section, crops and herds use
IBGE's own rows, because municipal sums miss large lagoons and withheld cells. Water and sewage use the ministry's rows ("Water, sewage and
rubbish"), and children in nursery the census's. The state-only crimes below come from the state rows.

**Years differ by subject** (2022 census, 2023 GDP, 2021 GDP by sector, 2025 police data). Each field carries its `year`.
Per-person rates divide by the 2022 census population, also when the numerator is newer.

**Residence and workplace are never mixed.** `basis` says which one a field counts. Residents' jobs (census) and formal jobs
(at the employer's address) sit side by side and are never added or subtracted.

**GDP is not income.** GDP is booked where output is registered. When GDP over residents' income is at least 2.0 times the
national ratio, the panel warns; 2.0 is the highest round cut-off that still catches Parauapebas (2.27).

**The six yields are plain totals, with no game balancing.** Faith counts registered addresses of religious organisations:
it measures registration, not belief. Science adds up faculty per municipality, so a person who teaches in two counts twice
(78,977 in total, 74,597 distinct people).

**Colour or race and religion are compositions.** They keep the census order and are never ranked or called good or bad.

**Land cover is IBGE's 1 km grid for 2020**, because MapBiomas files could not be downloaded automatically. Crop types, tree
species and mountain shapes drawn on the map are decoration.

### Violence

Sources: police records by the Ministry of Justice (`sinesp`) and death records by the Ministry of Health (`sim`).

- **Violent deaths** = homicide + femicide + robbery ending in death + assault ending in death. Homicide and femicide are
  added because the police file records them as separate events: many months have more femicides than homicides in the same
  municipality, so one does not contain the other.
- **Three years (2023–2025) shown as a yearly average**, because most municipalities have few cases: 3,716 of 5,570 have
  fewer than 10 in three years. Below 10, the panel says so and does not compare with Brazil.
- **Attempted homicides are a separate row, outside the lens.** States record from 0.4 (CE) to 3.2 (SC) attempts per
  killing, so adding them would map record-keeping.
- **Deaths of undetermined intent have their own lens** and are never added to violent deaths. Some may be homicides. Where
  they reach half the number of violent deaths (SP, MG, RJ and CE as states), a low violent death rate may be an undercount and the panel warns.
- **Place differs:** police deaths are counted where they were recorded, health deaths where the victim lived.
- **Vehicle robbery, cargo robbery, rape and killings by the police exist by state only**: the file gives no municipality.
  They are shown for 2025, in the state panel. A state that left a month blank has no figure (cargo robbery in MS).
  Rape is neither good nor bad on screen: more records can mean more victims able to report.
- **Street robbery, home robbery and non-fatal assault are absent** because the national file does not have them. Figures
  some states publish on their own were not collected or checked for comparability.
- **The police file has no municipality codes.** Names are matched within the state; seven spellings are in `ALIASES`
  (`pipeline/sources/sinesp.py`), and an unknown name stops the build.

### School scores (Ideb)

Source: INEP's result files for 2025 (`ideb`). The index multiplies the pass rate by the standardised Saeb score.

- **Public schools only** (network "Pública": municipal, state and federal together). It is the only network with a score in nearly
  every municipality at all three stages.
- **The lens shows years 1 to 5**; panels show the three stages. INEP publishes no single score for all of them, so none is made up here.
- **A score cannot be added up.** Brazil and the states use INEP's own figures. Cities of several municipalities and hexes use the mean
  weighted by population, labelled an approximation: the right weights (pupils enrolled at each stage) are not in the files. Against
  INEP's state scores the method is off by 0.09 at most for years 1 to 5 and 0.18 for secondary school.
- **For secondary school the state file has no "Pública" row**, so a state shows its state-run schools (Federal District: 3.6, against
  3.7 for all public schools in the municipal file).
- **No published score is unknown**, never 0: 93 of the 5,570 municipalities for years 1 to 5, 80 for years 6 to 9 and 143 for secondary school.
- The next edition (2027) should come out in 2028; the file names carry the year (`YEAR` in `pipeline/sources/ideb.py`).

### Health and road deaths

Sources: the Ministry of Health's table builder (`sim`, `infant`, `doctors`, `dengue`). Every sum is checked against the total the table prints.

- **Infant mortality is deaths under one year ÷ live births, 2023–2025 added up, both by residence:** 12.45 per 1,000 for Brazil. The ministry's own state rates
  correct for unregistered deaths and births and are a little higher (12.76 against 12.62 in 2023). 3,842 municipalities have fewer than 10
  deaths in three years: the panels say so and do not compare them with Brazil.
- **Each doctor counts in one municipality only, even when working in several.** So the towns add up to the national 627,600, but small towns served by
  doctors from elsewhere come out too low. 82 municipalities have no row, and all 82 have medical jobs in another table of the same registry: they are
  unknown, never 0.
- **Dengue is probable cases (notified, minus discarded), as the average of 2024 and 2025.** 2024 was the largest epidemic on record, so one year alone would mislead;
  the panels show both. A municipality without a row had no case notified: 0.
- **Road deaths are the ICD-10 block of transport accidents (V01–V99) by where the victim lived**, a yearly average of 2023–2025. They do not show dangerous roads. The
  few deaths by rail, water and air are included.
- **The road deaths of some places are far too low.** The municipality of São Paulo has about 504 a year here, while the state's own count (Infosiga, by place of
  death) has 1,029 in 2024. São Paulo also has many deaths of undetermined intent, which may hold the rest. Where those are at least half the violent deaths,
  the panel warns about both figures and does not call a low road rate good.

### Money from the federal funds

Source: the National Treasury's transfer files (`transfers`), 2025.

- **FPM is net of the 20% withheld for Fundeb; Fundeb is everything the town hall received from the fund.** So the two add up without double
  counting. About 53% of Fundeb is state taxes and 22% the federal top-up: the screens say "received from Fundeb", never "transferred by the federal government".
- **The lens shows FPM per resident.** The fund's rule guarantees each town a minimum, so it is far higher in tiny towns (R$ 20,338 in Serra da Saudade, R$ 52 in
  São Paulo). It is neither good nor bad, and says nothing about what a town collects itself.
- **State and Brazil figures add up town halls.** Money paid to state governments is not in them. The Federal District is paid as a state, so it has FPM and no
  Fundeb; Fernando de Noronha has neither.
- **FPM adds up to the Treasury's bulletin** (R$ 198,040.4 million). No published total was found for the municipal part of Fundeb.

### Taxes collected

Sources: the accounts states and municipalities send to the National Treasury (`siconfi`, DCA annex I-C) and Receita Federal's revenue files (`receita`), 2025.

- **The amount is what was paid, not what was booked:** "Receitas Brutas Realizadas" less "Outras Deduções da Receita" (refunds, discounts and tax waived by
  incentives). The owner chose this on 24 December 2026. Some states book waived tax as revenue and then take it out. ICMS in Mato Grosso is R$ 41.2 billion gross and
  26.0 collected; Mato Grosso do Sul 25.2 and 17.6; Tocantins 8.7 and 6.4. Gross, those states would top the map with money nobody paid. Added up, collected ICMS is
  R$ 862.9 billion, the total the states' finance secretaries (Comsefaz) published; gross it is 889.8. The interim keeps the gross amounts (`gross`), which a test ties to
  the published ones.
- **The shares passed on are not deducted.** What a state hands to its municipalities and to Fundeb was still collected by the state. So its ICMS and the Fundeb a town
  hall receives overlap: do not add taxes and transfers.
- **ICMS, IPVA and ITCMD are figures of the state, not sums of municipalities:** an exception to "totals add up municipalities". Nobody publishes how much
  came from each municipality; what town halls book (`1.7.2.1.50`) is the state's transfer. The column `icms_pc` repeats the state's amount per resident on each
  municipality so that the lens can draw it, and every text says so. A hex on a state border takes the state of its main municipality.
- **IPTU, ISS and ITBI add up the town halls with usable accounts.** One that sent none, or accounts without a line of taxes, is unknown. A tax without a line in accounts that
  do have taxes is 0. `covers` says how many are in a total, and the per-resident figure divides by their residents only. A city whose main municipality
  is missing is unknown: the rest would be its suburbs.
- **Some town halls fill the accounts in wrong.** We compared the 122 most extreme ones with the same town hall's bimonthly report (RREO, annex 3). 16 book ISS on the line of
  ICMS (Poços de Caldas: R$ 108.3 million) and 21 book ITBI on the line of ITCMD. A town hall collects neither state tax, so those lines are added to ISS and ITBI. Accounts are
  unknown when they hold a negative amount. Where they give one sum without a breakdown (Rio das Pedras), deduct all they collected (three towns in Paraná) or are
  contradicted by another official source, `pipeline/data/corrections_br.json` has the right taxes from the RREO or an audit court, or null when no source settles them (11 towns replaced, 5 null: Plácido de Castro has IPTU of R$ 193.9 million in one and R$ 0.24 million in the other). Smaller errors
  can remain: the other town halls were not compared. High amounts that the RREO confirms stay, such as Inocência, where a pulp mill is being built.
- **The Federal District collects both kinds.** Its municipal taxes are Brasília's and its ICMS, IPVA and ITCMD are the state's, each counted once.
- **Fernando de Noronha is unknown.** It sends no accounts. Pernambuco's own accounts hold R$ 20.6 million of ISS, a municipal tax, presumably the island's; the accounts do not
  say so, and it is left out.
- **Federal taxes count where they were paid**, usually the head office. Brasília has 21.9% of the total, São Paulo 20.2% and Osasco 2.0%. The lens uses a log scale so that
  they do not flatten the rest, and says that a high amount is not a heavier burden on residents. R$ 0.5 billion paid from abroad is on no map and in no total.
- **Two federal files, one total.** The municipal file gives each place its total and social security. The state file gives the other taxes; its columns for social security and
  "administered by other agencies" are wrong for December 2025 (they repeat February 2026 in all 27 states), so they are not used. The files place a little money in
  different states (up to R$ 3 billion, in the Federal District). `other` is what is left of the municipal total, and holds that difference too.
- **The municipal file is R$ 4.1 billion (0.15%) short of the official report**, all of it social security. Revenue of other agencies (R$ 123.6 billion, mostly oil
  royalties) is not in it.
- **Boa Esperança do Norte** has its own figures in its panel and is in no total, as with the transfers. The panel never borrows from the towns it came from: what nobody published for it reads "no data".

### Credit grades, jobs and amendments
Sources: the Treasury's credit grades (`capag`), the labour ministry's monthly files (`caged`) and Portal da Transparência (`amendments`).

- **A grade is not added up or averaged.** A city of several municipalities shows its main municipality's, by name, and beside it a figure that does add up: the debt of all its town halls over their
  revenue. Brazil shows only how many towns have each grade.
- **No grade is unknown, never a bad grade.** 612 municipalities have none: 598 are "n.d." or "n.e." in the file, or absent from it, and the map leaves out the grade of 14. Their spending and cash shares are not shown either: without checked accounts they include absurd values.
- **Revenue proven wrong is left out, and so is a grade that depends on it** (`SHORT` and `WITHHELD` in `capag.py`). In 29 towns the file's net current revenue is under 60% of that in their own annual accounts and does not cover the year's
  spending: their revenue, debt and the two indicators divided by revenue are null. We redid the grade with the right revenue and the Treasury's own bands. It stays in 18 towns where nothing changes or there was no grade, and is left out in 11 where
  the letter changes or is too close to call. Three more lose it because their annual accounts are wrong (Plácido de Castro, Barbosa Ferraz, Laurentino). The map never shows a grade of its own making: the case says which one the right figures would give.
- **Brasília has the Federal District's grade** (C), and the panels say whose it is. The Treasury does not grade it as a municipality.
- **The municipal file is a preview.** The Treasury says that it does not bind it. States come from its yearly report. Both use the accounts of 2025.
- **Jobs: twelve months, November 2025 to October 2026**, so that seasons cancel out, with late and cancelled entries added. The twelve balances equal the change in the published stock (48,374,598 in October 2026), month by month.
- **2,932 jobs without a municipality count only in Brazil's total.** The file marks them 999999. Brazil's 707,587 is therefore that much above the sum of the states; `check` ties the two.
- **Jobs are where the employer is registered**, not where people live, and only formal ones. Zero is a measurement: the file covers every municipality.
- **Amendments: 2025 only.** In 2024, R$ 19.3 billion of the payments were recorded under a mixed-capital company, against R$ 0.15 billion in 2025, so that year's municipal totals are too low to compare.
  The file does not say where that money went.
- **What counts as a municipality's amendments:** money paid to its town hall and municipal funds, R$ 32.55 billion. What went to state governments (R$ 4.84 billion) is a row of its own; what went to NGOs and
  companies is left out, because their address is not where the money is used. The lens note says that small towns get far more per person and that the sum follows politics.
- **Brasília and Fernando de Noronha have no town hall**, so their amendments are null. The city of Brasília is null too, or its neighbours in Goiás would stand for the whole.
- **Boa Esperança do Norte** has jobs and amendments of its own in its panel. Its jobs are also in Mato Grosso's and Brazil's totals; its amendments are in neither, as with the transfers.

### Brazil in 2027
The panel of the country that the next president takes over: `web/data/outlook.json`, loaded when it opens.

- **Forecasts are the market's, not the map's:** the median of Banco Central's Focus survey, with its date (18 December 2026) on screen, dashed on the charts. Reserves, jobs and the minimum wage have none in it.
- **One sign for both sources.** Banco Central publishes the deficit as a positive number and Focus publishes the balance. Here a deficit is always negative, and the screen writes "deficit" or "surplus".
- **Each unemployment rate carries its period.** Brazil's 5.1% is August to October 2026; the states have the third quarter, and are compared with Brazil's rate of that same quarter (5.2%).
  The census rate of 2022 is another survey and is labelled so.
- **How much a president can choose:** discretionary spending over all primary spending of the central government, 8.6% in 2025 (R$ 204.9 of 2,394.2 billion). Interest is outside. Some of that money is hard to cut,
  and Congress's amendments come out of it; the panel says both.
- **Building costs** (Sinapi) are per state, for a standard project, without land. They are a level, not a price of any one work.

### What governments spend on their own people

Sources: `siconfi_payroll`, `siconfi_councils`, `munic`, `elected_pay`, `dadosjusbr`, `camara`, `senado`, `siape`. Shapes in `payroll.json`.

- **Base pay and extras are always apart where the source separates them,** and the screen says so where it does not. "On top of the salary" is never called a perk as a whole: it holds the 13th salary, holidays and back pay.
  The kinds are shown, "not clearly identified" included (generic names, several benefits together, or only a number).
- **Pay of judges, prosecutors, Congress and state governments are figures of the state,** an exception to "totals add up municipalities". `judge_pay` repeats the state's value on its municipalities so that the lens can draw it.
- **Payroll is 3.1.90, "liquidada".** 3.1.00 also counts the employer's contribution to the entity's own pension fund and then the pension that fund pays: R$ 57.8 against 41.1 billion in Rio Grande do Sul. The per-resident figures leave out pensions.
  Payroll is not called the cost of running the government: contracts and buildings are outside.
- **A line missing from delivered accounts is zero.** In every set of accounts that has a total, the lines under 3.1.90 and 3.3.90 add up to it to the cent, and no line is ever written as zero. The build stops if one stops adding up.
  No accounts is null. So are accounts that cannot be right: no line of fixed pay, no payroll of people at work, or spending below half of what the town received from the FPM and Fundeb alone. A negative line is null.
  Twelve town halls have another payroll in `pipeline/data/corrections_br.json`: eight from the town's fiscal report, which gives only the total and the pensions (the other lines are null), and three from a
  state audit court, with the lines. The twelfth, Entre Folhas, is null: its accounts hold the year twice and its fiscal report contradicts itself. `spending`, the total beside the payroll, leaves out modality 91, which the accounts name `DI`. The payroll in the fiscal report is 3.1 without money moved inside the
  same government, the same as 3.1.90 in these towns. Two single lines come from the audit court: consulting in Suzano and daily allowances in Marechal Cândido Rondon.
- **Salary cannot be told from fixed supplements in the accounts:** line 11 holds both, and the 13th salary and holidays. Indemnities and refunds (3.3.90.93) also go to companies and residents.
- **Payroll and staff are not divided by each other.** The accounts cover the council and every body of the town; IBGE's count leaves the council out and is of another date. For states, the payroll covers all branches and the staff only the executive.
- **The payroll by branch is another report** (RGF, 12 months to December). It counts the contributions to the own pension fund, so the branches add up to more than the payroll: 149.9 against 143.4 billion in São Paulo. Audit courts are filed under the legislature.
- **The council's payroll is its own report** (RGF, annex 1, 12 months to December 2025), not a share of the town hall's accounts, which do not split the payroll by body. It counts the employer's contributions and stands beside the seats,
  as people at work; pensions are said apart, because most towns pay them from another body. It is not divided by the seats: most of the people are aides and staff.
  "No report" means that the Treasury's system answered all four forms (every four or six months, full or simplified) with nothing, twice: 76 councils. It does not prove that the council never filed one, only that it is not there.
  In São Paulo and Rio de Janeiro the municipal audit court files beside the council. It is left out.
  Twelve reports are proven wrong and null (another body's, another town's or another year's figures, or most of the year missing). Feliz Deserto and Davinópolis have the sum of their three reports of the year.
  In Timbó Grande and Fundão only the pensions are null: they are above all the council's spending. Another 56 have one or two months almost empty that no other month makes up, so their total may be short; they were not investigated.
  The panel compares nothing with the spending by area: that leaves out what the council pays into the town's own pension fund, and the payroll counts it (R$ 36 million in Santos).
- **Months proven wrong are dropped, not corrected** (`WRONG` in `dadosjusbr.py`). Impossible amounts: above R$ 500 thousand of extras a member, or a base above 1.5 times the ceiling. Roraima's court loses January to October 2025 (R$ 2.8 million a judge) and Piauí's December 2025 (R$ 914 thousand).
  The lens compares only courts with December and at least 10 months, because December carries the 13th salary; those two have no colour. The next highest monthly average is R$ 238 thousand.
  Also out: the Supreme Court's December 2025 and its July and August 2026 (the file adds holiday money that the court's own totals take away), Tocantins' July and August 2026 and TRF2's September 2026. In Tocantins the base is exactly doubled but only some of the extras are, so the file does not give the right month.
  Five months are a copy of the one before (TJES, TRF2 twice and TRT8 in 2025, TJRJ in 2026): one of each pair counts, and the average is the same whichever it is.
- **2025 and 2026 are not mixed.** In March 2026 the Supreme Court limited these payments. The comparison uses, for each body, only the months that both years have, and does not say that the ruling caused the change.
- **Not in the court figures:** electoral courts (a supplement to pay received elsewhere) and CJF, CNJ, STJ and TSE (most listed members are paid by another court). Six state prosecutors' offices have no 2025 data. Groups under 10 people are never shown.
- **Deputies and senators: costs of the mandate, not income.** The salary is the amount set by law for each seat, not an observed payment. The Chamber's allowance includes tickets it buys itself, so it is above the invoices' total (264.1 against 213.9 million in 2025).
  The Senate publishes who works in each cabinet only as of today, so cabinet pay is one month, never multiplied by 12. No cost of flats is published, and the Senate gives no amount of housing aid per senator: a count, not R$ 0.
- **Federal staff are in the state where they work,** 95.5% of them with a single state. The armed forces, courts, prosecutors, Congress, Central Bank and state companies are not in the file.
- **Mayors, deputy mayors and councillors: the user chose to use an unofficial file with a caveat** (24 December 2026). An open project reads each town's website; no official national source exists. The screen says so, with the month. Only the value of the office is
  kept. The normal month: the amount that repeats in at least 3 of the last 6 months of 2026; else the median of at least 3 months that vary little; else, for councils only, an amount shared by most councillors of one month; else null.
  Two amounts in one month: only the office's own body counts (some councils repeat the town hall's sheet); of two people as mayor, the one elected counts; councillors on the board do not. What is left is null, never the smaller one,
  and the panel gives both amounts. A page that shows net pay of zero in another column is not the pay. Councillors have no floor: audit courts confirm pay below the minimum wage.
  4,252 mayors, 3,955 deputies and 4,200 councillors have a value; medians R$ 19,900, 9,870 and 6,852.
  Compared with the audit courts of PB, ES, CE, MA and PR, where towns declare their own pay sheets (333 towns, 2% tolerance; rows the project took from those courts left out): 266 of 276 mayors, 257 of 260 deputies and 151 of 153 councillors match.
  Differences: items inside the website's gross (ES, PR), an older month, and four unexplained. The other 22 states are unchecked. 245 of 4,201 councillor values are more than 1% above the constitutional limit for the town's population (86 in Goiás):
  they are kept, because the limit changes with state deputies' pay and the file cannot tell why. What the review of them found is in "Points of attention".
  Seven amounts in five towns come from the state audit court or the town's own law (`pipeline/data/corrections_br.json`).
- **No national source was found** for the pay of governors and state deputies, for the armed forces or for state companies. The screen says so for the first two.
- **A staff answer under 50 people is an error, so null:** only Cajari (MA), which answered 5 for 16 thousand residents. Oiapoque (AP) is null too: 391 people, of whom its schools alone declare 301 besides the teachers.
- **Brasília and Fernando de Noronha have no town hall.** Brasília's accounts and staff are a state government's and appear in the Federal District's panel only.

### What governments spend by area

Source: `siconfi_areas`. Shape in `spending.json`.

- **The areas are the 28 official "functions"** every government has to use. Each government files its own spending, so two towns can put the same thing under different areas. More spending is not a better service, and no colour says so.
- **The council missing from the accounts is unknown, not zero.** 98 town halls sent accounts without any spending of the council, which every municipality has. The areas of the other bodies stay. City, state and national figures per
  resident divide the councils' spending by the residents of the municipalities where it is known.
  A council whose spending cannot hold the payroll it filed itself (RGF) is unknown too: 30 towns. Every council was compared, by active payroll, because retirees may be paid by another body, and with the money paid into the town's own pension fund added.
  Of the 22 more than 10% above that remained after the wrong payrolls, 14 have proof that the accounts hold only a part (November and December missing, a higher figure in the fiscal report, or less than the councillors' pay and contributions).
  In the other eight nothing shows which document is wrong: both figures stay, with a case. The build stops if a payroll more than 10% above the spending has no case.
- **An area missing for any other reason is zero.** In every set of accounts delivered the areas add up to the total to the cent, and no area is written as zero. The build stops if one stops adding up.
- **Money that moves inside the same government is out of the total,** as the accounts mark it. Over 1% of town halls mark it in the annex by type of spending and not in this one, or the other way round, so the two totals differ there by 3% to 17%.
- **Accounts whose total is more than 20% away from another official source are not used.** Entre Folhas and São Francisco do Glória are null. Rio das Pedras has the areas of the state audit court.
- **88 towns have the areas of their own fiscal report** (RREO, annex 2, sixth period of 2025) instead of the annual accounts: 71 in Paraíba, four in Pernambuco, five whose accounts hold a small part of the year, and eight with a proven filing error.
  In those 75 the accounts spread part of the spending over the areas by one factor: council, administration and social assistance come out low, health and schools high. In 18 of 20 the accounts' council is below the payroll it filed itself; in the report, never.
- **The rest of the country was compared only in a sample.** Of 110 towns drawn at random, 103 differ from their report by less than 1% of spending, 4 by 1 to 5% and 3 by more. Paraíba and Pernambuco were compared in full. So a few percent of towns elsewhere may still have areas that their own report contradicts.
- **The three levels of government are never added up:** what the Union and the states pass on to town halls appears again in the towns' accounts. For the Union, area 28 includes old debt replaced by new.
- **The Federal District is not compared with town halls.** It does the work of both, and a fund of the Union pays part of its police, health and schools.
- **No lens.** Spending per resident follows the size of the town and what the state does there, and a colour would read as a ranking.

### Points of attention

Shape in `audit.json`; the review is `pipeline/data/audit_br.json`, written by hand and checked by `pipeline/build/audit.py`.

- **An odd figure is investigated, with no starting assumption:** neither "an error" nor "a crime". It may be evidence of misuse, so it is never just dropped. A figure alone never proves fraud, and the map says what was proven and no more.
- **Six statuses.** 1 explained by a document (no mark on the map). 2 filing error, shown by another official source or by the file itself. 3 over a limit in law, on the published figures, with the rule and what the file cannot show.
  4 unexplained, with what was checked. 5 finding by an official body, with the body, date, stage and link. 6 suspicious: at least two independent pieces of evidence besides the figure being high, and the ordinary explanations tested and failed.
- **Only status 5 may use words such as fraud, diversion or crime,** always attributed to the body. A news report alone never makes a 5, and an official page that could not be read is not one either. Status 6 speaks of a value or a payment, never a person,
  and always says that no official body has confirmed it, as far as we found. The build fails on a case that breaks these rules.
- **"No official finding was found" is not "cleared".** The case says where the search was made.
- **No names of people,** on screen or in the repository. A page title that holds a name is replaced by a description of the page.
- **Two readings.** Cases of status 3 to 6 were read again by someone who had not investigated them and tried to refute them. What did not hold was lowered or dropped.
  The cases of spending by area had one independent reading, except São Sebastião (status 5), which had two; the 75 towns of Paraíba and Pernambuco were compared by the importer, with the councils' payroll as the check.
- **Written rules pick the figures,** because reading everything by hand is not possible. The strongest of each rule were investigated; the Almanac shows how many were not. Being over a rule of ours is a reason to look, not a finding.
- **A refused value stays refused.** The case shows what was published as text, it stays out of every total, and `check` fails if the map has a figure that a case calls refused. An amount of a town whose months disagree is listed in `unsettled`, without a case, and so is pay with two amounts in one month.
- **A figure proven wrong leaves the map. Another takes its place only from an official document:** the town's fiscal report, an audit court or a town law. All of them are in one file, `pipeline/data/corrections_br.json`,
  each with its reason, source and case; the build stops if a case and a correction disagree. One half or one third of a figure is our estimate, not a publication, and is never used.
  Before use, a fiscal report must agree with itself: its taxes add up to its own total, and its FPM and Fundeb to what the Treasury paid. That kept five towns' taxes null, and showed that Japi's annual accounts were right.
- **Our own reading can be the fault.** Where the import picked the wrong one of two published amounts, the case says so and nothing is held against the town.
- **The mark is at the municipality's seat,** or at the state capital for a state body. National cases are only in the Almanac. Several cases in one place share one mark, coloured by the first in the order 5, 6, 3, 4, 2.
- The review is of 24 December 2026 and does not update itself: a new download needs a new review.

### State governments

Sources: IBGE's Estadic 2023–2025 (`estadic`), SISDEPEN, second half of 2025 (`sisdepen`), the justice ministry's survey of the forces (`mjsp_perfil`) and CNJ's Justiça em Números 2026 (`cnj`).

- **These are figures of the state, not sums of municipalities:** an exception to "totals add up municipalities". They live in `state_gov.json` and only the state panel shows them. Brazil is the sum of the 27, except the time to a judgment.
- **Prisoners are compared with places, and with residents only by state.** A prison takes people from the whole state, and the census counts prisoners as residents of its town, so a rate per municipality
  would mean nothing. The column `prison_crowding` repeats the state's value on each municipality so that the lens can draw it, and every text says so.
- **One circle per municipality, at its seat:** the register gives no address, and spreading the prisons out would invent places. 1,360 prisons, 727,895 prisoners, 506,307 places.
- **Two prisons in Goiás (396 prisoners) have no municipality.** They count in the state and are not on the map; the legend says so.
- **House arrest is left out** (172 rows, 233,081 people): those people take up no place. The five federal prisons count in the state where they stand, and the panel says that the state does not run them.
- **The shares of people awaiting trial and of people who work** cover the prisons that answered (all but 9 gave the first). 10 prisons list more people working than held; they are kept as declared. Studying and prison guards were left out.
- **State staff are the executive branch only.** IBGE's *Perfil dos Estados Brasileiros 2025* defines direct administration as the bodies of the executive; the legislature and the courts are outside. The source ties to its table 1. Interns are
  left out of `direct`. Roraima did not give its agencies' staff.
- **"Did not answer" is never "no".** Rondônia refused the 2023 survey, for one. Each answer shows its survey's year. An early childhood plan being written is neither yes nor no.
- **Police and the time to a judgment were copied from PDF pages**, because no table is published; page and figure are named in the code. The states add up to the printed national totals (411,817 military police, 104,014 civil police,
  71,487 firefighters, 37,723 cameras). All 28 times were read twice.
- **Zero cameras is what 16 states reported to the ministry**, and the panel words it that way.
- **The time to a judgment is the first instance's average**, without appeals or enforcement. "Years to clear the queue" is cases waiting over cases closed in the year, at that pace and with no new case.
- **In the Federal District, the federal government keeps the police, the firefighters and the court** (Constitution, art. 21, XIII and XIV). The panel says so.

### Congress, assemblies and councils

Sources: the Chamber's roll calls and bills (`camara_votes`, `camara_bills`), the Senate's (`senado_votes`) and TSE's elected (`tse`, `tse_votes`). Builder: `power.py`.

- **Voting with the government = the vote equals what its leader asked for, yes or no.** Yes, no, abstention and obstruction count; absences, blank votes and whoever was in the chair do not. Party and state are those of the day of the roll call.
  Chamber, 2023 to 2026: 914 roll calls, 70.7%.
- **Contested roll calls are shown beside all of them, and the lens uses them.** Contested = the losing side had at least 10% of the yes and no votes. Many roll calls are near-unanimous and make everybody look aligned: Mato Grosso falls from 46.8% to
  34.8%, Piauí only from 91.6% to 89.4%. In the 710 contested ones the country has 64.1%.
- **It describes the relation with the government of 2023 to 2026 and predicts nothing about 2027.** Every screen that shows it says so, the lens included.
- **`gov_votes` is a figure of the state, repeated on its municipalities** for the lens, like `prison_crowding`: another exception to "totals add up municipalities". Deputies represent the whole state.
- **The Senate is only in the panels, with its number of votes:** 158 roll calls with a request, 78 contested, three senators a state. There is no lens and no list by party.
- **Two roll calls are left out:** 2399598-70, whose file (315 to 87) contradicts its printed score (35 to 375), and 2645346-18, a secret ballot. The source leaves out any roll call that differs from its printed score by more than 20 votes.
- **How the download is checked for being whole.** The Chamber's server cuts long downloads and still answers as if all went well. `download(resume=True)` asks for the missing part (`Range`, tied by `If-Range` to the same version) and keeps the
  file only when it has exactly the size the server declares; without a declared size it refuses. A first study used a file of 2025 with 45.9 of 58.2 MB and got 338 roll calls and 68.8%; the whole file has 429 and 67.1%. The second check is the
  printed score of each roll call.
- **Parties are those of election day,** and the screens say so: later switches are in no file. The 27 senators who stay have the party of December 2026. Parties in a federation are listed apart.
- **The Senate of 2027** = 27 senators to 2031 + 54 elected in 2026. Three of the 27 were elected governor, and their first substitutes are listed: Cheila Moreira (AM), Alex Diniz (MG), Luis Felipe Cunha (PR) (`SWAPS` in `power.py`). In Piauí,
  Jussara Lima sits for Wellington Dias; if he returns, the PSD loses a seat to the PT.
- **One seat is marked as under dispute:** Deltan Dallagnol (PR), whose candidacy the electoral court had not decided on 24 December 2026. After a ruling, change `PENDING` and `CHECKED`.
- **Bars are ordered by size, with two alternating greys for every party.** No party colours and no blocs: which parties support whom is not in the data. A line marks each majority.
- **The governor's or mayor's own party is not the governing coalition,** and the panels say so. No governor's party has half of an assembly (most: Piauí, 13 of 30). The mayor's party has a median of 31% of the council.
- **23 places have no council in TSE's file, and Braga (RS) has one with a single name.** Their panels say "no data", except Brasília and Fernando de Noronha, which elect no council.
- **Bills are picked by a rule, not by fame** (`camara_bills.py`, `senado_votes.py`). Chamber: ready for the floor, a step in the last 12 months, and either an amendment past committee or a bill under urgency, two per theme by number of similar bills
  attached. Senate: every amendment ready for the floor. Tributes, internal rules and provisional measures are out. The page says that well-known bills still in committee are missing.
- **Chamber bills presented before February 2015 are out:** article 105 of the house rules shelves on 31 January 2027 those that went through three whole legislatures.
- **The summaries are written by hand,** from the latest committee or floor text in the Chamber, because official titles are often stale, and from the original text in the Senate. They say what the text does, with no judgement.
- To update: change `DAY` in `camara_bills.py`, run fetch and process for the three sources, and write the summaries that the build asks for.

### Powers, ministries, provisional measures and amendments

Sources: `congress_acts`, `camara_themes`, `camara_authors`, `amendment_kinds`, `federal_budget`, `siorg`, `approval_poll`. Builder: `government.py`. Hand-written texts: `powers_br.json`, `ministries_br.json`, `acts_br.json`, `approval_br.json` in `pipeline/data`.

- **Powers were read in the Constitution's current text** (Senate, legis.senado.leg.br, 25 December 2026, with the amendments of that month) and each names its article. They are summaries: the page says so. A power the president does not have is listed too (`needs: never`), because the player will look for it.
- **`fixed` (mandatory) on a budget action is our reading,** not a field of the source: a law or the Constitution sets who receives and how much. Programmes the government sizes itself, such as Pé-de-Meia, are not marked.
- **39 ministers have 34 budgets.** The five bodies of the Presidency share one budget, and so do Justice and Public Security, which was split off by MP 1.405 of 4 December 2026, after the budget was made. Shared budgets are shown as shared and never added twice.
  If Congress lets that measure lapse, Public Security goes back to Justice: change `ministries_br.json`.
- **Paid means paid out of the 2026 budget,** without bills of earlier years, up to the day of the download. Of the R$ 5,468 bn paid, R$ 2,395 bn is debt, mostly new bonds that replace old ones: the page says it.
- **A measure that lapsed is not always a defeat:** the content often passes in another bill, and extraordinary credit is usually spent before the deadline. So credits are counted apart and the page says both things.
- **The date a measure lapses is computed:** 120 days that count the day of publication and stop in the recess (23 December to 1 February, 18 to 31 July). It matches at least nine in ten of the measures of 2022 to 2025 that lapsed over a summer recess.
  In winter Congress often skips the recess, and the date can be 14 days early or late.
- **A veto with any provision still undecided counts as waiting,** even if Congress has voted on the rest (14/2023, 12/2026 and 13/2026). "In part" means some provisions were overturned.
- **Subjects of a roll call are those the Chamber gives to the bill.** A bill can have several, so they overlap and do not add up. Only contested roll calls count. A party needs 500 votes in a subject to have a figure. It says how often a party followed the
  government's request, not whether it was for or against the subject.
- **Amendments leave this pipeline only as sums by kind, area and party.** The party is the author's last one from 2023 to 2026. Parties start in 2024, because the previous Congress wrote the amendments of 2023. Every member has the same quota, so a party's
  amount follows its size.
- **`approval` is a private poll typed from the press,** a figure of the state repeated on its municipalities. No official series exists. Each state has a margin of 2 to 3 points. It has no file to cite, which `check` warns about.
- **Six colour maps use data that was already here:** unemployment (2022 census, not the current rate), homes to deliver, public schools without internet, residents of favelas, floods on file and approval.
- To update: run fetch and process for the sources; the build stops and names each measure or veto that needs a text, and each text that is no longer needed.

### Water, sewage and rubbish

Source: the Ministry of Cities' SINISA 2026, year 2025 (`sinisa`). Companies and city halls declare everything themselves.

- **Water lost is the ministry's own figure** (IAG2013): water produced and bought, less what was sold to other municipalities, consumed or used in public services, over all the water produced
  and bought. One formula serves municipalities, states and Brazil (39.96%), and São Paulo shows the published 28.26%.
- **No loss is shown where over 20% of the water is sold to other municipalities** (170 of them). The water sold stays in the denominator, so Suzano, which sells 95%, would show 1%. Up to 20% the
  published figure stays and can be up to 14 points below the loss of the water that stayed: São Paulo sells 15.5%, and lost 33.4% of what it kept. The panel gives the reason; the Almanac, the example.
- **Impossible figures are unknown, never trimmed.** Limits: a loss under 5% or over 90%, more than 800 litres a day per resident served, sewage treated above 120%. Belo Horizonte falls on the 800 litres
  (it declares the water of the whole region). 854 of the 5,570 have no loss and 1,765 no treated share. The panel says "no usable figure".
- **Sewage treated is compared with the water consumed**, which the ministry takes as the sewage produced. Sewers also take in rain and well water, so honest figures pass 100% (Salvador, 112.65%). They are kept
  up to 120%; the lens stops its scale at 100%.
- **"No public sewer network" is a real zero.** The city hall says so in another form of the same survey; 1,269 municipalities are in this case. In 167 of them the water consumed is unknown, so there is nothing to weigh the zero by: the panel says 0%, and the lens has no colour. No answer stays unknown.
- **Brazil and the states use the ministry's rows**, an exception to "totals add up municipalities": the ministry consolidates by company, and in three states only one side declares the water traded between towns.
  Rubbish has no such problem and adds up municipalities: 17.6% goes to open dumps or controlled landfills (the ministry prints 17.3%).
- **A city of several municipalities has no share when its main one is unknown**, or when most residents live in unknown ones. When some are missing, the panel says how many are counted.
- **Two sewer figures, never mixed.** The 2022 census asks the resident and counts septic tanks linked to the network and storm drains; SINISA has the company's records. The panels name the year of the first and explain the second.

### Schools, nursery, favelas and mobile coverage

Sources: INEP's 2025 School Census (`school_census`), the 2022 census (`census_city`) and Anatel (`anatel`).

- **Only active schools count** (180,540). Enrolments are counted where the school is: 46,018,380, of them 36,772,996 public.
- **Full-time is 7 hours a day or more, in public schools.** Nursery is in the panels, not in a lens.
- **Nursery has two figures that are not to be divided:** children aged 0 to 3 in nursery (2022, by home, 33.9%) and enrolments (2025, by school, public and private). Partner nurseries paid by the city
  count as private, most of them in São Paulo, so there is no "public nursery" figure.
- **What a school lacks is what it declared.** A well counts as water and a septic tank as sewage. It is a low bar, and the panel says so.
- **Favelas: zero means that IBGE mapped none.** It mapped them in 656 municipalities, with 16,390,790 residents.
- **4G and 5G are a model's prediction**, the share of 2022 residents who live where at least one operator reaches. 5G is a true zero in 2,553 municipalities.
- **Boa Esperança do Norte** has no row in Anatel's file or in the 2022 census. Its schools, water and rules are in the totals.

### Rules of the city hall

Source: IBGE's Munic 2025 (`city_rules`), twelve questions that the city hall answers itself.

- **Yes, no or no answer.** A rule that exists is not a rule that works, and the panel says so. "No answer" is never "no".
- **Rules are not added up.** A city shows its main municipality's, by name. Brazil and the states show the share of yes among those that answered.
- All of this except the four lenses' columns is in `services.json`, loaded with the first place panel, so that the first screen stays light.

### Children who can read

Source: INEP's Indicador Criança Alfabetizada 2025 (`child_literacy`): second-year pupils at the expected level, and yearly goals to 2030.

- **Municipalities show their municipal schools; states and Brazil show public schools.** The goals are set for those networks. INEP's microdata has a figure for all
  public schools of each municipality, which differs by more than 5 points in 295 of them; it was left out because it has no goals and one year only.
- **No figure is unknown:** 86 of the 5,570 have none: they did not take part or tested fewer than 70% of their pupils. The Federal District has a state figure only.
- **A goal of 80% every year means "stay above 80"**: the place was already there. A blank goal is unknown.
- **Cities of several municipalities and hexes use the population-weighted mean**, an approximation, as for the Ideb. A city where most residents live in
  a municipality without a result has none (Brasília: the average would be its neighbours').

### Clearing of natural vegetation

Source: INPE's PRODES maps (`prodes`), through the files its public dashboard reads. INPE does not document those files, so they may change.

- **2021 to 2025, all six biomes and the Amazon's non-forest areas: 116,825 km².** A year runs from August to July. The Legal Amazon file is left out because it covers
  the same ground as three biomes.
- **It is the mapped increment, not the official Amazon rate in the news** (Legal Amazon, forest, patches over 6.25 ha). Cerrado and Pantanal in 2025 match INPE's notes.
- **Only primary vegetation counts, legal or not.** Regrowth cut again does not count and recovery is not subtracted.
- **Zero is measured:** 361 municipalities had none (19 more had under 0.005 km² and also show 0). The lens divides by the municipality's area, so places that lost nearly everything before 2021 show
  little; the older lens (IBGE, 2000–2020) shows that loss. The two use different maps and are never added.
- **Licence CC BY-SA 4.0:** what derives from it may have to be shared under the same licence.

### Federal money that comes back

Sources: Portal da Transparência (`federal_transfers`), the Treasury (`transfers`), INSS (`inss`), the social development ministry (`bolsa_paid`) and Receita Federal (`receita`).

- **What is counted:** money paid to town halls and state governments, Bolsa Família and INSS benefits, against the federal taxes paid in the place. In all, R$ 1,842.9 billion received and 2,758.6 paid.
- **It is not all federal spending, and every text says so.** Left out are the federal government's own staff, purchases and works, interest, tax breaks, and the fund that pays for the Federal District's police, health and
  schools. No official file places those by municipality of the people who benefit.
- **`fiscal_return` is shown for states and Brazil only**, and the column repeats the state's value on its municipalities, as `icms_pc` does. For a city it would mostly say which companies have their head office there. Even for a state it does not say who
  supports whom: tax counts at the head office, so the Federal District (0.03) and São Paulo (0.34) look like larger payers than they are.
- **The FPM comes from the Treasury**, the rest of the town halls' money from the portal. The portal's file leaves out the extra instalments of July, September and December (R$ 171.3 billion against 198.0).
- **INSS is 2024, the rest is 2025.** 2024 is the last year published by municipality. INSS counts where the benefit is paid and includes the welfare benefit BPC.
- **A city's figure has no state government money in it**, so its panel compares it with Brazil without that part.
- **Boa Esperança do Norte** shows its own amounts and is in no total, as with taxes.

### Exports

Source: MDIC's Comex Stat (`comex_muni`), 2025: US$ 348.3 billion, equal to the ministry's published total. US$ 7 million has no municipality and is in no place.

- **The municipality is that of the exporting company**, not where the goods were made. Rio de Janeiro leads because oil companies sit there, Paranaguá because traders do. The ministry's figures by state follow the origin of the goods, so a
  state here can differ from them.
- **A municipality that is not in the file exported nothing: zero, not unknown.** The file lists every export declaration.
- **Values stay in US dollars**, as published. Converting them would add an exchange rate nobody chose.
- **The server does not send the certificate that links it to its authority.** `pipeline/data/serpro_ca.pem` adds that one, and the check stays on.

### Poverty and inequality

Source: the 2022 census, tables 10296 (`sidra`) and 10301 (`census_gini`).

- **The line is half a minimum wage per person** (R$ 606 a month in 2022), the limit of the federal social register, and a quarter for the second row. Brazil has no official poverty line. Both counts include homes with no income.
- **Municipalities add up to within a few dozen people of the published total**: IBGE perturbs small cells.
- **The Gini index exists for Brazil and the states only.** It cannot be averaged, so cities and municipalities do not show one.

### Social programmes

Sources: the social development ministry (`bolsa`, `bpc`), Portal da Transparência (`pe_de_meia`), the Ministry of Cities (`mcmv`) and the 2022 census (`quilombola`).

- **"Reliance on Bolsa Família" is families on the programme per 100 formal jobs.** It crosses a residence figure with a workplace one, so commuter towns look more reliant, and every text says so. It also says that many of the families work. The share of
  residents and of households stays available beside it. Bolsa Família as a share of income was not used: the census income is of 2022 and the payments of 2025.
- **BPC is of September, Bolsa Família of November 2026.** The ministry fills BPC in a month or two later: until then the column is all zeros, which the import refuses. October 2026 was out but unfinished on 25 December (Barbosa, SP, went from 178 people to 0, with its two groups blank), so it is not used. The money is already inside INSS benefits and is not shown apart.
- **Pé-de-Meia pupils are those paid for one month of classes**, April 2026, in the latest file. The portal blanks the names of children, so the different pupils of a year cannot be counted. Late payments are missing. The rate uses residents aged
  15 to 19 as its base, though adult pupils are paid too. The money is all of 2025: R$ 10.63 billion, less than the press reports, because the file has only what was paid to pupils.
- **The files of Pé-de-Meia hold names.** They are read in a temporary folder and deleted; only totals per municipality are saved, even in `data/raw`.
- **Minha Casa, Minha Vida adds two kinds of homes**, subsidised (2.15 million, without 55,995 cancelled) and financed by the FGTS fund (8.12 million), and every panel shows them apart. The file of loans does not say which homes are ready. 1,981 loans without a year or a
  municipality, or dated before 2009, are left out.
- **A municipality missing from the files of Pé-de-Meia and Minha Casa, Minha Vida is a zero**: they list every payment and every contract.

### State roads

Source: IBGE's continuous map at 1:250,000 (`ibge_roads`, BC250 version 2025), for the map layer only.

- **IBGE's own mark of who owns the road decides** (`Estadual/Distrital`): 140,205 km paved and 100,906 km unpaved, in all 27 units. Half of the stretches in the file have no known owner, nearly all of them dirt and without a number; they are left out, so a state road that IBGE has not
  marked is missing. The base is a map, not a register: the states keep their own, in 27 formats.
- **A link that a federal highway already makes is not repeated.** Paved wins where a link has both kinds.
- **Crashes stay on federal highways only:** no national file covers the state ones.

### Everyday life: power, roads, violence against women, dropout, rural credit, immigrants

Sources: ANEEL (`aneel_outages`), PRF (`prf`), the Ministry of Health (`women_violence`), INEP (`inep_flow`), the Central Bank (`sicor`) and the 2022 census (`foreigners`).

- **Hours without power are ANEEL's official indicator (DEC)**, which leaves out storms, critical days and rationing; panels show the figure with them too. ANEEL measures by set of customers, not by municipality: a municipality has the mean of the sets that serve it, weighted
  by all customers of each set. Brazil comes to 9.34 hours and 4.68 cuts; ANEEL published 9.30 and 4.66. 15 municipalities have no figure.
- **Crashes are per 100 km²**, as fire detections are, because the traffic on each highway by municipality is not published. Residents would be the wrong base: most drivers are passing through. A municipality without a federal highway shows 0, and the text says so.
  The file gives 72,529 crashes and 6,043 deaths; the PRF's yearly balance, closed earlier, 72,483 and 6,044.
- **Notified violence against women is never called better or worse.** The number depends on how many health services notify (285 per 10,000 women in Ijuí, RS, under 1 in Sousa, PB), so the lens and the panels say that a low value does not mean a safe place. A municipality
  missing from the file had no case notified, which is a zero of notifications and not of violence. Self-inflicted cases are left out. 2025 is still subject to revision.
- **Femicides are already in `violent_deaths`** and are shown apart, never added. Under ten in three years, there is no comparison with Brazil.
- **Dropout is leaving during the year**, for all schools, public and private. It is not evasion, which is not coming back the next year.
- **Rural credit counts where the project is**, at the value contracted. Guararema (SP) leads with R$ 3.0 billion, contracts of agricultural companies, so the lens says that large contracts show in the town of the cooperative or factory. A municipality missing from the file had none.
  Boa Esperança do Norte's R$ 146 million is in no total.
- **Immigrants are foreigners plus naturalised Brazilians of the 2022 census**, a sample estimate. Federal Police registrations are published only as reports and panels.
- **Not added for want of a usable file (December 2026):** vaccination coverage (the open tables stop in 2022; the recent figures are only in the ministry's panels), Ibama's fines (its portal closed and moved to dados.gov.br), BNDES loans and Incra's settlements (their servers did not answer).

### Mining

Sources: ANM's royalties (`cfem`) and MapBiomas (`mapbiomas_mined`), both 2025.

- **Royalties measure what is declared**, so garimpos hardly appear in them. Oil and gas pay other royalties. ANM lists every payer: a municipality that is absent paid nothing. R$ 7.91 billion in 2,851 municipalities.
- **The garimpo area includes legal and illegal sites.** The image does not tell them apart, and the texts never call a place illegal.
- **The garimpo lens is per area**, the royalties lens per resident.

### Defence and borders

Sources: IBGE's border strip of 2024 (`ibge_border`) and a list of the Ministry of Defence (`military_units`).

- **588 municipalities have land in the strip, 120 touch the line, 33 are twin cities.** IBGE's file also has the two lagoons of Rio Grande do Sul, which are not municipalities.
- **The list of military units is partial, and every text says so.** It has the 218 units that took part in a sports programme in 2020. No complete official list with places was found, nor one of border posts. None on the list is never written
  as none in the town.
- **The lens has one category per municipality.** A twin city stays a twin city when it also has a unit; its panel shows both.

### Projected climate

Source: WorldClim's CMIP6 layers, 10 arc-minutes (`worldclim_future`): 24 models, 2041–2060 against 1970–2000.

- **One scenario, SSP2-4.5**, the middle one. The screens say "projection", never "forecast".
- **Each figure is the median of the models' changes.** The models practically agree on heat. On rain many do not, so the panel gives the share of them that agree on its sign, and calls it uncertain under two thirds.
- **The driest three months are left out where they already have under 30 mm**: a percentage of almost nothing says nothing.
- **Places follow the climate normals**: seats for municipalities and cities, the mean of the hexes for states and Brazil.
- **AdaptaBrasil was not used.** Its public interface gives risk indices from 0 to 1, not degrees, days or millimetres.

### Climate

Source: WorldClim 2.1, 5 arc-minute normals for 1970–2000 (`worldclim`). WorldClim interpolates weather stations with satellite data and elevation.

- **Two lenses, mean temperature and yearly rain.** Panels add the average daily high of the hottest month and the average daily low of the coldest. The length
  of the dry season is not shown: a yearly total hides it.
- **A hex is the mean of its pixels** (about seven, 9 km wide), so it covers land where nobody lives. Climate belongs to the ground, not to residents.
- **A municipality has the climate of its seat, and a city that of its main municipality's seat.** An average over a municipality the size of a country would
  describe no place in it. So a panel can differ from the hex under it.
- **States and Brazil use the mean of their land hexes.** This is one exception to "totals never add up hexes": a climate is not a total, and hexes have equal area.
- **The period ends in 2000.** Today is warmer, and the screens say so. Estimates are weakest where stations are few (the Amazon) and on narrow ranges.
- **Coastal towns and hexes without a pixel** take the nearest one within 30 km. None is left without a value.

### Wonders and landmarks

**All 64 are real places; what counts as a wonder is our choice**, because no official ranking was found. 52 follow a stated
rule (`RULES` in `pipeline/build/wonders.py`). Twelve are an editorial pick, marked as such on screen.

- **Nine of the twelve are federally listed heritage** and carry their Iphan code. Iphan's register has about 4,300 listings,
  mostly single buildings, and no order of importance, so it can confirm a pick but not make it.
- **Sirius, the Alcântara launch centre and the Aparecida sanctuary are not listed and stay on purpose**: they stand for
  science, space and religion, which a heritage register does not cover.
- **Positions stay from Wikidata.** Iphan's points are all under 0.5 km away. Two (Forte Príncipe da Beira, Elevador Lacerda)
  sit on a hex edge, where 20 m would move them to the neighbouring hex and gain nothing.
- **Weak spots:** the UNESCO list came through Wikidata and was not compared with UNESCO's own page; park visits are ICMBio
  figures quoted by the press.

### Air routes
Domestic passengers of 2025 between two cities, both directions added (ANAC, `traffic_2025.csv`); airports of one city count together.
- **Flight legs, not journeys:** a passenger who changes planes counts on each leg. The map says so in the tooltip, the legend and the panels.
- 0.1% of the passengers stayed aboard a flight that stopped on the way. ANAC files them under the two ends, with no departure: three routes therefore read "only
  flights with a stop".
- Left out: trips between airports of one city, places without coordinates and pairs under 1,000 passengers a year, 0.3% in all. International flights are not in it.
- Check: 101.2 million paying passengers, ANAC's figure for 2025. The map counts the free seats too (103.3 million).

### Reservoirs
Level of the day from ONS, for 158 reservoirs; 19 more, among them Billings and Guarapiranga, have no coordinates in ONS's register.
- **A percentage only for the 64 that store water.** Run-of-river plants hold their level, so their useful volume says little: they show metres only.
- 0% is the lowest operating level, not an empty lake. The gauge stops at its rim but the number is the published one: São Roque was at 103%, Samuel at −7%.
- The date is always shown: this is a snapshot of the day of the download, not live. Recent days may be revised. Run `fetch ons_reservoirs` for a new one.
- Check: ANA's bulletin of 3 December 2026 gives the same figures for Furnas, Três Marias, Sobradinho and Serra da Mesa.

### Disasters
Records that municipalities sent to Civil Defence, 1991 to 2025 (Atlas Digital de Desastres, MIDR).
- **A municipality missing from the file (314) has no record; that is not proof of no disaster.** Counts are 0, and the panel reads "no record in the Atlas".
- **Brumadinho 2019 is not in the Atlas** (270 deaths by the official count). The legend, the Almanac and the panels of the town and of Minas Gerais say so; nothing was added by hand.
- One event that hit several municipalities has one record in each, so records are never called "disasters" in a count.
- The map marks records with 10 deaths or 10,000 people out of their homes ("desalojados" + "desabrigados"): 198. Everything else is only in the sums.
- "Drought years" counts years with a record, which depends on asking for recognition. It is not a measure of rain, and state borders show in it.
- Some figures are doubtful (64 deaths in a drought in Milagres, Bahia, 2013). They are shown as published.
- Check: Mato Grosso do Sul has 2,184 records, 79 municipalities, 46 deaths and 37,806 people displaced, as published from the Atlas.

### Federal works
Works ("Obra") that Obrasgov.br lists as stalled (838) or unfinished (1,446) on 24 December 2026.
- **Never "all stalled works in Brazil":** in April 2025 the audit court (TCU) counted 11,469 stalled federal works across other systems.
- **Bad places.** Hundreds of records share a default point in the centre of their state capital. A point is used only inside the work's own state and when it is not such
  a default (three or more works on one spot of a capital, or a work there that names another town); road contracts in a capital are dropped too. Otherwise
  the town at the end of the name is used and marked approximate. The rest, 258, count in the state only.
- **No money totals.** 540 of the stalled works carry R$ 0.01. Values under R$ 1,000 or from R$ 1 billion up are null.
- "Stalled since" is the day the system recorded it: 521 records share one day of 2023. It is worded that way.
- Works under way and past their planned end appear as counts in the panels, not on the map.
- **No people:** the download keeps a fixed list of fields, a name with a taxpayer number in it is dropped, and `check` looks for the pattern.

**All four are map layers, not lenses:** they are places, flows and events. They start off, and their files (150 kB compressed in all) load only when used.

### Elections

Sources: TSE's open data. `tse`: the 2026 presidential runoff and the governors elected. `tse_votes`: every other office of 2026 by candidate and
party, and the mayors and councils elected since 2024.

- **Everybody elected is listed; of the others, only the most voted in each place.** There were about 19,500 candidates for deputy and 413,000 for
  council. Each cut list says what share the rest add up to.
- **The Explorer and the president lens use the runoff.** The first round is in the panels.
- **One file per state** (`votes-<uf>.json`, at most 294 kB gzip), loaded when a panel of that state opens. The builder adds up cities of several
  municipalities, because cut lists cannot be added up in the browser.
- **A city in more than one state** adds up only the president and the parties for federal deputy: each state has its own candidates for the rest.
- **For deputies, a vote for the party counts for it and for no candidate.** Shares are of all valid votes, both kinds.
- **The governor and deputy lenses paint the leading party of the hex's main municipality,** paler where its share is smaller (full colour from 60%),
  because the median leader for federal deputy has 36%. Adding votes per hex would need a column per party. The governor lens uses the
  deciding round. It shows who led in the place, not who won the state.
- **Party colours only tell the parties apart** without full colour vision (a test measures it); they are not the official ones.
- **Votes of refused candidacies under appeal are left out,** as TSE's open data does. On 24 December 2026, 110 of the 114 races for governor,
  senator and deputy matched TSE's results site for every candidate and party. The other four (deputies in MS, twice, RR and MG) differ by one candidacy each, whose
  status differs between TSE's two systems; the open data is followed.
- **The president lens shows the share, not just the leader:** its middle is exactly 50%, so hue says who led and strength by how much.
  Neither end is "good". The ends are the blue and orange of the growth lens, readable without colour vision.
- **Shares are of valid votes**, as TSE reports them. Blank and spoiled ballots are shown apart, and count in turnout.
- **Brazil and the states use TSE's totals.** Brazil's includes voters abroad, who are in no municipality; Mato Grosso's includes 5101837.
  On 24 December 2026 all 28 totals matched TSE's results site (`resultados.tse.jus.br`).
- **TSE has its own municipality codes.** Names are matched within the state; 14 spellings are in `ALIASES`
  (`pipeline/sources/tse.py`), and an unknown name stops the build. `tse_votes` reuses the match.
- **The mayor is the last one elected**, by-elections included. The file does not follow resignations, deaths or later rulings, so the
  panels never say "current mayor". 13 municipalities that elect one have nobody elected in the file; Brasília and Fernando de Noronha elect none.
- **The candidate register holds document numbers, e-mails and birth dates.** The download keeps six columns of the candidates for governor
  and writes nothing else to disk.
- After the next election, change `YEAR`, `MAYOR_YEAR` and `RUNOFF` (source), `CANDIDATES` and `PARTIES` (`yields.py`), the `pres_*` keys and the lens text.

## Site

**A fork, with its own look.** The source and its hand-coded art are MIT; a rewrite would have rebuilt some 25,000
lines. The interface follows `design-system/` (rules in its README), whose build writes the site's tokens. **No server, framework or bundler**, so any static host works.

**The browser computes lens values** from municipal columns and weights. That keeps one set of numbers for panels and map,
and makes any column mappable.

**Every ornament, icon and portrait is our own drawing, and the fonts are free** (Petrona and Figtree, SIL Open Font License, served
from `web/css/fonts/` with their licences). The site is public: nothing may be copied from a game, and no portrait may resemble a real person.

**What was opened from the map sits on the left, over the minimap**: city, state, municipality, City View and Brazil in 2027. The
advisors dock on the right, so a list of cities and the panel of one can be open together. The legend stays at the bottom right.
Extension buttons are rings at the top left, and lines of the menu on phones.

**On a touch screen only the map zooms.** The page itself never does: on iOS a zoomed page leaves no way back from the map. A tap
may stray 12 px and counts where the finger landed. In the far view it selects the state, never an undrawn city hex two pixels
wide; the city's banner opens the city. Panels on phones are sheets with three stops (`web/js/ui/sheet.js`).

**The data's licences are mostly unverified.** `SOURCES.md` marks which were read. On 25 December 2026
the owner chose to publish the site, free, on GitHub Pages, with every source kept. That includes WorldClim, whose terms bar redistribution without
permission and do not say whether derived values count; no permission has been asked. If WorldClim objects, remove the source, its four columns and the
lenses `temperature` and `rain`. Settle every licence again before selling anything.

**Not verified:** real phones, Firefox, Safari and screen readers.
