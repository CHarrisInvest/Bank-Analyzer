/**
 * The rules a month's decisions are taken by (26_automation_and_delegation.md §10): each area's
 * controls come from the player's own settings (Manual), from the player's policy (Policy), or
 * from the department head (Delegated). The sets of `game/decisions/` call these and merge what
 * they give into one `PlayerDecisions`.
 *
 * Pricing follows the rule the other banks follow (`funding-rule.ts`). Deposit rates track
 * what the bank's markets pay, plus the player's offset in Policy, plus a premium that rises
 * when loans outgrow the bank's funding and falls when funding is to spare. Loan pricing starts
 * from the level the player chose (the house level when Delegated) and is moved dearer or
 * cheaper by the same need, within a set number of levels, and no cheaper than a floor on what
 * a new loan returns. Credit standards start from the same level and tighten with lenders
 * everywhere and with the bank's own late loans (`lending-policy.ts`). A product the player has
 * taken over keeps the player's own settings while the rest of its area is automated.
 *
 * Credit administration, the loans kept one by one, mortgage sales and the allowance each
 * follow a rule (`credit-policy.ts`): the player's in Policy, the house's when Delegated.
 */
import type { ControlMode, SpareCashUse } from '@denovo/config';
import type { PlayerBank } from '../bank/bank';
import type { CapitalTarget } from '../bank/capital';
import type { Catalog } from '../bank/catalog';
import { surveyedDepositRate } from '../bank/demand';
import { houseWaterfall, type WaterfallStep } from '../bank/funding';
import type { MarketRates } from '../bank/market-rates';
import { grossLoans, netAssets, totalDeposits } from '../bank/measures';
import type { LoanAction, MaterialSettings } from '../bank/material';
import type { DepositOrder, WholesaleSettings } from '../bank/wholesale';
import type { WorkoutSettings } from '../bank/workouts';
import type { AllowanceSettings, PlayerSettings } from '../game/decisions';
import { defaultLoanTerms, defaultSecuritiesPolicy, type SecuritiesPolicy } from '../game/decisions/house';
import { allowanceOverlay, materialRuleActions, MORTGAGE_TRIGGER, mortgageTrigger, type RuledLoan } from './credit-policy';
import { postureShift, type SurveyRange } from './deposit-policy';
import { fundingCalls, NO_FUNDING_CALLS, publicFundsBidding, type FundingCalls, type FundingRule, type FundingSignals } from './funding-policy';
import { hedgeCall, NO_HEDGE_CALL, type HedgeCall, type RateRiskRule, type RateRiskSignals } from './rate-risk-policy';
import type { ComplianceSignals } from './compliance-policy';
import { stepFeeCuts, type FeeRule, type FeeSignals } from './fee-policy';
import { stepMarketingShare, stepMarketingTilt, type MarketingRule, type MarketingSignals } from './marketing-policy';
import type { NetworkSignals } from './network-policy';
import { losingMoney, type StaffingSignals } from './staffing-policy';
import type { TechnologySignals } from './technology-policy';
import { bandGap, moveToward, postureWanted, premiumWanted, type Band } from './funding-rule';
import { squeezedLimit, standardsLevel, stepFloorMoves, stepHeld, stepSqueeze, stepStandards } from './lending-policy';

/** Where the bank's automated pricing stands: carried from month to month, since it moves part of the way each month. */
export interface Automation {
  /** Added to what the bank's markets pay on deposits, decimal; below zero when funding is to spare. */
  depositPremium: number;
  /** Dispersions of loan rates the bank prices above (below zero: under) the level it started from. */
  loanPosture: number;
  /** By kind of loan: levels its credit standards are tightened from where they were set, before rounding to whole levels. */
  standards: number[];
  /** By kind of loan: how far a department head has given up the weaker credit tiers for want of capacity, 0 to 1. */
  tierSqueeze: number[];
  /** By loan product: pricing levels dearer than funding calls for, to meet the floor on return. */
  floorMoves: number[];
  /** Why saleable mortgages are being made to be sold (`MORTGAGE_TRIGGER`). */
  mortgageTrigger: number;
  /** What the allowance's rule adds to the model's figure, as last reckoned. */
  allowanceOverlay: number;
  /** By kind of loan: the whole levels its credit standards are tightened by, which is `standards` in force. */
  standardsHeld: number[];
  /** By family of accounts (`customers/fees.json`): how many presets under the player's own schedule a fee policy runs its fees, for customers' satisfaction; empty where fees are not run by a policy. */
  feeCuts: number[];
  /** The share of the marketing budget set that the ceiling on payback takes away, before it is put in steps (0: all of it spent). */
  marketingCut: number;
  /** By marketing target: a department head's weight on it against the emphasis's, before it is put in steps; empty where marketing is not delegated (every target at 1). */
  marketingTilt: number[];
  /** 1 where the staffing rule runs every function but lending lean, as its last quarterly review found the bank losing money; 0 otherwise, and by hand. */
  staffingLean: number;
}

