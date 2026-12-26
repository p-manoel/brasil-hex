// Almanac pages about what a president governs with: legal powers, the laws that set the rules, ministries, laws in dispute, party positions and budget amendments.
// Each takes its file (docs/DATA_CONTRACTS.md), loaded when the page opens; pedia.js lists them.
import { esc, int, money, pct } from "../format.js";
import { T, tx } from "../i18n.js";
import { day } from "../ext/events/lib.js";
import { fold } from "./payroll.js";
import { partyName } from "./power.js";

const share = ([a, n]) => (n ? a / n : null);
const sum = (rows) => rows.reduce((a, b) => a + b, 0);
const link = (page, text) => `<button type="button" class="yr-more" data-page="${page}">${esc(text)}</button>`;
const links = (...items) => `<p class="pw-links">${items.join("")}</p>`;
const table = (heads, rows, named = 1) => `<div class="tbl-x"><table><tr>${heads.map((h, i) => `<th${i < named ? "" : ' class="num"'}>${esc(h)}</th>`).join("")}</tr>${
  rows.map((r) => `<tr>${r.map((c, i) => `<td${i < named ? "" : ' class="num"'}>${c}</td>`).join("")}</tr>`).join("")}</table></div>`;

// --- powers and laws ---------------------------------------------------------------------------------------------------

const NEEDS = { alone: () => T("Decide sozinho", "Decides alone"), senate: () => T("Precisa do Senado", "Needs the Senate"), congress: () => T("Precisa do Congresso", "Needs Congress"), never: () => T("Não pode", "Not allowed") };
/** The Constitution's articles are written as in the text; a law is named in full. */
const article = (art) => (/^LC/.test(art) ? art : T(`Constituição, art. ${art}`, `Constitution, art. ${art}`));

export function powersPage(d) {
  return `<p>${T("O que a Constituição permite ao presidente, o que cada ato exige e onde ele para. Texto conferido em 25 de dezembro de 2026.",
    "What the Constitution lets the president do, what each act takes and where it stops. Text checked on 25 December 2026.")}</p>
    <p class="gv-key">${Object.keys(NEEDS).map((k) => `<span class="gv-tag ${k}">${NEEDS[k]()}</span>`).join(" ")}</p>
    ${d.groups.map((g) => `<h3 class="grp">${esc(tx(g, "name"))}</h3>${d.powers.filter((p) => p.group === g.id).map((p) => `<div class="pw-bill"><p><b>${esc(tx(p, "name"))}</b> <span class="gv-tag ${p.needs}">${NEEDS[p.needs]()}</span></p>
      <p>${esc(tx(p, "how"))}</p><p>${p.needs === "never" ? "" : `<b>${T("Limite:", "Limit:")}</b> `}${esc(tx(p, "limit"))}</p><p class="muted">${esc(article(p.art))}</p></div>`).join("")}`).join("")}
    ${links(link("laws", T("Ver as leis que o governo precisa seguir", "See the laws the government has to follow")), link("acts", T("Ver medidas provisórias e vetos", "See provisional measures and vetoes")))}
    <p class="muted">${T("Resumo do mapa, não texto oficial. O texto completo está no site do Senado.", "This map's summary, not the official text. The full text is on the Senate's site.")}</p>`;
}

export function lawsPage(d) {
  return `<p>${T("Leis que definem quem recebe, quanto se gasta e o que o governo é obrigado a fazer. Cada uma diz o que é preciso para mudar.",
    "Laws that set who receives, how much is spent and what the government must do. Each one says what it takes to change it.")}</p>
    ${d.laws.map((l) => `<div class="pw-bill"><p><b>${esc(tx(l, "name"))}</b></p><p>${esc(tx(l, "says"))}</p><p><b>${T("Para mudar:", "To change it:")}</b> ${esc(tx(l, "change"))}</p>
      <p class="muted"><a href="${esc(l.url)}" target="_blank" rel="noopener">${l.kind === "LC" ? T("Lei Complementar", "Complementary Law") : T("Lei", "Law")} ${int(l.number)}/${l.year}</a></p></div>`).join("")}
    ${links(link("powers", T("Ver os poderes do presidente", "See the president's powers")), link("bills", T("Ver projetos prontos para votar", "See bills ready to be voted")))}`;
}

// --- ministries --------------------------------------------------------------------------------------------------------

