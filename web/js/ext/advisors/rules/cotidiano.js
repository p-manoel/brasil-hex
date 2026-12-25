// Cotidiano: services at home, the way to work, health, voting, and who lives here.
import { T, b, share, fixed, esc, rateRule } from "./engine.js";

// Census order and one neutral palette: these are compositions, never rankings.
const RACE = [["race_white", "Branca", "White"], ["race_black", "Preta", "Black"], ["race_asian", "Amarela", "Asian (amarela)"], ["race_mixed", "Parda", "Mixed (parda)"], ["race_indigenous", "Indígena", "Indigenous"]];
const RELIGION = [["rel_catholic", "Católica", "Catholic"], ["rel_evangelical", "Evangélica", "Evangelical"], ["rel_spiritist", "Espírita", "Spiritist"], ["rel_afro", "Umbanda e candomblé", "Umbanda and Candomblé"], ["rel_other", "Outras", "Other"], ["rel_none", "Sem religião", "No religion"]];
const NEUTRAL = ["#3987e5", "#d95926", "#199e70", "#c98500", "#9085e9", "#d55181"];

function composition(c, list, den) {
  const total = c.total(den);
  const rows = list.map(([k, pt, en]) => ({ label: T(pt, en), t: c.total(k) }));
  if (!total || rows.some((r) => !r.t)) return null;
  const parts = rows.map((r, i) => ({ label: r.label, v: r.t.here / total.here, color: NEUTRAL[i] }));
  const rest = 1 - parts.reduce((a, p) => a + p.v, 0);
  if (rest >= 0.0005) parts.push({ label: T("Sem declaração", "Not stated"), v: rest, color: "#5b6673" });
  return parts;
}
const listed = (parts) => parts.map((p) => `${esc(T(p.label.toLowerCase(), p.label))}, ${b(share(p.v))}`).join("; ");

function race(c) {
  const parts = composition(c, RACE, "population");
  return parts && {
    id: "race", title: T("Cor ou raça declarada", "Stated colour or race"), src: ["race"], year: "2022", basis: "residence", lens: "race", viz: { type: "parts", parts },
    html: T(`Como os moradores ${esc(c.of)} se declararam no Censo: ${listed(parts)}.`, `How residents ${esc(c.of)} described themselves in the census: ${listed(parts)}.`),
    caveat: T("Categorias do IBGE, na ordem das tabelas do Censo.", "IBGE's categories, in the order of the census tables."),
  };
}
function religion(c) {
  const parts = composition(c, RELIGION, "rel_total");
  return parts && {
    id: "religion", title: T("Religião declarada", "Stated religion"), src: ["religion"], year: "2022", basis: "residence", lens: "religion", viz: { type: "parts", parts },
    html: T(`Religião declarada por pessoas de 10 anos ou mais ${esc(c.in)}: ${listed(parts)}.`, `Religion stated by people aged 10 and over ${esc(c.in)}: ${listed(parts)}.`),
    caveat: T("Uma descrição da população, não uma medida de prática religiosa. “Outras” inclui tradições indígenas.", "A description of the population, not a measure of religious practice. “Other” includes Indigenous traditions."),
  };
}

