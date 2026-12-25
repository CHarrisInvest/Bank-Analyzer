/**
 * The player's bank under examination (10_capital_and_regulation.md §5, §6.1-§6.2): the exam
 * cycle, the first-day letter a month before, the exam month and what it costs, the report and
 * its ratings two months after, and what examiners measure of the bank. The ratings themselves
 * are reckoned in `bank/camels.ts`, on the scale the other banks are rated on.
 *
 * An exam reads the books as they stood at the last month end, as examiners arrive with the
 * month's work begun. A forecast holds the schedule and pays for the exam, and finds what the
 * bank was last rated: nothing a forecast reads turns on new ratings yet.
 */
import { bookPeriod, trailingYear } from '../accounting/period';
import { CAMELS_COMPONENTS, FINDING_KINDS, RATE_RISK_MEASURES, type CamelsComponent, type Charter, type FindingKind } from '@denovo/config';
import { ledgerBalance } from '../bank/bank';
import { examCycle, judgeExam, ratingsFrom, RATING_SLOTS, scoreExam, storeRatings, type ExamFigures, type ExamScores, type Ratings } from '../bank/camels';
import { lossesExpected } from '../businesses/community';
import { pastDueByProduct } from '../bank/capital';
import { ownedPositions } from '../businesses/owned-rates';
import { addHeldApart } from '../businesses/held-apart';
import type { Catalog } from '../bank/catalog';
import { liquidityMeasures } from '../bank/liquidity';
import { loanBalances } from '../bank/loan-book';
import type { AddedCosts } from '../bank/opex';
import { ratePositions } from '../bank/rate-positions';
import { rateRiskStanding } from '../bank/rate-risk';
import type { Rng } from '../core/rng';
import { MONTHS_PER_YEAR } from '../core/time';
import type { IndustryModel } from '../industry/model';
import type { IndustrySupervision } from '../industry/supervision';
import { bankConcentration } from './credit';
import { findingsView, type FindingsView } from './compliance-views';
import { bookFindings, examFindings, findingsScore, openFindings, recordFound, type Finding } from './findings';
import { decisionsOf } from './month/parts';
import { planDeviation } from './plan';
import { controlsFigure, staffingFigure } from './incidents';
import { fundingStandingOf } from './sales';
import type { GameState } from './state';

const CENTS = 100;
/** Months of breaches of the board's limits that management is judged on. */
const BREACH_MONTHS = MONTHS_PER_YEAR;
/** Reports kept. */
const HISTORY_EXAMS = 10;

export interface SupervisionState {
  /** The ratings of the last report: the six components in CAMELS order, then the composite; all 0 before the first. */
  ratings: Uint8Array;
  /** The month of the game the last exam was held in (-1 before the first), and the next. */
  lastExam: number;
  nextExam: number;
  /** The month the report of the exam last held comes in, and what it found; -1 once it has come. */
  reportDue: number;
  found: Uint8Array;
  /** The last twelve months: 1 where the bank stood outside a limit the board set; `breachAt` is the slot the coming month takes. */
  breaches: Uint8Array;
  breachAt: number;
  /** The reports, oldest first: the month each exam was held in, and what it rated. */
  history: { month: number; ratings: Uint8Array }[];
  /** Examiners' findings not yet met, in the order they were found; those met, oldest first; the number the next takes. */
  findings: Finding[];
  findingsMet: Finding[];
  nextFinding: number;
}

export function createSupervisionState(catalog: Catalog): SupervisionState {
  return { ratings: new Uint8Array(RATING_SLOTS), lastExam: -1, nextExam: catalog.config.exams.cycle.firstExamMonth, reportDue: -1, found: new Uint8Array(RATING_SLOTS), breaches: new Uint8Array(BREACH_MONTHS), breachAt: 0, history: [], findings: [], findingsMet: [], nextFinding: 1 };
}

export function supervisionStateProblem(state: SupervisionState | undefined): string | null {
  if (!state || !(state.ratings instanceof Uint8Array) || state.ratings.length !== RATING_SLOTS || !(state.found instanceof Uint8Array) || state.found.length !== RATING_SLOTS || !(state.breaches instanceof Uint8Array) || state.breaches.length !== BREACH_MONTHS || !Array.isArray(state.history)) return 'this save keeps no record of the bank’s examinations';
  const whole = [state.lastExam, state.nextExam, state.reportDue, state.breachAt].every((value) => Number.isInteger(value));
  const rated = [state.ratings, state.found, ...state.history.map((entry) => entry.ratings)].every((ratings) => ratings instanceof Uint8Array && ratings.length === RATING_SLOTS && ratings.every((value) => value <= 5));
  if (!whole || !rated || state.breachAt < 0 || state.breachAt >= BREACH_MONTHS) return 'the examinations of the save are not valid';
  if (!Array.isArray(state.findings) || !Array.isArray(state.findingsMet) || !Number.isInteger(state.nextFinding)) return 'this save keeps no record of the examiners’ findings';
  const known = (finding: Finding) => Number.isInteger(finding?.kind) && finding.kind >= 0 && finding.kind < FINDING_KINDS.length && Number.isInteger(finding.id) && finding.id < state.nextFinding && [finding.found, finding.opened, finding.deadline, finding.met, finding.status, finding.closed].every((value) => Number.isInteger(value));
  if (![...state.findings, ...state.findingsMet].every(known)) return 'the examiners’ findings of the save are not valid';
  return null;
}

