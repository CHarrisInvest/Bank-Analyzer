import type { LoanMandates } from './loan-mandates';
import type { LoanResults } from './loan-results';
import type { ParticipantPair } from '../markets/loan-transfers';
import type {Management} from '../businesses/profit';
import type { EntityBooks } from '../businesses/books';
import type { BusinessBook, MortgageDesk } from '@denovo/config';
import {openingTrading} from '../corporate/trading';
import type { Access } from '../corporate/access';
import { openingCommon } from '../corporate/common';
import { openingValuation } from '../corporate/valuation';
import { openingRatings } from '../corporate/ratings';
import type { Distributions } from '../corporate/dividends';
import { organize, type Governance } from '../governance/model';
import { netAssets as openingEquity } from '../bank/measures';
import type { Close } from '../corporate/history';
/**
 * The whole game as one plain, serializable object (01_architecture.md §4.1). Phase 1 holds a
 * single player bank; the economy, markets and industry join in later phases.
 */
import { BUSINESS_MODELS, CHARTERS, ECONOMIC_VOLATILITIES, TENURES, type BusinessModel, type Charter, type ControlMode, type DecisionArea, type EconomicVolatility, type LiquidityLimit, type ManagementStyle, type PcaCategory, type Tenure } from '@denovo/config';
import type { MacroInitialState } from '@denovo/data-schema';
import { capitalize, createPlayerBank, type PlayerBank } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { surveyedDepositRate } from '../bank/demand';
import type { MarketRates } from '../bank/market-rates';
import { monthIndex } from '../core/ids';
import type { Cents } from '../core/money';
import { createCreditState, type CreditState } from '../credit/conditions';
import { initialStreamStates, parseSeed } from '../core/rng';
import type { MetaState } from '../core/tick';
import { marketRatesOf, pastRatesOf } from '../macro/rates';
import type { IndustryAssets, IndustryModel } from '../industry/model';
import { createIndustryState, type IndustryState } from '../industry/state';
import { createMacroState, type MacroState } from '../macro/state';
import { surveyDepositRange, surveyDepositRates } from '../markets/clearing';
import { createGuest, type Guest } from '../markets/guest';
import type { MarketAssets, MarketModel } from '../markets/model';
import { createMarketState, type MarketState } from '../markets/state';
import type { RegionalAssets, RegionalModel } from '../regional/model';
import { createRegionalState, type RegionalState } from '../regional/state';
import { NO_AUTOMATION, type Automation } from '../agents/assemble';
import { defaultSettings, type PlayerDecisions, type PlayerSettings } from './decisions';
import { createProgramsState, type ProgramsState } from './programs';
import { createRunsState, type RunsState } from './runs';
import { createSupervisionState, type SupervisionState } from './supervision';
import { createComplianceState, type ComplianceState } from './compliance';
import { createEnforcementState, type EnforcementState } from './enforcement';
import { createCraState, type CraState } from './cra';
import type { BusinessPlan } from './plan';
import { standalone, type Organization } from '../corporate/organization';
import { createApplicationsState, type ApplicationsState } from './applications';
import { createInsuranceState, type InsuranceState } from './assessments';
import { createThresholdsState, type ThresholdsState } from './thresholds';
import { createStaffState, type StaffState } from './staffing';
import { createOperationsState, type OperationsState } from './operations';
import { createCustomersState, type CustomersState } from './customers';
import { createSatisfactionState, type SatisfactionState } from './satisfaction';
import { createMarketingState, type MarketingState } from './marketing';
import { createTechnologyState, type TechnologyState } from './technology';
import type { Shocks } from '../shocks/disasters';
import { createIncidentsState, type IncidentsState } from './incidents';
import { addOffice, capitalize as capitalizePremises, createPremisesState, officeOutlay, type PremisesState } from './premises';
import { cents } from '../core/money';

/** The data a game starts from, built by the data pipeline and loaded by the host. */
export interface EngineAssets {
  readonly dataVersion?: string;
  /** Where the national economy stands at the start (`macro/initial-state.json`). */
  readonly macro: MacroInitialState;
  /** How each county responds to the nation, and its hazards (`markets/regional.*`). Without it a game has no regional economy. */
  readonly regional?: RegionalAssets;
  /** Every bank as its filings showed it (`institutions/banks.json`, `institutions/seeds.*`). Without it a game has no other banks. */
  readonly industry?: IndustryAssets;
  /** The county markets: offices, deposit pools, credit unions and loan markets. Used only together with `industry`. */
  readonly markets?: MarketAssets;
}

