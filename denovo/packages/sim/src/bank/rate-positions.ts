import {classOf,marketYield} from '../businesses/capital-markets-book';
import {runs} from '../businesses/community-book';
import {resetRate} from '../corporate/terms';
/**
 * Every balance of the bank that earns or pays interest, as interest-rate risk sees it
 * (09_securities_alm_irr.md §4): what it pays now, how what is owed on its present terms runs
 * down, when it is priced again and at what. A loan cohort, a holding of securities, a rung of
 * certificates, an advance and a kind of depositor's money in a product are each one position (a
 * cohort lent partly at a floating rate is two). A hedge is positions too (09 §6): the two sides of
 * a swap, and what a cap or a floor pays less what its premium costs a year. The gap report, the
 * simulation of net interest income and the economic value of equity (`rate-risk.ts`) are all
 * reckoned on these.
 *
 * Time runs in months from the end of the month just played: a balance repaid or priced again at
 * the start of the coming month is so at month 0, which is at once.
 */
import { BENCHMARKS, DEPOSIT_TYPES, HEDGED_ITEMS, LOAN_FAMILIES, type BenchmarkId } from '@denovo/config';
import { leafOf } from '../accounting/coa';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR } from '../core/time';
import { lateIn } from '../kernels/loan-grid';
import { balanceLeft } from '../credit/model';
import type { PlayerBank } from './bank';
import { advanceRate, dividendRate, discountWindowRate, fedFundsRate, fedFundsSoldRate, overnightAdvanceRate, repurchaseRate } from './borrowing';
import type { Catalog } from './catalog';
import { paidRate } from './deposit-book';
import { collateralRate, quoteHedge, type HedgeBook } from './hedges';
import { benchmarkRate, treasuryYield, type MarketRates } from './market-rates';
import { titleBenchmarks, titleResetMonths } from './title-rates';
import { lastingSpeeds } from './prepayment';
import { totalAssets } from './measures';
import { poolSmm, securitiesCost, securityYield } from './securities-book';

/**
 * The rows of the gap report: what the bank holds and owes that earns or pays interest. Loans are
 * by kind of loan, deposits by kind of account. A swap is two rows, what it receives and what it
 * pays, each of its notional; caps, floors and what hedges closed early left are a row the gap
 * report leaves out, for they are no balance that reprices.
 */
export const RATE_LINES = ['cash', 'dueFrom', 'fedFundsSold', 'securities', 'loansHeldForSale', ...LOAN_FAMILIES.map((family) => `loans.${family}` as const), 'homeLoanBankStock', 'hedges.receive', 'hedges.options', ...DEPOSIT_TYPES.map((type) => `deposits.${type}` as const), 'borrowedOvernight', 'advances', 'hedges.pay'] as const;
export type RateLine = (typeof RATE_LINES)[number];
const LINE = Object.fromEntries(RATE_LINES.map((id, i) => [id, i])) as Readonly<Record<RateLine, number>>;
/** The first line that is something the bank owes. */
const FIRST_LIABILITY = LINE['deposits.nib'];

export function lineIsAsset(line: number): boolean {
  return line < FIRST_LIABILITY;
}

/** True for the rows that are hedges: their amounts are notional, and no part of the balance sheet. */
export function lineIsHedge(line: number): boolean {
  return line === LINE['hedges.receive'] || line === LINE['hedges.options'] || line === LINE['hedges.pay'];
}

/** True for the row the gap report leaves out. */
export function lineOffGap(line: number): boolean {
  return line === LINE['hedges.options'];
}

/**
 * A market rate a position is priced off, as a number: 1 and up, the Treasury curve at so many
 * months; 0 and below, a named short rate or the mortgage rate.
 */
const NAMED = ['fedFunds', 'iorb', 'sofr', 'prime', 'mortgage30y'] as const;
const CURVE_MONTHS: Partial<Record<BenchmarkId, number>> = { ust3m: 3, ust6m: 6, ust1y: 12, ust2y: 24, ust3y: 36, ust5y: 60, ust7y: 84, ust10y: 120, ust30y: 360 };

export function benchmarkKey(benchmark: BenchmarkId): number {
  const months = CURVE_MONTHS[benchmark];
  if (months !== undefined) return months;
  const at = (NAMED as readonly string[]).indexOf(benchmark);
  if (at < 0 || !BENCHMARKS.includes(benchmark)) throw new RangeError(`no market rate "${benchmark}"`);
  return -at;
}

/** The Treasury curve at a term, as a key: at least a month. */
export function curveKey(months: number): number {
  return Math.max(1, Math.round(months));
}

/** The market rate a key stands for, at given rates. */
export function keyRate(rates: MarketRates, key: number): number {
  if (key >= 1) return treasuryYield(rates, key);
  switch (key) {
    case 0:
      return rates.fedFunds;
    case -1:
      return rates.iorb;
    case -2:
      return rates.sofr;
    case -3:
      return rates.prime;
    default:
      return rates.mortgage30y;
  }
}

