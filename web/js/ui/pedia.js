// The Almanac: what every number means and exactly where it comes from.
import { andList, esc, fixed, int, pct } from "../format.js";
import { parseHex, luminance } from "../color.js";
import { icon, glyph } from "./icon.js";
import { formatLensNumber } from "./lenses.js";
import { creditHtml } from "../app/help.js";
import { T, tx } from "../i18n.js";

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
  let restoreFocus = null;

  // The Congress elected in 2026: seats by party. 27 of the 81 senators were elected in 2022 and are not in it.
  const congressTable = () => {
    const c = data.nation.congress;
    if (!c) return "";
    const total = c.fed.reduce((t, x) => t + x[2], 0), sen = new Map(c.sen);
    const parties = [...c.fed.filter((x) => x[1] > 0 || sen.has(x[0]))];
    return `<h4>${T("Congresso eleito em 2026", "Congress elected in 2026")}</h4>
      <table><tr><td><b>${T("Partido", "Party")}</b></td><td><b>${T("Deputados federais", "Federal deputies")}</b></td><td><b>${T("Votos para deputado", "Votes for deputy")}</b></td><td><b>${T("Senadores", "Senators")}</b></td></tr>
      ${parties.map(([p, n, v]) => `<tr><td>${esc(p)}</td><td>${int(n)}</td><td>${pct(v / total)}</td><td>${int(sen.get(p) || 0)}</td></tr>`).join("")}</table>
      <p>${T("São 513 deputados e 54 senadores. Os outros 27 senadores foram eleitos em 2022 e não estão na tabela.", "513 deputies and 54 senators. The other 27 senators were elected in 2022 and are not in the table.")}</p>`;
  };
  const h2 = (ic, fb, text) => `<h2>${icon(ic, fb, { size: 24 })}<span>${esc(text)}</span></h2>`;
  const km2 = 541.27;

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
      population-weighted mean, which is an approximation. Private schools are left out.`)}</p>`],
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
      ${congressTable()}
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
  const show = (name) => {
    page = pages[name] ? name : "about";
    body.innerHTML = pages[page][1](pages[page][0]);
    body.scrollTop = 0;
    nav.querySelectorAll("button").forEach((b) => {
      const on = b.dataset.page === page;
      b.classList.toggle("active", on);
      b.setAttribute("aria-current", on ? "page" : "false");
    });
  };
  nav.innerHTML = `<div class="hd">${T("Almanaque", "Almanac")}</div>` + Object.entries(pages).map(([p, [title]]) => `<button data-page="${p}">${esc(title)}</button>`).join("");
  nav.onclick = (e) => {
    const b = e.target.closest("button[data-page]");
    if (b) show(b.dataset.page);
  };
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
    open(name = "about") {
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
