// What the Explorer can show and the advisors can compare: every measure with its formula, unit, year, basis and source.
//
//   metric = {key, label, short, group, format, unit, year, basis, src, desc, lens, calc, neutral?}
// `calc` (see model.js evalCalc) says how a group of municipalities gets its value:
//   {num, den, k}   ratio of totals          {floor, den}   the same, but suppressed numerators give a lower bound
//   {sum}           total                    {change, base} growth                 {mean, by, approx}  weighted mean
//   {gap: true}     GDP ÷ income, Brazil = 1 {own}          published per municipality only: null for groups
// Columns of the data files that no metric below covers are added from their own field definition and `agg` rule.
// Residents' jobs (census) and formal jobs (where the workplace is) never meet in one formula.
import { T, tx } from "../../../i18n.js";
import { calcColumns } from "./model.js";

export const GROUPS = {
  people: ["Gente", "People"], prosperity: ["Renda e produção", "Income and output"], work: ["Trabalho (onde a pessoa mora)", "Work (where people live)"],
  formal: ["Empregos formais (onde fica a empresa)", "Formal jobs (where the employer is)"], knowledge: ["Conhecimento", "Knowledge"],
  life: ["Vida diária", "Daily life"], health: ["Saúde", "Health"], farm: ["Campo", "Farming"], land: ["Território", "Land"], faith: ["Religião", "Religion"], politics: ["Política", "Politics"],
  race: ["Cor ou raça", "Colour or race"], other: ["Outras colunas", "Other columns"],
};
export const groupName = (g) => T(...(GROUPS[g] || GROUPS.other));

export const BASIS = {
  residence: ["conta onde a pessoa mora", "counted where people live"],
  workplace: ["conta onde fica o local de trabalho", "counted where the workplace is"],
  territory: ["conta no lugar em que ocorre", "counted where it happens"],
  mixed: ["PIB onde se produz; renda e população onde a pessoa mora", "GDP where it is produced; income and population where people live"],
};
export const basisName = (b) => (BASIS[b] ? T(...BASIS[b]) : "");

/** Publications behind the numbers: [pt, en]. Table numbers are IBGE SIDRA's. */
export const SRC = {
  pop: ["IBGE, Censo 2022, tabela 4714", "IBGE, 2022 census, table 4714"],
  growth: ["IBGE, Censo 2022, tabela 4709", "IBGE, 2022 census, table 4709"],
  age: ["IBGE, Censo 2022, tabela 9515", "IBGE, 2022 census, table 9515"],
  race: ["IBGE, Censo 2022, tabela 9605", "IBGE, 2022 census, table 9605"],
  religion: ["IBGE, Censo 2022, tabela 9537", "IBGE, 2022 census, table 9537"],
  income: ["IBGE, Censo 2022, tabela 10295", "IBGE, 2022 census, table 10295"],
  gdp: ["IBGE, PIB dos Municípios, tabela 5938", "IBGE, municipal GDP, table 5938"],
  contrib: ["IBGE, Censo 2022, tabela 10264", "IBGE, 2022 census, table 10264"],
  jobs: ["IBGE, Censo 2022, tabela 10262", "IBGE, 2022 census, table 10262"],
  labour: ["IBGE, Censo 2022, tabela 9517", "IBGE, 2022 census, table 9517"],
  cempre: ["IBGE, Cadastro Central de Empresas, tabela 9528", "IBGE, Central Register of Enterprises, table 9528"],
  degree: ["IBGE, Censo 2022, tabela 10061", "IBGE, 2022 census, table 10061"],
  literacy: ["IBGE, Censo 2022, tabela 9543", "IBGE, 2022 census, table 9543"],
  ideb: ["INEP, Ideb 2025", "INEP, Ideb 2025"],
  child_literacy: ["INEP, Indicador Criança Alfabetizada", "INEP, Literate Child Indicator"],
  capes: ["CAPES, docentes da pós-graduação", "CAPES, graduate-programme faculty"],
  internet: ["IBGE, Censo 2022, tabela 9936", "IBGE, 2022 census, table 9936"],
  sewage: ["IBGE, Censo 2022, tabela 6805", "IBGE, 2022 census, table 6805"],
  commute: ["IBGE, Censo 2022, tabela 10331", "IBGE, 2022 census, table 10331"],
  beds: ["Ministério da Saúde, CNES", "Ministry of Health, CNES"],
  infant: ["Ministério da Saúde, SIM e Sinasc", "Ministry of Health, SIM and Sinasc"],
  dengue: ["Ministério da Saúde, Sinan", "Ministry of Health, Sinan"],
  transfers: ["Tesouro Nacional, transferências aos municípios", "National Treasury, transfers to municipalities"],
  siconfi: ["Tesouro Nacional, contas de estados e municípios (Siconfi)", "National Treasury, accounts of states and municipalities (Siconfi)"],
  siconfi_payroll: ["Tesouro Nacional, contas dos municípios (Siconfi)", "National Treasury, accounts of the municipalities (Siconfi)"],
  munic: ["IBGE, Munic 2025", "IBGE, Munic 2025"],
  dadosjusbr: ["DadosJusBr, Transparência Brasil", "DadosJusBr, Transparência Brasil"],
  capag: ["Tesouro Nacional, capacidade de pagamento (Capag), prévia de setembro de 2026", "National Treasury, ability to pay (Capag), preview of September 2026"],
  caged: ["Ministério do Trabalho, Novo Caged", "Ministry of Labour, Novo Caged"],
  amendments: ["CGU, Portal da Transparência, emendas parlamentares", "CGU, Portal da Transparência, budget amendments"],
  sinisa: ["Ministério das Cidades, Sinisa 2026", "Ministry of Cities, Sinisa 2026"],
  school_census: ["INEP, Censo Escolar 2025", "INEP, 2025 School Census"],
  anatel: ["Anatel, cobertura móvel de setembro de 2026", "Anatel, mobile coverage of September 2026"],
  receita: ["Receita Federal, arrecadação por município", "Receita Federal, revenue by municipality"],
  sinesp: ["Ministério da Justiça, Sinesp VDE", "Ministry of Justice, Sinesp VDE"],
  sim: ["Ministério da Saúde, SIM", "Ministry of Health, SIM"],
  tse: ["TSE, eleições 2026, 2º turno para presidente", "TSE, 2026 elections, presidential runoff"],
  tse_votes: ["TSE, eleições 2026, votos por candidato e partido", "TSE, 2026 elections, votes by candidate and party"],
  approval_poll: ["Pesquisa Genial/Quaest, dezembro de 2026", "Genial/Quaest poll, December 2026"],
  census_city: ["IBGE, Censo 2022, favelas e comunidades urbanas", "IBGE, 2022 census, favelas and urban communities"],
  camara_votes: ["Câmara dos Deputados, votações do plenário", "Chamber of Deputies, floor roll calls"],
  bolsa: ["MDS, Bolsa Família", "MDS, Bolsa Família"],
  crops: ["IBGE, Produção Agrícola Municipal, tabela 5457", "IBGE, municipal crop survey, table 5457"],
  herds: ["IBGE, Pesquisa da Pecuária Municipal, tabela 3939", "IBGE, municipal livestock survey, table 3939"],
  land: ["IBGE, Cobertura e Uso da Terra", "IBGE, land cover and use"],
  biomes: ["IBGE, Biomas e Sistema Costeiro-Marinho", "IBGE, biomes of Brazil"],
  cfem: ["ANM, CFEM 2025", "ANM, CFEM 2025"],
  federal_transfers: ["Portal da Transparência, INSS, MDS e Tesouro Nacional", "Portal da Transparência, INSS, MDS and National Treasury"],
  inss: ["INSS, benefícios por município", "INSS, benefits by municipality"],
  bolsa_paid: ["MDS, Bolsa Família", "MDS, Bolsa Família"],
  bpc: ["MDS, BPC", "MDS, BPC"],
  pe_de_meia: ["Portal da Transparência, Pé-de-Meia", "Portal da Transparência, Pé-de-Meia"],
  mcmv: ["Ministério das Cidades, Minha Casa, Minha Vida", "Ministry of Cities, Minha Casa, Minha Vida"],
  quilombola: ["IBGE, Censo 2022, tabela 9578", "IBGE, 2022 census, table 9578"],
  sicor: ["Banco Central, SICOR", "Central Bank, SICOR"],
  inep_flow: ["INEP, Taxas de Rendimento Escolar 2025", "INEP, 2025 school flow rates"],
  aneel_outages: ["ANEEL, DEC e FEC", "ANEEL, DEC and FEC"],
  prf: ["Polícia Rodoviária Federal, acidentes de 2025", "Federal highway police, 2025 crashes"],
  women_violence: ["Ministério da Saúde, Sinan", "Ministry of Health, Sinan"],
  foreigners: ["IBGE, Censo 2022, tabela 10157", "IBGE, 2022 census, table 10157"],
  comex_muni: ["MDIC, Comex Stat", "MDIC, Comex Stat"],
  income_class: ["IBGE, Censo 2022, tabela 10296", "IBGE, 2022 census, table 10296"],
  ibge_border: ["IBGE, Faixa de Fronteira 2024", "IBGE, border strip 2024"],
  military_units: ["Ministério da Defesa, lista parcial de 2020", "Ministry of Defence, partial list of 2020"],
  worldclim_future: ["WorldClim 2.1, projeções CMIP6", "WorldClim 2.1, CMIP6 projections"],
  mapbiomas_mined: ["MapBiomas, Coleção 11", "MapBiomas, Collection 11"],
  prodes: ["INPE, PRODES", "INPE, PRODES"],
  climate: ["WorldClim 2.1", "WorldClim 2.1"],
  fires: ["INPE, Programa Queimadas", "INPE, fire monitoring programme"],
  protected: ["Funai e ICMBio/MMA", "Funai and ICMBio/MMA"],
};
export const srcName = (id) => (SRC[id] ? T(...SRC[id]) : "");

