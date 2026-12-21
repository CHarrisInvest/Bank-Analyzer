/**
 * Hedges on the bank's own book (09_securities_alm_irr.md §6), in integer cents: a swap on which
 * the bank pays a fixed rate and receives a floating one, a swap the other way, and a cap and a
 * floor bought. The floating side of each follows one market rate and is settled every month.
 *
 * What a hedge is worth is reckoned on the Treasury curve: the rate the index is expected at in
 * each month to come, discounted at the yield for that month. A swap is struck at the fixed rate
 * that makes it worth nothing, with the dealer's spread against the bank; a cap or a floor is
 * paid for at the start, at what its months are worth on rates that move by a given volatility.
 *
 * Accounting (06 §2.3, simplified as 09 §6 has it: a hedge is taken to work exactly). Every hedge
 * is carried at what it is worth. For a fair-value hedge (the pay-fixed swap) the change is set
 * against what the hedged loans are carried at, and touches neither income nor equity. For a
 * cash-flow hedge (the others) it goes to other comprehensive income; an option's premium comes
 * out of it into income evenly over the option's life. What a hedge closed early brought or cost
 * is taken to income evenly over the months it had left.
 *
 * A hedge is accounted for as one only as far as there is something for it to hedge. Where the
 * hedges set against a kind of balance stood beyond it at a month end, that much of their notional
 * is taken out of hedge accounting at the next mark, from each in proportion: what that part had
 * gained or lost goes to income at once (what it hedged is gone), and its gains and losses after
 * go to income as they come. A part taken out is not put back.
 *
 * Month order: settleHedges, the month's orders (closeHedge, openHedge), markHedges,
 * undesignateHedges, settleCollateral.
 */
import { HEDGE_INSTRUMENTS, HEDGED_ITEMS, type HedgedItem, type HedgeInstrument } from '@denovo/config';
import { credit, debit, post, type PostingLine } from '../accounting/ledger';
import { exp, log1p, normalCdf } from '../core/dmath';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import type { PlayerBank } from './bank';
import { categoryAtLeast, type FundingStanding } from './borrowing';
import type { Catalog } from './catalog';
import { benchmarkRate, treasuryYield, type MarketRates } from './market-rates';
import { totalAssets } from './measures';

const CENTS = 100;

/** How each instrument is accounted for, what it is set against, and whose interest its settlements adjust (09 §6). */
export const HEDGE_ACCOUNTING: Readonly<Record<HedgeInstrument, 'fairValue' | 'cashFlow'>> = { payFixedSwap: 'fairValue', receiveFixedSwap: 'cashFlow', cap: 'cashFlow', floor: 'cashFlow' };
export const HEDGE_ITEM: Readonly<Record<HedgeInstrument, HedgedItem>> = { payFixedSwap: 'fixedAssets', receiveFixedSwap: 'floatingAssets', cap: 'funding', floor: 'floatingAssets' };

export const isSwap = (instrument: HedgeInstrument): boolean => instrument === 'payFixedSwap' || instrument === 'receiveFixedSwap';

export interface Hedge {
  id: number;
  instrument: HedgeInstrument;
  /** Cents. */
  notional: number;
  /** The fixed rate of a swap; the strike of a cap or a floor. */
  rate: number;
  /** The months it was written for, and the monthly settlements still to come. */
  termMonths: number;
  left: number;
  /** The month of the game it was struck in: it settles from the month after. */
  opened: number;
  /** What an option cost, and what of that has not yet been taken to income, cents. */
  premium: number;
  premiumLeft: number;
  /** What it was worth when last marked, cents: below zero where the bank owes on it. */
  value: number;
  /** What it paid the bank (below zero: cost it) in the last month it settled, cents. */
  settled: number;
  /** The share of its notional accounted for as a hedge: 1 when struck, less once it has outgrown what it hedges. */
  designated: number;
  /** What the part no longer accounted for as a hedge was worth when last marked, cents: its gains and losses are income. */
  outside: number;
}

/** What a hedge closed early brought (below zero: cost), not yet taken to income, and the months that is spread over. */
export interface DeferredHedge {
  instrument: HedgeInstrument;
  amount: number;
  left: number;
}

