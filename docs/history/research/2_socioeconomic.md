# Track 2: Socioeconomic and labour data (tested 2026-12-23)

Labels: **V** = VERIFIED today by a real request from this machine. **D** = DOCUMENTED by the publisher or a news page I found, not independently tested. **U** = UNVERIFIED.
Vantage point: the test machine has a **Brazilian IP**. Four hosts (apisidra, geoftp, MDS, www.gov.br) also answered the WebFetch tool, whose egress country I do not know. Nothing here proves access from a non-Brazilian CI runner.
Sizes: "wire" = gzip transfer; "raw" = decompressed.

## 1. Decisions

1. **SIDRA covers nearly the whole MVP.** 32 queries return every municipality for population, age, religion, race, schooling, income, labour, jobs by CNAE section, occupation, commute, tenure, internet, sanitation, GDP, crops and livestock: **189.5 MB raw JSON, 7.3 MB gzipped**, each in 0.4-8 s, no key. (V)
2. **Municipality x CNAE needs no RAIS microdata.** Use two SIDRA tables together:
   - **10262** (Censo 2022 sample): all workers including informal, by **residence**, 21 sections + 2 residual classes, no "X" suppression.
   - **9528** (CEMPRE 2024): formal salaried jobs by **workplace**, 21 sections; 17,321 suppressed cells, but they hide only 0.2% of jobs nationally.
3. **Municipal GDP by sector stops at 2021.** Total GDP runs to 2023. The 2024 edition is postponed to 2027. (V for the data; D for the postponement)
4. **Spine = 5,571 records** = 5,569 municipalities + Brasília (DF) + Fernando de Noronha. Most sources still have 5,570. The odd one out is always **5101837 Boa Esperança do Norte (MT)**.
5. **Federal portals beat Base dos Dados for the MVP.** BD's no-login files are frozen at 2023-24, and its live data needs a Google Cloud project. BD is worth it only for heavy microdata (RAIS links, SIM).
6. **No municipal rent or home-value dataset exists for 2022+.** Drop the US "home value" and "median rent" metrics; use tenure instead.

## 2. US metric -> Brazilian equivalent

| US lens/city metric | Brazil source | Note |
|---|---|---|
| density, pop, growth | SIDRA 4714, 6579 | 6579 has no 2022 or 2023 values; growth from 4709 (2010-22) or 6579 2024->2026 |
| income | 10295 (household per capita, mean 13431, median 13534) | R$/month, **per capita**, not household |
| poverty | 10296 (per-capita income in minimum-wage bands) or Bolsa Família share | define the line explicitly |
| home value, median rent, rent burden | **none** | tenure 9929 (rented share) as substitute |
| age / foreign born / bachelor's | 9515 / 10157 / 10061 | |
| broadband | 9936 (households) or Anatel density (contracts per 100 households, Oct 2026) | not the same thing |
| commute | 10331 time bands, 10332 mode | bands only, no mean; interpolate and say so |
| homeownership | 9929 | |
| uninsured | no direct equivalent | hospital beds per 1,000, or non-contributors to social security |
| faith / tradition | 9537 | self-declared, age 10+, better than the US source |
| unemployment | 9517 | Censo reference week 2022 |
| veterans | none | skip |
| jobs by industry | 10262 + 9528 | |
| GDP by industry | 5938, four sectors, 2021 | far coarser than BEA's |
| science | INEP higher-ed enrolment + CAPES programmes | replaces HERD R&D spend |
| crime (not in US) | SIM via TabNet, or SINESP VDE | |

## 3. SIDRA / IBGE API

### 3.1 URL patterns and limits (V)
- Best endpoint: `https://apisidra.ibge.gov.br/values/t/{table}/n6/all/v/{vars}/p/{period}/c{class}/{cats}/f/c/h/n` (`f/c` = codes only, `h/n` = no header row).
- **Limit: 100,000 values per request**, counted as municipalities x variables x categories x periods. Over it, apisidra returns HTTP 400 `Quantidade de valores solicitados: 128110 excedeu o limite: 100000`. The newer `servicodados.../api/v3/agregados` returns an unhelpful **HTTP 500 "Internal server error"** for the same request.
- 5,570 x 17 categories fits; x 18 does not. Split 10262 and 9528 into two calls.
- Rate limit: none seen in 15 back-to-back calls and ~45 table pulls; no rate-limit headers. A published limit was not found (U). Cache responses and run serially.
- Metadata: `https://servicodados.ibge.gov.br/api/v3/agregados/{table}/metadados`. Table list: `.../agregados?nivel=N6`.

