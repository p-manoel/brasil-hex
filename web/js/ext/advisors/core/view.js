// Controls shared by the advisor and Explorer views.
import { esc, el } from "./util.js";

/** A segmented control. options: [{value, label}] → {el, set(v)} */
export function segmented(parent, { options, value, onChange, label }) {
  const g = el("div", "adv-seg");
  g.setAttribute("role", "group");
  g.setAttribute("aria-label", label);
  g.innerHTML = options.map((o) => `<button type="button" data-v="${esc(o.value)}">${esc(o.label)}</button>`).join("");
  const set = (v) => { value = v; for (const b of g.children) b.setAttribute("aria-pressed", String(b.dataset.v === String(v))); };
  g.addEventListener("click", (e) => {
    const b = e.target.closest("[data-v]");
    if (!b || b.dataset.v === String(value)) return;
    set(b.dataset.v);
    onChange(b.dataset.v);
  });
  set(value);
  parent.appendChild(g);
  return { el: g, set };
}

const optionsHtml = (options, value) => {
  const groups = new Map();
  for (const o of options) {
    const g = o.group || "";
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(o);
  }
  const one = (o) => `<option value="${esc(o.value)}"${String(o.value) === String(value) ? " selected" : ""}>${esc(o.label)}</option>`;
  return [...groups].map(([g, list]) => (g ? `<optgroup label="${esc(g)}">${list.map(one).join("")}</optgroup>` : list.map(one).join(""))).join("");
};
/** A labelled <select>. options: [{value, label, group?}] → {el, select, set(v), setOptions(options, v)} */
export function selectBox(parent, { options, value, onChange, label, cls = "", hideLabel = false }) {
  const wrap = el("label", `adv-select ${cls}`, `<span${hideLabel ? ' class="sr-only"' : ""}>${esc(label)}</span><select>${optionsHtml(options, value)}</select>`);
  const s = wrap.querySelector("select");
  s.addEventListener("change", () => onChange(s.value));
  parent.appendChild(wrap);
  return { el: wrap, select: s, set(v) { s.value = v; }, setOptions(list, v) { s.innerHTML = optionsHtml(list, v); } };
}