/** What the month did, cents. */
export interface HedgeMonth {
  /** Interest the hedges of assets received less paid, and the same for the hedges of funding. */
  assetInterest: number;
  fundingInterest: number;
  /** Premiums of options taken to income, and what hedges closed early added to it (below zero: took from it). */
  premiumExpensed: number;
  released: number;
  /** Interest on the cash posted with the dealer. */
  collateralInterest: number;
  /** Notional of hedges struck, closed and come to their end; premiums paid; and what closing brought (below zero: cost). */
  opened: number;
  closed: number;
  ended: number;
  premiumsPaid: number;
  closeProceeds: number;
  /** Notional taken out of hedge accounting, and what hedges no longer accounted for as such took to income (below zero: a loss). */
  undesignated: number;
  undesignatedIncome: number;
}

const noMonth = (): HedgeMonth => ({ assetInterest: 0, fundingInterest: 0, premiumExpensed: 0, released: 0, collateralInterest: 0, opened: 0, closed: 0, ended: 0, premiumsPaid: 0, closeProceeds: 0, undesignated: 0, undesignatedIncome: 0 });

export interface HedgeBook {
  held: Hedge[];
  deferred: DeferredHedge[];
  nextId: number;
  /** Cash posted with the dealer, cents. */
  collateral: number;
  /** By hedged item (`HEDGED_ITEMS`): 1 where the hedges set against it stood beyond it at the last month end. */
  beyond: Uint8Array;
  /** By hedged item: the notional of the hedges accounted for as such beyond what they hedge at the last month end, cents, taken out of hedge accounting at the next mark. */
  outgrown: Float64Array;
  month: HedgeMonth;
}

export function createHedgeBook(): HedgeBook {
  return { held: [], deferred: [], nextId: 1, collateral: 0, beyond: new Uint8Array(HEDGED_ITEMS.length), outgrown: new Float64Array(HEDGED_ITEMS.length), month: noMonth() };
}

/** The rate the index is expected at in each of the coming `months` months, a year, and what a dollar paid at each month's end is worth today: both from 1 to `months`. */
export interface HedgeCurve {
  readonly forward: Float64Array;
  readonly discount: Float64Array;
}

/**
 * The curve hedges are valued on. The coming month's rate is the index as it stands; each later
 * month's is what the Treasury curve implies for that month, as far above or below the curve's
 * short end as the index is today, and no lower than rates go.
 */
export function hedgeCurve(catalog: Catalog, rates: MarketRates, months: number): HedgeCurve {
  const { index, swapSpreadOverTreasury: spread } = catalog.config.hedges;
  const lowest = catalog.config.macro.curve.lowestYield;
  const now = benchmarkRate(rates, index);
  const forward = new Float64Array(months + 1);
  const discount = new Float64Array(months + 1);
  const first = treasuryYield(rates, 1);
  let before = 0;
  for (let t = 1; t <= months; t++) {
    const y = treasuryYield(rates, t);
    // The yield to month t is the average of the months' rates up to it: this month's is what takes the average from the one before.
    const implied = y * t - before;
    before = y * t;
    forward[t] = Math.max(Math.min(now, lowest), now + (implied - first));
    discount[t] = exp(-t * log1p(Math.max(-0.99, (y + spread) / MONTHS_PER_YEAR)));
  }
  discount[0] = 1;
  return { forward, discount };
}

/** What a dollar a year, paid monthly for `months` months, is worth today. */
export function annuity(curve: HedgeCurve, months: number): number {
  let total = 0;
  for (let t = 1; t <= months; t++) total += curve.discount[t] as number;
  return total / MONTHS_PER_YEAR;
}

/** The fixed rate at which a swap of `months` months is worth nothing today, before the dealer's spread. */
export function swapRate(catalog: Catalog, rates: MarketRates, months: number, curve: HedgeCurve = hedgeCurve(catalog, rates, months)): number {
  let weighted = 0;
  let total = 0;
  for (let t = 1; t <= months; t++) {
    weighted += (curve.discount[t] as number) * (curve.forward[t] as number);
    total += curve.discount[t] as number;
  }
  return total > 0 ? weighted / total : benchmarkRate(rates, catalog.config.hedges.index);
}

/** What a dealer takes a year from a bank with these assets (cents). */
export function dealerSpread(catalog: Catalog, assets: number): number {
  const rows = catalog.config.hedges.dealerSpread;
  const dollars = assets / CENTS;
  for (const row of rows) if (row.assetsBelow === null || dollars < row.assetsBelow) return row.spread;
  return rows[rows.length - 1]?.spread ?? 0;
}

