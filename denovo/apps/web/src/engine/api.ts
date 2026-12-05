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
  DecisionPatch,
  DecisionsView,
  HomeView,
  ImpactView,
  MonthRef,
  PlanYear,
  PostingsView,
  SaveErrorCode,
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

export type LoadFailure = SaveErrorCode;

export type Outcome<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly code: LoadFailure };

export interface EngineApi {
  newGame(request: NewGameRequest): Snapshot;
  /** The three-year projection of a bank founded with these choices; no game is started. */
  businessPlan(request: NewGameRequest): readonly PlanYear[];
  /**
   * Hands the engine the starting data (the data pipeline's `macro/initial-state.json`). New games
   * need it; a save from before the economy was simulated gets its economy from it when opened.
   */
  setStartingData(macro: MacroInitialState): void;
  loadGame(bytes: Uint8Array): Outcome<Snapshot>;
  saveGame(savedAt: string): SavedGame;
  closeGame(): void;
  submitDecisions(patch: DecisionPatch): { readonly result: ValidationResult; readonly snapshot: Snapshot };
  /** The change the patch would make to the next twelve months; null if the patch is not valid. */
  previewImpact(patch: DecisionPatch): ImpactView | null;
  advance(request: AdvanceRequest): { readonly recap: RecapView; readonly snapshot: Snapshot };
  home(): HomeView;
  statement(kind: StatementKind, grouping: StatementGrouping, count: number): StatementView;
  postings(code: string, from: number, to: number): PostingsView;
  decisions(): DecisionsView;
}
