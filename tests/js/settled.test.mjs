// The settled map must equal a full redraw. The static map is painted a slice per frame and a redraw can be dropped
// halfway (a flight, a lens, a panel); nothing of the dropped one may show in the next.
// Needs a browser: PLAYWRIGHT=<path to a playwright-core package> node --test tests/js/settled.test.mjs  (else skipped).
import test from "node:test";
import assert from "node:assert/strict";
import { skip, start } from "./browser.mjs";

// [name, hash to open, steps run in the page a few frames apart so that they interrupt each other's redraws]
const TARGETS = [
  ["São Paulo, from a link", "#city=3550308", []],
  ["Sorriso, from a link", "#muni=5107925", []],
  ["Brasília with a lens, from a link", "#muni=5300108&lens=gap", []],
  ["Bahia", "#state=BA", []],
  ["one selection after another", "", ["app.selectCity(app.data.cities[0])", "app.setLens('income')", "app.selectState('RS')", "app.selectMuni('1302603')"]],
  ["home after a flight", "#city=2304400", ["app.clearSelection()", "app.setLens('biome')", "app.home()"]],
];

test("the settled map equals a full redraw", { skip, timeout: 90000 }, async (t) => {
  const open = await start(t);
  const failed = [];
  for (const [name, hash, steps] of TARGETS) {
    const page = await open(hash);
    await page.waitForFunction(() => window.__app?.munis && window.__app.data.resources);
    const bad = await page.evaluate(async (js) => {
      const app = window.__app, wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      for (const s of js) { new Function("app", s)(app); await wait(60); }
      let calm = 0;
      for (let k = 0; k < 200 && calm < 6; k++) { await wait(50); calm = app.staticPending() || app.cam.moving ? 0 : calm + 1; }
      if (calm < 6) return "never settled";
      const { drawStatic } = await import("/js/render/map.js");
      const v = app.staticView, a = v.front.cv, b = document.createElement("canvas");
      b.width = a.width;
      b.height = a.height;
      drawStatic(b.getContext("2d"), v.vp, app.w, v.options({}));
      const px = (cv) => {
        const c = document.createElement("canvas");
        c.width = cv.width;
        c.height = cv.height;
        const x = c.getContext("2d", { willReadFrequently: true });
        x.drawImage(cv, 0, 0);
        return x.getImageData(0, 0, c.width, c.height).data;
      };
      const p = px(a), q = px(b);
      let n = 0;
      for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 40) n++;
      return n / (p.length / 4);
    }, steps);
    await page.close();
    t.diagnostic(`${name}: ${typeof bad === "number" ? `${(bad * 100).toFixed(3)}% of the pixels differ` : bad}`);
    if (!(bad < 0.002)) failed.push(name);
  }
  assert.deepEqual(failed, []);
});
