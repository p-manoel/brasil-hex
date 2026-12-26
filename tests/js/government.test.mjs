// The Almanac pages of web/js/ui/government.js: powers, ministries, laws, provisional measures, party votes and amendments; and approval in the state panel.
import test from "node:test";
import assert from "node:assert/strict";
import { skip, start } from "./browser.mjs";

const PAGES = {
  powers: [/Nomear e demitir ministros\s*Decide sozinho/, /Constituição, art\. 84, XIV; 101/, /LC 101, art\. 9º/],
  ministries: [/39 ministros/, /Ministério da Saúde\s*R\$\s284\sbi/, /Ministério da Segurança Pública\s*R\$\s27,5\sbi dividido/],
  laws: [/R\$\s600/, /Lei Complementar 200\/2023/],
  acts: [/17 medidas provisórias e 85 vetos/, /1405\/2026\s+Cria o Ministério da Segurança Pública\s+13\/05\/2027/],
  positions: [/Agro e terra \(34%\)/, /Não prevê os votos/],
  amendments: [/Em 2026, somaram R\$\s44,0\sbi/, /não obrigatória/],
};

for (const [name, viewport] of [["computer", { width: 1280, height: 800 }], ["phone", { width: 375, height: 667 }]]) {
  test(`on a ${name}, every page about the government opens and fits`, { skip }, async (t) => {
    const page = await (await start(t))("#brasil=2027", { viewport }), errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.locator('[data-power="nation"] [data-almanac="powers"]').click();
    for (const [id, says] of Object.entries(PAGES)) {
      await page.locator(`#pedia-nav [data-page="${id}"]`).click();
      await page.waitForSelector("#pedia-body .pw-links");
      const text = await page.locator("#pedia-body").innerText();
      for (const s of says) assert.match(text, s, id);
      assert.doesNotMatch(text, /undefined|NaN|null/, id);
      assert.ok(await page.evaluate(() => { const b = document.getElementById("pedia-body"); return b.scrollWidth <= b.clientWidth; }), `${id} is wider than the window`);
    }
    assert.deepEqual(errors, []);
  });
}

test("a ministry opens to its budget, its largest actions and its bodies; the laws share the powers' file", { skip }, async (t) => {
  const page = await (await start(t))("#brasil=2027");
  await page.locator('[data-power="nation"] [data-almanac="ministries"]').click();
  const energy = page.locator(".gv-min", { hasText: "Ministério de Minas e Energia" }).first();
  await energy.locator("summary").click();
  assert.match(await energy.innerText(), /Royalties do petróleo[\s\S]*obrigatório[\s\S]*Empresas:[\s\S]*PETROBRAS/);
  await page.locator('#pedia-body [data-page="laws"]').click();
  await page.locator('#pedia-body [data-page="powers"]').click();
  assert.match(await page.locator("#pedia-body h2").innerText(), /Poderes do presidente/i);
});

test("a state shows the government's approval as a poll", { skip }, async (t) => {
  const page = await (await start(t))("#state=PI");
  await page.waitForSelector('#city-panel [data-power="alignment"] .stat-row');
  assert.match(await page.locator('#city-panel [data-power="alignment"]').innerText(), /73%[\s\S]*Brasil 47%[\s\S]*Genial\/Quaest[\s\S]*Não é um dado oficial/);
});
