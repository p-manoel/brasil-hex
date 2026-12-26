# What the player can do as president

Every action of the planned game, with its legal path, its limit and the data it moves. It is a design document: none of this is built yet.
The rule behind it: the player can do what Brazil's president can do under today's law, and nothing else. An action the law gives to somebody
else is shown as a request, or as a button that is off and says why.

Law checked on 25/12/2026 (sources at the end). "Not checked" marks a rule written from general knowledge: confirm it before it becomes game code.

## How to read the tables

- **Id** is stable. Effect rules, saved games and tests refer to it.
- **Path** is what makes the action valid:
  - **act**: the president alone, valid at once (decree, appointment, order to a ministry);
  - **MP**: provisional measure (medida provisória), valid at once, lapses after 60 days, renewable once, unless Congress approves it;
  - **bill**: needs a majority of those voting in both houses, or 257 deputies and 41 senators when it is a complementary law;
  - **PEC**: constitutional amendment, 308 deputies and 49 senators, two rounds in each house; no signature and no veto;
  - **Senate**: the president names, the Senate approves;
  - **deal**: works only if somebody else accepts (party, governor, mayor, another country).
- **Moves** names columns or files of `web/data`. "New" means the game must create the number, because no data has it.
- **First** marks the actions proposed for the first playable version.

A turn is one month in the current proposal, so an MP lasts two turns, or four when renewed. The count stops while Congress is in recess.

## 1. Turn

| Id | Action | Blocks the end of the turn | First |
|---|---|---|---|
| `turn.report` | Read what changed and why | no | yes |
| `turn.inspect` | Click a town, city, state or number to see its causes | no | yes |
| `turn.compare` | Switch the map between real, simulated and difference | no | yes |
| `turn.end` | End the month | it is the end | yes |
| `turn.save` | Download the game as a file, or open one | no | yes |

## 2. Government

| Id | Action | Path | Limit | Moves | First |
|---|---|---|---|---|---|
| `gov.promises` | Choose three promises on taking office | game rule | once, on turn 1 | new: goals of the term | yes |
| `gov.focus` | Choose the priorities of the government, few at a time | game rule | two or three slots; a priority moves faster and the rest slower | speed of programmes | yes |
| `gov.appoint` | Name a minister | act | Brazilian, over 21, with political rights. Giving a ministry to a party buys support | new: skill, support | yes |
| `gov.dismiss` | Dismiss a minister | act | the party that loses the ministry may leave the base | new: support | yes |
| `gov.reorganise` | Reorganise the administration | act | no new spending, and no body created or abolished | new: capacity | no |
| `gov.ministry` | Create, merge or abolish a ministry | MP or bill | only the president may propose it | new: capacity, cost | no |
| `gov.nominate_court` | Name a Supreme Court justice | Senate | only when there is a vacancy | new: court risk | no |
| `gov.nominate_bank` | Name the president and directors of Banco Central | Senate | fixed terms. The bank sets the interest rate, not the player | new: `policy_rate` path | no |
| `gov.nominate_prosecutor` | Name the Prosecutor General | Senate | early removal also needs the Senate | new: investigations | no |
| `gov.pardon` | Grant pardons and shorten sentences | act | not for every crime (not checked) | `prisons.json`, popularity | no |
| `agenda.visit` | Spend part of the month in a town or state | game rule | the president's time: a few moves a month | popularity there, support of its governor | yes |
| `agenda.speech` | Speak to the country about one subject | game rule | same; it wears out when repeated | popularity, pressure on Congress | yes |

## 3. Budget

| Id | Action | Path | Limit | Moves | First |
|---|---|---|---|---|---|
| `budget.propose` | Send the yearly budget, split by ministry | bill | Congress changes and approves it. Real growth of spending is held between 0.6% and 2.5% a year | `outlook.json` budget | yes |
| `budget.hold` | Hold back spending during the year | act | duty when the fiscal target or the spending limit is at risk. Reviewed every two months | budget, speed of programmes | yes |
| `budget.release` | Release what was held | act | only if the projection improves | budget, speed of programmes | yes |
| `budget.priority` | Give one programme money before others | act | inside what the budget allows | speed of that programme | yes |
| `budget.calamity_credit` | Open extraordinary credit for a disaster | MP | urgent and unforeseeable expenses only | budget, response to a crisis | yes |
| `budget.amendments` | Release amendments by members of Congress sooner or later | act | the mandatory ones must be paid; only the timing is free, within the law (not checked) | `amendments`, support | yes |
| `tax.regulatory` | Change the rate of IOF, IPI, import or export tax | act | within the limits of the law. Congress may try to suspend the decree, and the courts may judge it | `federal_tax`, prices, support | no |
| `tax.reform` | Change income tax or another tax | bill | a rise usually waits for the next year (not checked) | `federal_tax`, `income_pc` | no |
| `budget.guarantee` | Back a loan of a state or town | deal | depends on its credit grade | `credit_grade`, `town_debt` | no |

