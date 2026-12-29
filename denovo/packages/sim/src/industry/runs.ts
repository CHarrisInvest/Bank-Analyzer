import { band } from '../corporate/scorecard';
import { industryConfidence } from './ratings';
/**
 * Deposit runs among the other banks (08_deposits_funding_liquidity.md §8), and what each could
 * borrow before it runs out of liquidity (§6, §7.3). Every bank is scored each month as the
 * player's is (`bank/runs.ts`), on what its balance sheet and its filings show: its deposits over
 * the insurance limit, its equity by the books and with the marks on its securities, what it has
 * earned over twelve months, how large its accounts are and how much of its money came through
 * brokers and rate boards. A run takes its deposits in the county markets, or off its balance
 * sheet where there are none.
 *
 * Their waterfall is a single figure: what other banks' lines, its securities and its loans would
 * raise, at the haircuts the player's lenders apply. What a bank borrows beyond it is emergency
 * borrowing: the bank has run out of liquidity, and is kept open until resolution is built.
 */
import type { ThresholdLine } from '../bank/thresholds';
import { CAMELS_COMPONENTS, PCA_CATEGORIES, type BorrowingConfig, type CapitalConfig, type CreditConfig, type EnforcementConfig, type ExamsConfig, type IndustryCostsConfig, type LoanProduct, type ResolutionConfig, type RunsConfig } from '@denovo/config';
import { RATING_SLOTS } from '../bank/camels';
import type { BusinessParts } from './businesses';
import { createIndustryCapital, type IndustryCapital } from './capital';
import { runScore, stepRun, type RunTraits } from '../bank/runs';
import type { Rng } from '../core/rng';
import type { PropertySale } from './loan-market';
import type { IndustryModel } from './model';
import { RESULT_AT, RESULT_LINES, RESULT_MONTHS, type IndustryState } from './state';

/** The parts of an engine's config the other banks' runs and funding read. */
export interface IndustryFundingParts {
  readonly runs: RunsConfig;
  readonly borrowing: BorrowingConfig;
  readonly capital: CapitalConfig;
  readonly loans: readonly LoanProduct[];
  /** The enforcement ladder: a bank under an action turns around (14 §4.5). None turns around where left out. */
  readonly enforcement?: EnforcementConfig;
  /** The size thresholds: a bank just under a costly one slows its growth (10 §9). None does where left out. */
  readonly thresholds?: readonly ThresholdLine[];
  /** Failure and resolution: a bank short of capital renews no brokered deposits (10 §10). Every bank renews them where left out. */
  readonly resolution?: ResolutionConfig;
  /** The supervisors' guidance on concentration and the books examiners read it on: what a downturn adds to a bank's construction and commercial real estate rises with it (14 §5). No bank's does where left out. */
  readonly concentration?: { readonly guidance: CreditConfig['concentration']; readonly books: ExamsConfig['otherBanks'] };
  /** How the banks' costs are built in a game (`industry/costs.ts`). Every bank's costs keep their share of its assets as filed where left out. */
  readonly costs?: IndustryCostsConfig;
  /** Where the banks' fee income comes from in a game (`industry/businesses.ts`). Every bank's fees keep their share of its assets as filed where left out. */
  readonly businesses?: BusinessParts;
  /** How property taken on loans held by title is sold (`propertySale`). It is kept where left out. */
  readonly property?: PropertySale;
}

/** What a bank could borrow, dollars, as `IndustryRuns.room` reckons it. */
export interface BorrowingRoom {
  /** What other banks' lines would lend it. */
  readonly lines: number;
  /** All it could owe: its lines, and what its collateral would raise where a lender takes it; never less than it owed at the start. */
  readonly room: number;
  /** True where the window lends it only secondary credit for so many months of so many (undercapitalized or worse), so that a month it owes beyond its lines counts. */
  readonly limited: boolean;
}

/** What a month of runs came to among the other banks. Dollars. */
export interface RunsMonth {
  /** Runs that began this month, and the domestic deposits of the banks they began at. */
  readonly begun: number;
  readonly begunDeposits: number;
  /** Banks now in a run. */
  readonly running: number;
  /** Every bank's domestic deposits. */
  readonly deposits: number;
}

