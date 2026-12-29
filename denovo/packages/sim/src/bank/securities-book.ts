/**
 * The player bank's securities, in integer cents (09_securities_alm_irr.md §1-§3). Every holding
 * was bought at par as a new issue, and is kept by class, by accounting designation and by the
 * month it comes due: one cell of a ladder, with the average coupon of what is in it. A bullet
 * pays interest monthly and its principal when due. A pool (a mortgage pass-through, a tranche,
 * loans to car buyers) pays level payments over its term and prepays as rates move, as the bank's
 * own mortgages do. Available-for-sale holdings are marked to fair value through other
 * comprehensive income; held-to-maturity holdings stay at cost.
 *
 * Holding to maturity is a promise: a sale or a transfer out of it, but for a security about to
 * come due, moves all of it to available for sale and closes it to the bank for a time
 * (`taintHeldToMaturity`). A security moved into it is moved at fair value: what it was then
 * worth over or under its cost stays in accumulated other comprehensive income and is amortized
 * over its remaining life, with no effect on income (`frozen`).
 *
 * Month order: beginSecuritiesMonth, buySecurities / sellSecurities / transfers, markSecurities,
 * and accrueSecuritiesInterest once the month's last trade is done (funding trades included).
 *
 * Interest is earned on the average of the holdings at the start and end of the month. The
 * start is taken before bonds that come due are repaid, so a bond earns half a month in the month
 * it is bought and half in the month it is repaid: its term in months, in all. A cell `k` of a
 * ladder comes due at the start of the month `k + 1` months on; a pool in it has `k + 1` payments
 * left, the first at the start of the coming month.
 */
import { exp, expm1, log1p } from '../core/dmath';
import { credit, debit, post, type Ledger, type PostingLine } from '../accounting/ledger';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import { balanceLeft } from '../credit/model';
import { createLadderGrid, ladderTotals, matureLadders, placeOnLadder, type LadderGrid } from '../kernels/ladder-grid';
import { accrueOnAverage, scheduledPrincipalShare, smmFromCpr } from '../kernels/loan-kernels';
import { securityLadder, type Catalog, type SecurityDesignation } from './catalog';
import { benchmarkRate, treasuryYield, type MarketRates } from './market-rates';
import { cohortCpr, turnoverMultiple } from './prepayment';
import { creditStress } from './sales';

/** What the month did to the portfolio beyond its trades, cents. */
export interface SecuritiesMonth {
  /** Principal of pools repaid on schedule, and ahead of it. */
  scheduled: number;
  prepaid: number;
  /** Interest exempt from federal tax: on bank-qualified municipal bonds, and on the others. */
  exemptQualified: number;
  openingQualified: number;
  openingOther: number;
  exemptOther: number;
  /** Gains less losses realized on sales. */
  realized: number;
  /** Moved to held to maturity, at par; and moved out of it when it was tainted. */
  transferred: number;
  reclassified: number;
}

const noMonth = (): SecuritiesMonth => ({ scheduled: 0, prepaid: 0, exemptQualified: 0, exemptOther: 0, openingQualified: 0, openingOther: 0, realized: 0, transferred: 0, reclassified: 0 });

export interface SecuritiesBook {
  /** Par by month due; ladder = class × 2 + (0 available for sale, 1 held to maturity). */
  ladder: LadderGrid;
  /** By cell, for a pool: what was bought of what the cell holds, which with its schedule says how much of it has prepaid. */
  made: Float64Array;
  /** By cell, for securities moved to held to maturity: what they were worth over (below zero: under) their cost when moved, not yet amortized, cents; and the total. */
  frozen: Float64Array;
  frozenTotal: number;
  /** Fair value less cost of available-for-sale holdings as last marked, cents. */
  unrealized: number;
  /** Interest earned but not yet collected, cents. */
  accrued: number;
  /** The first month in which the bank may again hold securities to maturity: 0 while nothing has closed it. */
  heldToMaturityFrom: number;
  /** By limit of the investment policy (`investing.ts`): 1 where the bank stood outside it at the last month end; and 1 while its unrealized losses stand over the share of capital the player is told at. */
  breached: Uint8Array;
  lossesFlagged: number;
  /** Par × coupon by ladder at the start of the month. */
  weightedBegin: Float64Array;
  /** This month's interest by ladder, cents. */
  interest: Float64Array;
  month: SecuritiesMonth;
  /** Working arrays, by ladder. */
  par: Float64Array;
  weightedEnd: Float64Array;
}

