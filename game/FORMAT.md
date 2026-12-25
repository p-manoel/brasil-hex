# Effect card

One card says what a decision does. A card is data: the engine (`engine.mjs`) applies any card, so a new decision needs no new code.

```jsonc
{
  "case": "raise",                 // id of the request
  "refuse": null,                  // or a sentence: why the president cannot do this. Then cost and effects stay empty
  "legal": {"path": "act",         // act | mp | bill | pec | senate | deal
            "why": "..."},         // the rule behind it, one sentence. `deal` whenever a state, a town or a party has to accept
  "cost": {"monthly": 0,           // reais a month while it lasts. Negative = money saved
           "once": 0,              // reais, one time
           "over": 1,              // months over which "once" is paid
           "why": "..."},          // the arithmetic, one sentence
  "effects": [{
    "column": "very_poor",         // a column from the list below
    "change": "total",             // total | percent | points
    "amount": -500000,             // at full effect, for the whole country
    "where": {"by": "bolsa_people"}, // how it is spread among municipalities
    "delay": 1,                    // months before anything happens
    "ramp": 3,                     // months from the first change to the full effect
    "basis": "study | estimate | invented",
    "why": "..."                   // the arithmetic or the source, one sentence
  }]
}
```

- **total**: units added to the country and split among municipalities in proportion to `where.by`. `where.muni` (an index) puts it all in one place.
- **percent**: every municipality changes by that percentage of its own value.
- **points**: percentage points of a rate, on the national mean. Only for `dropout`. Many towns are already near zero, so part of such a cut has nowhere
  to go: prefer **percent** for a cut (a national fall of 0.07 points on 2.2% is `percent` -3.2).
- The engine keeps each value between zero and its natural limit, keeps unknown values unknown, pays only for what the budget covers, and waits for
  Congress when the path is a bill. A card does not repeat that.

| Column | Meaning |
|---|---|
| `bolsa_paid` | reais of Bolsa Família paid **per year** |
| `bolsa_familias`, `bolsa_people` | families, and people in them |
| `poor`, `very_poor` | people living on up to half, and up to a quarter, of a minimum wage each. The very poor are also counted among the poor |
| `pdm_students`, `pdm_paid` | students in Pé-de-Meia, and reais paid per year |
| `dropout` | % of secondary school pupils who leave during the year |
| `mcmv`, `mcmv_subsidised`, `mcmv_pending` | homes contracted; of these, subsidised; of these, not delivered yet |
| `full_time_public` | pupils in full-time public school |
| `works_open` | stalled or unfinished federal works |
| `popularity`, `support` | points from 0 to 100, for the whole country: approval of the president, and share of Congress on the government's side; written with `total` |
