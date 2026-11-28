/**
 * Deposit market share: the arithmetic shared by the map page and the
 * Summary of Deposits build script. No imports, so it runs under plain Node
 * for the unit tests and the build.
 *
 * Dollar figures in the SOD data are in thousands, as the FDIC publishes them.
 */

/** Market levels a selection can sit at, outermost first. */
export const LEVELS = ['us', 'state', 'msa', 'county'];

/**
 * Herfindahl-Hirschman index on a 0-10,000 scale: the sum of squared
 * percentage shares.
 * @param {number[]} amounts - one amount per competitor
 * @param {number} [total] - market total; computed when omitted
 * @returns {number | null} null for a market with nothing in it
 */
export function hhi(amounts, total) {
  const sum = total ?? amounts.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) return null;
  let h = 0;
  for (const a of amounts) {
    const pct = (a / sum) * 100;
    h += pct * pct;
  }
  return h;
}

/**
 * Concentration band for an HHI, using the thresholds in the 2023 DOJ/FTC
 * Merger Guidelines (above 1,800 is highly concentrated) and the customary
 * 1,000 floor below which a market is treated as unconcentrated.
 */
export function concentration(h) {
  if (h == null) return null;
  if (h > 1800) return { key: 'high', label: 'Highly concentrated' };
  if (h >= 1000) return { key: 'moderate', label: 'Moderately concentrated' };
  return { key: 'low', label: 'Unconcentrated' };
}

/**
 * Roll bank-level market positions up to holding companies.
 * @param {number[]} flat - [bankIndex, deposits, branches, ...] triples
 * @param {Int32Array | number[]} parentOf - bank index -> parent index
 * @returns {number[]} [parentIndex, deposits, branches, ...] sorted by deposits, descending
 */
export function rollUp(flat, parentOf) {
  const dep = new Map();
  const br = new Map();
  for (let i = 0; i < flat.length; i += 3) {
    const p = parentOf[flat[i]];
    dep.set(p, (dep.get(p) || 0) + flat[i + 1]);
    br.set(p, (br.get(p) || 0) + flat[i + 2]);
  }
  const ids = [...dep.keys()].sort((a, b) => dep.get(b) - dep.get(a) || a - b);
  const out = [];
  for (const id of ids) out.push(id, dep.get(id), br.get(id));
  return out;
}

/**
 * Summary statistics of one market from its [entity, deposits, branches] triples.
 * @returns {{deposits:number, branches:number, count:number, hhi:number|null, top:number, topShare:number|null}}
 */
export function summarize(flat) {
  let deposits = 0;
  let branches = 0;
  let top = -1;
  let topDep = -1;
  const amounts = [];
  for (let i = 0; i < flat.length; i += 3) {
    deposits += flat[i + 1];
    branches += flat[i + 2];
    amounts.push(flat[i + 1]);
    if (flat[i + 1] > topDep) { topDep = flat[i + 1]; top = flat[i]; }
  }
  return {
    deposits,
    branches,
    count: flat.length / 3,
    hhi: hhi(amounts, deposits),
    top,
    topShare: deposits > 0 ? topDep / deposits : null,
  };
}

/**
 * Rank rows for display. Ties fall back to deposits, then name, so the order
 * is stable between renders.
 * @param {object[]} rows - objects with the sort key
 * @param {string} key
 * @param {'asc'|'desc'} dir
 */
export function sortRows(rows, key, dir) {
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const av = a[key];
    const bv = b[key];
    let c;
    if (typeof av === 'string' || typeof bv === 'string') {
      c = String(av ?? '').localeCompare(String(bv ?? ''), 'en', { sensitivity: 'base' });
    } else {
      // Missing values sort last whichever way the column runs
      if (av == null && bv == null) c = 0;
      else if (av == null) return 1;
      else if (bv == null) return -1;
      else c = av - bv;
    }
    if (c !== 0) return c * sign;
    return (b.deposits - a.deposits) || String(a.name).localeCompare(String(b.name));
  });
}

// toLocaleString builds a new formatter on every call, which is slow enough
// to stall the page when thousands of figures are formatted at once; reuse one
// formatter per precision instead.
const formatters = new Map();
function fmt(value, digits) {
  let f = formatters.get(digits);
  if (!f) {
    f = new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    formatters.set(digits, f);
  }
  return f.format(value);
}

/**
 * Format a dollar amount given in thousands: $4.09T, $812.4B, $35.1M, $640K.
 */
export function formatThousands(k, { digits } = {}) {
  if (k == null || !Number.isFinite(k)) return '–';
  const abs = Math.abs(k);
  const sign = k < 0 ? '−' : '';
  if (abs >= 1e9) return `${sign}$${fmt(abs / 1e9, digits ?? 2)}T`;
  if (abs >= 1e6) return `${sign}$${fmt(abs / 1e6, digits ?? (abs >= 1e8 ? 0 : 1))}B`;
  if (abs >= 1e3) return `${sign}$${fmt(abs / 1e3, digits ?? (abs >= 1e5 ? 0 : 1))}M`;
  return `${sign}$${fmt(abs, 0)}K`;
}

/** Format a 0-1 share as a percentage with sensible precision. */
export function formatShare(share) {
  if (share == null || !Number.isFinite(share)) return '–';
  const pct = share * 100;
  if (pct === 0) return '0%';
  if (pct < 0.01) return '<0.01%';
  if (pct < 10) return `${pct.toFixed(2)}%`;
  return `${pct.toFixed(1)}%`;
}

export function formatCount(n) {
  if (n == null || !Number.isFinite(n)) return '–';
  return fmt(Math.round(n), 0);
}

/**
 * Area keys used in URLs and lookups: s48 (state), m19100 (metro area),
 * n48 (non-metro part of a state), c48113 (county).
 */
export function parseAreaKey(key) {
  const m = /^([smnc])(\d{2,5})$/.exec(String(key || ''));
  if (!m) return null;
  const level = { s: 'state', m: 'msa', n: 'msa', c: 'county' }[m[1]];
  return { level, code: m[1] === 'n' ? `N${m[2]}` : m[2], key: `${m[1]}${m[2]}` };
}

export function areaKey(level, code) {
  if (level === 'state') return `s${code}`;
  if (level === 'county') return `c${code}`;
  if (level === 'msa') return String(code).startsWith('N') ? `n${String(code).slice(1)}` : `m${code}`;
  return null;
}

/**
 * Break points for a choropleth: quantiles of the values, rounded to
 * readable figures and de-duplicated.
 * @param {number[]} values
 * @param {number} classes
 */
export function quantileBreaks(values, classes) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (v.length === 0) return [];
  const breaks = [];
  for (let i = 1; i < classes; i++) {
    const q = v[Math.min(v.length - 1, Math.floor((i / classes) * v.length))];
    const r = niceRound(q);
    if (!breaks.length || r > breaks[breaks.length - 1]) breaks.push(r);
  }
  return breaks;
}

function niceRound(x) {
  if (x <= 0) return 0;
  const p = 10 ** Math.floor(Math.log10(x));
  const m = x / p;
  const step = m < 2 ? 0.25 : m < 5 ? 0.5 : 1;
  return Math.round(m / step) * step * p;
}

/** Index of the class a value falls in, given ascending break points. */
export function classify(value, breaks) {
  let i = 0;
  while (i < breaks.length && value >= breaks[i]) i++;
  return i;
}
