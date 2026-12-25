// Economia: output, income, the distance between them, and the federal transfer to municipalities.
import { T, b, int, dollars, share, times, reais, fixed, esc, rateRule, rangeRule } from "./engine.js";

const SECTOR = {
  agro: ["a agropecuária", "farming"], industry: ["a indústria", "industry"], services: ["os serviços privados", "private services"],
  public: ["a administração, a saúde e a educação públicas", "public administration, health and education"],
};
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function gdpShare(c) {
  const g = c.total("gdp"), p = c.total("population");
  if (!g || !p) return null;
  const base = { id: "gdp-share", src: ["gdp", "pop"], year: "2023 · 2022", basis: "mixed", lens: "gdp_pc", title: T("Tamanho da economia", "Size of the economy") };
  if (!c.br) {
    return {
      ...base,
      html: T(`${esc(c.The)} responde por ${b(share(g.share))} do PIB do Brasil (${esc(reais(g.here))} em 2023) e por ${b(share(p.share))} da população (2022).`,
        `${esc(c.The)} accounts for ${b(share(g.share))} of Brazil's GDP (${esc(reais(g.here))} in 2023) and ${b(share(p.share))} of its population (2022).`),
      viz: { type: "bars", rows: [{ label: T("Parte do PIB", "Share of GDP"), v: g.share, text: share(g.share), me: true }, { label: T("Parte da população", "Share of population"), v: p.share, text: share(p.share) }] },
    };
  }
  const col = c.data.levels.states.column("gdp").v, pop = c.data.levels.states.column("population").v;
  const top = [...c.data.levels.states.rows].sort((x, y) => col[y.k] - col[x.k]).slice(0, 5);
  const s = top[0];
  return {
    ...base,
    html: T(`O PIB do Brasil foi de ${b(reais(g.here))} em 2023. ${c.ufWith(s, "The")} responde por ${b(share(col[s.k] / g.all))} dele, com ${b(share(pop[s.k] / p.all))} da população.`,
      `Brazil's GDP was ${b(reais(g.here))} in 2023. ${c.ufWith(s, "The")} accounts for ${b(share(col[s.k] / g.all))} of it, with ${b(share(pop[s.k] / p.all))} of the population.`),
    viz: { type: "bars", rows: top.map((r) => ({ label: r.name, v: col[r.k], text: share(col[r.k] / g.all), uf: r.k })) },
  };
}

