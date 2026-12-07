/**
 * What the player controls, and how changes to it are checked (26_automation_and_delegation.md
 * §1, §10). `PlayerSettings` is what the player has set; `PlayerDecisions` is what the engine
 * resolved a month with, after policy and delegated areas had their say.
 */
import { CONTROL_MODES, DECISION_AREAS, MANAGEMENT_STYLES, OFFICE_KINDS, type BusinessModel, type ControlMode, type DecisionArea, type ManagementStyle, type OfficeKind } from '@denovo/config';
import type { Catalog, MaterialRule, SecurityDesignation } from '../bank/catalog';
import { LOAN_ACTIONS, type LoanAction, type MaterialSettings } from '../bank/material';
import { defaultWorkoutSettings, type PropertyAction, type WorkoutSettings } from '../bank/workouts';
import type { PoolSale } from '../bank/loan-book';
import { APPROVAL, defaultPartnerSettings, loanAddable, type ParticipationOrder, type PartnerAction, type PartnerSettings } from './programs';

export type Modes = Record<DecisionArea, ControlMode>;

export interface SecuritiesPolicy {
  /** Cash above this share of assets is invested. */
  targetCashShareOfAssets: number;
  classIndex: number;
  maturityMonths: number;
  designation: SecurityDesignation;
}

/** A one-off securities trade for the coming month. Amounts in cents. */
export type SecurityOrder =
  | { readonly kind: 'buy'; readonly classIndex: number; readonly designation: SecurityDesignation; readonly maturityMonths: number; readonly amount: number }
  | { readonly kind: 'sell'; readonly classIndex: number; readonly share: number };

/** An office to open: where, and which kind. Never decided by a policy or a department head (26_automation_and_delegation.md §4). */
export interface OfficeOrder {
  /** Position of the county among the counties of the market data. */
  readonly county: number;
  readonly kind: OfficeKind;
}

/** What a patch that opens offices is checked against; null where the bank is not in the county markets and cannot open any. */
export interface OfficeLimits {
  readonly counties: number;
  /** Offices already decided and not yet open. */
  readonly underWay: number;
  /** False while the bank is too short of capital for a branch application to be approved. */
  readonly branchesAllowed: boolean;
}

export interface PlayerSettings {
  modes: Modes;
  /** Rate offered on each deposit product: the player's own in Manual, the last rate set for them otherwise. */
  depositRates: number[];
  /** Policy mode: deposit rates relative to the market median, decimal. */
  depositOffsetVsMarket: number;
  /** Pricing and credit standards levels 1-5 by loan product. */
  loanPricingLevel: number[];
  loanStandardsLevel: number[];
  securitiesPolicy: SecuritiesPolicy;
  minimumCashShareOfDeposits: number;
  cblrElected: boolean;
  /** Which loan and deposit products the bank offers, by product position. Set by the business model at opening. */
  loanOffered: boolean[];
  depositOffered: boolean[];
  /** By loan product: the month from which a product the bank is adding will be offered; -1 for a product it is not adding. */
  loanOpens: number[];
  /** Trades queued for the coming month; cleared when it resolves. */
  orders: SecurityOrder[];
  /** Offices to start on in the coming month; cleared when it resolves. */
  offices: OfficeOrder[];
  /** Policy mode: loans as a share of deposits and capital that deposit and loan pricing steer between. */
  fundingBand: { low: number; high: number };
  /** Policy mode: how many levels loan pricing may be moved below and above the level set for a product. */
  loanPricingMoves: { down: number; up: number };
  /** Products the player prices by hand while the rest of their area is automated, by product position. Cleared when the area's mode is set. */
  takenOver: { deposits: boolean[]; loans: boolean[] };
  allowance: AllowanceSettings;
  /** The term sheet (07_lending_and_credit.md §3.3): for each loan product × term of the catalog, the position of the option chosen. */
  loanTerms: number[];
  /** By loan product × tier: the most of the approvable applications of the tier the bank will book, 0 to 1 (07 §4). */
  loanTierLimits: number[];
  /** The loans kept one by one (07 §10): the review program, the bank's own limit on a loan, and what it does with a loan over it. */
  material: MaterialSettings;
  /** What to do about single loans in the coming month; cleared when it resolves. */
  loanActions: LoanAction[];
  /** Workouts (07 §8.3, §8.4): each loan product's modification program, and how property taken on its loans is disposed of. */
  workouts: WorkoutSettings;
  /** How single properties are to be disposed of from the coming month; cleared when it resolves. */
  propertyActions: PropertyAction[];
  /** Selling loans (07 §11): by loan product, the share of the mortgages it makes that the bank makes to be sold. */
  loanSales: LoanSaleSettings;
  /** Sales out of the portfolio in the coming month; cleared when it resolves. */
  poolSales: PoolSale[];
  /** Approvals to apply for in the coming month (07 §13), by position among the config's; cleared when it resolves. */
  applications: number[];
  /** Partners (07 §14): how much the bank spends finding them; and what it asks of them in the coming month, cleared when it resolves. */
  partners: PartnerSettings;
  partnerActions: PartnerAction[];
  /** Parts of other banks' loans to buy in the coming month (07 §15); cleared when it resolves. */
  participationOrders: ParticipationOrder[];
  /** Policy mode, loan pricing and standards (26 §2): the position of the risk appetite, and the least a new loan must return a year on the capital held against it (0: no floor). */
  lendingPolicy: LendingPolicy;
  /** Policy mode, credit administration: the position of the workout stance, and of one way of disposing of property for every loan type (-1: as the stance has it). */
  workoutPolicy: WorkoutPolicy;
  /** Policy mode, the loans kept one by one: the grades from which a loan is watched, asked for more collateral, and not renewed. */
  materialPolicy: MaterialRule;
  /** Policy mode, mortgage sales: the rule by which saleable mortgages are all made to be sold. */
  mortgagePolicy: MortgagePolicy;
  /** Policy mode, the allowance: the position of the rule it is reckoned by. */
  allowancePolicy: AllowancePolicy;
}