### 3.2 Working all-municipality queries (all V; prefix `https://apisidra.ibge.gov.br/values/`, suffix `/f/c/h/n`)

| Metric | Path | Vintage | Rows / raw MB | São Paulo 3550308 |
|---|---|---|---|---|
| Population, area, density | `t/4714/n6/all/v/93,6318,614/p/2022` | Censo 2022 | 16,710 / 2.1 | 11,451,999; 1,521.202 km2; 7,528.26 |
| Population estimate | `t/6579/n6/all/v/9324/p/2026` | 1 Jul 2026 series | 5,571 / 0.7 | 11,911,337 |
| Median age | `t/9515/n6/all/v/10613/p/2022` | 2022 | 5,570 / 0.7 | 37 |
| Age bands (17) | `t/9514/n6/all/v/93/p/2022/c2/6794/c286/113635/c287/93070,93084,...` | 2022 | 94,690 / 17.5 | 0-4: 599,931 |
| Literacy 15+ | `t/9543/n6/all/v/2513/p/2022/c2/6794/c86/95251/c287/100362` | 2022 | 5,570 / 1.0 | 97.42% |
| Religion 10+ | `t/9537/n6/all/v/140/p/2022/c133/all/c2/6794/c58/95253` | 2022 sample | 55,700 / 10.2 | total 10,165,251; Catholic 5,156,315; Evangelical 2,355,647; none 1,371,590 |
| Race/colour | `t/9605/n6/all/v/93/p/2022/c86/all` | 2022 | 33,420 / 4.7 | white 6,214,422; mixed 3,820,326 |
| Schooling 25+ | `t/10061/n6/all/v/2667/p/2022/c1568/all/c58/108866/c2/6794/c86/95251` | 2022 sample | 27,850 / 5.8 | degree 2,376,085 of 7,940,457 |
| Income per capita | `t/10295/n6/all/v/13431,13534/p/2022/c2/6794/c86/95251/c58/95253` | 2022 sample | 11,140 / 2.1 | mean R$2,713.36; median R$1,340 |
| Income bands | `t/10296/n6/all/v/13604/p/2022/c2/6794/c86/95251/c386/all` | 2022 sample | 66,840 / 12.4 | |
| Labour force | `t/9517/n6/all/v/1641/p/2022/c629/all/c2/6794/c86/95251/c1568/120704` | 2022 sample | 27,850 / 5.8 | employed 5,590,930; unemployed 364,205 |
| **Jobs by CNAE section, residence** | `t/10262/n6/all/v/4090/p/2022/c11913/96165/c11805/95371,12640,12641,12642,12643,12644,95377,12645,12646,95379,12647,12648` and second call `.../c11805/9205,12649,12650,95383,95384,12651,12652,12653,95387,99809,99810` | 2022 sample | 128,110 / 21.1 | manufacturing 476,574; trade 917,237; ill-defined 500,645 |
| **Jobs by CNAE section, workplace** | `t/9528/n6/all/v/708/p/2024/c12762/117897,116830,116880,116910,117296,117307,117329,117363,117484,117543,117555` and `.../117608,117666,117673,117714,117774,117788,117810,117838,117861,117888,117892` | CEMPRE 2024 | 122,540 / 17.5 | total 5,181,603; manufacturing 331,571 |
| CEMPRE totals and wages | `t/9509/n6/all/v/707,708,662,1606,10143/p/2024` | 2024 | 27,850 / 3.5 | 6,822,182 occupied; mean wage R$5,699.96 |
| Occupation groups | `t/10264/n6/all/v/4090/p/2022/c2/6794/c86/95251/c526/15349/c12064/all` | 2022 sample | 66,840 / 13.8 | professionals 1,096,716 |
| Social-security contributor (formality proxy) | `t/10264/n6/all/v/4090/p/2022/c2/6794/c86/95251/c526/all/c12064/100971` | 2022 sample | 16,710 / 3.5 | non-contributors 1,445,697 (25.9%) |
| Commute time | `t/10331/n6/all/v/13556/p/2022/c537/all/c2/6794/c86/95251/c386/9680` | 2022 sample | 44,560 / 9.2 | |
| Commute mode | `t/10332/n6/all/v/13377/p/2022/c2088/all/c1568/120704/c86/95251` | 2022 sample | 83,550 / 15.6 | bus 1,566,409; car 1,252,138 |
| Tenure | `t/9929/n6/all/v/381/p/2022/c63/all/c1986/73103/c1988/73108` | 2022 sample | 55,700 / 10.4 | rented 1,222,655 of 4,309,163 |
| Home internet | `t/9936/n6/all/v/381/p/2022/c2072/all/c63/95826/c125/2932` | 2022 sample | 16,710 / 3.1 | yes 3,956,265 |
| Nationality | `t/10157/n6/all/v/93/p/2022/c302/all/c2/6794/c58/95253` | 2022 sample | 22,280 / 4.1 | foreigners 159,146 |
| Sewage | `t/6805/n6/all/v/381/p/2022/c11558/all` | 2022 | 55,700 / 8.1 | network or linked septic 4,102,035 |
| Water network | `t/6803/n6/all/v/381/p/2022/c1821/72129,72144,72153` | 2022 | 16,710 / 2.4 | |
| Waste | `t/6892/n6/all/v/381/p/2022/c67/all` | 2022 | 44,560 / 6.4 | |
| GDP total | `t/5938/n6/all/v/37/p/2023` | 2023 | | R$1,066,825,105 thousand |
| **GDP + VA by sector** | `t/5938/n6/all/v/37,543,498,513,517,6575,525/p/2021` (GDP, taxes, total VA, agriculture, industry, services excl. public admin, public admin) | **2021** | 38,990 / 4.8 | GDP 828,980,747; VA industry 62,513,858 |
| Crops total | `t/5457/n6/all/v/8331,215/p/2025/c782/0` | PAM 2025 | 11,128 / 1.6 | 1,731 ha; R$231,825 thousand |
| Main crops | `.../v/214,215/p/2025/c782/40124,40122,40106,40139,40102,40127,40104` (soy, maize, sugarcane, coffee, rice, wheat, **sweet potato**; cotton is 40099, cassava 40119, orange 40151, cocoa 40138, açaí 45982) | 2025 | 77,896 / 11.2 | |
| Herds | `t/3939/n6/all/v/105/p/2025/c79/2670,32794,32796` (cattle, pigs, poultry) | PPM 2025 | 16,704 / 2.4 | |
| Animal products value | `t/74/n6/all/v/215/p/2025/c80/0` | 2025 | 5,570 / 0.8 | |
| Aquaculture value | `t/3940/n6/all/v/215/p/2025/c654/0` | 2025 | 4,280 / 0.6 | |
| Extraction / forestry value | `t/289/n6/all/v/145/p/2025/c193/0`, `t/291/n6/all/v/143/p/2025/c194/0` | PEVS 2025 | 5,362 and 3,738 | "..." |

