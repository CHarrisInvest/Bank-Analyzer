/**
 * Funding (08 §6, §7): the cash the bank keeps against its deposits, and the band its pricing
 * policies steer between; membership of the Federal Home Loan Bank and the advances taken from
 * it; the contingency funding waterfall; what spare cash does; and the limits on liquidity. But
 * for the operating minimum, each is the player's own in every control mode until funding has a
 * policy for them.
 */
import { FUNDING_STEPS, LIQUIDITY_LIMITS, SPARE_CASH_USES, type FundingStep, type LiquidityLimit, type SpareCashUse } from '@denovo/config';
import { houseWaterfall, type WaterfallStep } from '../../bank/funding';
import type { LiquidityLimits } from '../../bank/liquidity';
import type { ControlSet } from './types';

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
}

export interface FundingDecisions {
  readonly minimumCashShareOfDeposits: number;
  readonly homeLoanBank: boolean;
  readonly waterfall: readonly WaterfallStep[];
  readonly fundingTerms: { readonly advanceMonths: number; readonly brokeredMonths: number };
  readonly advanceOrders: readonly AdvanceOrder[];
  readonly spareCash: SpareCashUse;
  readonly liquidityLimits: Readonly<LiquidityLimits>;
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
}

const order = (steps: readonly WaterfallStep[]): string => steps.map((entry) => entry.step).join(', ');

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
  },
  // A department head keeps the house's minimum.
  decide: ({ catalog, settings }) => ({
    minimumCashShareOfDeposits: settings.modes.funding === 'delegated' ? catalog.config.player.minimumCashShareOfDeposits : settings.minimumCashShareOfDeposits,
    homeLoanBank: settings.homeLoanBank,
    waterfall: settings.waterfall.map((entry) => ({ ...entry })),
    fundingTerms: { ...settings.fundingTerms },
    advanceOrders: settings.advanceOrders.map((entry) => ({ ...entry })),
    spareCash: settings.spareCash,
    liquidityLimits: { ...settings.liquidityLimits },
  }),
  changes({ previous, next, setting, changes }) {
    setting('funding', 'minimumCashShareOfDeposits', previous.minimumCashShareOfDeposits, next.minimumCashShareOfDeposits, 'share');
    const { month } = next;
    // The rest is the player's own in every mode.
    const own = (control: string, from: number | boolean | string, to: number | boolean | string, unit: 'share' | 'months' | 'flag' | 'text' | 'days') => {
      if (from !== to) changes.push({ month, area: 'funding', mode: 'manual', kind: 'setting', control, from, to, unit });
    };
    own('homeLoanBank', previous.homeLoanBank, next.homeLoanBank, 'flag');
    own('waterfall.order', order(previous.waterfall), order(next.waterfall), 'text');
    for (const step of FUNDING_STEPS as readonly FundingStep[]) own(`waterfall.use.${step}`, previous.waterfall.find((entry) => entry.step === step)?.use ?? false, next.waterfall.find((entry) => entry.step === step)?.use ?? false, 'flag');
    own('waterfall.advanceMonths', previous.fundingTerms.advanceMonths, next.fundingTerms.advanceMonths, 'months');
    own('waterfall.brokeredMonths', previous.fundingTerms.brokeredMonths, next.fundingTerms.brokeredMonths, 'months');
    own('spareCash', previous.spareCash, next.spareCash, 'text');
    for (const limit of LIQUIDITY_LIMITS) own(`liquidityLimit.${limit}`, previous.liquidityLimits[limit], next.liquidityLimits[limit], limit === 'survivalDays' ? 'days' : 'share');
  },
};
