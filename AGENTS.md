# Brasil em Hexágonos: guide for agents

A static site that draws real, public Brazilian data on a hex map. A Python pipeline turns official files into JSON; plain
JavaScript modules draw it on a canvas. Fork of `usaciv` (MIT), so some names are American: `county` = municipality,
`cbsa` = city, `fips` = state code.

`data/raw` → **sources** (`pipeline/sources/`) → `data/interim` → **builders** (`pipeline/build/`) → `web/data` → `web/js` → `dist/`

## Which document to trust

| Question | Read |
|---|---|
| Why is it done this way? What are the limits of a number? | `docs/DECISIONS.md`: read it before changing geography, a statistic or its wording |
| What data exists, where is it shown, and what is missing for the president game? | `docs/DATA_INDEX.md`: start here to find a dataset |
| What is in a data file, field by field? Pipeline and browser conventions | `docs/DATA_CONTRACTS.md`, the only binding contract |
| Where does the data come from, under which licence? | `docs/SOURCES.md` |
| Which icon ids exist? | `docs/ICONS.md` |
| How should the interface look? | `design-system/README.md`; open `design-system/index.html` for every component |
| What may an extension call? | the header of `web/js/ext/index.js` |
| What was researched and rejected before the build? | `docs/history/`: a record, out of date in places. The documents above win |

Formulas live in code: columns in `pipeline/build/munibase.py`, yields and shared figures in `yields.py`, lenses in
`lenses.py`. Each module opens with a comment that explains it.

## Rules that are easy to break

- **Unknown is `null`, zero is a measurement.** A withheld or unpublished value stays `null` through every step.
- **State, city and national totals add up municipalities, never hexes.** The exceptions are listed in `docs/DECISIONS.md`.
- **The grid is frozen** (`pipeline/core/brgrid.py`). Every layer reuses it.
- **Every text exists in Portuguese and English:** `name` + `name_en` in data, `T("pt", "en")` and `tx(obj, "name")` in JS.
  Numbers are formatted only by `web/js/format.js`.
- **A lens formula exists twice**, in `web/js/lensEngine.js` and `pipeline/build/lenses.py: hex_values`. Change both.
- **`web/data` is generated and committed.** Change the builder and rebuild; the JSON itself is output.
- **An odd public-money value is recorded and investigated, never just dropped.** A value an import refuses needs a case in `pipeline/data/audit_br.json`; the statuses and wording rules are in
  `docs/DECISIONS.md`, "Points of attention". No accusing word without an official finding, and no names.
- **`data/raw/capes` holds personal data** (names, document numbers). Only counts may leave `data/`, which stays out of git.
- **Colours, fonts and ornaments come from the design system.** `web/css/tokens.css` is output: change `design-system/src/` and run
  `python3 design-system/src/build.py`. Every drawing is our own; never add an image, icon or font from a game.
- The product's text avoids the names of the game series and its trademarks; `check` enforces the list.

## Commands

Run from the repository root.

```sh
.venv/bin/python -m pipeline build [name ...]     # rebuild what changed (needs data/interim); --force, --deps
.venv/bin/python -m pipeline check                # contracts, totals, sizes: expect 0 fail; size and empty-hex warnings are known
.venv/bin/python -m pytest -q                     # all Python tests (unittest finds only about half)
PLAYWRIGHT=<path to playwright-core> node --test tests/js/*.test.mjs    # needs Google Chrome; without PLAYWRIGHT the browser tests are skipped
.venv/bin/python -m pipeline package              # writes dist/; uploads nothing
```

A clone has `web/data` but no `data/`: the site runs, and about 30 Python tests that need downloads skip. Building needs
`data/interim`, so run `pipeline all` once first (about 2.2 GB). Look at a visual change in a browser at desktop and phone width.

## Worktrees

A Claude session that starts in a worktree gets its own `data/`, `dist/` and `.venv/`, cloned from the main checkout by
`scripts/setup_worktree.sh` (a hook in `.claude/settings.json`). For a worktree made by hand, run that script inside it.
The clones are independent: a rebuild, download or `pip install` stays in its worktree and is lost with it. `dist/` shows the
main checkout's last package, so run `pipeline package` before looking at a change in the browser.

## Add a statistic

Worked example: commits `7f2a25b` (violence data, map and panels) and `b18c441` (the same data in City View).

1. **Source:** a `Source` subclass in `pipeline/sources/` (`bolsa.py` is a short model) with `info`, `info_en` and, if it
   reads another interim, `requires`. Its licence text must be in `LICENSE_EN` (`pipeline/build/catalog.py`). Add its row to
   `docs/SOURCES.md`. Settle whether a municipality missing from the file means 0 or unknown, and handle 5101837 (Boa
   Esperança do Norte), which has no row among the 5,570. Then run `pipeline fetch <id>` and `pipeline process <id>`.
2. **Municipal column:** `munibase.py` (`INTERIMS`, `OPTIONAL`, then `_other_sources`), described in `counties.py`:
   `main_fields()` if a lens or panel uses it, otherwise `more_fields()`. Store counts, not rates, so that cities and states
   can add them up.
3. **City, state and national figure:** `economy()` in `yields.py`.
4. **Lens** (optional): `definitions()` in `lenses.py`, icon `l-<id>` in `web/js/icons.js` and `docs/ICONS.md`, a short unit
   in `web/js/ui/lenses.js`.
5. **Screens:** a city appears in two places, the side panel (`web/js/ui/cityPanel.js`) and the full-screen City View
   (`web/js/ext/cityView/screen.js`). Then `statePanel.js`, `muniPanel.js`, the rows that city and state share
   (`amenities()` in `infoPanel.js`), the hex tooltip (`tooltip.js`), the Almanac (`pedia.js`) and the Explorer
   (`web/js/ext/advisors/core/metrics.js`).
6. **Checks:** `MUNI_KEYS`, `ECON_KEYS` and `LENS_IDS` in `pipeline/check.py`, `IDS` in `tests/test_lenses_br.py`, and a test
   that ties a total to the published one. A lens with a new kind of formula also goes in `PICK`
   (`tests/make_lens_fixture.py`); then run `.venv/bin/python -m tests.make_lens_fixture`.
7. **Documents:** the field in `docs/DATA_CONTRACTS.md`; the subject in `docs/DATA_INDEX.md`; the choice and its limits in `docs/DECISIONS.md`.

Done when a known place's figure matches the publisher's own table, a city of several municipalities equals their sum,
`check` reports 0 fail and both test suites pass. Commit the rebuilt `web/data` with the code.
