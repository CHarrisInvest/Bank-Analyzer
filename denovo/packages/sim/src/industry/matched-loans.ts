/** Shared subledger for funded loan matches (07 §§9–11, 9.8.9, 9.26.35).
 * All amounts in integer cents. One credit pass supplies the receipts of
 * the whole right. Never run its owners separately through pooled credit.
 */
import { basisPortion, divideParts, mulDivFloor } from '../businesses/syndication-book';
import { cents, roundHalfAway } from '../core/money';
import { recoveryDue } from '../credit/delinquency';
import type { CreditModel } from '../credit/model';
import { LATE } from '../kernels/loan-grid';
import { ledBalances, openLedLoan, retainedPositions, type LeadReading, type PrimaryOpening } from './led-loans';
import { sliceOf } from './loan-market';
import type { LoanFill, LoanListing, LoanMatch } from './loan-bids';

type Holder = LoanFill['buyer'];

export interface MatchedShare {
  /** Original owner and terms never change on assumption. The servicer
   * holds slot zero (retained on a part, buyer on a whole). */
  readonly original: Holder;
  readonly owner: Holder;
  readonly face: number;
  readonly price: number;
  /** Cost of that face. Par for the retained piece. */
  readonly cost: number;
  /** Signed unamortized premium (+) or discount (−), separate from ACL. */
  readonly basis: number;
}

export interface Claim {
  readonly month: number;
  readonly event: number;
  /** Rights at write-off, in permanent slot order. Independent of later principal. */
  readonly parts: readonly { readonly face: number }[];
  /** Collected on the whole note, or on slot zero alone for a primary. */
  readonly collected: number;
  /** Subsequent placements require the actual retained write-down
   * boundaries to verify frozen entitlements, including residual cents. */
  readonly reduction?: { readonly before: number; readonly after: number };
}

/** A later transfer out of slot zero. The original faces stay fixed.
 * Each dated group occupies [first, first + count) in shares, even if
 * a buyer already has a slot or subsequently assumes another one. */
export interface RetainedPlacement {
  readonly ticket: string;
  readonly month: number;
  readonly first: number;
  readonly count: number;
  readonly retained: number;
  readonly placed: number;
  readonly whole: number;
}

/** A part the bank sold of a loan it made alone. Its holders have
 * floor(placed × file ÷ kept) of what the bank's own file owes
 * (followed-parts.ts). The bank holds no slot: its piece is the file. */
export interface FollowedPart {
  readonly loan: number;
  readonly placed: number;
  readonly kept: number;
}

/** A part of a loan the bank has since sold the rest of. The file is gone:
 * the part goes on with the loan as its buyer has it, on the terms it was
 * sold on. Whoever holds that right services this one and keeps the fee. */
export interface JoinedPart {
  readonly listing: LoanListing;
  readonly buyer: Holder;
  /** How far behind the loan was when it was sold, where it did not pay. */
  readonly stage?: number;
}

export interface MatchedLoan {
  readonly id: string;
  readonly listing: LoanListing;
  readonly shares: readonly MatchedShare[];
  readonly month: number;
  readonly balance: number;
  readonly remaining: number;
  readonly claims: readonly Claim[];
  /** Retained material piece. balance above always includes ALL slots. */
  readonly primary?: LeadReading;
  readonly placements?: readonly RetainedPlacement[];
  readonly follows?: FollowedPart;
  readonly joined?: JoinedPart;
}

/** What the loans of a right were when they last left a book that kept them. */
export const soldAs = ({ listing, joined }: Pick<MatchedLoan, 'listing' | 'joined'>) => joined?.listing ?? listing;

/** The rest of the file a part followed has been sold. No cent of it moves. */
export function joinPart(loan: MatchedLoan, joined: JoinedPart, remaining: number): MatchedLoan {
  const { follows, ...rest } = loan;
  check(follows !== undefined && joined.listing.right === 'whole' && joined.listing.lot.material === follows.loan);
  return { ...rest, remaining, joined };
}

/** The bank that services a part whose loan has gone to it; none where investors have it. */
export function servicerOf(rights: readonly { readonly loan: MatchedLoan }[], { joined }: MatchedLoan) {
  if (typeof joined?.buyer !== 'number') return undefined;
  const id = source(joined.listing) + ':whole:' + joined.buyer, owner = rights.find(({ loan }) => loan.id === id)?.loan.shares[0]?.owner;
  return typeof owner === 'number' ? owner : undefined;
}

