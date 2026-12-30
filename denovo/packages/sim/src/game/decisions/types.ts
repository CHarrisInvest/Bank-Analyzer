/**
 * What every set of controls is declared with (26_automation_and_delegation.md §1, §10). A set
 * is one file of this folder: the settings the player holds, what a bank opens with, how a change
 * to them is checked, how a month's decision is taken from them (by hand, by policy or by a
 * department head), and their lines in the month's change list. `index.ts` puts the sets together.
 *
 * To add a setting, add it to its set's file: its field in the set's settings, decisions and
 * patch, and its lines in `defaults`, `patch`, `decide` and `changes`. A new set is a new file,
 * named in `index.ts`. Either raises `SAVE_VERSION`.
 */
import type { ApplicationKind, BusinessModel, Charter, ControlMode, DecisionArea, ManagementStyle, OfficeKind } from '@denovo/config';
import type { Automation, PolicySignals } from '../../agents/assemble';
import type { SurveyRange } from '../../agents/deposit-policy';
import type { FundingCalls, FundingSignals } from '../../agents/funding-policy';
import type { RateRiskSignals } from '../../agents/rate-risk-policy';
import type { ComplianceSignals } from '../../agents/compliance-policy';
import type { FeeSignals } from '../../agents/fee-policy';
import type { MarketingSignals } from '../../agents/marketing-policy';
import type { NetworkSignals } from '../../agents/network-policy';
import type { StaffingSignals } from '../../agents/staffing-policy';
import type { TechnologySignals } from '../../agents/technology-policy';
import type { RuledLoan } from '../../agents/credit-policy';
import type { Band } from '../../agents/funding-rule';
import type { standardsCalls } from '../../agents/lending-policy';
import type { Catalog } from '../../bank/catalog';
import type { MarketRates } from '../../bank/market-rates';
import type { ChangeEntry, ChangeReason } from '../state';
import type { DecisionPatch, PlayerDecisions, PlayerSettings } from './index';

export interface ValidationIssue {
  /** The control at fault, e.g. "depositRates.savings". */
  readonly control: string;
  /** A stable code the UI turns into a message. */
  /** `restricted`: barred by an enforcement action or the bank's capital category (10 §4.1, §6.3); `notInPlan`: inside the de novo period, beyond what the business plan covers, which needs the regulator's non-objection (10 §5). */
  readonly code: 'unknown' | 'outOfRange' | 'notWholeNumber' | 'notAllowed' | 'undercapitalized' | 'restricted' | 'notInPlan';
  readonly min?: number;
  readonly max?: number;
  /** Why an order for a company's money would not settle, in the words its settlement would use. */
  readonly reason?: string;
}

export interface ValidationResult {
  readonly ok: boolean;
  readonly issues: readonly ValidationIssue[];
}

/** What a patch that opens offices is checked against; null where the bank is not in the county markets and cannot open any. */
export interface OfficeLimits {
  readonly counties: number;
  /** Offices already decided and not yet open. */
  readonly underWay: number;
  /** False while the bank is too short of capital for a branch application to be approved. */
  readonly branchesAllowed: boolean;
  /** True while an enforcement action or the bank's capital category bars new offices of any kind. */
  readonly restricted?: boolean;
  /** Counties where a branch was refused too lately to apply for another. */
  readonly branchesWaiting?: readonly number[];
  /** The bank's offices: each one's id, kind, whether it is the main office, whether something is under way at it (a notice, a remodel, a move or a conversion), and whether a bank in its county would buy it. */
  readonly offices?: readonly { readonly id: number; readonly kind: OfficeKind; readonly main: boolean; readonly busy: boolean; readonly buyer: boolean }[];
}

