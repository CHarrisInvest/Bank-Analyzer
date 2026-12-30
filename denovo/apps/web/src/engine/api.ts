import type { boardOf, briefing, review } from './corporate';
import type { Waiting } from '../home-words';
/**
 * The engine as the UI sees it (01_architecture.md §5). The game state lives on the other side
 * of this interface, in a worker; the UI sends decisions and asks for read models. Money crosses
 * in dollars except for the unmodified corporate selectors and commands,
 * which use ledger cents (application estimates explicitly in dollars).
 */
import type { BusinessModel, BusinessTerms, Charter, EconomicVolatility, ManagementStyle, Platform, PlatformTier, Tenure } from '@denovo/config';
import type { MacroInitialState, SaveIdentity } from '@denovo/data-schema';
import type {
  AdvanceRequest,
  Engine,
  OrderRef,
  playerFigures,
  TermsChange,
  WithdrawResult,
  Alert,
  ApplicationsView,
  BusinessPlanView,
  CapitalView,
  ComplianceView,
  CraView,
  EnforcementView,
  FailuresView,
  IndustryCostsView,
  InsuranceView,
  PostMortemView,
  SupervisionView,
  ThresholdsView,
  BankFigures,
  ConsensusView,
  CustomersView,
  IncidentsView,
  MarketingView,
  OfficeActionOrder,
  OfficeRow,
  OperationsView,
  SatisfactionView,
  StaffView,
  TechnologyView,
  TenureQuote,
  CountyEconomy,
  CountyHazards,
  DecisionPatch,
  DepositsView,
  FundingView,
  HedgeCall,
  HedgeOrder,
  HedgesView,
  RateLimitView,
  RateRiskRule,
  RateRiskView,
  RunsView,
  SecuritiesView,
  SecurityOrder,
  SecurityQueueView,
  WholesaleView,
  CreditQualityView,
  LendingView,
  MaterialLoansView,
  WorkoutsView,
  LoanSalesView,
  ProgramsView,
  ParticipationsView,
  VintagesView,
  DecisionsView,
  DisasterTable,
  EconomyView,
  EngineAssets,
  FanView,
  FedView,
  ForecastView,
  ForecastOutcome,
  HomeView,
  BusinessImpact,
  CountyPool,
  LaunchAhead,
  LineAhead,
  ImpactView,
  MarketRow,
  MonthRef,
  NetworkView,
  OfficeOrder,
  OfficeQuote,
  PeerFigure,
  PeerGroup,
  PlanYear,
  PostingsView,
  RatesView,
  RegionalAssets,
  RegionalTable,
  SaveErrorCode,
  ScenarioId,
  ShellView,
  StatementGrouping,
  StatementKind,
  StatementView,
  StopCondition,
  ValidationResult,
} from '@denovo/sim';

/** The player's choices in the new-game flow. */
export interface NewGameRequest {
  readonly seed: string;
  readonly bankName: string;
  /** Two-letter state of the home county. */
  readonly homeState: string;
  readonly countyName: string;
  /** Deposits in the home county, dollars. */
  readonly countyDeposits: number;
  /** Position of the home county among the counties of the data; left out where the data has no county markets. */
  readonly homeCounty?: number;
  readonly charter: Charter;
  readonly charterNumber: number;
  readonly businessModel: BusinessModel;
  readonly style: ManagementStyle;
  /** Capital raised, dollars. */
  readonly capital: number;
  /** Costs before opening, dollars. */
  readonly preOpeningCosts: number;
  /** How eventful the economy is. */
  readonly volatility: EconomicVolatility;
  /** How the first branch, the main office, is had (21 §6); left out, leased. */
  readonly firstBranch?: Tenure;
  /** The platforms' tiers the bank opens on (21 §6); a platform left out opens on its tier of `costs/technology.json`. */
  readonly tiers?: Partial<Readonly<Record<Platform, PlatformTier>>>;
}