interface Delivery {
  readonly match: LoanMatch;
  /** Actual identified stock and term after runoff, before delivering the fills. */
  readonly stock: number;
  /** Explicit subscription at par. Never infer this from the seller or price. */
  readonly primary?: PrimaryOpening;
  readonly remaining: number;
  /** Newly led part only. Ordinary transfers leave that month's accrual
   * with the seller through 11a. No day-one basis income. */
  readonly opening?: { readonly interest: number; readonly skim: number };
  /** The bank's own file a part is sold from, and what it owes just before.
   * stock is then the part offered: what no bank takes stays in the file. */
  readonly follows?: { readonly loan: number; readonly balance: number };
}

function check(ok: boolean) {
  if (!ok) throw new RangeError('Invalid matched loan');
}

function amount(n: number): number {
  check(n >= 0);
  return cents(n);
}

function rank(holder: Holder) {
  return holder === 'player' ? -1 : holder === 'outside' ? Infinity : amount(holder);
}

function source({ lot, month }: LoanListing) {
  return `${month}:lot:${lot.owner}:${sliceOf(lot)}`;
}

function share(original: Holder, face: number, price: number, cost: number): MatchedShare {
  return { original, owner: original, face, price, cost, basis: cents(cost - face) };
}

/** Settle the final batch once. 'issued' contains prior batch ticket ids
 * this month. The caller verifies authority, cash, stock and encumbrances.
 * Seller gain here is against par, before its own deferred fees and ACL.
 * Outside cash buys a released whole slice and creates no bank position.
 */
export function issueMatchedLoans(month: number, batch: readonly Delivery[], issued: ReadonlySet<string> = new Set()) {
  amount(month);
  const seen = new Set(issued);
  return batch.map(({ match, stock, remaining, opening, primary, follows }) => {
    const ticket = source(match.listing);
    const { listing, unfilled, fills } = match;
    const { lot, right } = listing;
    const part = right === 'part';
    check(!seen.has(ticket) && listing.month === month && !!listing.borrower && fills.length > 0 &&
      Number.isFinite(remaining) && remaining > 0 && Number.isFinite(lot.remaining) && lot.remaining > 0 &&
      Number.isFinite(lot.coupon) && lot.coupon >= 0 && Number.isFinite(listing.monthlyLoss) && listing.monthlyLoss >= 0 &&
      Number.isFinite(rank(lot.owner)) && amount(lot.principal) > 0 && amount(lot.partial) <= lot.principal &&
      (part ? lot.partial > 0 && !listing.outside : right === 'whole' && lot.whole));
    for (const n of [lot.cell, lot.bucket, lot.product, lot.tier]) amount(n);
    if (lot.material !== undefined) check(amount(lot.material) > 0);
    seen.add(ticket);
    const file = { ...listing, lot: { ...lot } };
    const loans: MatchedLoan[] = [];
    const buyers = new Set<Holder>();
    const participants: MatchedShare[] = [];
    let sold = 0, cash = 0;
    for (const { buyer, principal, price, consideration } of [...fills].sort((a, b) => rank(a.buyer) - rank(b.buyer))) {
      rank(buyer);
      check(!buyers.has(buyer) && buyer !== lot.owner && (buyer !== 'outside' || listing.outside) &&
        amount(principal) > 0 && Number.isFinite(price) && price > 0 &&
        amount(consideration) > 0 && consideration === roundHalfAway(principal * price));
      buyers.add(buyer);
      sold = amount(sold + principal);
      cash = amount(cash + consideration);
      if (buyer === 'outside') continue;
      const position = share(buyer, principal, price, consideration);
      if (part) participants.push(position);
      else loans.push({ id: ticket + ':whole:' + buyer, listing: file, shares: [position],
        month, balance: principal, remaining, claims: [] });
    }
    check(amount(unfilled) === (part ? lot.partial : lot.principal) - sold);
    const retained = amount(amount(stock) - sold);
    if (part && follows) {
      const kept = amount(follows.balance) - sold;
      check(kept > 0 && !opening && !primary && lot.owner === 'player' && lot.agent === undefined && lot.material === follows.loan &&
        stock === lot.partial && participants.length > 0 && participants.every(x => typeof x.owner === 'number'));
      loans.push({ id: ticket + ':part', listing: file, shares: participants, month, balance: sold, remaining, claims: [],
        follows: { loan: follows.loan, placed: sold, kept } });
    } else if (part) {
      check(retained > 0 && !follows);
      loans.push({ id: ticket + ':part', listing: file, shares: [share(lot.owner, retained, 1, retained), ...participants],
        month, balance: stock, remaining, claims: [] });
    } else check(!follows && (lot.material === undefined || (fills.length === 1 && !retained && !unfilled)));
    const lead = loans[0];
    if (opening && (!part || !lead)) throw new RangeError('Opening interest requires a participation');
    if (primary) {
      if (!part || !lead || opening || unfilled || stock !== lot.principal || remaining !== lot.remaining)
        throw new RangeError('Invalid primary delivery');
      const settlement = openLedLoan(lead, primary);
      return { ticket, sold, retained, cash, gain: cents(cash - sold), loans: [settlement.loan],
        accrued: settlement.accrued, primary: settlement.desk };
    }
    const accrued = opening && lead ? distribute(lead.shares, opening.interest, opening.skim) : [];
    return { ticket, sold, retained, cash, gain: cents(cash - sold), loans, accrued };
  }).sort((a, b) => a.ticket < b.ticket ? -1 : a.ticket > b.ticket ? 1 : 0);
}