/** What a patch is checked against beyond the settings: where the bank's approvals, partners and offers stand. Without it, nothing that depends on them can be changed. */
export interface PatchStanding {
  readonly hsa?:boolean;
  readonly equipment?:boolean;
  /** By approval of the config: where it stands (`APPROVAL`). */
  readonly approvals: readonly number[];
  /** Approvals, by id, refused too lately to be applied for again. */
  readonly approvalsWaiting?: readonly string[];
  /** False while the bank is too short of capital to apply for an approval. */
  readonly approvalsAllowed: boolean;
  /** Partner offers that can be accepted, and the programs running, by number. */
  readonly partnerOffers: readonly number[];
  readonly partnerPrograms: readonly number[];
  /** How many more programs the bank may take on. */
  readonly partnerRoom: number;
  /** Parts of loans on offer: by number, cents offered. */
  readonly participations: ReadonlyMap<number, number>;
  /** On its capital as last measured: whether the bank is well capitalized, and whether it may sell brokered deposits. */
  readonly wellCapitalized: boolean;
  readonly brokeredAllowed: boolean;
  /** Whether the bank may elect the community bank leverage ratio (`cblrBars`). */
  readonly cblrOpen: boolean;
  /** The Federal Home Loan Bank: whether the bank is a member, and whether its capital lets it join and take advances. */
  readonly homeLoanBank: { readonly member: boolean; readonly open: boolean };
  /** False while the bank may put nothing into held to maturity: it sold or moved securities out of it. */
  readonly heldToMaturityOpen: boolean;
  /** Hedges: the numbers of those the bank holds, and whether a dealer will, on its capital, write it a new one. */
  readonly hedges: { readonly held: readonly number[]; readonly open: boolean };
  /**
   * New lines of business (a kind of lending the bank does not lend in, a partner's program) and
   * approvals: `barred` while an enforcement action or the bank's capital category bars them;
   * `plan`, inside the de novo period, what its business plan covers (by loan product, whether the
   * plan lends in its kind of lending). Nothing is barred where left out.
   */
  readonly activities?: { readonly barred: boolean; readonly plan: { readonly loans: readonly boolean[]; readonly partners: boolean } | null };
  /**
   * Applications filed on their own (`decisions/applications.ts`): the kinds with one pending or
   * refused too lately to ask again; where the bank stands for a waiver to take brokered deposits
   * (it needs none well capitalized, may have one only adequately capitalized); its charter; whether
   * an amended de novo plan may be asked for; and whether new activities are barred. Nothing may be
   * filed where left out.
   */
  readonly filings?: {
    readonly busy: readonly ApplicationKind[];
    readonly bhc: boolean;
    readonly fhc: boolean;
    readonly support?: number | null;
    readonly waiver: 'open' | 'notNeeded' | 'held' | 'busy' | 'undercapitalized';
    readonly charter: Charter;
    readonly planOpen: boolean;
    readonly restricted: boolean;
  };
}

/** What a bank is opened with. Without a business model every product in the catalog is offered (headless runs and tests). */
export interface Opening {
  readonly startingDepositRates: readonly number[];
  readonly style?: ManagementStyle | undefined;
  readonly model?: BusinessModel | undefined;
}

/** A patch being applied: each set changes its own part of `next` and notes what is wrong. Nothing is kept unless every part is valid. */
export interface PatchContext {
  readonly catalog: Catalog;
  readonly patch: DecisionPatch;
  /** The settings as they stand, untouched. */
  readonly settings: PlayerSettings;
  /** A copy of them, which the patch is applied to. */
  readonly next: PlayerSettings;
  /** The month the change is made in. */
  readonly month: number;
  readonly offices: OfficeLimits | null;
  readonly standing: PatchStanding | undefined;
  readonly issues: ValidationIssue[];
  /** True where the value is a number from `min` to `max`; otherwise notes the control as out of range. */
  inRange(control: string, value: number, min: number, max: number): boolean;
  /** The same, of a whole number. */
  whole(control: string, value: number, min: number, max: number): boolean;
}

/** What a month's decisions are taken on: the settings, and the bank and its markets as last month left them. */
export interface DecideContext {
  readonly catalog: Catalog;
  readonly settings: PlayerSettings;
  readonly rates: MarketRates;
  readonly month: number;
  /** What the banks of the bank's counties offered on deposits last month, where the bank is in the county markets. */
  readonly survey: Readonly<Record<string, number>> | null;
  /** Where the bank's policies and department heads stand. */
  readonly automation: Readonly<Automation>;
  /** The loans kept one by one, as their rule reads them. */
  readonly loans: readonly RuledLoan[];
  /** False where the bank, on its capital as last measured, is not well capitalized: what it may pay on deposits is then capped. */
  readonly wellCapitalized: boolean;
  /** True where it is significantly undercapitalized or worse: it may then pay no more than the market's rate (10 §4.1). */
  readonly prevailingRates: boolean;
  /** How far apart the banks of the bank's counties were on each kind of deposit; null where the bank is in no county market. */
  readonly surveyRange: Readonly<Record<string, SurveyRange>> | null;
  /** Where the bank's liquidity stood against the board's limits, and where it stood against those on interest-rate risk; null where they were not read. */
  readonly funding: FundingSignals | null;
  readonly rateRisk: RateRiskSignals | null;
  /** Where the bank's compliance programs stand, as their rule reads them; null where compliance is run by hand. */
  readonly compliance: ComplianceSignals | null;
  /** Loans as a share of deposits and capital; null before the bank has any funding. */
  readonly ratio: number | null;
  /** The business model the bank was founded with; null in a game started without one. */
  readonly model: BusinessModel | null;
  /** What the rules of Phase 7's areas read of the bank as the last month left it (26 §2): each null where its area is run by hand. */
  readonly staffing: StaffingSignals | null;
  readonly fees: FeeSignals | null;
  readonly marketing: MarketingSignals | null;
  readonly network: NetworkSignals | null;
  readonly technology: TechnologySignals | null;
}

/** What a month's decisions are taken on beyond the settings and the market's rates. */
export interface DecideInputs {
  readonly survey?: Readonly<Record<string, number>> | null;
  readonly automation?: Readonly<Automation>;
  readonly loans?: readonly RuledLoan[];
  readonly wellCapitalized?: boolean;
  readonly prevailingRates?: boolean;
  readonly surveyRange?: Readonly<Record<string, SurveyRange>> | null;
  readonly funding?: FundingSignals | null;
  readonly rateRisk?: RateRiskSignals | null;
  readonly compliance?: ComplianceSignals | null;
  readonly ratio?: number | null;
  readonly model?: BusinessModel | null;
  readonly staffing?: StaffingSignals | null;
  readonly fees?: FeeSignals | null;
  readonly marketing?: MarketingSignals | null;
  readonly network?: NetworkSignals | null;
  readonly technology?: TechnologySignals | null;
}

