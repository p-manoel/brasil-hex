// Who a president, a governor or a mayor has to negotiate with: seats by party in Congress, the state assembly and the city council, and how
// deputies and senators voted against what the government of 2023 to 2026 asked for. The panels hold slots that mountPower() fills when
// congress.json and votes-<uf>.json arrive. Every party gets the same tones, words and order (by size). Shapes: docs/DATA_CONTRACTS.md.
import { andList, esc, int, pct } from "../format.js";
import { T, tx } from "../i18n.js";
import { day } from "../ext/events/lib.js";
import { statRow } from "./infoPanel.js";
import { hasMayor } from "./election.js";

const SPELLING = { pcdob: "PCdoB", "pc do b": "PCdoB" }; // the 2024 and the 2026 files write it differently
export const partyName = (p) => (p == null ? T("sem partido", "no party") : SPELLING[p.toLowerCase()] || p);
const seats = (n) => T(`${int(n)} ${n === 1 ? "cadeira" : "cadeiras"}`, `${int(n)} ${n === 1 ? "seat" : "seats"}`);
const note = (text) => (text ? `<p class="stat-note">${esc(text)}</p>` : "");
const plain = (label, value, aside = "") => `<div class="stat-row"><span class="sl">${esc(label)}</span><span><b>${esc(value)}</b>${aside ? `<span class="cmp">${esc(aside)}</span>` : ""}</span></div>`;
const share = (p) => (p[1] ? p[0] / p[1] : null);
const total = (rows) => rows.reduce((n, r) => n + r[1], 0);
/** More than half of `n` seats. */
export const half = (n) => Math.floor(n / 2) + 1;

