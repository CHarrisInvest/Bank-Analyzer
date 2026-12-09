/**
 * The other banks' examinations (10_capital_and_regulation.md §6.1-§6.2): what examiners measure
 * of each bank from its balance sheet and its last twelve months, its ratings as the game opens
 * (from its filings, with no judgment drawn), and the exams of each month, which lean on its last
 * ratings and draw on the regulation stream. Ratings are confidential: what the player can know
 * is the number of problem banks, as the FDIC publishes it.
 *
 * A bank's management is judged on its efficiency and how fast it grows, beside how every other
 * component stands; it keeps no limits for a breach to be counted against. Its sensitivity is read
 * from what the marks on its securities take of its capital: the other banks keep no measures of
 * interest-rate risk.
 */
import { CAMELS_COMPONENTS, ENFORCEMENT_ACTIONS, type CamelsComponent, type CreditConfig, type EnforcementAction, type EnforcementConfig, type ExamsConfig, type LoanProduct } from '@denovo/config';
import { examCycle, judgeExam, ratingsFrom, RATING_SLOTS, scoreExam, storeRatings, type ExamFigures, type Ratings } from '../bank/camels';
import type { Rng } from '../core/rng';
import { MONTHS_PER_YEAR } from '../core/time';
import type { IndustryCapital } from './capital';
import type { IndustryModel } from './model';
import { RESULT_AT, RESULT_LINES, RESULT_MONTHS, type IndustryState } from './state';

export interface IndustrySupervision {
  /**
   * What every bank together charged off over the last twelve months, over what its mix of loans
   * loses through the cycle: a bank's charge-offs are judged against its peers' in the same
   * economy (10 §6.1), not against a year that is not this one.
   */
  peerLosses(state: IndustryState): number;
  /** What examiners would measure of a bank today; null for one that files no capital (an insured branch of a foreign bank), which is not rated. `peer` is `peerLosses`, reckoned once for the month. */
  figures(state: IndustryState, bank: number, month: number, peer?: number): ExamFigures | null;
  /** A bank's ratings from its last exam; null before it is first rated. */
  ratings(state: IndustryState, bank: number): Ratings | null;
  /**
   * The month's exams: every bank not yet rated is rated from its figures as they stand, with no
   * judgment drawn, and its next exam is spread over the coming cycle (`rng(bank)`, or by its
   * place among the banks with none); every bank whose exam falls this month is examined.
   * Returns how many banks were examined.
   */
  step(state: IndustryState, month: number, rng: ((bank: number) => Rng) | null): number;
  /** Banks rated a problem (composite of `problemFromComposite` or worse), and their assets, dollars. */
  problemBanks(state: IndustryState): { readonly banks: number; readonly assets: number };
}

const ratio = (numerator: number, denominator: number) => (denominator > 0 ? numerator / denominator : 0);

/** Whole months from a date written `YYYY-MM-DD` to another. */
export function monthsBetween(from: string, to: string): number {
  const [y1, m1] = from.split('-').map(Number) as [number, number];
  const [y2, m2] = to.split('-').map(Number) as [number, number];
  return (y2 - y1) * MONTHS_PER_YEAR + (m2 - m1);
}

