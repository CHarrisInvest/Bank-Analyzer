/**
 * The measures of liquidity a bank watches each month, and the limits its board sets on them
 * (08_deposits_funding_liquidity.md §7.1, §7.2). Cents and shares.
 *
 * The survival horizon is how long the bank could meet a stress scenario out of its cash, what it
 * has lent overnight and what the steps of its waterfall that hold in stress could raise. The
 * scenario is a run (§8): it opens with the worst the game draws on what is uninsured and secured
 * by nothing, and once that has fallen below them a share of insured and of uninsured deposits
 * goes on leaving each month; certificates raised in Treasury are paid out as they come due,
 * federal funds bought are called, borrowers draw on their commitments, and rates jump in its
 * first month, so that the dealer who holds cash for the bank's swaps calls for more. The
 * liquidity coverage and stable funding ratios are estimates on a few of the rules' factors,
 * shown for information.
 */
import { LIQUIDITY_FLOORS, LIQUIDITY_LIMITS, type FundingStep, type LiquidityLimit } from '@denovo/config';
import { undrawnByProduct } from '../credit/draws';
import { MONTHS_PER_YEAR } from '../core/time';
import { cashBalance, type PlayerBank } from './bank';
import { borrowedMoney, termAdvances, type FundingStanding } from './borrowing';
import type { Catalog } from './catalog';
import { uninsuredDeposits } from './deposit-book';
import { fundingRoom, type StepRoom, type WaterfallStep } from './funding';
import { loanBalances } from './loan-book';
import type { MarketRates } from './market-rates';
import { classTotal, grossLoans, netAssets, totalAssets, totalDeposits } from './measures';
import { collateralPosition } from './pledging';
import { collateralRequired, hedgeWorth, isSwap } from './hedges';
import { shockedRates } from './rate-risk';
import { runnableDeposits, runRate, worstSeverity } from './runs';
import { classMarketValues } from './securities-book';
import { brokeredPosition } from './wholesale';

/** The survival horizon is told in days of a thirty-day month. */
const DAYS_PER_MONTH = 30;

export interface LiquidityMeasures {
  readonly totalAssets: number;
  readonly cash: number;
  readonly fedFundsSold: number;
  /** Securities no pledge holds, at market value; and what of them counts as liquid after a haircut for each class. */
  readonly freeSecurities: number;
  readonly liquidSecurities: number;
  /** Cash, federal funds sold and liquid securities; and their share of assets (null for a bank with no assets). */
  readonly liquidAssets: number;
  readonly liquidityRatio: number | null;
  readonly loans: number;
  readonly deposits: number;
  readonly loansToDeposits: number | null;
  /** Everything borrowed that is not a deposit; with certificates sold through brokers and rate boards, wholesale funding, and its share of liabilities. */
  readonly borrowings: number;
  readonly wholesaleFunding: number;
  readonly wholesaleShare: number | null;
  /** What the rules count as brokered, and its share of deposits. */
  readonly brokered: number;
  readonly brokeredShare: number | null;
  readonly uninsured: number;
  readonly uninsuredShare: number | null;
  /** The share of deposits held by the kinds of depositor with the largest accounts. */
  readonly concentration: number | null;
  /** What more each step of the waterfall could raise today, and what the Home Loan Bank and the discount window together would lend. */
  readonly room: StepRoom;
  readonly securedRoom: number;
  /** Days the bank would last in the stress scenario; `survivalCapped` where it outlasts the scenario. */
  readonly survivalDays: number;
  readonly survivalCapped: boolean;
  /** What the bank could draw on in the scenario, and what leaves in its first month. */
  readonly stressSources: number;
  readonly stressFirstMonth: number;
  /** Estimates: liquid assets over thirty days' outflows, and stable funding over what the assets call for; null where there is nothing to divide by. */
  readonly liquidityCoverage: number | null;
  readonly stableFunding: number | null;
  /** False while the bank's deposits are no more than its equity: a new bank funded by its capital is not held to the limits on its mix of funding. */
  readonly mixJudged: boolean;
}

const ratio = (numerator: number, denominator: number): number | null => (denominator > 0 ? numerator / denominator : null);

/** What comes due of the certificates raised in Treasury in each of the coming months, cents: the first entry is the coming month. */
function certificatesDue(catalog: Catalog, bank: PlayerBank, months: number): number[] {
  const due = new Array<number>(months).fill(0);
  const { ladder } = bank.deposits;
  for (const { product } of catalog.certificates) {
    const l = catalog.ladderOf[product] as number;
    if (l < 0) continue;
    const start = ladder.offsets[l] as number;
    const length = ladder.months[l] as number;
    for (let k = 0; k < Math.min(length, months); k++) due[k] = (due[k] as number) + (ladder.balance[start + k] as number);
  }
  return due;
}

/**
 * What more the dealer who holds cash for the bank's swaps would call for at once after a jump in
 * rates of `move`, up or down, whichever costs the bank more, cents (09 §6).
 */
