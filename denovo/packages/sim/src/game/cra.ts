/**
 * The player's bank under the Community Reinvestment Act (10_capital_and_regulation.md §13): its
 * assessment area, what examiners read of its record month by month since its last evaluation,
 * the evaluation on its own cycle and its report, and what its outreach and community development
 * cost. The ratings are reckoned in `bank/cra.ts`, on the scale the other banks are rated on.
 *
 * The assessment area is the bank's home county and every county where it has a branch: a loan
 * production office takes no deposits and draws none (12 CFR 345.41). The lending test reads the
 * loans the regulation counts (home mortgages, small business and small farm lending, and consumer
 * loans where they are most of what the bank lends) as they close: a product's loans of the month are placed in the bank's counties by what borrowers there
 * asked of it, those its partners sent, the parts of other banks' loans it bought and those of a
 * county without a branch lie outside the area. In the area, each county's loans reach low- and
 * moderate-income geographies at the share of its households in them (on county figures, 6.P6),
 * times what the bank's outreach adds; and such borrowers and small businesses as the bank's
 * credit standards approve them, times the same. Each is set against what the area's households
 * would give.
 *
 * The record is kept in the game alone: a forecast holds the ratings, pays for outreach and
 * community development, and evaluates nothing.
 */
import { CRA_SIZES, type CraMeasure, type CraRating, type CraSize, type CraTest, type CraTestRating } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { craCycle, craRatingsFrom, craSize, CRA_SLOTS, rateCra, storeCra, type CraFigures, type CraRatings, type CraResult } from '../bank/cra';
import type { Closings } from '../bank/loan-book';
import type { AddedCosts } from '../bank/opex';
import { developmentHeld } from '../businesses/community';
import { countyHouseholds, countyLowModerate, type IncomeAreas } from '../markets/income-areas';
import type { MarketModel } from '../markets/model';
import type { Guest } from '../markets/guest';
import { priceLevel } from './compliance';
import type { ReinvestmentLevels } from './decisions/compliance';
import type { FranchiseModel } from './franchise';
import { countyLabel } from './network';
import type { GameState } from './state';

const CENTS = 100;
/** Reports kept. */
const HISTORY_EXAMS = 10;

/**
 * What the record since the last evaluation sums, month by month: the months, and those with
 * deposits; loans over deposits; the loans counted, and those in the area; in the area, what reached
 * low- and moderate-income geographies and what the area's households would give; what reached such
 * borrowers; the levels of community development and of services. Then the same five of consumer
 * loans, which count where they are most of what the bank lends.
 */
export const CRA_SUMS = ['months', 'depositMonths', 'loanToDeposit', 'counted', 'inArea', 'lowModerate', 'benchmark', 'borrower', 'development', 'services', 'consumerCounted', 'consumerInArea', 'consumerLowModerate', 'consumerBenchmark', 'consumerBorrower'] as const;
const SUM = Object.fromEntries(CRA_SUMS.map((id, i) => [id, i])) as Readonly<Record<(typeof CRA_SUMS)[number], number>>;

export interface CraState {
  /** The last report: the rating and each test's (`CRA_SLOTS`, `storeCra`); all 0 before the first. */
  ratings: Uint8Array;
  /** The size it was evaluated at (position in `CRA_SIZES`; -1 before the first). */
  size: number;
  /** The month of the game the last evaluation was held in (-1 before the first), and the next. */
  lastExam: number;
  nextExam: number;
  /** The month the report of the evaluation last held comes in, what it found and at what size; -1 once it has come. */
  reportDue: number;
  found: Uint8Array;
  foundSize: number;
  /** The record since the last evaluation (`CRA_SUMS`). */
  period: Float64Array;
  /** The reports, oldest first. */
  history: { month: number; size: number; ratings: Uint8Array }[];
}

export function createCraState(catalog: Catalog): CraState {
  return { ratings: new Uint8Array(CRA_SLOTS), size: -1, lastExam: -1, nextExam: catalog.config.cra.cycle.firstExamMonth, reportDue: -1, found: new Uint8Array(CRA_SLOTS), foundSize: -1, period: new Float64Array(CRA_SUMS.length), history: [] };
}

