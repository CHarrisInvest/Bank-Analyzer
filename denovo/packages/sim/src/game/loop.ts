import {submitSwaps,swapsToday} from '../businesses/swaps';
import {servicesConflict,submitDataServices} from '../businesses/data-services';
import {registerDataServices} from '../businesses/data-services-economics';
import { buildShockModel, shocksIn } from '../shocks/disasters';
import { incomeSwings, leavingSwings } from '../shocks/effects';
import { shocksView, type ShocksView } from '../shocks/selectors';
import {submitUnderwriting} from '../businesses/capital-markets';
import {coverOffers,submitInsurer} from '../businesses/insurer';
import {nearOf} from '../businesses/insurer-storms';
import {submitCommunity} from '../businesses/community';
import {submitTitleCompany,undoes,undoneOrder} from '../businesses/title-company';
import {registerTitleCompanies} from '../businesses/catalog';
import {submitSyndications} from '../businesses/syndications';
import {submitTrust} from '../businesses/securitization';
import {submitLease} from '../businesses/equipment';
import {editTreasury} from '../businesses/treasury';
import {boxOffices,type BoxOffice} from '../businesses/treasury-view';
import {submitSba} from '../businesses/sba';
import {registerCommunity,registerInsurers,registerUnderwriters,registerSyndications,registerSwaps,registerTrustPools,registerMerchants,registerPrograms,registerNdfi,registerAbl,registerWarehouse,registerCorrespondent,registerEquipment,registerMortgages,registerServicing,registerAgency,registerTrust,registerWealth} from "../businesses/catalog";
import {submitServicing} from '../businesses/servicing';
import {submitMortgage} from '../businesses/mortgage';
import {profitability,type ProfitRequest} from '../businesses/health';
import {submitAllocation, allocate, type Close as ProfitClose} from '../businesses/profit';
import {countyPools,type CountyPool} from '../businesses/demand';
import { payIn, type PayIn } from '../businesses/pay-in';
import { groupMoney, type GroupMoney } from '../businesses/group-money';
import { launchAhead, openingMoney, type LaunchAhead, type OpeningMoney } from '../businesses/launch-ahead';
import {editServices} from "../businesses/service";
import { entityStatements } from '../corporate/reporting';
import { openPeriod, periodRecord } from '../accounting/ledger';
import { leafOf } from '../accounting/coa';
import { incomeTotals } from '../accounting/selectors';
import { compactEntities, eliminate } from '../businesses/books';
import { fundingProposal, purseOf, submitEntities, type Purse } from '../businesses/settle';
import { handOver } from '../businesses/who-decides';
import { asKnown } from '../businesses/insurer-policies';
import { renewedInVain, undone } from '../businesses/intake';
import { keep } from './kept';
import { signedOrders, withdraw, type OrderRef, type SignedOrder } from '../businesses/withdraw';
import { businessProblem, compactBusinesses } from '../businesses/validation';
import { refused } from '../businesses/refusals';
import { businessView, projectedBusinesses } from '../businesses/selectors';
import { submitBusiness } from '../businesses/lifecycle';
import { profile } from '../businesses/powers';
import { addonTrees, type AddonTrees } from '../businesses/addon-trees';
import { partnerships, type PartnershipsView } from '../businesses/partnerships';
import { breakEvens, type BreakEvenRow } from '../businesses/break-even';
import { businessHealth, type HealthView } from '../businesses/business-health';
import { performance, type PerformanceGap, type PerformanceRequest, type PerformanceSpan, type PerformanceView } from '../businesses/performance';
import { familyTeam, familyView, type FamilyTeam, type FamilyView } from '../businesses/family-views';
import { barOf, changeTerms, termsAfter, deskTerms, lineResults, ordersOpen, type DeskTerms, type LineResult, type OrdersOpen, type TermsChange, type TermsPlan } from '../businesses/desk-terms';
import { launchReview, lineCatalog, type LaunchReview, type LineCatalog } from '../businesses/line-catalog';
import { lineStudies, type WayStudy } from '../businesses/line-studies';
import { lineRules, type LineRules } from '../businesses/line-rules';
import { launchProposal, type LaunchProposal } from '../businesses/proposed-terms';
import { investorView, compactTrading, projectedTrading } from '../corporate/trading';
import { disclose } from '../corporate/expectations';
import {capitalPoint,pathSummary,alternatives} from '../corporate/planning';
import { commonProblem } from '../corporate/common-validation';
import { commonView, commonPrices, accessReason, compactCommon, perShare,requestCommon } from '../corporate/common';
import { compareCommon } from '../corporate/earn-back';
import { valuationProblem } from '../corporate/valuation-validation';
import { compactValuation, snapshot, valuationView } from '../corporate/valuation';
import {offered} from '../corporate/bank-notes';
import {financeProblem} from '../corporate/instrument-validation';
import type { BusinessTerms, InsurerCover, Issue } from '@denovo/config';
import { authorize, financeView, projectedFinance } from '../corporate/instruments';
import {compactFinance, quote} from '../corporate/terms';
import { ratingProblem } from '../corporate/rating-validation';
import { newCoverage, measureIndustry, publishIndustry } from '../industry/ratings';
import { environment } from '../corporate/ratings';
import { compactRatings, ratingView, requestRating, projection as ratingProjection } from '../corporate/ratings';
import { distributionProblem } from '../corporate/distribution-validation';
import { instruct } from '../corporate/dividends';
import { compactDistributions, distributionView, projectedDistributions } from '../corporate/distribution-views';
import { governanceProblem, compactBoard } from '../governance/validation';
import { boardPackage, projectedBoard } from '../governance/selectors';
import { submitBoard } from '../governance/consent';
/**
 * The engine: the game's models built from the config and the starting data, and what a host may
 * ask of a game (a month, a run of months, a forecast, a save, the screens' read models). The
 * month's own steps are in `month/`, an area to a file; a setting is declared in `decisions/`.
 */
import { releaseBenefit, reportingMonth, type ReportingMonth } from './reporting';
import type { OfficeKind } from '@denovo/config';
import { fundingRatio, stepAutomation, type PolicySignals } from '../agents/assemble';
import { policySignals } from './policy';
import { cashBalance, checkBank } from '../bank/bank';
import { statements, type ReportRequest } from '../corporate/reporting';
import { organizationProblem } from '../corporate/validation';
import { organizationView, projectedOrganization } from '../corporate/selectors';
import { buildCatalog, type BankConfig, type Catalog } from '../bank/catalog';
import { approvalsAllowed, leadBanks, type LeadBanks } from './programs';
import { loanSalesView, type LoanSalesView } from './sales-views';
import { depositsView, type DepositsView } from './deposit-views';
import { wholesaleView, type WholesaleView } from './wholesale-views';
import { fundingView, type FundingView } from './funding-views';
import type { SecurityOrder } from './decisions/securities';
import { securityQueueView, type SecurityQueueView } from './securities-orders';
import { securitiesView, type SecuritiesView } from './securities-views';
import { rateRiskView, withDynamicIncome, type RateRiskView } from './rate-risk-views';
import { homeLoanBankOpen } from '../bank/borrowing';
import { heldToMaturityOpen } from '../bank/securities-book';
import { closeHedge, hedgingOpen, markHedges, openHedge } from '../bank/hedges';
import { hedgesView, withHedgeOrders, type HedgesView } from './hedge-views';
import { capitalView, type CapitalView } from './capital-views';
import { supervisionView, type SupervisionView } from './supervision';
import { complianceView, type ComplianceView } from './compliance-views';
import { createIndustrySupervision, industryEnforcement } from '../industry/supervision';
import { runsView, type RunsView } from './run-views';
import type { HedgeOrder } from './decisions';
import { fundingStandingOf } from './sales';
import { cblrBars } from '../bank/capital';
import { companyCreditFailures } from '../businesses/held-apart';
import { cashSourceFailures } from '../corporate/cash-sources';
import { lossFailures } from './reporting';
import { brokeredAllowed } from '../bank/wholesale';
import { loanMarketView, type LoanMarketView } from './loan-results';
import { participationsView, programsView, type ParticipationsView, type ProgramsView } from './programs-views';
import { creditQualityView, vintagesView, type CreditQualityView, type VintagesView } from './credit-views';
import { lendingView, type LendingView } from './lending-views';
import { staffView, type StaffView } from './staffing';
import { operationsView, type OperationsView } from './operations';
import { technologyView, type TechnologyView } from './technology';
import { incidentsView, type IncidentsView } from './incidents';
import { customersView, type CustomersView } from './customers';
import { satisfactionView, type SatisfactionView } from './satisfaction';
import { materialLoansView, type MaterialLoansView } from './material-views';
import { countyProcesses, workoutsView, type WorkoutsView } from './workouts';
import type { Invariant } from '../core/invariants';
import { createCalendar, MONTHS_PER_QUARTER, MONTHS_PER_YEAR, type Calendar } from '../core/time';
import { createTickRunner, type PhaseTiming, type TickMode } from '../core/tick';
import type { SaveIdentity } from '@denovo/data-schema';
import { saveIdentity } from '../save/identity';
import { decodeSave, encodeSave, gameProblem, stateHash } from '../save/save';
import { autoAdvance, comesToWait, type AdvanceRequest, type MonthOutcome, type StopCondition } from './advance';
import { applyPatch, startFromLastDecided, type DecisionPatch, type ValidationResult } from './decisions';
import { type MacroPath } from '../macro/path';
import { fanPath, scenarioPath, type Scenario } from '../macro/scenarios';
import { parseSeed } from '../core/rng';
import { monthIndex } from '../core/ids';
import { buildIndustryModel, industryCreditParts, type IndustryModel } from '../industry/model';
import { propertySale } from '../industry/loan-market';
import { createIndustryMonth, depositAnchors, type IndustryAccrual } from '../industry/month';
import { industryFailures } from '../industry/state';
import { businessFailures, industryBusinessesView, type IndustryBusinessesView } from '../industry/businesses';
import { createDepositClearing, createLoanClearing, scoutCounty, surveyLags, surveysAhead } from '../markets/clearing';
import { buildMediaModel } from '../markets/media';
import { createIndustryMarketing, peerMarketing } from '../industry/marketing';
import { marketingView, openingPrices, type MarketingParts, type MarketingView } from './marketing';
import { totalAssets } from '../bank/measures';
import { DEPOSIT_MARKET, DM } from '../markets/guest';
import { networkView, officeLimits, officeQuote, type NetworkView, type OfficeQuote } from './network';
import { buildFranchiseModel, segmentLags } from './franchise';
import { buildMarketModel, type MarketModel } from '../markets/model';
import { marketFailures } from '../markets/state';
import { buildRegionalModel, type RegionalModel } from '../regional/model';
import { GROWTH_AT } from '../regional/state';
import { monthSteps } from './month';
import { advanceLoanMonth } from './loan-attempt';
import { createMatchedCredit } from '../industry/matched-credit';
import { followedProblem } from '../industry/followed-parts';
import { loanOrderIssue } from './loan-sales';
import { canTrade, hasLoanDesk, hasLoanOrders, loanPlans, type PublishLoans } from './month/loans';
import { createMonthWork, type EngineParts } from './month/parts';
import { buildPlan, businessPlanView, planCoverage, type BusinessPlanView } from './plan';
import { enforcementView, restrictionsOf, type EnforcementView } from './enforcement';
import { craProducts, craView, type CraView } from './cra';
import { createIndustryAssessments } from '../industry/assessments';
import { createIndustryCra } from '../industry/cra';
import { createIndustryResolution } from '../industry/resolution';
import { industryCostsView, type IndustryCostsView } from '../industry/costs';
import { failuresView, postMortemView, type FailuresView, type PostMortemView } from './failure-views';
import type { IndustryState } from '../industry/state';
import { insuranceView, type InsuranceView } from './assessments';
import { thresholdsView, type ThresholdsView } from './thresholds';
import { priceLevel, supervisedPrograms } from './compliance';
import { applicationBusy, applicationsView, filingStanding, waiverHeld, type ApplicationsView } from './applications';
import { buildIncomeAreas } from '../markets/income-areas';
import { newGameState, type Alert, type ChangeEntry, type EngineAssets, type GameState, type MonthSummary, type NewGameSetup } from './state';

export interface TurnResult extends MonthOutcome {
  readonly alerts: readonly Alert[];
  readonly changes: readonly ChangeEntry[];
  readonly summary: MonthSummary;
  readonly timings: readonly PhaseTiming[];
}

