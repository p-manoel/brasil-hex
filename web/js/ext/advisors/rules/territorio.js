// Território: biomes, vegetation, clearing, protected land, fire, and how people are spread over it. `needs`: protected.json.
import { T, tx } from "../../../i18n.js";
import { b, int, share, fixed, few, esc, pct, versus, rateRule } from "./engine.js";

const HEXES = ["Média dos hexágonos do mapa: um valor aproximado.", "Average of the map's hexes: an approximate value."];

function biomes(c) {
  const h = c.land();
  if (!h) return null;
  const parts = c.biomeTable().map((t) => ({ label: tx(t, "name"), v: h.biomes[t.id] || 0, color: t.color })).filter((p) => p.v > 0).sort((x, y) => y.v - x.v);
  if (!parts.length) return null;
  const [m, s] = parts;
  // Biomes take an article in Portuguese: "A Amazônia", "o Cerrado".
  const art = (p) => T(/a$/.test(p.label) ? "a " : "o ", "the ") + p.label;
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  return {
    id: "biomes", title: T("Biomas", "Biomes"), src: ["biomes"], year: "2019", basis: "territory", lens: "biome", viz: { type: "parts", parts }, caveat: T(...HEXES),
    html: parts.length === 1
      ? T(`Todo o território ${esc(c.of)} está no bioma ${b(m.label)}.`, `The whole territory ${esc(c.of)} lies in the ${b(m.label)} biome.`)
      : T(`${esc(cap(art(m)))} cobre ${b(share(m.v))} do território ${esc(c.of)}; ${esc(art(s))}, ${b(share(s.v))}.`,
        `${esc(cap(art(m)))} covers ${b(share(m.v))} of the territory ${esc(c.of)}; ${esc(art(s))}, ${b(share(s.v))}.`),
  };
}

function natural(c) {
  const h = c.land(), a = c.land(true);
  if (!h || !a) return null;
  const n = (l) => l.forest + l.open + l.wetland;
  const cmp = share(n(h)) === share(n(a)) ? T("a mesma parte do país", "the same share as the country") : T(`contra ${share(n(a))} no país`, `against ${share(n(a))} nationally`);
  return {
    id: "natural", title: T("Vegetação natural", "Natural vegetation"), src: ["land"], year: "2000–2020", basis: "territory", lens: "natural",
    html: T(`Em 2020, florestas, campos e áreas úmidas naturais cobriam ${b(share(n(h)))} ${esc(c.of)}${c.br ? "" : `, ${esc(cmp)}`}. Entre 2000 e 2020, a perda de cobertura natural somou ${b(`${fixed(h.loss * 100, 1)} ${few(h.loss * 100, "ponto percentual", "pontos percentuais")}`)} na média do território.`,
      `In 2020, natural forest, grassland and wetland covered ${b(share(n(h)))} ${esc(c.of)}${c.br ? "" : `, ${esc(cmp)}`}. Between 2000 and 2020, the loss of natural cover came to ${b(`${fixed(h.loss * 100, 1)} percentage points`)} on average across the territory.`),
    viz: { type: "parts", parts: [
      { label: T("Floresta", "Forest"), v: h.forest, color: "#199e70" }, { label: T("Campo e cerrado", "Grassland and savanna"), v: h.open, color: "#c98500" },
      { label: T("Área úmida", "Wetland"), v: h.wetland, color: "#3987e5" }, { label: T("Outros usos", "Other"), v: Math.max(0, 1 - n(h)), color: "#5b6673" },
    ] },
    caveat: T("Média aproximada dos hexágonos do mapa. A perda soma só os hexágonos em que a vegetação diminuiu, sem descontar regeneração em outros.", "Approximate average of the map's hexes. The loss adds up only the hexes where vegetation shrank, without subtracting regrowth elsewhere."),
  };
}