export function craStateProblem(state: CraState | undefined): string | null {
  if (!state || typeof state !== 'object') return 'this save keeps no record of the bank’s evaluations under the Community Reinvestment Act';
  const slots = (value: unknown) => value instanceof Uint8Array && value.length === CRA_SLOTS && value.every((rating) => rating <= 5);
  if (!slots(state.ratings) || !slots(state.found) || !(state.period instanceof Float64Array) || state.period.length !== CRA_SUMS.length || !Array.isArray(state.history)) return 'this save was made with a record under the Community Reinvestment Act of another shape';
  const whole = [state.size, state.lastExam, state.nextExam, state.reportDue, state.foundSize].every((value) => Number.isInteger(value));
  const sized = (size: number) => size >= -1 && size < CRA_SIZES.length;
  if (!whole || !sized(state.size) || !sized(state.foundSize) || !state.period.every((value) => Number.isFinite(value)) || !state.history.every((entry) => Number.isInteger(entry?.month) && sized(entry.size) && slots(entry.ratings))) return 'the evaluations under the Community Reinvestment Act of the save are not valid';
  return null;
}

/** What the record reads besides the books: the market model, the county markets' fixed parts and the counties' incomes, each null where the game has none. */
export interface CraParts {
  readonly franchise: FranchiseModel | null;
  readonly markets: MarketModel | null;
  readonly areas: IncomeAreas | null;
}

/** By loan product: 1 where the lending test counts it, 2 for a consumer loan it counts where they are most of what the bank lends, 0 otherwise. */
export const CRA_COUNTED = 1;
export const CRA_CONSUMER = 2;
export function craProducts(catalog: Catalog): Uint8Array {
  const { lending } = catalog.config.cra;
  const counted = new Set(lending.products);
  const consumer = new Set(lending.consumer.products);
  return Uint8Array.from(catalog.loans, (product) => (counted.has(product.id) ? CRA_COUNTED : consumer.has(product.id) ? CRA_CONSUMER : 0));
}

/** The counties of the assessment area, by their place among the bank's counties: its home county and those with a branch (in a store or limited among them). */
function inArea(state: GameState, guest: Guest, k: number): boolean {
  return (guest.branches[k] as number) + (guest.limited[k] as number) > 0 || guest.counties[k] === state.setup.homeCounty;
}

/** What the area's households would give: the share of them in low- and moderate-income geographies, each county weighed by its households. */
function areaBenchmark(catalog: Catalog, state: GameState, areas: IncomeAreas | null): number {
  const lines = catalog.config.cra.areas;
  const guest = state.franchise;
  if (!guest) return countyLowModerate(lines, areas, state.setup.homeCounty ?? -1);
  let weighted = 0;
  let households = 0;
  guest.counties.forEach((county, k) => {
    if (!inArea(state, guest, k)) return;
    const h = countyHouseholds(areas, county);
    weighted += h * countyLowModerate(lines, areas, county);
    households += h;
  });
  return households > 0 ? weighted / households : countyLowModerate(lines, areas, state.setup.homeCounty ?? -1);
}

/** The bank's branches in low- and moderate-income geographies against the area's households; 1 for a bank outside the county markets, its one office at home. */
function branchSpread(catalog: Catalog, state: GameState, areas: IncomeAreas | null): number {
  const guest = state.franchise;
  if (!guest) return 1;
  const lines = catalog.config.cra.areas;
  let weighted = 0;
  let branches = 0;
  guest.counties.forEach((county, k) => {
    const count = guest.branches[k] as number;
    if (!(count > 0)) return;
    weighted += count * countyLowModerate(lines, areas, county);
    branches += count;
  });
  const benchmark = areaBenchmark(catalog, state, areas);
  return branches > 0 && benchmark > 0 ? weighted / branches / benchmark : 1;
}