export const NO_AUTOMATION: Readonly<Automation> = { depositPremium: 0, loanPosture: 0, standards: [], tierSqueeze: [], floorMoves: [], mortgageTrigger: 0, allowanceOverlay: 0, standardsHeld: [], feeCuts: [], marketingCut: 0, marketingTilt: [], staffingLean: 0 };

/**
 * What the policies of lending and credit turn on: figures of the bank as last month left it
 * (26 §10: the information the player would have had).
 */
export interface PolicySignals {
  /** The month being decided, counted from the game's first. */
  readonly month: number;
  /** By kind of loan: the share of the bank's loans that are 30 days late or more; and of all its loans. */
  readonly delinquency: readonly number[];
  readonly delinquencyAll: number;
  /** By kind of loan: lenders' net tightening. */
  readonly tightening: readonly number[];
  /** By kind of loan: approved loans waiting past their month, in months of what the bank's offices close. */
  readonly waitingMonths: readonly number[];
  /** True in a month in which pricing is reviewed against the floor on return: the returns below were reckoned. */
  readonly returnsReckoned: boolean;
  /** By loan product: what a loan made at the pricing level in force returns a year on the capital held against it, and what one made a level cheaper would; null where none is reckoned. */
  readonly returns: readonly (number | null)[];
  readonly returnsOneCheaper: readonly (number | null)[];
  /** The mortgages the bank holds that it could have sold, as a share of its assets. */
  readonly mortgagesHeld: number;
  /** The loans kept one by one. */
  readonly material: readonly RuledLoan[];
  /** Where the bank's liquidity stood against the board's limits; absent or null where funding is run by hand. */
  readonly funding?: FundingSignals | null;
  /** Where the bank stood against the board's limits on interest-rate risk; absent or null but in a month the position is reviewed, with interest-rate risk not run by hand. */
  readonly rateRisk?: RateRiskSignals | null;
  /** Where its compliance programs stood; absent or null where compliance is run by hand. */
  readonly compliance?: ComplianceSignals | null;
  /** How far the bank could grow before each of its own capital targets binds, cents (below zero: how far it stands under), on its capital as last measured; absent or null before it is first measured. */
  readonly capitalRoom?: Readonly<Record<CapitalTarget, number>> | null;
  /** What the rules of Phase 7's areas read (26 §2): each absent or null where its area is run by hand. */
  readonly staffing?: StaffingSignals | null;
  readonly fees?: FeeSignals | null;
  readonly marketing?: MarketingSignals | null;
  readonly network?: NetworkSignals | null;
  readonly technology?: TechnologySignals | null;
}

/**
 * Loans as a share of deposits and capital: what the pricing policies steer by. Capital counts
 * because a new bank funds its first loans with it. Null while the bank has no funding at all.
 */
export function fundingRatio(catalog: Catalog, bank: PlayerBank): number | null {
  const balances = bank.ledger.balances;
  const funding = totalDeposits(catalog, balances) + netAssets(catalog, balances);
  return funding > 0 ? grossLoans(catalog, balances) / funding : null;
}

/** The band an area steers by: the player's in Policy, the house's when Delegated. */
export function bandOf(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): Band {
  return mode === 'policy' ? settings.fundingBand : catalog.config.player.fundingBand;
}

/** The effective appetite in delegation respects both the player and the house. */
export function appetiteOf(catalog: Catalog, mode: ControlMode, settings: PlayerSettings) {
  const { appetites } = catalog.config.policies.lending;
  return (appetites[mode === 'policy' ? settings.lendingPolicy.appetite : Math.min(settings.lendingPolicy.appetite, catalog.policy.appetite)] ?? appetites[catalog.policy.appetite]) as (typeof appetites)[number];
}

