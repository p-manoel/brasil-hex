# What a player can do in Civilization VII

Every kind of action the game offers, so that the actions of the president game can be modelled on a known, closed list. This file describes
Civilization only. What a president can do is in `PRESIDENT_ACTIONS.md`, beside this one.

**Version described:** Civilization VII, update 1.5.1 (10 November 2026) with its hotfix of 18 November 2026, the latest on the official list on
25 December 2026 [1]. Not covered: the free update Arc of Tomorrow (2027, adds an Atomic Age) and the expansion Earthrise, both announced but not out [2].

## How to read the tables

- **Id** is stable: tests and other documents refer to it. The `civ.` prefix keeps it apart from the president's ids.
- **Cost** is what the action spends. "Moves" means a unit's movement for the turn. Influence is the diplomacy currency.
- **When** is what must be true first. The three Ages are Antiquity, Exploration and Modern.
- **Often** is **an estimate made for this document, not a measured figure**: *turn* (most turns), *often* (every few turns), *sometimes*
  (a few times an Age), *rare* (a few times a game or never), *once*.
- **Blocks** says whether the game asks for the decision before the turn can end. *yes* is in a published guide [3]; *likely* is general
  knowledge, not confirmed; *no* means the action is optional.
- Numbers in brackets are sources, listed at the end. A row with no number, in a section with no source line, rests on the overview guides
  and the glossary [5][14] or on general knowledge of the game. "Not checked" marks a rule no source confirmed.

Costs come mostly from the community wiki, whose pages show no date. Several 2026 updates changed balance, so treat the numbers as an order of size
and the list of actions as the solid part. Abilities of a single leader or civilization are left out, except where they show a kind of action that
exists nowhere else.

## 1. Before the game

| Id | Action | Cost | When | Often | Blocks |
|---|---|---|---|---|---|
| `civ.setup.leader` | Choose the leader, who stays for the whole game | none | setup | once | yes |
| `civ.setup.civ` | Choose the civilization | none | setup; any one may start in any Age since 1.4.0 [4] | once | yes |
| `civ.setup.mementos` | Equip up to two mementos (small starting bonuses) [5] | none | unlocked in earlier games | once | no |
| `civ.setup.world` | Choose Age, difficulty, speed, map type and size | none | setup | once | no |
| `civ.setup.rules` | Choose the set of Triumphs, which victories count and how Ages change [4][6][7] | none | advanced settings | once | no |

## 2. The turn

| Id | Action | Cost | When | Often | Blocks |
|---|---|---|---|---|---|
| `civ.turn.next_pending` | Jump to the next decision that is waiting | none | something is pending | turn | it is the prompt |
| `civ.turn.end` | End the turn | none | nothing is pending | turn | it is the end |
| `civ.turn.force_end` | End the turn with decisions pending (PC only). The game settles some of them itself, such as a crisis policy or an answer to a proposal [3] | the lost choice | always | rare | no |
| `civ.turn.inspect` | Read a tile, city, leader or number; search the map; change the map lens | none | always | turn | no |
| `civ.turn.advisor` | Follow or ignore an advisor [4] | none | always | rare | no |
| `civ.turn.save` | Save or load the game | none | always | sometimes | no |

## 3. Cities and towns

A new settlement is a town: it has no production queue, turns its production into gold and only buys. A city has a queue and can also buy.

