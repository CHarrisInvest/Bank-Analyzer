/**
 * The other banks' deposit insurance and size thresholds, and the Deposit Insurance Fund
 * (10_capital_and_regulation.md §8-§9; 14_ai_banks_and_competition.md §6).
 *
 * Each bank is priced as the player's bank is (`bank/assessment.ts`): newly insured for its first
 * five years, by its risk category; then on the established small bank's scorecard; and as a large
 * bank once its assets stand at $10 billion or more at four quarter ends running. Its figures are
 * its balance sheet as it stands, its last twelve months of results and its ratings, which are
 * hidden from the player. A bank's filings already hold the assessment it paid as the game opened:
 * its costs move only by what the rate it is priced at differs from the one it was priced at then.
 * An insured branch of a foreign bank files no capital and is not rated: it keeps the rate it
 * opened with.
 *
 * Its thresholds likewise: those it stood over as the game opened are in its filed costs; one it
 * crosses in the game costs it once, and every year while it stands over it. Its assets at each
 * quarter end are its months' results; its assets at the last December 31s are kept, those before
 * the game read back from its own pace of growth.
 *
 * The fund takes in every bank's assessment, the player's among them, earns the Treasury yield on
 * its balance and pays the FDIC's costs, a share of the insured deposits last measured. At each
 * quarter end its insured deposits are measured, every bank's and the player's, and its reserve
 * ratio chooses the schedule the next quarter is priced on. Its losses on failed banks are stage 8's.
 */
import { ASSESSMENT_PRICINGS, type AssessmentPricing, type AssessmentsConfig, type CreditConfig, type ExamsConfig, type LoanProduct } from '@denovo/config';
import { loanMixCategory, priceAssessment, type AssessmentFigures, type AssessmentResult } from '../bank/assessment';
import { ratingsFrom, RATING_SLOTS } from '../bank/camels';
import { treasuryYield, type MarketRates } from '../bank/market-rates';
import { coveredBits, oneTimeStepCost, yearlyStepCost, type ThresholdLine } from '../bank/thresholds';
import { pow } from '../core/dmath';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR } from '../core/time';
import type { IndustryCapital } from './capital';
import type { IndustryModel } from './model';
import { FUND_AT, RESULT_AT, RESULT_LINES, RESULT_MONTHS, YEAR_ENDS, type FundQuarter, type IndustryState } from './state';
import { monthsBetween } from './supervision';

const ratio = (numerator: number, denominator: number) => (denominator > 0 ? numerator / denominator : 0);
const BASIS_QUARTERS = 4;

/** What the month brings the fund from outside the other banks, and what it is measured against. */
export interface FundMonth {
  readonly rates: MarketRates;
  /** True in the last month of a quarter, and of a year. */
  readonly quarterEnd: boolean;
  readonly yearEnd: boolean;
  /** Opening prices to the month's: the thresholds' costs rise with them. */
  readonly prices: number;
  /** The player's bank: its month's assessment and its insured deposits, dollars; nothing in a game without it. */
  readonly playerAssessed: number;
  readonly playerInsured: number;
}

export interface IndustryAssessments {
  /** A bank's figures as the FDIC reads them, priced `pricing`; null for a bank that files no capital. */
  figures(state: IndustryState, bank: number, pricing: AssessmentPricing): AssessmentFigures | null;
  /** How a bank is priced at month `month`, from its age and its assets at its last quarter ends. */
  pricingOf(state: IndustryState, bank: number, month: number): AssessmentPricing;
  /** What a bank would be priced at today, at the fund's reserve ratio as last measured; null for a bank that files no capital. */
  price(state: IndustryState, bank: number, month: number): AssessmentResult | null;
  /**
   * As the game opens, once the banks are first rated: every bank priced from its filings, its rate
   * held as what its filed costs hold; the thresholds it stands over, whose costs they hold too; its
   * December 31s read back; and the fund opened on every bank's insured deposits and
   * `playerInsured` dollars at the reserve ratio of the config. Does nothing once opened.
   */
  open(state: IndustryState, month: number, playerInsured: number): void;
  /**
   * Month end: the fund takes in the month's assessments, earns and pays its costs. At a quarter
   * end, its insured deposits and reserve ratio are measured and the quarter recorded; every bank
   * is priced for the quarter to come and its thresholds read, a threshold first crossed costing it
   * once in the coming month. At a year end, each bank's assets join its December 31s.
   */
  close(state: IndustryState, month: number, env: FundMonth): void;
  /** The fund's reserve ratio as last measured; the config's as the game opens before the fund is. */
  reserveRatio(state: IndustryState): number;
  /** Every bank's insured deposits, dollars: domestic deposits less what is over the insurance limit. */
  insured(state: IndustryState): number;
  /** The banks just under each threshold where banks slow their growth, on their assets at the last month end. */
  bunching(state: IndustryState): { readonly id: string; readonly banks: number }[];
}

