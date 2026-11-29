/**
 * Branch footprints for BankSift's bank pages (written by
 * scripts/build-sod-data.mjs). The summary of every company's figures is
 * part of this code, so a bank page knows at once whether it has a
 * footprint and can draw the card at its final size; the map's offices come
 * from one small file per company, fetched when the map is about to show.
 * Kept apart from depositData.js so a bank page loads none of the deposit
 * map's geometry code until it draws the map.
 */

import summary from '../../public/data/sod/footprints.json';

const BASE = `${import.meta.env.BASE_URL || '/'}data/sod`;
const cache = new Map();

/**
 * A company's footprint figures by BankSift ticker, or null when it has no
 * offices in the latest Summary of Deposits (or isn't matched to one):
 * { year, asOf, ticker, id, name, branches, states, counties, deposits,
 *   home (area key of the state with most of its offices, or null),
 *   onlyState (abbreviation, for a one-state company), territories }
 */
export function footprintSummary(ticker) {
  const row = ticker && summary.tickers?.[ticker];
  if (!row) return null;
  const fp = { year: summary.year, asOf: summary.asOf, ticker };
  summary.cols.forEach((c, i) => { fp[c] = row[i]; });
  fp.territories = !!fp.territories;
  return fp;
}

/**
 * The offices for a company's map: { points (frame x, y pairs), branches,
 * states: [{ code, branches }] }, most offices first.
 */
export function loadFootprintMap(fp) {
  const path = `${fp.year}/footprints/${encodeURIComponent(fp.ticker)}.json`;
  if (!cache.has(path)) {
    const p = fetch(`${BASE}/${path}`)
      .then((r) => {
        if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`);
        return r.json();
      })
      .then((raw) => ({
        ...raw,
        states: raw.states.map((row) => Object.fromEntries(raw.stateCols.map((c, i) => [c, row[i]]))),
      }));
    p.catch(() => cache.delete(path)); // allow a retry after a failure
    cache.set(path, p);
  }
  return cache.get(path);
}

/**
 * BankSift tickers by the deposit map's holding-company id ("h1039502"), for
 * finding companies on the map by ticker and linking them to their pages.
 * @returns {Map<string, string[]>}
 */
export function tickersByCompany() {
  const at = summary.cols?.indexOf('id') ?? -1;
  const out = new Map();
  if (at < 0) return out;
  for (const [ticker, row] of Object.entries(summary.tickers || {})) {
    const id = row[at];
    out.set(id, [...(out.get(id) || []), ticker]);
  }
  return out;
}