const M = (key, group, format, label, short, unit, year, basis, src, lens, calc, desc, extra = {}) =>
  ({ key, group, format, label: T(...label), short: T(...(short || label)), unit: unit ? T(...unit) : "", year, basis, src, lens, calc, desc: T(...desc), ...extra });

const rateOfPeople = ["por 10 mil habitantes", "per 10,000 residents"];
const PER_100K = ["por 100 mil habitantes por ano", "per 100,000 residents per year"];
const NEUTRAL = { neutral: true };

function definitions() {
  const race = (k, pt, en) => M(`race_${k}_pct`, "race", "pct", [pt, en], null, ["dos moradores", "of residents"], "2022", "residence", "race", "race",
    { num: `race_${k}`, den: "population" }, ["Moradores que se declaram assim no Censo. Composição da população, sem ordem de valor.", "Residents who describe themselves this way in the census. A composition, with no order of merit."], NEUTRAL);
  const rel = (k, pt, en) => M(`rel_${k}_pct`, "faith", "pct", [pt, en], null, ["das pessoas de 10 anos ou mais", "of people aged 10 and over"], "2022", "residence", "religion", "religion",
    { num: `rel_${k}`, den: "rel_total" }, ["Religião declarada no Censo por pessoas de 10 anos ou mais. Composição da população, sem ordem de valor.", "Religion stated in the census by people aged 10 and over. A composition, with no order of merit."], NEUTRAL);
  const ideb = (k, lens, label, short) => M(`ideb_${k}`, "knowledge", "float", label, short, ["nota de 0 a 10", "score from 0 to 10"], "2025", "territory", "ideb", lens, { mean: `ideb_${k}`, approx: true },
    [`Nota das escolas públicas: taxa de aprovação combinada com as provas do Saeb. Estados e Brasil usam a nota publicada pelo INEP${k === "high" ? " (nos estados, a da rede estadual)" : ""}; outros grupos de municípios, a média ponderada pela população, uma aproximação.`,
      `Score of public schools: pass rate combined with the Saeb tests. States and Brazil use the score INEP publishes${k === "high" ? " (for states, that of state-run schools)" : ""}; other groups of municipalities use the population-weighted mean, an approximation.`]);
  // Files give cities and states their own figure (seat, mean of the land); other groups average the seats by area.
  const climate = (k, lens, unit, label, short, [pt, en]) => M(k, "land", k === "rain" ? "int" : "float", label, short, [unit, unit], "1970–2000", "territory", "climate", lens, { mean: k, by: "area_km2", approx: true },
    [`${pt} Nos municípios e nas cidades, vale a sede; nos estados e no Brasil, a média do território. Em regiões, é a média das sedes ponderada pela área, uma aproximação.`,
      `${en} For municipalities and cities it is the seat's; for states and Brazil, the average over the territory. For regions, the mean of the seats weighted by area, an approximation.`], NEUTRAL);
  const pupils = ["% dos alunos do 2º ano", "% of second-year pupils"];
  const vote = (k, other, name) => M(`pres_${k}_pct`, "politics", "pct", [`Votos em ${name}`, `Votes for ${name}`], [name, name], ["dos votos válidos", "of valid votes"], "2026", "territory", "tse", "president",
    { num: `pres_${k}`, den: [`pres_${k}`, `pres_${other}`] }, ["Parcela dos votos válidos no 2º turno para presidente em 2026.", "Share of valid votes in the 2026 presidential runoff."], NEUTRAL);
  return [
    M("population", "people", "int", ["População", "Population"], ["Pessoas", "People"], ["moradores", "residents"], "2022", "residence", "pop", "density", { sum: "population" }, ["Moradores no Censo 2022.", "Residents in the 2022 census."]),
    M("density", "people", "float", ["Densidade", "Density"], null, ["moradores por km²", "residents per km²"], "2022", "residence", "pop", "density", { num: "population", den: "area_km2" }, ["População ÷ área.", "Population ÷ area."]),
    M("growth", "people", "signed", ["Crescimento 2010–2022", "Growth 2010–2022"], ["Cresci\u00admento", "Growth"], ["variação da população", "population change"], "2010–2022", "residence", "growth", "growth", { change: "population", base: "pop2010" }, ["Variação da população entre os censos, nos limites municipais de 2022.", "Population change between the censuses, on 2022 municipal borders."]),
    M("median_age", "people", "years", ["Idade mediana", "Median age"], null, ["anos", "years"], "2022", "residence", "age", "age", { mean: "median_age", approx: true }, ["Metade dos moradores é mais nova, metade é mais velha. Em grupos de municípios é uma aproximação: a média das medianas, ponderada pela população.", "Half of residents are younger, half older. For groups of municipalities it is an approximation: the mean of the medians, weighted by population."]),

    M("gdp", "prosperity", "money", ["PIB", "GDP"], null, ["R$ por ano", "R$ per year"], "2023", "territory", "gdp", "gdp_pc", { sum: "gdp" }, ["Produto interno bruto a preços correntes. Mostra onde a produção é registrada.", "Gross domestic product at current prices. It shows where output is recorded."]),
    M("gdp_pc", "prosperity", "brl", ["PIB por habitante", "GDP per resident"], ["PIB por hab.", "GDP per head"], ["R$ por ano", "R$ per year"], "2023/2022", "territory", "gdp", "gdp_pc", { num: "gdp", den: "population" }, ["PIB de 2023 ÷ população do Censo 2022. Não é a renda dos moradores.", "2023 GDP ÷ 2022 census population. It is not residents' income."]),
    M("income_pc", "prosperity", "brl", ["Renda média por pessoa", "Average income per person"], ["Renda", "Income"], ["R$ por mês", "R$ per month"], "2022", "residence", "income", "income", { mean: "income_pc", by: "population" }, ["Rendimento domiciliar por pessoa, por mês, média do Censo. Em grupos de municípios, a média é ponderada pela população.", "Monthly household income per person, census average. For groups of municipalities the mean is weighted by population."]),
    M("gap", "prosperity", "ratio", ["PIB em relação à renda", "GDP relative to income"], ["PIB ÷ renda", "GDP ÷ income"], ["Brasil = 1", "Brazil = 1"], "2023/2022", "mixed", "gdp", "gap", { gap: true }, ["PIB ÷ renda anual dos moradores, dividido pela mesma razão no Brasil. A partir de 2, o mapa sinaliza a diferença.", "GDP ÷ residents' yearly income, divided by the same ratio for Brazil. From 2 up, the map flags the difference."]),
    M("bolsa_pct", "prosperity", "pct", ["Bolsa Família", "Bolsa Família"], null, ["famílias por domicílio", "families per household"], "bolsa", "residence", "bolsa", "bolsa_familia", { num: "bolsa_familias", den: "households" }, ["Famílias no Bolsa Família ÷ domicílios do Censo 2022.", "Families on Bolsa Família ÷ households in the 2022 census."]),
    M("bolsa_people_pct", "prosperity", "pct", ["Moradores no Bolsa Família", "Residents on Bolsa Família"], ["No Bolsa Família", "On Bolsa Família"], ["dos moradores", "of residents"], "2026/2022", "residence", "bolsa", null, { num: "bolsa_people", den: "population" },
      ["Pessoas das famílias que receberam o Bolsa Família em novembro de 2026 ÷ população de 2022.", "People in the families that received Bolsa Família in November 2026 ÷ 2022 population."], NEUTRAL),
    M("bolsa_jobs", "prosperity", "float", ["Famílias no Bolsa Família por 100 empregos formais", "Families on Bolsa Família per 100 formal jobs"], ["Depen\u00addência", "Reliance"], ["famílias por 100 empregos", "families per 100 jobs"], "2026/2024", "mixed", "bolsa", "bolsa_jobs", { num: "bolsa_familias", den: "formal_total", k: 100 },
      ["Famílias que receberam em novembro de 2026 ÷ empregos formais de 2024. O emprego conta onde fica o trabalho e a família onde mora. Muitas famílias do programa também trabalham.", "Families paid in November 2026 ÷ formal jobs of 2024. Jobs count where the work is and families where they live. Many families on the programme also work."], NEUTRAL),
    M("bpc_pct", "prosperity", "pct", ["Recebem o BPC", "On BPC"], ["BPC", "BPC"], ["dos moradores", "of residents"], "2026/2022", "residence", "bpc", "bpc", { num: "bpc", den: "population" },
      ["Idosos e pessoas com deficiência de baixa renda que receberam o BPC em setembro de 2026 ÷ população de 2022.", "Low-income elderly and disabled people on BPC in September 2026 ÷ 2022 population."], NEUTRAL),
    M("mcmv_rate", "prosperity", "float", ["Minha Casa, Minha Vida por 100 domicílios", "Minha Casa, Minha Vida per 100 households"], ["Moradias", "Homes"], ["moradias por 100 domicílios", "homes per 100 households"], "2009–2026/2022", "territory", "mcmv", "mcmv", { num: "mcmv", den: "households", k: 100 },
      ["Moradias contratadas de 2009 a novembro de 2026, subsidiadas ou financiadas pelo FGTS ÷ domicílios de 2022.", "Homes contracted from 2009 to November 2026, subsidised or financed by the FGTS fund ÷ 2022 households."], NEUTRAL),
    M("mcmv_pending_rate", "prosperity", "float", ["Moradias subsidiadas a entregar por mil domicílios", "Subsidised homes to deliver per 1,000 households"], ["Casas a entregar", "Homes to deliver"], ["por mil domicílios", "per 1,000 households"], "2009–2026/2022", "territory", "mcmv", "mcmv_pending", { num: "mcmv_pending", den: "households", k: 1000 },
      ["Moradias do Minha Casa, Minha Vida pagas pelo orçamento federal, contratadas e ainda não entregues ÷ domicílios de 2022. A fonte não separa obra em andamento de obra parada.", "Minha Casa, Minha Vida homes paid for by the federal budget, contracted and not delivered yet ÷ 2022 households. The source does not tell works under way from stalled ones."], NEUTRAL),
    M("schools_offline_pct", "knowledge", "pct", ["Escolas públicas sem internet", "Public schools without internet"], ["Sem internet", "No internet"], ["das escolas públicas", "of public schools"], "2025", "territory", "school_census", "schools_offline", { num: "schools_offline", den: "public_schools" },
      ["Escolas públicas que declararam não ter internet ÷ escolas públicas.", "Public schools that declared they have no internet ÷ public schools."]),
    M("pdm_rate", "knowledge", "float", ["Pé-de-Meia por 100 jovens", "Pé-de-Meia per 100 young people"], ["Pé-de-Meia", "Pé-de-Meia"], ["por 100 de 15 a 19 anos", "per 100 aged 15 to 19"], "2026/2022", "mixed", "pe_de_meia", "pe_de_meia", { num: "pdm_students", den: "age_15", k: 100 },
      ["Estudantes do ensino médio público pagos pela frequência de abril de 2026 ÷ moradores de 15 a 19 anos em 2022.", "Pupils of public secondary schools paid for attending in April 2026 ÷ residents aged 15 to 19 in 2022."], NEUTRAL),
    M("favela_pct", "life", "pct", ["Moradores de favelas", "Residents of favelas"], ["Favelas", "Favelas"], ["dos moradores", "of residents"], "2022", "residence", "census_city", "favela", { num: "favela", den: "population" },
      ["Moradores de favelas e comunidades urbanas ÷ população, no Censo 2022.", "Residents of favelas and urban communities ÷ population, in the 2022 census."], NEUTRAL),
    M("quilombola_pct", "race", "pct", ["População quilombola", "Quilombola population"], ["Quilombolas", "Quilombola"], ["dos moradores", "of residents"], "2022", "residence", "quilombola", "quilombola", { num: "quilombola", den: "population" },
      ["Moradores que se declararam quilombolas no Censo 2022.", "Residents who declared themselves Quilombola in the 2022 census."], NEUTRAL),
    M("rural_credit_pc", "prosperity", "brl", ["Crédito rural por habitante", "Rural credit per resident"], ["Crédito rural", "Rural credit"], ["R$ por ano", "R$ per year"], "2025/2022", "territory", "sicor", "rural_credit", { num: "rural_credit", den: "population" },
      ["Contratos de crédito rural assinados em 2025 ÷ população de 2022. Conta onde fica o empreendimento; contratos grandes de cooperativas e indústrias aparecem na cidade delas.", "Rural credit contracts signed in 2025 ÷ 2022 population. Counted where the project is; large contracts of cooperatives and factories show in their town."], NEUTRAL),
    M("foreigners_rate", "people", "float", ["Estrangeiros e naturalizados", "Foreigners and naturalised Brazilians"], ["Imigrantes", "Immigrants"], ["por mil habitantes", "per 1,000 residents"], "2022", "residence", "foreigners", "foreigners", { num: "foreigners", den: "population", k: 1000 },
      ["Moradores estrangeiros ou naturalizados no Censo 2022 ÷ população. Estimativa por amostra, aproximada em cidades pequenas.", "Foreign or naturalised residents in the 2022 census ÷ population. Estimated from a sample, rough in small towns."], NEUTRAL),
    M("dropout", "knowledge", "percent", ["Abandono no ensino médio", "Dropout in secondary school"], ["Abandono", "Dropout"], ["% dos alunos", "% of pupils"], "2025", "territory", "inep_flow", "dropout", { mean: "dropout", by: "age_15", approx: true },
      ["Alunos que deixaram a escola antes do fim de 2025. Estados e Brasil usam a taxa do INEP; outros grupos, a média ponderada pelos jovens de 15 a 19 anos, uma aproximação.", "Pupils who left school before the end of 2025. States and Brazil use INEP's rate; other groups, the mean weighted by residents aged 15 to 19, an approximation."]),
    M("dropout_primary", "knowledge", "percent", ["Abandono no ensino fundamental", "Dropout in primary school"], ["Abandono (fund.)", "Dropout (primary)"], ["% dos alunos", "% of pupils"], "2025", "territory", "inep_flow", null, { mean: "dropout_primary", by: "age_15", approx: true },
      ["Alunos que deixaram a escola antes do fim de 2025. Estados e Brasil usam a taxa do INEP; outros grupos, uma média aproximada.", "Pupils who left school before the end of 2025. States and Brazil use INEP's rate; other groups, an approximate mean."]),
    M("outage_hours", "life", "float", ["Horas sem energia", "Hours without power"], ["Sem energia", "Without power"], ["horas por cliente", "hours per customer"], "2025", "territory", "aneel_outages", "outages", { mean: "outage_hours", by: "population", approx: true },
      ["Indicador oficial (DEC) de 2025, sem temporais e outras emergências. Estados e Brasil ponderam pelos clientes; outros grupos, pela população, uma aproximação.", "Official indicator (DEC) of 2025, without storms and other emergencies. States and Brazil are weighted by customers; other groups by population, an approximation."]),
    M("women_violence_rate", "life", "float", ["Violência contra a mulher notificada", "Violence against women notified"], ["Viol. contra a mulher", "Viol. against women"], ["por 10 mil mulheres", "per 10,000 women"], "2025/2022", "residence", "women_violence", "women_violence", { num: "women_violence", den: "women", k: 1e4 },
      ["Casos notificados por serviços de saúde em 2025 ÷ mulheres no Censo 2022. Valor baixo pode ser falta de notificação, e não lugar seguro.", "Cases notified by health services in 2025 ÷ women in the 2022 census. A low value can be a lack of notification, not a safe place."], NEUTRAL),
    M("femicide_rate", "life", "float", ["Feminicídios", "Femicides"], null, ["por 100 mil mulheres por ano", "per 100,000 women per year"], "2023–2025", "territory", "sinesp", null, { num: "femicides", den: "women", k: 1e5 / 3 },
      ["Vítimas de feminicídio registradas pelas polícias, média anual ÷ mulheres no Censo 2022. Em municípios pequenos, um só caso muda muito a taxa.", "Victims of femicide recorded by the police, yearly average ÷ women in the 2022 census. In small municipalities a single case changes the rate a lot."]),
    M("crashes_rate", "life", "float", ["Acidentes em rodovias federais", "Crashes on federal highways"], ["Acidentes", "Crashes"], ["por 100 km²", "per 100 km²"], "2025", "territory", "prf", "crashes", { num: "crashes", den: "area_km2", k: 100 },
      ["Acidentes registrados pela PRF em 2025 ÷ área. Ruas e rodovias estaduais ficam fora.", "Crashes recorded by the federal highway police in 2025 ÷ area. Streets and state roads are left out."]),
    M("fpm_pc", "prosperity", "brl", ["Repasse do FPM por habitante", "FPM transfer per resident"], ["FPM por hab.", "FPM per head"], ["R$ por ano", "R$ per year"], "2025/2022", "territory", "transfers", "transfers", { num: "fpm", den: "population" },
      ["Fundo de Participação dos Municípios de 2025, já sem os 20% do Fundeb, ÷ população de 2022. O fundo garante um mínimo a cada município, e os menores recebem mais por habitante. Não é a arrecadação própria.", "2025 Municipal Participation Fund, after the 20% withheld for Fundeb, ÷ 2022 population. The fund guarantees each municipality a minimum, and the smallest receive more per resident. It is not the municipality's own revenue."], NEUTRAL),
    M("fundeb_pc", "prosperity", "brl", ["Recebido do Fundeb por habitante", "Received from Fundeb per resident"], ["Fundeb por hab.", "Fundeb per head"], ["R$ por ano", "R$ per year"], "2025/2022", "territory", "transfers", null, { num: "fundeb", den: "population" },
      ["Tudo o que as prefeituras receberam do fundo da educação básica em 2025 ÷ população de 2022. Cerca de metade vem de impostos estaduais. O dinheiro dos governos estaduais não entra.", "Everything town halls received from the basic education fund in 2025 ÷ 2022 population. About half comes from state taxes. The state governments' money is not included."], NEUTRAL),

    M("own_taxes_pc", "prosperity", "brl", ["Impostos municipais por habitante", "Municipal taxes per resident"], ["Impostos munic.", "Town taxes"], ["R$ por ano", "R$ per year"], "2025/2022", "territory", "siconfi", "own_taxes", { num: ["iptu", "iss", "itbi"], den: "population" },
      ["IPTU, ISS e ITBI arrecadados pela prefeitura em 2025, já sem restituições e descontos, ÷ população de 2022. Municípios sem contas utilizáveis no Tesouro ficam fora.", "IPTU (property), ISS (services) and ITBI (property sales) taxes collected by the town hall in 2025, net of refunds and discounts, ÷ 2022 population. Municipalities without usable accounts at the Treasury are left out."], NEUTRAL),
    M("town_payroll_pc", "prosperity", "brl", ["Folha das prefeituras por habitante", "Town halls' payroll per resident"], ["Folha munic.", "Town payroll"], ["R$ por ano", "R$ per year"], "2025/2022", "territory", "siconfi_payroll", "town_payroll", { num: "town_payroll", den: "population" },
      ["Gasto dos municípios com quem está na ativa em 2025, sem aposentadorias e pensões, ÷ população de 2022. Municípios sem contas utilizáveis no Tesouro ficam fora, e Brasília também: não tem prefeitura.", "Municipalities' spending on people at work in 2025, without retirement and survivors' pensions, ÷ 2022 population. Municipalities without usable accounts at the Treasury are left out, and so is Brasília: it has no town hall."], NEUTRAL),
    M("town_staff_rate", "prosperity", "float", ["Servidores das prefeituras por mil habitantes", "Town hall staff per 1,000 residents"], ["Servidores munic.", "Town staff"], ["por mil habitantes", "per 1,000 residents"], "2025/2022", "workplace", "munic", "town_staff", { num: "town_staff", den: "population", k: 1000 },
      ["Pessoas que trabalham para a prefeitura, suas autarquias e fundações, com qualquer vínculo, ÷ população de 2022. É a resposta da própria prefeitura ao IBGE. Quem contrata empresas para tocar serviços aparece com menos gente.", "People working for the town hall, its agencies and foundations, under any tie, ÷ 2022 population. It is the town hall's own answer to IBGE. Those that hire companies to run services show fewer people."], NEUTRAL),
    M("federal_tax_pc", "prosperity", "brl", ["Tributos federais por habitante", "Federal taxes per resident"], ["Trib. federais", "Federal taxes"], ["R$ por ano", "R$ per year"], "2025/2022", "territory", "receita", "federal_taxes", { num: "federal_tax", den: "population" },
      ["Impostos e contribuições federais de 2025, inclusive a previdência, ÷ população de 2022. Conta onde foram pagos, em geral a sede da empresa, e não onde ela produz ou vende.", "2025 federal taxes and contributions, social security included, ÷ 2022 population. They count where they were paid, usually the company's head office, not where it produces or sells."], NEUTRAL),
    M("amendments_pc", "prosperity", "brl", ["Emendas parlamentares por habitante", "Budget amendments per resident"], ["Emendas por hab.", "Amend\u00adments"], ["R$ por ano", "R$ per year"], "2025/2022", "territory", "amendments", "amendments", { num: "amendments", den: "population" },
      ["Dinheiro que deputados e senadores destinaram no orçamento federal, pago a prefeituras e fundos municipais em 2025, ÷ população de 2022. Muda com a política e com o ano eleitoral. O dinheiro dos governos estaduais não entra.", "Money that members of Congress steered in the federal budget, paid to town halls and municipal funds in 2025, ÷ 2022 population. It changes with politics and with election years. The state governments' money is not included."], NEUTRAL),
    M("town_debt_pct", "prosperity", "pct", ["Dívida das prefeituras ÷ receita", "Town halls' debt ÷ revenue"], ["Dívida munic.", "Town debt"], ["da receita corrente líquida", "of net current revenue"], "2025", "territory", "capag", "credit", { num: "town_debt", den: "town_revenue" },
      ["Dívida das prefeituras no fim de 2025 ÷ o que entrou no caixa de forma regular no ano. É um dos três indicadores da nota de crédito do Tesouro. Municípios sem contas ficam fora; a dívida do governo do estado não entra.", "Town halls' debt at the end of 2025 ÷ what came in regularly over the year. It is one of the three indicators of the Treasury's credit grade. Municipalities without accounts are left out; the state government's debt is not included."]),
    M("jobs_net_rate", "formal", "float", ["Saldo de empregos formais por mil habitantes", "Balance of formal jobs per 1,000 residents"], ["Saldo de empregos", "Job balance"], ["por mil habitantes, em 12 meses", "per 1,000 residents, in 12 months"], "11/2025–10/2026", "workplace", "caged", "jobs_balance", { num: "jobs_net", den: "population", k: 1000 },
      ["Admissões menos desligamentos com carteira de novembro de 2025 a outubro de 2026, por mil habitantes de 2022. Negativo: perdeu empregos. Em municípios pequenos, uma só empresa muda muito o valor.", "Hirings minus separations under a formal contract, November 2025 to October 2026, per 1,000 residents of 2022. Negative: jobs were lost. In small municipalities a single company changes the value a lot."]),
    M("icms_pc", "prosperity", "brl", ["ICMS do estado por habitante", "State ICMS per resident"], ["ICMS do estado", "State ICMS"], ["R$ por ano", "R$ per year"], "2025/2022", "territory", "siconfi", "icms", { mean: "icms_pc", by: "population" },
      ["ICMS arrecadado pelo governo do estado em 2025 ÷ habitantes do estado. Municípios, regiões e cidades mostram o valor do estado: não existe arrecadação de ICMS por município.", "ICMS (sales tax) collected by the state government in 2025 ÷ the state's residents. Municipalities, regions and cities show the state's value: there is no municipal figure for ICMS."], NEUTRAL),

    M("federal_money_pc", "prosperity", "brl", ["Dinheiro federal por habitante", "Federal money per resident"], ["Dinheiro federal", "Federal money"], ["R$ por ano", "R$ per year"], "2024–2025/2022", "territory", "federal_transfers", "federal_money", { num: "federal_money", den: "population" },
      ["Repasses à prefeitura e Bolsa Família de 2025 mais benefícios do INSS de 2024 ÷ população de 2022. Não é todo o gasto federal, e o que vai para o governo do estado fica fora.", "Payments to the town hall and Bolsa Família in 2025 plus INSS benefits in 2024 ÷ 2022 population. It is not all federal spending, and what goes to the state government is left out."], NEUTRAL),
    M("fiscal_return", "prosperity", "ratio", ["Reais que voltam ao estado por real pago à União", "Reais back to the state per real paid to the federal government"], ["Volta por R$ 1", "Back per R$1"], ["recebido ÷ pago", "received ÷ paid"], "2024–2025", "territory", "federal_transfers", "fiscal_return", { mean: "fiscal_return", by: "federal_tax" },
      ["Dinheiro federal que chegou ao estado ÷ tributos federais pagos nele. Municípios, regiões e cidades mostram o valor do estado. O tributo conta na sede da empresa.", "Federal money that reached the state ÷ federal taxes paid in it. Municipalities, regions and cities show the state's value. Tax counts at the company's head office."], NEUTRAL),
    M("exports_pc", "prosperity", "int", ["Exportações por habitante", "Exports per resident"], ["Exportações", "Exports"], ["US$ por ano", "US$ per year"], "2025/2022", "territory", "comex_muni", "exports", { num: "exports", den: "population" },
      ["Valor exportado em 2025 ÷ população de 2022. Conta no endereço da empresa que exporta, e não onde o produto foi feito.", "Value exported in 2025 ÷ 2022 population. It counts at the exporting company's address, not where the goods were made."], NEUTRAL),
    M("poor_pct", "prosperity", "pct", ["Vivem com até meio salário mínimo", "Live on up to half a minimum wage"], ["Pobreza", "Poverty"], ["dos moradores", "of residents"], "2022", "residence", "income_class", "poverty", { num: "poor", den: "income_base" },
      ["Moradores de domicílios com renda de até meio salário mínimo por pessoa (R$ 606 por mês em 2022), inclusive sem renda.", "Residents of homes with an income of up to half a minimum wage per person (R$606 a month in 2022), including none."]),
    M("very_poor_pct", "prosperity", "pct", ["Vivem com até um quarto de salário mínimo", "Live on up to a quarter of a minimum wage"], ["Pobreza extrema", "Deep poverty"], ["dos moradores", "of residents"], "2022", "residence", "income_class", null, { num: "very_poor", den: "income_base" },
      ["Moradores de domicílios com renda de até R$ 303 por pessoa por mês em 2022, inclusive sem renda.", "Residents of homes with an income of up to R$303 per person a month in 2022, including none."]),

    M("workers", "work", "int", ["Pessoas ocupadas", "Workers"], ["Ocupados", "Workers"], ["moradores que trabalham", "residents who work"], "2022", "residence", "contrib", null, { sum: "workers" }, ["Moradores de 14 anos ou mais que trabalham, em qualquer lugar.", "Residents aged 14 and over who work, wherever the job is."]),
    M("informality", "work", "pct", ["Sem contribuição à previdência", "Not paying into social security"], ["Sem previ\u00addência", "Not insured"], ["dos moradores que trabalham", "of residents who work"], "2022", "residence", "contrib", "informality", { num: "uninsured_workers", den: "workers" }, ["Moradores ocupados que não contribuem para a previdência. É uma medida próxima da informalidade, não a mesma coisa.", "Working residents who do not pay into social security. Close to informality, but not the same."]),
    M("unemployment", "work", "pct", ["Desocupação", "Unemployment"], null, ["da força de trabalho", "of the labour force"], "2022", "residence", "labour", "unemployment", { num: "unemployed", den: "labour_force" }, ["Moradores que procuram trabalho e não encontraram ÷ força de trabalho, no Censo 2022.", "Residents who looked for work and found none ÷ labour force, in the 2022 census."]),
    M("production_pct", "work", "pct", ["Trabalham em indústria e construção", "Work in industry and construction"], ["Indústria e constr.", "Industry & constr."], ["dos moradores que trabalham", "of residents who work"], "2022", "residence", "jobs", null, { num: "y_production", den: "workers" }, ["Moradores ocupados em indústrias, energia, água e construção ÷ moradores ocupados.", "Residents working in industry, utilities and construction ÷ working residents."]),
    M("culture_rate", "work", "float", ["Trabalham com cultura e esporte", "Work in culture and sport"], ["Cultura e esporte", "Culture & sport"], ["por mil moradores que trabalham", "per 1,000 working residents"], "2022", "residence", "jobs", null, { num: "y_culture", den: "workers", k: 1000 }, ["Moradores ocupados em artes, cultura, esporte e recreação (seção R da CNAE).", "Residents working in arts, culture, sport and recreation (CNAE section R)."]),
    M("j_farm_pct", "work", "pct", ["Trabalham na agropecuária", "Work in farming"], ["No campo", "In farming"], ["dos moradores que trabalham", "of residents who work"], "2022", "residence", "jobs", null, { num: "j_agriculture", den: "workers" }, ["Moradores ocupados em agropecuária, florestas e pesca ÷ moradores ocupados.", "Residents working in farming, forestry and fishing ÷ working residents."]),

    M("formal_total", "formal", "int", ["Empregos formais", "Formal jobs"], null, ["empregos assalariados", "salaried jobs"], "2024", "workplace", "cempre", null, { sum: "formal_total" }, ["Pessoal assalariado das empresas e órgãos, no endereço da unidade. Não se compara com os moradores ocupados.", "Salaried staff of companies and public bodies, at the unit's address. Not comparable with working residents."]),
    M("f_mining_pct", "formal", "pct", ["Empregos formais na mineração", "Formal jobs in mining"], ["Mineração", "Mining"], ["dos empregos formais", "of formal jobs"], "2024", "workplace", "cempre", null, { floor: "f_mining", den: "formal_total" }, ["Indústrias extrativas, incluindo petróleo. Dados omitidos por sigilo tornam o valor um limite mínimo (≥).", "Extractive industries, oil included. Suppressed cells make the value a lower bound (≥)."]),
    M("f_manufacturing_pct", "formal", "pct", ["Empregos formais na indústria de transformação", "Formal jobs in manufacturing"], ["Indústria", "Manu\u00adfacturing"], ["dos empregos formais", "of formal jobs"], "2024", "workplace", "cempre", null, { floor: "f_manufacturing", den: "formal_total" }, ["Dados omitidos por sigilo tornam o valor um limite mínimo (≥).", "Suppressed cells make the value a lower bound (≥)."]),

    M("degree_pct", "knowledge", "pct", ["Ensino superior completo", "University degree"], ["Curso superior", "Degree"], ["das pessoas de 25 anos ou mais", "of people aged 25 and over"], "2022", "residence", "degree", "degree", { num: "degree", den: "adults25" }, ["Pessoas de 25 anos ou mais com superior completo.", "People aged 25 and over with a completed degree."]),
    M("literacy", "knowledge", "pct", ["Alfabetização", "Literacy"], null, ["das pessoas de 15 anos ou mais", "of people aged 15 and over"], "2022", "residence", "literacy", "literacy", { num: "literate", den: "pop15" }, ["Taxa de alfabetização das pessoas de 15 anos ou mais publicada pelo IBGE.", "IBGE's published literacy rate for people aged 15 and over."]),
    ideb("early", "ideb", ["Ideb, anos iniciais", "Ideb, years 1 to 5"], ["Ideb 1º–5º", "Ideb 1–5"]),
    ideb("late", null, ["Ideb, anos finais", "Ideb, years 6 to 9"], ["Ideb 6º–9º", "Ideb 6–9"]),
    ideb("high", null, ["Ideb, ensino médio", "Ideb, secondary school"], ["Ideb médio", "Ideb sec."]),
    M("child_literacy", "knowledge", "percent", ["Crianças alfabetizadas", "Children who can read"], ["Crianças alfab.", "Children reading"], pupils, "2025", "territory", "child_literacy", "child_literacy", { mean: "child_literacy", approx: true },
      ["Alunos do 2º ano que leem e escrevem no nível esperado. Estados e Brasil: resultado do INEP para as escolas públicas, estaduais e municipais. Municípios: só as escolas municipais. Outros grupos: média dos municípios ponderada pela população, uma aproximação.",
        "Second-year pupils who read and write at the expected level. States and Brazil: INEP's result for public schools, state-run and municipal. Municipalities: municipal schools only. Other groups: population-weighted mean of the municipalities, an approximation."]),
    M("child_literacy_goal", "knowledge", "percent", ["Meta de crianças alfabetizadas em 2030", "2030 goal for children who can read"], ["Meta 2030", "2030 goal"], pupils, "2030", "territory", "child_literacy", null, { mean: "child_literacy_goal", approx: true },
      ["Meta fixada pelo INEP. Quem já começou com 80% ou mais tem de continuar acima de 80%. Em grupos de municípios, média ponderada pela população.", "Goal set by INEP. Places that started at 80% or more have to stay above 80%. For groups of municipalities, the population-weighted mean."], NEUTRAL),
    M("full_time_pct", "knowledge", "pct", ["Alunos em tempo integral", "Full-time pupils"], ["Tempo integral", "Full-time"], ["dos alunos de escolas públicas", "of public school pupils"], "2025", "territory", "school_census", "full_time", { num: "full_time_public", den: "enrol_public" },
      ["Matrículas com 7 horas por dia ou mais nas escolas públicas, contadas onde fica a escola.", "Enrolments with 7 hours a day or more in public schools, counted where the school is."]),
    M("faculty_rate", "knowledge", "float", ["Docentes de pós-graduação", "Graduate faculty"], ["Docentes pós", "Grad faculty"], rateOfPeople, "2024/2022", "workplace", "capes", null, { num: "y_science", den: "population", k: 1e4 }, ["Docentes permanentes de mestrado e doutorado por 10 mil habitantes. Zero é um valor real.", "Permanent master's and doctoral faculty per 10,000 residents. Zero is a real value."]),
    M("y_science", "knowledge", "int", ["Docentes de pós-graduação (total)", "Graduate faculty (total)"], ["Docentes (total)", "Faculty (total)"], ["docentes", "faculty"], "2024", "workplace", "capes", null, { sum: "y_science" }, ["Docentes permanentes de mestrado e doutorado, onde fica o programa.", "Permanent master's and doctoral faculty, where the programme is."]),

    M("sewage_pct", "life", "pct", ["Esgoto por rede ou fossa ligada", "Sewer or linked septic tank"], ["Esgoto", "Sewage"], ["dos domicílios", "of households"], "2022", "residence", "sewage", "sewage", { num: "sewage", den: "households" }, ["Domicílios com esgoto ligado à rede geral, pluvial ou a fossa ligada à rede.", "Households connected to the sewer or storm network, or to a septic tank linked to it."]),
    M("sewage_treated_pct", "life", "pct", ["Esgoto tratado", "Sewage treated"], null, ["do esgoto gerado", "of the sewage produced"], "2025", "territory", "sinisa", "sewage_treated", { num: "sewage_treated", den: "water_used" },
      ["Esgoto tratado ÷ água consumida, que o ministério toma como o esgoto gerado. Passa de 100% onde a rede recebe chuva e água de poço. Estados e Brasil: total do ministério.",
        "Sewage treated ÷ water consumed, which the ministry takes as the sewage produced. It passes 100% where sewers take in rain and well water. States and Brazil: the ministry's total."]),
    M("water_loss_pct", "life", "pct", ["Água perdida", "Water lost"], null, ["da água produzida ou comprada", "of the water produced or bought"], "2025", "territory", "sinisa", "water_loss", { num: "water_lost", den: "water_in" },
      ["Água que entrou no sistema e não foi consumida nem usada em serviços públicos. Sem valor onde mais de 20% é vendida a outros municípios. Estados e Brasil: total do ministério.",
        "Water that entered the system and was neither consumed nor used in public services. No value where over 20% is sold to other municipalities. States and Brazil: the ministry's total."]),
    M("mobile_4g_pct", "life", "pct", ["Cobertura 4G", "4G coverage"], null, ["dos moradores", "of residents"], "2026", "residence", "anatel", null, { num: "net_4g", den: "population" },
      ["Moradores que vivem onde pelo menos uma operadora oferece 4G, segundo o modelo da Anatel. Não é medição do sinal.", "Residents who live where at least one operator offers 4G, according to Anatel's model. It is not a measurement of the signal."]),
    M("mobile_5g_pct", "life", "pct", ["Cobertura 5G", "5G coverage"], null, ["dos moradores", "of residents"], "2026", "residence", "anatel", "mobile_5g", { num: "net_5g", den: "population" },
      ["Moradores que vivem onde pelo menos uma operadora oferece 5G, segundo o modelo da Anatel. Zero é um valor real.", "Residents who live where at least one operator offers 5G, according to Anatel's model. Zero is a real value."]),
    M("internet_pct", "life", "pct", ["Internet em casa", "Internet at home"], ["Internet", "Internet"], ["dos domicílios", "of households"], "2022", "residence", "internet", "internet", { num: "internet", den: ["net_homes"] }, ["Domicílios com conexão à internet.", "Households with an internet connection."]),
    M("commute_pct", "life", "pct", ["Mais de 1 hora até o trabalho", "Over 1 hour to work"], ["Mais de 1 h", "Over 1 h"], ["de quem se desloca para trabalhar", "of those who travel to work"], "2022", "residence", "commute", "commute", { num: "commute_long", den: "commuters" }, ["Entre os moradores que saem de casa para trabalhar e voltam pelo menos três dias por semana.", "Among residents who leave home for work and return at least three days a week."]),
    M("beds_rate", "health", "float", ["Leitos hospitalares", "Hospital beds"], ["Leitos", "Beds"], ["por mil habitantes", "per 1,000 residents"], "beds", "workplace", "beds", "beds", { num: "beds", den: "population", k: 1000 }, ["Leitos por mil habitantes. Conta onde fica o hospital, não onde moram os pacientes.", "Beds per 1,000 residents. Counted where the hospital is, not where patients live."]),
    M("infant_rate", "health", "float", ["Mortalidade infantil", "Infant mortality"], ["Mort. infantil", "Infant deaths"], ["mortes por mil nascidos vivos", "deaths per 1,000 live births"], "2023–2025", "residence", "infant", "infant_mortality", { num: "infant_deaths", den: "births", k: 1000 },
      ["Mortes antes de 1 ano ÷ nascidos vivos, somas de três anos. Em municípios pequenos, um só caso muda muito a taxa. O que não foi registrado fica de fora.", "Deaths under one year ÷ live births, three-year totals. In small municipalities a single case changes the rate a lot. What was not registered is missing."]),
    M("doctors_rate", "health", "float", ["Médicos", "Doctors"], null, ["por mil habitantes", "per 1,000 residents"], "2026/2022", "workplace", "beds", "doctors", { num: "doctors", den: "population", k: 1000 },
      ["Médicos registrados em novembro de 2026, da rede pública e da privada, por mil habitantes de 2022. Cada médico conta em um só município: cidades pequenas atendidas por médicos de fora ficam com um número baixo demais.", "Doctors registered in November 2026, in public and private care, per 1,000 residents of 2022. Each doctor counts in one municipality only: small towns served by doctors from elsewhere come out too low."]),
    M("dengue_rate", "health", "float", ["Dengue", "Dengue"], null, PER_100K, "2024–2025", "residence", "dengue", "dengue", { num: ["dengue_2024", "dengue_2025"], den: "population", k: 1e5 / 2 },
      ["Casos prováveis notificados, média anual de 2024 e 2025 ÷ população. 2024 teve a maior epidemia já registrada no país, o que eleva a média. Lugares que notificam mais mostram mais casos.", "Probable cases reported, yearly average of 2024 and 2025 ÷ population. 2024 had the largest epidemic ever recorded in the country, which raises the average. Places that report more show more cases."]),
    M("violent_rate", "life", "float", ["Mortes violentas", "Violent deaths"], ["Mortes viol.", "Violent deaths"], PER_100K, "2023–2025", "territory", "sinesp", "violent_deaths", { num: "violent_deaths", den: "population", k: 1e5 / 3 }, ["Vítimas de homicídio, feminicídio, latrocínio e lesão seguida de morte, média anual ÷ população. Em municípios pequenos, um só caso muda muito a taxa.", "Victims of homicide, femicide, and robbery or assault ending in death, yearly average ÷ population. In small municipalities a single case changes the rate a lot."]),
    M("undetermined_rate", "life", "float", ["Mortes de intenção indeterminada", "Deaths of undetermined intent"], ["Indeter\u00adminadas", "Undeter\u00admined"], PER_100K, "2023–2025", "residence", "sim", "undetermined_deaths", { num: "undetermined_deaths", den: "population", k: 1e5 / 3 }, ["Mortes por causa externa em que não se apurou se foi acidente, suicídio ou agressão, média anual ÷ população. Uma taxa alta indica registro incompleto.", "Deaths from external causes never established as accident, suicide or assault, yearly average ÷ population. A high rate points to incomplete records."], NEUTRAL),
    M("transport_rate", "life", "float", ["Mortes no trânsito", "Traffic deaths"], ["Trânsito", "Traffic"], PER_100K, "2023–2025", "residence", "sim", "transport_deaths", { num: "transport_deaths", den: "population", k: 1e5 / 3 },
      ["Mortes em acidentes de transporte, média anual ÷ população. Conta onde a vítima morava, não onde foi o acidente. Onde há muitas mortes de intenção indeterminada, como em São Paulo, no Rio de Janeiro, em Minas Gerais e no Ceará, a taxa pode estar baixa demais. Em municípios pequenos, um só caso muda muito a taxa.", "Deaths in transport accidents, yearly average ÷ population. Counted where the victim lived, not where the accident was. Where many deaths are of undetermined intent, as in São Paulo, Rio de Janeiro, Minas Gerais and Ceará, the rate may be too low. In small municipalities a single case changes the rate a lot."]),
    M("prison_crowding", "life", "int", ["Presos para cada 100 vagas no estado", "Prisoners per 100 places in the state"], ["Lotação dos presídios", "Prison crowding"], ["presos por 100 vagas", "prisoners per 100 places"], "2025", "territory", "sisdepen", "prison_crowding", { mean: "prison_crowding", by: "population", approx: true },
      ["Presos ÷ vagas de todos os presídios do estado, no fim de 2025. Municípios, regiões e cidades mostram o valor do estado, porque os presos vêm do estado inteiro.", "Prisoners ÷ places in all prisons of the state, at the end of 2025. Municipalities, regions and cities show the state's value, because prisoners come from all over it."]),
    M("judge_pay", "politics", "brl", ["Remuneração média dos juízes do estado", "Average pay of the state's judges"], ["Salário dos juízes", "Judges' pay"], ["R$ por mês", "R$ a month"], "2025", "territory", "dadosjusbr", "judge_pay", { mean: "judge_pay", by: "population", approx: true },
      ["Salário-base mais o que é pago além dele aos juízes do Tribunal de Justiça do estado, média por mês de 2025. Municípios, regiões e cidades mostram o valor do estado. Roraima e Piauí ficam sem valor, porque a fonte tem meses com erro.", "Base pay plus what is paid on top of it to the judges of the state's court, average per month of 2025. Municipalities, regions and cities show the state's value. Roraima and Piauí have no value, because the source has wrong months."], NEUTRAL),
    vote("13", "22", "Lula"),
    vote("22", "13", "Flávio Bolsonaro"),
    M("turnout_pct", "politics", "pct", ["Comparecimento às urnas", "Voter turnout"], ["Comparecimento", "Turnout"], ["dos eleitores aptos", "of registered voters"], "2026", "territory", "tse", "turnout", { num: "turnout", den: "voters" },
      ["Eleitores que votaram no 2º turno para presidente em 2026, incluindo brancos e nulos.", "Registered voters who voted in the 2026 presidential runoff, blank and spoiled ballots included."], NEUTRAL),
    M("approval", "politics", "pct", ["Aprovação do governo federal no estado", "Approval of the federal government in the state"], ["Aprovação", "Approval"], ["dos eleitores do estado", "of the state's voters"], "2026", "residence", "approval_poll", "approval", { mean: "approval", by: "population", approx: true },
      ["Pesquisa Genial/Quaest de dezembro de 2026, com margem de 2 a 3 pontos em cada estado. Municípios, regiões e cidades mostram o valor do estado. Não é um dado oficial.", "Genial/Quaest poll of December 2026, with a margin of 2 to 3 points in each state. Municipalities, regions and cities show the state's value. It is not an official figure."], NEUTRAL),
    M("gov_votes", "politics", "pct", ["Votos com o governo dos deputados do estado", "Votes with the government by the state's deputies"], ["Votos com o governo", "With the government"], ["dos votos em votações disputadas", "of votes in contested roll calls"], "2023–2026", "residence", "camara_votes", "gov_votes", { mean: "gov_votes", by: "population", approx: true },
      ["Votos dos deputados federais do estado iguais ao que o governo pediu no plenário, em votações em que o lado perdedor teve ao menos 10%. Municípios, regiões e cidades mostram o valor do estado. Não prevê o Congresso de 2027.", "Votes by the state's federal deputies that matched what the government asked for on the floor, in roll calls where the losing side had at least 10%. Municipalities, regions and cities show the state's value. It does not predict the Congress of 2027."], NEUTRAL),
    M("faith_rate", "life", "float", ["Endereços de organizações religiosas", "Religious organisations' addresses"], ["Org. religiosas", "Religious orgs."], rateOfPeople, "2024/2022", "workplace", "cempre", null, { num: "y_faith", den: "population", k: 1e4 }, ["Organizações registradas de qualquer tradição. Não mede crença nem frequência; cultos sem registro ficam de fora.", "Registered organisations of any tradition. It does not measure belief or attendance; unregistered worship is missing."], NEUTRAL),

    M("y_food", "farm", "money", ["Produção do campo", "Farm output"], ["Campo (R$)", "Farm (R$)"], ["R$ de valor adicionado", "R$ of value added"], "2021", "territory", "gdp", null, { sum: "y_food" }, ["Valor adicionado da agropecuária: lavouras, criação, florestas e pesca. 2021 é o último ano publicado por setor.", "Farm value added: crops, livestock, forestry and fishing. 2021 is the last year published by sector."]),
    M("food_pc", "farm", "brl", ["Produção do campo por habitante", "Farm output per resident"], ["Campo por hab.", "Farm per head"], ["R$ por ano", "R$ per year"], "2021/2022", "territory", "gdp", null, { num: "y_food", den: "population" }, ["Valor adicionado da agropecuária em 2021 ÷ população de 2022.", "Farm value added in 2021 ÷ 2022 population."]),
    M("cattle_pc", "farm", "float", ["Bovinos por habitante", "Cattle per resident"], ["Bovinos por hab.", "Cattle per head"], ["cabeças por habitante", "head per resident"], "2025/2022", "territory", "herds", null, { num: "herd_cattle", den: "population" }, ["Rebanho bovino ÷ população de 2022.", "Cattle herd ÷ 2022 population."]),

    M("area_km2", "land", "km2", ["Área", "Area"], null, ["km²", "km²"], "2022", "territory", "pop", null, { sum: "area_km2" }, ["Área territorial oficial.", "Official land area."]),
    M("cleared_pct", "land", "pct", ["Desmatamento recente", "Recent clearing"], ["Desma\u00adtamento", "Clearing"], ["da área, em cinco anos", "of the area, in five years"], "2021–2025", "territory", "prodes", "clearing", { num: "cleared", den: "area_km2" },
      ["Vegetação natural derrubada, legalmente ou não, de agosto de 2020 a julho de 2025 ÷ área. Não desconta o que voltou a crescer. Onde quase nada restava antes, o valor é baixo.", "Natural vegetation cleared, legally or not, from August 2020 to July 2025 ÷ area. Regrowth is not subtracted. Where almost nothing was left before, the value is low."]),
    climate("temp", "temperature", "°C", ["Temperatura média", "Mean temperature"], ["Temper.", "Temp."], ["Média do ano, de 1970 a 2000.", "Yearly mean, 1970 to 2000."]),
    climate("warm", null, "°C", ["Máxima do mês mais quente", "High of the hottest month"], ["Máxima", "High"], ["Média das máximas diárias do mês mais quente, de 1970 a 2000.", "Average daily high of the hottest month, 1970 to 2000."]),
    climate("cold", null, "°C", ["Mínima do mês mais frio", "Low of the coldest month"], ["Mínima", "Low"], ["Média das mínimas diárias do mês mais frio, de 1970 a 2000.", "Average daily low of the coldest month, 1970 to 2000."]),
    climate("rain", "rain", "mm", ["Chuva por ano", "Rain per year"], ["Chuva", "Rain"], ["Chuva média por ano, de 1970 a 2000.", "Average rain per year, 1970 to 2000."]),
    M("fires_rate", "land", "float", ["Focos de fogo", "Fire detections"], ["Focos", "Fires"], ["por 100 km²", "per 100 km²"], "2025", "territory", "fires", "fires", { num: "fires", den: "area_km2", k: 100 }, ["Focos detectados pelo satélite de referência em 2025 ÷ área. Um foco é um ponto quente na imagem, não um incêndio.", "Detections by the reference satellite in 2025 ÷ area. A detection is a hot pixel, not a fire."]),
    M("royalties_pc", "land", "brl", ["Royalties da mineração por habitante", "Mining royalties per resident"], ["Royalties", "Royalties"], ["R$ por ano", "R$ per year"], "2025/2022", "territory", "cfem", "royalties", { num: "royalties", den: "population" },
      ["CFEM paga pelas mineradoras em 2025 pelo que extraíram ali ÷ população de 2022. Divide-se entre município, estado e União. Petróleo e gás ficam fora.", "CFEM paid by mining companies in 2025 for what they extracted there ÷ 2022 population. It is shared by the municipality, the state and the federal government. Oil and gas are left out."], NEUTRAL),
    M("garimpo_rate", "land", "float", ["Área de garimpo", "Garimpo area"], ["Garimpo", "Garimpo"], ["hectares por 100 km²", "hectares per 100 km²"], "2025", "territory", "mapbiomas_mined", "garimpo", { num: "garimpo_ha", den: "area_km2", k: 100 },
      ["Área de garimpo nas imagens de satélite de 2025 ÷ área. Inclui o legal e o ilegal.", "Garimpo area in 2025 satellite images ÷ area. Legal and illegal together."], NEUTRAL),

    ...[["warm", "future_heat", "°C", ["Aquecimento do mês mais quente até 2050", "Warming of the hottest month by 2050"], ["Calor em 2050", "Heat in 2050"]], ["rain", "future_rain", "%", ["Mudança da chuva até 2050", "Change in rain by 2050"], ["Chuva em 2050", "Rain in 2050"]]]
      .map(([k, lens, unit, label, short]) => M(`future_${k}`, "land", "float", label, short, [unit, unit], "2041–2060", "territory", "worldclim_future", lens, { mean: `future_${k}`, by: "area_km2", approx: true },
        ["Projeção para 2041–2060 em relação a 1970–2000, cenário SSP2-4.5, mediana de 24 modelos, na sede do município. Em grupos, média ponderada pela área, uma aproximação.", "Projection for 2041–2060 against 1970–2000, scenario SSP2-4.5, median of 24 models, at the municipality's seat. For groups, the area-weighted mean, an approximation."], NEUTRAL)),

    race("white", "Branca", "White"), race("black", "Preta", "Black"), race("mixed", "Parda", "Mixed (parda)"), race("asian", "Amarela", "Asian (amarela)"), race("indigenous", "Indígena", "Indigenous"),
    rel("catholic", "Católica", "Catholic"), rel("evangelical", "Evangélica", "Evangelical"), rel("spiritist", "Espírita", "Spiritist"),
    rel("afro", "Umbanda e candomblé", "Umbanda and Candomblé"), rel("other", "Outras religiões", "Other religions"), rel("none", "Sem religião", "No religion"),
  ];
}