export function dealerCall(catalog: Catalog, bank: PlayerBank, rates: MarketRates, move: number): number {
  const book = bank.hedges;
  if (!(move > 0) || !book.held.some((hedge) => isSwap(hedge.instrument))) return 0;
  const { initialShareOfNotional } = catalog.config.hedges.margin;
  let most = 0;
  for (const shift of [move, -move]) {
    const moved = shockedRates(catalog, rates, { id: 'stress', label: 'stress', kind: 'parallel', shift });
    let notional = 0;
    let worth = 0;
    for (const hedge of book.held) {
      if (!isSwap(hedge.instrument)) continue;
      notional += hedge.notional;
      worth += hedgeWorth(catalog, moved, hedge.instrument, hedge.notional, hedge.rate, hedge.left);
    }
    most = Math.max(most, Math.ceil(notional * initialShareOfNotional) + Math.max(0, Math.ceil(-worth)) - Math.max(book.collateral, collateralRequired(catalog, book)));
  }
  return Math.max(0, most);
}

export function liquidityMeasures(catalog: Catalog, bank: PlayerBank, rates: MarketRates, standing: FundingStanding, steps: readonly WaterfallStep[]): LiquidityMeasures {
  const { liquidity } = catalog.config;
  const balances = bank.ledger.balances;
  const assets = totalAssets(catalog, balances);
  const cash = cashBalance(catalog, bank);
  const { fedFundsSold } = bank.borrowings;
  const loans = grossLoans(catalog, balances);
  const deposits = totalDeposits(catalog, balances);
  const liabilities = classTotal(catalog, balances, 'liability');
  const position = collateralPosition(catalog, bank, rates, undefined, standing.facility === true);
  const worth = position.availableForSale + position.heldToMaturity;
  const free = Math.max(0, position.spare);

  // Securities by class: what counts as liquid, and the stable funding they call for.
  let liquidWorth = 0;
  let fundingForSecurities = 0;
  const forSale = new Float64Array(catalog.securities.length);
  const toMaturity = new Float64Array(catalog.securities.length);
  classMarketValues(catalog, bank.securities, rates, forSale, toMaturity);
  catalog.securities.forEach((_, c) => {
    const held = (forSale[c] as number) + (toMaturity[c] as number);
    liquidWorth += held * (catalog.securityLiquid[c] as number);
    fundingForSecurities += held * (catalog.securityRequiredFunding[c] as number);
  });
  const liquidSecurities = worth > 0 ? Math.floor(free * (liquidWorth / worth)) : 0;
  const liquidAssets = cash + fedFundsSold + liquidSecurities;

  // Whose the deposits are: certificates raised in Treasury, and the bank's customers' money, insured and not.
  let certificates = 0;
  for (const { product } of catalog.certificates) certificates += bank.deposits.balance[product] as number;
  const uninsured = uninsuredDeposits(catalog, bank.deposits);
  const insured = Math.max(0, deposits - certificates - uninsured);
  const S = catalog.depositSegments.length;
  let concentrated = 0;
  for (const s of catalog.concentrationSegments) for (let i = 0; i < catalog.deposits.length; i++) concentrated += bank.deposits.segmentBalance[i * S + s] as number;
  const borrowings = borrowedMoney(bank);
  const brokered = brokeredPosition(catalog, bank).brokered;
  const undrawn = undrawnByProduct(bank.loans.grid, 0, new Float64Array(catalog.loans.length)).reduce((sum, amount) => sum + amount, 0);

  // The stress scenario: what the bank could draw on, and how many days of outflows that meets.
  const room = fundingRoom(catalog, bank, rates, standing, steps, undefined, position);
  const held = new Set<FundingStep>(liquidity.waterfall.steps.filter((entry) => entry.heldInStress).map((entry) => entry.id));
  const inStress = fundingRoom(catalog, bank, rates, standing, steps, (step) => held.has(step), position);
  let sources = cash + fedFundsSold;
  for (const { step } of steps) sources += inStress[step];
  // In the scenario's first month the discount window lends only what can be pledged in time.
  const slow = standing.windowInTime !== undefined && standing.windowInTime < 1 ? 0 : inStress.discountWindow * (1 - catalog.config.runs.run.windowInTimeShare);
  const { horizonMonths, runoffPerMonth, commitmentsDrawnPerMonth, rateMove } = liquidity.stress;
  const { runs } = catalog.config;
  const due = certificatesDue(catalog, bank, horizonMonths);
  // A run is on what is over the limit and secured by nothing; the rest of the bank's customers' money leaves as insured money does.
  const runnable = Math.min(runnableDeposits(catalog, bank.deposits).uninsured, Math.max(0, deposits - certificates));
  const severity = worstSeverity(runs);
  let leftInsured = Math.max(0, deposits - certificates - runnable);
  let leftUninsured = runnable;
  let leftUndrawn = undrawn;
  let gone = 0;
  let survivalDays = horizonMonths * DAYS_PER_MONTH;
  let survivalCapped = true;
  let firstMonth = 0;
  for (let m = 0; m < horizonMonths; m++) {
    const run = runRate(runs, severity, m + 1);
    const leaving = { insured: Math.max(runoffPerMonth.insured, run * runs.run.insuredShare), uninsured: Math.max(runoffPerMonth.uninsured, run) };
    const out = leftInsured * leaving.insured + leftUninsured * leaving.uninsured + (due[m] as number) + leftUndrawn * commitmentsDrawnPerMonth + (m === 0 ? bank.borrowed + dealerCall(catalog, bank, rates, rateMove) : 0);
    if (m === 0) firstMonth = out;
    const within = m === 0 ? sources - slow : sources;
    if (gone + out > within) {
      survivalDays = Math.max(0, Math.floor((m + (within - gone) / out) * DAYS_PER_MONTH));
      survivalCapped = false;
      break;
    }
    gone += out;
    leftInsured *= 1 - leaving.insured;
    leftUninsured *= 1 - leaving.uninsured;
    leftUndrawn *= 1 - commitmentsDrawnPerMonth;
  }

  // The estimates of coverage and stable funding.
  const { outflow30Days: out30, stableFunding: stable, requiredFunding: required } = liquidity.coverage;
  const overnightSecured = bank.borrowings.overnightAdvances + bank.borrowings.repurchase + bank.borrowings.discountWindow;
  const outflows = insured * out30.insured + uninsured * out30.uninsured + (due[0] as number) * out30.certificatesDue + bank.borrowed * out30.unsecured + overnightSecured * out30.secured + undrawn * out30.commitments;
  // What comes back within the month counts for no more than a share of what leaves, as in the rule.
  const netOutflows = outflows - Math.min(fedFundsSold, outflows * out30.inflowCap);
  const yearOut = certificatesDue(catalog, bank, MONTHS_PER_YEAR).reduce((sum, amount) => sum + amount, 0);
  const { advances } = bank.borrowings;
  let advancesWithinYear = 0;
  for (let k = 0; k < Math.min(MONTHS_PER_YEAR, advances.balance.length); k++) advancesWithinYear += advances.balance[k] as number;
  const available = Math.max(0, netAssets(catalog, balances)) * stable.equity + insured * stable.insured + uninsured * stable.uninsured + (certificates - yearOut + termAdvances(bank.borrowings).owed - advancesWithinYear) * stable.overOneYear + yearOut * stable.certificatesWithinYear;
  const byProduct = new Float64Array(catalog.loans.length);
  loanBalances(bank.loans, byProduct);
  let fundingForLoans = 0;
  catalog.loans.forEach((p, i) => (fundingForLoans += (byProduct[i] as number) * (p.family === 'residential' ? required.residentialLoans : required.loans)));
  const otherAssets = Math.max(0, assets - cash - fedFundsSold - loans - worth);
  const needed = fundingForLoans + fundingForSecurities + otherAssets * required.otherAssets + undrawn * required.commitments;

  const wholesaleFunding = borrowings + certificates;
  return {
    totalAssets: assets,
    cash,
    fedFundsSold,
    freeSecurities: free,
    liquidSecurities,
    liquidAssets,
    liquidityRatio: ratio(liquidAssets, assets),
    loans,
    deposits,
    loansToDeposits: ratio(loans, deposits),
    borrowings,
    wholesaleFunding,
    wholesaleShare: ratio(wholesaleFunding, liabilities),
    brokered,
    brokeredShare: ratio(brokered, deposits),
    uninsured,
    uninsuredShare: ratio(uninsured, deposits),
    concentration: ratio(concentrated, deposits),
    room,
    securedRoom: Math.max(room.homeLoanBankOvernight, room.homeLoanBankTerm) + room.discountWindow,
    survivalDays,
    survivalCapped,
    stressSources: sources,
    stressFirstMonth: Math.round(firstMonth),
    liquidityCoverage: ratio(liquidAssets - fedFundsSold, netOutflows),
    stableFunding: ratio(available, needed),
    mixJudged: deposits > Math.max(0, netAssets(catalog, balances)),
  };
}

/** The limits a bank sets, by id. */
export type LiquidityLimits = Record<LiquidityLimit, number>;

/** What each limit is measured against: null where the measure cannot be taken yet. */
export function limitMeasure(measures: LiquidityMeasures, limit: LiquidityLimit): number | null {
  switch (limit) {
    case 'liquidity':
      return measures.liquidityRatio;
    case 'loansToDeposits':
      return measures.mixJudged ? measures.loansToDeposits : null;
    case 'wholesale':
      return measures.mixJudged ? measures.wholesaleShare : null;
    case 'brokered':
      return measures.mixJudged ? measures.brokeredShare : null;
    case 'survivalDays':
      return measures.survivalDays;
    case 'concentration':
      return measures.mixJudged ? measures.concentration : null;
  }
}

/** By limit of `LIQUIDITY_LIMITS`: true where the bank stands outside it. */
export function limitsBreached(measures: LiquidityMeasures, limits: LiquidityLimits): boolean[] {
  return LIQUIDITY_LIMITS.map((limit) => {
    const value = limitMeasure(measures, limit);
    if (value === null) return false;
    return LIQUIDITY_FLOORS.includes(limit) ? value < limits[limit] : value > limits[limit];
  });
}
