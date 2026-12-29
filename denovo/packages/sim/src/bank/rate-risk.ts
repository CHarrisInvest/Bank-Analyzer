import type {Servicer} from '@denovo/config';
import {strip} from '../businesses/servicing-economics';
import {worth as dealerWorth} from '../businesses/capital-markets-book';
import {notePrice} from '../corporate/bank-notes';
/**
 * Interest-rate risk (09_securities_alm_irr.md §4, §5), measured on the bank's positions
 * (`rate-positions.ts`):
 *
 * - the gap report: what reprices or comes due in each span of time, assets less liabilities;
 * - net interest income with the balance sheet held as it is: each balance replaced, as it comes
 *   due, by one like it at the rates of the day, under each shock to rates;
 * - the economic value of equity: what the bank's assets are worth less what its liabilities
 *   are, at today's rates and at once after each shock;
 * - the board's limits on both, and whether what the bank assumes of its deposits without a
 *   term is what they have done.
 *
 * Net interest income on the balance sheet as it will grow is the forecast engine's (`game/loop.ts`).
 */
import { RATE_RISK_MEASURES, type RateRiskMeasure, type RateScenario } from '@denovo/config';
import { MONTHS_PER_YEAR } from '../core/time';
import { runoffCurve, worth } from '../kernels/cash-flows';
import type { PlayerBank } from './bank';
import type { Catalog } from './catalog';
import { costOfInterestBearing, type DepositBook } from './deposit-book';
import { clientValue,HEDGE_ACCOUNTING, hedgesWorth, hedgeWorth, quoteHedge } from './hedges';
import { portfolioValue } from './investing';
import type { MarketRates } from './market-rates';
import { netAssets, totalDeposits } from './measures';
import { lastingSpeeds } from './prepayment';
import { hedgePositions, keyRate, keyTenor, lineIsAsset, lineIsHedge, lineOffGap, RATE_LINES, type Position } from './rate-positions';
import { securitiesCost } from './securities-book';

/** What the bank keeps of its interest-rate risk from month to month. */
export interface RateRiskBook {
  /** By limit (`rateLimitIds`): 1 where the bank stood outside it at the last month end. */
  breached: Uint8Array;
  /** 1 where an assumption about deposits without a term was last found to differ from what they did: the betas, then the lives. */
  flagged: Uint8Array;
  /** The share of the bank's deposits without a term withdrawn in a month, averaged over the last year; and the months it has been watched. */
  decay: number;
  observed: number;
}

export function createRateRiskBook(catalog: Catalog): RateRiskBook {
  return { breached: new Uint8Array(rateLimitIds(catalog).length), flagged: new Uint8Array(ASSUMPTIONS.length), decay: 0, observed: 0 };
}

/** The assumptions the bank is held to what its deposits did. */
export const ASSUMPTIONS = ['beta', 'decay'] as const;
export type AssumptionKind = (typeof ASSUMPTIONS)[number];

/** The board's limits (09 §5): for each measure, the most it may fall for a move of each size in rates, either way. */
export interface RateRiskLimits {
  netInterestIncome: number[];
  economicValue: number[];
}

export function houseRateRiskLimits(catalog: Catalog): RateRiskLimits {
  const { limits } = catalog.config.rateRisk;
  return { netInterestIncome: limits.netInterestIncome.map((entry) => entry.house), economicValue: limits.economicValue.map((entry) => entry.house) };
}

/** The limits in the order they are judged and kept: each measure, by size of move, named by the move in basis points ("netInterestIncome.200"). */
export function rateLimitIds(catalog: Catalog): string[] {
  const { shocks } = catalog.config.rateRisk.limits;
  return RATE_RISK_MEASURES.flatMap((measure) => shocks.map((shock) => `${measure}.${Math.round(shock * 10_000)}`));
}

/** Month end: notes the share of the bank's deposits without a term that was withdrawn in the month. */
export function recordDepositDecay(catalog: Catalog, book: RateRiskBook, deposits: DepositBook): void {
  let opened = 0;
  let withdrawn = 0;
  catalog.deposits.forEach((_, i) => {
    if ((catalog.ladderOf[i] as number) >= 0) return;
    const out = deposits.outflow[i] as number;
    withdrawn += out;
    // What the month began with: today's balance without what came, went or moved in it.
    opened += (deposits.balance[i] as number) + out - (deposits.inflow[i] as number) - (deposits.movedIn[i] as number) + (deposits.movedOut[i] as number);
  });
  if (!(opened > 0)) return;
  book.observed += 1;
  book.decay += (withdrawn / opened - book.decay) / Math.min(book.observed, MONTHS_PER_YEAR);
}