const DENSITY = 0.3989422804014327;

/** What the right to receive a rate `forward` over `strike` (a call), or `strike` over `forward`, is worth where the rate is as likely to end `deviation` either side of `forward` (a normal distribution). */
export function optionOnRate(forward: number, strike: number, deviation: number, call: boolean): number {
  const over = call ? forward - strike : strike - forward;
  if (!(deviation > 0)) return Math.max(0, over);
  const d = over / deviation;
  return Math.max(0, over * normalCdf(d) + deviation * DENSITY * exp((-d * d) / 2));
}

/** What a hedge with `left` months to run is worth to the bank at these rates, cents (not rounded): below zero where the bank owes on it. */
export function hedgeWorth(catalog: Catalog, rates: MarketRates, instrument: HedgeInstrument, notional: number, rate: number, left: number, curve: HedgeCurve = hedgeCurve(catalog, rates, left)): number {
  if (!(left > 0)) return 0;
  const { volatility } = catalog.config.hedges;
  let worth = 0;
  for (let t = 1; t <= left; t++) {
    const forward = curve.forward[t] as number;
    let pays: number;
    if (instrument === 'payFixedSwap') pays = forward - rate;
    else if (instrument === 'receiveFixedSwap') pays = rate - forward;
    else pays = optionOnRate(forward, rate, volatility * Math.sqrt(t / MONTHS_PER_YEAR), instrument === 'cap');
    worth += (curve.discount[t] as number) * pays;
  }
  return (notional * worth) / MONTHS_PER_YEAR;
}

/** What all the bank's hedges are worth at these rates, cents (not rounded). */
export function hedgesWorth(catalog: Catalog, book: HedgeBook, rates: MarketRates): number {
  let longest = 0;
  for (const hedge of book.held) longest = Math.max(longest, hedge.left);
  if (longest === 0) return 0;
  const curve = hedgeCurve(catalog, rates, longest);
  let total = 0;
  for (const hedge of book.held) total += hedgeWorth(catalog, rates, hedge.instrument, hedge.notional, hedge.rate, hedge.left, curve);
  return total;
}

/** What a hedge pays the bank in a month in which the index stands at `index`, cents: below zero where the bank pays. */
export function hedgeSettlement(hedge: Pick<Hedge, 'instrument' | 'notional' | 'rate'>, index: number): number {
  const { instrument, notional, rate } = hedge;
  const pays = instrument === 'payFixedSwap' ? index - rate : instrument === 'receiveFixedSwap' ? rate - index : instrument === 'cap' ? Math.max(0, index - rate) : Math.max(0, rate - index);
  return roundHalfAway((notional * pays) / MONTHS_PER_YEAR);
}

/** The terms a dealer would write a new hedge on today. */
export interface HedgeQuote {
  /** The fixed rate of a swap, with the dealer's spread; the strike of an option. */
  readonly rate: number;
  /** What an option costs, cents; nothing for a swap. */
  readonly premium: number;
  /** The fixed rate at which a swap of the term is worth nothing: where an option is struck unless the bank names a strike. */
  readonly swapRate: number;
  /** What the dealer's spread comes to over the hedge's life, cents. */
  readonly dealerCost: number;
}

export function quoteHedge(catalog: Catalog, rates: MarketRates, assets: number, instrument: HedgeInstrument, notional: number, termMonths: number, strike?: number): HedgeQuote {
  const curve = hedgeCurve(catalog, rates, termMonths);
  const par = swapRate(catalog, rates, termMonths, curve);
  const spread = dealerSpread(catalog, assets);
  const dealerCost = roundHalfAway(notional * spread * annuity(curve, termMonths));
  if (instrument === 'payFixedSwap') return { rate: par + spread, premium: 0, swapRate: par, dealerCost };
  if (instrument === 'receiveFixedSwap') return { rate: Math.max(0, par - spread), premium: 0, swapRate: par, dealerCost };
  const { lowest, highest } = catalog.config.hedges.strike;
  const struck = Math.min(highest, Math.max(lowest, strike ?? par));
  return { rate: struck, premium: Math.max(1, roundHalfAway(hedgeWorth(catalog, rates, instrument, notional, struck, termMonths, curve)) + dealerCost), swapRate: par, dealerCost };
}

