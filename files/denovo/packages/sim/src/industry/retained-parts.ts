/** A later participation out of the player's retained material balance.
 * One outstanding loan. The separate placements date the rights, not
 * separate borrower payments, interest streams or credit decisions. */
import type { Catalog } from '../bank/catalog';
import { PAYING, type MaterialLoan } from '../bank/material';
import { divideParts, minimumRetained, others } from '../businesses/syndication-book';
import { cents, roundHalfAway } from '../core/money';
import { ledBalances, retainedServicer, type RetainedRunoff } from './led-loans';
import type { LoanMatch } from './loan-bids';
import { marketBook } from './loan-market';
import { verifyPrimary, type LedReceipt, type LedRight } from './matched-book';
import type { MatchedLoan, MatchedShare, RetainedPlacement } from './matched-loans';

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid retained participation');
}
function amount(n: number): number {
  check(cents(n) >= 0);
  return n;
}
function ticket(month: number, material: number) {
  return `${month}:lot:player:loan:${material}`;
}

function validateGroup(c: Catalog, shares: readonly MatchedShare[], sale: RetainedPlacement, month: number) {
  const { lowest, highest } = c.config.sales.portfolio.price;
  let last = -1, sold = 0;
  for (const s of shares) {
    check(typeof s.original === 'number' && amount(s.original) > last &&
      (s.owner === 'outside' || (typeof s.owner === 'number' && amount(s.owner) >= 0)) &&
      amount(s.face) > 0 && Number.isFinite(s.price) && s.price >= lowest && s.price <= highest &&
      amount(s.cost) > 0 && s.cost === roundHalfAway(s.face * s.price));
    last = s.original;
    sold = amount(sold + s.face);
    const initial = s.cost - s.face;
    check(cents(s.basis) >= Math.min(initial, 0) && s.basis <= Math.max(initial, 0) &&
      (month !== sale.month || s.basis === initial));
  }
  check(sold === sale.placed);
}

// Reconstitute what each earlier contract sees. Both the aggregate
// floor and each nested split are monotone. After adding a later part
// back to the retained face, that sum is monotone too.
function entitlements(loan: MatchedLoan, retained: number, groups: readonly RetainedPlacement[]) {
  const { shares, listing } = loan;
  const amounts = [amount(retained)];
  let gross = retained;
  for (let i = groups.length - 1; i >= 0; i--) {
    const p = groups[i];
    check(p);
    const part = others(p, gross);
    const weights = shares.slice(p.first, p.first + p.count).map(s => s.face);
    divideParts(weights, part).forEach((value, j) => { amounts[p.first + j] = value; });
    gross = amount(gross + part);
  }
  const first = loan.placements?.[0]?.first ?? shares.length;
  const placed = listing.lot.partial;
  const original = others({ placed, retained: listing.lot.principal - placed }, gross);
  divideParts(shares.slice(1, first).map(s => s.face), original)
    .forEach((value, j) => { amounts[j + 1] = value; });
  return { amounts, gross, whole: amount(gross + original) };
}

/** Read a serviced close or a subsequent reduction in retained cents.
 * A hypothetical reduction moves no basis and makes no accounting entry. */