/**
 * What examiners would measure of the bank as its books stood at the last month end; null before
 * the first month has closed. `peer` is what the other banks lose over what their loans lose
 * through the cycle (`IndustrySupervision.peerLosses`): charge-offs are judged against peers in
 * the same economy, or against the cycle in a game without other banks. `found` is how many
 * findings the exam makes: by default those an exam today would read from the books.
 */
export function playerExamFigures(catalog: Catalog, state: GameState, month: number, peer = 1, found = bookFindings(catalog, state, month).length): ExamFigures | null {
  const { bank } = state;
  const capital = bank.capital;
  if (!capital) return null;
  const { exams } = catalog.config;
  const { roles } = catalog;
  const year = trailingYear(state.summaries);
  const last = year[year.length - 1];
  if (!last) return null;
  const decisions = decisionsOf(state);
  // The board must be staffed and paid for independent oversight. Its
  // sentiment never enters an examiner's score.
  const coverage = state.governance.fees === 0 && month > 0 ? 0 : Math.min(1, state.governance.seats / catalog.config.operations.board.directors);
  const deNovo = month < exams.cycle.deNovoMonths && !capital.deNovoLeverageShortfall && capital.wellCapitalized;
  // Asset quality: what is past due and the property taken, against tier 1 and the allowance; charge-offs against what the bank's own loans lose through the cycle.
  const pastDue = pastDueByProduct(catalog, bank).reduce((total, value) => total + value, 0) + (bank.community?.late ?? 0);
  const oreo = Math.max(0, ledgerBalance(catalog, bank.ledger, roles.otherRealEstateOwned));
  const allowance = Math.max(0, -ledgerBalance(catalog, bank.ledger, roles.allowance));
  const balances = new Float64Array(catalog.loans.length);
  loanBalances(bank.loans, balances);
  addHeldApart(catalog, bank, balances);
  const expected = catalog.loans.reduce((total, product, i) => total + (balances[i] as number) * product.credit.ttcNco, 0) + lossesExpected(catalog, state).plain;
  const period = bookPeriod(year);
  const concentration = bankConcentration(catalog, state);
  const guidance = catalog.config.credit.concentration;
  // Management: the months it stood outside a limit of the board's; and, past its de novo period, how fast it grew and what it spends to earn; a function held short for long and the back office's quality, below.
  const breaches = state.supervision.breaches.reduce((total, flag) => total + flag, 0);
  const yearAgo = state.summaries[state.summaries.length - 1 - MONTHS_PER_YEAR];
  // Liquidity, as the board's limits read it.
  const measures = liquidityMeasures(catalog, bank, state.rates, fundingStandingOf(catalog, state), decisions.waterfall, true);
  // Sensitivity: how much of each of the board's limits on interest-rate risk the worst move takes, while they are judged; and what the marks take of capital.
  const positions = ratePositions(catalog, bank, state.rates, month, decisions.depositAssumptions, decisions.autoInvest?.maturityMonths ?? catalog.config.player.securitiesPolicy.maturityMonths);
  const standing = rateRiskStanding(catalog, bank, [...positions, ...ownedPositions(catalog, state, month)], state.rates, decisions.rateRiskLimits,state.entityBooks?.servicing);
  const { shocks } = catalog.config.rateRisk.limits;
  let use = 0;
  RATE_RISK_MEASURES.forEach((measure, m) =>
    shocks.forEach((_, i) => {
      const limit = decisions.rateRiskLimits[measure][i] as number;
      if (limit > 0) use = Math.max(use, -(standing.change[m * shocks.length + i] as number) / limit);
    }),
  );
  return {
    leverage: capital.leverageRatio,
    totalRatio: capital.riskWeightedAssets > 0 ? capital.totalRatio : null,
    tangibleEquityAllIn: capital.tangibleEquityAllInRatio,
    classified: capital.tier1 + allowance > 0 ? (pastDue + oreo) / (capital.tier1 + allowance) : 0,
    chargeOffs: expected > 0 ? period.annualLoss / (expected * peer) : 0,
    concentration: Math.max(concentration.commercialRealEstate / guidance.commercialRealEstate.ofCapital, concentration.construction / guidance.construction.ofCapital),
    breaches,
    growth: deNovo || !yearAgo || !(yearAgo.totalAssets > 0) ? null : last.totalAssets / yearAgo.totalAssets - 1,
    efficiency: deNovo ? null : period.supervisoryEfficiency,
    returnOnAssets: period.returnOnAssets ?? 0,
    liquidAssets: measures.liquidityRatio ?? 0,
    wholesale: measures.wholesaleShare ?? 0,
    uninsured: measures.uninsuredShare ?? 0,
    rateRiskUse: standing.judged ? use : null,
    marksToCapital: capital.cet1 > 0 ? Math.max(0, capital.cet1 - capital.cet1AllIn) / capital.cet1 : 0,
    findings: findingsScore(catalog, state, found),
    compliance: state.compliance.strength.reduce((weakest, value) => Math.min(weakest, value), Infinity),
    planDeviation: planDeviation(catalog, state, month),
    // A function held short of its work for long, and the back office's quality (`incidents.ts`).
    staffing: staffingFigure(catalog, state),
    controls: controlsFigure(catalog, state, decisions) * coverage,
    deNovo,
    emergency: bank.borrowings.discountWindow > 0 || state.runs.player.months > 0,
    assumptionsOff: bank.rateRisk.flagged.some((flag) => flag !== 0),
    category: capital.category,
  };
}