| Id | Action | Cost | When | Often | Blocks |
|---|---|---|---|---|---|
| `civ.city.found` | Found a settlement with a Settler; the first unit founds the capital | the unit | valid tile. Going over the settlement limit costs happiness | sometimes | no |
| `civ.city.grow_tile` | On growth, improve a new tile (farm, mine and so on) | none | the settlement grew | often | likely |
| `civ.city.grow_specialist` | On growth, place a specialist in an urban district instead | food and happiness every turn | cities, once unlocked | often | likely |
| `civ.city.produce_building` | Choose a building and its tile | production | city; unlocked by technology or civic | often | yes, if the queue is empty |
| `civ.city.produce_unit` | Choose a unit to train | production | city | often | same |
| `civ.city.produce_wonder` | Start a wonder; the first civilization to finish keeps it | production | city; special terrain | sometimes | same |
| `civ.city.produce_project` | Start a project, such as a space race step | production | city; unlocked | rare | same |
| `civ.city.queue` | Reorder or remove items in the queue | none | city | often | no |
| `civ.city.buy` | Buy a building or unit at once | gold | cities; towns with a shorter list that depends on their focus [8] | often | no |
| `civ.city.overbuild` | Build over an obsolete building of an earlier Age | production or gold | Exploration on | sometimes | no |
| `civ.city.repair` | Repair a damaged tile or building, or all at once [9] | production or gold | after war or disaster | sometimes | no |
| `civ.city.convert` | Turn a town into a city | gold; more with each city, less as the town grows [10] | towns | sometimes | no |
| `civ.city.focus` | Choose the town's focus | the town stops growing and sends its food to linked cities | 7 people [10] | sometimes | no |
| `civ.city.raze` | Destroy a conquered settlement, one district per Age per turn [8] | war support for rivals | on capture | rare | yes, as the choice on capture (not checked) |
| `civ.city.keep` | Keep a conquered settlement | counts towards the limit | on capture or in a peace deal | rare | same |
| `civ.city.liberate` | Give a captured settlement back to its founder, or restore it as a city-state [11] | the settlement | on capture; not if its founder is at war with you | rare | same |

**Town focuses** named in the sources: Growing (the default), Farming and Fishing, Mining, Trade Outpost, Fort, Hub, Religious Site, Urban Center, Resort
and Factory [10][12]. Update 1.4.0 changed all their effects [8]. Early guides say a focus is locked for the Age [10]; players in 2026 say they switch
between Growing and the chosen focus freely [12].

## 4. Research, civics and government

| Id | Action | Cost | When | Often | Blocks |
|---|---|---|---|---|---|
| `civ.gov.tech` | Choose the technology to research | science | always | often | yes |
| `civ.gov.civic` | Choose the civic to study | culture | always | often | yes |
| `civ.gov.mastery` | Study a technology or civic a second time for an extra bonus | science or culture | after learning it | sometimes | no |
| `civ.gov.target` | Pick a distant goal; the game queues what it needs [9] | none | always | sometimes | no |
| `civ.gov.government` | Choose the government, which gives a passive effect and two celebration options [13] | none | once each Age | rare | likely |
| `civ.gov.policy` | Put a social policy or tradition in a slot, or swap it | the slot | when a new slot opens [14] | sometimes | likely |
| `civ.gov.celebration` | Choose one of two bonuses when happiness starts a celebration (6 turns at standard speed) [13] | none | happiness fills the meter | sometimes | likely |
| `civ.gov.ideology` | Commit to democracy, fascism or communism | one turn of culture | Modern, after Political Theory [15] | once | no |
| `civ.gov.attribute` | Spend a leader attribute point in one of six trees: cultural, diplomatic, economic, expansionist, military, scientific | the point | when earned | sometimes | likely |

## 5. Resources, trade and collections

| Id | Action | Cost | When | Often | Blocks |
|---|---|---|---|---|---|
| `civ.trade.assign` | Give a resource to a settlement with a free slot | the slot | on gaining a resource or a slot | sometimes | likely |
| `civ.trade.route` | Send a merchant to open a trade route | the unit | foreign settlement in range with a resource; limited number per leader | sometimes | no |
| `civ.trade.road` | Use a merchant to build a road between own settlements | the unit | in range | rare | no |
| `civ.trade.great_work` | Place a codex, relic or artifact in a building | the slot | on gaining one | sometimes | no |
| `civ.trade.treasure` | Bring a treasure convoy home and unload it for gold and points | the unit | Exploration | sometimes | no |
| `civ.trade.factory` | Fill a factory with one kind of resource | the slot | Modern | sometimes | no |

