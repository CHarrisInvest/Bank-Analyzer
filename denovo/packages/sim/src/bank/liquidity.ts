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
import { fundingRoom, type Draw, type StepRoom, type WaterfallStep } from './funding';
import { loanBalances } from './loan-book';
import type { MarketRates } from './market-rates';
import { classTotal, grossLoans, netAssets, totalAssets, totalDeposits } from './measures';
import { collateralPosition, type CollateralPosition } from './pledging';
import { clientValue, collateralRequired, hedgeWorth, isSwap } from './hedges';
import { shockedRates } from './rate-risk';
import { runnableDeposits, runRate, worstSeverity } from './runs';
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
  readonly liabilities: number;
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
  /** What leaves in each month of the scenario, cents; and what of `stressSources` cannot be had in its first month. */
  readonly stressOutflows: readonly number[];
  readonly stressSlow: number;
  /** Estimates: liquid assets over thirty days' outflows, and stable funding over what the assets call for; null where there is nothing to divide by. */
  readonly coverageBasis: { liquid: number; netOutflows: number; available: number; needed: number } | null;
  readonly liquidityCoverage: number | null;
  readonly stableFunding: number | null;
  /** False while the bank's deposits are no more than its equity: a new bank funded by its capital is not held to the limits on its mix of funding. */
  readonly mixJudged: boolean;
}

const ratio = (numerator: number, denominator: number): number | null => (denominator > 0 ? numerator / denominator : null);

/** Short wholesale proxy. Unsecured overnight funds and the next
 * month's maturing wholesale certificates and secured facilities. */
function notesDue(bank:PlayerBank,offset:number) {
  return bank.finance.issues.reduce((v,i)=>v+(i.terms.entity===1&&i.maturity===(bank.capital?.period??-1)+offset?i.par:0),0);
}
export function shortWholesale(catalog: Catalog, bank: PlayerBank) {
  const b = bank.borrowings;
  return Number(bank.deposits.balance[catalog.deposits.findIndex(p=>p.source==='correspondent')]??0)+notesDue(bank,1)+bank.borrowed + b.overnightAdvances + b.repurchase + (b.customerRepo??0) + b.discountWindow +
    (b.advances.balance[0] ?? 0) + (certificatesDue(catalog, bank, 1)[0] ?? 0);
}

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
  if (!(move > 0) || (!bank.clientSwaps?.length&&!book.held.some((hedge) => isSwap(hedge.instrument)))) return 0;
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
    let calls=0;
    for(const {pair,month} of bank.clientSwaps??[])if(pair.hedge){
      const v=clientValue(catalog,moved,pair.hedge,month);
      calls+=Math.max(0,Math.ceil(pair.hedge.notional*catalog.config.swaps.initial)+Math.max(0,-v)-pair.posted);
    }
    most = Math.max(most, calls+Math.max(0,Math.ceil(notional * initialShareOfNotional) + Math.max(0, Math.ceil(-worth)) - Math.max(book.collateral, collateralRequired(catalog, book))));
  }
  return Math.max(0, most);
}

/** What `lendingWithinLimits` reads of a bank: the few figures of `liquidityMeasures` that say how liquid it is and how it is funded. */
export type FundingMix = Pick<LiquidityMeasures, 'totalAssets' | 'liquidAssets' | 'liabilities' | 'wholesaleFunding' | 'mixJudged'>;

/** The same figures `liquidityMeasures` gives, reckoned alone: for the month's lending, which asks every month and reads nothing else. `position` is the bank's collateral as it stands. */
export function fundingMix(catalog: Catalog, bank: PlayerBank, _rates: MarketRates, position: CollateralPosition): FundingMix {
  const balances = bank.ledger.balances;
  const worth = position.availableForSale + position.heldToMaturity;
  const liquidSecurities = worth > 0 ? Math.floor(Math.max(0, position.spare) * (position.liquidWorth / worth)) : 0;
  let certificates = 0;
  for (const { product } of catalog.certificates) certificates += bank.deposits.balance[product] as number;
  return {
    totalAssets: totalAssets(catalog, balances),
    liquidAssets: cashBalance(catalog, bank) + bank.borrowings.fedFundsSold + liquidSecurities,
    liabilities: classTotal(catalog, balances, 'liability'),
    wholesaleFunding: borrowedMoney(bank) + certificates + Number(bank.deposits.balance[catalog.deposits.findIndex(p=>p.source==='correspondent')]??0),
    mixJudged: totalDeposits(catalog, balances) > Math.max(0, netAssets(catalog, balances)),
  };
}

