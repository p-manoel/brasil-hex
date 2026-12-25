// Who the federal social programmes reach in a place: Bolsa Família, BPC, Pé-de-Meia and Minha Casa, Minha Vida. For the municipality, city, state and
// country panels and the City View. Shape: the `social` block of docs/DATA_CONTRACTS.md; a municipality passes a block of the same shape.
import { esc, fixed, int, money, pct } from "../format.js";
import { T } from "../i18n.js";
import { statRow } from "./infoPanel.js";

const noData = () => T("sem dados", "no data");
const per = (a, b, k = 1) => (a == null || !(b > 0) ? null : (a / b) * k);
const share = (x) => (x == null ? noData() : x > 0 && x < 0.0005 ? `<${pct(0.001)}` : pct(x));
const rate = (x) => (x == null ? noData() : x > 0 && x < 0.1 ? `<${fixed(0.1, 1)}` : fixed(x, x < 100 ? 1 : 0));
const note = (html) => (html ? `<p class="stat-note">${html}</p>` : "");

/** Families on Bolsa Família per 100 formal jobs. o: anything with `social` and `formal_total`. */
export const reliance = (o) => per(o?.social?.bolsa_familias, o?.formal_total, 100);

/** {title, html} or null. s: the `social` block; jobs: formal jobs in the place; n: Brazil. */
export function socialSection(s, people, jobs, n) {
  if (!s || s.bolsa_people == null) return null;
  const b = n.social, whole = people === n.population, br = (x) => (whole ? null : x);
  const homes = s.mcmv - s.mcmv_subsidised;
  return {
    title: T("Benefícios sociais", "Social benefits"),
    html: `${statRow("l-bolsa_familia", "👪", T("Moradores no Bolsa Família", "Residents on Bolsa Família"), per(s.bolsa_people, people), br(per(b?.bolsa_people, n.population)), share, null)}
      ${note(T(`${int(s.bolsa_people)} pessoas em ${int(s.bolsa_familias)} famílias`, `${int(s.bolsa_people)} people in ${int(s.bolsa_familias)} families`))}
      ${statRow("l-bolsa_jobs", "🪢", T("Famílias no programa por 100 empregos formais", "Families on it per 100 formal jobs"), per(s.bolsa_familias, jobs, 100), br(reliance(n)), rate, null)}
      ${s.bpc == null ? "" : statRow("l-bpc", "🧓", T("Recebem o BPC", "On BPC"), per(s.bpc, people), br(per(b?.bpc, n.population)), share, null)
        + note(T(`${int(s.bpc)} idosos e pessoas com deficiência de baixa renda, com um salário mínimo por mês`, `${int(s.bpc)} low-income elderly and disabled people, on one minimum wage a month`))}
      ${s.pdm_students == null ? "" : statRow("l-pe_de_meia", "🧦", T("Pé-de-Meia por 100 jovens de 15 a 19", "Pé-de-Meia per 100 aged 15 to 19"), per(s.pdm_students, s.young, 100), br(per(b?.pdm_students, b?.young, 100)), rate, null)
        + note(T(`${int(s.pdm_students)} estudantes; ${money(s.pdm_paid)} pagos em 2025`, `${int(s.pdm_students)} pupils; ${money(s.pdm_paid)} paid in 2025`))}
      ${s.mcmv == null ? "" : statRow("l-mcmv", "🏘️", T("Minha Casa, Minha Vida por 100 domicílios", "Minha Casa, Minha Vida per 100 households"), per(s.mcmv, s.households, 100), br(per(b?.mcmv, b?.households, 100)), rate, null)
        + note(s.mcmv === 0 ? T("Nenhuma moradia contratada desde 2009.", "No home contracted since 2009.")
          : T(`Desde 2009, ${int(s.mcmv_subsidised)} subsidiadas${s.mcmv_pending ? ` (${int(s.mcmv_pending)} ainda não entregues)` : ""} e ${int(homes)} financiadas`, `Since 2009, ${int(s.mcmv_subsidised)} subsidised${s.mcmv_pending ? ` (${int(s.mcmv_pending)} not delivered yet)` : ""} and ${int(homes)} financed`))}
      <p class="stat-note" style="margin:6px 0 0">${esc(T("Bolsa Família de novembro, BPC de setembro e Pé-de-Meia de abril de 2026, sobre a população do Censo 2022. O emprego formal conta onde fica o trabalho, por isso cidades-dormitório parecem mais dependentes. Muitas famílias do programa também trabalham.",
        "Bolsa Família of November, BPC of September and Pé-de-Meia of April 2026, against the 2022 census population. Formal jobs count where the work is, so commuter towns look more reliant. Many families on the programme also work."))}</p>`,
  };
}