/** What the new-game flow's opening setup offers (21 §6): the first branch had each way in the home county, and the team the bank opens with. Dollars of the opening. */
export interface OpeningSetup {
  readonly failure: ForecastOutcome['failure'];
  /** Each way of having the first branch, compared over the planner's years. */
  readonly tenures: readonly TenureQuote[];
  /** The people each function's work calls for as the bank opens, and what they are paid a year. */
  readonly team: readonly { readonly id: string; readonly name: string; readonly people: number; readonly annual: number }[];
  /** The lenders it opens with, by kind of loan. */
  readonly lenders: readonly { readonly family: string; readonly people: number }[];
}

/** An alert, and the line of the business it is news of, where the engine kept which one: a family's news is told under the name its page has. */
export type NamedAlert = Alert & { readonly line?: string };
export type Shell = Omit<ShellView, 'alerts'> & { readonly alerts: readonly NamedAlert[] };

/** What every screen needs after anything changes. */
export interface Snapshot {
  readonly shell: Shell;
  /** Counts up with every change to the game, so screens know to ask again. */
  readonly revision: number;
}

export interface SavedGame {
  /** The host revision captured with these bytes. Local to the worker, never part of the file. */
  readonly revision: number;
  readonly saveVersion: number;
  readonly identity: SaveIdentity;
  readonly bytes: Uint8Array;
  readonly bankName: string;
  readonly monthIndex: number;
  readonly month: MonthRef;
  readonly status: 'active' | 'failed' | 'removed';
  readonly stateHash: string;
}

/** Where the bank stood at a month end, in dollars. */
export interface RecapPoint {
  readonly totalAssets: number;
  readonly loans: number;
  readonly deposits: number;
  readonly equity: number;
  readonly leverageRatio: number;
}

/** What a run of months produced, in dollars. */
export interface RecapView {
  readonly months: number;
  readonly from: MonthRef;
  readonly to: MonthRef;
  readonly stoppedBy: StopCondition | 'removal' | 'failure' | null;
  readonly netIncome: number;
  /** The month end before the run; null when the run began at opening. */
  readonly start: RecapPoint | null;
  readonly end: RecapPoint;
  /** Every alert of the run, oldest first, each with the month it was raised in and what Home says of it. */
  readonly alerts: readonly (NamedAlert & { readonly when: MonthRef; readonly says: string })[];
  readonly automatedChanges: number;
  /** What came to need the player's answer in the last month of the run, where that stop was chosen. */
  readonly answers: readonly Waiting[];
}

/** One county's deposits and loans by who holds them, for the Markets screens. Dollars and shares. */
export interface MarketCountyView {
  readonly county: number;
  readonly deposits: number;
  /** What households without an account could bring. */
  readonly unbanked: number;
  /** Herfindahl-Hirschman index of the holders' deposit shares, 0 to 10,000. */
  readonly hhi: number;
  /** Largest first. A channel is deposits gathered with no office in the county; its name is its id. */
  readonly holders: readonly { readonly name: string; readonly kind: 'bank' | 'creditUnion' | 'channel' | 'player'; readonly offices: number; readonly deposits: number; readonly share: number }[];
  readonly segments: readonly { readonly id: string; readonly deposits: number }[];
  /** The loan markets with anything owed in the county, largest first, with the shares of each kind of lender. */
  readonly loans: readonly {
    readonly id: string;
    readonly label: string;
    readonly stock: number;
    readonly player: number;
    readonly localBanks: number;
    readonly remoteBanks: number;
    readonly creditUnions: number;
    readonly other: number;
    /** The local bank with the most, and its share; null where no bank with an office lends. */
    readonly largest: { readonly name: string; readonly share: number } | null;
  }[];
}

/** One bank of the competitors list. */
export interface CompetitorRow extends BankFigures {
  readonly grade: string;
  readonly placement: number | null;
  readonly name: string;
  /** Position of the county its main office is in. */
  readonly hqCounty: number;
  readonly offices: number;
}

