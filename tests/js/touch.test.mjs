// The map under a finger: taps that tremble, pinches, flicks, a finger whose "up" never came, and the bottom sheet.
import test from "node:test";
import assert from "node:assert/strict";
import { start, skip } from "./browser.mjs";

const PHONE = { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const PR = [200, 420]; // over Paraná in the home view, away from every banner

test("the map answers fingers", { skip, timeout: 120000 }, async (t) => {
  const page = await (await start(t))("", PHONE);
  await page.waitForFunction(() => window.__app?.munis, null, { timeout: 60000 });
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const swipe = async ([x, y], [dx, dy]) => {
    await touch("touchStart", [[x, y]]);
    for (let i = 1; i <= 8; i++) { await touch("touchMove", [[x + (dx * i) / 8, y + (dy * i) / 8]]); await page.waitForTimeout(16); }
    await touch("touchEnd", []);
  };
  const tap = async ([x, y], shake = 0) => {
    await touch("touchStart", [[x, y]]);
    if (shake) { await touch("touchMove", [[x + shake, y]]); await touch("touchMove", [[x, y + shake]]); }
    await touch("touchEnd", []);
  };
  const pinch = async ([x, y], d0, d1) => {
    await touch("touchStart", [[x - d0 / 2, y], [x + d0 / 2, y]]);
    for (let i = 1; i <= 8; i++) { const d = d0 + ((d1 - d0) * i) / 8; await touch("touchMove", [[x - d / 2, y], [x + d / 2, y]]); }
    await touch("touchEnd", []);
  };
  const still = () => page.waitForFunction(() => !__app.cam.moving);
  const home = async () => { await page.evaluate(() => { __app.setMode(null); __app.clearSelection(); __app.home(); }); await still(); };
  const scale = () => page.evaluate(() => __app.cam.scale);
  const selected = () => page.evaluate(() => (__app.state.selectedState == null ? null : __app.w.raw.states[__app.state.selectedState].fips));

  await t.test("a tap that trembles still selects the state", async () => {
    for (const shake of [0, 3, 6, 10]) {
      await home();
      await page.waitForTimeout(400); // not the second half of a double tap
      await tap(PR, shake);
      await page.waitForFunction(() => __app.state.selectedState != null, null, { timeout: 3000 }).catch(() => {});
      assert.equal(await selected(), "41", `shake of ${shake} px`);
    }
  });
  await t.test("a pinch zooms, also after a finger whose up was lost", async () => {
    await home();
    await page.evaluate(() => document.getElementById("map").dispatchEvent(
      new PointerEvent("pointerdown", { pointerId: 77, pointerType: "touch", clientX: 100, clientY: 300, bubbles: true })));
    const s = await scale();
    await pinch([200, 380], 100, 220);
    const k = (await scale()) / s;
    assert.ok(k > 1.9 && k < 2.5, `zoomed ${k}`);
  });
  await t.test("a flick glides on", async () => {
    await home();
    await swipe([240, 400], [-100, 0]);
    const x = await page.evaluate(() => __app.cam.x);
    await still();
    assert.ok(await page.evaluate((x0) => __app.cam.x > x0 + 50, x));
  });
  await t.test("the buttons zoom in and return to the whole country", async () => {
    await home();
    const s = await scale();
    await page.tap("#btn-zoom-in");
    await still();
    assert.ok((await scale()) > s * 1.6);
    await page.tap("#btn-zoom-home");
    await still();
    assert.ok(Math.abs((await scale()) / s - 1) < 0.01);
  });
  await t.test("the sheet goes half, full, half, closed", async () => {
    await home();
    await page.evaluate(() => __app.selectState("41"));
    const panel = () => page.evaluate(() => { const r = document.getElementById("city-panel").getBoundingClientRect(); return { top: r.top, h: Math.round(r.height) }; });
    const pull = async (dy) => { await swipe([120, (await panel()).top + 10], [0, dy]); await page.waitForTimeout(300); return (await panel()).h; };
    const half = (await panel()).h;
    assert.ok((await pull(-150)) > half * 1.4);
    assert.equal(await pull(120), half);
    assert.equal(await pull(120), 0);
  });
  await t.test("focusing the search does not make iOS zoom the page", async () => {
    assert.ok(await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById("search-input")).fontSize)) >= 16);
  });
});