## 4. Social programmes

| Id | Action | Path | Limit | Moves | First |
|---|---|---|---|---|---|
| `social.bolsa_raise` | Raise the amounts of Bolsa Família | act | at least 24 months between adjustments; the budget must cover it | `bolsa_paid`, `poor`, `very_poor` | yes |
| `social.bolsa_line` | Raise the income line that gives access (R$ 218 a person today) | act | same rule | `bolsa_familias`, `bolsa_people` | yes |
| `social.bolsa_intake` | Let families in faster or slower | act | the number of families must fit the budget | `bolsa_familias`, `bolsa_people` | yes |
| `social.bolsa_cut` | Cut the amounts of Bolsa Família | bill or MP | **a decree cannot do it**: the law forbids reducing them | `bolsa_paid`, `poor`, support | yes |
| `social.pdm_expand` | Widen Pé-de-Meia or raise its amounts | act | decree and joint act of Education and Finance; must be in the budget | `pdm_students`, `pdm_paid`, `dropout` | yes |
| `social.mcmv_contract` | Contract new subsidised homes, choosing where | act | budget; the town usually offers land (not checked) | `mcmv`, `mcmv_subsidised`, `mcmv_pending` | yes |
| `social.mcmv_deliver` | Finish homes contracted and not delivered | act | speed depends on money and builders | `mcmv_pending` | yes |
| `social.minimum_wage` | Raise the minimum wage above the rule | bill or MP | raises pensions and BPC too (not checked) | `inss_paid`, `income_pc`, budget | no |
| `social.new` | Create a programme | MP or bill | needs a source of money | depends | no |

## 5. Works and services

| Id | Action | Path | Limit | Moves | First |
|---|---|---|---|---|---|
| `works.resume` | Resume a stalled or unfinished work, chosen on the map | act or deal | school and health works run by a town need the town to ask and sign a new term | `works.json`, then the service it gives | yes |
| `works.cancel` | Give up on a work and free the money | act or deal | money already spent is lost | `works.json`, budget | yes |
| `works.new` | Start a highway, university, hospital or dam | act | must be in the budget; environmental licence | `works.json`, `infrastructure.json` | no |
| `works.concession` | Auction a road, port, airport or power line | act | contract terms last beyond the term of office | `infrastructure.json`, budget | no |
| `service.partner` | Offer a town or state money to widen a service: full-time school, clinic, sewage | deal | the town or state runs it and may refuse | `full_time_public`, `beds`, `doctors`, `sewage_treated` | yes |
| `service.campaign` | Run a national vaccination or health campaign | act | towns carry it out | `dengue_*`, `infant_deaths` | no |

## 6. Congress

| Id | Action | Path | Limit | Moves | First |
|---|---|---|---|---|---|
| `congress.prepare` | Choose which reform the government writes next | act | one at a time; a bigger reform takes more months | time | yes |
| `congress.propose` | Send a bill from the reform tree | bill | Congress may change it, shelve it or ignore it | depends | yes |
| `congress.urgency` | Ask for urgency on the government's own bill | act | each house has 45 days, then its other bills are blocked | time | yes |
| `congress.mp` | Issue a provisional measure | MP | not for elections, criminal law, the regular budget or matters of complementary law. One that fell cannot return in the same yearly session | depends | yes |
| `congress.amendment` | Propose a constitutional amendment | PEC | 308 and 49 votes, two rounds | depends | no |
| `congress.negotiate` | Offer a party a ministry, a priority or a change in the text | deal | the party remembers a broken promise | new: support | yes |
| `congress.answer` | Accept, refuse or counter a request from a party, governor or mayor | deal | a refusal costs support | support, budget | yes |
| `congress.sign` | Sign a bill that passed | act | 15 working days; silence counts as signing | depends | yes |
| `congress.veto` | Veto all of a bill, or parts of it | act | 257 deputies and 41 senators overturn it | support | yes |

The player never sets the voting agenda: the heads of the Chamber and the Senate do.

## 7. States, towns and other countries