/** The player's bank beside the banks of its size. */
export interface PeersView {
  readonly group: PeerGroup;
  /** The bank's own assets, dollars, and how many months of its own its figures cover (up to twelve). */
  readonly assets: number;
  readonly months: number;
  /** Null where the bank has nothing to measure yet. */
  readonly own: Readonly<Record<PeerFigure, number | null>>;
  readonly comparable: Readonly<Record<PeerFigure, number | null>>;
}

/** Bank > KPIs: the bank's own figures over its last twelve months, its costs, and beside them the banks of its size. */
export interface KpisView {
  readonly detail: ReturnType<typeof playerFigures>['detail'];
  /** The bank's assets, dollars, and how many months of its own its figures cover (up to twelve). */
  readonly assets: number;
  readonly months: number;
  /** Null where the bank has nothing to measure yet. */
  readonly own: Readonly<Record<PeerFigure, number | null>>;
  readonly comparable: Readonly<Record<PeerFigure, number | null>>;
  /** Noninterest expense over average assets, a year; people for each $1 million of assets; pay and benefits for each, a year. */
  readonly costs: { readonly ratio: number | null; readonly staffPerMillion: number | null; readonly payEach: number | null };
  /** The banks of its size; null in a game without the other banks. */
  readonly group: PeerGroup | null;
  /** The other banks' costs by size, the bank's own group by its position; null in a game without the other banks. */
  readonly industry: { readonly costs: IndustryCostsView; readonly group: number } | null;
}

/** The bank's offices, for the Network screens: where it is, each office and what it earns and costs, what it is opening, what is gone, and what it may still start. */
export interface NetworkScreen {
  readonly counties: NetworkView['counties'];
  readonly offices: readonly OfficeRow[];
  readonly past: NetworkView['past'];
  readonly limited: number;
  readonly atms: number;
  /** A year of what the offices' space and upkeep cost, by expense line. */
  readonly costLines: NetworkView['annualCost'];
  readonly books: NetworkView['books'];
  readonly margin: NetworkView['margin'];
  readonly opening: readonly (NetworkView['opening'][number] & { readonly startedMonth: MonthRef; readonly opensMonth: MonthRef })[];
  /** Offices queued to start when the month is advanced. */
  readonly queued: NetworkView['queued'];
  readonly branches: number;
  readonly loanOffices: number;
  readonly states: number;
  /** A year of what its offices' space and upkeep, and its states beyond the first, cost to run, dollars: their people are staff's. */
  readonly annualCost: number;
  /** How many more offices it may start, counting those under way. */
  readonly room: number;
  /** False while the bank is too short of capital for a branch to be approved. */
  readonly branchesAllowed: boolean;
  /** Position of its home county; the first choice for a new office. */
  readonly homeCounty: number;
}

/** How far ahead a change is projected: a year, and the five a new office or a new business takes to find its feet. */
export type ImpactYears = 1 | 5;
/** What a change not yet applied would do, or why the game would not take it. */
export interface ImpactAnswer {
  /** Why it would be refused; empty where it would be taken. */
  readonly issues: ValidationResult['issues'];
  /** Null where it would be refused, or the bank is closed. */
  readonly impact: ImpactView | null;
  /** The same by line of business, and what is taken for granted of those not open yet; null with the impact. */
  readonly businesses: BusinessImpact | null;
}

/** A launch as the player has drawn it up: its terms, and what its owner would put into its company, cents. Only the terms are signed. */
export interface LaunchDraft {
  readonly terms: BusinessTerms;
  readonly capital: number;
}
/** What a launch would come to, carried to its opening and past it by orders the player has yet to sign. */
export interface LaunchAnswer extends ImpactAnswer {
  /** Null where it would be refused, or the bank is closed. */
  readonly launch: (LaunchAhead & {
    /** What must go well before it is approved. */
    readonly approval: LineAhead | null;
    /** Whether it is a purchase: no way there is ends in one being completed. */
    readonly purchase: boolean;
    /** Months the projection covers, and the month of the game it begins with. */
    readonly months: number;
    readonly from: number;
  }) | null;
}

