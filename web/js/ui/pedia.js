// The Almanac: what every number means and exactly where it comes from.
import { andList, dollars, esc, fixed, int, money, pct } from "../format.js";
import { STATE_TAXES, OWN_TAXES, federalName, ownTotal, taxName } from "./taxes.js";
import { GRADES, SECTORS, monthName, signedInt } from "./cash.js";
import { parseHex, luminance } from "../color.js";
import { icon, glyph } from "./icon.js";
import { formatLensNumber } from "./lenses.js";
import { creditHtml } from "../app/help.js";
import { T, tx } from "../i18n.js";
import { billsPage, congressPage } from "./power.js";
import { actsPage, amendmentsPage, lawsPage, ministriesPage, positionsPage, powersPage } from "./government.js";
import { payrollPage } from "./payroll.js";
import { spendingPage } from "./spending.js";
import { auditPage } from "./audit.js";
import { defencePage, everydayPage, exportsPage, fiscalPage, miningPage, povertyPage, socialPage } from "./almanacPages.js";
import { day } from "../ext/events/lib.js";

const COVER_ICON = { rainforest: "l-natural", woodland: "l-natural", cropland: "l-farmland" };
// Glyph colour that reads on a resource medallion (dark on light faces such as nuclear yellow or silver).
const inkOn = (hex) => {
  try { return /^#[0-9a-f]{6}$/i.test(hex || "") && luminance(parseHex(hex)) > 0.4 ? "#1c1710" : "#f8f0d8"; } catch { return "#f8f0d8"; }
};
const CATEGORY = { energy: () => T("Energia", "Energy"), mineral: () => T("Minerais e petróleo", "Minerals and oil"), agri: () => T("Agropecuária", "Farming") };
const CLASS = { bonus: () => T("básico", "basic"), luxury: () => T("de alto valor", "high value"), strategic: () => T("estratégico", "strategic") };

/** data: {world, nation, munis, lenses, w, states, loadSources() → Promise<list>, resources() → resources.json or null} */
export function initPedia(data) {
  const modal = document.getElementById("pedia");
  const card = modal.querySelector(".modal-card");
  const nav = document.getElementById("pedia-nav");
  const body = document.getElementById("pedia-body");
  let sources = null; // loaded when the Almanac first opens
  const srcName = (id) => tx(sources?.find((s) => s.id === id), "title") || "";
  let outlook = null; // outlook.json, loaded when its page first opens
  let stateGov = null; // state_gov.json, loaded when its page first opens
  let asked = null; // the cases that a panel or a mark on the map opened the Points of attention page for
  const power = {}; // the files of the pages in FILE, each loaded when its page first opens
  const events = {}; // the files of the event layers, loaded when their page first opens
  let restoreFocus = null;

  const h2 = (ic, fb, text) => `<h2>${icon(ic, fb, { size: 24 })}<span>${esc(text)}</span></h2>`;
  const km2 = 541.27;
  const failed = new Set(); // the pages whose file did not arrive
  const loading = (name) => (failed.has(name) ? `<p role="alert">${T("Não foi possível carregar.", "Could not load.")} <button type="button" class="yr-more" data-page="${name}">${T("Tentar de novo", "Try again")}</button></p>`
    : `<p class="muted">${T("Carregando…", "Loading…")}</p>`);
  const FILE = { congress: "congress", bills: "bills", spending: "spending", payroll: "payroll", audit: "audit", powers: "powers", laws: "powers", ministries: "ministries", acts: "acts", positions: "positions", amendments: "amendments" }; // page → file
  const loadPower = (name) => {
    const file = FILE[name];
    if (power[file] || !data.loadData) return;
    const draw = () => { if (page === name) body.innerHTML = pages[name][1](pages[name][0]); };
    failed.delete(name);
    draw();
    data.loadData(file).then((d) => { if (!d) throw new Error(file); power[file] = d; draw(); }).catch(() => { failed.add(name); draw(); });
  };
  const fromFile = (name, ic, fb, html) => (title) => `${h2(ic, fb, title)}${power[FILE[name]] ? html(power[FILE[name]]) : loading(name)}`;

  const pages = {
    about: [T("Sobre o mapa", "About this map"), (title) => `
      ${h2("pedia", "📖", title)}
      ${T(`<p>Este é o Brasil real, desenhado como o tabuleiro de um jogo de estratégia. Nada é inventado: cada hexágono, cidade e
      número vem de dados públicos, listados em <i>Fontes</i>. Quando um dado não existe, o mapa mostra “sem dados”, nunca zero.</p>
      <h4>Como é feito</h4>
      <p>O país é projetado em área igual (Lambert azimutal) e dividido em ${data.world.grid.cols}×${data.world.grid.rows} hexágonos de
      25 km entre lados opostos, cerca de ${int(km2)} km² cada. Um hexágono guarda a parte de cada município que cai dentro dele,
      e as lentes combinam os municípios por essas partes.</p>
      <p><b>Cidades</b> são as aglomerações do estudo Regiões de Influência das Cidades (IBGE): uma cidade pode reunir vários
      municípios, e seus números somam todos eles. <b>Municípios</b> também abrem sozinhos: aproxime o mapa e clique num
      hexágono, ou busque pelo nome.</p>
      <h4>Controles</h4>
      <p>Arraste ou use as setas / WASD para mover · role, use +/– ou clique duas vezes para aproximar · clique numa cidade, num
      município ou num estado para abrir · / ou ⌘K busca · L troca a lente · R mostra ou esconde recursos · ? mostra os atalhos · Esc fecha.</p>
      <p>A barra de endereço sempre guarda um link para o que você está vendo. Use <i>Compartilhar</i> para copiar o link ou baixar uma imagem.</p>`,
    `<p>This is the real Brazil, drawn like the board of a strategy game. Nothing is invented: every hex, city and number comes
      from public data, listed under <i>Sources</i>. Where a figure does not exist, the map says “no data”, never zero.</p>
      <h4>How it's built</h4>
      <p>The country is drawn on an equal-area projection (Lambert azimuthal) and cut into ${data.world.grid.cols}×${data.world.grid.rows}
      hexes, 25 km from side to side, about ${int(km2)} km² each. A hex keeps the share of every municipality that falls inside it, and
      the lenses combine municipalities by those shares.</p>
      <p><b>Cities</b> are the urban areas of IBGE's study of the regions cities serve: one city can join several municipalities, and
      its numbers add up all of them. <b>Municipalities</b> open on their own too: zoom in and click a hex, or search by name.</p>
      <h4>Controls</h4>
      <p>Drag or arrow keys / WASD to pan · scroll, +/– or double-click to zoom · click a city, a municipality or a state to open it ·
      / or ⌘K to search · L to cycle lenses · R to show or hide resources · ? for all shortcuts · Esc to close.</p>
      <p>The address bar always holds a link to what you're looking at. Use <i>Share</i> to copy it or to download a picture.</p>`)}
      <h4>${T("Crédito", "Credit")}</h4><p>${creditHtml()}</p>`],
    powers: [T("Poderes do presidente", "The president's powers"), fromFile("powers", "l-president", "🖋️", powersPage)],
    ministries: [T("Ministérios e orçamento", "Ministries and budget"), fromFile("ministries", "i-public_admin", "🏛️", ministriesPage)],
    laws: [T("Leis que o governo segue", "Laws the government follows"), fromFile("laws", "l-governor", "⚖️", lawsPage)],
    acts: [T("Medidas provisórias e vetos", "Provisional measures and vetoes"), fromFile("acts", "l-deputies", "📜", actsPage)],
    positions: [T("Como cada partido vota", "How each party votes"), fromFile("positions", "l-gov_votes", "🤝", positionsPage)],
    amendments: [T("Emendas parlamentares", "Budget amendments"), fromFile("amendments", "l-amendments", "💰", amendmentsPage)],
    yields: [T("Rendimentos", "Yields"), (title) => `
      ${h2("y-production", "⚙️", title)}
      <p>${T(`Seis medidas reais resumem cada lugar. Produção e Cultura contam <i>moradores</i> que trabalham em certas atividades, onde moram.
      Alimento e Ouro são dinheiro produzido num ano. <b>Ouro é o PIB</b>.`,
      `Six real measures sum up each place. Production and Culture count <i>residents</i> who work in certain industries, where they live.
      Food and Gold are money produced in a year. <b>Gold is GDP</b>.`)}</p>
      <table>${data.nation.yields.map((y) => `<tr><td class="ic" style="color:${esc(y.color)}">${glyph(y, 26)}</td><td><b style="color:${esc(y.color)}">${esc(tx(y, "label"))}${y.key === "gold" ? ` (${T("PIB", "GDP")})` : ""}</b><br>${esc(tx(y, "description"))}${
        y.year ? ` <span class="muted">${y.year}</span>` : ""}</td></tr>`).join("")}</table>
      <h4>${T("PIB não é renda", "GDP is not income")}</h4>
      <p>${T(`O PIB conta onde a produção é registrada: uma refinaria, uma usina ou grandes fazendas podem dar a um município pequeno um PIB
      enorme sem que os moradores vejam esse dinheiro. Por isso comparamos o PIB com a renda declarada no Censo. Quando o PIB é pelo
      menos o dobro do que a renda faria esperar (na proporção do país), o painel mostra um aviso ao lado do Ouro com a atividade que mais pesa.`,
      `GDP counts where output is booked: a refinery, a dam or very large farms can give a small municipality a huge GDP without residents
      seeing that money. So we compare GDP with the income reported in the census. When GDP is at least twice what income would suggest
      (at the national proportion), the panel shows a note beside Gold with the activity that weighs most.`)}</p>`],
    states: [T("Estados", "States"), (title) => `
      ${h2("terrain", "🗺️", title)}
      <p>${T(`No mapa afastado, clique na terra para abrir o estado; de perto, use a busca ou o botão do estado no painel do município. Os
      números são do estado inteiro (${esc(tx(data.nation, "vintage"))}), não a soma das cidades do mapa, então o campo também conta.`,
      `On the far view, click land to open its state; close up, use the search or the state button in a municipality's panel. The numbers are
      for the whole state (${esc(tx(data.nation, "vintage"))}), not the sum of the mapped cities, so rural areas count too.`)}</p>
      <p>${T("<b>Posições</b> (“3º de 27”) comparam os 26 estados e o Distrito Federal; 1 é o maior.", "<b>Ranks</b> (“#3 of 27”) compare the 26 states and the Federal District; 1 is the largest.")}</p>
      <p>${T("Cidades que cruzam divisas (Brasília, Teresina, Juazeiro–Petrolina…) aparecem em cada estado que tocam, com os números da cidade inteira.",
        "Cities that cross state lines (Brasília, Teresina, Juazeiro–Petrolina…) are listed under every state they touch, with whole-city numbers.")}</p>`],
    safety: [T("Segurança", "Safety"), (title) => {
      const many = data.states.filter((s) => s.safety?.undetermined_deaths >= s.safety?.violent_deaths / 2).map((s) => s.name);
      return `
      ${h2("l-violent_deaths", "🕯️", title)}
      <h4>${T("O que entra", "What is counted")}</h4>
      <p>${T(`<b>Mortes violentas</b> soma as vítimas de homicídio, feminicídio, latrocínio e lesão corporal seguida de morte registradas pelas
      polícias em cada município. <b>Tentativas de homicídio</b> ficam à parte, porque cada estado as registra de um jeito. As taxas são a média
      anual de 2023 a 2025 por 100 mil moradores do Censo 2022. Onde há menos de 10 casos em três anos, o painel avisa e não compara com o Brasil.`,
      `<b>Violent deaths</b> adds up the victims of homicide, femicide, and robbery or assault ending in death recorded by the police in each
      municipality. <b>Attempted homicides</b> are kept apart, because each state records them differently. Rates are the yearly average of 2023 to
      2025 per 100,000 residents in the 2022 census. With fewer than 10 cases in three years, the panel says so and does not compare with Brazil.`)}</p>
      <h4>${T("Intenção indeterminada", "Undetermined intent")}</h4>
      <p>${T(`São mortes por causa externa em que a saúde não soube dizer se foi acidente, suicídio ou agressão, contadas onde a pessoa morava.
      Parte pode ser homicídio. Elas passam da metade das mortes violentas em ${esc(andList(many))}: nesses estados, uma taxa baixa de mortes
      violentas pode refletir registro incompleto.`,
      `These are deaths from external causes where the health service could not tell accident, suicide or assault, counted where the person lived.
      Some may be homicides. They exceed half the number of violent deaths in ${esc(andList(many))}: in those states, a low violent death rate may
      reflect incomplete records.`)}</p>
      <h4>${T("Mortes no trânsito", "Traffic deaths")}</h4>
      <p>${T(`São as mortes em acidentes de transporte registradas pela saúde (SIM) de 2023 a 2025, contadas onde a vítima morava, e não onde foi o
      acidente. Por isso não mostram quais estradas são perigosas. Quase todas são no trânsito; as poucas em barcos e aviões também entram. A taxa e o
      aviso de poucos casos seguem a mesma regra das mortes violentas.`,
      `These are the deaths in transport accidents recorded by the health service (SIM) from 2023 to 2025, counted where the victim lived, not where the
      accident was. So they do not show which roads are dangerous. Nearly all are road deaths; the few by boat and plane are included. The rate and
      the note about few cases follow the same rule as violent deaths.`)}</p>
      <p>${T(`<b>Onde há muitas mortes de intenção indeterminada, o número pode ser baixo demais</b>, porque parte delas pode ser de trânsito. No município de São Paulo,
      o SIM traz cerca de 500 mortes por ano, perto da metade do que o próprio estado conta pelo lugar da morte. Nesses lugares, uma taxa baixa não
      quer dizer trânsito mais seguro.`,
      `<b>Where many deaths are of undetermined intent, the number may be far too low</b>, because some of them may be traffic deaths. In the municipality of São
      Paulo, SIM has about 500 deaths a year, close to half of what the state itself counts by place of death. In such places a low rate does not mean
      safer traffic.`)}</p>
      <h4>${T("Só por estado", "By state only")}</h4>
      <p>${T(`Roubo de veículo, roubo de carga, estupro e mortes causadas por policiais são publicados por estado, sem o município, e aparecem só no
      painel do estado. Estupro é muito subnotificado: uma taxa maior pode indicar que mais vítimas conseguem registrar.`,
      `Vehicle robbery, cargo robbery, rape and killings by the police are published by state, without the municipality, and appear only in the
      state panel. Rape is heavily under-reported: a higher rate can mean that more victims manage to report it.`)}</p>
      <h4>${T("O que falta", "What is missing")}</h4>
      <p>${T(`Assalto na rua, roubo a casa e agressão sem morte não estão no mapa: a base nacional não traz esses crimes, e os números que alguns
      estados publicam não são comparáveis entre si.`,
      `Street robbery, home robbery and non-fatal assault are not on the map: the national database does not include them, and the figures some
      states publish cannot be compared with one another.`)}</p>`;
    }],
    schools: [T("Escolas", "Schools"), (title) => `
      ${h2("l-ideb", "🏫", title)}
      <h4>${T("O que é o Ideb", "What the Ideb is")}</h4>
      <p>${T(`O Ideb vai de 0 a 10 e é publicado pelo INEP a cada dois anos. Ele multiplica duas coisas: quanto os alunos acertam nas provas de
      português e matemática do Saeb e a parcela que passa de ano. O mapa usa as notas de 2025 das escolas públicas, em três etapas: anos
      iniciais (1º ao 5º), anos finais (6º ao 9º) e ensino médio. A lente mostra os anos iniciais.`,
      `The Ideb runs from 0 to 10 and INEP publishes it every two years. It multiplies two things: how well pupils do in the Saeb Portuguese and
      mathematics tests, and the share who pass the year. The map uses the 2025 scores of public schools at three stages: years 1 to 5, years 6 to 9
      and secondary school. The lens shows years 1 to 5.`)}</p>
      <h4>${T("Como ler", "How to read it")}</h4>
      <p>${T(`Compare lugares dentro da mesma etapa: as notas caem do primeiro ciclo ao ensino médio em todo o país. As notas do Brasil e dos estados
      são as do INEP; no ensino médio, a do estado é a da rede estadual. Cidades com vários municípios e hexágonos mostram uma média ponderada
      pela população, que é uma aproximação. Escolas particulares ficam de fora.`,
      `Compare places within the same stage: scores fall from the first years to secondary school across the country. Scores for Brazil and the states
      are INEP's; for secondary school, the state's is that of state-run schools. Cities of several municipalities and hexes show a
      population-weighted mean, which is an approximation. Private schools are left out.`)}</p>
      <h4>${T("Crianças alfabetizadas", "Children who can read")}</h4>
      <p>${T(`É a porcentagem de alunos do 2º ano que leem e escrevem no nível esperado, no Indicador Criança Alfabetizada de 2025 (INEP): 743 pontos ou
      mais na escala do Saeb. <b>O número de um município conta só as escolas municipais; o dos estados e do Brasil junta as estaduais e as
      municipais.</b> Por isso, não compare um município direto com o estado ou o país. Cidades com vários municípios e hexágonos mostram a média
      ponderada pela população, uma aproximação.`,
      `This is the percentage of second-year pupils who read and write at the expected level in the 2025 Literate Child Indicator (INEP): 743 points or
      more on the Saeb scale. <b>A municipality's figure counts municipal schools only; those of the states and Brazil join state-run and municipal
      schools.</b> So do not compare a municipality directly with its state or the country. Cities of several municipalities and hexes show the
      population-weighted mean, an approximation.`)}</p>
      <p>${T(`A meta para 2030 é passar de 80%. Quem já começou com 80% ou mais tem de continuar acima disso. “Sem dados” quer dizer que o lugar não
      participou ou testou menos de 70% dos alunos. O Distrito Federal só tem resultado como estado, e algumas metas não foram publicadas.`,
      `The goal for 2030 is to be above 80%. Places that started at 80% or more have to stay above it. “No data” means that the place did not take part or
      tested fewer than 70% of its pupils. The Federal District has a result only as a state, and some goals were not published.`)}</p>`],
    services: [T("Água, escolas e regras", "Water, schools and rules"), (title) => {
      const s = data.nation.nation?.services, st = data.states.filter((x) => x.services), top = (k) => [...st].filter((x) => x.services[k] != null).sort((x, y) => y.services[k] - x.services[k]);
      const range = (k) => { const l = top(k); return l.length ? T(` Vai de ${pct(l.at(-1).services[k], 0)} (${esc(l.at(-1).name)}) a ${pct(l[0].services[k], 0)} (${esc(l[0].name)}).`, ` It runs from ${pct(l.at(-1).services[k], 0)} (${esc(l.at(-1).name)}) to ${pct(l[0].services[k], 0)} (${esc(l[0].name)}).`) : ""; };
      return `
      ${h2("i-water", "🚰", title)}
      <h4>${T("Água e esgoto", "Water and sewage")}</h4>
      <p>${T(`Empresas e prefeituras declaram os números ao Ministério das Cidades (Sinisa 2026, ano de 2025).${s ? ` O país perde <b>${pct(s.water_lost)}</b> da água que produz e trata <b>${pct(s.sewage_treated)}</b> do esgoto.` : ""}
      Os totais do Brasil e dos estados são os do ministério.`,
      `Companies and city halls declare the figures to the Ministry of Cities (Sinisa 2026, year 2025).${s ? ` The country loses <b>${pct(s.water_lost)}</b> of the water it produces and treats <b>${pct(s.sewage_treated)}</b> of the sewage.` : ""}
      The totals of Brazil and the states are the ministry's.`)}</p>
      <p>${T(`<b>Sem número utilizável não é zero.</b> Alguns lugares não responderam; outros mandaram números impossíveis: perda abaixo de 5% ou acima de 90%, mais de 800 litros por morador por dia, esgoto tratado acima de 120%.
      Belo Horizonte está entre eles. Zero de esgoto tratado aparece onde a prefeitura declarou não ter rede pública.`,
      `<b>No usable figure is not zero.</b> Some places did not answer; others sent impossible figures: a loss under 5% or over 90%, more than 800 litres per resident a day, sewage treated above 120%.
      Belo Horizonte is one of them. Zero sewage treated appears where the city hall declared that it has no public network.`)}</p>
      <p>${T(`<b>Quem vende água parece não perder.</b> A conta do ministério divide a perda por toda a água produzida, até a vendida aos vizinhos. Suzano vende 95% e perderia só 1%. Por isso, onde mais de 20% é vendida, o mapa não mostra a perda.
      Abaixo disso o número fica um pouco baixo: São Paulo vende 15,5% da água e publica 28,3%; da água que ficou na cidade, a perda foi de 33,4%.`,
      `<b>Places that sell water seem to lose none.</b> The ministry divides the loss by all the water produced, even what is sold to neighbours. Suzano sells 95% and would lose only 1%. So where over 20% is sold, the map shows no loss.
      Below that the figure is a little low: São Paulo sells 15.5% of its water and publishes 28.3%; of the water that stayed in the city, 33.4% was lost.`)}</p>
      <p>${T(`<b>Por que o esgoto tratado passa de 100%:</b> a conta compara o esgoto tratado com a água consumida, e a rede também recebe chuva e água de poço. A cor do mapa para em 100%.`,
      `<b>Why sewage treated passes 100%:</b> it compares the sewage treated with the water consumed, and sewers also take in rain and well water. The map's colour stops at 100%.`)}</p>
      <p>${T(`<b>Dois números de rede de esgoto.</b> O do Censo 2022 é a resposta do morador e inclui fossa ligada à rede e rede de chuva. O do Sinisa é o registro da empresa, em 2025. Não some nem compare os dois.`,
      `<b>Two sewer network figures.</b> The 2022 census has the resident's answer, which includes septic tanks linked to the network and storm drains. Sinisa has the company's records, in 2025. Do not add or compare the two.`)}</p>
      <h4>${T("Escolas", "Schools")}</h4>
      <p>${T(`O Censo Escolar 2025 conta matrículas onde fica a escola.${s ? ` Nas públicas, <b>${pct(s.full_time)}</b> são de tempo integral: 7 horas por dia ou mais.${range("full_time")}` : ""} O que falta em cada escola é o que ela
      mesma declarou, e a régua é baixa: poço conta como água, fossa conta como esgoto.`,
      `The 2025 School Census counts enrolments where the school is.${s ? ` In public schools, <b>${pct(s.full_time)}</b> are full-time: 7 hours a day or more.${range("full_time")}` : ""} What each school lacks is what it declared
      itself, and the bar is low: a well counts as water, a septic tank as sewage.`)}</p>
      <p>${T(`A creche tem dois números. Um é de 2022 e diz quantas crianças de 0 a 3 anos estavam na creche, onde moram. O outro é de 2025 e conta matrículas, públicas e privadas, onde fica a creche. Em São Paulo, a maior parte das
      vagas pagas pela prefeitura fica em creches conveniadas, que contam como privadas.`,
      `Nursery has two figures. One is from 2022 and says how many children aged 0 to 3 were in nursery, where they live. The other is from 2025 and counts enrolments, public and private, where the nursery is. In São Paulo, most of the
      places the city pays for are in partner nurseries, which count as private.`)}</p>
      <h4>${T("Favelas e celular", "Favelas and mobile phones")}</h4>
      <p>${T(`O IBGE mapeou favelas e comunidades urbanas em 656 municípios, com 16,4 milhões de moradores em 2022. Nos outros, não mapeou nenhuma.${s ? ` O 4G chega a <b>${pct(s.net_4g)}</b> dos moradores e o 5G a <b>${pct(s.net_5g)}</b>.${range("net_5g")}` : ""}
      É a previsão de um modelo da Anatel para pelo menos uma operadora: não mede o sinal dentro de casa nem a velocidade.`,
      `IBGE mapped favelas and urban communities in 656 municipalities, with 16.4 million residents in 2022. In the others it mapped none.${s ? ` 4G reaches <b>${pct(s.net_4g)}</b> of residents and 5G <b>${pct(s.net_5g)}</b>.${range("net_5g")}` : ""}
      It is the prediction of an Anatel model for at least one operator: it does not measure the signal indoors or the speed.`)}</p>
      <h4>${T("Regras da prefeitura", "Rules of the city hall")}</h4>
      <p>${T(`São doze perguntas da pesquisa Munic 2025, do IBGE, respondidas pela própria prefeitura: se há plano diretor, cobrança pelo lixo, defesa civil e assim por diante. Ter a regra não quer dizer que ela funcione. Uma cidade de vários
      municípios mostra as respostas do principal; o estado mostra a parcela das prefeituras que disse sim.`,
      `These are twelve questions from IBGE's Munic 2025 survey, answered by the city hall itself: whether there is a master plan, a rubbish charge, civil defence and so on. Having a rule does not mean that it works. A city of several
      municipalities shows its main one's answers; a state shows the share of city halls that said yes.`)}</p>`;
    }],
    health: [T("Saúde", "Health"), (title) => {
      const h = data.nation.nation?.health, d = h?.dengue || {}, deaths = data.munis?.cols?.infant_deaths;
      const few = deaths?.filter((n) => n != null && n < 10).length;
      const mi = (n) => fixed(n / 1e6, 1);
      return `
      ${h2("l-infant_mortality", "👶", title)}
      <h4>${T("Mortalidade infantil", "Infant mortality")}</h4>
      <p>${T(`Conta quantas crianças morreram antes de completar 1 ano a cada mil nascidas vivas, somando 2023 a 2025. As mortes vêm do SIM e os
      nascimentos do Sinasc, do Ministério da Saúde, sempre pelo município em que a família morava, e não pelo do hospital.`,
      `It counts how many children died before turning one for every 1,000 born alive, adding up 2023 to 2025. Deaths come from SIM and births from Sinasc,
      both of the Ministry of Health, always by the municipality where the family lived, not the hospital's.`)}${h?.births > 0 && h.infant_deaths != null ? ` ${T(
      `No Brasil foram ${int(h.infant_deaths)} mortes em ${int(h.births)} nascimentos: ${fixed(h.infant_deaths / h.births * 1000, 1)} por mil.`,
      `In Brazil there were ${int(h.infant_deaths)} deaths in ${int(h.births)} births: ${fixed(h.infant_deaths / h.births * 1000, 1)} per 1,000.`)}` : ""}</p>
      <p>${few ? T(`Em ${int(few)} municípios houve menos de 10 mortes nos três anos. Ali um só caso muda muito a taxa: o painel avisa e não compara com o Brasil. `,
      `In ${int(few)} municipalities there were fewer than 10 deaths in the three years. There a single case changes the rate a lot: the panel says so and does not compare with Brazil. `) : ""}${
      T("Mortes e nascimentos que não foram registrados ficam de fora.", "Deaths and births that were not registered are missing.")}</p>
      <h4>${T("Médicos", "Doctors")}</h4>
      <p>${T(`São os médicos registrados no CNES em novembro de 2026, da rede pública e da privada, a cada mil moradores do Censo 2022. Contam no município
      em que atendem, mas cada médico conta em <b>um só lugar</b>. Quem trabalha em dois municípios aparece em apenas um deles, por isso cidades pequenas
      atendidas por médicos de fora ficam com um número baixo demais. Onde não há nenhum registro, aparece “sem dados”, e não zero.`,
      `These are the doctors registered in CNES in November 2026, in public and private care, per 1,000 residents of the 2022 census. They count in the
      municipality where they practise, but each doctor counts in <b>one place only</b>. Someone who works in two municipalities appears in just one of
      them, so small towns served by doctors from elsewhere come out too low. Where there is no record at all, it reads “no data”, not zero.`)}</p>
      <h4>${T("Dengue", "Dengue")}</h4>
      <p>${T(`São os casos prováveis notificados ao Ministério da Saúde (Sinan), pelo município em que a pessoa morava. A lente mostra a média anual de 2024
      e 2025 por 100 mil moradores.`,
      `These are the probable cases reported to the Ministry of Health (Sinan), by the municipality where the person lived. The lens shows the yearly average
      of 2024 and 2025 per 100,000 residents.`)}${d[2024] > 0 && d[2025] != null ? ` ${T(
      `2024 teve a maior epidemia já registrada no país: ${mi(d[2024])} milhões de casos, contra ${mi(d[2025])} milhão em 2025. A média, portanto, não descreve um ano comum.`,
      `2024 had the largest epidemic ever recorded in the country: ${mi(d[2024])} million cases, against ${mi(d[2025])} million in 2025. So the average does not describe an ordinary year.`)}` : ""} ${
      T("Quem não procurou atendimento não aparece, e lugares que testam e notificam mais mostram mais casos.", "People who sought no care do not appear, and places that test and report more show more cases.")}</p>`;
    }],
    transfers: [T("Repasses", "Transfers"), (title) => {
      const n = data.nation.nation, t = n?.transfers;
      return `
      ${h2("l-transfers", "🏦", title)}
      <h4>FPM</h4>
      <p>${T(`O Fundo de Participação dos Municípios é uma parte dos impostos federais dividida entre os municípios. O mapa usa o valor repassado em 2025,
      publicado pelo Tesouro Nacional, já sem os 20% que vão para o Fundeb, dividido pelos moradores do Censo 2022.`,
      `The Municipal Participation Fund is a part of federal taxes shared among the municipalities. The map uses the amount paid in 2025, published by the
      National Treasury, after the 20% withheld for Fundeb, divided by the residents of the 2022 census.`)}${t?.fpm > 0 && n.population > 0 ? ` ${T(`No Brasil, a média foi de ${dollars(t.fpm / n.population)} por habitante.`, `Brazil's average was ${dollars(t.fpm / n.population)} per resident.`)}` : ""}</p>
      <p>${T(`A regra garante um mínimo a cada município, por isso os menores recebem mais por habitante. Um valor alto não é bom nem ruim: mostra o tamanho do
      lugar mais do que a gestão. O número não diz quanto a prefeitura arrecada sozinha.`,
      `The rule guarantees each municipality a minimum, so the smallest receive more per resident. A high amount is neither good nor bad: it reflects the size
      of the place more than how it is run. The figure does not say how much the town hall collects itself.`)}</p>
      <h4>Fundeb</h4>
      <p>${T(`É o fundo da educação básica pública, dividido conforme o número de matrículas. O mapa mostra tudo o que as prefeituras receberam do Fundeb em
      2025. Não é só dinheiro federal: cerca de metade vem de impostos estaduais, e a União completa com cerca de 22%. Os dois valores podem ser somados
      sem contar nada duas vezes.`,
      `This is the fund for public basic education, shared out by enrolment. The map shows everything the town halls received from Fundeb in 2025. It is not
      only federal money: about half comes from state taxes, and the federal government tops it up with about 22%. The two amounts can be added without
      counting anything twice.`)}</p>
      <p>${T(`Os números de um estado e do Brasil somam as prefeituras, e não incluem o dinheiro do governo estadual. Brasília aparece “sem dados” no Fundeb,
      porque o Distrito Federal recebe como estado, e Fernando de Noronha não tem nenhum dos dois.`,
      `The figures of a state and of Brazil add up the town halls and leave out the state government's money. Brasília reads “no data” for Fundeb, because the
      Federal District is paid as a state, and Fernando de Noronha has neither.`)}</p>`;
    }],
    taxes: [T("Impostos", "Taxes"), (title) => {
      const n = data.nation.nation, t = n?.taxes, m = t?.municipal, f = t?.federal;
      const line = (name, v) => `<tr><td>${esc(name)}</td><td>${money(v)}</td></tr>`;
      return `
      ${h2("l-federal_taxes", "🏛️", title)}
      <p>${T(`O mapa mostra o que foi de fato pago em 2025, por quem cobra: o governo do estado, a prefeitura e o governo federal. São três lentes, cada uma
      em reais por habitante do Censo 2022.`,
      `The map shows what was actually paid in 2025, by who collects it: the state government, the town hall and the federal government. There are three
      lenses, each in reais per resident of the 2022 census.`)}</p>
      ${t?.state && f?.parts && ownTotal(t) != null ? `<table>
        <tr><td colspan="2"><b>${T("Governos estaduais", "State governments")}</b></td></tr>${STATE_TAXES.map((k) => line(taxName(k), t.state[k])).join("")}
        <tr><td colspan="2"><b>${T("Prefeituras", "Town halls")}</b></td></tr>${OWN_TAXES.map((k) => line(taxName(k), m[k])).join("")}
        <tr><td colspan="2"><b>${T("Governo federal", "Federal government")}</b></td></tr>${Object.keys(f.parts).map((k) => line(federalName(k).replace(/^./, (c) => c.toUpperCase()), f.parts[k])).join("")}
        <tr><td><b>${T("Total federal", "Federal total")}</b></td><td><b>${money(f.total)}</b></td></tr></table>` : ""}
      <h4>${T("Impostos do estado", "State taxes")}</h4>
      <p>${T(`O ICMS incide sobre a venda de mercadorias, o IPVA sobre veículos e o ITCMD sobre heranças e doações. Quem arrecada é o governo do estado, e
      ninguém publica quanto veio de cada município. Por isso a lente do ICMS tem uma só cor em cada estado. Parte desse dinheiro volta às prefeituras depois,
      e esse repasse não é arrecadação delas.`,
      `ICMS is charged on the sale of goods, IPVA on vehicles and ITCMD on inheritances and gifts. The state government collects them, and nobody publishes
      how much came from each municipality. That is why the ICMS lens has a single colour in each state. Part of this money later goes back to the town
      halls, and that transfer is not their own revenue.`)}</p>
      <p>${T(`Alguns estados anotam como receita também o imposto que dispensaram por incentivo, e depois o descontam. O mapa usa o valor já descontado. Em
      Mato Grosso a diferença é a maior: R$ 41,2 bilhões anotados e R$ 26,0 bilhões pagos.`,
      `Some states also book as revenue the tax they waived as an incentive, and then take it out. The map uses the amount after that. Mato Grosso has the
      largest difference: R$ 41.2 billion booked and R$ 26.0 billion paid.`)}</p>
      <h4>${T("Impostos da prefeitura", "Town hall taxes")}</h4>
      <p>${T(`O IPTU incide sobre imóveis urbanos, o ISS sobre serviços e o ITBI sobre a venda de imóveis. Os valores vêm das contas que cada prefeitura
      entrega ao Tesouro Nacional.`,
      `IPTU is charged on urban property, ISS on services and ITBI on property sales. The amounts come from the accounts each town hall sends to the National
      Treasury.`)}${m?.covers ? ` ${T(`Das ${int(m.covers[1])}, ${int(m.covers[0])} têm contas de 2025 utilizáveis. As outras não entregaram ou erraram o preenchimento: aparecem “sem dados”, e não com zero, e ficam fora das somas.`,
      `Of the ${int(m.covers[1])}, ${int(m.covers[0])} have usable accounts for 2025. The others sent none or filled them in wrong: they read “no data”, not zero, and are left out of the totals.`)}` : ""}</p>
      <h4>${T("Tributos federais", "Federal taxes")}</h4>
      <p>${T(`Inclui os impostos, as contribuições e a previdência. A Receita Federal registra o pagamento onde ele foi feito, em geral a sede da empresa,
      e não onde ela produz ou vende. Brasília e São Paulo, com sedes de bancos e estatais, somam mais de 40% do total. Um valor alto não quer dizer que os
      moradores pagam mais.`,
      `It includes taxes, contributions and social security. Receita Federal records a payment where it was made, usually the company's head office, not
      where it produces or sells. Brasília and São Paulo, home to banks and state companies, make up more than 40% of the total. A high amount does not mean
      that residents pay more.`)}</p>
      <p>${T(`Pagamentos vindos do exterior (R$ 0,5 bilhão) ficam fora. Não some as três lentes para saber a carga de um lugar: cada uma conta em um endereço
      diferente.`,
      `Payments from abroad (R$ 0.5 billion) are left out. Do not add the three lenses to find a place's tax burden: each counts at a different address.`)}</p>`;
    }],
    cash: [T("Crédito, empregos e emendas", "Credit, jobs and amendments"), (title) => {
      const n = data.nation.nation, c = n?.credit, j = n?.jobs_balance, a = n?.amendments, st = data.states.filter((s) => s.credit?.grade);
      const debt = [...st].sort((x, y) => y.credit.debt - x.credit.debt), jobs = data.states.filter((s) => s.jobs_balance?.net != null).sort((x, y) => y.jobs_balance.net - x.jobs_balance.net);
      return `
      ${h2("l-credit", "🏅", title)}
      <h4>${T("Nota de crédito (Capag)", "Credit grade (Capag)")}</h4>
      <p>${T(`O Tesouro Nacional dá uma nota às contas de cada estado e prefeitura. Ela junta três contas: a dívida em relação à receita, quanto da receita já está
      comprometido com gastos correntes e quanto sobra em caixa. Vai de A+ a D. Com A ou B, a União pode ser fiadora de um empréstimo, e o juro cai. O mapa usa a
      prévia de setembro de 2026, sobre as contas de 2025; ela não obriga o Tesouro, que refaz a conta quando alguém pede o empréstimo.`,
      `The National Treasury grades the accounts of each state and town hall. The grade combines three figures: debt against revenue, how much of the revenue is
      already committed to current spending, and how much cash is left. It runs from A+ to D. With A or B, the federal government may back a loan, which lowers the
      interest. The map uses the preview of September 2026, on the 2025 accounts; it does not bind the Treasury, which works it out again when a loan is requested.`)}</p>
      ${c?.town_halls?.grades ? `<table><tr>${GRADES.map((g) => `<td><b>${g}</b></td>`).join("")}<td><b>${T("sem nota", "no grade")}</b></td></tr>
      <tr>${c.town_halls.grades.map((x) => `<td>${int(x)}</td>`).join("")}<td>${int(5569 - c.town_halls.grades.reduce((s, x) => s + x, 0))}</td></tr></table>
      <p class="muted">${T("Prefeituras por nota. Brasília não entra: tem a nota do Distrito Federal.", "Town halls by grade. Brasília is not counted: it has the Federal District's grade.")}</p>` : ""}
      <p>${T(`<b>Sem nota não é nota ruim</b>: quer dizer que as contas estão incompletas, erradas ou não foram entregues. Uma nota também não se soma nem se tira média. Por isso a de
      uma cidade de vários municípios é a do principal, com o nome dele, ao lado da dívida somada de todos.`,
      `<b>No grade is not a bad grade</b>: it means the accounts are incomplete, wrong or were not sent. A grade cannot be added up or averaged either. That is why a city of
      several municipalities shows its main one's, by name, next to the debt of all of them added up.`)}${debt.length ? ` ${T(
      `Entre os governos estaduais, ${esc(debt[0].name)} é o mais endividado: ${pct(debt[0].credit.debt)} da receita, nota ${debt[0].credit.grade}.`,
      `Among state governments, ${esc(debt[0].name)} has the most debt: ${pct(debt[0].credit.debt)} of revenue, grade ${debt[0].credit.grade}.`)}` : ""}</p>
      <h4>${T("Empregos criados e perdidos", "Jobs created and lost")}</h4>
      <p>${T(`São as admissões menos os desligamentos com carteira assinada em 12 meses, segundo o Novo Caged, no município do empregador. Não inclui quem trabalha sem carteira, por
      conta própria ou como servidor estatutário. Um número negativo é emprego perdido. Em cidades pequenas, uma só empresa muda tudo.`,
      `These are hirings minus separations under a formal contract over 12 months, from Novo Caged, in the employer's municipality. People who work without a contract, for
      themselves or as tenured civil servants are not included. A negative number means jobs were lost. In small towns, a single company changes everything.`)}${j?.net != null && jobs.length ? ` ${T(
      `De ${monthName(j.months[0])} a ${monthName(j.months[1])}, o país ganhou ${int(j.net)} vagas; entre os estados, o melhor saldo é ${signedInt(jobs[0].jobs_balance.net)} (${esc(jobs[0].name)}) e o pior, ${signedInt(jobs.at(-1).jobs_balance.net)} (${esc(jobs.at(-1).name)}). ${int(j.unplaced)} vagas não têm município e contam só no total do país.`,
      `From ${monthName(j.months[0])} to ${monthName(j.months[1])}, the country gained ${int(j.net)} jobs; the best balance was ${esc(jobs[0].name)}'s (${signedInt(jobs[0].jobs_balance.net)}) and the worst, ${esc(jobs.at(-1).name)}'s (${signedInt(jobs.at(-1).jobs_balance.net)}). ${int(j.unplaced)} jobs have no municipality and count only in the national total.`)}` : ""}</p>
      ${j?.by ? `<table>${Object.entries(j.by).sort((x, y) => y[1] - x[1]).map(([k, v]) => `<tr><td>${T(...SECTORS[k])}</td><td>${signedInt(v)}</td></tr>`).join("")}</table>` : ""}
      <h4>${T("Emendas parlamentares", "Budget amendments")}</h4>
      <p>${T(`Deputados e senadores destinam parte do orçamento federal a lugares que escolhem.${a ? ` Em ${a.year}, ${money(a.town_halls)} foram pagos a prefeituras e fundos municipais e ${money(a.state)} a governos estaduais.` : ""} O
      dinheiro pago a entidades e empresas fica fora. O valor muda com a política e com o ano eleitoral, e cidades pequenas recebem muito mais por habitante.`,
      `Members of Congress steer part of the federal budget to places they choose.${a ? ` In ${a.year}, ${money(a.town_halls)} were paid to town halls and municipal funds and ${money(a.state)} to state governments.` : ""} Money
      paid to non-profits and companies is left out. The amount changes with politics and with election years, and small towns receive far more per resident.`)}</p>
      <p>${T(`<b>Por que só 2025:</b> em 2024, R$ 19,3 bilhões apareciam em nome de uma empresa de economia mista, e não de quem recebeu; em 2025, só R$ 0,15 bilhão. Comparar os dois anos mostraria uma mudança de registro, não de dinheiro.`,
      `<b>Why only 2025:</b> in 2024, R$19.3 billion was booked under a state-controlled company, not under whoever got it; in 2025, only R$0.15 billion. Comparing the two years would show a change of bookkeeping, not of money.`)}</p>`;
    }],
    outlook: [T("Brasil em 2027", "Brazil in 2027"), (title) => {
      const o = outlook, rows = o?.indicators.filter((r) => r.forecast) || [], last = (r, y) => r.points.filter((p) => p[0].startsWith(`${y}-`)).at(-1);
      const years = o ? o.budget.years.concat(2026).filter((y, i, all) => all.indexOf(y) === i) : [];
      const cell = (r, v) => (v == null ? "–" : fixed(v, r.format === "brl" ? 2 : r.format === "pct2" || r.format === "balance" ? 2 : 1, 1).replace("-", "−"));
      return `
      ${h2("outlook", "📈", title)}
      <p>${T("O painel “Brasil em 2027”, no alto da tela, reúne o que o próximo presidente encontra: os últimos números publicados, o que o mercado espera até 2030 e o orçamento federal.",
        "The “Brazil in 2027” panel, at the top of the screen, gathers what the next president finds: the latest published figures, what the market expects up to 2030 and the federal budget.")}</p>
      ${!o ? `<p class="muted">${T("Carregando…", "Loading…")}</p>` : `
      <h4>${T("O que é dado e o que é previsão", "What is data and what is forecast")}</h4>
      <p>${esc(tx(o, "note"))} ${T(`A pesquisa usada é a de ${day(o.forecast_date)}.`, `The survey used is that of ${day(o.forecast_date)}.`)}</p>
      <div style="overflow-x:auto"><table><tr><td><b>${T("Ano", "Year")}</b></td>${rows.map((r) => `<td><b>${esc(tx(r, "name"))}</b></td>`).join("")}</tr>
      ${years.map((y) => `<tr><td>${y}</td>${rows.map((r) => `<td>${cell(r, last(r, y)?.[1])}</td>`).join("")}</tr>`).join("")}
      ${o.years.map((y, i) => `<tr><td><i>${y}*</i></td>${rows.map((r) => `<td><i>${cell(r, r.forecast[i])}</i></td>`).join("")}</tr>`).join("")}</table></div>
      <p class="muted">${T("* Previsão. Cada linha traz o último valor publicado do ano; a de 2026 ainda não fechou. Em %, menos o dólar, em reais. Nos resultados, negativo é déficit, em % do PIB.",
        "* Forecast. Each row has the year's last published value; 2026 is not complete. In %, except the dollar, in reais. In the balances, negative is a deficit, in % of GDP.")}</p>
      <h4>${T("Dois desempregos", "Two unemployment figures")}</h4>
      <p>${T(`O IBGE publica o do país todo mês, sobre os três meses anteriores, e o dos estados a cada trimestre do ano. Os períodos não coincidem, por isso cada número traz o seu, e o painel do estado compara com o Brasil do mesmo trimestre. O do Censo 2022 é outra pesquisa.`,
        `IBGE publishes the country's every month, over the three months before, and the states' each calendar quarter. The periods do not match, so each figure carries its own, and the state panel compares with Brazil in the same quarter. The 2022 census figure is another survey.`)}</p>
      <h4>${T("Orçamento", "Budget")}</h4><p>${esc(tx(o.budget, "note"))}</p>
      <table><tr><td><b>${T("Ano", "Year")}</b></td><td><b>${T("Gasto total", "Total spending")}</b></td><td><b>${T("Livre", "Free")}</b></td><td><b>${T("Parte livre", "Free share")}</b></td></tr>
      ${o.budget.years.map((y, i) => `<tr><td>${y}</td><td>${money(o.budget.millions.spending[i] * 1e6)}</td><td>${money(o.budget.millions.discretionary[i] * 1e6)}</td><td>${pct(o.budget.millions.discretionary[i] / o.budget.millions.spending[i])}</td></tr>`).join("")}</table>
      <h4>${T("Custo da construção", "Cost of building")}</h4>
      <p>${T("O painel do estado mostra quanto custa construir um metro quadrado, em material e mão de obra (Sinapi, do IBGE com a Caixa). Não inclui terreno, projeto nem lucro.", "The state panel shows what it costs to build one square metre, in materials and labour (Sinapi, by IBGE with Caixa). Land, design and profit are not included.")}</p>`}`;
    }],
    fiscal: [T("Dinheiro da União", "Federal money"), (title) => fiscalPage({ title, h2, nation: data.nation.nation, states: data.states })],
    exports: [T("Exportações", "Exports"), (title) => exportsPage({ title, h2, nation: data.nation.nation, states: data.states })],
    social: [T("Benefícios sociais", "Social benefits"), (title) => socialPage({ title, h2, nation: data.nation.nation, states: data.states })],
    everyday: [T("Vida cotidiana", "Everyday life"), (title) => everydayPage({ title, h2, nation: data.nation.nation, states: data.states })],
    poverty: [T("Pobreza e desigualdade", "Poverty and inequality"), (title) => povertyPage({ title, h2, nation: data.nation.nation, states: data.states })],
    mining: [T("Mineração", "Mining"), (title) => miningPage({ title, h2, nation: data.nation.nation, states: data.states })],
    defence: [T("Defesa e fronteiras", "Defence and borders"), (title) => defencePage({ title, h2, nation: data.nation.nation, states: data.states })],
    clearing: [T("Desmatamento", "Clearing"), (title) => {
      const c = data.nation.nation?.clearing, years = Object.entries(c?.by_year || {});
      return `
      ${h2("l-clearing", "🌲", title)}
      <p>${T(`O PRODES, do INPE, compara imagens de satélite e mede a vegetação natural derrubada a cada ano, em todos os biomas. Cada ano vai de agosto a
      julho: 2025 é de agosto de 2024 a julho de 2025. A lente mostra a soma de 2021 a 2025 como parte da área do município.`,
      `INPE's PRODES compares satellite images and measures the natural vegetation cleared each year, in every biome. Each year runs from August to July:
      2025 is August 2024 to July 2025. The lens shows 2021 to 2025 added up, as a share of the municipality's area.`)}</p>
      ${years.length ? `<table><tr><td><b>${T("Ano", "Year")}</b></td><td><b>${T("Área derrubada no Brasil", "Area cleared in Brazil")}</b></td></tr>${
        years.map(([y, v]) => `<tr><td>${esc(y)}</td><td>${int(v)} km²</td></tr>`).join("")}<tr><td>${T("Soma", "Total")}</td><td>${int(c.km2)} km²</td></tr></table>` : ""}
      <h4>${T("Como ler", "How to read it")}</h4>
      <p>${T(`Conta só a primeira derrubada, legal ou não. O que voltou a crescer não é descontado, e cortar de novo uma área que rebrotou não conta. Um
      lugar que já tinha perdido quase tudo antes de 2021 aparece com pouco: a lente Vegetação perdida mostra o que houve de 2000 a 2020.`,
      `It counts first-time clearing only, legal or not. What grew back is not subtracted, and cutting regrowth again does not count. A place that had
      already lost nearly everything before 2021 shows little: the Vegetation lost lens shows what happened from 2000 to 2020.`)}</p>
      <p>${T(`<b>Não é a taxa das notícias.</b> A taxa oficial da Amazônia cobre só a floresta da Amazônia Legal, em áreas acima de 6,25 hectares. Aqui entram
      todos os biomas e também campos e cerrados, por isso os números são outros.`,
      `<b>It is not the rate in the news.</b> The official Amazon rate covers only the forest of the Legal Amazon, in patches above 6.25 hectares. Here every
      biome is included, grassland and savanna too, so the numbers differ.`)}</p>`;
    }],
    climate: [T("Clima", "Climate"), (title) => {
      const states = data.states.filter((s) => s.climate?.temp != null), by = (k) => [...states].sort((x, y) => y.climate[k] - x.climate[k]);
      const c = data.nation.nation?.climate, hot = by("temp"), wet = by("rain");
      return `
      ${h2("l-temperature", "🌡️", title)}
      <p>${T(`As lentes Temperatura e Chuva mostram as médias de 1970 a 2000, do WorldClim. Ele parte de estações meteorológicas e estima o que há entre
      elas, com ajuda da altitude e de satélites, em quadros de cerca de 9 km. Um hexágono junta uns sete desses quadros.`,
      `The Temperature and Rain lenses show averages for 1970 to 2000, from WorldClim. It starts from weather stations and estimates what lies between them,
      with the help of elevation and satellites, in squares of about 9 km. A hex holds about seven of those squares.`)}</p>
      ${states.length ? `<table><tr><td></td><td><b>${T("Temperatura média", "Mean temperature")}</b></td><td><b>${T("Chuva por ano", "Rain per year")}</b></td></tr>
      ${[[T("Brasil", "Brazil"), c], ...[...new Set([hot[0], hot.at(-1), wet[0], wet.at(-1)])].map((s) => [esc(s.name), s.climate])].filter(([, x]) => x?.temp != null)
        .map(([n, x]) => `<tr><td>${n}</td><td>${fixed(x.temp, 1)} °C</td><td>${int(x.rain)} mm</td></tr>`).join("")}</table>
      <p class="muted">${T("Os estados mais quente, mais frio, mais chuvoso e mais seco, na média do território.", "The hottest, coolest, wettest and driest states, averaged over their territory.")}</p>` : ""}
      <h4>${T("Como ler", "How to read it")}</h4>
      <p>${T(`O painel de um município mostra o clima da sua sede; o de uma cidade, o do município principal; o de um estado, a média do território. As máximas
      e mínimas são médias do mês mais quente e do mais frio, e não recordes.`,
      `A municipality's panel shows the climate of its seat; a city's, that of its main municipality; a state's, the average over its territory. Highs and lows
      are averages of the hottest and the coldest month, not records.`)}</p>
      <p>${T(`<b>Os números são de antes do ano 2000.</b> Hoje faz mais calor. Também não mostram a duração da seca nem os anos extremos, e são menos seguros onde
      há poucas estações, como na Amazônia, e em serras estreitas.`,
      `<b>The numbers predate the year 2000.</b> Today is warmer. Nor do they show how long the dry season lasts or the extreme years, and they are less certain
      where stations are few, as in the Amazon, and on narrow ranges.`)}</p>
      <h4>${T("O clima em 2050", "The climate in 2050")}</h4>
      <p>${T(`As lentes Calor em 2050 e Chuva em 2050 comparam 2041 a 2060 com 1970 a 2000. São a mediana de 24 modelos do clima global (CMIP6), ajustados pelo
      WorldClim, num cenário em que as emissões do mundo param de crescer e só caem depois de 2050 (SSP2-4.5). É uma projeção, e não uma previsão.`,
      `The Heat in 2050 and Rain in 2050 lenses compare 2041 to 2060 with 1970 to 2000. They are the median of 24 global climate models (CMIP6), adjusted by
      WorldClim, under a scenario where the world's emissions stop growing and only fall after 2050 (SSP2-4.5). It is a projection, not a forecast.`)}</p>
      <p>${T(`Sobre o calor, os modelos praticamente concordam. Sobre a chuva, não: o painel de cada lugar diz quantos apontam para o mesmo lado. Perto de 50%, é como
      jogar uma moeda.`,
      `On heat, the models practically agree. On rain they do not: each place's panel says how many point the same way. Near 50%, it is a coin toss.`)}</p>`;
    }],
    events: [T("Eventos e fluxos", "Events and flows"), (title) => {
      const { disasters: d, works: k, reservoirs: r, flights: f, prisons: j } = events;
      const sum = (a) => a.reduce((x, y) => x + y, 0);
      const worst = d ? d.events.slice(0, 5) : [], top = f ? f.routes.slice(0, 5) : [];
      const stalled = k?.situations.find((s) => s.id === "stalled")?.total, unfinished = k?.situations.find((s) => s.id === "unfinished")?.total;
      return `
      ${h2("layers", "🗺️", title)}
      <p>${T("Estas camadas ligam e desligam no botão <i>Mapa</i>, ao lado das lentes. Passe o mouse ou toque numa marca para ver os números.",
      "These layers switch on and off in the <i>Map</i> button, beside the lenses. Hover over or tap a mark to see its figures.")}</p>
      <h4>${icon("t-flight", "•", { size: 16 })} ${T("Rotas aéreas", "Air routes")}</h4>
      <p>${T("Cada arco soma os passageiros dos voos domésticos entre duas cidades em 2025, ida e volta (ANAC). Os aeroportos de uma mesma cidade contam juntos.",
      "Each arc adds up the passengers on domestic flights between two cities in 2025, both ways (ANAC). The airports of one city count together.")} ${
      T("<b>São trechos, e não viagens completas:</b> quem vai de Belém a Porto Alegre com conexão em Brasília conta uma vez em cada trecho.",
      "<b>These are flight legs, not full journeys:</b> someone flying from Belém to Porto Alegre through Brasília counts once on each leg.")}</p>
      ${top.length ? `<table>${top.map((x) => `<tr><td>${esc(f.nodes[x[0]].name)} – ${esc(f.nodes[x[1]].name)}</td><td class="num">${int(x[2])}</td></tr>`).join("")}</table>` : ""}
      <h4>${icon("t-reservoir", "•", { size: 16 })} ${T("Reservatórios", "Reservoirs")}</h4>
      <p>${T("É o volume útil de cada reservatório de hidrelétrica no dia informado, segundo o ONS. 0% é o nível mínimo de operação, e não um lago vazio. Uma cheia passa de 100%, e a água abaixo do mínimo dá um número negativo.",
      "This is the useful volume of each hydroelectric reservoir on the day shown, from ONS. 0% is the lowest operating level, not an empty lake. A flood goes past 100%, and water below the minimum gives a negative number.")} ${
      T("Usinas a fio d'água, como Itaipu e Belo Monte, quase não guardam água: aparecem só com o nível em metros.",
      "Run-of-river plants, such as Itaipu and Belo Monte, store almost no water: they show only their level in metres.")}</p>
      ${r ? `<p>${T(`Em ${day(r.date)}, os reservatórios do país guardavam ${fixed(r.stored_energy.SIN, 1)}% da energia que cabe neles. O mapa mostra ${int(r.reservoirs.length)}; outros ${int(r.unplaced)} não têm coordenadas no cadastro do ONS.`,
      `On ${day(r.date)}, the country's reservoirs held ${fixed(r.stored_energy.SIN, 1)}% of the energy they can store. The map shows ${int(r.reservoirs.length)}; another ${int(r.unplaced)} have no coordinates in the ONS register.`)}</p>` : ""}
      <h4>${icon("t-disaster", "•", { size: 16 })} ${T("Desastres e secas", "Disasters and droughts")}</h4>
      <p>${T("O Atlas Digital de Desastres reúne o que os municípios informaram à Defesa Civil de 1991 a 2025. O mapa marca os registros com 10 mortes ou mais, ou 10 mil pessoas ou mais fora de casa. Um desastre que atinge vários municípios tem um registro em cada um.",
      "The Digital Atlas of Disasters gathers what municipalities reported to Civil Defence from 1991 to 2025. The map marks records with 10 or more deaths, or 10,000 or more people out of their homes. A disaster that hits several municipalities has one record in each.")}</p>
      ${worst.length ? `<table>${worst.map((e) => `<tr><td>${esc(data.world.counties[e[0]].name)}</td><td>${day(e[2])}</td><td>${int(e[4])} ${T("mortes", "deaths")}</td></tr>`).join("")}</table>
      <p>${T(`Ao todo são ${int(sum(d.munis.records))} registros, com ${int(sum(d.munis.deaths))} mortes. ${int(d.without_record)} municípios não têm nenhum. Isso não prova que nada aconteceu ali: só que nada foi registrado.`,
      `In all there are ${int(sum(d.munis.records))} records, with ${int(sum(d.munis.deaths))} deaths. ${int(d.without_record)} municipalities have none. That does not prove nothing happened there: only that nothing was recorded.`)}</p>` : ""}
      <p>${T("<b>Falta o rompimento da barragem de Brumadinho</b>, de janeiro de 2019, que não está no Atlas. Os anos de seca contam os pedidos de reconhecimento, e não a chuva: um município que não pediu fica sem registro. Alguns números são difíceis de explicar, como 64 mortes numa seca em Milagres (BA), em 2013: o mapa mostra o que está no Atlas.",
      "<b>The Brumadinho dam collapse</b> of January 2019 <b>is missing</b>: it is not in the Atlas. Drought years count requests for recognition, not rain: a municipality that did not ask has no record. Some figures are hard to explain, such as 64 deaths in a drought in Milagres (Bahia) in 2013: the map shows what the Atlas says.")}</p>
      <h4>${icon("t-works", "•", { size: 16 })} ${T("Obras paradas", "Stalled works")}</h4>
      <p>${k ? T(`São as obras com dinheiro federal que o Obrasgov.br dava como paralisadas (${int(stalled)}) ou inacabadas (${int(unfinished)}) em ${day(k.date)}.`,
      `These are the works with federal money that Obrasgov.br listed as stalled (${int(stalled)}) or unfinished (${int(unfinished)}) on ${day(k.date)}.`) : ""} ${
      T("<b>Não são todas as obras paradas do Brasil.</b> Em abril de 2025, o Tribunal de Contas da União contava 11.469 obras federais paralisadas em outros sistemas do governo.",
      "<b>They are not all the stalled works in Brazil.</b> In April 2025, the federal audit court counted 11,469 stalled federal works across other government systems.")}</p>
      <p>${T("Muitos registros trazem um ponto genérico no centro da capital: nesses casos o mapa usa a cidade citada no nome da obra, ou deixa a obra só na conta do estado. A data de parada é a do sistema e pode ser posterior à parada real. Valores simbólicos, como R$ 0,01, aparecem em branco, e por isso o mapa não soma dinheiro.",
      "Many records carry a generic point in the centre of the state capital: there the map uses the town named in the work's title, or counts the work in the state only. The stall date is the system's and may be later than the real one. Token values, such as R$ 0.01, are left blank, so the map does not add up money.")}</p>
      <h4>${icon("t-prison", "•", { size: 16 })} ${T("Presídios", "Prisons")}</h4>
      <p>${j ? T(`Em ${day(j.date)}, ${int(j.total.units)} presídios tinham ${int(j.total.held)} presos para ${int(j.total.places)} vagas. Um círculo por município reúne todos os que ficam nele: o cadastro dá o município, e não um ponto no mapa.`,
      `On ${day(j.date)}, ${int(j.total.units)} prisons held ${int(j.total.held)} prisoners for ${int(j.total.places)} places. One circle per municipality gathers all of its prisons: the register gives the municipality, not a point on the map.`) : ""} ${
      T("O círculo não compara presos com moradores, porque os presos vêm de todo o estado.", "The circle does not compare prisoners with residents, because prisoners come from the whole state.")}</p>
      ${j ? `<table>${j.munis.slice(0, 5).map((x) => `<tr><td>${esc(data.world.counties[x.muni].name)}</td><td class="num">${int(x.held)} ${T("presos", "prisoners")}</td><td class="num">${int(x.places)} ${T("vagas", "places")}</td></tr>`).join("")}</table>
      <p>${T(`${int(j.unplaced.units)} unidades de Goiás, com ${int(j.unplaced.held)} presos, vêm sem município: contam no estado e não aparecem no mapa.`,
      `${int(j.unplaced.units)} prisons in Goiás, with ${int(j.unplaced.held)} prisoners, come without a municipality: they count in the state and are not on the map.`)}</p>` : ""}`;
    }],
    congress: [T("Congresso de 2027", "Congress of 2027"), (title) => `${h2("l-deputies", "🏛️", title)}${power.congress
      ? congressPage(power.congress, data.nation.congress, (uf) => (data.world.states.find((s) => s.abbr === uf) || {}).name || uf) : loading("congress")}`],
    bills: [T("Projetos prontos para votar", "Bills ready to be voted"), (title) => `${h2("l-gov_votes", "📜", title)}${power.bills ? billsPage(power.bills) : loading("bills")}`],
    spending: [T("Gasto por área", "Spending by area"), (title) => `${h2("l-credit", "🏦", title)}${power.spending ? spendingPage(power.spending) : loading("spending")}`],
    payroll: [T("Gasto com pessoal e penduricalhos", "Payroll and perks"), (title) => `${h2("l-judge_pay", "⚖️", title)}${power.payroll
      ? payrollPage(power.payroll, (uf) => (data.world.states.find((s) => s.abbr === uf) || {}).name || uf) : loading("payroll")}`],
    audit: [T("Pontos de atenção", "Points of attention"), (title) => `${h2("t-audit", "🔎", title)}${power.audit ? auditPage(power.audit, asked) : loading("audit")}`],
    stategov: [T("Governo dos estados", "State governments"), (title) => {
      const g = stateGov, b = g?.places["1"], people = data.nation.nation.population, states = Object.entries(g?.places || {}).filter(([k]) => k !== "1");
      const name = (uf) => esc((data.world.states.find((s) => s.abbr === uf) || {}).name || uf);
      const full = states.map(([uf, x]) => [uf, (x.prisons.held / x.prisons.places) * 100]).sort((x, y) => y[1] - x[1]);
      return `
      ${h2("i-public_admin", "🏛️", title)}
      <p>${T("O painel de cada estado mostra o que o governador administra: servidores, regras e serviços, polícia e presídios. Mostra também o tribunal do estado, que é um poder separado. <b>Esses números são do estado inteiro e não existem por município.</b> O total do Brasil é a soma dos 27.",
      "Each state's panel shows what the governor runs: staff, rules and services, police and prisons. It also shows the state court, a separate branch. <b>These figures belong to the whole state and exist for no municipality.</b> Brazil's total is the sum of the 27.")}</p>
      ${b ? `<table>
        <tr><td>${T("Servidores do Poder Executivo", "Executive branch staff")} (${g.years.staff})</td><td class="num">${int(b.staff.direct[0])}</td></tr>
        <tr><td>${T("Policiais militares", "Military police")} (${g.years.police})</td><td class="num">${int(b.police.military)}</td></tr>
        <tr><td>${T("Policiais civis", "Civil police")} (${g.years.police})</td><td class="num">${int(b.police.civil)}</td></tr>
        <tr><td>${T("Bombeiros militares", "Military firefighters")} (${g.years.police})</td><td class="num">${int(b.police.fire)}</td></tr>
        <tr><td>${T("Presos", "Prisoners")} (${day(g.years.prisons)})</td><td class="num">${int(b.prisons.held)}</td></tr>
        <tr><td>${T("Presos para cada 100 vagas", "Prisoners per 100 places")}</td><td class="num">${int((b.prisons.held / b.prisons.places) * 100)}</td></tr>
        <tr><td>${T("Processos à espera nos tribunais estaduais", "Cases waiting in the state courts")} (${g.years.court})</td><td class="num">${int(b.court.pending)}</td></tr>
        <tr><td>${T("Custo dos tribunais estaduais por habitante", "Cost of the state courts per person")} (${g.years.court})</td><td class="num">${dollars(b.court.cost / people)}</td></tr></table>
      <p>${T(`Presídios mais cheios: ${full.slice(0, 3).map(([uf, v]) => `${name(uf)} (${int(v)} presos para cada 100 vagas)`).join(", ")}.`,
      `Most crowded prisons: ${full.slice(0, 3).map(([uf, v]) => `${name(uf)} (${int(v)} prisoners per 100 places)`).join(", ")}.`)}</p>` : `<p class="muted">${T("Carregando…", "Loading…")}</p>`}
      <h4>${T("O que os números não dizem", "What the numbers do not say")}</h4>
      <p>${T("<b>Servidores</b> são os que cada governo declarou ao IBGE. O IBGE define a conta como os órgãos do Poder Executivo: Assembleia Legislativa e tribunais ficam fora. Cada governo respondeu por si, e os vínculos variam muito de um para outro.",
      "<b>Staff</b> is what each government declared to IBGE. IBGE defines the count as the bodies of the executive branch: the legislature and the courts are left out. Each government answered for itself, and types of contract vary widely between them.")}</p>
      <p>${T("<b>Regras e serviços</b> vêm da mesma pesquisa, de 2023, 2024 ou 2025, conforme a linha. “Não respondeu” não quer dizer “não”: Rondônia, por exemplo, recusou a pesquisa de 2023.",
      "<b>Rules and services</b> come from the same survey, of 2023, 2024 or 2025, depending on the line. “Did not answer” does not mean “no”: Rondônia, for one, refused the 2023 survey.")}</p>
      <p>${T("<b>Polícia</b> conta quem está na ativa. As câmeras corporais são as que a Polícia Militar de cada estado informou ao ministério; 16 estados informaram zero. No Distrito Federal, a polícia, os bombeiros e o tribunal são mantidos pela União.",
      "<b>Police</b> counts officers on active duty. Body cameras are those each state's military police reported to the ministry; 16 states reported zero. In the Federal District, the police, the firefighters and the court are kept by the federal government.")}</p>
      <p>${T("<b>Presídios</b> declaram as próprias vagas e presos. As cinco penitenciárias federais entram no estado em que ficam. A prisão domiciliar fica fora.",
      "<b>Prisons</b> declare their own places and prisoners. The five federal prisons count in the state where they stand. House arrest is left out.")}</p>
      <p>${T("<b>Tempo até a sentença</b> é a média da primeira instância e não inclui recursos nem a cobrança do que foi decidido. Vem da figura 287 do relatório Justiça em Números 2026, do CNJ.",
      "<b>Time to a judgment</b> is the average in the first instance, without appeals or enforcement. It comes from figure 287 of CNJ's Justiça em Números 2026 report.")}</p>`;
    }],
    elections: [T("Eleições", "Elections"), (title) => `
      ${h2("g-politics", "🗳️", title)}
      <h4>${T("O que entra", "What is counted")}</h4>
      <p>${T(`Os votos são os do 2º turno para presidente em 2026, somados pelo TSE zona por zona. A parcela de cada candidato usa só os votos
      válidos; brancos e nulos aparecem à parte. O comparecimento compara quem votou com o total de eleitores aptos do lugar.`,
      `The votes are those of the 2026 presidential runoff, counted by the electoral court (TSE) zone by zone. Each candidate's share uses valid votes
      only; blank and spoiled ballots are shown apart. Turnout compares the people who voted with all voters registered in the place.`)}</p>
      <h4>${T("Como ler", "How to read it")}</h4>
      <p>${T(`O mapa pinta terra, e terra não vota: um hexágono da Amazônia com poucos milhares de eleitores ocupa o mesmo espaço que um pedaço de São
      Paulo com milhões. A cor diz a proporção no lugar, não quem teve mais votos no país. O total do Brasil inclui o voto no exterior, que não
      está em nenhum hexágono. O eleitor conta onde vota, que nem sempre é onde mora.`,
      `The map paints land, and land does not vote: a hex in the Amazon with a few thousand voters takes the same space as a piece of São Paulo with
      millions. The colour gives the proportion in the place, not who won more votes in the country. Brazil's total includes votes cast abroad,
      which are in no hex. Voters count where they vote, which is not always where they live.`)}</p>
      <h4>${T("Os outros cargos", "The other offices")}</h4>
      <p>${T(`Os painéis de estado, cidade e município abrem também o 1º turno, governador, senador, deputados, prefeito e vereadores. Todos os eleitos
      aparecem; dos demais candidatos, só os mais votados em cada lugar. Para deputado, o voto na legenda conta para o partido, mas para nenhum
      candidato. As lentes de governador e de deputado federal pintam o partido mais votado no município principal do hexágono, e a cor fica mais
      fraca onde ele teve uma parcela menor: com tantos partidos, liderar raramente é ter maioria.`,
      `The state, city and municipality panels also open the first round, governor, senator, deputies, mayor and councillors. Everybody elected is
      listed; of the other candidates, only the most voted in each place. For deputies, a vote for the party counts for it but for no candidate.
      The governor and federal deputy lenses paint the leading party of the hex's main municipality, paler where its share was smaller: with so
      many parties, leading is rarely a majority.`)}</p>
      <p>${T("As cadeiras por partido na Câmara e no Senado estão na página <i>Congresso de 2027</i>.", "Seats by party in the Chamber and the Senate are on the page <i>Congress of 2027</i>.")}</p>
      <h4>${T("Prefeitos e governadores", "Mayors and governors")}</h4>
      <p>${T(`O painel mostra a última pessoa eleita para a prefeitura, em 2024 ou em eleição suplementar depois disso, e quem foi eleito em 2026 para
      o governo do estado. Trocas sem eleição, como renúncia ou morte, não aparecem. Brasília e Fernando de Noronha não elegem prefeito.`,
      `The panel shows the last person elected mayor, in 2024 or in a by-election since, and the governor elected in 2026. Changes without an election,
      such as a resignation or a death, do not appear. Brasília and Fernando de Noronha elect no mayor.`)}</p>`],
    terrain: [T("Terreno", "Terrain"), (title) => {
      const t = data.w.tables;
      const row = (x) => `<tr><td class="nm">${x.color ? `<span class="swatch" style="background:${esc(x.color)}"></span>` : ""}${
        COVER_ICON[x.key] ? icon(COVER_ICON[x.key], "", { size: 15 }) + " " : ""}<b>${esc(tx(x, "name"))}</b></td><td>${esc(tx(x, "rule") || "")}</td></tr>`;
      const table = (rows) => `<table>${rows.map(row).join("")}</table>`;
      return `
      ${h2("terrain", "🗺️", title)}
      <h4>${T("Biomas", "Biomes")}</h4>${table(t.biome.filter((x) => x.id > 0))}
      <h4>${icon("l-natural", "🌲", { size: 16 })} ${T("Cobertura da terra", "Land cover")}</h4>
      <p>${T("A cor de base de cada hexágono é o grupo que ocupa mais espaço dentro dele. Os desenhos mostram a mistura.",
        "The base colour of each hex is the group that takes the most room inside it. The small drawings show the mix.")}</p>
      <p>${T("<b>O que é dado e o que é desenho:</b> a classe de cobertura e a classe de relevo de cada hexágono são dados. Já os tipos de lavoura, as espécies de árvore e as formas das montanhas desenhadas no mapa são decorativos, escolhidos pelo bioma, pela região e pela altitude.",
        "<b>What is data and what is drawing:</b> the cover class and the relief class of each hex are data. The crop types, tree species and mountain shapes drawn on the map are decorative, chosen by biome, region and altitude.")}</p>${table(t.cover.filter((x) => x.id > 0))}
      <h4>${T("Relevo", "Relief")}</h4>${table(t.relief)}
      ${t.features?.length ? `<h4>${T("Destaques", "Features")}</h4>${table(t.features)}` : ""}
      <h4>${icon("r-hydro", "💧", { size: 16 })} ${T("Água", "Water")}</h4>${table(t.water.filter((x) => x.id > 0))}
      <h4>${T("Além da fronteira", "Beyond the borders")}</h4>
      <p class="muted">${T("Os países vizinhos aparecem sob uma névoa leve, só como contexto: não são mapeados.", "Neighbouring countries are drawn under a light fog, for context only: they are not mapped.")}</p>`;
    }],
    lenses: [T("Lentes", "Lenses"), (title) => `
      ${h2("layers", "▤", title)}
      <p>${T(`Lentes recolorem o mapa por uma medida. Cada hexágono combina os municípios que tem dentro: contagens são repartidas pela parte
      do município que cai ali, e médias pesam mais onde mora mais gente. Um município sem o dado fica fora da conta.`,
      `Lenses recolour the map by one measure. Each hex combines the municipalities inside it: counts are split by the share of the
      municipality that falls there, and averages weigh more where more people live. A municipality without the figure is left out.`)}</p>
      <p>${T("A legenda mostra quantos hexágonos há em cada valor. Passe ou arraste nela para ver só aquela faixa no mapa.", "The legend shows how many hexes fall at each value. Hover or drag on it to show only that range on the map.")}</p>
      ${(data.lenses.groups || [{ id: null, name: "" }]).map((g) => {
        const ls = data.lenses.lenses.filter((l) => !g.id || l.group === g.id);
        if (!ls.length) return "";
        return `${g.name ? `<h3 class="grp">${icon(`g-${g.id}`, "", { size: 16 })} ${esc(tx(g, "name"))}</h3>` : ""}${ls.map((l) => {
          const meta = [
            l.format === "category" ? "" : `${T("Escala", "Scale")}${l.scale === "log" ? ` ${T("logarítmica", "logarithmic")}` : ""}: ${formatLensNumber(l, l.domain[0])} – ${formatLensNumber(l, l.domain[1])}`,
            tx(l, "unit"), l.higher_is === "good" ? T("maior é melhor", "higher is better") : l.higher_is === "bad" ? T("maior é pior", "higher is worse") : "", srcName(l.source), l.year,
          ];
          return `
          <div class="lens-entry"><div class="le-ic">${glyph(l, 26)}</div><div>
          <h4>${esc(tx(l, "name"))}</h4><p>${esc(tx(l, "description") || "")}${tx(l, "note") ? ` ${esc(tx(l, "note"))}` : ""}<br>
          <i class="le-ramp" style="background:linear-gradient(90deg, ${(l.ramp || []).map(esc).join(",")})"></i>
          <span class="muted">${meta.filter(Boolean).map((x) => esc(String(x))).join(" · ")}</span></p></div></div>`;
        }).join("")}`;
      }).join("")}`],
    resources: [T("Recursos", "Resources"), (title) => {
      const r = data.resources();
      if (!r?.types?.length) return `${h2("resources", "⛏️", title)}<p class="muted">${T("Os recursos ainda não foram carregados.", "Resources are not loaded.")}</p>`;
      const count = new Map();
      for (const it of r.items || []) count.set(it.type, (count.get(it.type) || 0) + 1);
      const cats = [...new Set(r.types.map((t) => t.category || "other"))];
      return `
      ${h2("resources", "⛏️", title)}
      <p>${T(`Os recursos marcam as maiores usinas, minas, campos de petróleo e lavouras do país nos hexágonos onde estão. Só entram os
      lugares que passam do limite escrito em cada tipo. De longe, um hexágono mostra só o recurso principal; aproxime para ver os outros. A tecla <b>R</b> liga e desliga.`,
      `Resources mark the country's biggest power plants, mines, oil fields and crops on the hexes where they are. Only places above the
      threshold written in each type are shown. From afar a hex shows its main resource; zoom in for the others. Press <b>R</b> to show or hide them.`)}</p>
      ${cats.map((c) => `<h4>${esc(CATEGORY[c]?.() || c)}</h4><table class="res-table">
        <tr><th></th><th>${T("Tipo", "Type")}</th><th>${T("O que conta", "What counts")}</th><th>${T("Locais", "Sites")}</th></tr>
        ${r.types.filter((t) => (t.category || "other") === c).map((t) => `<tr>
          <td class="ic"><span class="res-ic" style="background:${esc(t.color || "#24384f")};color:${inkOn(t.color)}">${glyph(t, 20)}</span></td>
          <td class="nm"><b>${esc(tx(t, "name"))}</b>${CLASS[t.class] ? `<br><span class="muted">${CLASS[t.class]()}</span>` : ""}${tx(t, "unit") ? `<br><span class="muted">${T("em", "in")} ${esc(tx(t, "unit"))}</span>` : ""}</td>
          <td>${esc(tx(t, "description") || "")}${srcName(t.source) ? `<br><span class="muted">${T("Fonte", "Source")}: ${esc(srcName(t.source))}</span>` : ""}</td>
          <td class="num">${int(count.get(t.id) || 0)}</td></tr>`).join("")}</table>`).join("")}`;
    }],
    sources: [T("Fontes", "Sources"), (title) => `
      ${h2("pedia", "📖", title)}
      ${!sources?.length ? `<p class="muted">${T("A lista de fontes não está disponível agora.", "The list of sources is not available right now.")}</p>` : sources.map((s) => `
        <h4>${esc(tx(s, "title"))}</h4>
        <p>${esc(tx(s, "description") || "")}<br>
        <span class="muted">${[tx(s, "publisher"), tx(s, "license"), tx(s, "vintage")].filter(Boolean).map(esc).join(" · ")}${/^https?:/.test(s.homepage || "") ? ` ·
        <a href="${esc(s.homepage)}" target="_blank" rel="noopener">${T("página oficial", "homepage")}</a>` : ""}</span></p>
        <table>${(s.files || []).map((f) => `<tr><td><code>${esc(f.url)}</code></td><td class="muted" style="white-space:nowrap">${esc((f.retrieved || "").slice(0, 10))}${f.bytes ? `<br>${fixed(f.bytes / 1e6, 1)} MB` : ""}</td></tr>`).join("")}</table>`).join("")}`],
  };

  let page = "about";
  const loadEvents = async () => {
    const missing = ["disasters", "works", "reservoirs", "flights", "prisons"].filter((n) => !(n in events));
    if (!missing.length || !data.loadData) return;
    const got = await Promise.allSettled(missing.map((n) => data.loadData(n)));
    got.forEach((g, i) => { if (g.status === "fulfilled") events[missing[i]] = g.value; }); // a failed one is asked for again next time
    if (page === "events" && got.some((g) => g.value)) body.innerHTML = pages.events[1](pages.events[0]);
  };
  const show = (name) => {
    page = pages[name] ? name : "about";
    body.innerHTML = pages[page][1](pages[page][0]);
    body.scrollTop = 0;
    if (page === "events") loadEvents();
    if (FILE[page]) loadPower(page);
    if (page === "stategov" && !stateGov && data.loadData) data.loadData("state_gov").then((d) => { stateGov = d; if (d && page === "stategov") body.innerHTML = pages.stategov[1](pages.stategov[0]); }, () => {});
    if (page === "outlook" && !outlook && data.loadData) data.loadData("outlook").then((d) => { outlook = d; if (d && page === "outlook") body.innerHTML = pages.outlook[1](pages.outlook[0]); }, () => {});
    nav.querySelectorAll("button").forEach((b) => {
      const on = b.dataset.page === page;
      b.classList.toggle("active", on);
      b.setAttribute("aria-current", on ? "page" : "false");
      if (on) b.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  };
  nav.innerHTML = `<div class="hd">${T("Almanaque", "Almanac")}</div>` + Object.entries(pages).map(([p, [title]]) => `<button data-page="${p}">${esc(title)}</button>`).join("");
  nav.onclick = (e) => {
    const b = e.target.closest("button[data-page]");
    if (b) { asked = null; show(b.dataset.page); }
  };
  body.addEventListener("click", (e) => { // "try again"
    if (e.target.closest("[data-all-cases]")) { asked = null; show("audit"); return; }
    const b = e.target.closest("button[data-page]");
    if (b) show(b.dataset.page);
  });
  const close = () => {
    if (modal.hidden) return;
    modal.hidden = true;
    if (restoreFocus && document.contains(restoreFocus)) restoreFocus.focus();
    restoreFocus = null;
  };
  modal.onclick = (e) => {
    if (e.target === modal || e.target.closest("[data-close]")) close();
  };
  // Keep Tab inside the dialog.
  modal.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const f = [...card.querySelectorAll("button, a[href], [tabindex]:not([tabindex='-1'])")].filter((x) => x.offsetParent);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  return {
    /** cases: ids of audit.json, for the page "audit". */
    open(name = "about", cases = null) {
      asked = cases;
      if (modal.hidden) restoreFocus = document.activeElement;
      show(name);
      modal.hidden = false;
      if (!sources) data.loadSources().then((list) => { sources = list; if (!modal.hidden) show(page); });
      (nav.querySelector("button.active") || card.querySelector("[data-close]"))?.focus();
    },
    close,
    get isOpen() {
      return !modal.hidden;
    },
  };
}
