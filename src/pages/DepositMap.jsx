import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import SEO from '../components/SEO.jsx';
import MapView from '../components/depositMap/MapView.jsx';
import Legend from '../components/depositMap/Legend.jsx';
import { Segmented, SearchBox, Toggle } from '../components/depositMap/Controls.jsx';
import { Marker, MarkerPicker } from '../components/depositMap/Marker.jsx';
import {
  Breadcrumbs, ExcludedMark, InstitutionProfile, InstitutionTable, MarketsTable, Stats, concentrationNote, excludedText, slug,
  useSort,
} from '../components/depositMap/Panel.jsx';
import {
  CLASS_COLORS, DELTA_BREAKS, GROUP_BREAKS, METRICS, SHADING_OPTIONS, SHARE_BREAKS, THEMES, formatShareTick, markerFor,
} from '../components/depositMap/metrics.js';
import {
  buildMetroGeometry, loadBranches, loadCountyGeometry, loadIndex, loadLevel, loadPoints, loadStateGeometry,
  loadCountyPart, loadCountyShapesPart, loadOffices, loadYear, mayPrefetch, onFirstUse, prefetchDeeperLevels,
  prefetchWaitsForUse,
} from '../data/depositData.js';
import {
  areaKey, classify, formatCount, formatShare, formatThousands, parseAreaKey, rollUp, sortRows, summarize,
} from '../utils/depositMarket.js';
import {
  GEOS, MAX_SELECTED, readParams, withAdded, writeParams,
} from '../utils/mapParams.js';
import {
  SCHEMES, classList, describeRule, excludedIn, groupShare, matchList, parseFilter, withExclusions,
} from '../utils/marketAdjust.js';
import { tickersByCompany, secNamesByCompany } from '../data/depositFootprint.js';
import ShareMenu from '../components/depositMap/ShareMenu.jsx';
import MarketOptions from '../components/depositMap/MarketOptions.jsx';
import MergerPanel, { LEVELS as MERGER_LEVELS, mergerRows } from '../components/depositMap/MergerPanel.jsx';
import RadiusPanel from '../components/depositMap/RadiusPanel.jsx';
import { mergeMarket } from '../utils/mergerScreen.js';
import {
  fitAffine, formatPoint, miles, nearest, parsePoint,
} from '../utils/radius.js';
import {
  EXPORT_MAP_WIDTH, composeMapImage, copyText, downloadCanvas,
} from '../components/depositMap/exportImage.js';
import './DepositMap.css';

// A tool's results in the downloaded picture, and in the printout
const PNG_ROWS = 10;
const PRINT_TOOL_ROWS = 40;

/**
 * Start the map's first files the moment this page's code arrives, rather
 * than after its first render: the year list, then that year's data, and the
 * state shapes; the county shapes too when the link opens metro areas or
 * counties (a state's own, for a state or county view). The loaders cache,
 * so the page's own requests reuse these.
 */
function prefetch() {
  if (typeof window === 'undefined' || !window.location.pathname.includes('deposit-market-share')) return;
  const sp = new URLSearchParams(window.location.search);
  const geo = GEOS.includes(sp.get('geo')) ? sp.get('geo') : 'state';
  const area = parseAreaKey(sp.get('area'));
  loadStateGeometry().catch(() => {});
  loadIndex()
    .then((index) => {
      const y = Number(sp.get('year'));
      return loadYear(index.years.some((e) => e.year === y) ? y : index.latest);
    })
    .then((yearData) => {
      // After the year's data, which everything else waits on: the market
      // level shown, the county shapes it's drawn with, and the offices of
      // a state or county the link opens
      loadLevel(yearData, 'state').catch(() => {});
      const st = area && (area.level === 'state' ? area.code : area.level === 'county' ? area.code.slice(0, 2) : null);
      if (st && (geo === 'county' || area.level === 'county')) {
        // A state or county view at county level: its state's own counties
        loadCountyPart(yearData.year, st).catch(() => {});
        loadCountyShapesPart(st).catch(() => {});
        if (geo === 'msa') loadLevel(yearData, 'msa').catch(() => {});
      } else {
        if (geo !== 'state') loadLevel(yearData, geo).catch(() => {});
        if (area && area.level !== 'state') loadLevel(yearData, area.level).catch(() => {});
        if (geo !== 'state' || (area && area.level !== 'state')) loadCountyGeometry().catch(() => {});
      }
      const abbr = st && yearData.areas.state.get(st)?.abbr;
      if (abbr && sp.get('branches') === 'on') loadBranches(yearData.year, abbr).catch(() => {});
    })
    .catch(() => {});
}
prefetch();
const GEO_OPTIONS = [
  { value: 'state', label: 'States', short: 'State' },
  { value: 'msa', label: 'Metro areas', short: 'Metro' },
  { value: 'county', label: 'Counties', short: 'County' },
];
const ENTITY_OPTIONS = [
  { value: 'bank', label: 'Banks', short: 'Bank' },
  { value: 'hc', label: 'Holding companies', short: 'BHC', title: 'Bank holding companies, with banks that have no holding company counted on their own' },
];
/**
 * Label places, in frame units, for the states too small to hold their names
 * where the rest sit (at their centroids), and for the territories in the
 * insets. [x, y] puts the label there; [x, y, ax, ay] puts it in a column in
 * the Atlantic, left-aligned at x, with a leader line to (ax, ay) in the state.
 */
const LABEL_PLACES = {
  50: [880, 122], // VT, high in the state
  33: [908, 143], // NH, low in the state, clear of VT
  25: [950, 152, 921, 165], // MA
  44: [950, 172, 918, 181], // RI
  '09': [950, 192, 905, 190], // CT
  34: [950, 212, 879, 224], // NJ
  10: [950, 232, 869, 252], // DE
  24: [950, 252, 862, 271], // MD
  11: [950, 272, 840, 262], // DC
  72: [913, 585], // PR
  78: [978, 590], // VI, between St. Thomas and St. Croix
  69: [383, 622], // MP, beside the top of the chain
  66: [376, 651], // GU
  60: [401, 651], // AS, below the islands
  70: [426, 630], // PW
  64: [456, 614], // FM
  68: [489, 642], // MH
};
// No offices to draw (a constant, so it never reads as a change)
const NO_ROWS = { rows: [], states: [], at: [] };

// Territories by FIPS code, for the ones with no offices (so no data row)
const TERRITORY_ABBR = { 60: 'AS', 64: 'FM', 66: 'GU', 68: 'MH', 69: 'MP', 70: 'PW', 72: 'PR', 78: 'VI' };

// Places on the map with no insured offices, so no name in the deposit data
const NO_OFFICE_PLACES = { 60: 'American Samoa' };

const LEVEL_LABEL = { state: 'State', msa: 'Metro area', county: 'County' };
const LEVEL_PLURAL = { state: 'States', msa: 'Metro areas', county: 'Counties' };

// "Concentration (HHI)" -> "concentration (HHI)", for use mid-sentence
const lowerFirst = (t) => t.replace(/^[A-Z](?![A-Z])/, (c) => c.toLowerCase());

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = (iso) => {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  return y ? `${MONTHS[m - 1]} ${d}, ${y}` : '';
};

// Holding-company positions are rolled up from bank positions on demand and
// kept, so a footprint across 3,000 counties is computed once.
const rolled = new WeakMap();
function positionsOf(flat, entity, parentOf) {
  if (entity === 'bank' || !flat) return flat;
  let r = rolled.get(flat);
  if (!r) { r = rollUp(flat, parentOf); rolled.set(flat, r); }
  return r;
}

function pickRamp(ramp, classes) {
  if (classes >= ramp.length) return ramp;
  if (classes <= 1) return [ramp[Math.floor(ramp.length / 2)]];
  return Array.from({ length: classes }, (_, i) => ramp[Math.round((i * (ramp.length - 1)) / (classes - 1))]);
}

/**
 * Keeps a rendering fault inside the map page from blanking the whole site,
 * and offers a way back to a clean view.
 */
class MapErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error('Deposit map failed to render', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="dm-page">
        <div className="dm-error" role="alert">
          <p>The map couldn’t show this view.</p>
          <a href="/deposit-market-share">Start over</a>
        </div>
      </div>
    );
  }
}

export default function DepositMapPage() {
  return (
    <MapErrorBoundary>
      <DepositMap />
    </MapErrorBoundary>
  );
}

