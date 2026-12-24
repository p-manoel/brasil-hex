// Fetching web/data/*.json so that a failed download can be tried again.

/** One data file. optional: a file that does not exist (404) is null. Any other failure rejects. */
export async function loadJSON(name, { optional = false } = {}) {
  const r = await fetch(`data/${name}.json`);
  if (optional && r.status === 404) return null;
  if (!r.ok) throw new Error(`data/${name}.json: HTTP ${r.status}`);
  return r.json();
}

/** fn() → Promise, run once and shared. A failure is forgotten, so the next call runs fn again. */
export function retryable(fn) {
  let shared = null;
  return () => {
    if (!shared) {
      const p = (shared = fn());
      p.catch(() => { if (shared === p) shared = null; });
    }
    return shared;
  };
}
