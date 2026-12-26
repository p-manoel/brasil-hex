# Fontes

Todas as fontes são públicas, sem login. O endereço exato, a data, o tamanho e o SHA-256 de cada arquivo usado estão em
`web/data/sources.json` (e em `data/raw/<id>/manifest.json` depois do download).

**Sobre as licenças.** A licença MIT deste repositório cobre **o código**, não os dados. A coluna "Licença" repete o que o
módulo em `pipeline/sources/` registra. A coluna "Conferência" diz o que foi de fato verificado na pesquisa do projeto:
"não conferida" quer dizer que nenhuma página de licença do publicador foi lida. Antes de publicar, confirme essas.
Isto não é parecer jurídico.

| id | Fonte | Publicador | Ano / edição | Licença | Conferência | Atribuição |
|---|---|---|---|---|---|---|
| `amendment_kinds` | [Emendas parlamentares por tipo, área e partido](https://portaldatransparencia.gov.br/emendas) | Portal da Transparência (Controladoria-Geral da União) | 2023-2026, até 2026-12-25 | Dados abertos | não conferida | Fonte: Portal da Transparência (Controladoria-Geral da União) |
| `amendments` | [Emendas parlamentares por favorecido](https://portaldatransparencia.gov.br/emendas) | Portal da Transparência (CGU) | Portal da Transparência, 2025 | Dados abertos do governo federal | não conferida | Fonte: Portal da Transparência (CGU) |
| `anac_airports` | [Aeródromos públicos e estatísticas do transporte aéreo](https://www.gov.br/anac/pt-br/assuntos/dados-e-estatisticas) | ANAC (Agência Nacional de Aviação Civil) | ANAC 2025 | Dados abertos | não conferida | Fonte: ANAC |
| `anatel` | [Cobertura móvel 4G e 5G](https://informacoes.anatel.gov.br/paineis/infraestrutura/panorama) | Anatel | Setembro de 2026 | Dados abertos do governo federal | não conferida | Fonte: Anatel |
| `aneel_outages` | [Duração e frequência das quedas de energia (DEC e FEC)](https://dadosabertos.aneel.gov.br/dataset/indicadores-coletivos-de-continuidade-dec-e-fec) | ANEEL | ANEEL, 2025 | ODbL | não conferida | Fonte: ANEEL |
| `aneel_siga` | [SIGA, usinas de geração de energia elétrica](https://dadosabertos.aneel.gov.br/dataset/siga-sistema-de-informacoes-de-geracao-da-aneel) | ANEEL (Agência Nacional de Energia Elétrica) | SIGA 2026-12-01 | ODbL | conferida (ODbL) | Contém informação do SIGA/ANEEL, disponibilizada sob a ODbL |
| `anm_mines` | [SIGMINE, concessões de lavra](https://geo.anm.gov.br/) | ANM (Agência Nacional de Mineração) | SIGMINE, 2026-12 | Dados abertos do governo federal | não conferida | Fonte: ANM |
| `anp_fields` | [Campos de petróleo e gás e produção por poço](https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos) | ANP (Agência Nacional do Petróleo, Gás Natural e Biocombustíveis) | ANP 10-2026 | Dados abertos do governo federal | não conferida | Fonte: ANP |
| `approval_poll` | [Aprovação do governo federal por estado (Genial/Quaest)](https://jovempan.com.br/politica/quaest-47-aprovam-governo-lula-e-45-desaprovam-veja-dados-por-estado/) | Quaest, com o banco Genial | Genial/Quaest, 2026-12-20 | Pesquisa de opinião divulgada pela imprensa (citar o instituto) | não conferida | Fonte: Quaest, com o banco Genial |
| `bcb` | [Indicadores nacionais (SGS)](https://www3.bcb.gov.br/sgspub/) | Banco Central do Brasil | SGS, 24/12/2026 | ODbL | conferida (ODbL) | Contém informação do Banco Central, disponibilizada sob a ODbL |
| `bolsa` | [Bolsa Família e CadÚnico por município](https://aplicacoes.mds.gov.br/sagi/) | Ministério do Desenvolvimento e Assistência Social (MDS) | MDS, 11/2026 | Dados abertos do governo federal | não conferida | Fonte: Ministério do Desenvolvimento e Assistência Social |
| `bolsa_paid` | [Bolsa Família: valor pago por município](https://aplicacoes.mds.gov.br/sagi/) | Ministério do Desenvolvimento e Assistência Social (MDS) | MDS, 2025 | Dados abertos do governo federal | não conferida | Fonte: Ministério do Desenvolvimento e Assistência Social |
| `bpc` | [Benefício de Prestação Continuada (BPC) por município](https://aplicacoes.mds.gov.br/sagi/) | Ministério do Desenvolvimento e Assistência Social (MDS) | MDS, 09/2026 | Dados abertos do governo federal | não conferida | Fonte: Ministério do Desenvolvimento e Assistência Social |
| `caged` | [Novo Caged: admissões e desligamentos](https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/estatisticas-trabalho/novo-caged) | Ministério do Trabalho e Emprego | Novo Caged, 10/2026 | Dados abertos do governo federal | não conferida | Fonte: MTE, Novo Caged |
| `camara` | [Gastos dos deputados federais](https://www.camara.leg.br/transparencia/gastos-parlamentares) | Câmara dos Deputados | Câmara, 2025-2026 | Dados abertos do governo federal | não conferida | Fonte: Câmara dos Deputados |
| `camara_authors` | [Autores dos projetos apresentados ao Congresso](https://dadosabertos.camara.leg.br/) | Câmara dos Deputados | Câmara, 2026-12-24 | Dados abertos | não conferida | Fonte: Câmara dos Deputados |
| `camara_bills` | [Projetos em tramitação na Câmara](https://dadosabertos.camara.leg.br/) | Câmara dos Deputados | Câmara, 2026-12-24 (projetos de 2015 a 2026) | Dados abertos | não conferida | Fonte: Câmara dos Deputados |
| `camara_themes` | [Votações da Câmara por tema](https://dadosabertos.camara.leg.br/) | Câmara dos Deputados | Câmara, 2023-2026 | Dados abertos | não conferida | Fonte: Câmara dos Deputados |
| `camara_votes` | [Votações nominais do plenário da Câmara e orientação do governo](https://dadosabertos.camara.leg.br/) | Câmara dos Deputados | Câmara, 2023-2026 | Dados abertos | não conferida | Fonte: Câmara dos Deputados |
| `capag` | [Capacidade de pagamento de municípios e estados (Capag)](https://www.tesourotransparente.gov.br/temas/estados-e-municipios/capacidade-de-pagamento-capag) | Tesouro Nacional | Tesouro Nacional, 2025 | ODbL | conferida (ODbL) | Contém informação do Tesouro Nacional, disponibilizada sob a ODbL |
| `capes` | [Docentes da pós-graduação em 2024](https://dadosabertos.capes.gov.br/) | CAPES (Ministério da Educação) | CAPES 2024 | CC BY | declarada na API do portal (CC BY) | CAPES, Dados Abertos (CC BY) |
| `census_city` | [Censo 2022: favelas e crianças na creche (SIDRA 9888, 10057 e 9514)](https://sidra.ibge.gov.br/pesquisa/censo-demografico/demografico-2022/inicial) | IBGE | Censo 2022 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `census_gini` | [Censo 2022: índice de Gini (SIDRA 10301)](https://sidra.ibge.gov.br/tabela/10301) | IBGE | Censo 2022 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `cfem` | [CFEM, royalties da mineração por município](https://sistemas.anm.gov.br/arrecadacao/) | ANM (Agência Nacional de Mineração) | CFEM 2025 | Dados abertos do governo federal | não conferida | Fonte: ANM |
| `child_literacy` | [Indicador Criança Alfabetizada 2025](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/avaliacao-da-alfabetizacao/resultados) | INEP | Indicador Criança Alfabetizada 2025 | Dados abertos do governo federal | não conferida; o rodapé do site diz CC BY-ND 3.0 | Fonte: MEC/Inep |
| `city_rules` | [Munic 2025: regras e instrumentos das prefeituras](https://www.ibge.gov.br/estatisticas/sociais/saude/10586-pesquisa-de-informacoes-basicas-municipais.html) | IBGE | Munic 2025 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `cnes` | [Hospitais e Leitos (CNES) 2026](https://dadosabertos.saude.gov.br/dataset/hospitais-e-leitos) | Ministério da Saúde / DataSUS | CNES, 11/2026 | Dados abertos do governo federal | não conferida | Fonte: Ministério da Saúde / DataSUS |
| `cnj` | [Justiça em Números 2026: tribunais estaduais em 2025](https://www.cnj.jus.br/pesquisas-judiciarias/justica-em-numeros/) | Conselho Nacional de Justiça (CNJ) | Justiça em Números 2026, ano-base 2025 | Dados abertos | não conferida | Fonte: CNJ, Justiça em Números |
| `comex` | [Comex Stat, comércio exterior por unidade da Receita](https://comexstat.mdic.gov.br/) | MDIC | Comex Stat 2025 | Dados abertos | não conferida | Fonte: MDIC |
| `comex_muni` | [Comex Stat, exportações por município](https://comexstat.mdic.gov.br/) | MDIC | Comex Stat, 2025 | Dados abertos | não conferida | Fonte: MDIC, Comex Stat |
| `congress_acts` | [Medidas provisórias e vetos no Congresso](https://legis.senado.leg.br/dadosabertos/) | Senado Federal e Congresso Nacional | Congresso Nacional, 2026-12-25 | Dados abertos | não conferida | Fonte: Senado Federal e Congresso Nacional |
| `copernicus_dem` | [Copernicus DEM GLO-90, quadrícula de Fernando de Noronha](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) | ESA / Copernicus | 2021 | Uso livre com atribuição | conhecimento geral, página não lida | © DLR e.V. 2010-2014 e © Airbus Defence and Space GmbH 2014-2018, fornecido pelo COPERNICUS (União Europeia e ESA) |
| `dadosjusbr` | [Remuneração de juízes e promotores (DadosJusBr)](https://dadosjusbr.org/) | Transparência Brasil, com as folhas publicadas por tribunais e Ministérios Públicos | DadosJusBr, 2025-2026 | CC BY 4.0 | não conferida | Fonte: DadosJusBr, Transparência Brasil |
| `dengue` | [Sinan: casos prováveis de dengue](https://datasus.saude.gov.br/informacoes-de-saude-tabnet/) | Ministério da Saúde / DataSUS | Sinan 2024-2025 | Dados abertos do governo federal | não conferida | Fonte: Ministério da Saúde, Sinan |
| `disasters` | [Atlas Digital de Desastres no Brasil, 1991–2025](https://atlasdigital.mdr.gov.br/) | MIDR (Ministério da Integração e do Desenvolvimento Regional) | Atlas 1991–2025 | Dados abertos do governo federal | não conferida | Fonte: MIDR, Atlas Digital de Desastres |
| `dnit_ports` | [Instalações portuárias da ANTAQ (geosserviços do DNIT)](https://servicos.dnit.gov.br/dnitgeo/) | DNIT / ANTAQ | DNIT geoservices, 2026-12 | Dados abertos do governo federal | não conferida | Fonte: DNIT / ANTAQ |
| `dnit_rail` | [Ferrovias brasileiras (geosserviços do DNIT)](https://servicos.dnit.gov.br/dnitgeo/) | DNIT | DNIT geoservices, 2026-12 | Dados abertos do governo federal | não conferida | Fonte: DNIT |
| `dnit_roads` | [SNV 202610A, Sistema Nacional de Viação (rodovias federais)](https://www.gov.br/dnit/pt-br/assuntos/atlas-e-mapas/pnv-e-snv) | DNIT | SNV 202610A | Dados abertos do governo federal | não conferida | Fonte: DNIT |
| `dnit_waterways` | [Hidrovias navegáveis da ANTAQ (geosserviços do DNIT)](https://servicos.dnit.gov.br/dnitgeo/) | DNIT / ANTAQ | DNIT geoservices, 2026-12 | Dados abertos do governo federal | não conferida | Fonte: DNIT / ANTAQ |
| `doctors` | [CNES: médicos por município](https://datasus.saude.gov.br/informacoes-de-saude-tabnet/) | Ministério da Saúde / DataSUS | CNES, 11/2026 | Dados abertos do governo federal | não conferida | Fonte: Ministério da Saúde, CNES |
| `elected_pay` | [Remuneração de prefeitos, vices e vereadores](https://orcamentobrasileiro.com.br/) | Orçamento Brasileiro, projeto aberto que lê os portais das prefeituras e câmaras | Orçamento Brasileiro, 12/2026 | Dados abertos | não conferida | Fonte: Orçamento Brasileiro (não oficial) |
| `estadic` | [Estadic 2023 a 2025: servidores, regras e serviços dos governos estaduais](https://www.ibge.gov.br/estatisticas/sociais/saude/16770-pesquisa-de-informacoes-basicas-estaduais.html) | IBGE | Estadic 2023, 2024 e 2025 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `etopo` | [ETOPO 2022, modelo global de relevo de 1 minuto de arco](https://www.ncei.noaa.gov/products/etopo-global-relief-model) | NOAA National Centers for Environmental Information | ETOPO 2022 v1, 60" | Domínio público (governo dos EUA) | conhecimento geral, página não lida | NOAA NCEI, ETOPO 2022 |
| `federal_budget` | [Orçamento da despesa federal 2026, por órgão e ação](https://portaldatransparencia.gov.br/orcamento) | Portal da Transparência (Controladoria-Geral da União) | 2026, até 2026-12-25 | Dados abertos | não conferida | Fonte: Portal da Transparência (Controladoria-Geral da União) |
| `federal_transfers` | [Transferências federais a estados e municípios](https://portaldatransparencia.gov.br/transferencias) | Portal da Transparência (CGU) | Portal da Transparência, 2025 | Dados abertos do governo federal | não conferida | Fonte: Portal da Transparência |
| `focus` | [Boletim Focus: expectativas de mercado](https://www.bcb.gov.br/publicacoes/focus) | Banco Central do Brasil | Focus, 18/12/2026 | ODbL | conferida (ODbL) | Contém informação do Banco Central, disponibilizada sob a ODbL |
| `foreigners` | [Censo 2022: estrangeiros e naturalizados (SIDRA 10157)](https://sidra.ibge.gov.br/tabela/10157) | IBGE | Censo 2022 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `funai_ti` | [Terras Indígenas](https://www.gov.br/funai/pt-br/atuacao/terras-indigenas/geoprocessamento-e-mapas) | FUNAI (Fundação Nacional dos Povos Indígenas) | FUNAI, 2026-12 | Dados abertos do governo federal | não conferida | Fonte: FUNAI |
| `ibge_biomas` | [Biomas do Brasil 1:250.000](https://www.ibge.gov.br/geociencias/informacoes-ambientais/vegetacao/15842-biomas.html) | IBGE | 2019, 1:250.000 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `ibge_border` | [Municípios da faixa de fronteira e cidades gêmeas](https://www.ibge.gov.br/geociencias/organizacao-do-territorio/estrutura-territorial/24073-municipios-da-faixa-de-fronteira.html) | IBGE | Faixa de Fronteira 2024 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `ibge_econ` | [PIB trimestral, desemprego e custo da construção](https://sidra.ibge.gov.br/) | IBGE | SIDRA, 2026 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `ibge_landcover` | [Monitoramento da Cobertura e Uso da Terra, grade de 1 km](https://www.ibge.gov.br/geociencias/informacoes-ambientais/cobertura-e-uso-da-terra/15831-cobertura-e-uso-da-terra-do-brasil.html) | IBGE | 2020 (série revisada 2022) | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `ibge_localidades` | [API de localidades do IBGE: municípios](https://servicodados.ibge.gov.br/api/docs/localidades) | IBGE | IBGE localities API, 2026 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `ibge_malhas` | [Malha municipal (API de malhas v3)](https://servicodados.ibge.gov.br/api/docs/malhas?versao=3) | IBGE | Malha v3, 5.570 municípios | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `ibge_popgrid` | [Grade Estatística do Censo 2022, células de 5 km](https://www.ibge.gov.br/geociencias/organizacao-do-territorio/estrutura-territorial/27385-grade-estatistica.html) | IBGE | Censo 2022 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `ibge_roads` | [Base Cartográfica Contínua 1:250.000 (BC250), versão 2025: rodovias estaduais](https://www.ibge.gov.br/geociencias/cartas-e-mapas/bases-cartograficas-continuas/15759-brasil.html) | IBGE | BC250, 2025 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE, BC250 |
| `ibge_sedes` | [Localidades do Brasil 2022 (sedes municipais)](https://www.ibge.gov.br/geociencias/organizacao-do-territorio/estrutura-territorial.html) | IBGE | Localidades do Brasil 2022 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `icmbio_ucs` | [Limites das unidades de conservação federais](https://www.gov.br/icmbio/pt-br/dados-icmbio/dados_geoespaciais) | ICMBio | ICMBio 2026-12-22 | Dados abertos do governo federal | não conferida | Fonte: ICMBio |
| `ideb` | [Ideb 2025, Índice de Desenvolvimento da Educação Básica](https://www.gov.br/inep/pt-br/areas-de-atuacao/pesquisas-estatisticas-e-indicadores/ideb) | INEP | Ideb 2025 | Dados abertos do governo federal | não conferida | Fonte: MEC/Inep |
| `inep` | [Censo da Educação Superior 2023](https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/microdados/censo-da-educacao-superior) | INEP | Censo da Educação Superior 2023 | Dados abertos do governo federal | não conferida | Fonte: INEP |
| `inep_flow` | [Taxas de rendimento escolar 2025: abandono](https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/indicadores-educacionais/taxas-de-rendimento-escolar) | INEP | Taxas de rendimento 2025 | Dados abertos do governo federal | não conferida | Fonte: INEP |
| `infant` | [Nascidos vivos (SINASC) e óbitos infantis (SIM)](https://datasus.saude.gov.br/informacoes-de-saude-tabnet/) | Ministério da Saúde / DataSUS | SINASC / SIM 2023-2025 | Dados abertos do governo federal | não conferida | Fonte: Ministério da Saúde, SINASC e SIM |
| `inpe_fires` | [BDQueimadas, focos do satélite de referência](https://terrabrasilis.dpi.inpe.br/queimadas/) | INPE (Instituto Nacional de Pesquisas Espaciais) | INPE 2025 | Dados abertos (citar o INPE) | não conferida | INPE, Programa Queimadas |
| `inss` | [Benefícios do INSS por município](https://www.gov.br/previdencia/pt-br/assuntos/previdencia-social/estatisticas-municipais-2000-a-2022) | Ministério da Previdência Social | INSS, 2024 | Dados abertos do governo federal | não conferida | Fonte: Ministério da Previdência Social |
| `mapbiomas_mined` | [MapBiomas Coleção 11, substâncias mineradas por município](https://brasil.mapbiomas.org/) | MapBiomas | MapBiomas 11, 2025 | CC BY 4.0 | conferida (CC BY 4.0) | Projeto MapBiomas, Coleção 11 (CC BY 4.0) |
| `mcmv` | [Minha Casa, Minha Vida: moradias contratadas por município](https://www.gov.br/cidades/pt-br/acesso-a-informacao/acoes-e-programas/habitacao/programa-minha-casa-minha-vida/bases-de-dados-do-programa-minha-casa-minha-vida) | Ministério das Cidades | Ministério das Cidades, 11/2026 | Dados abertos do governo federal | não conferida | Fonte: Ministério das Cidades |
| `military_units` | [Organizações militares no Programa Forças no Esporte](https://www.gov.br/defesa/pt-br/assuntos/programas-sociais/programa-forcas-no-esporte) | Ministério da Defesa | Profesp, 2020 (lista parcial) | Dados abertos do governo federal | não conferida | Fonte: Ministério da Defesa |
| `mjsp_perfil` | [Perfil das Instituições de Segurança Pública 2026](https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica/pesquisaperfil) | Ministério da Justiça e Segurança Pública | Pesquisa Perfil 2026, ano-base 2025 | Dados abertos do governo federal | não conferida | Fonte: MJSP, Pesquisa Perfil |
| `munic` | [Servidores das prefeituras (Munic)](https://www.ibge.gov.br/estatisticas/sociais/saude/10586-pesquisa-de-informacoes-basicas-municipais.html) | IBGE | IBGE, Munic 2025 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE, Munic 2025 |
| `natural_earth` | [Natural Earth 1:10m (países, lagos, rios)](https://www.naturalearthdata.com/) | Natural Earth | Natural Earth v5.1.2 (1:10m) | Domínio público | conhecimento geral, página não lida | Made with Natural Earth |
| `ons_grid` | [Linhas de transmissão e subestações](https://dados.ons.org.br/dataset/linhas_transmissao) | ONS (Operador Nacional do Sistema Elétrico) | ONS, downloaded 2026-12 | CC BY | conferida (CC BY) | ONS, Portal de Dados Abertos (CC BY) |
| `ons_reservoirs` | [Reservatórios do SIN: cadastro, dados hidrológicos diários e energia armazenada](https://dados.ons.org.br/) | ONS (Operador Nacional do Sistema Elétrico) | ONS 2026-12-23 | CC BY | conferida (CC BY) | ONS, Portal de Dados Abertos (CC BY) |
| `pe_de_meia` | [Pé-de-Meia: estudantes e valor pago por município](https://portaldatransparencia.gov.br/download-de-dados/pe-de-meia) | Portal da Transparência (CGU) | Portal da Transparência, 2025 e 06/2026 | Dados abertos do governo federal | não conferida | Fonte: Portal da Transparência (CGU) |
| `prf` | [Acidentes em rodovias federais](https://www.gov.br/prf/pt-br/acesso-a-informacao/dados-abertos/dados-abertos-da-prf) | Polícia Rodoviária Federal | PRF, 2025 | Dados abertos do governo federal | não conferida | Fonte: Polícia Rodoviária Federal |
| `prodes` | [PRODES, supressão anual da vegetação nativa](https://terrabrasilis.dpi.inpe.br/) | INPE | PRODES 2021-2025 | CC BY-SA 4.0 | conferida (CC BY-SA 4.0) | INPE, PRODES / TerraBrasilis (CC BY-SA 4.0) |
| `quilombola` | [Censo 2022: população quilombola (SIDRA 9578)](https://sidra.ibge.gov.br/tabela/9578) | IBGE | Censo 2022 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `receita` | [Arrecadação federal por estado e por município](https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/dados-abertos/receitadata/arrecadacao) | Receita Federal | Receita Federal, 2025 | Dados abertos da Receita Federal (citar a fonte) | não conferida | Fonte: Receita Federal |
| `regic` | [Regiões de Influência das Cidades (REGIC) 2018](https://www.ibge.gov.br/geociencias/organizacao-do-territorio/redes-e-fluxos-geograficos.html) | IBGE | REGIC 2018 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `rtn` | [Resultado do Tesouro Nacional: série histórica](https://www.tesourotransparente.gov.br/publicacoes/boletim-resultado-do-tesouro-nacional-rtn) | Tesouro Nacional | Tesouro Nacional, 2025 | ODbL | conferida (ODbL) | Contém informação do Tesouro Nacional, disponibilizada sob a ODbL |
| `school_census` | [Censo Escolar da Educação Básica 2025](https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/microdados/censo-escolar) | INEP | Censo Escolar 2025 | Dados abertos do governo federal | não conferida | Fonte: INEP |
| `senado` | [Gastos dos senadores](https://www12.senado.leg.br/dados-abertos) | Senado Federal | Senado, 2025-2026 | Dados abertos do governo federal | não conferida | Fonte: Senado Federal |
| `senado_votes` | [Senado: votações, senadores e propostas prontas para o plenário](https://www12.senado.leg.br/dados-abertos) | Senado Federal | Senado, 2023-2026 | Dados abertos | não conferida | Fonte: Senado Federal |
| `siape` | [Folha dos servidores civis federais (SIAPE)](https://portaldatransparencia.gov.br/servidores) | Controladoria-Geral da União, Portal da Transparência | SIAPE, 10/2026 | Dados abertos do governo federal | não conferida | Fonte: CGU, Portal da Transparência |
| `siconfi` | [Contas anuais de estados e municípios (Siconfi, DCA, anexo I-C)](https://siconfi.tesouro.gov.br/) | Tesouro Nacional | Tesouro Nacional, Siconfi, DCA 2025 | ODbL | conferida (ODbL) | Contém informação do Tesouro Nacional, disponibilizada sob a ODbL |
| `siconfi_areas` | [Gasto por área de estados, municípios e União (Siconfi, DCA, anexo I-E)](https://siconfi.tesouro.gov.br/) | Tesouro Nacional | Tesouro Nacional, Siconfi, DCA 2025 | ODbL | conferida (ODbL) | Contém informação do Tesouro Nacional, disponibilizada sob a ODbL |
| `siconfi_councils` | [Folha das câmaras municipais (Siconfi, RGF, anexo 1)](https://siconfi.tesouro.gov.br/) | Tesouro Nacional | Tesouro Nacional, Siconfi, RGF 2025 | ODbL | conferida (ODbL) | Contém informação do Tesouro Nacional, disponibilizada sob a ODbL |
| `siconfi_payroll` | [Gasto com pessoal de estados, municípios e União (Siconfi, DCA e RGF)](https://siconfi.tesouro.gov.br/) | Tesouro Nacional | Tesouro Nacional, Siconfi, DCA e RGF 2025 | ODbL | conferida (ODbL) | Contém informação do Tesouro Nacional, disponibilizada sob a ODbL |
| `sicor` | [Crédito rural contratado por município (SICOR)](https://dadosabertos.bcb.gov.br/dataset/matrizdadoscreditorural) | Banco Central do Brasil | SICOR, 2025 | ODbL | conferida (ODbL) | Contém informação do Banco Central, disponibilizada sob a ODbL |
| `sidra` | [SIDRA: Censo 2022, CEMPRE, PIB dos Municípios, PAM, PPM, PEVS](https://sidra.ibge.gov.br/) | IBGE | Censo 2022; CEMPRE 2024; PIB 2021 and 2023; PAM, PPM, PEVS 2025 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `sidra_br` | [Cadastro Central de Empresas 2024, Brasil (SIDRA 9528)](https://sidra.ibge.gov.br/tabela/9528) | IBGE | CEMPRE 2024 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `sim` | [Sistema de Informações sobre Mortalidade (SIM): causas externas](https://datasus.saude.gov.br/informacoes-de-saude-tabnet/) | Ministério da Saúde / DataSUS | SIM 2023-2025 | Dados abertos do governo federal | não conferida | Fonte: Ministério da Saúde, SIM |
| `sinesp` | [Ocorrências criminais registradas pelas polícias (Sinesp VDE)](https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica) | Ministério da Justiça e Segurança Pública | VDE 2023-2025 | Dados abertos do governo federal | não conferida | Fonte: MJSP, Sinesp VDE |
| `sinisa` | [SINISA 2026: água, esgoto e resíduos](https://www.gov.br/cidades/pt-br/acesso-a-informacao/acoes-e-programas/saneamento/sinisa/resultados-sinisa/2026) | Ministério das Cidades | SINISA 2026, ano de referência 2025 | Dados abertos do governo federal | não conferida | Fonte: Ministério das Cidades, SINISA |
| `siorg` | [Estrutura organizacional do Poder Executivo federal (SIORG)](https://estruturaorganizacional.dados.gov.br/) | Ministério da Gestão e da Inovação em Serviços Públicos | SIORG, 2026-12-25 | Dados abertos | não conferida | Fonte: Ministério da Gestão e da Inovação em Serviços Públicos |
| `sisdepen` | [SISDEPEN: vagas e presos de cada presídio](https://www.gov.br/senappen/pt-br/servicos/sisdepen) | Secretaria Nacional de Políticas Penais (SENAPPEN) | 2º semestre de 2025 | Dados abertos do governo federal | não conferida | Fonte: SENAPPEN, SISDEPEN |
| `transfers` | [Transferências obrigatórias da União por município (FPM e Fundeb)](https://www.tesourotransparente.gov.br/ckan/dataset/transferencias-obrigatorias-da-uniao-por-municipio) | Tesouro Nacional | Tesouro 2025 | ODbL | conferida (ODbL) | Contém informação do Tesouro Nacional, disponibilizada sob a ODbL |
| `tse` | [Resultado da eleição de 2026](https://dadosabertos.tse.jus.br/) | Tribunal Superior Eleitoral (TSE) | Eleições 2026 | Dados abertos do TSE (citar a fonte) | não conferida | Fonte: TSE |
| `tse_votes` | [Votos por candidato e partido, eleições de 2024 e 2026](https://dadosabertos.tse.jus.br/) | Tribunal Superior Eleitoral (TSE) | Eleições 2024 e 2026 | Dados abertos do TSE (citar a fonte) | não conferida | Fonte: TSE |
| `women_violence` | [Sinan: violência contra a mulher notificada pela saúde](https://datasus.saude.gov.br/informacoes-de-saude-tabnet/) | Ministério da Saúde / DataSUS | Sinan 2025 | Dados abertos do governo federal | não conferida | Fonte: Ministério da Saúde, Sinan |
| `works` | [Obrasgov.br: obras com recursos federais](https://www.gov.br/obrasgov) | MGI (Ministério da Gestão e da Inovação em Serviços Públicos) | Obrasgov 2026-12-24 | Dados abertos do governo federal | não conferida | Fonte: Obrasgov.br |
| `worldclim` | [WorldClim 2.1, médias climáticas de 1970 a 2000](https://www.worldclim.org/data/worldclim21.html) | WorldClim (Fick e Hijmans, 2017) | WorldClim 2.1, 1970-2000 | Uso não comercial, sem redistribuição | conferida | WorldClim 2.1 (Fick e Hijmans, 2017) |
| `worldclim_future` | [WorldClim CMIP6, clima projetado para 2041 a 2060](https://www.worldclim.org/data/cmip6/cmip6climate.html) | WorldClim, com os modelos do CMIP6 | SSP2-4.5, 24 modelos | Uso não comercial, sem redistribuição | mesma licença de `worldclim` | WorldClim 2.1, CMIP6 |

## ODbL: usinas da ANEEL (SIGA)

O SIGA é publicado sob a [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/), que exige atribuição e
**compartilhamento pela mesma licença** de bases derivadas usadas publicamente. O que deriva dele aqui:

- `web/data/resources.json`: itens e totais com `"source": "aneel_siga"` (usinas);
- `web/data/states.json`: o bloco `energy` (MW por fonte);
- `web/data/wonders.json`: a potência das grandes hidrelétricas;
- o que os painéis e conselheiros somam a partir desses campos.

Trate essas partes como disponíveis sob a ODbL, com o crédito "Contém informação do SIGA/ANEEL, disponibilizada sob a
ODbL", e não as misture com dados de licença incompatível. Elas ficam identificáveis pelo `source`, para que possam ser
separadas. Antes de publicar, decida a licença dos JSON com essa obrigação em vista.

## ODbL e CC BY-SA: Tesouro e INPE

As mesmas obrigações de atribuição e compartilhamento valem para o que deriva de `transfers` (ODbL): as colunas `fpm` e `fundeb`, o bloco `transfers` e a
lente `transfers`; de `siconfi` (ODbL): as colunas `iptu`, `iss`, `itbi` e `icms_pc`, o bloco `taxes` e as lentes `icms` e `own_taxes`; de `capag` (ODbL): as colunas `credit_grade`, `town_debt`, `town_revenue`,
`spend_share` e `cash_share`, o bloco `credit` e a lente `credit`; de `siconfi_payroll` (ODbL): a coluna `town_payroll`, os blocos `accounts` de `web/data/payroll.json` e a lente `town_payroll`; de `siconfi_councils` (ODbL): os blocos `council` de `web/data/payroll.json`; de `siconfi_areas` (ODbL): todo o `web/data/spending.json`; de `bcb`, `focus` e `rtn` (ODbL): quase todo o `web/data/outlook.json`; e de `prodes` (CC BY-SA 4.0): a coluna `cleared`, o bloco `clearing` e a lente `clearing`. Eles estão nos mesmos arquivos JSON que os demais
dados, identificados por esses nomes. Antes de vender ou publicar, decida se é preciso separá-los em arquivos próprios.

## Outros dados do repositório

`pipeline/data/wonders_br.json` é uma tabela mantida à mão para as maravilhas:

- Patrimônio Mundial: cada item aponta a página na [UNESCO](https://whc.unesco.org/). O site recusou acesso automatizado; a
  lista e as coordenadas vieram do [Wikidata](https://www.wikidata.org/) (CC0). Confira contra a lista oficial.
- Coordenadas de picos, cachoeiras e monumentos: Wikidata (CC0).
- Visitação de 2025 em unidades federais: números do ICMBio **citados pela imprensa e transcritos à mão**.
- Universidades: contagem de docentes distintos da CAPES 2024 (só contagens).
- A seleção de marcos é escolha editorial (`"curated": true`). Nove dos doze são tombados pelo Iphan: o código de cada um
  (`metrics.iphan`) foi conferido em 24/12/2026 na camada pública `SICG:Bem_Protecao` do
  [servidor de mapas do Iphan](https://geoserver.iphan.gov.br/geoserver/ows?service=WFS&version=2.0.0&request=GetCapabilities).
  Só o código é citado; o servidor não informa termos de uso, e nenhum outro dado dele foi copiado.

## Valores corrigidos à mão

`pipeline/data/corrections_br.json` tem os valores que o mapa troca porque o publicado está errado, cada um com o motivo, o documento oficial e o endereço: relatório fiscal
da prefeitura no Siconfi (RREO e RGF de 2025), tribunais de contas de SP, PR, MA, ES e PB e uma lei municipal. Sem documento, o valor fica vazio. O caso de cada um está no Almanaque.

## Salário de prefeitos, vices e vereadores (`elected_pay`)

**Não é uma publicação oficial.** Não existe fonte nacional oficial. O projeto aberto [Orçamento Brasileiro](https://orcamentobrasileiro.com.br/) lê todo mês a consulta de remuneração do portal de cada
prefeitura e câmara e publica um arquivo com uma linha por pessoa e mês. Usamos só esse arquivo publicado (versão 2026-12-15): os coletores dele não foram executados e nenhum portal foi visitado.

- O arquivo traz nomes e fica em `data/`. Sai de lá só o valor do cargo por município, com o mês.
- A regra do mês normal está em `pipeline/sources/elected_pay.py` e em `DECISIONS.md`.
- Conferência em 24/12/2026 com os tribunais de contas de PB, ES, CE, MA e PR (333 municípios, tolerância de 2%): 266 de 276 prefeitos, 257 de 260 vices e 151 de 153 vereadores iguais.
  Os outros 22 estados não foram conferidos.

## Pontos de atenção (`audit.json`)

Não é uma fonte nova: é uma revisão manual, de 24/12/2026, dos valores de dinheiro público que já estão no mapa ou que foram recusados na importação. Cada caso traz os links do que foi consultado:
dados abertos dos tribunais de contas, do Tesouro, da CGU, do TCU e do STF, páginas de órgãos públicos e, só como contexto, imprensa. O texto fica em `pipeline/data/audit_br.json`.

- Só foram lidas páginas públicas. Página que recusa leitura automática não foi contornada, e o caso diz que ela não pôde ser aberta.
- Nenhum nome de pessoa entra no registro.

## Dados pessoais

O arquivo de docentes da CAPES (`data/raw/capes/`) traz nomes, documentos e ano de nascimento. O pipeline guarda **somente
contagens**. `data/` está no `.gitignore` e `pipeline package` recusa publicar cópia de `data/raw` ou `data/interim`.
Nunca faça commit nem envie esse arquivo.

O mesmo vale para `data/raw/siape`, `data/raw/senado`, `data/raw/camara` e `data/raw/elected_pay`, que trazem nomes e pagamentos de pessoas. Só somas, contagens, médias e o valor de cada cargo
chegam a `data/interim` e a `web/data`, e nenhum grupo com menos de 10 pessoas aparece.

## Projeto original

[usaciv](https://karpathy.ai/usaciv/), © 2026 Andrej Karpathy, licença MIT (ver `LICENSE`).