export function createSecuritiesBook(catalog: Catalog): SecuritiesBook {
  const months = catalog.securities.flatMap((c) => [c.maxMaturityMonths, c.maxMaturityMonths]);
  const perLadder = () => new Float64Array(months.length);
  const ladder = createLadderGrid(1, months, true);
  return {
    ladder,
    made: new Float64Array(ladder.cells),
    frozen: new Float64Array(ladder.cells),
    frozenTotal: 0,
    unrealized: 0,
    accrued: 0,
    heldToMaturityFrom: 0,
    breached: new Uint8Array(catalog.investmentLimits),
    lossesFlagged: 0,
    weightedBegin: perLadder(),
    interest: perLadder(),
    month: noMonth(),
    par: perLadder(),
    weightedEnd: perLadder(),
  };
}

/** True where the bank may put a security into held to maturity in `period`. */
export function heldToMaturityOpen(book: SecuritiesBook, period: number): boolean {
  return period >= book.heldToMaturityFrom;
}

/**
 * What stressed credit markets multiply a spread at rest by: 1 in ordinary markets, and where the
 * rates say nothing of credit spreads, up to the most the market for loans widens by.
 */
export function spreadMultiple(catalog: Catalog, rates: MarketRates): number {
  if (rates.creditSpread === undefined) return 1;
  return creditStress(catalog, rates.creditSpread - catalog.config.marketDynamics.loans.nonbank.normalSpread);
}

/**
 * Market yield of a new issue of a class at a maturity: its share of its benchmark (the Treasury
 * curve at the maturity where the class names none) plus the class's spread, widened in stressed
 * markets, and never below zero (a bond is not bought to pay its issuer).
 */
export function securityYield(catalog: Catalog, rates: MarketRates, classIndex: number, months: number): number {
  const c = catalog.securities[classIndex];
  if (!c) throw new RangeError(`no security class ${classIndex}`);
  const quoted = c.yield;
  const base = quoted.benchmark ? benchmarkRate(rates, quoted.benchmark) : treasuryYield(rates, months);
  const spread = quoted.widening > 0 ? quoted.spread * (1 + quoted.widening * (spreadMultiple(catalog, rates) - 1)) : quoted.spread;
  return Math.max(0, base * (quoted.ofBenchmark ?? 1) + spread);
}

