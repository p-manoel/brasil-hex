# Track 5: domain rules and data schema for the Brazil map

2026-12-23. Labels: **V** = computed or fetched by me today; **D** = the publisher says so; **T1/T2/T4** = taken from reports 1, 2, 4; **U** = unverified. "Test grid" = my own 15,759 land hexes (R 14.43 km, spherical Albers), used only to tune rules. T4's EPSG:10857 grid (15,697 land hexes) is the one to build.
SCRATCH = `<temporary folder, deleted>`. Scripts: `SCRATCH/tools/domain/`. Data: `SCRATCH/domain/`.

## 0. Decisions

| # | Topic | Decision |
|---|---|---|
| 1 | Yields | Six, all raw and additive per municipality. Five have usable data now. Faith needs one 3.7 GB offline pass (CNEFE), with a tested but weak fallback |
| 2 | US formulas | Four of five fail or mislead in Brazil. Only Gold and Production carry over, and Gold needs a warning flag |
| 3 | Per-hex yields | Not shipped as facts. Defined as an apportionment that conserves municipal totals; computed in the browser from the weights table; labelled "estimated" |
| 4 | Banner unit | **467 REGIC 2018 cities**, not 510 immediate regions (section 3) |
| 5 | Districts | 17 types from CEMPRE 2024. Every CNAE division maps once and the sum equals the national total |
| 6 | Relief | Hills: p95-p5 elevation range >=180 m. Mountains: >=600 m, or max >=2,000 m. The US thresholds give 86 mountain hexes; these give 215 |
| 7 | World Heritage | 26 Brazilian sites (16 cultural, 9 natural, 1 mixed), including Teatros da Amazônia, added July 2026 |
| 8 | Schema | Extends the reference contracts. New: municipality columns, weights, biome, provenance per column, `ruleset` |

**Conflict to reconcile:** T4 section 1.6 recommends 510 immediate regions as cities. Section 3 gives the case against.

### Variables the design cannot live without
| Variable | Source | Used by |
|---|---|---|
| Population, area 2022 | SIDRA 4714 | everything |
| Workers by CNAE section, residence | SIDRA 10262 | Production, Culture, Workforce |
| GDP 2023; value added by sector 2021 | SIDRA 5938 | Gold, Food, leak flag |
| Jobs by CNAE division, workplace | SIDRA 9528 | Districts |
| Household income per head | SIDRA 10295 | shown next to Gold |
| City membership and tier | REGIC 2018 | banners |
| Municipal mesh, hex weights | IBGE malhas | everything |
| Elevation, biomes, MapBiomas | track 3 | terrain |

Important but replaceable: CAPES faculty (Science), PAM/PPM (resources), CNEFE (Faith, population weights), SIGA (energy), 10264 (informality). Optional: ICMBio visits, IPHAN, ANTAQ, ANAC, CFEM.

## 1. Terrain and features

### 1.1 Layers and precedence
Keep the reference's separate layers (water, relief, cover) and add **biome**. Evaluate in this order; the first match wins within a layer.

| Order | Layer | Rule | Values |
|---|---|---|---|
| 1 | water | Land share <50%: ocean, or `coast` if next to land or shallower than 200 m; inland water >=50%: `lake` | ocean, coast, lake |
| 2 | relief | Section 1.2 | flat, hills, mountains, peaks |
| 3 | biome | IBGE biome holding the largest share of the hex's land | 6 values. If none, take the nearest |
| 4 | cover | `urban` if MapBiomas class 24 >=30% of land; else the largest group in 1.3 | 13 values |
| 5 | features | Independent flags, several allowed (1.4) | bitmask |
| 6 | rivers | Hex-edge lines, as in the reference | edges |

Base terrain is **biome x relief**; cover and features sit on top. So a soy hex in Mato Grosso still reads as Cerrado.

### 1.2 Relief (V, ETOPO 2022 1 arc-minute, 15,759 hexes)
Hex mean elevation: median 250 m, p99 1,045 m, max 1,516 m. No hex reaches the reference's 2,300 m or 2,700 m means.

| Rule | Flat | Hills | Mountains |
|---|---|---|---|
| Reference (std >=85 / >=260) | 13,914 | 1,759 | 86, peaks 0 |
| **Chosen: range >=180 / range >=600 or max >=2,000** | **12,314** | **3,230** | **215, of which 9 peaks (max >=2,000 m)** |

- "Range" is p95 minus p5 inside the hex. It is more robust to one bad pixel than max minus min.
- I first tried a floor of 500 m mean elevation for mountains. It wrongly demoted the Serra do Mar behind Rio, Santos and Paranaguá, the Serra Geral and several ranges on the Venezuelan border, so I dropped it.
- The nine peaks: 2 in Neblina, 6 in the Itatiaia/Mantiqueira block, 1 in Caparaó.
- Hills by biome (measured with that floor, so a few of these hexes are now mountains): Mata Atlântica 51%, Caatinga 39%, Cerrado 29%, Pampa 16%, Amazônia 7%, Pantanal 5%.

| Place | Mean m | Range m | US rule | New rule |
|---|---|---|---|---|
| Itatiaia | 1,027 | 1,810 | mountains | peaks |
| Pico da Neblina | 778 | 1,714 | mountains | peaks |
| Teresópolis | 934 | 1,191 | mountains | mountains |
| Chapada Diamantina | 1,083 | 672 | hills | mountains |
| Aparados da Serra | 746 | 693 | hills | mountains |
| Serra do Cipó | 1,091 | 630 | hills | mountains |
| Chapada dos Veadeiros | 1,305 | 568 | hills | hills |
| Chapada dos Guimarães | 344 | 496 | hills | hills |
| São Paulo | 795 | 282 | flat | hills |
| Brasília | 1,068 | 173 | flat | flat |
| Manaus / Pantanal / Campanha | 34 / 94 / 141 | 52 / 7 / 33 | flat | flat |

**Plateau tag:** flat and mean >=800 m (338 hexes with the 180 m rule, Brasília included). Useful for art and tooltips, not a relief class.
**Risk:** thresholds depend on the DEM. SRTM 30 m will give a larger range than ETOPO at 1.8 km. Recalibrate by quantile (78.1% flat, 20.5% hills, 1.4% mountains), then re-check the table above.