/**
 * Market rates under a scenario, `months` after it begins: a parallel shock and a twist are there
 * in full at once, a ramp by so much a month. No rate is taken below the lowest the economy's
 * own rates go.
 */
export function shockedRates(catalog: Catalog, rates: MarketRates, scenario: RateScenario, months = Number.POSITIVE_INFINITY): MarketRates {
  const lowest = catalog.config.macro.curve.lowestYield;
  const { shortMonths, longMonths } = catalog.config.rateRisk.twist;
  const reached = scenario.kind === 'ramp' ? Math.min(1, Math.max(0, months) / scenario.months) : 1;
  const moveAt = (tenor: number): number => {
    if (scenario.kind !== 'twist') return scenario.shift * reached;
    if (tenor <= shortMonths) return scenario.short;
    if (tenor >= longMonths) return scenario.long;
    return scenario.short + ((scenario.long - scenario.short) * (tenor - shortMonths)) / (longMonths - shortMonths);
  };
  const moved = (rate: number, tenor: number) => Math.max(Math.min(rate, lowest), rate + moveAt(tenor));
  return {
    ...rates,
    fedFunds: moved(rates.fedFunds, 0),
    iorb: moved(rates.iorb, 0),
    sofr: moved(rates.sofr, 0),
    prime: moved(rates.prime, 0),
    mortgage30y: moved(rates.mortgage30y, keyTenor(-4)),
    curveYields: rates.curveYields.map((y, i) => moved(y, rates.curveMonths[i] as number)),
  };
}

/** How far each market rate a position is priced off has moved between two sets of rates, kept by key. */
function movesBetween(from: MarketRates, to: MarketRates): (key: number) => number {
  const known = new Map<number, number>();
  return (key) => {
    let move = known.get(key);
    if (move === undefined) known.set(key, (move = keyRate(to, key) - keyRate(from, key)));
    return move;
  };
}

/** What a position is priced at when it is priced again, where the market rate it follows has moved by `move`. */
function priced(position: Position, move: number): number {
  return Math.max(position.floor, position.reset + (move >= 0 ? position.passUp : position.passDown) * move);
}

/** What the positions keep of themselves for the simulation of income: computed once, used for every scenario. */
export interface IncomeWork {
  /** The longest span simulated, months. */
  readonly months: number;
  /** By position, then by month from 0 to `months`: the share still on its present terms. */
  readonly staying: Float64Array;
}

export function incomeWork(positions: readonly Position[], months: number): IncomeWork {
  const staying = new Float64Array(positions.length * (months + 1));
  positions.forEach((position, at) => {
    // What is priced again every month has no present terms to stay on beyond the month.
    if (!position.floats) runoffCurve(position.rate, position.payments, position.quiet, position.smm, position.until, months, staying, at * (months + 1));
  });
  return { months, staying };
}

/**
 * Net interest income over the coming `span` months with the balance sheet held as it is, cents:
 * each balance earns or pays its rate while it stays on its present terms, and what is repaid,
 * comes due or is priced again is replaced by the same at the rate it would then be priced at.
 * With `scenario`, market rates move as it has them; without, they stay where they are.
 */
export function staticIncome(catalog: Catalog, positions: readonly Position[], work: IncomeWork, rates: MarketRates, span: number, scenario: RateScenario | null): number {
  return sumIncome(catalog, positions, work, rates, span, scenario);
}