// Raw columns that only feed the measures above, or that are keys rather than numbers.
const HIDDEN = new Set(["cell", "state", "cbsa", "region", "tier", "gap_reason", "income_mass", "income_base", "defence", "border", "border_line", "twin", "future_agree", "y_gold", "fed_lead", "gov_lead", "credit_grade",
  "water_in", "water_lost", "water_used", "sewage_treated", "net_4g", "net_5g"]); // the volumes leave out who gave no usable answer: a sum of them would mislead
const FORMATS = { int: "int", brl: "brl", money: "money", pct: "pct", float: "float", years: "years", km2: "km2", ratio: "ratio", signed: "signed" };
const groupOfColumn = (k) => (/^(j_|unemployed|labour_force)/.test(k) ? "work" : /^f_|^formal|^jobs_net/.test(k) ? "formal" : /^(crop|herd|va_agro)/.test(k) ? "farm" : /^va_/.test(k) ? "prosperity"
  : /^(race_|quilombola)/.test(k) ? "race" : /^rel_/.test(k) ? "faith" : /^(edu|dropout|ideb|enrol|full_time|public_schools|schools_offline|institutions|programs|degree|adults25|literate|pop15)/.test(k) ? "knowledge" : /^(age_|pop|foreigners)/.test(k) ? "people" : /^(violent_|attempted_|undetermined_|transport_|women|femicides|outage_|crash|favela)/.test(k) ? "life"
  : /^(births|infant|doctors|dengue)/.test(k) ? "health" : /^(rural_credit|pronaf|bolsa_people|bpc|pdm_|mcmv|federal_town|inss_paid|bolsa_paid|federal_money|exports|poor|very_poor|fpm|fundeb|iptu|iss|itbi|federal_tax|amendments|town_debt|town_revenue|town_payroll|town_staff|spend_share|cash_share)$/.test(k) ? "prosperity" : /^(cleared|royalties|garimpo_ha|mined_ha|units|floods|future_.*)$/.test(k) ? "land" : /^(voters|turnout|pres_|fed_|gov_|approval|judge_)/.test(k) ? "politics" : "other");