## 6. Religion

| Id | Action | Cost | When | Often | Blocks |
|---|---|---|---|---|---|
| `civ.faith.pantheon` | Choose a pantheon | none | Antiquity, after Mysticism [16] | once | likely |
| `civ.faith.found` | Found a religion, with name and symbol | a temple | Exploration, after Piety [16] | once | likely |
| `civ.faith.belief` | Choose a belief: reliquary, founder or enhancer | none | on founding, then as unlocked | rare | likely |
| `civ.faith.spread` | Convert a settlement with a missionary | one charge | Exploration | often | no |

## 7. Diplomacy

Influence pays for nearly everything here. The other leader may **support** (pays influence, both gain more), **accept** (free) or **reject** (pays
influence) an endeavor. A sanction can only be accepted or rejected [17].

| Id | Action | Cost | When | Often | Blocks |
|---|---|---|---|---|---|
| `civ.dip.greet` | Greet a leader: friendly, neutral or hostile | friendly: 20 influence, as reported by players [18] | first meeting | rare | likely |
| `civ.dip.respond` | Support, accept or reject a proposal | influence, or free to accept | a leader proposes | often | yes |
| `civ.dip.open_borders` | Propose open borders for 15 turns | influence | always | sometimes | no |
| `civ.dip.trade_limit` | Raise the number of trade routes with a leader until the next Age | influence, 25% more each time [8] | always | sometimes | no |
| `civ.dip.troops` | Demand that a leader withdraws troops from the border | influence | troops nearby | rare | no |
| `civ.dip.endeavor` | Start a joint project (list below) | 60 influence, up to three times that in later Ages | the leader's type unlocks it | often | no |
| `civ.dip.aid` | Send gold to an ally | 15 influence and the gold | alliance | rare | no |
| `civ.dip.reconcile` | Repair a bad relationship | 60 influence | hostile or unfriendly [7] | rare | no |
| `civ.dip.sanction` | Hinder a rival (list below) | 80 influence | see list | sometimes | no |
| `civ.dip.denounce` | Denounce a leader, lowering the relationship over 10 turns | 60 influence | not yet hostile (not checked) | rare | no |
| `civ.dip.spy` | Start a secret operation (list below) | 40 or 80 influence, and more if found out | technology or civic | sometimes | no |
| `civ.dip.counterspy` | Guard against a rival's spies | 40 influence | same | rare | no |
| `civ.dip.alliance` | Propose or accept an alliance | none found | the best relationship level | rare | no |
| `civ.dip.leave_alliance` | Break an alliance | relationship | allied | rare | no |

- **Endeavors:** open markets, cultural exchange, local festival, farmers market, military aid, research collaboration, and help with wonders (120).
- **Sanctions:** hinder finances, civic study, public morale, research, farming or military production.
- **Spying:** steal a technology, steal a civic, watch the enemy army, sabotage units, open the gates, lower specialists' morale, convert population, sabotage
  shipping, infiltrate enemy positions, spread rumours of fake artifacts, sabotage the space programme.

Lists and costs: [19].

## 8. Independent powers and city-states

| Id | Action | Cost | When | Often | Blocks |
|---|---|---|---|---|---|
| `civ.ind.befriend` | Befriend an independent power; the first to finish becomes its patron (suzerain) | 170 influence, 20% more for each active or finished one [8] | contact | sometimes | no |
| `civ.ind.support` | Speed up a friendship in progress | 100 influence | friendship started | sometimes | no |
| `civ.ind.incite` | Push it to raid a rival | 60 influence | contact | rare | no |
| `civ.ind.disperse` | Destroy it with an army | moves | commander next to it | sometimes | no |
| `civ.ind.bonus` | Choose one bonus from the city-state's type: military, cultural, scientific, economic, diplomatic or expansionist [20] | none | on becoming patron | sometimes | likely |
| `civ.ind.growth` | Help a city-state grow | influence | patron | rare | no |
| `civ.ind.bolster` | Have it train a military unit | influence | patron | rare | no |
| `civ.ind.levy` | Take control of one of its units | influence | patron | rare | no |
| `civ.ind.special` | Use the action of its type, such as asking for tribute | influence | patron | rare | no |
| `civ.ind.incorporate` | Absorb it as a town after 10 turns | influence | patron | rare | no |

