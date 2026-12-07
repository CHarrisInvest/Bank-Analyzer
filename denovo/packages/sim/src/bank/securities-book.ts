/**
 * The player bank's securities, in integer cents: bullet bonds bought at par, laid out on a
 * ladder by the month they come due, one ladder per class and accounting designation
 * (09_securities_alm_irr.md §1-§3). Available-for-sale holdings are marked to fair value through
 * other comprehensive income; held-to-maturity holdings stay at cost.
 *
 * Month order: beginSecuritiesMonth, buySecurities / sellSecurities, markSecurities, and
 * accrueSecuritiesInterest once the month's last trade is done (funding trades included).
 *
 * Interest is earned on the average of the holdings at the start and end of the month. The
 * start is taken before bonds that come due are repaid, so a bond earns half a month in the month
 * it is bought and half in the month it is repaid: its term in months, in all.
 */
import { exp, log1p } from '../core/dmath';
import { credit, debit, post, type Ledger, type PostingLine } from '../accounting/ledger';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import { createLadderGrid, ladderTotals, matureLadders, placeOnLadder, type LadderGrid } from '../kernels/ladder-grid';
import { accrueOnAverage } from '../kernels/loan-kernels';
import { securityLadder, type Catalog, type SecurityDesignation } from './catalog';
import { treasuryYield, type MarketRates } from './market-rates';

export interface SecuritiesBook {
  /** Par by month due; ladder = class × 2 + (0 available for sale, 1 held to maturity). */
  ladder: LadderGrid;
  /** Fair value less cost of available-for-sale holdings as last marked, cents. */
  unrealized: number;
  /** Interest earned but not yet collected, cents. */
  accrued: number;
  /** Par × coupon by ladder at the start of the month. */
  weightedBegin: Float64Array;
  /** This month's interest by ladder, cents. */
  interest: Float64Array;
  /** Working arrays, by ladder. */
  par: Float64Array;
  weightedEnd: Float64Array;
}

export function createSecuritiesBook(catalog: Catalog): SecuritiesBook {
  const months = catalog.securities.flatMap((c) => [c.maxMaturityMonths, c.maxMaturityMonths]);
  const perLadder = () => new Float64Array(months.length);
  return { ladder: createLadderGrid(1, months, true), unrealized: 0, accrued: 0, weightedBegin: perLadder(), interest: perLadder(), par: perLadder(), weightedEnd: perLadder() };
}

/**
 * Market yield of a class at a maturity: the Treasury curve plus the class's spread, and never
 * below zero (a bond is not bought to pay its issuer).
 */
export function securityYield(catalog: Catalog, rates: MarketRates, classIndex: number, months: number): number {
  const c = catalog.securities[classIndex];
  if (!c) throw new RangeError(`no security class ${classIndex}`);
  return Math.max(0, treasuryYield(rates, months) + c.spread);
}

/**
 * Price per unit of par of a bullet bond paying its coupon monthly, `months` from maturity, at a
 * market yield. A bond whose coupon equals the yield is worth par.
 */
export function bulletPrice(coupon: number, marketYield: number, months: number): number {
  if (months <= 0) return 1;
  const y = marketYield / MONTHS_PER_YEAR;
  const c = coupon / MONTHS_PER_YEAR;
  if (Math.abs(y) < 1e-12) return 1 + c * months;
  const v = exp(-months * log1p(y));
  return (c / y) * (1 - v) + v;
}

function costAccount(catalog: Catalog, designation: SecurityDesignation): string {
  return designation === 'afs' ? catalog.config.securities.ledger.availableForSale : catalog.config.securities.ledger.heldToMaturity;
}

