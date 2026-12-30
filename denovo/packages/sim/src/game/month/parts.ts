import type { LoanWork } from './loans';
import type {ProgramClose} from '../../businesses/baas';
import type {Replacement,ServiceWins} from '../../businesses/demand';
import type { ReturnSchedule } from '../../bank/tax';
/**
 * What the steps of a month share. `EngineParts` is fixed for the engine's life: the catalog and
 * the models built from the starting data. `MonthWork` belongs to one runner (the game's, or a
 * forecast's) and holds the working values of the month in progress: rebuilt every month, never
 * part of the state. Each area's steps are in a file of their own beside this one; `index.ts`
 * lays them out by phase.
 */
import type { IndustryAssessments } from '../../industry/assessments';
import type { IndustryCra } from '../../industry/cra';
import type { IndustrySupervision } from '../../industry/supervision';
import type { IndustryResolution } from '../../industry/resolution';
import type { IndustryMarketing } from '../../industry/marketing';
import type { MediaModel } from '../../markets/media';
import { createMarketingMonth, type MarketingMonth } from '../marketing';
import { createPremisesWork, type PremisesWork } from '../premises';
import type { BankConfig, Catalog } from '../../bank/catalog';
import { NO_CYCLE, type CycleEffects } from '../../bank/cycle';
import { createDepositPlan, createLoanPlan, type DepositPlan, type LoanPlan } from '../../bank/demand';
import type { SegmentTerms } from '../../bank/deposit-pricing';
import type { FeeEffects } from '../../bank/fees';
import type { FundingResult } from '../../bank/funding';
import { createClosings, type BankLoanParams, type Closings } from '../../bank/loan-book';
import type { PhaseId, PhaseStep } from '../../core/tick';
import type { Calendar } from '../../core/time';
import { createBookConditions, createDrivers, type BookConditions, type Drivers } from '../../credit/conditions';
import type { LossRates } from '../../credit/losses';
import type { IndustryModel } from '../../industry/model';
import type { createMatchedCredit } from '../../industry/matched-credit';
import type { FundingNeed, IndustryMonth } from '../../industry/month';
import type { MacroPath } from '../../macro/path';
import type { DepositClearing, LoanClearing } from '../../markets/clearing';
import type { LoanDemand } from '../../markets/loan-demand';
import type { IncomeAreas } from '../../markets/income-areas';
import type { MarketModel } from '../../markets/model';
import type { RegionalModel } from '../../regional/model';
import { createConditionsWork, type ConditionsWork } from '../credit';
import type { PlayerDecisions } from '../decisions';
import type { FranchiseModel } from '../franchise';
import { createPartnerLending, type PartnerLending } from '../programs';
import { noHold, type MonthHold } from '../enforcement';
import type { SegmentSatisfaction } from '../satisfaction';
import type { Close as ProfitClose } from '../../businesses/profit';
import type { Books } from '../../corporate/capital';
import type { Event } from '../../businesses/insurer-storms';
import type { Failed, ShockModel } from '../../shocks/disasters';
import type { GameState } from '../state';
import type { Purse } from '../../businesses/settle';

/** The steps one area adds to the month, by phase. */
export type MonthSteps = Partial<Record<PhaseId, PhaseStep<GameState, BankConfig>[]>>;

export interface EngineParts {
  readonly config: BankConfig;
  readonly catalog: Catalog;
  readonly calendar: Calendar;
  /** The regional economy's fixed parts; null when the engine was given no regional data. */
  readonly regional: RegionalModel | null;
  /** The other banks' fixed parts, and their month; null when the engine was given no starting data for them. */
  readonly industry: IndustryModel | null;
  readonly industryMonth: IndustryMonth | null;
  /** The credit of the loans the other banks trade; without it nothing is listed. */
  readonly matchedCredit?: ReturnType<typeof createMatchedCredit> | null;
  /** The county markets' fixed layout, and how they clear; null when the engine was given no market data, or no banks to put in them. */
  readonly markets: MarketModel | null;
  readonly depositClearing: DepositClearing | null;
  readonly loanClearing: LoanClearing | null;
  readonly fundingNeed: FundingNeed;
  /** The player's bank in the county markets. */
  readonly franchise: FranchiseModel | null;
  /** How lenders foreclose in each county's state. */
  readonly processes: Uint8Array | null;
  /** The other banks' examinations; null in a game without them. */
  readonly supervision: IndustrySupervision | null;
  /** The counties' incomes against their areas' (CRA); null where the market data carries none. */
  readonly incomeAreas: IncomeAreas | null;
  /** The other banks' evaluations under the Community Reinvestment Act; null in a game without them. */
  readonly industryCra: IndustryCra | null;
  /** By loan product: 1 where the lending test of the act counts it. */
  readonly craProducts: Uint8Array;
  /** The other banks' deposit insurance and size thresholds, and the Deposit Insurance Fund; null in a game without them. */
  readonly industryAssessments: IndustryAssessments | null;
  /** The other banks' failure and resolution; null in a game without them. */
  readonly industryResolution: IndustryResolution | null;
  /** The media markets marketing is bought in, and the other banks' budgets; null in a game without the county markets, or without the other banks. */
  readonly media: MediaModel | null;
  readonly industryMarketing: IndustryMarketing | null;
  /** The nation's storms, floods and fires; null in a game without the counties, or with none drawn. */
  readonly shocks?: ShockModel | null;
}