### 1.3 Cover groups (MapBiomas Collection 11 class ids, V from its legend sheet)
| Cover | Class ids | Art |
|---|---|---|
| rainforest | 3 in Amazônia or Mata Atlântica | dense broadleaf |
| woods | 3 in other biomes (cerradão, mata seca, capão) | open trees |
| flooded_forest | 6 | várzea / igapó |
| savanna | 4, 7 | twisted trees; in Caatinga drawn as thorn scrub |
| mangrove | 5, 32, 84 | stilt roots |
| restinga | 49, 50, 23 | dunes and low scrub |
| grassland | 12, 77, 29 | Pampa green, Cerrado campo, rocky campo |
| wetland | 11 | Pantanal marsh |
| pasture | 15 | fenced grass |
| crops | 18, 19, 20, 35, 36, 39-41, 46-48, 62 | fields; the leading crop picks the texture |
| mosaic | 21 | small farms |
| plantation | 9 | eucalyptus / pine rows |
| urban | 24 (>=30%), 25, 30, 75, 91 | roofs, pits, panels |

Classes 0, 26, 31 and 33 (unobserved, water) leave the denominator. Classes 7, 62, 84 and 91 are marked beta by MapBiomas: group them, never show them alone. Mosaic ties break toward the more specific class. I did not sample the raster, so counts per cover class are unknown until track 3's download plan runs.

### 1.4 Feature flags
| Feature | Threshold (share of hex land) | Limits |
|---|---|---|
| Rainforest | 3 + 6 >=50% in Amazônia or Mata Atlântica | |
| Mata Atlântica remnant | 3 between 10% and 50% in Mata Atlântica | |
| Cerrado savanna | 4 + 7 + 12 >=40% in Cerrado | |
| Caatinga scrub | 4 >=40% in Caatinga | |
| Campos (Pampa) | 12 >=40% in Pampa | |
| Pantanal wetland | 11 >=20%, or biome = Pantanal and mean <=150 m | |
| Marsh | 11 >=20% elsewhere | |
| Mangrove | 5 >=5% and next to coast | narrow strips need a low bar |
| Floodplain | 6 + 7 + 11 >=15% and a major river edge, relief flat | |
| Dunes | 23 >=10% | Lençóis Maranhenses must pass |
| Deforested since 1985 | natural 1985 minus natural now >=25 points | from MapBiomas, labelled as change, not blame |

Percent thresholds are proposals. Only relief was tested on real hexes.

**Lakes, coast, rivers.** Lagoa dos Patos and Mirim: `lake`. Reservoirs: `lake` with `artificial = 1` (Sobradinho, Tucuruí, Itaipu, Balbina, Serra da Mesa). Amazon and Solimões are over 25 km wide only in places, so they stay rivers with a `navigable` flag, and Marajó's mouth is coast. Noronha and Trindade are insets (T4).

## 2. Yields

### 2.1 Why the US formulas do not transfer (V)
| Yield | US rule | What happens in Brazil |
|---|---|---|
| Food | agriculture workers | Petrolina 1st, Brasília 3rd, São Paulo 7th; Sorriso, the leading soy municipality, 94th because it is mechanised |
| Production | manufacturing + construction + mining | works |
| Gold | GDP | Maricá (197k people) is 4th nationally with R$134 bn, on oil accounting |
| Science | professional + information workers | 35% are lawyers and accountants; only 1% work in R&D |
| Culture | arts, entertainment, recreation | 31% work in gyms, but the ranking is sensible (Parintins has the top share) |
| Faith | none | needs a definition |

### 2.2 Formulas
All are absolute, per municipality `m`, summed to city, region, state, nation.

| Yield | Formula | Unit | Source, vintage | National | Fallback |
|---|---|---|---|---|---|
| **Food** | Value added of agriculture | R$ | SIDRA 5938 v513, **2021** (last published) | R$591.1 bn | PAM + PPM + aquaculture + PEVS value, 2025 |
| **Production** | Workers living here in CNAE B+C+D+E+F | people | SIDRA 10262, Censo 2022 | 17.23M | CEMPRE jobs, B-F |
| **Gold** | GDP | current R$ | SIDRA 5938 v37, **2023** | R$10.94 tn | 2021 |
| **Science** | Permanent faculty of graduate programmes, distinct people | people | CAPES 2024 | 78,961 in 341 municipalities | adults 25+ with a degree (10061), or CAPES programme count (1.8 MB file) |
| **Culture** | Workers living here in CNAE R | people | SIDRA 10262, 2022 | 862,564 | none needed |
| **Faith** | Places of worship | places | CNEFE 2022, species 8 | not computed | residents 10+ declaring any religion (9537): 159.9M, 90.7% |

Notes
- **Food.** Includes cattle, which crop statistics miss: São Félix do Xingu is 80th by value added and 578th by crop, egg and milk value. It also includes timber, cotton and flowers (Três Lagoas, Sapezal, Holambra), so the label is "farm output", never "calories". Rank correlation with the 2025 fallback is 0.86.
- **Production.** Residents rather than jobs, because it covers informal workers and has no suppressed cells. Commuter towns score higher than their factories justify; the Industrial district uses jobs, and the two are never subtracted (T2).
- **Science.** CAPES beats knowledge-sector jobs, which rank Barueri, Jaguariúna and Indaial (a distance-learning head office) near the top. Zeros are real: 226 of 467 cities have no graduate faculty. The source file holds names, document numbers and birth years: the ETL must keep only counts. Matching is by municipality name plus state; two keys failed ("SANT´ANA DO LIVRAMENTO", and one in Perugia, Italy). The faculty CSV is 51.8 MB (XLSX 20.0 MB).
- **Campus evidence.** In-person INEP enrolment (T2) belongs in City View beside Science. Exclude distance learning.
- **Culture.** Always show the split: about 46% arts and heritage, 54% sport, gyms and betting. Census microdata would allow divisions 90 + 91 + 59; that is a later upgrade.

### 2.3 Presentation rules
1. Show the level and the intensity (per 1,000 residents or % of workers). Never level alone.
2. Intensity rankings need a population floor: 50,000 by default. Below it, show the value without a rank.
3. Every number carries its year. Never divide values from different years, except GDP per head 2023 over Censo 2022 population, which must say so.
4. **Gold leak flag.** GDP measures where output is booked, not what residents earn.
   `leak = (GDP / (mean income per head x residents x 12)) / national ratio`, national ratio 2.755. Flag at >=2.5.
   180 municipalities are flagged, holding 10.5% of GDP. Reason from 2021 value-added shares: farming >=40% (72), industry or oil >=50% (74), else head offices and logistics (34, e.g. Osasco, Barueri, Cajamar).
5. Brazil-wide, 32.7% of workers do not contribute to social security. Show this rate next to Production, Workforce and Gold. Among places of 50,000+ it runs from 13% (Tubarão, Bento Gonçalves, Jaraguá do Sul) to 74% (Capitão Poço PA).
6. 6.7% of workers have ill-defined activity. Keep the slice visible.

