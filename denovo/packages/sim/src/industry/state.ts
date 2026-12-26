import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR } from '../core/time';
import { cents } from '../core/money';
import { divideParts } from '../businesses/syndication-book';
import { positionBalances, type LateFace, type MatchedLoan } from './matched-loans';
import type { Placement } from './placement';
import type { IndustryCoverage } from './ratings';
import type { BusinessState } from './businesses';
/**
 * The part of the industry that changes during play (01_architecture.md §4.1): every AI bank's
 * balance sheet and loan cohorts as structure-of-arrays indexed by bank. Balances are dollars
 * (CLAUDE.md §4). Seeded from the model, saved with the game.
 */
import type { FailureReason, ResolutionKind } from '@denovo/config';
import { RATING_SLOTS } from '../bank/camels';
import { benchmarkRate, treasuryYield, type MarketRates } from '../bank/market-rates';
import { createLoanGrid, LATE_SLOTS, type LoanGrid } from '../kernels/loan-grid';
import { TIER_SETS, type IndustryModel } from './model';

/** Most a bank's books may be off by, in dollars (CLAUDE.md §5.1). */
export const TIE_TOLERANCE = 1;

/** What a bank's month came to, in the order the state keeps them. Dollars. */
export const RESULT_LINES = ['interestIncome', 'interestExpense', 'provision', 'noninterestIncome', 'noninterestExpense', 'incomeTax', 'netIncome', 'chargeOffs', 'dividends', 'assets', 'earningAssets'] as const;
export type ResultLine = (typeof RESULT_LINES)[number];
export const RESULT_AT = Object.fromEntries(RESULT_LINES.map((id, i) => [id, i])) as Readonly<Record<ResultLine, number>>;
/** Months of results kept for every bank. */
export const RESULT_MONTHS = 12;

/** Sparse bank × book index. Face and signed basis are derived in cents
 * from the one set of rights. Keep ordinary dollars separately so even a
 * sub-cent runoff residue survives combining the books and splitting again. */
interface Position {
  face: number;
  basis: number;
  ordinary: number;
  /** Of the face, what is behind (`LateFace`): in no slot of `late`, which has the ordinary loans alone. Left out where nothing is. */
  early?: number;
  serious?: number;
}

export interface IndustryRights {
  /** `late` is the note's own standing at the close. Whoever holds a part has that share of it. */
  readonly rights: readonly { book: number; loan: MatchedLoan; late?: LateFace }[];
  readonly positions: Readonly<Record<number, Position>>;
}

export function indexRights(model: IndustryModel, state: IndustryState, rights: IndustryRights['rights']): Record<number, Position> {
  return Object.fromEntries(totalRights(model, state, rights));
}

function totalRights(model: IndustryModel, state: IndustryState, rights: IndustryRights['rights']) {
  const found = new Map<number, Position>(), { closed } = state;
  const seen = new Set<string>(), material = new Set<number>();
  for (const { loan, book, late } of rights) {
    const source = model.books[book];
    if (!source || seen.has(loan.id)) throw new RangeError('Invalid matched right');
    seen.add(loan.id);
    if (loan.primary) {
      if (material.has(loan.primary.loan)) throw new RangeError('Duplicate retained loan');
      material.add(loan.primary.loan);
    }
    if (loan.follows && loan.shares.some(s => s.owner === 'player')) throw new RangeError('Invalid followed part');
    const balances = positionBalances(loan), { shares } = loan;
    if (loan.placements && shares.some(s => typeof s.original === 'number' && s.original >= model.count))
      throw new RangeError('Invalid original participant');
    // Shared out twice, all that is behind and the serious part of it, so that no slot has more behind than it holds.
    const behind = late && divideParts(balances, lateTotal(late, loan.balance)), serious = late && divideParts(balances, late.serious);
    for (let i = 0; i < shares.length; i++) {
      const { owner, basis } = shares[i] as typeof shares[number];
      if (typeof owner !== 'number') continue;
      if (closed[owner] !== -1) throw new RangeError('Invalid matched holder');
      const bp = owner * model.books.length + book;
      let row = found.get(bp);
      if (!row) found.set(bp, row = { face: 0, basis: 0, ordinary: 0 });
      row.face = cents(row.face + Number(balances[i]));
      row.basis = cents(row.basis + basis);
      cents(row.face + row.basis);
      if (!behind?.[i]) continue;
      const worst = Number(serious?.[i]), early = Number(behind[i]) - worst;
      if (early) row.early = cents((row.early ?? 0) + early);
      if (worst) row.serious = cents((row.serious ?? 0) + worst);
    }
  }
  return found;
}

function lateTotal({ early, serious }: LateFace, balance: number) {
  const behind = cents(early + serious);
  if (!(early >= 0 && serious >= 0 && Number.isInteger(early) && behind > 0 && behind <= balance)) throw new RangeError('Invalid standing of a matched right');
  return behind;
}

/** The same positions by place, for a pass over every bank and book: most
 * have none, and asking a sparse record that many times costs more than the
 * pass. A position itself may change under it; which there are does not. */
export function titledBooks(model: IndustryModel, state: IndustryState): readonly (Position | undefined)[] {
  const positions = state.matched?.positions;
  if (!positions) return NONE;
  const known = places.get(positions);
  if (known) return known;
  const row = new Array<Position | undefined>(model.count * model.books.length).fill(undefined);
  for (const bp of Object.keys(positions)) row[Number(bp)] = positions[Number(bp)];
  places.set(positions, row);
  return row;
}
const places = new WeakMap<IndustryRights['positions'], readonly (Position | undefined)[]>();
const NONE: readonly undefined[] = [];

export function validRights(model: IndustryModel, state: IndustryState) {
  try {
    return checkRights(model, state);
  } catch {
    return false;
  }
}

function checkRights(model: IndustryModel, state: IndustryState) {
  if (!state.matched) return true;
  const { rights, positions } = state.matched;
  const actual = totalRights(model, state, rights), { sheet } = state;
  if (!rights.length || actual.size !== Object.keys(positions).length) return false;
  for (const [bp, { face, basis, early, serious }] of actual) {
    const row = positions[bp], bank = Math.floor(bp / model.books.length);
    const line = Number(model.books[bp % model.books.length]?.line);
    if (!(row?.face === face && row.basis === basis && row.early === early && row.serious === serious &&
      row.ordinary + (face + basis) / 100 === sheet[bank * model.sheet.count + line])) return false;
  }
  return true;
}