/** How far along the curve a key lies, months: nothing for a short rate, ten years for the mortgage rate, which follows the long end. */
export function keyTenor(key: number): number {
  return key >= 1 ? key : key === -4 ? 10 * MONTHS_PER_YEAR : 0;
}

export interface Position {
  readonly exempt?: boolean;
  /** Its row of the gap report (`RATE_LINES`). */
  readonly line: number;
  /** Cents. */
  readonly amount: number;
  /** What it earns or pays now, a year. */
  readonly rate: number;
  /** How what is owed on its present terms runs down (`kernels/cash-flows.ts`): `payments` level payments after `quiet` months of interest only, `smm` of what is left repaid ahead of schedule each month, and what is left `until` months from now repaid or priced again then. */
  readonly payments: number;
  readonly quiet: number;
  readonly smm: number;
  readonly until: number;
  /** True where its rate is set again every month: a floating rate, money at call, a deposit without a term. */
  readonly floats: boolean;
  /**
   * What it is priced at when it is priced again: `reset` at today's rates, moved by `passUp` (or
   * `passDown`) of any move in the market rate `key` stands for, and never below `floor`.
   */
  readonly reset: number;
  readonly key: number;
  readonly passUp: number;
  readonly passDown: number;
  readonly floor: number;
  /** The yield the market asks of it today, which moves with the market rate `discountKey` stands for: what its payments are worth is reckoned at it. Read only where `valued`. */
  readonly discount: number;
  readonly discountKey: number;
  /** False where it is carried at what it is owed whatever rates do (cash, money at call), or is valued apart (securities). */
  readonly valued: boolean;
  /** The loan cohort whose prepayment answers to rates, as a cell of the bank's loan grid; -1 for any other position. */
  readonly cell: number;
  /** True for a deposit without a term: what the bank assumes of it, not a contract, says when it reprices and how long it stays. */
  readonly client?: {months:number;interval:number;first:number;fixed:boolean};
  readonly assumed: boolean;
}

/** What the bank assumes of deposits without a term (09 §4), by kind of depositor: how long the average dollar stays, years, and what share of a rise and of a fall in the policy rate it comes to be paid. */
export interface DepositAssumptions {
  lifeYears: number[];
  betaRising: number[];
  betaFalling: number[];
}

/** What a bank opens assuming: each kind of depositor's ordinary turnover, held to the longest life the house assumes, and the betas of `customers/segments.json`. */
export function houseDepositAssumptions(catalog: Catalog): DepositAssumptions {
  const { lifeYears } = catalog.config.rateRisk.nonMaturity;
  const churn = catalog.config.marketDynamics.deposits.segments;
  return {
    lifeYears: catalog.depositSegments.map((segment) => {
      const perYear = churn[segment.id]?.churnPerYear;
      return perYear !== undefined && perYear > 0 ? Math.max(lifeYears.lowest, Math.min(lifeYears.houseMost, 1 / perYear)) : lifeYears.other;
    }),
    betaRising: catalog.depositSegments.map((segment) => segment.betaRising),
    betaFalling: catalog.depositSegments.map((segment) => segment.betaFalling),
  };
}

/** Money that came for the rate, whoever holds it: how long it is taken to stay, years, and its betas. The deposit model's own figures; not the bank's to assume. */
export function rateMoneyAssumptions(catalog: Catalog): { readonly lifeYears: number; readonly betaRising: number; readonly betaFalling: number } {
  const { lifeYears } = catalog.config.rateRisk.nonMaturity;
  const perYear = catalog.config.marketDynamics.deposits.rateMoney.churnPerYear;
  const { betaRising, betaFalling } = catalog.config.depositBehavior.rateMoney;
  return { lifeYears: perYear > 0 ? Math.max(lifeYears.lowest, Math.min(lifeYears.houseMost, 1 / perYear)) : lifeYears.other, betaRising, betaFalling };
}

/** Months from now, counted from the end of the month before `nextMonth`, until loan cohorts next move a quarter on: 1 where the coming month begins a quarter. */
export function monthsToQuarter(nextMonth: number): number {
  return ((MONTHS_PER_QUARTER - (nextMonth % MONTHS_PER_QUARTER)) % MONTHS_PER_QUARTER) + 1;
}

const NONE = Number.POSITIVE_INFINITY;

/**
 * The bank's positions as its books stand. `nextMonth` is the month about to be played, which
 * says how far off the next quarter is; `reinvestMonths` the maturity the bank buys securities
 * at, which is what a bond that comes due is taken to be replaced by.
 */
