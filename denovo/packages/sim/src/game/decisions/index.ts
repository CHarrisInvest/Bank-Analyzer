import type {SwapOrder,UnderwriterOrder} from '@denovo/config';
import type {InsurerOrder} from '@denovo/config';
import type {CommunityOrder} from '@denovo/config';
import type {TitleCompanyOrder} from '@denovo/config';
import type {ServicesOrder} from '@denovo/config';
import type {SyndicationOrder} from '@denovo/config';
import type {AbsOrder} from '@denovo/config';
import type {LeaseOrder} from "@denovo/config";
import type {TrustRelease} from '@denovo/config';
import type {TreasuryOrder} from '@denovo/config';
import type {SbaOrder} from '@denovo/config';
import type { AllocationOrder, BusinessCommand, EntityOrder, ServicingOrder, MortgageOrder, ServiceEdits } from '@denovo/config';
import type { BoardPatch } from '../../governance/model';
/**
 * What the player controls, and how changes to it are checked (26_automation_and_delegation.md
 * §1, §10). `PlayerSettings` is what the player has set; `PlayerDecisions` is what the engine
 * resolved a month with, after policy and delegated areas had their say.
 *
 * The controls are declared in sets, one file each (`types.ts` says what a set is). This file
 * puts them together: the order of `SETS` is the order a patch is checked in and the order of the
 * month's change list.
 */
import type { DecisionArea } from '@denovo/config';
import { NO_AUTOMATION, type Automation } from '../../agents/assemble';
import type { RuledLoan } from '../../agents/credit-policy';
import type { Band } from '../../agents/funding-rule';
import type { Catalog } from '../../bank/catalog';
import type { MarketRates } from '../../bank/market-rates';
import type { BusinessModel, ManagementStyle } from '@denovo/config';
import type { ChangeEntry, ChangeReason } from '../state';
import { backOfficeControls, type BackOfficeDecisions, type BackOfficePatch, type BackOfficeSettings } from './back-office';
import { applicationControls, type ApplicationDecisions, type ApplicationPatch, type ApplicationSettings } from './applications';
import { allowanceControls, type AllowanceControlSettings, type AllowanceDecisions, type AllowancePatch } from './allowance';
import { complianceControls, type ComplianceDecisions, type CompliancePatch, type ComplianceSettings } from './compliance';
import { corporateControls, type CorporateDecisions, type CorporatePatch, type CorporateSettings } from './corporate';
import { depositControls, type DepositDecisions, type DepositPatch, type DepositSettings } from './deposits';
import { feeControls, type FeeDecisions, type FeePatch, type FeeSettings } from './fees';
import { fundingControls, type FundingDecisions, type FundingPatch, type FundingSettings } from './funding';
import { hedgeControls, type HedgeDecisions, type HedgePatch, type HedgeSettings } from './hedges';
import { lendingControls, type LendingDecisions, type LendingPatch, type LendingSettings } from './lending';
import { marketingControls, type MarketingDecisions, type MarketingPatch, type MarketingSettings } from './marketing';
import { materialControls, type MaterialLoanDecisions, type MaterialLoanPatch, type MaterialLoanSettings } from './material';
import { modeControls, type ModeDecisions, type ModePatch, type ModeSettings } from './modes';
import { officeControls, type OfficeDecisions, type OfficePatch, type OfficeSettings } from './offices';
import { premisesControls, type PremisesDecisions, type PremisesPatch, type PremisesSettings } from './premises';
import { programControls, type ProgramDecisions, type ProgramPatch, type ProgramSettings } from './programs';
import { rateRiskControls, type RateRiskDecisions, type RateRiskPatch, type RateRiskSettings } from './rate-risk';
import { saleControls, type SaleDecisions, type SalePatch, type SaleSettings } from './sales';
import { securitiesControls, type SecuritiesDecisions, type SecuritiesPatch, type SecuritiesSettings } from './securities';
import { staffingControls, type StaffingDecisions, type StaffingPatch, type StaffingSettings } from './staffing';
import { technologyControls, type TechnologyDecisions, type TechnologyPatch, type TechnologySettings } from './technology';
import type { ChangeContext, ControlSet, DecideInputs, DigestContext, OfficeLimits, PatchStanding, ValidationIssue, ValidationResult } from './types';
import { wholesaleControls, type WholesaleControlSettings, type WholesaleDecisions, type WholesalePatch } from './wholesale';
import { workoutControls, type WorkoutControlSettings, type WorkoutDecisions, type WorkoutPatch } from './workouts';