/** Delegation can raise the approved return floor. No floor applies by hand. */
export function returnFloorOf(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): number {
  return mode === 'manual' ? 0 : mode === 'policy' ? settings.lendingPolicy.returnFloor : Math.max(settings.lendingPolicy.returnFloor, catalog.config.policies.lending.returnFloor.house);
}

/** The rule mortgages are sold by: the player's in Policy, the house's when Delegated. */
export function mortgageRuleOf(catalog: Catalog, mode: ControlMode, settings: PlayerSettings) {
  return mode === 'policy' ? settings.mortgagePolicy : catalog.config.policies.mortgageSales.house;
}

/** The rule the allowance is reckoned by: the player's in Policy, the house's when Delegated. */
export function allowanceRuleOf(catalog: Catalog, mode: ControlMode, settings: PlayerSettings) {
  const { rules } = catalog.config.policies.allowance;
  return (rules[mode === 'policy' ? settings.allowancePolicy.rule : catalog.policy.allowanceRule] ?? rules[catalog.policy.allowanceRule]) as (typeof rules)[number];
}

/** The floor on satisfaction fees are held to: the player's in Policy, the house's when Delegated. */
export function feeRuleOf(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): FeeRule {
  return mode === 'policy' ? settings.feePolicy : catalog.config.policies.fees.house;
}

/** The ceiling on what a customer costs to win at the margin: the player's in Policy, the house's when Delegated. */
export function marketingRuleOf(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): MarketingRule {
  return mode === 'policy' ? settings.marketingPolicy : catalog.config.policies.marketing.house;
}

/**
 * A month's move of what the bank's policies and department heads carry from month to month,
 * given where its funding stands and, with `signals`, how its loans are doing. An area run by
 * hand carries nothing. Without `signals` what turns on them stays where it was.
 */
export function stepAutomation(catalog: Catalog, settings: PlayerSettings, automation: Readonly<Automation>, ratio: number | null, signals?: PolicySignals): Automation {
  const { deposits: need, loans: lending } = { deposits: catalog.config.marketDynamics.deposits.fundingNeed, loans: catalog.config.marketDynamics.loans.fundingNeed };
  const { depositPricing, loanPricing, mortgageSales, allowance } = settings.modes;
  const policy = catalog.config.policies;
  const appetite = appetiteOf(catalog, loanPricing, settings);
  const floor = returnFloorOf(catalog, loanPricing, settings);
  const mostUp = (loanPricing === 'policy' ? settings.loanPricingMoves : catalog.config.player.loanPricingMoves).up;
  const rule = allowanceRuleOf(catalog, allowance, settings);
  // An area run by hand carries nothing, so its part of this record is empty.
  const standards = (loanPricing === 'manual' ? [] : catalog.families).map((family, f) => {
    const at = automation.standards[f] ?? 0;
    return signals ? stepStandards(appetite, at, { tightening: signals.tightening[f] ?? 0, delinquency: signals.delinquency[f] ?? 0, reference: policy.lending.delinquencyReference[family] }, policy.lending.adjustmentPerMonth) : at;
  });
  // While the bank stands under its own leverage target, automated pricing pays nothing over its posture to grow its deposits (10 §4.5: the growth gate).
  const wanted = premiumWanted(need, bandGap(ratio, bandOf(catalog, depositPricing, settings)));
  const leverageShort = signals?.capitalRoom ? signals.capitalRoom.leverage < 0 : false;
  return {
    depositPremium: depositPricing === 'manual' ? 0 : moveToward(automation.depositPremium, leverageShort ? Math.min(0, wanted) : wanted, need.adjustmentPerMonth),
    loanPosture: loanPricing === 'manual' ? 0 : moveToward(automation.loanPosture, postureWanted(lending, bandGap(ratio, bandOf(catalog, loanPricing, settings))), lending.adjustmentPerMonth),
    standards,
    // Only a department head gives up tiers for want of capacity: a policy's limits are the player's.
    tierSqueeze: (loanPricing === 'delegated' ? catalog.families : []).map((_, f) => {
      const at = automation.tierSqueeze[f] ?? 0;
      return signals ? stepSqueeze(policy.lending.capacity, at, signals.waitingMonths[f] ?? 0) : at;
    }),
    floorMoves: (loanPricing === 'manual' ? [] : catalog.loans).map((_, i) => {
      const at = automation.floorMoves[i] ?? 0;
      if (settings.takenOver.loans[i]) return 0;
      // Between reviews pricing stays where the last one put it; with the floor taken away it has nothing to hold up.
      if (!(floor > 0)) return 0;
      return signals?.returnsReckoned ? stepFloorMoves(at, floor, signals.returns[i] ?? null, signals.returnsOneCheaper[i] ?? null, mostUp) : at;
    }),
    mortgageTrigger: mortgageSales === 'manual' ? MORTGAGE_TRIGGER.none : signals ? mortgageTrigger(mortgageRuleOf(catalog, mortgageSales, settings), signals.mortgagesHeld, ratio, bandOf(catalog, mortgageSales, settings)) : automation.mortgageTrigger,
    // The allowance's rule is applied every so many months (26 §2: each quarter).
    allowanceOverlay: allowance === 'manual' ? 0 : signals && signals.month % policy.allowance.everyMonths === 0 ? allowanceOverlay(policy.allowance, rule, signals.delinquencyAll) : automation.allowanceOverlay,
    standardsHeld: standards.map((carried, f) => stepHeld(automation.standardsHeld[f] ?? 0, carried, policy.lending.hysteresis)),
    // Fees under a policy are reviewed against its floor each quarter; a department head keeps its preset and only flags.
    feeCuts: settings.modes.fees !== 'policy' ? [] : signals?.fees && signals.month % policy.fees.everyMonths === 0 ? stepFeeCuts(catalog, settings.feePolicy, automation.feeCuts, signals.fees, signals.fees.cheaper) : catalog.config.fees.families.map((_, f) => automation.feeCuts[f] ?? 0),
    marketingCut: settings.modes.marketing === 'manual' ? 0 : signals ? 1 - stepMarketingShare(policy.marketing, marketingRuleOf(catalog, settings.modes.marketing, settings), 1 - automation.marketingCut, signals.marketing ?? null) : automation.marketingCut,
    marketingTilt: settings.modes.marketing !== 'delegated' ? [] : signals ? stepMarketingTilt(policy.marketing, automation.marketingTilt, signals.marketing ?? null) : [...automation.marketingTilt],
    // The staffing rule reviews the bank each quarter: a year's income near nothing does not move the postures month by month.
    staffingLean: settings.modes.staffing === 'manual' ? 0 : signals?.staffing && signals.month % policy.staffing.everyMonths === 0 ? (losingMoney(settings.modes.staffing === 'policy' ? settings.staffingPolicy : policy.staffing.house, signals.staffing) ? 1 : 0) : automation.staffingLean,
  };
}