export function retainedBalances(c: Catalog, loan: MatchedLoan, at?: number) {
  const { placements, shares, primary, listing, month, ...rest } = loan;
  check(primary && (placements === undefined || (Array.isArray(placements) && placements.length)));
  const groups = placements ?? [];
  const first = groups[0]?.first ?? shares.length;
  const initial = shares.slice(0, first);
  let prior = listing.month, slot = amount(first), limit = amount(Number(initial[0]?.face));
  check(first > 1 && first <= shares.length);
  for (const [i, p] of groups.entries()) {
    check(p.ticket === ticket(p.month, primary.loan) && amount(p.month) > prior && p.month <= month &&
      p.first === slot && amount(p.count) > 0 && p.count <= shares.length - slot &&
      amount(p.retained) > 0 && amount(p.placed) > 0 && p.retained <= limit - p.placed &&
      p.retained >= minimumRetained(amount(p.whole), c.config.syndications.skin));
    validateGroup(c, shares.slice(slot, slot + p.count), p, month);
    // The previous contracts must have owed precisely the recorded
    // whole just before this particular sale, even after earlier runoff.
    let before = amount(p.retained + p.placed);
    for (let j = i - 1; j >= 0; j--) {
      const earlier = groups[j];
      check(earlier);
      before = amount(before + others(earlier, before));
    }
    check(before + others({ retained: Number(initial[0]?.face), placed: listing.lot.partial }, before) === p.whole);
    prior = p.month;
    limit = p.retained;
    slot += p.count;
  }
  check(slot === shares.length && amount(primary.balance) <= limit && (prior !== month || primary.balance === limit));
  const current = entitlements(loan, primary.balance, groups);
  check(current.whole === amount(loan.balance));
  // Check the original par contract against its own gross retained
  // reading. Later buyers cannot change its ticket, terms or par slots.
  const source = { ...rest, shares: initial, primary: { ...primary, balance: current.gross }, listing, month };
  verifyPrimary(c, source);
  const original = ledBalances(source);
  check(original.every((face, i) => !i || face === current.amounts[i]));
  for (let i = first; i < shares.length; i++) {
    const face = Number(current.amounts[i]), basis = Number(shares[i]?.basis);
    amount(face + basis);
    check(face > 0 || !basis);
  }
  if (at === undefined || at === primary.balance) return current.amounts;
  check(amount(at) < primary.balance);
  return entitlements(loan, at, groups).amounts;
}

const servicer = retainedServicer(retainedBalances);

type File = Pick<MaterialLoan, 'id' | 'made' | 'agent' | 'borrower' | 'product' | 'tier' | 'lent' | 'share' |
  'participated' | 'balance' | 'stage' | 'modified' | 'lead' | 'sbaSold' | 'sbaSeverity'>;

/** At 11a after servicing the prior owners. The caller authenticates the
 * signed lock, traced inventory and funded B fills. 'match' describes
 * the actual deliverable offer and fills, excluding any lost stock.
 * Gain is against par before the ordinary book's deferred fees and ACL. */
export function placeRetainedPart(c: Catalog, loan: LedRight, file: File, match: LoanMatch) {
  const { listing, fills, unfilled } = match;
  const { lot, month, grade } = listing;
  const { primary, shares, placements = [] } = loan;
  const issued = loan.listing.lot;
  // A pending second note itself proves a workout, even if the file's
  // modified flag is missing. Never append a buyer to those claimants.
  check(primary && primary.paying && primary.balance > 0 && loan.liquidating === undefined &&
    Array.isArray(loan.claims) && !loan.claims.length &&
    month === loan.month && month > loan.listing.month && (placements.at(-1)?.month ?? loan.listing.month) < month &&
    file.stage === PAYING && file.modified === false && file.lead === '' &&
    file.sbaSold === undefined && file.sbaSeverity === undefined && file.balance === primary.balance &&
    file.id === primary.loan && file.agent === issued.agent && file.made === loan.listing.month &&
    file.borrower === loan.listing.borrower && file.product === issued.product && file.tier === issued.tier &&
    file.lent === issued.principal - issued.partial && file.participated === issued.partial &&
    file.share === file.lent / issued.principal);
  check(listing.right === 'part' && listing.outside === false && lot.whole === false && lot.owner === 'player' &&
    lot.material === file.id && lot.agent === file.agent && listing.borrower === file.borrower &&
    lot.product === file.product && lot.tier === file.tier && marketBook(c, lot.product) &&
    amount(lot.bucket) < c.credit.buckets && lot.cell === issued.cell + lot.bucket &&
    Number.isFinite(lot.coupon) && lot.coupon >= 0 && Number.isFinite(lot.remaining) && lot.remaining > 0 &&
    Number.isFinite(listing.monthlyLoss) && listing.monthlyLoss >= 0 && grade !== undefined && amount(grade) <= c.tiers &&
    lot.principal === lot.partial && amount(lot.partial) > 0 && Array.isArray(fills) && fills.length &&
    match.look === undefined && match.shortfall === undefined);
  const opening = retainedBalances(c, loan);
  check(lot.partial <= primary.balance - minimumRetained(loan.balance, c.config.syndications.skin));
  let cash = 0, sold = 0;
  const added = [...fills].sort((a, b) => Number(a.buyer) - Number(b.buyer)).map(f => {
    const { buyer, price, consideration: cost, principal: face } = f;
    check(typeof buyer === 'number');
    cash = amount(cash + amount(cost));
    sold = amount(sold + amount(face));
    return { original: buyer, owner: buyer, price, cost, face, basis: cents(cost - face) };
  });
  check(sold + amount(unfilled) === lot.partial);
  const retained = amount(primary.balance - sold), first = shares.length;
  const placement = { ticket: ticket(month, file.id), month, first, count: added.length,
    retained, placed: sold, whole: loan.balance };
  const next: MatchedLoan = { ...loan, primary: { ...primary, balance: retained },
    shares: [...shares, ...added], placements: [...placements, placement] };
  const closing = retainedBalances(c, next);
  check(opening.every((n, i) => closing[i] === (i ? n : n - sold)));
  const purchases = added.map((s, i) => {
    const slot = first + i;
    check(closing[slot] === s.face);
    return { id: loan.id, ticket: placement.ticket, slot, ...s };
  });
  // The sale changes the closing stock only. Leave the month's
  // collected cash and interest with the pre-delivery owners.
  const credit = servicer.view(c, next);
  return { loan: next, placement, purchases, sold, cash, gain: cents(cash - sold),
    credit, holding: closing.slice(1), outstanding: amount(next.balance - credit.balance) };
}