export type { AllowancePolicy, AllowanceSettings } from './allowance';
export type { Filing } from './applications';
export type { ComplianceLevels, ReinvestmentLevels } from './compliance';
export type { HedgeOrder } from './hedges';
export { defaultLoanTerms, defaultSecuritiesPolicy, type SecuritiesPolicy } from './house';
export type { LendingPolicy } from './lending';
export { defaultMaterialSettings } from './material';
export type { Modes } from './modes';
export type { OfficeOrder } from './offices';
export { HEAD_OFFICE_GROWTH, type HeadOfficeGrowth, type HeadOfficeOrder, type OfficeActionOrder } from './premises';
export { MARKETING_MODES, type MarketingControl, type MarketingLine, type MarketingMode } from './marketing';
export type { LoanSaleSettings, MortgagePolicy } from './sales';
export type { SecurityOrder } from './securities';
export type { StaffingControl } from './staffing';
export type { ControlSet, DecideInputs, DigestContext, OfficeLimits, PatchStanding, ValidationIssue, ValidationResult } from './types';
export type { WorkoutPolicy } from './workouts';

/** What the player has set: saved with the game. */
export interface PlayerSettings extends ModeSettings, DepositSettings, FeeSettings, LendingSettings, SecuritiesSettings, FundingSettings, RateRiskSettings, HedgeSettings, WholesaleControlSettings, CorporateSettings, OfficeSettings, MaterialLoanSettings, WorkoutControlSettings, SaleSettings, ProgramSettings, AllowanceControlSettings, ComplianceSettings, ApplicationSettings, StaffingSettings, BackOfficeSettings, TechnologySettings, MarketingSettings, PremisesSettings {}

/** What a month was resolved with. */
export interface PlayerDecisions extends ModeDecisions, DepositDecisions, FeeDecisions, LendingDecisions, SecuritiesDecisions, FundingDecisions, RateRiskDecisions, HedgeDecisions, WholesaleDecisions, CorporateDecisions, OfficeDecisions, MaterialLoanDecisions, WorkoutDecisions, SaleDecisions, ProgramDecisions, AllowanceDecisions, ComplianceDecisions, ApplicationDecisions, StaffingDecisions, BackOfficeDecisions, TechnologyDecisions, MarketingDecisions, PremisesDecisions {
  readonly month: number;
}

/** A change to settings: only what is named changes. Products are named by id. */
export interface DecisionPatch extends BoardPatch, ModePatch, DepositPatch, FeePatch, LendingPatch, SecuritiesPatch, FundingPatch, RateRiskPatch, HedgePatch, WholesalePatch, CorporatePatch, OfficePatch, MaterialLoanPatch, WorkoutPatch, SalePatch, ProgramPatch, AllowancePatch, CompliancePatch, ApplicationPatch, StaffingPatch, BackOfficePatch, TechnologyPatch, MarketingPatch, PremisesPatch {
  /** A dated, one-shot player instruction, never a standing policy. */
  readonly treasury?:TreasuryOrder;
  readonly agencyTransfer?: TrustRelease;
  readonly wealthTransfer?: TrustRelease;
  readonly trustTransfer?: TrustRelease;
  readonly cardTransfer?: Extract<TreasuryOrder,{action:'transfer'}>;
  readonly swaps?:SwapOrder;
  readonly underwriting?:UnderwriterOrder;
  readonly insurer?:InsurerOrder;
  readonly community?:CommunityOrder;
  readonly titleCompany?:TitleCompanyOrder;
  readonly dataServices?:ServicesOrder;
  readonly syndications?:SyndicationOrder;
  readonly securitization?:AbsOrder;
  readonly lease?:LeaseOrder;
  readonly sba?:SbaOrder;
  readonly servicing?: ServicingOrder;
  readonly mortgage?: MortgageOrder;
  readonly business?: BusinessCommand;
  readonly service?: ServiceEdits;
  readonly allocation?: AllocationOrder;
  readonly entityOrders?: EntityOrder[];
}

/** A set whatever its own settings are. */
type AnySet = Omit<ControlSet<object, object>, 'queued'> & { readonly queued?: readonly (keyof PlayerSettings)[] };

/** Every set of controls. Who decides comes first: the sets after it read the modes a patch has just set. */
const SETS: readonly AnySet[] = [modeControls, depositControls, feeControls, lendingControls, securitiesControls, fundingControls, rateRiskControls, hedgeControls, wholesaleControls, corporateControls, officeControls, materialControls, workoutControls, saleControls, programControls, allowanceControls, complianceControls, applicationControls, staffingControls, backOfficeControls, technologyControls, marketingControls, premisesControls];

/**
 * The order version 25 of a save lays the settings and a month's decisions out in. The state's
 * fingerprint reads the keys in order, so the order is kept; a setting added since follows these,
 * in the order its set declares it.
 */