### 2.4 Faith: meaning and limits
- **Counts buildings used for worship, of any tradition, equally.** A cathedral, a storefront church, a terreiro, a synagogue and a mosque each count one, if the census address file recorded them.
- It does **not** measure belief, attendance, morality, or which religion is better or larger.
- People without religion (16.4M aged 10+) are never shown as a gap or a deficit.
- Bias to disclose: traditions with many small temples count more than those with few large ones; worship held at home, common in Afro-Brazilian and Indigenous traditions, is undercounted.
- Sample from ten municipal files (V), places and rate per 10,000 residents: Parauapebas 997 (37), Altamira 538 (43), Foz do Iguaçu 450 (16), São Carlos 405 (16), Juazeiro do Norte 337 (12), Ouro Preto 209 (28), Sorriso 166 (15), Balneário Camboriú 158 (11), Aparecida 60 (18), Serra da Saudade 5 (60).
- So Aparecida and Juazeiro do Norte do not stand out as pilgrimage centres. The **Santuário district** does that job, from religious-organisation jobs: Aparecida has 77.5 per 1,000 residents; the next municipality has 12.3.
- The fallback mostly copies population (82-100% everywhere), so use it only if the CNEFE pass is dropped.
- Religion composition is an optional lens with all ten SIDRA categories and no ranking by default.
- **MVP advice:** ship five yields plus the religion lens first; add Faith after the CNEFE pass. That pass (27 state zips, ~3.7 GB, `https://ftp.ibge.gov.br/Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/CSV/UF/`) also gives dwellings per hex, schools and health posts, so it is worth doing once.

### 2.5 Test results (V)
Rank among 5,570 in brackets. GDP per head = 2023 GDP / 2022 residents. Income = mean household income per head x 12.

| Municipality | Residents | Food R$M 2021 | Production | Gold R$bn 2023 | Science | Culture | GDP/head | Income/head | Leak | Not insured |
|---|---|---|---|---|---|---|---|---|---|---|
| São Paulo | 11,451,999 | 62 (2213) | 831,857 (1) | 1,066.8 (1) | 6,725 (1) | 93,824 (1) | 93,156 | 32,560 | 1.0 | 26% |
| Rio de Janeiro | 6,211,223 | 111 (1293) | 336,217 (2) | 418.5 (2) | 6,377 (2) | 52,275 (2) | 67,372 | 30,184 | 0.8 | 30% |
| Brasília | 2,817,381 | 2,287 (13) | 148,655 (8) | 365.7 (3) | 2,139 (7) | 18,734 (4) | 129,790 | 35,990 | 1.3 | 26% |
| Manaus | 2,063,689 | 201 (653) | 165,719 (5) | 127.6 (6) | 1,054 (17) | 6,851 (13) | 61,855 | 15,416 | 1.5 | 40% |
| Campinas | 1,139,047 | 170 (821) | 103,590 (11) | 92.0 (11) | 1,922 (8) | 7,746 (12) | 80,741 | 32,143 | 0.9 | 22% |
| São Carlos | 254,857 | 171 (818) | 29,889 (93) | 18.4 (93) | 1,222 (16) | 1,280 (97) | 72,146 | 27,375 | 1.0 | 21% |
| Sorriso | 110,635 | 4,271 (2) | 12,299 (261) | 13.7 (129) | 0 | 444 (278) | 124,271 | 26,101 | 1.7 | 24% |
| Parauapebas | 267,836 | 238 (533) | 31,419 (85) | 26.4 (57) | 6 (339) | 774 (165) | 98,646 | 15,863 | 2.3 | 32% |
| Aparecida | 32,569 | 3 (5418) | 2,556 (1093) | 1.4 (962) | 0 | 110 (837) | 42,055 | 17,625 | 0.9 | 34% |
| Juazeiro do Norte | 286,120 | 32 (3280) | 23,457 (125) | 6.5 (257) | 98 (115) | 1,313 (95) | 22,569 | 12,263 | 0.7 | 47% |
| Altamira | 126,279 | 430 (231) | 8,361 (403) | 3.9 (395) | 19 (243) | 357 (348) | 30,788 | 14,943 | 0.8 | 48% |
| Foz do Iguaçu | 285,415 | 121 (1192) | 22,553 (134) | 17.0 (100) | 248 (61) | 1,516 (78) | 59,469 | 22,929 | 1.0 | 29% |
| Itaipulândia | 11,485 | 149 (964) | 1,682 (1536) | 0.6 (1835) | 0 | 55 (1406) | 49,349 | 18,667 | 1.0 | 22% |
| Ouro Preto | 74,821 | 31 (3352) | 9,291 (359) | 6.8 (247) | 433 (40) | 464 (268) | 90,427 | 19,337 | 1.7 | 23% |
| Balneário Camboriú | 139,155 | 23 (3787) | 12,297 (262) | 9.0 (193) | 0 | 1,501 (80) | 64,708 | 43,006 | 0.5 | 21% |
| Serra da Saudade | 833 | 8 (4909) | 29 (5568) | 0.03 (5569) | 0 | 5 (4297) | 30,687 | 16,943 | 0.7 | 5% |
| *Maricá* | 197,277 | 17 (4197) | 15,050 (215) | 134.1 (4) | 0 | 878 (156) | 679,714 | 20,496 | **12.1** | 34% |
| *São Félix do Xingu* | 65,418 | 880 (80) | 3,408 (872) | 2.4 (619) | 0 | 15 (3000) | 35,954 | 11,769 | 1.1 | 65% |

Reading: rankings look right except Gold at Maricá, which the flag catches. **Parauapebas is not flagged (2.3 < 2.5)** although GDP per head is six times income: lower the threshold to 2.0 if the mining case matters to you. Brasília's farm rank is real; the federal district is large and rural at its edges.

### 2.6 Per-hex yields
The reference has none. Recommendation: do not store them, but define them now, because v2 needs tiles that produce something.

`Y(h) = sum over m of Y(m) x w(m,h)`, with `sum over h of w(m,h) = 1`, so national and state totals are conserved exactly.

| Yield | Weight | MVP stand-in |
|---|---|---|
| Food | farm area (classes 15, 18-21, 35, 36, 39-41, 46-48, 62) of m inside h | area weight |
| Production, Gold, Science, Culture, Faith | dwellings of m inside h (CNEFE points or IBGE 1 km grid) | area weight |

- 3,246 municipalities are smaller than one hex (541 km²), and 1,928 are smaller than half of one. For them the split hardly matters. For Altamira (159,533 km²) area weighting is badly wrong, so do not show per-hex people-based values until dwelling weights exist.
- Every tooltip built this way says "estimated by apportionment".
- Rounded game values ("+3 food") belong to the v2 ruleset, not to the data.