function clearing(c) {
  const p = c.pair("cleared_pct"), t = c.total("cleared"), years = Object.entries(c.obj.clearing?.by_year || {});
  if (!p || !t || !years.length) return null;
  const km2 = (v) => `${fixed(v, v < 100 ? 1 : 0)} km²`;
  const top = c.br ? c.data.levels.states.rows.map((r) => ({ r, v: c.data.value("cleared", r.idx).v })).sort((x, y) => y.v - x.v)[0] : null;
  return {
    id: "clearing", title: T("Desmatamento recente", "Recent clearing"), src: ["prodes"], year: "2021–2025", basis: "territory", lens: "clearing", explore: { level: "munis", x: "area_km2", y: "cleared_pct" },
    html: T(`De agosto de 2020 a julho de 2025, foram derrubados ${b(km2(t.here))} de vegetação natural ${esc(c.in)}, ${b(share(p.here))} do território`, `From August 2020 to July 2025, ${b(km2(t.here))} of natural vegetation were cleared ${esc(c.in)}, ${b(share(p.here))} of the territory`)
      + (c.br ? T(`. ${c.ufWith(top.r, "The")} teve a maior área: ${b(share(top.v / t.all))} do total.`, `. ${c.ufWith(top.r, "The")} had the largest area: ${b(share(top.v / t.all))} of the total.`) : `, ${esc(versus(p, share))}.`),
    viz: { type: "bars", rows: years.map(([y, v]) => ({ label: y, v, text: km2(v) })) },
    caveat: T("Cada ano vai de agosto a julho. Conta a primeira derrubada, legal ou não, sem descontar o que voltou a crescer. Não é a taxa oficial da Amazônia divulgada nas notícias.",
      "Each year runs from August to July. It counts first-time clearing, legal or not, without subtracting regrowth. It is not the official Amazon rate quoted in the news."),
  };
}

function climate(c) {
  const t = c.pair("temp"), r = c.pair("rain"), deg = (v) => `${fixed(v, 1)} °C`, mm = (v) => `${int(v)} mm`;
  if (!t || !r) return null;
  const T0 = c.br ? c.states("temp") : null, R0 = c.br ? c.states("rain") : null;
  return {
    id: "climate", title: T("Temperatura e chuva", "Temperature and rain"), src: ["climate"], year: "1970–2000", basis: "territory", lens: "temperature", viz: { type: "strip", key: c.br ? "temp" : "rain" },
    explore: { level: "munis", x: "temp", y: "rain" },
    html: T(`De 1970 a 2000, a temperatura média ${esc(c.in)} foi de ${b(deg(t.here))}${c.br ? "" : `, ${esc(versus(t, deg))}`}. Choveram ${b(mm(r.here))} por ano${c.br ? "" : `, ${esc(versus(r, mm))}`}.`,
      `From 1970 to 2000, the mean temperature ${esc(c.in)} was ${b(deg(t.here))}${c.br ? "" : `, ${esc(versus(t, deg))}`}. Rain came to ${b(mm(r.here))} a year${c.br ? "" : `, ${esc(versus(r, mm))}`}.`)
      + (T0 && R0 ? T(` O estado mais frio é ${c.uf(T0.lo.r)} (${deg(T0.lo.v)}); o mais seco, ${c.uf(R0.lo.r)} (${mm(R0.lo.v)}).`, ` The coolest state is ${c.uf(T0.lo.r)} (${deg(T0.lo.v)}); the driest, ${c.uf(R0.lo.r)} (${mm(R0.lo.v)}).`) : ""),
    caveat: T("Médias do território, estimadas a partir de estações meteorológicas. Hoje faz mais calor do que nesse período.", "Averages over the territory, estimated from weather stations. Today is warmer than in that period."),
  };
}

function protectedLand(c) {
  const h = c.protectedShare?.();
  if (!h) return null;
  const a = c.protectedShare(true);
  return {
    id: "protected", title: T("Terras Indígenas e áreas protegidas", "Indigenous Lands and protected areas"), src: ["protected"], year: "2026", basis: "territory", lens: null,
    html: T(`Em 2026, Terras Indígenas ocupam ${b(share(h.indigenous))} do território ${esc(c.of)}${c.br ? "" : ` (${share(a.indigenous)} no país)`}; unidades de conservação federais, ${b(share(h.uc))}${c.br ? "" : ` (${share(a.uc)} no país)`}.`,
      `In 2026, Indigenous Lands cover ${b(share(h.indigenous))} of the territory ${esc(c.of)}${c.br ? "" : ` (${share(a.indigenous)} nationally)`}; federal conservation units, ${b(share(h.uc))}${c.br ? "" : ` (${share(a.uc)} nationally)`}.`),
    viz: { type: "bars", rows: [{ label: T("Terras Indígenas", "Indigenous Lands"), v: h.indigenous, text: share(h.indigenous) }, { label: T("Unidades de conservação federais", "Federal conservation units"), v: h.uc, text: share(h.uc) }] },
    caveat: T("Aproximação pela grade do mapa. Unidades estaduais e municipais não entram, e uma área pode estar nos dois grupos.", "Approximated on the map grid. State and municipal units are not included, and an area can be in both groups."),
  };
}