const GROUPS = {
  staff: ["Pessoal e aposentadorias de servidores", "Staff and civil servants' pensions"], debt: ["Juros e pagamento da dívida", "Interest and repayment of debt"],
  running: ["Custeio, benefícios e repasses", "Running costs, benefits and transfers"], investment: ["Obras e equipamentos", "Works and equipment"], lending: ["Empréstimos e participações", "Loans and stakes"], reserve: ["Reserva", "Reserve"],
};
const KINDS = { company: ["Empresas", "Companies"], foundation: ["Fundações", "Foundations"], agency: ["Autarquias e agências", "Agencies"] };
const bodyName = ([short, name]) => (short && short.length < 14 ? short : name);

function ministry(m, d) {
  const b = d.budgets[m.budget], shared = b.of.length > 1, others = b.of.filter((id) => id !== m.id).map((id) => tx(d.ministries.find((x) => x.id === id), "name"));
  const kinds = Object.keys(KINDS).map((k) => [k, m.bodies.filter((x) => x[2] === k)]).filter(([, list]) => list.length);
  const groups = Object.entries(b.groups).filter(([, v]) => v[1] >= b.total[1] / 1000).sort((x, y) => y[1][1] - x[1][1]);
  const body = `<p>${esc(tx(m, "does"))}</p><ul>${m.duties.map((x) => `<li>${esc(tx(x, "name"))}</li>`).join("")}</ul>
    ${shared ? `<p class="muted">${esc(T(`Divide o orçamento com: ${others.join("; ")}.`, `Shares its budget with: ${others.join("; ")}.`))}</p>` : ""}
    ${table([T("Tipo de gasto", "Kind of spending"), T("Autorizado", "Authorised"), T("Pago", "Paid")], groups.map(([k, v]) => [T(...GROUPS[k]), money(v[1]), money(v[3])]))}
    ${m.actions.length ? table([T("Maiores ações", "Largest actions"), T("Autorizado", "Authorised"), T("Pago", "Paid")], m.actions.map((a) => [`${esc(tx(a, "name"))}${a.fixed ? ` <span class="gv-tag never">${T("obrigatório", "mandatory")}</span>` : ""}`, money(a.money[1]), money(a.money[3])])) : ""}
    ${kinds.map(([k, list]) => `<p><b>${T(...KINDS[k])}:</b> ${esc(list.map(bodyName).join(", "))}</p>`).join("")}`;
  return `<details class="pr-list gv-min"><summary><span>${esc(tx(m, "name"))}</span><span class="num">${money(b.total[1])}${shared ? ` ${T("dividido", "shared")}` : ""}</span></summary>${body}</details>`;
}

export function ministriesPage(d) {
  const n = d.nation, size = (m) => d.budgets[m.budget].total[1];
  return `<p>${T(`O presidente nomeia e demite os ${d.ministries.length} ministros de Estado. Toque em um para ver o que ele controla, quanto tem no orçamento e que órgãos comanda.`,
    `The president appoints and dismisses the ${d.ministries.length} ministers of state. Tap one to see what it controls, how much it has in the budget and which bodies it commands.`)}</p>
    <p>${T(`Até ${day(d.day)}, a União pagou ${money(n.total[3])} do orçamento de ${d.year}. Desse valor, ${money(n.debt)} foram para a dívida, em grande parte para trocar títulos antigos por novos.`,
    `By ${day(d.day)}, the federal government had paid ${money(n.total[3])} of the ${d.year} budget. Of that, ${money(n.debt)} went to the debt, largely to swap old bonds for new ones.`)}</p>
    <div class="gv-list">${[...d.ministries].sort((a, b) => size(b) - size(a)).map((m) => ministry(m, d)).join("")}</div>
    <h4>${T("Como ler", "How to read it")}</h4>
    <p>${T("<b>Autorizado</b> é o orçamento do ano com as mudanças feitas até a data. <b>Pago</b> é o que já saiu do caixa, sem contas de anos anteriores. <b>Obrigatório</b> marca o gasto que uma lei ou a Constituição define: o presidente não pode simplesmente cortar. A marca é leitura deste mapa.",
    "<b>Authorised</b> is the year's budget with the changes made up to the date. <b>Paid</b> is what has left the till, without bills of earlier years. <b>Mandatory</b> marks spending set by a law or the Constitution: the president cannot simply cut it. The mark is this map's reading.")}</p>
    <p>${T("O Ministério da Segurança Pública foi criado por medida provisória em dezembro de 2026 e deixa de existir se o Congresso não a aprovar. A Polícia Federal e a Rodoviária Federal são departamentos dele, por isso não aparecem entre os órgãos.",
    "The Ministry of Public Security was created by a provisional measure in December 2026 and ceases to exist if Congress does not pass it. The Federal Police and the Federal Highway Police are departments of it, so they are not listed among the bodies.")}</p>
    ${links(link("laws", T("Ver as leis que o governo precisa seguir", "See the laws the government has to follow")), link("amendments", T("Ver as emendas parlamentares", "See budget amendments")))}`;
}