export interface AdvanceRecap {
  readonly turns: readonly TurnResult[];
  readonly stoppedBy: StopCondition | 'removal' | 'failure' | null;
  /** The month end before the run (null at the start of a game) and the last one in it. */
  readonly start: MonthSummary | null;
  readonly end: MonthSummary;
  readonly alerts: number;
  /** Changes made by policies and department heads during the run. */
  readonly automatedChanges: number;
}

export interface ForecastRequest {
  readonly months: number;
  /** The economy to run on. Left out: the consensus. */
  readonly scenario?: Scenario;
}

export interface ForecastOutcome {
  readonly requestedMonths: number;
  /** Includes the closing month. A full horizon alone does not imply survival. */
  readonly simulatedMonths: number;
  /** Absolute game month, inclusive. Null means the bank survived this horizon. */
  readonly failure: Readonly<NonNullable<GameState['failure']>> | null;
}

interface Projection extends ForecastOutcome {
  readonly months: readonly MonthSummary[];
}

export interface Forecast extends Projection {
  readonly organization: readonly ReturnType<typeof projectedOrganization>[];
  readonly trading?: readonly ReturnType<typeof projectedTrading>[];
  readonly common?: readonly ReturnType<typeof perShare>[];
  readonly valuation?: readonly ReturnType<typeof snapshot>[];
  readonly instruments?: readonly ReturnType<typeof projectedFinance>[];
  readonly ratings: readonly ReturnType<typeof ratingProjection>[];
  readonly distributions: readonly ReturnType<typeof projectedDistributions>[];
  readonly businesses: readonly ReturnType<typeof projectedBusinesses>[];
  readonly profitability: readonly ReturnType<typeof allocate>[];
  readonly governance: readonly ReturnType<typeof projectedBoard>[];
  /** Closed ledger detail, in the same order as months. Kept outside game and save state. */
  readonly reports: readonly ReportingMonth[];
  readonly economy: MacroPath | null;
}

/** A shorter window of the same path cannot inherit a later closure. */
export function outcomeThrough(path: ForecastOutcome, months = path.requestedMonths): ForecastOutcome {
  if (!Number.isInteger(months) || months < 1 || months > path.requestedMonths) throw new RangeError('invalid comparison horizon');
  return { requestedMonths: months, simulatedMonths: Math.min(months, path.simulatedMonths), failure: path.simulatedMonths <= months ? path.failure : null };
}

/** Bands condition on survival through each month end. Empty bands have no value. */
export interface Fan {
  readonly survivors: readonly number[];
  /** One record for every closed path, in draw order. */
  readonly failures: readonly NonNullable<ForecastOutcome['failure']>[];
  readonly paths: number;
  readonly months: readonly number[];
  readonly figures: Readonly<Record<FanFigure, { readonly p10: readonly (number | null)[]; readonly p50: readonly (number | null)[]; readonly p90: readonly (number | null)[] }>>;
  /** Share of the paths on which the bank is closed within the months. */
  readonly shareClosed: number;
}

export const FAN_FIGURES = ['netIncome', 'cumulativeNetIncome', 'netInterestIncome', 'provision', 'totalAssets', 'loans', 'deposits', 'equity', 'leverageRatio'] as const;
export type FanFigure = (typeof FAN_FIGURES)[number];

export interface EngineOptions {
  /** Calibration only. Receives no simulation references and is absent in a forecast. */
  /** Accepted AI loan entries in integer cents, detached from the panel. */
  readonly observeLoanJournal?: PublishLoans;
  readonly observeIndustry?: (line: IndustryAccrual) => void;
  /** Assert every invariant at each month end: on in dev and test builds. */
  readonly checkInvariants: boolean;
  readonly clock?: () => number;
  /**
   * The starting data. With it, new games have a simulated economy; without it their rates are
   * frozen at the ones they are given.
   */
  readonly assets?: EngineAssets;
}

/** One business in the coming month, as a patch would leave it (`Engine.monthAhead`). */
export interface MonthAhead {
  readonly why: string | null;
  readonly month: ReturnType<typeof projectedBusinesses>[number] | null;
}
export interface Engine {
  readonly catalog: Catalog;
  readonly calendar: Calendar;
  /** The regional economy's fixed parts; null when the engine was given no regional data. */
  readonly regional: RegionalModel | null;
  /** The other banks' fixed parts; null when the engine was given no starting data for them. */
  readonly industry: IndustryModel | null;
  /** The county markets' fixed layout; null when the engine was given no market data, or no banks to put in them. */
  readonly markets: MarketModel | null;
  newGame(setup: NewGameSetup, onApproval?: (path: ForecastOutcome) => void): GameState;
  /** Changes the player's settings for the coming month. Nothing changes unless the whole patch is valid. */
  submitDecisions(state: GameState, patch: DecisionPatch, onApproval?: (path: ForecastOutcome) => void): ValidationResult;
  /** The orders for the businesses, the group's money and its way of sharing overhead that are signed for the month about to be played, and why any of them cannot be withdrawn. */
  signedOrders(state: GameState): readonly SignedOrder[];
  /** Takes back one of them: the game is then as if it had never been signed. Refused, with the order to withdraw first where one stands on it, and nothing changes. */
  withdraw(state: GameState, order: OrderRef): WithdrawResult;
  advanceMonth(state: GameState): TurnResult;
  /** `waits` names what waits for the player's answer as a game stands, for the stop `businessAnswer`; it is read only where that stop is chosen, and changes nothing of the game. */
  advance(state: GameState, request: AdvanceRequest, waits?: (state: GameState) => readonly string[]): AdvanceRecap;
  /** The consensus forecast's months: `forecast` with the consensus, for callers that want only the bank's figures. */
  project(state: GameState, months: number): readonly MonthSummary[];
  /** Runs a copy of the game forward on a scenario's economy with today's settings; the game itself is untouched. */
  forecast(state: GameState, request: ForecastRequest): Forecast;
  /**
   * A copy of the game holding only what a forecast needs, to hand to another engine (a worker)
   * that forecasts from it: no counties, other banks or markets, and what the bank would face in
   * any county it has queued an office in and not yet entered.
   */
  forecastState(state: GameState): GameState;
  /** Runs a copy of the game forward on many random economies. */
  fan(state: GameState, months: number): Fan;
  /**
   * For test harnesses only, never the game: plays the real month loop, invariants and all, with
   * the economy made to follow `path` instead of being simulated (22_calibration_and_validation.md §3).
   * Nothing is drawn for the banks' credit, nor for their depositors unless `runs` asks for it: a
   * replay of the banks' own past has no runs in it, a stress test of runs does.
   */
  playAlong(state: GameState, path: MacroPath, months: number, options?: { readonly runs?: boolean; readonly failures?: boolean }): TurnResult[];
  /** A save file of the game as it stands; `savedAt` is the host's timestamp for the save list. */
  identity(): SaveIdentity;
  /** Private, reduced transport between the live and projection workers. */
  forecastPacket(state: GameState): Uint8Array;
  loadForecast(bytes: Uint8Array): GameState;
  save(state: GameState, savedAt?: string | null): Uint8Array;
  /** Why a save of the game as it stands would not open again, or null: asked before one is written over the last that does. */
  saveProblem(state: GameState): string | null;
  /** Opens a save file; throws `SaveError` if it cannot be opened. */
  load(bytes: Uint8Array): GameState;
  /** Fingerprint of the whole state: equal for two games exactly when they are identical. */
  hash(state: GameState): string;
  /** Lending > Credit quality: what the bank's loans are losing, what the credit model expects of them, and why. */
  creditQuality(state: GameState): CreditQualityView;
  /** Lending > Portfolio and vintages: each product's loans by credit tier and by the quarter they were made, with each vintage's losses through its life. */
  vintages(state: GameState): VintagesView;
  /** The origination funnel for Lending > Pricing and standards, Tier allocation and Pipeline. */
  lending(state: GameState): LendingView;
  /** Lending > Material loans: the loans kept one by one. */
  materialLoans(state: GameState): MaterialLoansView;
  /** Operations > Staffing: the people each function's work calls for and has, the lenders by kind of loan, and what they are paid. */
  staff(state: GameState): StaffView;
  /** Premises, vendors and the back office: what each part of what the bank runs on costs, its head office, platforms and back-office functions (13 §3, §4, §6). */
  operations(state: GameState): OperationsView;
  /** Customers: each kind's count, what they hold, products each, the primary share, won, lost and sold, what relationships do, and each customer's value; by county beside the other banks' (11 §1). */
  customers(state: GameState): CustomersView;
  /** Customers > Satisfaction: the retail and commercial scores, their targets, what each driver adds, their last year, what they do to customers, a run's severity and complaints (11 §2). */
  satisfaction(state: GameState): SatisfactionView;
  /** Marketing: the budget and where it goes, each channel's spend, working spend, fatigue and price in the bank's focus, the customers each target won and what they cost (true, as observed by last touch, at the margin), what they are worth and the months to pay back, brand by county, media market and nation, retention, and the compliance overlay. */
  marketing(state: GameState): MarketingView;
  /** Operations > Technology and systems: each platform's tier, age and any conversion, the upgrades ordered and live, and what they do (13 §4). */
  technology(state: GameState): TechnologyView;
  /** Network: each office, how it is had and what it earns and costs after transfer pricing, the offices under way and gone, and the books of the bank's premises (05 §9, 13 §7); null for a bank that is not in the county markets. */
  network(state: GameState): NetworkView | null;
  /** The planner: what opening an office of a kind in a county would take, each way of having it compared, and where a branch would break even (13 §7.1, §7.2); null for a bank that is not in the county markets. */
  officeQuote(state: GameState, county: number, kind: OfficeKind): OfficeQuote | null;
  /** Operations > Incidents: the base operational losses, each kind of incident's odds and those met, and what examiners read of staffing and the back office (13 §9). */
  incidents(state: GameState): IncidentsView;
  /** Economy > Disasters: what storms, floods and fires struck the nation in the last month and the bank's counties over the last three years, the money they bring and take, and what is borrowed to rebuild (04 §5). */
  shocks(state: GameState): ShocksView;
  /** Lending > Workouts and OREO: loans in foreclosure and on modified terms, the property the bank holds, and how each is worked out. */
  workouts(state: GameState): WorkoutsView;
  /** What the policies of lending and credit would read if the coming month were decided now (26 §10). */
  policySignals(state: GameState): PolicySignals;
  /** Lending > Loan sales: mortgages made for sale, and sales out of the portfolio. */
  loanSales(state: GameState): LoanSalesView;
  /** Deposits > Composition and segments, and Fees: whose the bank's deposits are, what of them is uninsured, and what its accounts and cards earn. */
  deposits(state: GameState): DepositsView;
  /** Treasury > Funding, the deposits raised there: brokered and listing-service certificates, public funds and their collateral, reciprocal deposits. */
  wholesale(state: GameState): WholesaleView;
  /** Treasury > Funding and Contingency plan, and Bank > Liquidity: what the bank borrows and against what, its waterfall step by step, and the measures and limits of its liquidity. */
  funding(state: GameState): FundingView;
  /** Treasury > Securities and the trade ticket: the holdings lot by lot and class by class, what a new issue yields, the investment policy, and capital all in. */
  securities(state: GameState): SecuritiesView;
  /** The trade ticket: what each of `orders` would do, filled today one after another by the rule the month fills them by. */
  securityQueue(state: GameState, orders: readonly SecurityOrder[]): SecurityQueueView;
  /**
   * Treasury > Interest-rate risk and the ALCO summary: the gap report, net interest income and the economic value of equity under each shock to rates, the board's limits, and what the bank assumes of its deposits without a term.
   * With `dynamic`, net interest income is also taken from a forecast on the consensus and on each scenario's economy: a forecast for each, so many times the work.
   * With `orders`, everything is measured as it would stand had those hedges been struck or closed today (09 §6): what a hedge would do, before it is ordered.
   */
  rateRisk(state: GameState, options?: { readonly dynamic?: boolean; readonly orders?: readonly HedgeOrder[] }): RateRiskView;
  /** Treasury > Hedges: the swaps, caps and floors the bank holds and what each is worth, what a new one would cost, what there is to hedge, the cash its dealer holds, and the mortgages sold forward. */
  hedges(state: GameState): HedgesView;
  /** Bank > Liquidity (run risk) and the Industry screens: the bank's run score and what it is made of, what a run could reach and the one under way, the alarm among depositors everywhere, the emergency facility, and the other banks being run on. */
  runs(state: GameState): RunsView;
  /** Lending > Programs: approvals for guaranteed lending, and the partners who send loans. */
  programs(state: GameState): ProgramsView;
  /** Lending > Participations: parts of loans sold to other banks, and parts of theirs on offer and bought. */
  participations(state: GameState): ParticipationsView;
  /** The loan market: what is on offer, what became of each order the bank signed and why, the loans it holds and has sold by title, and what the banks traded. Null without the other banks. */
  loanMarket(state: GameState): LoanMarketView | null;
  /** Risk > Exams and findings: the bank's ratings, its exam cycle and reports, what an exam today would make of it, and the problem banks. */
  supervision(state: GameState): SupervisionView;
  /** Risk > Compliance programs and Concentrations: each program's posture, standing, cost and odds of a finding; lending through partners against what third-party risk oversees; the guidance on commercial real estate; property held past the limit; the allowance and capital all in as examiners read them; civil money penalties. */
  compliance(state: GameState): ComplianceView;
  /** Risk > Regulatory status and Exams and findings, and Industry: the enforcement action in force and its history, the problem bank list, what holds the bank's growth and bars new activities (prompt corrective action, an action, its business plan), and the other banks' actions made public. */
  enforcement(state: GameState): EnforcementView;
  /** New game > the business plan, and Home: the de novo business plan the regulator approved, quarter by quarter beside the bank's own figures, and what it holds the bank to. */
  businessPlan(state: GameState): BusinessPlanView;
  /** Risk > Regulatory status: the bank's capital, risk-weighted assets on and off the balance sheet, each ratio beside its lines, the buffer, the leverage framework, the de novo condition and the bank's own targets; and how the other banks stand. */
  capital(state: GameState): CapitalView;
  /** Risk > CRA: the bank's ratings under the Community Reinvestment Act, its evaluation cycle, its assessment area, what an evaluation today would read of its record and make of it, its outreach and community development, and the other banks' ratings, which are public. */
  cra(state: GameState): CraView;
  /** Risk > Applications: what the regulator reads of the bank, the applications pending and decided, what each kind would take and its odds today, the waiver to take brokered deposits, membership of the Home Loan Bank, the charter's examiner, fees and Reserve Bank stock, and what the discount window lends on. */
  applications(state: GameState): ApplicationsView;
  statements(state: GameState, request?: ReportRequest): ReturnType<typeof statements>;
  organization(state: GameState): ReturnType<typeof organizationView>;
  trading(state:GameState):ReturnType<typeof investorView>;
  previewDisclosure(state:GameState,command:NonNullable<DecisionPatch['disclosure']>,request?:ForecastRequest):{result:ValidationResult;baseline:Forecast|null;forecast:Forecast|null};
  capitalPlanning(state:GameState,months?:number):{current:ReturnType<typeof capitalPoint>;options:ReturnType<typeof alternatives>;baseline:ReturnType<typeof pathSummary>;severelyAdverse:ReturnType<typeof pathSummary>|null};
  prices(state: GameState, size: number): ReturnType<typeof commonPrices>;
  accessReason(state: GameState, command: Parameters<typeof accessReason>[2]): string | null;
  common(state:GameState,size?:number):ReturnType<typeof commonView>;
  previewCommon(state:GameState,command:NonNullable<DecisionPatch['common']>,request?:ForecastRequest):{result:ValidationResult;baseline:Forecast|null;forecast:Forecast|null;comparison:ReturnType<typeof compareCommon>|null};
  valuation(state:GameState):ReturnType<typeof valuationView>;
  instruments(state: GameState):ReturnType<typeof financeView>;
  quote(state:GameState,terms:Issue):ReturnType<typeof quote>;
  bankNote(state:GameState,issuer:number):ReturnType<typeof offered>;
  previewInstrument(state:GameState,instrument:NonNullable<DecisionPatch['instrument']>):{result:ValidationResult;forecast:Forecast|null};
  ratings(state: GameState): ReturnType<typeof ratingView>;
  previewRating(state: GameState, rating: NonNullable<DecisionPatch['rating']>): {result:ValidationResult; forecast:Forecast|null};
  distributions(state: GameState, amount?: number): ReturnType<typeof distributionView>;
  entityStatements(state: GameState,id:number,span?:Parameters<typeof entityStatements>[4],to?:number):ReturnType<typeof entityStatements>;
  profitability(state:GameState,request?:ProfitRequest):ReturnType<typeof profitability>;
  /** One cut of `profitability` for a screen: each part of the company by name and kind, over a span of closed months; or why there is nothing to show. */
  performance(state: GameState, request: PerformanceRequest): PerformanceView | PerformanceGap;
  /** Each line of the company against the months before, what volume and price brought, and its result with overhead shared either way. */
  businessHealth(state: GameState, span: PerformanceSpan): HealthView | PerformanceGap;
  /** How far each business at work is from covering its costs, in one shape for every family. */
  breakEvens(state: GameState): BreakEvenRow[];
  previewDataServices(state:GameState,order:NonNullable<DecisionPatch['dataServices']>,request?:ForecastRequest):ReturnType<Engine['previewService']>;
  previewUnderwriting(state:GameState,order:NonNullable<DecisionPatch['underwriting']>,request?:ForecastRequest):ReturnType<Engine['previewService']>;
  previewInsurer(state:GameState,order:NonNullable<DecisionPatch['insurer']>,request?:ForecastRequest):ReturnType<Engine['previewService']>;
  /** What each reinsurer asks today for a year of cover of the insurer `id`: over this retention, up to this limit for each storm, cents. */
  insurerCover(state:GameState,id:number,layer:{retention:number;limit:number}):InsurerCover[];
  previewCommunity(state:GameState,order:NonNullable<DecisionPatch['community']>,request?:ForecastRequest):ReturnType<Engine['previewService']>;
  previewTitleCompany(state:GameState,order:NonNullable<DecisionPatch['titleCompany']>,request?:ForecastRequest):ReturnType<Engine['previewService']>;
  previewSwaps(state:GameState,order:NonNullable<DecisionPatch['swaps']>,request?:ForecastRequest):ReturnType<Engine['previewService']>;
  previewSyndications(state:GameState,order:NonNullable<DecisionPatch['syndications']>,request?:ForecastRequest):ReturnType<Engine['previewService']>;