/** The share of a product's approved borrowers who are low- or moderate-income households, or small businesses, at a level of credit standards. */
function lowerIncomeAt(catalog: Catalog, product: number, level: number): number {
  const { tiers } = catalog.config;
  const set = catalog.loans[product]?.credit.tiers ?? 'consumer';
  const shares = catalog.config.cra.lending.lowerIncome[set];
  const approval = tiers.standards[Math.min(tiers.standards.length, Math.max(1, level)) - 1]?.approval ?? [];
  let lower = 0;
  let all = 0;
  tiers[set].applicantMix.forEach((mix, t) => {
    const made = mix * ((approval[t] as number | undefined) ?? 0);
    lower += made * ((shares[t] as number | undefined) ?? 0);
    all += made;
  });
  return all > 0 ? lower / all : 0;
}

/** How much more of a product's lending reaches such borrowers at the bank's standards than at the ordinary. */
export function standardsLean(catalog: Catalog, product: number, level: number): number {
  const ordinary = lowerIncomeAt(catalog, product, catalog.config.tiers.defaultStandardsLevel);
  return ordinary > 0 ? lowerIncomeAt(catalog, product, level) / ordinary : 1;
}

/** What outreach does to the share of lending that reaches low- and moderate-income neighborhoods and borrowers, against what the market's would. */
export function outreachLean(catalog: Catalog, outreach: number): number {
  const { level, outreach: terms } = catalog.config.cra.programs;
  return Math.max(0, 1 + terms.tiltPerLevel * (outreach - level.standard));
}

/** What the month's loans did, cents: all the test counts, and in the area; in the area, what reached low- and moderate-income geographies at the market's pace and what the area's households would give; and what reached such borrowers at the bank's standards. */
interface CraMonth {
  readonly counted: number;
  readonly inArea: number;
  readonly lowModerate: number;
  readonly borrower: number;
}

function monthLending(catalog: Catalog, parts: CraParts, state: GameState, closing: Closings, standards: readonly number[], counted: Uint8Array, kind: number): CraMonth {
  const T = catalog.tiers;
  const lines = catalog.config.cra.areas;
  const guest = state.franchise;
  const franchise = parts.franchise;
  const M = franchise?.loanMarkets ?? 0;
  const sales = state.bank.loans.sales.month;
  let all = 0;
  let area = 0;
  let lowModerate = 0;
  let borrower = 0;
  const home = countyLowModerate(lines, parts.areas, state.setup.homeCounty ?? -1);
  for (let i = 0; i < catalog.loans.length; i++) {
    if (counted[i] !== kind) continue;
    // What went on the books and what was made to be sold; what partners sent among it.
    let closed = sales.made[i] as number;
    for (let t = 0; t < T; t++) closed += closing.volume[i * T + t] as number;
    const sent = sales.partnerLent[i] as number;
    if (!(closed > 0)) continue;
    all += closed;
    // What partners sent and parts of other banks' loans bought lie outside the area.
    if ((catalog.loans[i] as (typeof catalog.loans)[number]).offered.through === 'purchase') continue;
    const own = Math.max(0, closed - sent);
    if (!(own > 0)) continue;
    const lean = standardsLean(catalog, i, standards[i] ?? catalog.config.tiers.defaultStandardsLevel);
    if (!guest || !franchise) {
      // Outside the county markets the bank lends where its one office is.
      area += own;
      lowModerate += own * home;
      borrower += own * lean;
      continue;
    }
    const m = franchise.marketOf[i] as number;
    if (m < 0) continue;
    // Placed by what borrowers asked of the bank in each county, or where its loans of the market are held.
    let weight = 0;
    for (let k = 0; k < guest.counties.length; k++) weight += Math.max(0, guest.lending[k * M + m] as number);
    const held = !(weight > 0);
    if (held) for (let k = 0; k < guest.counties.length; k++) weight += Math.max(0, guest.loans[k * M + m] as number);
    for (let k = 0; k < guest.counties.length; k++) {
      if (!inArea(state, guest, k)) continue;
      const w = weight > 0 ? Math.max(0, (held ? guest.loans[k * M + m] : guest.lending[k * M + m]) as number) / weight : guest.counties[k] === state.setup.homeCounty ? 1 : 0;
      if (!(w > 0)) continue;
      const part = own * w;
      area += part;
      lowModerate += part * countyLowModerate(lines, parts.areas, guest.counties[k] as number);
      borrower += part * lean;
    }
  }
  return { counted: all, inArea: area, lowModerate, borrower };
}