/** What doing these things with the bank's offices this month would bring: the first twelve months, with against without. */
export interface OfficeActionPlan {
  readonly issues: ValidationResult['issues'];
  readonly impact: ImpactView | null;
}

/** What starting a list of offices this month would take and bring. */
export interface OfficePlan {
  /** Why the list cannot be started as it is; empty when it can. */
  readonly issues: ValidationResult['issues'];
  /** One for each office of the list, in order: each counts the ones before it, so that a state is entered once. */
  readonly quotes: readonly (OfficeQuote & { readonly label: string; readonly opensMonth: MonthRef })[];
  /** The office being considered, were it added to the list; null when none was asked about. */
  readonly candidate: (OfficeQuote & { readonly label: string; readonly opensMonth: MonthRef }) | null;
  /** Dollars spent in the month the offices are started. */
  readonly spentAtOnce: number;
  /** Year ends of the bank's forecast without and with the offices; null where the list cannot be started. */
  readonly years: { readonly baseline: ForecastOutcome; readonly proposed: ForecastOutcome; readonly without: readonly PlanYear[]; readonly with: readonly PlanYear[] } | null;
  /** The first twelve months against current orders, including any already queued. */
  readonly impact: ImpactView | null;
}

/**
 * What the rule for interest-rate risk would do were the bank's position reviewed now, on the
 * settings as they stand or as a change not yet applied would leave them (26 §2). A forecast
 * reviews no interest-rate risk, so this, and not the projection, is the preview of that rule.
 */
export interface RateRuleView {
  /** The band and the term the rule works to: the player's in Policy, the house's when Delegated. */
  readonly rule: RateRiskRule;
  /** False while the board's limits are not judged: the rule then writes nothing. */
  readonly judged: boolean;
  /** The swap it would write, dollars, and the hedges it would close, by number. */
  readonly open: { readonly instrument: 'payFixedSwap' | 'receiveFixedSwap'; readonly notional: number; readonly termMonths: number } | null;
  readonly close: readonly number[];
  /** Why, with the limit or the band's end at issue and where the bank stands against it. */
  readonly why: HedgeCall['why'];
  readonly item: string | null;
  readonly value: number | null;
  readonly limit: number | null;
  /** The board's limits with those orders filled today; null where it would order nothing. */
  readonly after: readonly RateLimitView[] | null;
}

/** The new-game flow's business plan: the three years the projection gives, and the plan the regulator approves from it, quarter by quarter. */
export interface NewGamePlan {
  readonly outcome: ForecastOutcome;
  readonly approval: ForecastOutcome;
  readonly years: readonly PlanYear[];
  readonly plan: BusinessPlanView;
}

/** One charter as the new-game flow sets the three side by side (10_capital_and_regulation.md §1, §11). Dollars. */
export interface CharterComparison {
  readonly charter: Charter;
  /** Who holds the bank's first exam; a state bank's exams then alternate with its state's. */
  readonly examiner: 'occ' | 'federalReserve' | 'fdic';
  readonly alternatesWithState: boolean;
  /** What its supervisor assesses a year at each size, and how much of that the operating cost lines do not already hold. */
  readonly fees: readonly { readonly assets: number; readonly fees: number; readonly beyondLines: number }[];
  /** Reserve Bank stock paid in on the capital raised, and the dividend it pays a year; null for a bank outside the Federal Reserve. */
  readonly reserveStock: { readonly held: number; readonly dividendRate: number } | null;
}

export type LoadFailure = SaveErrorCode;

export type Outcome<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly code: LoadFailure };