## 3. Cities

### 3.1 Which places get a banner
**Rule:** a REGIC 2018 city (population arrangement, or a single municipality) gets a banner if its REGIC tier is 1A to 3B, or it has >=100,000 residents. Result: **467 cities, 70.3% of residents** (V).

| | REGIC cities (chosen) | 510 immediate regions |
|---|---|---|
| What it is | commuting-linked urban area, close to the US metro definition | a partition of all territory into service areas |
| Main city's share of the unit's population | 100% | **median 45%; under half in 291 of 510** |
| Median / largest area | 1,270 / 159,533 km² | 6,894 / 294,454 km² |
| Hierarchy tier | official, attached to the unit | none; must be borrowed |
| Covers the country | no, 70.3% of people | yes |
| Yields labelled "Tefé" mean | Tefé | 9 municipalities over 239,000 km² |

A banner with a city's name should report that city. The partition advantage is real but not needed: state and national totals come from municipalities. Keep the immediate region as a field on each municipality ("served by") and as an Explorer level. 38 REGIC cities cross region borders, so the two do not nest.
REGIC is 2018; its arrangements rest on the 2010 census (T2). A new edition would change membership.
**If the coordinator prefers 510:** nothing breaks. `City.members` changes, tiers come from the main municipality, and district LQs will shift toward farming.

### 3.2 Tiers
| Tier | REGIC class | Banners | Zoom |
|---|---|---|---|
| 1 | Metrópole (1A 1, 1B 2, 1C 12) | 15 | always |
| 2 | Capital Regional (2A 9, 2B 24, 2C 64) | 97 | country |
| 3 | Centro Sub-Regional (3A 96, 3B 256) | 352 | region |
| 4 | by population only: Bragança (4A), Breves (4B), Cametá (5) | 3 | region |

State capitals always win label collisions and carry a star. Distance to the nearest banner: median 49 km, p75 73 km, p1 14 km, so a few pairs share neighbouring hexes; the higher tier keeps the label.
City seats: `GT2024_centros.xlsx` (IBGE, 819 KB) has coordinates and class for 5,570 municipalities.

### 3.3 All 5,571 municipalities stay reachable
- Search, Explorer row, own panel with the same yields, "part of city X" and "served by region Y".
- Click a hex: list every municipality in it with its share. One hex can hold up to 16 (T4).
- Aparecida sits inside the Guaratinguetá arrangement and Balneário Camboriú inside Itajaí - Balneário Camboriú. Their own panels must exist, and the city banner must list them by name.
- **Boa Esperança do Norte (5101837):** a record with `status: "post_census"`, all values null, parents Sorriso and Nova Ubiratã. It adds nothing to totals.
- Footprint: hexes where >=4 of 7 samples fall in member municipalities, plus the seat hex (reference rule).

## 4. Districts

### 4.1 CNAE map (87 divisions, each job counted once; the LQ base excludes class 84.22)
| Id | pt-BR name | English | CNAE | Jobs 2024 |
|---|---|---|---|---|
| campus | Polo Científico | Campus | 62, 63, 72, 85.3 | 2.02M |
| industry | Polo Industrial | Industrial zone | 10-33 | 8.74M |
| commerce | Centro Comercial | Market | 45, 46, 47 | 13.69M |
| business | Centro de Negócios | Business centre | 64-66, 69-71, 73-75, 77, 78, 80-82 | 11.30M |
| logistics | Polo Logístico | Logistics hub | 49, 52 except 52.3 and 52.4, 53 | 2.98M |
| harbor | Porto | Harbor | 50, 52.3 | 0.129M |
| airfield | Aeroporto | Airfield | 51, 52.4 | 0.113M |
| culture | Quarteirão Cultural | Arts quarter | 58-60, 90, 91 | 0.349M |
| leisure | Polo de Turismo e Lazer | Leisure | 55, 56, 79, 92, 93 | 3.29M |
| sanctuary | Santuário | Sanctuary | 94.91 | 0.291M |
| garrison | Quartel | Garrison | 84.22 replaced by Censo military residents | 0.437M |
| civic | Centro Cívico | Civic centre | 84 except 84.22, 94 except 94.91, 99 | 9.04M |
| health * | Polo de Saúde | Health hub | 86-88 | 5.03M |
| agro * | Agropolo | Agro hub | 01-03 | 1.30M |
| mine * | Distrito Minerador | Mining | 05-09 | 0.294M |
| utilities * | Energia e Redes | Energy and networks | 35-39, 61 | 0.988M |
| homes | Bairros | Neighbourhoods | 41-43, 68, 85 except 85.3, 95-97 | 8.05M |

\* added for Brazil. The jobs add up to CEMPRE's 68.04M (V).

By section, for a coarse version: A agro; B mine; C industry; D, E utilities; F, L, T homes; G commerce; H logistics; I, R leisure; J campus; K, M, N business; O, S, U civic; P homes; Q health. Division-level splits are better for H, J, M, P, R and S.

### 4.2 Rule
`LQ = (city jobs in district / city jobs) / (national share)`
1. Qualifies if LQ >=1.25, jobs >=500, and share >=1%. Commerce, health and civic serve residents everywhere, so they need LQ >=1.5.
2. Or as a speciality: LQ >=3, jobs >=300, share >=0.5% (not for commerce, health, civic).
3. Harbor also needs a coast or navigable-river hex and an ANTAQ-listed port. Airfield needs an ANAC public aerodrome.
4. Garrison: >=500 resident military and share >=2x national (0.592% of workers). CEMPRE cannot be used: 277k of 437k defence jobs are booked in Brasília.
5. Rank by jobs above the national norm, `jobs - jobs/LQ`. Ties: higher LQ, then table order. **Keep at most 4.** The first gives the city badge.
6. Homes are always drawn and never ranked. State capitals always get a civic seat marker, even without the district.
7. No district: show "Economia diversificada", which is a finding, not a gap.

### 4.3 Suppression (V, as asked by the coordinator)
| Level | Suppressed cells | Jobs hidden nationally |
|---|---|---|
| Sections | 14.8% | 0.22% |
| Divisions | 23.8% | 2.2% |

Within the 467 banner cities 0.73% of jobs are hidden: median 1.3%, p95 7.0%, worst 26.9%. **Division level is safe for banner cities.** It is not safe for all municipalities: the median one hides 9.3% and 2,641 hide over 10%. Compute districts for cities only, and mark any city above 10% as "lower bound". Worst divisions: petroleum refining 66%, remediation 57%, sewage 38%, non-metal mining 33%. An "X" is unknown, not zero.

