// format.js in both languages (the language is read once at import, so English runs with a query string).
import test from "node:test";
import assert from "node:assert/strict";

const pt = await import("../../web/js/format.js");
const sp = (s) => s.replace(/\u00a0/g, " ");

test("Portuguese numbers and money", () => {
  assert.equal(sp(pt.money(10943345459000)), "R$ 10,9 tri");
  assert.equal(sp(pt.compact(203080756)), "203 mi");
  assert.equal(sp(pt.compact(12500)), "12,5 mil");
  assert.equal(sp(pt.compact(12000)), "12 mil");
  assert.equal(sp(pt.dollars(1638)), "R$ 1.638");
  assert.equal(pt.pct(0.1234), "12,3%");
  assert.equal(pt.signedPct(-0.05), "−5,0%");
});
test("rounding moves to the next word", () => {
  assert.equal(sp(pt.compact(999960)), "1,0 mi");
  assert.equal(sp(pt.popShort(999700)), "1,0 mi");
  assert.equal(sp(pt.compact(999.7)), "1 mil");
  assert.equal(pt.compact(999), "999");
});
test("unknown is a dash, never 0", () => {
  for (const f of [pt.compact, pt.money, pt.dollars, pt.int, pt.pct, pt.signedPct, pt.popShort]) assert.equal(f(null), "–");
  assert.equal(pt.int(0), "0");
});