const SETTINGS_AS_SAVED: readonly (keyof PlayerSettings)[] = ['modes', 'depositRates', 'depositOffsetVsMarket', 'loanPricingLevel', 'loanStandardsLevel', 'securitiesPolicy', 'minimumCashShareOfDeposits', 'cblrElected', 'loanOffered', 'loanOpens', 'depositOffered', 'orders', 'offices', 'fundingBand', 'loanPricingMoves', 'takenOver', 'allowance', 'loanTerms', 'loanTierLimits', 'material', 'loanActions', 'workouts', 'propertyActions', 'loanSales', 'poolSales', 'applications', 'partners', 'partnerActions', 'participationOrders', 'lendingPolicy', 'workoutPolicy', 'materialPolicy', 'mortgagePolicy', 'allowancePolicy'];
const DECISIONS_AS_SAVED: readonly (keyof PlayerDecisions)[] = ['month', 'modes', 'depositRates', 'loanPricingLevel', 'loanStandardsLevel', 'orders', 'autoInvest', 'minimumCashShareOfDeposits', 'cblrElected', 'loanOffered', 'depositOffered', 'loanOpens', 'offices', 'allowance', 'loanTerms', 'loanTierLimits', 'material', 'loanActions', 'workouts', 'propertyActions', 'loanSales', 'poolSales', 'applications', 'partners', 'partnerActions', 'participationOrders', 'ruledLoanActions'];

/** The same values with their keys in `order`, and any key it does not name after them. */
function laidOut<T extends object>(value: T, order: readonly (keyof T)[]): T {
  const out: Partial<T> = {};
  for (const key of order) if (key in value) out[key] = value[key];
  // The rest in the order they were set (what `Object.assign` would add, without setting again what is laid out already).
  for (const key of Object.keys(value) as (keyof T)[]) if (!(key in out)) out[key] = value[key];
  return out as T;
}

/** What a bank opens with. Without a business model every product in the catalog is offered (headless runs and tests). */
export function defaultSettings(catalog: Catalog, startingDepositRates: readonly number[], style?: ManagementStyle, model?: BusinessModel): PlayerSettings {
  const settings: Partial<PlayerSettings> = {};
  for (const set of SETS) Object.assign(settings, set.defaults(catalog, { startingDepositRates, style, model }));
  return laidOut(settings as PlayerSettings, SETTINGS_AS_SAVED);
}

/** Applies a patch to a copy of the settings and checks the result. Nothing changes unless every part is valid. */
export function applyPatch(catalog: Catalog, settings: PlayerSettings, patch: DecisionPatch, offices: OfficeLimits | null = null, month = 0, standing?: PatchStanding): { settings: PlayerSettings; result: ValidationResult } {
  const issues: ValidationIssue[] = [];
  const next = structuredClone(settings);
  const inRange = (control: string, value: number, min: number, max: number): boolean => {
    if (Number.isFinite(value) && value >= min && value <= max) return true;
    issues.push({ control, code: 'outOfRange', min, max });
    return false;
  };
  const whole = (control: string, value: number, min: number, max: number): boolean => {
    if (!Number.isInteger(value)) {
      issues.push({ control, code: 'notWholeNumber', min, max });
      return false;
    }
    return inRange(control, value, min, max);
  };
  for (const set of SETS) set.patch?.({ catalog, patch, settings, next, month, offices, standing, issues, inRange, whole });
  return issues.length > 0 ? { settings, result: { ok: false, issues } } : { settings: next, result: { ok: true, issues } };
}

/**
 * After a patch that takes an area, or a product of one, back into the player's own hands: its
 * settings start from what was last decided for it, where the patch does not say otherwise
 * (26 §1: no reset). `before` is the settings the patch was applied to, `settings` the result.
 */
export function startFromLastDecided(catalog: Catalog, before: PlayerSettings, settings: PlayerSettings, patch: DecisionPatch, last: PlayerDecisions | null): void {
  if (!last) return;
  const taken = (area: DecisionArea) => before.modes[area] !== 'manual' && settings.modes[area] === 'manual';
  for (const set of SETS) set.takeBack?.({ catalog, patch, before, settings, last, taken });
}

/**
 * Decision assembly, tick phase 0 (26 §10): each set's controls come from the player's own
 * settings (Manual), from the player's policy (Policy), or from the department head (Delegated),
 * merged into one `PlayerDecisions`. The rules themselves are in `agents/`.
 */
export function assembleDecisions(catalog: Catalog, settings: PlayerSettings, rates: MarketRates, month: number, survey: Readonly<Record<string, number>> | null = null, automation: Readonly<Automation> = NO_AUTOMATION, loans: readonly RuledLoan[] = [], wellCapitalized = true, more: DecideInputs = {}): PlayerDecisions {
  const decisions: Partial<PlayerDecisions> = { month };
  const context = { catalog, settings, rates, month, survey, automation, loans, wellCapitalized, prevailingRates: more.prevailingRates === true, surveyRange: more.surveyRange ?? null, funding: more.funding ?? null, rateRisk: more.rateRisk ?? null, compliance: more.compliance ?? null, ratio: more.ratio ?? null, model: more.model ?? null, staffing: more.staffing ?? null, fees: more.fees ?? null, marketing: more.marketing ?? null, network: more.network ?? null, technology: more.technology ?? null };
  for (const set of SETS) Object.assign(decisions, set.decide(context));
  return laidOut(decisions as PlayerDecisions, DECISIONS_AS_SAVED);
}

