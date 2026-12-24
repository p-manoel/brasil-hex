// Banner focus while the City View is open: the other banners step back, and the open city's own banner moves above
// its footprint as a one-line plate (the panel shows the yields), so it never covers the city's tiles.
//
//   * app.state.bannerFocus = the open city (render/banners.js): the other banners fade and drop their yield tier;
//     a hovered one comes back to full strength, and they all still click through to their city.
//   * Cities inside the metro's box lose their banner while the view is open (app.state.cities, the list the
//     banners are drawn from, is narrowed and restored on close), so no plate sits on the metro's hexes. Their hexes
//     still open them on a click.
//   * banners.js always draws the selected city's plate on its core hex. Two overlays bracket that call within one
//     frame: the first hides the selection from it, the second restores it and draws the raised plate.
//   * focusRect(ctx, cam): where that plate sits this frame, so the map layer's labels can keep out of its way.
import { drawBanners } from "../../render/banners.js";

export function createBannerFocus(app) {
  let model = null;
  let saved = null; // {cities, focus} before the view changed them
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const pctx = probe.getContext("2d");

  function set(m) {
    const st = app.state;
    model = m || null;
    if (!m) {
      if (saved) {
        if (st.cities === saved.narrowed) st.cities = saved.cities;
        st.bannerFocus = saved.focus;
      }
      saved = null;
      return;
    }
    if (!saved) saved = { cities: st.cities, focus: st.bannerFocus ?? null, narrowed: null };
    const g = app.w.grid;
    const b = m.bbox;
    const inside = (c) => c.cell != null && (m.mask.has(c.cell)
      || (b && g.cx(c.cell) >= b.x0 && g.cx(c.cell) <= b.x1 && g.cy(c.cell) >= b.y0 && g.cy(c.cell) <= b.y1));
    saved.narrowed = saved.cities.filter((c) => c !== m.city && !inside(c));
    st.cities = saved.narrowed;
    st.bannerFocus = m.city;
  }

  // Draws the open city's plate alone, anchored on the top edge of the footprint instead of on its core hex.
  function drawRaised(ctx, cam) {
    const city = model.city, g = app.w.grid;
    const top = Math.min(...model.footprint.map((c) => g.cy(c))) - g.R;
    const rpx = g.R * cam.scale;
    const raised = {
      scale: cam.scale, w: cam.w, h: cam.h,
      // banners.js lifts a plate up to 0.75 hex above its point; give that back so it ends at the footprint's edge.
      toScreen: (x) => { const [sx, sy] = cam.toScreen(x, top); return [sx, sy + Math.max(10, rpx * 0.55)]; },
    };
    const st = { cities: [], selectedCity: city, bannerFocus: city, bannerBounds: app.state.bannerBounds, hoverCell: -1 };
    return drawBanners(ctx, raised, app.w, st, [], app.data.nation)[0] || null;
  }

  function focusRect(ctx, cam) {
    if (!model || model.city.cell == null) return null;
    const t = typeof ctx.getTransform === "function" ? ctx.getTransform() : null;
    const k = t && t.a > 0 ? t.a : 1;
    pctx.setTransform(k, 0, 0, k, 0, 0);
    const h = drawRaised(pctx, cam);
    return h ? { x: h.x, y: h.y, w: h.w, h: h.h } : null;
  }

  let hidden = null; // the selection, between the two overlays of one frame
  app.registerOverlay({
    id: "cityview-banner-hide", z: 99, space: "screen",
    draw() {
      if (!model || app.state.selectedCity !== model.city) return;
      hidden = model.city;
      app.state.selectedCity = null;
    },
  });
  app.registerOverlay({
    id: "cityview-banner", z: 100, space: "screen",
    draw(ctx, cam) {
      if (hidden) app.state.selectedCity = hidden;
      hidden = null;
      if (model && model.city.cell != null) drawRaised(ctx, cam);
    },
  });

  return { set, focusRect };
}