/** The banks as they stand, kept apart from the ones that go on through the
 * month. No right is ever written over: a month, a sale and an assumption
 * each make new ones. So the copy lists the same rights, and takes its own
 * of whatever a month writes over, the pools beside the titles included. */
export function copyIndustry(state: IndustryState): IndustryState {
  const apart = <T>(value: T): T => ArrayBuffer.isView(value) && 'slice' in value
    ? (value as unknown as Float64Array).slice() as unknown as T : structuredClone(value);
  const own = <T extends object>(from: T): T => {
    const to = { ...from };
    for (const key of Object.keys(from) as (keyof T)[]) to[key] = apart(from[key]);
    return to;
  };
  const { matched, loans, ...rest } = state;
  return { ...own(rest), loans: own(loans), ...(matched && { matched: { ...matched, positions: structuredClone(matched.positions) } }) };
}

export interface IndustryState {
  matched?: IndustryRights;
  agency?: IndustryCoverage;
  placements?: Placement[];
  /** Where each bank's fee income comes from (`industry/businesses.ts`), from the end of a game's first month. */
  businesses?: BusinessState;
  /**
   * Bank × month: property the bank took on loans it holds by title, whole cents, by the month it is sold in, the coming one
   * first (`propertySale`). It is part of its line of other real estate; what a bank filed there is not in it, and stays. There
   * only while some bank has any.
   */
  titledProperty?: Float64Array;
  /** Bank × balance sheet line: the balance sheet as each bank's general ledger carries it. */
  sheet: Float64Array;
  /** Loan cohorts: bank × book × credit tier × seasoning bucket. A book's cells add up to its line of the sheet. */
  loans: LoanGrid;
  /** Bank × book: the allowance for credit losses. A bank's books add up to its allowance line. */
  allowance: Float64Array;
  /** Bank × repricing bucket: debt securities at cost. A bank's buckets add up to its debt security lines. */
  securities: Float64Array;
  /** Bank × repricing bucket: what the bucket's holdings yield, decimal a year. */
  securitiesYield: Float32Array;
  /**
   * By bank: what its debt securities are worth over (below zero: under) their cost, dollars
   * (09 §3). It starts at what the bank reported, is pulled toward nothing as its holdings come
   * due, and moves with the yields of each bucket. It is kept beside the balance sheet, which
   * carries securities at cost. Then, by bucket, the yield each bucket's mark was last moved from.
   */
  securitiesGain: Float64Array;
  securitiesMarkYield: Float64Array;
  /** Bank × deposit line: the rate the bank pays, decimal a year. */
  depositRate: Float32Array;
  /** Bank × deposit line: the rate the bank offers on new money, which the rate it pays moves toward. */
  depositOffered: Float32Array;
  /** By bank: its deposits over the insurance limit, dollars (08 §4): they move with its domestic deposits. */
  uninsured: Float64Array;
  /**
   * Money moving between a bank's kinds of deposit line as rates move (08 §3.4): by shift of
   * `depositBehavior.mixShift`, the share of balances that has moved so far, at every bank alike;
   * and the policy rate the shifts are measured from, which is the one the banks' lines were
   * measured at.
   */
  depositShifted: Float64Array;
  depositReference: number;
  /** By bank: what the bank adds to, or takes off, every rate it offers because of its need for funding. */
  depositPremium: Float32Array;
  /** By bank: how far the bank has moved its loan pricing from where it started, in dispersions of loan rates; above zero is dearer. */
  loanPosture: Float32Array;
  /**
   * Bank × book: the bank's own margin on the book, before the tier's add: what its loans paid at the start over what
   * their rates are set against, the floating part's index and the fixed part's benchmark as it stood when each was made.
   * A new loan pays the same over the two as they stand in its month.
   */
  bookSpread: Float32Array;
  /** Bank × book: the allowance the bank keeps against a dollar of the book in an ordinary economy. */
  allowanceRate: Float32Array;
  /** By bank: the pace, a year, at which the bank is growing its loans and its deposits; each fades toward the long-run pace. */
  loanGrowth: Float32Array;
  depositGrowth: Float32Array;
  /**
   * Costs (13 §1; 14 §4.4, §4.5; OWNER_DECISIONS.md 7.P1), built in a game alone (`industry/costs.ts`): bank × `INDUSTRY_COST_PARTS`, what
   * its salaries, premises and the rest cost a year at the size in dollars of the start `costSize` holds and the pay and prices of
   * the start, dollars; its people at that size; and its spending posture, the share of what its business calls for it spends.
   * Then `COST_INDEX_AT`'s figures. All nothing until a game first builds them; a replay of the banks' past keeps their costs as filed.
   */
  costBase: Float64Array;
  costSize: Float64Array;
  staffBase: Float32Array;
  costPosture: Float32Array;
  costIndex: Float64Array;
  /** By bank: what its cash earns as a share of the rate on reserves, and the rates on its other earning assets and on its borrowed money. */
  cashYieldShare: Float32Array;
  otherAssetYield: Float32Array;
  borrowingRate: Float32Array;
  /** The policy rate the banks last priced against. */
  policyRate: number;
  /** The last `RESULT_MONTHS` months of every bank's results: month slot × bank × `RESULT_LINES`. `resultsAt` is the slot the next month takes. */
  results: Float32Array;
  resultsAt: number;
  /** Bank × book × credit tier: the share of the book lent to each tier. Read where one set of cohorts holds every tier. */
  tierMix: Float32Array;
  /** Bank × book × stage of `LATE`: dollars of the book that are behind. What is in none of them is paying. */
  late: Float64Array;
  /** Bank × book: the bank's own record, which multiplies the defaults the credit model gives the book; it drifts toward its peers'. */
  record: Float32Array;
  /** Peer group × book: the record of the group's banks together at the start, which each of them drifts toward. */
  peerRecord: Float32Array;
  /** Bank × book: what the standards its loans were made on add to the logit of their default probability, against the standards it started with. */
  risk: Float32Array;
  /** By bank: its credit standards level, and what it lends against what it would at the standards it started with. */
  standards: Float32Array;
  appetite: Float32Array;
  /** By book: the economy as the banks' credit model read it the first month, and how hard lines were then drawn on. A bank's record is its losses against the model in that economy. */
  startCycle: Float64Array;
  startStress: number;
  /** By book: what the credit model expected the industry's book to lose in a year, the first month it was read. */
  referenceLoss: Float64Array;
  /** By book: what every bank together charged off in the month just played. */
  bookChargeOffs: Float64Array;
  /** Months the credit model has been read on these banks; at 0 each bank's record and its loans by stage are yet to be set. */
  creditMonths: number;
  /**
   * Deposit runs (08 §8), by bank: its run score as last measured; the months a run on it has
   * lasted, the coming one included (0 for none); the run's severity, and the share of its
   * uninsured deposits that leaves in the month; and what the month's run took, dollars.
   */
  runScore: Float32Array;
  /** By bank: its equity over assets by the books, and all in, as it last reported them (each quarter's end): what its score reads. */
  runEquity: Float32Array;
  runEquityAllIn: Float32Array;
  runMonths: Uint8Array;
  runSeverity: Float32Array;
  runRate: Float32Array;
  runFled: Float64Array;
  /**
   * By bank: what it has borrowed beyond what anyone would lend it on its lines and its collateral,
   * dollars. It is part of its borrowing line, costs more, and marks a bank that has run out of
   * liquidity: such a bank is kept open until resolution is built (OWNER_DECISIONS 5.P4).
   */
  emergency: Float64Array;
  /**
   * Examinations (10 §6): bank × `RATING_SLOTS`, each bank's ratings from its last exam (the six
   * components, then the composite; 0 until it is first rated, which the first month does from its
   * filings); and the month of the game its next exam is held in (-1 before it is scheduled).
   * Confidential to each bank: the player sees only what follows from them.
   */
  camels: Uint8Array;
  nextExam: Int32Array;
  /**
   * Enforcement (10 §6.3): by bank, the action in force (`ENFORCEMENT_ACTIONS`), set as each exam's
   * report calls for it, and the month it was issued or last moved in (-1 with none). Formal
   * agreements and consent orders are public; a bank under one turns around (14 §4.5).
   */
  enforcement: Uint8Array;
  enforcementSince: Int32Array;
  /**
   * The Community Reinvestment Act (10 §13): by bank, the rating of its last evaluation (one more
   * than its place in `CRA_RATINGS`; 0 until it is first rated, which the first month does from its
   * filings), and the month of its next (-1 before it is scheduled). Public.
   */
  craRating: Uint8Array;
  craNext: Int32Array;
  /**
   * Deposit insurance (10 §8), by bank: the rate the FDIC priced it at for the quarter, decimal a
   * year on its assessment base; the rate it was priced at as the game opened, which its filed
   * costs already hold (its costs move by the difference); the month's assessment, dollars; and
   * how it is priced (`ASSESSMENT_PRICINGS`). All nothing until the game first prices the banks.
   */
  assessmentRate: Float64Array;
  assessmentStart: Float64Array;
  assessed: Float64Array;
  assessmentPricing: Uint8Array;
  /**
   * Size thresholds (10 §9), by bank, as bits in the order of the catalog's thresholds: those it
   * stands over; those it stood over as the game opened, whose costs its filings hold; those it
   * has crossed and built for. What it spends a year on those it crossed in the game, and once on
   * one it has just crossed (paid with the coming month's costs), dollars.
   */
  stepCovered: Uint32Array;
  stepStart: Uint32Array;
  stepBuilt: Uint32Array;
  stepYearly: Float64Array;
  stepDue: Float64Array;
  /** Bank × `YEAR_ENDS`: its assets at the last December 31s, the latest first, dollars; those before the game read back from its own pace of growth. */
  yearAssets: Float64Array;
  /**
   * The Deposit Insurance Fund (10 §8): its balance, insured deposits and reserve ratio as last
   * measured, and what the quarter so far has brought (`FUND_AT`), dollars; and its record by
   * quarter, the oldest first.
   */
  fund: Float64Array;
  fundHistory: FundQuarter[];
  /**
   * Failure and resolution (10 §10): by bank, the month it was closed (-1 while it is open) and the
   * month the FDIC began marketing it (-1 while it is not); its month ends in a row critically
   * undercapitalized; its prompt corrective action category at the last month end (its position in
   * `PCA_CATEGORIES`); the months it owed at the discount window on secondary credit while short of
   * capital, as bits, this month's the lowest; and the share of its domestic deposits that came
   * through brokers, which it renews only while well capitalized. A closed bank's books are empty.
   */
  closed: Int32Array;
  marketed: Int32Array;
  criticalMonths: Uint8Array;
  category: Uint8Array;
  windowMonths: Uint32Array;
  brokered: Float64Array;
  /** Every bank closed, the oldest first, as many as the config keeps. */
  failures: FailedBank[];
  /**
   * The special assessment that recovers what the systemic risk exception cost (10 §10): by bank,
   * its uninsured deposits beyond the exemption when it was levied, dollars; and `SPECIAL_AT`'s
   * figures.
   */
  specialBase: Float64Array;
  special: Float64Array;
  /**
   * Customer satisfaction (11 §2; OWNER_DECISIONS.md 7.P4), by bank, as a change from where it
   * stood at the start, points: the score's change, and what incidents still take from its target;
   * and the enforcement action it was last seen under (`ACTION_UNSEEN` before the game first looks).
   * What the clearing reads of its customers (`game/satisfaction.ts`, `stepOtherBanks`).
   */
  satisfaction: Float32Array;
  satisfactionIncidents: Float32Array;
  satisfactionSeen: Uint8Array;
  /**
   * Marketing (11 §5; 14 §4.1; OWNER_DECISIONS.md 7.P4, 7.P5), by bank: its budget a year over its assets, which starts at what it
   * filed and moves with its funding need, earnings and capital in a game alone; and its brand against where it stood at the start, a
   * stock of the log of its budget over what it filed. What the clearing and the media markets read of it (`industry/marketing.ts`).
   */
  marketingRate: Float32Array;
  brand: Float32Array;
}

