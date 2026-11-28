/**
 * What the map can shade by, and the color ramps it uses.
 *
 * Both ramps are single-hue, light to dark (OKLCH lightness strictly
 * decreasing, from 0.67 to 0.35 in even steps of 0.064). Blue is the default
 * magnitude ramp; orange is reserved for one institution's footprint, so a
 * glance tells you which mode the map is in. Even the lightest class is dark
 * enough for white office dots to show (3:1 or better on every class).
 */

import { formatThousands, formatShare, formatCount, quantileBreaks } from '../../utils/depositMarket.js';

export const BLUE = ['#4c98eb', '#2d82e2', '#1f6ecb', '#185baf', '#124991', '#073778'];
export const ORANGE = ['#df7423', '#cb5e0b', '#b24c00', '#973e00', '#7c3200', '#622600'];
export const NO_DATA = '#e4e8ee';
export const NON_METRO = '#edf0f4';

/**
 * Office dots: one flat color, no outline. White on the shaded map; with an
 * institution in focus its own offices stay white and every other
 * institution's are a faint gray. A market drawn in one of the pale fills
 * (outside metro areas, or no data) takes dark dots instead, since white
 * would vanish there.
 */
export const DOT = '#ffffff';
export const DOT_OTHER = 'rgba(148, 163, 184, 0.75)';
export const DOT_ON_PALE = '#4a5568';
export const PALE_FILLS = new Set([NO_DATA, NON_METRO]);

/** Classes at or above this index need light label text: with these ramps, all of them. */
export const DARK_FROM = 0;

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