// --- provisional measures, vetoes and who makes the laws -----------------------------------------------------------------

const AUTHORS = { deputies: ["Deputados", "Deputies"], senate: ["Senadores", "Senators"], president: ["Presidente", "President"], courts: ["Tribunais e Ministério Público", "Courts and prosecutors"], others: ["Comissões e outros", "Committees and others"] };
const code = (x) => `${x.number}/${x.year}`;

export function actsPage(d) {
  const n = (y, k) => y[k] || 0, rules = Object.entries(d.measures.rules), vetoes = Object.entries(d.vetoes.years);
  const all = (years, k) => sum(years.map(([, y]) => n(y, k))), decided = (years) => sum(years.flatMap(([, y]) => Object.entries(y).filter(([k]) => k !== "open").map(([, v]) => v)));
  const credits = Object.entries(d.measures.credits), overturned = all(vetoes, "overturned") + all(vetoes, "partly");
  const law = (k) => Object.entries(d.authors.bills[k]).map(([who, [made, passed]]) => [T(...AUTHORS[who]), int(made), int(passed), pct(made ? passed / made : null)]);
  const until = [...d.measures.open].sort((a, b) => (a.until < b.until ? -1 : 1));
  return `<p>${T(`Em ${day(d.day)}, ${d.measures.open.length} medidas provisórias e ${d.vetoes.open.length} vetos esperavam uma decisão do Congresso. O próximo presidente herda todos.`,
    `On ${day(d.day)}, ${d.measures.open.length} provisional measures and ${d.vetoes.open.length} vetoes were waiting for Congress to decide. The next president inherits them all.`)}</p>
    <h4>${T("Medidas provisórias em vigor", "Provisional measures in force")}</h4>
    <p>${T("Valem como lei, mas caem na data ao lado se o Congresso não as aprovar. O prazo de 120 dias para no recesso; a data é cálculo deste mapa.",
    "They have the force of law, but lapse on the date shown unless Congress passes them. The 120-day clock stops in the recess; the date is this map's calculation.")}</p>
    ${table([T("Medida", "Measure"), T("O que faz", "What it does"), T("Cai em", "Lapses on")], until.map((m) => [code(m), esc(tx(m, "name")), day(m.until)]), 2)}
    <h4>${T("O que acontece com as medidas provisórias", "What becomes of provisional measures")}</h4>
    <p>${T(`De 2019 a 2026, sem contar as que só abriram crédito, ${int(all(rules, "law"))} das ${int(decided(rules))} já encerradas viraram lei. Uma medida que cai pode ter o conteúdo aprovado em outro projeto, e isso não aparece aqui.`,
    `From 2019 to 2026, leaving out those that only opened credit, ${int(all(rules, "law"))} of the ${int(decided(rules))} already closed became law. A measure that lapses may have its content passed in another bill, and that does not show here.`)}</p>
    ${table([T("Ano", "Year"), T("Viraram lei", "Became law"), T("Caíram", "Lapsed"), T("Outras", "Other"), T("Abertas", "Open")], rules.map(([y, v]) => [y, n(v, "law"), n(v, "lapsed"), n(v, "rejected") + n(v, "revoked"), n(v, "open")]))}
    <p class="muted">${T(`“Outras” são as rejeitadas e as revogadas. Mais ${int(all(credits, "law") + all(credits, "lapsed") + all(credits, "open") + all(credits, "rejected") + all(credits, "revoked"))} abriram crédito extraordinário: o dinheiro costuma ser gasto antes do prazo, então cair não desfaz o gasto.`,
    `“Other” are those rejected or revoked. Another ${int(all(credits, "law") + all(credits, "lapsed") + all(credits, "open") + all(credits, "rejected") + all(credits, "revoked"))} opened extraordinary credit: the money is usually spent before the deadline, so lapsing does not undo it.`)}</p>
    <h4>${T("O que acontece com os vetos", "What becomes of vetoes")}</h4>
    <p>${T(`De 2019 a 2026, o Congresso derrubou ${int(overturned)} dos ${int(decided(vetoes))} vetos já decididos, no todo ou em parte.`, `From 2019 to 2026, Congress overturned ${int(overturned)} of the ${int(decided(vetoes))} vetoes already decided, in full or in part.`)}</p>
    ${table([T("Ano", "Year"), T("Mantidos", "Kept"), T("Em parte", "In part"), T("Derrubados", "Overturned"), T("Abertos", "Open")], vetoes.map(([y, v]) => [y, n(v, "kept") + n(v, "moot"), n(v, "partly"), n(v, "overturned"), n(v, "open")]))}
    ${fold(T(`Ver os ${d.vetoes.open.length} vetos à espera`, `See the ${d.vetoes.open.length} vetoes waiting`), table([T("Veto", "Veto"), T("Assunto da lei", "Subject of the law"), T("Tipo", "Kind")], d.vetoes.open.map((v) => [code(v), esc(tx(v, "name")), v.total ? T("total", "full") : T("parcial", "partial")]), 3))}
    <h4>${T("Quem faz as leis", "Who makes the laws")}</h4>
    <p>${T(`Projetos de lei apresentados na Câmara de ${d.authors.years[0]} a ${d.authors.years[1]}, e quantos já viraram lei. O presidente propõe pouco e aprova muito.`,
    `Bills presented in the Chamber from ${d.authors.years[0]} to ${d.authors.years[1]}, and how many are already law. The president proposes few and gets many passed.`)}</p>
    ${table([T("Autor", "Author"), T("Projetos", "Bills"), T("Viraram lei", "Became law"), "%"], law("PL"))}
    <p class="muted">${T("Só projetos de lei comuns. Os do Senado são os que chegaram à Câmara, já aprovados pelos senadores.", "Ordinary bills only. The Senate's are those that reached the Chamber, already passed by the senators.")}</p>
    ${links(link("bills", T("Ver projetos prontos para votar", "See bills ready to be voted")), link("positions", T("Ver como cada partido vota", "See how each party votes")))}`;
}

