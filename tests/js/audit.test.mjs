// Points of attention: what a panel, the map and the Almanac say about a case. Rules on small made-up files; the built file, when it exists, at the end.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { skip, start } from "./browser.mjs";

globalThis.Path2D ??= class { moveTo() {} lineTo() {} closePath() {} quadraticCurveTo() {} };
const { slotHtml, auditPage, caseHtml, rank } = await import("../../web/js/ui/audit.js");
const { makeGrid } = await import("../../web/js/hex.js");
const { createModel, makeLayers, TOGGLES } = await import("../../web/js/ext/events/index.js");

const status = (id, name) => ({ id, name, name_en: `${name} (en)`, description: `sobre ${name}`, description_en: "about", color: "#336699" });
const kase = (id, st, more = {}) => ({
  id, status: st, geoid: "5103403", uf: "MT", place: "Cuiabá", place_en: "Cuiabá", slot: "council", subject: "Vereador", subject_en: "Councillor", period: "2026", period_en: "2026",
  published: `publicado ${id}`, published_en: "p", expected: "limite", expected_en: "limit", rule: "cap", refused: [], why: `porque ${id}`, why_en: "w", checked: "conferido", checked_en: "c",
  links: [{ title: "Fonte", title_en: "Source", url: "https://exemplo.gov.br/a" }], official: null, money: null, date: "2026-12-24", cell: 100, ...more,
});
const FILE = {
  date: "2026-12-24", note: "nota", note_en: "note", sources: [],
  statuses: [status(1, "Explicado"), status(2, "Erro"), status(3, "Limite"), status(4, "Sem explicação"), status(5, "Achado"), status(6, "Suspeito")],
  rules: [{ id: "cap", name: "Acima do limite", name_en: "Over", found: 245, not_investigated: 200 }],
  cases: [
    kase("a", 3), kase("b", 1), kase("c", 1, { slot: "town", refused: ["payroll"] }), kase("d", 4, { slot: "taxes" }), kase("e", 2), kase("f", 5, { official: { body: "TCE", body_en: "TCE", date: "2026-05-01", stage: "cabe recurso", stage_en: "open", url: "https://tce.mt.gov.br/x" } }), kase("g", 4),
    kase("h", 3, { geoid: null, place: "Tribunal", slot: "courts" }), kase("i", 4, { geoid: null, place: "TRT", slot: null }), kase("j", 4, { geoid: null, uf: null, place: "Câmara", slot: null, cell: null }),
  ],
  unsettled: { munis: { 5103403: { mayor: [20000, 41000, 4] }, 5105903: { deputy: [9000, 9000, 1] }, 1100023: { mayor: [3000, 8000, 1, "two"], councillor: [1213, 1213, 1, "page"] } } },
};
const CUIABA = { geoids: ["5103403"] };

test("an explained figure gets no warning, a refused one always says what was published", () => {
  const council = slotHtml(FILE, "council", CUIABA), town = slotHtml(FILE, "town", CUIABA);
  assert.doesNotMatch(council, /publicado b/);
  assert.match(town, /publicado c.*fica fora das somas, das médias e das lentes/s);
  assert.equal(slotHtml(FILE, "taxes", { geoids: ["1100015"] }), "");
});

test("two published amounts are said beside the figure, although the case is explained", () => {
  const file = { ...FILE, cases: [kase("m", 1, { slot: "town", misread: true })] };
  assert.match(slotHtml(file, "town", CUIABA), /publicado m porque m/);
  assert.doesNotMatch(slotHtml(file, "town", CUIABA), /fica fora das somas/);
});

test("the most serious come first, and the rest are one click away", () => {
  const html = slotHtml(FILE, "council", CUIABA);
  assert.deepEqual([...html.matchAll(/publicado (\w)/g)].map((m) => m[1]), ["f", "a", "g"]);
  assert.match(html, /data-cases="f a g e"[^>]*>Ver os 4 casos/);
});

test("one case of several town halls shows in the panel of each of them", () => {
  const file = { ...FILE, cases: [kase("w", 2, { geoid: null, uf: null, cell: null, geoids: ["5103403", "1100015"], slot: "cash", refused: ["grade"],
    each: { 5103403: { place: "Cuiabá", published: "nota w1", published_en: "g" }, 1100015: { place: "Alta Floresta", published: "nota w2", published_en: "g" } } })] };
  assert.match(slotHtml(file, "cash", { geoids: ["5103403"] }), /<p>nota w1 Este valor fica fora das somas/);
  assert.match(slotHtml(file, "cash", { geoids: ["3550308", "1100015"] }), /Alta Floresta\.<\/b> nota w2/);
  assert.equal(slotHtml(file, "cash", { geoids: ["3550308"] }), "");
});

test("pay without a normal month says so, for one municipality only", () => {
  assert.match(slotHtml(FILE, "town", CUIABA), /mudam de um mês para o outro \(de R\$\s20\.000 a R\$\s41\.000\)/);
  assert.match(slotHtml(FILE, "town", { geoids: ["5105903"] }), /Só há um mês publicado/);
  assert.equal(slotHtml(FILE, "town", { geoids: ["5105903", "1100015"] }), "");
});