export interface LendingPolicy {
  appetite: number;
  returnFloor: number;
}

export interface WorkoutPolicy {
  stance: number;
  disposition: number;
}

export interface MortgagePolicy {
  holdCap: number;
  sellWhenFundingShort: boolean;
}

export interface AllowancePolicy {
  rule: number;
}

/** By loan product: the share of the month's new mortgages of the product that is made for sale, 0 to 1. */
export interface LoanSaleSettings {
  readonly mortgageShare: number[];
}

/**
 * How the allowance for credit losses is reckoned (07_lending_and_credit.md §9): management's
 * overlay on the model (0.1 adds 10%), and the weights of the adverse and severely adverse
 * scenarios in the economic forecast it is reckoned on; the consensus takes the rest.
 */
export interface AllowanceSettings {
  overlay: number;
  adverseWeight: number;
  severelyAdverseWeight: number;
}

export interface PlayerDecisions {
  readonly month: number;
  readonly modes: Modes;
  readonly depositRates: readonly number[];
  readonly loanPricingLevel: readonly number[];
  readonly loanStandardsLevel: readonly number[];
  readonly orders: readonly SecurityOrder[];
  /** Null when spare cash is left where it is. */
  readonly autoInvest: SecuritiesPolicy | null;
  readonly minimumCashShareOfDeposits: number;
  readonly cblrElected: boolean;
  readonly loanOffered: readonly boolean[];
  readonly depositOffered: readonly boolean[];
  readonly loanOpens: readonly number[];
  readonly offices: readonly OfficeOrder[];
  readonly allowance: Readonly<AllowanceSettings>;
  readonly loanTerms: readonly number[];
  readonly loanTierLimits: readonly number[];
  readonly material: MaterialSettings;
  readonly loanActions: readonly LoanAction[];
  readonly workouts: WorkoutSettings;
  readonly propertyActions: readonly PropertyAction[];
  readonly loanSales: LoanSaleSettings;
  readonly poolSales: readonly PoolSale[];
  readonly applications: readonly number[];
  readonly partners: PartnerSettings;
  readonly partnerActions: readonly PartnerAction[];
  readonly participationOrders: readonly ParticipationOrder[];
  /** How many of `loanActions`, counted from the end, a rule added to what the player queued. */
  readonly ruledLoanActions: number;
}

/** A change to settings: only what is named changes. Products are named by id. */
export interface DecisionPatch {
  readonly style?: ManagementStyle;
  readonly modes?: Partial<Modes>;
  readonly depositRates?: Readonly<Record<string, number>>;
  readonly depositOffsetVsMarket?: number;
  readonly loanPricingLevel?: Readonly<Record<string, number>>;
  readonly loanStandardsLevel?: Readonly<Record<string, number>>;
  /** Adds a loan product (true: it is offered after the lead time) or stops offering one (false: at once; its loans run off). By product id. */
  readonly loanOffered?: Readonly<Record<string, boolean>>;
  readonly securitiesPolicy?: Partial<Omit<SecuritiesPolicy, 'classIndex'>> & { readonly classId?: string };
  readonly minimumCashShareOfDeposits?: number;
  readonly cblrElected?: boolean;
  /** Replaces the queued trades. */
  readonly orders?: readonly SecurityOrder[];
  /** Replaces the offices to start on in the coming month. */
  readonly offices?: readonly OfficeOrder[];
  readonly fundingBand?: { readonly low?: number; readonly high?: number };
  readonly loanPricingMoves?: { readonly down?: number; readonly up?: number };
  /** Takes a product over from an automated area (true), or hands it back (false). Products are named by id. */
  readonly takeOver?: { readonly deposits?: Readonly<Record<string, boolean>>; readonly loans?: Readonly<Record<string, boolean>> };
  readonly allowance?: Partial<AllowanceSettings>;
  /** The option chosen for a term of a product's term sheet: product id, then term id, then option id. */
  readonly loanTerms?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** A product's tier limits: one share for each tier, strongest first. By product id. */
  readonly loanTierLimits?: Readonly<Record<string, readonly number[]>>;
  /** The loans kept one by one: the review program by id, the bank's own limit as a share of the legal one, and whether what is over it is sold to other banks. */
  readonly material?: { readonly program?: string; readonly houseLimitShare?: number; readonly participate?: boolean };
  /** Replaces the actions queued on single loans. */
  readonly loanActions?: readonly LoanAction[];
  /** Workouts, by loan product id: the modification program by id, and the way property taken on its loans is disposed of by id. */
  readonly workouts?: { readonly program?: Readonly<Record<string, string>>; readonly disposition?: Readonly<Record<string, string>> };
  /** Replaces the changes queued to how single properties are disposed of: the property's number, and the way by id (null to follow its product's). */
  readonly propertyActions?: readonly { readonly property: number; readonly disposition: string | null }[];
  /** Selling loans: by loan product id, the share of its new mortgages made for sale. */
  readonly loanSales?: { readonly mortgageShare?: Readonly<Record<string, number>> };
  /** Replaces the sales from the portfolio queued for the coming month: the loan product by id, the share of its paying loans or of its loans in default, and which. */
  readonly poolSales?: readonly { readonly product: string; readonly share: number; readonly kind: 'paying' | 'defaulted' }[];
  /** Replaces the approvals to apply for in the coming month, by id. */
  readonly approvals?: readonly string[];
  /** Partners: how much is spent finding them, by the level's id. */
  readonly partners?: { readonly development?: string };
  /** Replaces what is asked of partners in the coming month: an offer accepted, a program's terms changed, or a program ended. `tiers` is how many credit tiers, strongest first, the bank takes; `cap` the most it takes in a month, cents (0: no limit). */
  readonly partnerActions?: readonly ({ readonly kind: 'accept'; readonly offer: number; readonly tiers?: number; readonly cap?: number } | { readonly kind: 'set'; readonly program: number; readonly tiers: number; readonly cap: number } | { readonly kind: 'end'; readonly program: number })[];
  /** Replaces the parts of other banks' loans to buy in the coming month: the offer's number, how much of it (cents), and how hard to look first, by the level's id (the usual level when left out). */
  readonly participationOrders?: readonly { readonly offer: number; readonly amount: number; readonly diligence?: string }[];
  /** The policy for loan pricing and standards: the risk appetite by id, and the floor on a new loan's return. */
  readonly lendingPolicy?: { readonly appetite?: string; readonly returnFloor?: number };
  /** The policy for credit administration: the workout stance by id, and one way of disposing of property by id (null: as the stance has it). */
  readonly workoutPolicy?: { readonly stance?: string; readonly disposition?: string | null };
  /** The rule for the loans kept one by one: the grade (its position among the tiers and then the criticized grades) from which each thing is done, or null for never. */
  readonly materialPolicy?: { readonly watchAt?: number | null; readonly secureAt?: number | null; readonly exitAt?: number | null };
  /** The rule for selling mortgages. */
  readonly mortgagePolicy?: { readonly holdCap?: number; readonly sellWhenFundingShort?: boolean };
  /** The rule the allowance is reckoned by, by id. */
  readonly allowancePolicy?: { readonly rule?: string };
}

