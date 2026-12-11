/**
 * Marketing (11 §4.4; OWNER_DECISIONS.md 7.P5): the simple settings (a year's budget as a share of
 * assets and an emphasis) or the advanced (the budget line by line: a channel, what it is aimed at,
 * dollars a month, where and in which months), the counties named beside the bank's own, and the
 * creative refreshed. The player's own in every mode until marketing becomes a decision area of its
 * own (Phase 7 stage 9; 7.P9).
 */
import { MARKETING_CHANNELS, MARKETING_EMPHASES, MARKETING_TARGETS, type MarketingChannel, type MarketingEmphasis, type MarketingTarget } from '@denovo/config';
import type { ControlSet } from './types';

export const MARKETING_MODES = ['simple', 'advanced'] as const;
export type MarketingMode = (typeof MARKETING_MODES)[number];

/** One line of the advanced settings. */
export interface MarketingLine {
  channel: MarketingChannel;
  /** What it is aimed at; null for a retention channel, which sells to the customers the bank has. */
  target: MarketingTarget | null;
  /** Dollars a month, at the month's prices. */
  monthly: number;
  /** A county of the bank's focus it is spent in alone, or -1 for all of it, by who is in reach. */
  county: number;
  /** The months of the game it runs in, both included (a campaign); -1 for no bound. */
  from: number;
  to: number;
}

export interface MarketingControl {
  mode: MarketingMode;
  /** The simple settings: a year's budget as a share of the bank's assets, and where it goes. */
  budget: number;
  emphasis: MarketingEmphasis;
  /** Counties named beside the bank's own that its marketing reaches as well (expansion markets): positions among the market data's counties. */
  focus: number[];
  /** The advanced settings, line by line. */
  lines: MarketingLine[];
}

export interface MarketingSettings {
  marketing: MarketingControl;
  /** Channels whose creative is refreshed in the coming month. */
  creativeRefresh: MarketingChannel[];
}

export interface MarketingDecisions {
  readonly marketing: Readonly<MarketingControl>;
  readonly creativeRefresh: readonly MarketingChannel[];
}

export interface MarketingPatch {
  /** Only what is named changes; `focus` and `lines` replace what there was. */
  readonly marketing?: {
    readonly mode?: MarketingMode;
    readonly budget?: number;
    readonly emphasis?: MarketingEmphasis;
    readonly focus?: readonly number[];
    readonly lines?: readonly Partial<Readonly<MarketingLine>>[];
  };
  /** Replaces the channels whose creative is refreshed in the coming month. */
  readonly creativeRefresh?: readonly string[];
}

/** The months a line may name: a game of more than this is past any plan. */
const MOST_MONTH = 1200;