/** By kind of account (`catalog.depositKinds`): the place in its market's range of rates the bank prices at, 0 to 1: the player's posture in Policy, the house's when Delegated. */
export function depositPositionsOf(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): number[] {
  const { postures } = catalog.config.policies.depositPricing;
  const house = postures[catalog.policy.posture]?.position ?? 0.5;
  return catalog.depositKinds.map((_, k) => (mode === 'policy' ? (postures[settings.depositPolicy.posture[k] ?? -1]?.position ?? house) : house));
}

/** True where what the bank's need for funding adds is paid as a rate for new money alone, on the accounts that can have one: the player's choice in Policy, the house's when Delegated. */
export function newMoneyOnlyOf(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): boolean {
  return mode === 'policy' ? settings.depositPolicy.newMoneyOnly : mode === 'delegated' ? catalog.config.policies.depositPricing.newMoney.house : false;
}

/** True for a product that can carry a rate for new money alone: a customer's account without a term that pays interest. */
export function takesNewMoneyRate(catalog: Catalog, product: number): boolean {
  const p = catalog.deposits[product];
  return p !== undefined && p.source === 'customers' && p.type !== 'nib' && p.type !== 'time';
}

/**
 * Deposit rates for the month, by product. `survey` is what the banks of the bank's counties
 * offered last month, where the bank is in the county markets, and `range` how far apart they
 * were: an automated product is priced at its posture's place among them, plus the policy's
 * offset, plus `premium`, what the bank's funding adds, and no higher than the policy's most.
 * Where the premium is paid on new money alone, the accounts that can carry such a rate are left
 * without it here.
 */
