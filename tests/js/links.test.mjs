// In a browser: links that open an extension on a slow network, downloads that fail once, a link to a new municipality.
import test from "node:test";
import assert from "node:assert/strict";
import { broken, skip, start } from "./browser.mjs";

const ready = (page) => page.waitForFunction(() => window.__app?.extensions && window.__app.munis);

test("links survive extensions that load late", { skip, timeout: 60000 }, async (t) => {
  const open = await start(t);
  for (const [hash, mode, key] of [["#city=2927408&view=city", "city", "view=city"], ["#advisor=trabalho", "advisor", "advisor=trabalho"]]) {
    const page = await open(hash, { route: (p) => p.route(/js\/ext\/(cityView|advisors)\/index\.js/, async (r) => { await new Promise((ok) => setTimeout(ok, 2500)); await r.continue(); }) });
    await ready(page);
    await page.waitForFunction((m) => window.__app.mode === m, mode, { timeout: 5000 });
    await page.waitForTimeout(600);
    assert.ok((await page.evaluate(() => location.hash)).includes(key), hash);
    await page.close();
  }
});

test("a download that failed is tried again", { skip, timeout: 60000 }, async (t) => {
  const open = await start(t);
  for (const name of ["munis", "weights"]) {
    const file = broken(name), page = await open("#lens=income&muni=5106240", { route: file.route });
    await page.waitForFunction(() => window.__app?.extensions);
    await page.waitForSelector("#legend .retry-btn");
    await page.waitForTimeout(500);
    await page.fill("#search-input", "Goianinha");
    assert.equal(await page.locator("#search-results .retry-btn").count(), 1, "search");
    assert.equal(await page.locator("#city-panel .retry-btn").count(), 1, "panel");
    const before = file.count();
    file.fix();
    await page.click("#legend .retry-btn");
    await page.waitForFunction(() => window.__app.munis);
    assert.equal(file.count(), before + 1, `${name} requests`);
    await page.waitForFunction(() => ![...document.querySelectorAll(".retry-btn")].some((b) => b.getClientRects().length));
    assert.equal(await page.locator("#legend .lg-scale").count(), 1, "the lens shows");
    await page.close();
  }
  const munis = broken("munis"), page = await open("#advisor=economia", { route: munis.route });
  await page.waitForSelector("[data-retry]");
  const before = munis.count();
  munis.fix();
  await page.click("[data-retry]");
  await page.waitForFunction(() => window.__app.munis);
  assert.equal(munis.count(), before + 1);
  await page.close();
  const citizens = broken("citizens"), third = await open("", { route: citizens.route });
  await ready(third);
  const load = () => third.evaluate(() => window.__app.loadData("citizens").then((d) => (d ? "loaded" : "null"), () => "failed"));
  assert.equal(await load(), "failed");
  citizens.fix();
  assert.deepEqual([await load(), await load(), citizens.count()], ["loaded", "loaded", 2]);
});

test("a link to a municipality newer than the census opens its own panel, with the towns it came from", { skip, timeout: 30000 }, async (t) => {
  const page = await (await start(t))("#muni=5101837");
  await ready(page);
  await page.waitForSelector("#city-panel:not([hidden]) .gap-note");
  await page.waitForTimeout(1500);
  assert.match(await page.locator("#city-panel").innerText(), /^município\s+Boa Esperança do Norte[\s\S]*Municípios de origem\s+Nova Ubiratã\s+Sorriso/i);
  assert.match(await page.evaluate(() => location.hash), /muni=5101837/);
});