/** What a patch is checked against beyond the settings: where the bank's approvals, partners and offers stand. Without it, nothing that depends on them can be changed. */
export interface PatchStanding {
  /** By approval of the config: where it stands (`APPROVAL`). */
  readonly approvals: readonly number[];
  /** False while the bank is too short of capital to apply for an approval. */
  readonly approvalsAllowed: boolean;
  /** Partner offers that can be accepted, and the programs running, by number. */
  readonly partnerOffers: readonly number[];
  readonly partnerPrograms: readonly number[];
  /** How many more programs the bank may take on. */
  readonly partnerRoom: number;
  /** Parts of loans on offer: by number, cents offered. */
  readonly participations: ReadonlyMap<number, number>;
}

export interface ValidationIssue {
  /** The control at fault, e.g. "depositRates.savings". */
  readonly control: string;
  /** A stable code the UI turns into a message. */
  readonly code: 'unknown' | 'outOfRange' | 'notWholeNumber' | 'notAllowed' | 'undercapitalized';
  readonly min?: number;
  readonly max?: number;
}

export interface ValidationResult {
  readonly ok: boolean;
  readonly issues: readonly ValidationIssue[];
}

/** Without a business model every product in the catalog is offered (headless runs and tests). */
export function defaultSettings(catalog: Catalog, startingDepositRates: readonly number[], style?: ManagementStyle, model?: BusinessModel): PlayerSettings {
  const defaults = catalog.config.player;
  const tiers = catalog.config.tiers;
  return {
    modes: { ...defaults.styles[style ?? defaults.defaultStyle] },
    depositRates: [...startingDepositRates],
    depositOffsetVsMarket: defaults.depositOffsetVsMarket,
    loanPricingLevel: catalog.loans.map(() => tiers.defaultPricingLevel),
    loanStandardsLevel: catalog.loans.map(() => tiers.defaultStandardsLevel),
    securitiesPolicy: defaultSecuritiesPolicy(catalog),
    minimumCashShareOfDeposits: defaults.minimumCashShareOfDeposits,
    cblrElected: false,
    // Without a business model, every product a bank may add from Lending.
    loanOffered: model ? [...catalog.models[model].loans] : [...catalog.loanOfferable],
    loanOpens: catalog.loans.map(() => -1),
    depositOffered: model ? [...catalog.models[model].deposits] : catalog.deposits.map(() => true),
    orders: [],
    offices: [],
    fundingBand: { ...defaults.fundingBand },
    loanPricingMoves: { ...defaults.loanPricingMoves },
    takenOver: { deposits: catalog.deposits.map(() => false), loans: catalog.loans.map(() => false) },
    allowance: defaultAllowanceSettings(catalog),
    loanTerms: defaultLoanTerms(catalog, catalog.loans.length),
    loanTierLimits: new Array<number>(catalog.loans.length * catalog.tiers).fill(1),
    material: defaultMaterialSettings(catalog),
    loanActions: [],
    workouts: defaultWorkoutSettings(catalog),
    propertyActions: [],
    loanSales: defaultLoanSaleSettings(catalog),
    poolSales: [],
    applications: [],
    partners: defaultPartnerSettings(catalog),
    partnerActions: [],
    participationOrders: [],
    ...defaultPolicies(catalog),
  };
}

