/**
 * Funding (08 §6, §7): the cash the bank keeps against its deposits, and the band its pricing
 * policies steer between; membership of the Federal Home Loan Bank and the advances taken from
 * it; the contingency funding waterfall; what spare cash does; the limits on liquidity; and what
 * the funding rule may do to keep the bank inside them (26 §2). The limits are the board's, and
 * an advance ordered is the player's own, in every control mode. A department head keeps the
 * house's waterfall, terms and use of spare cash; and while funding is not run by hand the
 * bank's lending is held to the limits and its rule acts on them.
 */
import { FUNDING_STEPS, LIQUIDITY_LIMITS, SPARE_CASH_USES, type ControlMode, type FundingStep, type LiquidityLimit, type SpareCashUse } from '@denovo/config';
import { decideFunding, fundingTermsOf, spareCashOf, waterfallOf } from '../../agents/assemble';
import type { FundingCalls, FundingRule, FundingSignals } from '../../agents/funding-policy';
import type { Catalog } from '../../bank/catalog';
import { houseWaterfall, type WaterfallStep } from '../../bank/funding';
import type { LiquidityLimits } from '../../bank/liquidity';
import type { ChangeReason } from '../state';
import type { ControlSet } from './types';

/** Why the funding rule acted: the limit the bank stood outside with where it stood, or what it had borrowed overnight; null where it called for nothing. */
export function fundingReason(why: FundingCalls['why'], signals: FundingSignals | null): ChangeReason | null {
  if (!why || !signals) return null;
  if (why === 'borrowed') return { code: 'borrowedOvernight', value: signals.borrowedOvernight };
  if (why === 'survivalDays') return { code: 'outsideLiquidityLimit', item: why, value: signals.survivalDays, limit: signals.survivalLimit };
  if (why === 'concentration') return { code: 'outsideLiquidityLimit', item: why, value: signals.concentration ?? 0, limit: signals.concentrationLimit };
  return { code: 'outsideLiquidityLimit', item: 'liquidity', value: signals.liquidityRatio ?? 0, limit: signals.liquidityFloor };
}

/** An advance to take from the Home Loan Bank in the coming month: cents, and the months it runs. */
export interface AdvanceOrder {
  readonly amount: number;
  readonly termMonths: number;
}

export interface FundingSettings {
  minimumCashShareOfDeposits: number;
  /** Policy mode: loans as a share of deposits and capital that deposit and loan pricing steer between. */
  fundingBand: { low: number; high: number };
  /** True where the bank is, or means to become, a member of its Federal Home Loan Bank. Membership is not given up. */
  homeLoanBank: boolean;
  /** The contingency funding waterfall: every step, in the bank's order, and whether it turns to each. */
  waterfall: WaterfallStep[];
  /** The term of an advance, and of brokered certificates, the waterfall takes, months. */
  fundingTerms: { advanceMonths: number; brokeredMonths: number };
  /** Advances to take in the coming month; cleared when it resolves. */
  advanceOrders: AdvanceOrder[];
  /** Where cash above its target share of assets goes. */
  spareCash: SpareCashUse;
  /** The limits the board sets on liquidity (08 §7.2). */
  liquidityLimits: LiquidityLimits;
  /** Policy mode: what the funding rule may do to keep the bank inside the limits. */
  fundingPolicy: { joinHomeLoanBank: boolean; useNetwork: boolean; bidForPublicFunds: boolean };
}

export interface FundingDecisions {
  readonly minimumCashShareOfDeposits: number;
  readonly homeLoanBank: boolean;
  readonly waterfall: readonly WaterfallStep[];
  readonly fundingTerms: { readonly advanceMonths: number; readonly brokeredMonths: number };
  readonly advanceOrders: readonly AdvanceOrder[];
  readonly spareCash: SpareCashUse;
  readonly liquidityLimits: Readonly<LiquidityLimits>;
  /** An advance for the waterfall's term that the funding rule takes this month, cents; and true where the bank's lending is held to the board's limits (funding is not run by hand). */
  readonly ruledAdvance: number;
  readonly limitsBind: boolean;
  /** True where it is the funding rule that has the bank join the Home Loan Bank this month. */
  readonly ruledJoin: boolean;
  /** Why the funding rule acted this month: null where it called for nothing. */
  readonly ruledFundingReason: ChangeReason | null;
}

export interface FundingPatch {
  readonly minimumCashShareOfDeposits?: number;
  readonly fundingBand?: { readonly low?: number; readonly high?: number };
  readonly homeLoanBank?: boolean;
  /** Replaces the waterfall: every step once, in the order wanted. */
  readonly waterfall?: readonly WaterfallStep[];
  readonly fundingTerms?: { readonly advanceMonths?: number; readonly brokeredMonths?: number };
  /** Replaces the advances queued for the coming month. */
  readonly advanceOrders?: readonly AdvanceOrder[];
  readonly spareCash?: SpareCashUse;
  /** Only the limits named change. */
  readonly liquidityLimits?: Partial<LiquidityLimits>;
  /** Only what is named changes. */
  readonly fundingPolicy?: Partial<FundingRule>;
}