/** What `IndustryState.satisfactionSeen` holds for a bank whose action the game has not yet seen: the action it opens under is where it stands, no shock. */
export const ACTION_UNSEEN = 255;

/** The special assessment's figures, in the order `IndustryState.special` keeps them: its rate a year on each bank's base, the quarters it has left, what the exception has cost and is not yet levied, and what has been levied in all (dollars); and the player's base, dollars. */
export const SPECIAL_SLOTS = ['rate', 'quartersLeft', 'pending', 'levied', 'playerBase'] as const;
export const SPECIAL_AT = Object.fromEntries(SPECIAL_SLOTS.map((id, i) => [id, i])) as Readonly<Record<(typeof SPECIAL_SLOTS)[number], number>>;

/** What each bank's built costs are made of, in the order `IndustryState.costBase` keeps them: salaries and benefits, premises and equipment, and the rest but marketing. */
export const INDUSTRY_COST_PARTS = ['salaries', 'premises', 'other'] as const;
/** The costs' figures, in the order `IndustryState.costIndex` keeps them: pay since the start, raised each January; consumer prices since the start; the consumer price index the costs were first built at (0 where there is no economy); and the months they have been built. */
export const COST_INDEX_SLOTS = ['pay', 'prices', 'reference', 'months'] as const;
export const COST_INDEX_AT = Object.fromEntries(COST_INDEX_SLOTS.map((id, i) => [id, i])) as Readonly<Record<(typeof COST_INDEX_SLOTS)[number], number>>;