export function decideDepositRates(catalog: Catalog, mode: ControlMode, settings: PlayerSettings, rates: MarketRates, survey: Readonly<Record<string, number>> | null = null, premium = 0, range: Readonly<Record<string, SurveyRange>> | null = null): number[] {
  const offset = mode === 'policy' ? settings.depositOffsetVsMarket : catalog.config.player.depositOffsetVsMarket;
  const cap = catalog.config.player.maxDepositRate;
  const positions = mode === 'manual' || !range || !survey ? null : depositPositionsOf(catalog, mode, settings);
  const onNewMoney = premium > 0 && newMoneyOnlyOf(catalog, mode, settings);
  return catalog.deposits.map((p, i) => {
    if (p.type === 'nib') return 0;
    // A product the bank does not offer is carried at the market's rate, which is where it starts if the bank adds it.
    if ((mode === 'manual' || settings.takenOver.deposits[i]) && settings.depositOffered[i]) return settings.depositRates[i] as number;
    const shift = positions && range && survey ? postureShift(range[p.type], survey[p.type], positions[catalog.depositKindOf[i] as number] as number) : 0;
    const most = mode === 'policy' ? Math.min(cap, settings.depositPolicy.maxRate[i] ?? cap) : cap;
    return Math.min(most, Math.max(0, surveyedDepositRate(catalog, rates, i, survey) + shift + offset + (onNewMoney && takesNewMoneyRate(catalog, i) ? 0 : premium)));
  });
}

/**
 * Loan pricing levels for the month, by product: the level nearest to where the bank started
 * (the player's level in Policy, the house level when Delegated) moved by `posture`
 * dispersions, no more levels down or up than the area allows.
 */
export function decideLoanPricing(catalog: Catalog, mode: ControlMode, settings: PlayerSettings, posture = 0, floorMoves: readonly number[] = []): number[] {
  const { pricingLevels, defaultPricingLevel } = catalog.config.tiers;
  const moves = mode === 'policy' ? settings.loanPricingMoves : catalog.config.player.loanPricingMoves;
  return catalog.loans.map((_, i) => {
    const own = settings.loanPricingLevel[i] as number;
    if (mode === 'manual' || settings.takenOver.loans[i]) return own;
    const base = mode === 'policy' ? own : defaultPricingLevel;
    const wanted = (pricingLevels[base - 1]?.dispersions ?? 0) + posture;
    let best = base;
    let distance = Math.abs((pricingLevels[base - 1]?.dispersions ?? 0) - wanted);
    for (const level of pricingLevels) {
      if (level.level < base - moves.down || level.level > base + moves.up) continue;
      const away = Math.abs(level.dispersions - wanted);
      if (away < distance) {
        best = level.level;
        distance = away;
      }
    }
    // The floor on return prices a product dearer than funding calls for, no further than the area may move.
    return Math.min(pricingLevels.length, base + moves.up, best + (floorMoves[i] ?? 0));
  });
}

/**
 * Credit standards for the month, by product: the level the bank started from (the player's in
 * Policy, the house level when Delegated), tightened by the whole levels the kind of loan holds.
 */
export function decideLoanStandards(catalog: Catalog, mode: ControlMode, settings: PlayerSettings, held: readonly number[] = []): number[] {
  const { standards, defaultStandardsLevel } = catalog.config.tiers;
  return catalog.loans.map((_, i) => {
    const own = settings.loanStandardsLevel[i] as number;
    if (mode === 'manual' || settings.takenOver.loans[i]) return own;
    return standardsLevel(mode === 'policy' ? own : defaultStandardsLevel, held[catalog.loanFamily[i] as number] ?? 0, standards.length);
  });
}

/** The term sheet for the month: the player's own, except that a department head lends on the standard terms. */
export function decideLoanTerms(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): number[] {
  if (mode !== 'delegated') return [...settings.loanTerms];
  const house = defaultLoanTerms(catalog, catalog.loans.length);
  const K = catalog.terms.length;
  return house.map((option, at) => (settings.takenOver.loans[Math.floor(at / K)] ? (settings.loanTerms[at] as number) : option));
}

/**
 * The most of each credit tier's approvable applications the bank books, by product × tier: the
 * player's own by hand; in Policy no more than the player's risk appetite takes either; when
 * Delegated the house appetite's, with the weaker tiers given up while the pipeline is full.
 */