/** True where a dealer will write the bank a new hedge, on its capital. */
export function hedgingOpen(catalog: Catalog, standing: FundingStanding): boolean {
  return categoryAtLeast(standing.category, catalog.config.hedges.leastCategory);
}

/** What the bank's hedges come to, cents. */
export interface HedgeTotals {
  /** Hedges with a gain, and with a loss, each above zero. */
  readonly gains: number;
  readonly losses: number;
  /** What fair-value hedges, and those closed early, have added to what the hedged loans are carried at (below zero: taken off). */
  readonly adjustment: number;
  /** What cash-flow hedges, and those closed early, hold in accumulated other comprehensive income, before tax (below zero: a loss). */
  readonly oci: number;
  /** Notional by hedged item (`HEDGED_ITEMS`), and of swaps alone; and by hedged item, the notional accounted for as a hedge. */
  readonly notional: readonly number[];
  readonly swaps: number;
  readonly designated: readonly number[];
}

export function hedgeTotals(book: HedgeBook): HedgeTotals {
  let gains = 0;
  let losses = 0;
  let adjustment = 0;
  let oci = 0;
  let swaps = 0;
  const notional = HEDGED_ITEMS.map(() => 0);
  const designated = HEDGED_ITEMS.map(() => 0);
  for (const hedge of book.held) {
    if (hedge.value > 0) gains += hedge.value;
    else losses -= hedge.value;
    // What is no longer accounted for as a hedge has gone to income.
    const kept = hedge.value - hedge.outside;
    if (HEDGE_ACCOUNTING[hedge.instrument] === 'fairValue') adjustment -= kept;
    else oci += kept - hedge.premiumLeft;
    const item = HEDGED_ITEMS.indexOf(HEDGE_ITEM[hedge.instrument]);
    notional[item] = (notional[item] as number) + hedge.notional;
    designated[item] = (designated[item] as number) + (hedge.designated === 1 ? hedge.notional : hedge.notional * hedge.designated);
    if (isSwap(hedge.instrument)) swaps += hedge.notional;
  }
  for (const entry of book.deferred) {
    if (HEDGE_ACCOUNTING[entry.instrument] === 'fairValue') adjustment -= entry.amount;
    else oci += entry.amount;
  }
  return { gains, losses, adjustment: adjustment + 0, oci: oci + 0, notional, swaps, designated };
}

/** What cash-flow hedges hold in accumulated other comprehensive income, before tax, cents. */
export function hedgeOci(book: HedgeBook): number {
  return book.held.length === 0 && book.deferred.length === 0 ? 0 : hedgeTotals(book).oci;
}

/** A change in a balance as a posting line: an increase on the account's normal side. */
function move(account: string, change: number, normal: 'debit' | 'credit'): PostingLine {
  const amount = cents(Math.abs(change));
  return (change >= 0) === (normal === 'debit') ? debit(account, amount) : credit(account, amount);
}

/** The lines that take `amount` (above zero: income) into the interest of what the instrument hedges. */
function interestLine(catalog: Catalog, instrument: HedgeInstrument, amount: number): PostingLine {
  const { roles } = catalog;
  // A hedge of funding lowers what funding costs; a hedge of assets adds to what they earn.
  return HEDGE_ITEM[instrument] === 'funding' ? move(roles.hedgeFundingInterest, -amount, 'debit') : move(roles.hedgeAssetInterest, amount, 'credit');
}

/**
 * Start of the month's hedging: every hedge struck before this month settles a month's interest
 * at the index as it stands, an option's premium for the month is taken to income, and so is the
 * month's part of what hedges closed early brought or cost.
 */