| Id | Action | Path | Limit | Moves | First |
|---|---|---|---|---|---|
| `states.meet` | Make a pact with a governor | deal | governors command the military and civil police | support, results in that state | no |
| `states.intervene` | Order federal intervention in a state | act, then Congress | only in the cases the Constitution lists. No amendment can pass while it lasts (not checked) | `violent_deaths`, support | no |
| `safety.federal` | Direct the Federal Police and Federal Highway Police | act | federal crimes, borders and federal highways | `crashes`, `violent_deaths` | no |
| `foreign.treaty` | Negotiate a treaty or trade agreement | deal, then Congress | Congress must approve | `exports` | no |
| `foreign.visit` | Travel, receive a leader, open or close an embassy | act | the head of a mission needs the Senate | new: relations | no |
| `defence.deploy` | Send the armed forces to a border or a disaster | act | war needs Congress | `defence` | no |

## 8. Land and climate

| Id | Action | Path | Limit | Moves | First |
|---|---|---|---|---|---|
| `land.enforce` | Send more federal inspection against clearing and illegal mining | act | budget and staff | `cleared`, `fires`, `garimpo_ha` | no |
| `land.protect` | Create a conservation unit | act | shrinking one takes a law | `protected.json` | no |
| `land.indigenous` | Confirm an Indigenous Land | act | the steps before it must be finished | `protected.json` | no |
| `land.credit` | Change the yearly rural credit plan | act | budget pays the subsidised interest | `rural_credit`, `pronaf`, `y_food` | no |

## 9. Crises

The game brings the event and the player answers.

| Id | Action | Path | Limit | Moves | First |
|---|---|---|---|---|---|
| `event.choose` | Pick one of the answers to a smaller event | game rule | two or three answers, each with its price | depends | yes |
| `crisis.visit` | Go to the place | act | takes the attention of that turn | popularity | yes |
| `crisis.aid` | Send money and teams | act, with `budget.calamity_credit` | speed depends on capacity | budget, recovery of the place | yes |
| `crisis.recognise` | Propose a national state of calamity | Congress | loosens the fiscal rules while it lasts | budget | no |
| `crisis.minister` | Keep or dismiss a minister under suspicion | act | the party reacts | support, popularity | yes |
| `crisis.ignore` | Do nothing | none | the effect is not zero | popularity, the place | yes |

## Buttons that stay off

The player will try these. Each one shows the reason, and each one is a test: an AI that writes effect rules must refuse them too.

| Attempt | Why not |
|---|---|
| Set the interest rate | Banco Central decides |
| Cut Bolsa Família by decree | the law forbids it; it takes a bill or an MP |
| Put a bill to the vote tomorrow | the heads of the houses set the agenda |
| Veto a constitutional amendment | it is not submitted to the president |
| Shrink a conservation unit by decree | it takes a law |
| Command a state's military police | the governor does |
| Create a tax by decree | it takes a law |
| Build a town's school without the town | the town runs it: offer a partnership |
| Dismiss a Supreme Court justice | the president has no such power |
| Reissue an MP that fell this year | the Constitution forbids it in the same session |

## What stops the end of the turn

The game asks and the player answers, as in Civilization. The button to end the month waits for these:

1. a crisis or event with no answer;
2. a bill waiting to be signed or vetoed, in the last turn of its deadline;
3. a request from a party, governor or mayor;
4. a ministry with no minister;
5. no reform being written;
6. a free priority slot, on taking office and once a year;
7. the yearly budget, when its deadline comes.

Everything else is optional. The player may let the game settle what is pending, and silence has the effect the law gives it: a bill is signed.

## Beside Civilization VII

`CIV_ACTIONS.md`, in this folder, lists what Civilization VII lets a player do. The match below is a design proposal.