function DepositMap() {
  const [sp, setSp] = useSearchParams();
  const [index, setIndex] = useState(null);
  // The year as loaded; data (below) is what the map counts, with any
  // single-office concentrations left out
  const [rawData, setData] = useState(null);
  const [stateGeo, setStateGeo] = useState(null);
  // County shapes for the whole country (countyGeo, below, is what's drawn:
  // these, or one state's while they load)
  const [fullCountyGeo, setCountyGeo] = useState(null);
  // One state's counties (data and shapes) by "year:FIPS", for a state or
  // county view's first paint
  const [countyParts, setCountyParts] = useState({});
  // Whether a state or county view also wants every county now (a profile's
  // county list, say), once its own state's are drawn
  const [fullCountyLater, setFullCountyLater] = useState(false);
  const [tick, setTick] = useState(0);
  const [error, setError] = useState(null);
  const [branchSets, setBranchSets] = useState({});
  const [tab, setTab] = useState('inst');
  const [searchWanted, setSearchWanted] = useState(false);

  // A short message over the map (a selection that can't be made, say)
  const [notice, setNotice] = useState(null);
  const noticeTimer = useRef(null);
  const flash = useCallback((text) => {
    setNotice(text);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 2200);
  }, []);
  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  // The link's settings. Values that didn't change keep their identity from
  // one reading to the next (the selection, its markers, the market), so
  // toggling Lock or opening a profile doesn't recompute the selection's
  // shading or repaint every market.
  const lastParams = useRef(null);
  const params = useMemo(() => {
    const p = readParams(sp, index);
    const q = lastParams.current;
    if (q) {
      const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
      if (same(q.sel, p.sel)) p.sel = q.sel;
      if (same(q.colors, p.colors)) p.colors = q.colors;
      if (same(q.shapes, p.shapes)) p.shapes = q.shapes;
      if (q.area && p.area && q.area.key === p.area.key) p.area = q.area;
    }
    lastParams.current = p;
    return p;
  }, [sp, index]);
  const entity = params.by === 'hc' ? 'parent' : 'bank';
  const { geo } = params;
  // A state or county view at county level draws from that state's own
  // county files first (a few KB) instead of every county in the country
  // (about 500 KB); county.json follows only when the view needs it
  const partStates = useMemo(() => {
    const a = params.area;
    // Metro areas are drawn from every county's shapes, so a metro-level
    // view never starts from a state's own
    if (!a || geo === 'msa' || !(geo === 'county' || a.level === 'county')) return [];
    const st = a.level === 'state' ? a.code : a.level === 'county' ? a.code.slice(0, 2) : null;
    // Only a state with offices has county files (not American Samoa)
    return st && rawData?.areas.state.has(st) ? [st] : [];
  }, [params.area, geo, rawData]);
  const parts = rawData ? partStates.map((st) => countyParts[`${rawData.year}:${st}`]).filter(Boolean) : [];
  const partsReady = partStates.length > 0 && parts.length === partStates.length;
  const partsKey = partsReady ? `${rawData.year}:${partStates.join(',')}` : '';
  const data = useMemo(() => {
    let base = rawData;
    if (base && !base.members.county && partsReady) {
      const areas = new Map();
      const members = {};
      for (const pt of parts) {
        for (const [code, a] of pt.data.areas) areas.set(code, a);
        Object.assign(members, pt.data.members);
      }
      base = {
        ...base,
        areas: { ...base.areas, county: areas },
        members: { ...base.members, county: members },
        countyPartial: true,
      };
    }
    return params.excl ? withExclusions(base) : base;
  }, [rawData, params.excl, tick, partsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = useCallback((patch, { push = false } = {}) => {
    setSp((prev) => {
      const next = writeParams({ ...readParams(prev, index), ...patch }, index);
      // Before the list of years has loaded, a year in the link can't be
      // checked yet; keep it rather than drop it
      if (!index && prev.get('year') && !('year' in patch)) next.set('year', prev.get('year'));
      return next;
    }, { replace: !push });
  }, [setSp, index]);

  // Back to the map as it first opens: no market, institution or setting
  // chosen. A new history entry, so Back undoes it. The panel and search box
  // are rebuilt too, which clears their filters, sorts and text.
  const [resetKey, setResetKey] = useState(0);
  const isDefault = sp.toString() === '';
  const resetAll = () => {
    setSp(new URLSearchParams(), { replace: false });
    setTab('inst');
    setNotice(null);
    setResetKey((k) => k + 1);
  };
  // Reset disables itself, so keyboard focus moves on to the ranking it
  // brought back (without scrolling the page)
  useEffect(() => {
    if (resetKey) panelRef.current?.querySelector('.dm-market .dm-title')?.focus({ preventScroll: true });
  }, [resetKey]);

  // ── Loading ──────────────────────────────────────────────────────────

  useEffect(() => {
    loadIndex().then(setIndex).catch((e) => setError(e.message));
    loadStateGeometry().then(setStateGeo).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!params.year) return undefined;
    let live = true;
    loadYear(params.year)
      .then((d) => { if (live) setData(d); })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [params.year]);

  const neededLevels = useMemo(() => {
    const s = new Set(['state']);
    if (geo !== 'state') s.add(geo);
    if (params.area?.level === 'msa') s.add('msa');
    if (params.area?.level === 'county') s.add('county');
    if (params.area?.level === 'msa' && tab === 'markets') s.add('county');
    if (geo !== 'county' && params.area?.level === 'state' && tab === 'markets') s.add('county');
    if (searchWanted) { s.add('msa'); s.add('county'); }
    if (params.tool === 'merger') { s.add('msa'); s.add('county'); }
    if (params.tool === 'radius') s.add('county');
    // A state or county view starts from its state's own counties
    if (partStates.length && !(searchWanted || params.tool === 'merger' || fullCountyLater)) s.delete('county');
    return [...s].sort();
  }, [geo, params.area, tab, searchWanted, params.tool, partStates, fullCountyLater]);
  const countyNow = !partStates.length || searchWanted || params.tool === 'merger' || fullCountyLater;
  const needsCountyGeo = countyNow && (geo !== 'state' || params.area?.level === 'county' || params.area?.level === 'msa');

  // A state's own county files, for a state or county view
  useEffect(() => {
    if (!rawData || rawData.members.county) return;
    for (const st of partStates) {
      const key = `${rawData.year}:${st}`;
      if (countyParts[key]) continue;
      Promise.all([loadCountyPart(rawData.year, st), loadCountyShapesPart(st)])
        .then(([d, shapes]) => setCountyParts((c) => (c[key] ? c : { ...c, [key]: { data: d, shapes } })))
        .catch((e) => setError(e.message));
    }
  }, [rawData, partStates, countyParts]);

  // Levels already reflected in a render. Re-rendering only when a level is
  // new keeps a click from repainting thousands of unchanged shapes.
  const shownLevels = useRef(new Set());
  useEffect(() => {
    if (!rawData) return undefined;
    let live = true;
    Promise.all(neededLevels.map((l) => loadLevel(rawData, l)))
      .then(() => {
        if (!live) return;
        const fresh = neededLevels.filter((l) => !shownLevels.current.has(`${rawData.year}:${l}`));
        if (!fresh.length) return;
        fresh.forEach((l) => shownLevels.current.add(`${rawData.year}:${l}`));
        setTick((t) => t + 1);
      })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [rawData, neededLevels]);

  useEffect(() => {
    if (!needsCountyGeo || fullCountyGeo) return;
    loadCountyGeometry().then(setCountyGeo).catch((e) => setError(e.message));
  }, [needsCountyGeo, fullCountyGeo]);

  // The county shapes drawn: the whole country's once both its shapes and
  // data are in (or when the view doesn't start from a state's own), else
  // the state's own
  const countyGeo = useMemo(() => {
    if (fullCountyGeo && (rawData?.members.county || !partStates.length)) return fullCountyGeo;
    if (partsReady) {
      const counties = new Map();
      for (const pt of parts) for (const [code, c] of pt.shapes.counties) counties.set(code, c);
      return { counties, countyBorders: parts.map((pt) => pt.shapes.countyBorders).join(''), partial: true, states: partStates };
    }
    return fullCountyGeo;
  }, [fullCountyGeo, rawData, partsKey, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // Once the first view is up, fetch the deeper levels in the background so
  // switching to metro areas or counties is instant (not on cellular or slow
  // connections, where they load when a view needs them)
  useEffect(() => {
    if (!rawData || !stateGeo || !mayPrefetch({ heavy: true })) return undefined;
    const run = () => {
      prefetchDeeperLevels(rawData);
      // Every county, then drawn in place of the state's own
      Promise.all([loadLevel(rawData, 'county'), loadCountyGeometry()])
        .then(([, g]) => { setCountyGeo(g); setTick((t) => t + 1); })
        .catch(() => {});
    };
    let id = null;
    const schedule = () => {
      id = window.requestIdleCallback ? window.requestIdleCallback(run, { timeout: 3000 }) : setTimeout(run, 1500);
    };
    // (on an iPhone or iPad, from the first touch: see prefetchWaitsForUse)
    const stopWaiting = prefetchWaitsForUse() ? onFirstUse(schedule) : (schedule(), null);
    return () => {
      stopWaiting?.();
      if (id != null) (window.cancelIdleCallback ? window.cancelIdleCallback(id) : clearTimeout(id));
    };
  }, [rawData, stateGeo]);

  // ── Selection ────────────────────────────────────────────────────────

  const areaOf = useCallback((level, code) => {
    if (!data) return null;
    if (level === 'us') return data.us;
    return data.areas[level]?.get(code) || null;
  }, [data, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const area = useMemo(() => {
    if (!data || !params.area) return null;
    const { level, code, key } = params.area;
    if (!data.areas[level]) return { pending: true, level, code, key };
    return data.areas[level].get(code) || { missing: true, level, code, key };
  }, [data, params.area, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // Data for the year the link asks for (not one still on screen from before)
  const dataReady = !!data && data.year === params.year;

  // A selection that doesn't exist in this year's data falls back to the nation
  useEffect(() => {
    if (dataReady && area?.missing) update({ area: null, view: null });
  }, [dataReady, area, update]);

  const current = area && !area.pending && !area.missing ? area : (params.area ? null : data?.us || null);
  const ctxStateCode = current && current.level !== 'us' ? (current.level === 'state' ? current.code : current.state) : null;
  const ctxState = ctxStateCode ? areaOf('state', ctxStateCode) : null;

  const entities = data ? (entity === 'bank' ? data.banks : data.parents) : null;
  const byId = data ? (entity === 'bank' ? data.bankById : data.parentById) : null;

  const theme = THEMES[params.shade];

  // One class of institution only (the filter), and branch dots colored by
  // class: each by index of the institutions ranked (bank or holding company)
  const filter = useMemo(() => parseFilter(params.only), [params.only]);
  const match = useMemo(() => (filter && entities ? matchList(entities, data, filter) : null), [filter, entities, data]);
  const colorScheme = params.color ? SCHEMES[params.color] : null;
  const classOf = useMemo(() => (params.color && entities ? classList(entities, data, params.color) : null), [params.color, entities, data]);
  // Whether a bank's offices pass the filter, at the level ranked
  const bankPasses = useCallback((b) => {
    if (!match) return true;
    return entity === 'bank' ? !!match[b] : !!match[data.parentOf[b]];
  }, [match, entity, data]);
  const filterLabel = filter ? (filter.cls.phrase || filter.cls.label.toLowerCase()) : null;

  // Selected institutions, in order, each with its marker as the current
  // shading draws it (color, shape, name)
  const selected = useMemo(() => params.sel.map((id) => byId?.get(id) || null), [params.sel, byId]);
  const selSlots = useMemo(() => selected
    .map((e, i) => (e ? { e, ...markerFor(params.colors[i], params.shapes[i], params.shade) } : null))
    .filter(Boolean), [selected, params.colors, params.shapes, params.shade]);
  const selColor = useMemo(() => new Map(selSlots.map((s) => [s.e.id, s.color])), [selSlots]);
  const profileEntity = params.view ? byId?.get(params.view) || null : null;

  // An institution that isn't in this year's data (or this view) drops out
  useEffect(() => {
    if (dataReady && params.sel.some((id, i) => !selected[i])) {
      const keep = (_, i) => !!selected[i];
      update({ sel: params.sel.filter(keep), colors: params.colors.filter(keep), shapes: params.shapes.filter(keep) });
    }
  }, [dataReady, params.sel, params.colors, params.shapes, selected, update]);

  // Markets at the map's level where any selected institution has offices:
  // each one's position there (aligned with selSlots) and their combined share
  const footprint = useMemo(() => {
    if (!selSlots.length || !data?.members[geo]) return null;
    const want = new Map(selSlots.map((s, k) => [s.e.i, k]));
    const out = new Map();
    for (const [code, raw] of Object.entries(data.members[geo])) {
      const flat = positionsOf(raw, entity, data.parentOf);
      let total = 0;
      let any = false;
      const each = selSlots.map(() => null);
      for (let i = 0; i < flat.length; i += 3) {
        total += flat[i + 1];
        const k = want.get(flat[i]);
        if (k != null) {
          each[k] = { deposits: flat[i + 1], branches: flat[i + 2], rank: i / 3 + 1, n: flat.length / 3 };
          any = true;
        }
      }
      if (!any) continue;
      let deposits = 0;
      let branches = 0;
      for (const m of each) {
        if (!m) continue;
        m.share = total > 0 ? m.deposits / total : 0;
        deposits += m.deposits;
        branches += m.branches;
      }
      out.set(code, { each, deposits, branches, share: total > 0 ? deposits / total : 0 });
    }
    return out;
  }, [selSlots, data, geo, entity, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Geometry ─────────────────────────────────────────────────────────

  const metro = useMemo(() => (
    geo === 'msa' && countyGeo && !countyGeo.partial && data?.countyMarket ? buildMetroGeometry(countyGeo, data) : null
  ), [geo, countyGeo, data, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const levelShapes = useMemo(() => {
    if (geo === 'county' && countyGeo) {
      const out = [...countyGeo.counties.values()].map((c) => ({ key: `c${c.code}`, d: c.d, bounds: c.bounds }));
      // With only a state's own counties, the other states as plain shapes
      if (countyGeo.partial && stateGeo) {
        for (const sh of stateGeo.states.values()) {
          if (!countyGeo.states.includes(sh.code)) out.push({ key: `s${sh.code}`, d: sh.d, bounds: sh.bounds });
        }
      }
      return out;
    }
    if (geo === 'msa' && metro) {
      return [...metro.shapes.values()].map((m) => ({ key: areaKey('msa', m.code), d: m.d, bounds: m.bounds }));
    }
    if (!stateGeo) return [];
    return [...stateGeo.states.values()].map((s) => ({ key: `s${s.code}`, d: s.d, bounds: s.bounds }));
  }, [geo, countyGeo, metro, stateGeo]);
  const drawnLevel = geo === 'county' && countyGeo ? 'county' : geo === 'msa' && metro ? 'msa' : 'state';

  const shapeByKey = useMemo(() => new Map(levelShapes.map((s) => [s.key, s])), [levelShapes]);

  const shapeFor = useCallback((level, code) => {
    if (level === 'state') return stateGeo?.states.get(code) || null;
    if (level === 'county') return countyGeo?.counties.get(code) || null;
    if (level === 'msa') {
      if (!countyGeo || countyGeo.partial || !data?.countyMarket) return null;
      return buildMetroGeometry(countyGeo, data).shapes.get(code) || null;
    }
    return null;
  }, [stateGeo, countyGeo, data, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // The merger: the first two institutions on the map, in every county,
  // metro area and state where both have offices
  const mergerPair = params.tool === 'merger' ? selSlots.slice(0, 2) : [];
  const merger = useMemo(() => {
    if (params.tool !== 'merger' || mergerPair.length < 2 || !data) return null;
    const [a, b] = mergerPair.map((sl) => sl.e.i);
    const levels = {};
    for (const level of ['county', 'msa', 'state']) {
      const mem = data.members[level];
      if (!mem) { levels[level] = null; continue; }
      const rows = new Map();
      for (const [code, raw] of Object.entries(mem)) {
        const r = mergeMarket(positionsOf(raw, entity, data.parentOf), a, b);
        if (r) rows.set(code, r);
      }
      levels[level] = rows;
    }
    return { levels };
  }, [params.tool, mergerPair[0]?.e, mergerPair[1]?.e, data, entity, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const mergerLoading = params.tool === 'merger' && (!rawData?.members.county || !rawData?.members.msa);
  // What the merger panel lists (level, flagged-only, sort), kept here so the
  // printout and the picture list the same markets
  const [mergerLevel, setMergerLevel] = useState('county');
  const [mergerFlagged, setMergerFlagged] = useState(false);
  const [mergerSort, onMergerSort] = useSort({ key: 'delta', dir: 'desc' });

  // ── Colors ───────────────────────────────────────────────────────────

  const shading = useMemo(() => {
    const fills = new Map();
    const areas = data?.areas[drawnLevel];
    const base = theme.ramp || [];
    if (!areas || !theme.ramp) return { fills, ramp: theme.ramp, breaks: [], format: (v) => v };
    if (merger) {
      // The merger screen: how much HHI would rise in each market both are in
      const rows = merger.levels[drawnLevel];
      if (rows) for (const [code, r] of rows) fills.set(areaKey(drawnLevel, code), base[classify(r.delta, DELTA_BREAKS)]);
      return { fills, ramp: base, breaks: DELTA_BREAKS, format: (v) => `+${formatCount(v)}` };
    }
    if (selSlots.length) {
      // Selected institutions' combined share of each market
      if (drawnLevel === geo && footprint) {
        for (const [code, m] of footprint) {
          const c = classify(m.share, SHARE_BREAKS);
          const key = areaKey(drawnLevel, code);
          fills.set(key, base[c]);
        }
      }
      return { fills, ramp: base, breaks: SHARE_BREAKS, format: formatShareTick };
    }
    if (match && data.members[drawnLevel]) {
      // With a filter: the share of each market's deposits its class holds
      const by = entity === 'bank' ? null : data.parentOf;
      for (const a of areas.values()) {
        const flat = data.members[drawnLevel][a.code];
        if (!flat) continue;
        fills.set(a.key, base[classify(groupShare(flat, match, by).share, GROUP_BREAKS)]);
      }
      return { fills, ramp: base, breaks: GROUP_BREAKS, format: formatShareTick };
    }
    const M = METRICS[params.metric];
    const values = [];
    for (const a of areas.values()) {
      if (a.nonMetro) continue;
      const v = M.value(a, entity);
      if (v != null) values.push(v);
    }
    const breaks = M.breaks(values);
    const ramp = pickRamp(base, breaks.length + 1);
    for (const a of areas.values()) {
      if (a.nonMetro) { fills.set(a.key, theme.nonMetro); continue; }
      const v = M.value(a, entity);
      if (v == null) continue;
      const c = classify(v, breaks);
      fills.set(a.key, ramp[c]);
    }
    return { fills, ramp, breaks, format: M.format };
  }, [data, drawnLevel, geo, selSlots.length, footprint, params.metric, entity, theme, match, merger, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Map target, outline and spotlight ────────────────────────────────

  const selectedShape = current && current.level !== 'us' ? shapeFor(current.level, current.code) : null;
  const spotShape = current && current.level !== 'us'
    ? (current.level === 'county' ? shapeFor('state', current.state) : selectedShape)
    : null;

  // The radius tool's point and what it found (computed further down)
  const point = params.tool === 'radius' ? parsePoint(params.at) : null;
  const [radius, setRadius] = useState(null); // { key, circle, inside, place } | { key, error }
  const radiusKey = point && data ? `${data.year}:${point.value}:${params.r}` : null;
  const radiusNow = radius?.key === radiusKey ? radius : null;
  const radiusCircle = params.tool === 'radius' ? radiusNow?.circle || null : null;

  const target = useMemo(() => {
    // The radius tool's circle, once placed, framed with room around it
    if (radiusCircle) {
      const { cx, cy, r } = radiusCircle;
      return { key: `radius:${cx.toFixed(2)}:${cy.toFixed(2)}`, bounds: [[cx - r, cy - r], [cx + r, cy + r]], fill: 0.55 };
    }
    // Still loading the selected market or its outline: hold the current view
    if (params.area && (!current || !selectedShape)) return { key: params.area.key, pending: true };
    if (!current || current.level === 'us') return null;
    const shape = selectedShape;
    // Counties and metros stay small enough on screen to keep their neighbors in view
    const fill = { state: 0.88, msa: 0.55, county: 0.2 }[current.level];
    return { key: current.key, bounds: shape.bounds, fill };
  }, [params.area, current, selectedShape, radiusCircle]);

  // ── Office dots ──────────────────────────────────────────────────────

  const dotStates = useMemo(() => {
    if (!current || current.level === 'us') return [];
    if (current.level === 'state') return [current.code];
    if (current.level === 'county') return [current.code.slice(0, 2)];
    return current.states || [current.state];
  }, [current]);

  // A state's offices load for its dots, and for a profile's list of offices
  const wantOffices = !!params.view && current?.level !== 'us';
  useEffect(() => {
    if (!data || !(params.branches || wantOffices)) return;
    for (const st of dotStates) {
      const abbr = areaOf('state', st)?.abbr;
      const key = `${data.year}:${abbr}`;
      if (!abbr || branchSets[key]) continue;
      loadBranches(data.year, abbr)
        .then((json) => setBranchSets((s) => ({ ...s, [key]: json.rows })))
        .catch(() => {});
    }
  }, [data, dotStates, branchSets, areaOf, params.branches, wantOffices]);

  // More about each office (established year, latitude and longitude), by
  // state, for the profile's list of offices and the radius tool
  const [officeSets, setOfficeSets] = useState({});
  const needOfficeStates = useCallback((states) => {
    if (!data) return;
    for (const st of states) {
      const abbr = areaOf('state', st)?.abbr;
      const key = `${data.year}:${abbr}`;
      if (!abbr || officeSets[key]) continue;
      loadOffices(data.year, abbr).then((o) => setOfficeSets((s) => (s[key] ? s : { ...s, [key]: o }))).catch(() => {});
    }
  }, [data, officeSets, areaOf]);
  useEffect(() => { if (wantOffices) needOfficeStates(dotStates); }, [wantOffices, dotStates, needOfficeStates]);

  // Every office in the country, for the national view, and only once the
  // map has drawn: the markets come first, the dots after, so the file never
  // competes with what the first paint needs. With branches off it still
  // loads in the background (except with Save-Data or on 2G), so turning
  // them on, or picking an institution, shows its offices at once.
  const [points, setPoints] = useState(null);
  // Whether branch dots answer the pointer at the map's zoom (see MapView)
  const [dotsLive, setDotsLive] = useState(true);
  const mapDrawn = !!(stateGeo && data?.members[geo] && drawnLevel === geo);
  // Drawn from a state's own counties, with institutions on the map: their
  // county lists need every county, which follows now
  useEffect(() => {
    if (mapDrawn && data?.countyPartial && (params.sel.length || params.view)) setFullCountyLater(true);
  }, [mapDrawn, data, params.sel.length, params.view]);
  const national = current?.level === 'us';
  const wantPoints = !!(mapDrawn && national && (params.branches || mayPrefetch()));
  useEffect(() => {
    if (!wantPoints) return undefined;
    let live = true;
    const year = data.year;
    const start = () => loadPoints(year)
      .then((pts) => { if (live) setPoints((cur) => (cur?.year === year && cur.xy === pts.xy ? cur : { ...pts, year })); })
      .catch(() => {});
    // Wanted now, soon; in the background, once the page is idle
    const timeout = params.branches ? 600 : 2500;
    const idle = window.requestIdleCallback ? window.requestIdleCallback(start, { timeout }) : setTimeout(start, params.branches ? 50 : 1200);
    return () => {
      live = false;
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle); else clearTimeout(idle);
    };
  }, [wantPoints, data, params.branches]);

  // A national dot's details (name, address, deposits) are in its state's
  // file: fetched the first time one of its dots is hovered
  const branchSetsRef = useRef(branchSets);
  branchSetsRef.current = branchSets;
  const detailsPending = useRef(new Set());
  const wantDetails = useCallback((abbr) => {
    if (!data || !abbr) return;
    const key = `${data.year}:${abbr}`;
    if (branchSetsRef.current[key] || detailsPending.current.has(key)) return;
    detailsPending.current.add(key);
    loadBranches(data.year, abbr)
      .then((json) => setBranchSets((s) => ({ ...s, [key]: json.rows })))
      .catch(() => {})
      .finally(() => detailsPending.current.delete(key));
  }, [data]);

  // State FIPS code by postal abbreviation, for national dots
  const codeOfAbbr = useMemo(() => new Map([...(data?.areas.state.values() || [])].map((a) => [a.abbr, a.code])), [data]);

  // Offices in the market on screen, from the state files (any level below
  // the nation). The same empty list at the national level, so loading a
  // state's details there doesn't redraw every dot.
  const areaRows = useMemo(() => {
    if (!data || !current || current.level === 'us') return NO_ROWS;
    const rows = [];
    const states = [];
    const at = []; // each row's position in its state's file
    for (const st of dotStates) {
      const abbr = areaOf('state', st)?.abbr;
      const list = branchSets[`${data.year}:${abbr}`];
      if (!list) continue;
      for (let k = 0; k < list.length; k++) {
        const r = list[k];
        if (current.level === 'county' && r[4] !== Number(current.code.slice(2))) continue;
        if (current.level === 'msa') {
          const county = `${st}${String(r[4]).padStart(3, '0')}`;
          const market = data.countyMarket?.[county] || `N${st}`;
          if (market !== current.code) continue;
        }
        rows.push(r);
        states.push(st);
        at.push(k);
      }
    }
    return { rows, states, at };
  }, [data, current, dotStates, branchSets, areaOf]);

  const dots = useMemo(() => {
    if (!params.branches || !data || !current) return null;
    const national = current.level === 'us';
    const pts = national && points?.year === data.year ? points : null;
    if (national ? !pts : !areaRows.rows) return null;
    // Bank index -> position in selSlots, for the selected institutions' offices
    const slotOf = new Map();
    selSlots.forEach((s, k) => {
      for (const b of entity === 'bank' ? [s.e.i] : data.parents[s.e.i].children) slotOf.set(b, k);
    });
    const count = national ? pts.n : areaRows.rows.length;
    const bankAt = national ? (i) => pts.bank[i] : (i) => areaRows.rows[i][2];
    const xAt = national ? (i) => pts.xy[2 * i] : (i) => areaRows.rows[i][0];
    const yAt = national ? (i) => pts.xy[2 * i + 1] : (i) => areaRows.rows[i][1];

    // Every office is drawn, at every level. With institutions selected,
    // theirs are markers on top and the rest a lighter gray, which can be
    // hidden.
    const selecting = selSlots.length > 0;
    const ownOnly = selecting && !params.others;
    const shown = [];
    let othersCount = 0;
    for (let i = 0; i < count; i++) {
      const isOwn = slotOf.has(bankAt(i));
      // A filter keeps only its class's offices (selected ones always show)
      if (!isOwn && match && !bankPasses(bankAt(i))) continue;
      if (!isOwn) othersCount++;
      if (ownOnly && !isOwn) continue;
      shown.push(i);
    }
    const othersAvailable = selecting && othersCount > 0;
    if (!shown.length && !othersAvailable) return null;

    // Frame coordinates for MapView's dot canvas: ordinary branches in one
    // flat color (or one per class, when colored by class), then each
    // selected institution's as its marker, on top.
    const n = shown.length;
    const xy = new Float32Array(n * 2);
    const own = new Uint8Array(n);
    const others = [];
    const byClass = !selecting && classOf ? colorScheme.classes.map(() => []) : null;
    const mine = selSlots.map(() => []);
    for (let j = 0; j < n; j++) {
      const i = shown[j];
      const x = xAt(i);
      const y = yAt(i);
      xy[2 * j] = x;
      xy[2 * j + 1] = y;
      const b = bankAt(i);
      const k = slotOf.get(b);
      if (k != null) { own[j] = 1; mine[k].push(x, y); }
      else if (byClass) byClass[classOf[entity === 'bank' ? b : data.parentOf[b]]].push(x, y);
      else others.push(x, y);
    }
    const layers = [];
    if (others.length) layers.push({ key: 'others', xy: Float32Array.from(others), color: selecting ? theme.dotOther : theme.dot });
    // The commonest class first, so the rarer ones are drawn over it
    const classCounts = byClass ? byClass.map((list) => list.length / 2) : null;
    if (byClass) {
      byClass
        .map((list, c) => ({ list, c }))
        .filter(({ list }) => list.length)
        .sort((a, b2) => b2.list.length - a.list.length)
        .forEach(({ list, c }) => layers.push({ key: `class-${params.color}-${c}`, xy: Float32Array.from(list), color: CLASS_COLORS[c] }));
    }
    mine.forEach((list, k) => {
      if (!list.length) return;
      const sl = selSlots[k];
      layers.push({ key: `own${k}-${sl.colorKey}-${sl.shapeKey}`, xy: Float32Array.from(list), marker: sl });
    });

    // Where a shown office sits: its state (abbreviation and FIPS code) and
    // its full row, when its state's file is loaded
    const stateRun = (i) => {
      let lo = 0;
      let hi = pts.states.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (pts.states[mid].start <= i) lo = mid; else hi = mid - 1;
      }
      return pts.states[lo];
    };
    const place = national
      ? (j) => {
        const i = shown[j];
        const run = stateRun(i);
        const rows = branchSetsRef.current[`${data.year}:${run.abbr}`];
        return { abbr: run.abbr, st: codeOfAbbr.get(run.abbr), row: rows ? rows[i - run.start] || null : null };
      }
      : (j) => {
        const i = shown[j];
        const st = areaRows.states[i];
        return { abbr: areaOf('state', st)?.abbr, st, row: areaRows.rows[i] };
      };

    return {
      layers,
      selecting,
      classCounts,
      ownLayers: mine.map((list) => list.length > 0),
      // For each shown office: position, whether it's a selected
      // institution's (drawn larger), its bank, and where it is
      n,
      xy,
      own,
      bank: (j) => bankAt(shown[j]),
      place,
      othersAvailable,
      // Over a whole state or the nation, dots answer the pointer only once
      // zoomed in this far past the view's fit, so clicks open markets
      interactiveFrom: national || current.level === 'state' ? 2 : 0,
    };
  }, [params.branches, params.others, params.color, data, current, points, areaRows, selSlots, entity, theme, codeOfAbbr, areaOf, match, bankPasses, classOf, colorScheme]);

  // ── Labels ───────────────────────────────────────────────────────────

  const labels = useMemo(() => {
    if (!stateGeo) return [];
    // Inset titles sit just above their boxes, leaving the inside to the
    // territories' own labels
    const out = stateGeo.insets.map((inset) => ({
      key: `inset-${inset.id}`,
      x: inset.box[0] + 1,
      y: inset.box[1] - 1,
      text: inset.label,
      inset: true,
    }));
    if (drawnLevel !== 'state' || !data) return out;
    // Every state and territory on the map gets a label, dark on every shade
    for (const [code, s] of stateGeo.states) {
      const text = data.areas.state.get(code)?.abbr || TERRITORY_ABBR[Number(code)];
      const place = LABEL_PLACES[code] || LABEL_PLACES[Number(code)];
      if (!text || (!place && !s.centroid)) continue;
      const [x, y, ax, ay] = place || s.centroid;
      out.push({
        key: `s${code}`,
        x,
        y,
        text,
        callout: ax != null ? [ax, ay] : null,
        small: Number(code) > 56,
        // How much room the state gives its label (frame units), for narrow
        // maps, which show a label only where it fits
        fit: ax == null && s.bounds ? [(s.bounds[1][0] - s.bounds[0][0]) * 0.55, (s.bounds[1][1] - s.bounds[0][1]) * 0.55] : null,
      });
    }
    return out;
  }, [stateGeo, drawnLevel, data]);

  // ── Navigation helpers ───────────────────────────────────────────────

  const parentKeyOf = (a) => {
    if (!a || a.level === 'us') return null;
    if (a.level === 'state') return null;
    return `s${a.state}`;
  };

  const goUp = useCallback(() => {
    if (!current || current.level === 'us') return;
    update({ area: parentKeyOf(current), view: null }, { push: true });
  }, [current, update]);

  const selectKey = useCallback((key) => {
    if (params.area?.key === key && !params.view) return;
    const p = parseAreaKey(key);
    // A place with no insured offices has nothing to rank; its tooltip says so
    if (p && data?.areas[p.level] && !data.areas[p.level].has(p.code)) return;
    update({ area: key, view: null }, { push: true });
  }, [params.area, params.view, update, data, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
      if (params.view) update({ view: null }, { push: true });
      else goUp();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goUp, params.view, update]);

  const changeGeo = (next) => {
    let nextArea = params.area?.key || null;
    if (current && current.level !== 'us' && current.level !== 'state' && next !== current.level) {
      if (next === 'msa' && current.level === 'county' && current.msa) nextArea = areaKey('msa', current.msa);
      else nextArea = `s${current.state}`;
    }
    update({ geo: next, area: nextArea });
  };

  // Switching between banks and holding companies carries the selection
  // over: a bank becomes its holding company, a holding company its largest
  // bank. Two banks under one holding company become one selection.
  const entityPatch = (next) => {
    const counterpart = (id) => {
      const e = id && byId?.get(id);
      if (!e || !data) return null;
      if (next === 'hc' && entity === 'bank') return data.parents[e.parent].id;
      if (next === 'bank' && entity === 'parent') return data.banks[e.children[0]].id;
      return id;
    };
    const sel = [];
    const colors = [];
    const shapes = [];
    params.sel.forEach((id, i) => {
      const c = counterpart(id);
      if (!c || sel.includes(c)) return;
      sel.push(c);
      colors.push(params.colors[i]);
      shapes.push(params.shapes[i]);
    });
    return { by: next, sel, colors, shapes, view: counterpart(params.view) };
  };
  const changeEntity = (next) => {
    if (next === params.by) return;
    // Until the year's data is in, there's nothing to map a selection onto
    if (!dataReady) return;
    const patch = entityPatch(next);
    const { sel } = patch;
    update(patch);
    if (sel.length) {
      flash(next === 'hc'
        ? `Showing ${sel.length === 1 ? 'its holding company' : 'their holding companies'} instead`
        : `Showing ${sel.length === 1 ? 'the company’s largest bank' : 'each company’s largest bank'} instead`);
    }
  };

  // On stacked (tablet/phone) layouts the tables sit below the map; after a
  // pick from a table, bring the map back into view so the move is visible.
  const mapColRef = useRef(null);
  const panelRef = useRef(null);
  const smooth = () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
  const stacked = () => window.matchMedia('(max-width: 1020px)').matches;
  const revealMap = () => {
    const el = mapColRef.current;
    if (!el || !stacked()) return;
    if (el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: smooth(), block: 'start' });
  };

  // After a pick on a stacked layout the map is in view and the profile
  // below it: a button over the map leads down to it, for a few seconds or
  // until the profile comes into view
  const [profileCue, setProfileCue] = useState(false);
  const cueProfile = () => { if (stacked()) setProfileCue(true); };
  useEffect(() => {
    if (!profileCue) return undefined;
    const done = setTimeout(() => setProfileCue(false), 8000);
    const onScroll = () => {
      const top = panelRef.current?.getBoundingClientRect().top;
      if (top != null && top < window.innerHeight * 0.6) setProfileCue(false);
    };
    // Not while the page is still scrolling up to the map
    const listen = setTimeout(() => window.addEventListener('scroll', onScroll, { passive: true }), 1000);
    return () => { clearTimeout(done); clearTimeout(listen); window.removeEventListener('scroll', onScroll); };
  }, [profileCue]);
  useEffect(() => { if (!params.view) setProfileCue(false); }, [params.view]);
  const showProfileBelow = () => {
    setProfileCue(false);
    panelRef.current?.scrollIntoView({ behavior: smooth(), block: 'start' });
    panelRef.current?.querySelector('.dm-profile .dm-title')?.focus({ preventScroll: true });
  };

  // A new market, level or view starts the panel at its top (adding or
  // removing an institution leaves the ranking where it was)
  useEffect(() => {
    if (panelRef.current) panelRef.current.scrollTop = 0;
  }, [params.area?.key, params.view, params.geo]); // eslint-disable-line react-hooks/exhaustive-deps

  const onTabKey = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (!childLevel) return;
    e.preventDefault();
    const next = tab === 'inst' ? 'markets' : 'inst';
    setTab(next);
    document.getElementById(`dm-tab-${next}`)?.focus();
  };

  const LOCKED_NOTE = 'Selections are locked. Unlock them to change which institutions are shown.';
  const FULL_NOTE = `The map shows up to ${MAX_SELECTED} at a time. Remove one to add another.`;
  const setLocked = (on) => update({ locked: on });
  const removeSelected = (id) => {
    const at = params.sel.indexOf(id);
    if (at < 0 || params.locked) return;
    const keep = (_, i) => i !== at;
    update({
      sel: params.sel.filter(keep),
      colors: params.colors.filter(keep),
      shapes: params.shapes.filter(keep),
      view: params.view === id ? null : params.view,
    }, { push: true });
  };
  // A new selection takes the first color and shape no other one is using,
  // and turns branches on so its offices show
  const toggleSelected = (id) => {
    if (params.locked) { flash(LOCKED_NOTE); return; }
    if (params.sel.includes(id)) { removeSelected(id); return; }
    const added = withAdded(params, id);
    if (!added) { flash(FULL_NOTE); return; }
    update(added, { push: true });
  };
  // Choosing a color or shape another selection has trades the two
  const choose = (field) => (id, key) => {
    const at = params.sel.indexOf(id);
    if (at < 0) return;
    const list = [...params[field]];
    const other = list.indexOf(key);
    if (other >= 0) list[other] = list[at];
    list[at] = key;
    update({ [field]: list });
  };
  const setColor = choose('colors');
  const setShape = choose('shapes');
  const clearSelected = () => { if (!params.locked) update({ sel: [], colors: [], shapes: [], view: null }, { push: true }); };
  // A table row, its name or a search result opens that institution's
  // profile. With nothing on the map it becomes the selection; with others
  // there it joins them rather than replacing a comparison; with the map
  // full (or locked) it says so instead.
  const openInstitution = (id) => {
    if (params.sel.includes(id)) { update({ view: id }, { push: true }); revealMap(); cueProfile(); return; }
    if (params.locked) { flash(LOCKED_NOTE); return; }
    const added = withAdded(params, id);
    if (!added) { flash(FULL_NOTE); return; }
    update({ ...added, view: id }, { push: true });
    revealMap();
    cueProfile();
  };

  // The institution a branch belongs to, at the level being ranked
  const dotOwner = (i) => {
    if (!dots || !data || i < 0 || i >= dots.n) return null;
    const b = dots.bank(i);
    return entity === 'bank' ? data.banks[b] : data.parents[data.parentOf[b]];
  };
  const onDotClick = (i) => {
    if (params.locked) {
      // Locked, a branch opens the market its tooltip names
      const m = dotMarket(i);
      if (m && m.key !== current?.key) selectKey(m.key);
      return;
    }
    const owner = dotOwner(i);
    if (owner) toggleSelected(owner.id);
  };

  // ── Tooltips ─────────────────────────────────────────────────────────

  const entityName = (idx) => (idx >= 0 && entities?.[idx] ? entities[idx].name : '–');

  const tooltipFor = (key) => {
    const p = parseAreaKey(key);
    if (!p || !data) return null;
    const a = areaOf(p.level, p.code);
    let name = a?.name;
    if (!name) {
      if (p.level === 'state') name = NO_OFFICE_PLACES[p.code];
      if (p.level === 'county') name = countyGeo?.counties.get(p.code)?.name;
    }
    if (!a) {
      return (
        <>
          <div className="dm-tip-title">{name || 'Area'}</div>
          <div className="dm-tip-empty">No FDIC-insured offices</div>
        </>
      );
    }
    const parent = p.level === 'county' ? areaOf('state', p.code.slice(0, 2)) : data.us;
    const s = a[entity];
    const fp = selSlots.length && p.level === geo ? footprint?.get(p.code) : null;
    const conc = concentrationNote(s.hhi);
    const flat = match ? data.members[p.level]?.[p.code] : null;
    const group = flat ? groupShare(flat, match, entity === 'bank' ? null : data.parentOf) : null;
    return (
      <>
        <div className="dm-tip-title">{a.name}</div>
        {selSlots.length > 0 && p.level === geo && (
          <div className="dm-tip-sel">
            {selSlots.map((sl, k) => {
              const m = fp?.each[k];
              return m ? (
                <div key={sl.e.id} className="dm-tip-focus" style={{ '--sel': sl.color }}>
                  <strong>{formatShare(m.share)}</strong>
                  <span>
                    {selSlots.length > 1 && <Marker marker={sl} className="dm-tip-marker" />}
                    {sl.e.name}: {formatThousands(m.deposits)}, #{m.rank} of {m.n}
                  </span>
                </div>
              ) : (
                <div key={sl.e.id} className="dm-tip-focus dm-tip-muted">
                  {selSlots.length > 1 && <Marker marker={sl} className="dm-tip-marker" />}
                  {sl.e.name} has no offices here
                </div>
              );
            })}
            {selSlots.length > 1 && fp && (
              <div className="dm-tip-combined">Combined <strong>{formatShare(fp.share)}</strong></div>
            )}
          </div>
        )}
        <table className="dm-tip-rows">
          <tbody>
            <tr>
              <td><strong>{formatThousands(a.deposits)}</strong></td>
              <td>deposits{parent ? `, ${formatShare(a.deposits / parent.deposits)} of ${parent.abbr === 'US' ? 'U.S.' : parent.name}` : ''}</td>
            </tr>
            <tr><td><strong>{formatCount(s.n)}</strong></td><td>{entity === 'bank' ? 'banks' : 'holding cos.'}, {formatCount(a.branches)} offices</td></tr>
            <tr><td><strong>{formatShare(s.topShare)}</strong></td><td>{entityName(s.top)}</td></tr>
            <tr><td><strong>{s.hhi == null ? '–' : formatCount(s.hhi)}</strong></td><td>HHI{conc ? `, ${conc.toLowerCase()}` : ''}</td></tr>
            {merger && p.level === drawnLevel && merger.levels[p.level]?.get(p.code) && (() => {
              const r = merger.levels[p.level].get(p.code);
              return (
                <tr className="dm-tip-group">
                  <td><strong>+{formatCount(Math.round(r.delta))}</strong></td>
                  <td>HHI if combined, to {formatCount(Math.round(r.post))}{r.guidelines ? ' · above the 2023 screen' : ''}</td>
                </tr>
              );
            })()}
            {group && (
              <tr className="dm-tip-group"><td><strong>{formatShare(group.share)}</strong></td><td>held by {filterLabel} ({formatCount(group.n)})</td></tr>
            )}
            {a.excludedHere && (
              <tr className="dm-tip-excl"><td><strong>{formatThousands(a.excludedHere.deposits)}</strong></td><td>left out: {a.excludedHere.offices === 1 ? 'a single-office concentration' : `${a.excludedHere.offices} single-office concentrations`}</td></tr>
            )}
          </tbody>
        </table>
      </>
    );
  };

  // The offices left out as single-office concentrations, to say so in
  // their tooltips: bank index, deposits and county
  const excludedOffices = useMemo(() => (data?.excluding
    ? new Set(data.excluded.map((x) => `${x.bank}:${x.deposits}:${x.county}`)) : null), [data]);

  // A market in words, for screen readers as the keyboard reaches it
  const describeArea = (key) => {
    const p = parseAreaKey(key);
    const a = p && areaOf(p.level, p.code);
    if (!a) {
      const name = p?.level === 'county' ? countyGeo?.counties.get(p.code)?.name : NO_OFFICE_PLACES[p?.code];
      return `${name || 'Area'}: no FDIC-insured offices.`;
    }
    const s = a[entity];
    const fp = selSlots.length && p.level === geo ? footprint?.get(p.code) : null;
    return [
      `${a.name}: ${formatThousands(a.deposits)} in deposits, ${formatCount(a.branches)} offices`,
      fp ? `selected institutions hold ${formatShare(fp.share)}` : null,
      s?.top >= 0 ? `largest ${entityName(s.top)} with ${formatShare(s.topShare)}` : null,
      s?.hhi != null ? `HHI ${formatCount(s.hhi)}` : null,
      'Press Enter to open',
    ].filter(Boolean).join('; ');
  };

  const dotTooltip = (i, touch) => {
    if (!dots || i < 0 || i >= dots.n) return null;
    const bank = data.banks[dots.bank(i)];
    const { abbr, row: r } = dots.place(i);
    if (!r) {
      // A national dot whose state's details haven't arrived yet
      wantDetails(abbr);
      return (
        <>
          <div className="dm-tip-title">{bank.name}</div>
          <div className="dm-tip-addr">Loading this office’s details…</div>
          {dotAction(i, touch) && <div className="dm-tip-action">{dotAction(i, touch)}</div>}
        </>
      );
    }
    const tags = [
      r[5] & 2 ? 'Main office' : null,
      r[5] & 1 ? 'Limited service' : null,
      excludedOffices?.has(`${r[2]}:${r[3]}:${dots.place(i).st}${String(r[4]).padStart(3, '0')}`) ? 'Left out of shares' : null,
    ].filter(Boolean);
    return (
      <>
        <div className="dm-tip-title">{r[6] || bank.name}</div>
        <div className="dm-tip-addr">{r[7]}{r[8] ? `, ${r[8]}` : ''}</div>
        <table className="dm-tip-rows">
          <tbody>
            <tr><td><strong>{formatThousands(r[3])}</strong></td><td>deposits</td></tr>
          </tbody>
        </table>
        <div className="dm-tip-bank">{bank.name}{tags.length ? ` · ${tags.join(' · ')}` : ''}</div>
        {dotAction(i, touch) && <div className="dm-tip-action">{dotAction(i, touch)}</div>}
      </>
    );
  };
  // What clicking a branch would do, for its tooltip (on a touch screen the
  // first tap shows the tooltip and a second tap does it)
  const dotAction = (i, touch) => {
    const owner = dotOwner(i);
    if (!owner) return null;
    const verb = touch ? 'Tap again' : 'Click';
    if (params.locked) {
      const under = dotMarket(i);
      return under && under.key !== current?.key ? `Selections locked · ${verb.toLowerCase()} to open ${under.name}` : 'Selections locked';
    }
    if (params.sel.includes(owner.id)) return `${verb} to remove ${owner.name} from the map`;
    if (params.sel.length >= MAX_SELECTED) return `Up to ${MAX_SELECTED} on the map at a time`;
    return `${verb} to add ${owner.name} to the map`;
  };
  // The market drawn under a branch, at the map's current level
  const dotMarket = (i) => {
    if (!dots || i < 0 || i >= dots.n) return null;
    const { st, row: r } = dots.place(i);
    if (!st) return null;
    const county = r ? `${st}${String(r[4]).padStart(3, '0')}` : null;
    let level = 'state';
    let code = st;
    // Without the office's county (its details still loading), its state
    if (county && drawnLevel === 'county') { level = 'county'; code = county; }
    else if (county && drawnLevel === 'msa') { level = 'msa'; code = data.countyMarket?.[county] || `N${st}`; }
    const a = areaOf(level, code);
    return a ? { key: areaKey(level, code), name: a.name } : null;
  };

  // ── Panel data ───────────────────────────────────────────────────────

  const positions = useMemo(() => {
    if (!data || !current) return null;
    if (current.level === 'us') {
      // Largest first (with exclusions the order can change), and only
      // institutions with offices left to count
      const order = entities.filter((e) => e.branches > 0);
      if (data.excluding) order.sort((a, b) => b.deposits - a.deposits || a.i - b.i);
      const flat = [];
      for (const e of order) flat.push(e.i, e.deposits, e.branches);
      return flat;
    }
    const raw = data.members[current.level]?.[current.code];
    return raw ? positionsOf(raw, entity, data.parentOf) : null;
  }, [data, current, entity, entities, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // The market's institutions, ranked among all of them; with a filter, only
  // its class is listed (each keeps its rank and share of the whole market)
  const excludedHere = useMemo(() => (data?.excluding && current
    ? excludedIn(data, current.level, current.code, entity) : null), [data, current, entity]);
  const tableRows = useMemo(() => {
    if (!positions || !entities) return null;
    let total = 0;
    for (let i = 1; i < positions.length; i += 3) total += positions[i];
    const rows = [];
    for (let i = 0; i < positions.length; i += 3) {
      if (match && !match[positions[i]]) continue;
      const e = entities[positions[i]];
      rows.push({
        excluded: excludedHere?.get(positions[i]) || null,
        id: e.id,
        rank: i / 3 + 1,
        name: e.name,
        city: e.city,
        st: e.st,
        banks: e.banks,
        share: total > 0 ? positions[i + 1] / total : 0,
        deposits: positions[i + 1],
        branches: positions[i + 2],
        totalDeposits: e.deposits,
      });
    }
    return rows;
  }, [positions, entities, match, excludedHere]);
  const marketCount = positions ? positions.length / 3 : 0;
  // National ranks with exclusions (otherwise an institution's index is its rank)
  const usRanking = useMemo(() => {
    if (!data?.excluding || !entities) return null;
    const order = entities.filter((e) => e.branches > 0).sort((a, b) => b.deposits - a.deposits || a.i - b.i);
    return new Map(order.map((e, k) => [e.id, k + 1]));
  }, [data, entities]);

  // Sub-markets of the current selection
  const childLevel = !current ? null
    : current.level === 'us' ? geo
      : current.level === 'state' ? (geo === 'msa' ? 'msa' : 'county')
        : 'county';
  const marketRows = useMemo(() => {
    if (!data || !current || !childLevel || !data.areas[childLevel]) return null;
    // Only a state's own counties so far: enough for its counties' list
    if (data.countyPartial && childLevel === 'county' && !(current.level === 'state' || current.level === 'county')) return null;
    const list = [];
    for (const a of data.areas[childLevel].values()) {
      if (current.level === 'state' && childLevel === 'county' && a.state !== current.code) continue;
      if (current.level === 'state' && childLevel === 'msa' && !(a.states || []).includes(current.code)) continue;
      if (current.level === 'msa' && a.msa !== current.code) continue;
      if (current.level === 'county' && a.state !== current.state) continue;
      list.push(a);
    }
    const parent = current.level === 'county' ? areaOf('state', current.state) : current;

    // A metro that crosses into other states counts only its counties in this
    // state, so the shares of a state's markets add up to the state.
    let inState = null;
    if (current.level === 'state' && childLevel === 'msa' && data.areas.county && data.countyMarket) {
      inState = new Map();
      for (const c of data.areas.county.values()) {
        if (c.state !== current.code) continue;
        const m = data.countyMarket[c.code];
        const cur = inState.get(m) || { deposits: 0, branches: 0 };
        cur.deposits += c.deposits;
        cur.branches += c.branches;
        inState.set(m, cur);
      }
    }

    return list.map((a) => {
      const s = a[entity];
      const crosses = current.level === 'state' && childLevel === 'msa' && (a.states || []).length > 1;
      const part = crosses ? inState?.get(a.code) : null;
      const deposits = crosses ? part?.deposits ?? null : a.deposits;
      return {
        key: a.key,
        level: a.level,
        name: a.name,
        note: crosses ? `${current.abbr} part · whole metro ${formatThousands(a.deposits)}` : null,
        deposits,
        branches: crosses ? part?.branches ?? null : a.branches,
        share: parent?.deposits && deposits != null ? deposits / parent.deposits : null,
        n: s.n,
        hhi: s.hhi,
        leaderName: entityName(s.top),
        leaderShare: s.topShare,
        excluded: a.excludedHere || null,
      };
    });
  }, [data, current, childLevel, entity, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // Markets of the institution whose profile is open
  const profileMarkets = useMemo(() => {
    const k = selSlots.findIndex((sl) => sl.e.id === params.view);
    if (k < 0 || !footprint || !data?.areas[geo]) return null;
    // Only a state's own counties so far: the full list follows
    if (data.countyPartial && geo === 'county') return null;
    const rows = [];
    for (const [code, m] of footprint) {
      const a = data.areas[geo].get(code);
      if (!a || !m.each[k]) continue;
      rows.push({ key: a.key, level: geo, name: a.name, ...m.each[k] });
    }
    return rows;
  }, [selSlots, params.view, footprint, data, geo, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // The profile's institution's offices in the market on screen
  const profileOffices = useMemo(() => {
    if (!profileEntity || !data || !current || current.level === 'us') return null;
    const banks = new Set(entity === 'bank' ? [profileEntity.i] : profileEntity.children);
    const out = [];
    let pending = false;
    for (const st of dotStates) {
      const abbr = areaOf('state', st)?.abbr;
      if (!branchSets[`${data.year}:${abbr}`]) pending = true;
    }
    if (pending) return 'loading';
    areaRows.rows.forEach((r, j) => {
      if (!banks.has(r[2])) return;
      const st = areaRows.states[j];
      const abbr = areaOf('state', st)?.abbr;
      const extra = officeSets[`${data.year}:${abbr}`];
      const county = `${st}${String(r[4]).padStart(3, '0')}`;
      out.push({
        key: `${abbr}-${areaRows.at[j]}`,
        name: r[6] || data.banks[r[2]].name,
        bank: data.banks[r[2]].name,
        address: r[7],
        city: r[8],
        st: abbr,
        county: data.areas.county?.get(county)?.name || null,
        deposits: r[3],
        main: !!(r[5] & 2),
        limited: !!(r[5] & 1),
        established: extra ? extra.established[areaRows.at[j]] ?? null : undefined,
        excluded: !!excludedOffices?.has(`${r[2]}:${r[3]}:${county}`),
      });
    });
    return out;
  }, [profileEntity, data, current, entity, dotStates, areaRows, branchSets, officeSets, areaOf, excludedOffices]);

  // ── Tools: merger screen and radius markets ──────────────────────────

  // Opening a tool closes any profile. The merger screen works on holding
  // companies unless banks are chosen once it's open; the radius tool shows
  // branches.
  const openTool = (tool) => {
    if (tool === params.tool) return;
    if (tool === 'merger') {
      const patch = params.by === 'hc' || !dataReady ? {} : entityPatch('hc');
      update({ ...patch, tool, view: null, branches: params.sel.length ? true : params.branches }, { push: true });
    } else if (tool === 'radius') update({ tool, view: null, branches: true }, { push: true });
    else update({ tool: null, at: null }, { push: true });
  };
  useEffect(() => { if (params.tool === 'merger') setSearchWanted(true); }, [params.tool]);

  // The radius tool's point: a click on the map becomes latitude and
  // longitude by a linear fit to the nearest offices (their places are known
  // on the map and on the globe); the link keeps the point
  const officesOf = useCallback(async (codes) => {
    const out = [];
    await Promise.all(codes.map(async (st) => {
      const abbr = areaOf('state', st)?.abbr;
      if (!abbr) return;
      const [b, o] = await Promise.all([loadBranches(data.year, abbr), loadOffices(data.year, abbr)]);
      b.rows.forEach((r, k) => out.push({ st, abbr, r, lat: o.lat[k], lon: o.lon[k] }));
    }));
    return out;
  }, [data, areaOf]);
  // States whose outline's box holds a box in frame units
  const statesNear = useCallback((x0, y0, x1, y1) => {
    const out = [];
    for (const [code, sh] of stateGeo?.states || []) {
      const [[a0, b0], [a1, b1]] = sh.bounds;
      if (a0 <= x1 && a1 >= x0 && b0 <= y1 && b1 >= y0 && areaOf('state', code)) out.push(code);
    }
    return out;
  }, [stateGeo, areaOf]);
  // A click's files can arrive after the user has moved on: only the
  // latest click, with the tool still open on this page, places the point
  const pointClick = useRef(0);
  const toolNow = useRef(params.tool);
  toolNow.current = params.tool;
  useEffect(() => () => { pointClick.current = -1; }, []);
  const onMapPoint = useCallback(async (fx, fy) => {
    if (!data || !stateGeo) return;
    const near = statesNear(fx - 2, fy - 2, fx + 2, fy + 2);
    if (!near.length) { flash('Click inside a state or territory to place the point'); return; }
    const seq = ++pointClick.current;
    const offices = await officesOf(near).catch(() => []);
    if (seq !== pointClick.current || toolNow.current !== 'radius') return;
    const pts = nearest(offices, (o) => (o.r[0] - fx) ** 2 + (o.r[1] - fy) ** 2, 12);
    const fit = fitAffine(pts.map((o) => ({ x: o.r[0], y: o.r[1], u: o.lat, v: o.lon })));
    if (!fit) { flash('There are no offices near enough to place a point there'); return; }
    const [lat, lon] = fit(fx, fy);
    update({ at: formatPoint(pts[0].st, lat, lon), branches: true }, { push: true });
  }, [data, stateGeo, statesNear, officesOf, update, flash]);

  useEffect(() => {
    if (!radiusKey || !stateGeo) return undefined;
    let live = true;
    (async () => {
      // Where the point is on the map, and how far the radius reaches there
      const home = await officesOf([point.st]);
      const near = nearest(home, (o) => miles(point.lat, point.lon, o.lat, o.lon), 12);
      const toFrame = fitAffine(near.map((o) => ({ x: o.lat, y: o.lon, u: o.r[0], v: o.r[1] })));
      if (!toFrame) { if (live) setRadius({ key: radiusKey, error: true }); return; }
      const [cx, cy] = toFrame(point.lat, point.lon);
      const dLat = params.r / 69.0;
      const dLon = params.r / (69.17 * Math.cos((point.lat * Math.PI) / 180));
      const [nx, ny] = toFrame(point.lat + dLat, point.lon);
      const [ex, ey] = toFrame(point.lat, point.lon + dLon);
      const r = (Math.hypot(nx - cx, ny - cy) + Math.hypot(ex - cx, ey - cy)) / 2;
      // Every office within the radius, in this state or a neighbor
      const states = [...new Set([point.st, ...statesNear(cx - r * 1.2, cy - r * 1.2, cx + r * 1.2, cy + r * 1.2)])];
      const all = await officesOf(states);
      const inside = all.filter((o) => miles(point.lat, point.lon, o.lat, o.lon) <= params.r);
      const closest = near[0];
      if (live) {
        setRadius({
          key: radiusKey,
          circle: { cx, cy, r },
          inside,
          place: closest ? (data.areas.county?.get(`${closest.st}${String(closest.r[4]).padStart(3, '0')}`)?.name || areaOf('state', closest.st)?.name) : null,
        });
      }
    })().catch(() => { if (live) setRadius({ key: radiusKey, error: true }); });
    return () => { live = false; };
  }, [radiusKey, stateGeo, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // The radius market's ranking, at the level ranked, without any offices
  // left out as concentrations
  const radiusMarket = useMemo(() => {
    if (!radiusNow?.inside || !data) return null;
    const byBank = new Map();
    for (const o of radiusNow.inside) {
      const r = o.r;
      if (excludedOffices?.has(`${r[2]}:${r[3]}:${o.st}${String(r[4]).padStart(3, '0')}`)) continue;
      const cur = byBank.get(r[2]) || [0, 0];
      cur[0] += r[3];
      cur[1] += 1;
      byBank.set(r[2], cur);
    }
    const bankFlat = [...byBank.entries()].sort((x, y) => y[1][0] - x[1][0] || x[0] - y[0]).flatMap(([b, [d, n]]) => [b, d, n]);
    const flat = entity === 'bank' ? bankFlat : rollUp(bankFlat, data.parentOf);
    const s = summarize(flat);
    const rows = [];
    for (let i = 0; i < flat.length; i += 3) {
      if (match && !match[flat[i]]) continue;
      const e = entities[flat[i]];
      rows.push({
        id: e.id, rank: i / 3 + 1, name: e.name, city: e.city, st: e.st, banks: e.banks,
        share: s.deposits > 0 ? flat[i + 1] / s.deposits : 0, deposits: flat[i + 1], branches: flat[i + 2], totalDeposits: e.deposits,
      });
    }
    return { rows, deposits: s.deposits, offices: s.branches, n: s.count, hhi: s.hhi };
  }, [radiusNow, data, entity, entities, excludedOffices, match]);

  const pickMarket = (row) => {
    if (row.level !== geo) update({ geo: row.level, area: row.key, view: null }, { push: true });
    else update({ area: row.key, view: null }, { push: true });
    revealMap();
  };

  // ── Search ───────────────────────────────────────────────────────────

  // The search index is only built once someone uses the search box
  const searchPlaces = useMemo(() => {
    if (!data || !searchWanted) return [];
    const out = [];
    const add = (level, a, kind) => out.push({
      type: level, id: a.key, key: a.key, level, name: a.name,
      meta: `${kind} · ${formatThousands(a.deposits)}`, weight: a.deposits,
    });
    for (const a of data.areas.state.values()) add('state', a, 'State');
    for (const a of data.areas.msa?.values() || []) add('msa', a, a.nonMetro ? 'Non-metro' : 'Metro area');
    for (const a of data.areas.county?.values() || []) add('county', a, 'County');
    return out;
  }, [data, tick, searchWanted]); // eslint-disable-line react-hooks/exhaustive-deps

  // Companies listed on BankSift are found by ticker too: as holding
  // companies, the company; as banks, its largest bank
  const searchInstitutions = useMemo(() => {
    if (!searchWanted || !entities || !data) return [];
    const byCompany = tickersByCompany();
    const secNames = secNamesByCompany();
    const tickersOf = (e) => {
      if (entity === 'parent') return byCompany.get(e.id);
      const p = data.parents[e.parent];
      return p && p.children[0] === e.i ? byCompany.get(p.id) : undefined;
    };
    return entities.map((e) => ({
      type: 'inst', id: e.id, name: e.name, tickers: tickersOf(e),
      // (a filer the FDIC reports under another name is found by its own)
      aliases: entity === 'parent' && secNames.has(e.id) ? [secNames.get(e.id)] : undefined,
      meta: `${[e.city, e.st].filter(Boolean).join(', ')} · ${formatThousands(e.deposits)}`,
      weight: e.deposits,
    }));
  }, [entities, entity, data, searchWanted]);

  const onSearchPick = (r) => {
    focusAfter.current = { want: 'panel', at: Date.now() };
    if (r.type === 'inst') openInstitution(r.id);
    else if (r.level === 'state') update({ area: r.key, view: null }, { push: true });
    else update({ geo: r.level, area: r.key, view: null }, { push: true });
  };

  // ── Render ───────────────────────────────────────────────────────────

  const yearInfo = index?.years.find((y) => y.year === params.year);
  const asOf = longDate(data?.asOf || yearInfo?.asOf);
  const entityLabel = entity === 'bank' ? 'Bank' : 'Holding company';
  const loading = !data || !stateGeo;

  // Where keyboard focus goes as the panel changes: to a profile's heading
  // when one opens; back to its row (or the ranking's heading) after the
  // profile's own Back; to the ranking's heading after a search pick. Never
  // on the page's first load, and not for other changes (Reset, removing an
  // institution, switching banks and holding companies).
  const focusAfter = useRef(null);
  const prevView = useRef(params.view);
  useEffect(() => {
    const was = prevView.current;
    prevView.current = params.view;
    const panel = panelRef.current;
    // A request is good for a moment: one whose change never came (a pick
    // the lock refused, say) mustn't move focus on some later change
    const want = focusAfter.current && Date.now() - focusAfter.current.at < 2000 ? focusAfter.current.want : null;
    focusAfter.current = null;
    if (!panel || loading) return;
    let el = null;
    let scroll = false;
    if (params.view && !was) {
      el = panel.querySelector('.dm-profile .dm-title');
    } else if (!params.view && was && want === 'row') {
      const row = [...panel.querySelectorAll('.dm-table tr[data-id]')].find((tr) => tr.dataset.id === was);
      el = row?.querySelector('.dm-name') || panel.querySelector('.dm-market .dm-title');
      scroll = !!row;
    } else if (want === 'panel') {
      el = panel.querySelector(params.view ? '.dm-profile .dm-title' : '.dm-market .dm-title');
    }
    el?.focus({ preventScroll: !scroll });
  }, [params.view, params.area?.key, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const crumbs = [];
  if (data) {
    crumbs.push({ key: 'us', label: 'United States', area: null });
    if (ctxState) crumbs.push({ key: ctxState.key, label: ctxState.name, area: ctxState.key });
    if (current && current.level !== 'us' && current.level !== 'state') crumbs.push({ key: current.key, label: current.name, area: current.key });
  }

  const summary = current ? current[entity] : null;
  const conc = summary ? concentrationNote(summary.hhi) : null;
  const parentForShare = current?.level === 'county' ? ctxState : (current?.level !== 'us' ? data?.us : null);

  const busy = loading
    || (geo !== 'state' && drawnLevel !== geo)
    || (params.area && area?.pending)
    || (selSlots.length > 0 && !footprint);

  const selNames = selSlots.map((sl) => sl.e.name).join(', ');
  const shadedBy = !selSlots.length ? lowerFirst(METRICS[params.metric].legend)
    : selSlots.length === 1 ? `${selNames} share of deposits` : `combined share of deposits of ${selNames}`;
  const mapLabel = current
    ? `Map of ${LEVEL_PLURAL[geo].toLowerCase()}${theme.ramp ? ` shaded by ${shadedBy}` : ', unshaded'}, showing ${current.name}`
    : 'Deposit market share map';

  const showProfile = !!profileEntity;
  // The selected institutions' combined position in the market on screen
  const selHere = selSlots.length && current && current.level !== 'us' && current.level === geo
    ? footprint?.get(current.code) || null : null;
  const childCount = marketRows?.length;
  const csvBase = `${slug(current?.name || 'us')}-${params.year}-${params.by}`;

  const ruleWords = describeRule(rawData?.excludeRule);

  // ── Share and export ─────────────────────────────────────────────────

  const mapRef = useRef(null);
  const [exporting, setExporting] = useState(null); // 'png' | 'print' | null
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef(null);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);

  // Every setting is in the link, so the link is the view
  const copyLink = async () => {
    const ok = await copyText(window.location.href);
    if (!ok) { flash('Couldn’t copy the link. Copy it from the address bar instead.'); return; }
    setCopied(true);
    flash('Link copied');
    clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), 2200);
  };

  // What the picture and the printout say about the view
  const viewName = current?.name || 'United States';
  const shadingText = !theme.ramp ? 'Unshaded'
    : merger ? `Shaded by the change in HHI if ${mergerPair[0].e.name} and ${mergerPair[1].e.name} combined`
    : !selSlots.length && match ? `Shaded by the share held by ${filterLabel}`
    : !selSlots.length ? `Shaded by ${lowerFirst(METRICS[params.metric].legend)}`
      : selSlots.length === 1 ? `Shaded by ${selSlots[0].e.name}’s share of deposits` : 'Shaded by the selected institutions’ combined share of deposits';
  const viewText = [
    shadingText,
    `${LEVEL_PLURAL[geo]}`,
    entity === 'bank' ? 'Banks' : 'Holding companies',
    match ? `Only ${filterLabel}` : null,
    dots ? 'Branch offices shown' : null,
    data?.excluding ? 'Single-office deposit concentrations left out' : null,
  ].filter(Boolean).join(' · ');
  const sourceText = `Source: FDIC Summary of Deposits${asOf ? `, as of ${asOf}` : ''}. FDIC-insured banks and savings institutions only.`;
  const legendItems = () => {
    const items = [];
    if (shading.ramp) {
      const title = merger ? 'Change in HHI if combined' : !selSlots.length ? (match ? `Share held by ${filterLabel}` : METRICS[params.metric].legend)
        : selSlots.length === 1 ? 'Share of deposits' : 'Combined share of deposits';
      items.push({ scale: { title, ramp: shading.ramp, ticks: shading.breaks.map((b) => shading.format(b)) } });
    }
    for (const sl of selSlots) items.push({ marker: sl, label: sl.e.name });
    if (shading.ramp) items.push({ swatch: theme.noData, outline: true, label: selSlots.length ? 'No offices' : 'No FDIC-insured offices' });
    if (shading.ramp && drawnLevel === 'msa' && !selSlots.length) items.push({ swatch: theme.nonMetro, outline: true, label: 'Outside metro areas' });
    if (dots && !dots.selecting && dots.classCounts) {
      colorScheme.classes.forEach((c, k) => { if (dots.classCounts[k]) items.push({ dot: CLASS_COLORS[k], label: c.label }); });
    } else if (dots && !dots.selecting) items.push({ dot: theme.dot, label: match ? `Branch office (${filterLabel})` : 'Branch office' });
    if (dots?.selecting && params.others && dots.othersAvailable) items.push({ dot: theme.dotOther, label: 'Other institutions’ branches' });
    return items;
  };
  // A tool's results, for the picture and the printout: the merger screen's
  // markets as its panel lists them, or the radius market's ranking
  const toolReport = (() => {
    if (merger && mergerPair.length === 2) {
      const lv = MERGER_LEVELS.find((l) => l.key === mergerLevel);
      const list = mergerRows(merger, mergerLevel, data.areas, mergerFlagged);
      if (!list) return null;
      const rows = sortRows(list, mergerSort.key, mergerSort.dir);
      const hhi = (v) => formatCount(Math.round(v));
      return {
        title: `Merger screen · ${mergerPair[0].e.name} and ${mergerPair[1].e.name}`,
        heading: `${mergerFlagged ? `${lv.label} above the 2023 screen` : `${lv.label} where both have offices`} (${formatCount(rows.length)})`,
        cols: [{ label: lv.single }, { label: 'Combined', num: true }, { label: 'HHI now', num: true }, { label: 'After', num: true },
          { label: 'Change', num: true }, { label: 'Screens', num: true }],
        rows: rows.map((r) => [r.name, formatShare(r.share), hhi(r.pre), hhi(r.post), `+${hhi(r.delta)}`,
          [r.guidelines && '2023', r.bank && 'Bank'].filter(Boolean).join(' · ') || '–']),
        empty: rows.length ? null : `${mergerPair[0].e.name} and ${mergerPair[1].e.name} have no offices in the same ${lv.one}.`,
        note: 'A market is flagged when the combined institution would leave HHI above 1,800 and raise it by more than 100 '
          + '(2023 Merger Guidelines) or 200 (the traditional bank screen). Regulators apply these to Federal Reserve banking '
          + 'markets, which this map doesn’t use, so a flag here is a screen, not a finding.',
      };
    }
    if (params.tool === 'radius' && radiusMarket && radiusNow?.place) {
      const m = radiusMarket;
      return {
        title: `Within ${params.r} miles of a point in ${radiusNow.place}`,
        heading: `${entity === 'bank' ? 'Banks' : 'Holding companies'} with offices within ${params.r} miles, by deposits there`,
        stats: [
          ['Deposits', formatThousands(m.deposits)], ['Offices', formatCount(m.offices)],
          [entity === 'bank' ? 'Banks' : 'Holding companies', formatCount(m.n)],
          ['HHI', m.hhi == null ? '–' : formatCount(Math.round(m.hhi)), concentrationNote(m.hhi)],
        ],
        cols: [{ label: '#', num: true }, { label: entityLabel }, { label: 'Share', num: true }, { label: 'Deposits here', num: true }, { label: 'Offices', num: true }],
        rows: m.rows.map((r) => [String(r.rank), r.name, formatShare(r.share), formatThousands(r.deposits), formatCount(r.branches)]),
        empty: m.rows.length ? null : `No FDIC-insured offices within ${params.r} miles.`,
        note: `Counts every office whose location is within ${params.r} miles in a straight line, across county and state lines`
          + `${data?.excluding ? ', except single-office deposit concentrations, which are left out' : ''}. Shares are of the deposits held in those offices.`,
      };
    }
    return null;
  })();

  // The download: framed with title and source, 2x. The printout's: map and
  // legend only (the page has the rest), narrower and sharper, so the
  // legend prints at a readable size.
  const mapPicture = async (framed) => {
    const size = framed ? { mapWidth: EXPORT_MAP_WIDTH, scale: 2 } : { mapWidth: 600, scale: 4 };
    const shot = await mapRef.current.toImage(size.mapWidth * size.scale);
    return composeMapImage(shot, framed
      ? {
        ...size,
        title: toolReport?.title || `Deposit market share · ${viewName}`,
        subtitle: viewText,
        legend: legendItems(),
        // A tool's results under the map: its first rows (the printout has more)
        table: toolReport ? { ...toolReport, rows: toolReport.rows.slice(0, PNG_ROWS), more: Math.max(0, toolReport.rows.length - PNG_ROWS) } : null,
        source: sourceText,
        site: 'banksift.org',
      }
      : { ...size, legend: legendItems() });
  };

  const downloadImage = async () => {
    if (exporting || !mapRef.current || loading) return;
    setExporting('png');
    try {
      const canvas = await mapPicture(true);
      await downloadCanvas(canvas, `deposit-market-share-${slug(viewName)}-${params.year || ''}.png`);
    } catch (e) {
      console.error('Map image failed', e);
      flash('The map image couldn’t be made. Try again.');
    } finally {
      setExporting(null);
    }
  };

  // Print: the map as a picture in a print layout (see .dm-print), then the
  // browser's print dialog, where it can also be saved as a PDF
  const [printImage, setPrintImage] = useState(null);
  useEffect(() => () => { if (printImage) URL.revokeObjectURL(printImage); }, [printImage]);
  // A picture is good for the print it was made for: a later print from the
  // browser's menu shows the note instead of an old view's map
  useEffect(() => {
    const done = () => setPrintImage(null);
    window.addEventListener('afterprint', done);
    return () => window.removeEventListener('afterprint', done);
  }, []);
  const printReport = async () => {
    if (exporting || loading) return;
    setExporting('print');
    try {
      const canvas = await mapPicture(false);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      const url = blob ? URL.createObjectURL(blob) : null;
      setPrintImage(url);
      // Once the layout holds the new picture
      await new Promise((resolve) => { requestAnimationFrame(() => setTimeout(resolve, 0)); });
      const img = document.querySelector('.dm-print-map img');
      if (img) await img.decode().catch(() => {});
    } catch (e) {
      console.error('Map image failed', e);
      setPrintImage(null);
    } finally {
      setExporting(null);
    }
    window.print();
  };
  // Ctrl/⌘+P prints the same layout, with the map's picture
  const printRef = useRef(printReport);
  printRef.current = printReport;
  const canPrintRef = useRef(false);
  canPrintRef.current = !exporting && !loading;
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'p' || e.key === 'P')) {
        // While the map loads or a picture is being made, the browser prints as usual
        if (!canPrintRef.current) return;
        e.preventDefault();
        printRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The printout's ranking: the top 25, then any selected institution below them
  const PRINT_TOP = 25;
  const printRows = useMemo(() => {
    if (!tableRows) return null;
    const top = tableRows.slice(0, PRINT_TOP);
    const more = tableRows.slice(PRINT_TOP).filter((r) => selColor.has(r.id));
    return { top, more };
  }, [tableRows, selColor]);

  return (
    <div className={`dm-page dm-shade-${params.shade}`}>
      <SEO
        title="Deposit Market Share Map by State, Metro Area and County"
        description="Interactive map of bank deposit market share from the FDIC Summary of Deposits. Rank banks and holding companies by deposits, share and offices in every state, metro area, county and U.S. territory."
        canonical="/deposit-market-share"
      />

      <div className="dm-app">
      <header className="dm-header">
        <div className="dm-heading">
          <h1>Deposit Market Share</h1>
          <p>FDIC Summary of Deposits{asOf ? ` · as of ${asOf}` : ''}</p>
          <p className="dm-scope">FDIC-insured banks and savings institutions only</p>
        </div>
        <div className="dm-controls">
          <label className="dm-year">
            <span>Year</span>
            <select
              value={params.year || ''}
              onChange={(e) => update({ year: Number(e.target.value) })}
              disabled={!index || index.years.length < 2}
              aria-label="Survey year"
            >
              {(index?.years || []).map((y) => <option key={y.year} value={y.year}>{y.year}</option>)}
            </select>
          </label>
          <Segmented label="Rank institutions as" options={ENTITY_OPTIONS} value={params.by} onChange={changeEntity} />
          <Segmented label="Market level" options={GEO_OPTIONS} value={geo} onChange={changeGeo} />
          <Toggle
            label="Branches"
            pressed={params.branches}
            onChange={(on) => update({ branches: on })}
            title={params.branches ? 'Hide branch locations' : 'Show branch locations'}
          />
          <label className="dm-year dm-shade" title="How markets are shaded: blue, grayscale (markers differ by shape), or not at all">
            <span>Shading</span>
            <select value={params.shade} onChange={(e) => update({ shade: e.target.value })}>
              {SHADING_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
          <div className="dm-find">
          <SearchBox
            key={`search-${resetKey}`}
            places={searchPlaces}
            institutions={searchInstitutions}
            institutionLabel={entity === 'bank' ? 'Banks' : 'Holding companies'}
            onPick={onSearchPick}
            onOpen={() => setSearchWanted(true)}
          />
          <button
            type="button"
            className="dm-reset"
            onClick={resetAll}
            disabled={isDefault}
            title={isDefault ? 'The map is at its defaults' : 'Reset the map to its defaults: the whole country, no institutions selected, default settings'}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8a4.5 4.5 0 1 0 1.4-3.3M3.5 2.5v2.6h2.6" /></svg>
            Reset
          </button>
          </div>
          <ShareMenu
            onCopy={copyLink}
            onDownload={downloadImage}
            onPrint={printReport}
            copied={copied}
            busy={exporting}
          />
        </div>
      </header>

      {error && (
        <div className="dm-error" role="alert">
          <p>The deposit data didn’t load ({error}).</p>
          <button type="button" onClick={() => window.location.reload()}>Try again</button>
        </div>
      )}

      <div className="dm-body">
        <div className="dm-map-col" ref={mapColRef}>
          <div className="dm-map-frame">
            {stateGeo ? (
              <MapView
                ref={mapRef}
                frame={stateGeo.frame}
                insets={stateGeo.insets}
                shapes={levelShapes}
                shapeByKey={shapeByKey}
                fills={shading.fills}
                muted={theme.noData}
                nation={stateGeo.nation}
                innerBorders={drawnLevel === 'county' ? countyGeo?.countyBorders : drawnLevel === 'msa' ? metro?.borders : null}
                stateBorders={stateGeo.stateBorders}
                selected={selectedShape?.d || null}
                spotlight={spotShape?.d || null}
                target={target}
                dots={dots}
                labels={labels}
                tooltipFor={tooltipFor}
                dotTooltip={dotTooltip}
                onAreaClick={selectKey}
                onDotClick={onDotClick}
                resetKey={resetKey}
                onBackgroundClick={goUp}
                busy={busy}
                ariaLabel={mapLabel}
                mode={drawnLevel}
                onDotsLive={setDotsLive}
                pickPoint={params.tool === 'radius'}
                onMapPoint={onMapPoint}
                circle={radiusCircle}
                describeArea={describeArea}
              >
                {current && current.level !== 'us' && (
                  <button type="button" className="dm-up" onClick={goUp}>
                    <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M7.5 2.5L4 6l3.5 3.5" /></svg>
                    {current.level === 'state' ? 'United States' : ctxState?.name || 'Back'}
                  </button>
                )}
                <div className={`dm-hint dm-notice${notice ? ' is-on' : ''}`} role="status" aria-live="polite">{notice}</div>
                {profileCue && params.view && (
                  <button type="button" className="dm-cue" onClick={showProfileBelow}>
                    View profile
                    <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2.5v7M3 6.5l3 3 3-3" /></svg>
                  </button>
                )}
              </MapView>
            ) : (
              <div className="dm-map dm-map-loading">
                <div className="dm-loading-note">Loading map…</div>
              </div>
            )}
          </div>
          {/* The lock shows wherever a click could change the selection: with
              branches on the map, or with a selection to keep */}
          <Legend
            title={METRICS[params.metric].legend}
            ramp={shading.ramp}
            breaks={shading.breaks}
            format={shading.format}
            metric={params.metric}
            onMetric={(m) => update({ metric: m })}
            selection={selSlots.map((sl) => ({ id: sl.e.id, name: sl.e.name, marker: sl }))}
            onRemove={removeSelected}
            onClearSelection={clearSelected}
            onPickColor={setColor}
            onPickShape={setShape}
            shade={params.shade}
            theme={theme}
            showNonMetro={drawnLevel === 'msa'}
            dotKeys={!dots ? null : !dots.selecting
              ? (dots.classCounts
                ? colorScheme.classes.map((c, k) => (dots.classCounts[k] ? { color: CLASS_COLORS[k], label: c.short || c.label } : null)).filter(Boolean)
                : [{ color: theme.dot, label: match ? `Branch (${filterLabel})` : 'Branch' }])
              : selSlots.length === 1 && dots.ownLayers[0] ? [{ marker: selSlots[0], label: 'Its branches' }] : []}
            groupTitle={match ? `Share held by ${filterLabel}` : null}
            selectionTitle={merger ? 'Change in HHI if the two combined' : null}
            colorBy={dots && !dots.selecting ? {
              value: params.color,
              options: Object.entries(SCHEMES).map(([value, sc]) => ({ value, label: sc.label })),
              onChange: (v) => update({ color: v }),
            } : null}
            excluding={!!data?.excluding}
            othersToggle={dots?.othersAvailable
              ? { on: params.others, color: theme.dotOther, onChange: (on) => update({ others: on }) }
              : null}
            lockToggle={dots || selSlots.length ? { on: params.locked, onChange: setLocked } : null}
            hint={dots?.interactiveFrom && !dotsLive ? 'Zoom in to explore branches' : null}
          />
        </div>

        <aside className="dm-panel" ref={panelRef} key={`panel-${resetKey}`}>
          <p className="dm-visually-hidden" aria-live="polite">
            {current ? `Showing ${current.name}${selSlots.length ? `, with ${selNames} highlighted` : ''}` : ''}
          </p>
          {loading && <div className="dm-panel-loading">Loading the {params.year || ''} Summary of Deposits…</div>}

          {!loading && !showProfile && (
            <div className="dm-toolbar">
              <Segmented
                label="Panel"
                options={[
                  { value: '', label: 'Market ranking', short: 'Ranking' },
                  { value: 'merger', label: 'Merger screen', short: 'Merger' },
                  { value: 'radius', label: 'Radius market', short: 'Radius' },
                ]}
                value={params.tool || ''}
                onChange={(v) => openTool(v || null)}
              />
            </div>
          )}

          {!loading && !showProfile && params.tool === 'merger' && (
            <MergerPanel
              pair={[mergerPair[0] || null, mergerPair[1] || null]}
              extra={Math.max(0, selSlots.length - 2)}
              result={merger}
              areas={data.areas}
              entity={entity}
              institutions={searchInstitutions}
              onAdd={(id) => {
                const added = withAdded(params, id);
                if (params.sel.includes(id)) flash('That institution is already one of the two');
                else if (params.locked) flash(LOCKED_NOTE);
                else if (!added) flash(FULL_NOTE);
                else update(added, { push: true });
              }}
              onRemove={removeSelected}
              onPickMarket={pickMarket}
              onClose={() => openTool(null)}
              year={params.year}
              asOf={asOf}
              csvBase={`${params.year}-${params.by}`}
              levelsLoading={mergerLoading}
              view={{ level: mergerLevel, flaggedOnly: mergerFlagged, sort: mergerSort }}
              setLevel={setMergerLevel}
              setFlaggedOnly={setMergerFlagged}
              onSort={onMergerSort}
            />
          )}

          {!loading && !showProfile && params.tool === 'radius' && (
            <RadiusPanel
              radius={params.r}
              onRadius={(r) => update({ r })}
              point={point}
              result={radiusNow && radiusMarket ? { ...radiusMarket, place: radiusNow.place } : null}
              status={radiusNow?.error ? 'error' : null}
              onClose={() => openTool(null)}
              entity={entity}
              excluding={!!data?.excluding}
              tableProps={{
                rows: radiusMarket?.rows || [],
                entityLabel,
                isUs: false,
                selection: selColor,
                canAdd: selSlots.length < MAX_SELECTED,
                maxSelected: MAX_SELECTED,
                onToggle: toggleSelected,
                onFocus: openInstitution,
                resetOn: radiusKey,
                locked: params.locked,
                onLock: setLocked,
                csvName: `radius-${params.r}mi-${slug(radiusNow?.place || 'point')}-${params.year}-${params.by}`,
                emptyText: match ? `No ${filterLabel} have offices within ${params.r} miles.` : 'No offices within this radius.',
                excluding: false,
              }}
            />
          )}

          {!loading && showProfile && (
            <InstitutionProfile
              inst={profileEntity}
              entity={entity}
              year={params.year}
              nationalRank={usRanking ? usRanking.get(profileEntity.id) || null : profileEntity.i + 1}
              nationalCount={usRanking ? usRanking.size : entities.length}
              excluded={profileEntity.excluded || null}
              offices={profileOffices}
              marketName={current?.name}
              isUs={current?.level === 'us'}
              usDeposits={data.us.deposits}
              markets={profileMarkets}
              levelLabel={LEVEL_LABEL[geo]}
              levelPlural={LEVEL_PLURAL[geo]}
              banks={entity === 'parent' ? profileEntity.children.map((i) => data.banks[i]) : null}
              onPickMarket={pickMarket}
              onBack={() => {
                focusAfter.current = { want: 'row', at: Date.now() };
                update({ view: null }, { push: true });
              }}
              backLabel={current ? `${current.name} ranking` : 'Market ranking'}
              onClear={params.locked ? null : () => removeSelected(profileEntity.id)}
              currentKey={current?.key}
            />
          )}

          {/* The ranking stays mounted under a profile, so its sort, filter
              and "Show all" are as they were on the way back */}
          {!loading && (
            <div className="dm-market" hidden={showProfile || !!params.tool}>
              {crumbs.length > 1 && (
                <Breadcrumbs crumbs={crumbs} onPick={(c) => update({ area: c.area, view: null }, { push: true })} />
              )}
              <h2 className="dm-title" tabIndex={-1}>
                {current ? current.name : (params.area ? 'Loading…' : 'United States')}
                {current?.excludedHere && <ExcludedMark text={excludedText(current.excludedHere, true)} />}
              </h2>
              <p className="dm-subtitle">
                {current?.level === 'msa' && !current.nonMetro ? 'Metropolitan statistical area · ' : ''}
                {current?.level === 'msa' && current.nonMetro ? 'Counties outside any metro area · ' : ''}
                {current?.level === 'us' ? 'All states, D.C. and territories · ' : ''}
                Ranked by {entity === 'bank' ? 'bank' : 'holding company'}
              </p>

              {current && summary && (
                <Stats items={[
                  {
                    label: 'Deposits',
                    value: formatThousands(current.deposits),
                    note: parentForShare ? `${formatShare(current.deposits / parentForShare.deposits)} of ${parentForShare.level === 'us' ? 'U.S.' : parentForShare.name}` : null,
                  },
                  { label: 'Offices', value: formatCount(current.branches) },
                  { label: entity === 'bank' ? 'Banks' : 'Holding cos.', value: formatCount(summary.n) },
                  { label: 'HHI', value: summary.hhi == null ? '–' : formatCount(summary.hhi), note: conc },
                ]} />
              )}

              {selSlots.length > 0 && (
                <div className="dm-focus-chip">
                  {selSlots.map((sl, k) => {
                    const m = selHere?.each[k];
                    return (
                      <div key={sl.e.id} className="dm-focus-row" style={{ '--sel': sl.color }}>
                        {selSlots.length > 1 ? (
                          <MarkerPicker
                            marker={sl}
                            shade={params.shade}
                            name={sl.e.name}
                            shapeUsedBy={new Map(selSlots.filter((o) => o !== sl).map((o) => [o.shapeKey, o.e.name]))}
                            colorUsedBy={new Map(selSlots.filter((o) => o !== sl).map((o) => [o.colorKey, o.e.name]))}
                            onPickShape={(key) => setShape(sl.e.id, key)}
                            onPickColor={(key) => setColor(sl.e.id, key)}
                          />
                        ) : <Marker marker={sl} className="dm-focus-marker" />}
                        <span className="dm-focus-name">
                          {selSlots.length === 1 && 'Map shows '}<strong>{sl.e.name}</strong>
                          {current && current.level !== 'us' && current.level === geo && footprint && (
                            m ? <> · {formatShare(m.share)} here</> : <> · no offices here</>
                          )}
                        </span>
                        <button type="button" className="dm-link-btn" onClick={() => update({ view: sl.e.id }, { push: true })}>Profile</button>
                        {!params.locked && (
                          <button type="button" className="dm-link-btn" onClick={() => removeSelected(sl.e.id)} aria-label={`Remove ${sl.e.name} from the map`}>
                            Remove
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {selSlots.length > 1 && (
                    <div className="dm-focus-row dm-focus-total">
                      <span>
                        Combined
                        {current && current.level !== 'us' && current.level === geo && footprint && (
                          selHere ? <> · <strong>{formatShare(selHere.share)}</strong> here</> : <> · no offices here</>
                        )}
                      </span>
                      {!params.locked && <button type="button" className="dm-link-btn" onClick={clearSelected}>Remove all</button>}
                    </div>
                  )}
                  {selSlots.length >= MAX_SELECTED && !params.locked && (
                    <div className="dm-focus-note">The map shows up to {MAX_SELECTED} at a time; remove one to add another.</div>
                  )}
                </div>
              )}

              <MarketOptions
                filter={params.only}
                onFilter={(v) => update({ only: v || null })}
                filterLabel={filterLabel}
                entity={entity}
                excl={params.excl}
                onExcl={(on) => update({ excl: on })}
                excluded={rawData?.excluded}
                rule={rawData?.excludeRule}
                usDeposits={rawData?.us.deposits}
                banks={rawData?.banks}
              />

              <div className="dm-tabs" role="tablist" aria-label="Panel view" onKeyDown={onTabKey}>
                <button
                  type="button"
                  role="tab"
                  id="dm-tab-inst"
                  aria-controls="dm-tabpanel"
                  aria-selected={tab === 'inst'}
                  tabIndex={tab === 'inst' ? 0 : -1}
                  className={tab === 'inst' ? 'is-active' : ''}
                  onClick={() => setTab('inst')}
                >
                  {entity === 'bank' ? 'Banks' : 'Holding companies'}
                  {tableRows && (
                    <span className="dm-tab-count">
                      {match ? `${formatCount(tableRows.length)} of ${formatCount(marketCount)}` : formatCount(tableRows.length)}
                    </span>
                  )}
                </button>
                {childLevel && (
                  <button
                    type="button"
                    role="tab"
                    id="dm-tab-markets"
                    aria-controls="dm-tabpanel"
                    aria-selected={tab === 'markets'}
                    tabIndex={tab === 'markets' ? 0 : -1}
                    className={tab === 'markets' ? 'is-active' : ''}
                    onClick={() => setTab('markets')}
                  >
                    {current?.level === 'county' ? `Counties in ${ctxState?.abbr || 'state'}` : LEVEL_PLURAL[childLevel]}
                    {childCount != null && <span className="dm-tab-count">{formatCount(childCount)}</span>}
                  </button>
                )}
              </div>

              <div role="tabpanel" id="dm-tabpanel" aria-labelledby={tab === 'markets' ? 'dm-tab-markets' : 'dm-tab-inst'}>
              {tab === 'inst' && (
                tableRows ? (
                  <InstitutionTable
                    rows={tableRows}
                    entityLabel={entityLabel}
                    isUs={current?.level === 'us'}
                    selection={selColor}
                    canAdd={selSlots.length < MAX_SELECTED}
                    maxSelected={MAX_SELECTED}
                    onToggle={toggleSelected}
                    onFocus={openInstitution}
                    resetOn={`${current?.key}:${params.by}:${params.year}`}
                    locked={params.locked}
                    onLock={setLocked}
                    csvName={`deposit-share-${csvBase}`}
                    emptyText={match ? `No ${filterLabel} have offices here.` : 'No offices reported here.'}
                    excluding={!!data?.excluding}
                  />
                ) : <p className="dm-empty">Loading…</p>
              )}
              {tab === 'markets' && childLevel && (
                <MarketsTable
                  rows={marketRows}
                  levelLabel={LEVEL_LABEL[childLevel]}
                  levelPlural={LEVEL_PLURAL[childLevel]}
                  parentLabel={current?.level === 'us' ? 'U.S.' : current?.level === 'msa' ? 'metro' : (ctxState?.abbr || 'state')}
                  onPick={pickMarket}
                  currentKey={current?.key}
                  csvName={`markets-${csvBase}`}
                  resetOn={`${current?.key}:${params.year}`}
                />
              )}
              </div>
            </div>
          )}
        </aside>
      </div>
      </div>

      <section className="dm-notes">
        <h2>About this map</h2>
        <div className="dm-notes-grid">
          <div>
            <h3>The data</h3>
            <p>
              Every FDIC-insured bank and savings institution reports the deposits held in each of its offices
              as of June 30 in the annual Summary of Deposits. The {params.year || ''} survey covers
              {yearInfo ? ` ${formatCount(yearInfo.branches)} offices of ${formatCount(yearInfo.banks)} institutions` : ' every insured office'} in the
              50 states, the District of Columbia, Puerto Rico, the U.S. Virgin Islands, Guam, the Northern Mariana
              Islands and the freely associated states. Dollar figures are as reported, in thousands, shown rounded.
            </p>
          </div>
          <div>
            <h3>How shares are measured</h3>
            <p>
              A market share is an institution’s deposits in a market’s offices divided by all deposits in that
              market’s offices. Deposits are booked to the office that holds the account, so an online bank or a
              bank that books accounts centrally shows its deposits where those offices sit. In the holding company
              view, banks owned by the same top-tier holding company are added together; banks without one count on
              their own.
            </p>
          </div>
          <div>
            <h3>Concentration</h3>
            <p>
              HHI is the Herfindahl-Hirschman index: the sum of squared percentage shares, from near 0 to 10,000
              for a single institution. Under the 2023 Merger Guidelines, markets above 1,800 are highly
              concentrated. Bank merger reviews use Federal Reserve banking markets and may weight thrift deposits
              differently, so treat these figures as a screen, not a regulatory finding.
            </p>
          </div>
          <div>
            <h3>Single-office deposit concentrations</h3>
            <p>
              Some banks book deposits gathered across the country in one office: online banks, card banks, brokerage
              sweep and trust banks, and the head offices of some large banks. The switch above the ranking can leave
              out {ruleWords.offices}{ruleWords.local}
              {rawData?.excluded?.length ? ` (${rawData.excluded.length} offices in ${params.year || ''})` : ''}. A
              bank that mostly serves its own area keeps its deposits there, however concentrated. An excluded office’s
              deposits and the office itself come out of every market it sits in, and shares, ranks and HHI are worked
              out again; the bank’s other offices still count. Institutions and markets it changes are marked.
            </p>
          </div>
          <div>
            <h3>Merger screen</h3>
            <p>
              The merger screen combines two institutions in every county, metro area and state where both have offices
              and shows how the HHI would change: combining shares of a% and b% raises it by 2 × a × b. A market is
              flagged when the HHI after would be above 1,800 and the rise more than 100 points, the thresholds of the
              2023 Merger Guidelines of the Justice Department and FTC, or more than 200 points, the screen bank
              regulators have long used. Regulators apply these screens to the Federal Reserve’s banking markets, which
              group counties by where people bank and commute and aren’t published in a form this map can use; they also
              weigh thrift deposits, competition from credit unions and nonbanks, and much else. So a flag here is an
              indicative screen of counties and metro areas, not a finding about any merger. Deposits follow the
              holding company or bank view and the exclusion switch.
            </p>
          </div>
          <div>
            <h3>Radius markets</h3>
            <p>
              The radius tool ranks the institutions with offices within 5, 10 or 25 miles in a straight line of a point
              you click, across county and state lines, using each office’s location as the FDIC reports it. Shares are
              of the deposits held in those offices.
            </p>
          </div>
          <div>
            <h3>Classes of institution</h3>
            <p>
              The ranking can list one class only: by charter (national banks, state banks that are or aren’t Federal
              Reserve members, savings institutions, U.S. branches of foreign banks), by total assets, by the FDIC’s
              specialization group, or de novo banks, as the Summary of Deposits records them. Branches can be colored
              by the same classes. A holding company is classed by its largest bank and sized by its banks’ combined
              assets.
            </p>
          </div>
          <div>
            <h3>Markets</h3>
            <p>
              Metro areas are the Census Bureau’s metropolitan statistical areas as the FDIC assigns them to each
              office; the rest of each state is grouped as its non-metro area. Counties follow 2023 Census
              boundaries, so Connecticut appears by planning region.
            </p>
          </div>
        </div>
      </section>

      {/* What prints (Print / Save as PDF, or Ctrl/⌘+P): the view as a
          report. Hidden on screen. */}
      {!loading && current && (
        <section className="dm-print" aria-hidden="true">
          <header className="dm-print-head">
            <div>
              <h1>{toolReport?.title || `Deposit market share · ${viewName}`}</h1>
              <p>{viewText}</p>
            </div>
            <p className="dm-print-date">
              FDIC Summary of Deposits{asOf ? <><br />as of {asOf}</> : null}
            </p>
          </header>
          <div className="dm-print-map">
            {printImage
              ? <img src={printImage} alt={`Map: ${mapLabel}`} />
              : <p>To include the map, print with the page’s Print / Save as PDF button.</p>}
          </div>
          {toolReport && (
            <>
              {toolReport.stats && (
                <dl className="dm-print-stats">
                  {toolReport.stats.map(([label, value, note]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                      {note && <dd className="dm-print-note">{note}</dd>}
                    </div>
                  ))}
                </dl>
              )}
              <h2>{toolReport.heading}</h2>
              {toolReport.empty ? <p className="dm-print-note">{toolReport.empty}</p> : (
                <table className="dm-print-table">
                  <thead>
                    <tr>{toolReport.cols.map((c) => <th key={c.label} className={c.num ? 'is-num' : undefined}>{c.label}</th>)}</tr>
                  </thead>
                  <tbody>
                    {toolReport.rows.slice(0, PRINT_TOOL_ROWS).map((r, i) => (
                      // eslint-disable-next-line react/no-array-index-key
                      <tr key={i}>{r.map((v, j) => <td key={j} className={toolReport.cols[j].num ? 'is-num' : undefined}>{v}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              )}
              {toolReport.rows.length > PRINT_TOOL_ROWS && (
                <p className="dm-print-note">
                  The first {formatCount(PRINT_TOOL_ROWS)} of {formatCount(toolReport.rows.length)}; the panel’s CSV download has them all.
                </p>
              )}
              <p className="dm-print-note">{toolReport.note}</p>
            </>
          )}
          {!toolReport && summary && (
            <dl className="dm-print-stats">
              <div>
                <dt>Deposits</dt>
                <dd>{formatThousands(current.deposits)}</dd>
                {parentForShare && <dd className="dm-print-note">{formatShare(current.deposits / parentForShare.deposits)} of {parentForShare.level === 'us' ? 'U.S.' : parentForShare.name}</dd>}
              </div>
              <div><dt>Offices</dt><dd>{formatCount(current.branches)}</dd></div>
              <div><dt>{entity === 'bank' ? 'Banks' : 'Holding companies'}</dt><dd>{formatCount(summary.n)}</dd></div>
              <div>
                <dt>HHI</dt>
                <dd>{summary.hhi == null ? '–' : formatCount(summary.hhi)}</dd>
                {conc && <dd className="dm-print-note">{conc}</dd>}
              </div>
            </dl>
          )}
          {!toolReport && printRows && (
            <>
              <h2>
                {printRows.top.length < tableRows.length ? `Largest ${printRows.top.length} ` : ''}
                {entity === 'bank' ? 'banks' : 'holding companies'} by deposits{current.level === 'us' ? '' : ` in ${current.name}`}
              </h2>
              <table className="dm-print-table">
                <thead>
                  <tr>
                    <th className="is-num">#</th>
                    <th>{entityLabel}</th>
                    <th className="is-num">Share</th>
                    <th className="is-num">{current.level === 'us' ? 'Deposits' : 'Deposits here'}</th>
                    <th className="is-num">Offices</th>
                  </tr>
                </thead>
                <tbody>
                  {[...printRows.top, ...(printRows.more.length ? [null] : []), ...printRows.more].map((r, i) => (r ? (
                    <tr key={r.id} className={selColor.has(r.id) ? 'is-selected' : ''}>
                      <td className="is-num">{r.rank}</td>
                      <td>
                        {r.name}
                        {(r.city || r.st) && <span className="dm-print-place">{[r.city, r.st].filter(Boolean).join(', ')}</span>}
                      </td>
                      <td className="is-num">{formatShare(r.share)}</td>
                      <td className="is-num">{formatThousands(r.deposits)}</td>
                      <td className="is-num">{formatCount(r.branches)}</td>
                    </tr>
                  ) : (
                    <tr key={`gap-${i}`} className="dm-print-gap"><td colSpan={5}>…</td></tr>
                  )))}
                </tbody>
              </table>
              {selSlots.length > 0 && <p className="dm-print-note">Selected institutions are in bold.</p>}
            </>
          )}
          <div className="dm-print-notes">
            <h2>Notes</h2>
            <p>
              A market share is an institution’s deposits in a market’s offices divided by all deposits in that
              market’s offices, as reported to the FDIC for June 30. Deposits are booked to the office that holds the
              account, so a bank that books accounts centrally shows them where those offices sit. In the holding
              company view, banks owned by the same top-tier holding company are added together.
            </p>
            <p>
              HHI is the Herfindahl-Hirschman index, the sum of squared percentage shares (10,000 for a single
              institution); above 1,800 a market is highly concentrated under the 2023 Merger Guidelines. It is a
              general measure of concentration here, not a regulatory finding: bank merger reviews use Federal
              Reserve banking markets.
            </p>
          </div>
          {data?.excluding && (
            <p className="dm-print-note">
              Single-office deposit concentrations are left out: {data.excluded.length} {ruleWords.offices}
              {ruleWords.local}; {formatThousands(data.us.excludedHere?.deposits || 0)} in all.
            </p>
          )}
          <p className="dm-print-source">
            {sourceText} Interactive map: banksift.org/deposit-market-share{sp.toString() ? `?${sp}` : ''}
          </p>
        </section>
      )}
    </div>
  );
}