function growth(c) {
  const p = c.pair("growth"), h = c.total("population"), o = c.total("pop2010");
  if (!p || !h || !o) return null;
  const now = c.cols.population, was = c.cols.pop2010;
  const lost = c.idx.filter((i) => now[i] < was[i]).length;
  const word = p.here >= 0 ? T("cresceu", "grew") : T("diminuiu", "shrank");
  const f = (x) => pct(Math.abs(x), 1);
  const places = c.n >= 5 ? T(` ${b(int(lost))} dos ${int(c.n)} municípios perderam moradores.`, ` ${b(int(lost))} of ${int(c.n)} municipalities lost residents.`) : "";
  return {
    id: "growth", title: T("População entre os censos", "Population between censuses"), src: ["growth"], year: "2010–2022", basis: "residence", lens: "growth", viz: { type: "strip", key: "growth" },
    explore: { level: "munis", x: "population", y: "growth" },
    html: T(`Entre 2010 e 2022, a população ${esc(c.of)} ${word} ${b(f(p.here))}${c.br ? "" : `; a do país cresceu ${f(p.all)}`}.${places}`,
      `Between 2010 and 2022, the population ${esc(c.of)} ${word} ${b(f(p.here))}${c.br ? "" : `; the country's grew ${f(p.all)}`}.${places}`),
  };
}

/** The densest municipalities, added one by one until they hold at least half the people: the share they reach and their area. */
function whereThePeopleAre(c) {
  const p = c.total("population"), a = c.total("area_km2");
  if (!p || !a || c.n < 10) return null;
  const P = c.cols.population, A = c.cols.area_km2;
  const order = [...c.idx].sort((x, y) => P[y] / A[y] - P[x] / A[x]);
  let people = 0, area = 0, k = 0;
  while (people < p.here / 2) { people += P[order[k]]; area += A[order[k]]; k++; }
  const d = p.here / a.here, held = b(share(people / p.here)), land = b(share(area / a.here));
  const who = k === 1 ? c.muni(order[0]) : null;
  return {
    id: "half-people", title: T("Onde a população se concentra", "Where people concentrate"), src: ["pop"], year: "2022", basis: "residence", lens: "density",
    html: T(`${who ? `${who} tem ${held} da população ${esc(c.of)} em ${land} da área (2022).` : `${held} da população ${esc(c.of)} vive em ${b(int(k))} dos ${int(c.n)} municípios, os mais densos, que somam ${land} da área (2022).`} A média é de ${b(`${fixed(d, 1)} moradores por km²`)}${c.br ? "" : `; no país, ${fixed(p.all / a.all, 1)}`}.`,
      `${who ? `${who} has ${held} of the population ${esc(c.of)} on ${land} of the area (2022).` : `${held} of the population ${esc(c.of)} lives in ${b(int(k))} of the ${int(c.n)} municipalities, the densest ones, which add up to ${land} of the area (2022).`} The average is ${b(`${fixed(d, 1)} residents per km²`)}${c.br ? "" : `; nationally, ${fixed(p.all / a.all, 1)}`}.`),
    viz: { type: "bars", rows: [{ label: T("Parte da população", "Share of population"), v: people / p.here, text: share(people / p.here) }, { label: T("Parte da área", "Share of area"), v: area / a.here, text: share(area / a.here) }] },
  };
}

export const rules = [
  biomes, natural, clearing, protectedLand, growth, whereThePeopleAre,
  climate,
  rateRule({
    id: "fires", title: ["Focos de fogo", "Fire detections"], key: "fires_rate", f: (v) => fixed(v, 1),
    sentence: (c, v, p) => T(`O satélite de referência registrou ${v} ${few(p.here, "foco", "focos")} de fogo por 100 km² ${esc(c.in)} em 2025`, `The reference satellite recorded ${v} fire detections per 100 km² ${esc(c.in)} in 2025`),
    national: (c, v, p) => T(`O satélite de referência registrou ${v} ${few(p.here, "foco", "focos")} de fogo por 100 km² no país em 2025`, `The reference satellite recorded ${v} fire detections per 100 km² in the country in 2025`),
    src: ["fires"], year: "2025", basis: "territory", lens: "fires",
    caveat: ["Um foco é um ponto quente na imagem de satélite, não um incêndio nem uma área queimada.", "A detection is a hot pixel in the satellite image, not a fire or a burnt area."],
  }),
];
export const measures = ["density", "growth", "cleared_pct", "fires_rate", "temp", "rain"];
export const needs = ["protected"];
