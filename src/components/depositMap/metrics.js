/**
 * What the map can shade by, and the colors it uses.
 *
 * One blue ramp, light to dark (OKLCH lightness 0.93 to 0.63 in even steps of
 * 0.06), for every measure and for institutions' shares alike. It stops at a
 * mid blue so a single dark slate branch dot shows on every class (3.5:1 or
 * better) and on the two grays. "No offices" is a neutral gray kept as far
 * from the lightest blue as the ramp's own steps are from each other.
 */

import { formatThousands, formatShare, formatCount, quantileBreaks } from '../../utils/depositMarket.js';

export const BLUE = ['#d8eaff', '#b9d8fb', '#99c5f6', '#78b2f2', '#569fee', '#398ae6'];
export const NO_DATA = '#d6d6d6';
export const NON_METRO = '#edf0f4';

/** Branch dots: one dark slate everywhere; other institutions' fade back when some are selected. */
export const DOT = '#2f3640';
export const DOT_OTHER = 'rgba(47, 54, 64, 0.3)';

/**
 * Colors for selected institutions' branches, one per selection slot. The
 * first is the ordinary dot color, so one selection looks like the plain map.
 * Three is the most that stay distinct as dots on a map: every pair passes
 * the normal-vision (>= 15) and color-vision-deficiency (>= 8) separation
 * checks, and any fourth hue fails one of them.
 */
export const SELECTION_COLORS = [DOT, '#8a0207', '#4d01a6'];

/** Classes at or above this index need light label text. */
export const DARK_FROM = 4;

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