/** The policies of lending and credit as a bank opens with them: each starts from what a department head would do. */
export function defaultPolicies(catalog: Catalog): Pick<PlayerSettings, 'lendingPolicy' | 'workoutPolicy' | 'materialPolicy' | 'mortgagePolicy' | 'allowancePolicy'> {
  const { policies } = catalog.config;
  return {
    lendingPolicy: { appetite: catalog.policy.appetite, returnFloor: policies.lending.returnFloor.house },
    workoutPolicy: { stance: catalog.policy.stance, disposition: -1 },
    materialPolicy: { ...catalog.policy.material.houseRule },
    mortgagePolicy: { ...policies.mortgageSales.house },
    allowancePolicy: { rule: catalog.policy.allowanceRule },
  };
}

/** A bank opens keeping every loan it makes. */
export function defaultLoanSaleSettings(catalog: Catalog, products = catalog.loans.length): LoanSaleSettings {
  return { mortgageShare: new Array<number>(products).fill(0) };
}

export function defaultMaterialSettings(catalog: Catalog): MaterialSettings {
  const { review, lendingLimit } = catalog.config.material;
  return { program: Math.max(0, review.programs.findIndex((program) => program.id === review.defaultProgram)), houseLimitShare: lendingLimit.defaultHouseShare, participate: lendingLimit.participate };
}

/** Every term at its default, for `products` loan products. */
export function defaultLoanTerms(catalog: Catalog, products: number): number[] {
  return Array.from({ length: products * catalog.terms.length }, (_, i) => catalog.terms[i % catalog.terms.length]?.standard ?? 0);
}

export function defaultAllowanceSettings(catalog: Catalog): AllowanceSettings {
  const { overlay, adverseWeight, severelyAdverseWeight } = catalog.config.player.allowance;
  return { overlay, adverseWeight, severelyAdverseWeight };
}

export function defaultSecuritiesPolicy(catalog: Catalog): SecuritiesPolicy {
  const p = catalog.config.player.securitiesPolicy;
  return { targetCashShareOfAssets: p.targetCashShareOfAssets, classIndex: catalog.securities.findIndex((c) => c.id === p.classId), maturityMonths: p.maturityMonths, designation: p.designation };
}

