// The same rules in English (the language is fixed when i18n.js loads, so this needs its own process).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
globalThis.location = { search: "?lang=en" };
const WEB = new URL("../../web/data/", import.meta.url);
const files = ["world", "munis", "munis_more", "cities", "states", "nation", "protected"];

test("English findings carry no Portuguese", { skip: files.every((n) => existsSync(new URL(`${n}.json`, WEB))) ? false : "web/data is not built" }, async () => {
  const { createData } = await import("../../web/js/ext/advisors/core/data.js");
  const { createScope, findingsFor, plain } = await import("../../web/js/ext/advisors/rules/engine.js");
  const f = Object.fromEntries(files.map((n) => [n, JSON.parse(readFileSync(new URL(`${n}.json`, WEB)))]));
  const data = createData(f);
  data.addFile(f.munis_more);
  data.protected = f.protected;
  for (const id of ["economia", "trabalho", "conhecimento", "campo", "territorio", "cotidiano"]) {
    const { rules } = await import(`../../web/js/ext/advisors/rules/${id}.js`);
    for (const s of [null, ...data.uf.keys()]) for (const x of findingsFor(rules, createScope(data, s), 9)) {
      const t = `${x.title} ${plain(x.html)} ${x.caveat || ""}`;
      // "dos" and "das" are left out: they occur in place names.
      assert.doesNotMatch(t, /\b(não|pessoas|municípios|habitantes|contra|vezes|milhões|em 20)\b/, t);
    }
  }
  const { fmtValue } = await import("../../web/js/ext/advisors/core/fmt.js");
  assert.equal(fmtValue({ format: "brl" }, 1638.6), "R$1,639");
});
