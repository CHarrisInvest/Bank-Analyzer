/**
 * Marketing (11 §4.4; OWNER_DECISIONS.md 7.P5): the simple settings (a year's budget as a share of
 * assets and an emphasis) or the advanced (the budget line by line: a channel, what it is aimed at,
 * dollars a month, where and in which months), the counties named beside the bank's own, and the
 * creative refreshed.
 *
 * Marketing is a decision area (26 §1-§2; 7.P9): by hand the player's own; in Policy the player's
 * budget, emphasis and counties run as the simple settings, the budget held back while what a customer
 * costs to win at the margin pays back slower than the policy's ceiling; a department head runs the
 * house's budget and emphasis for the bank's business model the same way, moves spend toward the
 * targets whose customers are worth most for what they cost at the margin, and refreshes tired creative
 * (`agents/marketing-policy.ts`). The advanced lines and the counties named are the player's by hand.
 */
import { MARKETING_CHANNELS, MARKETING_EMPHASES, MARKETING_TARGETS, type BusinessModel, type MarketingChannel, type MarketingEmphasis, type MarketingTarget } from '@denovo/config';
import { creativeToRefresh, marginalPayback, shareInForce, tiltInForce, type MarketingRule, type MarketingSignals } from '../../agents/marketing-policy';
import type { Catalog } from '../../bank/catalog';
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
  /** Policy mode (26 §2): the most months a customer won at the margin may take to pay back what it cost. */
  marketingPolicy: MarketingRule;
}

export interface MarketingDecisions {
  readonly marketing: Readonly<MarketingControl>;
  readonly creativeRefresh: readonly MarketingChannel[];
  /** The share of the budget set (the player's in Policy, the house's when Delegated) that is spent: under 1 where the ceiling on payback holds it back; 1 by hand. */
  readonly marketingShare: number;
  /** By target (`MARKETING_TARGETS`): a department head's weight on it against the emphasis's; all 1 but when Delegated. */
  readonly marketingTilt: readonly number[];
  /** The channels whose creative a department head refreshed this month, beside any the player named. */
  readonly ruledCreative: readonly MarketingChannel[];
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
  /** The marketing policy: only what is named changes. */
  readonly marketingPolicy?: Partial<Readonly<MarketingRule>>;
}

/** A department head's simple settings for the bank's business model: the budget and emphasis a bank of it opens with. */
export function houseMarketing(catalog: Catalog, model: BusinessModel | null | undefined): { readonly budget: number; readonly emphasis: MarketingEmphasis } {
  const { budget } = catalog.config.marketing;
  const key = model ?? 'default';
  return { budget: budget.opening[key], emphasis: budget.emphasis[key] };
}

/** By target: a customer's worth over what one cost at the margin last month, and the spend-weighted mean of it over the targets spent on (the figures a department head's weights turn on); null where nothing was spent. */
function worthAtMargin(signals: MarketingSignals | null): { readonly ratio: number[]; readonly mean: number } | null {
  if (!signals) return null;
  let weight = 0;
  let sum = 0;
  const ratio = MARKETING_TARGETS.map((_, t) => {
    const spend = signals.spend[t] ?? 0;
    const value = signals.value[t] ?? 0;
    const won = signals.marginal[t] ?? 0;
    const r = spend > 0 && won > 0 && value > 0 ? (value * won) / (0.1 * spend) : 0;
    if (spend > 0) {
      weight += spend;
      sum += spend * r;
    }
    return r;
  });
  return weight > 0 ? { ratio, mean: sum / weight } : null;
}

/** The months a line may name: a game of more than this is past any plan. */
const MOST_MONTH = 1200;