/** A bank closed and how it was resolved. Dollars. */
export interface FailedBank {
  readonly month: number;
  readonly bank: number;
  readonly reason: FailureReason;
  readonly kind: ResolutionKind;
  /** The bank that took its deposits, and its assets where it took them; -1 for a payoff. */
  readonly buyer: number;
  /** Whether the FDIC shared the losses on its loans with the buyer, and whether the systemic risk exception covered its uninsured depositors. */
  readonly lossShare: boolean;
  readonly systemic: boolean;
  /** Months the FDIC had been marketing it (0: it failed before it could be), and the bids it drew. */
  readonly marketedMonths: number;
  readonly bids: number;
  /** Its assets, domestic deposits and what of them was over the insurance limit, as it was closed. */
  readonly assets: number;
  readonly deposits: number;
  readonly uninsured: number;
  /** What its resolution cost the Deposit Insurance Fund, and what a payoff would have. */
  readonly cost: number;
  readonly payoffCost: number;
}

/** December 31s of assets kept for every bank: the four-year growth deposit insurance reads. */
export const YEAR_ENDS = 5;

/** The fund's figures, in the order `IndustryState.fund` keeps them. */
export const FUND_SLOTS = ['balance', 'insured', 'reserveRatio', 'opened', 'assessed', 'income', 'costs', 'losses'] as const;
export const FUND_AT = Object.fromEntries(FUND_SLOTS.map((id, i) => [id, i])) as Readonly<Record<(typeof FUND_SLOTS)[number], number>>;

/** A quarter of the fund: its balance, insured deposits and reserve ratio at the quarter's end, and what the quarter brought in and paid out. Dollars. */
export interface FundQuarter {
  readonly month: number;
  readonly balance: number;
  readonly insured: number;
  readonly reserveRatio: number;
  readonly assessed: number;
  readonly income: number;
  readonly costs: number;
  readonly losses: number;
}

/** Puts what rounding left over on the largest of `count` cells from `start`, so that they add up to `total`. */
function settle(values: Float64Array, start: number, count: number, total: number): void {
  let sum = 0;
  let largest = start;
  for (let i = start; i < start + count; i++) {
    sum += values[i] as number;
    if ((values[i] as number) > (values[largest] as number)) largest = i;
  }
  values[largest] = (values[largest] as number) + (total - sum);
}

type BookRates = Pick<IndustryModel['books'][number], 'floatingBenchmark' | 'floatingShare' | 'communityFloatingShare' | 'fixedBenchmark'>;

/** The share of a book that follows its index month by month at a bank. */
export function floatingShareOf(book: Pick<BookRates, 'floatingShare' | 'communityFloatingShare'>, community: boolean): number {
  return community ? book.communityFloatingShare : book.floatingShare;
}

/**
 * What a book's loans are carried against month by month at a bank: its index, times the share
 * of the book that follows it there. A loan pays this plus its cohort's spread.
 */
export function bookIndex(book: BookRates, rates: MarketRates, community: boolean): number {
  return book.floatingBenchmark === null ? 0 : benchmarkRate(rates, book.floatingBenchmark) * floatingShareOf(book, community);
}

/**
 * What the fixed part of a book adds to the spread of a loan made, or set again, at `rates`:
 * its benchmark, times the share of the book that does not float. Nothing for a book with no
 * fixed part named.
 */
export function bookReference(book: BookRates, rates: MarketRates, community: boolean): number {
  return book.fixedBenchmark === null ? 0 : benchmarkRate(rates, book.fixedBenchmark) * (1 - floatingShareOf(book, community));
}

/** Market rates as they stood in earlier months: `at(0)` is the latest month, and `months` is how many it remembers. */
export interface PastRates {
  readonly months: number;
  at(monthsAgo: number): MarketRates;
}

/**
 * The fixed benchmark of each book as it stood when the loans of each seasoning bucket had their
 * rate set: book × bucket. A bucket's loans were made over the months it spans; the open-ended
 * bucket's over the oldest months remembered; and loans past the age their book resets at had
 * their rate set again at some time in the last cycle. Without a past, every loan was made today.
 */
function vintageBenchmarks(model: IndustryModel, rates: MarketRates, past: PastRates | undefined): Float64Array {
  const { books, buckets: K, seasoningWidths: widths, config } = model;
  const made = new Float64Array(books.length * K);
  const cache = new Map<number, MarketRates>();
  const then = (monthsAgo: number): MarketRates => {
    if (!past) return rates;
    const ago = Math.min(Math.max(0, past.months - 1), Math.max(0, monthsAgo));
    let found = cache.get(ago);
    if (!found) cache.set(ago, (found = past.at(ago)));
    return found;
  };
  books.forEach((book, p) => {
    const benchmark = book.fixedBenchmark;
    if (benchmark === null) return;
    const mean = (from: number, to: number): number => {
      let total = 0;
      for (let ago = from; ago < to; ago++) total += benchmarkRate(then(ago), benchmark);
      return total / (to - from);
    };
    let age = 0;
    widths.forEach((width, k) => {
      made[p * K + k] = mean(age, age + width);
      age += width;
    });
    // The open-ended bucket: where the past does not reach its loans, the oldest months it has.
    const span = config.openBucketRateMonths;
    const from = past ? Math.max(0, Math.min(age, past.months - span)) : 0;
    made[p * K + K - 1] = mean(from, from + span);
    if (book.resetBucket >= 0) {
      const lately = mean(0, book.resetMonths);
      for (let k = book.resetBucket + 1; k < K; k++) made[p * K + k] = book.resetShare * lately + (1 - book.resetShare) * (made[p * K + k] as number);
    }
  });
  return made;
}

/**
 * Every bank as its filings showed it, with loans laid out by tier and age and floating rates
 * set against `rates`. With `past`, the fixed part of each cohort's rate is what its book's
 * benchmark was when the cohort's loans were made, about the bank's own yield on the book.
 */
