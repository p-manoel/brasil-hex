// The Explorer's logic without the page: filtering, sorting, axis choices and the CSV file. Tested in Node.
import { T, LANG, tx } from "../../../i18n.js";
import { fold } from "./model.js";
import { fmtValue, known } from "./fmt.js";
import { tierClass, tierName } from "./data.js";
import { srcName, basisName } from "./metrics.js";

const collator = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

/** Rows that pass the filters. f = {uf, tier, search, ranges: [{key, min, max}]}. An unknown value never passes a range. */
export function filterRows(level, f = {}) {
  const words = fold(f.search).split(/\s+/).filter(Boolean);
  const ranges = (f.ranges || []).map((r) => ({ ...r, v: level.column(r.key).v }));
  return level.rows.filter((r) => {
    if (f.uf && !r.uf.includes(f.uf)) return false;
    if (f.tier && tierClass(r.tier) !== Number(f.tier)) return false;
    if (words.length) {
      r.hay ??= ` ${fold(`${r.name} ${r.full || ""} ${r.uf.join(" ")}`)} ${r.code}`;
      if (!words.every((w) => r.hay.includes(` ${w}`) || (w.length > 2 && r.hay.includes(w)))) return false;
    }
    return ranges.every(({ v, min, max }) => known(v[r.k]) && (min == null || v[r.k] >= min) && (max == null || v[r.k] <= max));
  });
}

/** Sorted copy. sort = {key: "name" | metric key, dir: "asc" | "desc"}. Unknown values come last in both directions. */
export function sortRows(level, rows, sort) {
  const dir = sort.dir === "asc" ? 1 : -1;
  const byName = (a, b) => collator.compare(a.name, b.name) || collator.compare(a.sub, b.sub);
  if (sort.key === "name") return [...rows].sort((a, b) => dir * byName(a, b));
  const { v } = level.column(sort.key);
  return [...rows].sort((a, b) => {
    const x = v[a.k], y = v[b.k], nx = !known(x), ny = !known(y);
    if (nx || ny) return nx && ny ? byName(a, b) : nx ? 1 : -1;
    return dir * (x - y) || byName(a, b);
  });
}

/** A strictly positive, very uneven column reads better on a log axis. */
export function wantsLog(m, values) {
  if (!["int", "money", "brl", "float", "km2", "ratio"].includes(m.format)) return false;
  const s = Array.from(values).filter(known).sort((a, b) => a - b);
  if (s.length < 5 || s.filter((v) => v <= 0).length > s.length * 0.02) return false;
  const lo = s[Math.floor(s.length * 0.02)], hi = s[Math.floor(s.length * 0.98)];
  return lo > 0 && hi / lo > 8;
}

/** "1,5 mi", "25%", "R$ 2.000" → a number in the measure's own scale, or null. Percent measures take percentages. */
export function parseInput(text, m, lang = LANG) {
  let t = String(text).toLowerCase().replace(/r\$|\s|×|\+/g, "").replace("−", "-");
  t = lang === "en" ? t.replace(/,/g, "") : t.replace(/\./g, "").replace(",", ".");
  const p = /^(-?\d+(?:\.\d+)?|-?\.\d+)(%|mil|mi|bi|tri|k|m|b|t)?$/.exec(t);
  if (!p) return null;
  const k = { mil: 1e3, k: 1e3, mi: 1e6, m: 1e6, bi: 1e9, b: 1e9, tri: 1e12, t: 1e12 }[p[2]] || 1;
  return Number(p[1]) * k * (m.format === "pct" || m.format === "signed" ? 0.01 : 1);
}

/** Where a measure comes from: its publication, or the source file's title for columns taken as they are. */
export const sourceOf = (m, sources = []) => {
  if (m.src) return srcName(m.src);
  const s = sources.find((x) => x.id === m.source);
  return s ? `${s.publisher ? `${tx(s, "publisher")}: ` : ""}${tx(s, "title")}` : m.source || "";
};

/** States and Brazil do not rely on sums where the total, or the score, is published. */
export const PUBLISHED_NOTE = () => T("Nos estados, área, empregos formais, lavouras e rebanhos são os totais publicados pelo IBGE. O Ideb e as crianças alfabetizadas são os resultados publicados pelo INEP para as escolas públicas, e os votos são os totais do TSE.", "For states, area, formal jobs, crops and herds are the totals IBGE publishes. The Ideb and children who can read are the results INEP publishes for public schools, and votes are TSE's totals.");

/** CSV of the rows on screen: raw numbers, codes as text, then notes and sources. Portuguese spreadsheets expect ";" and ",". */
export function toCsv(level, rows, metrics, { lang = LANG, date = new Date(), sources = [] } = {}) {
  const sep = lang === "en" ? "," : ";";
  const cell = (s) => { const t = String(s ?? ""); return /["\r\n]/.test(t) || t.includes(sep) ? `"${t.replace(/"/g, '""')}"` : t; };
  const number = (v) => { const t = String(+v.toPrecision(12)); return lang === "en" ? t : t.replace(".", ","); };
  const cols = metrics.map((m) => ({ m, ...level.column(m.key) }));
  const unit = (m) => [m.unit, m.year].filter(Boolean).join(", ");
  const head = [T("codigo_ibge", "ibge_code"), T("nome", "name"), "uf", T("classe_regic", "regic_class"), ...cols.map(({ m }) => `${m.label}${unit(m) ? ` (${unit(m)})` : ""}`)];
  const marked = cols.filter((c) => rows.some((r) => c.mark[r.k]));
  for (const c of marked) head.push(`${T("nota", "note")}: ${c.m.label}`);
  const NOTE = { "≥": T("limite mínimo", "lower bound"), "≈": T("aproximação", "approximation"), "": "" };
  const lines = [head, ...rows.map((r) => [
    r.code, r.name, r.uf.join("/"), tierName(r.tier) ?? "",
    ...cols.map((c) => (known(c.v[r.k]) ? number(c.v[r.k]) : "")), ...marked.map((c) => NOTE[c.mark[r.k]]),
  ])].map((l) => l.map(cell).join(sep));
  const src = [...new Set(metrics.map((m) => sourceOf(m, sources)).filter(Boolean))];
  const basis = metrics.filter((m) => m.basis).map((m) => `${m.label}: ${basisName(m.basis)}`);
  lines.push("", cell(T("Célula vazia = sem dados.", "Empty cell = no data.")), cell(`${T("Base", "Basis")}: ${basis.join(" | ")}`),
    cell(`${T("Fonte", "Source")}: ${src.join(" | ")}. ${T("Agregado por Brasil em Hexágonos a partir dos municípios", "Aggregated by Brasil em Hexágonos from municipalities")}, ${date.toISOString().slice(0, 10)}.${level.id === "states" ? ` ${PUBLISHED_NOTE()}` : ""}`));
  return `\ufeff${lines.join("\r\n")}\r\n`;
}
export const fmtCell = (level, m, row) => { const c = level.column(m.key); return fmtValue(m, c.v[row.k], c.mark[row.k]); };