### 4.4 Results for 467 cities (V)
Districts per city: 0 in 12, 1 in 156, 2 in 184, 3 in 95, 4 in 20. Appearances: industry 200, agro 121, logistics 102, commerce 101, civic 70, garrison 52, campus 52, health 51, leisure 50, utilities 34, mine 21, harbor 17, business 12, airfield 2, sanctuary 2, culture 2.

| City | Districts (LQ) |
|---|---|
| São Paulo | business, campus |
| Rio de Janeiro | business, leisure, culture 2.4, garrison 3.5 |
| Brasília | business, health, campus, garrison 3.3 |
| Manaus | industry, harbor 4.6, garrison |
| Campinas | campus 1.9, logistics 1.4, airfield 6.1, utilities 1.5 |
| São Carlos | industry 1.6, campus 2.0, agro 1.7 |
| Sorriso | business 1.7, agro 1.9, logistics 1.3 |
| Parauapebas | mine 21 |
| Guaratinguetá (with Aparecida) | leisure, sanctuary 10.8, garrison 4 |
| Ouro Preto | mine 37, leisure, campus 2.3 |
| Foz do Iguaçu | leisure 3.1, logistics, utilities |
| Macaé | mine 26, harbor 22 |
| Itajaí - Balneário Camboriú | logistics, leisure, harbor 4.6 |
| Altamira | civic, utilities, garrison |
| Juazeiro do Norte, Belo Horizonte, Cuiabá | none: diversified |

These ran before the ANTAQ and ANAC checks in rule 3. Brasília does not show "civic" in its top 4; rule 6 still gives it the seat marker. **Culture at 2 cities is too rare to be a useful type:** if the art budget is tight, merge it into leisure.

## 5. Resources and improvements
A municipality or hex earns an icon if it is large nationally. Crop rule: **share of national output >= the listed cut**, icon placed on the municipality's hex with the most of that crop's MapBiomas class (or its seat).

| Resource | Class | Metric, source | Cut | Icons (V) | Output covered | Leader |
|---|---|---|---|---|---|---|
| Soja | bonus | t, PAM 2025 | 0.5% | 31 | 24% | São Desidério |
| Milho | bonus | t | 0.5% | 37 | 35% | Sorriso |
| Cana | bonus | t | 0.5% | 20 | 14% | Uberaba |
| Arroz | bonus | t | 1% | 21 | | Uruguaiana |
| Mandioca | bonus | t | 0.5% | 30 | 26% | Acará |
| Trigo | bonus | t | 0.5% | 37 | 27% | Palmeira das Missões |
| Gado | bonus | head, PPM 2025 | top 40 | 40 | | São Félix do Xingu, 2.73M |
| Suínos / Aves | bonus | head | 0.5% | 19 / 14 | 16% / 10% | Toledo / Santa Maria de Jetibá |
| Café arábica | luxury | t | 0.5% | 48 | 38% | Patrocínio |
| Café canéfora | luxury | t | 1% | 34 | | Rio Bananal |
| Cacau | luxury | t | 1% | 27 | | Medicilândia |
| Laranja | luxury | t | 1% | 25 | | Casa Branca |
| Algodão | luxury | t | 1% | 26 | | Sapezal |
| Uva / Maçã | luxury | t | 1% | 20 / 14 | | Petrolina / São Joaquim |
| Açaí / Pimenta | luxury | t | 1% | 18 / 25 | | Igarapé-Miri / São Mateus |
| Fumo | luxury | t | 1% | 25 | | Canguçu |
| Búfalos | luxury | head | 1% | 16 | | Chaves (Marajó) |
| Hidrelétrica | strategic | MW per hex, SIGA | >=250 | 68 hexes | 90% of UHE | Belo Monte 11,233 |
| Eólica | strategic | MW per hex | >=300 | 46 hexes | 65% | Morro do Chapéu |
| Solar | strategic | MW per hex | >=300 | 21 hexes | 60% | Janaúba |
| Termelétrica fóssil | strategic | MW per plant | >=500 | 16 plants incl. biomass | | GNA II 1,673 |
| Biomassa | strategic | MW per hex | >=100 | 39 hexes | | |
| Nuclear | strategic | all | all | 2 units, 1 hex | | Angra |
| Ferro, nióbio, bauxita, ouro, cobre, níquel, manganês, lítio | strategic | royalty value by municipality and substance, ANM CFEM | 1% of that substance | not tested | | |
| Petróleo e gás | strategic | output by field, ANP; coastal hex or offshore hex | 1% | not tested | | |

- ~700 icons is too many at once. Show strategic and luxury by default, bonus on zoom.
- Itaipu counts at 7,000 MW, the Brazilian half, because that is what SIGA records.
- 403 of 22,857 operating plants have missing or out-of-range coordinates: fall back to the municipality seat.
- Offshore oil belongs to a hex, not to a city: do not credit Maricá with an oil field icon on land.

**Improvements** are drawn from facts: farm (crop class >=25% of the hex), pasture (class 15 >=40%), plantation (perennials or class 9 >=15%), mine (class 30 >=1% or a CFEM mine), wind farm and solar park (as above), dam (SIGA UHE), lumber (PEVS timber).

## 6. Natural wonders, world wonders, landmarks
Coordinates are longitude, latitude from Wikidata (CC0), fetched today, except where noted. Check each against the official polygon before release.

### 6.1 Natural wonders: max 20
**N1.** Every natural or mixed UNESCO World Heritage site (10).

| WHC id | Site | Coordinates |
|---|---|---|
| 355 | Iguaçu | -54.4367, -25.6953 |
| 1035 | Chapada dos Veadeiros and Emas | -47.41, -13.97 and -52.91, -18.12 |
| 1611 | Lençóis Maranhenses | -43.1333, -2.4833 |
| 1747 | Peruaçu canyon | -44.2239, -15.1111 |
| 998 | Central Amazon | -62.0083, -2.3333 |
| 1000 | Noronha and Rocas (inset) | -32.4251, -3.8579 |
| 999 | Pantanal | -57.50, -17.40 |
| 892 | Discovery Coast | -39.25, -16.50 |
| 893 | Atlantic Forest, Southeast | -48.00, -24.1667 |
| 1308 | Paraty and Ilha Grande (mixed) | -44.6854, -23.0186 |

**N2.** The most visited federal units not already listed, up to 6. 2025: APA da Baleia Franca is the most visited unit of any kind; Tijuca >4.9M, Iguaçu 2.2M, Jericoacoara >1.3M, Monumento Natural do Rio São Francisco 1.17M (press reports quoting ICMBio, not the raw data). Coordinates: Baleia Franca -48.6703, -28.24; Tijuca -43.2778, -22.9594; Jericoacoara -40.50, -2.8167; Rio São Francisco -38.0034, -9.5147. **Problem: I found per-unit figures only in ICMBio's Power BI panel.** If track 3 has no file, freeze a hand-entered table with its citation.

