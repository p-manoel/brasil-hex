# Brasil em Hexágonos

O país real como um mapa de estratégia: o Brasil em hexágonos de 25 km, com 467 cidades, 27 unidades da federação, 5.570
municípios, lentes (renda, escolaridade, saneamento, biomas, queimadas e outras), recursos, rodovias, ferrovias, áreas
protegidas e maravilhas. Tudo vem de dados públicos. É um site estático: HTML, JavaScript e arquivos JSON, sem servidor,
sem rastreamento e sem dependências no navegador. Em português, com versão em inglês.

**No ar:** <https://p-manoel.github.io/brasil-hex/>

**Adaptação de [usaciv](https://karpathy.ai/usaciv/), de Andrej Karpathy** (© 2026, licença MIT; código original em
<https://karpathy.ai/usaciv/usaciv-source.zip>). Este projeto não é afiliado ao original.

## Rodar no seu computador

Com os dados já construídos (`web/data/`), basta servir a pasta `web/`:

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory web
```

e abrir <http://127.0.0.1:8765>. (Abrir o `index.html` direto do disco não funciona.)

## Construir os dados

Precisa de Python 3.14.

```sh
python3.14 -m venv .venv
.venv/bin/pip install -r requirements.lock
```

**Com internet** (baixa as fontes, cerca de 2,2 GB em `data/raw/`, processa, constrói e confere):

```sh
.venv/bin/python -m pipeline all
```

**Sem internet**, depois que os arquivos já foram baixados:

```sh
.venv/bin/python -m pipeline all --offline
```

Se faltar algum arquivo, o comando diz qual fonte e para antes de processar. Passo a passo:

| Comando | O que faz |
|---|---|
| `python -m pipeline list` | fontes e construtores |
| `python -m pipeline fetch [fonte]` | baixa (usa o cache; `--force` baixa de novo) |
| `python -m pipeline process [fonte]` | `data/raw` → `data/interim` |
| `python -m pipeline build [construtor]` | `data/interim` → `web/data` (`--force`, `--deps`) |
| `python -m pipeline check` | confere os contratos, os totais e o tamanho dos arquivos |
| `python -m pipeline serve` | serve `web/` |
| `python -m pipeline package` | monta `dist/`, pronto para qualquer hospedagem estática |

(Use `.venv/bin/python` no lugar de `python`.)

## Publicar

`package` cria `dist/` com o site e a licença. CSS, JavaScript e dados ficam em `dist/a/<versão>/` e podem ter cache longo;
sirva `index.html` com cache curto e ative a compressão gzip ou brotli. O comando **não envia nada**.

Quem publica é o GitHub Actions ([pages.yml](.github/workflows/pages.yml)): cada push na `main` põe o site no GitHub Pages.
Para publicar uma cópia sua, leia antes as licenças em [docs/SOURCES.md](docs/SOURCES.md) e troque os endereços no começo
de `web/index.html`.

## Testes

```sh
.venv/bin/python -m pytest -q
node --test tests/js/*.test.mjs   # com PLAYWRIGHT=<pasta do playwright-core> e o Google Chrome, roda também os testes no navegador
```

## Organização

| Pasta | Conteúdo |
|---|---|
| `pipeline/sources/` | um módulo por fonte: baixar e processar |
| `pipeline/build/` | construtores dos JSON |
| `pipeline/core/` | grade, projeção, downloads, armazenamento |
| `web/` | o site |
| `docs/` | [decisões e seus motivos](docs/DECISIONS.md), [contratos dos dados](docs/DATA_CONTRACTS.md), [fontes](docs/SOURCES.md), ícones, [histórico](docs/history/README.md) |

Para mudar o projeto, com ou sem um agente de IA, comece por [AGENTS.md](AGENTS.md).

## Limites

- Os anos variam por tema (Censo 2022, PIB 2021 e 2023, CAPES 2024, empresas 2024); cada lente mostra o seu.
- Totais de estados e do país são somas de municípios, não de hexágonos. Um hexágono mistura os municípios que cobre.
- Valor desconhecido ou sob sigilo aparece como desconhecido, nunca como zero.
- Recursos mostram só os locais acima de um corte; não são a produção total.

## Licença e créditos

Código: MIT (ver [LICENSE](LICENSE)), mantido o aviso de Andrej Karpathy. **A licença MIT não cobre os dados**, que seguem
os termos de cada publicador ([docs/SOURCES.md](docs/SOURCES.md)). Em especial:

- **ODbL** (atribuição e compartilhamento pela mesma licença): o que deriva da ANEEL (SIGA), do Tesouro Nacional e do Banco Central.
- **CC BY-SA 4.0:** o que deriva do desmatamento do INPE (PRODES).
- **WorldClim 2.1** (temperatura e chuva): só uso não comercial, e a redistribuição exige permissão do WorldClim. Não reutilize
  esses valores a partir daqui; peça-os ao [WorldClim](https://www.worldclim.org/about.html).

`docs/SOURCES.md` lista os campos de cada caso.

---

## English

**Brazil in Hexes** draws the real country as a strategy map: 25 km hexes, 467 cities, 27 federative units, 5,570
municipalities, lenses, resources, roads, railways, protected areas and wonders, all from public data. It is a static site
with no server, no tracking and no browser dependencies, in Portuguese and English (`?lang=en`).

It is an **adaptation of [usaciv](https://karpathy.ai/usaciv/) by Andrej Karpathy** (© 2026, MIT licence; original source at
<https://karpathy.ai/usaciv/usaciv-source.zip>). This project is not affiliated with the original.

**Run it** with the built data: `python3 -m http.server 8765 --bind 127.0.0.1 --directory web`, then open
<http://127.0.0.1:8765>.

**Build it** (Python 3.14): `python3.14 -m venv .venv && .venv/bin/pip install -r requirements.lock`, then
`.venv/bin/python -m pipeline all` (downloads about 2.2 GB), or `... all --offline` once the files are cached. `check`
validates the data; `package` writes a static `dist/` and uploads nothing.

**Test:** `.venv/bin/python -m pytest -q` and `node --test tests/js/*.test.mjs`.

**Change it:** start with [AGENTS.md](AGENTS.md); the reasons behind the map and its numbers are in
[docs/DECISIONS.md](docs/DECISIONS.md).

**Licences:** the code is MIT. The data is **not**: each publisher's terms apply, listed in
[docs/SOURCES.md](docs/SOURCES.md). What derives from ANEEL (SIGA), the National Treasury and the Central
Bank is under the ODbL, and INPE's deforestation (PRODES) under CC BY-SA 4.0: both require attribution and share-alike.
WorldClim 2.1 (temperature and rain) is for non-commercial use only and may not be redistributed without its permission, so
do not reuse those values from here.
