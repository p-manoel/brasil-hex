// The parts of the interface over the map never cover each other, and the design system's tokens are the ones the app uses.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { skip, start } from "./browser.mjs";

const read = (f) => fs.readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
const PARTS = [".sys-dock .btn", ".res-toggle", ".lens-more", ".lens-quick .lens-btn", "#legend", "#minimap-wrap", "#city-panel", ".app-dock"];
const VIEWS = { "a lens": "#lens=income", "a panel and a lens": "#lens=income&muni=5106240", "an advisor": "#advisor=economia" };

/** Pairs of different parts on screen that share more than 2 px each way. The lens rings sit on the minimap's edge on purpose. */
const collisions = (page) => page.evaluate((parts) => {
  const boxes = parts.flatMap((part) => [...document.querySelectorAll(part)].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden").map((e) => ({ part, r: e.getBoundingClientRect() })));
  const out = new Set();
  for (const a of boxes) for (const b of boxes) {
    if (a.part < b.part && Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 2 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 2) out.add(`${a.part} × ${b.part}`);
  }
  return [...out].filter((x) => !["#minimap-wrap × .res-toggle", "#minimap-wrap × .lens-more"].includes(x));
}, PARTS);

test("nothing over the map covers another part", { skip, timeout: 60000 }, async (t) => {
  const open = await start(t);
  await Promise.all(Object.entries(VIEWS).map(async ([name, hash]) => {
    const page = await open(hash);
    await page.waitForFunction(() => window.__app?.extensions);
    if (hash.includes("lens")) await page.waitForSelector("#legend .lg-scale");
    if (hash.includes("muni")) await page.waitForSelector("body.panel-open");
    if (hash.includes("advisor")) await page.waitForSelector("body.dock-open");
    for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 768], [1200, 750], [1024, 768]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(350);
      assert.deepEqual(await collisions(page), [], `${name}, ${width}×${height}`);
      const bar = await page.evaluate(() => Math.max(...[...document.querySelectorAll(".tb-buttons .btn")].map((b) => b.getBoundingClientRect().right)) - innerWidth);
      assert.ok(bar <= 0, `the top bar's last button is on screen: ${name}, ${width}`);
    }
  }));
});

test("the systems' buttons are rings on the map, and menu lines on a phone", { skip, timeout: 60000 }, async (t) => {
  const open = await start(t), page = await open();
  await page.waitForFunction(() => window.__app?.extensions);
  const count = (where) => page.locator(`${where} .btn-ext`).count();
  const all = await count("#sys-dock");
  assert.ok(all >= 2);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => !document.querySelector("#sys-dock .btn-ext"));
  assert.equal(await count(".tb-buttons"), all);
  await page.setViewportSize({ width: 1200, height: 750 });
  await page.waitForFunction(() => !document.querySelector(".tb-buttons .btn-ext"));
  assert.equal(await count("#sys-dock"), all);
});

test("the app's fonts are its own files", () => {
  const files = [...read("web/css/tokens.css").matchAll(/url\("?(fonts\/[^")]+)/g)].map((m) => m[1]);
  assert.ok(files.length >= 2);
  for (const f of files) assert.ok(fs.existsSync(new URL(`../../web/css/${f}`, import.meta.url)), f);
});