/**
 * With `brief`, what only a screen reads is left out, for a rule that asks every month: `room` is
 * then what the steps that hold in stress could raise, and the estimates of coverage and stable
 * funding are null. `position` is the bank's collateral as it stands, where the caller has it.
 */
export function liquidityMeasures(catalog: Catalog, bank: PlayerBank, rates: MarketRates, standing: FundingStanding, steps: readonly WaterfallStep[], brief = false, position: CollateralPosition = collateralPosition(catalog, bank, rates, undefined, standing.facility === true), loanSnapshot?: Float64Array): LiquidityMeasures {
  const { liquidity } = catalog.config;
  const balances = bank.ledger.balances;
  const assets = totalAssets(catalog, balances);
  const cash = cashBalance(catalog, bank);
  const { fedFundsSold } = bank.borrowings;
  const loans = grossLoans(catalog, balances);
  const deposits = totalDeposits(catalog, balances);
  const liabilities = classTotal(catalog, balances, 'liability');
  const worth = position.availableForSale + position.heldToMaturity;
  const free = Math.max(0, position.spare);

  // Securities by class: what counts as liquid, and the stable funding they call for.
  const { liquidWorth, fundingForSecurities } = position;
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
  const brokered = brokeredPosition(catalog, bank, standing.composite).brokered;
  const undrawn = undrawnByProduct(bank.loans.grid, 0, new Float64Array(catalog.loans.length)).reduce((sum, amount) => sum + amount, 0) + (bank.community?.unfunded ?? 0);

  // The stress scenario: what the bank could draw on, and how many days of outflows that meets.
  const held = new Set<FundingStep>(liquidity.waterfall.steps.filter((entry) => entry.heldInStress).map((entry) => entry.id));
  const inStress = fundingRoom(catalog, bank, rates, standing, steps, (step) => held.has(step), position);
  const room = brief ? inStress : fundingRoom(catalog, bank, rates, standing, steps, undefined, position);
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
  const institution=Number(bank.deposits.balance[catalog.deposits.findIndex(p=>p.source==='correspondent')]??0);
  const draws=(bank.loans.grid.interbank?.unused??0)+(bank.loans.grid.ndfi?.unused??0)+(bank.loans.grid.abl?.unused??0)+(bank.loans.grid.warehouse?.unused??0);
  // Immediate loss of the largest program on each rail, then run the
  // remainder. Remove each dollar from exactly one insurance bucket.
  let programCall=0, leftUninsured=runnable-institution;
  if(bank.deposits.programs)for(const p of Object.values(bank.deposits.programs)){
    programCall+=p.largest;
    leftUninsured-=p.largestUninsured;
    leftInsured-=p.largest-p.largestUninsured;
    concentrated+=p.largest;
  }
  let leftUndrawn = undrawn-draws;
  // What leaves in each month of the scenario, whatever the bank has to meet it with.
  const leaves: number[] = [];
  for (let m = 0; m < horizonMonths; m++) {
    const run = runRate(runs, severity, m + 1);
    const leaving = { insured: Math.max(runoffPerMonth.insured, run * runs.run.insuredShare), uninsured: Math.max(runoffPerMonth.uninsured, run) };
    leaves.push((m===0?programCall+institution+draws+(bank.loans.grid.interbank?.accrued??0):0)+notesDue(bank,m+1)+leftInsured * leaving.insured + leftUninsured * leaving.uninsured + (due[m] as number) + leftUndrawn * commitmentsDrawnPerMonth + (m === 0 ? bank.borrowed + (bank.borrowings.customerRepo??0) + dealerCall(catalog, bank, rates, rateMove) : 0));
    leftInsured *= 1 - leaving.insured;
    leftUninsured *= 1 - leaving.uninsured;
    leftUndrawn *= 1 - commitmentsDrawnPerMonth;
  }
  const firstMonth = leaves[0] ?? 0;
  const { days: survivalDays, capped: survivalCapped } = daysLasted({ stressOutflows: leaves, stressSources: sources, stressSlow: slow });

  // The estimates of coverage and stable funding: for a screen.
  const estimates = brief
    ? null
    : (() => {
        const { outflow30Days: out30, stableFunding: stable, requiredFunding: required } = liquidity.coverage;
        const overnightSecured = bank.borrowings.overnightAdvances + bank.borrowings.repurchase + (bank.borrowings.customerRepo??0) + bank.borrowings.discountWindow;
        const outflows = institution+draws+(bank.loans.grid.interbank?.accrued??0)+insured * out30.insured + (uninsured-institution) * out30.uninsured + (due[0] as number) * out30.certificatesDue + (notesDue(bank,1)+bank.borrowed) * out30.unsecured + overnightSecured * out30.secured + (undrawn-draws) * out30.commitments;
        // What comes back within the month counts for no more than a share of what leaves, as in the rule.
        const netOutflows = outflows - Math.min(fedFundsSold, outflows * out30.inflowCap);
        const yearOut = certificatesDue(catalog, bank, MONTHS_PER_YEAR).reduce((sum, amount) => sum + amount, 0);
        const { advances } = bank.borrowings;
        let advancesWithinYear = 0;
        for (let k = 0; k < Math.min(MONTHS_PER_YEAR, advances.balance.length); k++) advancesWithinYear += advances.balance[k] as number;
        const longNotes=bank.finance.issues.reduce((v,i)=>v+(i.terms.entity===1&&i.terms.kind!=='preferred'&&
          (i.maturity===null||i.maturity>(bank.capital?.period??-1)+MONTHS_PER_YEAR)?i.par:0),0);
        const available = Math.max(0, netAssets(catalog, balances)) * stable.equity + insured * stable.insured + (uninsured-institution) * stable.uninsured + (certificates - yearOut + termAdvances(bank.borrowings).owed - advancesWithinYear+longNotes) * stable.overOneYear + yearOut * stable.certificatesWithinYear;
        // A full rating also reads this exact closing book by family.
        const byProduct = loanSnapshot ?? new Float64Array(catalog.loans.length);
        loanBalances(bank.loans, byProduct);
        let fundingForLoans = 0;
        catalog.loans.forEach((p, i) => (fundingForLoans += (byProduct[i] as number) * (p.family === 'residential' ? required.residentialLoans : required.loans)));
        fundingForLoans += (bank.community?.loans ?? 0) * required.loans;
        for(const x of bank.trustPositions??[])if(x.loan){
          const mortgage=catalog.loans.find(p=>p.id===x.product)?.family==='residential';
          fundingForLoans+=x.loan*(mortgage?required.residentialLoans:required.loans);
        }
        const otherAssets = Math.max(0, assets - cash - fedFundsSold - loans - worth);
        const needed = fundingForLoans + fundingForSecurities + otherAssets * required.otherAssets + undrawn * required.commitments;
        return { netOutflows, available, needed };
      })();

  const wholesaleFunding = borrowings + certificates+institution;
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
    liabilities,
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
    stressOutflows: leaves,
    stressSlow: slow,
    coverageBasis: estimates && { liquid: liquidAssets - fedFundsSold, ...estimates },
    liquidityCoverage: estimates ? ratio(liquidAssets - fedFundsSold, estimates.netOutflows) : null,
    stableFunding: estimates ? ratio(estimates.available, estimates.needed) : null,
    mixJudged: deposits > Math.max(0, netAssets(catalog, balances)),
  };
}