export function createIndustryState(model: IndustryModel, rates: MarketRates, past?: PastRates): IndustryState {
  const { count: n, sheet, books, cohortTiers: T, buckets: K, config } = model;
  const L = sheet.count;
  const B = books.length;
  const S = TIER_SETS.length;
  /** With one set of cohorts for a book, it holds every tier at the book's own yield. */
  const merged = T === 1;
  const state: IndustryState = {
    sheet: new Float64Array(n * L),
    loans: createLoanGrid({ banks: n, products: B, tiers: T, scheme: { kind: 'seasoning', widthsMonths: model.seasoningWidths }, quantized: false }),
    allowance: new Float64Array(n * B),
    securities: new Float64Array(n * model.securitiesBuckets.length),
    securitiesYield: new Float32Array(n * model.securitiesBuckets.length),
    securitiesGain: new Float64Array(n),
    securitiesMarkYield: new Float64Array(model.securitiesBuckets.length),
    depositRate: Float32Array.from(model.depositRate),
    depositOffered: Float32Array.from(model.depositRate),
    uninsured: new Float64Array(n),
    depositShifted: new Float64Array(model.shifts.length),
    depositReference: rates.fedFunds,
    depositPremium: new Float32Array(n),
    loanPosture: new Float32Array(n),
    bookSpread: new Float32Array(n * B),
    allowanceRate: new Float32Array(n * B),
    loanGrowth: new Float32Array(n),
    depositGrowth: new Float32Array(n),
    costBase: new Float64Array(n * INDUSTRY_COST_PARTS.length),
    costSize: new Float64Array(n),
    staffBase: new Float32Array(n),
    costPosture: new Float32Array(n).fill(1),
    costIndex: Float64Array.from(COST_INDEX_SLOTS, (slot) => (slot === 'pay' || slot === 'prices' ? 1 : 0)),
    cashYieldShare: new Float32Array(n),
    otherAssetYield: Float32Array.from(model.rates.otherAssets),
    borrowingRate: Float32Array.from(model.rates.borrowings),
    policyRate: rates.fedFunds,
    results: new Float32Array(RESULT_MONTHS * n * RESULT_LINES.length),
    resultsAt: 0,
    tierMix: new Float32Array(n * B * model.tiers),
    late: new Float64Array(n * B * LATE_SLOTS),
    record: new Float32Array(n * B).fill(1),
    peerRecord: new Float32Array(model.peerGroups.length * B).fill(1),
    risk: new Float32Array(n * B),
    standards: Float32Array.from(model.column(config.parameters.standardsLevel)),
    appetite: new Float32Array(n).fill(1),
    startCycle: new Float64Array(B),
    startStress: 0,
    referenceLoss: new Float64Array(B),
    bookChargeOffs: new Float64Array(B),
    creditMonths: 0,
    runScore: new Float32Array(n),
    runEquity: new Float32Array(n).fill(1),
    runEquityAllIn: new Float32Array(n).fill(1),
    runMonths: new Uint8Array(n),
    runSeverity: new Float32Array(n),
    runRate: new Float32Array(n),
    runFled: new Float64Array(n),
    emergency: new Float64Array(n),
    camels: new Uint8Array(n * RATING_SLOTS),
    nextExam: new Int32Array(n).fill(-1),
    enforcement: new Uint8Array(n),
    enforcementSince: new Int32Array(n).fill(-1),
    craRating: new Uint8Array(n),
    craNext: new Int32Array(n).fill(-1),
    assessmentRate: new Float64Array(n),
    assessmentStart: new Float64Array(n),
    assessed: new Float64Array(n),
    assessmentPricing: new Uint8Array(n),
    stepCovered: new Uint32Array(n),
    stepStart: new Uint32Array(n),
    stepBuilt: new Uint32Array(n),
    stepYearly: new Float64Array(n),
    stepDue: new Float64Array(n),
    yearAssets: new Float64Array(n * YEAR_ENDS),
    fund: new Float64Array(FUND_SLOTS.length),
    fundHistory: [],
    closed: new Int32Array(n).fill(-1),
    marketed: new Int32Array(n).fill(-1),
    criticalMonths: new Uint8Array(n),
    category: new Uint8Array(n),
    windowMonths: new Uint32Array(n),
    brokered: Float64Array.from(model.depositFacts.brokered),
    failures: [],
    specialBase: new Float64Array(n),
    special: new Float64Array(SPECIAL_SLOTS.length),
    satisfaction: new Float32Array(n),
    satisfactionIncidents: new Float32Array(n),
    satisfactionSeen: new Uint8Array(n).fill(ACTION_UNSEEN),
    marketingRate: Float32Array.from(model.marketingRate),
    brand: new Float32Array(n),
  };
  // Each book starts lent to the tiers its bank's standards approve.
  books.forEach((book, p) => {
    for (let b = 0; b < n; b++) for (let t = 0; t < model.tiers; t++) state.tierMix[(b * B + p) * model.tiers + t] = model.tierShare[(b * S + book.tierSet) * model.tiers + t] as number;
  });
  const { growth } = config.behavior;
  const paces = [model.column(config.parameters.loanGrowth), model.column(config.parameters.depositGrowth)] as const;
  for (let b = 0; b < n; b++) {
    state.loanGrowth[b] = Math.min(growth.highest, Math.max(growth.lowest, paces[0][b] as number));
    state.depositGrowth[b] = Math.min(growth.highest, Math.max(growth.lowest, paces[1][b] as number));
    // Part of a bank's cash earns nothing; what the whole earns is carried as a share of the rate on reserves.
    state.cashYieldShare[b] = rates.iorb > 0 ? Math.min(1, (model.rates.cash[b] as number) / rates.iorb) : 0;
  }
  sheet.columns.forEach((name, line) => {
    const values = model.column(name);
    for (let b = 0; b < n; b++) state.sheet[b * L + line] = values[b] as number;
  });
  // What is over the insurance limit: the share of its domestic deposits each bank reported.
  for (let b = 0; b < n; b++) {
    let domestic = 0;
    for (const entry of sheet.deposits) if (entry.type !== 'foreign') domestic += Math.max(0, state.sheet[b * L + entry.line] as number);
    state.uninsured[b] = domestic * (model.depositFacts.uninsured[b] as number);
  }

  // ---- Loans: each book spread over the tiers its bank lends to and the ages its history shows ----
  const { balance, coupon, spread, remTerm } = state.loans;
  const perBook = T * K;
  const made = vintageBenchmarks(model, rates, past);
  const aged = new Float64Array(K);
  books.forEach((book, p) => {
    for (let b = 0; b < n; b++) {
      const community = model.banks[b]?.flags.communityBank === true;
      // The floating part is carried against the share of its index that the book follows at this bank.
      const index = bookIndex(book, rates, community);
      const fixedShare = book.fixedBenchmark === null ? 0 : 1 - floatingShareOf(book, community);
      // A book with no dated history sits in the open-ended bucket.
      let dated = 0;
      for (const shares of book.seasoning) dated += shares[b] as number;
      let reference = 0;
      for (let k = 0; k < K; k++) {
        aged[k] = dated > 0 ? (book.seasoning[k]?.[b] as number) / dated : k === K - 1 ? 1 : 0;
        reference += (aged[k] as number) * (made[p * K + k] as number);
      }
      // What the book pays now, and the bank's own margin in it: the yield over what its loans' rates were set against, by when they were made.
      const paid = (book.yield[b] as number) + (book.yieldDrift ? (book.yieldDrift[b] as number) : 0);
      const margin = paid - index - fixedShare * reference;
      state.bookSpread[b * B + p] = margin;
      const owed = state.sheet[b * L + book.line] as number;
      if (!(owed > 0)) continue;
      const start = (b * B + p) * perBook;
      for (let t = 0; t < T; t++) {
        const at = (b * S + book.tierSet) * model.tiers + t;
        const add = merged ? 0 : (model.tierRateAdd[at] as number);
        for (let k = 0; k < K; k++) {
          const i = start + t * K + k;
          const rate = Math.min(config.rates.maxLoanCoupon, Math.max(0, index + fixedShare * (made[p * K + k] as number) + margin + add));
          balance[i] = owed * (merged ? 1 : (model.tierShare[at] as number)) * (aged[k] as number);
          coupon[i] = rate;
          spread[i] = rate - index;
          remTerm[i] = Math.max(config.minRemainingTermMonths, book.termMonths - (model.bucketAge[k] as number));
        }
      }
      settle(balance, start, perBook, owed);
    }
  });

  // ---- Allowance: one figure a bank, shared among its books by what each is likely to lose ----
  for (let b = 0; b < n; b++) {
    const held = state.sheet[b * L + sheet.allowance] as number;
    if (held === 0) continue;
    let weights = 0;
    books.forEach((book, p) => {
      const weight = Math.max(0, state.sheet[b * L + book.line] as number) * Math.max(config.allowance.minLossRateWeight, book.chargeOff[b] as number);
      state.allowance[b * B + p] = weight;
      weights += weight;
    });
    // A bank with an allowance and no loans keeps it against its first book.
    for (let p = 0; p < B; p++) state.allowance[b * B + p] = weights > 0 ? (held * (state.allowance[b * B + p] as number)) / weights : p === 0 ? held : 0;
    settle(state.allowance, b * B, B, held);
    books.forEach((book, p) => {
      const owed = state.sheet[b * L + book.line] as number;
      state.allowanceRate[b * B + p] = owed > 0 ? (state.allowance[b * B + p] as number) / owed : 0;
    });
  }

  // ---- The year before the start, month by month, as the filings give it: so a bank's last twelve months begin at what it reported ----
  seedResults(model, state);

  // ---- Debt securities by when they mature or reprice ----
  const R = model.securitiesBuckets.length;
  const typical = new Float64Array(R);
  const held = new Float64Array(n);
  for (let b = 0; b < n; b++) {
    for (const line of sheet.debtSecurities) held[b] = (held[b] as number) + (state.sheet[b * L + line] as number);
    for (let r = 0; r < R; r++) typical[r] = (typical[r] as number) + (held[b] as number) * (model.securitiesBuckets[r]?.[b] as number);
  }
  const typicalTotal = typical.reduce((sum, value) => sum + value, 0);
  for (let b = 0; b < n; b++) {
    const total = held[b] as number;
    if (!(total > 0)) continue;
    let own = 0;
    for (let r = 0; r < R; r++) own += model.securitiesBuckets[r]?.[b] as number;
    for (let r = 0; r < R; r++) {
      // A bank whose filing dates none of its securities takes the industry's spread of maturities.
      const share = own > 0 ? (model.securitiesBuckets[r]?.[b] as number) / own : typicalTotal > 0 ? (typical[r] as number) / typicalTotal : 1 / R;
      state.securities[b * R + r] = total * share;
      state.securitiesYield[b * R + r] = model.securitiesYield[b] as number;
    }
    settle(state.securities, b * R, R, total);
    // What the bank's securities were worth beside their cost when it last reported.
    state.securitiesGain[b] = model.securitiesFacts.unrealizedGain[b] as number;
  }
  const bought = config.behavior.securities;
  for (let r = 0; r < R; r++) state.securitiesMarkYield[r] = Math.max(0, treasuryYield(rates, bought.reinvestAtMonths[r] as number) + bought.spread);
  return state;
}

