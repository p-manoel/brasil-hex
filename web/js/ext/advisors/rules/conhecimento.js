// Conhecimento: schooling, literacy, school scores and graduate programmes.
import { T, b, int, share, fixed, esc, counted, few, rateRule, rangeRule } from "./engine.js";

function literacy(c) {
  const p = c.pair("literacy"), a = c.total("pop15"), l = c.total("literate");
  if (!p || !a || !l) return null;
  const off = 1 - p.here, offAll = 1 - p.all;
  const n = counted(Math.round((a.here - l.here) / 1000) * 1000, "pessoa", T("pessoas", "people"));
  const r = c.br ? c.states("literacy") : null;
  if (c.br && !r) return null;
  const cmp = share(off) === share(offAll) ? T("o mesmo valor do país", "the same as the country") : T(`contra ${share(offAll)} no país`, `against ${share(offAll)} nationally`);
  return {
    id: "literacy", title: T("Ler e escrever", "Reading and writing"), src: ["literacy"], year: "2022", basis: "residence", lens: "literacy", viz: { type: "strip", key: "literacy" },
    html: c.br
      ? T(`Cerca de ${b(n)} de 15 anos ou mais não sabem ler e escrever no Brasil: ${b(share(off))} dessa faixa de idade. A alfabetização vai de ${b(share(r.lo.v))} (${c.uf(r.lo.r)}) a ${b(share(r.hi.v))} (${c.uf(r.hi.r)}).`,
        `About ${b(n)} aged 15 and over cannot read and write in Brazil: ${b(share(off))} of that age group. Literacy ranges from ${b(share(r.lo.v))} (${c.uf(r.lo.r)}) to ${b(share(r.hi.v))} (${c.uf(r.hi.r)}).`)
      : T(`Cerca de ${b(n)} de 15 anos ou mais não sabem ler e escrever ${esc(c.in)}: ${b(share(off))} dessa faixa de idade, ${esc(cmp)}.`,
        `About ${b(n)} aged 15 and over cannot read and write ${esc(c.in)}: ${b(share(off))} of that age group, ${esc(cmp)}.`),
  };
}

function facultyPlaces(c) {
  const t = c.total("y_science");
  if (!t || !(t.here > 0) || c.n < 5) return null;
  const f = c.cols.y_science;
  const list = c.idx.filter((i) => f[i] > 0).sort((x, y) => f[y] - f[x]);
  const top = list[0];
  return {
    id: "faculty-places", title: T("Onde está a pós-graduação", "Where graduate programmes are"), src: ["capes"], year: "2024", basis: "workplace", lens: null,
    html: T(`${b(int(list.length))} dos ${int(c.n)} municípios ${esc(c.of)} ${list.length === 1 ? "tem" : "têm"} docentes permanentes de mestrado ou doutorado. ${c.muni(top)} reúne ${b(share(f[top] / t.here))} dos ${int(t.here)}.`,
      `${b(int(list.length))} of the ${int(c.n)} municipalities ${esc(c.of)} ${list.length === 1 ? "has" : "have"} permanent master's or doctoral faculty. ${c.muni(top)} holds ${b(share(f[top] / t.here))} of the ${int(t.here)}.`),
    viz: { type: "bars", rows: list.slice(0, 5).map((i) => ({ label: c.data.names[i], sub: c.br ? c.data.uf[c.data.stateOf[i]] : "", v: f[i], text: int(f[i]), muni: i })) },
    caveat: T("Conta cada docente uma vez por município, onde fica o programa. Quem atua em dois municípios conta nos dois.", "Counts each person once per municipality, where the programme is. Someone who works in two counts in both."),
  };
}

export const rules = [
  rateRule({
    id: "degree", title: ["Curso superior", "University degree"], key: "degree_pct",
    sentence: (c, v) => T(`${v} das pessoas de 25 anos ou mais ${esc(c.of)} concluíram um curso superior`, `${v} of people aged 25 and over ${esc(c.of)} have completed a degree`),
    national: (c, v) => T(`No Brasil, ${v} das pessoas de 25 anos ou mais concluíram um curso superior`, `In Brazil, ${v} of people aged 25 and over have completed a degree`),
    src: ["degree"], year: "2022", basis: "residence", lens: "degree", explore: { level: "cities", x: "degree_pct", y: "income_pc" },
  }),
  rateRule({
    id: "faculty", title: ["Docentes de mestrado e doutorado", "Master's and doctoral faculty"], key: "faculty_rate", f: (v) => fixed(v, 1),
    sentence: (c, v, p) => T(`${c.The} tem ${v} ${few(p.here, "docente permanente", "docentes permanentes")} de pós-graduação por 10 mil habitantes`, `${c.The} has ${v} permanent graduate faculty per 10,000 residents`),
    national: (c, v) => T(`O Brasil tem ${v} docentes permanentes de pós-graduação por 10 mil habitantes`, `Brazil has ${v} permanent graduate faculty per 10,000 residents`),
    src: ["capes", "pop"], year: "2024 · 2022", basis: "workplace", lens: null, explore: { level: "cities", x: "faculty_rate", y: "degree_pct" },
  }),
  rateRule({
    id: "ideb", title: ["Nota das escolas públicas", "Public school scores"], key: "ideb_early", f: (v) => fixed(v, 1),
    sentence: (c, v) => T(`As escolas públicas ${esc(c.of)} têm nota ${v} no Ideb dos anos iniciais (1º ao 5º)`, `Public schools ${esc(c.in)} score ${v} out of 10 on the Ideb for years 1 to 5`),
    national: (c, v) => T(`As escolas públicas do Brasil têm nota ${v} no Ideb dos anos iniciais (1º ao 5º)`, `Public schools in Brazil score ${v} out of 10 on the Ideb for years 1 to 5`),
    src: ["ideb"], year: "2025", basis: "territory", lens: "ideb", explore: { level: "munis", x: "income_pc", y: "ideb_early" },
  }),
  facultyPlaces,
  literacy,
  rangeRule({
    id: "degree-range", title: ["Curso superior entre os municípios", "Degrees across municipalities"], key: "degree_pct", f: share,
    what: ["a parte dos adultos com curso superior", "the share of adults with a degree"],
    src: ["degree"], year: "2022", basis: "residence", lens: "degree", explore: { level: "munis", x: "degree_pct", y: "income_pc" },
  }),
];
export const measures = ["degree_pct", "literacy", "ideb_early", "faculty_rate"];