export type LoanObserver = (p: Position, product: number, vintage: number) => void;
export function ratePositions(catalog: Catalog, bank: PlayerBank, rates: MarketRates, nextMonth: number, assumptions: DepositAssumptions, reinvestMonths: number, observeLoan?: LoanObserver): Position[] {
  const positions: Position[] = [];
  const add = (position: Position) => {
    if (position.amount > 0) positions.push(position);
  };
  /** Money at call: priced again at once, at a market rate, and worth what is owed. */
  const atCall = (line: number, amount: number, rate: number, key: number) => add({ line, amount, rate, payments: NONE, quiet: 0, smm: 0, until: 0, floats: true, reset: rate, key, passUp: 1, passDown: 1, floor: 0, discount: rate, discountKey: key, valued: false, cell: -1, assumed: false });

  // Cash at the Federal Reserve, federal funds sold, and the Home Loan Bank's stock, whose dividend follows the market.
  const { borrowing } = catalog.config;
  atCall(LINE.cash, Math.max(0, bank.ledger.balances[leafOf(catalog.chart, catalog.roles.cash)] as number), rates.iorb, benchmarkKey('iorb'));
  // Cash posted with a dealer for the bank's hedges earns a market rate too.
  atCall(LINE.cash, bank.hedges.collateral, collateralRate(catalog, rates), benchmarkKey(catalog.config.hedges.margin.rate.benchmark));
  atCall(LINE.fedFundsSold, bank.borrowings.fedFundsSold, fedFundsSoldRate(catalog, rates), benchmarkKey('fedFunds'));
  atCall(LINE.homeLoanBankStock, bank.borrowings.membershipStock + bank.borrowings.activityStock, dividendRate(catalog, rates), benchmarkKey(borrowing.homeLoanBank.dividend.benchmark));

  addSecurities(catalog, bank, rates, reinvestMonths, add);
  for(const x of bank.trustPositions??[]){
    const until=x.months,key=curveKey(until);
    for(const [line,amount,rate] of [[LINE.securities,x.value,x.rate],[LINE['loans.specialty'],x.loan,x.coupon],[LINE.advances,x.debt,x.cost]] as const)
      if(amount)add({line,amount,rate,payments:until,quiet:0,smm:0,until,floats:false,reset:rate,key,passUp:1,passDown:1,floor:0,discount:rate,discountKey:key,valued:true,cell:-1,assumed:false});
  }
  // Clients' bonds a dealer department has not sold: at fixed rates, exempt, and valued by its own book.
  for(const x of bank.underwriting?.positions??[]){
    const until=Math.max(0,x.due-nextMonth+1),key=curveKey(until),pass=Number(catalog.securities[classOf(catalog,x)]?.yield.ofBenchmark??1);
    add({line:LINE.securities,amount:x.par,rate:x.coupon,payments:NONE,quiet:0,smm:0,until,floats:false,reset:marketYield(catalog,rates,x,Math.max(1,until)),
      key,passUp:pass,passDown:pass,floor:0,discount:0,discountKey:key,valued:false,cell:-1,assumed:false,exempt:true});
  }
  addCommunity(catalog, bank.community?.holdings ?? [], rates, nextMonth, add);
  // Named AFS exposure is low-liquidity and carries its own market mark.
  for(const h of bank.finance.holdings){
    const until=Math.max(0,h.due-nextMonth+1);
    add({line:LINE.securities,amount:h.par,rate:h.coupon,payments:NONE,quiet:0,smm:0,until,
      floats:false,reset:h.yield,key:curveKey(catalog.config.instruments.bondTerm),passUp:1,passDown:1,floor:0,
      discount:h.yield,discountKey:curveKey(until),valued:false,cell:-1,assumed:false});
  }
  for(const i of bank.finance.issues){
    if(i.terms.entity!==1||i.terms.kind==='preferred'||!i.par)continue;
    const until=Math.max(0,Math.min(i.nextReset??Infinity,i.maturity??nextMonth+catalog.config.instruments.perpetuity-1)-nextMonth+1);
    const discount=treasuryYield(rates,until)+i.quote.spread;
    add({line:LINE.advances,amount:i.par,rate:i.coupon,payments:NONE,quiet:0,smm:0,until,
      floats:false,reset:i.nextReset===null?discount:resetRate(i,rates,catalog.config.instruments),
      key:i.nextReset===null?curveKey(i.terms.months||catalog.config.instruments.reset):benchmarkKey('sofr'),passUp:1,passDown:1,
      floor:0,discount,discountKey:curveKey(until),valued:true,cell:-1,assumed:false});
  }
  // Management observes the same closing loan terms as valuation.
  addLoans(catalog, bank, rates, nextMonth, observeLoan ? (p, product, vintage) => {
    add(p);
    observeLoan(p, product, vintage);
  } : add);
  addLeases(catalog, bank.loans.equipment?.positions ?? [], rates, add);
  for(const r of bank.loans.grid.ndfi?.positions??[])if(r.performing){
    const key=benchmarkKey('sofr');
    add({line:LINE['loans.specialty'],amount:r.amount,rate:r.rate,payments:NONE,
      quiet:0,smm:0,until:r.months,floats:true,reset:r.rate,key,passUp:1,passDown:1,floor:0,
      discount:r.rate,discountKey:key,valued:true,cell:-1,assumed:false});
  }
  for(const r of bank.loans.grid.abl?.positions??[])if(r.performing){
    const key=benchmarkKey('sofr');
    add({line:LINE['loans.specialty'],amount:r.amount,rate:r.rate,payments:NONE,
      quiet:0,smm:0,until:r.months,floats:true,reset:r.rate,key,passUp:1,passDown:1,floor:0,
      discount:r.rate,discountKey:key,valued:true,cell:-1,assumed:false});
  }
  for(const r of bank.loans.grid.warehouse?.positions??[])if(r.performing){
    const key=benchmarkKey('sofr');
    add({line:LINE['loans.specialty'],amount:r.amount,rate:r.rate,payments:NONE,
      quiet:0,smm:0,until:r.months,floats:true,reset:r.rate,key,passUp:1,passDown:1,floor:0,
      discount:r.rate,discountKey:key,valued:true,cell:-1,assumed:false});
  }
  const x=bank.loans.grid.interbank;
  if(x){
    const key=benchmarkKey('fedFunds');
    if(x.dueFrom)atCall(LINE.dueFrom,x.dueFrom,x.placement,key);
    for(const r of x.positions)if(r.performing)add({line:LINE['loans.specialty'],amount:r.amount,rate:x.rate,payments:NONE,
      quiet:0,smm:0,until:Math.max(1,r.until-nextMonth+1),floats:true,reset:x.rate,key,passUp:1,passDown:1,floor:0,
      discount:x.rate,discountKey:key,valued:true,cell:-1,assumed:false});
  }
  addDeposits(catalog, bank, rates, assumptions, add);

  // What is borrowed overnight, and advances for a term.
  atCall(LINE.borrowedOvernight, bank.borrowed, fedFundsRate(catalog, rates, bank.borrowings.grade), benchmarkKey('fedFunds'));
  atCall(LINE.borrowedOvernight, bank.borrowings.overnightAdvances, overnightAdvanceRate(catalog, rates), benchmarkKey(borrowing.homeLoanBank.overnight.benchmark));
  atCall(LINE.borrowedOvernight, bank.borrowings.repurchase, repurchaseRate(catalog, rates), benchmarkKey(borrowing.repurchase.rate.benchmark));
  if(bank.borrowings.customerRepo)atCall(LINE.borrowedOvernight,bank.borrowings.customerRepo,bank.borrowings.customerRate??0,benchmarkKey(borrowing.repurchase.rate.benchmark));
  atCall(LINE.borrowedOvernight, bank.borrowings.discountWindow, discountWindowRate(catalog, rates), benchmarkKey(borrowing.discountWindow.rate.benchmark));
  const { advances } = bank.borrowings;
  const again = catalog.config.liquidity.waterfall.advanceMonths;
  for (let k = 0, length = advances.months[0] as number; k < length; k++) {
    const owed = advances.balance[k] as number;
    if (owed === 0) continue;
    // An advance that comes due is taken again for the term the bank's waterfall takes.
    add({ line: LINE.advances, amount: owed, rate: advances.rate[k] as number, payments: NONE, quiet: 0, smm: 0, until: k, floats: false, reset: advanceRate(catalog, rates, again), key: curveKey(again), passUp: 1, passDown: 1, floor: 0, discount: advanceRate(catalog, rates, Math.max(1, k)), discountKey: curveKey(k), valued: true, cell: -1, assumed: false });
  }
  // Matched contracts have no net rate position. Only differences in
  // resets, strike or surviving legs contribute to the static gap.
  for(const {pair,month} of bank.clientSwaps??[]){
    const {client:a,hedge:b}=pair;
    if(b&&a.fixed===b.fixed&&b.interval===1)continue;
    for(const x of [a,b])if(x){
      const months=x.end-month,first=x.next-month;
      for(const fixed of [true,false]){
        const key=benchmarkKey('prime');
        add({line:LINE[fixed===x.receiveFixed?'hedges.receive':'hedges.pay'],amount:x.notional,
          rate:fixed?x.fixed:x.fixing,payments:NONE,quiet:0,smm:0,until:fixed?months:first-1,
          floats:!fixed&&first===1,reset:rates.prime,key,passUp:1,passDown:1,floor:0,discount:0,discountKey:key,
          valued:false,cell:-1,assumed:false,client:{months,first,interval:x.interval,fixed}});
      }
    }
  }
  addHedges(catalog, bank.hedges, rates, totalAssets(catalog, bank.ledger.balances), add);
  return positions;
}