export function decideTierLimits(catalog: Catalog, mode: ControlMode, settings: PlayerSettings, squeeze: readonly number[] = []): number[] {
  const T = catalog.tiers;
  if (mode === 'manual') return [...settings.loanTierLimits];
  const appetite = mode === 'delegated' ? catalog.config.policies.lending.appetites[catalog.policy.appetite] : appetiteOf(catalog, mode, settings);
  if (!appetite) throw Error('Missing house appetite');
  const { capacity } = catalog.config.policies.lending;
  return settings.loanTierLimits.map((own, at) => {
    const i = Math.floor(at / T);
    const t = at % T;
    if (settings.takenOver.loans[i]) return own;
    const ceiling = appetite.tierLimits[t] ?? 1;
    if (mode === 'policy') return Math.min(own, ceiling);
    return Math.min(ceiling, squeezedLimit(capacity, squeeze[catalog.loanFamily[i] as number] ?? 0, t, T));
  });
}

/**
 * The department proposes its house schedule. Clamp that proposal at the
 * decision boundary for both the live book and its quoted term sheets.
 */
export function approvedTierLimits(catalog: Catalog, mode: ControlMode, settings: PlayerSettings, squeeze: readonly number[]): number[] {
  const limits = decideTierLimits(catalog, mode, settings, squeeze);
  if (mode !== 'delegated') return limits;
  const board = appetiteOf(catalog, mode, settings);
  return limits.map((limit, at) => settings.takenOver.loans[Math.floor(at / catalog.tiers)] ? limit
    : Math.min(limit, settings.loanTierLimits[at] as number, board.tierLimits[at % catalog.tiers] ?? 1));
}

/** Each product's modification program and way of disposing of property: the player's own by hand, otherwise what the workout stance means for it. */
export function decideWorkouts(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): WorkoutSettings {
  if (mode === 'manual') return { program: [...settings.workouts.program], disposition: [...settings.workouts.disposition] };
  const stance = mode === 'policy' ? settings.workoutPolicy.stance : catalog.policy.stance;
  const programs = catalog.policy.stancePrograms[stance] ?? [];
  const ways = catalog.policy.stanceDisposition[stance] ?? [];
  // A policy may name one way of disposing of property for every loan type it can be used for.
  const preferred = mode === 'policy' ? settings.workoutPolicy.disposition : -1;
  return {
    program: settings.workouts.program.map((own, i) => programs[i] ?? own),
    disposition: settings.workouts.disposition.map((own, i) => (preferred >= 0 && catalog.dispositionApplies[preferred]?.[i] ? preferred : (ways[i] ?? own))),
  };
}

/** The review program and the bank's own limit on a loan: the player's except when Delegated. */
export function decideMaterial(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): MaterialSettings {
  return mode === 'delegated' ? { ...catalog.policy.material.house } : { ...settings.material };
}

/** What a rule adds to the actions the player queued on single loans: nothing by hand. */
export function decideLoanActions(catalog: Catalog, mode: ControlMode, settings: PlayerSettings, loans: readonly RuledLoan[] = []): LoanAction[] {
  if (mode === 'manual') return [];
  return materialRuleActions(mode === 'policy' ? settings.materialPolicy : catalog.policy.material.houseRule, loans, settings.loanActions);
}

/** The share of each saleable mortgage product's new loans made to be sold: the player's own, or all of them while the rule's trigger holds (a department head otherwise holds what it makes). */
export function decideMortgageShare(catalog: Catalog, mode: ControlMode, settings: PlayerSettings, trigger = 0): number[] {
  return settings.loanSales.mortgageShare.map((own, i) => {
    if (mode === 'manual' || !catalog.loanSale[i]) return own;
    if (trigger !== MORTGAGE_TRIGGER.none) return 1;
    return mode === 'policy' ? own : 0;
  });
}

/** The allowance's overlay and scenario weights: the player's own by hand, otherwise the rule's weights and what it last added. */
export function decideAllowance(catalog: Catalog, mode: ControlMode, settings: PlayerSettings, overlay = 0): AllowanceSettings {
  if (mode === 'manual') return { ...settings.allowance };
  const rule = allowanceRuleOf(catalog, mode, settings);
  return { overlay, adverseWeight: rule.adverseWeight, severelyAdverseWeight: rule.severelyAdverseWeight };
}

/** What to do with spare cash: nothing in Manual, the player's rule in Policy, the house rule when Delegated. */
export function decideAutoInvest(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): SecuritiesPolicy | null {
  if (mode === 'manual') return null;
  return mode === 'policy' ? { ...settings.securitiesPolicy, mix: [...settings.securitiesPolicy.mix] } : defaultSecuritiesPolicy(catalog);
}

