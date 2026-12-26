/** A later participation out of the player's retained material balance.
 * One outstanding loan. The separate placements date the rights, not
 * separate borrower payments, interest streams or credit decisions. */
import type { Catalog } from '../bank/catalog';
import { PAYING, type MaterialLoan } from '../bank/material';
import { leadTerms, minimumRetained, type Credit } from '../businesses/syndication-book';
import { cents, roundHalfAway } from '../core/money';
import { recoveryDue } from '../credit/delinquency';
import { retainedPositions, retainedServicer, retainedTicket, type RetainedRunoff } from './led-loans';
import type { LoanMatch } from './loan-bids';
import { marketBook } from './loan-market';
import type { LedReceipt, LedRight } from './matched-book';
import { positionBalances, type MatchedLoan } from './matched-loans';
import type { IndustryModel } from './model';

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid retained participation');
}
function amount(n: number): number {
  check(cents(n) >= 0);
  return n;
}

export function verifyPrimary(c: Catalog, loan: MatchedLoan) {
  const { listing, shares } = loan, { lot, grade } = listing;
  const { products, panel, skin } = c.config.syndications;
  const retained = lot.principal - lot.partial;
  if (!(loan.primary && lot.agent !== undefined && cents(lot.agent) > 0 && shares[0]?.owner === 'player' &&
    products.includes(String(c.loans[lot.product]?.id)) &&
    Number.isSafeInteger(lot.product) && cents(lot.tier) >= 0 && lot.tier < c.tiers &&
    lot.bucket === 0 && lot.cell === (lot.product * c.tiers + lot.tier) * c.credit.buckets &&
    Number.isFinite(lot.coupon) && lot.coupon >= 0 && Number.isFinite(lot.remaining) && lot.remaining > 0 &&
    Number.isFinite(listing.monthlyLoss) && listing.monthlyLoss >= 0 && typeof listing.borrower === 'string' &&
    grade !== undefined && cents(grade) >= 0 && grade <= c.tiers && listing.outside === false && lot.whole === false &&
    shares.length - 1 <= panel.members && shares.slice(1).every(s => s.face <= panel.ticket && s.owner !== 'player') &&
    leadTerms(lot.principal, { house: retained, legal: retained, hold: 1, skin, room: panel.monthly, slots: 1 }).led))
    throw new RangeError('Invalid industry loan settlement');
}

/** The industry index can check the dated contracts without importing
 * settlement. At a live boundary also enforce the issuing catalog. */
export function retainedBalances(c: Catalog, loan: MatchedLoan, at?: number) {
  const { amounts, source } = retainedPositions(loan, at);
  verifyPrimary(c, source);
  const { lowest, highest } = c.config.sales.portfolio.price;
  for (const sale of loan.placements ?? []) {
    check(sale.retained >= minimumRetained(sale.whole, c.config.syndications.skin));
    for (const s of loan.shares.slice(sale.first, sale.first + sale.count))
      check(s.price >= lowest && s.price <= highest);
  }
  if (loan.placements) {
    const { fromMonth, toMonth } = c.credit.config.recoveries;
    for (const note of loan.claims) {
      const cut = note.reduction, back = Number(note.parts[0]?.face);
      const age = loan.month - note.month;
      check(cut && validWorkout(c, loan.listing.lot.product, cut.before, cut.before - cut.after, back) &&
        age < toMonth && note.collected === Math.max(0, age + 1 - fromMonth) * recoveryDue(c.credit, back, fromMonth));
    }
  }
  return amounts;
}

/** Rebuild principal from the current slots for the quarterly lock and
 * again on the actual funded books. The ordinary route is unchanged. */
export function marketPositions(loan: MatchedLoan, book: number, context?: { catalog: Catalog; model: IndustryModel }) {
  if (!context || loan.placements === undefined) return positionBalances(loan);
  const { catalog, model } = context;
  const route = marketBook(catalog, loan.listing.lot.product);
  check(route && model.books[book]?.id === route);
  return retainedBalances(catalog, loan);
}

function validWorkout(c: Catalog, product: number, before: number, written: number, back: number) {
  return c.config.workouts.programs.some((p, i) => c.programApplies[i]?.[product] && p.takeUp > 0 &&
    written === Math.min(before, roundHalfAway(before * p.forgiven)) && back === roundHalfAway(written * p.recovered));
}

const servicer = retainedServicer(retainedBalances);

/** The desk is a view of the common title. Compare all the dated
 * groups, including the original slot numbers after an assumption. */
export function checkSaleCredit(c: Catalog, loan: LedRight, credit: Credit) {
  const { primary, listing, shares, placements } = loan;
  const { lot } = listing;
  check(primary?.paying && primary.balance > 0 && !loan.claims.length && loan.liquidating === undefined &&
    credit.primary === true && credit.paying && credit.rate === primary.rate && credit.balance === primary.balance &&
    credit.loan === primary.loan && credit.borrower === listing.borrower && credit.opened === listing.month &&
    credit.product === lot.product && credit.tier === lot.tier && credit.asked === lot.principal &&
    credit.retained === lot.principal - lot.partial && credit.placed === lot.partial && !credit.notes?.length);
  if (placements) {
    const expected = servicer.view(c, loan);
    check(JSON.stringify(expected.placements) === JSON.stringify(credit.placements));
  } else {
    retainedBalances(c, loan);
    check(credit.placements === undefined);
  }
  const first = placements?.[0]?.first ?? shares.length;
  check(credit.parts.length === first - 1 && credit.parts.every((part, i) =>
    part.member === shares[i + 1]?.original && part.original === shares[i + 1]?.face));
}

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
  const placement = { ticket: retainedTicket(month, file.id), month, first, count: added.length,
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
  const first = events[0], second = events[1];
  if (restructured !== undefined) {
    check(restructured === true && !waiting && !begin.paying && begin.balance > 0 && !events.length);
  } else if (events.length) {
    check(first && !begin.paying && first.before === begin.balance && events.length <= 2);
    if (first.kind === 'cured') {
      check(!waiting && !second && close.paying && Number.isSafeInteger(first.months) && Number(first.months) > 0 &&
        Number.isFinite(first.interest) && Number(first.interest) >= 0);
    } else if (first.kind === 'forgiven') {
      check(!waiting && !second && first.amount > 0 && validWorkout(c, product, first.before, first.amount, first.back ?? 0));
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