/** Update at resolution, including a pure collection mandate. Do not
 * coalesce coincident owners: their acquisition bases and claims differ.
 */
export function assumeMatchedLoan(loan: MatchedLoan, from: Holder, to: Holder): MatchedLoan {
  check(!(loan.primary && to === 'player'));
  check(Number.isFinite(rank(from)) && rank(to) !== rank(from) && loan.shares.some((s) => s.owner === from));
  return { ...loan, shares: loan.shares.map((s) => s.owner === from ? { ...s, owner: to } : s) };
}

/** The player sells its part of a right on. Its place and the principal it
 * was for stay, as the rules of the right need them: the terms are the new
 * holder's, at its own price. Nothing of the others' moves. */
export function resellTitle(loan: MatchedLoan, { buyer, principal, price, consideration }: LoanFill) {
  check(!loan.primary && !loan.follows && !loan.joined && buyer !== 'player' && Number.isFinite(rank(buyer)) === (buyer !== 'outside') && price > 0);
  const balances = matchedBalances(loan), at = loan.shares.findIndex(s => s.owner === 'player'), held = loan.shares[at];
  if (!held) throw new RangeError('Missing title to sell');
  check(loan.shares.every((s, i) => i === at || s.owner !== 'player') && amount(principal) > 0 && balances[at] === principal && amount(consideration) === roundHalfAway(principal * price));
  const share = { ...held, owner: buyer, price, cost: roundHalfAway(held.face * price), basis: cents(consideration - principal) };
  return { loan: { ...loan, shares: loan.shares.map((s, i) => i === at ? share : s) }, buyer, face: principal, basis: held.basis, cash: consideration };
}

type Weights = readonly { readonly face: number }[];
function total(weights: Weights) {
  return weights.reduce((n, s) => amount(n + amount(s.face)), 0);
}

function split(weights: Weights, value: number) {
  // Most rights have one owner, whose part is the whole.
  if (weights.length === 1 && amount(Number(weights[0]?.face)) > 0) return [amount(value)];
  return divideParts(weights.map((s) => s.face), value);
}

/** No slot of the bank's own: what is left of the interest after its fee is the holders'. */
function passOn(shares: readonly MatchedShare[], interest: number, skim: number) {
  check(amount(skim) <= amount(interest));
  return split(shares, interest - skim).map((net) => ({ interest: net, fee: 0 }));
}

// Retained interest plus the fee, with net interest split once. Never
// split gross and fees independently: odd cents can overdraw a participant.
function distribute(shares: readonly MatchedShare[], interest: number, skim: number) {
  const { 0: only } = shares;
  if (only && shares.length === 1 && amount(only.face) > 0) {
    // One owner has it all, and nobody to charge a fee.
    amount(interest);
    check(amount(skim) <= 0);
    return [{ owner: only.owner, interest, fee: skim, cash: amount(interest + skim) }];
  }
  const participants = shares.slice(1);
  const gross = mulDivFloor(total(participants), amount(interest), total(shares));
  check(amount(skim) <= gross);
  const net = participants.length ? split(participants, gross - skim) : [];
  return shares.map(({ owner }, i) => {
    const earned = i ? Number(net[i - 1]) : interest - gross;
    const fee = i ? 0 : skim;
    return { owner, interest: earned, fee, cash: amount(earned + fee) };
  });
}

