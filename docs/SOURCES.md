# Fontes

Todas as fontes são públicas, sem login. O endereço exato, a data, o tamanho e o SHA-256 de cada arquivo usado estão em
`web/data/sources.json` (e em `data/raw/<id>/manifest.json` depois do download).

**Sobre as licenças.** A licença MIT deste repositório cobre **o código**, não os dados. A coluna "Licença" repete o que o
módulo em `pipeline/sources/` registra. A coluna "Conferência" diz o que foi de fato verificado na pesquisa do projeto:
"não conferida" quer dizer que nenhuma página de licença do publicador foi lida. Antes de publicar, confirme essas.
Isto não é parecer jurídico.

| id | Fonte | Publicador | Ano / edição | Licença | Conferência | Atribuição |
|---|---|---|---|---|---|---|
| `anac_airports` | [Aeródromos públicos e estatísticas do transporte aéreo](https://www.gov.br/anac/pt-br/assuntos/dados-e-estatisticas) | ANAC (Agência Nacional de Aviação Civil) | ANAC 2025 | Dados abertos | não conferida | Fonte: ANAC |
| `aneel_siga` | [SIGA, usinas de geração de energia elétrica](https://dadosabertos.aneel.gov.br/dataset/siga-sistema-de-informacoes-de-geracao-da-aneel) | ANEEL (Agência Nacional de Energia Elétrica) | SIGA 2026-12-01 | ODbL | conferida (ODbL) | Contém informação do SIGA/ANEEL, disponibilizada sob a ODbL |
| `anm_mines` | [SIGMINE, concessões de lavra](https://geo.anm.gov.br/) | ANM (Agência Nacional de Mineração) | SIGMINE, 2026-12 | Dados abertos do governo federal | não conferida | Fonte: ANM |
| `anp_fields` | [Campos de petróleo e gás e produção por poço](https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos) | ANP (Agência Nacional do Petróleo, Gás Natural e Biocombustíveis) | ANP 10-2026 | Dados abertos do governo federal | não conferida | Fonte: ANP |
| `bolsa` | [Bolsa Família e CadÚnico por município](https://aplicacoes.mds.gov.br/sagi/) | Ministério do Desenvolvimento e Assistência Social (MDS) | MDS, 11/2026 | Dados abertos do governo federal | não conferida | Fonte: Ministério do Desenvolvimento e Assistência Social |
| `capes` | [Docentes da pós-graduação em 2024](https://dadosabertos.capes.gov.br/) | CAPES (Ministério da Educação) | CAPES 2024 | CC BY | declarada na API do portal (CC BY) | CAPES, Dados Abertos (CC BY) |
| `cfem` | [CFEM, royalties da mineração por município](https://sistemas.anm.gov.br/arrecadacao/) | ANM (Agência Nacional de Mineração) | CFEM 2025 | Dados abertos do governo federal | não conferida | Fonte: ANM |
| `cnes` | [Hospitais e Leitos (CNES) 2026](https://dadosabertos.saude.gov.br/dataset/hospitais-e-leitos) | Ministério da Saúde / DataSUS | CNES, 11/2026 | Dados abertos do governo federal | não conferida | Fonte: Ministério da Saúde / DataSUS |
| `comex` | [Comex Stat, comércio exterior por unidade da Receita](https://comexstat.mdic.gov.br/) | MDIC | Comex Stat 2025 | Dados abertos | não conferida | Fonte: MDIC |
| `copernicus_dem` | [Copernicus DEM GLO-90, quadrícula de Fernando de Noronha](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) | ESA / Copernicus | 2021 | Uso livre com atribuição | conhecimento geral, página não lida | © DLR e.V. 2010-2014 e © Airbus Defence and Space GmbH 2014-2018, fornecido pelo COPERNICUS (União Europeia e ESA) |
| `dnit_ports` | [Instalações portuárias da ANTAQ (geosserviços do DNIT)](https://servicos.dnit.gov.br/dnitgeo/) | DNIT / ANTAQ | DNIT geoservices, 2026-12 | Dados abertos do governo federal | não conferida | Fonte: DNIT / ANTAQ |
| `dnit_rail` | [Ferrovias brasileiras (geosserviços do DNIT)](https://servicos.dnit.gov.br/dnitgeo/) | DNIT | DNIT geoservices, 2026-12 | Dados abertos do governo federal | não conferida | Fonte: DNIT |
| `dnit_roads` | [SNV 202610A, Sistema Nacional de Viação (rodovias federais)](https://www.gov.br/dnit/pt-br/assuntos/atlas-e-mapas/pnv-e-snv) | DNIT | SNV 202610A | Dados abertos do governo federal | não conferida | Fonte: DNIT |
| `dnit_waterways` | [Hidrovias navegáveis da ANTAQ (geosserviços do DNIT)](https://servicos.dnit.gov.br/dnitgeo/) | DNIT / ANTAQ | DNIT geoservices, 2026-12 | Dados abertos do governo federal | não conferida | Fonte: DNIT / ANTAQ |
| `etopo` | [ETOPO 2022, modelo global de relevo de 1 minuto de arco](https://www.ncei.noaa.gov/products/etopo-global-relief-model) | NOAA National Centers for Environmental Information | ETOPO 2022 v1, 60" | Domínio público (governo dos EUA) | conhecimento geral, página não lida | NOAA NCEI, ETOPO 2022 |
| `funai_ti` | [Terras Indígenas](https://www.gov.br/funai/pt-br/atuacao/terras-indigenas/geoprocessamento-e-mapas) | FUNAI (Fundação Nacional dos Povos Indígenas) | FUNAI, 2026-12 | Dados abertos do governo federal | não conferida | Fonte: FUNAI |
| `ibge_biomas` | [Biomas do Brasil 1:250.000](https://www.ibge.gov.br/geociencias/informacoes-ambientais/vegetacao/15842-biomas.html) | IBGE | 2019, 1:250.000 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `ibge_landcover` | [Monitoramento da Cobertura e Uso da Terra, grade de 1 km](https://www.ibge.gov.br/geociencias/informacoes-ambientais/cobertura-e-uso-da-terra/15831-cobertura-e-uso-da-terra-do-brasil.html) | IBGE | 2020 (série revisada 2022) | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `ibge_localidades` | [API de localidades do IBGE: municípios](https://servicodados.ibge.gov.br/api/docs/localidades) | IBGE | IBGE localities API, 2026 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `ibge_malhas` | [Malha municipal (API de malhas v3)](https://servicodados.ibge.gov.br/api/docs/malhas?versao=3) | IBGE | Malha v3, 5.570 municípios | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `ibge_popgrid` | [Grade Estatística do Censo 2022, células de 5 km](https://www.ibge.gov.br/geociencias/organizacao-do-territorio/estrutura-territorial/27385-grade-estatistica.html) | IBGE | Censo 2022 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `ibge_sedes` | [Localidades do Brasil 2022 (sedes municipais)](https://www.ibge.gov.br/geociencias/organizacao-do-territorio/estrutura-territorial.html) | IBGE | Localidades do Brasil 2022 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `icmbio_ucs` | [Limites das unidades de conservação federais](https://www.gov.br/icmbio/pt-br/dados-icmbio/dados_geoespaciais) | ICMBio | ICMBio 2026-12-22 | Dados abertos do governo federal | não conferida | Fonte: ICMBio |
| `ideb` | [Ideb 2025, Índice de Desenvolvimento da Educação Básica](https://www.gov.br/inep/pt-br/areas-de-atuacao/pesquisas-estatisticas-e-indicadores/ideb) | INEP | Ideb 2025 | Dados abertos do governo federal | não conferida | Fonte: MEC/Inep |
| `inep` | [Censo da Educação Superior 2023](https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/microdados/censo-da-educacao-superior) | INEP | Censo da Educação Superior 2023 | Dados abertos do governo federal | não conferida | Fonte: INEP |
| `inpe_fires` | [BDQueimadas, focos do satélite de referência](https://terrabrasilis.dpi.inpe.br/queimadas/) | INPE (Instituto Nacional de Pesquisas Espaciais) | INPE 2025 | Dados abertos (citar o INPE) | não conferida | INPE, Programa Queimadas |
| `mapbiomas_mined` | [MapBiomas Coleção 11, substâncias mineradas por município](https://brasil.mapbiomas.org/) | MapBiomas | MapBiomas 11, 2025 | CC BY 4.0 | conferida (CC BY 4.0) | Projeto MapBiomas, Coleção 11 (CC BY 4.0) |
| `natural_earth` | [Natural Earth 1:10m (países, lagos, rios)](https://www.naturalearthdata.com/) | Natural Earth | Natural Earth v5.1.2 (1:10m) | Domínio público | conhecimento geral, página não lida | Made with Natural Earth |
| `ons_grid` | [Linhas de transmissão e subestações](https://dados.ons.org.br/dataset/linhas_transmissao) | ONS (Operador Nacional do Sistema Elétrico) | ONS, downloaded 2026-12 | CC BY | conferida (CC BY) | ONS, Portal de Dados Abertos (CC BY) |
| `regic` | [Regiões de Influência das Cidades (REGIC) 2018](https://www.ibge.gov.br/geociencias/organizacao-do-territorio/redes-e-fluxos-geograficos.html) | IBGE | REGIC 2018 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `sidra` | [SIDRA: Censo 2022, CEMPRE, PIB dos Municípios, PAM, PPM, PEVS](https://sidra.ibge.gov.br/) | IBGE | Censo 2022; CEMPRE 2024; PIB 2021 and 2023; PAM, PPM, PEVS 2025 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `sidra_br` | [Cadastro Central de Empresas 2024, Brasil (SIDRA 9528)](https://sidra.ibge.gov.br/tabela/9528) | IBGE | CEMPRE 2024 | Dados abertos do IBGE (citar a fonte) | não conferida | Fonte: IBGE |
| `sim` | [Sistema de Informações sobre Mortalidade (SIM): causas externas](https://datasus.saude.gov.br/informacoes-de-saude-tabnet/) | Ministério da Saúde / DataSUS | SIM 2023-2025 | Dados abertos do governo federal | não conferida | Fonte: Ministério da Saúde, SIM |
| `sinesp` | [Ocorrências criminais registradas pelas polícias (Sinesp VDE)](https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica) | Ministério da Justiça e Segurança Pública | VDE 2023-2025 | Dados abertos do governo federal | não conferida | Fonte: MJSP, Sinesp VDE |
| `tse` | [Resultado da eleição de 2026](https://dadosabertos.tse.jus.br/) | Tribunal Superior Eleitoral (TSE) | Eleições 2026 | Dados abertos do TSE (citar a fonte) | não conferida | Fonte: TSE |
| `tse_votes` | [Votos por candidato e partido, eleições de 2024 e 2026](https://dadosabertos.tse.jus.br/) | Tribunal Superior Eleitoral (TSE) | Eleições 2024 e 2026 | Dados abertos do TSE (citar a fonte) | não conferida | Fonte: TSE |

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

## Dados pessoais

O arquivo de docentes da CAPES (`data/raw/capes/`) traz nomes, documentos e ano de nascimento. O pipeline guarda **somente
contagens**. `data/` está no `.gitignore` e `pipeline package` recusa publicar cópia de `data/raw` ou `data/interim`.
Nunca faça commit nem envie esse arquivo.

## Projeto original

[usaciv](https://karpathy.ai/usaciv/), © 2026 Andrej Karpathy, licença MIT (ver `LICENSE`).
