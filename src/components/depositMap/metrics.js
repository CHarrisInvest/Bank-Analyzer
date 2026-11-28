/**
 * What the map can shade by, and the color ramps it uses.
 *
 * Both ramps are single-hue, light to dark (OKLCH lightness strictly
 * decreasing). Blue is the default magnitude ramp; orange is reserved for one
 * institution's footprint, so a glance tells you which mode the map is in.
 */

import { formatThousands, formatShare, formatCount, quantileBreaks } from '../../utils/depositMarket.js';

export const BLUE = ['#cce3fd', '#84b9f3', '#519ced', '#257de0', '#1b64be', '#0e3d7e'];
export const ORANGE = ['#ffe0cd', '#faba94', '#ee955c', '#de721e', '#c15400', '#943d00'];
export const NO_DATA = '#e4e8ee';
export const NON_METRO = '#edf0f4';

/**
 * Office dots: one flat color, no outline, set against the fills beneath. On
 * the blue map they're orange. On an institution's orange footprint its own
 * offices turn blue and every other institution's go a muted gray.
 */
export const DOT = '#f26b1d';
export const DOT_OWN = '#2b74f0';
export const DOT_OTHER = 'rgba(51, 65, 85, 0.45)';

/** Classes at or above this index are dark enough to need light label text. */
export const DARK_FROM = 3;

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