**N3.** Physical extremes, one each: highest peak, Pico da Neblina (-66.0054, 0.8055; 2,994 m in Wikidata); Pico da Bandeira (-41.7963, -20.4352; 2,891 m); tepui, Monte Roraima (-60.7642, 5.1419; 2,810 m); waterfall, Cachoeira da Fumaça (-41.4551, -12.6006; 340 m); river confluence, Encontro das Águas (-59.9047, -3.1367); cave, Toca da Boa Vista (-40.8597, -10.1625; "longest" is U). The first four superlatives come from Wikidata and memory: confirm with IBGE.

### 6.2 World wonders: max 40
**W1.** The 16 cultural UNESCO sites.

| Id | Site | Coordinates | | Id | Site | Coordinates |
|---|---|---|---|---|---|---|
| 124 | Ouro Preto | -43.5036, -20.3858 | | 993 | Goiás | -50.1334, -15.9333 |
| 189 | Olinda | -34.8450, -8.0133 | | 1100 | Rio landscapes | -43.2914, -22.9478 |
| 275 | São Miguel das Missões | -54.5559, -28.5491 | | 1272 | São Francisco Square, São Cristóvão | -37.2056, -11.0136 |
| 309 | Salvador | -38.5000, -12.9667 | | 1493 | Pampulha | -43.9736, -19.8519 |
| 334 | Bom Jesus, Congonhas | -43.8607, -20.5078 | | 1548 | Cais do Valongo | -43.1874, -22.8971 |
| 445 | Brasília | -47.8828, -15.7939 | | 1620 | Sítio Burle Marx | -43.5447, -23.0239 |
| 606 | Serra da Capivara | -42.5500, -8.6667 | | 1774 | Teatro Amazonas | -60.0234, -3.1303 |
| 821 | São Luís | -44.3058, -2.5277 | | 1774 | Theatro da Paz | -48.4938, -1.4530 |
| 890 | Diamantina | -43.6000, -18.2333 | | | | |

Use the São Miguel point for 275: Wikidata's main point lies in Argentina.

**W2.** Universities: the 12 institutions with most permanent graduate faculty, at most 2 per city (reference rule adapted). By municipality the leaders are São Paulo 6,725, Rio 6,377, Belo Horizonte 2,689, Porto Alegre 2,469, Curitiba 2,273, Recife 2,222, Brasília 2,139, Campinas 1,922. The institution-level list was not computed.
**W3.** Works chosen by a number: the 3 largest hydro plants, Belo Monte (-51.775, -3.1268), Tucuruí (-49.6431, -3.8316), Itaipu (-54.5874, -25.4083), from SIGA; the busiest port by tonnage (ANTAQ; Santos -46.3106, -23.9567 is U as the leader).

### 6.3 National landmarks: hand-picked, flagged `curated: true`
At least one per region, no more than 12. Sirius (-47.0525, -22.8079), Centro de Lançamento de Alcântara (-44.3964, -2.3731), Cristo Redentor (-43.2105, -22.9519), Ponte Rio-Niterói (-43.1567, -22.8711), Elevador Lacerda (-38.5131, -12.9742), Ver-o-Peso (-48.5038, -1.4524), MASP (-46.6558, -23.5611), Serra da Barriga / Quilombo dos Palmares (-36.0833, -9.1667), Pedra do Ingá (-35.5852, -7.3251), Real Forte Príncipe da Beira (-64.4231, -12.4272), Fortaleza de São José de Macapá (-51.0491, 0.0311), Ponte Hercílio Luz (-48.5661, -27.5939). Also Santuário Nacional de Aparecida: coordinate not found, use the municipal seat.
IPHAN has hundreds of listed sites, so listing alone cannot be the rule. Say plainly that this group is editorial.

## 7. Lenses, advisors, almanac, Explorer

### 7.1 Lenses (21)
Municipal lenses follow T4: numerator and denominator columns combined in the browser with the weights table. Domain = p2-p98 across hexes. "Hex" lenses are raster columns.

| Group | Id | Definition | Unit | Source |
|---|---|---|---|---|
| People | density | residents / km², log | /km² | 4714 |
| | growth | 2010-2022 | % | 4709 |
| | age | median age | years | 9515 |
| | race | largest colour/race group, plus shares | category | 9605 |
| | urban_tier | REGIC tier | category | REGIC |
| Prosperity | income | mean household income per head | R$/month | 10295 |
| | gdp_pc | GDP per head, always with leak flag | R$ | 5938 |
| | leak | GDP to income ratio, national = 1 | x | derived |
| | informality | workers not contributing to social security | % | 10264 |
| | bolsa_familia | families on the programme per 100 households | % | MDS + Censo |
| Knowledge | degree | adults 25+ with a degree | % | 10061 |
| | literacy | 15+ | % | 9543 |
| | internet | households with internet | % | 9936 |
| Life | sewage | network or linked septic tank | % | 6805 |
| | commute | workers over 1 hour | % | 10331 |
| | hospital_beds | per 1,000 | rate | CNES |
| Faith | religion | largest group, plus shares, neutral colours | category | 9537 |
| Land | biome | 6 | category | IBGE |
| | forest | natural vegetation now | % | hex, MapBiomas |
| | farmland | crops and pasture | % | hex, MapBiomas |
| Hazards | disasters | federal recognitions since 2000 | count | S2iD (track 3) |

Not included: home value and rent (no municipal data, T2); homicide, until São Paulo's 2,693 undetermined deaths are shown beside its 266 assaults (T2). National degree share is 18.4%; top places over 50,000 are São Caetano do Sul 48%, Niterói, Florianópolis and Vitória 42%.

### 7.2 Advisors
The reference's ten are dashboards with fixed prose. Keep the charts and add **rule-based sentences**: templates filled from data, no model call. Six for the MVP, with the Explorer as a separate entry.

| Advisor | Fires on (city) | Data |
|---|---|---|
| Economia | leak >=2.5; GDP rank; informal share | 5938, 10295, 10264 |
| Trabalho | top district by excess jobs; LQ | 9528, 10262 |
| Conhecimento | faculty per 10,000; degree gap | CAPES, 10061 |
| Campo | farm value added; leading crop; herd | 5938, PAM, PPM |
| Território | biome, forest share, change since 1985, relief | MapBiomas |
| Cotidiano | sewage, internet, commute | 6805, 9936, 10331 |