export const marketingControls: ControlSet<MarketingSettings, MarketingDecisions> = {
  defaults: (catalog, { model }) => {
    const { budget } = catalog.config.marketing;
    const key = model ?? 'default';
    return { marketing: { mode: 'simple', budget: budget.opening[key], emphasis: budget.emphasis[key], focus: [], lines: [] }, creativeRefresh: [] };
  },
  patch({ catalog, patch, next, offices, issues, inRange, whole }) {
    const config = catalog.config.marketing;
    const change = patch.marketing;
    const counties = offices?.counties ?? 0;
    if (change) {
      if (change.mode !== undefined) {
        if ((MARKETING_MODES as readonly string[]).includes(change.mode)) next.marketing.mode = change.mode;
        else issues.push({ control: 'marketing.mode', code: 'unknown' });
      }
      if (change.budget !== undefined && inRange('marketing.budget', change.budget, config.budget.lowest, config.budget.highest)) next.marketing.budget = change.budget;
      if (change.emphasis !== undefined) {
        if ((MARKETING_EMPHASES as readonly string[]).includes(change.emphasis)) next.marketing.emphasis = change.emphasis;
        else issues.push({ control: 'marketing.emphasis', code: 'unknown' });
      }
      if (change.focus !== undefined) {
        const list = Array.isArray(change.focus) ? change.focus : [];
        // A bank outside the county markets has no counties to name.
        if (!Array.isArray(change.focus) || list.length > config.advanced.focusCounties || (list.length > 0 && counties === 0)) issues.push({ control: 'marketing.focus', code: 'outOfRange', min: 0, max: counties === 0 ? 0 : config.advanced.focusCounties });
        else {
          const seen = new Set<number>();
          list.forEach((county, i) => {
            if (whole(`marketing.focus.${i}`, county, 0, counties - 1) && seen.has(county)) issues.push({ control: `marketing.focus.${i}`, code: 'notAllowed' });
            seen.add(county);
          });
          next.marketing.focus = [...seen].sort((a, b) => a - b);
        }
      }
      if (change.lines !== undefined) {
        const list = Array.isArray(change.lines) ? change.lines : [];
        if (!Array.isArray(change.lines) || list.length > config.advanced.lines) issues.push({ control: 'marketing.lines', code: 'outOfRange', min: 0, max: config.advanced.lines });
        else
          next.marketing.lines = list.map((line, i) => {
            const at = `marketing.lines.${i}`;
            const channel = (MARKETING_CHANNELS as readonly string[]).includes(line.channel as string) ? (line.channel as MarketingChannel) : null;
            if (!channel) issues.push({ control: `${at}.channel`, code: 'unknown' });
            const retention = channel !== null && config.channels[channel].role === 'retention';
            let target: MarketingTarget | null = null;
            if (line.target !== undefined && line.target !== null) {
              if (!(MARKETING_TARGETS as readonly string[]).includes(line.target)) issues.push({ control: `${at}.target`, code: 'unknown' });
              else target = line.target;
            }
            // A retention channel sells to the customers the bank has; any other is aimed at something it fits.
            if (channel && (retention ? target !== null : target === null || config.channels[channel].fit[target] <= 0)) issues.push({ control: `${at}.target`, code: 'notAllowed' });
            const monthly = line.monthly ?? 0;
            inRange(`${at}.monthly`, monthly, 0, config.advanced.mostMonthly);
            const county = line.county ?? -1;
            if (county !== -1) whole(`${at}.county`, county, 0, Math.max(0, counties - 1));
            if (county !== -1 && counties === 0) issues.push({ control: `${at}.county`, code: 'notAllowed' });
            const from = line.from ?? -1;
            const to = line.to ?? -1;
            whole(`${at}.from`, from, -1, MOST_MONTH);
            whole(`${at}.to`, to, -1, MOST_MONTH);
            if (from >= 0 && to >= 0 && to < from) issues.push({ control: `${at}.to`, code: 'outOfRange', min: from, max: MOST_MONTH });
            return { channel: channel ?? 'search', target, monthly, county, from, to };
          });
      }
    }
    if (patch.creativeRefresh !== undefined) {
      const list = Array.isArray(patch.creativeRefresh) ? patch.creativeRefresh : [];
      const known = list.filter((id): id is MarketingChannel => (MARKETING_CHANNELS as readonly string[]).includes(id));
      if (!Array.isArray(patch.creativeRefresh) || known.length !== list.length) issues.push({ control: 'creativeRefresh', code: 'unknown' });
      next.creativeRefresh = [...new Set(known)];
    }
  },
  decide: ({ settings }) => ({ marketing: { ...settings.marketing, focus: [...settings.marketing.focus], lines: settings.marketing.lines.map((line) => ({ ...line })) }, creativeRefresh: [...settings.creativeRefresh] }),
  changes({ previous, next, setting }) {
    const was = previous.marketing;
    const now = next.marketing;
    setting('corporate', 'marketing.mode', was.mode, now.mode, 'text');
    setting('corporate', 'marketing.budget', was.budget, now.budget, 'share');
    setting('corporate', 'marketing.emphasis', was.emphasis, now.emphasis, 'text');
    setting('corporate', 'marketing.focus', was.focus.join(','), now.focus.join(','), 'text');
    // The advanced settings are told by their lines and what they spend a month together.
    const monthly = (lines: readonly MarketingLine[]) => lines.reduce((sum, line) => sum + line.monthly, 0);
    setting('corporate', 'marketing.lines', was.lines.length, now.lines.length, 'level');
    setting('corporate', 'marketing.linesMonthly', Math.round(monthly(was.lines) * 100), Math.round(monthly(now.lines) * 100), 'cents');
    for (const channel of next.creativeRefresh) setting('corporate', `marketing.refresh.${channel}`, false, true, 'flag');
  },
  queued: ['creativeRefresh'],
  lists: ['marketing.focus', 'marketing.lines'],
};
