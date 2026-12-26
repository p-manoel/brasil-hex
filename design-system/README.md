The interface of a strategy game about governing Brazil: dark navy glass over a bright map, edged in brushed gold. The map is the protagonist. The interface sits on its edges, opens on request and always says who can decide.

## Content

- Write in Portuguese first, with an English sibling for every string. Address the player as "você".
- Buttons are verbs: SANCIONAR, VETAR, ENCERRAR O MÊS. Titles are names, up to four words: ENCHENTE NO RECIFE.
- Show the gain before the cost, and both before the click: "+188 vagas", then "R$ 3,1 mi, 6 meses".
- When the law gives a decision to someone else, keep the action visible and say who decides: "A pauta é da presidência da Câmara".
- Numbers are short and formatted by `web/js/format.js`: "10,9 tri", "3,8 mi". Unknown is a dash; zero is a measurement.
- Mark what is simulated. A real figure ends its tooltip with the source and year.
- No emoji. No party logos, no accusing word about public money.
- People on screen are invented. No portrait may resemble or name a real person; a bloc of Congress is a colour, an emblem and an invented figure.

## Colour

- `ground`, `panel` and `panel-raised` are the only surfaces. `row` is for things that can be clicked in a list.
- Gold means structure and choice. `gold-200` is the title, the active tab, the selected border and the focus ring. `gold-500` outlines panels. The gradient from `gold-100` to `gold-700` is the metal of ornaments and buttons.
- `text` for reading, `text-strong` for values, `text-muted` for notes. `text-muted` does not go on `row-hot`.
- `gold-term` marks a game term that opens an explanation. Do not use it as decoration.
- `positive` and `negative` always travel with a sign, an arrow shape or a word.
- The `y-*` colours belong to the yields in this order: people, money, food, production, knowledge, culture, approval, support. Never reuse one for something else.
- The `area-*` colours are card grounds. They run from almost black at the top to the token at the bottom.

## Type

- `Petrona` for titles, tabs, buttons, city names and the numbers of the top bar. Uppercase with wide spacing, except the top bar and the date.
- `Figtree` for everything that is read: descriptions, tooltips, lines, values in panels.
- One `title-window` per panel. Never set a paragraph in Petrona or in capitals.
- Both faces are free under the SIL Open Font License 1.1 and are served from `fonts/`.

## Space, shape and depth

- Rows, tiles and dock buttons are `space-2` apart. Panels have `space-6` at the sides. The interface keeps `space-4` from the edge of the screen.
- Corners are square. Round is reserved for dock rings, seals, medals and the turn wheel; a pill is always a tag.
- Three depths: the map, the interface over it, and one open thing over both. A framed panel never sits inside another.
- Ornament goes only on the top edge of a panel, under its title and at the ends of buttons and tabs. `bh-rule` for panels, `fleur` for windows and menus, `flourish` for confirmations.
- Four frames, each with its job: `bh-panel` (something opened from the map), `bh-window` (a whole system), `bh-plate` (a dialog, a menu, a tool of the map), `bh-lead` with `bh-side` (a bloc or a group).
- One `primary` button on a screen, and only where it closes that screen.

## The screen

| Place | What stays there |
|---|---|
| Top, full width | National numbers, date, almanac, menu |
| Top left | Systems of the government |
| Top right | Blocs of Congress and governors |
| Left edge | The open panel: city, state or action |
| Bottom left | Minimap, lenses, layers, search |
| Right edge | What happened this month |
| Bottom right | The turn wheel |
| Centre | A crisis or a full window, with the map darkened |

## Which component for which moment

| Moment | Use |
|---|---|
| A goal or a saved game | Toast |
| A new year, a law approved | Banner |
| Something in one place of the map | MapBubble |
| A story with two or three answers | Dialog |
| A crisis with prices to compare | Panel with Cards |
| A decision for the whole term | ScreenChoice |
| Talking to a bloc | Offer, then Deal |
| What to prepare next | BillRow, then Tree |
| What stays in force | Slots |
| Sending things to the states | ResourceGrid and SettlementRow |
| Orders to a federal team | UnitFlag, UnitPanel, PromotionTree |
| Where to build | HexYields with Breakdown |
| How the term is going | Goal, Milestones, Victory, Race |

## Portraits and scenes

- Portraits and the six landscapes are vector drawings made in code for this project (`src/art.mjs`). They are made of parts: skin, hair, clothes, glasses, sash.
- Show them in a hexagon on the ribbon, in a metal medallion in the council, in a ring in the choice of profile, and standing in front of cloth in a negotiation.
- Landscapes always carry a dark veil under text.

## Phone

- Upright: panels rise from the bottom and fill the width. The dock keeps three rings and two discs. The minimap goes away; its tools become a column at the left. The wheel is 140px wide with a counter.
- Sideways: the panel returns to the left, 400px wide.
- Every target is at least `space-touch`. Text fields use 16px. Tooltips open with a long press.
- Respect the safe areas of the screen at the top and bottom.

## Interaction and motion

- Hover and focus light the gold: the border on rows, the fill on buttons. Focus also gets a solid 2px `gold-200` ring, 3px away.
- Panels slide 16px and fade in over 160ms; tooltips fade in over 100ms after 300ms. With reduced motion, everything appears at once.
- Escape closes the top thing. The map never moves because a panel opened, except to keep the chosen city visible.
- The turn wheel is the only way to end the month, and it shows the next pending answer until there is none.

## Icons

- Use the app's own set (`web/js/icons.js`, listed in `docs/ICONS.md`): two-tone, one colour, on a 24px box.
- The eight yields have full-colour drawings, `c-*`, for tiles, the top bar and costs.
- `u-*` are interface marks, `rel-*` the three stances of a group and `c-mood1` to `c-mood5` the five moods.
- `BrasilHex.icon(id, size)` returns the SVG. An icon without text beside it needs an `aria-label`.
- All ornaments and icons are original drawings. Add new ones in the same way: never paste an image, icon or font from a game.

## Using the components

Put `bh` on the root element, load `components/bundle.css` and `components/bundle.js`, and copy the markup of a component's preview. Add `bh-phone` on the root below 700px. The app is plain JavaScript, so components are HTML and CSS classes, with no framework.

## Where it lives

- Open `index.html` in a browser to see every component and screen. The example numbers, votes and costs in them are illustrative.
- `src/` is the source: `tokens.py` (colours, type, space), `styles.py` and `bundle.src.css` (ornaments and components), `gen.mjs`, `extra.mjs` and `art.mjs` (examples, screens and drawings). The rest is output.
- Rebuild with `python3 design-system/src/build.py` (needs Node). It also writes `web/css/tokens.css`, which gives the site its colours, fonts and ornaments, and reads the yield drawings from `web/js/yieldIcons.js`, so the two never drift apart.
- The site has its own markup, styled in `web/css/style.css`, `cityview.css` and `advisors.css` on those tokens. What only a playable game needs (turn wheel, bills, blocs, crises) exists here and not yet in the site.