export function createIndustrySupervision(model: IndustryModel, capital: IndustryCapital, exams: ExamsConfig, guidance: CreditConfig['concentration'], loanProducts: readonly LoanProduct[], enforcement?: EnforcementConfig): IndustrySupervision {
  const { count: n, sheet, books } = model;
  const L = sheet.count;
  const R = RESULT_LINES.length;
  const lineOf = new Map(sheet.columns.map((column, line) => [column, line]));
  const bookLines = (ids: readonly string[]) =>
    ids.map((id) => {
      const book = books.find((entry) => entry.id === id);
      if (!book) throw new RangeError(`regulation/exams.json: no book "${id}" among the banks' loans`);
      return book.line;
    });
  const creLines = bookLines(exams.otherBanks.commercialRealEstateBooks);
  const constructionLines = bookLines(exams.otherBanks.constructionBooks);
  /** By book: what a dollar of it loses in a year through the cycle, from the product that stands for it: charge-offs are judged against the bank's own mix of loans. */
  const throughCycle = Float64Array.from(books, (book) => loanProducts.find((product) => product.id === model.config.books[book.id]?.product)?.credit.ttcNco ?? 0);
  const liquidLines = [sheet.cash, lineOf.get('fedFundsSold'), ...sheet.debtSecurities].filter((line): line is number => line !== undefined);
  const oreoLine = lineOf.get('otherRealEstate');
  const domesticLines = sheet.deposits.filter((entry) => entry.type !== 'foreign').map((entry) => entry.line);
  const depositLines = sheet.deposits.map((entry) => entry.line);
  const taxed = 1 - model.config.behavior.tax.defaultRate;
  const facts = model.depositFacts;
  /** By bank: months since it opened, as the game starts. */
  const openedMonthsAgo = Int32Array.from(model.banks, (bank) => monthsBetween(bank.established, model.asOf));
  const sum = (state: IndustryState, bank: number, lines: readonly number[]) => lines.reduce((total, line) => total + Math.max(0, state.sheet[bank * L + line] as number), 0);
  /** A line of the bank's results over its last twelve months. */
  const year = (state: IndustryState, bank: number, at: number) => {
    let total = 0;
    for (let slot = 0; slot < RESULT_MONTHS; slot++) total += state.results[(slot * n + bank) * R + at] as number;
    return total;
  };

  /** What a bank's loans lose in a year through the cycle, dollars. */
  const throughCycleLoss = (state: IndustryState, bank: number) => books.reduce((expected, book, p) => expected + Math.max(0, state.sheet[bank * L + book.line] as number) * (throughCycle[p] as number), 0);

  function peerLosses(state: IndustryState): number {
    let lost = 0;
    let expected = 0;
    for (let b = 0; b < n; b++) {
      if (model.filed[b] !== 1 || (state.closed[b] as number) >= 0) continue;
      lost += year(state, b, RESULT_AT.chargeOffs);
      expected += throughCycleLoss(state, b);
    }
    return expected > 0 && lost > 0 ? lost / expected : 1;
  }

  function figures(state: IndustryState, bank: number, month: number, peer = peerLosses(state)): ExamFigures | null {
    const measured = capital.measure(state, bank);
    if (!measured.reported) return null;
    const assets = measured.totalAssets;
    const oreo = oreoLine === undefined ? 0 : Math.max(0, state.sheet[bank * L + oreoLine] as number);
    const total = measured.totalCapital;
    const domestic = sum(state, bank, domesticLines);
    const deposits = sum(state, bank, depositLines);
    const borrowed = sum(state, bank, sheet.borrowings);
    const equity = sheet.equity.reduce((value, line) => value + (state.sheet[bank * L + line] as number), 0);
    const liabilities = Math.max(0, assets - equity);
    const brokered = Math.min(1, (state.brokered[bank] as number) + (facts.listing[bank] as number)) * deposits;
    // The oldest slot of the results is a year back; it is the one the next month takes.
    const yearAgo = state.results[(state.resultsAt * n + bank) * R + RESULT_AT.assets] as number;
    let averageAssets = 0;
    for (let slot = 0; slot < RESULT_MONTHS; slot++) averageAssets += (state.results[(slot * n + bank) * R + RESULT_AT.assets] as number) / RESULT_MONTHS;
    const revenue = year(state, bank, RESULT_AT.interestIncome) - year(state, bank, RESULT_AT.interestExpense) + year(state, bank, RESULT_AT.noninterestIncome);
    const monthsOpen = (openedMonthsAgo[bank] as number) + month;
    const deNovo = monthsOpen < exams.cycle.deNovoMonths;
    const gain = state.securitiesGain[bank] as number;
    return {
      leverage: measured.leverageRatio,
      totalRatio: measured.riskWeightedAssets > 0 ? measured.totalRatio : null,
      tangibleEquityAllIn: measured.tangibleEquityAllInRatio,
      classified: ratio(measured.pastDue + oreo, measured.tier1 + measured.allowance),
      chargeOffs: ratio(year(state, bank, RESULT_AT.chargeOffs), throughCycleLoss(state, bank) * peer),
      concentration: total > 0 ? Math.max(sum(state, bank, creLines) / (guidance.commercialRealEstate.ofCapital * total), sum(state, bank, constructionLines) / (guidance.construction.ofCapital * total)) : 0,
      breaches: null,
      // The other banks keep no compliance programs and are given no findings: management is judged on the rest.
      findings: null,
      compliance: null,
      // Nor do they keep a business plan the player's regulator approved.
      planDeviation: null,
      growth: deNovo || !(yearAgo > 0) ? null : assets / yearAgo - 1,
      efficiency: deNovo || !(revenue > 0) ? null : year(state, bank, RESULT_AT.noninterestExpense) / revenue,
      returnOnAssets: ratio(year(state, bank, RESULT_AT.netIncome), averageAssets > 0 ? averageAssets : assets),
      liquidAssets: ratio(sum(state, bank, liquidLines), assets),
      wholesale: ratio(borrowed + brokered, liabilities),
      uninsured: ratio(state.uninsured[bank] as number, domestic),
      rateRiskUse: null,
      marksToCapital: ratio(Math.max(0, -gain) * taxed, measured.tier1),
      // A new bank's losses are in its plan while it keeps its capital.
      deNovo: deNovo && measured.category === 'wellCapitalized',
      emergency: (state.emergency[bank] as number) > 0,
      assumptionsOff: false,
      category: measured.category,
    };
  }

  const ratings = (state: IndustryState, bank: number) => ratingsFrom(state.camels, bank * RATING_SLOTS);

  function cycleOf(state: IndustryState, bank: number, rated: Ratings, month: number): number {
    const measured = capital.measure(state, bank);
    return examCycle(exams, rated, { totalAssets: measured.totalAssets, wellCapitalized: measured.category === 'wellCapitalized', monthsOpen: (openedMonthsAgo[bank] as number) + month });
  }

  function step(state: IndustryState, month: number, rng: ((bank: number) => Rng) | null): number {
    let examined = 0;
    let peer = -1;
    for (let b = 0; b < n; b++) {
      const scheduled = state.nextExam[b] as number;
      if ((scheduled >= 0 && scheduled !== month) || (state.closed[b] as number) >= 0) continue;
      if (peer < 0) peer = peerLosses(state);
      const seen = figures(state, b, month, peer);
      if (!seen) continue;
      const draw = scheduled === month ? (rng ? rng(b) : null) : null;
      const before = ratings(state, b);
      const draws = draw ? (Object.fromEntries(CAMELS_COMPONENTS.map((id) => [id, draw.normal()])) as Record<CamelsComponent, number>) : null;
      const rated = judgeExam(exams, scoreExam(exams, seen), scheduled === month ? before : null, draws);
      storeRatings(rated, state.camels, b * RATING_SLOTS);
      // The action the report calls for: raised to it at once, lifted toward it a step a report (10 §6.3). Rated from its filings as the game opens, a bank stands under what its rating calls for.
      if (enforcement) {
        const table = enforcement.ladder.byComposite;
        const called = ENFORCEMENT_ACTIONS.indexOf(table[Math.min(table.length, Math.max(1, rated.composite)) - 1] as EnforcementAction);
        const current = state.enforcement[b] as number;
        const next = scheduled !== month || called >= current ? called : Math.max(called, current - enforcement.ladder.liftSteps);
        if (next !== current) {
          state.enforcement[b] = next;
          state.enforcementSince[b] = month;
        }
      }
      const cycle = cycleOf(state, b, rated, month);
      if (scheduled === month) {
        state.nextExam[b] = month + cycle;
        examined += 1;
      } else {
        // Rated from its filings as the game opens: its last exam was some time in the cycle before, and the next falls in the coming one.
        const spread = rng ? rng(b).int(cycle) : b % cycle;
        state.nextExam[b] = month + 1 + spread;
      }
    }
    return examined;
  }

  function problemBanks(state: IndustryState): { banks: number; assets: number } {
    let banks = 0;
    let assets = 0;
    for (let b = 0; b < n; b++) {
      const composite = state.camels[b * RATING_SLOTS + CAMELS_COMPONENTS.length] as number;
      if (composite >= exams.problemFromComposite && (state.closed[b] as number) < 0) {
        banks += 1;
        for (let line = 0; line < L; line++) assets += (sheet.assetSign[line] as number) * (state.sheet[b * L + line] as number);
      }
    }
    return { banks, assets };
  }

  return { peerLosses, figures, ratings, step, problemBanks };
}