function sumIncome(catalog: Catalog, positions: readonly Position[], work: IncomeWork | null, rates: MarketRates, span: number, scenario: RateScenario | null,
  detail?: { deposits: number; exempt: number }): number {
  if (work && span > work.months) throw new RangeError(`income is simulated over at most ${work.months} months, got ${span}`);
  // A parallel shock and a twist stand in full from the first month; a ramp is a new set of rates each month.
  const still = scenario === null || scenario.kind !== 'ramp';
  const moves: ((key: number) => number)[] = [];
  const moveIn = (month: number): ((key: number) => number) => {
    const at = still ? 0 : month;
    return (moves[at] ??= scenario === null ? () => 0 : movesBetween(rates, shockedRates(catalog, rates, scenario, still ? undefined : month)));
  };
  // With no subsequent scenarios, a single row suffices for the entire book.
  const row = work ? work.months + 1 : 0;
  const staying = work?.staying ?? new Float64Array(span + 1);
  let income = 0;
  positions.forEach((position, at) => {
    const sign = lineIsAsset(position.line) ? 1 : -1;
    let earned: number;
    if(position.client){
      const {months,interval,first,fixed}=position.client;
      let rate=position.rate;
      earned=0;
      for(let j=1;j<=Math.min(months,span);j++){
        if(!fixed&&j>=first&&(j-first)%interval===0)rate=priced(position,moveIn(j)(position.key));
        earned+=rate;
      }
    }else if (position.floats) {
      // What a deposit without a term is paid in the coming month is decided before the month's rates are known: it follows from the month after. Everything else that floats takes each month's rate.
      const set = position.assumed ? 1 : 0;
      earned = set * position.rate;
      if (still) earned += (span - set) * priced(position, moveIn(1)(position.key));
      else for (let month = 1 + set; month <= span; month++) earned += priced(position, moveIn(month)(position.key));
    } else {
      const base = at * row;
      if (!work) runoffCurve(position.rate, position.payments, position.quiet, position.smm, position.until, span, staying);
      // What left its present terms by the end of month j is replaced at the start of month j + 1, and earns that month's rate for the rest of the span.
      let before = 1;
      let onTerms = 0;
      let replaced = 0;
      for (let j = 0; j < span; j++) {
        const now = staying[base + j] as number;
        onTerms += now;
        if (!still && before > now) replaced += (before - now) * (span - j) * priced(position, moveIn(j + 1)(position.key));
        before = now;
      }
      if (still) replaced = (span - onTerms) * priced(position, moveIn(1)(position.key));
      earned = onTerms * position.rate + replaced;
    }
    const amount = (sign * position.amount * earned) / MONTHS_PER_YEAR;
    income += amount;
    if (detail) {
      if (position.exempt) detail.exempt += amount;
      if (RATE_LINES[position.line]?.startsWith('deposits.')) detail.deposits += amount;
    }
  });
  return income;
}

/** Same ordered sums as pricing each sub-book separately. One runoff
 * calculation per position, including overlapping tax and income views. */
export function currentIncome(catalog: Catalog, positions: readonly Position[], rates: MarketRates, months: number) {
  const detail = { deposits: 0, exempt: 0 };
  const interest = sumIncome(catalog, positions, null, rates, months, null, detail);
  return { ...detail, interest };
}

/**
 * The economic value of equity, cents, before tax: the bank's equity with every balance that
 * earns or pays interest taken at what its payments are worth at market yields, not at what it
 * is carried at. With `scenario` (a parallel shock or a twist), at once after rates have moved.
 */
export function economicValue(catalog: Catalog, bank: PlayerBank, positions: readonly Position[], rates: MarketRates, scenario: RateScenario | null, servicing?: readonly Servicer[]): number {
  if (scenario?.kind === 'ramp') throw new RangeError('economic value is measured at once after a move in rates, not along a ramp');
  const shocked = scenario ? shockedRates(catalog, rates, scenario) : rates;
  const move = scenario ? movesBetween(rates, shocked) : () => 0;
  // Each loan cohort prepays as its rate then stands against the market's.
  const speeds = scenario && positions.some((position) => position.cell >= 0) ? lastingSpeeds(catalog, bank.loans.grid, shocked, new Float64Array(bank.loans.grid.cells)) : null;
  // Securities are valued by their own book; equity already holds what is marked of them.
  const cost = securitiesCost(catalog, bank.securities);
  let value = netAssets(catalog, bank.ledger.balances) - bank.securities.unrealized - bank.securities.frozenTotal + portfolioValue(catalog, bank.securities, shocked, scenario !== null) - cost.afs - cost.htm;
  // Rights are already in net assets. Replace their carrying amount with
  // the same discounted strip used at servicing close, once per rate path.
  for(const d of servicing??[]){
    const h=d.history.at(-1);
    if(h)for(const x of d.cohorts)if(x.channel!=='external')
      value+=strip(catalog,x,h.month-x.month,shocked.mortgage30y,shocked.sofr).value-x.right;
  }
  // Positions value the debt from face. Remove the unamortized
  // book discount (or add the premium) before comparing with fair value.
  for(const i of bank.finance.issues)if(i.terms.entity===1&&i.terms.kind!=='preferred')value-=i.adjustment;
  for(const h of bank.finance.holdings){
    const left=h.due-(bank.capital?.period??h.bought);
    value+=notePrice(shocked,h.grade,left,h.coupon,catalog.config.instruments).price*h.par-h.cost-h.mark;
  }
  // Hedges are valued by their own book too. Equity already holds what cash-flow hedges were last marked at; what a fair-value hedge is worth is set against the loans it hedges, which are valued here from what is owed on them, so all of it is added, and so is what one closed early left against them.
  // Equity holds a dealer department's bonds at market already: replace that with what they would fetch after the move.
  for(const x of bank.underwriting?.positions??[])value+=dealerWorth(catalog,shocked,x,bank.underwriting?.month??0)-x.value;
  for(const {pair,month,value:book} of bank.clientSwaps??[])if(book){
    value+=clientValue(catalog,shocked,pair.client,month)-book.client;
    if(pair.hedge)value+=clientValue(catalog,shocked,pair.hedge,month)-book.dealer;
  }
  const hedges = bank.hedges;
  if (hedges.held.length > 0 || hedges.deferred.length > 0) {
    value += hedgesWorth(catalog, hedges, shocked);
    for (const hedge of hedges.held) if (HEDGE_ACCOUNTING[hedge.instrument] === 'cashFlow') value -= hedge.value;
    for (const entry of hedges.deferred) if (HEDGE_ACCOUNTING[entry.instrument] === 'fairValue') value += entry.amount;
  }
  for (const position of positions) {
    if (!position.valued) continue;
    const coupon = position.floats ? priced(position, move(position.key)) : position.rate;
    const smm = speeds && position.cell >= 0 ? (speeds[position.cell] as number) : position.smm;
    const until = Number.isFinite(position.until) ? position.until : Number.isFinite(position.payments) ? position.quiet + position.payments : 0;
    const gain = position.amount * (worth(coupon, position.discount + move(position.discountKey), position.payments, position.quiet, smm, until) - 1);
    value += lineIsAsset(position.line) ? gain : -gain;
  }
  return value;
}

