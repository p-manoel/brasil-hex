// Words around the numbers: articles of the states, large amounts written out, short joins.
// Numbers themselves are always formatted by web/js/format.js.
import { T, LANG } from "../../../i18n.js";
import { fixed, int, pct } from "../../../format.js";

// Grammatical gender of the states that take an article; the others take none ("em Goiás", "de São Paulo").
const ARTICLE = {
  AC: "o", AP: "o", AM: "o", BA: "a", CE: "o", DF: "o", ES: "o", MA: "o", PA: "o", PB: "a", PR: "o", PI: "o",
  RJ: "o", RN: "o", RS: "o", TO: "o",
};
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** How a place is written in a sentence: {name, the, The, of, in, In}. `abbr` = state abbreviation, or null for Brazil. */
export function placeWords(name, abbr) {
  if (LANG === "en") return { name, the: name, The: name, of: `of ${name}`, in: `in ${name}`, In: `In ${name}` };
  const a = abbr ? ARTICLE[abbr] : "o";
  const w = a ? { the: `${a} ${name}`, of: `d${a} ${name}`, in: `n${a} ${name}` } : { the: name, of: `de ${name}`, in: `em ${name}` };
  return { name, ...w, The: cap(w.the), In: cap(w.in) };
}

const BIG = [[1e12, "trilhão", "trilhões", "trillion"], [1e9, "bilhão", "bilhões", "billion"], [1e6, "milhão", "milhões", "million"]];
/** 10943345439000 → "10,9 trilhões"; below a million, the whole number. Portuguese uses the singular under 2. */
export function words(n) {
  if (n == null || !Number.isFinite(n)) return "–";
  for (const [size, one, many, en] of BIG) {
    const v = n / size;
    if (Math.abs(v) < 0.9995) continue;
    const t = fixed(v, Math.abs(v) >= 99.95 ? 0 : 1);
    return `${t} ${T(Math.abs(v) < 1.95 ? one : many, en)}`;
  }
  return int(n);
}
/** "R$ 10,9 trilhões" */
export const reais = (n) => (n == null || !Number.isFinite(n) ? "–" : `R$${T(" ", "")}${words(n)}`);
/** "de" is needed between a rounded million and a noun: "1,2 milhão de pessoas", but "850 pessoas". */
export const counted = (n, one, many) => {
  if (LANG === "en") return `${words(n)} ${Math.round(n) === 1 ? one : many}`;
  return `${words(n)} ${Math.abs(n) >= 999500 ? "de " : ""}${Math.round(n) === 1 ? one : many}`;
};
/** Portuguese keeps the singular below 2: "1,6 foco", "2,1 focos". */
export const few = (n, one, many) => (Math.abs(n) < 1.95 ? one : many);
/** "2,8 vezes" / "2.8 times" */
export const times = (r, d = 1) => `${fixed(r, d)} ${T(few(r, "vez", "vezes"), "times")}`;

/** A share with one decimal; a real share too small for it says so instead of reading 0. */
export const share = (x) => (x === 0 ? "0%" : x != null && x > 0 && x < 0.0005 ? T("menos de 0,1%", "less than 0.1%") : pct(x, 1));