  previewSecuritization(state:GameState,order:NonNullable<DecisionPatch['securitization']>,request?:ForecastRequest):ReturnType<Engine['previewService']>;
  previewLease(state:GameState,lease:NonNullable<DecisionPatch["lease"]>,request?:ForecastRequest):ReturnType<Engine["previewService"]>;
  previewSba(state:GameState,sba:NonNullable<DecisionPatch["sba"]>,request?:ForecastRequest):ReturnType<Engine["previewService"]>;
  previewAgencyTransfer(state:GameState,order:NonNullable<DecisionPatch['agencyTransfer']>,request?:ForecastRequest):ReturnType<Engine['previewService']>;
  previewWealthTransfer(state:GameState,order:NonNullable<DecisionPatch['wealthTransfer']>,request?:ForecastRequest):ReturnType<Engine['previewService']>;
  previewTrustTransfer(state:GameState,order:NonNullable<DecisionPatch['trustTransfer']>,request?:ForecastRequest):ReturnType<Engine['previewService']>;
  previewCardTransfer(state:GameState,order:NonNullable<DecisionPatch['cardTransfer']>,request?:ForecastRequest):ReturnType<Engine['previewService']>;
  previewTreasury(state:GameState,treasury:NonNullable<DecisionPatch["treasury"]>,request?:ForecastRequest):ReturnType<Engine["previewService"]>;
  previewServicing(state:GameState,servicing:NonNullable<DecisionPatch["servicing"]>,request?:ForecastRequest):ReturnType<Engine["previewService"]>;
  previewMortgage(state:GameState,mortgage:NonNullable<DecisionPatch["mortgage"]>,request?:ForecastRequest):ReturnType<Engine["previewService"]>;
  previewAllocation(state:GameState,allocation:NonNullable<DecisionPatch["allocation"]>,request?:ForecastRequest):ReturnType<Engine["previewService"]>;
  businesses(state: GameState): ReturnType<typeof businessView>;
  /** What a company short of money lacks, found by playing it forward: the least its owner may pay in now that has it owe nothing as soon as any sum could. Null for one that is not short, or is no company. */
  payIn(state: GameState, id: number, brief?: boolean): PayIn | null;
  /** Of these companies whose bills wait (`asked` of the view of the businesses), the ones that will not pay them by themselves, each with what its owner can do: the judgment its page and its order tell. `brief`: only which they are. */
  owing(state: GameState, ids: readonly number[], brief?: boolean): readonly { readonly id: number; readonly pay: PayIn | null }[];
  /** The group's companies with what each may be given, lent or send home now, and what the holding company owes past its date with the orders that would pay it. */
  groupMoney(state: GameState): GroupMoney;
  /** Every line of business: whether the bank could sign for it now and why not, and what each way into it costs and takes. */
  businessCatalog(state: GameState): LineCatalog;
  /** The trees of add-ons: every step the game has, what it stands on, whether the bank has it or could take it up now and what stops it. Orders are tried on a copy. */
  addonTrees(state: GameState): AddonTrees;
  /** Every agreement with an outside company in one shape, the offers that wait for an answer, and the companies the bank relies on with what a failure stops. Renewals and answers are tried on a copy. */
  partnerships(state: GameState): PartnershipsView;
  /** What the law holds the businesses to beside what each has, and when each license runs out. */
  lineRules(state: GameState): LineRules;
  /** What each way into a line must reach to cover its costs, on the terms the game proposes for it; with `terms`, the way they name alone, on them. */
  businessStudies(state: GameState, line: string, terms?: BusinessTerms, capital?: number): WayStudy[];
  /** The terms the game proposes for a launch of a line in this way, and the capital its company would be formed on; null where the line has no such way. */
  launchProposal(state: GameState, line: string, mode: BusinessTerms['route']['mode']): LaunchProposal | null;
  /** What a launch on these terms would meet if it were signed now: what stops it, the board's answer, the reviews and their dates. */
  launchReview(state: GameState, terms: BusinessTerms): LaunchReview;
  /** What an approved business still waits for to open: the first capital of a company, then the payment that sets it up; null where it waits for neither. */
  openingMoney(state: GameState, id: number): OpeningMoney | null;
  /** Which orders are open to a business now, whatever it stands at, and why each of the rest is not: every one tried on a copy. */
  ordersOpen(state: GameState, id: number): OrdersOpen | null;
  /** The terms every business works on: as the player set them, what is in force, who decides, and why any cannot be changed now. */
  deskTerms(state: GameState): readonly DeskTerms[];
  /** One change of terms made to several businesses: the one patch of it, what each would have, and what it cannot take and why. Nothing is signed. */
  changeTerms(state: GameState, ids: readonly number[], change: TermsChange): TermsPlan;
  /** The terms of one business once a patch is signed: what would be set and what the coming month would run on; null where the game would not take it. */
  termsAfter(state: GameState, id: number, patch: DecisionPatch): DeskTerms | null;
  /** What a family of businesses shows of its own (`family-views.ts`): null where the line has none, or the business is not set up. */
  familyView(state: GameState, id: number): FamilyView | null;
  /** The safe boxes of each branch that rents some out or may. */
  boxOffices(state: GameState): readonly BoxOffice[];
  /** What the people of a launch cost and can do, for a line that tells it. */
  familyTeam(state: GameState, terms: BusinessTerms): FamilyTeam | null;
  /**
   * What the coming month would make of a patch for one business: the month played on a copy, on the consensus and with nothing drawn, by
   * the steps that will play it. `month` is that business's close in it; `why` is the reason the game would not take the patch at all.
   */
  monthAhead(state: GameState, id: number, patch: DecisionPatch): MonthAhead;
  /** What each line of business the bank has, or has had, earned after tax in every month of the last year. Cents. */
  lineResults(state: GameState): readonly LineResult[];
  previewService(state: GameState, service: NonNullable<DecisionPatch['service']>, request?: ForecastRequest): {
    result: ValidationResult; baseline: Forecast | null; forecast: Forecast | null;
  };
  previewEntities(state: GameState, orders: NonNullable<DecisionPatch['entityOrders']>, request?: ForecastRequest): {
    result: ValidationResult; baseline: Forecast | null; forecast: Forecast | null;
  };
  previewBusiness(state: GameState, business: NonNullable<DecisionPatch['business']>, request?: ForecastRequest): {
    result: ValidationResult; baseline: Forecast | null; forecast: Forecast | null;
  };
  /** The banks and providers the bank would seek customers against in its counties, were it to set up a business on these terms, as they stand now. A forecast carries no other banks: `previewLaunch` is handed them. */
  launchRivals(state: GameState, terms: BusinessTerms): CountyPool[];
  /**
   * What a launch would come to: the forecast with it signed and, as each falls due, the orders that open it, which are signed on the
   * forecast's copy alone and told in `ahead`. `capital` is what its owner is to put into its company, cents. `draft` is the game with the launch signed.
   */
  previewLaunch(state: GameState, launch: { readonly terms: BusinessTerms; readonly capital: number }, request?: ForecastRequest, rivals?: readonly CountyPool[]): {
    result: ValidationResult; id: number; draft: GameState; forecast: Forecast | null; ahead: LaunchAhead | null;
  };
  governance(state: GameState): ReturnType<typeof boardPackage>;
  previewDividend(state: GameState, dividend: NonNullable<DecisionPatch['dividend']>): {
    result: ValidationResult; limits: ReturnType<typeof distributionView>['limits']; forecast: Forecast | null;
  };
  previewBoard(state: GameState, patch: DecisionPatch): { result: ValidationResult; minutes: GameState['governance']['minutes'] };
  /** Risk > Regulatory status and Industry: the bank's deposit insurance, how it is priced and what the FDIC would make of it today, and the Deposit Insurance Fund. */
  insurance(state: GameState): InsuranceView;
  /** Industry > Failures and Risk > Regulatory status: the other banks the FDIC has closed, how each was resolved and what it cost the fund, the systemic risk exception and the special assessment; null in a game without the other banks. */
  failures(state: GameState): FailuresView | null;
  /** Industry and Bank > KPIs: the other banks' costs by size beside their peers as filed (their efficiency, costs over assets, people, pay and spending posture) and the industry's lines; null in a game without the other banks. */
  industryCosts(state: GameState): IndustryCostsView | null;
  /** Where the other banks' fee income comes from, and what each business costs; null in a game without it, or before its first month is played. */
  industryBusinesses(state: GameState): IndustryBusinessesView | null;
  /** The player's bank's post-mortem once it has failed (10 §10): its last months, where its equity went, what the record shows happened and what went wrong; null while it is open. */
  postMortem(state: GameState): PostMortemView | null;
  /** Risk > Regulatory status and Industry: the size thresholds, where the bank stands against each and what each costs, and the other banks slowing just under them. */
  thresholds(state: GameState): ThresholdsView;
}

