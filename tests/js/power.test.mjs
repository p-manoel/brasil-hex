// Seats by party, votes with the government and the list of bills on screen (web/js/ui/power.js), and the Map menu beside tall legends.
import test from "node:test";
import assert from "node:assert/strict";
import { broken, skip, start } from "./browser.mjs";

const text = (page, sel) => page.locator(sel).innerText();
const power = (id) => `#city-panel [data-power="${id}"]`;

test("a state shows its assembly, its members of Congress and how they voted", { skip }, async (t) => {
  const page = await (await start(t))("#state=PR");
  await page.waitForSelector(`${power("assembly")} .pw-bar`);
  await page.waitForSelector(`${power("alignment")} .stat-row`);
  const a = await text(page, power("assembly"));
  assert.match(a, /Partido de quem governa: PL\s+14 de 54 cadeiras/);
  assert.match(a, /A linha marca 28 cadeiras/);
  assert.equal(await page.locator(`${power("assembly")} .pw-seats i.own`).count(), 1);
  const d = await text(page, power("delegation"));
  assert.match(d, /30 deputados federais/);
  assert.match(d, /Deltan Dallagnol \*[\s\S]*24\/12\/2026/);
  const v = await text(page, power("alignment"));
  assert.match(v, /64,0%[\s\S]*Brasil 64,1%[\s\S]*71,1%[\s\S]*Brasil 70,7%/);
  assert.match(v, /ao menos 10%[\s\S]*Não prevê/);
});

test("a city names the council it shows; a missing council is no data", { skip }, async (t) => {
  const open = await start(t), sp = await open("?lang=en#city=3550308");
  await sp.waitForSelector(`${power("council")} .pw-bar`);
  assert.match(await text(sp, power("council")), /Party of the mayor: MDB\s+7 of 55 seats/);
  assert.equal(await sp.locator("#city-panel h3", { hasText: "City council of São Paulo" }).count(), 1);
  for (const [hash, says] of [["#muni=1500800", /sem dados/], ["#muni=4302600", /sem dados/], ["#muni=5300108", /não tem Câmara Municipal/], ["#muni=2605459", /não elege vereadores/]]) {
    const page = await open(hash);
    await page.waitForSelector(`${power("council")} .stat-note:not(:text("Carregando"))`);
    assert.match(await text(page, power("council")), says, hash);
    assert.equal(await page.locator(`${power("council")} .pw-bar`).count(), 0, hash);
    await page.close();
  }
});

test("the City View has the council too", { skip }, async (t) => {
  const page = await (await start(t))("#city=4106902&view=city");
  await page.waitForSelector('.cv-dock [data-power="council"] .pw-bar');
  assert.match(await text(page, '.cv-dock [data-power="council"]'), /Partido da prefeitura/);
});

test("a failed download offers another try", { skip }, async (t) => {
  const net = broken("congress"), page = await (await start(t))("#state=SC", { route: net.route });
  await page.waitForSelector(`${power("delegation")} [role="alert"]`);
  await page.waitForSelector(`${power("assembly")} .pw-bar`); // from another file
  net.fix();
  await page.locator(`${power("delegation")} [data-again]`).click();
  await page.waitForSelector(`${power("alignment")} .stat-row`);
});

test("Brazil in 2027 leads to the Congress and to the bills", { skip }, async (t) => {
  const page = await (await start(t))("#brasil=2027"), errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.waitForSelector(`${power("nation")} .pw-bar`);
  assert.deepEqual(await page.locator(`${power("nation")} .pw-bar b`).allInnerTexts(), ["257", "308", "342", "41", "49", "54"]);
  await page.locator('[data-almanac="congress"]').click();
  await page.waitForSelector("#pedia-body .pw-two");
  const c = await text(page, "#pedia-body");
  for (const says of [/PL\s+121\s+22,7%\s+29/, /64,1%/, /Não prevê como o Congresso de 2027/, /ordem de tamanho, não de aliança/, /746/]) assert.match(c, says);
  await page.locator('#pedia-nav [data-page="bills"]').click();
  await page.waitForSelector(".pw-bill");
  assert.equal(await page.locator(".pw-bill").count(), 52);
  assert.match(await text(page, "#pedia-body"), /não o que é mais famoso[\s\S]*antes de fevereiro de 2015[\s\S]*texto original/);
  assert.deepEqual(errors, []);
});

test("the Map menu stays inside the window and every row can be reached, whatever legends are open", { skip }, async (t) => {
  const open = await start(t);
  for (const [width, height] of [[1280, 800], [1024, 768], [375, 667]]) for (const hash of ["", "#lens=prison_crowding&layers=prisons"]) {
    const page = await open(hash, { viewport: { width, height } }), at = `${width}×${height} ${hash}`;
    await page.waitForSelector("#btn-maplayers");
    if (hash) await page.waitForSelector("#legend:not([hidden])");
    await page.waitForTimeout(500);
    await page.click("#btn-maplayers");
    const r = await page.evaluate(() => {
      const pop = document.getElementById("map-layers-pop"), box = pop.getBoundingClientRect(), rows = [...pop.querySelectorAll("[data-toggle]")];
      const reached = (el) => {
        el.scrollIntoView({ block: "nearest" });
        const b = el.getBoundingClientRect(), top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        return b.top >= box.top - 1 && b.bottom <= box.bottom + 1 && el.contains(top);
      };
      return { over: box.top - document.getElementById("topbar").getBoundingClientRect().bottom, under: document.getElementById("lens-dock").getBoundingClientRect().top - box.bottom, left: box.left, right: innerWidth - box.right,
        count: rows.length, hidden: rows.filter((x) => !reached(x)).map((x) => x.dataset.toggle) };
    });
    assert.ok(r.over >= 0 && r.under >= 0 && r.left >= 0 && r.right >= 0 && r.count > 8, `${at}: ${JSON.stringify(r)}`);
    assert.deepEqual(r.hidden, [], at);
    await page.close();
  }
});