test("a corrected figure says the map uses another one, and pay the file cannot settle says why", () => {
  const c = kase("k", 2, { corrected: ["taxes"], refused: [] }), file = { ...FILE, cases: [c] }, html = slotHtml(file, c.slot, { geoids: [c.geoid] });
  assert.match(html, /O mapa usa outro valor, de fonte oficial\./);
  assert.doesNotMatch(html, /fica fora das somas/);
  assert.match(caseHtml(file, c), /O mapa usa outro valor/);
  const at = { geoids: ["1100023"] };
  assert.match(slotHtml(FILE, "town", at), /valores diferentes no mesmo mês/);
  assert.match(slotHtml(FILE, "council", at), /com líquido zero/);
});

test("a state shows its bodies beside their figures and counts its municipalities", () => {
  assert.match(slotHtml(FILE, "courts", { uf: "MT" }), /Tribunal/);
  const place = slotHtml(FILE, "place", { uf: "MT" });
  assert.match(place, /TRT/);
  assert.match(place, /Em municípios do estado, 5 casos: achado: 1; limite: 1; sem explicação: 2; erro: 1/);
  assert.match(slotHtml(FILE, "place", { uf: "AC" }), /isso não é um atestado/);
});

test("the Almanac: every case once, counts, the figures not investigated, and the cases asked for", () => {
  const all = auditPage(FILE);
  for (const c of FILE.cases) assert.equal(all.split(`id="case-${c.id}"`).length, 2, c.id);
  assert.match(all, /<b>200<\/b> valores/);
  assert.match(all, /prova nada sozinho/);
  assert.doesNotMatch(all, /undefined|null|NaN/);
  const one = auditPage(FILE, ["f"]);
  assert.match(one, /id="case-f" open/);
  assert.match(one, /TCE, 01\/05\/2026\. Fase: cabe recurso/);
  assert.doesNotMatch(one, /case-a"/);
});

test("a suspicious case lists its evidence, the explanations tested and that no official body confirmed it", () => {
  const proof = (n) => ({ text: `prova ${n}`, text_en: "e", title: "Contas", title_en: "Accounts", url: `https://exemplo.gov.br/${n}` });
  const c = kase("s", 6, { evidence: [proof(1), proof(2)], tested: [{ text: "testada", text_en: "t" }], unknown: "falta", unknown_en: "u" }), file = { ...FILE, cases: [...FILE.cases, c] };
  assert.match(caseHtml(file, c), /Nenhum órgão oficial confirmou.*prova 1.*prova 2.*testada.*falta/s);
  const html = slotHtml(file, "council", CUIABA);
  assert.match(html, /au-strong.*porque s Nenhum órgão oficial confirmou/s);
  assert.deepEqual([...html.matchAll(/publicado (\w)/g)].map((m) => m[1]), ["f", "s", "a"]);
});

test("text from the file is escaped, and only web addresses become links", () => {
  const html = caseHtml(FILE, kase("z", 4, { why: "<img src=x>", links: [{ title: "t", title_en: "t", url: "javascript:alert(1)" }] }));
  assert.doesNotMatch(html, /<img|javascript:/);
});

const read = (n) => JSON.parse(fs.readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));
const raw = read("world"), g = raw.grid, w = { grid: makeGrid({ cols: g.cols, rows: g.rows, radius: g.radius ?? g.R, ...g }), raw };
const built = fs.existsSync(new URL("../../web/data/audit.json", import.meta.url));

function layerOf(file) {
  const model = createModel(w), opened = [];
  model.setData("audit", file);
  const layer = makeLayers(model, { audit: true }, { pedia: { open: (...a) => opened.push(a) } }).find((l) => l.id === "audit");
  return { model, layer, opened };
}

test("one mark per place: explained cases and national bodies have none", () => {
  const { model, layer, opened } = layerOf(FILE), [mark] = model.audit.marks;
  assert.equal(model.audit.marks.length, 1);
  assert.deepEqual(mark.cases.map((c) => c.status), [5, 3, 3, 4, 4, 4, 2]);
  assert.equal(layer.hit(mark.x, mark.y, 10), mark);
  assert.equal(layer.hit(-9999, -9999, 10), null);
  layer.open(mark);
  assert.deepEqual(opened[0], ["audit", mark.cases.map((c) => c.id)]);
  const legend = TOGGLES.find((t) => t.id === "audit").legend(model);
  assert.match(legend.note, /Fora do mapa: 1 caso de órgãos nacionais/);
  assert.match(legend.unit, /não prova irregularidade/);
});

test("the built file: tooltips and pages without holes, in the order of the statuses", { skip: !built }, () => {
  const file = read("audit"), { model, layer } = layerOf(file);
  for (const m of model.audit.marks) { assert.doesNotMatch(layer.tooltip(m), /undefined|null|NaN|\[object/); assert.ok(layer.hit(m.x, m.y, 12)); }
  for (const c of file.cases) assert.doesNotMatch(caseHtml(file, c), /undefined|NaN|\[object/);
  const order = [...file.cases].sort(rank).map((c) => c.status);
  assert.deepEqual([...new Set(order)], [5, 6, 3, 4, 2, 1].filter((s) => order.includes(s)));
});

test("in the browser: a panel's warning opens the case in the Almanac", { skip: skip || !built }, async (t) => {
  const file = read("audit"), c = file.cases.find((x) => x.geoid && x.status > 1 && raw.counties.some((m) => m.geoid === x.geoid));
  const open = await start(t), page = await open(`#muni=${c.geoid}`);
  await page.waitForSelector(".au-note .au-open");
  await page.click(`.au-open[data-cases="${c.id}"]`);
  await page.waitForSelector(`#pedia:not([hidden]) #case-${c.id}`);
  await page.click("[data-all-cases]");
  assert.equal(await page.locator(".au-case").count(), file.cases.length);
});
