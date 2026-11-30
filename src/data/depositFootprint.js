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

/** The latest Summary of Deposits year, known without a download. */
export const latestSurveyYear = () => summary.year || null;

/**
 * A company's footprint figures by SEC CIK (zero-padded, as in banks.json),
 * or null when it has no offices in the latest Summary of Deposits (or isn't
 * matched to one):
 * { year, asOf, cik, ticker, id, name, branches, states, counties, deposits,
 *   home (area key of the state with most of its offices, or null),
 *   onlyState (abbreviation, for a one-state company), territories }
 */
export function footprintSummary(cik) {
  const row = cik && summary.ciks?.[cik];
  if (!row) return null;
  const fp = { year: summary.year, asOf: summary.asOf, cik };
  summary.cols.forEach((c, i) => { fp[c] = row[i]; });
  fp.territories = !!fp.territories;
  return fp;
}

/**
 * The offices for a company's map: { points (frame x, y pairs), branches,
 * states: [{ code, branches }] }, most offices first.
 */
export function loadFootprintMap(fp) {
  const path = `${fp.year}/footprints/${encodeURIComponent(fp.cik)}.json`;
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
 * finding companies on the map by ticker.
 * @returns {Map<string, string[]>}
 */
export function tickersByCompany() {
  const at = summary.cols?.indexOf('id') ?? -1;
  const tk = summary.cols?.indexOf('ticker') ?? -1;
  const out = new Map();
  if (at < 0 || tk < 0) return out;
  for (const row of Object.values(summary.ciks || {})) {
    const id = row[at];
    out.set(id, [...(out.get(id) || []), row[tk]]);
  }
  return out;
}

/**
 * The SEC filer's own name for a linked company, when the FDIC reports it
 * under another (a mutual holding company, a trust, a controlling LLC), or null.
 */
export function secNameForCik(cik) {
  const at = summary.cols?.indexOf('secName') ?? -1;
  return (at >= 0 && summary.ciks?.[cik]?.[at]) || null;
}

/** SEC filers' own names by the deposit map's holding-company id, where they differ from the FDIC's. */
export function secNamesByCompany() {
  const at = summary.cols?.indexOf('id') ?? -1;
  const sn = summary.cols?.indexOf('secName') ?? -1;
  const out = new Map();
  if (at < 0 || sn < 0) return out;
  for (const row of Object.values(summary.ciks || {})) if (row[sn]) out.set(row[at], row[sn]);
  return out;
}

/** The ticker a linked company's BankSift page is addressed by (its CIK if none). */
export function tickerForCik(cik) {
  const tk = summary.cols?.indexOf('ticker') ?? -1;
  return (tk >= 0 && summary.ciks?.[cik]?.[tk]) || cik;
}