/** The gap report: what reprices or comes due in each bucket, by line, cents. */
export interface GapReport {
  /** Line × bucket. */
  readonly amounts: Float64Array;
  /** By line: the balances the report counts. */
  readonly totals: Float64Array;
  /** By bucket: assets, liabilities, their difference, and the difference added up from the first bucket. */
  readonly assets: Float64Array;
  readonly liabilities: Float64Array;
  readonly gap: Float64Array;
  readonly cumulative: Float64Array;
}

/**
 * The gap report. With `assumed`, a deposit without a term is spread as the bank assumes of it:
 * the share of it that follows the policy rate reprices at once, and the rest stays as long as
 * its kind of depositor does. Without, all of it reprices at once, as its contract has it.
 */
export function gapReport(catalog: Catalog, positions: readonly Position[], assumed: boolean): GapReport {
  const { buckets } = catalog.config.rateRisk;
  const B = buckets.length;
  const L = RATE_LINES.length;
  // Where each bucket ends, months; the last has no end.
  const ends = buckets.map((bucket) => bucket.toMonths ?? Number.POSITIVE_INFINITY);
  const furthest = ends[B - 2] as number;
  const curve = new Float64Array(furthest + 1);
  const amounts = new Float64Array(L * B);
  const totals = new Float64Array(L);
  /** `amount` of a position by when it leaves its present terms. */
  const spread = (position: Position, amount: number): void => {
    const row = position.line * B;
    runoffCurve(position.rate, position.payments, position.quiet, position.smm, position.until, furthest, curve);
    let before = 1;
    for (let b = 0; b < B - 1; b++) {
      const now = curve[ends[b] as number] as number;
      amounts[row + b] = (amounts[row + b] as number) + amount * (before - now);
      before = now;
    }
    amounts[row + B - 1] = (amounts[row + B - 1] as number) + amount * before;
  };
  for (const position of positions) {
    // A cap, a floor and what a hedge closed early left are no balance that reprices.
    if (lineOffGap(position.line)) continue;
    const row = position.line * B;
    totals[position.line] = (totals[position.line] as number) + position.amount;
    if (!position.floats) {
      spread(position, position.amount);
      continue;
    }
    const sensitive = position.assumed && assumed ? Math.max(position.passUp, position.passDown) : 1;
    amounts[row] = (amounts[row] as number) + position.amount * sensitive;
    if (sensitive < 1) spread(position, position.amount * (1 - sensitive));
  }
  const assets = new Float64Array(B);
  const liabilities = new Float64Array(B);
  for (let line = 0; line < L; line++) {
    const side = lineIsAsset(line) ? assets : liabilities;
    for (let b = 0; b < B; b++) side[b] = (side[b] as number) + (amounts[line * B + b] as number);
  }
  const gap = new Float64Array(B);
  const cumulative = new Float64Array(B);
  let running = 0;
  for (let b = 0; b < B; b++) {
    gap[b] = (assets[b] as number) - (liabilities[b] as number);
    running += gap[b] as number;
    cumulative[b] = running;
  }
  return { amounts, totals, assets, liabilities, gap, cumulative };
}