export function matchedBalances(loan: MatchedLoan) {
  check(loan.placements === undefined);
  check(amount(loan.balance) <= total(loan.shares));
  return loan.primary ? ledBalances(loan) : split(loan.shares, loan.balance);
}

/** Closing stock only. Never authorize ordinary service for split titles. */
export function positionBalances(loan: MatchedLoan) {
  if (loan.placements !== undefined) {
    if ('liquidating' in loan) check(loan.liquidating === true && !!loan.primary?.balance && !loan.primary.paying);
    return retainedPositions(loan).amounts;
  }
  check(!!loan.primary || loan.listing.lot.agent === undefined);
  return matchedBalances(loan);
}

type Movement = { readonly before: number; readonly face: number } & (
  | { readonly kind: 'scheduled' | 'prepaid' }
  | { readonly kind: 'charged'; readonly back: number }
  | { readonly kind: 'sold' | 'taken'; readonly value: number }
);

/** What of a whole note's closing balance is behind, cents: 30 to 89 days
 * late; and 90 days late or written down and waiting on its collateral. */
export interface LateFace {
  readonly early: number;
  readonly serious: number;
}

/** Of one loan in a stage of `LATE`: all of it, or nothing where it pays. */
export function lateFace(stage: number, held: number): LateFace | undefined {
  if (!held || stage < LATE.missed) return undefined;
  return stage === LATE.days90 || stage === LATE.liquidation ? { early: 0, serious: held } : { early: held, serious: 0 };
}

export interface MatchedMonth {
  readonly id: string;
  readonly month: number;
  /** Amortize only on the performing right. Interest includes any
   * catch-up. Skim is part of that gross receipt, on participants only. */
  readonly paying: boolean;
  readonly interest: number;
  readonly skim: number;
  /** Delivered in credit-event order. 'before' is principal immediately
   * before this movement. A charge and later sale cannot use the same face. */
  readonly movements: readonly Movement[];
  /** What is behind of the balance these movements leave. Nothing where left out. */
  readonly late?: LateFace;
}

/** One close after delivery. This result is the common dated journal
 * source. Interest is net of skim, accretion is noncash, charged is face
 * removed, loss is the carrying write-off for ACL. Gain is the signed
 * difference on a sale or transfer, separate from a preceding charge.
 */