export function settleHedges(catalog: Catalog, bank: PlayerBank, period: number, rates: MarketRates): void {
  const { roles, chart } = catalog;
  const book = bank.hedges;
  book.month = noMonth();
  if (book.held.length === 0 && book.deferred.length === 0) return;
  const index = benchmarkRate(rates, catalog.config.hedges.index);
  const lines: PostingLine[] = [];
  let cash = 0;
  let fromOci = 0;
  let fromAdjustment = 0;
  for (const hedge of book.held) {
    if (hedge.opened >= period) continue;
    const paid = hedgeSettlement(hedge, index);
    hedge.settled = paid;
    cash += paid;
    lines.push(interestLine(catalog, hedge.instrument, paid));
    if (HEDGE_ITEM[hedge.instrument] === 'funding') book.month.fundingInterest += paid;
    else book.month.assetInterest += paid;
    if (hedge.premiumLeft > 0) {
      const expensed = roundHalfAway(hedge.premiumLeft / hedge.left);
      hedge.premiumLeft -= expensed;
      lines.push(interestLine(catalog, hedge.instrument, -expensed));
      fromOci -= expensed;
      book.month.premiumExpensed += expensed;
    }
    hedge.left -= 1;
  }
  for (const entry of book.deferred) {
    const released = roundHalfAway(entry.amount / entry.left);
    entry.amount -= released;
    entry.left -= 1;
    lines.push(interestLine(catalog, entry.instrument, released));
    if (HEDGE_ACCOUNTING[entry.instrument] === 'fairValue') fromAdjustment += released;
    else fromOci += released;
    book.month.released += released;
  }
  book.deferred = book.deferred.filter((entry) => entry.left > 0);
  // What is taken to income comes out of other comprehensive income (a gain there is a credit), or off what was set against the hedged loans.
  lines.push(move(roles.cash, cash, 'debit'), move(roles.hedgeOci, -fromOci, 'credit'), move(roles.hedgeAdjustment, fromAdjustment, 'debit'));
  post(chart, bank.ledger, { period, phase: 'securities', source: 'hedges.settled', lines });
}

/**
 * Marks every hedge to what it is worth at the month's rates: a fair-value hedge against what the
 * hedged loans are carried at, a cash-flow hedge to other comprehensive income. A hedge that has
 * made its last settlement is worth nothing and leaves the book.
 */
export function markHedges(catalog: Catalog, bank: PlayerBank, period: number, rates: MarketRates): void {
  const { roles, chart } = catalog;
  const book = bank.hedges;
  if (book.held.length === 0) return;
  const before = hedgeTotals(book);
  let longest = 0;
  for (const hedge of book.held) longest = Math.max(longest, hedge.left);
  const curve = hedgeCurve(catalog, rates, Math.max(1, longest));
  let toOci = 0;
  let toAdjustment = 0;
  let toIncome = 0;
  for (const hedge of book.held) {
    let worth = roundHalfAway(hedgeWorth(catalog, rates, hedge.instrument, hedge.notional, hedge.rate, hedge.left, curve));
    // A bought option is never a debt.
    if (!isSwap(hedge.instrument)) worth = Math.max(0, worth);
    // The part no longer accounted for as a hedge takes its share of the change to income.
    const outside = hedge.designated === 1 ? 0 : roundHalfAway(worth * (1 - hedge.designated));
    const income = outside - hedge.outside;
    const change = worth - hedge.value - income;
    hedge.value = worth + 0;
    hedge.outside = outside + 0;
    toIncome += income;
    if (HEDGE_ACCOUNTING[hedge.instrument] === 'fairValue') toAdjustment += change;
    else toOci += change;
    if (hedge.left === 0) book.month.ended += hedge.notional;
  }
  book.month.undesignatedIncome += toIncome;
  const after = hedgeTotals(book);
  const lines = [move(roles.hedgeGains, after.gains - before.gains, 'debit'), move(roles.hedgeLosses, after.losses - before.losses, 'credit'), move(roles.hedgeOci, toOci, 'credit'), move(roles.hedgeAdjustment, -toAdjustment, 'debit')];
  if (toIncome !== 0) lines.push(move(roles.hedgesUndesignated, toIncome, 'credit'));
  post(chart, bank.ledger, { period, phase: 'securities', source: 'hedges.marked', lines });
  book.held = book.held.filter((hedge) => hedge.left > 0);
}

/**
 * After the month's mark: the notional that stood beyond what it hedges at the last month end
 * (`book.outgrown`) is taken out of hedge accounting, from each hedge set against that kind of
 * balance in proportion to what of it is still accounted for as a hedge. What the part taken out
 * had gained or lost, in other comprehensive income or against the hedged loans, goes to income;
 * so does what of an option's premium it had not yet taken there.
 */