Rules: `{id, scope, when, priority, minPop, text: {pt, en}, cites: [columnId]}`. Show the top 3 by priority. Every sentence states a value, a comparison and a year. No advice to real governments, no causes the data cannot show, no words such as "atrasado", "pobre" or "backward". If any input is null, the rule does not fire.

Examples with tested numbers:

| Case | pt-BR | English |
|---|---|---|
| leak, Maricá | "O PIB por habitante de Maricá (R$ 679.714 em 2023) é 33 vezes a renda média anual dos moradores (R$ 20.496 em 2022). No Brasil, a razão é 2,8. Boa parte da produção registrada aqui não vira renda local." | "Maricá's GDP per resident (R$679,714 in 2023) is 33 times residents' average yearly income (R$20,496 in 2022). Brazil's ratio is 2.8. Much of the output booked here does not become local income." |
| district, Parauapebas | "A mineração ocupa em Parauapebas uma fatia dos empregos formais 21 vezes maior que a média nacional (2024)." | "Mining's share of formal jobs in Parauapebas is 21 times the national share (2024)." |
| faculty, São Carlos | "São Carlos tem 1.222 docentes permanentes de pós-graduação: 48 por 10 mil habitantes, contra 3,9 no país (2024)." | "São Carlos has 1,222 permanent graduate faculty: 48 per 10,000 residents, against 3.9 nationally (2024)." |
| farm, Sorriso | "Sorriso é o 2º município em valor da agropecuária (R$ 4,3 bilhões em 2021), mas só 9% dos seus trabalhadores estão no campo." | "Sorriso ranks 2nd in farm value added (R$4.3 billion in 2021), yet only 9% of its workers are in farming." |
| informality, Altamira | "48% dos trabalhadores de Altamira não contribuem para a previdência; no Brasil são 33% (2022)." | "48% of workers in Altamira do not pay into social security; nationally it is 33% (2022)." |

"Not in farming" and "not insured" describe residents; "formal jobs" describes workplaces. Templates must not mix them in one sentence.

### 7.3 Almanac pages
About; Yields (formula, year, what it is not); Faith (section 2.4 in full); Terrain (thresholds); Biomes (6); Districts (CNAE table); Resources; Wonders (rules, and the curated list); Cities (REGIC tiers); States (27); Lenses; Sources (every file, date, hash); Known limits (5,570 vs 5,571, GDP sectors stop at 2021, suppression, Censo vs CEMPRE). All generated from the data files.

### 7.4 Explorer
| Level | Rows | X | Y | Size | Colour |
|---|---|---|---|---|---|
| States | 27 | GDP per head | income per head | population | region |
| Cities (default) | 467 | adults with a degree % | income per head | population | badge district |
| Immediate regions | 510 | farm value added per head | informality | population | biome |
| Municipalities | 5,571 | GDP per head (log) | income per head (log) | population | leak reason |

The municipality default makes the leak visible at once: points far right and low are Maricá, Paulínia and São Francisco do Conde. Null values are left out and counted in a caption.

## 8. Compiled schema
Extends `docs/DATA_CONTRACTS.md` in the reference; do not start a parallel format. Kept as is: column arrays in `world.json`, `resources.json {types, items, summary}`, `wonders.json {rules, wonders}`, `sources.json`. Changed: `counties` becomes municipalities, per-hex lens arrays become definitions, `faith` joins the yields. Columnar JSON with scaled integers (T4).

```ts
type Ibge7 = number;            // 3550308. Never recompute the check digit
type StateIdx = number;         // 0-26, sorted by IBGE state code. Frozen forever
type CellIdx = number;          // row * cols + col. Valid only for one gridId
type SourceId = string;
type Txt = { pt: string; en: string };

interface Meta {                // meta.json, loaded first
  schema: "1.0"; gridId: string;            // hash of projection, R, origin, land rule
  ruleset: string;                          // "br-mvp-1"; bump when any threshold changes
  builtFrom: string;                        // manifest hash, no timestamp
  counts: { municipalities: 5571; withCensus: 5570; cities: number; land: number };
}

interface Column {              // describes every numeric column in every file
  id: string; label: Txt; unit: string;
  scale: number;                            // stored integer * scale = value
  vintage: string;                          // "2022", "2023", "2021"
  source: SourceId; table?: string;         // "SIDRA 10262"
  universe?: string;                        // "residents 14+, employed"
  basis: "residence" | "workplace" | "territory";
  agg: "sum" | { num: string; den: string } | "none";  // how to combine; medians are "none"
  estimated?: true;
}

interface World {               // world.json, dense column arrays, length cols*rows
  cols: 188; rows: 219; projection: object;
  state: (StateIdx | -1)[]; muni: number[];  // dominant municipality index, -1 off land
  elev: number[]; elevRange: number[];       // m
  water: (0|1|2|3)[]; relief: (0|1|2|3)[]; biome: (0|1|2|3|4|5|6)[];
  cover: number[]; features: number[];       // bitmask
  pct: Record<"forest"|"savanna"|"grass"|"wetland"|"pasture"|"crop"|"urban"|"water", number[]>;
  rivers: object; tables: { biome: Txt[]; cover: Txt[]; feature: Txt[] };
}

interface Weights {             // weights.json, sparse, grouped by cell
  start: number[];                          // per land cell, offset into the next arrays
  muni: number[]; area: number[];           // 0-65535; per municipality sums to 65535
  dwell?: number[]; farm?: number[];        // same index; added when CNEFE and MapBiomas are in
}

interface Municipalities {      // muni_core.json and muni_more/*.json, column-oriented
  id: Ibge7[]; name: string[]; state: StateIdx[];
  city: (number | -1)[]; region: number[];   // region = immediate region code
  tier: number[]; seat: CellIdx[]; inset?: string[];
  status: (0 | 1)[];                        // 1 = post_census, facts null
  parents: Record<Ibge7, Ibge7[]>;
  cols: Record<string, (number | null)[]>;
  flags: Record<string, Record<number, Flag>>;  // sparse, by column id then row
}
type Flag = "suppressed" | "not_published" | "not_applicable" | "imputed" | "lower_bound";

type YieldId = "food" | "production" | "gold" | "science" | "culture" | "faith";

interface City {                // cities.json
  id: number;                               // REGIC arrangement or municipality code
  name: string; states: StateIdx[]; tier: string; capital?: "state" | "federal";
  members: Ibge7[]; cell: CellIdx; footprint: CellIdx[];
  population: number; yields: Record<YieldId, number | null>;
  leak: { ratio: number; reason: "farm" | "industry" | "offices" } | null;
  districts: { type: string; jobs: number; lq: number; excess: number }[];  // 0-4
  hiddenJobs: number;                       // share of CEMPRE jobs suppressed
  ranks: Record<string, number>; peers: number[];
}

interface State {               // states.json; the v2 civilisations
  idx: StateIdx; uf: string; ibge: number; name: string; region: 1|2|3|4|5;
  capital: Ibge7; capitalCell: CellIdx; neighbors: StateIdx[];
  cells: number; population: number; yields: Record<YieldId, number | null>;
  biomeShare: number[]; color: string; accent: string;
}

interface Lens {                // lenses.json: definitions only
  id: string; group: string; label: Txt; note: Txt;
  kind: "ratio" | "value" | "category" | "hex";
  num?: string; den?: string; column?: string;
  log?: true; domain: [number, number]; ramp: string; higherIs: "good" | "bad" | "neutral";
  source: SourceId; vintage: string;
}
interface District { id: string; label: Txt; cnae: string[]; minLq: number; minJobs: number; minShare: number; needs?: "water" | "aerodrome"; }
interface Resource { type: string; class: "bonus" | "luxury" | "strategic"; cell: CellIdx; muni?: Ibge7; value: number; unit: string; share?: number; source: SourceId; vintage: string; }
interface Wonder { id: string; class: "natural" | "world" | "landmark"; name: Txt; rule: string; curated: boolean; lon: number; lat: number; cell: CellIdx; whc?: number; metric?: { value: number; unit: string; year: number }; source: SourceId; }
interface Rule { id: string; scope: "city" | "state" | "muni"; when: string; priority: number; minPop: number; text: Txt; cites: string[]; }
interface Source { id: SourceId; title: string; publisher: string; homepage: string; license: string; usedFor: string[]; vintage: string; files: { url: string; retrieved: string; sha256: string; bytes: number }[]; }
```

