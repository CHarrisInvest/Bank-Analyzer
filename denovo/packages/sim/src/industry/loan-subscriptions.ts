/** Par commitments for a new syndication, before booking the retained
 * piece. An existing loan must go through the signed secondary auction.
 * What a bank finds its part worth under face it is paid out of the
 * arrangement fee, never beyond the fee on that part (07 §11). */
import type { Catalog } from '../bank/catalog';
import { gradeOf, PAYING, type MaterialBook, type MaterialLoan } from '../bank/material';
import { leadTerms } from '../businesses/syndication-book';
import type { Close } from '../businesses/syndications';
import { cents, roundHalfAway } from '../core/money';
import { loanQuote, openLoanBids, type LoanAuction, type LoanFill, type LoanListing } from './loan-bids';
import type { IndustryModel } from './model';
import type { IndustryRuns } from './runs';
import type { IndustryState } from './state';

export interface SubscriptionRequest extends Pick<LoanAuction, 'month' | 'rates' | 'market' | 'room' | 'failed'> {
  readonly mode: 'game' | 'forecast' | 'replay';
  /** Uncommitted limits from the effective desk and its policy at lock. */
  readonly desk: Pick<Close, 'month' | 'expires' | 'reason' | 'legal' | 'house' | 'slots' | 'room'> & {
    readonly id: number;
    readonly hold: number;
  };
  /** The arrangement fee of the policy in force, a share of what is placed. */
  readonly fee: number;
  /** The next material file, still outside the book. No inventory for sale. */
  readonly book: Pick<MaterialBook, 'nextId'>;
  readonly loan: Pick<MaterialLoan, 'id' | 'made' | 'borrower' | 'product' | 'tier' | 'health'> & {
    readonly asked: number;
    readonly coupon: number;
    readonly remaining: number;
    readonly monthlyLoss: number;
  };
}

// Maximum funding from each suffix for a given number of remaining
// panel seats. An excellent but tiny bid must not crowd out the only
// bank able to finish the placement. Work is linear in bids × seats.
function coverage(offers: readonly { capacity: number }[], seats: number) {
  const width = seats + 1;
  const cover = new Float64Array((offers.length + 1) * width);
  for (let i = offers.length - 1; i >= 0; i--) {
    const at = i * width, next = at + width;
    const capacity = Number(offers[i]?.capacity);
    for (let n = 1; n <= seats; n++)
      cover[at + n] = Math.max(Number(cover[next + n]), capacity + Number(cover[next + n - 1]));
  }
  return (start: number, slots: number) => Number(cover[start * width + slots]);
}

/** One formation in funnel order. Include the player's funds for the
 * retained piece in room.player once. Pass both returned balances to
 * the next formation. On funding failure use the original lock again,
 * with cumulative failures and any earlier secondary looks preserved.
 * Only the final delivery goes to 11a, with its actual opening accrual. */
export function subscribeLoan(c: Catalog, model: IndustryModel, s: IndustryState, runs: IndustryRuns, input: SubscriptionRequest) {
  const { desk, loan, month, room, market, fee } = input;
  const { asked, borrower, product, tier, coupon, remaining, monthlyLoss } = loan;
  const { panel, skin, products } = c.config.syndications;
  const refuse = (reason: string) => ({ funded: false as const, reason, desk, remaining: room });
  for (const n of [month, desk.id, desk.expires, desk.legal, desk.house, desk.slots, desk.room,
    loan.id, asked, product, tier]) if (cents(n) < 0) throw new RangeError('Negative subscription term');
  if (!asked || !borrower || !loan.id || !Number.isFinite(loan.health) || !(market.stress >= 1 && Number.isFinite(market.stress)) ||
    // The locked policy already bounds a Policy or Delegated hold. Manual
    // may set any positive share. leadTerms tests agent skin in all modes.
    !(desk.hold > 0 && desk.hold <= 1) || !(fee >= 0 && fee < 1)) throw new RangeError('Invalid subscription terms');
  if (input.mode !== 'game' || desk.month !== month || desk.reason || month >= desk.expires ||
    input.failed?.has('player')) return refuse('Desk');
  if (loan.made !== month || loan.id !== input.book.nextId || !products.includes(String(c.loans[product]?.id)))
    return refuse('Ineligible loan');
  const available = Math.min(desk.room, panel.members * panel.ticket, Math.floor(panel.monthly / market.stress));
  const terms = leadTerms(asked, { ...desk, skin, room: available });
  if (!terms.led) return refuse(terms.reason);
  const { retained, placed } = terms;
  const lock = openLoanBids(c, model, s, runs, input);
  const ticket = `${month}:lot:player:loan:${loan.id}`;
  if (lock.used.has(ticket)) return refuse('Already committed');
  const lead = { buyer: 'player' as const, price: 1 };
  const prior = room.exposure?.find((x) => x.buyer === 'player' && x.borrower === borrower)?.principal ?? 0;
  if (!lock.player || prior > Math.min(desk.legal, desk.house) - retained ||
    lock.limit(lead, borrower, retained).principal < retained) return refuse('Retention');

  const listing: LoanListing = {
    month, borrower, monthlyLoss, right: 'part', outside: false,
    grade: gradeOf(c.config.material, c.tiers, { tier, health: loan.health, stage: PAYING }),
    lot: { owner: 'player', material: loan.id, agent: desk.id, product, tier, coupon, remaining,
      bucket: 0, cell: (product * c.tiers + tier) * c.credit.buckets, principal: asked, whole: false, partial: placed },
  };
  const quote = loanQuote(c, model, listing, input.rates, market, true);
  // Willingness ranks the subscribers. The cash test and the contract are
  // at face for every one, including those willing to pay more.
  const offers = lock.bankBids(listing.lot, quote, 1 - fee)
    .sort((a, b) => b.price - a.price || a.buyer - b.buyer)
    .map((offer) => {
      const bid = { ...offer, price: 1 };
      return { bid, worth: Math.min(1, offer.price), capacity: lock.limit(bid, borrower, panel.ticket).principal };
    }).filter((x) => x.capacity);
  const cover = coverage(offers, panel.members);
  if (cover(0, panel.members) < placed) return refuse('Funding');
  const fills: LoanFill[] = [];
  let left = placed;
  for (const [i, { bid, worth, capacity }] of offers.entries()) {
    const principal = Math.min(left, capacity);
    if (principal + cover(i + 1, panel.members - fills.length - 1) < left) continue;
    // Whole cents: to the nearest, and no more than this part's own fee
    // rounded down, so that all of them together stay within the fee.
    const back = Math.min(principal - roundHalfAway(principal * worth), Math.floor(principal * fee));
    const consideration = principal - back;
    lock.reserve(bid, borrower, principal, consideration);
    fills.push({ buyer: bid.buyer, principal, price: consideration / principal, consideration });
    left -= principal;
    if (!left) break;
  }
  if (left) throw new RangeError('Incomplete loan subscription');
  lock.reserve(lead, borrower, retained, retained);
  lock.used.add(ticket);
  return {
    funded: true as const, retained, placed,
    delivery: { match: { listing, fills, unfilled: 0 }, stock: asked, remaining },
    remaining: lock.remaining(), desk: { ...desk, slots: desk.slots - 1, room: available - placed },
  };
}
