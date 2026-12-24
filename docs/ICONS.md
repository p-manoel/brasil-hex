# Icon, figure and motif ids

Use these exact ids. Icons: `web/js/icons.js` (`svgIcon`, `drawIcon`, `hasIcon`). All art is original, drawn in code.

## Yields


- `y-food` — wheat ear
- `y-production` — gear
- `y-gold` — coin stack
- `y-science` — flask
- `y-culture` — mask
- `y-faith` — flame with radiating light (no religious symbol)

## Districts `d-<id>`


- `d-campus` — graduation cap
- `d-industry` — sawtooth factory
- `d-commerce` — shop with awning
- `d-business` — office towers
- `d-logistics` — truck
- `d-harbor` — ship
- `d-airfield` — plane
- `d-culture` — stage curtains
- `d-leisure` — beach umbrella
- `d-sanctuary` — pavilion with a flame (neutral)
- `d-garrison` — tent and flag
- `d-civic` — columned hall
- `d-health` — cross-free heart with pulse line
- `d-agro` — silo and barn
- `d-mine` — pickaxe and ore
- `d-utilities` — power pylon
- `d-homes` — two houses

## Lenses `l-<id>`


- `l-density` — crowd of dots
- `l-growth` — rising arrow
- `l-age` — hourglass
- `l-race` — three equal figures
- `l-tier` — ranked city blocks
- `l-income` — banknote
- `l-gdp_pc` — coin and person
- `l-gap` — two unequal bars with a gap
- `l-informality` — person with dashed outline
- `l-bolsa_familia` — family under a roof
- `l-degree` — mortarboard
- `l-literacy` — open book
- `l-ideb` — school with a flag
- `l-internet` — wifi arcs
- `l-sewage` — pipe and drop
- `l-commute` — bus
- `l-beds` — hospital bed
- `l-violent_deaths` — lit candle
- `l-undetermined_deaths` — question mark
- `l-president` — rosette with a star
- `l-turnout` — voter and a tick
- `l-governor` — palace under a flag
- `l-deputies` — half circle of seats
- `l-religion` — flame (neutral)
- `l-biome` — leaf and hill
- `l-natural` — tree
- `l-farmland` — furrows
- `l-loss` — tree stump
- `l-fires` — fire over ground

## Lens groups


- `g-people` — group
- `g-prosperity` — bars
- `g-knowledge` — bulb
- `g-life` — clock
- `g-land` — mountains
- `g-politics` — ballot and box
- `g-faith` — flame

## Resources `r-<id>`
Same ids as the resource type ids in resources.json.

- `r-soy` — soy pod
- `r-corn` — maize cob
- `r-sugarcane` — cane stalks
- `r-rice` — rice panicle
- `r-cassava` — cassava roots
- `r-wheat` — wheat sheaf
- `r-cattle` — cow head
- `r-pigs` — pig head
- `r-poultry` — hen
- `r-coffee_arabica` — two coffee beans
- `r-coffee_canephora` — coffee cherry branch
- `r-cocoa` — cocoa pod
- `r-orange` — orange
- `r-cotton` — cotton boll
- `r-grapes` — grape bunch
- `r-apple` — apple
- `r-acai` — açaí palm
- `r-pepper` — pepper spikes
- `r-tobacco` — tobacco leaf
- `r-buffalo` — water buffalo head
- `r-hydro` — drop with bolt
- `r-wind` — turbine
- `r-solar` — sun and panel
- `r-thermal` — smokestack with flame
- `r-biomass` — leaf with flame
- `r-nuclear` — atom trefoil
- `r-iron` — ore with Fe anvil
- `r-niobium` — octahedral crystal
- `r-bauxite` — pisolitic rock
- `r-gold` — gold bars
- `r-copper` — wire coil
- `r-nickel` — coin disc
- `r-manganese` — dark nodules
- `r-lithium` — battery
- `r-oil` — barrel
- `r-gas` — gas flame

## UI and industries
`i-<key>` exists for every industries key (CNAE A-U) and `i-undefined`.

- `pop` — residents
- `unemployment` — briefcase down
- `pedia` — open book
- `search` — magnifier
- `share` — share
- `help` — question mark
- `close` — close
- `resources` — gem
- `terrain` — map
- `layers` — layers

## Improvements and wonder kinds


- `t-road` — federal highway
- `t-rail` — railway
- `t-port` — port (anchor)
- `t-airport` — airport
- `t-waterway` — river barge
- `t-power` — power pylon
- `w-natural` — natural wonder
- `w-world` — world wonder
- `w-landmark` — landmark
- `w-university` — university

## Citizen figures (`web/js/render/art/people.js`)
`citizens.json` group `key` = the kind below; `icon` = `c-<key>`. The religion row has no figures.

- `manager` — directors and managers (occupation)
- `professional` — science and intellectual professionals
- `technician` — mid-level technicians
- `clerk` — administrative support
- `service` — services and sales
- `farmer` — agriculture, forestry, fishing
- `builder` — construction and crafts
- `operator` — plant and machine operators
- `elementary` — elementary occupations
- `military` — military and police
- `child` — age 0-14
- `young` — 15-29
- `midlife` — 30-59
- `elder` — 60+
- `car` — commute by car
- `motorcycle` — motorcycle
- `bus` — bus / BRT
- `rail` — metro or train
- `bicycle` — bicycle
- `walk` — on foot
- `van` — van or minibus
- `taxi` — taxi or ride app
- `boat` — boat
- `other` — other means
- `home` — works at home
- `edu0` — no schooling / primary incomplete
- `edu1` — primary complete
- `edu2` — secondary complete
- `edu3` — higher degree

## Wonder motifs (`web/js/render/art/sites.js`, `drawWonder(..., {motif})`)
The wonder id → motif map lives in `web/js/ext/layers/model.js` (`WONDER_MOTIF_BY_ID`).

- `waterfall` — Iguaçu, Fumaça
- `tepui` — Monte Roraima
- `sugarloaf` — Sugarloaf and the statue (Rio)
- `statue` — hilltop statue
- `dunes` — Lençóis, Jericoacoara
- `wetland` — Pantanal
- `reef` — reef island, Noronha
- `coast` — coast and lighthouse
- `canyon` — canyon
- `cave` — cave
- `rainforest` — rainforest
- `confluence` — Meeting of Waters
- `peak` — mountain peak
- `colonial` — colonial town
- `modernist` — Brasília, Pampulha
- `fort` — fort
- `theatre` — theatre
- `archaeology` — rock art site
- `ruins` — mission ruins
- `dam` — dam
- `bridge` — bridge
- `university` — university
- `launch` — launch site
- `synchrotron` — Sirius
- `port` — port
- `obelisk` — generic monument
- `memorial` — generic arch
