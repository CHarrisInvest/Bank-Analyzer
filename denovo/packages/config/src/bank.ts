import { loanMarket, type LoanMarketConfig } from './loan-market';
import {syndications} from './syndications';
import {swaps} from './swaps';
import {capitalMarkets} from './capital-markets';
import {investmentBank} from './investment-bank';
import {insurerConfig} from './insurer';
import {communityConfig} from './community';
import {taxCreditsConfig,type TaxCreditsConfig} from './tax-credits';
import {titleCompanyConfig} from './title-company';
import {dataServices} from './data-services';
import {securitization} from './securitization';
import {merchant} from './merchant';
import {baas} from './baas';
import {ndfi} from './ndfi';
import {abl} from './abl';
import {warehouse} from './warehouse';
import {correspondent} from './correspondent';
import {equipmentConfig} from './equipment';
import {dealerConfig} from './dealer';
import {brokerageConfig} from "./brokerage";
import {agencyConfig} from './agency';
import {wealthConfig} from "./wealth";
import {trustConfig} from "./trust";
import {issuingConfig} from './issuing';
import {cardConfig} from './cards';
import {treasuryConfig} from './treasury';
import {sbaConfig} from './sba';
import {servicingConfig} from './servicing';
import {mortgageConfig} from './mortgage';
import {profitConfig} from './profit';
import {serviceConfig} from './service';
import { authority } from './authority';
import {trading} from './trading';
import { access } from './access';
import { common } from './common';
import { valuation } from './valuation';
import { instruments } from './instruments';
import { governanceConfig } from './governance';
/**
 * Everything the engine reads, in one object: the config a game is built on. Tests, the command
 * line tools and the app all start from `bankConfig`, so a new config file is named here and
 * nowhere else. A test that needs a different figure spreads it: `{ ...bankConfig, funnel: ... }`.
 */
import { applicationsConfig, chartersConfig, type ApplicationsConfig, type ChartersConfig } from './applications';
import { assessmentsConfig, thresholdsConfig, type AssessmentsConfig, type ThresholdsConfig } from './assessments';
import { borrowingConfig, type BorrowingConfig } from './borrowing';
import { coaConfig, type CoaConfig } from './coa';
import { complianceConfig, type ComplianceConfig } from './compliance';
import { craConfig, type CraConfig } from './cra';
import { cohortsConfig, type CohortsConfig } from './cohorts';
import { creditConfig, tiersConfig, type CreditConfig, type TiersConfig } from './credit';
import { depositBehaviorConfig, type DepositBehaviorConfig } from './deposit-behavior';
import { enforcementConfig, type EnforcementConfig } from './enforcement';
import { resolutionConfig, type ResolutionConfig } from './resolution';
import { examsConfig, type ExamsConfig } from './exams';
import { feesConfig, type FeesConfig } from './fees';
import { capitalConfig, opexConfig, taxConfig, type CapitalConfig, type OpexConfig, type TaxConfig } from './finance';
import { funnelConfig, type FunnelConfig } from './funnel';
import { gameConfig, type GameConfig } from './game';
import { hedgesConfig, type HedgesConfig } from './hedges';
import { industryConfig, type IndustryConfig } from './industry';
import { industryCostsConfig, type IndustryCostsConfig } from './industry-costs';
import { industryBusinessesConfig, type IndustryBusinessesConfig } from './industry-businesses';
import { investmentConfig, type InvestmentConfig } from './investment';
import { rateRiskConfig, type RateRiskConfig } from './rate-risk';
import { macroModelConfig, type MacroModelConfig } from './macro';
import { marketDynamicsConfig, type MarketDynamicsConfig } from './market-dynamics';
import { marketStructureConfig, type MarketStructureConfig } from './markets';
import { materialConfig, type MaterialConfig } from './material';
import { officesConfig, type OfficesConfig } from './network';
import { newGameConfig, type NewGameConfig } from './new-game';
import { outlookConfig, type OutlookConfig } from './outlook';
import { liquidityConfig, type LiquidityConfig } from './liquidity';
import { runsConfig, type RunsConfig } from './runs';
import { playerDefaults, type PlayerDefaults } from './player';
import { policiesConfig, type PoliciesConfig } from './policies';
import { prepaymentConfig, type PrepaymentConfig } from './prepayment';
import { depositProducts, loanProducts, securitiesConfig, type DepositProduct, type LoanProduct, type SecuritiesConfig } from './products';
import { programsConfig, type ProgramsConfig } from './programs';
import { regionalModelConfig, type RegionalModelConfig } from './regional';
import { salesConfig, type SalesConfig } from './sales';
import { segmentsConfig, type SegmentsConfig } from './segments';
import { staffingConfig, type StaffingConfig } from './staffing';
import { operationsConfig, type OperationsConfig } from './operations';
import { customersConfig, type CustomersConfig } from './customers';
import { satisfactionConfig, type SatisfactionConfig } from './satisfaction';
import { marketingConfig, type MarketingConfig } from './marketing';
import { technologyConfig, type TechnologyConfig } from './technology';
import { incidentsConfig, type IncidentsConfig } from './incidents';
import { shocksConfig, type ShocksConfig } from './shocks';
import { standinConfig, type StandinConfig } from './standin';
import { wholesaleDepositsConfig, type WholesaleDepositsConfig } from './wholesale-deposits';
import { statesConfig, workoutsConfig, type StatesConfig, type WorkoutsConfig } from './workouts';