Sample rows (V):

| Code | Pop 2022 | Pop 2026 | Income pc mean | GDP 2021 (R$ thousand) | Employed (Censo) | CEMPRE salaried 2024 | Cattle 2025 |
|---|---|---|---|---|---|---|---|
| 3550308 São Paulo | 11,451,999 | 11,911,337 | 2,713.36 | 828,980,747 | 5,590,930 | 5,181,603 | 495 |
| 1500602 Altamira | 126,279 | 140,450 | 1,245.26 | 3,118,777 | 53,235 | 20,783 | 1,076,049 |
| 5300108 Brasília | 2,817,381 | 3,009,996 | 2,999.18 | 286,943,782 | 1,403,487 | 1,568,207 | 76,003 |

**Check against published figures.** Table 10295 gives Nova Lima R$4,299.91, São Caetano do Sul R$3,884.58, Uiramutã R$288.65 and Brazil R$1,638.06. Press coverage of the IBGE release reports 4,300 / 3,885 / 289 / 1,638. Match. I did not find a published São Paulo city income figure to compare. São Paulo GDP is identical in SIDRA and in the IBGE FTP base file.

### 3.3 GDP limits
- 2022 and 2023: only total GDP is filled; every value-added and tax cell is "..." (33,420 of 38,990 cells in the 2023 pull). The FTP base file (`https://ftp.ibge.gov.br/Pib_Municipios/2022_2023/base/base_de_dados_2010_2023_txt.zip`, 7.7 MB, fixed-width latin-1) has the same gap. (V)
- IBGE's product page says sector detail returns after the new national accounts series (base 2021), planned for 2027, and asks for caution with 2022-23. (V, read on page) A search summary of Nota técnica 01/2026 says reference year 2024 moved to 2027 and will come without sector detail; I saw the note listed but did not read it. (D)
- **Recommendation:** Gold = GDP 2023; sector split = 2021 shares, labelled as such.