/** What examiners would make of the bank today, before their judgment and before what chance finds in its programs; null before the first month has closed. */
export function playerExamScores(catalog: Catalog, state: GameState, month: number, peer = 1): { readonly figures: ExamFigures; readonly scores: ExamScores } | null {
  const figures = playerExamFigures(catalog, state, month, peer);
  return figures ? { figures, scores: scoreExam(catalog.config.exams, figures) } : null;
}

/** The ratings of the bank's last report; null before the first. */
export function playerRatings(state: GameState): Ratings | null {
  return ratingsFrom(state.supervision.ratings);
}

/** What an exam held this month costs, dollars at opening prices, on its expense line; nothing in another month. */
export function examCosts(catalog: Catalog, state: GameState, month: number): AddedCosts | undefined {
  if (state.supervision.lastExam !== month) return undefined;
  const { cost } = catalog.config.exams;
  const assets = (state.summaries[state.summaries.length - 1]?.totalAssets ?? 0) / CENTS;
  return { annual: {}, oneTime: { [cost.line]: cost.fixed + cost.perAssets * assets } };
}

/** What the regulatory calendar brings the bank this month: a letter, an exam, a report. */
export interface ExamMonth {
  readonly letter: boolean;
  readonly examined: boolean;
  readonly reported: Ratings | null;
  /** The findings the report opened. */
  readonly opened: readonly FindingKind[];
}

/**
 * The month's turn of the regulatory calendar for the player's bank (03 §2, phase 2). An exam
 * judges the bank's figures with `rng` (none in a forecast, which finds the last ratings and no
 * finding): the draws of its ratings first, then those of its findings, which its rating of
 * management reads. The report opens what it found.
 */
export function stepPlayerExams(catalog: Catalog, state: GameState, month: number, rng: Rng | null, forecast: boolean, peer = 1): ExamMonth {
  const { exams } = catalog.config;
  const supervision = state.supervision;
  const letter = supervision.nextExam - exams.cycle.letterMonthsBefore === month && exams.cycle.letterMonthsBefore > 0;
  let examined = false;
  if (supervision.nextExam === month) {
    const previous = ratingsFrom(supervision.ratings);
    const draws = rng && !forecast ? (Object.fromEntries(CAMELS_COMPONENTS.map((id) => [id, rng.normal()])) as Record<CamelsComponent, number>) : null;
    const found = forecast ? null : rng ? examFindings(catalog, state, month, rng) : bookFindings(catalog, state, month);
    const seen = forecast ? null : playerExamFigures(catalog, state, month, peer, found?.length);
    if (seen) storeRatings(judgeExam(exams, scoreExam(exams, seen), previous, draws), supervision.found);
    else supervision.found.set(supervision.ratings);
    if (seen && found) recordFound(state, found, month);
    supervision.lastExam = month;
    supervision.reportDue = month + exams.cycle.reportMonthsAfter;
    examined = true;
  }
  let reported: Ratings | null = null;
  let opened: FindingKind[] = [];
  if (supervision.reportDue === month) {
    supervision.reportDue = -1;
    supervision.ratings.set(supervision.found);
    reported = ratingsFrom(supervision.ratings);
    if (reported && !forecast) {
      supervision.history.push({ month: supervision.lastExam, ratings: Uint8Array.from(supervision.ratings) });
      if (supervision.history.length > HISTORY_EXAMS) supervision.history.splice(0, supervision.history.length - HISTORY_EXAMS);
    }
    const capital = state.bank.capital;
    const cycle = reported ? examCycle(exams, reported, { totalAssets: (capital?.totalAssets ?? 0) / CENTS, wellCapitalized: capital?.wellCapitalized ?? true, monthsOpen: month }) : exams.cycle.standardMonths;
    supervision.nextExam = supervision.lastExam + cycle;
    opened = openFindings(catalog, state, month);
  }
  return { letter, examined, reported, opened };
}