export const marketingControls: ControlSet<MarketingSettings, MarketingDecisions> = {
  defaults: (catalog, { model }) => {
    const { budget } = catalog.config.marketing;
    const key = model ?? 'default';
    return { marketing: { mode: 'simple', budget: budget.opening[key], emphasis: budget.emphasis[key], focus: [], lines: [] }, creativeRefresh: [], marketingPolicy: { ...catalog.config.policies.marketing.house } };
  },
  patch({ catalog, patch, next, offices, issues, inRange, whole }) {
    const config = catalog.config.marketing;
    const ceiling = patch.marketingPolicy?.paybackCeiling;
    const limits = catalog.config.policies.marketing;
    if (ceiling !== undefined && inRange('marketingPolicy.paybackCeiling', ceiling, limits.lowestCeiling, limits.highestCeiling)) next.marketingPolicy.paybackCeiling = ceiling;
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
  // By hand the player's own; in Policy the player's simple settings, a department head the house's, each with the budget the ceiling leaves, and the department head's weights and refreshes.
  decide: ({ catalog, settings, automation, model, marketing: signals }) => {
    const mode = settings.modes.marketing;
    const own = settings.marketing;
    const lines = own.lines.map((line) => ({ ...line }));
    const ones = MARKETING_TARGETS.map(() => 1);
    if (mode === 'manual') return { marketing: { ...own, focus: [...own.focus], lines }, creativeRefresh: [...settings.creativeRefresh], marketingShare: 1, marketingTilt: ones, ruledCreative: [] };
    const policy = catalog.config.policies.marketing;
    const share = shareInForce(policy, 1 - automation.marketingCut);
    const base = mode === 'policy' ? { budget: own.budget, emphasis: own.emphasis } : houseMarketing(catalog, model);
    // The advanced lines are kept as the player wrote them, and not spent.
    const control: MarketingControl = { mode: 'simple', budget: base.budget * share, emphasis: base.emphasis, focus: mode === 'policy' ? [...own.focus] : [], lines };
    const ruled = mode === 'delegated' ? creativeToRefresh(policy, catalog.config.marketing.fatigue, signals).map((c) => MARKETING_CHANNELS[c] as MarketingChannel).filter((channel) => !settings.creativeRefresh.includes(channel)) : [];
    return { marketing: control, creativeRefresh: [...settings.creativeRefresh, ...ruled], marketingShare: share, marketingTilt: mode === 'delegated' ? tiltInForce(policy, automation.marketingTilt) : ones, ruledCreative: ruled };
  },
  // The budget the ceiling held back or gave back, a department head's weights and refreshes are the rule's, with what they turned on; any other change is the player's own, or the rule's in the month it took charge.
  changes({ previous, next, digest, changes, handed, setting, own }) {
    const was = previous.marketing;
    const now = next.marketing;
    const mode = next.modes.marketing;
    const steady = mode !== 'manual' && previous.modes.marketing === mode;
    handed('marketing', 'marketing.mode', was.mode, now.mode, 'text');
    if (steady && previous.marketingShare !== next.marketingShare && was.budget !== now.budget) {
      const payback = marginalPayback(digest?.signals?.marketing ?? null);
      changes.push({ month: next.month, area: 'marketing', mode, kind: 'setting', control: 'marketing.budget', from: was.budget, to: now.budget, unit: 'share', reason: { code: next.marketingShare < previous.marketingShare ? 'paybackOverCeiling' : 'paybackUnderCeiling', ...(payback !== null && Number.isFinite(payback) ? { value: payback } : {}), ...(digest?.paybackCeiling !== undefined ? { limit: digest.paybackCeiling } : {}) } });
    } else handed('marketing', 'marketing.budget', was.budget, now.budget, 'share');
    handed('marketing', 'marketing.emphasis', was.emphasis, now.emphasis, 'text');
    handed('marketing', 'marketing.focus', was.focus.join(','), now.focus.join(','), 'text');
    // The advanced settings are told by their lines and what they spend a month together.
    const monthly = (lines: readonly MarketingLine[]) => lines.reduce((sum, line) => sum + line.monthly, 0);
    handed('marketing', 'marketing.lines', was.lines.length, now.lines.length, 'level');
    handed('marketing', 'marketing.linesMonthly', Math.round(monthly(was.lines) * 100), Math.round(monthly(now.lines) * 100), 'cents');
    // A department head's weights move in steps; each step is told with what a customer there is worth for its cost at the margin.
    if (steady && mode === 'delegated') {
      const worth = worthAtMargin(digest?.signals?.marketing ?? null);
      MARKETING_TARGETS.forEach((target, t) => {
        const from = previous.marketingTilt[t] ?? 1;
        const to = next.marketingTilt[t] ?? 1;
        if (from !== to) setting('marketing', `marketing.weight.${target}`, from, to, 'share', { code: 'marginalWorth', ...(worth ? { value: worth.ratio[t] ?? 0, limit: worth.mean } : {}) });
      });
    }
    const months = digest?.signals?.marketing?.creativeMonths ?? null;
    for (const channel of next.creativeRefresh) {
      if (next.ruledCreative.includes(channel)) setting('marketing', `marketing.refresh.${channel}`, false, true, 'flag', { code: 'creativeTired', ...(months ? { value: months[MARKETING_CHANNELS.indexOf(channel)] ?? 0 } : {}) });
      else own('marketing', `marketing.refresh.${channel}`, false, true, 'flag');
    }
  },
  // Taking marketing back by hand starts from the settings in force (the budget the ceiling left among them), where the patch does not say otherwise (26 §1: no reset).
  takeBack({ patch, settings, last, taken }) {
    if (!taken('marketing')) return;
    const change = patch.marketing ?? {};
    const was = last.marketing;
    if (change.mode === undefined) settings.marketing.mode = was.mode;
    if (change.budget === undefined) settings.marketing.budget = was.budget;
    if (change.emphasis === undefined) settings.marketing.emphasis = was.emphasis;
    if (change.focus === undefined) settings.marketing.focus = [...was.focus];
    if (change.lines === undefined) settings.marketing.lines = was.lines.map((line) => ({ ...line }));
  },
  queued: ['creativeRefresh'],
  lists: ['marketing.focus', 'marketing.lines'],
};