### 3.4 Geography

| Item | URL | Size | Status |
|---|---|---|---|
| Municipality list + region hierarchy | `https://servicodados.ibge.gov.br/api/v1/localidades/municipios` | 114 KB wire, 2.5 MB raw | V, 5,571; `microrregiao` is null for 5101837 |
| Boundaries API v4, TopoJSON | `https://servicodados.ibge.gov.br/api/v4/malhas/paises/BR?formato=application/json&qualidade=minima&intrarregiao=municipio` | **477 KB wire, 1.5 MB raw** | V, 5,571 shapes, key `codarea` |
| Same, GeoJSON minima / intermediaria | `formato=application/vnd.geo%2Bjson` | 4.0 MB / 14.3 MB raw | V |
| Boundaries API **v3** | same path with v3 | 3.6 / 12.3 MB raw | V, only **5,570**, lacks 5101837 |
| Full-resolution shapefile | `https://geoftp.ibge.gov.br/organizacao_do_territorio/malhas_territoriais/malhas_municipais/municipio_2025/Brasil/BR_Municipios_2025.zip` | 226 MB (2024: 199 MB; SP only: 15 MB) | V listing. Years: 2000, 2001, 2005, 2007, 2010, 2013-2025 |
| City-seat coordinates | `https://geoftp.ibge.gov.br/organizacao_do_territorio/estrutura_territorial/localidades/Localidades_do_Brasil/2022/Localidades_Brasil_shp.zip` | 4.5 MB (61 MB unzipped) | V, 96,163 places |
| Official code table | `https://geoftp.ibge.gov.br/organizacao_do_territorio/estrutura_territorial/divisao_territorial/2025/DTB_2025.zip` | 1.6 MB | V |
| City hierarchy + agglomeration code | `https://geoftp.ibge.gov.br/organizacao_do_territorio/divisao_regional/regioes_de_influencia_das_cidades/Regioes_de_influencia_das_cidades_2018_Resultados_definitivos/base_tabular/REGIC2018_Municipios_Hierarquia_e_regiao.xlsx` | 480 KB | V, 5,570 rows |
| Arranjos populacionais, 2nd ed. | `https://geoftp.ibge.gov.br/organizacao_do_territorio/divisao_regional/arranjos_populacionais/tabelas_xls_2ed/TabelasDeDados_2ed.xls` | 417 KB | V, Censo 2010 based |

- **Seats:** filter `SCT_LOCALI` in ("Sede Municipal", "Capital Federal") -> exactly 5,570 unique municipalities, including 5101837. State capitals appear twice ("Capital Estadual" too). **Fernando de Noronha is missing under that filter**; add `CT_LOCALID` = "Distrito Estadual de Fernando de Noronha" (-3.8413, -32.4109) -> 5,571.
- **City unit (the CBSA equivalent):** REGIC columns `codap` / `codcid` group 938 municipalities into 267 arranjos plus 4,632 isolated ones = 4,899 city units (counted from the file). São Paulo's arranjo carries code 3550308. That is ~10x the US version's 524 cities: show a population-ranked subset.
- The GDP base file also carries urban-concentration and hierarchy columns per municipality, which could replace REGIC.

## 4. Employment by municipality x CNAE

