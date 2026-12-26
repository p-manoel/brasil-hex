// Phones: the top-bar buttons (Advisors, Share, Help, Almanac, language) live in a menu behind one button that is always
// on screen. The same buttons move between the bar and the menu, so their handlers and state stay as they are.
import { T } from "../i18n.js";

export function initMenu() {
  const btn = document.getElementById("btn-menu"), menu = document.getElementById("tb-menu");
  const bar = document.getElementById("topbar"), group = bar.querySelector(".tb-buttons");
  const phone = matchMedia("(max-width: 700px)");
  btn.innerHTML = `<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
  btn.title = T("Menu", "Menu");

  function open() {
    menu.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    group.querySelector("button")?.focus();
  }
  function close(focus = true) {
    if (menu.hidden) return;
    menu.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    if (focus) btn.focus();
  }
  const sys = document.getElementById("sys-dock");
  const place = () => {
    close(false);
    (phone.matches ? menu : bar).appendChild(group);
    if (phone.matches) group.prepend(...sys.children); // the extensions' round buttons (app/api.js: addTopButton)
    else sys.append(...group.querySelectorAll(".btn-ext"));
  };
  phone.addEventListener("change", place);
  place();

  btn.addEventListener("click", () => (menu.hidden ? open() : close()));
  // Close before the button's own handler runs: whatever it opens then gives the focus back to the menu button.
  menu.addEventListener("click", (e) => { if (e.target.closest("button")) close(); }, true);
  menu.addEventListener("keydown", (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const all = [...group.querySelectorAll("button")];
    all[(all.indexOf(document.activeElement) + step + all.length) % all.length].focus();
  });
  menu.addEventListener("focusout", (e) => {
    if (e.relatedTarget && e.relatedTarget !== btn && !menu.contains(e.relatedTarget)) close(false);
  });
  document.addEventListener("pointerdown", (e) => {
    if (!menu.contains(e.target) && !btn.contains(e.target)) close(false);
  });
  return { close, get isOpen() { return !menu.hidden; } };
}