export interface NewGameSetup {
  readonly seed: string;
  readonly bankName: string;
  /** State or territory of the bank's home county, by postal abbreviation. */
  readonly homeState: string;
  /** Deposits of every institution in the home county, dollars. */
  readonly countyDeposits: number;
  readonly commonStock: Cents;
  readonly surplus: Cents;
  readonly preOpeningCosts: Cents;
  /**
   * Market rates for an engine without starting data: they are then held for the whole game (a
   * frozen economy, for tests of the bank's own mechanics). An engine with starting data takes
   * its rates from the economy and refuses these.
   */
  readonly rates?: MarketRates;
  /** How eventful the economy is. */
  readonly volatility?: EconomicVolatility;
  readonly style?: ManagementStyle;
  /** Name of the home county, for display. */
  readonly countyName?: string;
  /**
   * Position of the home county among the counties of the market data. With it, and with the
   * county markets, the bank wins its deposits and loans in that county's markets; without
   * either it is given a share of `countyDeposits` as before the markets were cleared.
   */
  readonly homeCounty?: number;
  readonly charter?: Charter;
  /** The number on the charter; the seed of the bank's seal. */
  readonly charterNumber?: number;
  /** Sets the products the bank opens with. Left out, every product in the catalog is offered. */
  readonly businessModel?: BusinessModel;
  /** How the first branch, the main office, is had (21 §6): leased and fitted out, an existing building bought, or built (the bank opening in a modular building beside the site until it is done). Left out, as `player/new-game.json` has it. */
  readonly firstBranch?: Tenure;
}

/** What was fixed when the bank was founded. */
export interface FoundingRecord {
  bankName: string;
  homeState: string;
  countyName: string;
  /** Position of the home county among the counties of the market data; null in a game started without one. */
  homeCounty: number | null;
  countyDeposits: number;
  /** The charter the bank holds: the one it was founded with, until a conversion is granted (`applications.ts`). */
  charter: Charter;
  charterNumber: number;
  /** Null when the game was started without one (headless runs): every product offered. */
  businessModel: BusinessModel | null;
  volatility: EconomicVolatility;
  /** How the first branch was had. */
  firstBranch: Tenure;
}

