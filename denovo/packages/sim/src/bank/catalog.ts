/**
 * The product catalog as the engine uses it: config resolved once into arrays indexed the way
 * the bank's books are. Derived from config, never stored in a save.
 */
import { LOAN_FAMILIES } from '@denovo/config';
import type { BusinessModel, CapitalConfig, CoaConfig, CreditConfig, FunnelConfig, MaterialConfig, StatesConfig, WorkoutsConfig, PrepaymentConfig, PrepaymentResponse, LoanFamily, NewGameConfig, CohortsConfig, GameConfig, IndustryConfig, LiquidityConfig, MarketDynamicsConfig, MarketStructureConfig, OfficesConfig, MacroModelConfig, OutlookConfig, OpexConfig, RegionalModelConfig, PlayerDefaults, TaxConfig, DepositProduct, LoanProduct, SecuritiesConfig, StandinConfig, TiersConfig } from '@denovo/config';
import { buildChart, leafOf, type ChartOfAccounts } from '../accounting/coa';
import { MONTHS_PER_QUARTER } from '../core/time';
import { createVintageRules, type VintageRules } from '../kernels/loan-grid';
import { smmFromCpr } from '../kernels/loan-kernels';
import { buildCreditModel, vintageAges, type CreditModel } from '../credit/model';
import { buildMacroModel, type MacroModel } from '../macro/state';

export interface BankConfig {
  readonly coa: CoaConfig;
  readonly cohorts: CohortsConfig;
  readonly loanProducts: readonly LoanProduct[];
  readonly depositProducts: readonly DepositProduct[];
  readonly securities: SecuritiesConfig;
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
  readonly standin: StandinConfig;
  readonly opex: OpexConfig;
  readonly tax: TaxConfig;
  readonly capital: CapitalConfig;
  readonly liquidity: LiquidityConfig;
  readonly player: PlayerDefaults;
  readonly game: GameConfig;
  readonly newGame: NewGameConfig;
  readonly macro: MacroModelConfig;
  readonly outlook: OutlookConfig;
  /** The regional economy and disaster odds; used when the engine is given regional data. */
  readonly regional: RegionalModelConfig;
  /** How AI banks' books are carried; used when the engine is given the banks' starting data. */
  readonly industry: IndustryConfig;
  /** How the county markets are laid out; used when the engine is given the market data. */
  readonly markets: MarketStructureConfig;
  /** How deposits move among a county's holders each month. */
  readonly marketDynamics: MarketDynamicsConfig;
  /** What opening an office takes and costs. */
  readonly offices: OfficesConfig;
}

export type SecurityDesignation = 'afs' | 'htm';

export interface Catalog {
  readonly config: BankConfig;
  readonly chart: ChartOfAccounts;
  readonly roles: CoaConfig['roles'];
  readonly tiers: number;
  readonly loans: readonly LoanProduct[];
  /** Per loan product: amortization term in months, and the share that prepays each month. */
  readonly loanTermMonths: Float64Array;
  readonly loanSmm: Float64Array;
  /** Per loan product: how its pace of prepayment answers to rates, or null where it is the same every month. */
  readonly loanPrepayResponse: readonly (PrepaymentResponse | null)[];
  /**
   * Loans kept one by one (07 §10). Per loan product: how large its loans come (null for a
   * product lent as a pool), and whether its borrower is named for a property, a farm or a
   * business. Then the industry of a farm, and the weight of each industry among businesses.
   */
  readonly materialSizes: readonly ({ readonly median: number; readonly sigma: number } | null)[];
  readonly materialKind: readonly ('property' | 'farm' | 'business')[];
  readonly materialFarmIndustry: number;
  readonly materialIndustryWeights: Float64Array;
  /**
   * Foreclosure and workouts (07 §8.3, §8.4). Per loan product: what holding a property taken on
   * its loans costs and what letting it brings, a year, as shares of its worth; null where its
   * collateral is not real property the bank forecloses on. Then, for each modification program
   * and each way of disposing of a property, the loan products it is for.
   */
  readonly loanProperty: readonly ({ readonly holdingCostPerYear: number; readonly rentPerYear: number } | null)[];
  readonly programApplies: readonly (readonly boolean[])[];
  readonly dispositionApplies: readonly (readonly boolean[])[];
  /** Per loan product: how its loans' rates and terms change over their life, but for the month's index (`loanParams` sets that). */
  readonly loanRules: VintageRules;
  /** Per loan product: the leading quarters of a loan's life in which it pays interest only. */
  readonly loanInterestOnlyQuarters: Int32Array;
  /** Per loan product: its risk weight, with the lower weight of any guaranteed share blended in. */
  readonly loanRiskWeight: Float64Array;
  /** Per loan product: true where a bank may add it from Lending today: it needs no business line or partner, and no approval it lacks. */
  readonly loanOfferable: readonly boolean[];
  readonly deposits: readonly DepositProduct[];
  /** Deposit product positions of time deposits, in ladder order; and each product's ladder position (-1 if not a time deposit). */
  readonly timeDeposits: readonly number[];
  readonly ladderOf: readonly number[];
  readonly securities: SecuritiesConfig['classes'];
  /** The national economy's model: its config and the layout of its series. */
  readonly macro: MacroModel;
  /** The credit model, for the bank's quarterly vintages. */
  readonly credit: CreditModel;
  /** The kinds of loan, in order, and each loan product's. */
  readonly families: readonly LoanFamily[];
  readonly loanFamily: Int32Array;
  /** Per loan product: months from approval to closing, and where the economy keeps the tightening of lenders of its kind. */
  readonly loanClosingMonths: Int32Array;
  readonly loanTighteningAt: Int32Array;
  /** The term sheet: for each term of `funnel.terms`, the loan products it is a term of and the position of its default option. */
  readonly terms: readonly { readonly id: string; readonly applies: readonly boolean[]; readonly standard: number }[];
  /** Slots of a pipeline: loans due in 0 to the longest closing time, then loans that have waited one month to the most the config allows. */
  readonly pipelineDue: number;
  readonly pipelineSlots: number;
  /** Which loan and deposit products each business model opens with, by product position. */
  readonly models: Readonly<Record<BusinessModel, { readonly loans: readonly boolean[]; readonly deposits: readonly boolean[] }>>;
}