## 9. War and peace

| Id | Action | Cost | When | Often | Blocks |
|---|---|---|---|---|---|
| `civ.war.formal` | Declare a formal war | relationships | the leader is hostile [21] | rare | no |
| `civ.war.surprise` | Declare a surprise war | relationships and war support | any leader, but not within 10 turns of a peace [21] | rare | no |
| `civ.war.join` | Answer an ally's war: join, or leave the alliance | relationship | an ally is at war | rare | likely |
| `civ.war.pay_neutral` | Pay an ally to stay out of its war and keep the alliance; asked again every 10 turns [22] | influence | an ally is at war, but not with another ally of yours | rare | same |
| `civ.war.support` | Raise your side's war support | influence, rising with each point | at war; once per war if not involved | sometimes | no |
| `civ.war.peace` | Propose peace | none | after 10 turns of war | rare | no |
| `civ.war.terms` | Ask for or give settlements, gold and influence in the deal [7] | what you give | in a peace deal | rare | no |
| `civ.war.answer_peace` | Accept or reject a peace offer | none | a rival proposes | rare | yes |

## 10. Units

| Id | Action | Cost | When | Often | Blocks |
|---|---|---|---|---|---|
| `civ.unit.move` | Move | moves | units with movement left | turn | yes |
| `civ.unit.skip` | Skip this turn | none | same | turn | it settles the prompt |
| `civ.unit.rest` | Sleep, stay alert, heal or fortify until something happens | none | same | often | same |
| `civ.unit.explore` | Explore by itself | moves | scouts and ships | often | same |
| `civ.unit.look` | Search or look out from one place | moves | scouts | sometimes | no |
| `civ.unit.attack` | Attack in melee | moves | enemy next to it | often, in war | no |
| `civ.unit.ranged` | Attack from a distance | moves | ranged units, ships | often, in war | no |
| `civ.unit.air` | Air strike, or move to another base | moves | Modern | sometimes, in war | no |
| `civ.unit.pillage` | Pillage a tile, a coast or a trade route | moves | at war | sometimes, in war | no |
| `civ.unit.upgrade` | Upgrade to a better unit | gold | own territory | sometimes | no |
| `civ.unit.embark` | Take a train between stations | moves | Modern | rare | no |
| `civ.unit.resettle` | Turn a migrant into one more resident | the unit | own settlement | sometimes | no |
| `civ.unit.great_person` | Use a great person's power. They now appear when a condition is met, no longer from the queue [11] | the unit | few civilizations | rare | no |
| `civ.unit.research_ruins` | Find where artifacts are buried | moves | Modern, explorer in a museum | rare | no |
| `civ.unit.excavate` | Dig up an artifact, over 5 turns | moves | explorer on a ruin | sometimes | no |
| `civ.unit.claim` | Claim a far resource or mountain (some civilizations) | the unit | special unit | rare | no |
| `civ.unit.delete` | Delete the unit | the unit | always | rare | no |
| `civ.unit.nuke` | Launch a nuclear weapon, which starts a war [22] | the weapon | late Modern | rare | no |

### Commanders

A commander leads and carries other units. Only commanders earn promotions.