/** Community development: loans at a fixed rate, repaid evenly once drawn, and deposits to their date. What does not pay has no rate. */
export function addCommunity(catalog: Catalog, holdings: NonNullable<PlayerBank['community']>['holdings'], rates: MarketRates, nextMonth: number, add: (position: Position) => void): void {
  for (const h of holdings) {
    // A share of a tax credit fund pays no rate either.
    if (h.late || h.fund) continue;
    const { quiet, until } = runs(catalog.config.community, h, nextMonth), loan = h.kind === 'loan', [low, high] = catalog.config.community[loan ? 'loan' : 'deposit'].spread, key = curveKey(until);
    const discount = Math.max(0, treasuryYield(rates, Math.max(1, until)) + (low + high) / 2);
    add({ line: LINE[loan ? 'loans.specialty' : 'dueFrom'], amount: h.balance, rate: h.rate, payments: loan ? Math.max(1, until - quiet) : NONE, quiet: loan ? quiet : 0, smm: 0, until, floats: false,
      reset: discount, key, passUp: 1, passDown: 1, floor: 0, discount, discountKey: key, valued: true, cell: -1, assumed: false });
  }
}

/** Leases that pay: their net investment, split between the rents, which run down, and the residual, which comes at the end. */
export function addLeases(catalog: Catalog, leases: NonNullable<PlayerBank['loans']['equipment']>['positions'], rates: MarketRates, add: (position: Position) => void): void {
  if (!leases.length) return;
  const p = catalog.loans.find((x) => x.id === 'equipment_lease');
  if (!p) throw Error('Missing equipment product');
  const key = benchmarkKey(p.rate.benchmark), reset = benchmarkRate(rates, p.rate.benchmark) + p.rate.spread;
  for (const x of leases) for (const bullet of [false, true]) {
    const amount = bullet ? x.residual : x.amount - x.residual;
    if (amount) add({ line: LINE['loans.specialty'], amount, rate: x.rate, payments: bullet ? NONE : x.months,
      quiet: 0, smm: 0, until: x.months, floats: false, reset, key, passUp: 1, passDown: 1, floor: 0, discount: reset, discountKey: key, valued: true, cell: -1, assumed: false });
  }
}

