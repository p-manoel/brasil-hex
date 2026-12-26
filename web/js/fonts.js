// The two font families of the interface, for text drawn on a canvas (css: --font-title and --font-body in css/tokens.css).
// A canvas does not wait for a font: main.js waits for fontsReady() before the first drawing, because the state names and
// the city banners are measured once and kept.
export const SERIF = "Petrona, Georgia, serif";
export const SANS = "Figtree, system-ui, sans-serif";

const FACES = ["400 16px Petrona", "500 16px Petrona", "600 16px Petrona", "400 16px Figtree", "500 16px Figtree", "700 16px Figtree"];

/** Resolves when the fonts can be drawn, or after `ms`: a slow or failed font never holds the map. */
export function fontsReady(ms = 2500) {
  const fonts = globalThis.document?.fonts;
  if (!fonts?.load) return Promise.resolve();
  return Promise.race([Promise.allSettled(FACES.map((f) => fonts.load(f, "Aãçº"))), new Promise((ok) => setTimeout(ok, ms))]);
}
