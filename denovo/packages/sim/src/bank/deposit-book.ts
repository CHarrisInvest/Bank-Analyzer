/**
 * The player bank's deposits, in integer cents: one balance per product, with certificates of
 * deposit also laid out on a ladder by the month they come due (08_deposits_funding_liquidity.md
 * §1, §4). Each product's balance is also kept by the kind of depositor who holds it (§2): who a
 * bank's customers are is what its months made them. Every change posts to the ledger in the
 * same call.
 *
 * Within a kind of depositor, a balance either came with the relationship or came for the rate:
 * money that came for the rate leaves faster, renews less and is repriced sooner (§2, the rate
 * shopper). `rateBalance` is that part.
 *
 * Month order: beginDepositMonth, applyDepositFlows, shiftDeposits, accrueDepositInterest.
 *
 * Interest is owed on the average of the balances at the start and end of the month. For
 * certificates the start is taken before those that come due are renewed or paid out, so a
 * certificate is paid half a month in the month it opens and half in the month it comes due: its
 * term in months, in all.
 */
import { credit, debit, post, type Ledger, type PostingLine } from '../accounting/ledger';
import { apportion, cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import { createLadderGrid, ladderTotals, matureLadders, placeOnLadder, withdrawFromLadder, type LadderGrid } from '../kernels/ladder-grid';
import { accrueOnAverage } from '../kernels/loan-kernels';
import type { Catalog } from './catalog';

export interface DepositBook {
  programs?:Record<string,{uninsured:number;brokered:number;largest:number;largestUninsured:number;accounts:number;paid:number}>;
  sweepUninsured?:number;
  /** Balance by product, cents. For a time deposit this is the total of its ladder. */
  balance: Float64Array;
  /** Balance by product × segment of `catalog.depositSegments`, cents. A product's segments add up to its balance. */
  segmentBalance: Float64Array;
  /** Product × segment: the part of `segmentBalance` that came for the rate, cents. */
  rateBalance: Float64Array;
  /** The rate the bank offers on each product: paid on the whole balance, or locked in by new certificates. */
  rate: Float64Array;
  /**
   * By product: what the month's pricing adds to the offered rate over the product's balances as
   * a whole, decimal: balance tiers, a relationship rate, rates for new money and rates matched
   * (08 §3.1). Set for the month by `priceDeposits`; nothing for a certificate, whose rate is its own.
   */
  paidAdd: Float64Array;
  /** By product: balances still on a rate for new money alone, cents; what that rate adds, and the months it lasts, weighted by balance. */
  promoBalance: Float64Array;
  promoAdd: Float64Array;
  promoMonths: Float64Array;
  /** The term new certificates of the special are opened for, months; 0 while the bank offers none. */
  specialTerm: number;
  /** By product: the term a certificate raised in Treasury is sold for this month, months; 0 for the product's own. */
  issueTerm: Float64Array;
  /** By shift of `depositBehavior.mixShift`: the share of balances that has moved so far for where the policy rate stands; and the policy rate the shifts are measured from, which is the one the bank opened at. */
  shifted: Float64Array;
  shiftReference: number;
  /**
   * What the bank's betas are measured from (08 §3.3): the policy rate and the rate paid on each
   * product, and on interest-bearing deposits together, at the policy rate's last turning point
   * (`turn`, with its month; -1 before the first month) and where it has since gone furthest
   * (`far`); and which way it has gone (0 until it moves).
   */
  record: {
    direction: number;
    turnMonth: number;
    turnPolicyRate: number;
    turnCost: Float64Array;
    turnCostAll: number;
    farMonth: number;
    farPolicyRate: number;
    farCost: Float64Array;
    farCostAll: number;
  };
  /** Certificates by month due; ladder products are the catalog's time deposits. */
  ladder: LadderGrid;
  /** Interest owed but not yet paid, by product, cents. */
  accrued: Float64Array;
  /** Balance × rate by product at the start of the month. */
  weightedBegin: Float64Array;
  /** This month's figures by product, cents. */
  matured: Float64Array;
  renewed: Float64Array;
  inflow: Float64Array;
  outflow: Float64Array;
  interest: Float64Array;
  /** Certificates broken before they were due, the penalties kept on them, and what moved in from and out to the bank's other kinds of account. */
  brokenEarly: Float64Array;
  penalties: Float64Array;
  movedIn: Float64Array;
  movedOut: Float64Array;
  /** By product: what is planned to leave this month for money market funds, cents (in the county markets only). */
  toMoneyFunds: Float64Array;
  /** 1 while the player has been told that much of its deposits came for the rate; and that much is leaving for money market funds, until none does. 0 otherwise. */
  forRateFlagged: number;
  fundsFlagged: number;
  /** Working arrays. */
  weightedEnd: Float64Array;
  ladderBalance: Float64Array;
  ladderWeighted: Float64Array;
}

export function createDepositBook(catalog: Catalog): DepositBook {
  const perProduct = () => new Float64Array(catalog.deposits.length);
  const perCell = () => new Float64Array(catalog.deposits.length * catalog.depositSegments.length);
  const months = catalog.timeDeposits.map((i) => catalog.deposits[i]?.termMonths ?? 1);
  const perLadder = () => new Float64Array(Math.max(1, months.length));
  return {
    balance: perProduct(),
    segmentBalance: perCell(),
    rateBalance: perCell(),
    rate: perProduct(),
    paidAdd: perProduct(),
    promoBalance: perProduct(),
    promoAdd: perProduct(),
    promoMonths: perProduct(),
    specialTerm: 0,
    issueTerm: perProduct(),
    shifted: new Float64Array(catalog.config.depositBehavior.mixShift.shifts.length),
    shiftReference: 0,
    record: { direction: 0, turnMonth: -1, turnPolicyRate: 0, turnCost: perProduct(), turnCostAll: 0, farMonth: -1, farPolicyRate: 0, farCost: perProduct(), farCostAll: 0 },
    ladder: createLadderGrid(1, months.length > 0 ? months : [1], true),
    accrued: perProduct(),
    weightedBegin: perProduct(),
    matured: perProduct(),
    renewed: perProduct(),
    inflow: perProduct(),
    outflow: perProduct(),
    interest: perProduct(),
    brokenEarly: perProduct(),
    penalties: perProduct(),
    movedIn: perProduct(),
    movedOut: perProduct(),
    toMoneyFunds: perProduct(),
    forRateFlagged: 0,
    fundsFlagged: 0,
    weightedEnd: perProduct(),
    ladderBalance: perLadder(),
    ladderWeighted: perLadder(),
  };
}

/** Balance × rate by product: the rate paid for accounts without a term, each certificate's own rate for the rest. */
function weighted(catalog: Catalog, book: DepositBook, out: Float64Array): void {
  ladderTotals(book.ladder, book.ladderBalance, book.ladderWeighted);
  catalog.deposits.forEach((p, i) => {
    const ladder = catalog.ladderOf[i] as number;
    if (ladder >= 0) out[i] = book.ladderWeighted[ladder] as number;
    else out[i] = p.type === 'nib' ? 0 : (book.balance[i] as number) * ((book.rate[i] as number) + (book.paidAdd[i] as number));
  });
}

/** The term a new certificate of a product is opened for, months: the bank's choice for the special. */
function termOf(catalog: Catalog, book: DepositBook, product: number): number {
  const p = catalog.deposits[product];
  if (product === catalog.depositSpecial && book.specialTerm > 0) return book.specialTerm;
  const chosen = book.issueTerm[product] as number;
  return chosen > 0 ? Math.min(chosen, p?.termMonths ?? chosen) : (p?.termMonths ?? 1);
}

/** The part of a product's balance that came for the rate, cents. */
export function rateMoney(catalog: Catalog, book: DepositBook, product: number): number {
  const S = catalog.depositSegments.length;
  let held = 0;
  for (let s = 0; s < S; s++) held += book.rateBalance[product * S + s] as number;
  return held;
}

/**
 * Takes `amount` cents off a product's depositors, each kind giving up its share, and off the
 * money that came for the rate in the same proportion. With `fromRate`, that much of it is
 * taken from the money that came for the rate first.
 */
function takeFrom(catalog: Catalog, book: DepositBook, product: number, amount: number, fromRate = 0): void {
  const S = catalog.depositSegments.length;
  const row = product * S;
  const { segmentBalance: held, rateBalance: forRate } = book;
  let rest = amount;
  if (fromRate > 0) {
    const parts = new Array<number>(S).fill(0);
    const unplaced = apportion(Math.min(fromRate, amount), forRate, row, S, parts, 0, 1, true);
    for (let s = 0; s < S; s++) {
      forRate[row + s] = (forRate[row + s] as number) - (parts[s] as number);
      held[row + s] = (held[row + s] as number) - (parts[s] as number);
    }
    rest = amount - (Math.min(fromRate, amount) - unplaced);
  }
  if (rest > 0) {
    // What is left comes from the relationship money, kind by kind; and from whatever is there if that runs short.
    const core = new Array<number>(S);
    for (let s = 0; s < S; s++) core[s] = (held[row + s] as number) - (fromRate > 0 ? (forRate[row + s] as number) : 0);
    const before = new Array<number>(S);
    for (let s = 0; s < S; s++) before[s] = held[row + s] as number;
    const unplaced = apportion(rest, core, 0, S, held, row, -1, true);
    if (unplaced > 0) apportion(unplaced, held, row, S, held, row, -1, true);
    for (let s = 0; s < S; s++) {
      const was = before[s] as number;
      const now = held[row + s] as number;
      // Taken from all a kind holds, the money that came for the rate gives up its share of it.
      if (fromRate === 0 && was > 0) forRate[row + s] = (forRate[row + s] as number) - roundHalfAway((was - now) * ((forRate[row + s] as number) / was));
      if ((forRate[row + s] as number) > now) forRate[row + s] = now;
    }
  }
}

/** What a month adds to how certificates come due: how those bought for their rate renew, and which are broken early. */
export interface CertificateTerms {
  /** By product: the share of maturing certificates bought for their rate that renews; the same as the others' when left out. */
  readonly rateRenewalShare?: ArrayLike<number>;
  /**
   * By product: the rate a holder could have today on a new certificate of the product; above
   * zero, holders whose certificates pay enough less to be worth the penalty break them. Of what
   * is broken, `breakStays` is opened again with the bank at today's rate.
   */
  readonly breakRate?: ArrayLike<number>;
  readonly breakStays?: ArrayLike<number>;
}

/**
 * Start of the month. Last month's interest is paid: credited to the account for deposits
 * without a term, paid out in cash on certificates. Certificates that come due either renew for
 * the same term at today's rate (`renewalShare`, by product) or are paid out; some are broken
 * before they are due. Money that came for the rate and has stayed settles, a little each month,
 * into a relationship. Set `book.rate` and `book.paidAdd` for the month before calling.
 */
export function beginDepositMonth(catalog: Catalog, book: DepositBook, ledger: Ledger, period: number, renewalShare: ArrayLike<number>, terms: CertificateTerms = {}, respondentPaid?:number): void {
  const S = catalog.depositSegments.length;
  catalog.deposits.forEach((p, i) => {
    const offered = book.rate[i] as number;
    if (!(offered >= 0 && offered <= 1)) throw new RangeError(`${p.id}: offered rate must be between 0 and 1, got ${offered}`);
  });
  const paid: PostingLine[] = [];
  let owed = 0;
  let paidInCash = 0;
  catalog.deposits.forEach((p, i) => {
    const interest = book.programs?.[p.id]?.paid??(p.source==='correspondent'&&respondentPaid!==undefined?respondentPaid:Number(book.accrued[i]));
    book.accrued[i]=Number(book.accrued[i])-interest;
    if (interest === 0) return;
    if(p.source==='correspondent'||book.programs?.[p.id]){
      paid.push(debit(catalog.roles.accruedInterestPayable,cents(interest)),credit(catalog.roles.cash,cents(interest),{product:p.id,kind:'coupon'}));
      return;
    }
    owed += interest;
    if ((catalog.ladderOf[i] as number) >= 0 || p.id==="sweep_brokerage") {
      paidInCash += interest;
    } else {
      book.balance[i] = (book.balance[i] as number) + interest;
      // Interest goes to each kind of depositor by what it holds; on an account that has since emptied, to those the product is for.
      if (apportion(interest, book.segmentBalance, i * S, S, book.segmentBalance, i * S) > 0) apportion(interest, catalog.depositSplit, i * S, S, book.segmentBalance, i * S);
      paid.push(credit(p.ledger.balance, cents(interest), { product: p.id, kind: 'interestCredited' }));
    }
  });
  paid.push(debit(catalog.roles.accruedInterestPayable, cents(owed)), credit(catalog.roles.cash, cents(paidInCash)));
  post(catalog.chart, ledger, { period, phase: 'runoff', source: 'deposits.interestPaid', lines: paid });

  book.matured.fill(0);
  book.renewed.fill(0);
  book.inflow.fill(0);
  book.outflow.fill(0);
  book.interest.fill(0);
  book.brokenEarly.fill(0);
  book.penalties.fill(0);
  book.movedIn.fill(0);
  book.movedOut.fill(0);

  settleRateMoney(catalog, book);
  // A rate for new money runs out: each month, the share of such balances whose months are up goes on the product's own rate.
  catalog.deposits.forEach((_, i) => {
    const promoted = book.promoBalance[i] as number;
    if (!(promoted > 0)) return;
    const left = promoted - Math.min(promoted, Math.ceil(promoted / Math.max(1, book.promoMonths[i] as number)));
    book.promoBalance[i] = left;
    if (left === 0) {
      book.promoAdd[i] = 0;
      book.promoMonths[i] = 0;
    }
  });

  // The month's opening balances: accounts without a term after their interest is credited,
  // certificates before those that come due are renewed or paid out.
  weighted(catalog, book, book.weightedBegin);

  rollCertificates(catalog, book, ledger, period, renewalShare, terms);
}

function settleRateMoney(catalog: Catalog, book: DepositBook): void {
  // Money that came for the rate and is still here: a share of it has become a relationship.
  const settles = catalog.config.depositBehavior.rateMoney.settlesPerYear / MONTHS_PER_YEAR;
  for (let cell = 0; cell < book.rateBalance.length; cell++) {
    const forRate = book.rateBalance[cell] as number;
    if (forRate > 0) book.rateBalance[cell] = forRate - roundHalfAway(forRate * settles);
  }
}

/** Exact CD principal leaving by segment before clearing. Run the same ladder on private
 * working arrays without postings. The live book settles once in the runoff phase. */
export function certificateRunoff(catalog: Catalog, book: DepositBook, renewal: ArrayLike<number>, terms: CertificateTerms): Float64Array {
  const S = catalog.depositSegments.length;
  const out = new Float64Array(S);
  if (!catalog.timeDeposits.some(i => book.balance[i])) return out;
  const scratch = {
    ...book, balance: book.balance.slice(), segmentBalance: book.segmentBalance.slice(), rateBalance: book.rateBalance.slice(),
    ladder: { ...book.ladder, balance: book.ladder.balance.slice(), rate: book.ladder.rate.slice() },
    ladderBalance: book.ladderBalance.slice(), ladderWeighted: book.ladderWeighted.slice(),
    matured: book.matured.slice(), renewed: book.renewed.slice(), brokenEarly: book.brokenEarly.slice(), penalties: book.penalties.slice(),
  };
  settleRateMoney(catalog, scratch);
  rollCertificates(catalog, scratch, null, 0, renewal, terms);
  for (const i of catalog.timeDeposits) {
    if (catalog.depositFunding[i]) continue;
    for (let s = 0; s < S; s++) out[s] = (out[s] as number) + ((book.segmentBalance[i * S + s] as number) - (scratch.segmentBalance[i * S + s] as number));
  }
  return out;
}

function rollCertificates(catalog: Catalog, book: DepositBook, ledger: Ledger | null, period: number, renewalShare: ArrayLike<number>, terms: CertificateTerms): void {
  if (catalog.timeDeposits.length > 0) {
    matureLadders(book.ladder, book.ladderBalance, book.ladderWeighted);
    const lines: PostingLine[] = [];
    let paidOut = 0;
    catalog.timeDeposits.forEach((i, ladder) => {
      const p = catalog.deposits[i];
      const due = book.ladderBalance[ladder] as number;
      if (!p || due === 0) return;
      const held = book.balance[i] as number;
      // The ladder does not say whose certificates come due, nor why they were bought: each kind gives up its share.
      const dueForRate = held > 0 ? Math.min(due, roundHalfAway(due * (rateMoney(catalog, book, i) / held))) : 0;
      const share = Math.min(1, Math.max(0, renewalShare[i] as number));
      const rateShare = terms.rateRenewalShare ? Math.min(1, Math.max(0, terms.rateRenewalShare[i] as number)) : share;
      const renewedForRate = roundHalfAway(dueForRate * rateShare);
      const renewed = roundHalfAway((due - dueForRate) * share) + renewedForRate;
      const leaving = due - renewed;
      placeOnLadder(book.ladder, 0, ladder, termOf(catalog, book, i), renewed, book.rate[i] as number);
      book.matured[i] = due;
      book.renewed[i] = renewed;
      book.balance[i] = held - leaving;
      takeFrom(catalog, book, i, leaving, dueForRate - renewedForRate);
      if (leaving > 0) lines.push(debit(p.ledger.balance, cents(leaving), { product: p.id, kind: 'matured' }));
      paidOut += leaving;
    });
    lines.push(credit(catalog.roles.cash, cents(paidOut)));
    if (ledger) post(catalog.chart, ledger, { period, phase: 'runoff', source: 'deposits.certificatesPaidOut', lines });
    if (terms.breakRate) breakCertificates(catalog, book, ledger, period, terms.breakRate, terms.breakStays ?? renewalShare);
  }
}

/**
 * Certificates broken before they are due (08 §1, the early withdrawal penalty): a holder who
 * could have `market[product]` today gives up the penalty's months of interest where what the
 * better rate brings over the months left is more. What is broken is paid out less the penalty,
 * which the bank keeps against its interest expense; the share `stays` is opened again at
 * today's rate.
 */
function breakCertificates(catalog: Catalog, book: DepositBook, ledger: Ledger | null, period: number, market: ArrayLike<number>, stays: ArrayLike<number>): void {
  const { perPointOfGainPerMonth, mostPerMonth } = catalog.config.depositBehavior.earlyWithdrawal;
  const lines: PostingLine[] = [];
  let cash = 0;
  catalog.timeDeposits.forEach((i, ladder) => {
    const p = catalog.deposits[i];
    const today = market[i] as number;
    if (!p || !(today > 0)) return;
    const penaltyMonths = p.earlyWithdrawalPenaltyMonths ?? 0;
    const start = book.ladder.offsets[ladder] as number;
    const length = book.ladder.months[ladder] as number;
    let broken = 0;
    let penalty = 0;
    for (let k = 0; k < length; k++) {
      const held = book.ladder.balance[start + k] as number;
      if (held === 0) continue;
      const own = book.ladder.rate[start + k] as number;
      // Bucket k comes due at the start of the month k + 1 months on.
      const gain = ((today - own) * (k + 1) - own * penaltyMonths) / MONTHS_PER_YEAR;
      if (!(gain > 0)) continue;
      const out = roundHalfAway(held * Math.min(mostPerMonth, perPointOfGainPerMonth * gain));
      if (out === 0) continue;
      book.ladder.balance[start + k] = held - out;
      broken += out;
      penalty += roundHalfAway((out * own * penaltyMonths) / MONTHS_PER_YEAR);
    }
    if (broken === 0) return;
    penalty = Math.min(penalty, broken);
    const again = roundHalfAway((broken - penalty) * Math.min(1, Math.max(0, stays[i] as number)));
    placeOnLadder(book.ladder, 0, ladder, termOf(catalog, book, i), again, book.rate[i] as number);
    const gone = broken - again;
    book.balance[i] = (book.balance[i] as number) - gone;
    takeFrom(catalog, book, i, gone);
    book.brokenEarly[i] = broken;
    book.penalties[i] = penalty;
    lines.push(debit(p.ledger.balance, cents(gone), { product: p.id, kind: 'brokenEarly' }));
    if (penalty > 0 && p.ledger.interestExpense) lines.push(credit(p.ledger.interestExpense, cents(penalty), { product: p.id, kind: 'earlyWithdrawalPenalty' }));
    cash += gone - penalty;
  });
  if (!ledger || lines.length === 0) return;
  lines.push(credit(catalog.roles.cash, cents(cash)));
  post(catalog.chart, ledger, { period, phase: 'runoff', source: 'deposits.certificatesBroken', lines });
}

/** Which of a month's flows are money that came for the rate, and what new money is offered. */
export interface FlowTerms {
  /** Product × segment: the part of the inflow that comes for the rate, and the part of the withdrawals taken from such money; none of the first and a proportionate share of the second when left out. */
  readonly rateIn?: ArrayLike<number>;
  readonly rateOut?: ArrayLike<number>;
  /** By product: what a rate for new money adds for the month's new balances, and for how many months. */
  readonly promoAdd?: ArrayLike<number>;
  readonly promoMonths?: ArrayLike<number>;
}

/**
 * The month's new money and withdrawals, in cents, by product × segment: whose money arrives and
 * whose leaves. Given by product alone (an array as long as the catalog's products), new money is
 * taken to belong to the segments the product is for (`catalog.depositSplit`) and withdrawals
 * come from each segment by what it holds. Withdrawals stop at the balance. New certificate money
 * starts a certificate at today's rate; certificates are not withdrawn before they come due.
 */
export function applyDepositFlows(catalog: Catalog, book: DepositBook, ledger: Ledger, period: number, inflow: ArrayLike<number>, outflow: ArrayLike<number>, terms: FlowTerms = {}): void {
  const S = catalog.depositSegments.length;
  const P = catalog.deposits.length;
  const bySegment = (flows: ArrayLike<number>, what: string): boolean => {
    if (flows.length !== P && flows.length !== P * S) throw new RangeError(`deposit ${what} must be given by product, or by product and segment`);
    return flows.length === P * S && S > 1;
  };
  const arriving = bySegment(inflow, 'inflows');
  const leaving = bySegment(outflow, 'withdrawals');
  const { segmentBalance: held, rateBalance: forRate } = book;
  const lines: PostingLine[] = [];
  let net = 0;
  catalog.deposits.forEach((p, i) => {
    const ladder = catalog.ladderOf[i] as number;
    const row = i * S;
    const before = book.balance[i] as number;
    let added = 0;
    let removed = 0;
    const whole = (amount: number): number => {
      if (!Number.isSafeInteger(amount) || amount < 0) throw new RangeError(`deposit flows for ${p.id} must be non-negative whole numbers of cents, got ${amount}`);
      return amount;
    };
    // Program settlement can redeem same-month loads. The reconciled
    // tape authorizes the gross flows and no rate-shopper allocations.
    if(book.programs?.[p.id]&&leaving&&arriving){
      for(let s=0;s<S;s++){
        const cell=row+s, incoming=whole(inflow[cell] as number), outgoing=whole(outflow[cell] as number);
        const next=Number(held[cell])+incoming-outgoing;
        if(next<0||next&&!catalog.depositServes[cell])throw Error('Unfunded program settlement');
        held[cell]=next;added+=incoming;removed+=outgoing;
      }
    }else {
    // Withdrawals first, from the balances the month opened with.
    if (ladder < 0) {
      if (leaving) {
        for (let s = 0; s < S; s++) {
          const has = held[row + s] as number;
          const taken = Math.min(whole(outflow[row + s] as number), has);
          if (taken === 0) continue;
          // Of what a kind withdraws, the part named as money that came for the rate; otherwise that money's share.
          const rate = forRate[row + s] as number;
          const ofRate = Math.min(rate, taken, terms.rateOut ? whole(terms.rateOut[row + s] as number) : roundHalfAway(taken * (rate / has)));
          forRate[row + s] = Math.min(rate - ofRate, has - taken);
          held[row + s] = has - taken;
          removed += taken;
        }
      } else {
        removed = Math.min(whole(outflow[i] as number), before);
        takeFrom(catalog, book, i, removed);
      }
    }
    if (arriving) {
      for (let s = 0; s < S; s++) {
        const more = whole(inflow[row + s] as number);
        if (more === 0) continue;
        if (!catalog.depositServes[row + s]) throw new RangeError(`${p.id} is not a product for ${catalog.depositSegments[s]?.id}`);
        held[row + s] = (held[row + s] as number) + more;
        if (terms.rateIn) forRate[row + s] = (forRate[row + s] as number) + Math.min(more, whole(terms.rateIn[row + s] as number));
        added += more;
      }
    } else {
      added = whole(inflow[i] as number);
      apportion(added, catalog.depositSplit, row, S, held, row);
    }
    if (ladder >= 0) placeOnLadder(book.ladder, 0, ladder, termOf(catalog, book, i), added, book.rate[i] as number);
    // Balances on a rate for new money leave with the rest, in proportion; the month's new money joins them while the rate is offered.
    const promoted = book.promoBalance[i] as number;
    if (promoted > 0 && removed > 0 && before > 0) book.promoBalance[i] = promoted - Math.min(promoted, roundHalfAway(promoted * (removed / before)));
    const add = ladder < 0 && p.type !== 'nib' && terms.promoAdd ? (terms.promoAdd[i] as number) : 0;
    if (add > 0 && added > 0) {
      const was = book.promoBalance[i] as number;
      const now = was + added;
      book.promoAdd[i] = (book.promoAdd[i] as number) + (add - (book.promoAdd[i] as number)) * (added / now);
      book.promoMonths[i] = (book.promoMonths[i] as number) + ((terms.promoMonths ? (terms.promoMonths[i] as number) : 1) - (book.promoMonths[i] as number)) * (added / now);
      book.promoBalance[i] = now;
    }
    }
    book.balance[i] = before + added - removed;
    book.inflow[i] = added;
    book.outflow[i] = removed;
    if (added > 0) lines.push(credit(p.ledger.balance, cents(added), { product: p.id, kind: 'opened' }));
    if (removed > 0) lines.push(debit(p.ledger.balance, cents(removed), { product: p.id, kind: 'withdrawn' }));
    if(p.source==='correspondent'||book.programs?.[p.id]){
      if(added)lines.push(debit(catalog.roles.cash,cents(added),{product:p.id,kind:'incoming'}));
      if(removed)lines.push(credit(catalog.roles.cash,cents(removed),{product:p.id,kind:'outgoing'}));
    }else net += added - removed;
  });
  lines.push(net >= 0 ? debit(catalog.roles.cash, cents(net)) : credit(catalog.roles.cash, cents(-net)));
  post(catalog.chart, ledger, { period, phase: 'clearing', source: 'deposits.flows', lines });
}

/**
 * Hands a share of each kind of depositor's money to another bank, as a branch is sold with its
 * deposits (13 §7.3): `shares` by segment of `catalog.depositSegments`, the share of what the kind
 * holds in every product that goes, certificates among it (each of their months alike); the money
 * that came for the rate, and balances on a rate for new money, go in proportion. Posts nothing:
 * returns by product the cents taken out, for the caller to post against its cash.
 */
export function takeDepositShare(catalog: Catalog, book: DepositBook, shares: ArrayLike<number>): Float64Array {
  const S = catalog.depositSegments.length;
  const { segmentBalance: held, rateBalance: forRate } = book;
  const out = new Float64Array(catalog.deposits.length);
  const parts = new Array<number>(S).fill(0);
  catalog.deposits.forEach((_, i) => {
    const row = i * S;
    const before = book.balance[i] as number;
    if (!(before > 0)) return;
    let wanted = 0;
    for (let s = 0; s < S; s++) {
      const share = Math.min(1, Math.max(0, (shares[s] as number | undefined) ?? 0));
      parts[s] = Math.min(held[row + s] as number, roundHalfAway((held[row + s] as number) * share));
      wanted += parts[s] as number;
    }
    if (wanted <= 0) return;
    const ladder = catalog.ladderOf[i] as number;
    // A certificate goes whole with its months still to run, each month alike; the cents rounding leaves over come from the month that holds most.
    if (ladder >= 0) {
      const grid = book.ladder;
      const diff = wanted - withdrawFromLadder(grid, 0, ladder, wanted / before);
      if (diff !== 0) {
        const start = grid.offsets[ladder] as number;
        let most = start;
        for (let at = start; at < start + (grid.months[ladder] as number); at++) if ((grid.balance[at] as number) > (grid.balance[most] as number)) most = at;
        grid.balance[most] = (grid.balance[most] as number) - diff;
      }
    }
    const taken = wanted;
    for (let s = 0; s < S; s++) {
      const has = held[row + s] as number;
      const go = parts[s] as number;
      if (go <= 0) continue;
      forRate[row + s] = Math.min(has - go, (forRate[row + s] as number) - roundHalfAway((forRate[row + s] as number) * (go / has)));
      held[row + s] = has - go;
    }
    const promoted = book.promoBalance[i] as number;
    if (promoted > 0) book.promoBalance[i] = promoted - Math.min(promoted, roundHalfAway(promoted * (taken / before)));
    book.balance[i] = before - taken;
    out[i] = taken;
  });
  return out;
}

/**
 * Sells certificates of a product raised in Treasury outside the month's flows: the funding step
 * does when cash is short (08 §7.3). They open at `rate` for `termMonths`, are held by the
 * depositors of no county, and earn at once the half month a certificate earns in the month it
 * opens, the month's interest having been reckoned already.
 */
export function sellCertificates(catalog: Catalog, book: DepositBook, ledger: Ledger, period: number, product: number, amount: number, termMonths: number, rate: number): void {
  const p = catalog.deposits[product];
  const ladder = catalog.ladderOf[product] as number;
  if (!p || ladder < 0 || catalog.wholesaleSegment < 0 || !catalog.depositFunding[product]) throw new RangeError(`deposit product ${product} is not a certificate raised in Treasury`);
  if (!Number.isSafeInteger(amount) || amount < 0) throw new RangeError(`certificates sold must be a non-negative whole number of cents, got ${amount}`);
  if (amount === 0) return;
  placeOnLadder(book.ladder, 0, ladder, termMonths, amount, rate);
  const cell = product * catalog.depositSegments.length + catalog.wholesaleSegment;
  book.segmentBalance[cell] = (book.segmentBalance[cell] as number) + amount;
  book.balance[product] = (book.balance[product] as number) + amount;
  book.inflow[product] = (book.inflow[product] as number) + amount;
  post(catalog.chart, ledger, { period, phase: 'funding', source: 'deposits.certificatesSold', lines: [debit(catalog.roles.cash, cents(amount)), credit(p.ledger.balance, cents(amount), { product: p.id, kind: 'opened' })] });
  const interest = roundHalfAway((amount * rate) / (2 * MONTHS_PER_YEAR));
  if (interest > 0 && p.ledger.interestExpense) {
    book.accrued[product] = (book.accrued[product] as number) + interest;
    book.interest[product] = (book.interest[product] as number) + interest;
    post(catalog.chart, ledger, { period, phase: 'funding', source: 'deposits.interestAccrued', lines: [debit(p.ledger.interestExpense, cents(interest), { product: p.id }), credit(catalog.roles.accruedInterestPayable, cents(interest))] });
  }
}

/**
 * Money its owners move between the bank's own kinds of account as rates move (08 §3.4, "mix
 * shift"): out of the cells of `out` and into those of `into`, product × segment, cents. Each
 * kind of depositor moves only its own money, so the two add up segment by segment. No cash
 * moves. Money moved into a certificate opens one at today's rate; certificates are not moved
 * out of. `steps` is how far each shift went this month, which the book keeps count of.
 */
export function shiftDeposits(catalog: Catalog, book: DepositBook, ledger: Ledger, period: number, out: ArrayLike<number>, into: ArrayLike<number>, steps: ArrayLike<number>): void {
  const S = catalog.depositSegments.length;
  for (let j = 0; j < book.shifted.length; j++) book.shifted[j] = (book.shifted[j] as number) + (steps[j] as number);
  const { segmentBalance: held, rateBalance: forRate } = book;
  const lines: PostingLine[] = [];
  /** By product: what this call moves in, less what it moves out. */
  const net = new Float64Array(catalog.deposits.length);
  for (let s = 0; s < S; s++) {
    let leaving = 0;
    let arriving = 0;
    let ofRate = 0;
    catalog.deposits.forEach((p, i) => {
      const amount = out[i * S + s] as number;
      if (amount === 0) return;
      const has = held[i * S + s] as number;
      if (!Number.isSafeInteger(amount) || amount < 0 || amount > has || (catalog.ladderOf[i] as number) >= 0) throw new RangeError(`${amount} cents cannot be moved out of ${p.id} for ${catalog.depositSegments[s]?.id}`);
      const rate = forRate[i * S + s] as number;
      const moved = Math.min(rate, roundHalfAway(amount * (rate / has)));
      forRate[i * S + s] = rate - moved;
      held[i * S + s] = has - amount;
      book.balance[i] = (book.balance[i] as number) - amount;
      book.movedOut[i] = (book.movedOut[i] as number) + amount;
      net[i] = (net[i] as number) - amount;
      const promoted = book.promoBalance[i] as number;
      if (promoted > (book.balance[i] as number)) book.promoBalance[i] = book.balance[i] as number;
      leaving += amount;
      ofRate += moved;
    });
    catalog.deposits.forEach((_, i) => (arriving += into[i * S + s] as number));
    if (leaving !== arriving) throw new RangeError(`${catalog.depositSegments[s]?.id} moves ${leaving} cents out of its accounts and ${arriving} into others`);
    if (arriving === 0) continue;
    let rateLeft = ofRate;
    let left = arriving;
    catalog.deposits.forEach((p, i) => {
      const amount = into[i * S + s] as number;
      if (amount === 0) return;
      if (!Number.isSafeInteger(amount) || amount < 0 || !catalog.depositServes[i * S + s]) throw new RangeError(`${amount} cents cannot be moved into ${p.id} for ${catalog.depositSegments[s]?.id}`);
      // What came for the rate keeps to its share of what moved.
      const moved = left === amount ? rateLeft : Math.min(rateLeft, roundHalfAway(ofRate * (amount / arriving)));
      rateLeft -= moved;
      left -= amount;
      held[i * S + s] = (held[i * S + s] as number) + amount;
      forRate[i * S + s] = (forRate[i * S + s] as number) + moved;
      book.balance[i] = (book.balance[i] as number) + amount;
      book.movedIn[i] = (book.movedIn[i] as number) + amount;
      net[i] = (net[i] as number) + amount;
      const ladder = catalog.ladderOf[i] as number;
      if (ladder >= 0) placeOnLadder(book.ladder, 0, ladder, termOf(catalog, book, i), amount, book.rate[i] as number);
    });
  }
  catalog.deposits.forEach((p, i) => {
    const moved = net[i] as number;
    if (moved > 0) lines.push(credit(p.ledger.balance, cents(moved), { product: p.id, kind: 'movedIn' }));
    if (moved < 0) lines.push(debit(p.ledger.balance, cents(-moved), { product: p.id, kind: 'movedOut' }));
  });
  if (lines.length > 0) post(catalog.chart, ledger, { period, phase: 'runoff', source: 'deposits.movedBetweenAccounts', lines });
}

/** Interest for the month on the average of opening and closing balances. */
export function accrueDepositInterest(catalog: Catalog, book: DepositBook, ledger: Ledger, period: number): void {
  weighted(catalog, book, book.weightedEnd);
  accrueOnAverage(book.weightedBegin, book.weightedEnd, 1, MONTHS_PER_YEAR, true, book.interest);
  const lines: PostingLine[] = [];
  let total = 0;
  catalog.deposits.forEach((p, i) => {
    const interest = book.interest[i] as number;
    if (interest === 0 || !p.ledger.interestExpense) return;
    book.accrued[i] = (book.accrued[i] as number) + interest;
    lines.push(debit(p.ledger.interestExpense, cents(interest), { product: p.id }));
    total += interest;
  });
  lines.push(credit(catalog.roles.accruedInterestPayable, cents(total)));
  post(catalog.chart, ledger, { period, phase: 'accrual', source: 'deposits.interestAccrued', lines });
}

/**
 * What one kind of depositor holds over the insurance limit, cents: its balances times the share
 * of that kind's money that is in accounts over the limit, less what it has placed through a
 * reciprocal network, which comes back insured (08_deposits_funding_liquidity.md §4).
 */
export function segmentUninsured(catalog: Catalog, book: DepositBook, segment: number): number {
  const S = catalog.depositSegments.length;
  const share = catalog.uninsuredShare[segment] as number;
  let over = 0, programs=0;
  for (let i = 0; i < catalog.deposits.length; i++){
    const program=book.programs?.[catalog.deposits[i]?.id??''];
    if(program){
      if(book.segmentBalance[i*S+segment])programs+=program.uninsured;
      continue;
    }
    over += catalog.deposits[i]?.source==='correspondent'
    ? Number(book.segmentBalance[i*S+segment])
    : book.sweepUninsured!==undefined&&catalog.deposits[i]?.id==='sweep_brokerage'
    ? (catalog.depositSegments[segment]?.id==='wholesale'?book.sweepUninsured:0)
    : Math.round((book.segmentBalance[i * S + segment] as number) * share);
  }
  const placed = catalog.reciprocal >= 0 ? (book.segmentBalance[catalog.reciprocal * S + segment] as number) : 0;
  return programs+Math.max(0, over - placed);
}

/** What of the bank's deposits is over the insurance limit, cents (08_deposits_funding_liquidity.md §4). */
export function uninsuredDeposits(catalog: Catalog, book: DepositBook): number {
  let uninsured = 0;
  for (let s = 0; s < catalog.depositSegments.length; s++) uninsured += segmentUninsured(catalog, book, s);
  return uninsured;
}

/** Far less than any step the policy rate takes: two rates this close are the same rate. */
const RATE_STEP = 1e-9;

/** The rate paid on a product's balances today: on a certificate, what its ladder pays; on an account that holds nothing yet, what it offers. */
export function paidRate(catalog: Catalog, book: DepositBook, product: number): number {
  const p = catalog.deposits[product];
  if (!p || p.type === 'nib') return 0;
  const balance = book.balance[product] as number;
  const ladder = catalog.ladderOf[product] as number;
  if (ladder < 0) return (book.rate[product] as number) + (balance > 0 ? (book.paidAdd[product] as number) : 0);
  ladderTotals(book.ladder, book.ladderBalance, book.ladderWeighted);
  return balance > 0 ? (book.ladderWeighted[ladder] as number) / balance : (book.rate[product] as number);
}

/** The rate paid on interest-bearing deposits together, by balance; nothing while the bank has none. */
export function costOfInterestBearing(catalog: Catalog, book: DepositBook): number {
  let held = 0;
  let paid = 0;
  catalog.deposits.forEach((p, i) => {
    if (p.type === 'nib') return;
    held += book.balance[i] as number;
    paid += (book.balance[i] as number) * paidRate(catalog, book, i);
  });
  return held > 0 ? paid / held : 0;
}

/**
 * Month end: notes what the bank pays against the policy rate. The policy rate has turned once
 * it has come back far enough from where it had gone furthest: that month then becomes the point
 * betas are measured from.
 */
export function recordDepositCosts(catalog: Catalog, book: DepositBook, policyRate: number, month: number): void {
  const { record } = book;
  const farthest = (): void => {
    record.farMonth = month;
    record.farPolicyRate = policyRate;
    record.farCostAll = costOfInterestBearing(catalog, book);
    catalog.deposits.forEach((_, i) => (record.farCost[i] = paidRate(catalog, book, i)));
  };
  const turned = (): void => {
    record.turnMonth = record.farMonth;
    record.turnPolicyRate = record.farPolicyRate;
    record.turnCostAll = record.farCostAll;
    record.turnCost.set(record.farCost);
  };
  if (record.turnMonth < 0) {
    farthest();
    turned();
  } else if (record.direction === 0) {
    if (policyRate !== record.turnPolicyRate) {
      record.direction = Math.sign(policyRate - record.turnPolicyRate);
      farthest();
    }
  } else if ((policyRate - record.farPolicyRate) * record.direction > 0) {
    farthest();
  } else if ((record.farPolicyRate - policyRate) * record.direction >= catalog.config.depositBehavior.beta.turnMove - RATE_STEP) {
    turned();
    record.direction = -record.direction;
    farthest();
  }
}