export type RetainedReceipt = LedReceipt & { readonly runoff: RetainedRunoff };

/** Isolated retained service. Use actual material readings and the
 * ordered trace of runOffLoans, authenticated by the caller. The input
 * never supplies buyer income, cash, inferred runoff or loss amounts.
 * Apply the same event restrictions as matched-book.servicePrimary. */
export function serviceRetainedParts(c: Catalog, loan: LedRight, receipt: RetainedReceipt) {
  const { begin, close, events, runoff, restructured } = receipt;
  const product = loan.listing.lot.product;
  const property = !!c.loanProperty[product];
  let waiting = !!loan.liquidating;
  check(loan.placements?.length && runoff && Array.isArray(events) &&
    receipt.servicingFee === c.config.sales.participations.servicingFee &&
    !('movements' in receipt || 'interest' in receipt || 'skim' in receipt || 'paying' in receipt) &&
    (loan.liquidating === undefined || (loan.liquidating === true && !begin.paying && begin.balance > 0)));
  function validWorkout(before: number, written: number, back: number) {
    return c.config.workouts.programs.some((p, i) => c.programApplies[i]?.[product] && p.takeUp > 0 &&
      written === Math.min(before, roundHalfAway(before * p.forgiven)) && back === roundHalfAway(written * p.recovered));
  }
  for (const note of loan.claims) {
    const cut = note.reduction;
    check(cut && note.event === 0 && validWorkout(cut.before, cut.before - cut.after, Number(note.parts[0]?.face)));
  }
  const first = events[0], second = events[1];
  if (restructured !== undefined) {
    check(restructured === true && !waiting && !begin.paying && begin.balance > 0 && !events.length);
  } else if (events.length) {
    check(first && !begin.paying && first.before === begin.balance && events.length <= 2);
    if (first.kind === 'cured') {
      check(!waiting && !second && close.paying && first.monthly === close.rate / 12 &&
        (first.months === 1 || first.months === 2 || first.months === 3));
    } else if (first.kind === 'forgiven') {
      check(!waiting && !second && first.amount > 0 && validWorkout(first.before, first.amount, first.back ?? 0));
    } else {
      check(!close.paying && (!second || (first.kind === 'charged' && (!waiting || property))));
      const left = begin.balance - (first.kind === 'charged' ? first.amount : 0);
      const disposal = first.kind === 'charged' ? second : first;
      if (disposal) {
        check(disposal.before === left && disposal.amount > 0 && close.balance === left - disposal.amount);
        if (property) check(waiting && disposal.kind === 'taken' && !close.balance);
        else check(disposal.kind === 'sold' && (waiting || first.kind === 'charged'));
      } else check(close.balance === left && (!waiting || (property && !left)));
      waiting = close.balance > 0;
    }
  } else if (!begin.paying) {
    check(!close.paying && begin.balance === close.balance);
  }
  const result = servicer.service(c, c.credit, loan, receipt, runoff);
  const { liquidating, ...rest }: LedRight = result.loan;
  check(liquidating === loan.liquidating);
  const next: LedRight = waiting ? { ...rest, liquidating: true } : rest;
  return { ...result, loan: next };
}