| Option | Download | Processing | Coverage | Suppression | Verdict |
|---|---|---|---|---|---|
| **SIDRA 10262** (Censo 2022) | 2 calls, 0.77 MB wire | none | 88.68M workers incl. informal, own-account, domestic; **by residence** | none ("-" = zero); 5.93M (6.7%) "ill-defined activity" | **MVP: workforce, City View citizens** |
| **SIDRA 9528** (CEMPRE 2024) | 2 calls, 0.61 MB wire | none | 54.21M salaried formal jobs; **by workplace**; no domestic service | 17,321 "X" (14% of cells), 0.2% of jobs | **MVP: districts, Production** |
| RAIS_ESTAB 2025 | `ftp://ftp.mtps.gov.br/pdet/microdados/RAIS/2025/RAIS_ESTAB_PUB.7z`, **143.8 MB** | 1.46 GB CSV; one row per establishment with municipality, CNAE class and active links | formal, workplace, CNAE class/subclass | none | **Fallback, or if division-level CNAE is wanted** |
| RAIS_VINC 2025 | 7 regional files, **3.79 GB** .7z | tens of GB | formal, per job | none | Skip |
| Novo CAGED | monthly, ~48 MB .7z for Oct 2026 | flows only, not stocks | formal | none | Later (hiring trend) |

- RAIS_ESTAB test (V): I fetched the first 16 MB plus the tail over FTP and decompressed 161 MB of CSV, 1.49M lines, in 0.5 s; aggregating the first 552,619 rows took 0.9 s in plain Python. Extrapolated, the full file is under a minute of CPU, and the FTP ran at ~1.5 MB/s, so about 100 s to download. I did not download it whole.
- Sample row: municipality `355030`, class `" 5611203"`, active links 0. Traps: extension `.COMT`, latin-1, CNAE quoted with a leading space, 6-digit municipality, many zero-link establishments.
- 2022 and later CEMPRE and RAIS use eSocial, so do not chain them to 2021 and earlier. (D) SIDRA 6450 is the closed pre-2022 series.
- CEMPRE suppression by section, share of national jobs hidden: mining 5.0%, electricity 6.3%, water 3.2%, international bodies 11.3% (tiny), all others under 1%. 915 municipalities have no X; none has exactly one X, so hidden cells **cannot** be recovered by subtraction. Impute from the 10262 share, scaled to the municipal residual, and flag it.
- **Do not use table 9418**: it assigns jobs to the company's head office. 9528 is by local unit.
- Informality gap: 10262 minus 9528 nationally = 34.5M workers (39%). CEMPRE total / Censo employed: median municipality 0.46, 10th percentile 0.28. For a direct measure use contributor status (10264) or position in occupation (10261).
- No pre-aggregated municipality x CNAE file from MTE was found. The PDET online tool exports tables, but it is interactive. (D)

## 5. Other sources

