// The core: the URL hash with extensions that register late, downloads that fail, codes of municipalities newer than the
// census, and (in a browser) the lens menu on small screens.
import test from "node:test";
import assert from "node:assert/strict";
import { skip, start } from "./browser.mjs";

const page = { hash: "", pathname: "/", search: "" };
const go = (u) => { page.hash = u.includes("#") ? u.slice(u.indexOf("#")) : ""; };
globalThis.location = page;
globalThis.window = { addEventListener() {} };
globalThis.history = { pushState: (a, b, u) => go(u), replaceState: (a, b, u) => go(u) };

const { createHashState } = await import("../../web/js/app/api.js");
const { loadJSON, retryable } = await import("../../web/js/app/data.js");
const { createMunis } = await import("../../web/js/munis.js");

/** The hash state of a page opened at `hash`; core is the app's side of it. */
function openAt(hash) {
  page.hash = hash;
  const core = { city: null, at: [10, 20, 1] };
  const url = createHashState({ read: () => core, apply: (p) => { core.city = p.city; } });
  url.applyCurrent(true);
  return { core, url };
}
const key = () => { const k = { value: null, get: () => k.value, set: (v) => { k.value = v; } }; return k; };

test("a key keeps its place in the URL until its extension registers, and then arrives", async () => {
  const { url } = openAt("#city=2927408&view=city&advisor=trabalho");
  url.flush(); // the flight to the city landed before the extensions are here
  assert.equal(page.hash, "#city=2927408&at=10,20,1&view=city&advisor=trabalho");
  const view = key(), advisor = key();
  url.register("view", view);
  url.register("advisor", advisor);
  await null;
  assert.deepEqual([view.value, advisor.value], ["city", "trabalho"]);
  view.value = advisor.value = null; // from now on the extensions decide
  url.flush();
  assert.equal(page.hash, "#city=2927408&at=10,20,1");
});

test("a view that was waiting for one city never opens on another", async () => {
  for (const city of ["3550308", null]) for (const written of [true, false]) {
    const { core, url } = openAt("#city=2927408&view=city&advisor=trabalho");
    core.city = city;
    if (written) {
      url.flush();
      assert.equal(page.hash, `#${city ? `city=${city}&` : ""}at=10,20,1&advisor=trabalho`);
    } // else the extension registers before the URL has caught up
    const view = key();
    url.register("view", view);
    await null;
    assert.equal(view.value, null);
  }
});

test("a failed download is forgotten; a success and a missing file are kept", async () => {
  const answers = [() => { throw new TypeError("network"); }, () => ({ ok: false, status: 503 }), () => ({ ok: true, status: 200, json: async () => [1] })];
  let calls = 0;
  globalThis.fetch = async () => answers[calls++]();
  const load = retryable(() => loadJSON("citizens", { optional: true }));
  await assert.rejects(load());
  await assert.rejects(load());
  const [a, b] = await Promise.all([load(), load()]);
  assert.deepEqual([a, b, calls], [[1], [1], 3]);
  globalThis.fetch = async () => ({ ok: false, status: 404 });
  assert.equal(await loadJSON("gone", { optional: true }), null);
  await assert.rejects(loadJSON("munis"));
});

test("a municipality newer than the census leads to its parent", () => {
  const world = { states: [{ fips: "51", abbr: "MT", name: "Mato Grosso" }], counties: [{ geoid: "5107925", name: "Sorriso" }, { geoid: "5106240", name: "Nova Ubiratã" }], county: [] };
  const munis = createMunis({ world, weights: {}, cities: [] });
  assert.equal(munis.resolve("5101837"), null);
  assert.deepEqual(munis.resolve("5106240"), { index: 1, extra: null });
  const extra = { geoid: "5101837", name: "Boa Esperança do Norte", parents: ["5106240", "5107925"] };
  munis.fill({ fields: [], cols: {}, extra: [extra] }, { cells: [] });
  assert.deepEqual(munis.resolve("5101837"), { index: 1, extra });
  assert.equal(munis.resolve("9999999"), null);
});

test("no state colour can be mistaken for water", async () => {
  const { STATE_PALETTE } = await import("../../web/js/color.js");
  assert.equal(new Set(STATE_PALETTE.map(String)).size, 12);
  for (const [r, g, b] of STATE_PALETTE) assert.ok(!(g > r && b > 0.75 * g), `rgb(${r}, ${g}, ${b}) is blue or teal`);
});

test("the panel of Brazil in 2027 opens from a link, gives way to a place, and closes", { skip }, async (t) => {
  const open = await start(t), page = await open("#brasil=2027");
  const panel = page.locator("#city-panel");
  await panel.locator("[data-chart]").first().waitFor();
  assert.equal(await panel.locator("[data-chart]").count(), 11);
  assert.match(await panel.innerText(), /previsão do mercado em 18\/12\/2026[^]*déficit de 9,38% do PIB[^]*De cada R\$\s100 gastos/i);
  await page.evaluate(() => window.__app.selectState("RJ"));
  assert.deepEqual(await page.evaluate(() => [window.__app.mode, document.getElementById("city-panel").dataset.kind]), [null, "state"]);
  await page.locator("#btn-outlook").click();
  await panel.locator("[data-chart]").first().waitFor();
  assert.equal(await page.evaluate(() => window.__app.state.selectedState), null);
  await page.keyboard.press("Escape");
  assert.deepEqual(await page.evaluate(() => [window.__app.mode, document.getElementById("city-panel").hidden]), [null, true]);
});

test("the lens menu fits a phone and a short window, and every lens can be reached", { skip }, async (t) => {
  const open = await start(t);
  for (const [width, height] of [[375, 667], [844, 390], [1200, 500]]) for (const lang of ["pt", "en"]) {
    const page = await open(`?lang=${lang}`, { viewport: { width, height } }), at = `${width}×${height} ${lang}`;
    await page.waitForSelector("#btn-lenses .caret");
    await page.click("#btn-lenses");
    const r = await page.evaluate(() => {
      const box = document.getElementById("lens-picker").getBoundingClientRect(), tiles = [...document.querySelectorAll(".lp-tile")];
      const seen = (el) => { el.scrollIntoView({ block: "nearest" }); const b = el.getBoundingClientRect(); return b.top >= box.top && b.bottom <= box.bottom + 1 && b.left >= box.left && b.right <= box.right; };
      return {
        top: box.top - document.getElementById("topbar").getBoundingClientRect().bottom, bottom: innerHeight - box.bottom, height: box.height, count: tiles.length,
        hidden: tiles.filter((x) => !seen(x)).map((x) => x.dataset.id), cut: tiles.filter((x) => x.scrollWidth > x.clientWidth || x.scrollHeight > x.clientHeight).map((x) => x.dataset.id),
        noIcon: tiles.filter((x) => !x.querySelector(".lp-ic svg")).map((x) => x.dataset.id), heads: [...document.querySelectorAll(".lp-group h4")].filter((h) => !h.querySelector("svg")).map((h) => h.textContent),
      };
    });
    assert.ok(r.top >= 0 && r.bottom >= 0 && r.height > 180, `${at}: ${JSON.stringify(r)}`);
    assert.deepEqual([r.hidden, r.cut, r.noIcon, r.heads], [[], [], [], []], at);
    assert.ok(r.count > 29, `${at}: ${r.count}`);
    await page.close();
  }
});