function outputVsIncome(c) {
  const g = c.pair("gdp_pc"), i = c.pair("income_pc");
  if (!g || !i) return null;
  const here = g.here / (i.here * 12), all = g.all / (i.all * 12);
  const same = fixed(here, 1) === fixed(all, 1);
  return {
    id: "output-income", title: T("Produção e renda", "Output and income"), src: ["gdp", "income"], year: "2023 · 2022", basis: "mixed", lens: "gap", explore: { level: "munis", x: "gdp_pc", y: "income_pc" },
    html: T(`O PIB por habitante ${esc(c.of)} (${b(dollars(g.here))} em 2023) é ${b(times(here))} a renda média anual dos moradores (${esc(dollars(i.here * 12))} em 2022).${c.br ? "" : same ? " É a mesma razão do país." : ` No Brasil, a razão é ${fixed(all, 1)}.`}`,
      `GDP per resident ${esc(c.of)} (${b(dollars(g.here))} in 2023) is ${b(times(here))} residents' average yearly income (${esc(dollars(i.here * 12))} in 2022).${c.br ? "" : same ? " The national ratio is the same." : ` Brazil's ratio is ${fixed(all, 1)}.`}`),
    viz: { type: "bars", rows: [{ label: T("PIB por habitante", "GDP per resident"), v: g.here, text: dollars(g.here), me: true }, { label: T("Renda média anual", "Average yearly income"), v: i.here * 12, text: dollars(i.here * 12) }] },
    caveat: T("O PIB registra onde se produz; a renda, quanto recebem os moradores.", "GDP records where things are produced; income, what residents receive."),
  };
}

const WHY = {
  farm: ["A agropecuária soma pelo menos 40% do valor adicionado lá (2021).", "Farming makes up at least 40% of value added there (2021)."],
  industry: ["A indústria, que inclui petróleo e mineração, soma pelo menos metade do valor adicionado lá (2021).", "Industry, which includes oil and mining, makes up at least half of value added there (2021)."],
};
function gapPlaces(c) {
  const flag = c.cols.gap_reason, gap = c.cols.gap;
  if (!flag || !gap || c.n < 5) return null;
  const list = c.idx.filter((i) => flag[i] != null && gap[i] != null).sort((x, y) => gap[y] - gap[x]);
  const base = { id: "gap-places", title: T("Muito PIB, menos renda", "High GDP, less income"), src: ["gdp", "income"], year: "2023 · 2022", basis: "mixed", lens: "gap", explore: { level: "munis", x: "gdp_pc", y: "income_pc" } };
  if (!list.length) {
    return { ...base, html: T(`Em nenhum dos ${int(c.n)} municípios ${esc(c.of)} a razão entre PIB (2023) e renda (2022) chega ao dobro da brasileira.`, `In none of the ${int(c.n)} municipalities ${esc(c.of)} does the ratio of GDP (2023) to income (2022) reach twice Brazil's.`), viz: null };
  }
  const t = list[0], why = WHY[flag[t]] ? ` ${T(...WHY[flag[t]])}` : "";
  return {
    ...base,
    html: T(`Em ${b(int(list.length))} dos ${int(c.n)} municípios ${esc(c.of)}, a razão entre PIB (2023) e renda (2022) é pelo menos o dobro da brasileira. A maior é a de ${c.muni(t)}: ${b(times(gap[t]))} a do país.${why}`,
      `In ${b(int(list.length))} of the ${int(c.n)} municipalities ${esc(c.of)}, the ratio of GDP (2023) to income (2022) is at least twice Brazil's. The highest is ${c.muni(t)}: ${b(times(gap[t]))} the national one.${why}`),
    viz: { type: "bars", rows: list.slice(0, 5).map((i) => ({ label: c.data.names[i], sub: c.br ? c.data.uf[c.data.stateOf[i]] : "", v: gap[i], text: `${fixed(gap[i], 1)}×`, muni: i })) },
  };
}

function concentration(c) {
  const g = c.total("gdp"), p = c.total("population");
  if (!g || !p || c.n < 10) return null;
  const order = [...c.idx].sort((x, y) => c.cols.gdp[y] - c.cols.gdp[x]);
  let sum = 0, people = 0, k = 0;
  while (sum < g.here / 2) { sum += c.cols.gdp[order[k]]; people += c.cols.population[order[k]]; k++; }
  const area = c.table.sum("area_km2", order.slice(0, k)).v / c.table.sum("area_km2", c.idx).v;
  const who = k === 1 ? c.muni(order[0]) : null;
  return {
    id: "concentration", title: T("Onde o PIB se concentra", "Where GDP concentrates"), src: ["gdp", "pop"], year: "2023 · 2022", basis: "mixed", lens: "gdp_pc",
    html: who
      ? T(`${who} concentra ${b(share(sum / g.here))} do PIB ${esc(c.of)} (2023), com ${b(share(people / p.here))} da população e ${share(area)} da área.`, `${who} holds ${b(share(sum / g.here))} of GDP ${esc(c.of)} (2023), with ${b(share(people / p.here))} of the population and ${share(area)} of the area.`)
      : T(`${b(share(sum / g.here))} do PIB ${esc(c.of)} (2023) está em ${b(int(k))} dos ${int(c.n)} municípios. Neles vivem ${b(share(people / p.here))} dos moradores, em ${share(area)} da área.`, `${b(share(sum / g.here))} of GDP ${esc(c.of)} (2023) is in ${b(int(k))} of the ${int(c.n)} municipalities. They hold ${b(share(people / p.here))} of residents on ${share(area)} of the area.`),
    viz: { type: "bars", rows: order.slice(0, 5).map((i) => ({ label: c.data.names[i], sub: c.br ? c.data.uf[c.data.stateOf[i]] : "", v: c.cols.gdp[i], text: share(c.cols.gdp[i] / g.here), muni: i })) },
  };
}

function sectorMix(c) {
  const here = c.obj.gdp_by_sector, all = c.nat.gdp_by_sector;
  if (!here || !all) return null;
  const keys = Object.keys(SECTOR);
  if (keys.some((k) => here[k] == null || all[k] == null)) return null;
  const H = keys.reduce((a, k) => a + here[k], 0), A = keys.reduce((a, k) => a + all[k], 0);
  const rows = keys.map((k) => ({ k, h: here[k] / H, a: all[k] / A }));
  const COLOR = { agro: "#199e70", industry: "#d95926", services: "#3987e5", public: "#9085e9" };
  const base = {
    id: "sectors", title: T("Composição da economia", "What the economy is made of"), src: ["gdp"], year: "2021", basis: "territory", lens: "gdp_pc",
    viz: { type: "parts", parts: rows.map((r) => ({ label: cap(T(...SECTOR[r.k]).replace(/(^|, | e )(a|os) /g, "$1")), v: r.h, color: COLOR[r.k] })) },
    caveat: T("O IBGE publica o PIB municipal por setor só até 2021.", "IBGE publishes municipal GDP by sector only up to 2021."),
  };
  if (c.br) {
    const s = rows.reduce((x, y) => (y.h > x.h ? y : x)), f = rows.find((r) => r.k === "agro");
    return { ...base, html: T(`${cap(T(...SECTOR[s.k]))} ${s.k === "services" ? "somam" : "soma"} ${b(share(s.h))} do valor adicionado do país; a agropecuária, ${b(share(f.h))} (2021).`, `${cap(T(...SECTOR[s.k]))} make up ${b(share(s.h))} of the country's value added; farming, ${b(share(f.h))} (2021).`) };
  }
  // The sector whose weight is furthest above the national one.
  const s = rows.reduce((x, y) => (y.h - y.a > x.h - x.a ? y : x));
  if (s.h - s.a < 0.01) return null;
  const plural = s.k === "services" || s.k === "public";
  return { ...base, html: T(`${cap(T(...SECTOR[s.k]))} ${plural ? "somam" : "soma"} ${b(share(s.h))} do valor adicionado ${esc(c.of)}, contra ${share(s.a)} no país (2021).`, `${cap(T(...SECTOR[s.k]))} ${plural ? "make" : "makes"} up ${b(share(s.h))} of value added ${esc(c.of)}, against ${share(s.a)} nationally (2021).`) };
}

export const rules = [
  gdpShare, outputVsIncome, gapPlaces, concentration, sectorMix,
  rangeRule({
    id: "income-range", title: ["Renda entre os municípios", "Income across municipalities"], key: "income_pc", f: dollars, what: ["a renda média mensal por pessoa", "average monthly income per person"],
    src: ["income"], year: "2022", basis: "residence", lens: "income", explore: { level: "munis", x: "degree_pct", y: "income_pc" },
  }),
  rateRule({
    id: "fpm", title: ["Repasse federal aos municípios", "Federal transfer to municipalities"], key: "fpm_pc", f: dollars,
    sentence: (c, v) => T(`O Fundo de Participação dos Municípios (FPM) repassou ${v} por habitante ${esc(c.in)} em 2025`, `The Municipal Participation Fund (FPM) paid ${v} per resident ${esc(c.in)} in 2025`),
    national: (c, v) => T(`O Fundo de Participação dos Municípios (FPM) repassou ${v} por habitante no Brasil em 2025`, `The Municipal Participation Fund (FPM) paid ${v} per resident in Brazil in 2025`),
    src: ["transfers", "pop"], year: "2025 · 2022", basis: "territory", lens: "transfers", explore: { level: "munis", x: "population", y: "fpm_pc" },
    caveat: ["O fundo garante um mínimo a cada município: onde há muitos municípios pequenos, o valor por habitante é maior. Não mostra a arrecadação própria.", "The fund guarantees each municipality a minimum: where there are many small ones, the amount per resident is higher. It does not show their own revenue."],
  }),
  rateRule({
    id: "own-taxes", title: ["Impostos das prefeituras", "Town hall taxes"], key: "own_taxes_pc", f: dollars,
    sentence: (c, v) => T(`As prefeituras arrecadaram ${v} por habitante em IPTU, ISS e ITBI ${esc(c.in)} em 2025`, `Town halls collected ${v} per resident in property, services and property sales taxes ${esc(c.in)} in 2025`),
    national: (c, v) => T(`As prefeituras arrecadaram ${v} por habitante em IPTU, ISS e ITBI no Brasil em 2025`, `Town halls collected ${v} per resident in property, services and property sales taxes in Brazil in 2025`),
    src: ["siconfi", "pop"], year: "2025 · 2022", basis: "territory", lens: "own_taxes", explore: { level: "munis", x: "gdp_pc", y: "own_taxes_pc" },
    caveat: ["Não conta os municípios sem contas de 2025 utilizáveis no Tesouro.", "It leaves out the municipalities without usable 2025 accounts at the Treasury."],
  }),
];
export const measures = ["gdp_pc", "income_pc", "gap", "fpm_pc", "own_taxes_pc", "amendments_pc", "town_debt_pct"];