/**
 * The bank's hedges (09 §6). None is valued here: what they are worth at any rates is reckoned by
 * their own book (`hedges.ts`). A hedge that comes to its end is taken to be written again for the
 * same term: a swap at the fixed rate swaps then cost, an option on the terms it has.
 */
function addHedges(catalog: Catalog, book: HedgeBook, rates: MarketRates, assets: number, add: (position: Position) => void): void {
  const { index } = catalog.config.hedges;
  const key = benchmarkKey(index);
  const now = benchmarkRate(rates, index);
  const plain = { payments: NONE, quiet: 0, smm: 0, floor: 0, discount: 0, discountKey: 0, valued: false, cell: -1, assumed: false } as const;
  for (const hedge of book.held) {
    const { instrument, notional, rate, termMonths, left } = hedge;
    if (instrument === 'payFixedSwap' || instrument === 'receiveFixedSwap') {
      const floating = { ...plain, amount: notional, rate: now, until: 0, floats: true, reset: now, key, passUp: 1, passDown: 1 };
      const fixed = { ...plain, amount: notional, rate, until: left, floats: false, reset: quoteHedge(catalog, rates, assets, instrument, notional, termMonths).rate, key: curveKey(termMonths), passUp: 1, passDown: 1 };
      const pays = instrument === 'payFixedSwap' ? fixed : floating;
      const receives = instrument === 'payFixedSwap' ? floating : fixed;
      add({ ...receives, line: LINE['hedges.receive'] });
      add({ ...pays, line: LINE['hedges.pay'] });
      continue;
    }
    // A cap pays what the index stands over its strike, a floor what it stands under; either costs its premium, a year, whatever rates do.
    const cost = (hedge.premium / notional / termMonths) * MONTHS_PER_YEAR;
    const pass = instrument === 'cap' ? 1 : -1;
    const over = instrument === 'cap' ? now - rate : rate - now;
    add({ ...plain, line: LINE['hedges.options'], amount: notional, rate: Math.max(0, over) - cost, until: left, floats: true, reset: over - cost, key, passUp: pass, passDown: pass, floor: -cost });
  }
  // What a hedge closed early brought comes into income by the month, whatever rates do, and is not replaced.
  for (const entry of book.deferred) {
    const amount = Math.abs(entry.amount);
    add({ ...plain, line: LINE['hedges.options'], amount, rate: ((entry.amount < 0 ? -1 : 1) * MONTHS_PER_YEAR) / entry.left, until: entry.left, floats: false, reset: 0, key, passUp: 0, passDown: 0 });
  }
}

/** The positions of a book of hedges alone: what `ratePositions` adds for them. */
export function hedgePositions(catalog: Catalog, book: Pick<HedgeBook, 'held' | 'deferred'>, rates: MarketRates, assets: number): Position[] {
  const positions: Position[] = [];
  addHedges(catalog, book as HedgeBook, rates, assets, (position) => {
    if (position.amount > 0) positions.push(position);
  });
  return positions;
}

/**
 * What there is to hedge, by hedged item (`HEDGED_ITEMS`), cents, and what each earns or pays a
 * year, by balance: loans at a fixed rate and the securities for sale; loans at a floating rate,
 * cash and what is lent overnight; and the funding whose cost follows the market, which is
 * deposits without a term that bear interest and what is borrowed overnight. Loans that are
 * behind are no part of it.
 */