export const ALERT_KINDS = ['borrowedFunds', 'securitiesSoldForCash', 'cashBelowMinimum', 'loansTurnedAway', 'lendersAtCapacity', 'propertyConcentration', 'nonperformingLoans', 'overLendingLimit', 'largeLoanDowngraded', 'largeLoanLeft', 'largeLoanBehind', 'largeLoanChargedOff', 'propertyTaken', 'propertySold', 'approvalGranted', 'approvalRefused', 'partnerOffers', 'partnerRecordWorse', 'participationDeclined', 'brokeredRefused', 'depositsUnsecured', 'depositRatesCapped', 'depositsForRate', 'moneyFundsDrawing', 'interchangeCapped', 'advanceRefused', 'fedFundsLinesCut', 'discountWindowUsed', 'collateralShort', 'liquidityLimitBreached', 'heldToMaturityTainted', 'investmentPolicyBreached', 'unrealizedLossesLarge', 'rateRiskLimitBreached', 'rateAssumptionOff', 'hedgeRefused', 'hedgesBeyondHedged', 'runRiskElevated', 'depositRun', 'depositRunEnded', 'banksRunOn', 'emergencyFacilityOpened', 'netInterestNegative', 'notWellCapitalized', 'deNovoLeverageShortfall', 'capitalBelowTarget', 'cblrGrace', 'cblrLeft', 'examScheduled', 'examReport', 'examFindings', 'findingsMet', 'findingsPastDue', 'civilMoneyPenalty', 'propertyPastLimit', 'hedgesUndesignated', 'enforcementAction', 'enforcementLifted', 'problemBankListed', 'problemBankDelisted', 'capitalRestoration', 'growthHeld', 'planDeparture', 'craReport', 'approvalLost', 'insuranceRate', 'thresholdCrossed', 'banksClosed', 'systemicRiskException', 'specialAssessment', 'criticallyUndercapitalized', 'liquidityFailure', 'capitalFailure', 'lendingHeld', 'satisfactionLow', 'satisfactionFlight', 'satisfactionRecovered', 'marketingFairLending', 'technologyLive', 'platformAging', 'operationalIncident', 'feesAtRisk', 'branchesShort', 'organization', 'disasterStruck', 'officesStruck', 'supplierFailed'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

/** Something the month produced that the player should see. Wording is the UI's, keyed by kind. */
export interface Alert {
  readonly kind: AlertKind;
  readonly severity: 'red' | 'amber';
  readonly month: number;
  /** Cents, where the alert is about an amount. For `depositRun`: what the run took this month; for `depositRunEnded`: what it took in all; for `banksRunOn`: the deposits of the banks runs began at. */
  readonly amount?: number;
  /**
   * Decimal, where it is about a ratio; for `propertyConcentration`, how many times the supervisors' guidance the bank's lending stands at; for `partnerOffers`, `partnerRecordWorse`, `approvalGranted` and `approvalRefused`, how many.
   * For `runRiskElevated`: the bank's run score; for `depositRun`: the share of its uninsured deposits the month took; for `banksRunOn`: how many banks; for `emergencyFacilityOpened`: the months it stays open.
   */
  readonly ratio?: number;
  /** For `liquidityLimitBreached`: the limit the bank now stands outside, with the measure in `ratio` (days, for the survival horizon). For `loansTurnedAway`: the limit on liquidity that lending was held to, where it was one of the board's limits and not the bank's money that turned borrowers away. */
  readonly limit?: LiquidityLimit;
  /**
   * For `investmentPolicyBreached`: the limit of the investment policy the portfolio now stands outside ("duration", "sector.mortgage", "class.corp_ig"), with the measure in `ratio` (years, for the duration; otherwise a share of the portfolio).
   * For `rateRiskLimitBreached`: the limit on interest-rate risk the bank now stands outside ("netInterestIncome.200", "economicValue.300": the measure, and the move in rates in basis points), with what such a move would do to the measure in `ratio` (below zero: a fall).
   * For `rateAssumptionOff`: which assumption about deposits without a term ("beta", "decay"), with what the deposits have done in `ratio` (a beta; a share leaving in a year) and what was assumed in `assumed`.
   * For `hedgesBeyondHedged`: what the hedges are set against ("fixedAssets", "floatingAssets", "funding"), with how far their notional stands beyond it in `amount`.
   * For `hedgesUndesignated`: the same, with the notional to be taken out of hedge accounting at the next month's mark in `amount`.
   * For `examFindings`, `findingsMet` and `findingsPastDue`: the kinds of finding (`FINDING_KINDS`) joined by commas, with how many in `ratio`.
   * For `civilMoneyPenalty`: the program (`COMPLIANCE_PROGRAMS`), or "consentOrder" for the penalty that comes with one, with the penalty in `amount`.
   * For `enforcementAction` and `enforcementLifted`: the action now in force (`ENFORCEMENT_ACTIONS`), with the one before in `assumed` (its position) and, for a report, its composite in `ratio`.
   * For `growthHeld`: what holds the bank's growth ("pca", "formal", "consent", "plan", "planFunding"), with the cap on its assets in `amount` where there is one.
   * For `planDeparture`: how far assets stood from the business plan's in `ratio` (below zero: under it), and wholesale funding's share over the plan's in `assumed`.
   * For `craReport`: the rating of an evaluation under the Community Reinvestment Act (`CRA_RATINGS`), then after a semicolon the size it was evaluated at (`CRA_SIZES`), then each test's rating as `test:rating` joined by commas (`satisfactory;small;lending:highSatisfactory`).
   * For `approvalGranted` and `approvalRefused`: the kinds of application decided (`APPLICATION_KINDS`) joined by commas, with how many in `ratio`. For `approvalLost`: the approvals to lend under a guarantee withdrawn, by id, and "brokeredWaiver" where the waiver to take brokered deposits lapsed, joined by commas, with how many in `ratio`.
   * For `propertyPastLimit`: what is held past the limit in `amount`, and the most months any property has been held in `ratio`.
   * For `insuranceRate`: how the FDIC now prices the bank's deposit insurance (`ASSESSMENT_PRICINGS`), then after a semicolon its risk category where it is newly insured (1 to 4; 0 otherwise), with the rate a year in `ratio` and the rate it replaced in `assumed`, both decimal.
   * For `lendingHeld`: what held the month's new loans back while lending is not run by hand (`GATE_HOLDS`: "construction" or "commercialRealEstate" at the cap on them, "cet1" or "total" at the bank's own capital target), with what was held back in `amount`.
   * For `satisfactionLow`, `satisfactionFlight` and `satisfactionRecovered`: the score (`SATISFACTION_SCORES`), with where it stands in `ratio` (0 to 100).
   * For `marketingFairLending`: lending marketing's share in low- and moderate-income counties over the assessment area's, in `ratio`.
   * For `feesAtRisk`: the score (`SATISFACTION_SCORES`) a department head finds near or under its floor on fees, with where it stands in `ratio` and the floor in `assumed`.
   * For `branchesShort`: the offices (by id) a department head or a policy flags as contributing less than the least they should, joined by commas, with how many in `ratio`, the least of their contributions a year in `amount` (cents) and the least they should make in `assumed` (dollars).
   * For `technologyLive`: what went live, a platform and its tier ("core:standard": a conversion or a refresh done) or an upgrade ("upgrade:dataWarehouse").
   * For `platformAging`: the platform (`PLATFORMS`) grown old, with its age in years in `ratio`.
   * For `operationalIncident`: the kind of incident (`INCIDENT_KINDS`; "keyPerson:consumer" names the kind of loan whose lenders left), with what it cost in `amount` (cents; none for lenders leaving) and, for lenders leaving, how many in `ratio`.
   * For `disasterStruck`: the hazards that struck the bank's counties (`REGIONAL_HAZARDS`) joined by commas, with what was destroyed there in `amount`, the largest share of a county's buildings in `ratio` and how many counties in `assumed`.
   * For `officesStruck`: how many of the bank's offices storms shut in `ratio`, the most months any is shut for in `assumed`, and what repairs and clearing up cost in `amount`.
   * For `loansTurnedAway`: "undrawnLines" where the money left stands behind lines already promised, "growthHeld" where the hold on the bank's growth left it no more to lend (where it is a limit of the board's, that is in `limit`).
   * For `supplierFailed`: the company in `policy`, what it cost the bank in `amount` and the months its work stops in `ratio`.
   * For `thresholdCrossed`: the thresholds first crossed (their ids, `craIntermediate` and `craLarge` for the act's sizes) joined by commas, with what they cost once in `amount` (cents) and a year in `assumed` (dollars), at today's prices.
   */
  readonly policy?: string;
  readonly assumed?: number;
}

/** One line of the month change list: a control that moved, a mode that changed, or an action taken. */
export interface ChangeEntry {
  readonly month: number;
  readonly area: DecisionArea | 'corporate';
  /** Who made the change: the player (manual), their policy, or the department head. */
  readonly mode: ControlMode;
  readonly kind: 'setting' | 'mode' | 'action';
  /** The control or action, e.g. "depositRate.savings" or "securities.invested". */
  readonly control: string;
  readonly from?: number | string | boolean;
  readonly to: number | string | boolean;
  readonly unit: 'rate' | 'level' | 'share' | 'months' | 'days' | 'cents' | 'flag' | 'text';
  /** Why a policy or a department head made the change (26_automation_and_delegation.md §5). Wording is the UI's, keyed by code. */
  readonly reason?: ChangeReason;
  /** What the change is estimated to do. */
  readonly effect?: ChangeEffect;
}

export const CHANGE_REASONS = ['followedMarket', 'fundingShort', 'fundingAmple', 'fundingInBand', 'cashBelowMinimum', 'cashToSpare', 'cashAboveTarget', 'tookCharge', 'lendersTightening', 'loansFallingBehind', 'creditEased', 'returnBelowFloor', 'returnAboveFloor', 'pipelineFull', 'pipelineCleared', 'mortgagesOverCap', 'mortgagesUnderCap', 'loanGrade', 'outsideLiquidityLimit', 'borrowedOvernight', 'rateRiskOutside', 'hedgeWorksAgainst', 'hedgesOverBand', 'hedgesUnderBand', 'programWeak', 'programRestored', 'partnersOutgrowOversight', 'belowCapitalTarget', 'losingMoney', 'backInProfit', 'satisfactionUnderFloor', 'satisfactionRestored', 'paybackOverCeiling', 'paybackUnderCeiling', 'marginalWorth', 'creativeTired', 'platformAged', 'bankGrown', 'inHouseBetter', 'vendorBetter', 'officeWorn'] as const;

/** The reason for an automated change, with the figures it turned on. */
export interface ChangeReason {
  readonly code: (typeof CHANGE_REASONS)[number];
  /** Loans as a share of deposits and capital when the decision was made, and the band it is steered between. */
  readonly ratio?: number;
  readonly low?: number;
  readonly high?: number;
  /**
   * The figure a rule turned on, and what it was measured against: a share of loans late and its usual share, a return and its floor, mortgages held and their cap;
   * where the bank stood against one of the board's limits and the limit (`outsideLiquidityLimit`, `rateRiskOutside`, `hedgeWorksAgainst`); the share hedged and the band's end (`hedgesOverBand`, `hedgesUnderBand`); for `borrowedOvernight`, what was owed, cents;
   * where a compliance program stood and the standard (`programWeak`, `programRestored`); for `belowCapitalTarget`, how far the bank stood under the target named in `item` ("leverage"), cents of average assets; the level of third-party risk a year's lending through partners calls for, and where the program stood (`partnersOutgrowOversight`).
   * Phase 7's areas: the bank's net income over the last twelve months, cents, against 0 (`losingMoney`, `backInProfit`); a score of satisfaction and the floor (`satisfactionUnderFloor`, `satisfactionRestored`);
   * the months a customer won at the margin takes to pay back, and the ceiling (`paybackOverCeiling`, `paybackUnderCeiling`); what a target's customer is worth over its cost at the margin, and the mean of it
   * over every target spent on (`marginalWorth`); the months a channel's creative has run (`creativeTired`); a platform's age in months, and the months it is refreshed at (`platformAged`); the bank's assets in
   * cents of its opening, and the size named for what was ordered (`bankGrown`); a back-office function's quality in-house at the bank's size, and a vendor's (`inHouseBetter`, `vendorBetter`); an office's
   * appeal against new, and the level it is remodelled at (`officeWorn`).
   */
  readonly value?: number;
  readonly limit?: number;
  /**
   * What the figures are of, where a rule turns on more than one thing: the limit on liquidity by id ("liquidity", "survivalDays", "concentration"); the limit on interest-rate risk and the way rates would move
   * ("netInterestIncome.200.down": the measure, the move in basis points, up or down); what the hedges are set against ("fixedAssets", "floatingAssets").
   */
  readonly item?: string;
}

/**
 * The estimated effect of an automated change: a year's interest on the balances a deposit
 * rate applies to, in cents (more paid is positive), or the change in new lending a loan
 * pricing move brings, as a share of what the bank would have lent.
 */
export interface ChangeEffect {
  readonly kind: 'annualInterestCost' | 'newLendingShare';
  readonly amount: number;
}

/** Month-end figures kept for the Home screen and recaps. Money in cents. */
export interface MonthSummary {
  readonly month: number;
  readonly totalAssets: number;
  readonly cash: number;
  readonly loans: number;
  readonly securities: number;
  readonly deposits: number;
  /** Everything borrowed that is not a deposit: federal funds, repurchase agreements, advances and the discount window. */
  readonly borrowed: number;
  readonly equity: number;
  /** Combined marginal tax rate at close, independent of exemptions and NOL use. */
  readonly taxRate: number;
  readonly netInterestIncome: number;
  readonly provision: number;
  readonly noninterestExpense: number;
  readonly pretaxIncome: number;
  readonly netIncome: number;
  readonly leverageRatio: number;
  readonly category: PcaCategory;
  readonly wellCapitalized: boolean;
  /** The risk-based ratios beside the leverage ratio, decimal: nothing where nothing is at risk. */
  readonly cet1Ratio: number;
  readonly totalRatio: number;
  /** Loans charged off in the month less what was recovered on loans charged off before. */
  readonly netChargeOffs: number;
}

export interface GameState {
  meta: MetaState;
  setup: FoundingRecord;
  rates: MarketRates;
  bank: PlayerBank;
  settings: PlayerSettings;
  /** What the last resolved month ran with; null before the first. */
  decisions: PlayerDecisions | null;
  /** The last resolved month's change list and alerts. */
  changes: ChangeEntry[];
  alerts: Alert[];
  /** Latest month ends, oldest first. */
  summaries: MonthSummary[];
  /** Consecutive month ends spent critically undercapitalized. */
  criticalMonths: number;
  status: 'active' | 'failed' | 'removed';
  failure: { month: number; reason: 'liquidity' | 'capital' } | null;
  /** The national economy; null in a game whose rates are frozen. */
  macro: MacroState | null;
  /** The regional economy; null in a game without one (no regional data, or a frozen economy). */
  regional: RegionalState | null;
  /** The other banks; null in a game without them (no starting data for them). */
  industry: IndustryState | null;
  /** Remaining AI limits and county links, never the month's provisional orders. */
  loanMandates?: LoanMandates;
  participantPairs?: ParticipantPair[];
  /** What became of what the player signed for the last month; absent where it signed nothing. */
  loanResults?: LoanResults;
  /** The county markets; null in a game without the other banks or without market data. */
  markets: MarketState | null;
  /** The bank's own place in the county markets: its offices, and what it holds and faces in each of its counties. Null where it is not in them. */
  franchise: Guest | null;
  /** The factors lenders share beyond the economy's drivers of default, and where the bank's own counties last stood against the nation. */
  credit: CreditState;
  /** Where the bank's automated pricing stands; nothing while both pricing areas are run by hand. */
  automation: Automation;
  /** Approvals for guaranteed lending, partners and their offers, and parts of other banks' loans on offer (07 §13-§15). */
  programs: ProgramsState;
  /** Deposit runs (08 §8): the alarm among depositors everywhere, the emergency facility, and where the bank stands with its own depositors. */
  runs: RunsState;
  /** Examinations (10 §6): the bank's ratings, its exam cycle, the reports so far and the examiners' findings. */
  supervision: SupervisionState;
  /** Compliance programs (10 §12): where each stands, what examiners read beside them, and civil money penalties. */
  compliance: ComplianceState;
  /** Enforcement (10 §4.1, §6.3): the action in force and its history, the problem bank list, and what prompt corrective action's limits read. */
  enforcement: EnforcementState;
  /** The de novo business plan the regulator approved (10 §5), quarter by quarter beside the bank's own figures; null in a game started without one. */
  plan: BusinessPlan | null;
  /** The Community Reinvestment Act (10 §13): the bank's ratings, its evaluation cycle and the record since its last evaluation. */
  cra: CraState;
  /** Applications to regulators and lenders (10 §5, §7, §11): those pending, those decided, the waiver to take brokered deposits, and membership of the Home Loan Bank granted and not yet taken up. */
  organization: Organization;
  governance: Governance;
  ratings: ReturnType<typeof openingRatings>;
  access: Access[];
  trading:ReturnType<typeof openingTrading>;
  common: ReturnType<typeof openingCommon>;
  valuation: ReturnType<typeof openingValuation>;
  distributions: Distributions;
  closes: Close[];
  applications: ApplicationsState;
  businesses: BusinessBook;
  mortgages?: MortgageDesk[];
  management: Management;
  entityBooks?: EntityBooks;
  /** Deposit insurance (10 §8): how the FDIC prices the bank for the quarter, and the month's assessment. */
  insurance: InsuranceState;
  /** Size thresholds (10 §9): the bank's assets at its quarter ends, and the thresholds it stands over and has crossed. */
  thresholds: ThresholdsState;
  /** Staffing (13 §2): the people on staff by function and the lenders by kind of loan, what the work called for, and what they are paid. */
  staff: StaffState;
  /** Premises, vendors and the back office (13 §3, §4, §6): the head office's seats and the space leased for it, and the month's costs by part. */
  operations: OperationsState;
  /** Customers (11 §1): by kind, how many, what they hold, products each and the share for whom the bank is primary; what is sold to them and what they bring. */
  customers: CustomersState;
  /** Customer satisfaction (11 §2): the retail and commercial scores, their targets and what each driver adds, incidents fading, and where the player was last told they stood. */
  satisfaction: SatisfactionState;
  /** Marketing and brand (11 §4): working spend by channel, creative, brand at county, media market and national level, the channels' prices in the bank's focus, the last month's and year's results, and the compliance overlay. */
  marketing: MarketingState;
  /** Technology (13 §4): each platform's tier, age and any conversion under way, and the upgrades ordered and live. */
  technology: TechnologyState;
  /** Operational losses and incidents (13 §9): the month's losses, the year's, the incidents met and what examiners read of staffing. */
  incidents: IncidentsState;
  /** Storms, floods and fires (04 §5): what struck which county, for as long as it does anything. Absent until something has. */
  shocks?: Shocks;
  /** Premises (13 §6, §7): the bank's offices one by one, how each is had, and the books of its land, buildings, fit-outs and software. */
  premises: PremisesState;
}

/**
 * The starting rates, checked and rebuilt field by field: a month must never start from a rate
 * that is not a number, and the state's layout (and so its hash) must not depend on the order
 * the caller happened to list the rates in.
 */
function checkedRates(rates: MarketRates): MarketRates {
  const finite = (name: string, value: number): number => {
    if (!Number.isFinite(value)) throw new RangeError(`starting rate ${name} must be a number, got ${value}`);
    return value;
  };
  const { curveMonths, curveYields } = rates;
  if (curveMonths.length === 0 || curveMonths.length !== curveYields.length) throw new RangeError('the starting Treasury curve needs one yield for each maturity');
  curveMonths.forEach((months, i) => {
    if (!(months > 0) || !Number.isFinite(months) || (i > 0 && months <= (curveMonths[i - 1] as number))) throw new RangeError('the starting Treasury curve must list its maturities in ascending order');
  });
  return {
    fedFunds: finite('fedFunds', rates.fedFunds),
    iorb: finite('iorb', rates.iorb),
    sofr: finite('sofr', rates.sofr),
    prime: finite('prime', rates.prime),
    mortgage30y: finite('mortgage30y', rates.mortgage30y),
    curveMonths: [...curveMonths],
    curveYields: curveYields.map((y, i) => finite(`curve yield ${i}`, y)),
  };
}

export function newGameState(catalog: Catalog, setup: NewGameSetup, assets: EngineAssets | null = null, regional: RegionalModel | null = null, industry: IndustryModel | null = null, markets: MarketModel | null = null): GameState {
  if (setup.bankName.trim() === '') throw new RangeError('the bank needs a name');
  if (!Object.hasOwn(catalog.config.states.foreclosure, setup.homeState)) throw new RangeError(`unknown home state "${setup.homeState}"`);
  if (!(setup.countyDeposits > 0) || !Number.isFinite(setup.countyDeposits)) throw new RangeError(`county deposits must be a positive amount, got ${setup.countyDeposits}`);
  const volatility = setup.volatility ?? catalog.config.newGame.defaultVolatility;
  if (!ECONOMIC_VOLATILITIES.includes(volatility)) throw new RangeError(`unknown economic volatility "${String(volatility)}"`);
  if (assets && setup.rates) throw new RangeError('this engine takes its starting rates from the starting data; a new game cannot supply its own');
  if (!assets && !setup.rates) throw new RangeError('a new game needs starting rates when the engine has no starting data');
  const macro = assets ? createMacroState(catalog.macro, assets.macro, volatility) : null;
  const rates = macro ? marketRatesOf(catalog.macro, macro) : checkedRates(setup.rates as MarketRates);
  const charter = setup.charter ?? catalog.config.newGame.defaultCharter;
  if (!CHARTERS.includes(charter)) throw new RangeError(`unknown charter "${String(charter)}"`);
  if (setup.businessModel !== undefined && !BUSINESS_MODELS.includes(setup.businessModel)) throw new RangeError(`unknown business model "${String(setup.businessModel)}"`);
  const charterNumber = setup.charterNumber ?? 0;
  if (!Number.isInteger(charterNumber) || charterNumber < 0) throw new RangeError(`the charter number must be a whole number, got ${charterNumber}`);
  const homeCounty = setup.homeCounty ?? null;
  // The first branch, the main office, had as the new game chose: what is bought for it is capitalized at opening; one built is done some months on.
  const firstBranch = setup.firstBranch ?? catalog.config.newGame.firstBranch;
  if (!TENURES.includes(firstBranch) || !catalog.config.offices.kinds.branch.tenures[firstBranch]) throw new RangeError(`a first branch cannot be had as "${String(firstBranch)}"`);
  const premises = createPremisesState();
  const outlay = officeOutlay(catalog, markets?.assets ?? null, homeCounty, 'branch', firstBranch, 0);
  if (!outlay) throw new RangeError(`a first branch cannot be had as "${firstBranch}"`);
  const built = firstBranch === 'build' ? outlay.leadMonths : 0;
  const main = addOffice(catalog, premises, { id: premises.nextId++, county: homeCounty ?? -1, kind: 'branch', tenure: firstBranch === 'lease' ? 'lease' : 'own', opened: 0, main: true, modularUntil: built > 0 ? built : -1 }, 0);
  const premisesCost = capitalizePremises(catalog.config.offices, premises, main.id, outlay, 0, built, firstBranch === 'lease' ? catalog.config.offices.leaseMonths : 0);
  const bank = createPlayerBank(catalog, setup.bankName);
  const organization=standalone(catalog,setup.commonStock);
  capitalize(catalog, bank, { homeState: setup.homeState, commonStock: setup.commonStock, surplus: setup.surplus, preOpeningCosts: setup.preOpeningCosts, premises: cents(premisesCost) });
  // Its depositors' holdings are as the markets were measured, at the policy rate the game starts with: money moves between kinds of account as rates move from there.
  bank.deposits.shiftReference = rates.fedFunds;
  // What a card purchase and its fees come to rises with consumer prices from the day the bank opens.
  if (macro) bank.fees.priceReference = macro.values[catalog.macro.layout.at.consumerPriceIndex] as number;
  const banks = industry ? createIndustryState(industry, rates, macro ? pastRatesOf(catalog.macro, macro) : undefined) : null;
  if (homeCounty !== null && markets && (!Number.isInteger(homeCounty) || homeCounty < 0 || homeCounty >= markets.counties)) throw new RangeError(`the home county must be one of the ${markets.counties} counties, got ${homeCounty}`);
  const held = banks && industry && markets ? createMarketState(markets, industry, banks) : null;
  // A bank in the county markets opens knowing what the banks of its home county pay.
  const franchise = banks && industry && markets && held && homeCounty !== null ? createGuest(homeCounty, markets.segments.length, markets.loanMarkets.length) : null;
  if (franchise && markets && industry && held && banks) {
    franchise.survey = surveyDepositRates(markets, industry, held, banks, franchise.counties);
    franchise.surveyRange = surveyDepositRange(markets, industry, held, banks, franchise.counties);
  }
  const startingRates = catalog.deposits.map((_, i) => surveyedDepositRate(catalog, rates, i, franchise?.survey));
  return {
    meta: { seed: setup.seed, monthIndex: monthIndex(0), rng: initialStreamStates(parseSeed(setup.seed)) },
    setup: {
      bankName: setup.bankName,
      homeState: setup.homeState,
      countyName: setup.countyName ?? '',
      homeCounty,
      countyDeposits: setup.countyDeposits,
      charter,
      charterNumber,
      businessModel: setup.businessModel ?? null,
      volatility,
      firstBranch,
    },
    rates,
    bank,
    settings: defaultSettings(catalog, startingRates, setup.style, setup.businessModel),
    decisions: null,
    changes: [],
    alerts: [],
    summaries: [],
    criticalMonths: 0,
    status: 'active',
    failure: null,
    macro,
    regional: macro && regional ? createRegionalState(regional, catalog.macro, macro) : null,
    industry: banks,
    markets: held,
    franchise,
    credit: createCreditState(catalog.credit, macro && regional ? regional.areaCount : null),
    automation: { ...NO_AUTOMATION },
    programs: createProgramsState(catalog),
    runs: createRunsState(),
    supervision: createSupervisionState(catalog),
    compliance: createComplianceState(catalog),
    enforcement: createEnforcementState(),
    cra: createCraState(catalog),
    closes: [],
    organization,
    ratings: openingRatings(),
    access: [],
    trading:openingTrading(),
    common:openingCommon(catalog,organization),
    valuation: openingValuation(),
    distributions: { mandates: [], orders: [], next: 1, events: [] },
    governance: organize(catalog, openingEquity(catalog, bank.ledger.balances)),
    applications: createApplicationsState(),
    businesses: { next: 1, cases: [], events: [] },
    management: {method:"revenue",pending:null,history:[]},
    insurance: createInsuranceState(catalog),
    thresholds: createThresholdsState(),
    staff: createStaffState(catalog),
    operations: createOperationsState(),
    customers: createCustomersState(catalog),
    satisfaction: createSatisfactionState(catalog.config.satisfaction),
    marketing: createMarketingState(),
    technology: createTechnologyState(catalog.config.technology),
    incidents: createIncidentsState(),
    premises,
    // The engine's new game approves the plan from the game's projection.
    plan: null,
  };
}