export interface MonthWork {
  /** What the bank has for its businesses' orders where a batch is tried as it is signed (`settle.ts`). */
  purse?: Purse;
  loans: LoanWork;
  clearPrograms?:(remaining:number)=>void;
  programs?:Map<number,ProgramClose>;
  profitReport?: ((close: ProfitClose) => void) | undefined;
  fiduciary?:Map<number,Replacement>;
  /** What the player's wealth and insurance desks won this month over what they lost (`ServiceWins`), for the other banks' businesses. */
  taken?: ServiceWins;
  bankReturn: ReturnSchedule | null;
  groupBooks: Books | null;
  parentReturn: ReturnSchedule | null;
  readonly loanPlan: LoanPlan;
  readonly depositPlan: DepositPlan;
  params: BankLoanParams | null;
  funding: FundingResult | null;
  cycle: CycleEffects;
  /** The credit model's month: what the bank's loans meet, and what each cohort is expected to lose. */
  readonly conditionsWork: ConditionsWork;
  lossRates: LossRates | null;
  /** Bank × deposit line: how the month's clearing moved each line; null in a month without clearing. */
  depositFactors: Float64Array | null;
  /** Bank × book: what the month's clearing has each bank lend; null in a month without clearing. */
  loanOriginations: Float64Array | null;
  readonly segmentRates: Float64Array;
  /** Segment × kind of account: where each segment's new money goes this month, as rates have moved it; and what the bank's pricing and customers add to each segment in the clearing. */
  readonly depositLines: Float64Array;
  readonly segmentTerms: SegmentTerms[];
  /** When set, the economy follows this path instead of being simulated. */
  driven: MacroPath | null;
  /** True where depositors' runs are drawn even while the economy follows a path: a stress test of runs asks for it, a replay of the banks' past does not. */
  drivenRuns: boolean;
  /** True where the other banks are closed and resolved while the economy follows a path: the severe recession asks for it, the backtests of the banks' past do not. */
  drivenFailures: boolean;
  /** How far the policy rate moved this month. */
  policyMove: number;
  /** What was lent overnight and called back this month to pay for securities, cents. */
  calledBack: number;
  /** The month's approvals as they close, after the pipeline. */
  readonly closing: Closings;
  /** What the bank's partners send this month. */
  readonly partnerWork: PartnerLending;
  /** Each cohort's prepayment this month. */
  speeds: Float64Array;
  /** The other banks' credit: the nation's conditions as their model reads them, the area each bank's head office is in, and its draws. */
  readonly bankConditions: BookConditions | null;
  readonly bankDrivers: Drivers | null;
  readonly bankArea: Int32Array | null;
  readonly bankAreaFactor: Float64Array | null;
  readonly marketIds: readonly string[];
  loanDemand: LoanDemand | null;
  /** By hedged item: what there was to hedge as the month opened, cents; null in a month with no hedge to strike. */
  hedgeable: number[] | null;
  /** How the month holds the bank's growth (enforcement, prompt corrective action, the de novo plan): set by the regulatory calendar, spent as the month raises and lends. */
  readonly hold: MonthHold;
  /** The loan officers' commission on what the bank's own lenders closed this month, cents: set as the month lends, paid with its costs. */
  commission: number;
  /** By loan product: what the bank's own lenders closed this month as far as it had the money, cents (its customers' new loans). */
  readonly ownClosed: Float64Array;
  /** What the month's fee schedules and features do to each segment (`feeEffects`), and what the bank's satisfaction does (`segmentSatisfaction`): set as the markets clear, read by them and at the month's end. */
  fees: FeeEffects | null;
  satisfied: SegmentSatisfaction | null;
  /** The month's marketing (`game/marketing.ts`): what is spent and where, the customers it wins and what they bring, set as the markets are sized. */
  readonly marketing: MarketingMonth;
  /** What the month's office actions hand the markets (`game/premises.ts`): the customers of offices closed or moved who leave, and the deposits of branches sold, to their buyers. Set as decisions are locked. */
  readonly premises: PremisesWork;
  /** What strikes the nation this month: one list for every reader. Null where nothing is drawn (a projection, a given economy, no counties). */
  storms: Event[] | null;
  /** What the month's storms cost the bank's offices, cents: posted with its operational losses. */
  stormLoss: number;
  /** The outside companies that failed this month. */
  suppliers: readonly Failed[];
}