export function hedgedItems(catalog: Catalog, bank: PlayerBank, positions: readonly Position[]): { readonly amounts: number[]; readonly rates: number[] } {
  const amounts = HEDGED_ITEMS.map(() => 0);
  const weighted = HEDGED_ITEMS.map(() => 0);
  const fixed = HEDGED_ITEMS.indexOf('fixedAssets');
  const floating = HEDGED_ITEMS.indexOf('floatingAssets');
  const funding = HEDGED_ITEMS.indexOf('funding');
  const firstLoan = LINE[`loans.${LOAN_FAMILIES[0]}`];
  const lastLoan = LINE[`loans.${LOAN_FAMILIES[LOAN_FAMILIES.length - 1] as (typeof LOAN_FAMILIES)[number]}`];
  for (const position of positions) {
    const { line } = position;
    let at = -1;
    if (line >= firstLoan && line <= lastLoan) at = position.floats ? floating : fixed;
    else if (line === LINE.cash || line === LINE.dueFrom || line === LINE.fedFundsSold) at = floating;
    else if (line === LINE.borrowedOvernight || (position.assumed && line !== LINE['deposits.nib'])) at = funding;
    if (at < 0) continue;
    amounts[at] = (amounts[at] as number) + position.amount;
    weighted[at] = (weighted[at] as number) + position.amount * position.rate;
  }
  // Securities for sale, at cost: those held to maturity cannot be hedged.
  const book = bank.securities;
  amounts[fixed] = (amounts[fixed] as number) + securitiesCost(catalog, book).afs;
  for (let l = 0; l < book.weightedEnd.length; l += 2) weighted[fixed] = (weighted[fixed] as number) + (book.weightedEnd[l] as number);
  return { amounts: amounts.map((amount) => Math.floor(amount)), rates: amounts.map((amount, at) => (amount > 0 ? (weighted[at] as number) / amount : 0)) };
}

function addSecurities(catalog: Catalog, bank: PlayerBank, rates: MarketRates, reinvestMonths: number, add: (position: Position) => void): void {
  const book = bank.securities;
  const { offsets, months, balance, rate } = book.ladder;
  for (let l = 0; l < months.length; l++) {
    const classIndex = l >> 1;
    const c = catalog.securities[classIndex];
    if (!c) continue;
    const pool = catalog.securityPool[classIndex];
    // What comes back is put into a new issue of the class: a pool at its full term, a bond at the maturity the bank buys.
    const term = pool ? c.maxMaturityMonths : Math.min(c.maxMaturityMonths, Math.max(c.minMaturityMonths, reinvestMonths));
    const reset = securityYield(catalog, rates, classIndex, term);
    const key = c.yield.benchmark ? benchmarkKey(c.yield.benchmark) : curveKey(term);
    const pass = c.yield.ofBenchmark ?? 1;
    const start = offsets[l] as number;
    for (let k = 0, length = months[l] as number; k < length; k++) {
      const par = balance[start + k] as number;
      if (par === 0) continue;
      const coupon = rate[start + k] as number;
      if (!pool) {
        add({ exempt: c.tax !== 'taxable', line: LINE.securities, amount: par, rate: coupon, payments: NONE, quiet: 0, smm: 0, until: k, floats: false, reset, key, passUp: pass, passDown: pass, floor: 0, discount: 0, discountKey: 0, valued: false, cell: -1, assumed: false });
        continue;
      }
      // A pool: its payments, and the pace it would keep to with rates where they are.
      const payments = k + 1;
      const made = book.made[start + k] as number;
      const scheduled = made > 0 ? made * balanceLeft(coupon, payments, c.maxMaturityMonths) : 0;
      const smm = poolSmm(catalog, classIndex, coupon, securityYield(catalog, rates, classIndex, payments), payments, scheduled > 0 ? par / scheduled : 1, 1, true);
      add({ exempt: c.tax !== 'taxable', line: LINE.securities, amount: par, rate: coupon, payments, quiet: 0, smm, until: NONE, floats: false, reset, key, passUp: pass, passDown: pass, floor: 0, discount: 0, discountKey: 0, valued: false, cell: -1, assumed: false });
    }
  }
}