/** Month end: whether the bank stood outside any limit the board set, on liquidity, interest-rate risk or its investments. */
export function recordBreaches(state: GameState): void {
  const { bank, supervision } = state;
  const outside = state.governance.late > state.governance.creditLimit || [bank.borrowings.breached, bank.rateRisk.breached, bank.securities.breached].some((flags) => flags.some((flag) => flag !== 0));
  supervision.breaches[supervision.breachAt] = outside ? 1 : 0;
  supervision.breachAt = (supervision.breachAt + 1) % BREACH_MONTHS;
}

/** Who examines the bank: the OCC a national bank; a state bank its federal supervisor and its state in turn (10 §1, §6.2). */
export function examinerOf(charter: Charter, examsHeld: number): 'occ' | 'federalReserve' | 'fdic' | 'state' {
  if (charter === 'national') return 'occ';
  if (examsHeld % 2 === 1) return 'state';
  return charter === 'stateMember' ? 'federalReserve' : 'fdic';
}

/** Read model for Risk > Exams and findings (19 §3), dollars. */
export interface SupervisionView {
  /** The last report's ratings, and the month of the exam that gave them; null before the first. */
  readonly ratings: Ratings | null;
  readonly ratedAt: number | null;
  /**
   * Months of the game: the last exam held (null before the first); the next and its first-day
   * letter (null while the last exam's report has yet to come, which sets them); the report due.
   */
  readonly lastExam: number | null;
  readonly nextExam: number | null;
  readonly letter: number | null;
  readonly reportDue: number | null;
  /** Who holds the next exam, and what it will cost at today's size. */
  readonly examiner: 'occ' | 'federalReserve' | 'fdic' | 'state';
  readonly examCost: number;
  /** What an exam held today would measure and make of the bank, before examiners' judgment; null before the first month has closed. */
  readonly today: { readonly figures: ExamFigures; readonly scores: ExamScores } | null;
  readonly history: readonly { readonly month: number; readonly ratings: Ratings }[];
  /** The months of breaches of the board's limits in the last year. */
  readonly breachMonths: number;
  /** The problem banks as the FDIC publishes them: how many, and their assets; null in a game without the other banks. */
  readonly industry: { readonly problemBanks: number; readonly problemAssets: number } | null;
  /** The examiners' findings: those not yet met, those met, and what an exam today would read from the books. */
  readonly findings: FindingsView;
}

export function supervisionView(catalog: Catalog, industry: { readonly model: IndustryModel; readonly supervision: IndustrySupervision } | null, state: GameState): SupervisionView {
  const { exams } = catalog.config;
  const sup = state.supervision;
  const month = state.meta.monthIndex;
  const assets = (state.summaries[state.summaries.length - 1]?.totalAssets ?? 0) / CENTS;
  const problems = industry && state.industry ? industry.supervision.problemBanks(state.industry) : null;
  const peer = industry && state.industry ? industry.supervision.peerLosses(state.industry) : 1;
  return {
    ratings: ratingsFrom(sup.ratings),
    ratedAt: sup.history[sup.history.length - 1]?.month ?? null,
    lastExam: sup.lastExam >= 0 ? sup.lastExam : null,
    nextExam: sup.reportDue >= 0 ? null : sup.nextExam,
    letter: sup.reportDue >= 0 ? null : sup.nextExam - exams.cycle.letterMonthsBefore,
    reportDue: sup.reportDue >= 0 ? sup.reportDue : null,
    examiner: examinerOf(state.setup.charter, sup.history.length + (sup.reportDue >= 0 ? 1 : 0)),
    examCost: exams.cost.fixed + exams.cost.perAssets * assets,
    today: playerExamScores(catalog, state, month, peer),
    history: sup.history.map((entry) => ({ month: entry.month, ratings: ratingsFrom(entry.ratings) as Ratings })),
    breachMonths: sup.breaches.reduce((total, flag) => total + flag, 0),
    industry: problems ? { problemBanks: problems.banks, problemAssets: problems.assets } : null,
    findings: findingsView(catalog, state),
  };
}
