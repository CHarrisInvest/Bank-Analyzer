/**
 * What the map can shade by, and the colors it uses.
 *
 * Shading comes in three settings, chosen in the page header:
 *   blue  - one blue ramp, light to dark (OKLCH lightness 0.945 to 0.665),
 *           for every measure and for institutions' shares alike
 *   gray  - the same steps in neutral gray, for readers who'd rather not
 *           rely on color; branch markers turn gray too and differ by shape
 *   none  - no shading: every market the same neutral, so only borders and
 *           branch dots show
 * Each ramp stops short of dark so a dark branch dot shows on every class.
 * "No offices" and "outside metro areas" are kept clear of the lightest step.
 */

import { formatThousands, formatShare, formatCount, quantileBreaks } from '../../utils/depositMarket.js';

export const BLUE = ['#e0efff', '#c3ddfc', '#a5ccf8', '#87bbf4', '#68a9f0', '#4997eb'];
export const GRAY = ['#e8e8e8', '#d4d4d4', '#c1c1c1', '#aeaeae', '#9b9b9b', '#898989'];

export const SHADING_OPTIONS = [
  { value: 'blue', label: 'Blue' },
  { value: 'gray', label: 'Grayscale' },
  { value: 'none', label: 'Off' },
];

/**
 * Per shading: the ramp (null for none), the fills for markets with no offices
 * and for the parts of states outside metro areas, the ramp class from which
 * labels turn white, and the branch dot colors (ordinary, and other
 * institutions' when some are selected).
 */
export const THEMES = {
  blue: {
    ramp: BLUE, noData: '#dadada', nonMetro: '#ffffff', darkFrom: 4,
    dot: '#2f3640', dotOther: 'rgba(47, 54, 64, 0.3)',
  },
  gray: {
    ramp: GRAY, noData: '#ffffff', nonMetro: '#f6f6f6', darkFrom: 4,
    dot: '#111111', dotOther: 'rgba(17, 17, 17, 0.28)',
  },
  none: {
    ramp: null, noData: '#e9ecf0', nonMetro: '#e9ecf0', darkFrom: Infinity,
    dot: '#2f3640', dotOther: 'rgba(47, 54, 64, 0.3)',
  },
};

/**
 * Markers for selected institutions' branches. Each pairs a color with a
 * grayscale stand-in (black or charcoal, circle, square or diamond), so a
 * choice made in one shading carries to the other and every pair stays
 * distinct in both. The colors are dark enough to show on every ramp class
 * and, with normal vision, at least 15 apart (OKLab x100) except slate and
 * green (13); the first three, the defaults, also pass the color-vision-
 * deficiency check.
 */
export const MARKERS = [
  { key: 'slate', name: 'Slate', color: '#2f3640', gray: '#111111', grayName: 'Black', shape: 'circle' },
  { key: 'red', name: 'Red', color: '#8a0207', gray: '#3a3a3a', grayName: 'Charcoal', shape: 'square' },
  { key: 'violet', name: 'Violet', color: '#4d01a6', gray: '#111111', grayName: 'Black', shape: 'diamond' },
  { key: 'green', name: 'Green', color: '#015e28', gray: '#3a3a3a', grayName: 'Charcoal', shape: 'circle' },
  { key: 'plum', name: 'Plum', color: '#8c017c', gray: '#111111', grayName: 'Black', shape: 'square' },
];
export const MARKER_BY_KEY = new Map(MARKERS.map((m) => [m.key, m]));

/** How a marker draws under a shading: its color, shape and name. */
export function markerStyle(key, shade) {
  const m = MARKER_BY_KEY.get(key) || MARKERS[0];
  return shade === 'gray'
    ? { key: m.key, color: m.gray, shape: m.shape, name: `${m.grayName} ${m.shape}` }
    : { key: m.key, color: m.color, shape: 'circle', name: m.name };
}

export const METRICS = {
  deposits: {
    label: 'Deposits',
    legend: 'Total deposits',
    value: (area) => area.deposits,
    format: (v) => formatThousands(v, { digits: v >= 1e9 ? 1 : 0 }),
    breaks: (values) => quantileBreaks(values, BLUE.length),
  },
  leader: {
    label: 'Leader share',
    legend: 'Largest institution’s share',
    value: (area, entity) => area[entity].topShare,
    format: (v) => `${Math.round(v * 100)}%`,
    breaks: () => [0.15, 0.25, 0.35, 0.5, 0.7],
  },
  hhi: {
    label: 'Concentration',
    legend: 'Concentration (HHI)',
    value: (area, entity) => area[entity].hhi,
    format: (v) => formatCount(v),
    // 1,000 and 1,800 are the guideline thresholds; the rest split the tail
    breaks: () => [1000, 1800, 2500, 4000, 6000],
  },
  count: {
    label: 'Institutions',
    legend: 'Institutions with offices',
    value: (area, entity) => area[entity].n,
    format: (v) => formatCount(v),
    breaks: (values) => quantileBreaks(values, BLUE.length).map((b) => Math.max(1, Math.round(b))),
  },
};

export const METRIC_ORDER = ['deposits', 'leader', 'hhi', 'count'];

/** Breaks for one institution's share of each market. */
export const SHARE_BREAKS = [0.02, 0.05, 0.1, 0.2, 0.35];
export const formatShareTick = (v) => `${Math.round(v * 100)}%`;

export { formatShare };