| Dataset | URL | Format / size | Vintage | Auth, limits | Join key | Status | Priority |
|---|---|---|---|---|---|---|---|
| Higher-ed census, courses | `https://download.inep.gov.br/microdados/microdados_censo_da_educacao_superior_2024.zip` | CSV in zip, **457 MB** (stored uncompressed) | 2024 | none | CO_MUNICIPIO, 7 digits | V, header and rows read | MVP |
| Same, 2023 | `.../microdados_censo_da_educacao_superior_2023.zip` | **38 MB** zip, 393 MB CSV | 2023 | none | 7 | V listing | MVP: use this if download size matters |
| Censo Escolar | `https://download.inep.gov.br/dados_abertos/microdados_censo_escolar_2025_.zip` (**note the trailing underscore**) | 537 MB; now split into Escola, Matricula, Docente, Turma tables | 2025 | none | 7 | V | Later |
| Same, 2024 | `.../microdados_censo_escolar_2024.zip` | 34 MB zip, 218 MB CSV | 2024 | none | 7 | V | Later |
| IDEB, municipality | `https://download.inep.gov.br/ideb/resultados/divulgacao_{anos_iniciais,anos_finais,ensino_medio}_municipios_2025.zip` | 25 / 24 / 8.5 MB, xlsx + ods | 2025 | none | municipality code | V size only, contents not opened | Later |
| ENEM | `https://download.inep.gov.br/microdados/microdados_enem_2025.zip` | 1.04 GB | 2025 | none | | V listing | Skip |
| CAPES graduate programmes | `https://dadosabertos.capes.gov.br/dataset/414275c0-2056-4a12-b1a6-b525b74850d5/resource/76ccbd76-7f3a-40c3-a4dc-7d6f65858db8/download/br-capes-colsucup-prog-2024-2025-12-01.csv` | CSV, **1.8 MB** | 2024 | none, CC-BY; host slow, timed out once | **city name + UF, no IBGE code** | V, 4,635 programmes in 323 cities (São Paulo 367, Rio 348) | MVP (Science) |
| CNPq grants | `https://dadosabertos.cnpq.br/` | | | | | **FAILED**: `curl: (35) Recv failure: Connection reset by peer` on every try | Skip |
| INPI patents | `https://dadosabertos.inpi.gov.br/download/patentes/patentes.zip` | 505 MB | 19 Dec 2026 | none | applicant file has **state only** | V header | Skip |
| Hospital beds (CNES) | `https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br/Leitos_SUS/Leitos_csv_2026.zip` | 6.0 MB zip, 26.5 MB CSV | 2026 monthly | none | CO_IBGE, **6 digits** | V | MVP (health lens) |
| CNES establishments | `.../ckan.saude.gov.br/CNES/cnes_estabelecimentos_csv.zip` | 57 MB | 23 Dec 2026 | none | 6 | V size only | Later |
| Mortality (SIM) | TabNet POST to `http://tabnet.datasus.gov.br/cgi/tabcgi.exe?sim/cnv/ext10br.def` | 231 KB table | 2024 (menu goes to 2026) | none; latin-1 form | **6-digit code + name** | V, 5,446 municipalities plus "ignored" rows | MVP (violence lens) |
| SIM/SINASC microdata | `ftp://ftp.datasus.gov.br/dissemin/publicos/` | .dbc; SIM 2024 = 268 MB for all states | 2024+ | anonymous FTP; one listing timed out at 60 s | 6 | V listing | Later |
| Police-recorded crime (SINESP VDE) | `https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica/download/dnsp-base-de-dados/bancovde-2025.xlsx/@@download/file` | xlsx 26.6 MB, 832,328 rows | 2025, 2026 partial | none | **UF + name, no code** | V | Fallback |
| Atlas da Violência API | `https://www.ipea.gov.br/atlasviolencia/api/v1/temas` | | | | | **FAILED**: 404, site rebuilt | Skip |
| IDHM | `http://www.ipeadata.gov.br/api/odata4/ValoresSerie(SERCODIGO='ADH_IDHM')` | JSON 2.4 MB | **1991, 2000, 2010 only** | none | 7 | V, 5,564 munis; São Paulo 0.805 | Later, label 2010 |
| Municipal finance (SICONFI) | `https://apidatalake.tesouro.gov.br/ords/siconfi/tt/dca?an_exercicio=2024&no_anexo=DCA-Anexo%20I-C&id_ente=3550308` | JSON, one call per municipality | 2024 | none | cod_ibge 7 | V, São Paulo revenue R$109.7 bn; needs ~5,570 calls | Later |
| Bolsa Família + CadÚnico | `https://aplicacoes.mds.gov.br/sagi/servicos/misocial?q=*:*&fq=anomes_s:202611&wt=csv&rows=6000&fl=codigo_ibge,qtd_familias_beneficiarias_bolsa_familia_s,valor_repassado_bolsa_familia_s,cadun_qtd_familias_cadastradas_i` | CSV, 77 KB wire | Nov 2026 | none | **6 digits** | V, 5,571 rows; São Paulo 649,143 families | MVP |
| Fixed broadband | `https://www.anatel.gov.br/dadosabertos/paineis_de_dados/acessos/acessos_banda_larga_fixa.zip`, member `Densidade_Banda_Larga_Fixa.csv` | 1.09 GB zip; the member is **16.3 MB**, fetchable alone by HTTP Range | Oct 2026 | none | 7 | V, 5,571 rows for 2026-10; São Paulo 41.16 | Later (9936 covers MVP) |
| Water and sewage (SINISA) | `https://www.gov.br/cidades/pt-br/acesso-a-informacao/acoes-e-programas/saneamento/sinisa/resultados-sinisa/SINISA_Resultados_Ref2024.zip` | 2023 edition is 20 MB | ref. 2024 | none | not opened | link V, contents U | Skip (Censo 6805/6803 is cleaner) |
| Rent, home value | | | | | | No 2022 municipal table in SIDRA; only 2010-era rent-band tables 3511 and 3524. FipeZap covers a limited set of cities (U) | None |