// The exact table behind families of raw columns; the rest name the source file's own title.
const RAW_SRC = [[/^crop_/, "crops"], [/^herd_/, "herds"], [/^j_/, "jobs"], [/^(f_|formal)/, "cempre"], [/^va_/, "gdp"], [/^age_/, "age"], [/^race_/, "race"], [/^rel_/, "religion"], [/^(violent|attempted)_/, "sinesp"], [/^(undetermined|transport)_/, "sim"], [/^(births|infant)/, "infant"], [/^doctors/, "beds"], [/^dengue/, "dengue"], [/^(fpm|fundeb)$/, "transfers"], [/^(iptu|iss|itbi)$/, "siconfi"], [/^federal_tax$/, "receita"], [/^town_payroll$/, "siconfi_payroll"], [/^town_staff$/, "munic"], [/^judge_pay$/, "dadosjusbr"], [/^(town_|spend_share|cash_share)/, "capag"], [/^jobs_net/, "caged"], [/^amendments$/, "amendments"], [/^cleared$/, "prodes"], [/^royalties$/, "cfem"], [/^(federal_town|federal_money)$/, "federal_transfers"], [/^inss_paid$/, "inss"], [/^bolsa_paid$/, "bolsa_paid"], [/^bpc$/, "bpc"], [/^pdm_/, "pe_de_meia"], [/^mcmv/, "mcmv"], [/^quilombola$/, "quilombola"], [/^(rural_credit|pronaf)$/, "sicor"], [/^dropout/, "inep_flow"], [/^outage_/, "aneel_outages"], [/^crash/, "prf"], [/^women/, "women_violence"], [/^femicides$/, "sinesp"], [/^foreigners$/, "foreigners"], [/^exports$/, "comex_muni"], [/^(poor|very_poor)$/, "income_class"], [/^units$/, "military_units"], [/^future_/, "worldclim_future"], [/^(garimpo|mined)_ha$/, "mapbiomas_mined"], [/^((enrol|full_time)_public|public_schools|schools_offline)$/, "school_census"], [/^favela$/, "census_city"], [/^approval$/, "approval_poll"], [/^(unemployed|labour_force)$/, "labour"], [/^(voters|turnout|pres_)/, "tse"], [/^(fed|gov)_/, "tse_votes"]];