**Null rules**
- `0` is a measured zero (SIDRA "-"). `null` is unknown, always with a flag: "X" suppressed, "..." not_published.
- A city sum with a suppressed member is a number flagged `lower_bound`. A sum with an unpublished member is null.
- Medians never aggregate: take means from numerator and denominator, or omit.
- 5101837 is null everywhere and is skipped in sums without flagging the total.

**v2 extension points (no gameplay)**
- Data files are read-only facts. Game state goes in its own object keyed by `gridId` + `ruleset`, never written into them.
- `StateIdx`, `CellIdx` and `Ibge7` are the only keys a save file needs. Changing the grid changes `gridId` and invalidates saves, so fix the grid early.
- Neighbours, movement and distance derive from the grid. 1,397 hexes touch more than one state (T4): `World.state` stores the majority owner.
- A future `ruleset.json` maps facts to game values (per-hex yields, costs). Nothing in the MVP reads it.
- **Balance warning (V):** facts are very unequal. São Paulo has R$3,445 bn GDP and 16,756 graduate faculty; Roraima R$25 bn and 266. The DF has 6,000 km², about 11 hexes; Amazonas 1.56M km², about 2,900. v2 must normalise in its ruleset, not in the data.

State land borders (V, computed from simplified IBGE outlines; 51 pairs):
AC: AM RO. AL: BA PE SE. AM: AC MT PA RO RR. AP: PA. BA: AL ES GO MG PE PI SE TO. CE: PB PE PI RN. DF: GO MG. ES: BA MG RJ. GO: BA DF MG MS MT TO. MA: PA PI TO. MG: BA DF ES GO MS RJ SP. MS: GO MG MT PR SP. MT: AM GO MS PA RO TO. PA: AM AP MA MT RR TO. PB: CE PE RN. PE: AL BA CE PB PI. PI: BA CE MA PE TO. PR: MS SC SP. RJ: ES MG SP. RN: CE PB. RO: AC AM MT. RR: AM PA. RS: SC. SC: PR RS. SE: AL BA. SP: MG MS PR RJ. TO: BA GO MA MT PA PI.
Amapá and Rio Grande do Sul have one neighbour each.

## 9. Names and art to avoid
Not legal advice.

| Do not use | Use |
|---|---|
| "Civilization", "Civ", "CIV" in title, URL or metadata | a neutral name, e.g. "Brasil em Hexágonos", with "inspired by" in the credits at most |
| Civilopedia, Eureka, Sid Meier, leader names, quotes | Almanaque |
| Firaxis icons, fonts, sounds, screenshots, district art | the reference's own code-drawn art (MIT) or new art |
| "Encampment", "Theater Square", "Holy Site", "Commercial Hub", "Government Plaza" | Quartel, Quarteirão Cultural, Santuário, Centro Comercial, Centro Cívico |
| UNESCO and World Heritage emblems | the plain text "Patrimônio Mundial (UNESCO)" with the site id |
| state coats of arms as faction badges | plain colours and state codes |

Hex, tile, yield, district and wonder are ordinary words. Keep the reference's copyright notice; do not reuse its name, social image or US data.

## 10. Open items
1. City unit: 467 REGIC cities here, 510 regions in T4. The coordinator decides.
2. MapBiomas thresholds (1.3, 1.4) are untested on real hexes.
3. Relief must be recalibrated on the final DEM.
4. CNEFE national count of places of worship not computed. Ten municipal files opened.
5. CFEM, ANP, ANTAQ, ANAC rules rely on track 3; thresholds there are proposals.
6. ICMBio visits per unit: Power BI only, so far. Unit-level figures here come from press reports.
7. `whc.unesco.org` returned HTTP 403 to my requests. The site list comes from Wikidata; the total of 26 (16 cultural, 9 natural, 1 mixed) matches Brazilian press coverage from July 2026.
8. Leak threshold: 2.5 misses Parauapebas (2.3).
9. CEMPRE, Censo and CAPES cover different years (2024, 2022, 2024). Labels must say so.
10. Three municipalities have no land hex (T4): Raposa, Ilha de Itamaracá, Bombinhas. They need a `seat` cell by hand.

Sources: [Agência Gov, visits 2025](https://agenciagov.ebc.com.br/noticias/202605/unidades-de-conservacao-federais-batem-recorde-historico-com-28-5-milhoes-de-visitas-em-2025), [Correio, parks 2025](https://www.correio24horas.com.br/bahia/bahia-fica-fora-da-lista-dos-parques-nacionais-mais-visitados-do-brasil-em-2025-0526), [Agência Brasil, Teatros da Amazônia](https://agenciabrasil.ebc.com.br/cultura/noticia/2026-07/unesco-reconhece-teatros-da-amazonia-como-patrimonio-mundial-cultural), [Observador, 26 sites](https://observador.pt/2026/07/27/brasil-passa-a-contar-com-26-patrimonios-mundiais-reconhecidos-pela-unesco/), Wikidata SPARQL, SIDRA, IBGE FTP, CAPES, ANEEL SIGA, MapBiomas Collection 11.