export function addLoans(catalog: Catalog, bank: PlayerBank, rates: MarketRates, nextMonth: number, add: LoanObserver): void {
  // Held by title, off the grid: level payments at the rate each pays now. The share of it that follows its book's index is set
  // again every month; the rest once it is of the age, taken at the average of its loans.
  for (const position of bank.loans.matched?.positions ?? []) {
    const { product, amount, rate, months, smm, floats, over, resets } = position;
    const p = catalog.loans[product];
    if (!p) throw new RangeError('Unknown matched product');
    const floor = p.rate.floor ?? 0, own = benchmarkKey(p.rate.benchmark), { index, fixed } = titleBenchmarks(catalog, product);
    const market = Math.max(floor, benchmarkRate(rates, p.rate.benchmark) + p.rate.spread), left = Math.ceil(months);
    const kind = { exempt: p.ledger.interestIncome === catalog.roles.municipalLoanInterest, line: LINE[`loans.${p.family}`], rate, payments: left, quiet: 0, smm,
      passUp: 1, passDown: 1, valued: true, cell: -1, assumed: false };
    const floating = index === null ? 0 : Math.round(amount * floats);
    if (index !== null && floating) {
      const now = floats * benchmarkRate(rates, index) + over, key = benchmarkKey(index);
      add({ ...kind, amount: floating, until: left, floats: true, reset: now, key, floor: 0, discount: now, discountKey: key }, product, -1);
    }
    if (amount === floating) continue;
    const again = titleResetMonths(catalog, product, position), sets = resets && fixed !== null && again !== null && again < left;
    add({ ...kind, amount: amount - floating, until: sets ? Math.round(again) : left, floats: false, discount: market, discountKey: own,
      ...(sets ? { reset: (index === null ? 0 : floats * benchmarkRate(rates, index)) + (1 - floats) * benchmarkRate(rates, fixed) + resets.margin, key: benchmarkKey(fixed), floor: 0 }
        : { reset: market, key: own, floor }) }, product, -1);
  }
  const { grid, sales } = bank.loans;
  const { tiers, buckets, balance, coupon, spread, remTerm, late, floor: floors, floating } = grid;
  const last = buckets - 1;
  const toQuarter = monthsToQuarter(nextMonth);
  const rules = catalog.loanRules;
  const speeds = lastingSpeeds(catalog, grid, rates, new Float64Array(grid.cells));
  const floatKey = benchmarkKey(catalog.loanFloatingIndex);
  let cell = 0;
  // Reuse the same quarter conversion for all cohorts in the tax outlook.
  const ahead = (q: number, k: number) => toQuarter + MONTHS_PER_QUARTER * (q - k - 1) - 1;
  catalog.loans.forEach((p, product) => {
    const line = LINE[`loans.${p.family}`];
    const key = benchmarkKey(p.rate.benchmark);
    const index = benchmarkRate(rates, p.rate.benchmark);
    const floats = p.rate.type === 'floating';
    const productFloor = p.rate.floor ?? 0;
    const adds = catalog.config.tiers[p.credit.tiers].rateAdd;
    const interestOnly = catalog.loanInterestOnlyQuarters[product] as number;
    const balloon = rules.balloonQuarter[product] as number;
    const first = rules.firstResetQuarter[product] as number;
    const every = Math.max(1, rules.resetEveryQuarters[product] as number);
    const adjusts = p.rate.adjusts;
    const responds = catalog.loanPrepayResponse[product] !== null;
    // Loans held for sale are sold in the coming month, and what the bank then makes to sell is made at the market's rate.
    const held = (sales.cost[product] as number) - (sales.writtenDown[product] as number);
    if (held > 0) add({ exempt: p.ledger.interestIncome === catalog.roles.municipalLoanInterest, line: LINE.loansHeldForSale, amount: held, rate: sales.coupon[product] as number, payments: NONE, quiet: 0, smm: 0, until: 0, floats: true, reset: sales.coupon[product] as number, key, passUp: 1, passDown: 1, floor: productFloor, discount: 0, discountKey: 0, valued: false, cell: -1, assumed: false }, product, -1);
    for (let t = 0; t < tiers; t++) {
      const market = Math.max(productFloor, index + p.rate.spread + (adds[t] as number));
      for (let k = 0; k < buckets; k++, cell++) {
        const owed = balance[cell] as number;
        if (owed === 0) continue;
        // A loan that is behind earns nothing and is priced by its workout, not by rates.
        const paying = owed - (late ? lateIn(late, cell) : 0);
        if (!(paying > 0)) continue;
        const quiet = k < interestOnly ? ahead(interestOnly, k) : 0;
        // What is left comes due at the balloon: at the next quarter for a loan that was behind when its own came.
        const matures = balloon > 0 ? ahead(Math.max(balloon, k + 1), k) : NONE;
        const own = Math.max(productFloor, floors ? (floors[cell] as number) : 0);
        const rate = coupon[cell] as number;
        const payments = remTerm[cell] as number;
        const smm = speeds[cell] as number;
        if (floats) {
          // A floating rate is set again at the start of every month; what its floor and its spread are worth is reckoned to its maturity.
          add({ exempt: p.ledger.interestIncome === catalog.roles.municipalLoanInterest, line, amount: paying, rate, payments, quiet, smm, until: matures, floats: true, reset: index + (spread[cell] as number), key, passUp: 1, passDown: 1, floor: own, discount: index + p.rate.spread + (adds[t] as number), discountKey: key, valued: true, cell: -1, assumed: false }, product, k);
          continue;
        }
        // A rate fixed for some years of a longer loan is set again when they are up; the loans older than the vintages kept come up for theirs in turn.
        let resets = NONE;
        let resetTo = index + (spread[cell] as number);
        let resetKey = key;
        if (first > 0) {
          const due = k < first ? first : first + Math.ceil((k + 1 - first) / every) * every;
          resets = k === last ? ahead(k + 1, k) + Math.round((MONTHS_PER_QUARTER * (every - 1)) / 2) : ahead(due, k);
          if (adjusts) {
            resetTo = benchmarkRate(rates, adjusts.benchmark) + adjusts.margin + (adds[t] as number);
            resetKey = benchmarkKey(adjusts.benchmark);
          }
        }
        const until = Math.min(matures, resets);
        const share = floating ? Math.min(1, Math.max(0, floating[cell] as number)) : 0;
        if (share < 1) add({ exempt: p.ledger.interestIncome === catalog.roles.municipalLoanInterest, line, amount: paying * (1 - share), rate, payments, quiet, smm, until, floats: false, reset: resetTo, key: resetKey, passUp: 1, passDown: 1, floor: productFloor, discount: market, discountKey: key, valued: true, cell: responds ? cell : -1, assumed: false }, product, k);
        // The share lent at a floating rate follows its own index from the rate it stands at.
        if (share > 0) add({ exempt: p.ledger.interestIncome === catalog.roles.municipalLoanInterest, line, amount: paying * share, rate, payments, quiet, smm, until: matures, floats: true, reset: rate, key: floatKey, passUp: 1, passDown: 1, floor: 0, discount: rate, discountKey: floatKey, valued: true, cell: -1, assumed: false }, product, k);
      }
    }
  });
}

