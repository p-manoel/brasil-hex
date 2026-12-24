// The Explorer's table: draws only the rows in view (smooth at 5,570), scrolls both ways under a fixed header with the
// name column pinned, and works by keyboard as one ARIA grid.
//
// createTable(host, {caption, onHover(row|null), onPick(row, {add}), onOpen(row), onSort(key), onKey?}) →
//   {setView(rows, {columns, sort}), setHot(key, scroll), setSelected(Set), destroy()}
// column: {key, label, head (html), title, width (px), text(row), dim?(row) → true for "sem dados", bar?(row) → 0..1}
// The first column is the pinned name; its cell html comes from column.html(row).
import { T } from "../../../i18n.js";
import { esc, rafThrottle, onWidth, uid } from "./util.js";

const ROW = 30, HEAD = 40, RANK = 44;

export function createTable(host, o) {
  const id = uid("adv-grid");
  const root = document.createElement("div");
  root.className = "adv-grid";
  root.tabIndex = 0;
  root.setAttribute("role", "grid");
  root.setAttribute("aria-label", o.caption);
  root.innerHTML = `<div class="ag-head" role="row" aria-rowindex="1"></div><div class="ag-body" role="rowgroup"></div>`;
  host.appendChild(root);
  const head = root.querySelector(".ag-head"), body = root.querySelector(".ag-body");
  let rows = [], cols = [], sort = null, index = new Map(), hot = null, cursor = null, sel = new Set(), drawn = "";

  const place = () => {
    const total = RANK + cols.reduce((a, c) => a + c.width, 0);
    const spare = Math.max(0, root.clientWidth - total);
    // The name column takes the room the numbers leave.
    root.style.setProperty("--ag-cols", `${RANK}px ${cols.map((c, i) => `${c.width + (i ? 0 : spare)}px`).join(" ")}`);
    root.style.setProperty("--ag-w", `${total + spare}px`);
  };
  function drawHead() {
    head.innerHTML = `<span class="ag-c rank" role="columnheader"><span class="sr-only">${T("Posição", "Position")}</span></span>${cols.map((c, i) => {
      const dir = sort?.key === c.key ? sort.dir : null;
      return `<span class="ag-c ${i ? "num" : "name"}" role="columnheader" aria-sort="${dir === "asc" ? "ascending" : dir === "desc" ? "descending" : "none"}">
        <button type="button" tabindex="-1" data-sort="${esc(c.key)}" title="${esc(c.title)}"><span>${c.head}</span><i aria-hidden="true">${dir === "asc" ? "▲" : dir === "desc" ? "▼" : ""}</i></button></span>`;
    }).join("")}`;
  }
  function draw(force) {
    const top = root.scrollTop, h = root.clientHeight || 360;
    const a = Math.max(0, Math.floor(top / ROW) - 8), b = Math.min(rows.length, Math.ceil((top + h - HEAD) / ROW) + 8);
    const sig = `${a}:${b}`;
    if (!force && sig === drawn) return;
    drawn = sig;
    let html = "";
    for (let i = a; i < b; i++) {
      const r = rows[i];
      html += `<div class="ag-r${r.key === hot ? " hot" : ""}${i % 2 ? " odd" : ""}" role="row" id="${id}-${i}" data-i="${i}" aria-rowindex="${i + 2}" aria-selected="${sel.has(r.key)}" style="transform:translateY(${i * ROW}px)"><span class="ag-c rank" role="gridcell">${i + 1}</span>${cols.map((c, k) => {
        if (!k) return `<span class="ag-c name" role="rowheader">${c.html(r)}</span>`;
        const w = c.bar?.(r);
        return `<span class="ag-c num${c.dim?.(r) ? " none" : ""}" role="gridcell">${w > 0 ? `<i style="width:${(w * 100).toFixed(1)}%"></i>` : ""}<b>${esc(c.text(r))}</b></span>`;
      }).join("")}</div>`;
    }
    body.innerHTML = html || `<p class="ag-empty">${T("Nada passa por esses filtros.", "Nothing passes these filters.")}</p>`;
    syncActive();
  }
  const syncActive = () => {
    const i = index.get(hot);
    if (i != null && body.querySelector(`[data-i="${i}"]`)) root.setAttribute("aria-activedescendant", `${id}-${i}`);
    else root.removeAttribute("aria-activedescendant");
  };
  // `cursor` is the row the keyboard is on: when a hover elsewhere ends, a focused table goes back to it.
  function setHot(key, scroll) {
    key ??= document.activeElement === root && index.has(cursor) ? cursor : null;
    if (key !== hot) {
      body.querySelector(".hot")?.classList.remove("hot");
      hot = key ?? null;
    }
    const i = index.get(hot);
    if (i == null) return syncActive();
    if (scroll) {
      const y = i * ROW, view = root.clientHeight - HEAD;
      if (y < root.scrollTop) root.scrollTop = y;
      else if (y + ROW > root.scrollTop + view) root.scrollTop = y + ROW - view + 2;
      draw();
    }
    body.querySelector(`[data-i="${i}"]`)?.classList.add("hot");
    syncActive();
  }

  root.addEventListener("scroll", rafThrottle(() => draw()), { passive: true });
  head.addEventListener("click", (e) => { const s = e.target.closest("[data-sort]"); if (s) o.onSort(s.dataset.sort); });
  const rowOf = (e) => { const n = e.target.closest?.(".ag-r"); return n ? rows[+n.dataset.i] : null; };
  body.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const r = rowOf(e);
    if ((r?.key ?? null) === hot) return;
    setHot(r?.key ?? null);
    o.onHover(r);
  });
  body.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && hot != null) { setHot(null); o.onHover(null); } });
  body.addEventListener("click", (e) => {
    const r = rowOf(e);
    if (!r) return;
    setHot(r.key);
    o.onPick(r, { add: e.metaKey || e.ctrlKey || e.shiftKey });
  });
  body.addEventListener("dblclick", (e) => { const r = rowOf(e); if (r) o.onOpen(r); });
  root.addEventListener("keydown", (e) => {
    if (e.target !== root || !rows.length) return;
    const i = index.get(hot) ?? -1, page = Math.max(1, Math.floor((root.clientHeight - HEAD) / ROW) - 1);
    const to = { ArrowDown: i + 1, ArrowUp: i < 0 ? 0 : i - 1, PageDown: i + page, PageUp: i - page, Home: 0, End: rows.length - 1 }[e.key];
    if (to != null) {
      setHot(rows[Math.max(0, Math.min(rows.length - 1, to))].key, true);
      cursor = hot;
      o.onHover(rows[index.get(hot)]);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") root.scrollLeft += e.key === "ArrowRight" ? 90 : -90;
    else if (e.key === " " && i >= 0) o.onPick(rows[i], { add: true });
    else if (e.key === "Enter" && i >= 0) o.onOpen(rows[i]);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  root.addEventListener("blur", () => { cursor = null; if (hot != null && !root.matches(":hover")) { setHot(null); o.onHover(null); } });
  const stop = onWidth(root, () => { place(); draw(true); });

  return {
    el: root,
    setView(next, { columns, sort: s, keepScroll = false }) {
      rows = next;
      cols = columns;
      sort = s;
      index = new Map(rows.map((r, i) => [r.key, i]));
      root.setAttribute("aria-rowcount", String(rows.length + 1));
      body.style.height = `${Math.max(2, rows.length) * ROW}px`;
      root.style.height = `${Math.min(o.maxHeight || 392, HEAD + Math.max(2, rows.length) * ROW + 14)}px`;
      if (!keepScroll) root.scrollTop = 0;
      place();
      drawHead();
      draw(true);
    },
    setHot,
    setSelected(set) {
      sel = set;
      for (const n of body.querySelectorAll(".ag-r")) n.setAttribute("aria-selected", String(sel.has(rows[+n.dataset.i].key)));
    },
    destroy() { stop(); root.remove(); },
  };
}
