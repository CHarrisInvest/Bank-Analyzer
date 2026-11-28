/**
 * Branch footprints for BankSift's bank pages: one file per linked company
 * in public/data/sod/<year>/footprints (written by scripts/build-sod-data.mjs),
 * and a list of which tickers have one. Kept apart from depositData.js so a
 * bank page loads none of the map's geometry code until it draws the map.
 */

const BASE = `${import.meta.env.BASE_URL || '/'}data/sod`;
const cache = new Map();

function fetchJson(path) {
  if (!cache.has(path)) {
    const p = fetch(`${BASE}/${path}`).then((r) => {
      if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`);
      return r.json();
    });
    p.catch(() => cache.delete(path)); // allow a retry after a failure
    cache.set(path, p);
  }
  return cache.get(path);
}

function rows(cols, list) {
  return list.map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i]])));
}

/**
 * The footprint for a BankSift ticker, or null when the company has no
 * offices in the latest Summary of Deposits (or isn't matched to one).
 */
export async function loadFootprint(ticker) {
  if (!ticker) return null;
  const listing = await fetchJson('footprints.json');
  if (!listing?.tickers?.includes(ticker)) return null;
  const raw = await fetchJson(`${listing.year}/footprints/${encodeURIComponent(ticker)}.json`);
  return {
    ...raw,
    states: rows([...raw.stateCols, ...raw.areaCols], raw.states),
    markets: rows([...raw.marketCols, ...raw.areaCols], raw.markets),
  };
}
