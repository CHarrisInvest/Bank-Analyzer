/**
 * Read model for Deposits > Composition and segments, Betas, and Uninsured and concentration
 * (08_deposits_funding_liquidity.md §2-§4, §9; 19_ui_ux_spec.md §3): whose the bank's deposits
 * are and why they came, what they are paid against the policy rate, how much of them is over
 * the insurance limit, and how many accounts they come to.
 */
import type { DepositSource, DepositType } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { costOfInterestBearing, paidRate, rateMoney, uninsuredDeposits, type DepositBook } from '../bank/deposit-book';
import type { DepositTerms } from '../bank/deposit-pricing';
import type { GameState } from './state';

const CENTS = 100;
const QUARTER_POINT = 0.0025;

/** One kind of depositor. Dollars. */
export interface DepositSegmentView {
  readonly id: string;
  readonly name: string;
  /** True for a segment of the county markets; false for money raised through brokers, rate boards and other banks. */
  readonly market: boolean;
  readonly balance: number;
  /** Its share of the bank's deposits. */
  readonly share: number;
  /** The average balance of one of its accounts, and the accounts its balances come to at that average. */
  readonly averageBalance: number;
  readonly accounts: number;
  /** What is over the insurance limit, and its share of the segment's balances. */
  readonly uninsured: number;
  readonly uninsuredShare: number;
  /** The part of its balances that came for the rate. */
  readonly forRate: number;
  /** What it comes to be paid of a rise, and of a fall, in the policy rate at a bank that prices as most do. */
  readonly betaRising: number;
  readonly betaFalling: number;
}

/** One deposit product, with whose its balances are. Dollars. */
export interface DepositProductHoldings {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly type: DepositType;
  readonly source: DepositSource;
  readonly offered: boolean;
  /** How the bank comes to offer it; `addable` where it is added from Deposits by deciding to. */
  readonly through: 'deposits' | 'funding' | 'business';
  readonly addable: boolean;
  /** The business line it opens with, as named to the player; null for any other product. */
  readonly business: string | null;
  readonly balance: number;
  /** By segment, in the order of `segments`; nothing for a segment the product is not for. */
  readonly bySegment: readonly number[];
  readonly uninsured: number;
  /** The part of its balances that came for the rate, and the part still on a rate for new money. */
  readonly forRate: number;
  readonly promoted: number;
  /** The rate offered, and the rate paid on its balances as a whole (tiers, a relationship rate, rates for new money and rates matched; on a certificate, what those outstanding were opened at). */
  readonly rate: number;
  readonly paid: number;
  /** A year's interest more on today's balances for each quarter point added to the rate, if all of them are repriced; nothing on a certificate until it renews. */
  readonly costOfQuarterPoint: number;
  /** Its beta since the policy rate last turned; null until the policy rate has moved enough to say. */
  readonly beta: number | null;
  /** Last month: new money and withdrawals, certificates broken early and the penalties kept, and what moved in from and out to the bank's other accounts. */
  readonly month: { readonly inflow: number; readonly outflow: number; readonly brokenEarly: number; readonly penalties: number; readonly movedIn: number; readonly movedOut: number };
  /** Its balance tiers: where each starts, dollars, and what its rate stands over the product's; empty for a product with one rate. */
  readonly tiers: readonly { readonly minBalance: number; readonly spread: number }[];
}

/** What the bank's deposits cost against the policy rate (08 §3.3). */
export interface DepositBetaView {
  /** The rate paid on interest-bearing deposits, and on all deposits. */
  readonly costInterestBearing: number;
  readonly costAll: number;
  /** The month the policy rate last turned, how far it has moved since, and the bank's beta over that move: null until it has moved enough to say. */
  readonly sinceMonth: number;
  readonly policyMove: number;
  readonly realized: number | null;
  /** The beta its customers and its pricing point to for the next rise, and the next fall. */
  readonly projectedRising: number;
  readonly projectedFalling: number;
}

export interface DepositsView {
  readonly total: number;
  readonly insured: number;
  readonly uninsured: number;
  /** Uninsured deposits over all deposits; null while the bank has none. */
  readonly uninsuredShare: number | null;
  /** The standard maximum insured for one depositor, dollars. */
  readonly insuredLimit: number;
  /** Accounts, at each segment's average balance. */
  readonly accounts: number;
  /** The share of deposits held by the two kinds of depositor with the largest accounts: a measure of how concentrated the bank's funding is; null while it has no deposits. */
  readonly largeAccountShare: number | null;
  /** The share of deposits in checking that pays nothing, and the share that came for the rate; null while the bank has no deposits. */
  readonly noninterestShare: number | null;
  readonly forRateShare: number | null;
  readonly betas: DepositBetaView;
  /** What the banks of the bank's counties offer on each kind of account (08 §3.2): the middle of the survey and its ends; empty for a bank in no county market. */
  readonly survey: Readonly<Record<string, { readonly p10: number; readonly median: number; readonly p90: number }>>;
  /** The pricing in force beyond the rates. */
  readonly terms: Readonly<DepositTerms> | null;
  readonly segments: readonly DepositSegmentView[];
  readonly products: readonly DepositProductHoldings[];
}