/** Month end, in the game alone: what the month adds to the record since the last evaluation. */
export function recordCraMonth(catalog: Catalog, parts: CraParts, state: GameState, closing: Closings, counted: Uint8Array): void {
  const decisions = state.decisions;
  if (!decisions) return;
  const levels = decisions.communityReinvestment;
  const standard = catalog.config.cra.programs.level.standard;
  const period = state.cra.period;
  const add = (id: (typeof CRA_SUMS)[number], value: number) => (period[SUM[id]] = (period[SUM[id]] as number) + value);
  add('months', 1);
  const last = state.summaries[state.summaries.length - 1];
  if (last && last.deposits > 0) {
    add('depositMonths', 1);
    add('loanToDeposit', last.loans / last.deposits);
  }
  const lean = outreachLean(catalog, levels.outreach);
  const benchmark = areaBenchmark(catalog, state, parts.areas);
  const lent = monthLending(catalog, parts, state, closing, decisions.loanStandardsLevel, counted, CRA_COUNTED);
  add('counted', lent.counted);
  add('inArea', lent.inArea);
  add('lowModerate', lent.lowModerate * lean);
  add('benchmark', lent.inArea * benchmark);
  add('borrower', lent.borrower * lean);
  const consumer = monthLending(catalog, parts, state, closing, decisions.loanStandardsLevel, counted, CRA_CONSUMER);
  add('consumerCounted', consumer.counted);
  add('consumerInArea', consumer.inArea);
  add('consumerLowModerate', consumer.lowModerate * lean);
  add('consumerBenchmark', consumer.inArea * benchmark);
  add('consumerBorrower', consumer.borrower * lean);
  // What it holds and what it pays for, each dollar of the level once.
  add('development', developmentLevel(catalog, state, levels.development) / standard);
  add('services', (levels.outreach + levels.development) / 2 / standard);
}

/** What examiners would read of the record since the last evaluation, with the branches as they stand today. */
export function craFigures(catalog: Catalog, parts: CraParts, state: GameState): CraFigures {
  const p = state.cra.period;
  // Consumer loans join the rest where they are most of what the bank lent (12 CFR 345.22(a)).
  const consumerCounted = p[SUM.consumerCounted] as number;
  const withConsumer = consumerCounted > 0 && consumerCounted > catalog.config.cra.lending.consumer.countedFrom * (consumerCounted + (p[SUM.counted] as number));
  const at = (id: (typeof CRA_SUMS)[number]) => {
    const own = p[SUM[id]] as number;
    if (!withConsumer) return own;
    const joined = { counted: 'consumerCounted', inArea: 'consumerInArea', lowModerate: 'consumerLowModerate', benchmark: 'consumerBenchmark', borrower: 'consumerBorrower' } as const;
    return id in joined ? own + (p[SUM[joined[id as keyof typeof joined]]] as number) : own;
  };
  const of = (numerator: number, denominator: number) => (denominator > 0 ? numerator / denominator : null);
  return {
    loanToDeposit: of(at('loanToDeposit'), at('depositMonths')),
    inArea: of(at('inArea'), at('counted')),
    geographic: of(at('lowModerate'), at('benchmark')),
    borrower: of(at('borrower'), at('inArea')),
    development: of(at('development'), at('months')),
    branches: branchSpread(catalog, state, parts.areas),
    services: of(at('services'), at('months')),
  };
}

/** The bank's size under the act: its assets at the last year end, or today's before the first. */
export function playerCraSize(catalog: Catalog, state: GameState): CraSize {
  const yearEnd = state.bank.fees.yearEndAssets;
  const assets = yearEnd > 0 ? yearEnd : (state.summaries[state.summaries.length - 1]?.totalAssets ?? 0);
  return craSize(catalog.config.cra, assets / CENTS);
}

