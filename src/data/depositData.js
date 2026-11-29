/**
 * Loading and decoding for the deposit market share map.
 *
 * Files come from public/data/sod (written by scripts/build-sod-data.mjs and
 * scripts/build-sod-geo.mjs). Every fetch is cached for the session, so
 * switching years, levels or views back and forth never refetches.
 */

import { feature, mesh, merge } from 'topojson-client';
import { geoPath } from 'd3-geo';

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

const memo = new Map();
function once(key, make) {
  if (!memo.has(key)) {
    const p = make();
    p.catch(() => memo.delete(key));
    memo.set(key, p);
  }
  return memo.get(key);
}

export function loadIndex() {
  return fetchJson('index.json');
}

function rowsToObjects(cols, rows, extra) {
  return rows.map((row, i) => {
    const o = { i };
    cols.forEach((c, j) => { o[c] = row[j]; });
    if (extra) extra(o);
    return o;
  });
}

function summaryFields(o) {
  o.bank = { n: o.nBanks, hhi: o.hhiBank, top: o.topBank, topShare: o.topShareBank };
  o.parent = { n: o.nParents, hhi: o.hhiParent, top: o.topParent, topShare: o.topShareParent };
}

/**
 * Core data for a year: institutions, owners and state summaries.
 */
export function loadYear(year) {
  return once(`year:${year}`, async () => {
    const raw = await fetchJson(`${year}/core.json`);
    const banks = rowsToObjects(raw.bankCols, raw.banks, (b) => { b.kind = 'bank'; b.id = String(b.cert); });
    const parents = rowsToObjects(raw.parentCols, raw.parents, (p) => {
      p.kind = 'parent';
      p.isHc = p.id.startsWith('h');
    });
    const parentOf = new Int32Array(banks.length);
    const children = parents.map(() => []);
    banks.forEach((b, i) => {
      parentOf[i] = b.parent;
      children[b.parent].push(i);
    });
    parents.forEach((p, i) => { p.children = children[i]; });

    const states = new Map();
    for (const o of rowsToObjects(raw.stateCols, raw.states, summaryFields)) {
      o.level = 'state';
      o.key = `s${o.code}`;
      states.set(o.code, o);
    }
    const us = { level: 'us', key: 'us', code: 'us', name: 'United States', abbr: 'US' };
    raw.summaryCols.forEach((c, j) => { us[c] = raw.us[j]; });
    summaryFields(us);

    return {
      year: raw.year,
      asOf: raw.asOf,
      banks,
      parents,
      parentOf,
      bankById: new Map(banks.map((b) => [b.id, b])),
      parentById: new Map(parents.map((p) => [p.id, p])),
      us,
      areas: { state: states, msa: null, county: null },
      members: { state: null, msa: null, county: null },
      countyMarket: null,
      // Single-office deposit concentrations the map can leave out
      // (src/utils/marketAdjust.js), largest first
      excludeRule: raw.excludeRule || null,
      excluded: raw.excluded ? rowsToObjects(raw.excludedCols, raw.excluded) : [],
    };
  });
}

/**
 * Load a market level's summaries and bank positions into the year object.
 * Resolves to the same year object, mutated in place (each level only once).
 */
function decodeAreas(raw, level) {
  const areas = new Map();
  for (const o of rowsToObjects(raw.cols, raw.areas, summaryFields)) {
    o.level = level;
    o.key = level === 'county' ? `c${o.code}` : (o.code.startsWith('N') ? `n${o.code.slice(1)}` : `m${o.code}`);
    o.state = level === 'county' ? o.code.slice(0, 2) : o.principal;
    o.nonMetro = level === 'msa' && o.code.startsWith('N');
    areas.set(o.code, o);
  }
  return areas;
}

export function loadLevel(yearData, level) {
  return once(`level:${yearData.year}:${level}`, async () => {
    const raw = await fetchJson(`${yearData.year}/${level}.json`);
    if (level !== 'state') {
      yearData.areas[level] = decodeAreas(raw, level);
      if (raw.countyMarket) yearData.countyMarket = raw.countyMarket;
    }
    yearData.members[level] = raw.members;
    return yearData;
  });
}

/**
 * One state's counties (summaries and bank positions), for a state or
 * county view's first paint before county.json, which has them all:
 * { areas: Map, members }. Kept apart from the year's data.
 */