export function undesignateHedges(catalog: Catalog, bank: PlayerBank, period: number): void {
  const { roles, chart } = catalog;
  const book = bank.hedges;
  if (!book.outgrown.some((amount) => amount > 0)) return;
  const designated = hedgeTotals(book).designated;
  let fromAdjustment = 0;
  let fromOci = 0;
  HEDGED_ITEMS.forEach((item, at) => {
    const over = book.outgrown[at] as number;
    const held = designated[at] as number;
    book.outgrown[at] = 0;
    if (!(over > 0) || !(held > 0)) return;
    const share = Math.min(1, over / held);
    for (const hedge of book.held) {
      if (HEDGE_ITEM[hedge.instrument] !== item || !(hedge.designated > 0)) continue;
      const moved = share === 1 ? hedge.value - hedge.outside : roundHalfAway((hedge.value - hedge.outside) * share);
      const premium = share === 1 ? hedge.premiumLeft : roundHalfAway(hedge.premiumLeft * share);
      book.month.undesignated += hedge.notional * hedge.designated * share;
      hedge.designated = share === 1 ? 0 : hedge.designated * (1 - share);
      hedge.outside += moved;
      hedge.premiumLeft -= premium;
      if (HEDGE_ACCOUNTING[hedge.instrument] === 'fairValue') fromAdjustment += moved;
      else fromOci += moved - premium;
    }
  });
  const income = fromAdjustment + fromOci;
  book.month.undesignatedIncome += income;
  if (income === 0 && fromAdjustment === 0) return;
  // What fair-value hedges had set against the hedged loans comes off them; what cash-flow hedges held in other comprehensive income comes out of it.
  post(chart, bank.ledger, { period, phase: 'securities', source: 'hedges.undesignated', lines: [move(roles.hedgeAdjustment, fromAdjustment, 'debit'), move(roles.hedgeOci, -fromOci, 'credit'), move(roles.hedgesUndesignated, income, 'credit')] });
}

/** The cash a dealer holds against the bank's swaps: a share of their notional, and what they have together lost. */
export function collateralRequired(catalog: Catalog, book: HedgeBook): number {
  let notional = 0;
  let worth = 0;
  for (const hedge of book.held) {
    if (!isSwap(hedge.instrument)) continue;
    notional += hedge.notional;
    worth += hedge.value;
  }
  return Math.ceil(notional * catalog.config.hedges.margin.initialShareOfNotional) + Math.max(0, -worth);
}

/** What cash posted with a dealer earns, a year. */
export function collateralRate(catalog: Catalog, rates: MarketRates): number {
  const { benchmark, spread } = catalog.config.hedges.margin.rate;
  return Math.max(0, benchmarkRate(rates, benchmark) + spread);
}

/** End of the month's hedging: the cash posted earns the month's interest, and is brought to what the dealer now requires. Returns the cash paid over; below zero where some came back. */
export function settleCollateral(catalog: Catalog, bank: PlayerBank, period: number, rates: MarketRates): number {
  const { roles, chart } = catalog;
  const book = bank.hedges;
  const interest = roundHalfAway((book.collateral * collateralRate(catalog, rates)) / MONTHS_PER_YEAR);
  if (interest > 0) post(chart, bank.ledger, { period, phase: 'securities', source: 'hedges.collateralInterest', lines: [debit(roles.cash, cents(interest)), credit(roles.hedgeCollateralInterest, cents(interest))] });
  book.month.collateralInterest = interest;
  const change = collateralRequired(catalog, book) - book.collateral;
  if (change !== 0) {
    post(chart, bank.ledger, { period, phase: 'securities', source: change > 0 ? 'hedges.collateralPosted' : 'hedges.collateralReturned', lines: [move(roles.hedgeCollateral, change, 'debit'), move(roles.cash, -change, 'debit')] });
    book.collateral += change;
  }
  return change;
}

/** A hedge to strike: its instrument, notional (cents) and term; an option's strike, where it is not struck at the swap rate for the term. */
export interface HedgeRequest {
  readonly instrument: HedgeInstrument;
  readonly notional: number;
  readonly termMonths: number;
  readonly strike?: number;
}

/**
 * Strikes a hedge at today's terms. `room` is how much more of what the instrument is set against
 * there is to hedge: the hedge is written for no more than that, and not at all where that is
 * less than the smallest a dealer writes. Returns the notional written, cents.
 */
