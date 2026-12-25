// Trabalho: what residents do for a living, and the formal jobs located here. The two are counted differently (home
// address against workplace) and never share a sentence or a ratio.
import { T, b, int, share, times, words, counted, esc, rateRule, rangeRule } from "./engine.js";
import { monthName, SECTORS } from "../../../ui/cash.js";

// Activities written to follow "trabalham em" / "work in".
export const ACTIVITY = {
  agriculture: ["agropecuária, florestas e pesca", "farming, forestry and fishing"], mining: ["mineração, petróleo e gás", "mining, oil and gas"],
  manufacturing: ["indústria de transformação", "manufacturing"], electricity: ["eletricidade e gás", "electricity and gas"], water: ["água, esgoto e resíduos", "water, sewage and waste"],
  construction: ["construção", "construction"], trade: ["comércio e reparação de veículos", "trade and vehicle repair"], transport: ["transporte, armazenagem e correio", "transport, storage and mail"],
  accommodation: ["alojamento e alimentação", "accommodation and food"], information: ["informação e comunicação", "information and communication"], finance: ["finanças e seguros", "finance and insurance"],
  real_estate: ["atividades imobiliárias", "real estate"], professional: ["atividades profissionais, científicas e técnicas", "professional, scientific and technical services"],
  admin: ["serviços administrativos e de apoio", "administrative and support services"], public_admin: ["administração pública e defesa", "public administration and defence"],
  education: ["educação", "education"], health: ["saúde e serviços sociais", "health and social services"], arts: ["artes, cultura, esporte e recreação", "arts, culture, sport and recreation"],
  other: ["outros serviços", "other services"], domestic: ["serviços domésticos", "domestic services"],
};
const INTERNATIONAL = ["organismos internacionais", "international bodies"]; // no advisor talks about it, but it can be withheld
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Residents' activities: the largest, and the one furthest above its national share. */
function residentsWork(c) {
  const here = c.obj.jobs, all = c.nat.jobs, H = c.obj.workers, A = c.nat.workers;
  if (!here || !all || !(H > 0) || !(A > 0)) return null;
  const rows = Object.keys(ACTIVITY).map((k) => ({ k, h: here[k] / H, a: all[k] / A })).filter((r) => here[r.k] != null && all[r.k] != null);
  if (rows.length < Object.keys(ACTIVITY).length) return null;
  const big = rows.reduce((x, y) => (y.h > x.h ? y : x));
  const base = {
    id: "residents-work", title: T("Em que os moradores trabalham", "What residents work in"), src: ["jobs"], year: "2022", basis: "residence", lens: null,
    viz: { type: "bars", rows: [...rows].sort((x, y) => y.h - x.h).slice(0, 5).map((r) => ({ label: cap(T(...ACTIVITY[r.k])), v: r.h, text: share(r.h) })) },
    caveat: T("Conta pessoas ocupadas onde moram, com ou sem carteira assinada.", "Counts working people where they live, formally employed or not."),
  };
  const first = T(`${cap(T(...ACTIVITY[big.k]))} é a atividade com mais moradores ocupados ${esc(c.of)}: ${b(share(big.h))} deles`, `${cap(T(...ACTIVITY[big.k]))} employs the most residents ${esc(c.of)}: ${b(share(big.h))} of those who work`);
  if (c.br) return { ...base, html: `${first} (${counted(here[big.k], T("pessoa", "person"), T("pessoas", "people"))}).` };
  const sp = rows.filter((r) => r.h >= 0.02 && r.a > 0 && r.h / r.a >= 1.15).sort((x, y) => y.h / y.a - x.h / x.a)[0];
  if (!sp) return { ...base, html: `${first}.` };
  return {
    ...base,
    html: sp.k === big.k
      ? T(`${first}, ${b(times(sp.h / sp.a))} a proporção nacional (${share(sp.a)}).`, `${first}, ${b(times(sp.h / sp.a))} the national share (${share(sp.a)}).`)
      : T(`${first}. Em relação ao país, o que mais se destaca é ${esc(T(...ACTIVITY[sp.k]))}, com ${b(share(sp.h))}: ${b(times(sp.h / sp.a))} a proporção nacional.`, `${first}. Compared with the country, what stands out most is ${esc(T(...ACTIVITY[sp.k]))}, with ${b(share(sp.h))}: ${b(times(sp.h / sp.a))} the national share.`),
  };
}