/** Position of a security class and designation among the securities ladders. */
export function securityLadder(classIndex: number, designation: SecurityDesignation): number {
  return classIndex * 2 + (designation === 'htm' ? 1 : 0);
}

export function buildCatalog(config: BankConfig): Catalog {
  const chart = buildChart(config.coa);
  const need = (what: string, code: string) => {
    try {
      leafOf(chart, code);
    } catch {
      throw new RangeError(`${what}: account ${code} is not a postable account in the chart`);
    }
  };
  for (const p of config.loanProducts) {
    need(`loan product ${p.id}`, p.ledger.balance);
    need(`loan product ${p.id}`, p.ledger.interestIncome);
  }
  // Each product keeps its own balance account, so that its cohorts tie to the ledger line by line.
  const balanceAccounts = new Set(config.loanProducts.map((p) => p.ledger.balance));
  if (balanceAccounts.size !== config.loanProducts.length) throw new RangeError('two loan products post their balances to one account; each needs its own');
  need('loan fees not yet earned', config.coa.roles.deferredLoanFees);
  for (const p of config.depositProducts) {
    need(`deposit product ${p.id}`, p.ledger.balance);
    if (p.ledger.interestExpense) need(`deposit product ${p.id}`, p.ledger.interestExpense);
    if (config.standin.deposits.mix[p.id] === undefined) throw new RangeError(`markets/standin.json has no deposit mix for ${p.id}`);
    if (!(p.type in config.standin.deposits.behavior)) throw new RangeError(`markets/standin.json has no behavior for deposit type ${p.type}`);
  }
  for (const line of config.opex.lines) need(`expense line ${line.id}`, line.account);
  for (const code of Object.values(config.securities.ledger)) need('securities', code);
  for (const c of config.securities.classes) need(`security class ${c.id}`, c.interestIncome);

  for (const c of config.securities.classes) {
    if (c.minMaturityMonths > c.maxMaturityMonths) throw new RangeError(`security class ${c.id}: the shortest maturity (${c.minMaturityMonths} months) is longer than the longest (${c.maxMaturityMonths})`);
  }
  const house = config.player.securitiesPolicy;
  const houseClass = config.securities.classes.find((c) => c.id === house.classId);
  if (!houseClass) throw new RangeError(`player/defaults.json names security class ${house.classId}, which is not in the catalog`);
  if (house.maturityMonths < houseClass.minMaturityMonths || house.maturityMonths > houseClass.maxMaturityMonths) {
    throw new RangeError(`player/defaults.json buys ${houseClass.id} at ${house.maturityMonths} months; the class runs from ${houseClass.minMaturityMonths} to ${houseClass.maxMaturityMonths}`);
  }
  // Deposit mix and loan demand are keyed by product: a key that is no product would silently go unused.
  for (const id of Object.keys(config.standin.deposits.mix)) {
    if (!config.depositProducts.some((p) => p.id === id)) throw new RangeError(`markets/standin.json: deposit mix names "${id}", which is not a deposit product`);
  }
  for (const id of Object.keys(config.standin.loans.annualDemandShareOfDeposits)) {
    if (!config.loanProducts.some((p) => p.id === id)) throw new RangeError(`markets/standin.json: loan demand names "${id}", which is not a loan product`);
  }
  // Quarters are counted from the start date, so the game must open on the first month of a quarter.
  const startMonth = Number(config.game.startDate.slice(5, 7));
  if ((startMonth - 1) % MONTHS_PER_QUARTER !== 0) throw new RangeError(`game.json: the start date ${config.game.startDate} is not the first month of a quarter`);

  // What a loan's rate and term do over its life, in quarters of the bank's vintages.
  const tierCount = config.tiers.labels.length;
  const loanRules = createVintageRules({ products: config.loanProducts.length, tiers: tierCount });
  config.loanProducts.forEach((p, i) => {
    const { fixedMonths, adjusts } = p.rate;
    if (fixedMonths !== undefined) {
      loanRules.firstResetQuarter[i] = fixedMonths / MONTHS_PER_QUARTER;
      loanRules.resetEveryQuarters[i] = (adjusts ? adjusts.everyMonths : fixedMonths) / MONTHS_PER_QUARTER;
      loanRules.keepsSpread[i] = adjusts ? 0 : 1;
    }
    if (adjusts) {
      const adds = config.tiers[p.credit.tiers].rateAdd;
      for (let t = 0; t < tierCount; t++) loanRules.margin[i * tierCount + t] = adjusts.margin + (adds[t] as number);
      if (adjusts.caps) {
        loanRules.periodicCap[i] = adjusts.caps.periodic;
        loanRules.lifetimeCap[i] = adjusts.caps.lifetime;
      }
    }
    if (p.term.balloon) {
      const quarter = p.term.months / MONTHS_PER_QUARTER;
      if (quarter > config.cohorts.playerVintageQuarters) throw new RangeError(`loan product ${p.id}: a balloon at ${p.term.months} months is beyond the ${config.cohorts.playerVintageQuarters} quarters of vintages the bank keeps (credit/cohorts.json)`);
      loanRules.balloonQuarter[i] = quarter;
      loanRules.refinancedShare[i] = p.term.refinancedShare ?? 0;
    }
  });

  const timeDeposits: number[] = [];
  const ladderOf = config.depositProducts.map((p, i) => {
    if (p.type !== 'time') return -1;
    timeDeposits.push(i);
    return timeDeposits.length - 1;
  });
  const offered = (model: BusinessModel) => {
    const { loans, deposits } = config.newGame.businessModels[model];
    for (const id of loans) if (!config.loanProducts.some((x) => x.id === id)) throw new RangeError(`player/new-game.json: ${model} names unknown loan product "${id}"`);
    for (const id of deposits) if (!config.depositProducts.some((x) => x.id === id)) throw new RangeError(`player/new-game.json: ${model} names unknown deposit product "${id}"`);
    return { loans: config.loanProducts.map((x) => loans.includes(x.id)), deposits: config.depositProducts.map((x) => deposits.includes(x.id)) };
  };
  const macroModel = buildMacroModel(config.macro, config.outlook);
  const families: readonly LoanFamily[] = LOAN_FAMILIES;
  const longest = Math.max(...families.map((family) => config.funnel.closingMonths[family]));
  const farmIndustry = config.material.industries.findIndex((industry) => industry.id === config.material.farmIndustry);
  if (farmIndustry < 0) throw new RangeError(`credit/material.json: the industry of a farm, ${config.material.farmIndustry}, is not one of its industries`);
  const tighteningAt = (family: LoanFamily): number => {
    const at = macroModel.layout.index[config.funnel.tightening.series[family]];
    if (at === undefined) throw new RangeError(`credit/funnel.json: the national economy has no series "${config.funnel.tightening.series[family]}" for the tightening of ${family} lenders`);
    return at;
  };
  // Property the bank takes: the collateral must be one whose value is followed, behind loans written down to it.
  for (const [id, entry] of Object.entries(config.workouts.property)) {
    const lgd = config.credit.lgd[id];
    if (!lgd || lgd.index === null) throw new RangeError(`credit/workouts.json: "${id}" is not a kind of collateral whose value the credit model follows`);
    if (entry.rentPerYear > 0 && entry.rentPerYear <= entry.holdingCostPerYear) throw new RangeError(`credit/workouts.json: letting ${id} brings no more than holding it costs`);
  }
  const loanProperty = config.loanProducts.map((p) => {
    const entry = config.workouts.property[p.credit.lgdModel] ?? null;
    if (entry && config.credit.delinquency[p.credit.delinquencyModel]?.recovery !== 'collateral') throw new RangeError(`loan product ${p.id}: its collateral is taken in foreclosure, and its loans are not written down to their collateral`);
    return entry;
  });
  for (const state of Object.keys(config.tax.stateRates)) {
    if (config.states.foreclosure[state] === undefined) throw new RangeError(`regulation/states.json has no foreclosure process for ${state}`);
  }
  for (const code of [config.coa.roles.otherRealEstateOwned, config.coa.roles.otherRealEstateGains, config.coa.roles.otherRealEstateRent, config.coa.roles.otherRealEstateExpense]) need('other real estate owned', code);
  return {
    config,
    chart,
    roles: config.coa.roles,
    loanProperty,
    programApplies: config.workouts.programs.map((program) => config.loanProducts.map((p) => program.families === undefined || program.families.includes(p.family))),
    // A property is let only where its kind brings rent.
    dispositionApplies: config.workouts.dispositions.map((entry) => loanProperty.map((property) => property !== null && (!entry.lease || property.rentPerYear > 0))),
    families,
    loanFamily: Int32Array.from(config.loanProducts, (p) => families.indexOf(p.family)),
    loanClosingMonths: Int32Array.from(config.loanProducts, (p) => config.funnel.closingMonths[p.family]),
    loanTighteningAt: Int32Array.from(config.loanProducts, (p) => tighteningAt(p.family)),
    terms: config.funnel.terms.map((term) => ({
      id: term.id,
      // A term on collateral is a term of the products whose collateral's value is followed.
      applies: config.loanProducts.map((p) => {
        const index = config.credit.lgd[p.credit.lgdModel]?.index ?? null;
        // A term on real property is a term of the products lent against land and buildings, junior liens among them.
        const realProperty = index !== null && index !== 'vehiclePrices';
        return (term.appliesTo.tiers === undefined || term.appliesTo.tiers === p.credit.tiers) && (term.appliesTo.secured === undefined || term.appliesTo.secured === (index !== null)) && (term.appliesTo.realProperty === undefined || term.appliesTo.realProperty === realProperty);
      }),
      standard: term.options.findIndex((option) => option.id === term.default),
    })),
    pipelineDue: longest + 1,
    pipelineSlots: longest + 1 + config.funnel.pipeline.patienceMonths,
    tiers: config.tiers.labels.length,
    loans: config.loanProducts,
    loanTermMonths: Float64Array.from(config.loanProducts, (p) => p.term.amortMonths),
    loanSmm: Float64Array.from(config.loanProducts, (p) => (p.prepayment.model === 'constantSmm' ? p.prepayment.smm : smmFromCpr(p.prepayment.cpr))),
    materialSizes: config.loanProducts.map((p) => config.material.sizes[p.id] ?? null),
    materialKind: config.loanProducts.map((p) => (p.family === 'ag' ? 'farm' : p.family === 'cre' || p.family === 'residential' ? 'property' : 'business')),
    materialFarmIndustry: farmIndustry,
    materialIndustryWeights: Float64Array.from(config.material.industries, (industry) => (industry.id === config.material.farmIndustry ? 0 : industry.weight)),
    loanPrepayResponse: config.loanProducts.map((p) => {
      const id = p.prepayment.model === 'constantCpr' ? p.prepayment.response : undefined;
      if (id === undefined) return null;
      const response = config.prepayment.responses[id];
      if (!response) throw new RangeError(`${p.id}: credit/prepayment.json has no response "${id}"`);
      // A floating rate follows the market, so there is no gap for a borrower to refinance away.
      if (p.rate.type === 'floating') throw new RangeError(`${p.id}: a floating-rate loan cannot have a prepayment response`);
      return response;
    }),
    loanRules,
    loanInterestOnlyQuarters: Int32Array.from(config.loanProducts, (p) => (p.term.ioMonths ?? 0) / MONTHS_PER_QUARTER),
    loanRiskWeight: Float64Array.from(config.loanProducts, (p) => (p.guarantee ? p.guarantee.share * p.guarantee.riskWeight + (1 - p.guarantee.share) * p.riskWeight : p.riskWeight)),
    // No approval can be had yet (they arrive with guaranteed lending), so a product with a gate cannot be added.
    loanOfferable: config.loanProducts.map((p) => p.offered.through === 'lending' && (p.gates ?? []).length === 0),
    deposits: config.depositProducts,
    timeDeposits,
    ladderOf,
    securities: config.securities.classes,
    macro: macroModel,
    credit: buildCreditModel(config.credit, config.loanProducts, config.tiers, vintageAges(config.cohorts.playerVintageQuarters), config.macro.commercialRealEstate.types.map((type) => type.id)),
    models: { consumer: offered('consumer'), commercial: offered('commercial') },
  };
}