export function openHedge(catalog: Catalog, bank: PlayerBank, period: number, rates: MarketRates, request: HedgeRequest, room: number): number {
  const config = catalog.config.hedges;
  const { roles, chart } = catalog;
  const book = bank.hedges;
  const terms = config.instruments[request.instrument];
  if (!terms) throw new RangeError(`no hedge "${String(request.instrument)}"`);
  if (!Number.isInteger(request.termMonths) || request.termMonths < terms.shortestMonths || request.termMonths > terms.longestMonths) throw new RangeError(`a ${request.instrument} runs ${terms.shortestMonths} to ${terms.longestMonths} months, got ${request.termMonths}`);
  if (!Number.isSafeInteger(request.notional) || request.notional < 0) throw new RangeError(`a hedge's notional must be a non-negative whole number of cents, got ${request.notional}`);
  const notional = Math.min(request.notional, Math.max(0, Math.floor(room)));
  if (notional < Math.round(config.smallestNotional * CENTS) || book.held.length >= config.mostHedges) return 0;
  const quote = quoteHedge(catalog, rates, totalAssets(catalog, bank.ledger.balances), request.instrument, notional, request.termMonths, request.strike);
  // An option is paid for now, and carried at what was paid until it is next marked.
  if (quote.premium > 0) post(chart, bank.ledger, { period, phase: 'securities', source: 'hedges.premiumPaid', lines: [debit(roles.hedgeGains, cents(quote.premium)), credit(roles.cash, cents(quote.premium))] });
  book.held.push({ id: book.nextId, instrument: request.instrument, notional, rate: quote.rate, termMonths: request.termMonths, left: request.termMonths, opened: period, premium: quote.premium, premiumLeft: quote.premium, value: quote.premium, settled: 0, designated: 1, outside: 0 });
  book.nextId += 1;
  book.month.opened += notional;
  book.month.premiumsPaid += quote.premium;
  return notional;
}

/** What closing a hedge today would bring, cents (below zero: cost): what it is worth, less the dealer's spread over the months it has left. */
export function closeValue(catalog: Catalog, rates: MarketRates, assets: number, hedge: Hedge): number {
  const curve = hedgeCurve(catalog, rates, Math.max(1, hedge.left));
  const worth = roundHalfAway(hedgeWorth(catalog, rates, hedge.instrument, hedge.notional, hedge.rate, hedge.left, curve));
  const cost = roundHalfAway(hedge.notional * dealerSpread(catalog, assets) * annuity(curve, hedge.left));
  return isSwap(hedge.instrument) ? worth - cost : Math.max(0, worth - cost);
}

/**
 * Closes a hedge before its end: the dealer pays, or is paid, what it is worth less its spread.
 * What that came to beyond what has already been taken to income stays where the hedge's gains
 * and losses were kept, and is taken to income over the months the hedge had left. Returns the
 * cash received (below zero: paid), or null where the bank holds no such hedge.
 */
export function closeHedge(catalog: Catalog, bank: PlayerBank, period: number, rates: MarketRates, id: number): number | null {
  const { roles, chart } = catalog;
  const book = bank.hedges;
  const at = book.held.findIndex((hedge) => hedge.id === id);
  const hedge = book.held[at];
  if (!hedge || hedge.left <= 0) return null;
  const proceeds = closeValue(catalog, rates, totalAssets(catalog, bank.ledger.balances), hedge);
  const fairValue = HEDGE_ACCOUNTING[hedge.instrument] === 'fairValue';
  // The hedge leaves the books at what it was carried at; what it brought over or under that goes where its gains and losses went: to income for the part no longer accounted for as a hedge.
  const over = proceeds - hedge.value;
  const overOutside = hedge.designated === 1 ? 0 : roundHalfAway(over * (1 - hedge.designated));
  const overKept = over - overOutside;
  const lines = [move(roles.cash, proceeds, 'debit'), hedge.value >= 0 ? credit(roles.hedgeGains, cents(hedge.value)) : debit(roles.hedgeLosses, cents(-hedge.value)), fairValue ? move(roles.hedgeAdjustment, -overKept, 'debit') : move(roles.hedgeOci, overKept, 'credit')];
  if (overOutside !== 0) lines.push(move(roles.hedgesUndesignated, overOutside, 'credit'));
  post(chart, bank.ledger, { period, phase: 'securities', source: 'hedges.closed', lines });
  book.month.undesignatedIncome += overOutside;
  const kept = proceeds - hedge.outside - overOutside;
  const deferred = fairValue ? kept : kept - hedge.premiumLeft;
  if (deferred !== 0) book.deferred.push({ instrument: hedge.instrument, amount: deferred, left: hedge.left });
  book.held.splice(at, 1);
  book.month.closed += hedge.notional;
  book.month.closeProceeds += proceeds;
  return proceeds;
}