/** What the regulatory calendar brought under the act this month: an evaluation, and a report. */
export interface CraMonthResult {
  readonly examined: boolean;
  readonly reported: CraRatings | null;
}

/**
 * The month's turn of the calendar under the act, in the game alone: an evaluation reads the record
 * since the last and starts a new one; its report comes `reportMonthsAfter` later and sets when the
 * next is held, by the bank's size and rating.
 */
export function stepPlayerCra(catalog: Catalog, parts: CraParts, state: GameState, month: number): CraMonthResult {
  const config = catalog.config.cra;
  const cra = state.cra;
  let examined = false;
  if (cra.nextExam === month) {
    const size = playerCraSize(catalog, state);
    const result = rateCra(config, size, craFigures(catalog, parts, state));
    if (result) storeCra(result, cra.found);
    else cra.found.set(cra.ratings);
    cra.foundSize = CRA_SIZES.indexOf(size);
    cra.lastExam = month;
    cra.reportDue = month + config.cycle.reportMonthsAfter;
    cra.period.fill(0);
    examined = true;
  }
  let reported: CraRatings | null = null;
  if (cra.reportDue === month) {
    cra.reportDue = -1;
    cra.ratings.set(cra.found);
    cra.size = cra.foundSize;
    reported = craRatingsFrom(cra.ratings);
    if (reported) {
      cra.history.push({ month: cra.lastExam, size: cra.size, ratings: Uint8Array.from(cra.ratings) });
      if (cra.history.length > HISTORY_EXAMS) cra.history.splice(0, cra.history.length - HISTORY_EXAMS);
    }
    const size = CRA_SIZES[cra.size] ?? 'small';
    cra.nextExam = cra.lastExam + craCycle(config, size, reported?.rating ?? 'satisfactory');
  }
  return { examined, reported };
}

/** The loans the lending test counts, held, cents. */
function countedLoans(catalog: Catalog, state: GameState): number {
  // Read every month for outreach's cost: the counted products' cells alone, summed in place.
  const { grid } = state.bank.loans;
  const perProduct = grid.tiers * grid.buckets;
  let total = 0;
  for (const i of countedProducts(catalog)) for (let cell = i * perProduct, end = cell + perProduct; cell < end; cell++) total += grid.balance[cell] as number;
  return total;
}

const counted = new WeakMap<Catalog, readonly number[]>();
/** The loan products the lending test counts, by position in the catalog. */
function countedProducts(catalog: Catalog): readonly number[] {
  let found = counted.get(catalog);
  if (!found) {
    const ids = new Set(catalog.config.cra.lending.products);
    found = catalog.loans.flatMap((product, i) => (ids.has(product.id) ? [i] : []));
    counted.set(catalog, found);
  }
  return found;
}

/** What outreach and community development call for at the standard, a year, dollars at opening prices. */
function reinvestmentNeeds(catalog: Catalog, state: GameState, prices: number): { readonly outreach: number; readonly development: number } {
  const { outreach, development } = catalog.config.cra.programs;
  const tier1 = Math.max(0, state.bank.capital?.tier1 ?? 0) / CENTS;
  return { outreach: outreach.fixed + (outreach.perLoans * countedLoans(catalog, state)) / CENTS / prices, development: (development.ofTier1 * development.costRate * tier1) / prices };
}

/** What the community development held by the bank and its own corporations is of what the standard expects (7.5.10 as amended in 9.30), as a level. */
function heldLevel(catalog: Catalog, state: GameState): number {
  const held = developmentHeld(state);
  const { level, development } = catalog.config.cra.programs;
  const expected = development.ofTier1 * Math.max(0, state.bank.capital?.tier1 ?? 0);
  // Without capital nothing is expected: what is held is all there could be.
  return held > 0 ? (expected > 0 ? level.standard * (held / expected) : level.highest) : 0;
}

/**
 * The level of community development the bank stands at: what it holds counts first, the level it set covers the
 * rest, and holdings past that lift it, to the highest level a bank could set.
 */
export function developmentLevel(catalog: Catalog, state: GameState, set: number): number {
  return Math.min(catalog.config.cra.programs.level.highest, Math.max(set, heldLevel(catalog, state)));
}