| Id | Action | Cost | When | Often | Blocks |
|---|---|---|---|---|---|
| `civ.cmd.pack` | Gather units into the army, or put them back on the map | moves to unpack | units next to it | often, in war | no |
| `civ.cmd.reinforce` | Send a distant unit to join the army | all its moves | any army | sometimes | no |
| `civ.cmd.order` | Order all nearby units to attack one target together | moves of all | units in range | often, in war | no |
| `civ.cmd.group_stance` | Order all nearby units to fortify, pillage or upgrade | moves, or gold to upgrade | units in range | sometimes | no |
| `civ.cmd.special` | Use a special order: a second action for a unit, overrun a weak enemy, build a fort | moves | some need a promotion (not checked) | sometimes, in war | no |
| `civ.cmd.air` | Drop troops or supplies, set up an air base, reconnoitre | moves | squadron commander, Modern | rare | no |
| `civ.cmd.promote` | Choose a promotion | the point | commander gained a level | sometimes | no |

Unit and commander actions: [23].

## 11. Events, crises and the change of Age

| Id | Action | Cost | When | Often | Blocks |
|---|---|---|---|---|---|
| `civ.event.choose` | Pick one of the answers to a story event | depends on the answer | a condition you met triggers it | often | yes |
| `civ.event.discovery` | Send a unit to a discovery on the map and choose its reward | moves | mostly early exploration | sometimes | yes |
| `civ.crisis.policy` | Choose which harmful policy to accept. A crisis has three phases, each with one more slot [24] | the policy's harm | end of Antiquity and of Exploration | rare | yes |
| `civ.age.civ` | Keep the civilization or change to another [4] | none | end of an Age | rare | yes |
| `civ.age.dedications` | Choose three bonuses from those unlocked in the last Age [6] | none | new Age | rare | likely |
| `civ.age.capital` | Move the capital [4] | none | new Age | rare | no |
| `civ.age.syncretism` | Borrow one unit or building from another civilization, or deepen your own culture [25] | none | once an Age, playing a civilization outside its main Age | rare | likely |

Crises in the game: plague, invasion and revolts in Antiquity; plague and religious revolts in Exploration; none in Modern. The Exploration crisis of revolutions was
removed in 1.4.1 [13].

## 12. Goals

These are not buttons. They are what the actions above add up to, and they explain why a player chooses one or another.

| Id | Goal | How it is reached |
|---|---|---|
| `civ.goal.triumph` | Triumphs, optional goals of each Age | The large ones unlock a bonus for the next Age, the small ones pay at once [6] |
| `civ.goal.military` | Military victory | Points for conquering and holding settlements and for settling distant lands [26] |
| `civ.goal.culture` | Cultural victory | Points for wonders, unique buildings and celebrations |
| `civ.goal.economy` | Economic victory | Points for resources, gold buildings, treasure convoys and factories |
| `civ.goal.science` | Scientific victory | 100 points of innovation from projects, codices and masteries, then a launch pad held for five turns |

The first three need a lead several times the second place's score, held for five turns. The lead required falls as the game goes on. If nobody gets there, the
highest score at the end wins [4][26].

## What makes the player predictable

This section is a reading of the tables, not something a source states.

1. **The list is closed.** The player never types a wish. Each click names an action, a target and sometimes an option, so a test can write a move as
   `id + target + option`.
2. **The game asks, the player answers.** Units, research, production, events and proposals come to the player as pending decisions. The *yes* and *likely* rows
   are the questions a test player must be able to answer.
3. **Most choices offer two to five options.** Long lists appear only in production, research and policies.
4. **An ordinary turn repeats four actions:** move a unit, choose what to build, choose what to research, answer whoever called. Government, religion, crisis and
   the change of Age are rare and weigh more.
5. **Every action has a price or a limit:** gold, production, influence, a slot, a unit's movement or waiting. Without one, the best move would always be "do
   everything".

A useful set of test players, then: one who only answers what blocks the turn, one who spends everything at once, one who hoards, one who
pursues a single goal, and one who chooses at random among the valid actions.

## Gaps

