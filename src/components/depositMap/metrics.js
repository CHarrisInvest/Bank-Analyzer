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

import { formatThousands, formatCount, quantileBreaks } from '../../utils/depositMarket.js';

export const BLUE = ['#e0efff', '#c3ddfc', '#a5ccf8', '#87bbf4', '#68a9f0', '#4997eb'];
export const GRAY = ['#e3e3e3', '#d0d0d0', '#bebebe', '#acacac', '#9a9a9a', '#888888'];

export const SHADING_OPTIONS = [
  { value: 'blue', label: 'Blue' },
  { value: 'gray', label: 'Grayscale' },
  { value: 'none', label: 'Off' },
];

/**
 * Per shading: the ramp (null for none), the fills for markets with no offices
 * and for the parts of states outside metro areas (a tint darker than no
 * offices, and neither one a ramp color), and the branch dot colors
 * (ordinary, and other institutions' when some are selected: a mid gray,
 * dark enough to see but smaller and lighter than any selected marker).
 * Labels are dark on every class: the ramps stop light enough for that.
 */
export const THEMES = {
  blue: {
    ramp: BLUE, noData: '#e7e8ea', nonMetro: '#d8dbe0',
    dot: '#2f3640', dotOther: 'rgba(71, 85, 105, 0.5)',
  },
  gray: {
    ramp: GRAY, noData: '#ffffff', nonMetro: '#f0f0f0',
    dot: '#111111', dotOther: 'rgba(80, 80, 80, 0.5)',
  },
  none: {
    ramp: null, noData: '#e9ecf0', nonMetro: '#e9ecf0',
    dot: '#2f3640', dotOther: 'rgba(71, 85, 105, 0.5)',
  },
};

/**
 * Markers for selected institutions: a shape and a color each, both chosen
 * per institution and never shared, so shape alone tells them apart (in
 * grayscale, and for readers who can't rely on color) and color helps
 * everyone else. Each color has a darker edge of its own hue, which keeps
 * the light ones (yellow, orange, violet) visible on light fills.
 */
// In the order institutions get them by default: black, violet, green,
// yellow, orange. Measured in OKLab, under normal vision and simulated
// deuteranopia, protanopia and tritanopia, the first four keep every pair
// farther apart than black, orange, green, yellow does (orange and yellow
// sit close, and orange and green all but merge for protanopia). The green
// is a light, slightly blue one: it stands out from black and the blue
// shading, and stays apart from orange, the fifth, where a yellower green
// would merge with it. Red and navy are left to the picker.
export const COLORS = [
  { key: 'black', name: 'Black', fill: '#1a1a1a', edge: '#000000' },
  { key: 'violet', name: 'Violet', fill: '#8a4fd3', edge: '#45197f' },
  { key: 'green', name: 'Green', fill: '#2fbf71', edge: '#0e5a30' },
  { key: 'yellow', name: 'Yellow', fill: '#f6c915', edge: '#7d6200' },
  { key: 'orange', name: 'Orange', fill: '#f07c13', edge: '#8f4300' },
  { key: 'red', name: 'Red', fill: '#d32f2f', edge: '#7f1414' },
  { key: 'navy', name: 'Navy', fill: '#1f3a93', edge: '#0c1c52' },
];
/** The order the color picker shows them in: the rainbow, then the neutrals. */
export const COLOR_PICKER_ORDER = ['red', 'orange', 'yellow', 'green', 'navy', 'violet', 'black'];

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
    d: sh.d,
    name: gray ? sh.name : `${c.name} ${sh.name.toLowerCase()}`,
  };
}

export const METRICS = {
  deposits: {
    legend: 'Total deposits',
    value: (area) => area.deposits,
    format: (v) => formatThousands(v, { digits: v >= 1e9 ? 1 : 0 }),
    breaks: (values) => quantileBreaks(values, BLUE.length),
  },
  leader: {
    legend: 'Largest institution’s share',
    value: (area, entity) => area[entity].topShare,
    format: (v) => `${Math.round(v * 100)}%`,
    breaks: () => [0.15, 0.25, 0.35, 0.5, 0.7],
  },
  hhi: {
    legend: 'Concentration (HHI)',
    value: (area, entity) => area[entity].hhi,
    format: (v) => formatCount(v),
    // 1,000 and 1,800 are the guideline thresholds; the rest split the tail
    breaks: () => [1000, 1800, 2500, 4000, 6000],
  },
  count: {
    legend: 'Institutions with offices',
    value: (area, entity) => area[entity].n,
    format: (v) => formatCount(v),
    breaks: (values) => quantileBreaks(values, BLUE.length).map((b) => Math.max(1, Math.round(b))),
  },
};

export const METRIC_ORDER = ['deposits', 'leader', 'hhi', 'count'];

/** Breaks for the merger screen's change in HHI (100 and 200 are the screens' thresholds). */
export const DELTA_BREAKS = [50, 100, 200, 500, 1000];

/** Breaks for the share of each market a class of institution holds (the filter). */
export const GROUP_BREAKS = [0.05, 0.15, 0.3, 0.5, 0.75];

/**
 * Branch dots colored by class (charter, size, ...): one color per class, in
 * the order the classes are listed, each dark or strong enough to read as a
 * small dot on every shade of blue and gray. No blue, which the shading uses.
 */
export const CLASS_COLORS = ['#1f2733', '#d1453b', '#1e9e5a', '#e07b00', '#7a3fc7', '#a07800'];

/** Breaks for one institution's share of each market. */
export const SHARE_BREAKS = [0.02, 0.05, 0.1, 0.2, 0.35];
export const formatShareTick = (v) => `${Math.round(v * 100)}%`;