/** Of the level set, what is still paid for: what is held already costs what it costs. */
const developmentPaid = (catalog: Catalog, state: GameState, set: number) => Math.max(0, set - heldLevel(catalog, state));

/**
 * The month's spending on outreach and community development, by line, as the lines take added
 * costs (a year, at opening prices): each its level's share of what the standard costs, community
 * development less what the bank holds of it. The lines
 * held the standard until Phase 7 built them from what the bank runs on and does (7.5).
 */
export function craCosts(catalog: Catalog, state: GameState, levels: Readonly<ReinvestmentLevels>, month: number): AddedCosts | undefined {
  const { programs } = catalog.config.cra;
  const standard = programs.level.standard;
  const needs = reinvestmentNeeds(catalog, state, priceLevel(catalog, month));
  const annual: Record<string, number> = {};
  const add = (line: string, amount: number) => {
    if (amount !== 0) annual[line] = (annual[line] ?? 0) + amount;
  };
  add(programs.outreach.line, (levels.outreach / standard) * needs.outreach);
  add(programs.development.line, (developmentPaid(catalog, state, levels.development) / standard) * needs.development);
  return Object.keys(annual).length > 0 ? { annual, oneTime: {} } : undefined;
}

/** What is done under the act beyond lending: the month's decision, or the settings before the first. */
export function reinvestmentLevels(state: GameState): Readonly<ReinvestmentLevels> {
  return state.decisions?.communityReinvestment ?? state.settings.communityReinvestment;
}

/** Read model for Risk > CRA (19 §3), dollars. */
export interface CraView {
  /** The last report's rating and tests, the size it was evaluated at, and the month of the evaluation that gave them; null before the first. */
  readonly ratings: CraRatings | null;
  readonly ratedSize: CraSize | null;
  readonly ratedAt: number | null;
  /** Months of the game: the last evaluation (null before the first), the next (null while a report is due, which sets it), and the report due. */
  readonly lastExam: number | null;
  readonly nextExam: number | null;
  readonly reportDue: number | null;
  /** The bank's size today, and the assets the next size starts at (null for a large bank). */
  readonly size: CraSize;
  readonly nextSizeFrom: number | null;
  /** The tests a bank of today's size is evaluated on, with their criteria. */
  readonly tests: Readonly<Partial<Record<CraTest, readonly CraMeasure[]>>>;
  /** The record since the last evaluation: how many months, and what an evaluation today would read of it and make of it; null before anything has been recorded. */
  readonly months: number;
  readonly today: { readonly figures: CraFigures; readonly result: CraResult } | null;
  /** The assessment area: each county with its branches, its median household income against its area's, and the share of its households in low- and moderate-income geographies; and what the area's households give together. */
  readonly area: readonly { readonly county: number | null; readonly label: string; readonly branches: number; readonly relativeIncome: number | null; readonly lowModerate: number }[];
  readonly areaLowModerate: number;
  /** The counties where the bank lends from a loan production office alone: outside the area. */
  readonly outside: readonly { readonly county: number; readonly label: string; readonly loanOffices: number }[];
  /** Outreach and community development: the player's levels, what each costs a year at today's size and prices, what outreach does to the share of lending that reaches such neighborhoods and borrowers, and the community development held at the level. */
  readonly programs: {
    readonly outreach: number;
    readonly development: number;
    readonly standard: number;
    readonly lowest: number;
    readonly highest: number;
    readonly outreachCost: number;
    readonly developmentCost: number;
    readonly lean: number;
    readonly developmentHeld: number;
    /** Of it, community development loans, deposits and tax credit funds on the books of the bank and its corporations, and the level all of it comes to. */
    readonly developmentBooked: number;
    readonly developmentLevel: number;
    /** Dollars a bank its size is expected to hold, and the level what is booked comes to by itself, on the scale of the level set. */
    readonly developmentExpected: number;
    readonly bookedLevel: number;
  };
  readonly history: readonly { readonly month: number; readonly size: CraSize; readonly ratings: CraRatings }[];
  /** The other banks' ratings, which are public: how many at each; null in a game without them. */
  readonly industry: Readonly<Record<CraRating, number>> | null;
}