export function serviceMatchedLoan(model: CreditModel, loan: MatchedLoan, receipt: MatchedMonth) {
  const { shares, claims } = loan;
  const { id, month, interest, skim, paying, movements } = receipt;
  let balance = loan.balance;
  const lead = shares[0];
  if (loan.primary) throw new RangeError('A primary requires retained material events');
  if (!lead) throw new RangeError('Missing matched owner');
  const part = loan.listing.right === 'part', { follows, joined } = loan;
  const expected = source(loan.listing) + (part ? ':part' : ':whole:' + lead.original);
  check(id === loan.id && id === expected && amount(month) === amount(loan.month) + 1 &&
    loan.month >= amount(loan.listing.month) && (loan.month !== loan.listing.month || balance === total(shares)) &&
    Number.isFinite(loan.remaining) && loan.remaining > 0 && typeof paying === 'boolean' &&
    (balance > 0 || (claims.length > 0 && !interest && !paying)) &&
    !(follows && joined) && (follows || joined ? part && loan.listing.lot.owner === 'player' &&
      loan.listing.lot.material === (follows?.loan ?? joined?.listing.lot.material) :
      part ? shares.length > 1 && lead.original === loan.listing.lot.owner && lead.price === 1 :
      loan.listing.right === 'whole' && shares.length === 1 && lead.original !== loan.listing.lot.owner && !skim));
  const opening = matchedBalances(loan);
  const income = follows || joined ? passOn(shares, interest, skim) : distribute(shares, interest, skim);
  const originals = new Set<Holder>();
  const rows = shares.map((s, i) => {
    const principal = Number(opening[i]);
    rank(s.owner);
    check(Number.isFinite(rank(s.original)) && !originals.has(s.original) &&
      amount(s.face) > 0 && s.price > 0 && amount(s.cost) > 0 && s.cost === roundHalfAway(s.price * s.face) &&
      (loan.month !== loan.listing.month || s.basis === s.cost - s.face) &&
      Math.abs(cents(s.basis)) <= Math.abs(s.cost - s.face) &&
      (s.basis === 0 || (principal > 0 && Math.sign(s.basis) === Math.sign(s.cost - s.face))));
    originals.add(s.original);
    amount(principal + s.basis);
    return { owner: s.owner, opening: principal, principal, basis: s.basis,
      interest: Number(income[i]?.interest), fee: Number(income[i]?.fee),
      repaid: 0, charged: 0, loss: 0, disposed: 0, proceeds: 0, inKind: 0, gain: 0,
      noted: 0, recovered: 0, claims: 0, accretion: 0, cash: 0 };
  });

  // Each note uses the same product rule once. No bank's pooled ring
  // adds a second recovery. Freeze recipients through the final odd cent.
  const outstanding: Claim[] = [];
  const available = shares.map((s, i) => s.face - Number(opening[i]));
  const { fromMonth, toMonth } = model.config.recoveries;
  const collections = claims.map((note, i) => {
    const prior = claims[i - 1];
    const back = total(note.parts);
    check(note.parts.length === shares.length && amount(note.month) > loan.listing.month && note.month < month &&
      amount(note.collected) < back && amount(note.event) >= 0 && (!prior || prior.month < note.month ||
        (prior.month === note.month && prior.event < note.event)));
    const age = month - note.month;
    // All earlier installments are equal under recoveryDue. A stale or
    // advanced cursor must not cause a repeated or skipped collection.
    check(age <= toMonth && note.collected === Math.max(0, age - fromMonth) * recoveryDue(model, back, fromMonth));
    const due = amount(recoveryDue(model, back, age));
    const collected = amount(note.collected + due);
    check(collected <= back && (collected === back || age < toMonth));
    const before = split(note.parts, note.collected), after = split(note.parts, collected);
    rows.forEach((r, j) => {
      available[j] = amount(Number(available[j]) - Number(note.parts[j]?.face));
      r.recovered = amount(r.recovered + amount(Number(after[j]) - Number(before[j])));
      r.claims = amount(r.claims + amount(Number(note.parts[j]?.face) - Number(after[j])));
    });
    if (collected < back) outstanding.push({ ...note, collected });
    return { month: note.month, event: note.event, due };
  });

  for (const [event, move] of movements.entries()) {
    const { kind, before, face } = move;
    check(before === balance && amount(face) > 0 && face <= before &&
      (kind === 'charged') === ('back' in move) && (kind === 'sold' || kind === 'taken') === ('value' in move));
    balance -= face;
    const next = split(shares, balance);
    const removed = rows.map((r, i) => ({ face: amount(r.principal - Number(next[i])) }));
    const values = kind === 'sold' || kind === 'taken' ? split(removed, move.value) : [];
    const back = kind === 'charged' ? amount(move.back) : 0;
    check(back <= face);
    const parts = back ? split(removed, back).map((face) => ({ face })) : [];
    if (back) outstanding.push({ month, event, parts, collected: 0 });
    rows.forEach((r, i) => {
      const n = Number(removed[i]?.face);
      if (!n) return;
      const release = kind === 'scheduled' && n < r.principal
        ? Math.min(0, r.basis + (r.principal - n)) : basisPortion(r.basis, n, r.principal);
      r.basis -= release;
      r.principal -= n;
      if (kind === 'scheduled' || kind === 'prepaid') {
        r.repaid += n;
        r.accretion = cents(r.accretion - release);
      } else if (kind === 'charged') {
        r.charged += n;
        r.loss = amount(r.loss + amount(n + release));
        const noted = parts[i]?.face ?? 0;
        r.noted += noted;
        r.claims = amount(r.claims + noted);
      } else {
        check(kind === 'sold' || kind === 'taken');
        const value = Number(values[i]);
        r.disposed += n;
        if (kind === 'sold') r.proceeds = amount(r.proceeds + value);
        else r.inKind = amount(r.inKind + value);
        r.gain = cents(r.gain + cents(value - amount(n + release)));
      }
    });
  }

  const positions = rows.map((r, i) => {
    const s = shares[i] as MatchedShare;
    if (paying && r.principal && r.basis) {
      const release = basisPortion(r.basis, 1, amount(Math.ceil(loan.remaining)));
      r.basis -= release;
      r.accretion = cents(r.accretion - release);
    }
    amount(r.principal + r.basis);
    r.cash = amount(r.interest + r.fee + r.repaid + r.proceeds + r.recovered);
    return { ...s, basis: r.basis };
  });
  const next: MatchedLoan = { ...loan, shares: positions, balance, month, claims: outstanding,
    remaining: Math.max(1, loan.remaining - 1) };
  return { loan: next, rows, collections, closed: balance === 0 && !outstanding.length };
}