export const rules = [
  rateRule({
    id: "sewage", title: ["Esgoto", "Sewage"], key: "sewage_pct",
    sentence: (c, v) => T(`${v} dos domicílios ${esc(c.of)} têm esgoto por rede ou fossa ligada à rede`, `${v} of households ${esc(c.of)} have a sewer or a septic tank linked to it`),
    national: (c, v) => T(`No Brasil, ${v} dos domicílios têm esgoto por rede ou fossa ligada à rede`, `In Brazil, ${v} of households have a sewer or a septic tank linked to it`),
    src: ["sewage"], year: "2022", basis: "residence", lens: "sewage", explore: { level: "munis", x: "income_pc", y: "sewage_pct" },
    caveat: ["Mede a ligação do domicílio, não se o esgoto é tratado.", "It measures the household's connection, not whether the sewage is treated."],
  }),
  rateRule({
    id: "commute", title: ["Tempo até o trabalho", "Time to work"], key: "commute_pct",
    sentence: (c, v) => T(`${v} das pessoas que se deslocam para trabalhar ${esc(c.in)} levam mais de uma hora`, `${v} of people who travel to work ${esc(c.in)} take more than an hour`),
    national: (c, v) => T(`No Brasil, ${v} das pessoas que se deslocam para trabalhar levam mais de uma hora`, `In Brazil, ${v} of people who travel to work take more than an hour`),
    src: ["commute"], year: "2022", basis: "residence", lens: "commute", explore: { level: "cities", x: "population", y: "commute_pct" },
  }),
  rateRule({
    id: "beds", title: ["Leitos hospitalares", "Hospital beds"], key: "beds_rate", f: (v) => fixed(v, 1),
    sentence: (c, v) => T(`Há ${v} leitos hospitalares por mil habitantes ${esc(c.in)}`, `There are ${v} hospital beds per 1,000 residents ${esc(c.in)}`),
    national: (c, v) => T(`Há ${v} leitos hospitalares por mil habitantes no Brasil`, `There are ${v} hospital beds per 1,000 residents in Brazil`),
    src: ["beds", "pop"], year: (c) => c.yearOf("beds"), basis: "workplace", lens: "beds",
    caveat: ["Conta leitos onde fica o hospital, não onde moram os pacientes.", "Counts beds where the hospital is, not where patients live."],
  }),
  rateRule({
    id: "infant", title: ["Mortalidade infantil", "Infant mortality"], key: "infant_rate", f: (v) => fixed(v, 1),
    sentence: (c, v) => T(`De 2023 a 2025, morreram ${v} crianças antes de completar 1 ano a cada mil nascidas vivas ${esc(c.in)}`, `From 2023 to 2025, ${v} children died before turning one for every 1,000 born alive ${esc(c.in)}`),
    national: (c, v) => T(`De 2023 a 2025, morreram ${v} crianças antes de completar 1 ano a cada mil nascidas vivas no Brasil`, `From 2023 to 2025, ${v} children died before turning one for every 1,000 born alive in Brazil`),
    src: ["infant"], year: "2023–2025", basis: "residence", lens: "infant_mortality", explore: { level: "cities", x: "income_pc", y: "infant_rate" },
    caveat: ["Mortes e nascimentos que não foram registrados ficam de fora.", "Deaths and births that were not registered are missing."],
  }),
  rateRule({
    id: "internet", title: ["Internet em casa", "Internet at home"], key: "internet_pct",
    sentence: (c, v) => T(`${v} dos domicílios ${esc(c.of)} têm conexão à internet`, `${v} of households ${esc(c.of)} have an internet connection`),
    national: (c, v) => T(`No Brasil, ${v} dos domicílios têm conexão à internet`, `In Brazil, ${v} of households have an internet connection`),
    src: ["internet"], year: "2022", basis: "residence", lens: "internet",
  }),
  rateRule({
    id: "turnout", title: ["Comparecimento às urnas", "Voter turnout"], key: "turnout_pct",
    sentence: (c, v) => T(`${v} dos eleitores ${esc(c.of)} votaram no 2º turno de 2026`, `${v} of registered voters ${esc(c.in)} voted in the 2026 runoff`),
    national: (c, v) => T(`No Brasil, ${v} dos eleitores votaram no 2º turno de 2026`, `In Brazil, ${v} of registered voters voted in the 2026 runoff`),
    src: ["tse"], year: "2026", basis: "territory", lens: "turnout", explore: { level: "munis", x: "income_pc", y: "turnout_pct" },
    caveat: ["O cadastro ainda conta quem se mudou ou morreu e não foi retirado.", "The register still counts people who moved or died and were not removed."],
  }),
  race,
  religion,
];
export const measures = ["sewage_pct", "commute_pct", "beds_rate", "doctors_rate", "infant_rate", "dengue_rate", "transport_rate", "internet_pct", "bolsa_pct"];