function addDeposits(catalog: Catalog, bank: PlayerBank, rates: MarketRates, assumptions: DepositAssumptions, add: (position: Position) => void): void {
  const book = bank.deposits;
  const S = catalog.depositSegments.length;
  const { longestMonths } = catalog.config.rateRisk.nonMaturity;
  const shopper = rateMoneyAssumptions(catalog);
  const policyKey = benchmarkKey('fedFunds');
  catalog.deposits.forEach((p, i) => {
    const line = LINE[`deposits.${p.type}`];
    const ladder = catalog.ladderOf[i] as number;
    const balanceOf = book.balance[i] as number;
    if (balanceOf === 0) return;
    if(p.source==='correspondent'){
      const rate=Number(book.rate[i]);
      add({line,amount:balanceOf,rate,payments:NONE,quiet:0,smm:0,until:1,floats:true,reset:rate,key:policyKey,passUp:1,passDown:1,
        floor:0,discount:rate,discountKey:policyKey,valued:true,cell:-1,assumed:false});
      return;
    }
    if (ladder >= 0) {
      // Certificates: each rung is repaid when due, and what renews takes the rate the bank then offers, which follows the market by its holders' betas.
      let held = 0;
      let rising = 0;
      let falling = 0;
      for (let s = 0; s < S; s++) {
        const part = book.segmentBalance[i * S + s] as number;
        const forRate = Math.min(part, book.rateBalance[i * S + s] as number);
        held += part;
        rising += (part - forRate) * (assumptions.betaRising[s] as number) + forRate * shopper.betaRising;
        falling += (part - forRate) * (assumptions.betaFalling[s] as number) + forRate * shopper.betaFalling;
      }
      const offered = book.rate[i] as number;
      const term = p.termMonths ?? 1;
      const start = book.ladder.offsets[ladder] as number;
      for (let k = 0, length = book.ladder.months[ladder] as number; k < length; k++) {
        const owed = book.ladder.balance[start + k] as number;
        if (owed === 0) continue;
        const own = book.ladder.rate[start + k] as number;
        add({ line, amount: owed, rate: own, payments: NONE, quiet: 0, smm: 0, until: k, floats: false, reset: offered > 0 ? offered : own, key: curveKey(term), passUp: held > 0 ? rising / held : 1, passDown: held > 0 ? falling / held : 1, floor: 0, discount: treasuryYield(rates, Math.max(1, k)), discountKey: curveKey(k), valued: true, cell: -1, assumed: false });
      }
      return;
    }
    // A deposit without a term: paid what the bank chooses, which follows the policy rate by a beta, and staying as long as its kind of depositor does.
    const paid = paidRate(catalog, book, i);
    const bearing = p.type !== 'nib';
    const part = (amount: number, lifeYears: number, betaRising: number, betaFalling: number) => {
      const lifeMonths = Math.max(1, lifeYears * MONTHS_PER_YEAR);
      const tenor = curveKey(Math.min(longestMonths, lifeMonths));
      add({ line, amount, rate: paid, payments: NONE, quiet: 0, smm: Math.min(1, 1 / lifeMonths), until: longestMonths, floats: true, reset: paid, key: policyKey, passUp: bearing ? betaRising : 0, passDown: bearing ? betaFalling : 0, floor: 0, discount: treasuryYield(rates, tenor), discountKey: tenor, valued: true, cell: -1, assumed: true });
    };
    for (let s = 0; s < S; s++) {
      const held = book.segmentBalance[i * S + s] as number;
      if (held === 0) continue;
      const forRate = Math.min(held, book.rateBalance[i * S + s] as number);
      part(held - forRate, assumptions.lifeYears[s] as number, assumptions.betaRising[s] as number, assumptions.betaFalling[s] as number);
      part(forRate, Math.min(shopper.lifeYears, assumptions.lifeYears[s] as number), shopper.betaRising, shopper.betaFalling);
    }
  });
}
