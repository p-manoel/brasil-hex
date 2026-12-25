# Next sources: what was tested on 24 December 2026

Seven research agents went through every module of [mcp-brasil](https://github.com/mcp-brasil/mcp-brasil) and tested the publishers behind it.
The goal is a map that can become a "President of Brazil 2027–2030" game, sold in some form. This is a record: addresses and figures are of that day.
Items 1 to 5, 7, 9, 10, 12 to 21 are on the map, and the favelas and nursery of item 8; for them, `docs/SOURCES.md` and `docs/DECISIONS.md` win.

| # | Subject | Address that worked | Coverage | Trap | Licence seen |
|---|---|---|---|---|---|
| 1 | FPM and Fundeb per municipality | Tesouro Transparente, `transferencias-obrigatorias-da-uniao-por-municipio` | 5,570 | SIAFI codes | ODbL |
| 2 | Infant mortality, doctors, dengue | TabNet: `sim/cnv/inf10br.def`, `sinasc/cnv/nvbr.def`, `cnes/cnv/prid02br.def`, `sinannet/cnv/denguebbr.def` | about 5,500 | few cases in small towns | none found on TabNet; the same subjects are `cc-by` on the SUS portal |
| 3 | Children who can read, goals to 2030 | `download.inep.gov.br/avaliacao_da_alfabetizacao/resultados/` | 5,485 | municipal network only | gov.br footer |
| 4 | Clearing by year (PRODES) | `terrabrasilis.dpi.inpe.br/app/prodes/dashboard/deforestation/files/` | 5,550 | undocumented files; `legal_amazon` overlaps the biomes | CC BY-SA 4.0 |
| 5 | President's dashboard (done) | Treasury result spreadsheet (RTN); IBGE SIDRA 1737 v2265, 6381 v4099, 5932 v6562; BCB SGS 432, 13762, 5793, 5727, 1, 13982; Focus `ExpectativasMercadoAnuais` | national | series 432 holds future dates | ODbL (Treasury, BCB) |
| 6 | President 2002–2022 | `cdn.tse.jus.br/estatistica/sead/odsele/votacao_candidato_munzona/votacao_candidato_munzona_{year}.zip`, member `_BR.csv` | 5,564 to 5,570 | "VT" and "ZZ" rows | `cc-by` |
| 7 | Road deaths; air routes (both done) | already downloaded: `data/raw/sim` (V01–V99), `data/raw/anac_airports/traffic_2025.csv` | 5,570; 1,076 pairs | residence, not place; flight legs, not journeys | none found |
| 8 | Census not used yet (favelas and nursery done) | SIDRA 9888 (favelas), 9578 (Quilombola), 9866 (holiday and empty homes), 9880, 10158, 9585, 10056 (nursery) | 5,570 | `-` is zero | IBGE page refused access |
| 9 | Congress of 2027 (done) | `dadosabertos.camara.leg.br/arquivos/votacoesVotos/csv/votacoesVotos-{year}.csv`; `legis.senado.leg.br/dadosabertos/senador/lista/atual` | national | near-unanimous votes inflate alignment; the server cuts long downloads | none found (Câmara) |
| 10 | Federal works, stalled ones (done) | `api-publica.obrasgov.gestao.gov.br/obras` | points | 838 stalled works against 11,469 counted by TCU in 2025; wrong points and values | ODbL |
| 11 | Pix | BCB Olinda `TransacoesPixPorMunicipio` | 5,571 | use payers who are people only | ODbL |
| 12 | 4G and 5G (done) | `anatel.gov.br/dadosabertos/paineis_de_dados/infraestrutura/cobertura_movel.zip` (read one member) | 5,570 | base changed to the 2022 census | none found |
| 13 | Reservoirs (done) | ONS open data, daily | 158 points, not the 139 first counted | 94 are run-of-river | `cc-by` |
| 14 | Disasters 1991–2025 (done) | Atlas Digital de Desastres (MIDR) | 5,256 | Brumadinho 2019 is missing | none found |
| 15 | Budget amendments (done) | Portal da Transparência ZIP, file `PorFavorecido` | 5,531 | the file with IBGE codes places only 4% of the money | none found |
| 16 | Water, sewage treated, rubbish, SINISA (done) | three ZIPs at gov.br/cidades | 5,272 / 2,856 / 4,863 | self-reported, absurd percentages | gov.br footer |
| 17 | School census 2025 (done) | `download.inep.gov.br/dados_abertos/microdados_censo_escolar_2025_.zip` | 5,571 | active schools only | gov.br footer |
| 18 | Prisons, SISDEPEN (done) | SENAPPEN, 19th cycle CSV | 1,360 units | leave out house arrest; rates by state only | gov.br footer |
| 19 | Credit grade of towns and states, CAPAG (done) | Tesouro Transparente | 4,971 graded | "n.d." is unknown | ODbL |
| 20 | Formal jobs created and lost, Novo CAGED (done) | MTE's FTP, monthly .7z | 5,486 | add up 12 months, with late and cancelled entries | none found |
| 21 | Taxes collected in 2025 (done) | `apidatalake.tesouro.gov.br/ords/siconfi/tt/dca` (one entity per request); Receita Federal, `receitadata/arrecadacao` | 27 states; municipalities that sent accounts | gross amounts include waived tax; December 2025 of two federal columns is wrong | ODbL (Treasury) |

**Second line:** vaccination, fine particles (PM2.5), Minha Casa Minha Vida, power cuts (DEC/FEC), rooftop solar, federal highway crashes, BPC, towns without a bank
branch, climate risk (AdaptaBrasil), emissions (SEEG), Ibama fines, dropout.

**Back in the queue: left out only because of their licence.** On 24 December 2026 the owner decided that the map runs locally, with no sale or publication planned.
- **Climate, WorldClim 2.1:** done on 24 December 2026 (source `worldclim`, lenses `temperature` and `rain`). The dry season is still missing: the monthly rain file (`wc2.1_5m_prec.zip`, 23 MB) would give it.
- **DataJud, court cases** (CNJ's API; needs a key, so not tested): non-commercial terms. Whether it can be mapped by municipality is unknown. "Justiça em Números" has the totals by state without a key: done (source `cnj`).

**Rejected:** state audit courts and ISP-RJ (one state each); B3, CVM, Anvisa, case law, news, official gazettes and public
purchases (nothing to read on a map). INCRA and ANTT could not be reached.

**Licences: only if the map is ever published or sold.** ODbL and CC BY-SA ask that derived data be shared under the same licence: keep those files apart. Many gov.br sites carry a
CC BY-ND footer ("no derivatives"); whether it covers data files is unknown and has to be asked. On the SUS open data portal, none of the 157 datasets
declares BY-ND, contrary to what mcp-brasil says; `hospitais-e-leitos` is `cc-by`. TSE's datasets are `cc-by`.