export interface EngineApi {
  organization():ReturnType<Engine['organization']>;
  instruments():ReturnType<Engine['instruments']>;
  distributions():ReturnType<Engine['distributions']>;
  governance():ReturnType<typeof boardOf>;
  ratings():ReturnType<Engine['ratings']>;
  noteDraft(patch:DecisionPatch,revision:number):Uint8Array|null;
  notes():NonNullable<ReturnType<Engine['bankNote']>>[];
  statements(request:Parameters<Engine['statements']>[1]):ReturnType<Engine['statements']>;
  briefing():ReturnType<typeof briefing>;
  /** Businesses: the catalog of lines and every business of the bank and its group. Money in cents. Slow, and copied whole to the screen: a screen asks once. */
  businesses(): ReturnType<Engine['businesses']>;
  /** The catalog of lines: whether the bank could sign for each now and why not, and each way into it with its cost, its reviews and its months. Money in cents. */
  businessCatalog(): ReturnType<Engine['businessCatalog']>;
  /** The trees of add-ons: every step, what it stands on, whether the bank has it or could take it up now, what stops it, its cost and its months. Money in cents. */
  addonTrees(): ReturnType<Engine['addonTrees']>;
  /** Every agreement with an outside company, the offers that wait for an answer, and the companies the bank relies on. Money in cents. */
  partnerships(): ReturnType<Engine['partnerships']>;
  /** What each way into one line must reach to cover its costs, on the terms the game proposes; with `terms`, the way they name alone, on them, and a company of it formed on `capital`. Money in cents. */
  businessStudies(line: string, terms?: BusinessTerms, capital?: number): ReturnType<Engine['businessStudies']>;
  /** The terms a launch opens with, drawn up for the month about to be played, and the capital its company would be formed on; null where the line has no such way. */
  launchProposal(line: string, mode: BusinessTerms['route']['mode']): ReturnType<Engine['launchProposal']>;
  /** What a launch on these terms would meet if it were signed now: what stops it, the board's answer, the reviews and their dates. */
  launchReview(terms: BusinessTerms): ReturnType<Engine['launchReview']>;
  /** The banks and providers a launch would seek customers against, as they stand: the forecast worker has none and is handed them. */
  launchRivals(terms: BusinessTerms): ReturnType<Engine['launchRivals']>;
  /** The money an approved business waits for before it opens; null where it waits for none. */
  openingMoney(id: number): ReturnType<Engine['openingMoney']>;
  /** Which orders are open to a business now, and why each of the rest is not; null where the bank has no such business. */
  ordersOpen(id: number): ReturnType<Engine['ordersOpen']>;
  /** The terms every business works on, as set and as in force, who decides, and why any of them cannot be changed now. */
  deskTerms(): ReturnType<Engine['deskTerms']>;
  /** One change of terms for several businesses as one patch, with what each would have, and what it cannot take and why. Nothing is signed. */
  changeTerms(ids: readonly number[], change: TermsChange): ReturnType<Engine['changeTerms']>;
  /** What a company short of money lacks, and what paying it in does, found by playing it forward; null for one that is not short. */
  payIn(id: number): ReturnType<Engine['payIn']>;
  /** The companies whose bills wait for their owner, each with what can be done about them, as its page and its order to pay in tell it. Found by playing each forward: slow while there is one, and kept until anything changes. */
  owing(): ReturnType<Engine['owing']>;
  /** The terms of one business once a patch is signed, as set and as the coming month would run on them; null where the game would not take it. */
  termsAfter(id: number, patch: DecisionPatch): ReturnType<Engine['termsAfter']>;
  /** What a family of businesses shows of its own; null where its line has nothing of the kind, or it is not set up. Money in cents. */
  familyView(id: number): ReturnType<Engine['familyView']>;
  /** The safe boxes of each branch that rents some out or may. Money in cents. */
  boxOffices(): ReturnType<Engine['boxOffices']>;
  /** What the people of a launch cost and can do, for a line that tells it. Money in cents. */
  familyTeam(terms: BusinessTerms): ReturnType<Engine['familyTeam']>;
  /** What the coming month would make of a patch for one business, played on a copy with nothing drawn; or why the game would not take it. */
  monthAhead(id: number, patch: DecisionPatch): ReturnType<Engine['monthAhead']>;
  /** What each line of business the bank has, or has had, earned after tax in every month of the last year. Cents. */
  lineResults(): ReturnType<Engine['lineResults']>;
  /** What each line, company, product or segment earned over a span of closed months, common costs shared out. Money in cents. */
  profitability(request?: Parameters<Engine['profitability']>[1]): ReturnType<Engine['profitability']>;
  /** What each part of the company earned over a span of closed months, in one cut of the books, with what each part is; or why there is nothing to show. Money in cents. */
  performance(request: Parameters<Engine['performance']>[1]): ReturnType<Engine['performance']>;
  /** Each line of the company against the months before it, and what it would have earned with overhead shared either way. */
  businessHealth(span: Parameters<Engine['businessHealth']>[1]): ReturnType<Engine['businessHealth']>;
  /** How far each business at work is from covering its costs. */
  breakEvens(): ReturnType<Engine['breakEvens']>;
  /** One company's own statements, by its number in the group (3 and on; 1 is the bank, 2 its parent), from the month it was formed. Money in cents. */
  entityStatements(id: number, span?: Parameters<Engine['entityStatements']>[2], to?: number): ReturnType<Engine['entityStatements']>;
  /** What has struck the bank from outside: a storm, a supplier down, the head office shut. */
  shocks(): ReturnType<Engine['shocks']>;
  lineRules(): ReturnType<Engine['lineRules']>;
  groupMoney(): ReturnType<Engine['groupMoney']>;
  /** The businesses of the other banks; null in a game without them. */
  industryBusinesses(): ReturnType<Engine['industryBusinesses']>;
  /** The market in whole loans among the banks; null in a game without it. */
  loanMarket(): ReturnType<Engine['loanMarket']>;
  /** What cover against storms would cost the bank's insurer, by its business's number and the layer asked about. */
  insurerCover(id: number, layer: Parameters<Engine['insurerCover']>[2]): ReturnType<Engine['insurerCover']>;