export function loadCountyPart(year, st) {
  return once(`countypart:${year}:${st}`, async () => {
    const raw = await fetchJson(`${year}/county/${st}.json`);
    return { areas: decodeAreas(raw, 'county'), members: raw.members };
  });
}

/**
 * Offices in one state, pre-projected: x, y, bank index, deposits,
 * county (3-digit), type bits (2 = main office, 1 = limited service), name,
 * address, city.
 */
export function loadBranches(year, stateAbbr) {
  return fetchJson(`${year}/branches/${stateAbbr}.json`);
}

/**
 * More about each office in one state, in its branch file's order: the year
 * it was established (or null) and its latitude and longitude. Loaded only
 * by the radius tool and a profile's list of offices.
 */
export function loadOffices(year, stateAbbr) {
  return once(`offices:${year}:${stateAbbr}`, async () => {
    const raw = await fetchJson(`${year}/offices/${stateAbbr}.json`);
    const n = raw.lat.length;
    const lat = new Float64Array(n);
    const lon = new Float64Array(n);
    let a = 0;
    let b = 0;
    for (let i = 0; i < n; i++) {
      a += raw.lat[i];
      b += raw.lon[i];
      lat[i] = a / raw.scale;
      lon[i] = b / raw.scale;
    }
    return { established: raw.established, lat, lon };
  });
}

/**
 * Every office in the country, for the national view's dots: positions
 * (frame units, interleaved x, y) and bank indexes, in the order of the
 * state files, which hold the rest of each office's details. states gives
 * each state's run: { abbr, start, count }.
 */
export function loadPoints(year) {
  return once(`points:${year}`, async () => {
    const raw = await fetchJson(`${year}/points.json`);
    const n = raw.x.length;
    const xy = new Float32Array(n * 2);
    const bank = new Int32Array(n);
    let x = 0;
    let y = 0;
    let b = 0;
    for (let i = 0; i < n; i++) {
      x += raw.x[i];
      y += raw.y[i];
      b += raw.bank[i];
      xy[2 * i] = x / raw.scale;
      xy[2 * i + 1] = y / raw.scale;
      bank[i] = b;
    }
    const states = [];
    let start = 0;
    for (const [abbr, count] of raw.states) {
      states.push({ abbr, start, count });
      start += count;
    }
    return { n, xy, bank, states };
  });
}

// ── Geometry ────────────────────────────────────────────────────────────

const path = geoPath();

function shapeFrom(featureObj, extra) {
  const d = path(featureObj);
  const b = path.bounds(featureObj);
  return { d, bounds: b, ...extra };
}

/** States, territories and the nation outline: what the first paint needs. */
export function loadStateGeometry() {
  return once('geo:states', async () => {
    const topo = await fetchJson('geo/states.json');
    return decodeStates(topo);
  });
}

function decodeStates(topo) {
  const states = new Map();
  for (const f of feature(topo, topo.objects.states).features) {
    states.set(f.id, shapeFrom(f, { code: f.id, centroid: labelPoint(f) }));
  }
  return {
    frame: topo.frame,
    insets: topo.insets,
    states,
    nation: path(feature(topo, topo.objects.nation)),
    stateBorders: path(mesh(topo, topo.objects.states, (a, b) => a !== b)),
  };
}

/** Counties (and the states again, sharing arcs) for county and metro views. */
export function loadCountyGeometry() {
  return once('geo:counties', async () => {
    const topo = await fetchJson('geo/counties.json');
    const counties = new Map();
    for (const f of feature(topo, topo.objects.counties).features) {
      counties.set(f.id, shapeFrom(f, { code: f.id, name: f.properties.n }));
    }
    return {
      topo,
      counties,
      countyBorders: path(mesh(topo, topo.objects.counties, (a, b) => a !== b && a.id.slice(0, 2) === b.id.slice(0, 2))),
    };
  });
}

/** One state's county shapes and the borders between them (see loadCountyPart). */
export function loadCountyShapesPart(st) {
  return once(`geo:counties:${st}`, async () => {
    const topo = await fetchJson(`geo/counties/${st}.json`);
    const counties = new Map();
    for (const f of feature(topo, topo.objects.counties).features) {
      counties.set(f.id, shapeFrom(f, { code: f.id, name: f.properties.n }));
    }
    return { counties, countyBorders: path(mesh(topo, topo.objects.counties, (a, b) => a !== b)) || '' };
  });
}

/**
 * Metro-area outlines, merged from counties using a year's county-to-market
 * table (from msa.json). Counties outside any metro area merge into their
 * state's non-metro area (code N + state FIPS).
 */