export interface BankConfig {
  readonly coa: CoaConfig;
  readonly cohorts: CohortsConfig;
  readonly loanProducts: readonly LoanProduct[];
  readonly depositProducts: readonly DepositProduct[];
  readonly securities: SecuritiesConfig;
  /** Holding to maturity, how duration is measured, and the investment policy a board sets. */
  readonly investment: InvestmentConfig;
  /** Interest-rate risk: the repricing buckets, the shocks, the board's limits and what is assumed of deposits without a term. */
  readonly rateRisk: RateRiskConfig;
  /** Hedges: the swaps, caps and floors a bank can put on its own book, what a dealer charges and holds, and forward sales of mortgages. */
  readonly hedges: HedgesConfig;
  /** The kinds of depositor: how large their accounts are, and so how much of their money is insured. */
  readonly segments: SegmentsConfig;
  /** How depositors behave, and what pricing can do beyond one rate for each product. */
  readonly depositBehavior: DepositBehaviorConfig;
  /** Fees on deposit accounts and what debit cards earn. */
  readonly fees: FeesConfig;
  /** Deposits raised in Treasury: brokered and listing-service certificates, public funds and reciprocal deposits. */
  readonly wholesale: WholesaleDepositsConfig;
  readonly tiers: TiersConfig;
  /** What defaults answer to and what a default loses. */
  readonly credit: CreditConfig;
  /** How applications become loans, and the terms a bank can vary. */
  readonly funnel: FunnelConfig;
  readonly prepayment: PrepaymentConfig;
  readonly material: MaterialConfig;
  /** Foreclosure, property taken and modifications; and what differs from state to state. */
  readonly workouts: WorkoutsConfig;
  readonly states: StatesConfig;
  /** Selling loans; and lending under guarantees, through partners and by buying parts of other banks' loans. */
  readonly sales: SalesConfig;
  readonly programs: ProgramsConfig;
  /** What the player's policies and the department heads steer by in lending and credit. */
  readonly policies: PoliciesConfig;
  readonly standin: StandinConfig;
  readonly opex: OpexConfig;
  /** Staffing: the roles and their pay, what each function's work calls for, lenders and how headcount follows what is needed. */
  readonly staffing: StaffingConfig;
  readonly instruments: typeof instruments;
  readonly valuation: typeof valuation;
  readonly access: typeof access;
  readonly trading:typeof trading;
  readonly common: typeof common;
  readonly governance: typeof governanceConfig;
  readonly authority: typeof authority;
  readonly dealer:typeof dealerConfig;
  readonly brokerage:typeof brokerageConfig;
  readonly merchant:typeof merchant;
  readonly baas:typeof baas;
  readonly ndfi:typeof ndfi;
  readonly abl:typeof abl;
  readonly warehouse:typeof warehouse;
  readonly correspondent:typeof correspondent;
  readonly swaps:typeof swaps;
  /** Catalog 32–33: desks that underwrite clients' securities. */
  readonly capitalMarkets:typeof capitalMarkets;
  /** Catalog 32's own figures: all securities, placements and advice. */
  readonly investmentBank:typeof investmentBank;
  /** Catalog 31: an insurer of a financial holding company, its license, statutory capital and team. */
  readonly insurer:typeof insurerConfig;
  /** Catalog 37: loans to community development funds, deposits at community development banks, and the public welfare limit. */
  readonly community:typeof communityConfig;
  /** Federal rules of the credits such funds bring (17 §2). */
  readonly taxCredits:TaxCreditsConfig;
  /** Catalog 38: a company that closes the bank's own home loans, and what it charges, pays and gets wrong. */
  readonly titleCompany:typeof titleCompanyConfig;
  /** Catalog 40: a subsidiary that keeps other banks' books. */
  readonly dataServices:typeof dataServices;
  readonly syndications:typeof syndications;
  readonly securitization:typeof securitization;
  readonly equipment:typeof equipmentConfig;
  readonly agency:typeof agencyConfig;
  readonly wealth:typeof wealthConfig;
  readonly trust:typeof trustConfig;
  readonly issuing: typeof issuingConfig;
  readonly cards: typeof cardConfig;
  readonly treasury:typeof treasuryConfig;
  readonly sba: typeof sbaConfig;
  readonly servicing: typeof servicingConfig;
  readonly mortgage: typeof mortgageConfig;
  readonly service: typeof serviceConfig;
  readonly profit: typeof profitConfig;
  /** Premises, vendors and the back office: the price of space, the head office, the platforms, the functions bought or run in-house, the board and what each person and account costs. */
  readonly operations: OperationsConfig;
  /** Customers: the kinds counted, what they hold, how products are sold to them and what their relationships do. */
  readonly customers: CustomersConfig;
  /** Customer satisfaction: the two scores, what moves their targets, their pace and what they do to customers. */
  readonly satisfaction: SatisfactionConfig;
  /** Marketing and brand: the channels and their prices, what each brings, brand, the settings, the other banks' budgets and the compliance overlay. */
  readonly marketing: MarketingConfig;
  /** Technology: what each platform's tier does, converting and refreshing a platform, platforms that age, and the system upgrades. */
  readonly technology: TechnologyConfig;
  /** Operational losses and incidents: the base losses, the tail events' odds and what each costs and does, and what examiners read of staffing and the back office. */
  readonly incidents: IncidentsConfig;
  readonly tax: TaxConfig;
  readonly capital: CapitalConfig;
  /** Examinations and CAMELS ratings. */
  readonly exams: ExamsConfig;
  /** Compliance programs, examiners' findings and civil money penalties. */
  readonly compliance: ComplianceConfig;
  /** The enforcement ladder, prompt corrective action's statutory limits and the de novo business plan. */
  readonly enforcement: EnforcementConfig;
  /** The Community Reinvestment Act: assessment areas, the tests, ratings and their cycle, outreach and community development. */
  readonly cra: CraConfig;
  /** Applications to regulators and lenders: their months, costs and odds; and what each charter costs and holds. */
  readonly applications: ApplicationsConfig;
  readonly charters: ChartersConfig;
  /** Deposit insurance: how each bank's assessment is priced, and the Deposit Insurance Fund. */
  readonly assessments: AssessmentsConfig;
  /** The size thresholds a bank crosses as it grows, what each costs, and the other banks slowing as they near one. */
  readonly thresholds: ThresholdsConfig;
  /** The other banks' failure and resolution, the fund's losses and the systemic risk exception. */
  readonly resolution: ResolutionConfig;
  /** Wholesale borrowing and its collateral; then the contingency funding waterfall, what spare cash does and the limits on liquidity. */
  readonly borrowing: BorrowingConfig;
  readonly liquidity: LiquidityConfig;
  /** Deposit runs: what a bank's run score is made of, what a run takes, contagion and the emergency facility. */
  readonly runs: RunsConfig;
  readonly player: PlayerDefaults;
  readonly game: GameConfig;
  readonly newGame: NewGameConfig;
  readonly macro: MacroModelConfig;
  readonly outlook: OutlookConfig;
  /** The regional economy and disaster odds; used when the engine is given regional data. */
  readonly regional: RegionalModelConfig;
  /** Storms, floods and fires that strike counties: what each does to jobs, deposits, lending and loans there. */
  readonly shocks: ShocksConfig;
  /** How AI banks' books are carried; used when the engine is given the banks' starting data. */
  readonly industry: IndustryConfig;
  readonly loanMarket: LoanMarketConfig;
  /** How the other banks' costs are built in a game: what each part moves with, and the spending posture that follows each bank's efficiency. */
  readonly industryCosts: IndustryCostsConfig;
  readonly industryBusinesses: IndustryBusinessesConfig;
  /** How the county markets are laid out; used when the engine is given the market data. */
  readonly markets: MarketStructureConfig;
  /** How deposits move among a county's holders each month. */
  readonly marketDynamics: MarketDynamicsConfig;
  /** What opening an office takes and costs. */
  readonly offices: OfficesConfig;
}