  newGame(request: NewGameRequest): Snapshot;
  /** The three-year projection of a bank founded with these choices, and the plan the regulator would approve from it; no game is started. */
  businessPlan(request: NewGameRequest): NewGamePlan;
  /** What the opening setup offers a bank founded with these choices: its first branch had each way, and its opening team. */
  openingSetup(request: NewGameRequest): OpeningSetup;
  /** The three charters side by side for a bank raising `capital` dollars, with each one's assessments at `sizes` dollars of assets. */
  charters(capital: number, sizes: readonly number[]): readonly CharterComparison[];
  /**
   * Hands the engine the starting data (the data pipeline's `macro/initial-state.json`). New games
   * need it; a save from before the economy was simulated gets its economy from it when opened.
   * With the regional data (`markets/regional.*`) new games have counties too.
   */
  setStartingData(macro: MacroInitialState, regional?: RegionalAssets, industry?: NonNullable<EngineAssets['industry']>, markets?: NonNullable<EngineAssets['markets']>, dataVersion?: string): void;
  identity(): SaveIdentity;
  loadGame(bytes: Uint8Array, after?: number): Outcome<Snapshot>;
  saveGame(savedAt: string): SavedGame;
  closeGame(): void;
  submitDecisions(patch: DecisionPatch): { readonly result: ValidationResult; readonly snapshot: Snapshot };
  /** The orders for the businesses signed for the month about to be played, and why any of them cannot be withdrawn. */
  signedOrders(): ReturnType<Engine['signedOrders']>;
  /** Takes back one of them, as if it had never been signed, or says why not. */
  withdraw(order: OrderRef): { readonly result: WithdrawResult; readonly snapshot: Snapshot };
  trading():ReturnType<Engine['trading']>;
  prices(size:number):ReturnType<Engine['prices']>;
  common(size?:number): ReturnType<Engine['common']>;
  valuation(): ReturnType<Engine['valuation']>;
  /** The game without its counties, as a save file: what the forecast worker plays forward. */
  forecastSnapshot(expectedRevision?: number): Uint8Array;
  advance(request: AdvanceRequest): { readonly recap: RecapView; readonly snapshot: Snapshot };
  home(): HomeView;
  statement(kind: StatementKind, grouping: StatementGrouping, count: number): StatementView;
  postings(code: string, from: number, to: number): PostingsView;
  decisions(): DecisionsView;
  /** Lending > Credit quality. */
  creditQuality(): CreditQualityView;
  /** Lending > Portfolio and vintages. */
  vintages(): VintagesView;
  /** The origination funnel: Lending > Pricing and standards, Tier allocation and Pipeline. */
  lending(): LendingView;
  /** Lending > Material loans. */
  materialLoans(): MaterialLoansView;
  /** Lending > Workouts and OREO. */
  workouts(): WorkoutsView;
  /** Lending > Loan sales. */
  loanSales(): LoanSalesView;
  /** Lending > Programs. */
  programs(): ProgramsView;
  /** Lending > Participations. */
  participations(): ParticipationsView;
  /** Deposits > Composition and segments, Betas, Uninsured and concentration, and Fees. */
  deposits(): DepositsView;
  /** The deposits raised in Treasury: certificates sold through brokers and rate boards, public funds, the reciprocal network. */
  wholesale(): WholesaleView;
  /** Treasury > Funding and Contingency plan, and Bank > Liquidity. */
  funding(): FundingView;
  /** Treasury > Securities and Trade ticket. */
  securities(): SecuritiesView;
  /** The trade ticket: what each of `orders` would do, filled today one after another. */
  securityQueue(orders: readonly SecurityOrder[]): SecurityQueueView;
  /** Treasury > Interest-rate risk. With `orders`, everything is measured as it would stand had those hedges been struck or closed today. */
  rateRisk(orders?: readonly HedgeOrder[]): RateRiskView;
  /** Treasury > Hedges. */
  hedges(): HedgesView;
  /** Run risk, for Bank > Liquidity and the Industry screens. */
  runs(): RunsView;
  /** Bank > Capital and Risk > Regulatory status: capital and what it is made of, risk-weighted assets, the ratios, the buffer, the leverage framework and the bank's own targets. */
  capital(): CapitalView;
  /** Risk > Exams and findings: ratings, the exam cycle, what an exam today would make of the bank, and the findings. */
  supervision(): SupervisionView;
  /** Risk > Compliance programs and Concentrations. */
  compliance(): ComplianceView;
  /** Risk > Regulatory status and the Industry screens: the action in force, what holds the bank, and the other banks' public actions. */
  enforcement(): EnforcementView;
  /** The de novo business plan, quarter by quarter beside the bank's figures: Home and Risk > Regulatory status. */
  plan(): BusinessPlanView;
  /** Risk > CRA. */
  cra(): CraView;
  /** Risk > Applications, and the offices awaiting approval on Network. */
  applications(): ApplicationsView;
  /** Risk > Regulatory status and Industry: deposit insurance and the fund. */
  insurance(): InsuranceView;
  /** Risk > Regulatory status: the size thresholds. */
  thresholds(): ThresholdsView;
  /** Industry > Failures; null in a game without the other banks. */
  failures(): FailuresView | null;
  /** Industry and Bank > KPIs: the other banks' costs and efficiency by size beside their peers as filed; null in a game without the other banks. */
  industryCosts(): IndustryCostsView | null;
  /** Operations > Staffing. */
  staff(): StaffView;
  /** Operations > Vendors, Back office and outsourcing, and Network > Facilities and HQ: what the bank runs on and what it costs. */
  operations(): OperationsView;
  /** Customers > Segments and households and Cross-sell. */
  customers(): CustomersView;
  /** Customers > Satisfaction. */
  satisfaction(): SatisfactionView;
  /** The Marketing screens. */
  marketing(): MarketingView;
  /** Operations > Technology and systems. */
  technology(): TechnologyView;
  /** Operations > Incidents. */
  incidents(): IncidentsView;
  /** The closed bank's post-mortem on Home; null while it is open. */
  postMortem(): PostMortemView | null;
  /** What the rule for interest-rate risk would do now, with `patch` applied to a copy of the settings first; null where the patch is not valid or the area would be run by hand. */
  rateRule(patch?: DecisionPatch): RateRuleView | null;
  /** The Economy screens. Each is null in a game without a simulated economy; the last four in one without counties. */
  economy(): EconomyView | null;
  rates(): RatesView | null;
  consensus(): ConsensusView | null;
  fed(): FedView | null;
  regional(): RegionalTable | null;
  county(index: number): CountyEconomy | null;
  /** The chance of a damaging event by county in a month of the year; left out, the month about to be played. */
  disasters(monthOfYear?: number): DisasterTable | null;
  countyHazards(index: number): CountyHazards | null;
  /** Every county's deposits, loans and concentration; null in a game without the county markets. */
  markets(): readonly MarketRow[] | null;
  marketCounty(index: number): MarketCountyView | null;
  /** Every other bank; null in a game without them. */
  competitors(): readonly CompetitorRow[] | null;
  peers(): PeersView | null;
  /** Bank > KPIs. */
  kpis(): KpisView;
  /** The bank's offices; null in a game without the county markets, where it has its one office and can open no other. */
  network(): NetworkScreen | null;
  /** What starting these offices this month would take and bring, and the same for one more being considered. Null in a game without the county markets. */
  officePlan(orders: readonly OfficeOrder[], candidate?: OfficeOrder): OfficePlan | null;
  /** What closing, selling, moving, remodelling or converting these offices this month would bring. Null in a game without the county markets. */
  officeActionPlan(actions: readonly OfficeActionOrder[], policy?: Pick<DecisionPatch, 'modes' | 'networkPolicy'>): OfficeActionPlan | null;
}