const order = (steps: readonly WaterfallStep[]): string => steps.map((entry) => entry.step).join(', ');

/** The share of deposits kept in cash, in force: the player's own by hand and under a policy, and the house's under a department head. */
export function minimumCashShare(catalog: Catalog, settings: FundingSettings & { readonly modes: { readonly funding: ControlMode } }): number {
  return settings.modes.funding === 'delegated' ? catalog.config.player.minimumCashShareOfDeposits : settings.minimumCashShareOfDeposits;
}

export const fundingControls: ControlSet<FundingSettings, FundingDecisions> = {
  defaults: (catalog) => {
    const { waterfall, spareCash, limits } = catalog.config.liquidity;
    return {
      minimumCashShareOfDeposits: catalog.config.player.minimumCashShareOfDeposits,
      fundingBand: { ...catalog.config.player.fundingBand },
      homeLoanBank: false,
      waterfall: houseWaterfall(catalog),
      fundingTerms: { advanceMonths: waterfall.advanceMonths, brokeredMonths: waterfall.brokeredMonths },
      advanceOrders: [],
      spareCash: spareCash.house,
      liquidityLimits: Object.fromEntries(LIQUIDITY_LIMITS.map((limit) => [limit, limits[limit].house])) as LiquidityLimits,
      // The rule starts from what a department head would do.
      fundingPolicy: { ...catalog.config.policies.funding.house },
    };
  },
  queued: ['advanceOrders'],
  patch({ catalog, patch, next, standing, issues, inRange, whole }) {
    if (patch.fundingBand) {
      const low = patch.fundingBand.low ?? next.fundingBand.low;
      const high = patch.fundingBand.high ?? next.fundingBand.high;
      if (inRange('fundingBand.low', low, 0, 2) && inRange('fundingBand.high', high, 0, 2)) {
        if (low < high) next.fundingBand = { low, high };
        else issues.push({ control: 'fundingBand', code: 'outOfRange', min: low, max: high });
      }
    }
    if (patch.minimumCashShareOfDeposits !== undefined && inRange('minimumCashShareOfDeposits', patch.minimumCashShareOfDeposits, 0, 1)) next.minimumCashShareOfDeposits = patch.minimumCashShareOfDeposits;
    const bank = catalog.config.borrowing.homeLoanBank;
    if (patch.homeLoanBank !== undefined) {
      if (typeof patch.homeLoanBank !== 'boolean') issues.push({ control: 'homeLoanBank', code: 'unknown' });
      // A member stays one; and a bank joins on its capital.
      else if (!patch.homeLoanBank && standing?.homeLoanBank.member) issues.push({ control: 'homeLoanBank', code: 'notAllowed' });
      else if (patch.homeLoanBank && standing !== undefined && !standing.homeLoanBank.member && !standing.homeLoanBank.open) issues.push({ control: 'homeLoanBank', code: 'undercapitalized' });
      else next.homeLoanBank = patch.homeLoanBank;
    }
    if (patch.waterfall) {
      const steps = Array.isArray(patch.waterfall) ? patch.waterfall : [];
      const named = new Set(steps.map((entry) => entry?.step));
      const valid = steps.length === FUNDING_STEPS.length && FUNDING_STEPS.every((step) => named.has(step)) && steps.every((entry) => typeof entry.use === 'boolean');
      if (valid) next.waterfall = steps.map((entry) => ({ step: entry.step, use: entry.use }));
      else issues.push({ control: 'waterfall', code: 'unknown' });
    }
    if (patch.fundingTerms) {
      const { advanceMonths, brokeredMonths } = patch.fundingTerms;
      if (advanceMonths !== undefined && whole('fundingTerms.advanceMonths', advanceMonths, bank.shortestMonths, bank.longestMonths)) next.fundingTerms.advanceMonths = advanceMonths;
      const certificate = catalog.certificates[catalog.brokeredCertificate];
      if (brokeredMonths !== undefined) {
        if (!certificate) issues.push({ control: 'fundingTerms.brokeredMonths', code: 'notAllowed' });
        else if (whole('fundingTerms.brokeredMonths', brokeredMonths, certificate.terms.shortestMonths, catalog.deposits[certificate.product]?.termMonths ?? certificate.terms.standardMonths)) next.fundingTerms.brokeredMonths = brokeredMonths;
      }
    }
    if (patch.advanceOrders) {
      next.advanceOrders = [];
      patch.advanceOrders.forEach((entry, i) => {
        const control = `advanceOrders.${i}`;
        if (entry === null || typeof entry !== 'object') issues.push({ control, code: 'unknown' });
        // An advance is a member's to take.
        else if (!next.homeLoanBank) issues.push({ control, code: 'notAllowed' });
        else if (standing !== undefined && !standing.homeLoanBank.open) issues.push({ control, code: 'undercapitalized' });
        else {
          const okAmount = whole(`${control}.amount`, entry.amount, 1, Number.MAX_SAFE_INTEGER);
          const okTerm = whole(`${control}.termMonths`, entry.termMonths, bank.shortestMonths, bank.longestMonths);
          if (okAmount && okTerm) next.advanceOrders.push({ amount: entry.amount, termMonths: entry.termMonths });
        }
      });
    }
    if (patch.spareCash !== undefined) {
      if (!SPARE_CASH_USES.includes(patch.spareCash)) issues.push({ control: 'spareCash', code: 'unknown' });
      else if (patch.spareCash === 'bills' && catalog.billClass < 0) issues.push({ control: 'spareCash', code: 'notAllowed' });
      else next.spareCash = patch.spareCash;
    }
    for (const [limit, value] of Object.entries(patch.liquidityLimits ?? {})) {
      const range = (LIQUIDITY_LIMITS as readonly string[]).includes(limit) ? catalog.config.liquidity.limits[limit as LiquidityLimit] : null;
      if (!range || typeof value !== 'number') issues.push({ control: `liquidityLimits.${limit}`, code: 'unknown' });
      else if (inRange(`liquidityLimits.${limit}`, value, range.lowest, range.highest)) next.liquidityLimits[limit as LiquidityLimit] = value;
    }
    for (const [key, value] of Object.entries(patch.fundingPolicy ?? {})) {
      if (!(key in next.fundingPolicy) || typeof value !== 'boolean') issues.push({ control: `fundingPolicy.${key}`, code: 'unknown' });
      else next.fundingPolicy[key as keyof FundingRule] = value;
    }
  },
  decide: ({ catalog, settings, funding }) => {
    const mode = settings.modes.funding;
    const calls = decideFunding(catalog, mode, settings, funding);
    return {
      minimumCashShareOfDeposits: minimumCashShare(catalog, settings),
      homeLoanBank: settings.homeLoanBank || calls.join,
      waterfall: waterfallOf(catalog, mode, settings),
      fundingTerms: fundingTermsOf(catalog, mode, settings),
      advanceOrders: settings.advanceOrders.map((entry) => ({ ...entry })),
      spareCash: spareCashOf(catalog, mode, settings),
      liquidityLimits: { ...settings.liquidityLimits },
      ruledAdvance: calls.advance,
      limitsBind: mode !== 'manual',
      ruledJoin: calls.join && !settings.homeLoanBank,
      ruledFundingReason: fundingReason(calls.why, funding),
    };
  },
  changes({ previous, next, setting, handed, changes }) {
    setting('funding', 'minimumCashShareOfDeposits', previous.minimumCashShareOfDeposits, next.minimumCashShareOfDeposits, 'share');
    const { month } = next;
    // The board's limits are the player's own in every mode.
    const own = (control: string, from: number | boolean | string, to: number | boolean | string, unit: 'share' | 'months' | 'flag' | 'text' | 'days') => {
      if (from !== to) changes.push({ month, area: 'funding', mode: 'manual', kind: 'setting', control, from, to, unit });
    };
    // Joining is the rule's doing where it called for it; otherwise the player's.
    if (next.ruledJoin) setting('funding', 'homeLoanBank', previous.homeLoanBank, next.homeLoanBank, 'flag', next.ruledFundingReason ?? undefined);
    else own('homeLoanBank', previous.homeLoanBank, next.homeLoanBank, 'flag');
    // The waterfall, its terms and what spare cash does are the house's under a department head, from the month it takes charge.
    handed('funding', 'waterfall.order', order(previous.waterfall), order(next.waterfall), 'text');
    for (const step of FUNDING_STEPS as readonly FundingStep[]) handed('funding', `waterfall.use.${step}`, previous.waterfall.find((entry) => entry.step === step)?.use ?? false, next.waterfall.find((entry) => entry.step === step)?.use ?? false, 'flag');
    handed('funding', 'waterfall.advanceMonths', previous.fundingTerms.advanceMonths, next.fundingTerms.advanceMonths, 'months');
    handed('funding', 'waterfall.brokeredMonths', previous.fundingTerms.brokeredMonths, next.fundingTerms.brokeredMonths, 'months');
    handed('funding', 'spareCash', previous.spareCash, next.spareCash, 'text');
    for (const limit of LIQUIDITY_LIMITS) own(`liquidityLimit.${limit}`, previous.liquidityLimits[limit], next.liquidityLimits[limit], limit === 'survivalDays' ? 'days' : 'share');
  },
  // A bank that has decided to join stays a member: the setting follows.
  locked(settings, decided) {
    if (decided.homeLoanBank) settings.homeLoanBank = true;
  },
  // Taken back from a department head, the waterfall, its terms and what spare cash does start from the house's, which is what was last decided.
  takeBack({ patch, before, settings, last, taken }) {
    if (!taken('funding') || before.modes.funding !== 'delegated') return;
    if (patch.waterfall === undefined) settings.waterfall = last.waterfall.map((entry) => ({ ...entry }));
    if (patch.fundingTerms === undefined) settings.fundingTerms = { ...last.fundingTerms };
    if (patch.spareCash === undefined) settings.spareCash = last.spareCash;
    if (patch.minimumCashShareOfDeposits === undefined) settings.minimumCashShareOfDeposits = last.minimumCashShareOfDeposits;
  },
};