/** Fills the months of results with a twelfth of the year each bank reported, and its assets at the start. */
function seedResults(model: IndustryModel, state: IndustryState): void {
  const { count: n, sheet, books, config } = model;
  const L = sheet.count;
  const R = RESULT_LINES.length;
  const yearly = (names: readonly string[]) => {
    const columns = names.map(model.column);
    return (b: number) => columns.reduce((total, values) => total + (values[b] as number), 0);
  };
  const income = yearly(config.income.interestIncome);
  const expense = yearly(config.income.interestExpense);
  const fees = yearly(config.income.noninterestIncome);
  const costs = yearly(config.income.noninterestExpense);
  const paid = yearly(config.income.dividends);
  const tax = model.column(config.income.taxes);
  const net = model.column(config.income.netIncome);
  const earning = [...books.map((book) => book.line), ...sheet.debtSecurities, ...sheet.otherEarningAssets];
  for (let b = 0; b < n; b++) {
    let assets = 0;
    for (let line = 0; line < L; line++) assets += (sheet.assetSign[line] as number) * (state.sheet[b * L + line] as number);
    let earningAssets = 0;
    for (const line of earning) earningAssets += state.sheet[b * L + line] as number;
    const month: Record<ResultLine, number> = {
      interestIncome: income(b) / RESULT_MONTHS,
      interestExpense: expense(b) / RESULT_MONTHS,
      provision: 0,
      noninterestIncome: fees(b) / RESULT_MONTHS,
      noninterestExpense: costs(b) / RESULT_MONTHS,
      incomeTax: (tax[b] as number) / RESULT_MONTHS,
      netIncome: (net[b] as number) / RESULT_MONTHS,
      // What it charged off over the year, at each book's reported rate.
      chargeOffs: books.reduce((total, book) => total + Math.max(0, book.chargeOff[b] as number) * Math.max(0, state.sheet[b * L + book.line] as number), 0) / RESULT_MONTHS,
      dividends: paid(b) / RESULT_MONTHS,
      assets,
      earningAssets,
    };
    for (let slot = 0; slot < RESULT_MONTHS; slot++) RESULT_LINES.forEach((id, r) => (state.results[(slot * n + b) * R + r] = month[id]));
  }
}