export interface ForecastRequest {
  readonly months: number;
  readonly scenario: ScenarioId;
}

/**
 * The forecast worker (01_architecture.md §6): a second engine that plays copies of the game
 * forward, so a long forecast never holds up the game itself. It is handed the game as a save
 * file whenever the game has changed.
 */
export interface ForecastApi {
  review(patch:DecisionPatch,note?:Uint8Array):ReturnType<typeof review>;
  /** The banks and county markets the game was started with, without which a save of a bank in those markets cannot be opened. Sent before the first game. */
  setStartingData(macro: MacroInitialState, industry: NonNullable<EngineAssets['industry']>, markets: NonNullable<EngineAssets['markets']>): void;
  setGame(bytes: Uint8Array, revision: number): void;
  clearGame(): void;
  /** The revision of the game it holds; null when it holds none. */
  revision(): number | null;
  forecast(request: ForecastRequest): ForecastView;
  /** The spread of outcomes over many random economies. */
  fan(months: number): FanView;
  previewDisclosure(command:Parameters<Engine['previewDisclosure']>[1],request?:Parameters<Engine['previewDisclosure']>[2]):ReturnType<Engine['previewDisclosure']>;
  capitalPlanning(months?:number):ReturnType<Engine['capitalPlanning']>;
  previewCommon(command:Parameters<Engine['previewCommon']>[1],request?:Parameters<Engine['previewCommon']>[2]):ReturnType<Engine['previewCommon']>;
  /** The change the patch would make to the next year, or to the next five on demand, for the bank as a whole and for each line of business. */
  previewImpact(patch: DecisionPatch, years?: ImpactYears): ImpactAnswer;
  /** The same of a launch, with the orders that open it signed on the forecast's copy as each falls due. `rivals`: `launchRivals` of the game's own worker. */
  previewLaunch(launch: LaunchDraft, years: ImpactYears, rivals: readonly CountyPool[]): LaunchAnswer;
  /** Interest-rate risk with net interest income as the forecast has the bank grow, on the consensus and on each scenario's economy: a forecast for each, so it is asked for and not shown unasked. */
  rateRiskAhead(): RateRiskView;
}