/** Applies a patch to a copy of the settings and checks the result. Nothing changes unless every part is valid. */
export function applyPatch(catalog: Catalog, settings: PlayerSettings, patch: DecisionPatch, offices: OfficeLimits | null = null, month = 0, standing?: PatchStanding): { settings: PlayerSettings; result: ValidationResult } {
  const issues: ValidationIssue[] = [];
  const next: PlayerSettings = {
    ...settings,
    modes: { ...settings.modes },
    depositRates: [...settings.depositRates],
    loanPricingLevel: [...settings.loanPricingLevel],
    loanStandardsLevel: [...settings.loanStandardsLevel],
    securitiesPolicy: { ...settings.securitiesPolicy },
    loanOffered: [...settings.loanOffered],
    depositOffered: [...settings.depositOffered],
    loanOpens: [...settings.loanOpens],
    orders: [...settings.orders],
    offices: [...settings.offices],
    fundingBand: { ...settings.fundingBand },
    loanPricingMoves: { ...settings.loanPricingMoves },
    takenOver: { deposits: [...settings.takenOver.deposits], loans: [...settings.takenOver.loans] },
    allowance: { ...settings.allowance },
    loanTerms: [...settings.loanTerms],
    loanTierLimits: [...settings.loanTierLimits],
    material: { ...settings.material },
    loanActions: [...settings.loanActions],
    workouts: { program: [...settings.workouts.program], disposition: [...settings.workouts.disposition] },
    propertyActions: [...settings.propertyActions],
    loanSales: { mortgageShare: [...settings.loanSales.mortgageShare] },
    poolSales: [...settings.poolSales],
    applications: [...settings.applications],
    partners: { ...settings.partners },
    partnerActions: [...settings.partnerActions],
    participationOrders: [...settings.participationOrders],
    lendingPolicy: { ...settings.lendingPolicy },
    workoutPolicy: { ...settings.workoutPolicy },
    materialPolicy: { ...settings.materialPolicy },
    mortgagePolicy: { ...settings.mortgagePolicy },
    allowancePolicy: { ...settings.allowancePolicy },
  };
  /** Setting an area's mode hands every product of the area back to it. */
  const handBack = (area: string) => {
    if (area === 'depositPricing') next.takenOver.deposits.fill(false);
    if (area === 'loanPricing') next.takenOver.loans.fill(false);
  };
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
  const maturity = (control: string, classIndex: number, months: number): boolean => {
    const c = catalog.securities[classIndex];
    if (!c) {
      issues.push({ control, code: 'unknown' });
      return false;
    }
    return whole(control, months, c.minMaturityMonths, c.maxMaturityMonths);
  };

  if (patch.style !== undefined) {
    if (MANAGEMENT_STYLES.includes(patch.style)) {
      next.modes = { ...catalog.config.player.styles[patch.style] };
      DECISION_AREAS.forEach(handBack);
    } else issues.push({ control: 'style', code: 'unknown' });
  }
  for (const [area, mode] of Object.entries(patch.modes ?? {})) {
    if (!(DECISION_AREAS as readonly string[]).includes(area) || !CONTROL_MODES.includes(mode)) issues.push({ control: `modes.${area}`, code: 'unknown' });
    else {
      next.modes[area as DecisionArea] = mode;
      handBack(area);
    }
  }
  if (patch.fundingBand) {
    const low = patch.fundingBand.low ?? next.fundingBand.low;
    const high = patch.fundingBand.high ?? next.fundingBand.high;
    if (inRange('fundingBand.low', low, 0, 2) && inRange('fundingBand.high', high, 0, 2)) {
      if (low < high) next.fundingBand = { low, high };
      else issues.push({ control: 'fundingBand', code: 'outOfRange', min: low, max: high });
    }
  }
  if (patch.loanPricingMoves) {
    const down = patch.loanPricingMoves.down ?? next.loanPricingMoves.down;
    const up = patch.loanPricingMoves.up ?? next.loanPricingMoves.up;
    const most = catalog.config.tiers.pricingLevels.length - 1;
    if (whole('loanPricingMoves.down', down, 0, most) && whole('loanPricingMoves.up', up, 0, most)) next.loanPricingMoves = { down, up };
  }
  for (const [kind, products] of [['deposits', catalog.deposits], ['loans', catalog.loans]] as const) {
    for (const [id, taken] of Object.entries(patch.takeOver?.[kind] ?? {})) {
      const i = products.findIndex((p) => p.id === id);
      const control = `takeOver.${kind}.${id}`;
      if (i < 0 || typeof taken !== 'boolean') issues.push({ control, code: 'unknown' });
      // Only a product of an automated area can be taken over; one that pays no interest has nothing to set.
      else if (taken && (next.modes[kind === 'deposits' ? 'depositPricing' : 'loanPricing'] === 'manual' || (kind === 'deposits' && catalog.deposits[i]?.type === 'nib'))) issues.push({ control, code: 'notAllowed' });
      else next.takenOver[kind][i] = taken;
    }
  }
  for (const [id, rate] of Object.entries(patch.depositRates ?? {})) {
    const i = catalog.deposits.findIndex((p) => p.id === id);
    const control = `depositRates.${id}`;
    if (i < 0) issues.push({ control, code: 'unknown' });
    else if (catalog.deposits[i]?.type === 'nib' || !settings.depositOffered[i]) issues.push({ control, code: 'notAllowed' });
    else if (inRange(control, rate, 0, catalog.config.player.maxDepositRate)) next.depositRates[i] = rate;
  }
  if (patch.depositOffsetVsMarket !== undefined && inRange('depositOffsetVsMarket', patch.depositOffsetVsMarket, -0.05, 0.05)) next.depositOffsetVsMarket = patch.depositOffsetVsMarket;
  for (const [key, target] of [['loanPricingLevel', next.loanPricingLevel], ['loanStandardsLevel', next.loanStandardsLevel]] as const) {
    for (const [id, level] of Object.entries(patch[key] ?? {})) {
      const i = catalog.loans.findIndex((p) => p.id === id);
      if (i < 0) issues.push({ control: `${key}.${id}`, code: 'unknown' });
      else if (!settings.loanOffered[i]) issues.push({ control: `${key}.${id}`, code: 'notAllowed' });
      else if (whole(`${key}.${id}`, level, 1, 5)) target[i] = level;
    }
  }
  for (const [id, offer] of Object.entries(patch.loanOffered ?? {})) {
    const i = catalog.loans.findIndex((p) => p.id === id);
    const control = `loanOffered.${id}`;
    if (i < 0 || typeof offer !== 'boolean') issues.push({ control, code: 'unknown' });
    else if (!offer) {
      // Stopping is at once: no new loans, and what is on the books runs off. A product still being added is dropped.
      next.loanOffered[i] = false;
      next.loanOpens[i] = -1;
      next.takenOver.loans[i] = false;
    } else if (!loanAddable(catalog, standing?.approvals, i)) issues.push({ control, code: 'notAllowed' });
    else if (!next.loanOffered[i] && (next.loanOpens[i] as number) < 0) {
      const lead = catalog.config.player.loanProductLaunch.leadMonths;
      if (lead === 0) next.loanOffered[i] = true;
      else next.loanOpens[i] = month + lead;
    }
  }
  if (patch.securitiesPolicy) {
    const p = patch.securitiesPolicy;
    const policy = next.securitiesPolicy;
    if (p.classId !== undefined) {
      const i = catalog.securities.findIndex((c) => c.id === p.classId);
      if (i < 0) issues.push({ control: 'securitiesPolicy.classId', code: 'unknown' });
      else policy.classIndex = i;
    }
    if (p.maturityMonths !== undefined) policy.maturityMonths = p.maturityMonths;
    if (p.designation !== undefined) policy.designation = p.designation;
    if (p.targetCashShareOfAssets !== undefined && inRange('securitiesPolicy.targetCashShareOfAssets', p.targetCashShareOfAssets, 0, 1)) policy.targetCashShareOfAssets = p.targetCashShareOfAssets;
    maturity('securitiesPolicy.maturityMonths', policy.classIndex, policy.maturityMonths);
    if (policy.designation !== 'afs' && policy.designation !== 'htm') issues.push({ control: 'securitiesPolicy.designation', code: 'unknown' });
  }
  for (const [id, chosen] of Object.entries(patch.loanTerms ?? {})) {
    const i = catalog.loans.findIndex((p) => p.id === id);
    if (i < 0) {
      issues.push({ control: `loanTerms.${id}`, code: 'unknown' });
      continue;
    }
    for (const [termId, optionId] of Object.entries(chosen)) {
      const control = `loanTerms.${id}.${termId}`;
      const k = catalog.terms.findIndex((term) => term.id === termId);
      const option = k < 0 ? -1 : (catalog.config.funnel.terms[k]?.options.findIndex((o) => o.id === optionId) ?? -1);
      if (k < 0 || option < 0) issues.push({ control, code: 'unknown' });
      // A term the product does not have, or a product the bank does not offer, has nothing to set.
      else if (!catalog.terms[k]?.applies[i] || !settings.loanOffered[i]) issues.push({ control, code: 'notAllowed' });
      else next.loanTerms[i * catalog.terms.length + k] = option;
    }
  }
  for (const [id, limits] of Object.entries(patch.loanTierLimits ?? {})) {
    const i = catalog.loans.findIndex((p) => p.id === id);
    const control = `loanTierLimits.${id}`;
    if (i < 0 || !Array.isArray(limits) || limits.length !== catalog.tiers) issues.push({ control, code: 'unknown' });
    else if (!settings.loanOffered[i]) issues.push({ control, code: 'notAllowed' });
    else if (limits.every((limit, t) => inRange(`${control}.${t}`, limit as number, 0, 1))) limits.forEach((limit, t) => (next.loanTierLimits[i * catalog.tiers + t] = limit as number));
  }
  if (patch.material) {
    const { review, lendingLimit } = catalog.config.material;
    let { program, houseLimitShare, participate } = next.material;
    if (patch.material.program !== undefined) {
      const at = review.programs.findIndex((entry) => entry.id === patch.material?.program);
      if (at < 0) issues.push({ control: 'material.program', code: 'unknown' });
      else program = at;
    }
    if (patch.material.houseLimitShare !== undefined && inRange('material.houseLimitShare', patch.material.houseLimitShare, lendingLimit.lowestHouseShare, 1)) houseLimitShare = patch.material.houseLimitShare;
    if (patch.material.participate !== undefined) participate = patch.material.participate === true;
    next.material = { program, houseLimitShare, participate };
  }
  if (patch.loanActions) {
    next.loanActions = [];
    patch.loanActions.forEach((entry, i) => {
      if (!Number.isInteger(entry.loan) || entry.loan < 1) issues.push({ control: `loanActions.${i}.loan`, code: 'unknown' });
      else if (!(LOAN_ACTIONS as readonly string[]).includes(entry.action)) issues.push({ control: `loanActions.${i}.action`, code: 'unknown' });
      else if (entry.action === 'participate' ? !(typeof entry.share === 'number' && entry.share > 0 && entry.share < 1) : entry.share !== undefined) issues.push({ control: `loanActions.${i}.share`, code: 'outOfRange', min: 0, max: 1 });
      else if (entry.action === 'participate') next.loanActions.push({ loan: entry.loan, action: entry.action, share: entry.share as number });
      else if (entry.program !== undefined && (entry.action !== 'restructure' || !catalog.config.workouts.programs.some((program) => program.id === entry.program && program.takeUp > 0))) issues.push({ control: `loanActions.${i}.program`, code: 'unknown' });
      else next.loanActions.push(entry.program === undefined ? { loan: entry.loan, action: entry.action } : { loan: entry.loan, action: entry.action, program: entry.program });
    });
  }
  if (patch.workouts) {
    const { programs, dispositions } = catalog.config.workouts;
    for (const [id, chosen] of Object.entries(patch.workouts.program ?? {})) {
      const i = catalog.loans.findIndex((p) => p.id === id);
      const k = programs.findIndex((program) => program.id === chosen);
      const control = `workouts.program.${id}`;
      if (i < 0 || k < 0) issues.push({ control, code: 'unknown' });
      // A program that is not for loans of the product's kind has nothing to offer its borrowers.
      else if (!catalog.programApplies[k]?.[i]) issues.push({ control, code: 'notAllowed' });
      else next.workouts.program[i] = k;
    }
    for (const [id, chosen] of Object.entries(patch.workouts.disposition ?? {})) {
      const i = catalog.loans.findIndex((p) => p.id === id);
      const k = dispositions.findIndex((entry) => entry.id === chosen);
      const control = `workouts.disposition.${id}`;
      if (i < 0 || k < 0) issues.push({ control, code: 'unknown' });
      // Only real property is taken, and only what can be let is leased.
      else if (!catalog.dispositionApplies[k]?.[i]) issues.push({ control, code: 'notAllowed' });
      else next.workouts.disposition[i] = k;
    }
  }
  if (patch.propertyActions) {
    next.propertyActions = [];
    patch.propertyActions.forEach((entry, i) => {
      const k = entry.disposition === null ? -1 : catalog.config.workouts.dispositions.findIndex((way) => way.id === entry.disposition);
      if (!Number.isInteger(entry.property) || entry.property < 1) issues.push({ control: `propertyActions.${i}.property`, code: 'unknown' });
      else if (entry.disposition !== null && k < 0) issues.push({ control: `propertyActions.${i}.disposition`, code: 'unknown' });
      else next.propertyActions.push({ property: entry.property, disposition: k });
    });
  }
  for (const [id, share] of Object.entries(patch.loanSales?.mortgageShare ?? {})) {
    const i = catalog.loans.findIndex((p) => p.id === id);
    const control = `loanSales.mortgageShare.${id}`;
    if (i < 0) issues.push({ control, code: 'unknown' });
    // Only the mortgages buyers take can be made for sale.
    else if (!catalog.loanSale[i]) issues.push({ control, code: 'notAllowed' });
    else if (inRange(control, share, 0, 1)) next.loanSales.mortgageShare[i] = share;
  }
  if (patch.poolSales) {
    next.poolSales = [];
    patch.poolSales.forEach((entry, n) => {
      const i = catalog.loans.findIndex((p) => p.id === entry.product);
      const control = `poolSales.${n}`;
      if (i < 0 || (entry.kind !== 'paying' && entry.kind !== 'defaulted')) issues.push({ control, code: 'unknown' });
      else if (!inRange(`${control}.share`, entry.share, 0, 1)) return;
      // One sale of each kind for a product: a later one replaces an earlier.
      else if (entry.share > 0) next.poolSales = [...next.poolSales.filter((sale) => sale.product !== i || sale.kind !== entry.kind), { product: i, share: entry.share, kind: entry.kind }];
    });
  }
  if (patch.approvals) {
    next.applications = [];
    for (const id of patch.approvals) {
      const at = catalog.config.programs.approvals.findIndex((approval) => approval.id === id);
      const control = `approvals.${id}`;
      if (at < 0) issues.push({ control, code: 'unknown' });
      // One that is held or applied for already has nothing to apply for.
      else if (!standing || standing.approvals[at] !== APPROVAL.none) issues.push({ control, code: 'notAllowed' });
      else if (!standing.approvalsAllowed) issues.push({ control, code: 'undercapitalized' });
      else if (!next.applications.includes(at)) next.applications.push(at);
    }
  }
  if (patch.partners?.development !== undefined) {
    const at = catalog.config.programs.partners.development.findIndex((level) => level.id === patch.partners?.development);
    if (at < 0) issues.push({ control: 'partners.development', code: 'unknown' });
    else next.partners = { development: at };
  }
  if (patch.partnerActions) {
    next.partnerActions = [];
    let accepted = 0;
    patch.partnerActions.forEach((entry, n) => {
      const control = `partnerActions.${n}`;
      const tiers = entry.kind === 'end' ? 1 : (entry.tiers ?? catalog.tiers);
      const cap = entry.kind === 'end' ? 0 : (entry.cap ?? 0);
      if (entry.kind !== 'accept' && entry.kind !== 'set' && entry.kind !== 'end') issues.push({ control, code: 'unknown' });
      else if (!standing || !(entry.kind === 'accept' ? standing.partnerOffers.includes(entry.offer) : standing.partnerPrograms.includes(entry.program))) issues.push({ control, code: 'unknown' });
      else if (!whole(`${control}.tiers`, tiers, 1, catalog.tiers) || !whole(`${control}.cap`, cap, 0, Number.MAX_SAFE_INTEGER)) return;
      else if (entry.kind === 'accept' && ++accepted > standing.partnerRoom) issues.push({ control, code: 'outOfRange', min: 0, max: Math.max(0, standing.partnerRoom) });
      else next.partnerActions.push(entry.kind === 'accept' ? { kind: 'accept', offer: entry.offer, tiers, cap } : entry.kind === 'set' ? { kind: 'set', program: entry.program, tiers, cap } : { kind: 'end', program: entry.program });
    });
  }
  if (patch.participationOrders) {
    next.participationOrders = [];
    const levels = catalog.config.programs.participations;
    patch.participationOrders.forEach((entry, n) => {
      const control = `participationOrders.${n}`;
      const offered = standing?.participations.get(entry.offer);
      const diligence = levels.diligence.findIndex((level) => level.id === (entry.diligence ?? levels.defaultDiligence));
      if (offered === undefined || next.participationOrders.some((order) => order.offer === entry.offer)) issues.push({ control: `${control}.offer`, code: 'unknown' });
      else if (diligence < 0) issues.push({ control: `${control}.diligence`, code: 'unknown' });
      else if (whole(`${control}.amount`, entry.amount, 1, offered)) next.participationOrders.push({ offer: entry.offer, amount: entry.amount, diligence });
    });
  }
  if (patch.lendingPolicy) {
    const { appetites, returnFloor } = catalog.config.policies.lending;
    if (patch.lendingPolicy.appetite !== undefined) {
      const at = appetites.findIndex((entry) => entry.id === patch.lendingPolicy?.appetite);
      if (at < 0) issues.push({ control: 'lendingPolicy.appetite', code: 'unknown' });
      else next.lendingPolicy.appetite = at;
    }
    if (patch.lendingPolicy.returnFloor !== undefined && inRange('lendingPolicy.returnFloor', patch.lendingPolicy.returnFloor, 0, returnFloor.highest)) next.lendingPolicy.returnFloor = patch.lendingPolicy.returnFloor;
  }
  if (patch.workoutPolicy) {
    if (patch.workoutPolicy.stance !== undefined) {
      const at = catalog.config.policies.creditAdministration.stances.findIndex((entry) => entry.id === patch.workoutPolicy?.stance);
      if (at < 0) issues.push({ control: 'workoutPolicy.stance', code: 'unknown' });
      else next.workoutPolicy.stance = at;
    }
    if (patch.workoutPolicy.disposition !== undefined) {
      const at = patch.workoutPolicy.disposition === null ? -1 : catalog.config.workouts.dispositions.findIndex((entry) => entry.id === patch.workoutPolicy?.disposition);
      if (patch.workoutPolicy.disposition !== null && at < 0) issues.push({ control: 'workoutPolicy.disposition', code: 'unknown' });
      else next.workoutPolicy.disposition = at;
    }
  }
  if (patch.materialPolicy) {
    for (const key of ['watchAt', 'secureAt', 'exitAt'] as const) {
      const grade = patch.materialPolicy[key];
      if (grade === undefined) continue;
      if (grade === null) next.materialPolicy = { ...next.materialPolicy, [key]: -1 };
      else if (whole(`materialPolicy.${key}`, grade, 0, catalog.policy.grades - 1)) next.materialPolicy = { ...next.materialPolicy, [key]: grade };
    }
  }
  if (patch.mortgagePolicy) {
    if (patch.mortgagePolicy.holdCap !== undefined && inRange('mortgagePolicy.holdCap', patch.mortgagePolicy.holdCap, 0, 1)) next.mortgagePolicy.holdCap = patch.mortgagePolicy.holdCap;
    if (patch.mortgagePolicy.sellWhenFundingShort !== undefined) next.mortgagePolicy.sellWhenFundingShort = patch.mortgagePolicy.sellWhenFundingShort === true;
  }
  if (patch.allowancePolicy?.rule !== undefined) {
    const at = catalog.config.policies.allowance.rules.findIndex((entry) => entry.id === patch.allowancePolicy?.rule);
    if (at < 0) issues.push({ control: 'allowancePolicy.rule', code: 'unknown' });
    else next.allowancePolicy = { rule: at };
  }
  if (patch.allowance) {
    const limits = catalog.config.player.allowance;
    const wanted = { ...next.allowance, ...patch.allowance };
    const okOverlay = inRange('allowance.overlay', wanted.overlay, limits.lowestOverlay, limits.highestOverlay);
    const okWeights = inRange('allowance.adverseWeight', wanted.adverseWeight, 0, 1) && inRange('allowance.severelyAdverseWeight', wanted.severelyAdverseWeight, 0, 1);
    // The consensus takes what the two scenarios leave: together they cannot be given more than the whole.
    if (okWeights && wanted.adverseWeight + wanted.severelyAdverseWeight > 1 + 1e-9) issues.push({ control: 'allowance.severelyAdverseWeight', code: 'outOfRange', min: 0, max: 1 - wanted.adverseWeight });
    else if (okOverlay && okWeights) next.allowance = { overlay: wanted.overlay, adverseWeight: wanted.adverseWeight, severelyAdverseWeight: wanted.severelyAdverseWeight };
  }
  if (patch.minimumCashShareOfDeposits !== undefined && inRange('minimumCashShareOfDeposits', patch.minimumCashShareOfDeposits, 0, 1)) next.minimumCashShareOfDeposits = patch.minimumCashShareOfDeposits;
  if (patch.cblrElected !== undefined) next.cblrElected = patch.cblrElected === true;
  if (patch.orders) {
    next.orders = [];
    patch.orders.forEach((order, i) => {
      const control = `orders.${i}`;
      if (order.kind === 'buy') {
        const okMaturity = maturity(`${control}.maturityMonths`, order.classIndex, order.maturityMonths);
        const okAmount = whole(`${control}.amount`, order.amount, 1, Number.MAX_SAFE_INTEGER);
        const okDesignation = order.designation === 'afs' || order.designation === 'htm';
        if (!okDesignation) issues.push({ control: `${control}.designation`, code: 'unknown' });
        if (okMaturity && okAmount && okDesignation) next.orders.push({ kind: 'buy', classIndex: order.classIndex, designation: order.designation, maturityMonths: order.maturityMonths, amount: order.amount });
      } else if (order.kind === 'sell') {
        if (!catalog.securities[order.classIndex]) issues.push({ control: `${control}.classIndex`, code: 'unknown' });
        else if (inRange(`${control}.share`, order.share, 0, 1)) next.orders.push({ kind: 'sell', classIndex: order.classIndex, share: order.share });
      } else {
        issues.push({ control, code: 'unknown' });
      }
    });
  }
  if (patch.offices) {
    next.offices = [];
    // A bank that is not in the county markets has nowhere to open an office.
    if (!offices && patch.offices.length > 0) issues.push({ control: 'offices', code: 'notAllowed' });
    const room = catalog.config.offices.maxUnderWay - (offices?.underWay ?? 0);
    if (offices && patch.offices.length > room) issues.push({ control: 'offices', code: 'outOfRange', min: 0, max: Math.max(0, room) });
    patch.offices.forEach((order, i) => {
      if (!offices) return;
      if (!(OFFICE_KINDS as readonly string[]).includes(order.kind)) issues.push({ control: `offices.${i}.kind`, code: 'unknown' });
      else if (order.kind === 'branch' && !offices.branchesAllowed) issues.push({ control: `offices.${i}`, code: 'undercapitalized' });
      else if (whole(`offices.${i}.county`, order.county, 0, offices.counties - 1)) next.offices.push({ county: order.county, kind: order.kind });
    });
  }
  return issues.length > 0 ? { settings, result: { ok: false, issues } } : { settings: next, result: { ok: true, issues } };
}