/** Why a saved industry cannot be played on this model, or null when it can. */
export function industryStateProblem(model: IndustryModel, state: IndustryState): string | null {
  if (invalidPlacements(model, state)) return 'the placement history of the save is not valid';
  if (state.matched && !validRights(model, state)) return 'the matched loan book is not valid';
  const { count: n, sheet, books, cohortTiers: tiers, buckets } = model;
  const R = model.securitiesBuckets.length;
  const loans = state.loans;
  if (!loans || loans.banks !== n || loans.products !== books.length || loans.tiers !== tiers || loans.buckets !== buckets) return 'this save was made with a different set of banks or loan books';
  const cells = n * books.length * tiers * buckets;
  const lengths: readonly (readonly [ArrayLike<number> | undefined, number])[] = [
    [state.sheet, n * sheet.count],
    [state.allowance, n * books.length],
    [state.securities, n * R],
    [state.securitiesYield, n * R],
    [state.securitiesGain, n],
    [state.securitiesMarkYield, R],
    [state.depositRate, n * sheet.deposits.length],
    [state.depositOffered, n * sheet.deposits.length],
    [state.uninsured, n],
    [state.depositShifted, model.shifts.length],
    [state.depositPremium, n],
    [state.loanPosture, n],
    [state.bookSpread, n * books.length],
    [state.allowanceRate, n * books.length],
    [state.loanGrowth, n],
    [state.depositGrowth, n],
    [state.cashYieldShare, n],
    [state.costBase, n * INDUSTRY_COST_PARTS.length],
    [state.costSize, n],
    [state.staffBase, n],
    [state.costPosture, n],
    [state.costIndex, COST_INDEX_SLOTS.length],
    [state.otherAssetYield, n],
    [state.borrowingRate, n],
    [state.results, RESULT_MONTHS * n * RESULT_LINES.length],
    [loans.balance, cells],
    [loans.coupon, cells],
    [loans.spread, cells],
    [loans.remTerm, cells],
    [loans.fresh, n * books.length * tiers],
    [state.tierMix, n * books.length * model.tiers],
    [state.late, n * books.length * LATE_SLOTS],
    [state.record, n * books.length],
    [state.peerRecord, model.peerGroups.length * books.length],
    [state.risk, n * books.length],
    [state.standards, n],
    [state.appetite, n],
    [state.startCycle, books.length],
    [state.referenceLoss, books.length],
    [state.bookChargeOffs, books.length],
    [state.runScore, n],
    [state.runEquity, n],
    [state.runEquityAllIn, n],
    [state.runMonths, n],
    [state.runSeverity, n],
    [state.runRate, n],
    [state.runFled, n],
    [state.emergency, n],
    [state.camels, n * RATING_SLOTS],
    [state.nextExam, n],
    [state.enforcement, n],
    [state.enforcementSince, n],
    [state.craRating, n],
    [state.craNext, n],
    [state.assessmentRate, n],
    [state.assessmentStart, n],
    [state.assessed, n],
    [state.assessmentPricing, n],
    [state.stepCovered, n],
    [state.stepStart, n],
    [state.stepBuilt, n],
    [state.stepYearly, n],
    [state.stepDue, n],
    [state.yearAssets, n * YEAR_ENDS],
    [state.fund, FUND_SLOTS.length],
    [state.closed, n],
    [state.marketed, n],
    [state.criticalMonths, n],
    [state.category, n],
    [state.windowMonths, n],
    [state.brokered, n],
    [state.specialBase, n],
    [state.special, SPECIAL_SLOTS.length],
    [state.satisfaction, n],
    [state.satisfactionIncidents, n],
    [state.satisfactionSeen, n],
    [state.marketingRate, n],
    [state.brand, n],
  ];
  if (lengths.some(([list, length]) => !list || list.length !== length)) return 'this save was made with a different set of banks or loan books';
  const { titledProperty: taken } = state;
  if (taken && !(taken.length > 0 && taken.length % n === 0 && taken.every((value) => Number.isSafeInteger(value) && value >= 0))) return 'the property the banks took on traded loans is not valid';
  if (!Number.isFinite(state.startStress) || !Number.isInteger(state.creditMonths) || state.creditMonths < 0) return 'the banks of the save are not valid';
  if (!Number.isFinite(state.depositReference)) return 'the banks of the save are not valid';
  if (!state.costIndex.every((value) => Number.isFinite(value)) || !((state.costIndex[COST_INDEX_AT.pay] as number) > 0) || !((state.costIndex[COST_INDEX_AT.prices] as number) > 0)) return 'the banks’ costs in the save are not valid';
  const quarter = (entry: FundQuarter) => entry !== null && typeof entry === 'object' && Number.isInteger(entry.month) && [entry.balance, entry.insured, entry.reserveRatio, entry.assessed, entry.income, entry.costs, entry.losses].every((value) => Number.isFinite(value));
  if (!Array.isArray(state.fundHistory) || !state.fundHistory.every(quarter) || !state.fund.every((value) => Number.isFinite(value))) return 'the deposit insurance fund of the save is not valid';
  const failed = (entry: FailedBank) => entry !== null && typeof entry === 'object' && Number.isInteger(entry.month) && Number.isInteger(entry.bank) && entry.bank >= 0 && entry.bank < n && Number.isInteger(entry.buyer) && entry.buyer >= -1 && entry.buyer < n && [entry.assets, entry.deposits, entry.uninsured, entry.cost, entry.payoffCost].every((value) => Number.isFinite(value));
  if (!Array.isArray(state.failures) || !state.failures.every(failed) || !state.special.every((value) => Number.isFinite(value))) return 'the failed banks of the save are not valid';
  if (!Number.isFinite(state.policyRate) || !Number.isInteger(state.resultsAt) || state.resultsAt < 0 || state.resultsAt >= RESULT_MONTHS) return 'the banks of the save are not valid';
  return null;
}