/** What leaves in the stress scenario and what the bank has to meet it with: all its days of survival, and its shortfall, turn on. */
type StressRun = Pick<LiquidityMeasures, 'stressOutflows' | 'stressSources' | 'stressSlow'>;

/** What the bank could draw on by a day of the scenario's month `m`: what cannot be pledged in time is missing only from the first. */
const drawnBy = (run: StressRun, m: number): number => (m === 0 ? run.stressSources - run.stressSlow : run.stressSources);

/** The whole days the bank lasts in the scenario; `capped` where it outlasts it. */
function daysLasted(run: StressRun): { readonly days: number; readonly capped: boolean } {
  const { stressOutflows } = run;
  let gone = 0;
  for (let m = 0; m < stressOutflows.length; m++) {
    const out = stressOutflows[m] as number;
    const within = drawnBy(run, m);
    if (gone + out > within) return { days: Math.max(0, Math.floor((m + (within - gone) / out) * DAYS_PER_MONTH)), capped: false };
    gone += out;
  }
  return { days: stressOutflows.length * DAYS_PER_MONTH, capped: true };
}

/**
 * What the bank would be short, cents, if it had to last `days` of the stress scenario: the most
 * that has left by any day up to then beyond what it could draw on by that day. A shortfall early
 * in the scenario is not made good by what can be had only later. Nothing exactly where
 * `survivalDays`, which counts whole days, reaches `days`.
 */