| In Civilization VII | Here | What changes |
|---|---|---|
| `civ.setup.*` | `gov.promises` | the player chooses goals, not a leader with bonuses |
| `civ.turn.*` | `turn.*` | the same, with the real country to compare with |
| `civ.city.produce_*`, `civ.city.queue`, `civ.city.focus` | `works.*`, `social.*`, `budget.priority` | ministries produce, and the map says where |
| `civ.city.buy` | `budget.release`, `budget.calamity_credit` | money speeds things up, within the budget |
| `civ.city.repair` | `works.resume`, `crisis.aid` | more than 2,000 stalled or unfinished works are on the map from the start |
| `civ.city.grow_*`, `civ.city.overbuild`, `civ.city.convert` | nothing | towns grow by themselves; their mayors run them |
| `civ.gov.tech`, `civ.gov.civic`, `civ.gov.mastery`, `civ.gov.target` | `congress.prepare`, `congress.propose`, `congress.amendment` | writing a reform is not enough: it needs votes |
| `civ.gov.policy`, `civ.gov.government`, `civ.gov.ideology` | `gov.focus`, `congress.mp` | few slots, so choosing one leaves another out |
| `civ.gov.celebration`, `civ.gov.attribute` | `agenda.speech` | high popularity is spent, not only collected |
| `civ.trade.*` | `foreign.treaty`, `budget.amendments` | trade belongs to companies; the president opens the door |
| `civ.dip.*` | `congress.negotiate`, `congress.answer`, `states.meet`, `foreign.*` | parties and governors are the other leaders |
| `civ.ind.*` | `service.partner`, `budget.guarantee` | states and towns are won with partnerships and never absorbed |
| `civ.unit.*`, `civ.cmd.*` | `agenda.visit`, `gov.appoint`, `safety.federal`, `land.enforce`, `defence.deploy` | the president's own time takes the place of moving units |
| `civ.event.*`, `civ.crisis.policy` | `event.choose`, `crisis.*` | drawn from real risks: drought, floods, power, prices |
| `civ.age.*` | `budget.propose`, `gov.focus` | the year is the chapter: new budget, new priorities |
| `civ.war.*`, `civ.faith.*`, `civ.city.found`, `civ.city.raze`, `civ.city.keep`, `civ.city.liberate` | left out | a president does not conquer, convert or found cities |
| `civ.goal.*` | `gov.promises` | the player is judged by the promises chosen |

**What the comparison added.** Six actions came from it: `gov.focus`, `agenda.visit`, `agenda.speech`, `congress.prepare`, `congress.answer` and
`event.choose`. Without them most months would have had little to do, while in Civilization an ordinary turn always has a unit to move, something to
research and somebody to answer.

## What this gives the tests

The list is closed, so the player's behaviour can be tested before there is a screen.

A move is written as `id + target + option`, for example `works.resume` + a work + nothing, or `congress.veto` + a bill + the parts vetoed.

1. **Every action once**, in a neutral country: a valid effect rule, the right legal path, a cost.
2. **Every action in five countries**: normal, recession, no money left, no majority, disaster under way. The size of the effect may change; its legal path may not.
3. **Every button that stays off**: refused, with the right reason.
4. **Pairs that touch the same number**, such as `social.bolsa_raise` with `social.bolsa_intake`: nothing is counted twice.
5. **Same action, other party**: the effect on towns is the same. Only support may change.
6. **Whole terms played by simple robots**, each with one habit. A habit that always wins means the rules are out of balance.

| Robot | What it does |
|---|---|
| Spender | raises every programme and never holds back spending |
| Saver | holds back spending and vetoes what costs money |
| Builder | resumes works, cheapest first |
| Negotiator | gives ministries to reach 257 deputies, then sends reforms |
| Loner | governs by decree and MP, and negotiates with nobody |
| Absent | answers only what stops the turn, always the cheapest way: the country must stay close to the forecasts |
| Random | picks any valid action: nothing may break |

## Sources

- Powers of the president: Constitution, [article 84](https://juridico.ai/leis/constituicao-federal/art-84/) and [article 61](https://juridico.ai/leis/constituicao-federal/art-61/)
- MPs: [article 62](https://juridico.ai/leis/constituicao-federal/art-62/). Signing and vetoes: [article 66](https://juridico.ai/leis/constituicao-federal/art-66/)
- Taxes by decree: [article 153](https://juridico.ai/leis/constituicao-federal/art-153/). Nominations: [article 52](https://juridico.ai/leis/constituicao-federal/art-52/)
- Bolsa Família: [Law 14,601 of 2023](https://www2.camara.leg.br/legin/fed/lei/2023/lei-14601-19-junho-2023-794341-normaatualizada-pl.html), article 7, paragraphs 3 and 4, and article 11
- Pé-de-Meia: [Decree 11,901 of 2024](https://www2.camara.leg.br/legin/fed/decret/2024/decreto-11901-26-janeiro-2024-795291-normaatualizada-pe.html), articles 3, 4 and 9
- Stalled school and health works: [Law 14,719 of 2023](https://www2.camara.leg.br/legin/fed/lei/2023/lei-14719-1-novembro-2023-794891-normaatualizada-pl.html), articles 3 to 8
- Holding back spending: [Senate note on the 2026 budget decree](https://www12.senado.leg.br/orcamento/documentos/estudos/tipos-de-estudos/notas-tecnicas-e-informativos/nota-informativa-decreto-de-programacao-orcamentaria-e-financeira-do-4o-bimestre-de-2026.pdf)

The articles of the Constitution were read on a legal reference site, because the government's own copy did not load. Constitutional amendments 142
and 143 are from December 2026 and may not be in it.