/** [[party, …]] → [[name, seats]], most seats first, then by name. */
export function bySize(parties) {
  const m = new Map();
  for (const p of parties) m.set(partyName(p), (m.get(partyName(p)) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}

/** One bar of seats, biggest party on the left. rows: [[name, seats]]; marks: seat counts to draw a line at; own: a party to outline. */
export function seatBar(rows, { marks = [], own = null, label = "" } = {}) {
  const all = total(rows), at = (n) => `${((n / all) * 100).toFixed(2)}%`;
  const said = rows.map(([p, n]) => `${partyName(p)} ${n}`).join(", ");
  let from = 0;
  const fits = (name, n) => { // the name is written only where a side panel has room for it and no line crosses it
    const wide = (name.length * 7 + 4) / 336, mid = (from + n / 2) / all;
    from += n;
    return wide <= n / all && !marks.some((m) => Math.abs(m / all - mid) < wide / 2 + 0.005);
  };
  return `<div class="pw-bar${marks.length ? " marked" : ""}" role="img" aria-label="${esc(`${label ? `${label}: ` : ""}${said}`)}"><div class="pw-seats">${
    rows.map(([p, n]) => `<i${partyName(p) === own ? ' class="own"' : ""} style="flex:${n}" title="${esc(`${partyName(p)}: ${seats(n)}`)}">${fits(partyName(p), n) ? `<span>${esc(partyName(p))}</span>` : ""}</i>`).join("")}</div>${
    marks.map((n) => `<b style="left:${at(n)}"><span>${int(n)}</span></b>`).join("")}</div>`;
}
const partyList = (rows, own = null) => `<p class="pw-list">${rows.map(([p, n]) => `<span${partyName(p) === own ? ' class="own"' : ""}>${esc(partyName(p))} <b>${int(n)}</b></span>`).join("")}</p>`;
const bySizeNote = () => T("Os partidos estão em ordem de tamanho, não de aliança.", "Parties are in order of size, not of alliance.");

// --- the state ------------------------------------------------------------------------------------------------------

/** rows: [[party, seats]] elected in 2026; own: the governor's party. */
export function assemblyHtml(rows, own) {
  const all = total(rows), name = partyName(own), mine = rows.find((r) => partyName(r[0]) === name)?.[1] || 0;
  return `${plain(T(`Partido de quem governa: ${name}`, `Party of the governor: ${name}`), T(`${int(mine)} de ${int(all)} cadeiras`, `${int(mine)} of ${int(all)} seats`), pct(mine / all, 0))}${
    seatBar(rows, { marks: [half(all)], own: name, label: T("Cadeiras por partido", "Seats by party") })}${partyList(rows, name)}${
    note(T(`A linha marca ${half(all)} cadeiras, mais da metade. ${bySizeNote()}`, `The line marks ${half(all)} seats, more than half. ${bySizeNote()}`))}${
    note(T("Deputados eleitos em outubro de 2026, com o partido daquele dia. O número não diz quem apoia o governo: deputados de outros partidos também podem apoiar.",
      "Deputies elected in October 2026, with their party on that day. The figure does not say who supports the government: deputies of other parties may support it too."))}`;
}

/** s: congress.json states[uf]. */
export function delegationHtml(s, checked) {
  const n = total(s.camara), unsure = s.senado.filter((x) => x[3]);
  return `<p class="stat-note"><b>${T(`${n} deputados federais`, `${n} federal deputies`)}</b></p>${partyList(s.camara)}
    <p class="stat-note" style="margin-top:8px"><b>${T("3 senadores", "3 senators")}</b></p>${
    s.senado.map(([name, p, until, open]) => `<div class="stat-row"><span class="sl">${esc(name)}${open ? " *" : ""} <span class="cmp">${esc(partyName(p))}</span></span><span class="cmp">${T(`até ${until}`, `until ${until}`)}</span></div>`).join("")}${
    note(unsure.length ? T(`* Eleito, mas a Justiça Eleitoral ainda não tinha decidido sobre a candidatura em ${day(checked)}.`, `* Elected, but the electoral court had not yet decided on the candidacy on ${day(checked)}.`) : "")}${
    note(T("Quem ocupa as cadeiras a partir de 1º de fevereiro de 2027, com o partido do dia da eleição.", "Who holds the seats from 1 February 2027, with the party of election day."))}`;
}

const contestedRule = () => T("Votação disputada é aquela em que o lado perdedor teve ao menos 10% dos votos sim e não. As quase unânimes escondem as diferenças.",
  "A contested roll call is one in which the losing side had at least 10% of the yes and no votes. Near-unanimous ones hide the differences.");
const notNext = () => T("Mostra a relação com o governo de 2023 a 2026. Não prevê como o Congresso de 2027 vai votar com o próximo governo.",
  "It shows the relation with the government of 2023 to 2026. It does not predict how the Congress of 2027 will vote with the next government.");

/** v: congress.json votes; uf: the state. */
export function alignmentHtml(v, uf, poll = null) {
  const c = v.camara, s = v.senado, mine = c.uf[uf], sen = s.uf[uf];
  return `${poll ? `${statRow("l-approval", "👍", T("Aprovação do governo", "Approval of the government"), poll.states[uf] / 100, poll.nation[0] / 100, (x) => pct(x, 0), null)}${
    note(T(`Pesquisa ${poll.poll} de ${day(poll.start)} a ${day(poll.end)}, com margem de ${poll.margin[0]} a ${poll.margin[1]} pontos. Não é um dado oficial.`,
      `${poll.poll} poll of ${day(poll.start)} to ${day(poll.end)}, with a margin of ${poll.margin[0]} to ${poll.margin[1]} points. It is not an official figure.`))}` : ""}${
    statRow("l-gov_votes", "•", T("Deputados, votações disputadas", "Deputies, contested roll calls"), share(mine.contested), share(c.nation.contested.count), pct, null)}${
    statRow("l-gov_votes", "•", T("Deputados, todas as votações", "Deputies, all roll calls"), share(mine.all), share(c.nation.all.count), pct, null)}${
    note(T(`Parcela dos votos iguais ao que o governo pediu, em ${int(c.nation.all.votes)} votações do plenário da Câmara, ${int(c.nation.contested.votes)} delas disputadas. Faltas não contam.`,
      `Share of votes that matched what the government asked for, in ${int(c.nation.all.votes)} roll calls on the Chamber's floor, ${int(c.nation.contested.votes)} of them contested. Absences are not counted.`))}${
    statRow("l-gov_votes", "•", T("Senadores, votações disputadas", "Senators, contested roll calls"), share(sen.contested), share(s.nation.contested.count), pct, null)}${
    note(T(`São só ${int(sen.contested[1])} votos de senadores do estado, em ${int(s.nation.contested.votes)} votações disputadas: poucos votos mudam o número. Em todas as ${int(s.nation.all.votes)} votações: ${pct(share(sen.all))}.`,
      `Only ${int(sen.contested[1])} votes by the state's senators, in ${int(s.nation.contested.votes)} contested roll calls: a few votes change the figure. In all ${int(s.nation.all.votes)} roll calls: ${pct(share(sen.all))}.`))}${
    note(contestedRule())}${note(notNext())}`;
}

// --- the city council ------------------------------------------------------------------------------------------------

/** m: an entry of votes-<uf>.json munis; place: named when the panel is about more than one municipality. */
export function councilHtml(m, geoid) {
  if (!hasMayor(geoid)) return note(geoid === "5300108" ? T("Brasília não tem Câmara Municipal. Quem faz as leis é a Câmara Legislativa, no painel do Distrito Federal.", "Brasília has no city council. Its laws are made by the Legislative Chamber, in the panel of the Federal District.")
    : T("Fernando de Noronha é um distrito do estado de Pernambuco e não elege vereadores.", "Fernando de Noronha is a district of the state of Pernambuco and elects no councillors."));
  const c = m?.council;
  if (!c || c.elected.length < 2) return plain(T("Cadeiras por partido", "Seats by party"), T("sem dados", "no data")) + note(T("O arquivo do TSE não traz a composição desta câmara.", "The electoral court's file does not give the make-up of this council."));
  const rows = bySize(c.elected.map((e) => e[1])), all = c.elected.length, won = m.mayor?.votes.find((v) => v[3]);
  const own = won ? partyName(won[1]) : null, mine = rows.find((r) => r[0] === own)?.[1] || 0;
  return `${won ? plain(T(`Partido da prefeitura: ${own}`, `Party of the mayor: ${own}`), T(`${int(mine)} de ${int(all)} cadeiras`, `${int(mine)} of ${int(all)} seats`), pct(mine / all, 0))
    : plain(T("Partido da prefeitura", "Party of the mayor"), T("sem dados", "no data"))}${
    seatBar(rows, { marks: [half(all)], own, label: T("Cadeiras por partido", "Seats by party") })}${partyList(rows, own)}${
    note(T(`A linha marca ${half(all)} cadeiras, mais da metade. ${bySizeNote()}`, `The line marks ${half(all)} seats, more than half. ${bySizeNote()}`))}${
    note(T("Partido do dia da eleição, em 2024 ou em eleição posterior. Muitos vereadores trocam de partido durante o mandato.", "Party on election day, in 2024 or in a later election. Many councillors change party during the term."))}`;
}

// --- the country -----------------------------------------------------------------------------------------------------

const HOUSE = { camara: () => T("Câmara dos Deputados", "Chamber of Deputies"), senado: () => T("Senado", "Senate") };
const houseBar = (d, h) => `<p class="pw-house"><b>${HOUSE[h]()}</b> · ${seats(total(d.seats[h]))}</p>${seatBar(d.seats[h], { marks: Object.values(d.majorities).map((m) => m[h === "camara" ? 0 : 1]), label: HOUSE[h]() })}`;

/** The two houses in short, for the panel of "Brazil in 2027". */
export function nationHtml(d) {
  const [top, next] = d.seats.camara, m = d.majorities;
  return `${houseBar(d, "camara")}${partyList(d.seats.camara)}${houseBar(d, "senado")}${partyList(d.seats.senado)}${
    note(T(`As linhas marcam mais da metade, três quintos (para mudar a Constituição) e dois terços. ${bySizeNote()}`, `The lines mark more than half, three fifths (to change the Constitution) and two thirds. ${bySizeNote()}`))}${
    note(T(`Nenhum partido tem maioria sozinho: os dois maiores na Câmara, ${partyName(top[0])} e ${partyName(next[0])}, têm ${top[1]} e ${next[1]} das ${m.absolute[0]} cadeiras que formam a maioria.`,
      `No party has a majority alone: the two biggest in the Chamber, ${partyName(top[0])} and ${partyName(next[0])}, have ${top[1]} and ${next[1]} of the ${m.absolute[0]} seats that make a majority.`))}
    <p class="pw-links"><button type="button" class="yr-more" data-almanac="congress">${T("Ver o Congresso de 2027", "See the Congress of 2027")}</button>
    <button type="button" class="yr-more" data-almanac="bills">${T("Ver projetos prontos para votar", "See bills ready to be voted")}</button>
    <button type="button" class="yr-more" data-almanac="powers">${T("Ver os poderes do presidente", "See the president's powers")}</button>
    <button type="button" class="yr-more" data-almanac="ministries">${T("Ver os ministérios", "See the ministries")}</button></p>`;
}

const cell = (p) => `<td class="num">${p ? pct(share(p)) : "–"}</td>`;
/** The Almanac page. d: congress.json; congress: nation.json's, for the votes; name(uf) → the state's name. */
export function congressPage(d, congress, name) {
  const v = d.votes, m = d.majorities, sen = new Map(d.seats.senado.map(([p, n]) => [partyName(p), n])), dep = new Map(d.seats.camara.map(([p, n]) => [partyName(p), n]));
  const cast = new Map((congress?.fed || []).map(([p, , n]) => [partyName(p), n])), allCast = [...cast.values()].reduce((a, b) => a + b, 0);
  const parties = [...new Set([...dep.keys(), ...sen.keys()])];
  const byShare = (rows) => rows.sort((a, b) => share(b[1].contested) - share(a[1].contested));
  const open = Object.entries(d.states).flatMap(([uf, s]) => s.senado.filter((x) => x[3]).map((x) => `${x[0]} (${partyName(x[1])}, ${uf})`));
  const a = Object.entries(d.assemblies).sort((x, y) => share(y[1]) - share(x[1])), over = a.filter(([, x]) => x[0] >= half(x[1])).length, c = d.councils;
  const said = ([uf, x]) => T(`${name(uf)} (${x[0]} de ${x[1]})`, `${name(uf)} (${x[0]} of ${x[1]})`);
  const need = (label, [x, y], what) => `<tr><td>${label}</td><td class="num">${int(x)}</td><td class="num">${int(y)}</td><td>${what}</td></tr>`;
  return `<p>${T("Quem ocupa as cadeiras a partir de 1º de fevereiro de 2027: os 513 deputados e 54 senadores eleitos em 2026, mais 27 senadores com mandato até 2031.",
    "Who holds the seats from 1 February 2027: the 513 deputies and 54 senators elected in 2026, plus 27 senators whose terms run to 2031.")}</p>
    ${houseBar(d, "camara")}${houseBar(d, "senado")}
    <p class="muted">${T("As linhas marcam as três maiorias da tabela abaixo.", "The lines mark the three majorities in the table below.")} ${bySizeNote()}</p>
    <h4>${T("Quantos votos cada coisa exige", "How many votes each thing needs")}</h4>
    <table><tr><th>${T("Maioria", "Majority")}</th><th class="num">${T("Câmara", "Chamber")}</th><th class="num">${T("Senado", "Senate")}</th><th>${T("Para quê", "What for")}</th></tr>
      ${need(T("Absoluta", "Absolute"), m.absolute, T("Aprovar lei complementar e derrubar veto do presidente. É também a presença mínima para votar qualquer lei.", "Pass a complementary law and overturn a presidential veto. It is also the attendance needed to vote on any law."))}
      ${need(T("Três quintos", "Three fifths"), m.three_fifths, T("Mudar a Constituição, em dois turnos em cada casa.", "Change the Constitution, in two rounds in each house."))}
      ${need(T("Dois terços", "Two thirds"), m.two_thirds, T("Processo de impeachment: a Câmara autoriza e o Senado condena.", "Impeachment: the Chamber authorises it and the Senate convicts."))}</table>
    <p>${T("Uma lei comum passa com mais da metade de quem estiver presente.", "An ordinary law passes with more than half of those present.")}</p>
    <h4>${T("Cadeiras por partido", "Seats by party")}</h4>
    <table><tr><th>${T("Partido", "Party")}</th><th class="num">${T("Deputados", "Deputies")}</th><th class="num">${T("Votos para deputado", "Votes for deputy")}</th><th class="num">${T("Senadores", "Senators")}</th></tr>
      ${parties.map((p) => `<tr><td>${esc(p)}</td><td class="num">${int(dep.get(p) || 0)}</td><td class="num">${cast.has(p) ? pct(cast.get(p) / allCast) : "–"}</td><td class="num">${int(sen.get(p) || 0)}</td></tr>`).join("")}</table>
    <p>${T("O partido é o do dia da eleição; o dos 27 senadores que continuam é o de dezembro de 2026. Trocas depois disso não aparecem. Partidos em federação atuam juntos, mas aparecem separados.",
    "The party is that of election day; for the 27 senators who stay, that of December 2026. Later changes are not shown. Parties in a federation act together but are listed apart.")}
      ${T("Três senadores eleitos governadores em 2026 (Amazonas, Minas Gerais e Paraná) já dão lugar aos suplentes. Um ministro também cede a cadeira ao suplente e pode voltar: trocas futuras não aparecem.",
    "Three senators elected governor in 2026 (Amazonas, Minas Gerais and Paraná) are already replaced by their substitutes. A minister also gives up the seat to a substitute and may come back: future changes are not shown.")}</p>
    ${open.length ? `<p>${esc(T(`Cadeira em disputa: ${andList(open)}. Em ${day(d.checked)}, a Justiça Eleitoral ainda não tinha decidido sobre a candidatura.`, `Seat under dispute: ${andList(open)}. On ${day(d.checked)} the electoral court had not yet decided on the candidacy.`))}</p>` : ""}
    <h4>${T("Como votaram com o governo, de 2023 a 2026", "How they voted with the government, 2023 to 2026")}</h4>
    <p>${T(`Quando o líder do governo pede voto sim ou não, dá para contar quantos deputados votaram como ele pediu: ${pct(share(v.camara.nation.all.count))} dos votos em ${int(v.camara.nation.all.votes)} votações do plenário da Câmara. Nas ${int(v.camara.nation.contested.votes)} disputadas, ${pct(share(v.camara.nation.contested.count))}.`,
    `When the government's leader asks for a yes or a no, one can count how many deputies voted as asked: ${pct(share(v.camara.nation.all.count))} of the votes in ${int(v.camara.nation.all.votes)} roll calls on the Chamber's floor. In the ${int(v.camara.nation.contested.votes)} contested ones, ${pct(share(v.camara.nation.contested.count))}.`)}
      ${contestedRule()} ${T("Abstenção e obstrução contam como voto diferente do pedido; faltas não contam.", "Abstaining and obstructing count as a vote other than the one asked for; absences are not counted.")}</p>
    <p><b>${notNext()}</b></p>
    <table><tr><th>${T("Ano", "Year")}</th><th class="num">${T("Votações", "Roll calls")}</th><th class="num">${T("Disputadas", "Contested")}</th><th class="num">${T("Todas", "All")}</th></tr>
      ${Object.entries(v.camara.years).map(([y, x]) => `<tr><td>${y}</td><td class="num">${int(x.all.votes)}</td>${cell(x.contested.count)}${cell(x.all.count)}</tr>`).join("")}</table>
    <div class="pw-two"><table><tr><th>${T("Partido", "Party")}</th><th class="num">${T("Disputadas", "Contested")}</th><th class="num">${T("Todas", "All")}</th></tr>
      ${byShare(Object.entries(v.camara.party)).map(([p, x]) => `<tr><td>${esc(p)}</td>${cell(x.contested)}${cell(x.all)}</tr>`).join("")}</table>
    <table><tr><th>${T("Estado", "State")}</th><th class="num">${T("Disputadas", "Contested")}</th><th class="num">${T("Todas", "All")}</th></tr>
      ${byShare(Object.entries(v.camara.uf)).map(([uf, x]) => `<tr><td>${esc(name(uf))}</td>${cell(x.contested)}${cell(x.all)}</tr>`).join("")}</table></div>
    <p>${T(`O partido e o estado são os do deputado no dia de cada votação. Partidos com menos de ${int(d.listed)} votos contados entram no total e não na lista.`, `Party and state are the deputy's on the day of each roll call. Parties with fewer than ${int(d.listed)} counted votes are in the total and not in the list.`)}
      ${T(`No Senado, foram só ${int(v.senado.nation.all.votes)} votações com pedido do governo: ${pct(share(v.senado.nation.all.count))} dos votos seguiram o pedido, e ${pct(share(v.senado.nation.contested.count))} nas ${int(v.senado.nation.contested.votes)} disputadas. São poucas para comparar partidos.`,
    `In the Senate there were only ${int(v.senado.nation.all.votes)} roll calls with a request by the government: ${pct(share(v.senado.nation.all.count))} of votes followed it, and ${pct(share(v.senado.nation.contested.count))} in the ${int(v.senado.nation.contested.votes)} contested ones. That is too few to compare parties.`)}
      ${T("Votações secretas e as que terminam sem registro de nomes ficam fora.", "Secret ballots and votes taken without recording names are left out.")}</p>
    <h4>${T("Governadores e assembleias", "Governors and state assemblies")}</h4>
    <p>${esc(over ? T(`O partido de quem governa tem mais da metade das cadeiras em ${over} dos 27 estados.`, `The governor's party has more than half of the seats in ${over} of the 27 states.`)
    : T("Em nenhum dos 27 estados o partido de quem governa tem, sozinho, mais da metade das cadeiras.", "In none of the 27 states does the governor's party alone have more than half of the seats."))}
      ${esc(T(`As maiores parcelas: ${a.slice(0, 3).map(said).join(", ")}. As menores: ${a.slice(-3).reverse().map(said).join(", ")}.`, `Largest shares: ${a.slice(0, 3).map(said).join(", ")}. Smallest: ${a.slice(-3).reverse().map(said).join(", ")}.`))}</p>
    <h4>${T("Prefeituras e câmaras municipais", "Mayors and city councils")}</h4>
    <p>${T(`Nos ${int(c.both)} municípios com os dois dados, o partido da prefeitura tem mais da metade da câmara em ${int(c.majority)} e nenhuma cadeira em ${int(c.none)}. Na metade dos municípios, tem até ${pct(c.median, 0)} das cadeiras.`,
    `In the ${int(c.both)} municipalities with both figures, the mayor's party has more than half of the council in ${int(c.majority)} and no seat in ${int(c.none)}. In half of the municipalities it has up to ${pct(c.median, 0)} of the seats.`)}
      ${T("O arquivo do TSE não traz a câmara de alguns municípios: o painel deles mostra “sem dados”.", "The electoral court's file lacks the council of some municipalities: their panels show “no data”.")}</p>`;
}

const NEEDS = {
  simple: (m) => T(`mais da metade dos presentes, com ao menos ${m.absolute[0]} deputados e ${m.absolute[1]} senadores na sessão`, `more than half of those present, with at least ${m.absolute[0]} deputies and ${m.absolute[1]} senators attending`),
  absolute: (m) => T(`${m.absolute[0]} deputados e ${m.absolute[1]} senadores`, `${m.absolute[0]} deputies and ${m.absolute[1]} senators`),
  three_fifths: (m) => T(`${m.three_fifths[0]} deputados e ${m.three_fifths[1]} senadores, em dois turnos`, `${m.three_fifths[0]} deputies and ${m.three_fifths[1]} senators, in two rounds`),
};
const KINDS = {
  PEC: ["proposta de emenda à Constituição", "constitutional amendment", "three_fifths"], PLP: ["projeto de lei complementar", "complementary bill", "absolute"],
  PL: ["projeto de lei", "bill", "simple"], PDL: ["projeto de decreto legislativo", "legislative decree", "simple"],
};
const PASSED = { camara: ["Já aprovado pela Câmara", "Already passed by the Chamber"], senado: ["Já aprovado pelo Senado", "Already passed by the Senate"], both: ["Passou pelas duas casas e voltou com mudanças", "Passed by both houses and came back with changes"] };

/** The Almanac page. d: bills.json. */
export function billsPage(d) {
  const kinds = Object.keys(KINDS).filter((k) => d.bills.some((b) => b.kind === k));
  return `<p>${T(`${d.bills.length} propostas prontas para ir a voto no plenário da Câmara ou do Senado em ${day(d.day)}, por tema. A lista muda toda semana.`,
    `${d.bills.length} proposals ready for a floor vote in the Chamber or the Senate on ${day(d.day)}, by theme. The list changes every week.`)}</p>
    <p>${T("<b>Uma regra escolhe o que está pronto para votar, não o que é mais famoso.</b> Projetos conhecidos que ainda estão em comissão não aparecem. Os resumos dizem o que o texto faz, não se ele é bom.",
    "<b>A rule picks what is ready to be voted, not what is most famous.</b> Well-known bills still in committee are not here. The summaries say what the text does, not whether it is good.")}
      ${T("Projetos da Câmara apresentados antes de fevereiro de 2015 ficam fora, porque o regimento manda arquivar os mais antigos no fim desta legislatura, em 31 de janeiro de 2027.",
    "Chamber bills presented before February 2015 are left out, because the house rules shelve the oldest ones when this legislature ends, on 31 January 2027.")}
      ${T("Os resumos do Senado seguem o texto original, que as comissões podem ter mudado.", "The Senate summaries follow the original text, which committees may have changed.")}</p>
    <table><tr><th>${T("Sigla", "Code")}</th><th>${T("O que é", "What it is")}</th><th>${T("Para passar", "To pass")}</th></tr>
      ${kinds.map((k) => `<tr><td>${k}</td><td>${T(...KINDS[k])}</td><td>${NEEDS[KINDS[k][2]](d.majorities)}</td></tr>`).join("")}</table>
    ${d.groups.map((g) => {
      const rows = d.bills.filter((b) => b.group === g.id);
      return rows.length ? `<h3 class="grp">${esc(tx(g, "name"))}</h3>${rows.map((b) => {
        const code = `${b.kind} ${b.number}/${b.year}`;
        return `<div class="pw-bill"><p>${esc(tx(b, "name"))}</p><p class="muted">${[b.url ? `<a href="${esc(b.url)}" target="_blank" rel="noopener">${code}</a>` : code,
          T(`no plenário ${b.house === "camara" ? "da Câmara" : "do Senado"}`, `on the floor of the ${b.house === "camara" ? "Chamber" : "Senate"}`), b.passed && T(...PASSED[b.passed]),
          T(`último passo em ${day(b.last)}`, `last step on ${day(b.last)}`)].filter(Boolean).join(" · ")}</p></div>`;
      }).join("")}` : "";
    }).join("")}`;
}

// --- slots -----------------------------------------------------------------------------------------------------------

const TITLES = {
  assembly: (at) => (at === "DF" ? T("Câmara Legislativa", "Legislative Chamber") : T("Assembleia Legislativa", "State assembly")),
  delegation: () => T("Deputados e senadores de 2027", "Deputies and senators of 2027"),
  alignment: () => T("Relação com o governo federal", "Relation with the federal government"),
  council: (at) => (at ? T(`Câmara Municipal de ${at}`, `City council of ${at}`) : T("Câmara Municipal", "City council")),
  nation: () => T("Congresso de 2027", "Congress of 2027"),
};
/** A panel section that mountPower() fills. `at`: the state's abbreviation (assembly) or the municipality to name (council). */
export const powerSection = (id, at = "") => ({ title: TITLES[id](at), html: `<div data-power="${id}"></div>` });
const FILES = { assembly: "votes", council: "votes", delegation: "congress", alignment: "congress", nation: "congress" };

/** Fills every slot inside `root`. at: {uf, governor} of a state, {uf, id} of a (main) municipality, or {}; openAlmanac(page) for the links. */
export function mountPower(root, at, loadData, openAlmanac = null) {
  if (!root || !loadData) return;
  for (const kind of ["votes", "congress"]) {
    const slots = [...root.querySelectorAll("[data-power]")].filter((s) => FILES[s.dataset.power] === kind);
    if (!slots.length) continue;
    const load = () => {
      slots.forEach((s) => (s.innerHTML = note(T("Carregando…", "Loading…"))));
      Promise.resolve(loadData(kind === "votes" ? `votes-${at.uf.toLowerCase()}` : "congress")).then((d) => {
        if (!d) throw new Error(kind);
        for (const s of slots) {
          if (!s.isConnected) continue;
          const id = s.dataset.power;
          s.innerHTML = id === "assembly" ? assemblyHtml(d.state.loc_parties.filter((x) => x[2]).map((x) => [x[0], x[2]]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)), at.governor)
            : id === "council" ? councilHtml(d.munis[at.id], String(at.id)) : id === "delegation" ? delegationHtml(d.states[at.uf], d.checked) : id === "alignment" ? alignmentHtml(d.votes, at.uf, d.approval) : nationHtml(d);
          s.querySelectorAll("[data-almanac]").forEach((b) => (openAlmanac ? (b.onclick = () => openAlmanac(b.dataset.almanac)) : b.remove()));
        }
      }).catch(() => slots.forEach((s) => {
        if (!s.isConnected) return;
        s.innerHTML = `<p class="stat-note" role="alert">${T("Não foi possível carregar.", "Could not load.")} <button type="button" class="yr-more" data-again>${T("Tentar de novo", "Try again")}</button></p>`;
        s.querySelector("[data-again]").onclick = load;
      }));
    };
    load();
  }
}