/** Start of the month: last month's interest is collected and bonds that come due are repaid at par. */
export function beginSecuritiesMonth(catalog: Catalog, book: SecuritiesBook, ledger: Ledger, period: number): void {
  post(catalog.chart, ledger, {
    period,
    phase: 'securities',
    source: 'securities.interestCollected',
    lines: [debit(catalog.roles.cash, cents(book.accrued)), credit(catalog.roles.accruedInterestReceivable, cents(book.accrued))],
  });
  book.accrued = 0;
  book.interest.fill(0);
  // The month's opening holdings, bonds about to be repaid included.
  ladderTotals(book.ladder, book.par, book.weightedBegin);
  matureLadders(book.ladder, book.par, book.weightedEnd);
  const lines: PostingLine[] = [];
  let repaid = 0;
  catalog.securities.forEach((c, classIndex) => {
    for (const designation of ['afs', 'htm'] as const) {
      const due = book.par[securityLadder(classIndex, designation)] as number;
      if (due === 0) continue;
      lines.push(credit(costAccount(catalog, designation), cents(due), { class: c.id, kind: 'matured' }));
      repaid += due;
    }
  });
  lines.push(debit(catalog.roles.cash, cents(repaid)));
  post(catalog.chart, ledger, { period, phase: 'securities', source: 'securities.matured', lines });
}

export interface SecurityPurchase {
  readonly classIndex: number;
  readonly designation: SecurityDesignation;
  readonly maturityMonths: number;
  /** Par to buy, cents. */
  readonly amount: number;
}

/** Buys bonds at par, with a coupon equal to today's market yield for the class and maturity. */
export function buySecurities(catalog: Catalog, book: SecuritiesBook, ledger: Ledger, period: number, rates: MarketRates, purchase: SecurityPurchase): void {
  const c = catalog.securities[purchase.classIndex];
  if (!c) throw new RangeError(`no security class ${purchase.classIndex}`);
  const { amount, maturityMonths } = purchase;
  if (!Number.isSafeInteger(amount) || amount < 0) throw new RangeError(`purchase amount must be a non-negative whole number of cents, got ${amount}`);
  if (!Number.isInteger(maturityMonths) || maturityMonths < c.minMaturityMonths || maturityMonths > c.maxMaturityMonths) {
    throw new RangeError(`${c.name} are bought with ${c.minMaturityMonths} to ${c.maxMaturityMonths} months to maturity, got ${maturityMonths}`);
  }
  if (amount === 0) return;
  placeOnLadder(book.ladder, 0, securityLadder(purchase.classIndex, purchase.designation), maturityMonths, amount, securityYield(catalog, rates, purchase.classIndex, maturityMonths));
  post(catalog.chart, ledger, {
    period,
    phase: 'securities',
    source: 'securities.purchased',
    lines: [debit(costAccount(catalog, purchase.designation), cents(amount), { class: c.id, maturityMonths }), credit(catalog.roles.cash, cents(amount))],
  });
}

/** Walks one ladder: par, coupon and months to maturity of each holding. */
function eachHolding(book: SecuritiesBook, ladder: number, visit: (cell: number, par: number, coupon: number, monthsLeft: number) => void): void {
  const start = book.ladder.offsets[ladder] as number;
  const length = book.ladder.months[ladder] as number;
  for (let k = 0; k < length; k++) {
    const par = book.ladder.balance[start + k] as number;
    // Bucket k is repaid at the start of the month k + 1 months on, which is k months after this month's end.
    if (par !== 0) visit(start + k, par, book.ladder.rate[start + k] as number, k);
  }
}

/** Fair value less cost of the available-for-sale holdings at today's yields, cents. */
export function unrealizedGain(catalog: Catalog, book: SecuritiesBook, rates: MarketRates): number {
  let gain = 0;
  catalog.securities.forEach((_, classIndex) => {
    eachHolding(book, securityLadder(classIndex, 'afs'), (_cell, par, coupon, monthsLeft) => {
      gain += roundHalfAway(par * bulletPrice(coupon, securityYield(catalog, rates, classIndex, monthsLeft), monthsLeft)) - par;
    });
  });
  return gain;
}

/** What the holdings of one class and designation would fetch at today's yields, cents. */
export function classMarketValue(catalog: Catalog, book: SecuritiesBook, rates: MarketRates, classIndex: number, designation: SecurityDesignation): number {
  let value = 0;
  eachHolding(book, securityLadder(classIndex, designation), (_cell, par, coupon, monthsLeft) => {
    value += roundHalfAway(par * bulletPrice(coupon, securityYield(catalog, rates, classIndex, monthsLeft), monthsLeft));
  });
  return value;
}