/** What the funding rule may do: the player's in Policy, the house's when Delegated. */
export function fundingRuleOf(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): FundingRule {
  return mode === 'policy' ? settings.fundingPolicy : catalog.config.policies.funding.house;
}

/** The contingency funding waterfall, the terms of what it takes and what spare cash does: the player's own, except that a department head keeps the house's. */
export function waterfallOf(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): WaterfallStep[] {
  return mode === 'delegated' ? houseWaterfall(catalog) : settings.waterfall.map((entry) => ({ ...entry }));
}

export function fundingTermsOf(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): { advanceMonths: number; brokeredMonths: number } {
  const { waterfall } = catalog.config.liquidity;
  return mode === 'delegated' ? { advanceMonths: waterfall.advanceMonths, brokeredMonths: waterfall.brokeredMonths } : { ...settings.fundingTerms };
}

export function spareCashOf(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): SpareCashUse {
  return mode === 'delegated' ? catalog.config.liquidity.spareCash.house : settings.spareCash;
}

/** What the funding rule calls for this month: nothing by hand, or where the bank's liquidity was not read. */
export function decideFunding(catalog: Catalog, mode: ControlMode, settings: PlayerSettings, signals: FundingSignals | null | undefined): FundingCalls {
  if (mode === 'manual' || !signals) return NO_FUNDING_CALLS;
  return fundingCalls(fundingRuleOf(catalog, mode, settings), signals, { order: waterfallOf(catalog, mode, settings), brokeredMonths: fundingTermsOf(catalog, mode, settings).brokeredMonths, lot: Math.max(1, Math.round(catalog.config.liquidity.waterfall.lot * 100)) });
}

/**
 * What is raised in Treasury this month: the player's own settings and, where funding is not run
 * by hand, what its rule adds to them. The rule places large balances through a network, bids
 * for local governments' deposits while loans have outgrown funding, and sells brokered
 * certificates for a term that outlasts the days the board asks the bank to survive (no shorter
 * than the term the bank sells them for). `orders` are the rule's own.
 */
export function decideWholesale(catalog: Catalog, mode: ControlMode, settings: PlayerSettings, calls: FundingCalls, ratio: number | null): { wholesale: WholesaleSettings; orders: DepositOrder[] } {
  const kept = settings.wholesale;
  const wholesale: WholesaleSettings = { certificates: Object.fromEntries(Object.entries(kept.certificates).map(([id, entry]) => [id, { ...entry }])), publicFunds: { ...kept.publicFunds }, reciprocal: kept.reciprocal };
  const orders: DepositOrder[] = [];
  if (mode === 'manual') return { wholesale, orders };
  if (calls.network && catalog.reciprocal >= 0) wholesale.reciprocal = true;
  if (fundingRuleOf(catalog, mode, settings).bidForPublicFunds && catalog.publicFunds >= 0) wholesale.publicFunds.bid = publicFundsBidding(wholesale.publicFunds.bid, ratio, bandOf(catalog, mode, settings));
  const entry = catalog.certificates[catalog.brokeredCertificate];
  const setting = entry ? wholesale.certificates[entry.terms.product] : undefined;
  if (entry && setting && calls.certificates > 0) {
    setting.termMonths = Math.min(Math.max(setting.termMonths, calls.certificateMonths, entry.terms.shortestMonths), catalog.deposits[entry.product]?.termMonths ?? entry.terms.standardMonths);
    orders.push({ product: entry.terms.product, amount: calls.certificates });
  }
  return { wholesale, orders };
}

/** The band for the share hedged and the term of the swaps written: the player's in Policy, the house's when Delegated. */
export function rateRiskRuleOf(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): RateRiskRule {
  return mode === 'policy' ? settings.rateRiskPolicy : catalog.config.policies.rateRisk.house;
}

/** What the rule for interest-rate risk calls for this month: nothing by hand, or in a month the position is not reviewed. */
export function decideHedges(catalog: Catalog, mode: ControlMode, settings: PlayerSettings, signals: RateRiskSignals | null | undefined): HedgeCall {
  if (mode === 'manual' || !signals) return NO_HEDGE_CALL;
  return hedgeCall(rateRiskRuleOf(catalog, mode, settings), signals);
}

/** The share of the mortgages made for sale that is sold forward: the player's own, except that a department head sells the house's share. */
export function decideForwardShare(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): number {
  return mode === 'delegated' ? catalog.config.policies.mortgageSales.house.forwardShare : settings.mortgageForwardShare;
}