TabNet request body that worked (each name and value percent-encoded as latin-1): `Linha=Município`, `Coluna=Grande_Grupo_CID10`, `Incremento=Óbitos_p/Residênc`, `Arquivos=extbr24.dbf`, `SGrande_Grupo_CID10=TODAS_AS_CATEGORIAS__`, `formato=prn`, `mostre=Mostra`.

## 6. Base dos Dados vs federal portals

- Tables are public in BigQuery project `basedosdados`. You need a Google account and your own Cloud project; no card, sandbox mode, **1 TB of queries free per month** (D, BD docs). I ran no BigQuery query: that needs a login.
- No-login path (V): `https://storage.googleapis.com/basedosdados-public/one-click-download/br_ibge_pib/municipio/municipio.csv.gz` (2.9 MB) and similar. In the 487 files on the first listing page the newest is dated **2024-11-11**, and GDP is from Aug 2024. RAIS and SIM return 404. The website's download API returned HTTP 500 on the one URL I tried.
- Its metadata API needs no login: POST GraphQL to `https://backend.basedosdados.org/graphql`. Coverage below comes from there. (V)

| Dataset | BD coverage | Federal | Use |
|---|---|---|---|
| Censo 2022 | municipal tables found are from Jan-Jun 2024: population, housing, literacy. I saw no income, religion or CNAE tables in the first 60 | complete | **Federal** |
| GDP | to 2023, updated May 2026 | to 2023 | Federal |
| Population | to 2025 | to 2026 | Federal |
| CEMPRE | no dataset under that slug | to 2024 | Federal |
| RAIS | both tables to 2025; links table is 2.16bn rows, 478 GB | same | Federal ESTAB; **BD** if per-job detail is ever needed (a full scan is half the free monthly quota) |
| Novo CAGED, CNES | free to Apr 2026, newer months are paid (BD Pro) | current | Federal |
| SIM | municipality x cause, to 2026, free | TabNet | TabNet; **BD** as fallback |
| SICONFI | municipal tables to 2025, bulk | per-municipality API | **BD** if finance is added |
| Censo Escolar, IDEB | to 2025 | to 2025 | Federal |

## 7. Recommended MVP subset

| Block | Wire MB |
|---|---|
| 32 SIDRA queries | 7.3 |
| TopoJSON boundaries v4 | 0.5 |
| Seats, DTB, REGIC | 6.6 |
| CAPES programmes | 1.8 |
| Hospital beds | 6.0 |
| Bolsa Família, TabNet deaths | 0.3 |
| Higher-ed census 2023 | 38.4 |
| **Total** | **~61 MB** |

With the 2024 higher-ed file instead: ~480 MB. Adding RAIS_ESTAB: +144 MB. The full-resolution boundary file (226 MB) is not needed for a 25 km grid.
Minimal vertical slice: TopoJSON v4 + table 4714 + seats = **about 5 MB**, no login.

## 8. Fallbacks

| Fragile source | Risk | Fallback |
|---|---|---|
| SIDRA API | outage, 100k limit | Commit raw responses with date and SHA-256. Censo and GDP files on `ftp.ibge.gov.br` |
| GDP by sector | frozen at 2021 | CEMPRE wage bill (9528, v 662) as a 2024 sector proxy |
| 9528 suppression | X cells | RAIS_ESTAB 2025 |
| MTE and DataSUS FTP | plaintext FTP, often blocked in CI | BD BigQuery; health files on S3 |
| CAPES portal | slow, timed out | keep the 1.8 MB CSV in the repo (CC-BY) |
| TabNet | legacy CGI, fragile form | SINESP VDE, or BD `br_ms_sim.municipio_causa` |
| MDS MiSocial | undocumented Solr endpoint | snapshot in repo |
| INEP | file names change yearly | read links from the gov.br page |
| CNPq | portal down | CAPES + INEP carry Science alone |