export function craView(catalog: Catalog, parts: CraParts, state: GameState, industry: Readonly<Record<CraRating, number>> | null): CraView {
  const config = catalog.config.cra;
  const cra = state.cra;
  const size = playerCraSize(catalog, state);
  const months = cra.period[SUM.months] as number;
  const figures = craFigures(catalog, parts, state);
  const result = months > 0 ? rateCra(config, size, figures) : null;
  const guest = state.franchise;
  const lines = config.areas;
  const area: { county: number | null; label: string; branches: number; relativeIncome: number | null; lowModerate: number }[] = [];
  const outside: { county: number; label: string; loanOffices: number }[] = [];
  if (guest && parts.markets) {
    guest.counties.forEach((county, k) => {
      const label = countyLabel(parts.markets as MarketModel, county);
      if (inArea(state, guest, k)) area.push({ county, label, branches: guest.branches[k] as number, relativeIncome: parts.areas ? (parts.areas.relative[county] as number) : null, lowModerate: countyLowModerate(lines, parts.areas, county) });
      else if ((guest.loanOffices[k] as number) > 0) outside.push({ county, label, loanOffices: guest.loanOffices[k] as number });
    });
  } else area.push({ county: state.setup.homeCounty, label: state.setup.countyName, branches: 1, relativeIncome: null, lowModerate: countyLowModerate(lines, parts.areas, state.setup.homeCounty ?? -1) });
  const levels = reinvestmentLevels(state);
  const prices = priceLevel(catalog, state.meta.monthIndex);
  const needs = reinvestmentNeeds(catalog, state, prices);
  const standard = config.programs.level.standard;
  const tier1 = Math.max(0, state.bank.capital?.tier1 ?? 0) / CENTS;
  return {
    ratings: craRatingsFrom(cra.ratings),
    ratedSize: cra.size >= 0 ? (CRA_SIZES[cra.size] as CraSize) : null,
    ratedAt: cra.history[cra.history.length - 1]?.month ?? null,
    lastExam: cra.lastExam >= 0 ? cra.lastExam : null,
    nextExam: cra.reportDue >= 0 ? null : cra.nextExam,
    reportDue: cra.reportDue >= 0 ? cra.reportDue : null,
    size,
    nextSizeFrom: size === 'small' ? config.sizes.intermediateFrom : size === 'intermediate' ? config.sizes.largeFrom : null,
    tests: config.tests[size],
    months,
    today: result ? { figures, result } : null,
    area,
    areaLowModerate: areaBenchmark(catalog, state, parts.areas),
    outside,
    programs: {
      outreach: levels.outreach,
      development: levels.development,
      standard,
      lowest: config.programs.level.lowest,
      highest: config.programs.level.highest,
      outreachCost: (levels.outreach / standard) * needs.outreach * prices,
      developmentCost: (developmentPaid(catalog, state, levels.development) / standard) * needs.development * prices,
      lean: outreachLean(catalog, levels.outreach),
      developmentHeld: Math.max((levels.development / standard) * config.programs.development.ofTier1 * tier1, developmentHeld(state) / CENTS),
      developmentBooked: developmentHeld(state) / CENTS,
      developmentLevel: developmentLevel(catalog, state, levels.development),
      developmentExpected: config.programs.development.ofTier1 * tier1,
      bookedLevel: heldLevel(catalog, state),
    },
    history: cra.history.map((entry) => ({ month: entry.month, size: CRA_SIZES[entry.size] as CraSize, ratings: craRatingsFrom(entry.ratings) as CraRatings })),
    industry,
  };
}

/** The test ratings of a report in the words a smaller bank's are given: both satisfactory middles are satisfactory. */
export function testRatingFor(size: CraSize, rating: CraTestRating): CraTestRating | 'satisfactory' {
  return size !== 'large' && (rating === 'highSatisfactory' || rating === 'lowSatisfactory') ? 'satisfactory' : rating;
}