export interface IndustryRuns {
  /** What depositors can see of a bank, as its balance sheet stands. */
  traits(state: IndustryState, bank: number): RunTraits;
  /**
   * Before the month: scores every bank on `panic`, the alarm among depositors everywhere, and
   * moves each bank's run on a month. A new run is drawn from `rng(bank)`; with none, no run begins.
   * Depositors read a bank's capital when it reports: with `reported`, the banks have just reported
   * (a quarter has ended, or the game is starting from their filings); otherwise each is scored on
   * the equity it last reported.
   */
  step(state: IndustryState, panic: number, rng: ((bank: number) => Rng) | null, reported: boolean): RunsMonth;
  /** The share of a bank's domestic deposits that no insurance and no collateral covers. */
  runnableShare(state: IndustryState, bank: number): number;
  /** The share of a bank's domestic deposits that its run takes this month, where no market says whose they are. */
  leavingShare(state: IndustryState, bank: number): number;
  /** The banks' regulatory capital, which lenders and the buffer read. */
  readonly capital: IndustryCapital;
  /**
   * What a bank with these assets could owe on its lines and its collateral: never less than it
   * owed at the start, whose lenders are taken to have had their reasons. With `facility` the
   * Federal Reserve lends against securities at what they cost. The Home Loan Bank lends to a bank
   * adequately capitalized or better; the discount window primary credit to one adequately
   * capitalized and rated 3 or better (or not yet rated), and secondary credit to the rest down to
   * significantly undercapitalized, a bank undercapitalized or worse on no more than so many months
   * of so many (`state.windowMonths`; 6.6.6).
   */
  room(state: IndustryState, bank: number, assets: number, facility: boolean): BorrowingRoom;
  /** `room(...).room`. */
  capacity(state: IndustryState, bank: number, assets: number, facility: boolean): number;
}