export function createMonthWork(parts: EngineParts): MonthWork {
  const { catalog, industry, regional, markets, franchise } = parts;
  return {
    loans: {}, bankReturn: null, parentReturn: null, groupBooks: null,
    loanPlan: createLoanPlan(catalog),
    depositPlan: createDepositPlan(catalog),
    params: null,
    funding: null,
    cycle: NO_CYCLE,
    conditionsWork: createConditionsWork(catalog),
    lossRates: null,
    depositFactors: null,
    loanOriginations: null,
    segmentRates: new Float64Array(franchise ? franchise.segments.length : 0),
    depositLines: Float64Array.from(catalog.segmentLines),
    segmentTerms: [],
    driven: null,
    drivenRuns: false,
    drivenFailures: false,
    policyMove: 0,
    calledBack: 0,
    closing: createClosings(catalog),
    partnerWork: createPartnerLending(catalog),
    speeds: new Float64Array(0),
    bankConditions: industry ? createBookConditions(industry.credit) : null,
    bankDrivers: industry ? createDrivers(industry.credit) : null,
    bankArea: industry && regional ? Int32Array.from(industry.banks, (bank) => regional.areaOf[bank.hqCounty] ?? -1) : null,
    bankAreaFactor: industry ? new Float64Array(industry.count) : null,
    marketIds: markets ? markets.loanMarkets.map((market) => market.id) : [],
    loanDemand: null,
    hedgeable: null,
    hold: noHold(),
    commission: 0,
    ownClosed: new Float64Array(catalog.loans.length),
    fees: null,
    satisfied: null,
    marketing: createMarketingMonth(),
    premises: createPremisesWork(),
    storms: null,
    stormLoss: 0,
    suppliers: [],
  };
}

/** The decisions the month runs on: locked in its first phase. */
export function decisionsOf(state: GameState): PlayerDecisions {
  if (!state.decisions) throw new Error('decisions are locked before any other phase');
  return state.decisions;
}

/** The agents stream: the entity of a bank's draws on what it starts in a January. Under it stand the banks themselves, whose credit draws are by their own number. */
export const INDUSTRY_STARTS = 1_000_000;
/** The survey's own generator each month: its draws do not shift the economy's. */
export const SURVEY = 1;
/** Entities of the credit stream: the factors the nation's lenders share, and the areas' own. */
export const CREDIT_NATION = 0;
export const CREDIT_AREAS = 1;
/** The same stream's draws for the loans kept one by one: the loans made, what the month does to each, and what comes of asking a borrower for more. */
export const MATERIAL_LOANS = 2;
export const MATERIAL_MONTH = 3;
export const MATERIAL_ACTIONS = 4;
/** The sales of the properties held one by one. */
export const PROPERTY_SALES = 5;
/** Partners' offers, parts of loans on offer, and what looking into a loan finds; then one generator for each program's month, and one for what the bank sees of it. */
export const PARTNER_OFFERS = 6;
export const PARTICIPATION_OFFERS = 7;
export const PARTICIPATION_BUYS = 8;
export const RESPONDENTS = 9;
export const ABL = 11;
export const NDFI = 12;
export const WAREHOUSE = 10;
/** Capital markets desks: what investors order of the month's issues, and who asks about the next month's (13 to 17 follow `NDFI`). */
export const ORDER_BOOK = 18;
export const MANDATES = 19;
/** The same two draws for the investment bank (catalog 32): a municipal desk hears the same clients whether or not there is one. */
export const BANK_ORDERS = 20;
export const BANK_MANDATES = 21;
/** Whether an issuer whose securities a capital markets desk still holds fails. */
export const ISSUER_FAILURES = 22;
/** Community development (catalog 37): which funds and banks ask about the next month, and whether those that hold a desk's money fail. */
export const COMMUNITY_OFFERS = 23;
export const COMMUNITY_FAILURES = 24;
/** Which of the loans kept one by one fall behind in a month a storm struck their county, and which of those are in trouble. */
export const STRUCK_LOANS = 25;
/**
 * Entities 3 to 7 of the events stream: the claims of an insurer's month, how far its first estimate of them
 * misses, whether a reinsurer fails, whether a hired team's old company keeps their customers, and how far
 * the first estimate of a storm misses. What happens itself is the disasters stream's.
 */
export const INSURED_CLAIMS = 3;
export const INSURER_ESTIMATES = 4;
export const REINSURER_FAILURE = 5;
export const INSURER_DISPUTE = 6;
export const STORM_ESTIMATES = 7;
/** Entities 13 to 15 of the same stream: which of a title company's closings went wrong, what each cost, and other states' answers to its license applications. */
export const TITLE_ERRORS = 13;
export const TITLE_LOSSES = 14;
export const TITLE_LICENSES = 15;
/** The one entity of the disasters stream: the storms, floods and fires of a month, drawn once for the nation. */
export const DISASTERS = 0;
// Outside companies that may fail draw on the events stream too, each at an entity made of its name, from 2^31 up (`shocks/suppliers.ts`): no small number is ever one of theirs.
/** A processor for other banks (catalog 40), on the events stream: who asks for bids, conversions that slip, outages of its own, what its clients do and which pay late. */
export const SERVICE_REQUESTS = 8;
export const CONVERSIONS = 9;
export const SERVICE_OUTAGES = 10;
export const SERVICE_CLIENTS = 11;
export const LATE_CLIENTS = 12;
export const PARTNER_MONTH = 10_000;
export const PARTNER_RECORD = 20_000_000;