/** The decisions of Phase 7's areas alone (staffing, fees and features, marketing, the branch network, technology and the back office), as the month would take them: what their read models show in force. */
export type OperationsDecisions = StaffingDecisions & FeeDecisions & MarketingDecisions & PremisesDecisions & TechnologyDecisions & BackOfficeDecisions;
export function decideOperations(catalog: Catalog, settings: PlayerSettings, rates: MarketRates, month: number, automation: Readonly<Automation>, more: DecideInputs = {}): OperationsDecisions {
  const context = { catalog, settings, rates, month, survey: null, automation, loans: [], wellCapitalized: true, prevailingRates: false, surveyRange: null, funding: null, rateRisk: null, compliance: null, ratio: null, model: more.model ?? null, staffing: more.staffing ?? null, fees: more.fees ?? null, marketing: more.marketing ?? null, network: more.network ?? null, technology: more.technology ?? null };
  return { ...staffingControls.decide(context), ...feeControls.decide(context), ...marketingControls.decide(context), ...premisesControls.decide(context), ...technologyControls.decide(context), ...backOfficeControls.decide(context) };
}

/** Once a month's decisions are locked: what was queued for it is emptied, and the settings keep what a set has them keep. */
export function settleSettings(settings: PlayerSettings, decided: PlayerDecisions): void {
  for (const set of SETS) {
    for (const key of set.queued ?? []) (settings[key] as unknown[]) = [];
    set.locked?.(settings, decided);
  }
}

/** What changed between two months' decisions. With `digest`, automated changes carry their reason and estimated effect. */
export function diffDecisions(catalog: Catalog, previous: PlayerDecisions | null, next: PlayerDecisions, digest?: DigestContext): ChangeEntry[] {
  if (!previous) return [];
  const changes: ChangeEntry[] = [];
  const { month, modes } = next;
  const tookCharge = (area: DecisionArea): boolean => modes[area] !== 'manual' && previous.modes[area] !== modes[area];
  const context: ChangeContext = {
    catalog,
    previous,
    next,
    digest,
    changes,
    tookCharge,
    funding(band: Band): ChangeReason {
      const ratio = digest?.ratio ?? null;
      const code = ratio === null ? 'fundingInBand' : ratio > band.high ? 'fundingShort' : ratio < band.low ? 'fundingAmple' : 'fundingInBand';
      return { code, ...(ratio === null ? {} : { ratio }), low: band.low, high: band.high };
    },
    setting(area, control, from, to, unit, reason) {
      const mode = area === 'corporate' ? 'manual' : modes[area];
      if (from !== to) changes.push({ month, area, mode, kind: 'setting', control, from, to, unit, ...(reason && mode !== 'manual' ? { reason } : {}) });
    },
    handed(area, control, from, to, unit) {
      if (from === to) return;
      const charge = tookCharge(area);
      changes.push({ month, area, mode: charge ? modes[area] : 'manual', kind: 'setting', control, from, to, unit, ...(charge ? { reason: { code: 'tookCharge' as const } } : {}) });
    },
    own(area, control, from, to, unit) {
      if (from !== to) changes.push({ month, area, mode: 'manual', kind: 'setting', control, from, to, unit });
    },
  };
  for (const set of SETS) set.changes?.(context);
  return changes;
}

/**
 * What saved settings lack or hold in another shape than a bank opens with: the first setting at
 * fault, or null. A list by product must be as long as the catalog has it; a list queued for the
 * coming month, or one the player makes as long as they like, may be of any length.
 */
export function settingsProblem(catalog: Catalog, settings: PlayerSettings): string | null {
  const fresh = defaultSettings(catalog, catalog.deposits.map(() => 0));
  const queued = new Set<string>([...SETS.flatMap((set) => set.queued ?? []), ...SETS.flatMap((set) => set.lists ?? [])]);
  const differs = (saved: unknown, made: unknown, path: string): string | null => {
    if (Array.isArray(made)) return Array.isArray(saved) && (queued.has(path) || saved.length === made.length) ? null : path;
    if (made !== null && typeof made === 'object') {
      if (saved === null || typeof saved !== 'object') return path;
      for (const [key, value] of Object.entries(made)) {
        const found = differs((saved as Record<string, unknown>)[key], value, path === '' ? key : `${path}.${key}`);
        if (found) return found;
      }
      return null;
    }
    return typeof saved === typeof made ? null : path;
  };
  return differs(settings, fresh, '');
}
