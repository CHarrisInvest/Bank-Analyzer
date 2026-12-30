/**
 * The policy of liquidity and funding (26_automation_and_delegation.md §2;
 * 08_deposits_funding_liquidity.md §7.2): what a treasurer does, beyond running the waterfall, to
 * keep the bank inside the limits its board has set. Each call turns on a figure of the bank as
 * last month left it, and what it does the player could have done by hand: join the Federal Home
 * Loan Bank, place large balances through a reciprocal network, raise money for a term.
 */
import type { FundingStep, LiquidityLimit } from '@denovo/config';

/** What the rule may do: the player's in Policy, the house's when Delegated. */
export interface FundingRule {
  /** Join the Federal Home Loan Bank once the bank has had to borrow overnight, or stands short of a limit. */
  readonly joinHomeLoanBank: boolean;
  /** Place large balances through a reciprocal network when the bank is short of its days of survival or over its limit on concentration. */
  readonly useNetwork: boolean;
  /** Bid for local governments' deposits while loans have outgrown the bank's funding, and stop once funding is to spare. */
  readonly bidForPublicFunds: boolean;
}

/** Where the bank's liquidity stood as last month left it. Cents and shares. */
export interface FundingSignals {
  /** Liquid assets as a share of assets and the least the board allows; what would bring them back to it, cents. */
  readonly liquidityRatio: number | null;
  readonly liquidityFloor: number;
  readonly liquidShort: number;
  /** The same shortfall once the brokered certificates that come due in the coming month are paid out: what the rule makes up, so that it sells again what it still needs as it comes due. */
  readonly liquidShortOnceDue: number;
  /** Days the bank would last in the stress scenario and the least the board allows; what it would be short over those days, cents. */
  readonly survivalDays: number;
  readonly survivalLimit: number;
  readonly survivalShort: number;
  /** The share of deposits with the kinds of depositor that have the largest accounts, and the most the board allows; null where it is not judged yet. */
  readonly concentration: number | null;
  readonly concentrationLimit: number;
  /** What was owed overnight. */
  readonly borrowedOvernight: number;
  /** The Home Loan Bank: whether the bank is a member, and whether its capital lets it join and borrow. */
  readonly member: boolean;
  readonly lenderOpen: boolean;
  /** Whether a network would take the bank, and whether it is in one. */
  readonly networkOpen: boolean;
  readonly inNetwork: boolean;
  /** What more each source could raise for a term by its own limits: an advance, as far as the lender and the collateral go; brokered certificates, as far as the market takes them in a month and the board's limit on brokered deposits goes. */
  readonly advanceRoom: number;
  readonly certificateRoom: number;
  /** What more both of them together could raise and stay inside the board's limit on wholesale funding: one allowance, which each spends of. Infinite where the limit is not judged yet. */
  readonly wholesaleRoom: number;
}

/** What the rule calls for this month. Cents. */
export interface FundingCalls {
  readonly join: boolean;
  readonly network: boolean;
  /** An advance for a term, and brokered certificates, to raise; and the months the certificates run. */
  readonly advance: number;
  readonly certificates: number;
  readonly certificateMonths: number;
  /** The limit the bank stood short of, or `borrowed` where it had borrowed overnight; null where nothing is called for. */
  readonly why: LiquidityLimit | 'borrowed' | null;
}

export const NO_FUNDING_CALLS: FundingCalls = { join: false, network: false, advance: 0, certificates: 0, certificateMonths: 0, why: null };

const DAYS_PER_MONTH = 30;

/** `amount` rounded up to whole lots, and no more than the whole lots in `most`. */
function lots(amount: number, most: number, lot: number): number {
  return Math.max(0, Math.min(Math.ceil(amount / lot) * lot, Math.floor(most / lot) * lot));
}

/**
 * What a treasurer does this month to bring the bank back inside the board's limits. `order` is
 * the bank's waterfall: money for a term is raised from whichever of its two term steps (an
 * advance, brokered certificates) the bank turns to first, and all of it comes out of the one
 * allowance the limit on wholesale funding leaves. An advance adds nothing to the days the
 * bank would survive, since what the Home Loan Bank would lend is already counted in them: for
 * those, certificates are sold, for longer than the days the board asks for.
 */
export function fundingCalls(rule: FundingRule, signals: FundingSignals, plan: { readonly order: readonly { readonly step: FundingStep; readonly use: boolean }[]; readonly brokeredMonths: number; readonly lot: number }): FundingCalls {
  const liquidShort = Math.max(signals.liquidShort, signals.liquidShortOnceDue);
  const short: LiquidityLimit | null = signals.survivalShort > 0 ? 'survivalDays' : liquidShort > 0 ? 'liquidity' : null;
  const crowded = signals.concentration !== null && signals.concentration > signals.concentrationLimit;
  const join = rule.joinHomeLoanBank && !signals.member && signals.lenderOpen && (short !== null || signals.borrowedOvernight > 0);
  const network = rule.useNetwork && !signals.inNetwork && signals.networkOpen && (signals.survivalShort > 0 || crowded);
  const uses = (step: FundingStep) => plan.order.some((entry) => entry.step === step && entry.use);
  const first = plan.order.find((entry) => entry.use && (entry.step === 'homeLoanBankTerm' || entry.step === 'brokered'))?.step ?? null;
  // Every source spends of the one allowance for wholesale funding, within its own limit.
  let allowance = signals.wholesaleRoom;
  const raise = (amount: number, most: number): number => {
    const raised = lots(amount, Math.min(most, allowance), plan.lot);
    allowance -= raised;
    return raised;
  };
  // Certificates first for the days of survival; then what liquid assets still lack, from the term step the bank turns to first.
  let certificates = uses('brokered') ? raise(signals.survivalShort, signals.certificateRoom) : 0;
  // Liquid assets over assets, once `x` is raised and kept, is (a + x) / (t + x): the floor's own share of `x` goes to the larger balance sheet.
  let lacking = signals.liquidityFloor < 1 ? Math.max(0, liquidShort / (1 - signals.liquidityFloor) - certificates) : 0;
  let advance = 0;
  for (const step of first === 'brokered' ? (['brokered', 'homeLoanBankTerm'] as const) : (['homeLoanBankTerm', 'brokered'] as const)) {
    if (!(lacking > 0) || !uses(step)) continue;
    if (step === 'homeLoanBankTerm') {
      advance = signals.member && signals.lenderOpen ? raise(lacking, signals.advanceRoom) : 0;
      lacking -= advance;
    } else {
      const more = raise(lacking, signals.certificateRoom - certificates);
      certificates += more;
      lacking -= more;
    }
  }
  // A certificate that came due inside the days the board asks for would count against them.
  const certificateMonths = Math.max(plan.brokeredMonths, Math.ceil(signals.survivalLimit / DAYS_PER_MONTH) + 1);
  const acts = join || network || advance > 0 || certificates > 0;
  return { join, network, advance, certificates, certificateMonths, why: !acts ? null : short ?? (crowded && network ? 'concentration' : 'borrowed') };
}

/** Whether the bank bids for local governments' deposits under the rule: it begins while loans stand over the band its pricing steers by, stops once they are under it, and otherwise goes on as it was. */
export function publicFundsBidding(bidding: boolean, ratio: number | null, band: { readonly low: number; readonly high: number }): boolean {
  if (ratio === null) return bidding;
  return ratio > band.high ? true : ratio < band.low ? false : bidding;
}
