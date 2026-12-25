// Almanac pages about federal money, exports, poverty, mining and defence. Each takes {title, h2, nation: nation.json's nation, states: states.json}
// and returns HTML; pedia.js lists them.
import { compact, esc, fixed, int, money, pct, usd } from "../format.js";
import { T } from "../i18n.js";
import { fiscalReturn } from "./fiscal.js";

const table = (heads, rows) => `<div class="tbl-x"><table><tr>${heads.map((h) => `<td><b>${h}</b></td>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table></div>`;
const down = (states, of) => states.filter((s) => of(s) != null).sort((x, y) => of(y) - of(x));

export function fiscalPage({ title, h2, nation: n, states }) {
  const f = n?.fiscal, back = (v) => T(`R$\u00a0${fixed(v, 2)}`, `R$${fixed(v, 2)}`);
  if (f?.received == null) return h2("l-federal_money", "🏛️", title);
  return `${h2("l-federal_money", "🏛️", title)}
    <p>${T(`Mostra quanto cada estado paga em tributos federais e quanto recebe de volta em dinheiro. Em ${f.year}, os brasileiros pagaram ${money(f.paid)}; ${money(f.received)} voltaram.`,
      `It shows how much each state pays in federal taxes and how much comes back in cash. In ${f.year}, Brazilians paid ${money(f.paid)}; ${money(f.received)} came back.`)}</p>
    ${table([T("Estado", "State"), T("Recebeu", "Received"), T("Pagou", "Paid"), T("Volta por R$ 1", "Back per R$1")],
      [[`<b>${T("Brasil", "Brazil")}</b>`, money(f.received), money(f.paid), back(fiscalReturn(f))], ...down(states, (s) => fiscalReturn(s.fiscal)).map((s) => [esc(s.name), money(s.fiscal.received), money(s.fiscal.paid), back(fiscalReturn(s.fiscal))])])}
    <h4>${T("O que entra na conta", "What is counted")}</h4>
    <p>${T(`Repasses às prefeituras e aos governos estaduais, Bolsa Família (${f.year}) e benefícios do INSS (${f.inss_year}, o último ano publicado por município). O INSS é a maior parte: ${pct(f.inss_paid / f.received, 0)}.`,
      `Payments to town halls and state governments, Bolsa Família (${f.year}) and INSS benefits (${f.inss_year}, the last year published by municipality). INSS is the largest part: ${pct(f.inss_paid / f.received, 0)}.`)}</p>
    <p>${T("Ficam fora os salários, as compras e as obras da própria União, os juros da dívida, os incentivos fiscais e o Fundo Constitucional, que paga a segurança e parte da saúde e da educação do Distrito Federal.",
      "Left out are the federal government's own salaries, purchases and works, interest on the debt, tax breaks, and the Constitutional Fund, which pays for the Federal District's police and part of its health and schools.")}</p>
    <h4>${T("Por que não é uma conta de quem sustenta quem", "Why it does not say who supports whom")}</h4>
    <p>${T("O tributo conta onde é pago, em geral a sede da empresa. O imposto de um produto vendido no Pará por uma empresa de São Paulo aparece em São Paulo. No Distrito Federal estão bancos públicos e outros órgãos que pagam pelo país inteiro. A direção é real: estados mais pobres recebem mais do que pagam. O tamanho exato, não.",
      "Tax counts where it is paid, usually the company's head office. The tax on goods sold in Pará by a São Paulo company shows up in São Paulo. The Federal District is home to state-owned banks and other bodies that pay for the whole country. The direction is real: poorer states receive more than they pay. The exact size is not.")}</p>`;
}

export function exportsPage({ title, h2, nation: n, states }) {
  const x = n?.exports;
  if (x?.exports == null) return h2("l-exports", "🚢", title);
  return `${h2("l-exports", "🚢", title)}
    <p>${T(`Em ${x.year}, o Brasil exportou ${usd(x.exports)}. O painel de cada lugar mostra os cinco produtos que ele mais vende e os cinco maiores destinos.`,
      `In ${x.year}, Brazil exported ${usd(x.exports)}. Each place's panel shows the five products it sells most and its five largest destinations.`)}</p>
    ${table([T("Estado", "State"), T("Exportou", "Exported"), T("Parte do Brasil", "Share of Brazil")], down(states, (s) => s.exports?.exports).slice(0, 10).map((s) => [esc(s.name), usd(s.exports.exports), pct(s.exports.exports / x.exports)]))}
    <h4>${T("Como ler", "How to read it")}</h4>
    <p>${T("O valor, em dólares, conta no município da empresa que assina a exportação, e não onde o produto foi colhido ou fabricado. Soja de Mato Grosso vendida por uma empresa de Paranaguá aparece em Paranaguá. O petróleo do mar aparece na sede de quem o vende, quase sempre o Rio de Janeiro. Por isso o total de um estado aqui pode ser diferente do que o governo publica por estado, que segue a origem do produto.",
      "The value, in US dollars, counts in the municipality of the company that signs the export, not where the goods were grown or made. Soybeans from Mato Grosso sold by a company in Paranaguá show up in Paranaguá. Offshore oil shows up at the seller's head office, nearly always Rio de Janeiro. So a state's total here can differ from the one the government publishes by state, which follows where the goods came from.")}</p>
    <p class="muted">${T("Fonte: MDIC, Comex Stat.", "Source: MDIC, Comex Stat.")}</p>`;
}

export function povertyPage({ title, h2, nation: n, states }) {
  const p = n?.poverty, part = (o, k) => o[k] / o.income_base, of = (s) => (s.poverty?.poor == null ? null : part(s.poverty, "poor"));
  if (p?.poor == null) return h2("l-poverty", "🥣", title);
  const list = down(states, of), row = (name, o) => [name, pct(part(o, "poor")), pct(part(o, "very_poor")), fixed(o.gini, 3)];
  return `${h2("l-poverty", "🥣", title)}
    <p>${T(`No Censo 2022, ${compact(p.poor)} de pessoas viviam em casas com até meio salário mínimo por pessoa (R$ 606 por mês), e ${compact(p.very_poor)} com até um quarto (R$ 303). As duas contas incluem quem não tinha renda.`,
      `In the 2022 census, ${compact(p.poor)} people lived in homes with up to half a minimum wage per person (R$606 a month), and ${compact(p.very_poor)} with up to a quarter (R$303). Both counts include those with no income.`)}</p>
    ${table([T("Estado", "State"), T("Até ½ salário", "Up to ½ wage"), T("Até ¼", "Up to ¼"), "Gini"], [row(`<b>${T("Brasil", "Brazil")}</b>`, p), ...list.map((s) => row(esc(s.name), s.poverty))])}
    <h4>${T("Como ler", "How to read it")}</h4>
    <p>${T("Meio salário mínimo por pessoa é o limite para entrar no Cadastro Único dos programas sociais. O Brasil não tem uma linha oficial de pobreza, e outras linhas dão outros números. A renda é a declarada num só mês e não desconta o custo de vida.",
      "Half a minimum wage per person is the limit for joining the federal register for social programmes. Brazil has no official poverty line, and other lines give other numbers. Income is what people declared for a single month and does not allow for the cost of living.")}</p>
    <p>${T("O índice de Gini vai de 0, todos com a mesma renda, a 1, uma só pessoa com tudo. O IBGE só o publica para o Brasil e os estados, por isso cidades e municípios não o mostram.",
      "The Gini index goes from 0, everyone with the same income, to 1, one person with all of it. IBGE publishes it only for Brazil and the states, so cities and municipalities do not show it.")}</p>`;
}

export function miningPage({ title, h2, nation: n, states }) {
  const m = n?.mining;
  if (m?.royalties == null) return h2("l-royalties", "⛏️", title);
  return `${h2("l-royalties", "⛏️", title)}
    <p>${T(`As mineradoras pagaram ${money(m.royalties)} de royalties (CFEM) em ${m.year}. O dinheiro se divide entre o município, o estado e a União, e a maior parte fica no município da mina.`,
      `Mining companies paid ${money(m.royalties)} in royalties (CFEM) in ${m.year}. The money is shared by the municipality, the state and the federal government, and most stays in the mine's municipality.`)}</p>
    <p>${T(`Nas imagens de satélite de ${m.area_year}, o garimpo ocupa ${int(m.garimpo_ha)} hectares e as minas industriais ${int(m.mined_ha)}. O garimpo inclui o legal e o ilegal: a imagem não distingue.`,
      `In ${m.area_year} satellite images, garimpos take up ${int(m.garimpo_ha)} hectares and industrial mines ${int(m.mined_ha)}. Garimpo, small-scale and mostly for gold, includes legal and illegal sites: the image cannot tell them apart.`)}</p>
    ${table([T("Estado", "State"), T("Royalties", "Royalties"), T("Garimpo", "Garimpo")], down(states, (s) => s.mining?.royalties).slice(0, 10).map((s) => [esc(s.name), money(s.mining.royalties), `${int(s.mining.garimpo_ha)} ha`]))}
    <h4>${T("Como ler", "How to read it")}</h4>
    <p>${T("O royalty mede o valor do que se extrai e declara, por isso o garimpo quase não aparece nele. Petróleo e gás pagam outros royalties e não entram. Quem não aparece na lista da ANM não pagou nada no ano.",
      "The royalty measures the value of what is extracted and declared, so garimpos hardly appear in it. Oil and gas pay other royalties and are not included. A place missing from ANM's list paid nothing in the year.")}</p>
    <p class="muted">${T("Fontes: ANM, CFEM; MapBiomas, Coleção 11.", "Sources: ANM, CFEM; MapBiomas, Collection 11.")}</p>`;
}

export function defencePage({ title, h2, nation: n, states }) {
  const d = n?.defence;
  if (d?.border == null) return h2("l-defence", "🛡️", title);
  return `${h2("l-defence", "🛡️", title)}
    <p>${T(`A faixa de fronteira vai até 150 km da divisa com outros países. ${int(d.border)} municípios têm terras nela, ${int(d.border_line)} encostam na divisa e ${int(d.twin)} são cidades gêmeas, que formam uma área só com a cidade do outro lado.`,
      `The border strip goes 150 km in from the line with other countries. ${int(d.border)} municipalities have land in it, ${int(d.border_line)} touch the line and ${int(d.twin)} are twin cities, which form a single town with the one on the other side.`)}</p>
    ${table([T("Estado", "State"), T("Na faixa", "In the strip"), T("Cidades gêmeas", "Twin cities"), T("Unidades na lista", "Units on the list")], down(states, (s) => s.defence?.border || null).map((s) => [esc(s.name), T(`${int(s.defence.border)} de ${int(s.defence.munis)}`, `${int(s.defence.border)} of ${int(s.defence.munis)}`), int(s.defence.twin), int(s.defence.units)]))}
    <h4>${T("O que muda na faixa", "What changes inside the strip")}</h4>
    <p>${T("A Constituição a considera fundamental para a defesa (art. 20, § 2º). Pela Lei 6.634, de 1979, só com aval federal se pode ali vender terras a estrangeiros, abrir estradas ou explorar minas. Quem dá o parecer é o Conselho de Defesa Nacional, presidido pelo presidente da República.",
      "The Constitution treats it as fundamental to defence (art. 20, § 2). Under Law 6,634 of 1979, selling land to foreigners, opening roads or working mines there takes federal consent. The opinion comes from the National Defence Council, chaired by the president.")}</p>
    <h4>${T("A lista de unidades militares é parcial", "The list of military units is partial")}</h4>
    <p>${T(`São ${int(d.units)} unidades da Marinha, do Exército e da Aeronáutica que participavam de um programa social do Ministério da Defesa em ${d.list_year}. Não achamos lista oficial completa, nem lista de postos de fronteira. Um lugar sem unidade no mapa pode ter quartel.`,
      `It has the ${int(d.units)} units of the Navy, Army and Air Force that took part in a social programme of the Ministry of Defence in ${d.list_year}. We found no complete official list, nor one of border posts. A place with no unit on the map may have a barracks.`)}</p>
    <p class="muted">${T("Fontes: IBGE, Faixa de Fronteira 2024; Ministério da Defesa.", "Sources: IBGE, border strip 2024; Ministry of Defence.")}</p>`;
}