/** Every market rate moved by `bump`: what duration is measured with. */
export function shiftRates(rates: MarketRates, bump: number): MarketRates {
  return { ...rates, fedFunds: rates.fedFunds + bump, iorb: rates.iorb + bump, sofr: rates.sofr + bump, prime: rates.prime + bump, mortgage30y: rates.mortgage30y + bump, curveYields: rates.curveYields.map((y) => y + bump) };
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

/**
 * 1 + x + … + x^(n−1), for x given as its distance from 1 (`d` = x − 1), so that a ratio a hair
 * from 1 loses nothing to rounding: (x^n − 1) / (x − 1), through expm1 and log1p.
 */
function geometric(d: number, n: number): number {
  if (!(d > -1)) return 1;
  // So near 1 that the next term of the series is all that is left of it.
  if (Math.abs(d) * n < 1e-9) return n * (1 + ((n - 1) * d) / 2);
  return expm1(n * log1p(d)) / d;
}

/**
 * Price per unit of what is owed on a pool with `months` level payments left, the first a month
 * away, at a market yield, where `smm` of what is still owed prepays each month. With nothing
 * prepaying and a coupon equal to the yield it is worth par; the faster it prepays, the nearer
 * par it stays whatever the yield.
 *
 * The balance after t payments is (1 − smm)^t of the scheduled balance, so the worth of its
 * payments is 1 + (c − y)/(1 + y) × Σ v^t × balance(t) over t = 0 … months − 1: two geometric sums.
 */
export function poolPrice(coupon: number, marketYield: number, months: number, smm: number): number {
  if (months <= 0) return 1;
  const c = coupon / MONTHS_PER_YEAR;
  const y = marketYield / MONTHS_PER_YEAR;
  // The month's discounting and prepayment together, as a distance from 1: (1 − smm) / (1 + y) − 1.
  const d = -(smm + y) / (1 + y);
  let owed: number;
  if (Math.abs(c) * months < 1e-8) {
    // No interest to speak of: the schedule is a straight line, (months − t) / months, added up month by month.
    owed = 0;
    let weight = 1;
    for (let t = 0; t < months; t++) {
      owed += (weight * (months - t)) / months;
      weight *= 1 + d;
    }
  } else {
    // The scheduled balance after t payments is (1 − a^(months − t)) / (1 − a^months), with a = 1 / (1 + c).
    const paid = -expm1(-months * log1p(c));
    // (1 − smm)(1 + c) / (1 + y) − 1, from the small quantities themselves.
    const d2 = (c - y - smm * (1 + c)) / (1 + y);
    owed = (geometric(d, months) - (1 - paid) * geometric(d2, months)) / paid;
  }
  return 1 + ((c - y) / (1 + y)) * owed;
}

/** An age at which every pool answers to rates in full. */
const SEASONED_MONTHS = 1200;

/**
 * The share of a pool still owed that prepays in a month. A new pool answers little to rates in
 * its first years; `seasoned` gives the pace of one that answers in full, which is what a price
 * for the rest of its life is reckoned on. `payments` is how many it has left, the
 * coming one included; `left` what is owed over what its schedule alone would have left;
 * `turnover` what the housing market and the season put on its ordinary pace.
 */
export function poolSmm(catalog: Catalog, classIndex: number, coupon: number, marketYield: number, payments: number, left: number, turnover = 1, seasoned = false): number {
  const pool = catalog.securityPool[classIndex];
  if (!pool) return 0;
  if (!pool.response) return pool.smm;
  const term = (catalog.securities[classIndex] as Catalog['securities'][number]).maxMaturityMonths;
  return smmFromCpr(cohortCpr(pool.response, catalog.config.prepayment.highestCpr, pool.cpr, coupon - marketYield, seasoned ? SEASONED_MONTHS : term - payments, left, turnover));
}

/** What a holding in cell `k` of a class's ladder is worth, per unit of par, at today's yields. `made` is what was bought of it, for a pool. */
export function holdingPrice(catalog: Catalog, rates: MarketRates, classIndex: number, coupon: number, k: number, par: number, made: number): number {
  const pool = catalog.securityPool[classIndex];
  if (!pool) return bulletPrice(coupon, securityYield(catalog, rates, classIndex, k), k);
  // A pool: the payment at the start of the coming month is worth what it pays, and the rest is a pool with one payment fewer.
  const payments = k + 1;
  const marketYield = securityYield(catalog, rates, classIndex, payments);
  const term = (catalog.securities[classIndex] as Catalog['securities'][number]).maxMaturityMonths;
  const scheduled = made > 0 ? made * balanceLeft(coupon, payments, term) : 0;
  // One pace for the rest of its life: that of a pool old enough to answer to rates in full.
  const smm = poolSmm(catalog, classIndex, coupon, marketYield, payments, scheduled > 0 ? par / scheduled : 1, 1, true);
  const stays = (1 - scheduledPrincipalShare(coupon, payments)) * (1 - smm);
  return 1 - stays + stays * poolPrice(coupon, marketYield, payments - 1, smm);
}

function costAccount(catalog: Catalog, designation: SecurityDesignation): string {
  return designation === 'afs' ? catalog.config.securities.ledger.availableForSale : catalog.config.securities.ledger.heldToMaturity;
}

/** Posts a change of `amount` (above zero: toward a gain) in what is frozen of securities moved to held to maturity, against `against`. */
function frozenLines(catalog: Catalog, amount: number, against: string): PostingLine[] {
  const { transferred } = catalog.config.securities.ledger;
  const size = cents(Math.abs(amount));
  return amount >= 0 ? [debit(transferred, size), credit(against, size)] : [debit(against, size), credit(transferred, size)];
}

/** What the month's market does to pools: the rates their borrowers could refinance at, the economy's values (null for one at rest) and the month of the year, from 1. */
export interface PoolMarket {
  readonly rates: MarketRates;
  readonly economy: ArrayLike<number> | null;
  readonly monthOfYear: number;
}

/**
 * Start of the month: last month's interest is collected, bonds that come due are repaid at par,
 * pools pay their month's principal, on schedule and ahead of it, and what is frozen of
 * securities moved to held to maturity is amortized. Without `market` a pool prepays at its pace
 * at rest.
 */
export function beginSecuritiesMonth(catalog: Catalog, book: SecuritiesBook, ledger: Ledger, period: number, market?: PoolMarket): void {
  const accounts = catalog.config.securities.ledger;
  post(catalog.chart, ledger, {
    period,
    phase: 'securities',
    source: 'securities.interestCollected',
    lines: [debit(catalog.roles.cash, cents(book.accrued)), credit(catalog.roles.accruedInterestReceivable, cents(book.accrued))],
  });
  book.accrued = 0;
  book.interest.fill(0);
  book.month = noMonth();
  // The month's opening holdings, bonds about to be repaid included.
  ladderTotals(book.ladder, book.par, book.weightedBegin);
  const opening = municipalPar(catalog, book);
  book.month.openingQualified = opening.qualified;
  book.month.openingOther = opening.other;
  // What is frozen of a security that comes due is amortized with it; the rest moves a month closer with its holding.
  let amortized = 0;
  const { offsets, months, balance } = book.ladder;
  for (let l = 0; l < months.length; l++) {
    const start = offsets[l] as number;
    const end = start + (months[l] as number);
    amortized += book.frozen[start] as number;
    book.frozen.copyWithin(start, start + 1, end);
    book.frozen[end - 1] = 0;
    book.made.copyWithin(start, start + 1, end);
    book.made[end - 1] = 0;
  }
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

  // Pools: the month's payment of principal, and what borrowers repay ahead of it.
  const paid: PostingLine[] = [];
  let principal = 0;
  catalog.securities.forEach((c, classIndex) => {
    const pool = catalog.securityPool[classIndex];
    if (!pool) return;
    const turnover = pool.response && market ? turnoverMultiple(pool.response, market.economy ? (market.economy[catalog.macro.layout.at.housePriceGrowth12m] as number) : null, market.monthOfYear) : 1;
    for (const designation of ['afs', 'htm'] as const) {
      const l = securityLadder(classIndex, designation);
      const start = offsets[l] as number;
      let out = 0;
      for (let k = 0, length = months[l] as number; k < length; k++) {
        const held = balance[start + k] as number;
        if (held === 0) continue;
        const coupon = book.ladder.rate[start + k] as number;
        // After the move a cell `k` has `k + 2` payments left, this month's included.
        const payments = k + 2;
        const scheduled = roundHalfAway(held * scheduledPrincipalShare(coupon, payments));
        const made = book.made[start + k] as number;
        const schedule = made > 0 ? made * balanceLeft(coupon, payments, c.maxMaturityMonths) : 0;
        const smm = market ? poolSmm(catalog, classIndex, coupon, securityYield(catalog, market.rates, classIndex, payments), payments, schedule > 0 ? held / schedule : 1, turnover) : pool.smm;
        const prepaid = roundHalfAway((held - scheduled) * smm);
        const gone = scheduled + prepaid;
        balance[start + k] = held - gone;
        book.month.scheduled += scheduled;
        book.month.prepaid += prepaid;
        out += gone;
        // What is frozen of a pool is amortized as it is repaid.
        const frozen = book.frozen[start + k] as number;
        if (frozen !== 0) {
          const part = roundHalfAway((frozen * gone) / held);
          book.frozen[start + k] = frozen - part;
          amortized += part;
        }
      }
      if (out === 0) continue;
      paid.push(credit(costAccount(catalog, designation), cents(out), { class: c.id, kind: 'repaid' }));
      principal += out;
    }
  });
  if (principal > 0) {
    paid.push(debit(catalog.roles.cash, cents(principal)));
    post(catalog.chart, ledger, { period, phase: 'securities', source: 'securities.principalRepaid', lines: paid });
  }

  // What is frozen is amortized in equal parts over the months a holding has left: holding by holding, since gains and losses that add to nothing are each still there.
  for (let l = 1; l < months.length; l += 2) {
    const start = offsets[l] as number;
    for (let k = 0, length = months[l] as number; k < length; k++) {
      const frozen = book.frozen[start + k] as number;
      if (frozen === 0) continue;
      const part = roundHalfAway(frozen / (k + 2));
      book.frozen[start + k] = frozen - part;
      amortized += part;
    }
  }
  if (amortized !== 0) {
    book.frozenTotal -= amortized;
    // A loss frozen in equity shrinks as it is amortized: the adjustment to what the securities are carried at moves back toward nothing, through other comprehensive income.
    post(catalog.chart, ledger, { period, phase: 'securities', source: 'securities.transferAmortized', lines: frozenLines(catalog, -amortized, accounts.transferredOci) });
  }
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
  if (purchase.designation === 'htm' && !heldToMaturityOpen(book, period)) throw new RangeError('the bank may hold nothing to maturity yet: it sold or moved securities out of held to maturity');
  if (amount === 0) return;
  const l = securityLadder(purchase.classIndex, purchase.designation);
  placeOnLadder(book.ladder, 0, l, maturityMonths, amount, securityYield(catalog, rates, purchase.classIndex, maturityMonths));
  if (catalog.securityPool[purchase.classIndex]) {
    const cell = (book.ladder.offsets[l] as number) + maturityMonths - 1;
    book.made[cell] = (book.made[cell] as number) + amount;
  }
  post(catalog.chart, ledger, {
    period,
    phase: 'securities',
    source: 'securities.purchased',
    lines: [debit(costAccount(catalog, purchase.designation), cents(amount), { class: c.id, maturityMonths }), credit(catalog.roles.cash, cents(amount))],
  });
}

/** Walks one ladder: the cell, par, coupon and position `k` of each holding (it comes due `k + 1` months on). */
function eachHolding(book: SecuritiesBook, ladder: number, visit: (cell: number, par: number, coupon: number, k: number) => void): void {
  const start = book.ladder.offsets[ladder] as number;
  const length = book.ladder.months[ladder] as number;
  for (let k = 0; k < length; k++) {
    const par = book.ladder.balance[start + k] as number;
    // Bucket k is repaid at the start of the month k + 1 months on, which is k months after this month's end.
    if (par !== 0) visit(start + k, par, book.ladder.rate[start + k] as number, k);
  }
}

/**
 * What each holding was last found to be worth, and at what rates: a month asks many times over
 * what the same securities are worth (every lender's collateral, the mark, the measures of
 * liquidity), and a pool's price takes a good deal of reckoning. An entry is used only where the
 * holding and every rate are what they were when it was written, so a value read here is the
 * value that would be reckoned afresh. It is no part of the state: a book that is copied or
 * opened from a save starts without one.
 */
interface ValueCache {
  /** The rates the entries of the current round were reckoned at, number by number. */
  rates: Float64Array;
  round: number;
  /** By cell: the round its entry belongs to (0: none), the holding it was reckoned for, and its worth, cents. */
  at: Int32Array;
  par: Float64Array;
  coupon: Float64Array;
  made: Float64Array;
  value: Float64Array;
}
const caches = new WeakMap<SecuritiesBook, ValueCache>();
/** Stands for a rate the market rates leave out. */
const NO_RATE = -1e300;

/** The book's cache, in a round of its own for these rates. */
function cacheFor(book: SecuritiesBook, rates: MarketRates): ValueCache {
  const { cells } = book.ladder;
  let cache = caches.get(book);
  if (!cache || cache.at.length !== cells) {
    cache = { rates: new Float64Array(0), round: 0, at: new Int32Array(cells), par: new Float64Array(cells), coupon: new Float64Array(cells), made: new Float64Array(cells), value: new Float64Array(cells) };
    caches.set(book, cache);
  }
  const { curveMonths, curveYields } = rates;
  const n = curveYields.length;
  const now = cache.rates.length === 6 + 2 * n ? cache.rates : new Float64Array(6 + 2 * n);
  let same = now === cache.rates;
  const put = (i: number, value: number) => {
    if (now[i] !== value) {
      now[i] = value;
      same = false;
    }
  };
  put(0, rates.fedFunds);
  put(1, rates.iorb);
  put(2, rates.sofr);
  put(3, rates.prime);
  put(4, rates.mortgage30y);
  put(5, rates.creditSpread ?? NO_RATE);
  for (let i = 0; i < n; i++) {
    put(6 + 2 * i, curveMonths[i] as number);
    put(7 + 2 * i, curveYields[i] as number);
  }
  if (!same) {
    cache.rates = now;
    cache.round += 1;
  }
  return cache;
}

/** What the holding in a cell would fetch at today's yields, cents. With `cache`, the value kept for the same holding at the same rates is used, and a value reckoned is kept. */
function cellValue(catalog: Catalog, book: SecuritiesBook, rates: MarketRates, classIndex: number, cell: number, par: number, coupon: number, k: number, cache: ValueCache | null): number {
  const made = book.made[cell] as number;
  if (cache && cache.at[cell] === cache.round && cache.par[cell] === par && cache.coupon[cell] === coupon && cache.made[cell] === made) return cache.value[cell] as number;
  const value = roundHalfAway(par * holdingPrice(catalog, rates, classIndex, coupon, k, par, made));
  if (cache) {
    cache.at[cell] = cache.round;
    cache.par[cell] = par;
    cache.coupon[cell] = coupon;
    cache.made[cell] = made;
    cache.value[cell] = value;
  }
  return value;
}

/** Fair value less cost of the available-for-sale holdings at today's yields, cents. */
export function unrealizedGain(catalog: Catalog, book: SecuritiesBook, rates: MarketRates): number {
  const cache = cacheFor(book, rates);
  let gain = 0;
  catalog.securities.forEach((_, classIndex) => {
    eachHolding(book, securityLadder(classIndex, 'afs'), (cell, par, coupon, k) => {
      gain += cellValue(catalog, book, rates, classIndex, cell, par, coupon, k, cache) - par;
    });
  });
  return gain;
}

/** What the held-to-maturity holdings would fetch at today's yields, less what they are carried at, cents: nowhere in the bank's accounts, and part of its capital all in (09 §3). */
export function heldToMaturityGain(catalog: Catalog, book: SecuritiesBook, rates: MarketRates): number {
  const cache = cacheFor(book, rates);
  let gain = 0;
  catalog.securities.forEach((_, classIndex) => {
    eachHolding(book, securityLadder(classIndex, 'htm'), (cell, par, coupon, k) => {
      gain += cellValue(catalog, book, rates, classIndex, cell, par, coupon, k, cache) - par;
    });
  });
  return gain - book.frozenTotal;
}

/**
 * What the holdings of one class and designation would fetch at given yields, cents. `passing`
 * is for rates asked about once and not again (a shock, to measure duration): nothing is read
 * from the values kept, and nothing kept.
 */
export function classMarketValue(catalog: Catalog, book: SecuritiesBook, rates: MarketRates, classIndex: number, designation: SecurityDesignation, passing = false): number {
  const cache = passing ? null : cacheFor(book, rates);
  let value = 0;
  eachHolding(book, securityLadder(classIndex, designation), (cell, par, coupon, k) => {
    value += cellValue(catalog, book, rates, classIndex, cell, par, coupon, k, cache);
  });
  return value;
}

/**
 * What the holdings of every class would fetch at given yields, by class, cents: those for sale
 * into `afs` and those held to maturity into `htm`. One pass over the book, for callers that
 * want every class (`passing` as for `classMarketValue`).
 */
export function classMarketValues(catalog: Catalog, book: SecuritiesBook, rates: MarketRates, afs: Float64Array, htm: Float64Array, passing = false): void {
  const cache = passing ? null : cacheFor(book, rates);
  const { offsets, months, balance, rate } = book.ladder;
  for (let l = 0; l < months.length; l++) {
    const classIndex = l >> 1;
    const start = offsets[l] as number;
    let value = 0;
    for (let k = 0, length = months[l] as number; k < length; k++) {
      const par = balance[start + k] as number;
      if (par !== 0) value += cellValue(catalog, book, rates, classIndex, start + k, par, rate[start + k] as number, k, cache);
    }
    (l % 2 === 0 ? afs : htm)[classIndex] = value;
  }
}

/** What every holding of one designation would fetch at today's yields, cents. */
export function marketValue(catalog: Catalog, book: SecuritiesBook, rates: MarketRates, designation: SecurityDesignation): number {
  let value = 0;
  catalog.securities.forEach((_, classIndex) => (value += classMarketValue(catalog, book, rates, classIndex, designation)));
  return value;
}

/** What the holdings of a class that `lots` names would fetch at today's yields, cents. */
export function lotsMarketValue(catalog: Catalog, book: SecuritiesBook, rates: MarketRates, period: number, classIndex: number, lots?: Lots): number {
  let value = 0;
  eachHolding(book, securityLadder(classIndex, lots?.designation ?? 'afs'), (cell, par, coupon, k) => {
    if (taken(lots, period, k)) value += cellValue(catalog, book, rates, classIndex, cell, par, coupon, k, null);
  });
  return value;
}

/**
 * Which holdings of a class a sale or a transfer takes: those of one designation (available for
 * sale unless said), coming due from month `dueFrom` to month `dueTo` of the game, both included
 * (all of them where neither is given). A holding is named by the month it comes due, which does
 * not change as it ages.
 */
export interface Lots {
  readonly designation?: SecurityDesignation;
  readonly dueFrom?: number;
  readonly dueTo?: number;
}

/** True where the holding in cell `k` of a ladder, in `period`, is one of `lots`. */
function taken(lots: Lots | undefined, period: number, k: number): boolean {
  const due = period + k + 1;
  return due >= (lots?.dueFrom ?? -Infinity) && due <= (lots?.dueTo ?? Infinity);
}

/**
 * Sells `share` of every holding of a class that `lots` names, at fair value. The difference from
 * cost is a realized gain or loss. Returns the cash received, cents. Whether a sale out of held
 * to maturity taints it is the caller's to see to (`taintsHeldToMaturity`). Each holding's part is
 * rounded to the cent; with `roundDown` it is rounded down, so that the sale takes no more than
 * `share` of the class's value: a sale of all that no pledge holds then leaves every pledge whole.
 */
export function sellSecurities(catalog: Catalog, book: SecuritiesBook, ledger: Ledger, period: number, rates: MarketRates, classIndex: number, share: number, lots?: Lots, roundDown = false): number {
  const c = catalog.securities[classIndex];
  if (!c) throw new RangeError(`no security class ${classIndex}`);
  if (!(share >= 0 && share <= 1)) throw new RangeError(`share to sell must be between 0 and 1, got ${share}`);
  const designation = lots?.designation ?? 'afs';
  const accounts = catalog.config.securities.ledger;
  let cost = 0;
  let proceeds = 0;
  let released = 0;
  eachHolding(book, securityLadder(classIndex, designation), (cell, par, coupon, k) => {
    if (!taken(lots, period, k)) return;
    const sold = roundDown ? Math.floor(par * share) : roundHalfAway(par * share);
    if (sold === 0) return;
    proceeds += roundHalfAway(sold * holdingPrice(catalog, rates, classIndex, coupon, k, par, book.made[cell] as number));
    book.ladder.balance[cell] = par - sold;
    book.made[cell] = ((book.made[cell] as number) * (par - sold)) / par;
    cost += sold;
    const frozen = book.frozen[cell] as number;
    if (frozen !== 0) {
      const part = sold === par ? frozen : roundHalfAway((frozen * sold) / par);
      book.frozen[cell] = frozen - part;
      released += part;
    }
  });
  if (cost === 0) return 0;
  const gain = proceeds - cost;
  book.month.realized += gain;
  const gains = designation === 'afs' ? accounts.realizedGains : accounts.realizedGainsHeldToMaturity;
  post(catalog.chart, ledger, {
    period,
    phase: 'securities',
    source: 'securities.sold',
    lines: [debit(catalog.roles.cash, cents(proceeds)), credit(costAccount(catalog, designation), cents(cost), { class: c.id }), gain >= 0 ? credit(gains, cents(gain), { class: c.id }) : debit(gains, cents(-gain), { class: c.id })],
  });
  // What was frozen of a security that is sold leaves equity with it.
  if (released !== 0) {
    book.frozenTotal -= released;
    post(catalog.chart, ledger, { period, phase: 'securities', source: 'securities.transferReleased', lines: frozenLines(catalog, -released, accounts.transferredOci) });
  }
  return proceeds;
}

/** True where selling the held-to-maturity holdings of a class that `lots` names would taint the rest: one of them is further from its maturity than the rule allows. */
export function taintsHeldToMaturity(catalog: Catalog, book: SecuritiesBook, period: number, classIndex: number, lots?: Lots): boolean {
  const near = catalog.config.investment.heldToMaturity.nearMaturityMonths;
  let far = false;
  eachHolding(book, securityLadder(classIndex, 'htm'), (_cell, _par, _coupon, k) => {
    if (taken(lots, period, k) && k + 1 > near) far = true;
  });
  return far;
}

/**
 * Moves `share` of the available-for-sale holdings of a class that `lots` names into held to
 * maturity, at fair value: what they are worth over or under their cost stays in accumulated
 * other comprehensive income, frozen, and is amortized over their remaining lives. Returns the
 * par moved, cents.
 */
export function transferToHeldToMaturity(catalog: Catalog, book: SecuritiesBook, ledger: Ledger, period: number, rates: MarketRates, classIndex: number, share: number, lots?: Lots): number {
  const c = catalog.securities[classIndex];
  if (!c) throw new RangeError(`no security class ${classIndex}`);
  if (!(share >= 0 && share <= 1)) throw new RangeError(`share to move must be between 0 and 1, got ${share}`);
  if (!heldToMaturityOpen(book, period)) throw new RangeError('the bank may hold nothing to maturity yet: it sold or moved securities out of held to maturity');
  const accounts = catalog.config.securities.ledger;
  const into = securityLadder(classIndex, 'htm');
  const to = book.ladder.offsets[into] as number;
  let moved = 0;
  let gain = 0;
  eachHolding(book, securityLadder(classIndex, 'afs'), (cell, par, coupon, k) => {
    if (!taken(lots, period, k)) return;
    const part = roundHalfAway(par * share);
    if (part === 0) return;
    const worth = roundHalfAway(part * holdingPrice(catalog, rates, classIndex, coupon, k, par, book.made[cell] as number)) - part;
    // The whole of a holding takes the whole of what was bought of it: worked out as a share it can come a hair from it, and leave a trace in a cell that holds nothing.
    const bought = book.made[cell] as number;
    const made = part === par ? bought : (bought * part) / par;
    book.ladder.balance[cell] = par - part;
    book.made[cell] = part === par ? 0 : bought - made;
    placeOnLadder(book.ladder, 0, into, k + 1, part, coupon);
    book.made[to + k] = (book.made[to + k] as number) + made;
    book.frozen[to + k] = (book.frozen[to + k] as number) + worth;
    moved += part;
    gain += worth;
  });
  if (moved === 0) return 0;
  // The mark on what was moved leaves the mark on what is for sale, and is carried with the securities held to maturity.
  book.unrealized -= gain;
  book.frozenTotal += gain;
  book.month.transferred += moved;
  post(catalog.chart, ledger, {
    period,
    phase: 'securities',
    source: 'securities.transferred',
    lines: [debit(accounts.heldToMaturity, cents(moved), { class: c.id }), credit(accounts.availableForSale, cents(moved), { class: c.id }), ...frozenLines(catalog, gain, accounts.unrealized)],
  });
  return moved;
}

/**
 * A sale or a transfer out of held to maturity breaks the promise it stood on: every security
 * held to maturity becomes available for sale, at fair value (the next mark takes the difference
 * to other comprehensive income), what was frozen of earlier transfers is released, and the bank
 * may hold nothing to maturity for the months the rule sets. Returns the par moved, cents.
 */
export function taintHeldToMaturity(catalog: Catalog, book: SecuritiesBook, ledger: Ledger, period: number): number {
  const accounts = catalog.config.securities.ledger;
  let moved = 0;
  catalog.securities.forEach((_, classIndex) => {
    const into = securityLadder(classIndex, 'afs');
    const to = book.ladder.offsets[into] as number;
    eachHolding(book, securityLadder(classIndex, 'htm'), (cell, par, coupon, k) => {
      placeOnLadder(book.ladder, 0, into, k + 1, par, coupon);
      book.made[to + k] = (book.made[to + k] as number) + (book.made[cell] as number);
      book.ladder.balance[cell] = 0;
      book.ladder.rate[cell] = 0;
      book.made[cell] = 0;
      book.frozen[cell] = 0;
      moved += par;
    });
  });
  book.heldToMaturityFrom = period + 1 + catalog.config.investment.heldToMaturity.taintMonths;
  const lines: PostingLine[] = moved > 0 ? [debit(accounts.availableForSale, cents(moved)), credit(accounts.heldToMaturity, cents(moved))] : [];
  if (book.frozenTotal !== 0) lines.push(...frozenLines(catalog, -book.frozenTotal, accounts.transferredOci));
  book.frozenTotal = 0;
  book.month.reclassified += moved;
  if (lines.length > 0) post(catalog.chart, ledger, { period, phase: 'securities', source: 'securities.heldToMaturityTainted', lines });
  return moved;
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
      if (c.tax === 'exemptQualified') book.month.exemptQualified += interest;
      else if (c.tax === 'exempt') book.month.exemptOther += interest;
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

/** Cost of the holdings whose interest is exempt from federal tax, cents: bank-qualified municipal bonds, and the others. */
export function exemptHoldings(catalog: Catalog, book: SecuritiesBook): { qualified: number; other: number } {
  ladderTotals(book.ladder, book.par, book.weightedEnd);
  return municipalPar(catalog, book);
}

function municipalPar(catalog: Catalog, book: SecuritiesBook) {
  let qualified = 0;
  let other = 0;
  catalog.securities.forEach((c, classIndex) => {
    if (c.tax === 'taxable') return;
    const held = (book.par[securityLadder(classIndex, 'afs')] as number) + (book.par[securityLadder(classIndex, 'htm')] as number);
    if (c.tax === 'exemptQualified') qualified += held;
    else other += held;
  });
  return { qualified, other };
}

/** What is wrong with the book's own records, or nothing: what is frozen is on securities held to maturity only and adds to its total, and a cell that holds nothing records nothing. */
export function securitiesProblems(catalog: Catalog, book: SecuritiesBook): string[] {
  const problems: string[] = [];
  const { offsets, months, balance } = book.ladder;
  let frozen = 0;
  for (let l = 0; l < months.length; l++) {
    const start = offsets[l] as number;
    const c = catalog.securities[l >> 1];
    for (let k = 0, length = months[l] as number; k < length; k++) {
      const held = balance[start + k] as number;
      const part = book.frozen[start + k] as number;
      const made = book.made[start + k] as number;
      if (part !== 0 && (l % 2 === 0 || held === 0 || !Number.isSafeInteger(part))) problems.push(`${part} cents are frozen on ${c?.id} holdings of ${held} that are not held to maturity`);
      if (made < 0 || (made > 0 && (held === 0 || !catalog.securityPool[l >> 1]))) problems.push(`${made} cents of ${c?.id} are recorded as bought where ${held} are held`);
      frozen += part;
    }
  }
  if (frozen !== book.frozenTotal) problems.push(`what is frozen on securities held to maturity adds to ${frozen} cents, and its total is ${book.frozenTotal}`);
  if (!Number.isInteger(book.heldToMaturityFrom) || book.heldToMaturityFrom < 0) problems.push(`held to maturity opens again in month ${book.heldToMaturityFrom}`);
  return problems;
}
