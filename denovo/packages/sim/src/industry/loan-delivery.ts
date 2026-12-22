/** Follow cleared AI inventory through the ordinary credit and seasoning
 * passes. These witnesses live only as long as the open industry month. */
import type { Catalog } from '../bank/catalog';
import { cents } from '../core/money';
import { sameListing, type LoanListing, type LoanMatch } from './loan-bids';
import { deliverableLots, marketBook, type Claims, type LoanLot } from './loan-market';
import type { IndustrySettlement } from './matched-book';
import type { IndustryModel } from './model';
import type { IndustryFunding } from './month';
import type { IndustryState } from './state';

export interface LoanSources {
  readonly catalog: Catalog;
  readonly month: number;
  readonly opening: IndustryState;
  readonly claims: Claims;
  readonly matches: readonly LoanMatch[];
  /** The rest of the tape, where the market may be cleared again on the
   * same month's end: every slice is followed, sold yet or not. */
  readonly listings?: readonly LoanListing[];
}

type Delivery = IndustrySettlement['deliveries'][number];
export type DeliveryCheck =
  | { deliveries: Delivery[]; refused?: never; reason?: never; others?: never }
  /** The first in B order, then every other that cannot be delivered with
   * it gone. One replay of the month withdraws them all. */
  | { refused: LoanMatch; reason: 'stock' | 'pledge'; others: readonly LoanMatch[]; deliveries?: never };
type Removal = { cell: number; principal: number };
export type LoanRemovals = ReadonlyMap<LoanMatch, readonly Removal[]>;

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid loan delivery evidence');
}

// Re-read physical limits independently of the mandate. The last lot
// offered can be smaller than the eligible stock in its opening slice.
function coverage(model: IndustryModel, s: IndustryState, source: LoanSources, claims: Claims, volume: Float64Array) {
  const books = new Map<number, LoanLot[]>();
  return (lot: LoanLot, cell: number) => {
    const { owner, product, tier } = lot;
    const book = model.books.findIndex(x => x.id === marketBook(source.catalog, product));
    check(typeof owner === 'number' && book >= 0);
    const bp = owner * model.books.length + book;
    const limit = Number.MAX_SAFE_INTEGER;
    const lots = books.get(bp) ?? deliverableLots(source.catalog, model, s, owner,
      { book, product, sell: limit, buy: 0 }, limit, source.month, claims, volume);
    books.set(bp, lots);
    return lots.find(x => x.cell === cell && x.tier === tier && x.product === product);
  };
}

/** Called after all repayments and credit losses and before new loans
 * join the grid. Each source has at most two descendants. A coupon reset
 * or a weighted-average remTerm in a destination is not a new contract. */
