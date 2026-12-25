// Federal money that reaches a place, set against the federal taxes paid there, and how many of its people are poor: for the municipality, city,
// state and country panels and the City View. Shapes: the `fiscal` and `poverty` blocks of docs/DATA_CONTRACTS.md; a municipality passes the same.
import { dollars, esc, fixed, int, money, pct } from "../format.js";
import { T } from "../i18n.js";
import { statRow } from "./infoPanel.js";

const noData = () => T("sem dados", "no data");
const per = (a, b) => (a == null || !(b > 0) ? null : a / b);
const reais = (x) => (x == null ? noData() : dollars(x));
const share = (x) => (x == null ? noData() : pct(x));
const foot = (parts) => `<p class="stat-note" style="margin:6px 0 0">${esc(parts.filter(Boolean).join(" "))}</p>`;

const PARTS = [
  ["inss_paid", "Aposentadorias e benefícios do INSS", "INSS pensions and benefits"], ["federal_town", "Repasses às prefeituras", "Payments to town halls"],
  ["state_gov", "Repasses ao governo do estado", "Payments to the state government"], ["bolsa_paid", "Bolsa Família", "Bolsa Família"],
];

/** Reais that came back per real of federal tax paid; Brazil and the states only (a city's head offices would decide it). */
export const fiscalReturn = (f) => per(f?.received, f?.paid);

/** {title, html} or null. f: the `fiscal` block; kind: "muni" | "city" | "state" | "nation". */
export function fiscalSection(f, people, n, kind) {
  if (!f || f.received == null) return null;
  const b = n.fiscal, nation = kind === "nation", whole = nation || kind === "state", br = (x) => (nation ? null : x);
  // A town's sum has no state government in it, so Brazil's, to compare with, leaves it out too.
  const all = b && (whole ? b.received : b.received - b.state_gov), back = whole ? fiscalReturn(f) : null;
  const bars = PARTS.filter(([k]) => f[k] != null).sort((x, y) => f[y[0]] - f[x[0]]).map(([k, pt, en]) => `<div class="yr-bar noic"><span class="yr-bl">${esc(T(pt, en))}</span>
    <span class="yr-bv">${money(f[k])}</span><span class="yr-track"><i style="width:${((f[k] / f.received) * 100).toFixed(1)}%"></i></span></div>`).join("");
  return {
    title: T("Dinheiro da União", "Federal money"),
    html: `${back == null ? "" : `<p class="ol-lead">${T(`Para cada R$ 1 de tributo federal pago ${nation ? "no país" : "no estado"}, <b>${`R$\u00a0${fixed(back, 2)}`}</b> ${back >= 1.995 ? "voltaram" : "voltou"} em repasses e benefícios.`,
      `For each R$1 of federal tax paid in the ${nation ? "country" : "state"}, <b>R$${fixed(back, 2)}</b> came back in payments and benefits.`)}</p>`}
      ${statRow("l-federal_money", "🏛️", T("Recebido por habitante", "Received per person"), per(f.received, people), br(per(all, n.population)), reais, null)}
      ${statRow("l-federal_taxes", "🧾", T("Tributos federais pagos por habitante", "Federal taxes paid per person"), per(f.paid, people), br(per(b?.paid, n.population)), reais, null)}
      <div style="--yc:var(--gold)">${bars}</div>
      ${foot([T(`Valores de ${f.year}, menos o INSS, que é de ${f.inss_year}.`, `Figures for ${f.year}, except INSS, which is for ${f.inss_year}.`),
        T("Não é todo o gasto federal: salários, compras e obras da própria União, juros e o fundo que paga a segurança do Distrito Federal ficam fora.", "It is not all federal spending: the federal government's own salaries, purchases and works, interest, and the fund that pays for the Federal District's police are left out."),
        T("O INSS conta onde o benefício é sacado, e o tributo onde a empresa paga, em geral a sede.", "INSS counts where the benefit is drawn, and tax where the company pays it, usually its head office."),
        nation && T("O resto paga a própria União.", "The rest pays for the federal government itself.")])}`,
  };
}

/** {title, html} or null. p: the `poverty` block. */
export function povertySection(p, n) {
  const part = (o, k) => per(o?.[k], o?.income_base), b = n.poverty;
  if (part(p, "poor") == null) return null;
  const nation = p.income_base === b?.income_base, br = (x) => (nation ? null : x);
  return {
    title: T("Pobreza e desigualdade", "Poverty and inequality"),
    html: `${statRow("l-poverty", "🥣", T("Vivem com até meio salário mínimo por pessoa", "Live on up to half a minimum wage per person"), part(p, "poor"), br(part(b, "poor")), share, false)}
      <p class="stat-note">${T(`${int(p.poor)} pessoas em casas com até R$ 606 por pessoa por mês`, `${int(p.poor)} people in homes with up to R$606 per person a month`)}</p>
      ${statRow("l-poverty", "🥣", T("Até um quarto de salário mínimo", "Up to a quarter of a minimum wage"), part(p, "very_poor"), br(part(b, "very_poor")), share, false)}
      ${p.gini == null ? "" : statRow("l-tier", "⚖️", T("Desigualdade de renda (índice de Gini)", "Income inequality (Gini index)"), p.gini, br(b?.gini), (x) => fixed(x, 3), false)}
      ${foot([T("Censo 2022. Inclui quem não tem renda. São as linhas do CadÚnico, e não uma linha oficial de pobreza.", "2022 census. It includes those with no income. These are the lines of the federal social register (CadÚnico), not an official poverty line."),
        p.gini != null && T("No Gini, 0 é todos com a mesma renda e 1 é uma só pessoa com tudo.", "On the Gini index, 0 is everyone with the same income and 1 is one person with all of it.")])}`,
  };
}
