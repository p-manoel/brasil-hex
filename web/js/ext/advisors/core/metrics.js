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
  life: ["Vida diária", "Daily life"], farm: ["Campo", "Farming"], land: ["Território", "Land"], faith: ["Religião", "Religion"], politics: ["Eleições", "Elections"],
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
  capes: ["CAPES, docentes da pós-graduação", "CAPES, graduate-programme faculty"],
  internet: ["IBGE, Censo 2022, tabela 9936", "IBGE, 2022 census, table 9936"],
  sewage: ["IBGE, Censo 2022, tabela 6805", "IBGE, 2022 census, table 6805"],
  commute: ["IBGE, Censo 2022, tabela 10331", "IBGE, 2022 census, table 10331"],
  beds: ["Ministério da Saúde, CNES", "Ministry of Health, CNES"],
  sinesp: ["Ministério da Justiça, Sinesp VDE", "Ministry of Justice, Sinesp VDE"],
  sim: ["Ministério da Saúde, SIM", "Ministry of Health, SIM"],
  tse: ["TSE, eleições 2026, 2º turno para presidente", "TSE, 2026 elections, presidential runoff"],
  tse_votes: ["TSE, eleições 2026, votos por candidato e partido", "TSE, 2026 elections, votes by candidate and party"],
  bolsa: ["MDS, Bolsa Família", "MDS, Bolsa Família"],
  crops: ["IBGE, Produção Agrícola Municipal, tabela 5457", "IBGE, municipal crop survey, table 5457"],
  herds: ["IBGE, Pesquisa da Pecuária Municipal, tabela 3939", "IBGE, municipal livestock survey, table 3939"],
  land: ["IBGE, Cobertura e Uso da Terra", "IBGE, land cover and use"],
  biomes: ["IBGE, Biomas e Sistema Costeiro-Marinho", "IBGE, biomes of Brazil"],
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

    M("workers", "work", "int", ["Pessoas ocupadas", "Workers"], ["Ocupados", "Workers"], ["moradores que trabalham", "residents who work"], "2022", "residence", "contrib", null, { sum: "workers" }, ["Moradores de 14 anos ou mais que trabalham, em qualquer lugar.", "Residents aged 14 and over who work, wherever the job is."]),
    M("informality", "work", "pct", ["Sem contribuição à previdência", "Not paying into social security"], ["Sem previ\u00addência", "Not insured"], ["dos moradores que trabalham", "of residents who work"], "2022", "residence", "contrib", "informality", { num: "uninsured_workers", den: "workers" }, ["Moradores ocupados que não contribuem para a previdência. É uma medida próxima da informalidade, não a mesma coisa.", "Working residents who do not pay into social security. Close to informality, but not the same."]),
    M("unemployment", "work", "pct", ["Desocupação", "Unemployment"], null, ["da força de trabalho", "of the labour force"], "2022", "residence", "labour", null, { num: "unemployed", den: "labour_force" }, ["Moradores que procuram trabalho e não encontraram ÷ força de trabalho, no Censo 2022.", "Residents who looked for work and found none ÷ labour force, in the 2022 census."]),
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
    M("faculty_rate", "knowledge", "float", ["Docentes de pós-graduação", "Graduate faculty"], ["Docentes pós", "Grad faculty"], rateOfPeople, "2024/2022", "workplace", "capes", null, { num: "y_science", den: "population", k: 1e4 }, ["Docentes permanentes de mestrado e doutorado por 10 mil habitantes. Zero é um valor real.", "Permanent master's and doctoral faculty per 10,000 residents. Zero is a real value."]),
    M("y_science", "knowledge", "int", ["Docentes de pós-graduação (total)", "Graduate faculty (total)"], ["Docentes (total)", "Faculty (total)"], ["docentes", "faculty"], "2024", "workplace", "capes", null, { sum: "y_science" }, ["Docentes permanentes de mestrado e doutorado, onde fica o programa.", "Permanent master's and doctoral faculty, where the programme is."]),

    M("sewage_pct", "life", "pct", ["Esgoto por rede ou fossa ligada", "Sewer or linked septic tank"], ["Esgoto", "Sewage"], ["dos domicílios", "of households"], "2022", "residence", "sewage", "sewage", { num: "sewage", den: "households" }, ["Domicílios com esgoto ligado à rede geral, pluvial ou a fossa ligada à rede.", "Households connected to the sewer or storm network, or to a septic tank linked to it."]),
    M("internet_pct", "life", "pct", ["Internet em casa", "Internet at home"], ["Internet", "Internet"], ["dos domicílios", "of households"], "2022", "residence", "internet", "internet", { num: "internet", den: ["net_homes"] }, ["Domicílios com conexão à internet.", "Households with an internet connection."]),
    M("commute_pct", "life", "pct", ["Mais de 1 hora até o trabalho", "Over 1 hour to work"], ["Mais de 1 h", "Over 1 h"], ["de quem se desloca para trabalhar", "of those who travel to work"], "2022", "residence", "commute", "commute", { num: "commute_long", den: "commuters" }, ["Entre os moradores que saem de casa para trabalhar e voltam pelo menos três dias por semana.", "Among residents who leave home for work and return at least three days a week."]),
    M("beds_rate", "life", "float", ["Leitos hospitalares", "Hospital beds"], ["Leitos", "Beds"], ["por mil habitantes", "per 1,000 residents"], "beds", "workplace", "beds", "beds", { num: "beds", den: "population", k: 1000 }, ["Leitos por mil habitantes. Conta onde fica o hospital, não onde moram os pacientes.", "Beds per 1,000 residents. Counted where the hospital is, not where patients live."]),
    M("violent_rate", "life", "float", ["Mortes violentas", "Violent deaths"], ["Mortes viol.", "Violent deaths"], PER_100K, "2023–2025", "territory", "sinesp", "violent_deaths", { num: "violent_deaths", den: "population", k: 1e5 / 3 }, ["Vítimas de homicídio, feminicídio, latrocínio e lesão seguida de morte, média anual ÷ população. Em municípios pequenos, um só caso muda muito a taxa.", "Victims of homicide, femicide, and robbery or assault ending in death, yearly average ÷ population. In small municipalities a single case changes the rate a lot."]),
    M("undetermined_rate", "life", "float", ["Mortes de intenção indeterminada", "Deaths of undetermined intent"], ["Indeter\u00adminadas", "Undeter\u00admined"], PER_100K, "2023–2025", "residence", "sim", "undetermined_deaths", { num: "undetermined_deaths", den: "population", k: 1e5 / 3 }, ["Mortes por causa externa em que não se apurou se foi acidente, suicídio ou agressão, média anual ÷ população. Uma taxa alta indica registro incompleto.", "Deaths from external causes never established as accident, suicide or assault, yearly average ÷ population. A high rate points to incomplete records."], NEUTRAL),
    vote("13", "22", "Lula"),
    vote("22", "13", "Flávio Bolsonaro"),
    M("turnout_pct", "politics", "pct", ["Comparecimento às urnas", "Voter turnout"], ["Comparecimento", "Turnout"], ["dos eleitores aptos", "of registered voters"], "2026", "territory", "tse", "turnout", { num: "turnout", den: "voters" },
      ["Eleitores que votaram no 2º turno para presidente em 2026, incluindo brancos e nulos.", "Registered voters who voted in the 2026 presidential runoff, blank and spoiled ballots included."], NEUTRAL),
    M("faith_rate", "life", "float", ["Endereços de organizações religiosas", "Religious organisations' addresses"], ["Org. religiosas", "Religious orgs."], rateOfPeople, "2024/2022", "workplace", "cempre", null, { num: "y_faith", den: "population", k: 1e4 }, ["Organizações registradas de qualquer tradição. Não mede crença nem frequência; cultos sem registro ficam de fora.", "Registered organisations of any tradition. It does not measure belief or attendance; unregistered worship is missing."], NEUTRAL),

    M("y_food", "farm", "money", ["Produção do campo", "Farm output"], ["Campo (R$)", "Farm (R$)"], ["R$ de valor adicionado", "R$ of value added"], "2021", "territory", "gdp", null, { sum: "y_food" }, ["Valor adicionado da agropecuária: lavouras, criação, florestas e pesca. 2021 é o último ano publicado por setor.", "Farm value added: crops, livestock, forestry and fishing. 2021 is the last year published by sector."]),
    M("food_pc", "farm", "brl", ["Produção do campo por habitante", "Farm output per resident"], ["Campo por hab.", "Farm per head"], ["R$ por ano", "R$ per year"], "2021/2022", "territory", "gdp", null, { num: "y_food", den: "population" }, ["Valor adicionado da agropecuária em 2021 ÷ população de 2022.", "Farm value added in 2021 ÷ 2022 population."]),
    M("cattle_pc", "farm", "float", ["Bovinos por habitante", "Cattle per resident"], ["Bovinos por hab.", "Cattle per head"], ["cabeças por habitante", "head per resident"], "2025/2022", "territory", "herds", null, { num: "herd_cattle", den: "population" }, ["Rebanho bovino ÷ população de 2022.", "Cattle herd ÷ 2022 population."]),

    M("area_km2", "land", "km2", ["Área", "Area"], null, ["km²", "km²"], "2022", "territory", "pop", null, { sum: "area_km2" }, ["Área territorial oficial.", "Official land area."]),
    M("fires_rate", "land", "float", ["Focos de fogo", "Fire detections"], ["Focos", "Fires"], ["por 100 km²", "per 100 km²"], "2025", "territory", "fires", "fires", { num: "fires", den: "area_km2", k: 100 }, ["Focos detectados pelo satélite de referência em 2025 ÷ área. Um foco é um ponto quente na imagem, não um incêndio.", "Detections by the reference satellite in 2025 ÷ area. A detection is a hot pixel, not a fire."]),

    race("white", "Branca", "White"), race("black", "Preta", "Black"), race("mixed", "Parda", "Mixed (parda)"), race("asian", "Amarela", "Asian (amarela)"), race("indigenous", "Indígena", "Indigenous"),
    rel("catholic", "Católica", "Catholic"), rel("evangelical", "Evangélica", "Evangelical"), rel("spiritist", "Espírita", "Spiritist"),
    rel("afro", "Umbanda e candomblé", "Umbanda and Candomblé"), rel("other", "Outras religiões", "Other religions"), rel("none", "Sem religião", "No religion"),
  ];
}