export function depositsView(catalog: Catalog, state: Pick<GameState, 'bank' | 'settings' | 'decisions' | 'rates' | 'franchise'>): DepositsView {
  const book: DepositBook = state.bank.deposits;
  const S = catalog.depositSegments.length;
  const held = new Float64Array(S);
  const forRate = new Float64Array(S);
  const { rateMoney: shopper, beta } = catalog.config.depositBehavior;
  // What the next move of the policy rate should come to cost: each kind of depositor's interest-bearing balances at its beta, money that came for the rate at its own.
  let bearing = 0;
  let rising = 0;
  let falling = 0;
  let noninterest = 0;
  let paid = 0;
  catalog.deposits.forEach((p, i) => {
    paid += (book.balance[i] as number) * paidRate(catalog, book, i);
    if (p.type === 'nib') noninterest += book.balance[i] as number;
    for (let s = 0; s < S; s++) {
      const balance = book.segmentBalance[i * S + s] as number;
      const rate = book.rateBalance[i * S + s] as number;
      held[s] = (held[s] as number) + balance;
      forRate[s] = (forRate[s] as number) + rate;
      if (p.type === 'nib') continue;
      bearing += balance;
      rising += (balance - rate) * (catalog.depositSegments[s]?.betaRising ?? 0) + rate * shopper.betaRising;
      falling += (balance - rate) * (catalog.depositSegments[s]?.betaFalling ?? 0) + rate * shopper.betaFalling;
    }
  });
  const { record } = book;
  const policyMove = record.turnMonth < 0 ? 0 : state.rates.fedFunds - record.turnPolicyRate;
  const measured = Math.abs(policyMove) >= beta.leastMove;
  const costInterestBearing = costOfInterestBearing(catalog, book);
  let total = 0;
  for (let s = 0; s < S; s++) total += held[s] as number;
  const segments = catalog.depositSegments.map((segment, s): DepositSegmentView => {
    const balance = held[s] as number;
    const share = catalog.uninsuredShare[s] as number;
    return {
      id: segment.id,
      name: segment.name,
      market: segment.market,
      balance: balance / CENTS,
      share: total > 0 ? balance / total : 0,
      averageBalance: segment.averageBalance,
      accounts: Math.round(balance / CENTS / segment.averageBalance),
      uninsured: Math.round(balance * share) / CENTS,
      uninsuredShare: share,
      forRate: (forRate[s] as number) / CENTS,
      betaRising: segment.betaRising,
      betaFalling: segment.betaFalling,
    };
  });
  const uninsured = uninsuredDeposits(catalog, book);
  // The two kinds of depositor with the largest accounts, whatever they hold.
  const largest = catalog.depositSegments.map((segment, s) => ({ s, size: segment.averageBalance })).sort((a, b) => b.size - a.size || a.s - b.s).slice(0, 2);
  return {
    total: total / CENTS,
    insured: (total - uninsured) / CENTS,
    uninsured: uninsured / CENTS,
    uninsuredShare: total > 0 ? uninsured / total : null,
    insuredLimit: catalog.config.capital.depositInsurance.insuredLimit,
    accounts: segments.reduce((sum, segment) => sum + segment.accounts, 0),
    largeAccountShare: total > 0 ? largest.reduce((sum, entry) => sum + (held[entry.s] as number), 0) / total : null,
    noninterestShare: total > 0 ? noninterest / total : null,
    forRateShare: total > 0 ? forRate.reduce((sum, part) => sum + part, 0) / total : null,
    betas: {
      costInterestBearing,
      costAll: total > 0 ? paid / total : 0,
      sinceMonth: record.turnMonth,
      policyMove,
      realized: measured && bearing > 0 ? (costInterestBearing - record.turnCostAll) / policyMove : null,
      projectedRising: bearing > 0 ? rising / bearing : 0,
      projectedFalling: bearing > 0 ? falling / bearing : 0,
    },
    survey: state.franchise?.surveyRange ?? {},
    terms: state.decisions?.depositTerms ?? null,
    segments,
    products: catalog.deposits.map((p, i): DepositProductHoldings => {
      let over = 0;
      const bySegment: number[] = [];
      for (let s = 0; s < S; s++) {
        const balance = book.segmentBalance[i * S + s] as number;
        bySegment.push(balance / CENTS);
        over += Math.round(balance * (catalog.uninsuredShare[s] as number));
      }
      return {
        id: p.id,
        name: p.name,
        description: p.description,
        type: p.type,
        source: p.source,
        // The special is on offer while one is set.
        offered: i === catalog.depositSpecial ? (state.decisions?.depositTerms ?? state.settings.depositTerms).special !== null : state.settings.depositOffered[i] === true,
        through: p.offered.through,
        addable: catalog.depositOfferable[i] === true,
        business: p.offered.through === 'business' ? p.offered.name : null,
        balance: (book.balance[i] as number) / CENTS,
        bySegment,
        uninsured: over / CENTS,
        forRate: rateMoney(catalog, book, i) / CENTS,
        promoted: (book.promoBalance[i] as number) / CENTS,
        rate: book.rate[i] as number,
        paid: paidRate(catalog, book, i),
        costOfQuarterPoint: p.type === 'nib' || p.type === 'time' ? 0 : ((book.balance[i] as number) * QUARTER_POINT) / CENTS,
        beta: measured && p.type !== 'nib' && (book.balance[i] as number) > 0 ? (paidRate(catalog, book, i) - (record.turnCost[i] as number)) / policyMove : null,
        month: { inflow: (book.inflow[i] as number) / CENTS, outflow: (book.outflow[i] as number) / CENTS, brokenEarly: (book.brokenEarly[i] as number) / CENTS, penalties: (book.penalties[i] as number) / CENTS, movedIn: (book.movedIn[i] as number) / CENTS, movedOut: (book.movedOut[i] as number) / CENTS },
        tiers: (p.tiers ?? []).map((tier, t) => ({ minBalance: tier.minBalance, spread: state.decisions?.depositTerms.tierSpreads[i]?.[t] ?? state.settings.depositTerms.tierSpreads[i]?.[t] ?? 0 })),
      };
    }),
  };
}
