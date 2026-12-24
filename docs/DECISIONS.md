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
lens uses area. A hex with almost no residents has no value in people lenses and is drawn grey.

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
IBGE's own rows, because municipal sums miss large lagoons and withheld cells. The state-only crimes below come from the state rows.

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

## Site

**A fork, with the original's look.** The source and its hand-coded art are MIT; a rewrite would have rebuilt some 25,000
lines. **No server, framework or bundler**, so any static host works.

**The browser computes lens values** from municipal columns and weights. That keeps one set of numbers for panels and map,
and makes any column mappable.

**The data's licences are mostly unverified.** `SOURCES.md` marks which were read. The owner chose to leave this for later;
settle it before publishing.

**Not verified:** real phones, Firefox, Safari and screen readers.