const decideBy = (draft: GameState, modes: GameState['settings']['modes']): null => {
  draft.settings = { ...draft.settings, modes };
  return null;
};
/** Orders for the businesses, and changes of who decides on them. */
const signs = (p: DecisionPatch) => !!(p.style || p.modes || p.staffing || p.business || p.entityOrders || p.community || p.titleCompany || p.dataServices || p.underwriting || p.insurer || p.swaps || p.syndications || p.securitization);
const RENEWS_PART = 'The approval of a service that is part of it is being renewed this month. Withdraw that renewal first, or close it or hand it over another month.';
/** What may undo an order for a company's money signed for the same month, whichever was signed first. */
const UNDONE = 'It would stop a business that is ordered to restart or to take something on this month.';
const settlesWith = (p: DecisionPatch) => signs(p) || !!(p.lease || p.servicing || p.service || p.treasury || p.mortgage || p.dividend || p.common || p.instrument || p.filings);

/** What a withdrawal answers: where another order stands on the one named, which. */
export interface WithdrawResult extends ValidationResult {
  readonly first?: SignedOrder;
}

export function createEngine(config: BankConfig, options: EngineOptions): Engine {
  const catalog = buildCatalog(config);
  registerMortgages(config,catalog.chart);
  registerServicing(config,catalog.chart);
  registerWealth(config,catalog.chart);
  registerSwaps(config,catalog.chart);
  registerUnderwriters(config,catalog.chart);
  registerInsurers(config,catalog.chart);
  registerCommunity(config,catalog.chart);
  registerTitleCompanies(config,catalog.chart);
  registerDataServices(config,catalog.chart);
  registerSyndications(config,catalog.chart);
  registerTrustPools(config,catalog.chart);
  registerMerchants(config,catalog.chart);
  registerPrograms(config,catalog.chart);
  registerNdfi(config,catalog.chart);
  registerAbl(config,catalog.chart);
  registerWarehouse(config,catalog.chart);
  registerCorrespondent(config,catalog.chart);
  registerEquipment(config,catalog.chart);
  registerAgency(config,catalog.chart);
  registerTrust(config,catalog.chart);
  // Engine inputs are immutable. Hash lazily, once, outside the month loop.
  let signature: SaveIdentity | undefined;
  const identity = () => signature ??= Object.freeze(saveIdentity(config, options.assets));
  const calendar = createCalendar(config.game.startDate);
  const regional = options.assets?.regional ? buildRegionalModel(config.regional, options.assets.regional, catalog.macro) : null;
  const industry = options.assets?.industry ? buildIndustryModel(config.industry, config.tiers, config.cohorts.aiSeasoningBucketMonths, options.assets.industry, industryCreditParts(config), config.cohorts.aiTiersMerged, config.depositBehavior.mixShift) : null;
  const markets = industry && options.assets?.markets ? buildMarketModel(config.markets, config.marketDynamics, industry, options.assets.markets) : null;
  const industryFunding = { runs: config.runs, borrowing: config.borrowing, capital: config.capital, loans: config.loanProducts, enforcement: config.enforcement, thresholds: catalog.thresholds, resolution: config.resolution, concentration: { guidance: config.credit.concentration, books: config.exams.otherBanks }, costs: config.industryCosts, businesses: { config: config.industryBusinesses, service: config.service, markets, severanceMonths: config.staffing.hiring.severanceMonths }, property: propertySale(config) };
  /** A month still to be accepted holds its lines back until it is. */
  let observeLine = options.observeIndustry;
  const industryMonth = industry ? createIndustryMonth(industry, industryFunding, observeLine && (line => observeLine?.(line))) : null;
  const matchedCredit = industry && industryMonth ? createMatchedCredit(catalog, industry, industryMonth.concentration) : null;
  const depositClearing = industry && markets ? createDepositClearing(config.marketDynamics, markets, industry, config.satisfaction, config.marketing) : null;
  const loanClearing = industry && markets ? createLoanClearing(config.marketDynamics, markets, industry, config.satisfaction, config.marketing) : null;
  /** The media markets marketing is bought in, and the other banks' budgets (11 §4.2, §5). */
  const media = industry && markets ? buildMediaModel(config.marketing, markets, industry) : null;
  const industryMarketing = industry ? createIndustryMarketing(config.marketing, industry) : null;
  const fundingNeed = { deposits: config.marketDynamics.deposits.fundingNeed, loans: config.marketDynamics.loans.fundingNeed };
  const franchise = markets ? buildFranchiseModel(catalog, markets) : null;
  /** How lenders foreclose in each county's state. */
  const processes = countyProcesses(catalog, markets);
  /** The banks that sell parts of their loans, by the home state of the bank they are offered to. */
  const supervision = industry && industryMonth?.runs ? createIndustrySupervision(industry, industryMonth.runs.capital, config.exams, config.credit.concentration, config.loanProducts, config.enforcement) : null;
  /** The counties' incomes against their areas', and the other banks' evaluations under the Community Reinvestment Act. */
  const incomeAreas = markets && options.assets?.markets ? buildIncomeAreas(config.cra.areas, options.assets.markets) : null;
  const industryCra = industry && industryMonth?.runs ? createIndustryCra(industry, markets, incomeAreas, config.cra, industryMonth.runs.capital) : null;
  /** The other banks' deposit insurance and size thresholds, and the Deposit Insurance Fund. */
  const industryResolution = industry && industryMonth?.runs ? createIndustryResolution(industry, markets, { config: config.resolution, capital: industryMonth.runs.capital, loans: config.loanProducts, costs: config.industryCosts, businesses: industryMonth.businesses, ...(supervision ? { peerLosses: (state: IndustryState) => supervision.peerLosses(state) } : {}) }) : null;
  const industryAssessments = industry && industryMonth?.runs ? createIndustryAssessments(industry, industryMonth.runs.capital, config.assessments, catalog.thresholds, config.exams, config.credit.concentration, config.loanProducts) : null;
  const shocks = buildShockModel(config, regional, markets, industry, catalog.macro, options.assets?.macro);
  const parts: EngineParts = { config, catalog, calendar, regional, industry, industryMonth, matchedCredit, markets, depositClearing, loanClearing, fundingNeed, franchise, processes, supervision, incomeAreas, industryCra, craProducts: craProducts(catalog), industryAssessments, industryResolution, media, industryMarketing, shocks };
  const marketingParts: MarketingParts = { catalog, media, markets, franchise, incomeAreas };
  const sellers = new Map<string, LeadBanks>();
  const sellersFor = (homeState: string): LeadBanks => {
    let found = sellers.get(homeState);
    if (!found) sellers.set(homeState, (found = leadBanks(catalog, industry, markets, homeState)));
    return found;
  };

  const invariants: Invariant<GameState>[] = [
    { id: 'corporate.ownership', check: state => {
      const issue = businessProblem(catalog,state,false,true) ?? commonProblem(catalog,state,false,true) ?? valuationProblem(catalog,state,false,true) ?? financeProblem(catalog,state,industry,false,true) ?? ratingProblem(state,true) ?? organizationProblem(catalog, state, false, true) ?? governanceProblem(catalog, state, false, true) ?? distributionProblem(catalog,state,false,true);
      return issue ? [issue] : [];
    } },
    { id: 'bank.books-tie-to-ledger', check: (state) => checkBank(catalog, state.bank) },
    {
      id: 'macro.every-series-is-a-number',
      check: (state) => {
        if (!state.macro) return [];
        const bad = catalog.macro.layout.names.filter((_, i) => !Number.isFinite(state.macro?.values[i]));
        return bad.length > 0 ? [`the economy has no number for ${bad.join(', ')}`] : [];
      },
    },
    {
      id: 'regional.every-county-has-its-figures',
      check: (state) => {
        const counties = state.regional;
        if (!counties || !regional) return [];
        const [low, high] = regional.config.unemploymentRange;
        const failures: string[] = [];
        for (let c = 0; c < regional.count && failures.length < 5; c++) {
          const rate = counties.unemployment[c] as number;
          if (!(rate >= low && rate <= high)) failures.push(`county ${c}: unemployment is ${rate}`);
          for (const [name, values] of [['population', counties.population], ['personal income', counties.personalIncome], ['house prices', counties.housePriceIndex], ['commercial property prices', counties.crePriceIndex], ['deposits', counties.depositIndex]] as const) {
            const value = values[c] as number;
            if (!Number.isFinite(value) || value < 0) failures.push(`county ${c}: ${name} is ${value}`);
          }
        }
        return failures;
      },
    },
    {
      id: 'corporate.company-loans-are-in-a-schedule',
      check: (state) => companyCreditFailures(catalog, state, openPeriod(state.bank.ledger) - 1),
    },
    {
      id: 'corporate.cash-sources-are-placed',
      check: (state) => cashSourceFailures(catalog, state),
    },
    {
      id: 'bank.gross-losses-tie-to-net',
      check: lossFailures,
    },
    {
      id: 'industry.every-bank-ties',
      check: (state) => (state.industry && industry ? industryFailures(industry, state.industry) : []),
    },
    {
      id: 'industry.businesses-tie',
      check: (state) => (state.industry && industry ? businessFailures(industry, config.industryBusinesses, state.industry) : []),
    },
    {
      id: 'loans.parts-sold-follow-their-files',
      check: (state) => {
        const problem = followedProblem(state.industry?.matched?.rights ?? [], state.bank.loans.material.loans);
        return problem ? [problem] : [];
      },
    },
    {
      id: 'markets.holders-add-up-and-tie-to-the-banks',
      check: (state) => (state.markets && state.industry && markets && industry ? marketFailures(markets, industry, state.markets, state.industry, undefined, state.franchise) : []),
    },
    {
      id: 'bank.cash-not-negative',
      check: (state) => (state.status !== 'failed' && cashBalance(catalog, state.bank) < 0 ? [`${state.bank.name}: cash is ${cashBalance(catalog, state.bank)} cents at month end`] : []),
    },
  ];

  function buildRunner(mode: TickMode, checkInvariants: boolean) {
    const work = createMonthWork(parts);
    const steps = monthSteps(parts, work);
    const tick = { calendar, config, steps, invariants, checkInvariants, mode, ...(options.clock ? { clock: options.clock } : {}) };
    const runner = createTickRunner<GameState, BankConfig>(tick);
    return {
      advanceMonth(state: GameState) {
        const runs = industryMonth?.runs, publish = options.observeLoanJournal;
        const live = mode === 'stochastic' && !work.driven && state.industry && industry && runs ? { model: industry, runs } : null;
        const plans = live ? loanPlans(parts, state) : undefined;
        const leads = hasLoanDesk(state), signs = !!live && hasLoanOrders(catalog, state);
        if (live && plans && (leads || signs || canTrade(catalog, plans))) {
          const observe = options.observeIndustry;
          try {
            return advanceLoanMonth(state, runner, { catalog, ...live, alone: !leads && !signs, build(attempt) {
              if (observe) observeLine = line => attempt.defer(() => observe(line));
              const next = createMonthWork(parts);
              next.loans.trade = { attempt, prior: { ...state, industry: attempt.opening }, ...(publish && { publish }) };
              const report = work.profitReport;
              if (report) next.profitReport = close => attempt.defer(() => report(close));
              return { ...tick, steps: monthSteps(parts, next) };
            } });
          } finally {
            observeLine = observe;
          }
        }
        work.loans = { ...(plans && { plans }), ...(live && publish && { publish }) };
        try {
          return runner.advanceMonth(state);
        } finally {
          // Interrupted driven service must release the shared panel.
          work.loans.driven?.discard();
          work.loans = {};
        }
      },
      /** Makes the economy follow `path` for the months that follow, or simulates it again when null. With `runs`, depositors' runs are drawn along it as in a game; with `failures`, the other banks are closed and resolved along it. */
      drive(path: MacroPath | null, runs = false, failures = false, profitReport?: (close: ProfitClose) => void, purse?: Purse) {
        if (purse) work.purse = purse;
        else delete work.purse;
        work.profitReport = profitReport;
        work.driven = path;
        work.drivenRuns = path !== null && runs;
        work.drivenFailures = path !== null && failures;
      },
    };
  }

  const runner = buildRunner('stochastic', options.checkInvariants);
  const projector = buildRunner('expectation', false);

  function turn(run: typeof runner, state: GameState): TurnResult {
    if (state.status === 'removed') throw new Error('The board removed the CEO. The game is over.');
    if (state.status !== 'active') throw new Error(`${state.bank.name} failed in month ${state.failure?.month}; the game is over`);
    const report = run.advanceMonth(state);
    const summary = state.summaries[state.summaries.length - 1] as MonthSummary;
    return {
      month: report.month,
      alerts: state.alerts,
      changes: state.changes,
      summary,
      timings: report.timings,
      quarterEnd: calendar.isQuarterEnd(report.month),
      yearEnd: calendar.isYearEnd(report.month),
      failed: (state.status as GameState['status']) === 'failed',
      removed: (state.status as GameState['status']) === 'removed',
    };
  }

  const startOf = (state: GameState) => ({ month: state.meta.monthIndex, monthOfYear: calendar.monthOfYear(state.meta.monthIndex) });
  const checkedMonths = (state: GameState, months: number): number => {
    if (!Number.isInteger(months) || months < 1) throw new RangeError(`months to project must be a positive whole number, got ${months}`);
    const longest = config.outlook.pathMonths;
    if (state.macro && months > longest) throw new RangeError(`a forecast runs at most ${longest} months ahead, got ${months}`);
    return months;
  };
  /** A county's yearly growth of deposits and of lending, as the regional economy last had it, without what a storm did to it: a projection holds it for years. */
  const countyGrowth = (state: GameState, county: number) => {
    const known = state.regional && regional && markets && regional.count === markets.counties;
    const swing = (of: typeof incomeSwings) => (known && regional && state.shocks ? (of(config.shocks, regional, state.shocks, state.meta.monthIndex - 1).get(county) ?? 0) : 0);
    return {
      deposits: known && state.regional ? (state.regional.growth[GROWTH_AT.deposits * (regional?.count ?? 0) + county] as number) - swing(leavingSwings) : config.marketDynamics.deposits.fallbackGrowth,
      loans: known && state.regional ? (state.regional.growth[GROWTH_AT.income * (regional?.count ?? 0) + county] as number) - swing(incomeSwings) : config.marketDynamics.loans.fallbackGrowth,
    };
  };
  // No parent lookback beyond the last closing balances. Keep absolute ledger dates.
  function withoutParentHistory(state: GameState): GameState {
    if (state.entityBooks) state = {...state,entityBooks:compactEntities(state.entityBooks, Math.max(MONTHS_PER_YEAR,config.tax.valuationAllowance.lookbackMonths))};
    if(state.mortgages)state={...state,mortgages:state.mortgages.map(d=>({...d,history:d.history.slice(-2)}))};
    state = { ...state, management:{...state.management,history:[]},businesses: compactBusinesses(catalog, state) };
    state = { ...state, trading:compactTrading(state),access:state.access.slice(-1), common:compactCommon(state), valuation:compactValuation(state), ratings: compactRatings(state), governance: compactBoard(state), distributions: compactDistributions(state) };
    const { parent } = state.organization;
    if (!parent) return { ...state, closes: [] };
    const { ledger } = parent;
    const compact = { ...ledger, periods: ledger.periods.slice(-1), firstPeriod: parent.settledThrough,
      journal: [], journalOffset: ledger.journalOffset + ledger.journal.length };
    return { ...state, closes: [], organization: { ...state.organization, parent: { ...parent, ledger: compact } } };
  }
  /**
   * Pending service commitments need the same frozen competitors as an operating desk: `copy` is given those of the player's
   * footprint, as `state` has them, for the businesses being set up. Made now, they are as large as the group's insurer knows
   * them by now, as the month itself will make them.
   */
  function placeRivals(copy: GameState, state: GameState, committed: readonly (BusinessTerms | undefined)[]) {
    if(copy.entityBooks&&!copy.entityBooks.services&&committed.some(terms=>!terms?.titleCompany&&!terms?.syndication&&!terms?.swap&&!terms?.arranger&&!terms?.lease&&!terms?.mortgage&&!terms?.servicing&&terms?.line!=='sba')
      &&state.industry&&industry&&markets){
      const current=state.industry;
      copy.entityBooks.services={desks:[],markets:(copy.franchise?.counties??[]).flatMap(k=>countyPools(config.service,markets,industry,current,k).map(p=>asKnown(catalog,copy,p)))};
    }
    const services=copy.entityBooks?.services;
    if(services && state.industry && industry && markets && committed.some(terms=>terms?.cards||terms?.issuing)){
      for(const county of copy.franchise?.counties??[]){
        if(!services.markets.some(p=>p.pool==='cards'&&p.county===county)){
          services.markets.push(...countyPools(config.service,markets,industry,state.industry,county,
            {...config.cards,households:media?.households[county]??0}).filter(p=>p.pool==='cards'));
        }
      }
    }
  }
  /** A copy of the game played forward on a given economy, with nothing random. */
  function forecastState(state: GameState): GameState {
    // A projection plays the bank against its counties as they last cleared, and carries no counties, other banks or markets: they are most of the state.
    // What the bank's counties add to its credit conditions, their areas' factors with it, is already in `credit.local`.
    const detached = { ...state };
    delete detached.loanMandates;
    delete detached.participantPairs;
    delete detached.loanResults;
    // What has struck goes on in the counties it plays: money leaves, and rebuilding ends.
    const struck = shocksIn(state.shocks, new Set([...(state.franchise?.counties ?? []), ...state.settings.offices.map((order) => order.county)]));
    if (struck) detached.shocks = struck;
    else delete detached.shocks;
    const copy = structuredClone({ ...detached, bank:{...state.bank,finance:compactFinance(state.bank.finance,state.meta.monthIndex)}, regional: null, industry: null, markets: null, credit: { ...state.credit, area: null } });
    placeRivals(copy, state, (copy.entityBooks?.pending ?? []).filter(o=>o.action==='commit').map(o=>copy.businesses.cases.find(x=>x.id===o.id)?.terms));
    // A county the bank is about to enter has not been cleared with it in: what it would face there is taken from the markets as they stand.
    if (copy.franchise && markets && industry && state.markets && state.industry) {
      // What the survey of its counties will be once each branch under way, or queued, has opened: taken before the queued counties are added.
      const month = state.meta.monthIndex;
      // The counties' growth is held for the whole projection: not what a storm that will pass does to it.
      if (struck && state.regional && regional) {
        const S = markets.segments.length;
        for (const [county, swing] of leavingSwings(config.shocks, regional, struck, month - 1)) {
          const k: number = copy.franchise.counties.indexOf(county);
          for (let s = 0; k >= 0 && s < S; s++) {
            const at = (k * S + s) * DEPOSIT_MARKET.length + DM.growth;
            copy.franchise.depositMarket[at] = (copy.franchise.depositMarket[at] as number) - swing / MONTHS_PER_YEAR;
          }
        }
      }
      copy.franchise.surveyAhead = surveysAhead(markets, industry, state.markets, state.industry, copy.franchise, [...copy.franchise.opening, ...state.settings.offices.map((order) => ({ county: order.county, kind: order.kind, opens: month + (config.offices.kinds[order.kind].tenures[order.tenure ?? 'lease'] ?? config.offices.kinds[order.kind].tenures.lease).leadMonths }))]);
      // What cuts have left the banks of its counties to unwind, which the projection goes on unwinding as they would.
      if (franchise) {
        const kinds = surveyLags(markets, industry, state.markets, state.industry, copy.franchise, depositAnchors(industry, state.industry, state.industry.policyRate));
        copy.franchise.followLag = { kinds, segments: segmentLags(catalog, franchise, kinds) };
      }
      for (const order of state.settings.offices) {
        if (copy.franchise.counties.includes(order.county)) continue;
        scoutCounty(config.marketDynamics, markets, industry, state.markets, state.industry, copy.franchise, order.county, countyGrowth(state, order.county));
      }
      // Before its first month the bank's own counties have not been cleared with it in either (a new game's projection, and its business plan): it faces them as a newcomer would.
      const width = markets.segments.length * DEPOSIT_MARKET.length;
      for (const county of [...copy.franchise.counties]) {
        const k = copy.franchise.counties.indexOf(county);
        if (copy.franchise.depositMarket.slice(k * width, (k + 1) * width).every((value) => value === 0)) scoutCounty(config.marketDynamics, markets, industry, state.markets, state.industry, copy.franchise, county, countyGrowth(state, county));
      }
    }
    return copy;
  }
  function along(state: GameState, economy: MacroPath | null, months: number, observe?: (copy: GameState, month: number) => unknown, profitReport?: (close: ProfitClose) => void, purse?: Purse): Projection {
    // Only this synchronous, private simulation can borrow closed records. They
    // are append-only. Keep all lookbacks, own the list and every writable balance.
    // Public forecastState snapshots still deep-copy all records and typed arrays.
    const { ledger } = state.bank;
    const opening = { ...ledger, periods: [], journal: [], journalOffset: ledger.journalOffset + ledger.journal.length };
    const copy = forecastState({ ...withoutParentHistory(state), bank: { ...state.bank, ledger: opening } });
    copy.bank.ledger.periods = ledger.periods.slice();
    const projected: MonthSummary[] = [];
    projector.drive(economy, false, false, profitReport, purse);
    try {
      for (let i = 0; i < months && copy.status === 'active'; i++) {
        const played = projector.advanceMonth(copy);
        projected.push(copy.summaries[copy.summaries.length - 1] as MonthSummary);
        // Whoever asked for no more than it has seen says so.
        if (observe?.(copy, played.month) === true) break;
      }
    } finally {
      projector.drive(null);
    }
    return { requestedMonths: months, simulatedMonths: projected.length, months: projected, failure: copy.failure };
  }
  /**
   * How many months of an economy a projection of `months` reads: the allowance of its last
   * month looks a forecast's length further. The consensus is only as long as the survey.
   */
  const pathMonths = (state: GameState, months: number, scenario: Scenario): number => {
    const reach = months + config.credit.allowance.forecastQuarters * MONTHS_PER_QUARTER;
    return scenario === 'consensus' && state.macro ? Math.max(months, Math.min(reach, state.macro.outlook.pathMonths)) : reach;
  };
  /** A path's first `months`. */
  const firstMonths = (path: MacroPath, months: number): MacroPath => (months >= path.months ? path : { start: path.start, months, values: path.values.subarray(0, months * catalog.macro.layout.count), inRecession: path.inRecession.subarray(0, months) });
  /**
   * Whether every order for a company's money signed for the coming month would settle, by what is known now: the month is
   * played on a copy, on the consensus and with nothing drawn, by the same steps that will settle them, so that its own
   * bills, tax and locks come off first and the batch draws on one purse in the order it settles in. The bank's own purse is
   * its last close's. What only the month can bring, a loss or a run, may still stop an order. Null where they would; else why not.
   */
  function unsettled(draft: GameState): string | null {
    const month = draft.meta.monthIndex, orders = draft.entityBooks?.pending ?? [];
    if (!orders.length) return null;
    const wanted = orders.map((o) => {
      const b = draft.businesses.cases.find((x) => x.id === o.id);
      return b && JSON.stringify(fundingProposal(catalog, b, o));
    });
    let why: string | null = 'Not settled';
    try {
      const economy = draft.macro ? scenarioPath(catalog.macro, draft.macro, startOf(draft), pathMonths(draft, 1, 'consensus'), 'consensus') : null;
      along(draft, economy, 1, (copy) => {
        if (wanted.every((p) => copy.governance.minutes.some((m) => m.month === month && m.effective === month && JSON.stringify(m.proposal) === p))) why = null;
        else {
          const [first] = orders, told = `${first?.action} ${first?.amount} cents `;
          why = copy.businesses.events.findLast((e) => e.month === month && e.id === first?.id && e.message.includes(told))?.message.split(told)[1] ?? why;
        }
      }, undefined, purseOf(catalog, draft));
    } catch {
      // Books that cannot be played forward say nothing of the order: the month itself judges it, and tells what is wrong with them.
      return null;
    }
    return why;
  }
  /** Whether the rule for staffing would have the bank's functions, and the desks it runs, lean in the coming month: stepped as the month will step it. */
  const runsLean = (state: GameState) => stepAutomation(catalog, state.settings, state.automation, fundingRatio(catalog, state.bank), policySignals(catalog, calendar, regional, franchise, state, state.meta.monthIndex)).staffingLean === 1;
  const refusedFor = (reason: string | null) => (reason === null ? null : refused('entityOrders', reason));
  /** The business plan the regulator approves with the charter (10 §5): the projection on the consensus of the bank as it opens, quarter by quarter. */
  function approvePlan(state: GameState, onApproval?: (path: ForecastOutcome) => void) {
    return buildPlan(catalog, state, (month) => calendar.isQuarterEnd(monthIndex(month)), (months, observe) => {
      const economy = state.macro ? scenarioPath(catalog.macro, state.macro, startOf(state), pathMonths(state, months, 'consensus'), 'consensus') : null;
      const path = along(state, economy, months, observe);
      onApproval?.(outcomeThrough(path));
    });
  }
  /** `follow` is called with the forecast's own copy after each month it plays: what it signs there is played with the next, and nothing of it reaches the game. */
  function forecast(state: GameState, request: ForecastRequest, follow?: (copy: GameState, played: number) => void): Forecast {
    const months = checkedMonths(state, request.months);
    const scenario = request.scenario ?? 'consensus';
    const economy = state.macro ? scenarioPath(catalog.macro, state.macro, startOf(state), pathMonths(state, months, scenario), scenario) : null;
    const reports: ReportingMonth[] = [];
    const organization: ReturnType<typeof projectedOrganization>[] = [];
    const trading:ReturnType<typeof projectedTrading>[]=[];
    const common: ReturnType<typeof perShare>[]=[];
    const valuation: ReturnType<typeof snapshot>[]=[];
    const instruments:ReturnType<typeof projectedFinance>[]=[];
    const ratings: ReturnType<typeof ratingProjection>[] = [];
    const distributions: ReturnType<typeof projectedDistributions>[] = [];
    const businesses: ReturnType<typeof projectedBusinesses>[] = [];
    const profitability: ReturnType<typeof allocate>[]=[];
    const governance: ReturnType<typeof projectedBoard>[] = [];
    let reserved = state.bank.tax.valuationAllowanceInPlace;
    const projected = along(state, economy, months, (copy, played) => {
      const org = projectedOrganization(copy, catalog);
      organization.push(org);
      ratings.push(ratingProjection(copy));
      common.push(perShare(copy));
      trading.push(projectedTrading(copy));
      valuation.push(snapshot(copy));
      instruments.push(projectedFinance(copy));
      distributions.push(projectedDistributions(copy));
      businesses.push(projectedBusinesses(catalog,copy));
      governance.push(projectedBoard(copy));
      const bank = reportingMonth(catalog, copy.bank.ledger, copy.summaries.at(-1) as MonthSummary, releaseBenefit(reserved, copy.bank.tax));
      // The earnings bridge follows the company through formation. Keep legal
      // bank ratios and failure dates on months, and both scopes on organization.
      const group = org.books?.consolidated;
      if (!group && copy.entityBooks?.children.length) {
        const r = eliminate(catalog,periodRecord(copy.bank.ledger,bank.month),copy.entityBooks);
        const cash = Number(r.closing[leafOf(catalog.chart,catalog.roles.cash)]);
        reports.push({...bank,...incomeTotals(catalog.chart,r.activity),cash,totalAssets:totalAssets(catalog,r.closing)});
      } else reports.push(group ? { ...bank, ...group, totalAssets: group.assets } : bank);
      reserved = copy.bank.tax.valuationAllowanceInPlace;
      follow?.(copy, played);
    }, close => profitability.push(allocate(close.rows, close.method)));
    return { ...projected, reports, organization, governance, businesses, profitability, distributions, ratings, trading, common, valuation, instruments, economy: economy && firstMonths(economy, months) };
  }

  return {
    catalog,
    calendar,
    regional,
    industry,
    markets,
    newGame(setup, onApproval) {
      const state = newGameState(catalog, setup, options.assets ?? null, regional, industry, markets);
      if(industry && state.industry && industryMonth?.runs){
        state.industry.agency=newCoverage(industry.count);
        measureIndustry(industry,state.industry,industryMonth.runs.capital,environment(catalog,state));
        publishIndustry(state.industry,-1);
      }
      // Its marketing is priced in its home county's media market before the plan projects it.
      openingPrices(marketingParts, state);
      state.plan = approvePlan(state, onApproval);
      return state;
    },
    submitDecisions(state, patch, onApproval) {
      if (state.status !== 'active') return { ok: false, issues: [{ control: 'career', code: 'notAllowed' }] };
      const { partners, participations, approvals } = state.programs;
      const { settings, result } = applyPatch(catalog, state.settings, patch, officeLimits(catalog, markets, state), state.meta.monthIndex, {
        hsa:state.entityBooks?.services?.desks.some(d=>d.completed===undefined&&state.businesses.cases.some(b=>b.id===d.id&&b.terms.line==='hsa_custodian'))??false,
        equipment:state.entityBooks?.leases?.some(d=>state.businesses.cases.some(b=>b.id===d.id&&b.status==='effective'))??false,
        approvals: approvals.status,
        approvalsAllowed: approvalsAllowed(catalog, state),
        approvalsWaiting: config.programs.approvals.filter((approval) => applicationBusy(catalog, state, 'guaranteedLending', approval.id)).map((approval) => approval.id),
        partnerOffers: partners.offers.filter((offer) => offer.expires >= state.meta.monthIndex).map((offer) => offer.id),
        partnerPrograms: partners.programs.map((program) => program.id),
        partnerRoom: config.programs.partners.mostPrograms - supervisedPrograms(state),
        participations: new Map(participations.offers.filter((offer) => offer.expires >= state.meta.monthIndex).map((offer) => [offer.id, offer.amount])),
        wellCapitalized: state.bank.capital ? state.bank.capital.wellCapitalized : true,
        brokeredAllowed: brokeredAllowed(catalog, state.bank.capital, waiverHeld(state)),
        cblrOpen: !cblrBars(catalog, state.bank).length,
        homeLoanBank: { member: state.bank.borrowings.member, open: homeLoanBankOpen(catalog, fundingStandingOf(catalog, state)) },
        heldToMaturityOpen: heldToMaturityOpen(state.bank.securities, state.meta.monthIndex),
        hedges: { held: state.bank.hedges.held.map((hedge) => hedge.id), open: hedgingOpen(catalog, fundingStandingOf(catalog, state)) },
        activities: { barred: restrictionsOf(catalog, state, state.meta.monthIndex).activitiesBarredBy !== null, plan: planCoverage(catalog, state) },
        filings: filingStanding(catalog, state),
      });
      if (!result.ok) return result;
      // The ordinary acceptances settle before business funding at 11a.
      // Reserve the last slot in either order of submission.
      if(state.entityBooks?.pending.length||patch.entityOrders?.length){
        const pending=patch.entityOrders??state.entityBooks?.pending??[];
        const reserved=pending.filter(o=>o.action==='commit'&&state.businesses.cases.some(b=>
          b.id===o.id&&b.terms.lease&&b.terms.line!=='leasingCompany'&&b.terms.route.mode==='partner')).length;
        if(reserved+supervisedPrograms(state)+settings.partnerActions.filter(a=>a.kind==='accept').length>config.programs.partners.mostPrograms)
          return {ok:false,issues:[{control:'partnerActions',code:'notAllowed'}]};
      }
      if(settings.poolSales.some(o=>catalog.loans[o.product]?.id==='sba_7a')&&state.bank.loans.sba?.some(x=>x.sold)||
        settings.loanActions.some(o=>['sell','participate','restructure'].includes(o.action)&&state.bank.loans.material.loans.some(l=>l.id===o.loan&&l.sbaSold)))
        return {ok:false,issues:[{control:'sba.retained',code:'notAllowed'}]};
      if(settings.poolSales.some(o=>[patch.securitization?.issue?.product,...(state.entityBooks?.trusts??[]).map(d=>d.pending?.issue?.product)].includes(catalog.loans[o.product]?.id)))
        return refused('securitization','Loans of one kind are sold whole or in an issue, and not both in one month. Withdraw one of the two.');
      const barred = patch.loanActions && loanOrderIssue(catalog, state, settings.loanActions);
      if (barred) return { ok: false, issues: [barred] };
      startFromLastDecided(catalog, state.settings, settings, patch, state.decisions);
      const draft = { ...state };
      // One rule for every desk that a change of who decides on staffing reaches (`who-decides.ts`).
      if (patch.style || patch.modes?.staffing) handOver(catalog, draft, settings.modes.staffing);
      const veto = submitBoard(catalog, markets, draft, settings, patch, calendar.isYearEnd(state.meta.monthIndex))
        // Who decides from now on: the orders below are read under it.
        ?? decideBy(draft, settings.modes)
        ?? (patch.business !== undefined ? submitBusiness(catalog,regional,draft,patch.business) : null)
        ?? (patch.entityOrders !== undefined ? submitEntities(catalog,regional,draft,patch.entityOrders) : null)
        ?? (patch.mortgage!==undefined?submitMortgage(catalog,draft,patch.mortgage):null)
        ?? (patch.syndications!==undefined?submitSyndications(catalog,draft,patch.syndications):null)
        ?? (patch.dataServices!==undefined?submitDataServices(draft,patch.dataServices):null)
        ?? (patch.underwriting!==undefined?submitUnderwriting(catalog,draft,patch.underwriting):null)
        ?? (patch.insurer!==undefined?submitInsurer(catalog,regional,nearOf(markets),draft,patch.insurer):null)
        ?? (patch.community!==undefined?submitCommunity(catalog,draft,patch.community):null)
        ?? (patch.titleCompany!==undefined?submitTitleCompany(catalog,draft,patch.titleCompany):null)
        ?? ((patch.dataServices||patch.entityOrders||patch.modes||patch.style||patch.staffing)&&draft.businesses.cases.some(b=>b.terms.dataServices)?servicesConflict({catalog,markets},draft):null)
        ?? (patch.swaps!==undefined?submitSwaps(catalog,draft,patch.swaps):null)
        ?? (patch.securitization!==undefined?submitTrust(catalog,draft,patch.securitization):null)
        ?? (patch.lease!==undefined?submitLease(draft,patch.lease):null)
        ?? (patch.sba!==undefined?submitSba(draft,patch.sba):null)
        ?? (patch.servicing!==undefined?submitServicing(catalog,draft,patch.servicing):null)
        ?? editServices(draft,patch,settings.modes.staffing)
        ?? editTreasury(draft,patch,settings.modes.staffing)
        // Nothing signed is undone by what is signed beside it: a restart, or something new, that the lock would stop.
        ?? ((patch.titleCompany||patch.modes||patch.style)&&undoes(catalog,draft)?refused('titleCompany',(patch.titleCompany?undoneOrder(catalog,draft):null)??UNDONE):null)
        ?? (signs(patch)&&undone(catalog,draft)?refused('business',UNDONE):null)
        ?? (patch.business!==undefined&&renewedInVain(catalog,draft)?refused('business',RENEWS_PART):null)
        ?? submitAllocation(draft,patch)
        ?? (patch.disclosure!==undefined?disclose(catalog,draft,calendar,patch.disclosure):null)
        ?? (patch.common!==undefined?requestCommon(catalog,draft,patch.common):null)
        ?? (patch.instrument!==undefined?authorize(catalog,draft,industry,patch.instrument):null)
        ?? (patch.rating !== undefined ? requestRating(draft,patch.rating) : null)
        ?? (patch.dividend !== undefined ? instruct(catalog,draft,patch.dividend) : null)
        ?? (settlesWith(patch)?refusedFor(unsettled({...draft,settings})):null);
      if (veto) {
        const refusal = draft.governance.minutes.slice(state.governance.minutes.length).find(m => !m.accepted);
        if (refusal) state.governance = { ...state.governance, minutes:[...state.governance.minutes,refusal] };
        return veto;
      }
      draft.settings = settings;
      keep(state, draft, patch);
      state.changes = draft.changes;
      state.governance = draft.governance;
      state.businesses = draft.businesses;
      state.management=draft.management;
      if(draft.mortgages)state.mortgages=draft.mortgages;
      if (draft.entityBooks) state.entityBooks = draft.entityBooks;
      state.common=draft.common;
      state.trading=draft.trading;
      state.bank = draft.bank;
      state.ratings = draft.ratings;
      state.distributions = draft.distributions;
      state.settings = settings;
      // What the bank decides before it opens is in the plan approved with its charter: projected again with it. A game with no plan keeps none.
      if (state.plan && state.decisions === null) state.plan = approvePlan(state, onApproval);
      return result;
    },
    signedOrders: (state) => (state.status === 'active' ? signedOrders(catalog, state) : []),
    withdraw(state, order) {
      if (state.status !== 'active') return { ok: false, issues: [{ control: 'career', code: 'notAllowed' }] };
      const { why, first } = withdraw(catalog, state, order, {
        sign: (copy, patch) => this.submitDecisions(copy, patch).ok,
        // What is asked of the month's orders as they stand together, whichever is signed last, and of a patch that changes nothing.
        holds: (draft) => !undoes(catalog, draft) && !undone(catalog, draft) && !servicesConflict({ catalog, markets }, draft) && this.submitDecisions({ ...draft }, {}).ok && unsettled(draft) === null,
        opens: (draft) => gameProblem(catalog, draft, identity(), regional, industry, markets, shocks) === null,
      });
      return why === null ? { ok: true, issues: [] } : { ...refused('withdraw', why), ...(first ? { first } : {}) };
    },
    policySignals: (state) => policySignals(catalog, calendar, regional, franchise, state, state.meta.monthIndex),
    creditQuality: (state) => creditQualityView(catalog, regional, franchise, state),
    vintages: (state) => vintagesView(catalog, calendar, state),
    lending: (state) => lendingView(catalog, calendar, regional, franchise, state),
    staff: (state) => staffView(catalog, markets, state),
    operations: (state) => operationsView(catalog, markets, state),
    customers: (state) => customersView(catalog, markets, state),
    satisfaction: (state) => satisfactionView(catalog, state),
    marketing: (state) => {
      const kinds = customersView(catalog, markets, state).kinds;
      return marketingView(marketingParts, state, { value: kinds.map((kind) => kind.valueEach), margin: kinds.map((kind) => kind.marginEach) }, industry ? peerMarketing(industry, totalAssets(catalog, state.bank.ledger.balances) / 100) : null);
    },
    technology: (state) => technologyView(catalog, state),
    network: (state) => networkView(catalog, markets, state),
    officeQuote: (state, county, kind) => (markets && state.franchise ? officeQuote(catalog, markets, state, county, kind) : null),
    incidents: (state) => incidentsView(catalog, state),
    shocks: (state) => shocksView(shocks, catalog, state),
    materialLoans: (state) => materialLoansView(catalog, calendar, markets, state, sellersFor(state.setup.homeState)),
    workouts: (state) => workoutsView(catalog, calendar, markets, processes, franchise, state),
    loanSales: (state) => loanSalesView(catalog, regional, franchise, state),
    deposits: (state) => depositsView(catalog, state),
    wholesale: (state) => wholesaleView(catalog, state),
    funding: (state) => fundingView(catalog, state),
    securities: (state) => securitiesView(catalog, state),
    securityQueue(state, orders) {
      const checked = applyPatch(catalog, state.settings, { orders }, null, state.meta.monthIndex).result;
      if (!checked.ok) throw new RangeError(`these are no securities orders (${checked.issues.map((issue) => `${issue.control}: ${issue.code}`).join(', ')})`);
      return securityQueueView(catalog, state, orders, calendar.monthOfYear(state.meta.monthIndex));
    },
    rateRisk(state, options) {
      const orders = options?.orders ?? [];
      if (orders.length > 0) {
        const checked = applyPatch(catalog, state.settings, { hedgeOrders: orders }, null, state.meta.monthIndex).result;
        if (!checked.ok) throw new RangeError(`these are no hedge orders (${checked.issues.map((issue) => `${issue.control}: ${issue.code}`).join(', ')})`);
      }
      const view = rateRiskView(catalog, orders.length > 0 ? withHedgeOrders(catalog, state, orders) : state);
      // A game whose rates are frozen has no economy to lay a move in rates over.
      if (!options?.dynamic || !state.macro) return view;
      // The forecasts are of a copy of the game in which the orders are filled today, before rates move: a hedge struck after a move has nothing of it to gain or lose.
      const planned = orders.length > 0 ? forecastState(state) : state;
      if (orders.length > 0) {
        const period = planned.meta.monthIndex;
        for (const order of orders) {
          if (order.kind === 'close') closeHedge(catalog, planned.bank, period, planned.rates, order.hedge);
          else openHedge(catalog, planned.bank, period, planned.rates, order, Number.MAX_SAFE_INTEGER);
        }
        markHedges(catalog, planned.bank, period, planned.rates);
      }
      const { horizonsMonths, scenarios, twist } = config.rateRisk;
      const longest = Math.max(...horizonsMonths);
      const base = forecast(planned, { months: longest });
      const moved = scenarios.map((move) => forecast(planned, { months: longest, scenario: { rates: { move, twist } } }));
      return withDynamicIncome(view, base, moved);
    },
    hedges: (state) => hedgesView(catalog, state),
    runs: (state) => runsView(catalog, industry, state),
    failures: (state) => (industry && state.industry ? failuresView(industry, state.industry, state) : null),
    industryCosts: (state) => (industry && state.industry && industryMonth?.costs ? industryCostsView(industry, config.industryCosts, industryMonth.costs, state.industry, industryMonth.businesses ?? undefined) : null),
    industryBusinesses: (state) => (industry && state.industry?.businesses && industryMonth?.businesses ? industryBusinessesView(industry, { config: config.industryBusinesses, service: config.service, markets, severanceMonths: config.staffing.hiring.severanceMonths }, industryMonth.businesses, state.industry) : null),
    postMortem: (state) => postMortemView(catalog, state),
    supervision: (state) => supervisionView(catalog, industry && supervision ? { model: industry, supervision } : null, state),
    compliance: (state) => complianceView(catalog, state),
    enforcement: (state) => enforcementView(catalog, state, industry && state.industry ? industryEnforcement(industry, state.industry, config.enforcement) : null),
    businessPlan: (state) => businessPlanView(catalog, state),
    capital: (state) => capitalView(catalog, industry && industryMonth?.runs ? { model: industry, capital: industryMonth.runs.capital } : null, state),
    cra: (state) => craView(catalog, { franchise, markets, areas: incomeAreas }, state, industryCra && state.industry ? industryCra.byRating(state.industry) : null),
    statements: (state, request) => statements(catalog, calendar, state, request),
    entityStatements: (state,id,span,to) => entityStatements(catalog,calendar,state,id,span,to),
    organization: (state) => organizationView(catalog, state),
    distributions: (state, amount) => distributionView(catalog,state,amount),
    profitability:(state,request)=>profitability(parts,state,request),
    performance: (state, request) => performance(parts, state, request),
    businessHealth: (state, span) => businessHealth(parts, state, span),
    breakEvens: (state) => breakEvens(parts, state),
    previewAllocation(state,allocation,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};const result=this.submitDecisions(copy,{allocation});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}:{result,baseline:null,forecast:null};
    },
    businesses: state => businessView(catalog, regional, state,markets),
    owing(state, ids, brief = false) {
      return ids.flatMap((id) => { const pay = this.payIn(state, id, brief); return pay === null || pay.payments === 0 ? [] : [{ id, pay: brief ? null : pay }]; });
    },
    payIn(state, id, brief = false) {
      return state.status !== 'active' ? null : payIn(catalog, regional, state, id, (from, months, follow, daily) => {
      const economy = from.macro ? scenarioPath(catalog.macro, from.macro, startOf(from), pathMonths(from, months, 'consensus'), 'consensus') : null;
      // The purse of the last close is the first month's: where asked, an order of a later one settles on the books of its day, as it will in the game. Set after `follow`, which may ask of an order by a play of its own.
      along(from, economy, months, (copy) => { const enough = follow(copy); if (daily) projector.drive(economy); return enough; }, undefined, purseOf(catalog, from));
      }, (copy, patch) => this.submitDecisions(copy, patch).ok, (patch) => { const { ok, issues } = this.submitDecisions({ ...state }, patch); return ok ? null : (issues[0]?.reason ?? 'Authority unavailable'); }, brief);
    },
    groupMoney(state) {
      const facts = this.businesses(state).cases.map((one) => ({ id: one.id, finished: one.standing.finished, entity: one.entity }));
      return groupMoney(catalog, state, facts, (copy, patch) => this.submitDecisions(copy, patch), (from, months, follow) => {
        const economy = from.macro ? scenarioPath(catalog.macro, from.macro, startOf(from), pathMonths(from, months, 'consensus'), 'consensus') : null;
        along(from, economy, months, follow, undefined, purseOf(catalog, from));
      });
    },
    businessCatalog: state => lineCatalog(catalog, regional, state),
    addonTrees(state) { return addonTrees(catalog, regional, state, (patch) => this.submitDecisions({ ...state }, patch)); },
    partnerships(state) { return partnerships(parts, state, this.shocks(state).suppliers, (patch) => this.submitDecisions({ ...state }, patch)); },
    businessStudies: (state, line, terms, capital) => lineStudies(catalog, state, markets, profile(catalog, line), terms, capital),
    launchProposal: (state, line, mode) => launchProposal(catalog, state, profile(catalog, line), mode),
    launchReview: (state, terms) => launchReview(catalog, regional, state, terms),
    openingMoney: (state, id) => openingMoney(catalog, regional, state, id),
    ordersOpen(state, id) { return ordersOpen(catalog, state, id, (patch) => this.submitDecisions({ ...state }, patch)); },
    deskTerms(state) { return deskTerms(catalog, state, () => runsLean(state)); },
    changeTerms(state, ids, change) {
      return changeTerms(catalog, state, ids, change, () => runsLean(state), (patch) => { const copy = { ...state }; return { result: this.submitDecisions(copy, patch), copy }; });
    },
    termsAfter(state, id, patch) {
      return termsAfter(catalog, id, patch, () => runsLean(state), (order) => { const copy = { ...state }; return { result: this.submitDecisions(copy, order), copy }; });
    },
    lineRules: (state) => lineRules(catalog, state, markets, regional),
    familyView: (state, id) => familyView(catalog, state, id, markets, regional),
    boxOffices,
    familyTeam: (state, terms) => familyTeam(catalog, terms, state, markets),
    monthAhead(state, id, patch) {
      const copy = { ...state }, why = barOf(this.submitDecisions(copy, patch));
      const month = why === null ? (forecast(copy, { months: 1 }).businesses[0]?.find((one) => one.id === id) ?? null) : null;
      return { why, month: month?.swaps && patch.swaps ? { ...month, swaps: swapsToday(catalog, regional, copy, id) } : month };
    },
    lineResults: (state) => lineResults(parts, state),
    previewAgencyTransfer(state,agencyTransfer,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};
      const result=this.submitDecisions(copy,{agencyTransfer});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}:{result,baseline:null,forecast:null};
    },
    previewWealthTransfer(state,wealthTransfer,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};
      const result=this.submitDecisions(copy,{wealthTransfer});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}:{result,baseline:null,forecast:null};
    },
    previewTrustTransfer(state,trustTransfer,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};
      const result=this.submitDecisions(copy,{trustTransfer});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}:{result,baseline:null,forecast:null};
    },
    previewCardTransfer(state,cardTransfer,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};
      const result=this.submitDecisions(copy,{cardTransfer});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}:{result,baseline:null,forecast:null};
    },
    previewTreasury(state,treasury,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};const result=this.submitDecisions(copy,{treasury});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}:{result,baseline:null,forecast:null};
    },
    previewSyndications(state,syndications,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};const result=this.submitDecisions(copy,{syndications});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}:{result,baseline:null,forecast:null};
    },
    previewDataServices(state,dataServices,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};const result=this.submitDecisions(copy,{dataServices});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}:{result,baseline:null,forecast:null};
    },
    previewUnderwriting(state,underwriting,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};const result=this.submitDecisions(copy,{underwriting});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}:{result,baseline:null,forecast:null};
    },
    insurerCover(state,id,layer){
      const d=state.entityBooks?.insurers?.find(x=>x.id===id);
      return d?coverOffers(catalog,regional,nearOf(markets),state,d,layer):[];
    },
    previewInsurer(state,insurer,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};const result=this.submitDecisions(copy,{insurer});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}:{result,baseline:null,forecast:null};
    },
    previewCommunity(state,community,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};const result=this.submitDecisions(copy,{community});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}:{result,baseline:null,forecast:null};
    },
    previewTitleCompany(state,titleCompany,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};const result=this.submitDecisions(copy,{titleCompany});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}:{result,baseline:null,forecast:null};
    },
    previewSwaps(state,swaps,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};const result=this.submitDecisions(copy,{swaps});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}:{result,baseline:null,forecast:null};
    },

    previewSecuritization(state,securitization,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};const result=this.submitDecisions(copy,{securitization});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}:{result,baseline:null,forecast:null};
    },
    previewLease(state,lease,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};const result=this.submitDecisions(copy,{lease});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}:{result,baseline:null,forecast:null};
    },
    previewSba(state,sba,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};const result=this.submitDecisions(copy,{sba});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}:{result,baseline:null,forecast:null};
    },
    previewServicing(state,servicing,request={months:config.game.budgets.forecastMonths}){
      const copy={...state}; const result=this.submitDecisions(copy,{servicing});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}:{result,baseline:null,forecast:null};
    },
    previewMortgage(state,mortgage,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};
      const result=this.submitDecisions(copy,{mortgage});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}
        :{result,baseline:null,forecast:null};
    },
    previewService(state,service,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};
      const result=this.submitDecisions(copy,{service});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}
        :{result,baseline:null,forecast:null};
    },
    previewEntities(state, entityOrders, request = { months: config.game.budgets.forecastMonths }) {
      const copy = { ...state };
      const result = this.submitDecisions(copy, { entityOrders });
      return result.ok ? { result, baseline: forecast(state, request), forecast: forecast(copy, request) }
        : { result, baseline: null, forecast: null };
    },
    previewBusiness(state, business, request = { months: config.game.budgets.forecastMonths }) {
      const copy = { ...state };
      const result = this.submitDecisions(copy, { business });
      return result.ok ? { result, baseline: forecast(state, request), forecast: forecast(copy, request) }
        : { result, baseline: null, forecast: null };
    },
    launchRivals(state, terms) {
      const books = state.entityBooks ?? { pending: [], children: [] }, { services } = books;
      const copy: GameState = { ...state, entityBooks: { ...books, ...(services ? { services: { ...services, markets: [...services.markets] } } : {}) } };
      placeRivals(copy, state, [terms]);
      return structuredClone(copy.entityBooks?.services?.markets ?? []);
    },
    previewLaunch(state, { terms, capital }, request = { months: config.game.budgets.forecastMonths }, handed) {
      const rivals = handed ?? this.launchRivals(state, terms);
      const id = state.businesses.next, draft: GameState = { ...state };
      const result = this.submitDecisions(draft, { business: { action: 'launch', month: state.meta.monthIndex, id, terms } });
      if (!result.ok) return { result, id, draft, forecast: null, ahead: null };
      if (rivals.length) {
        const books = draft.entityBooks ?? { pending: [], children: [] };
        draft.entityBooks = { ...books, services: { desks: [], ...books.services, markets: structuredClone(rivals) as CountyPool[] } };
      }
      const { follow, told } = launchAhead(catalog, regional, id, capital);
      return { result, id, draft, forecast: forecast(draft, request, follow), ahead: told() };
    },
    governance: (state) => boardPackage(catalog, state),
    trading:state=>investorView(catalog,state),
    previewDisclosure(state,command,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};
      const result=this.submitDecisions(copy,{disclosure:command});
      return result.ok?{result,baseline:forecast(state,request),forecast:forecast(copy,request)}:{result,baseline:null,forecast:null};
    },
    capitalPlanning(state,months=config.game.budgets.forecastMonths){
      checkedMonths(state,months);
      const current=capitalPoint(catalog,state);
      function plan(scenario:'consensus'|'severelyAdverse'){
        const path=state.macro?scenarioPath(catalog.macro,state.macro,startOf(state),pathMonths(state,months,scenario),scenario):null;
        const points:NonNullable<ReturnType<typeof capitalPoint>>[]=[];
        along(state,path,months,copy=>{const point=capitalPoint(catalog,copy);if(point)points.push(point);});
        return pathSummary(current,points);
      }
      return structuredClone({current,options:alternatives(catalog,state),baseline:plan('consensus'),severelyAdverse:state.macro?plan('severelyAdverse'):null});
    },
    prices:(state,size)=>commonPrices(catalog,state,size),
    accessReason:(state,command)=>accessReason(catalog,state,command),
    common:(state,size)=>commonView(catalog,state,size),
    previewCommon(state,command,request={months:config.game.budgets.forecastMonths}){
      const copy={...state};
      const result=this.submitDecisions(copy,{common:command});
      if(!result.ok)return {result,baseline:null,forecast:null,comparison:null};
      const signed=copy.common.orders.at(-1);
      if(command.action!=='cancel'&&signed?.quote.q.market)signed.illustrative=true;
      const baseline=forecast(state,request),changed=forecast(copy,request);
      return {result,baseline,forecast:changed,comparison:compareCommon(baseline,changed,command.action==='cancel'?state.meta.monthIndex:command.settle)};
    },
    valuation:state=>valuationView(catalog,state),
    instruments:state=>financeView(catalog,state),
    bankNote:(state,issuer)=>offered(industry,state,issuer,catalog.config.instruments),
    quote:(s,t)=>quote(catalog,s,t),
    previewInstrument(state,instrument){
      const copy={...state};
      const result=this.submitDecisions(copy,{instrument});
      return {result,forecast:result.ok?forecast(copy,{months:config.game.budgets.previewMonths}):null};
    },
    ratings: state=>ratingView(catalog,state),
    previewRating(state,rating) {
      const copy = { ...state };
      const result = this.submitDecisions(copy,{rating});
      return {result,forecast:result.ok ? forecast(copy,{months:config.game.budgets.previewMonths}) : null};
    },
    previewDividend(state, dividend) {
      const copy = { ...state };
      const result = this.submitDecisions(copy, { dividend });
      const amount = dividend.action === 'special' ? dividend.amount : dividend.action === 'policy' ? dividend.limit : 0;
      return { result, limits:distributionView(catalog,state,result.ok ? amount : 0).limits,
        forecast:result.ok ? forecast(copy,{months:config.game.budgets.previewMonths}) : null };
    },
    previewBoard(state, patch) {
      const copy = { ...state };
      const result = this.submitDecisions(copy, patch);
      return { result, minutes: structuredClone(copy.governance.minutes.slice(state.governance.minutes.length)) };
    },
    applications: (state) => applicationsView(catalog, markets, state),
    insurance: (state) => insuranceView(catalog, state.industry && industryAssessments ? { state: state.industry, assessments: industryAssessments } : null, state),
    thresholds: (state) => thresholdsView(catalog, state, priceLevel(catalog, state.meta.monthIndex), state.industry && industryAssessments ? industryAssessments.bunching(state.industry) : null),
    programs: (state) => programsView(catalog, state),
    loanMarket: (state) => loanMarketView(catalog, industry, state),
    participations: (state) => participationsView(catalog, sellersFor(state.setup.homeState), state),
    advanceMonth: (state) => turn(runner, state),
    advance(state, request, waits) {
      const come = waits && request.stopOn.includes('businessAnswer') ? comesToWait(() => waits(state)) : null;
      const start = state.summaries[state.summaries.length - 1] ?? null;
      const { outcomes, stoppedBy } = autoAdvance(() => {
        const result = turn(runner, state);
        // The state's lists are replaced next month, so each turn keeps its own copy.
        return { ...result, alerts: [...result.alerts], changes: [...result.changes], ...(come && !result.failed && !result.removed ? { answers: come() } : {}) };
      }, request);
      return {
        turns: outcomes,
        stoppedBy,
        start,
        end: (outcomes[outcomes.length - 1] as TurnResult).summary,
        alerts: outcomes.reduce((n, t) => n + t.alerts.length, 0),
        automatedChanges: outcomes.reduce((n, t) => n + t.changes.filter((c) => c.mode !== 'manual').length, 0),
      };
    },
    identity,
    forecastPacket(state) {
      const { ledger } = state.bank;
      // Opening capital, tax lookback, current quarter, trailing income and display history.
      // Keep original period numbers. No projection reads a past journal entry.
      const keep = Math.max(config.tax.valuationAllowance.lookbackMonths, config.player.summaryMonths, 3 * MONTHS_PER_YEAR);
      const periods = ledger.periods.length > keep + 1
        ? ledger.periods.slice(0, 1).concat(ledger.periods.slice(-keep)) : ledger.periods;
      const compact = { ...ledger, periods, journal: [], journalOffset: ledger.journalOffset + ledger.journal.length };
      const copy = forecastState({ ...withoutParentHistory(state), bank: { ...state.bank, ledger: compact } });
      return encodeSave(catalog, copy, null, identity(), true);
    },
    loadForecast: bytes => decodeSave(catalog, bytes, regional, industry, markets, identity(), true, shocks),
    save: (state, savedAt = null) => encodeSave(catalog, state, savedAt, identity()),
    saveProblem: (state) => gameProblem(catalog, state, identity(), regional, industry, markets, shocks),
    load: (bytes) => decodeSave(catalog, bytes, regional, industry, markets, identity(), false, shocks),
    hash: (state) => stateHash(state),
    project: (state, months) => forecast(state, { months }).months,
    forecast,
    forecastState,
    fan(state, months) {
      const paths = config.outlook.fan.paths;
      checkedMonths(state, months);
      const runs: Projection[] = [];
      const master = parseSeed(state.meta.seed);
      for (let k = 0; k < paths; k++) {
        const economy = state.macro ? fanPath(catalog.macro, state.macro, startOf(state), months, master, k) : null;
        runs.push(along(state, economy, months));
      }
      const monthsAhead = Array.from({ length: months }, (_, i) => state.meta.monthIndex + i);
      const failures = runs.flatMap((run) => run.failure ? [run.failure] : []);
      const open = monthsAhead.map((month) => runs.filter((run) => !run.failure || run.failure.month > month));
      const survivors = open.map((paths) => paths.length);
      const figures = Object.fromEntries(
        FAN_FIGURES.map((figure) => {
          const band = { p10: [] as (number | null)[], p50: [] as (number | null)[], p90: [] as (number | null)[] };
          open.forEach((paths, i) => {
            const found = paths.map((run) => figure === 'cumulativeNetIncome'
              ? run.months.slice(0, i + 1).reduce((sum, s) => sum + s.netIncome, 0)
              : (run.months[i] as MonthSummary)[figure]).sort((a, b) => a - b);
            const pick = (q: number) => found[Math.floor(q * found.length)] ?? null;
            band.p10.push(pick(0.1));
            band.p50.push(pick(0.5));
            band.p90.push(pick(0.9));
          });
          return [figure, band];
        }),
      ) as unknown as Fan['figures'];
      return { paths, months: monthsAhead, figures, survivors, failures, shareClosed: failures.length / paths };
    },
    playAlong(state, path, months, options) {
      runner.drive(path, options?.runs === true, options?.failures === true);
      try {
        return Array.from({ length: months }, () => turn(runner, state));
      } finally {
        runner.drive(null);
      }
    },
  };
}