export function buildMetroGeometry(countyGeo, yearData) {
  const key = `metro:${yearData.year}`;
  if (memo.has(key)) return memo.get(key);
  const { topo } = countyGeo;
  const marketOf = new Map(Object.entries(yearData.countyMarket || {}));
  const groups = new Map();
  for (const g of topo.objects.counties.geometries) {
    const market = marketOf.get(g.id) || `N${g.id.slice(0, 2)}`;
    if (!groups.has(market)) groups.set(market, []);
    groups.get(market).push(g);
  }
  const shapes = new Map();
  for (const [code, geoms] of groups) {
    const f = merge(topo, geoms);
    shapes.set(code, shapeFrom(f, { code }));
  }
  const borders = path(mesh(topo, topo.objects.counties, (a, b) => {
    const ma = marketOf.get(a.id) || `N${a.id.slice(0, 2)}`;
    const mb = marketOf.get(b.id) || `N${b.id.slice(0, 2)}`;
    return ma !== mb && !(ma.startsWith('N') && mb.startsWith('N'));
  }));
  const result = { shapes, borders };
  memo.set(key, result);
  return result;
}

/** A point inside the largest ring, for labels (centroid of the biggest polygon's bounds). */
function labelPoint(f) {
  const g = f.geometry;
  if (!g) return null;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  let best = null;
  let bestArea = -1;
  for (const poly of polys) {
    const area = Math.abs(ringArea(poly[0]));
    if (area > bestArea) { bestArea = area; best = poly; }
  }
  if (!best) return null;
  return path.centroid({ type: 'Polygon', coordinates: best });
}

function ringArea(ring) {
  let a = 0;
  for (let i = 0, n = ring.length - 1; i < n; i++) {
    a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return a / 2;
}

const whenIdle = (fn) => (typeof window !== 'undefined' && window.requestIdleCallback
  ? window.requestIdleCallback(fn, { timeout: 4000 })
  : setTimeout(fn, 300));

/**
 * Whether to download files nobody has asked for yet. Never with Save-Data
 * on or on a 2G connection. The heavier files (county and metro data and
 * shapes, about 700 KB) also wait on cellular or anything slower than 4G,
 * where they load only when a view needs them; the national branch file
 * doesn't. Browsers that don't report their connection (Safari, Firefox)
 * always get them.
 * @param {{ heavy?: boolean }} [opts]
 */
export function mayPrefetch({ heavy = false } = {}) {
  const conn = typeof navigator !== 'undefined' ? navigator.connection : null;
  if (!conn) return true;
  const type = conn.effectiveType || '';
  if (conn.saveData || /2g/.test(type)) return false;
  if (heavy && (conn.type === 'cellular' || type === '3g')) return false;
  return true;
}

/**
 * Whether the heavier background downloads should wait until the page is
 * used. Safari (iPhones and iPads) doesn't say whether it's on cellular, so
 * on a touch device that doesn't, the ~700 KB waits for the first touch,
 * scroll or key press: a visitor who only looks downloads nothing extra, and
 * one who starts exploring gets it in the background as before, well before
 * a switch to metro areas or counties needs it. Desktop browsers, and any
 * browser that reports its connection, are unaffected.
 */
export function prefetchWaitsForUse() {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
  if (navigator.connection) return false;
  return !!window.matchMedia?.('(pointer: coarse)').matches;
}

/** Run fn on the page's first touch, scroll, wheel or key press; returns a cancel function. */
export function onFirstUse(fn) {
  const events = ['pointerdown', 'touchstart', 'keydown', 'wheel', 'scroll'];
  const once = () => { stop(); fn(); };
  const stop = () => events.forEach((e) => window.removeEventListener(e, once, true));
  events.forEach((e) => window.addEventListener(e, once, { capture: true, passive: true }));
  return stop;
}

/**
 * Warm the cache for the heavier files once the first view is up, and merge
 * the metro outlines while the page is idle, so the first switch to metro
 * areas doesn't stall.
 */
export function prefetchDeeperLevels(yearData) {
  if (!mayPrefetch({ heavy: true })) return;
  loadLevel(yearData, 'county').catch(() => {});
  Promise.all([loadCountyGeometry(), loadLevel(yearData, 'msa')])
    .then(([countyGeo]) => whenIdle(() => buildMetroGeometry(countyGeo, yearData)))
    .catch(() => {});
}