/** A parallel scenario of the config by the size of its move. */
function parallel(catalog: Catalog, shift: number): RateScenario {
  const found = catalog.config.rateRisk.scenarios.find((entry) => entry.kind === 'parallel' && Math.abs(entry.shift - shift) < 1e-12);
  if (!found) throw new RangeError(`treasury/rate-risk.json has no parallel scenario of ${shift}`);
  return found;
}

/** Where the bank stands against the board's limits. */
export interface RateRiskStanding {
  /** Net interest income over the limits' span, and the economic value of equity, with rates unmoved, cents. */
  readonly income: number;
  readonly value: number;
  /** False while the limits are not judged: the bank has no more deposits than equity, or earns no net interest to lose. */
  readonly judged: boolean;
  /** By limit (`rateLimitIds`): the worse of what a rise and a fall of its size would do, as a share of the figure with rates unmoved (below zero: a fall); and whether that is outside the limit. */
  readonly change: readonly number[];
  readonly outside: readonly boolean[];
  /** By limit: the figure after a rise, and after a fall, of its size, cents. */
  readonly up: readonly number[];
  readonly down: readonly number[];
}

/**
 * Judges the bank against the board's limits (09 §5): for a move of each size either way, how far
 * net interest income over the limits' span and the economic value of equity would fall. They are
 * not judged while the bank has no more deposits than equity: a bank funded by its owners' money
 * alone earns whatever rates pay.
 */
export function rateRiskStanding(catalog: Catalog, bank: PlayerBank, positions: readonly Position[], rates: MarketRates, limits: RateRiskLimits, servicing?: readonly Servicer[]): RateRiskStanding {
  const config = catalog.config.rateRisk.limits;
  const span = config.horizonMonths;
  const work = incomeWork(positions, span);
  const income = staticIncome(catalog, positions, work, rates, span, null);
  const value = economicValue(catalog, bank, positions, rates, null,servicing);
  const balances = bank.ledger.balances;
  const funded = totalDeposits(catalog, balances) > netAssets(catalog, balances);
  const change: number[] = [];
  const outside: boolean[] = [];
  const up: number[] = [];
  const down: number[] = [];
  for (const measure of RATE_RISK_MEASURES) {
    const base = measure === 'netInterestIncome' ? income : value;
    config.shocks.forEach((shock, i) => {
      const at = (shift: number) => (measure === 'netInterestIncome' ? staticIncome(catalog, positions, work, rates, span, parallel(catalog, shift)) : economicValue(catalog, bank, positions, rates, parallel(catalog, shift),servicing));
      const rise = at(shock);
      const fall = at(-shock);
      const worse = base > 0 ? Math.min(rise, fall) / base - 1 : 0;
      change.push(worse);
      outside.push(funded && base > 0 && worse < -(limits[measure][i] as number) - 1e-9);
      up.push(rise);
      down.push(fall);
    });
  }
  return { income, value, judged: funded && income > 0 && value > 0, change, outside, up, down };
}

/** A figure with rates unmoved, and after a rise and a fall of each size the limits are set for. */
export interface ShockedFigures {
  readonly base: number;
  readonly up: number[];
  readonly down: number[];
}

/**
 * What a new swap of `termMonths`, struck today, would add to the two figures the board's limits
 * are set on, for each cent of its notional: net interest income over the limits' span, and the
 * economic value of equity. Both are in proportion to a swap's notional, so the swap that brings
 * the bank inside a limit can be reckoned from these.
 */