/** The config as shipped. */
export const bankConfig: BankConfig = {
  coa: coaConfig,
  cohorts: cohortsConfig,
  loanProducts,
  depositProducts,
  securities: securitiesConfig,
  investment: investmentConfig,
  rateRisk: rateRiskConfig,
  hedges: hedgesConfig,
  segments: segmentsConfig,
  depositBehavior: depositBehaviorConfig,
  fees: feesConfig,
  wholesale: wholesaleDepositsConfig,
  tiers: tiersConfig,
  credit: creditConfig,
  funnel: funnelConfig,
  prepayment: prepaymentConfig,
  material: materialConfig,
  workouts: workoutsConfig,
  states: statesConfig,
  sales: salesConfig,
  programs: programsConfig,
  policies: policiesConfig,
  standin: standinConfig,
  opex: opexConfig,
  staffing: staffingConfig,
  instruments,
  valuation,
  access,
  trading,
  common,
  governance: governanceConfig,
  authority,
  dealer:dealerConfig,
  brokerage:brokerageConfig,
  merchant,
  baas,
  ndfi,
  abl,
  warehouse,
  correspondent,
  swaps,
  capitalMarkets,
  investmentBank,
  insurer:insurerConfig,
  community:communityConfig,
  taxCredits:taxCreditsConfig,
  titleCompany:titleCompanyConfig,
  dataServices,
  syndications,
  securitization,
  equipment:equipmentConfig,
  agency:agencyConfig,
  wealth:wealthConfig,
  trust:trustConfig,
  issuing:issuingConfig,
  cards:cardConfig,
  treasury:treasuryConfig,
  sba:sbaConfig,
  servicing:servicingConfig,
  mortgage:mortgageConfig,
  service: serviceConfig,
  profit: profitConfig,
  operations: operationsConfig,
  customers: customersConfig,
  satisfaction: satisfactionConfig,
  marketing: marketingConfig,
  technology: technologyConfig,
  incidents: incidentsConfig,
  tax: taxConfig,
  capital: capitalConfig,
  exams: examsConfig,
  compliance: complianceConfig,
  enforcement: enforcementConfig,
  cra: craConfig,
  applications: applicationsConfig,
  charters: chartersConfig,
  assessments: assessmentsConfig,
  thresholds: thresholdsConfig,
  resolution: resolutionConfig,
  borrowing: borrowingConfig,
  liquidity: liquidityConfig,
  runs: runsConfig,
  player: playerDefaults,
  game: gameConfig,
  newGame: newGameConfig,
  macro: macroModelConfig,
  outlook: outlookConfig,
  regional: regionalModelConfig,
  shocks: shocksConfig,
  industry: industryConfig,
  loanMarket,
  industryCosts: industryCostsConfig,
  industryBusinesses: industryBusinessesConfig,
  markets: marketStructureConfig,
  marketDynamics: marketDynamicsConfig,
  offices: officesConfig,
};
