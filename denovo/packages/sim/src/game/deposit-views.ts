/**
 * Read model for Deposits > Composition and segments, and Uninsured and concentration
 * (08_deposits_funding_liquidity.md §2, §4, §9; 19_ui_ux_spec.md §3): whose the bank's deposits
 * are, how much of them is over the insurance limit, and how many accounts they come to.
 */
import type { DepositSource, DepositType } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { uninsuredDeposits, type DepositBook } from '../bank/deposit-book';
import type { GameState } from './state';

const CENTS = 100;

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
  readonly segments: readonly DepositSegmentView[];
  readonly products: readonly DepositProductHoldings[];
}

export function depositsView(catalog: Catalog, state: Pick<GameState, 'bank' | 'settings'>): DepositsView {
  const book: DepositBook = state.bank.deposits;
  const S = catalog.depositSegments.length;
  const held = new Float64Array(S);
  catalog.deposits.forEach((_, i) => {
    for (let s = 0; s < S; s++) held[s] = (held[s] as number) + (book.segmentBalance[i * S + s] as number);
  });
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
        offered: state.settings.depositOffered[i] === true,
        through: p.offered.through,
        addable: catalog.depositOfferable[i] === true,
        business: p.offered.through === 'business' ? p.offered.name : null,
        balance: (book.balance[i] as number) / CENTS,
        bySegment,
        uninsured: over / CENTS,
      };
    }),
  };
}
