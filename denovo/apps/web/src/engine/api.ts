/**
 * The engine as the UI sees it (01_architecture.md §5). The game state lives on the other side
 * of this interface, in a worker; the UI sends decisions and asks for read models. Money crosses
 * in dollars.
 */
import type { BusinessModel, Charter, EconomicVolatility, ManagementStyle } from '@denovo/config';
import type { MacroInitialState } from '@denovo/data-schema';
import type {
  AdvanceRequest,
  Alert,
  ConsensusView,
  CountyEconomy,
  CountyHazards,
  DecisionPatch,
  DecisionsView,
  DisasterTable,
  EconomyView,
  EngineAssets,
  FanView,
  FedView,
  ForecastView,
  HomeView,
  ImpactView,
  MonthRef,
  NetworkView,
  OfficeOrder,
  OfficeQuote,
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
}

/** What every screen needs after anything changes. */
export interface Snapshot {
  readonly shell: ShellView;
  /** Counts up with every change to the game, so screens know to ask again. */
  readonly revision: number;
}

export interface SavedGame {
  readonly bytes: Uint8Array;
  readonly bankName: string;
  readonly monthIndex: number;
  readonly month: MonthRef;
  readonly status: 'active' | 'failed';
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
  readonly stoppedBy: StopCondition | 'failure' | null;
  readonly netIncome: number;
  /** The month end before the run; null when the run began at opening. */
  readonly start: RecapPoint | null;
  readonly end: RecapPoint;
  /** Every alert of the run, oldest first, each with the month it was raised in. */
  readonly alerts: readonly (Alert & { readonly when: MonthRef })[];
  readonly automatedChanges: number;
}

/** The bank's offices, for the Network screen: where it is, what it is opening, and what it may still start. */
export interface NetworkScreen {
  readonly counties: NetworkView['counties'];
  readonly opening: readonly (NetworkView['opening'][number] & { readonly startedMonth: MonthRef; readonly opensMonth: MonthRef })[];
  /** Offices queued to start when the month is advanced. */
  readonly queued: NetworkView['queued'];
  readonly branches: number;
  readonly loanOffices: number;
  readonly states: number;
  /** A year of what its offices beyond the first branch, and its states beyond the first, cost to run, dollars. */
  readonly annualCost: number;
  /** How many more offices it may start, counting those under way. */
  readonly room: number;
  /** False while the bank is too short of capital for a branch to be approved. */
  readonly branchesAllowed: boolean;
  /** Position of its home county; the first choice for a new office. */
  readonly homeCounty: number;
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
  readonly years: { readonly without: readonly PlanYear[]; readonly with: readonly PlanYear[] } | null;
  /** The first twelve months, with against without. */
  readonly impact: ImpactView | null;
}

export type LoadFailure = SaveErrorCode;

export type Outcome<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly code: LoadFailure };

export interface EngineApi {
  newGame(request: NewGameRequest): Snapshot;
  /** The three-year projection of a bank founded with these choices; no game is started. */
  businessPlan(request: NewGameRequest): readonly PlanYear[];
  /**
   * Hands the engine the starting data (the data pipeline's `macro/initial-state.json`). New games
   * need it; a save from before the economy was simulated gets its economy from it when opened.
   * With the regional data (`markets/regional.*`) new games have counties too.
   */
  setStartingData(macro: MacroInitialState, regional?: RegionalAssets, industry?: NonNullable<EngineAssets['industry']>, markets?: NonNullable<EngineAssets['markets']>): void;
  loadGame(bytes: Uint8Array): Outcome<Snapshot>;
  saveGame(savedAt: string): SavedGame;
  closeGame(): void;
  submitDecisions(patch: DecisionPatch): { readonly result: ValidationResult; readonly snapshot: Snapshot };
  /** The game without its counties, as a save file: what the forecast worker plays forward. */
  forecastSnapshot(): Uint8Array;
  advance(request: AdvanceRequest): { readonly recap: RecapView; readonly snapshot: Snapshot };
  home(): HomeView;
  statement(kind: StatementKind, grouping: StatementGrouping, count: number): StatementView;
  postings(code: string, from: number, to: number): PostingsView;
  decisions(): DecisionsView;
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
  /** The bank's offices; null in a game without the county markets, where it has its one office and can open no other. */
  network(): NetworkScreen | null;
  /** What starting these offices this month would take and bring, and the same for one more being considered. Null in a game without the county markets. */
  officePlan(orders: readonly OfficeOrder[], candidate?: OfficeOrder): OfficePlan | null;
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
  /** The banks and county markets the game was started with, without which a save of a bank in those markets cannot be opened. Sent before the first game. */
  setStartingData(macro: MacroInitialState, industry: NonNullable<EngineAssets['industry']>, markets: NonNullable<EngineAssets['markets']>): void;
  setGame(bytes: Uint8Array, revision: number): void;
  clearGame(): void;
  /** The revision of the game it holds; null when it holds none. */
  revision(): number | null;
  forecast(request: ForecastRequest): ForecastView;
  /** The spread of outcomes over many random economies. */
  fan(months: number): FanView;
  /** The change the patch would make to the next twelve months; null if the patch is not valid or the bank is closed. */
  previewImpact(patch: DecisionPatch): ImpactView | null;
}