// Raw columns that only feed the measures above, or that are keys rather than numbers.
const HIDDEN = new Set(["cell", "state", "cbsa", "region", "tier", "gap_reason", "income_mass", "y_gold", "fed_lead", "gov_lead"]);
const FORMATS = { int: "int", brl: "brl", money: "money", pct: "pct", float: "float", years: "years", km2: "km2", ratio: "ratio", signed: "signed" };
const groupOfColumn = (k) => (/^j_/.test(k) ? "work" : /^f_|^formal/.test(k) ? "formal" : /^(crop|herd|va_agro)/.test(k) ? "farm" : /^va_/.test(k) ? "prosperity"
  : /^race_/.test(k) ? "race" : /^rel_/.test(k) ? "faith" : /^(edu|ideb|enrol|institutions|programs|degree|adults25|literate|pop15)/.test(k) ? "knowledge" : /^(age_|pop)/.test(k) ? "people" : /^(violent|attempted|undetermined)_/.test(k) ? "life" : /^(voters|turnout|pres_|fed_|gov_)/.test(k) ? "politics" : "other");

// The exact table behind families of raw columns; the rest name the source file's own title.
const RAW_SRC = [[/^crop_/, "crops"], [/^herd_/, "herds"], [/^j_/, "jobs"], [/^(f_|formal)/, "cempre"], [/^va_/, "gdp"], [/^age_/, "age"], [/^race_/, "race"], [/^rel_/, "religion"], [/^(violent|attempted)_/, "sinesp"], [/^undetermined_/, "sim"], [/^(voters|turnout|pres_)/, "tse"], [/^(fed|gov)_/, "tse_votes"]];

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
