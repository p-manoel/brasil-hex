// Shared by the tests that need a browser. PLAYWRIGHT=<path to a playwright-core package> turns them on.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const WEB = fileURLToPath(new URL("../../web/", import.meta.url));
const pw = process.env.PLAYWRIGHT;
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".woff2": "font/woff2" };

export const skip = !pw ? "set PLAYWRIGHT" : !fs.existsSync(path.join(WEB, "data/world.json")) ? "no web/data" : false;

/** Serve web/ and start Chrome for a test; both stop when it ends. Returns open(hash, {route(page), ...page options}). */
export async function start(t) {
  const { chromium } = createRequire(import.meta.url)(pw);
  const server = http.createServer((q, r) => {
    const f = path.join(WEB, path.normalize(decodeURIComponent(new URL(q.url, "http://x").pathname)).replace(/\/$/, "/index.html"));
    if (!f.startsWith(WEB) || !fs.existsSync(f)) return r.writeHead(404).end();
    r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" });
    fs.createReadStream(f).pipe(r);
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(async () => { await browser.close(); server.close(); });
  return async (hash = "", { route, ...options } = {}) => {
    const page = await browser.newPage({ viewport: { width: 1200, height: 750 }, ...options });
    await route?.(page);
    await page.goto(`http://127.0.0.1:${server.address().port}/${hash}`);
    return page;
  };
}

/** Fails every request for a data file until fix(); count() → requests so far. */
export function broken(name) {
  let n = 0, down = true;
  return { count: () => n, fix() { down = false; }, route: (page) => page.route(`**/data/${name}.json`, (r) => { n++; return down ? r.abort() : r.continue(); }) };
}
