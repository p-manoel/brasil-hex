// Values of a metric as text. All numbers go through web/js/format.js; unknown is "sem dados", never 0 or a blank.
import { T } from "../../../i18n.js";
import { fixed, compact, money, dollars, int, pct, signedPct } from "../../../format.js";

export const known = (v) => typeof v === "number" && Number.isFinite(v);
export const noData = () => T("sem dados", "no data");
const float = (v) => fixed(v, Math.abs(v) < 0.1 && v !== 0 ? 2 : Math.abs(v) < 1000 ? 1 : 0);

const FULL = {
  int, brl: dollars, money, pct: (v) => pct(v, 1), signed: (v) => signedPct(v, 1), float, years: (v) => fixed(v, 1),
  percent: (v) => `${fixed(v, 1, 0)}%`, // already 0 to 100
  km2: (v) => fixed(v, v < 100 ? 1 : 0), ratio: (v) => `${fixed(v, 2)}×`,
};
/** Full value for cells, tooltips and lists; `mark` is "", "≥" (lower bound) or "≈" (approximation). */
export const fmtValue = (m, v, mark = "") => (known(v) ? `${mark ? `${mark} ` : ""}${(FULL[m.format] || float)(v)}` : noData());
/** Short value for axes and legends. */
export function fmtAxis(m, v) {
  if (!known(v)) return "";
  if (m.format === "pct" || m.format === "signed") return (m.format === "signed" ? signedPct : pct)(v, Math.abs(v) < 0.01 && v !== 0 ? 1 : 0);
  if (m.format === "percent") return FULL.percent(v);
  if (m.format === "money" || m.format === "brl") return money(v);
  if (Math.abs(v) >= 1000) return compact(v);
  return fixed(v, Math.abs(v) >= 10 ? 0 : Math.abs(v) >= 1 ? 1 : 2, 0);
}