export function createIndustryRuns(model: IndustryModel, parts: IndustryFundingParts): IndustryRuns {
  const { count: n, sheet, books, depositFacts: facts } = model;
  const { runs, borrowing, capital } = parts;
  const L = sheet.count;
  const R = RESULT_LINES.length;
  const domesticLines = sheet.deposits.filter((entry) => entry.type !== 'foreign').map((entry) => entry.line);
  const taxed = 1 - model.config.behavior.tax.defaultRate;
  /** By bank: the marks on its securities for sale that its equity already held when it last reported. */
  const inEquity = Float64Array.from({ length: n }, (_, b) => (1 - (model.securitiesFacts.heldToMaturityShare[b] as number)) * (model.securitiesFacts.unrealizedGain[b] as number));
  /** By bank: the share of its deposits that came with a relationship. */
  const relationship = Float64Array.from({ length: n }, (_, b) => 1 - Math.min(1, (facts.brokered[b] as number) + (facts.listing[b] as number)));
  /** By bank: what it owed at the start. */
  const owedAtStart = Float64Array.from({ length: n }, (_, b) => sheet.borrowings.reduce((sum, line) => sum + Math.max(0, model.column(sheet.columns[line] as string)[b] as number), 0));
  /** By book: what a lender advances against a dollar of it. */
  const lendable = Float64Array.from(books, (book) => {
    const product = parts.loans.find((loan) => loan.id === model.config.books[book.id]?.product);
    if (!product) return 0;
    return (borrowing.collateral.loans.byProduct[product.id] ?? borrowing.collateral.loans.byFamily[product.family])?.lendable ?? 0;
  });
  const haircut = borrowing.collateral.securities.discountWindow.standard;
  const window = borrowing.discountWindow;
  const homeLoanBankFrom = PCA_CATEGORIES.indexOf(borrowing.homeLoanBank.leastCategory);
  const primaryFrom = PCA_CATEGORIES.indexOf(window.leastCategory);
  const secondaryFrom = PCA_CATEGORIES.indexOf(window.secondary.leastCategory);
  const limitedFrom = PCA_CATEGORIES.indexOf(window.secondary.limitedFrom);
  const COMPOSITE = CAMELS_COMPONENTS.length;
  /** How many of the earlier months kept a bank owed at the window while short of capital. */
  const monthsUsed = (bits: number): number => {
    let used = 0;
    for (let rest = bits >> 1; rest > 0; rest >>= 1) used += rest & 1;
    return used;
  };

  const domestic = (state: IndustryState, bank: number): number => {
    let held = 0;
    for (const line of domesticLines) held += Math.max(0, state.sheet[bank * L + line] as number);
    return held;
  };
  const assetsOf = (state: IndustryState, bank: number): number => {
    let assets = 0;
    for (let line = 0, at = bank * L; line < L; line++, at++) assets += (sheet.assetSign[line] as number) * (state.sheet[at] as number);
    return assets;
  };
  const equityOf = (state: IndustryState, bank: number): number => {
    let equity = 0;
    for (const line of sheet.equity) equity += state.sheet[bank * L + line] as number;
    return equity;
  };
  const regulatory = createIndustryCapital(model, capital);

  function runnableShare(state: IndustryState, bank: number): number {
    const held = domestic(state, bank);
    if (!(held > 0)) return 0;
    // Local governments' money is over the limit and secured by the bank's securities: it has no reason to run.
    return Math.max(0, Math.min(1, (state.uninsured[bank] as number) / held) - (facts.publicFunds[bank] as number));
  }

  function traits(state: IndustryState, bank: number): RunTraits {
    const assets = assetsOf(state, bank);
    const equity = equityOf(state, bank);
    const added = ((state.securitiesGain[bank] as number) - (inEquity[bank] as number)) * taxed;
    let year = 0;
    for (let slot = 0; slot < RESULT_MONTHS; slot++) year += state.results[(slot * n + bank) * R + RESULT_AT.netIncome] as number;
    return {
      confidence:state.agency?industryConfidence(state.agency,bank,assets>0?(equity+added)/assets:0):0,
      uninsuredShare: runnableShare(state, bank),
      equityToAssets: assets > 0 ? equity / assets : 0,
      equityAllInToAssets: assets + added > 0 ? (equity + added) / (assets + added) : 0,
      lossShareOfEquity: year >= 0 ? 0 : equity > 0 ? -year / equity : 1,
      averageAccount: facts.averageAccount[bank] as number,
      relationshipShare: relationship[bank] as number,
      assets,
    };
  }

  function step(state: IndustryState, panic: number, rng: ((bank: number) => Rng) | null, reported: boolean): RunsMonth {
    let begun = 0;
    let begunDeposits = 0;
    let running = 0;
    let deposits = 0;
    state.runFled.fill(0);
    for (let b = 0; b < n; b++) {
      const held = domestic(state, b);
      deposits += held;
      // A bank with no deposits has no depositors to run.
      let score = 0;
      if (held > 0) {
        const seen = traits(state, b);
        if (reported) {
          state.runEquity[b] = seen.equityToAssets;
          state.runEquityAllIn[b] = seen.equityAllInToAssets;
        }
        score = runScore(runs, { ...seen, confidence:state.agency?industryConfidence(state.agency,b,state.runEquityAllIn[b] as number):0, equityToAssets: state.runEquity[b] as number, equityAllInToAssets: state.runEquityAllIn[b] as number }, panic);
      }
      state.runScore[b] = score;
      const months = state.runMonths[b] as number;
      if (months === 0 && !(score >= runs.score.threshold)) continue;
      const next = stepRun(runs, score, months, state.runSeverity[b] as number, rng && months === 0 ? rng(b) : null);
      state.runMonths[b] = Math.min(255, next.months);
      state.runSeverity[b] = next.severity;
      state.runRate[b] = next.rate;
      if (next.began) {
        begun += 1;
        begunDeposits += held;
      }
      if (next.months > 0) running += 1;
    }
    return { begun, begunDeposits, running, deposits };
  }

  function leavingShare(state: IndustryState, bank: number): number {
    const rate = state.runRate[bank] as number;
    if (!(rate > 0)) return 0;
    const exposed = runnableShare(state, bank);
    return rate * exposed + rate * runs.run.insuredShare * (1 - exposed);
  }

  function room(state: IndustryState, bank: number, assets: number, facility: boolean): BorrowingRoom {
    // Lenders read the bank's capital category on the assets it will hold.
    const category = regulatory.category(state, bank, assets);
    const at = PCA_CATEGORIES.indexOf(category);
    const lines = Math.max(0, assets) * borrowing.fedFunds.maxShareOfAssets * Math.min(borrowing.fedFunds.byCategory[category],band(state.agency?.grade[bank])[2]);
    let raised = lines;
    // The Home Loan Bank and the Federal Reserve lend to a bank with the capital for it, against its securities and its loans; the window lends secondary credit to a weaker one for so many months.
    const composite = state.camels[bank * RATING_SLOTS + COMPOSITE] as number;
    const primary = at <= primaryFrom && (composite === 0 || composite <= window.primaryMostComposite);
    const limited = !primary && at >= limitedFrom && at <= secondaryFrom;
    const windowOpen = primary || (at <= secondaryFrom && (!limited || monthsUsed(state.windowMonths[bank] as number) < window.secondary.mostMonths));
    if (at <= homeLoanBankFrom || windowOpen) {
      let securities = 0;
      for (const line of sheet.debtSecurities) securities += state.sheet[bank * L + line] as number;
      raised += facility ? securities : Math.max(0, securities + (state.securitiesGain[bank] as number)) * (1 - haircut);
      books.forEach((book, p) => (raised += Math.max(0, state.sheet[bank * L + book.line] as number) * (lendable[p] as number)));
    }
    return { lines, room: Math.max(owedAtStart[bank] as number, raised), limited: limited && windowOpen && at > homeLoanBankFrom };
  }

  return { traits, step, runnableShare, leavingShare, room, capacity: (state, bank, assets, facility) => room(state, bank, assets, facility).room, capital: regulatory };
}