/** Why the book does not hold together: a message for each fault; the ledger ties are `checkBank`'s. */
export function hedgeProblems(catalog: Catalog, book: HedgeBook): string[] {
  const problems: string[] = [];
  const whole = (what: string, value: number, signed = false) => {
    if (!Number.isSafeInteger(value) || (!signed && value < 0)) problems.push(`${what} is ${value} cents`);
  };
  whole('cash posted for hedges', book.collateral);
  const ids = new Set<number>();
  for (const hedge of book.held) {
    const terms = catalog.config.hedges.instruments[hedge.instrument];
    if (!terms || !(HEDGE_INSTRUMENTS as readonly string[]).includes(hedge.instrument)) {
      problems.push(`hedge ${hedge.id} is of no known kind`);
      continue;
    }
    if (ids.has(hedge.id) || hedge.id >= book.nextId) problems.push(`hedge ${hedge.id} is numbered twice, or out of turn`);
    ids.add(hedge.id);
    whole(`the notional of hedge ${hedge.id}`, hedge.notional);
    whole(`what hedge ${hedge.id} is worth`, hedge.value, isSwap(hedge.instrument));
    whole(`the premium of hedge ${hedge.id}`, hedge.premium);
    whole(`the premium of hedge ${hedge.id} not yet expensed`, hedge.premiumLeft);
    if (hedge.premiumLeft > hedge.premium) problems.push(`hedge ${hedge.id} has ${hedge.premiumLeft} cents of premium left of ${hedge.premium} paid`);
    if (!Number.isInteger(hedge.left) || hedge.left < 1 || hedge.left > hedge.termMonths) problems.push(`hedge ${hedge.id} has ${hedge.left} months left of ${hedge.termMonths}`);
    if (!Number.isFinite(hedge.rate) || hedge.rate < 0) problems.push(`hedge ${hedge.id} is struck at ${hedge.rate}`);
    if (!(hedge.designated >= 0 && hedge.designated <= 1)) problems.push(`hedge ${hedge.id} is accounted for as a hedge in a share of ${hedge.designated}`);
    whole(`what the part of hedge ${hedge.id} no longer a hedge is worth`, hedge.outside, true);
    if (hedge.designated === 1 && hedge.outside !== 0) problems.push(`hedge ${hedge.id} is all a hedge, and ${hedge.outside} cents of it is not`);
  }
  for (const entry of book.deferred) {
    whole('what a hedge closed early left to take to income', entry.amount, true);
    if (!Number.isInteger(entry.left) || entry.left < 1) problems.push(`what a hedge closed early left is spread over ${entry.left} months`);
  }
  return problems;
}

// 09 §6. Separate trading contracts, never entries in HedgeBook. Both
// parties reference prime. Carry today's prime/SOFR basis into forwards.
export interface ClientLeg {
  party:string; opened:number; end:number; notional:number; fixed:number;
  receiveFixed:boolean; interval:number; fixing:number; next:number;
}
export function clientValue(c:Catalog,r:MarketRates,x:ClientLeg,m:number){
  const months=x.end-m;
  if(months<=0)return 0;
  const curve=hedgeCurve(c,r,months);
  let value=0,index=x.fixing;
  for(let t=1;t<=months;t++){
    if(m+t>=x.next&&(m+t-x.next)%x.interval===0)
      index=r.prime+Number(curve.forward[t])-benchmarkRate(r,c.config.hedges.index);
    value+=(x.fixed-index)*Number(curve.discount[t]);
  }
  return roundHalfAway((x.receiveFixed?1:-1)*x.notional*value/MONTHS_PER_YEAR);
}
export function clientPar(c:Catalog,r:MarketRates,months:number){
  return swapRate(c,r,months)+r.prime-benchmarkRate(r,c.config.hedges.index);
}
export function clientCoupon(x:ClientLeg,m:number,prime:number){
  const reset=m>=x.next;
  const fixing=reset?prime:x.fixing;
  return {leg:{...x,fixing,next:reset?m+x.interval:x.next},
    due:roundHalfAway((x.receiveFixed?1:-1)*x.notional*(x.fixed-fixing)/MONTHS_PER_YEAR)};
}