export function survivalShortfall(run: StressRun, days: number): number {
  const target = Math.min(Math.ceil(days), run.stressOutflows.length * DAYS_PER_MONTH);
  if (daysLasted(run).days >= target) return 0;
  const months = target / DAYS_PER_MONTH;
  let gone = 0;
  let short = 0;
  // Money leaves evenly within a month, so the most the bank is short in one is at its end, or at the last day asked for.
  for (let m = 0; m < months; m++) {
    gone += (run.stressOutflows[m] as number) * Math.min(1, months - m);
    short = Math.max(short, gone - drawnBy(run, m));
  }
  return Math.max(1, Math.ceil(short));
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

/**
 * What the bank may lend in a month and stay inside the board's limits on liquidity, cents
 * (08 §7.2; 26 §1: a policy and a department head never break them): `cash` is what it could
 * lend out of the cash it has and the securities it could sell, `borrowed` what the steps of its
 * waterfall that fund lending would lend it. It lends no further than leaves its liquid assets at
 * the least the board allows of its assets as they are once it has borrowed, and nothing while
 * they are under it; and on borrowed money no further than its most wholesale funding. `raised` says
 * how the month's funding would raise it (`lendingSources`): securities pledged for what is
 * borrowed are liquid no longer. Loans to deposits are not held here: that is what the bank's
 * pricing steers, month by month, and a bank does not stop lending the day its deposits first pass
 * its equity. `held` names the limit that held it back the most,
 * null where none did.
 */
export function lendingWithinLimits(measures: FundingMix, limits: Pick<LiquidityLimits, 'liquidity' | 'wholesale'>, cash: number, borrowed: number, raised?: { readonly inHand: number; readonly draws: readonly Draw[] }): { readonly capacity: number; readonly held: LiquidityLimit | null } {
  // Cash short of the operating minimum is made up from what is borrowed before any of it is lent.
  const own = Math.max(0, cash);
  const lent = Math.max(0, borrowed + Math.min(0, cash));
  let capacity = Math.max(0, Math.floor(cash + borrowed));
  let held: LiquidityLimit | null = null;
  const hold = (limit: LiquidityLimit, most: number) => {
    if (most < capacity) {
      capacity = Math.max(0, Math.floor(most));
      held = limit;
    }
  };
  // What liquid assets are over the least the board allows. A dollar lent out of them takes a dollar of it; a dollar
  // borrowed to lend leaves them as they are but adds to assets, and takes the floor's share of a dollar. The bank pays
  // for its loans in cash and borrows at the month's end what it is then short (`fundBank`), so its own money is counted
  // first: counted after the borrowing it would allow more, and the cash paid out would leave the bank under the floor.
  const spare = Math.max(0, measures.liquidAssets - limits.liquidity * measures.totalAssets);
  hold('liquidity', spare < own ? spare : own + (spare - own < limits.liquidity * lent ? (spare - own) / limits.liquidity : lent));
  if (raised) {
    // And as the month's funding would raise it: the cash in hand, then each draw in turn, with what it adds to assets and what it takes from
    // liquid ones. What the draws do not cover would come out of the operating minimum itself.
    let most = raised.inHand;
    let left = spare - most;
    for (const { raises, adds, takes } of raised.draws) {
      if (!(left > 0)) break;
      const cost = takes + limits.liquidity * adds;
      most += cost > left ? raises * (left / cost) : raises;
      left -= cost;
    }
    hold('liquidity', most + Math.max(0, left));
  }
  if (measures.mixJudged) {
    // Wholesale funding as a share of liabilities once `x` more is borrowed is (w + x) / (l + x); what makes up the operating minimum is part of `x`, and is not lent.
    const more = limits.wholesale < 1 ? (limits.wholesale * measures.liabilities - measures.wholesaleFunding) / (1 - limits.wholesale) : Number.POSITIVE_INFINITY;
    hold('wholesale', Math.min(own, capacity) + Math.max(0, Math.min(lent, more + Math.min(0, cash))));
  }
  return { capacity, held };
}
