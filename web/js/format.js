// Numbers and money in the reader's language. Portuguese: "10,9 tri", "203 mi", "12,5 mil", "R$ 1.638"; English:
// "10.9T", "203M", "12.5K", "R$1,638". null and NaN print as an en dash: unknown is never shown as 0.
import { LANG, LOCALE, T } from "./i18n.js";

const PT = LANG !== "en";
const NONE = "–";
const NB = "\u00a0"; // no-break space: a number never parts from its currency or scale word
const cache = new Map();
/** `n` with exactly `d` decimals (`min` = fewest decimals kept). */
export function fixed(n, d = 0, min = d) {
  if (n == null || Number.isNaN(n)) return NONE;
  const k = d * 10 + min;
  if (!cache.has(k)) cache.set(k, new Intl.NumberFormat(LOCALE, { minimumFractionDigits: min, maximumFractionDigits: d }));
  return cache.get(k).format(n);
}

// [size, pt, en]. pt-BR abbreviations take a space: 10,9 tri · 203 mi · 12,5 mil.
const UNITS = [[1e12, NB + "tri", "T"], [1e9, NB + "bi", "B"], [1e6, NB + "mi", "M"], [1e3, NB + "mil", "K"]];

/** Three significant digits with a scale word. A value that rounds up to 1,000 moves to the next word (1.0 mi, not 1000 mil). */
export function compact(n) {
  if (n == null || Number.isNaN(n)) return NONE;
  const a = Math.abs(n);
  if (Math.round(a) < 1000) return fixed(n, 0);
  let k = UNITS.findIndex(([size]) => a >= size);
  if (k < 0) k = UNITS.length - 1;
  const digits = (v) => (Math.abs(v) >= 99.95 ? 0 : 1);
  let v = n / UNITS[k][0];
  if (k > 0 && Math.abs(Number(v.toFixed(digits(v)))) >= 1000) v = n / UNITS[--k][0];
  return fixed(v, digits(v), UNITS[k][0] === 1e3 ? 0 : digits(v)) + UNITS[k][PT ? 1 : 2];
}

const R$ = PT ? "R$" + NB : "R$";
const signed = (n, text) => (n < 0 ? "−" : "") + R$ + text;
/** Short money: R$ 10,9 tri. */
export const money = (n) => (n == null || Number.isNaN(n) ? NONE : signed(n, compact(Math.abs(n))));
/** Full money in whole reais: R$ 1.638. (The name is the original project's; the currency is BRL.) */
export const dollars = (n) => (n == null || Number.isNaN(n) ? NONE : signed(n, fixed(Math.abs(n), 0)));
/** Short US dollars, for trade: US$ 5,4 bi. */
export const usd = (n) => (n == null || Number.isNaN(n) ? NONE : (n < 0 ? "−" : "") + "US$" + (PT ? NB : "") + compact(Math.abs(n)));
/** Mining icons carry the royalty paid (CFEM), which must not read as output. */
export const royalty = (n) => T(`${money(n)} em royalties`, `${money(n)} in royalties`);
export const int = (n) => fixed(n == null ? null : Math.round(n), 0);
export const pct = (x, d = 1) => (x == null || Number.isNaN(x) ? NONE : fixed(x * 100, d) + "%");
export const signedPct = (x, d = 1) => (x == null || Number.isNaN(x) ? NONE : (x > 0 ? "+" : "") + pct(x, d).replace("-", "−"));

export function yieldValue(y, v) {
  return y.unit === "brl" ? money(v) : compact(v);
}

/** Population on banners: 20,7 mi / 96 mil. Places under a thousand keep their number. */
export function popShort(n) {
  if (n == null || Number.isNaN(n)) return NONE;
  if (Math.round(n / 1e3) >= 1000) return fixed(n / 1e6, 1) + T(NB + "mi", "M");
  return n < 1000 ? int(n) : fixed(n / 1e3, 0) + T(NB + "mil", "K");
}

/** "A, B e C" / "A, B and C". */
export const andList = (items) => new Intl.ListFormat(LOCALE, { type: "conjunction" }).format(items);

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