/**
 * Everything that must hold of every bank at every month end (CLAUDE.md §5.1, §5.3, §5.6): the
 * balance sheet ties, cohorts add up to their book, the allowance and the securities buckets add
 * up to their lines, and nothing that cannot be negative is.
 */
export function industryFailures(model: IndustryModel, state: IndustryState, limit = 5): string[] {
  if (invalidPlacements(model, state)) return ['Invalid bank placement'];
  if (state.matched && !validRights(model, state)) return ['Invalid matched loan book'];
  const { count: n, sheet, books, cohortTiers: T, buckets: K } = model;
  const L = sheet.count;
  const B = books.length;
  const R = model.securitiesBuckets.length;
  const failures: string[] = [];
  const name = (b: number) => model.banks[b]?.name ?? `bank ${b}`;
  const fail = (text: string) => {
    if (failures.length < limit) failures.push(text);
  };
  const { balance } = state.loans, titled = titledBooks(model, state);
  const { titledProperty: property } = state, months = property ? property.length / n : 0, oreo = sheet.columns.indexOf('otherRealEstate');
  for (let b = 0; b < n && failures.length < limit; b++) {
    let net = 0;
    for (let line = 0; line < L; line++) net += (sheet.sign[line] as number) * (state.sheet[b * L + line] as number);
    if (!(Math.abs(net) < TIE_TOLERANCE)) fail(`${name(b)}: assets differ from liabilities plus equity by $${net}`);

    let reserved = 0;
    for (let p = 0; p < B; p++) {
      let cohorts = 0;
      for (let i = (b * B + p) * T * K, end = i + T * K; i < end; i++) {
        const cell = balance[i] as number;
        if (cell < 0) fail(`${name(b)}: a ${books[p]?.id} cohort is $${cell}`);
        cohorts += cell;
      }
      const line = titled[b * B + p]?.ordinary ?? Number(state.sheet[b * L + (books[p]?.line ?? 0)]);
      if (!(Math.abs(cohorts - line) < TIE_TOLERANCE)) fail(`${name(b)}: ${books[p]?.id} cohorts add up to $${cohorts} and the book is $${line}`);
      reserved += state.allowance[b * B + p] as number;
    }
    const allowance = state.sheet[b * L + sheet.allowance] as number;
    if (!(Math.abs(reserved - allowance) < TIE_TOLERANCE)) fail(`${name(b)}: the allowance by book adds up to $${reserved} and the allowance is $${allowance}`);

    let debt = 0;
    for (const line of sheet.debtSecurities) debt += state.sheet[b * L + line] as number;
    let bucketed = 0;
    for (let r = 0; r < R; r++) {
      const bucket = state.securities[b * R + r] as number;
      if (bucket < 0) fail(`${name(b)}: a securities bucket is $${bucket}`);
      bucketed += bucket;
    }
    if (!(Math.abs(bucketed - debt) < TIE_TOLERANCE)) fail(`${name(b)}: securities by maturity add up to $${bucketed} and the securities lines to $${debt}`);

    for (const { line } of sheet.deposits) {
      const owed = state.sheet[b * L + line] as number;
      if (owed < 0) fail(`${name(b)}: ${sheet.columns[line]} is $${owed}`);
    }
    for (const line of [sheet.cash, sheet.plugBorrowing]) {
      const amount = state.sheet[b * L + line] as number;
      if (amount < 0) fail(`${name(b)}: ${sheet.columns[line]} is $${amount}`);
    }
    // Emergency borrowing is a part of the bank's borrowing line.
    const emergency = state.emergency[b] as number;
    if (emergency < 0 || emergency > (state.sheet[b * L + sheet.plugBorrowing] as number) + TIE_TOLERANCE) fail(`${name(b)}: emergency borrowing is $${emergency} of $${state.sheet[b * L + sheet.plugBorrowing]} borrowed`);
    if (property) {
      let taken = 0;
      for (let i = b * months; i < (b + 1) * months; i++) taken += property[i] as number;
      const line = oreo < 0 ? 0 : (state.sheet[b * L + oreo] as number);
      if (taken / 100 > line + TIE_TOLERANCE) fail(`${name(b)}: property taken on traded loans is $${taken / 100} of $${line} held`);
    }
    // A closed bank's books went to its buyer or its receiver: it holds nothing.
    if ((state.closed[b] as number) >= 0) {
      for (let line = 0; line < L; line++) if ((state.sheet[b * L + line] as number) !== 0) fail(`${name(b)} was closed and still carries $${state.sheet[b * L + line]} of ${sheet.columns[line]}`);
    }
  }
  return failures;
}

// Annual cohorts are filed in bank order. Only the last cohort can
// still be marketing. It must not be obscured by a completed record.
function invalidPlacements(model: IndustryModel, state: IndustryState) {
  const rows = state.placements;
  if (rows === undefined) return false;
  if (!Array.isArray(rows)) return true;
  let month = 0, bank = -1, pending = false;
  for (const p of rows) {
    if (!p || !Number.isInteger(p.bank) || p.bank < 0 || p.bank >= model.count ||
      !Number.isSafeInteger(p.filed) || p.filed <= 0 || p.filed % MONTHS_PER_YEAR ||
      p.filed < month || (p.filed === month && p.bank <= bank) ||
      !Number.isFinite(p.leverage) || !Number.isFinite(p.target) || p.target <= p.leverage ||
      !Number.isSafeInteger(p.requested) || p.requested <= 0 ||
      !Number.isSafeInteger(p.gross) || p.gross < 0 || p.gross > p.requested ||
      p.fee !== Math.round(p.gross * model.config.behavior.capital.placement.fee) ||
      !(p.dilution >= 0 && p.dilution < 1) || (p.gross === 0) !== (p.dilution === 0) ||
      !p.reason || typeof p.reason !== 'string') return true;
    if (pending && (p.closed !== null || p.filed !== month)) return true;
    if (p.closed === null) {
      if (p.gross || p.reason !== 'Marketing') return true;
      pending = true;
    } else if (!Number.isSafeInteger(p.closed) || p.closed < p.filed + MONTHS_PER_QUARTER ||
      p.closed % MONTHS_PER_QUARTER || (p.gross && p.closed !== p.filed + MONTHS_PER_QUARTER)) return true;
    month = p.filed;
    bank = p.bank;
  }
  return false;
}
