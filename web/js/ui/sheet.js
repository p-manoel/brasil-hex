// Phones: a panel is a bottom sheet with three stops. Drag its grip or head up to read it full height (.sheet-tall), down to
// go back to half, down again to close. A tap on the grip switches between half and full. css/style.css sizes the stops.
const STEP = 60; // px of drag that move the sheet to its next stop
const phone = () => matchMedia("(max-width: 700px)").matches;

/** head: selector of the parts that always drag · active(): whether el is a sheet now · dragging: class while it follows the finger */
export function installSheet(el, { head, grip, active = () => true, dragging = "dragging-sheet", onClose }) {
  let st = null;
  const tall = (on) => el.classList.toggle("sheet-tall", on);
  const settle = () => {
    el.classList.remove(dragging);
    el.style.transform = el.style.height = "";
  };
  el.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" || !e.isPrimary || !phone() || !active()) return;
    // From the grip or head, or pulling down anywhere while the sheet is scrolled to the top.
    const fromHead = !!e.target.closest(head);
    if ((!fromHead && el.scrollTop > 0) || e.target.closest("button, a, input, select, summary")) return;
    st = { y: e.clientY, id: e.pointerId, dy: 0, h: el.offsetHeight, head: fromHead, grip: !!e.target.closest(grip) };
  });
  el.addEventListener("pointermove", (e) => {
    if (!st || e.pointerId !== st.id) return;
    st.dy = st.head ? e.clientY - st.y : Math.max(0, e.clientY - st.y);
    if (Math.abs(st.dy) <= 6 || (!st.head && el.scrollTop > 0)) return;
    el.classList.add(dragging);
    el.style.transform = st.dy > 0 ? `translateY(${st.dy}px)` : "";
    el.style.height = st.dy < 0 ? `${st.h - st.dy}px` : ""; // css caps it at the full stop
  });
  const end = (e) => {
    if (!st || e.pointerId !== st.id) return;
    const { dy, head: fromHead, grip: onGrip } = st, wasTall = el.classList.contains("sheet-tall");
    st = null;
    settle();
    if (dy > STEP) {
      if (wasTall && dy < el.offsetHeight / 2) tall(false);
      else { tall(false); onClose(); }
    } else if (e.type !== "pointerup") return;
    else if (dy < -STEP && fromHead) tall(true);
    else if (onGrip && Math.abs(dy) <= 6) tall(!wasTall);
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
}