/** What every holding of one designation would fetch at today's yields, cents. */
export function marketValue(catalog: Catalog, book: SecuritiesBook, rates: MarketRates, designation: SecurityDesignation): number {
  let value = 0;
  catalog.securities.forEach((_, classIndex) => (value += classMarketValue(catalog, book, rates, classIndex, designation)));
  return value;
}

/**
 * Sells `share` of every available-for-sale holding of a class at fair value. The difference
 * from cost is a realized gain or loss. Returns the cash received, cents.
 */
export function sellSecurities(catalog: Catalog, book: SecuritiesBook, ledger: Ledger, period: number, rates: MarketRates, classIndex: number, share: number): number {
  const c = catalog.securities[classIndex];
  if (!c) throw new RangeError(`no security class ${classIndex}`);
  if (!(share >= 0 && share <= 1)) throw new RangeError(`share to sell must be between 0 and 1, got ${share}`);
  let cost = 0;
  let proceeds = 0;
  eachHolding(book, securityLadder(classIndex, 'afs'), (cell, par, coupon, monthsLeft) => {
    const sold = roundHalfAway(par * share);
    book.ladder.balance[cell] = par - sold;
    cost += sold;
    proceeds += roundHalfAway(sold * bulletPrice(coupon, securityYield(catalog, rates, classIndex, monthsLeft), monthsLeft));
  });
  const gain = proceeds - cost;
  const gains = catalog.config.securities.ledger.realizedGains;
  post(catalog.chart, ledger, {
    period,
    phase: 'securities',
    source: 'securities.sold',
    lines: [
      debit(catalog.roles.cash, cents(proceeds)),
      credit(catalog.config.securities.ledger.availableForSale, cents(cost), { class: c.id }),
      gain >= 0 ? credit(gains, cents(gain), { class: c.id }) : debit(gains, cents(-gain), { class: c.id }),
    ],
  });
  return proceeds;
}

/** Marks available-for-sale holdings to fair value; the change goes to other comprehensive income. */
export function markSecurities(catalog: Catalog, book: SecuritiesBook, ledger: Ledger, period: number, rates: MarketRates): void {
  const target = unrealizedGain(catalog, book, rates);
  const change = target - book.unrealized;
  book.unrealized = target;
  const { unrealized, unrealizedOci } = catalog.config.securities.ledger;
  const amount = cents(Math.abs(change));
  post(catalog.chart, ledger, {
    period,
    phase: 'securities',
    source: 'securities.marked',
    lines: change >= 0 ? [debit(unrealized, amount), credit(unrealizedOci, amount)] : [debit(unrealizedOci, amount), credit(unrealized, amount)],
  });
}

/** Interest for the month on the average of opening and closing holdings. Call after the month's last trade. */
export function accrueSecuritiesInterest(catalog: Catalog, book: SecuritiesBook, ledger: Ledger, period: number): void {
  ladderTotals(book.ladder, book.par, book.weightedEnd);
  accrueOnAverage(book.weightedBegin, book.weightedEnd, 1, MONTHS_PER_YEAR, true, book.interest);
  const lines: PostingLine[] = [];
  let total = 0;
  catalog.securities.forEach((c, classIndex) => {
    for (const designation of ['afs', 'htm'] as const) {
      const interest = book.interest[securityLadder(classIndex, designation)] as number;
      if (interest === 0) continue;
      lines.push(credit(c.interestIncome, cents(interest), { class: c.id, designation }));
      total += interest;
    }
  });
  book.accrued += total;
  lines.push(debit(catalog.roles.accruedInterestReceivable, cents(total)));
  post(catalog.chart, ledger, { period, phase: 'accrual', source: 'securities.interestAccrued', lines });
}

/** Cost of holdings by designation, cents. */
export function securitiesCost(catalog: Catalog, book: SecuritiesBook): { afs: number; htm: number } {
  ladderTotals(book.ladder, book.par, book.weightedEnd);
  let afs = 0;
  let htm = 0;
  catalog.securities.forEach((_, classIndex) => {
    afs += book.par[securityLadder(classIndex, 'afs')] as number;
    htm += book.par[securityLadder(classIndex, 'htm')] as number;
  });
  return { afs, htm };
}