/**
 * The other banks under enforcement (10 §6.3): how many stand under each action, and the actions
 * made public (formal agreements and consent orders, as the config marks them) with each bank's
 * name and assets, dollars, the largest first.
 */
export function industryEnforcement(model: IndustryModel, state: IndustryState, config: EnforcementConfig): { readonly byAction: Readonly<Record<EnforcementAction, number>>; readonly public: readonly { readonly bank: number; readonly name: string; readonly action: EnforcementAction; readonly since: number; readonly assets: number }[] } {
  const { count: n, sheet } = model;
  const L = sheet.count;
  const byAction = Object.fromEntries(ENFORCEMENT_ACTIONS.map((id) => [id, 0])) as Record<EnforcementAction, number>;
  const listed: { bank: number; name: string; action: EnforcementAction; since: number; assets: number }[] = [];
  for (let b = 0; b < n; b++) {
    if ((state.closed[b] as number) >= 0) continue;
    const action = ENFORCEMENT_ACTIONS[state.enforcement[b] as number] as EnforcementAction;
    byAction[action] += 1;
    if (action === 'none' || !config.actions[action].public) continue;
    let assets = 0;
    for (let line = 0; line < L; line++) assets += (sheet.assetSign[line] as number) * (state.sheet[b * L + line] as number);
    listed.push({ bank: b, name: model.banks[b]?.name ?? '', action, since: state.enforcementSince[b] as number, assets });
  }
  listed.sort((a, b) => b.assets - a.assets || a.bank - b.bank);
  return { byAction, public: listed };
}