export function createIndustryAssessments(model: IndustryModel, capital: IndustryCapital, config: AssessmentsConfig, lines: readonly ThresholdLine[], exams: ExamsConfig, guidance: CreditConfig['concentration'], loanProducts: readonly LoanProduct[]): IndustryAssessments {
  const { count: n, sheet, books } = model;
  const L = sheet.count;
  const R = RESULT_LINES.length;
  const lineOf = new Map(sheet.columns.map((column, line) => [column, line]));
  const optional = (column: string) => lineOf.get(column);
  const linesOf = (columns: readonly string[]) => columns.flatMap((column) => {
    const line = lineOf.get(column);
    return line === undefined ? [] : [line];
  });
  const bookLines = (ids: readonly string[]) =>
    ids.map((id) => {
      const book = books.find((entry) => entry.id === id);
      if (!book) throw new RangeError(`regulation/exams.json: no book "${id}" among the banks' loans`);
      return book.line;
    });
  const creLines = bookLines(exams.otherBanks.commercialRealEstateBooks);
  const constructionLines = bookLines(exams.otherBanks.constructionBooks);
  /** By book: its category's charge-off rate in the loan mix index, from the product that stands for it. */
  const mixRate = Float64Array.from(books, (book) => {
    const product = loanProducts.find((entry) => entry.id === model.config.books[book.id]?.product);
    const category = product ? loanMixCategory(config, product.callReport.rcLine) : null;
    return category === null ? 0 : config.loanMix.rates[category];
  });
  const oreoLine = optional('otherRealEstate');
  const unsecuredLine = optional('subordinatedDebt');
  const intangibleLines = linesOf(['goodwill', 'otherIntangibles']);
  const domesticLines = sheet.deposits.filter((entry) => entry.type !== 'foreign').map((entry) => entry.line);
  const liquidLines = [sheet.cash, ...linesOf(['fedFundsSold']), ...sheet.debtSecurities];
  const facts = model.depositFacts;
  const openedMonthsAgo = Int32Array.from(model.banks, (bank) => monthsBetween(bank.established, model.asOf));
  const sum = (state: IndustryState, bank: number, of: readonly number[]) => of.reduce((total, line) => total + Math.max(0, state.sheet[bank * L + line] as number), 0);
  const slotBack = (state: IndustryState, back: number) => (((state.resultsAt - 1 - back) % RESULT_MONTHS) + RESULT_MONTHS) % RESULT_MONTHS;
  const resultOf = (state: IndustryState, bank: number, back: number, at: number) => state.results[(slotBack(state, back) * n + bank) * R + at] as number;
  /** Its assets at its last four quarter ends, the latest first: its results' month ends a quarter apart. */
  const quarterEnds = (state: IndustryState, bank: number, into: Float64Array) => {
    for (let q = 0; q < BASIS_QUARTERS; q++) into[q] = resultOf(state, bank, q * MONTHS_PER_QUARTER, RESULT_AT.assets);
    return into;
  };
  const ends = new Float64Array(BASIS_QUARTERS);

  function pricingOf(state: IndustryState, bank: number, month: number): AssessmentPricing {
    const { fromAssets, quarters } = config.large;
    let over = 0;
    let under = 0;
    for (let q = 0; q < Math.min(quarters, RESULT_MONTHS / MONTHS_PER_QUARTER); q++) {
      if (resultOf(state, bank, q * MONTHS_PER_QUARTER, RESULT_AT.assets) >= fromAssets) over += 1;
      else under += 1;
    }
    // A large bank stays large until its assets have stood under the line as many quarter ends as it took to become one.
    const wasLarge = ASSESSMENT_PRICINGS[state.assessmentPricing[bank] as number] === 'large' && state.assessmentRate[bank] !== 0;
    if (wasLarge ? under < quarters : over >= quarters) return 'large';
    return (openedMonthsAgo[bank] as number) + month + 1 < config.newlyInsuredMonths ? 'newSmall' : 'establishedSmall';
  }

  function figures(state: IndustryState, bank: number, pricing: AssessmentPricing): AssessmentFigures | null {
    const measured = capital.measure(state, bank);
    if (!measured.reported) return null;
    const at = bank * L;
    const assets = measured.totalAssets;
    const gross = assets + measured.allowance;
    const oreo = oreoLine === undefined ? 0 : Math.max(0, state.sheet[at + oreoLine] as number);
    const domestic = sum(state, bank, domesticLines);
    const brokered = Math.min(1, (facts.brokered[bank] as number) + (facts.listing[bank] as number)) * domestic;
    let equity = 0;
    for (const line of sheet.equity) equity += state.sheet[at + line] as number;
    const tangible = equity - sum(state, bank, intangibleLines);
    const base = Math.max(0, assets - tangible);
    const liabilities = Math.max(0, assets - equity);
    let pretax = 0;
    let averageAssets = 0;
    for (let back = 0; back < RESULT_MONTHS; back++) {
      pretax += resultOf(state, bank, back, RESULT_AT.netIncome) + resultOf(state, bank, back, RESULT_AT.incomeTax);
      averageAssets += resultOf(state, bank, back, RESULT_AT.assets) / RESULT_MONTHS;
    }
    const yearAgo = resultOf(state, bank, RESULT_MONTHS - 1, RESULT_AT.assets);
    const fourYearsAgo = state.yearAssets[bank * YEAR_ENDS + YEAR_ENDS - 1] as number;
    let mix = 0;
    books.forEach((book, p) => (mix += Math.max(0, state.sheet[at + book.line] as number) * (mixRate[p] as number)));
    const total = measured.totalCapital;
    return {
      pricing,
      category: measured.category,
      ratings: ratingsFrom(state.camels, bank * RATING_SLOTS),
      leverage: measured.leverageRatio,
      pretaxReturn: ratio(pretax, averageAssets > 0 ? averageAssets : assets),
      nonperforming: ratio(measured.pastDue + oreo, gross),
      otherRealEstate: ratio(oreo, gross),
      brokeredToAssets: ratio(brokered, assets),
      brokeredToBase: ratio(brokered, base),
      domesticToBase: ratio(domestic, base),
      growth: yearAgo > 0 ? assets / yearAgo - 1 : null,
      fourYearGrowth: fourYearsAgo > 0 ? (state.yearAssets[bank * YEAR_ENDS] as number) / fourYearsAgo - 1 : null,
      loanMix: ratio(mix, assets),
      unsecuredDebt: unsecuredLine === undefined ? 0 : ratio(Math.max(0, state.sheet[at + unsecuredLine] as number), base),
      concentration: total > 0 ? Math.max(sum(state, bank, creLines) / (guidance.commercialRealEstate.ofCapital * total), sum(state, bank, constructionLines) / (guidance.construction.ofCapital * total)) : 0,
      creditQuality: ratio(measured.pastDue + oreo, measured.tier1 + measured.allowance),
      coreDeposits: ratio(domestic - brokered, liabilities),
      liquidity: ratio(sum(state, bank, liquidLines), assets),
    };
  }

  const reserveRatio = (state: IndustryState) => ((state.fund[FUND_AT.opened] as number) > 0 ? (state.fund[FUND_AT.reserveRatio] as number) : config.fund.reserveRatioAtStart);

  function price(state: IndustryState, bank: number, month: number): AssessmentResult | null {
    const seen = figures(state, bank, pricingOf(state, bank, month));
    return seen ? priceAssessment(config, seen, reserveRatio(state)) : null;
  }

  /** Prices every bank that files capital for the quarter to come; one that files none keeps the rate it has. */
  function priceAll(state: IndustryState, month: number): void {
    const at = reserveRatio(state);
    for (let b = 0; b < n; b++) {
      const pricing = pricingOf(state, b, month);
      const seen = figures(state, b, pricing);
      if (!seen) continue;
      state.assessmentRate[b] = priceAssessment(config, seen, at).rate;
      state.assessmentPricing[b] = ASSESSMENT_PRICINGS.indexOf(pricing);
    }
  }

  /** Its thresholds at the quarter end, and what those it crossed in the game cost it. */
  function readThresholds(state: IndustryState, bank: number, prices: number): void {
    const assets = resultOf(state, bank, 0, RESULT_AT.assets);
    const covered = coveredBits(lines, quarterEnds(state, bank, ends), BASIS_QUARTERS, state.yearAssets[bank * YEAR_ENDS] as number);
    const crossed = covered & ~(state.stepBuilt[bank] as number);
    state.stepCovered[bank] = covered;
    state.stepBuilt[bank] = (state.stepBuilt[bank] as number) | covered;
    if (crossed !== 0) state.stepDue[bank] = (state.stepDue[bank] as number) + oneTimeStepCost(lines, crossed, assets) * prices;
    state.stepYearly[bank] = yearlyStepCost(lines, covered & ~(state.stepStart[bank] as number), assets) * prices;
  }

  function insured(state: IndustryState): number {
    let total = 0;
    for (let b = 0; b < n; b++) total += Math.max(0, sum(state, b, domesticLines) - Math.max(0, state.uninsured[b] as number));
    return total;
  }

  function open(state: IndustryState, month: number, playerInsured: number): void {
    if ((state.fund[FUND_AT.opened] as number) > 0) return;
    const least = config.schedules[0]?.established[0]?.[0] ?? 0;
    for (let b = 0; b < n; b++) {
      // Its December 31s before the game, read back from its own pace of growth.
      const assets = resultOf(state, b, 0, RESULT_AT.assets);
      const pace = Math.max(-0.5, state.depositGrowth[b] as number);
      for (let y = 0; y < YEAR_ENDS; y++) state.yearAssets[b * YEAR_ENDS + y] = y === 0 ? assets : assets / pow(1 + pace, y);
      const bits = coveredBits(lines, quarterEnds(state, b, ends), BASIS_QUARTERS, assets);
      state.stepCovered[b] = bits;
      state.stepStart[b] = bits;
      state.stepBuilt[b] = bits;
      // A bank that files no capital is not rated: it pays the least an established bank pays, and keeps it.
      if (!figures(state, b, 'establishedSmall')) {
        state.assessmentRate[b] = least / 10_000;
        state.assessmentPricing[b] = ASSESSMENT_PRICINGS.indexOf('establishedSmall');
      }
    }
    const covered = insured(state) + playerInsured;
    state.fund[FUND_AT.insured] = covered;
    state.fund[FUND_AT.reserveRatio] = config.fund.reserveRatioAtStart;
    state.fund[FUND_AT.balance] = config.fund.reserveRatioAtStart * covered;
    priceAll(state, month);
    state.fund[FUND_AT.opened] = 1;
    state.assessmentStart.set(state.assessmentRate);
  }

  function close(state: IndustryState, month: number, env: FundMonth): void {
    if (!((state.fund[FUND_AT.opened] as number) > 0)) return;
    const fund = state.fund;
    let assessed = env.playerAssessed;
    for (let b = 0; b < n; b++) assessed += state.assessed[b] as number;
    const income = ((fund[FUND_AT.balance] as number) * Math.max(0, treasuryYield(env.rates, config.fund.yieldMonths))) / MONTHS_PER_YEAR;
    const costs = (config.fund.operatingCosts * (fund[FUND_AT.insured] as number)) / MONTHS_PER_YEAR;
    fund[FUND_AT.balance] = (fund[FUND_AT.balance] as number) + assessed + income - costs;
    fund[FUND_AT.assessed] = (fund[FUND_AT.assessed] as number) + assessed;
    fund[FUND_AT.income] = (fund[FUND_AT.income] as number) + income;
    fund[FUND_AT.costs] = (fund[FUND_AT.costs] as number) + costs;
    if (env.yearEnd) {
      for (let b = 0; b < n; b++) {
        state.yearAssets.copyWithin(b * YEAR_ENDS + 1, b * YEAR_ENDS, (b + 1) * YEAR_ENDS - 1);
        state.yearAssets[b * YEAR_ENDS] = resultOf(state, b, 0, RESULT_AT.assets);
      }
    }
    if (!env.quarterEnd) return;
    const covered = insured(state) + env.playerInsured;
    fund[FUND_AT.insured] = covered;
    fund[FUND_AT.reserveRatio] = ratio(fund[FUND_AT.balance] as number, covered);
    const quarter: FundQuarter = { month, balance: fund[FUND_AT.balance] as number, insured: covered, reserveRatio: fund[FUND_AT.reserveRatio] as number, assessed: fund[FUND_AT.assessed] as number, income: fund[FUND_AT.income] as number, costs: fund[FUND_AT.costs] as number, losses: fund[FUND_AT.losses] as number };
    state.fundHistory.push(quarter);
    if (state.fundHistory.length > config.fund.historyQuarters) state.fundHistory.splice(0, state.fundHistory.length - config.fund.historyQuarters);
    fund[FUND_AT.assessed] = 0;
    fund[FUND_AT.income] = 0;
    fund[FUND_AT.costs] = 0;
    fund[FUND_AT.losses] = 0;
    priceAll(state, month);
    for (let b = 0; b < n; b++) readThresholds(state, b, env.prices);
  }

  function bunching(state: IndustryState): { readonly id: string; readonly banks: number }[] {
    const counts = lines.map(() => 0);
    for (let b = 0; b < n; b++) {
      const assets = resultOf(state, b, 0, RESULT_AT.assets);
      const near = lines.findIndex((line) => line.bunching !== null && assets < line.assets && assets >= line.assets * (1 - line.bunching.below));
      if (near >= 0) counts[near] = (counts[near] as number) + 1;
    }
    return lines.flatMap((line, i) => (line.bunching ? [{ id: line.id, banks: counts[i] as number }] : []));
  }

  return { figures, pricingOf, price, open, close, reserveRatio, insured, bunching };
}