/** A metric for a raw column of a data file, following its `agg` rule. */
function rawMetric(f, table) {
  const c = table.cols[f.key];
  if (HIDDEN.has(f.key) || !c?.some((v) => typeof v === "number")) return null;
  const calc = f.agg === "sum" ? { sum: f.key } : f.agg === "mean" ? { mean: f.key, by: "population", approx: true } : { own: f.key };
  const unit = tx(f, "unit") || "";
  return {
    key: f.key, group: groupOfColumn(f.key), format: f.unit === "brl" && f.agg === "sum" ? "money" : FORMATS[f.format] || "float",
    label: tx(f, "label") || f.key, short: tx(f, "label") || f.key, unit: unit === "brl" ? "R$" : unit, year: String(f.year ?? ""), basis: f.basis, src: RAW_SRC.find(([re]) => re.test(f.key))?.[1] || null, source: f.source,
    lens: null, calc, desc: tx(f, "description") || "", raw: true, neutral: /^(race|rel|pres)_/.test(f.key),
  };
}

/** Every measure the loaded columns allow, as Map key → metric. Call again after more columns arrive. */
export function buildMetrics(table) {
  const out = new Map();
  const used = new Set();
  for (const m of definitions()) {
    if (!table.has(calcColumns(m.calc))) continue;
    // A year that lives in the data ("beds", "bolsa": registers updated monthly) comes from the column's own field.
    const col = { beds: "beds", bolsa: "bolsa_familias" }[m.year];
    if (col) m.year = String(table.fields.get(col)?.year ?? "");
    out.set(m.key, m);
    if (m.calc.sum) used.add(m.calc.sum);
    if (m.calc.mean) used.add(m.calc.mean);
  }
  for (const f of table.fields.values()) {
    if (out.has(f.key) || used.has(f.key)) continue;
    const m = rawMetric(f, table);
    if (m) out.set(m.key, m);
  }
  return out;
}