- No source gives a full, current list of what blocks the end of a turn, hence the *likely* marks. Playing one game on version 1.5.1 would settle them.
- How often each action happens is an estimate. No published play statistics were found.
- The exact cost of proposing an alliance, levying a unit, incorporating a city-state and hostile greetings was not found.
- When policies can be swapped: the official glossary says when a new slot opens [14]; other occasions were not confirmed.

## Sources

All read on 25 December 2026, through a tool that summarises pages.

1. Official list of updates: <https://2k.com/games/civilization/civ-vii/game-update-notes/>
2. CivFanatics, December 2026 recap: <https://civfanatics.com/2026/12/20/this-month-in-civ-december-recap-firaxis-holiday-card-and-steam-winter-sale-deals/>
3. Game8, ending the turn: <https://game8.co/games/Civ-7/archives/500581>
4. Official notes, 1.4.0: <https://civilization.2k.com/civ-vii/game-update-notes/2026-may-19-patch-1-4-0/>
5. Well of Souls, overview: <https://well-of-souls.com/civ/civ7_overview.html>
6. Official guide, Triumphs: <https://2k.com/games/civilization/civ-vii/game-guide/gameplay/triumphs/>
7. Perfectly Nintendo, notes of every update (1.4.2 here): <https://www.perfectly-nintendo.com/sid-meiers-civilization-vii-switch-all-the-updates/>. The choice of
   how Ages change is from the official notes of July 2025: <https://support.civilization.com/hc/en-us/articles/42883941758867-Civilization-VII-Patch-Notes-July-22-2025>
8. Official support, notes of 19 May 2026: <https://support.civilization.com/hc/en-us/articles/51685242291219-Civilization-VII-Patch-Notes-May-19-2026>
9. Official support, notes of 22 April 2025: <https://support.civilization.com/hc/en-us/articles/40536897044243-Civilization-VII-Patch-Notes-April-22-2025>
10. Game8, towns (undated): <https://game8.co/games/Civ-7/archives/495205>
11. Twisted Voxel, notes of 1.5.1: <https://twistedvoxel.com/civilization-vii-update-1-5-1-patch-notes/>
12. CivFanatics forum, towns since 1.4.0: <https://forums.civfanatics.com/threads/the-role-of-towns-in-tot.703616/page-2>
13. Official notes, 1.4.1: <https://2k.com/games/civilization/civ-vii/game-update-notes/2026-jun-23-patch-1-4-1/>
14. Official glossary: <https://2k.com/games/civilization/civ-vii/glossary/>
15. Wiki, ideology: <https://civilization.fandom.com/wiki/Ideology_(Civ7)>
16. Game8, religion (undated): <https://game8.co/games/Civ-7/archives/499399>
17. GamesRadar, diplomacy: <https://www.gamesradar.com/games/strategy/civilization-7-diplomacy>
18. CivFanatics forum, greetings: <https://forums.civfanatics.com/threads/poll-friendly-greeting-discussion.698936>
19. Wiki, diplomatic actions: <https://civilization.fandom.com/wiki/List_of_diplomatic_actions_in_Civ7>
20. Wiki, city-states: <https://civilization.fandom.com/wiki/City-State_(Civ7)>
21. Wiki, war: <https://civilization.fandom.com/wiki/War_(Civ7)>
22. PatchBot, notes of 1.5.0: <https://patchbot.io/games/sid-meiers-civilization-vii/articles/1434-update-150-notes-september-15-2026>
23. Wiki, unit actions: <https://civilization.fandom.com/wiki/List_of_unit_actions_in_Civ7>
24. Wiki, plague: <https://civilization.fandom.com/wiki/Plague_(Antiquity)_(Civ7)>
25. Official guide, Time-Tested civilizations: <https://2k.com/games/civilization/civ-vii/game-guide/gameplay/time-tested-civs/>
26. Official guide, victories: <https://2k.com/games/civilization/civ-vii/game-guide/gameplay/victories/>
