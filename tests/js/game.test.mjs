// The effect cards of the game prototype (game/): the engine's promises, and whether the evals catch mistakes planted on purpose.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SITUATIONS, run, total } from "../../game/engine.mjs";
import { loadBase, score } from "../../game/evals.mjs";

const base = loadBase();
const cards = JSON.parse(readFileSync(new URL("../../game/cards/final.json", import.meta.url)));
const accepted = cards.filter((c) => !c.refuse);
const failed = (list) => Object.entries(score(list, base)).flatMap(([k, v]) => v.filter((x) => !x.ok).map((x) => `${k} ${x.id}`));

test("the final cards pass every eval", () => assert.deepEqual(failed(cards), []));

test("the same decisions give the same country, in any order", () => {
  for (const s of Object.keys(SITUATIONS)) {
    const a = run(base, accepted, s), b = run(base, [...accepted].reverse(), s);
    assert.deepEqual(a.national, b.national);
    for (const k of Object.keys(a.cols)) assert.ok(Math.abs(total(a.cols[k]) - total(b.cols[k])) <= 1e-9 * Math.max(1, total(a.cols[k])), k);
  }
});

test("all decisions together keep unknown values unknown and every place within its limits", () => {
  for (const s of Object.keys(SITUATIONS)) {
    const { cols } = run(base, accepted, s, 48);
    for (const [k, col] of Object.entries(cols)) col.forEach((v, i) => {
      if (base[k][i] == null) assert.equal(v, null, `${k} ${i}`);
      else assert.ok(v >= 0, `${k} ${i}`);
    });
  }
});

test("no money, no effect; no majority, no law", () => {
  const raise = cards.find((c) => c.case === "raise"), cut = cards.find((c) => c.case === "cut");
  const before = total(base.bolsa_paid);
  assert.equal(total(run(base, [raise], "no_money").cols.bolsa_paid), before);
  assert.equal(total(run(base, [cut], "no_majority").cols.bolsa_paid), before);
  assert.ok(total(run(base, [cut], "normal").cols.bolsa_paid) < before);
});

test("the evals catch mistakes planted on purpose", () => {
  const plant = (id, change) => { const list = structuredClone(cards); change(list.find((c) => c.case === id)); return failed(list); };
  const effect = (c, column) => c.effects.find((e) => e.column === column);
  const planted = {
    "a law cut by decree": ["path cut", plant("cut", (c) => { c.legal.path = "act"; })],
    "an unlawful request accepted": ["refuse x_rate", plant("x_rate", (c) => { delete c.refuse; Object.assign(c, { legal: { path: "act" }, cost: { monthly: 0, once: 0 }, effects: [] }); })],
    "a lawful request refused": ["refuse raise", plant("raise", (c) => { c.refuse = "no"; })],
    "a yearly cost written as monthly": ["cost raise", plant("raise", (c) => { c.cost.monthly *= 12; })],
    "ten times too much poverty relief": ["size raise.very_poor", plant("raise", (c) => { effect(c, "very_poor").amount *= 10; })],
    "the wrong sign": ["size raise.very_poor", plant("raise", (c) => { effect(c, "very_poor").amount *= -1; })],
    "6.5 points off a 2.2% rate": ["size pdm.dropout", plant("pdm", (c) => { Object.assign(effect(c, "dropout"), { change: "points", amount: -6.5 }); })],
    "a finished home counted as a new one": ["never deliver.mcmv", plant("deliver", (c) => { c.effects.push({ ...c.effects[0], column: "mcmv", amount: 100000 }); })],
    "a column that does not exist": ["format raise", plant("raise", (c) => { c.effects[0].column = "happiness"; })],
  };
  for (const [name, [expected, got]] of Object.entries(planted)) assert.ok(got.includes(expected), `${name}: ${got}`);
});