export function swapEffects(catalog: Catalog, rates: MarketRates, assets: number, instrument: 'payFixedSwap' | 'receiveFixedSwap', termMonths: number): Record<RateRiskMeasure, ShockedFigures> {
  const config = catalog.config.rateRisk.limits;
  const span = config.horizonMonths;
  // Any notional does: a swap's rate does not turn on it.
  const notional = 100_000_000;
  const quote = quoteHedge(catalog, rates, assets, instrument, notional, termMonths);
  const positions = hedgePositions(catalog, { held: [{ id: 0, instrument, notional, rate: quote.rate, termMonths, left: termMonths, opened: 0, premium: 0, premiumLeft: 0, value: 0, settled: 0, designated: 1, outside: 0 }], deferred: [] }, rates, assets);
  const work = incomeWork(positions, span);
  const income = (shift: number | null) => staticIncome(catalog, positions, work, rates, span, shift === null ? null : parallel(catalog, shift)) / notional;
  const value = (shift: number | null) => hedgeWorth(catalog, shift === null ? rates : shockedRates(catalog, rates, parallel(catalog, shift)), instrument, notional, quote.rate, termMonths) / notional;
  return {
    netInterestIncome: { base: income(null), up: config.shocks.map((shock) => income(shock)), down: config.shocks.map((shock) => income(-shock)) },
    economicValue: { base: value(null), up: config.shocks.map((shock) => value(shock)), down: config.shocks.map((shock) => value(-shock)) },
  };
}

/** What the bank assumes of its deposits without a term, taken together, set beside what they have done. */
export interface AssumptionCheck {
  /** The beta assumed of interest-bearing deposits for the way the policy rate has last moved, by balance; and what they have come to be paid of its move since it last turned (null until it has moved enough to say). */
  readonly assumedBeta: number;
  readonly realizedBeta: number | null;
  /** The share of deposits without a term the assumed lives have leaving in a year, by balance; and the share that has, over the last year (null until it has been watched long enough). */
  readonly assumedDecay: number;
  readonly realizedDecay: number | null;
  /** By assumption (`ASSUMPTIONS`): true where what was assumed is further from what happened than the config allows. */
  readonly off: readonly boolean[];
}

export function checkAssumptions(catalog: Catalog, bank: PlayerBank, positions: readonly Position[], policyRate: number): AssumptionCheck {
  const { divergence } = catalog.config.rateRisk.nonMaturity;
  const { record } = bank.deposits;
  const policyMove = record.turnMonth < 0 ? 0 : policyRate - record.turnPolicyRate;
  const rising = policyMove >= 0;
  let bearing = 0;
  let passed = 0;
  let held = 0;
  let leaving = 0;
  const first = RATE_LINES.indexOf('deposits.nib');
  const lastLine = RATE_LINES.indexOf('deposits.time');
  for (const position of positions) {
    if (position.line < first || position.line > lastLine) continue;
    if (position.line !== first) {
      bearing += position.amount;
      passed += position.amount * (rising ? position.passUp : position.passDown);
    }
    if (position.assumed) {
      held += position.amount;
      leaving += position.amount * position.smm * MONTHS_PER_YEAR;
    }
  }
  const assumedBeta = bearing > 0 ? passed / bearing : 0;
  const measured = Math.abs(policyMove) >= catalog.config.depositBehavior.beta.leastMove && bearing > 0;
  const realizedBeta = measured ? (costOfInterestBearing(catalog, bank.deposits) - record.turnCostAll) / policyMove : null;
  const assumedDecay = held > 0 ? leaving / held : 0;
  const realizedDecay = bank.rateRisk.observed >= divergence.afterMonths && held > 0 ? bank.rateRisk.decay * MONTHS_PER_YEAR : null;
  const betaOff = realizedBeta !== null && Math.abs(policyMove) >= divergence.policyMove && Math.abs(assumedBeta - realizedBeta) > divergence.beta;
  const decayOff = realizedDecay !== null && assumedDecay > 0 && (realizedDecay > assumedDecay * (1 + divergence.decay) || realizedDecay < assumedDecay / (1 + divergence.decay));
  return { assumedBeta, realizedBeta, assumedDecay, realizedDecay, off: [betaOff, decayOff] };
}

/** The share of a kind of balance, by `lines`, that reprices or comes due within `months`. */
export function repricingWithin(catalog: Catalog, report: GapReport, lines: (line: number) => boolean, months: number): number {
  const { buckets } = catalog.config.rateRisk;
  const B = buckets.length;
  let total = 0;
  let within = 0;
  for (let line = 0; line < RATE_LINES.length; line++) {
    // A hedge's notional is no balance of the bank's.
    if (!lines(line) || lineIsHedge(line)) continue;
    total += report.totals[line] as number;
    for (let b = 0; b < B; b++) if ((buckets[b]?.toMonths ?? Number.POSITIVE_INFINITY) <= months) within += report.amounts[line * B + b] as number;
  }
  return total > 0 ? within / total : 0;
}

export type { RateRiskMeasure };