const andPt = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} ${T("e", "and")} ${l[l.length - 1]}`);
/** What the formal jobs located here are in. States and Brazil have IBGE's published totals; `formal_lower` names the
 *  activities still partly withheld, and a sentence that one of them could overturn is not written. */
function formalWork(c) {
  const here = c.obj.formal_jobs, all = c.nat.formal_jobs, H = c.obj.formal_total, A = c.nat.formal_total;
  if (!here || !all || !(H > 0) || !(A > 0) || c.nat.formal_lower?.length) return null;
  const low = c.obj.formal_lower || [];
  const rows = Object.keys(ACTIVITY).filter((k) => !low.includes(k) && here[k] != null && all[k] > 0).map((k) => ({ k, h: here[k] / H, a: all[k] / A }));
  const hidden = Math.max(0, 1 - Object.values(here).reduce((s, v) => s + (v || 0), 0) / H);
  const most = (k) => (here[k] || 0) / H + hidden; // the largest share a partly withheld activity could have
  const list = [...rows].sort((x, y) => y.h - x.h), big = list[0];
  if (!big || low.some((k) => most(k) >= big.h)) return null;
  const base = {
    id: "formal-work", title: T("Empregos formais por atividade", "Formal jobs by activity"), src: ["cempre"], year: "2024", basis: "workplace", lens: null,
    viz: { type: "bars", rows: list.slice(0, 5).map((r) => ({ label: cap(T(...ACTIVITY[r.k])), v: r.h, text: share(r.h) })) },
    caveat: T("Conta empregos assalariados onde fica a empresa ou o órgão público, não onde mora quem trabalha.", "Counts salaried jobs where the company or public body is, not where workers live.")
      + (low.length ? T(` O IBGE omite, por sigilo, parte dos empregos em ${andPt(low.map((k) => (ACTIVITY[k] || INTERNATIONAL)[0]))}.`, ` IBGE withholds part of the jobs in ${andPt(low.map((k) => (ACTIVITY[k] || INTERNATIONAL)[1]))}.`) : ""),
  };
  const first = T(`${cap(T(...ACTIVITY[big.k]))} é a atividade com mais empregos formais ${esc(c.in)}: ${b(share(big.h))} deles`, `${cap(T(...ACTIVITY[big.k]))} has the most formal jobs ${esc(c.in)}: ${b(share(big.h))} of them`);
  if (c.br) return { ...base, html: `${first} (${words(here[big.k])}).` };
  const sp = rows.filter((r) => r.h >= 0.02 && r.h / r.a >= 1.15).sort((x, y) => y.h / y.a - x.h / x.a)[0];
  const unsafe = sp && low.some((k) => most(k) >= 0.02 && most(k) / (all[k] / A) >= sp.h / sp.a);
  if (!sp || unsafe) return { ...base, html: `${first}, ${T(`contra ${share(big.a)} no país`, `against ${share(big.a)} nationally`)}.` };
  return {
    ...base,
    html: sp.k === big.k
      ? T(`${first}, ${b(times(sp.h / sp.a))} a proporção nacional (${share(sp.a)}).`, `${first}, ${b(times(sp.h / sp.a))} the national share (${share(sp.a)}).`)
      : T(`${first}. Em relação ao país, o que mais se destaca é ${esc(T(...ACTIVITY[sp.k]))}, com ${b(share(sp.h))}: ${b(times(sp.h / sp.a))} a proporção nacional.`, `${first}. Compared with the country, what stands out most is ${esc(T(...ACTIVITY[sp.k]))}, with ${b(share(sp.h))}: ${b(times(sp.h / sp.a))} the national share.`),
  };
}

/** Where the formal jobs are. No comparison with residents: these are counted at the workplace. */
function formalPlaces(c) {
  const t = c.total("formal_total");
  if (!t || c.n < 5) return null;
  const f = c.cols.formal_total;
  const list = [...c.idx].sort((x, y) => f[y] - f[x]), top = list[0];
  let sum = 0, k = 0;
  while (sum < t.here / 2) sum += f[list[k++]];
  const part = c.br ? "" : T(`, ${b(share(t.share))} do total do país`, `, ${b(share(t.share))} of the national total`);
  return {
    id: "formal-places", title: T("Empregos formais", "Formal jobs"), src: ["cempre"], year: "2024", basis: "workplace", lens: null,
    html: k === 1
      ? T(`Há ${b(counted(t.here, "emprego formal", "empregos formais"))} localizados ${esc(c.in)} (2024)${part}. ${c.muni(top)} reúne ${b(share(f[top] / t.here))} deles.`, `There are ${b(`${words(t.here)} formal jobs`)} located ${esc(c.in)} (2024)${part}. ${c.muni(top)} holds ${b(share(f[top] / t.here))} of them.`)
      : T(`Há ${b(counted(t.here, "emprego formal", "empregos formais"))} localizados ${esc(c.in)} (2024)${part}. ${b(share(sum / t.here))} deles estão em ${b(int(k))} dos ${int(c.n)} municípios.`, `There are ${b(`${words(t.here)} formal jobs`)} located ${esc(c.in)} (2024)${part}. ${b(share(sum / t.here))} of them are in ${b(int(k))} of the ${int(c.n)} municipalities.`),
    viz: { type: "bars", rows: list.slice(0, 5).map((i) => ({ label: c.data.names[i], sub: c.br ? c.data.uf[c.data.stateOf[i]] : "", v: f[i], text: share(f[i] / t.here), muni: i })) },
    caveat: T("Conta empregos assalariados onde fica a empresa ou o órgão público.", "Counts salaried jobs where the company or public body is."),
  };
}

/** Formal jobs created minus lost in twelve months, and the sector that moved most. */
function jobsBalance(c) {
  const j = c.obj.jobs_balance;
  if (j?.net == null || !j.by) return null;
  const by = Object.entries(j.by).sort((x, y) => y[1] - x[1]), up = by[0], down = by.at(-1), abs = (v) => b(int(Math.abs(v)));
  const span = T(`de ${monthName(j.months[0])} a ${monthName(j.months[1])}`, `from ${monthName(j.months[0])} to ${monthName(j.months[1])}`);
  const parts = [up[1] > 0 && T(`O maior ganho foi em ${SECTORS[up[0]][0]} (${int(up[1])})`, `The largest gain was in ${SECTORS[up[0]][1]} (${int(up[1])})`), down[1] < 0 && T(`a maior perda, em ${SECTORS[down[0]][0]} (${int(-down[1])})`, `the largest loss, in ${SECTORS[down[0]][1]} (${int(-down[1])})`)].filter(Boolean);
  return {
    id: "jobs-balance", title: T("Empregos criados e perdidos", "Jobs created and lost"), src: ["caged"], year: "2025–2026", basis: "workplace", lens: "jobs_balance", explore: { level: "munis", x: "jobs_net_rate", y: "income_pc" },
    html: `${j.net < 0 ? T(`${c.In}, o emprego com carteira perdeu ${abs(j.net)} vagas ${span}.`, `${c.In}, formal employment lost ${abs(j.net)} jobs ${span}.`)
      : T(`${c.In}, o emprego com carteira ganhou ${abs(j.net)} vagas ${span}.`, `${c.In}, formal employment gained ${abs(j.net)} jobs ${span}.`)}${parts.length ? ` ${parts.join("; ").replace(/^./, (x) => x.toUpperCase())}.` : ""}`,
    viz: { type: "strip", key: "jobs_net_rate" },
    caveat: T("Admissões menos desligamentos, onde fica o empregador. Não inclui trabalho informal nem servidores estatutários.", "Hirings minus separations, where the employer is. Informal work and tenured civil servants are not included."),
  };
}

export const rules = [
  rateRule({
    id: "informality", title: ["Trabalho sem previdência", "Work without social security"], key: "informality",
    sentence: (c, v) => T(`${v} das pessoas ocupadas que moram ${esc(c.in)} não contribuem para a previdência`, `${v} of working people who live ${esc(c.in)} do not pay into social security`),
    national: (c, v) => T(`No Brasil, ${v} das pessoas ocupadas não contribuem para a previdência`, `In Brazil, ${v} of working people do not pay into social security`),
    src: ["contrib"], year: "2022", basis: "residence", lens: "informality", explore: { level: "cities", x: "informality", y: "income_pc" },
    caveat: ["É uma medida próxima da informalidade, não a mesma coisa.", "It is close to informality, but not the same thing."],
  }),
  residentsWork,
  formalWork,
  formalPlaces,
  jobsBalance,
  rateRule({
    id: "unemployment", title: ["Desocupação no Censo", "Unemployment in the census"], key: "unemployment",
    sentence: (c, v) => T(`${c.In}, ${v} da força de trabalho estava sem ocupação e procurava trabalho em 2022`, `${c.In}, ${v} of the labour force was out of work and looking for it in 2022`),
    national: (c, v) => T(`Em 2022, ${v} da força de trabalho do país estava sem ocupação e procurava trabalho`, `In 2022, ${v} of the country's labour force was out of work and looking for it`),
    src: ["labour"], year: "2022", basis: "residence", lens: null,
  }),
  rangeRule({
    id: "informality-range", title: ["Diferenças entre os municípios", "Differences across municipalities"], key: "informality", f: share,
    what: ["a parte dos trabalhadores sem contribuição à previdência", "the share of workers not paying into social security"],
    src: ["contrib"], year: "2022", basis: "residence", lens: "informality", explore: { level: "munis", x: "informality", y: "income_pc" },
  }),
];
export const measures = ["informality", "unemployment", "production_pct", "j_farm_pct", "f_manufacturing_pct"];
export const needs = ["more"];