/** What a month's automated decisions turned on, for the reasons and estimated effects of the delegation digest. */
export interface DigestContext {
  /** Loans as a share of deposits and capital when the month's decisions were made; null before the bank has any funding. */
  readonly ratio: number | null;
  readonly before: Readonly<Automation>;
  readonly after: Readonly<Automation>;
  readonly depositBand: Band;
  readonly loanBand: Band;
  /** Deposit balances by product, cents. */
  readonly depositBalances: ArrayLike<number>;
  /** New lending is multiplied by e to minus this for each dispersion the bank prices dearer. */
  readonly loanPriceSensitivity: number;
  readonly takenOver: { readonly deposits: readonly boolean[]; readonly loans: readonly boolean[] };
  /** What the policies of lending and credit read this month, and the figures they were measured against: absent where they were not read. */
  readonly signals?: PolicySignals;
  readonly appetite?: Parameters<typeof standardsCalls>[0];
  readonly returnFloor?: number;
  readonly mortgageCap?: number;
  readonly mortgageBand?: Band;
  /** What the funding rule called for this month, and the band its bid for public funds turns on: absent where funding is run by hand. */
  readonly fundingCalls?: FundingCalls;
  readonly fundingBand?: Band;
  /** True where what the bank's need for funding adds to its deposit rates is paid on new money alone. */
  readonly newMoneyOnly?: boolean;
  /** The floor on satisfaction a fee policy holds to, the ceiling on what a customer costs to win at the margin (months), and the months a platform is refreshed at (null: never): absent where their areas are run by hand. */
  readonly feeFloor?: number;
  readonly paybackCeiling?: number;
  readonly refreshMonths?: number | null;
}

type Value = number | boolean | string;

/** Two months' decisions set side by side: each set adds its lines to `changes`. */
export interface ChangeContext {
  readonly catalog: Catalog;
  readonly previous: PlayerDecisions;
  readonly next: PlayerDecisions;
  /** Absent where nothing is known of why the month's automated decisions were taken: every change is then the player's own. */
  readonly digest: DigestContext | undefined;
  readonly changes: ChangeEntry[];
  /** Where the bank's funding stood against a band. */
  funding(band: Band): ChangeReason;
  /** True where the area was handed to a policy or a department head, or between them, this month. */
  tookCharge(area: DecisionArea): boolean;
  /** A change made by whoever runs the area; `reason` where a rule made it. */
  setting(area: ChangeEntry['area'], control: string, from: Value, to: Value, unit: ChangeEntry['unit'], reason?: ChangeReason): void;
  /** A change that is the policy's or the department head's only in the month it took charge; otherwise the player's own. */
  handed(area: DecisionArea, control: string, from: Value, to: Value, unit: ChangeEntry['unit']): void;
  /** A change that is the player's own in every mode: a control that always asks (26 §4), listed under its area. */
  own(area: DecisionArea, control: string, from: Value, to: Value, unit: ChangeEntry['unit']): void;
}

/** A patch that has been applied: what an area taken back by hand starts from. */
export interface TakeBackContext {
  readonly catalog: Catalog;
  readonly patch: DecisionPatch;
  /** The settings before the patch, and after it: the set changes the latter. */
  readonly before: PlayerSettings;
  readonly settings: PlayerSettings;
  /** What was last decided. */
  readonly last: PlayerDecisions;
  /** True where the patch takes the area into the player's own hands from a policy or a department head. */
  taken(area: DecisionArea): boolean;
}

/**
 * One set of controls. `S` is what the player holds of it (saved with the game) and `D` what a
 * month is resolved with.
 */
export interface ControlSet<S extends object, D extends object> {
  /** What a bank opens with. */
  defaults(catalog: Catalog, opening: Opening): S;
  /** Applies the set's part of a patch to `next`, checking each value. */
  patch?(ctx: PatchContext): void;
  /** The set's part of the month's decisions: the player's own by hand, the policy's or the department head's otherwise. */
  decide(ctx: DecideContext): D;
  /** The set's lines of the month's change list. */
  changes?(ctx: ChangeContext): void;
  /** Settings queued for the coming month only: emptied once its decisions are locked. */
  readonly queued?: readonly (keyof S)[];
  /** Settings that are lists the player makes as long as they like, kept from month to month (paths, e.g. "marketing.lines"): a save's may be of any length. */
  readonly lists?: readonly string[];
  /** Once the month's decisions are locked: what the settings keep of them. */
  locked?(settings: PlayerSettings, decided: PlayerDecisions): void;
  /** An area taken back by hand starts from what was last decided for it, where the patch does not say otherwise (26 §1: no reset). */
  takeBack?(ctx: TakeBackContext): void;
}

export type { ControlMode };