// --- parties -------------------------------------------------------------------------------------------------------------

const tone = (x) => (x == null ? "" : x >= 0.8 ? "g4" : x >= 0.6 ? "g3" : x >= 0.4 ? "g2" : x >= 0.2 ? "g1" : "g0");

export function positionsPage(d) {
  const size = new Map();
  for (const s of d.subjects) for (const [p, [, n]] of Object.entries(s.party)) size.set(p, Math.max(size.get(p) || 0, n));
  const parties = [...size].sort((a, b) => b[1] - a[1]).map(([p]) => p), subjects = [...d.subjects].sort((a, b) => share(a.nation) - share(b.nation));
  const hard = subjects[0], easy = subjects[subjects.length - 1];
  return `<p>${T(`Em cada tema, quantos votos dos deputados seguiram o que o governo pediu, de ${d.years[0]} a ${d.years[1]}. O tema mais difícil foi ${tx(hard, "name")} (${pct(share(hard.nation), 0)}) e o mais fácil, ${tx(easy, "name")} (${pct(share(easy.nation), 0)}).`,
    `In each subject, how many of the deputies' votes followed what the government asked for, from ${d.years[0]} to ${d.years[1]}. The hardest subject was ${tx(hard, "name")} (${pct(share(hard.nation), 0)}) and the easiest, ${tx(easy, "name")} (${pct(share(easy.nation), 0)}).`)}</p>
    <div class="tbl-x gv-grid"><table><tr><th>${T("Tema", "Subject")}</th><th class="num">${T("Câmara", "Chamber")}</th>${parties.map((p) => `<th class="num">${esc(partyName(p))}</th>`).join("")}</tr>
      ${subjects.map((s) => `<tr><td>${esc(tx(s, "name"))}</td><td class="num ${tone(share(s.nation))}"><b>${pct(share(s.nation), 0)}</b></td>${parties.map((p) => { const x = s.party[p] ? share(s.party[p]) : null; return `<td class="num ${tone(x)}">${x == null ? "–" : pct(x, 0)}</td>`; }).join("")}</tr>`).join("")}</table></div>
    <h4>${T("Como ler", "How to read it")}</h4>
    <p>${T("Conta só votações disputadas do plenário da Câmara, em que o lado perdedor teve ao menos 10%. Um projeto pode ter mais de um tema. O número diz se o partido votou com o governo, não se era a favor ou contra o tema.",
    "It counts only contested roll calls on the Chamber's floor, in which the losing side had at least 10%. A bill can have more than one subject. The figure says whether the party voted with the government, not whether it was for or against the subject.")}</p>
    <p><b>${T("Mostra a relação com o governo de 2023 a 2026. Não prevê os votos com o próximo governo.", "It shows the relation with the government of 2023 to 2026. It does not predict votes with the next one.")}</b> ${
    T(`Um traço indica menos de ${int(d.listed)} votos no tema.`, `A dash means fewer than ${int(d.listed)} votes in the subject.`)}</p>
    ${links(link("congress", T("Ver o Congresso de 2027", "See the Congress of 2027")), link("amendments", T("Ver as emendas parlamentares", "See budget amendments")))}`;
}

// --- budget amendments ---------------------------------------------------------------------------------------------------

const AMEND = {
  direct: ["Individual, direto ao caixa (“emenda Pix”)", "Individual, straight to the till", true], individual: ["Individual, com destino definido", "Individual, for a set purpose", true],
  state: ["Bancada do estado", "State delegation", true], committee: ["Comissão", "Committee", false],
};

export function amendmentsPage(d) {
  const y = String(d.subject_year), last = d.kinds[y], whole = (k) => sum(Object.values(d.kinds[k]).map((v) => v[0])), must = sum(Object.keys(AMEND).filter((k) => AMEND[k][2]).map((k) => last[k]?.[0] || 0));
  const top = d.subjects.filter((s) => s.money[0] >= 1e7), rest = d.subjects.length - top.length, all = sum(d.parties.map((p) => p[1]));
  return `<p>${T(`Emendas são a parte do orçamento que deputados e senadores destinam. Em ${y}, somaram ${money(whole(y))}, e ${pct(must / whole(y), 0)} desse valor o governo é obrigado a executar.`,
    `Amendments are the part of the budget that deputies and senators steer. In ${y} they added up to ${money(whole(y))}, and the government is obliged to carry out ${pct(must / whole(y), 0)} of it.`)}</p>
    <p>${T("Para o presidente, é o dinheiro que mais pesa na negociação com o Congresso: o governo escolhe o ritmo do pagamento, mas não pode deixar de pagar as obrigatórias sem um motivo técnico.",
    "For the president, it is the money that weighs most in dealing with Congress: the government sets the pace of payment, but cannot refuse the mandatory ones without a technical reason.")}</p>
    <h4>${T("Por tipo", "By kind")}</h4>
    ${table([T("Tipo", "Kind"), ...d.years], [...Object.keys(AMEND).map((k) => [`${T(...AMEND[k])}${AMEND[k][2] ? "" : ` <span class="gv-tag alone">${T("não obrigatória", "not mandatory")}</span>`}`, ...d.years.map((x) => (d.kinds[x][k] ? money(d.kinds[x][k][0]) : "–"))]),
      [`<b>${T("Total", "Total")}</b>`, ...d.years.map((x) => `<b>${money(whole(x))}</b>`)], [T("Já pago", "Paid so far"), ...d.years.map((x) => money(sum(Object.values(d.kinds[x]).map((v) => v[1]))))]])}
    <h4>${T(`Para onde vai, em ${y}`, `Where it goes, in ${y}`)}</h4>
    ${table([T("Área", "Area"), T("Reservado", "Committed"), T("Pago", "Paid")], top.map((s) => [esc(tx(s, "name")), money(s.money[0]), money(s.money[1])]))}
    ${rest ? `<p class="muted">${T(`Outras ${int(rest)} áreas têm menos de R$ 10 milhões cada. “Encargos especiais” são as emendas direto ao caixa das prefeituras e dos estados.`, `Another ${int(rest)} areas have under R$10 million each. “Transfers with no set purpose” are the amendments paid straight to town halls and states.`)}</p>` : ""}
    <h4>${T(`Emendas individuais por partido, de ${d.party_years[0]} a ${d.party_years[1]}`, `Individual amendments by party, ${d.party_years[0]} to ${d.party_years[1]}`)}</h4>
    ${table([T("Partido", "Party"), T("Reservado", "Committed"), T("Parte", "Share"), T("Pago", "Paid")], d.parties.filter((p) => p[1]).map(([p, c, paid]) => [p == null ? T("sem partido identificado", "party not identified") : esc(partyName(p)), money(c), pct(c / all), pct(paid / c, 0)]))}
    <p>${T("Cada parlamentar tem uma cota igual à dos colegas da mesma casa, então o valor acompanha o tamanho da bancada, não a proximidade com o governo. O partido é o último que o autor teve no período.",
    "Every member has the same quota as colleagues in the same house, so the amount follows the size of the party, not how close it is to the government. The party is the last one the author had in the period.")}</p>
    <p class="muted">${T("Reservado é o valor empenhado. Pago conta só o próprio ano: restos pagos em anos seguintes ficam fora.", "Committed is money set aside by contract. Paid counts only the same year: what is paid in later years is left out.")}</p>
    ${links(link("acts", T("Ver medidas provisórias e vetos", "See provisional measures and vetoes")), link("ministries", T("Ver os ministérios", "See the ministries")))}`;
}
