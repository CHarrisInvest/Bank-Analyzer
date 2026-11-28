/**
 * What the map can shade by, and the colors it uses.
 *
 * Shading comes in three settings, chosen in the page header:
 *   blue  - one blue ramp, light to dark (OKLCH lightness 0.945 to 0.665),
 *           for every measure and for institutions' shares alike
 *   gray  - the same steps in neutral gray, for readers who'd rather not
 *           rely on color; selected institutions' markers turn black and
 *           differ by shape alone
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
 * institutions' when some are selected: light enough that a slate marker
 * never reads as one of them).
 */
export const THEMES = {
  blue: {
    ramp: BLUE, noData: '#dadada', nonMetro: '#ffffff', darkFrom: 4,
    dot: '#2f3640', dotOther: 'rgba(100, 116, 139, 0.35)',
  },
  gray: {
    ramp: GRAY, noData: '#ffffff', nonMetro: '#f6f6f6', darkFrom: 4,
    dot: '#111111', dotOther: 'rgba(110, 110, 110, 0.35)',
  },
  none: {
    ramp: null, noData: '#e9ecf0', nonMetro: '#e9ecf0', darkFrom: Infinity,
    dot: '#2f3640', dotOther: 'rgba(100, 116, 139, 0.35)',
  },
};

/**
 * Markers for selected institutions: a shape and a color each, both chosen
 * per institution and never shared, so shape alone tells them apart (in
 * grayscale, and for readers who can't rely on color) and color helps
 * everyone else. Each color has a darker edge of its own hue, which keeps
 * the light ones (yellow, orange) visible on light fills.
 */
export const COLORS = [
  { key: 'black', name: 'Black', fill: '#1a1a1a', edge: '#000000' },
  { key: 'red', name: 'Red', fill: '#d32f2f', edge: '#7f1414' },
  { key: 'orange', name: 'Orange', fill: '#f07c13', edge: '#8f4300' },
  { key: 'violet', name: 'Violet', fill: '#7b3fc4', edge: '#3f1677' },
  { key: 'green', name: 'Green', fill: '#2e9e44', edge: '#11521f' },
  { key: 'navy', name: 'Navy', fill: '#1f3a93', edge: '#0c1c52' },
  { key: 'yellow', name: 'Yellow', fill: '#f6c915', edge: '#7d6200' },
  { key: 'slate', name: 'Slate', fill: '#5b6777', edge: '#323a45' },
];
/** The order the color picker shows them in: the rainbow, then the neutrals. */
export const COLOR_PICKER_ORDER = ['red', 'orange', 'yellow', 'green', 'navy', 'violet', 'black', 'slate'];

/** Shapes, drawn in a box from -1.3 to 1.3, all about the same visual weight. */
export const SHAPES = [
  { key: 'circle', name: 'Circle', d: 'M1 0A1 1 0 1 1-1 0A1 1 0 1 1 1 0Z' },
  { key: 'square', name: 'Square', d: 'M-.88-.88H.88V.88H-.88Z' },
  { key: 'triangle', name: 'Triangle', d: 'M0-1.2L1.12.82H-1.12Z' },
  { key: 'diamond', name: 'Diamond', d: 'M0-1.25L.78 0L0 1.25L-.78 0Z' },
  { key: 'plus', name: 'Plus', d: 'M-.36-1.1H.36V-.36H1.1V.36H.36V1.1H-.36V.36H-1.1V-.36H-.36Z' },
  { key: 'down', name: 'Down triangle', d: 'M0 1.2L1.12-.82H-1.12Z' },
];

export const COLOR_BY_KEY = new Map(COLORS.map((c) => [c.key, c]));
export const SHAPE_BY_KEY = new Map(SHAPES.map((sh) => [sh.key, sh]));

/** How a selected institution's marker draws under a shading. Grayscale keeps the shape and drops the color. */
export function markerFor(colorKey, shapeKey, shade) {
  const c = COLOR_BY_KEY.get(colorKey) || COLORS[0];
  const sh = SHAPE_BY_KEY.get(shapeKey) || SHAPES[0];
  const gray = shade === 'gray';
  return {
    colorKey: c.key,
    shapeKey: sh.key,
    color: gray ? '#111111' : c.fill,
    edge: gray ? '#000000' : c.edge,
    shape: sh.key,
    d: sh.d,
    name: gray ? sh.name : `${c.name} ${sh.name.toLowerCase()}`,
  };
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