## 9. Traps

1. **5,570 vs 5,571.** 5,571 (has 5101837): localidades API, malhas v4, estimates 2025-26, MiSocial, Anatel Oct 2026, seats file. 5,570 (lacks it): Censo 2022, GDP, CEMPRE 2024, REGIC, malhas v3. PAM/PPM 2025 include it but omit municipalities with no activity (5,564 and 5,568 rows).
2. **Boa Esperança do Norte** was installed on 1 Jan 2025 from Nova Ubiratã (~80% of its area) and Sorriso (~20%) (D, press). On a 5,571 map its Censo and GDP cells are null: use area-weighted parent values, flagged, or draw the 2022 boundaries.
3. **DF is one municipality** (5300108 Brasília); the 33 administrative regions have no data here. **Fernando de Noronha** (2605459) is a state district coded as a municipality, 3,364 people, ~350 km offshore (distance U).
4. **6 vs 7 digits.** DataSUS, RAIS, CAGED, MiSocial and CNES use 6. The first 6 digits are unique across all 5,571, so join on the prefix. **Never compute the 7th digit**: 9 official codes break the check-digit rule (2201919, 2201988, 2202251, 2611533, 3117836, 3152131, 4305871, 5203939, 5203962).
5. **Name joins.** 521 municipalities share a name with another. Name + UF is unique after stripping accents. CAPES left one mismatch: "SANT ANA DO LIVRAMENTO", RS.
6. **SIDRA symbols.** "-" = true zero; "X" = suppressed; "..." = not available; ".." = not applicable (U, not seen). Values are strings. Never cast "X" or "..." to 0. In PEVS, "..." fills 2,062 of 5,362 rows.
7. **Units.** GDP and crop values are in **thousand** reais. CEMPRE wages come in minimum wages (1606) or reais (10143). Anatel uses decimal commas and a BOM.
8. **Residence vs workplace.** Censo jobs and CEMPRE jobs are different concepts; never subtract them for one city and call it informality. Fernando de Noronha has more CEMPRE jobs than employed residents.
9. **Sample tables** (10xxx, 9517, 9537, 9929, 9936) are survey estimates and are noisy for small towns. The minimum population is 857 (3166600, 2026).
10. **Homicides in São Paulo city:** 2024 TabNet shows 266 assaults but **2,693 deaths of undetermined intent**. A raw homicide lens would make the city look far safer than it is. Show both, or use SINESP.
11. **TabNet omits municipalities** with no external-cause deaths: fill with 0. Drop the "MUNICIPIO IGNORADO" rows.
12. **Distance learning.** The higher-ed file has rows by dimension and mode (`TP_DIMENSAO`, `TP_MODALIDADE_ENSINO`). Count in-person enrolment only, or distance-learning hubs will distort Science.
13. **TLS.** `https://ibge.gov.br` (no www) fails: "self signed certificate in certificate chain". Use `www.ibge.gov.br`, which returns 403 to curl's default User-Agent but works with a browser-like one. The other 14 HTTPS hosts tested passed certificate checks, except that CAPES timed out in that round.
14. **FTP is unencrypted.** ftp.mtps.gov.br rejects FTPS ("Requested SSL level failed").
15. **INEP returns an HTML 404 page**, so check status and content type.
16. **Licences.** CAPES: CC-BY, stated in its API. IBGE: attribution expected, but I found no single licence page for SIDRA. INEP, MTE, DataSUS and MDS: not checked. Confirm before publishing; cite "Fonte: IBGE" and so on.

## 10. Not done
- No access test from a confirmed non-Brazilian IP; FTP hosts were tested only from Brazil.
- IDEB, SINISA and CNES establishment files were sized but not opened.
- No full RAIS_ESTAB download, so CEMPRE and RAIS totals are not cross-checked.
- One sample (SINESP 2025, 26.6 MB) slightly exceeded the 25 MB guideline.

Scripts: SCRATCH/tools/socio/ (`pull.py` runs every SIDRA query above; `rzip.py` lists or extracts one member of a remote zip; `tabnet.py`). Raw responses: SCRATCH/socio/ibge/sidra/.