export function traceLoanSources(model: IndustryModel, s: IndustryState, source: LoanSources) {
  const { opening, month } = source;
  const g = s.loans;
  check(opening !== s && opening.creditMonths === month && s.creditMonths === month + 1);
  const atLock = coverage(model, opening, source, source.claims, opening.loans.fresh);
  const seen = new Set<string>();
  const followed = new Set([...source.matches.map(m => m.listing), ...source.listings ?? []]);
  const tracked = [...followed].map(listing => {
    const { lot } = listing;
    const { cell, bucket, tier } = lot;
    const key = cell + ':' + tier;
    const prior = atLock(lot, cell);
    check(prior && listing.month === month && !seen.has(key) &&
      prior.bucket === bucket && prior.coupon === lot.coupon && prior.remaining === lot.remaining &&
      prior.principal >= lot.principal && prior.partial >= lot.partial && lot.agent === undefined && lot.material === undefined);
    seen.add(key);
    const initial = Number(opening.loans.balance[cell]);
    const surviving = Number(g.balance[cell]), remaining = Number(g.remTerm[cell]);
    check(g.scheme.kind === 'seasoning' && surviving >= 0 && surviving <= initial && remaining > 0 &&
      Number.isFinite(remaining) && remaining === (prior.remaining > 1 ? Math.fround(prior.remaining - 1) : prior.remaining) &&
      (prior.remaining > 1 || !surviving));
    const width = bucket === g.buckets - 1 ? Infinity : Number(g.scheme.widthsMonths[bucket]);
    check(width >= 1);
    return { listing, prior, initial, surviving, remaining, width };
  });
  function seal(match: LoanMatch) {
    const { lot, right } = match.listing;
    const sold = match.fills.reduce((n, f) => cents(n + f.principal), 0);
    check(match.fills.length && sold > 0 && match.unfilled >= 0 &&
      sold + match.unfilled === (right === 'part' ? lot.partial : lot.principal));
    return { match, bid: structuredClone(match), sold };
  }
  let bids = source.matches.map(seal);

  // Observe immediately after ageSeasoning. It moves the old stock
  // oldest first, with the exact bucket-zero subtraction shown here.
  return (volume: Float64Array) => {
    const aged = new Map(tracked.map(row => {
      const { cell, bucket } = row.prior;
      const fresh = bucket ? 0 : Number(volume[cell / g.buckets]);
      const moved = (row.surviving + fresh - fresh) / row.width;
      const portions = [row.surviving - moved, moved].flatMap((dollars, i) => {
        if (!(dollars > 0)) return [];
        const at = cell + i, balance = Number(g.balance[at]);
        const old = balance - (i ? 0 : fresh);
        check(old >= 0 && Number.isFinite(old));
        return [{ at, dollars, balance, old, coupon: g.coupon[at], term: g.remTerm[at] }];
      });
      return [row.listing, { ...row, portions }] as const;
    }));

    function prepare(claims: Claims, funding: (bank: number) => IndustryFunding) {
      const current = coverage(model, s, source, claims, volume);
      const used = new Map<string, number>(), pledged = new Map<number, number>();
      const terms = new Map<number, IndustryFunding>();
      const removals = new Map<LoanMatch, Removal[]>();
      const deliveries: Delivery[] = [], refused: { match: LoanMatch; reason: 'stock' | 'pledge' }[] = [];
      for (const { match, bid, sold } of bids) {
        const row = aged.get(match.listing);
        check(row);
        const { initial, prior, remaining, portions } = row;
        // C15 seals these objects at clearing. Check the same boundary
        // for a direct panel caller before trusting its delivery again.
        check(match.listing.month === month && sameListing(match.listing, bid.listing) &&
          match.unfilled === bid.unfilled && match.fills.length === bid.fills.length &&
          match.fills.every((f, i) => {
            const b = bid.fills[i];
            return b && f.buyer === b.buyer && f.principal === b.principal &&
              f.price === b.price && f.consideration === b.consideration;
          }));
        const { owner, tier } = prior;
        check(typeof owner === 'number');
        const part = match.listing.right === 'part';
        let stock = 0;
        const take: Removal[] = [], taken: [string, number][] = [];
        for (const { at, dollars, balance, old, coupon, term } of portions) {
          check(g.balance[at] === balance && g.coupon[at] === coupon && g.remTerm[at] === term);
          const now = current(prior, at);
          if (!now || !old) continue;
          // Both endpoints bound title. Only this source's share of
          // the paying old stock can leave a blended destination. Leave
          // fractional cents behind, including on a seasoning split.
          const key = at + ':' + tier;
          const earlier = used.get(key) ?? 0;
          const available = Math.min(now.principal - earlier,
            Math.floor(prior.principal * Math.min(1, dollars / initial)),
            Math.floor(now.principal * Math.min(1, dollars / old)));
          check(available >= 0);
          const remove = part ? available : Math.min(available, Math.max(0, sold - stock));
          if (remove) {
            take.push({ cell: at, principal: remove });
            taken.push([key, cents(earlier + remove)]);
          }
          stock = cents(stock + available);
        }
        if (stock < sold || (part && stock === sold)) {
          refused.push({ match, reason: 'stock' });
          continue;
        }
        const pledgedFace = cents((pledged.get(owner) ?? 0) + sold);
        const view = terms.get(owner) ?? funding(owner);
        terms.set(owner, view);
        const { capacity, owed } = view;
        check(Number.isFinite(capacity) && Number.isFinite(owed) && capacity >= 0 && owed >= 0);
        if (pledgedFace / 100 > capacity - owed) {
          refused.push({ match, reason: 'pledge' });
          continue;
        }
        pledged.set(owner, pledgedFace);
        for (const [key, face] of taken) used.set(key, face);
        removals.set(match, take);
        deliveries.push(Object.freeze({ match, stock, remaining }));
      }
      const [first, ...others] = refused;
      return first ? { refused: first.match, reason: first.reason, others: others.map(x => x.match) } : { deliveries, removals };
    }

    let prepared: Delivery[] | undefined;
    return {
      /** The same slices at the same month's end, cleared again. */
      replace(matches: readonly LoanMatch[]): void {
        bids = matches.map(seal);
        prepared = undefined;
      },
      deliver(claims: Claims, funding: (bank: number) => IndustryFunding): DeliveryCheck {
        check(!prepared);
        const result = prepare(claims, funding);
        if (result.refused) return { refused: result.refused, reason: result.reason, others: result.others };
        prepared = result.deliveries.slice();
        return { deliveries: result.deliveries };
      },
      verify(order: IndustrySettlement, funding: (bank: number) => IndustryFunding): LoanRemovals {
        check(prepared && order.catalog === source.catalog && order.month === month);
        const actual = order.deliveries.filter(d => typeof d.match.listing.lot.owner === 'number');
        check(actual.length === prepared.length && actual.every((d, i) => d === prepared?.[i]));
        const result = prepare(order.claims, funding);
        check(result.removals && result.deliveries.every((d, i) => d.stock === actual[i]?.stock &&
          d.remaining === actual[i]?.remaining && d.match === actual[i]?.match));
        return result.removals;
      },
    };
  };
}
