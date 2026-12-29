/**
 * The product catalog as the engine uses it: config resolved once into arrays indexed the way
 * the bank's books are. Derived from config, never stored in a save.
 */
import { serviceRoutes, deskPools, DEPOSIT_TYPES, LOAN_FAMILIES, LOAN_LENDERS, MODELED_STATES, SECURED_LENDERS, SECURITY_SECTORS } from '@denovo/config';
import type { BankConfig, BenchmarkId, BusinessModel, CoaConfig, SalesConfig, PrepaymentResponse, LoanFamily, DepositProduct, LoanProduct, SecuritiesConfig } from '@denovo/config';
import { buildChart, leafOf, type ChartOfAccounts } from '../accounting/coa';
import { log, normalCdf } from '../core/dmath';
import { MONTHS_PER_QUARTER } from '../core/time';
import { createVintageRules, type VintageRules } from '../kernels/loan-grid';
import { smmFromCpr } from '../kernels/loan-kernels';
import { buildCreditModel, vintageAges, type CreditModel } from '../credit/model';
import { buildMacroModel, type MacroModel } from '../macro/state';
import { loanMixCategory } from './assessment';
import { thresholdLines, type ThresholdLine } from './thresholds';

export type { BankConfig };

export type SecurityDesignation = 'afs' | 'htm';

/** From what grade a loan kept one by one is watched, asked for more collateral, and not renewed: positions among the grades (the tiers, then the criticized grades); -1 for never. */
export interface MaterialRule {
  readonly watchAt: number;
  readonly secureAt: number;
  readonly exitAt: number;
}

/** The policies of lending and credit, resolved against the catalog. */
export interface PolicyTables {
  /** Positions of the risk appetite, the workout stance and the allowance rule a department head has, which a policy starts with. */
  readonly appetite: number;
  readonly stance: number;
  /** By stance, then loan product: the position of the modification program it offers, and of the way it disposes of property. */
  readonly stancePrograms: readonly (readonly number[])[];
  readonly stanceDisposition: readonly (readonly number[])[];
  /** How many grades a loan's file can carry: the tiers and the criticized grades. */
  readonly grades: number;
  readonly material: { readonly house: { readonly program: number; readonly houseLimitShare: number; readonly participate: boolean }; readonly houseRule: MaterialRule };
  readonly allowanceRule: number;
  /** The position of the deposit posture a department head prices at. */
  readonly posture: number;
}

export interface Catalog {
  readonly config: BankConfig;
  readonly chart: ChartOfAccounts;
  readonly loanLeaves: readonly number[];
  readonly depositLeaves: readonly number[];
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
  /** By loan product: the weight of a loan 90 days past due or not accruing, and what an unused commitment to lend counts as on the balance sheet (10 §3). */
  readonly loanPastDueWeight: Float64Array;
  readonly loanCommitmentConversion: Float64Array;
  /** Per loan product: true where a bank may add it from Lending with no approval: it needs no business line, partner or guarantor. */
  readonly loanOfferable: readonly boolean[];
  /** Per loan product: the approval a bank needs before it may add it from Lending (position among `programs.approvals`); -1 for a product that needs none, or that is not added from Lending. */
  readonly loanApproval: Int32Array;
  /** Per loan product: the mortgages that can be made to be sold (07 §11), with each one's terms of sale; null for every other product. */
  readonly loanSale: readonly (SalesConfig['mortgage']['products'][string] | null)[];
  /** Per loan product: the loan officer's commission on what the bank's own lenders close, as a share of the loan (13 §2; appendix B §6); 0 where none is paid. */
  readonly loanCommission: Float64Array;
  /**
   * Guaranteed lending (07 §13), per loan product. `loanGuaranteeFee`: what the guarantor
   * charges the bank a year, as a share of the product's whole balance. `loanGuaranteeUpfront`:
   * what its borrowers pay the guarantor at closing, as a share of the loan. `loanSpreadCap`:
   * the most a loan may charge over its benchmark, across the sizes the product's loans come
   * in; Infinity where no program caps it.
   */
  readonly loanGuaranteeFee: Float64Array;
  readonly loanGuaranteeUpfront: Float64Array;
  readonly loanSpreadCap: Float64Array;
  /** The loan product of each kind of partner (07 §14) and of each kind of participation bought (§15), by position in the config's lists; -1 where the catalog has no such product. */
  readonly partnerProduct: readonly number[];
  readonly participationProduct: readonly number[];
  /** What the policies of lending and credit turn on (26 §2), resolved to positions in the catalog. */
  readonly policy: PolicyTables;
  readonly deposits: readonly DepositProduct[];
  /**
   * The kinds of depositor the bank's deposits are kept by (08 §2, §4): the segments of the county
   * markets first, in the market data's order, then those of no county. `marketSegments` is how
   * many of them are the markets'. `uninsuredShare` is the share of each segment's money that is
   * over the insurance limit.
   */
  readonly depositSegments: BankConfig['segments']['deposits'];
  readonly marketSegments: number;
  readonly uninsuredShare: Float64Array;
  /** Product × segment: 1 where the product is for the segment's customers. */
  readonly depositServes: Uint8Array;
  /** Product × segment: of a balance whose owners are not known, the share taken to be each segment's (a bank given a share of its county's deposits with no market to say whose they are). */
  readonly depositSplit: Float64Array;
  /** The kinds of account, in order, and each deposit product's. */
  readonly depositKinds: readonly DepositProduct['type'][];
  readonly depositKindOf: Int32Array;
  /** Segment × kind of account: the share of a segment's balances its customers keep in each kind when the policy rate is where it was when they were measured; nothing for a segment of no county. */
  readonly segmentLines: Float64Array;
  /** By kind of account: what the banks of a county come to pay of a rise, and of a fall, in the policy rate, as the kinds of depositor who hold such accounts are paid it. */
  readonly depositKindBeta: { readonly rising: Float64Array; readonly falling: Float64Array };
  /**
   * Balance tiers (08 §3.1). Per deposit product: how many tiers it has (0 for a product with one
   * rate), and where its tiers start in `depositTierShare`: by segment and tier, the share of the
   * segment's money that is in accounts of the tier's size.
   */
  readonly depositTiers: Int32Array;
  readonly depositTierAt: Int32Array;
  readonly depositTierShare: Float64Array;
  /** The certificate whose term the bank chooses (a special), by product position; -1 where the catalog has none. */
  readonly depositSpecial: number;
  /** By segment: the share of a gap below the market that bankers close under exception pricing. */
  readonly exceptionMatched: Float64Array;
  /** Per deposit product: true where a bank may add it from Deposits; and the products a new bank can open with, whatever its business model. */
  readonly depositOfferable: readonly boolean[];
  readonly depositOpening: readonly boolean[];
  /**
   * Fees and debit cards (08 §5). `feeFamilyOf`: by segment, the family of accounts its checking
   * accounts belong to, or -1. `cardsPerAccount`: by segment, active debit cards for each checking
   * account. `depositChecking`: by product, 1 for a checking account of the bank's own customers.
   * `feeMarket`: the preset that stands for the market's charges. `checkingNib`: by segment, the
   * share of its checking money kept where it pays nothing (what an earnings credit is paid on).
   */
  readonly feeFamilyOf: Int32Array;
  readonly cardsPerAccount: Float64Array;
  readonly depositChecking: Uint8Array;
  readonly feeMarket: number;
  readonly checkingNib: Float64Array;
  /**
   * Deposits raised in Treasury (08 §6). `depositFunding`: by product, true where its money is
   * raised there and not by a branch. `depositCollateral`: by product, the worth of securities
   * that must be pledged for each dollar held; 0 for a product that needs none. `certificates`:
   * the certificates sold through brokers and rate boards, each with its product's position and
   * its terms. `publicFunds` and `reciprocal`: the positions of those two products, -1 where the
   * catalog has none. `wholesaleSegment`: the kind of depositor that stands for investors of no
   * county.
   */
  readonly depositFunding: readonly boolean[];
  readonly depositCollateral: Float64Array;
  readonly certificates: readonly { readonly product: number; readonly terms: BankConfig['wholesale']['certificates'][number] }[];
  readonly publicFunds: number;
  readonly reciprocal: number;
  readonly wholesaleSegment: number;
  /** By product: 1 for an account of the bank's own customers of a kind whose balances over the insurance limit are placed through the reciprocal network. */
  readonly reciprocalFrom: Uint8Array;
  /** Deposit product positions of time deposits, in ladder order; and each product's ladder position (-1 if not a time deposit). */
  readonly timeDeposits: readonly number[];
  readonly ladderOf: readonly number[];
  readonly securities: SecuritiesConfig['classes'];
  /**
   * Securities by class (09 §1, §2). `securityPool`: for a pool, its pace of prepayment at rest, a
   * year and a month, and how that answers to rates (null where it does not); null for a bullet.
   * `securitySector`: its sector's position among `SECURITY_SECTORS`. `securityAllowed`: whether
   * the house's investment policy allows it. `investmentLimits`: how many limits the investment
   * policy has (the portfolio's duration, each sector, each class).
   */
  readonly securityPool: readonly ({ readonly cpr: number; readonly smm: number; readonly response: PrepaymentResponse | null } | null)[];
  readonly securitySector: Int32Array;
  readonly securityAllowed: readonly boolean[];
  readonly investmentLimits: number;
  /**
   * Wholesale borrowing and its collateral (08 §6; 09 §2). `securityLendable`: by lender
   * (`SECURED_LENDERS`), then by class of security, what can be borrowed against a dollar of market
   * value. `loanLender` and `loanLendable`: by loan product, the lender its loans are pledged to
   * (position among `LOAN_LENDERS`) and what can be borrowed against a dollar owed.
   * `brokeredCertificate`: the certificate the funding waterfall sells (position among
   * `certificates`), -1 where the catalog has none. `billClass`: the Treasury bills spare cash
   * buys, -1 where there are none. `securityLiquid` and `securityRequiredFunding`: by class, the
   * share of an unpledged security counted as a liquid asset, and the stable funding it calls for.
   * `concentrationSegments`: the kinds of depositor with the largest accounts.
   */
  readonly securityLendable: readonly Float64Array[];
  readonly loanLender: Int32Array;
  readonly loanLendable: Float64Array;
  readonly brokeredCertificate: number;
  readonly billClass: number;
  readonly securityLiquid: Float64Array;
  readonly securityRequiredFunding: Float64Array;
  readonly concentrationSegments: readonly number[];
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
  /** What the floating part of a loan follows, where a product that comes at a fixed rate is lent at a floating one (`funnel.floatingIndex`). */
  readonly loanFloatingIndex: BenchmarkId;
  /** Slots of a pipeline: loans due in 0 to the longest closing time, then loans that have waited one month to the most the config allows. */
  readonly pipelineDue: number;
  readonly pipelineSlots: number;
  /** Which loan and deposit products each business model opens with, by product position. */
  readonly models: Readonly<Record<BusinessModel, { readonly loans: readonly boolean[]; readonly deposits: readonly boolean[] }>>;
  /** Per loan product: the weighted charge-off rate of its category in deposit insurance's loan mix index, percent a year; 0 for a product in none (10 §8). */
  readonly loanMixRate: Float64Array;
  /** The size thresholds a bank crosses as it grows, the act's sizes among them, from the smallest (10 §9). */
  readonly thresholds: readonly ThresholdLine[];
}

/** Position of a security class and designation among the securities ladders. */
export function securityLadder(classIndex: number, designation: SecurityDesignation): number {
  return classIndex * 2 + (designation === 'htm' ? 1 : 0);
}

export function buildCatalog(config: BankConfig): Catalog {
  for (const line of Object.keys(serviceRoutes).sort()) {
    if (!config.authority.profiles.some(p=>p.id===line)) throw Error('Missing service authority '+line);
  }
  for (const id of deskPools) {
    const t=config.service.pools[id];
    for(const role of [t.support,t.producer,t.manager])
      if(!Object.hasOwn(config.staffing.roles,role))throw Error('Missing service role '+role);
  }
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
    if(p.id==='commercial_sweep'&&(p.source!=='sweep'||p.offered.through!=='business'||
      p.offered.business!=='treasury_management'||p.ledger.balance!=='2215'||p.ledger.interestExpense!=='5215'))
      throw new RangeError('Commercial sweep must use the customer repo accounts and treasury mandate');
    need(`deposit product ${p.id}`, p.ledger.balance);
    if (p.ledger.interestExpense) need(`deposit product ${p.id}`, p.ledger.interestExpense);
    if (p.offered.through === 'deposits' && config.standin.deposits.mix[p.id] === undefined) throw new RangeError(`markets/standin.json has no deposit mix for ${p.id}`);
    if (!(p.type in config.standin.deposits.behavior)) throw new RangeError(`markets/standin.json has no behavior for deposit type ${p.type}`);
  }
  for (const line of config.opex.lines) need(`expense line ${line.id}`, line.account);
  for (const code of Object.values(config.securities.ledger)) need('securities', code);
  for (const c of config.securities.classes) need(`security class ${c.id}`, c.interestIncome);

  for (const c of config.securities.classes) {
    if (c.minMaturityMonths > c.maxMaturityMonths) throw new RangeError(`security class ${c.id}: the shortest maturity (${c.minMaturityMonths} months) is longer than the longest (${c.maxMaturityMonths})`);
  }
  for (const id of config.investment.limits.allowed) {
    if (!config.securities.classes.some((c) => c.id === id)) throw new RangeError(`treasury/investment.json allows the security class ${id}, which is not in the catalog`);
  }
  const securityPool = config.securities.classes.map((c) => {
    if (!c.pool) return null;
    const response = c.pool.response === undefined ? null : config.prepayment.responses[c.pool.response];
    if (response === undefined) throw new RangeError(`security class ${c.id}: credit/prepayment.json has no response "${c.pool.response}"`);
    return { cpr: c.pool.cpr, smm: smmFromCpr(c.pool.cpr), response };
  });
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
  // Deposit segments: the markets' own first, as the county markets name them, and every product for at least one of them.
  const depositSegments = config.segments.deposits;
  const S = depositSegments.length;
  const marketSegments = depositSegments.filter((segment) => segment.market).length;
  const marketIds = Object.keys(config.marketDynamics.deposits.segments);
  if (marketIds.length !== marketSegments || marketIds.some((id, s) => depositSegments[s]?.id !== id)) throw new RangeError(`customers/segments.json: the segments of the county markets must be those of markets/dynamics.json, in its order (${marketIds.join(', ')})`);
  const depositServes = new Uint8Array(config.depositProducts.length * S);
  config.depositProducts.forEach((p, i) => {
    for (const id of p.segments) {
      const s = depositSegments.findIndex((segment) => segment.id === id);
      if (s < 0) throw new RangeError(`deposit product ${p.id}: customers/segments.json has no segment "${id}"`);
      depositServes[i * S + s] = 1;
    }
  });
  // The share of a segment's money over the insurance limit: accounts are lognormal around their average, and so is the money in them.
  const limit = config.capital.depositInsurance.insuredLimit;
  const uninsuredShare = Float64Array.from(depositSegments, ({ averageBalance: mean, balanceSigma: sigma }) => {
    if (sigma === 0) return mean > limit ? 1 - limit / mean : 0;
    const d = (log(mean / limit) + (sigma * sigma) / 2) / sigma;
    return Math.min(1, Math.max(0, normalCdf(d) - (limit / mean) * normalCdf(d - sigma)));
  });
  // Whose a product's balances are when no market says: each segment it is for, by how much of the product's kind of account the segment's customers hold.
  const depositSplit = new Float64Array(config.depositProducts.length * S);
  config.depositProducts.forEach((p, i) => {
    let total = 0;
    for (let s = 0; s < S; s++) {
      if (!depositServes[i * S + s]) continue;
      const lines = config.marketDynamics.deposits.segments[depositSegments[s]?.id ?? '']?.lines;
      depositSplit[i * S + s] = lines ? (lines[p.type] ?? 0) : 1;
      total += depositSplit[i * S + s] as number;
    }
    // A product for segments that hold none of its kind is shared evenly among them.
    for (let s = 0; s < S; s++) depositSplit[i * S + s] = total > 0 ? (depositSplit[i * S + s] as number) / total : (depositServes[i * S + s] as number) / p.segments.length;
  });
  // Balance tiers: the share of each segment's money in accounts of each tier's size. A lognormal's dollars up to a size are a normal's, one spread further on.
  const depositTiers = Int32Array.from(config.depositProducts, (p) => p.tiers?.length ?? 0);
  const depositTierAt = new Int32Array(config.depositProducts.length);
  let tierCells = 0;
  config.depositProducts.forEach((p, i) => {
    depositTierAt[i] = tierCells;
    tierCells += (p.tiers?.length ?? 0) * S;
  });
  const depositTierShare = new Float64Array(tierCells);
  const moneyUpTo = (segment: (typeof depositSegments)[number], size: number): number => (size <= 0 ? 0 : segment.balanceSigma === 0 ? (size > segment.averageBalance ? 1 : 0) : normalCdf((log(size / segment.averageBalance) - (segment.balanceSigma * segment.balanceSigma) / 2) / segment.balanceSigma));
  config.depositProducts.forEach((p, i) => {
    const tiers = p.tiers;
    if (!tiers) return;
    depositSegments.forEach((segment, s) => {
      tiers.forEach((tier, t) => {
        const next = tiers[t + 1];
        depositTierShare[(depositTierAt[i] as number) + s * tiers.length + t] = (next ? moneyUpTo(segment, next.minBalance) : 1) - moneyUpTo(segment, tier.minBalance);
      });
    });
  });
  const behavior = config.depositBehavior;
  const depositSpecial = config.depositProducts.findIndex((p) => p.special === true);
  if (depositSpecial >= 0 && config.depositProducts[depositSpecial]?.id !== behavior.special.product) throw new RangeError(`customers/deposit-behavior.json: the special is ${behavior.special.product}, and the catalog's is ${config.depositProducts[depositSpecial]?.id}`);
  if (config.depositProducts.filter((p) => p.special).length > 1) throw new RangeError('the catalog has more than one certificate special');
  for (const id of Object.keys(behavior.exception.matched)) {
    if (!depositSegments.some((segment) => segment.id === id)) throw new RangeError(`customers/deposit-behavior.json: exception pricing names the segment "${id}", which customers/segments.json does not have`);
  }
  const depositKinds = DEPOSIT_TYPES;
  const segmentLines = new Float64Array(S * depositKinds.length);
  depositSegments.forEach((segment, s) => {
    // Where the bank's own customers of a kind keep their money, which for some differs from how the county markets have their holdings.
    const lines = segment.lines ?? config.marketDynamics.deposits.segments[segment.id]?.lines;
    if (lines) depositKinds.forEach((kind, k) => (segmentLines[s * depositKinds.length + k] = lines[kind] ?? 0));
  });
  // What a kind of account is paid of a move in the policy rate: the betas of the county markets' kinds of depositor, each by the share of its money it keeps in the kind.
  const depositKindBeta = { rising: new Float64Array(depositKinds.length), falling: new Float64Array(depositKinds.length) };
  depositKinds.forEach((kind, k) => {
    if (kind === 'nib') return;
    let weight = 0;
    depositSegments.forEach((segment, s) => {
      if (!segment.market) return;
      const line = segmentLines[s * depositKinds.length + k] as number;
      weight += line;
      depositKindBeta.rising[k] = (depositKindBeta.rising[k] as number) + line * segment.betaRising;
      depositKindBeta.falling[k] = (depositKindBeta.falling[k] as number) + line * segment.betaFalling;
    });
    if (weight > 0) {
      depositKindBeta.rising[k] = (depositKindBeta.rising[k] as number) / weight;
      depositKindBeta.falling[k] = (depositKindBeta.falling[k] as number) / weight;
    }
  });
  // Fees and debit cards: each family's kinds of depositor, and the cards their checking accounts carry.
  const { fees, wholesale } = config;
  const segmentAt = (id: string, what: string): number => {
    const s = depositSegments.findIndex((segment) => segment.id === id);
    if (s < 0) throw new RangeError(`${what}: customers/segments.json has no segment "${id}"`);
    return s;
  };
  const feeFamilyOf = new Int32Array(S).fill(-1);
  fees.families.forEach((family, f) => family.segments.forEach((id) => (feeFamilyOf[segmentAt(id, `customers/fees.json, ${family.id}`)] = f)));
  const cardsPerAccount = new Float64Array(S);
  for (const [id, cards] of Object.entries(fees.interchange.activeCardsPerAccount)) cardsPerAccount[segmentAt(id, 'customers/fees.json, interchange')] = cards;
  for (const code of [config.coa.roles.serviceCharges, config.coa.roles.interchangeIncome, config.coa.roles.cardCosts, config.coa.roles.depositNetworkFees]) need('fees on deposits', code);
  // Deposits raised in Treasury: each names a product of the catalog that is raised there.
  const fundingProduct = (id: string, what: string): number => {
    const at = config.depositProducts.findIndex((p) => p.id === id);
    // A catalog may hold fewer products than the file names (a test's): what names a product it lacks is left out.
    if (at >= 0 && config.depositProducts[at]?.offered.through !== 'funding') throw new RangeError(`funding/wholesale-deposits.json: ${id} (${what}) is not a product raised in Treasury`);
    return at;
  };
  const certificates = wholesale.certificates.flatMap((terms) => {
    const product = fundingProduct(terms.product, 'a certificate');
    const p = config.depositProducts[product];
    if (!p) return [];
    if (p.type !== 'time' || terms.standardMonths > (p.termMonths ?? 0)) throw new RangeError(`funding/wholesale-deposits.json: ${terms.product} must be a certificate whose longest term is no shorter than the ${terms.standardMonths} months it starts from`);
    return [{ product, terms }];
  });
  const publicFunds = fundingProduct(wholesale.publicFunds.product, 'public funds');
  const reciprocal = fundingProduct(wholesale.reciprocal.product, 'reciprocal deposits');
  if (publicFunds >= 0 && (ladderOf[publicFunds] as number) >= 0) throw new RangeError('funding/wholesale-deposits.json: public funds are an account without a term');
  if (reciprocal >= 0 && (ladderOf[reciprocal] as number) >= 0) throw new RangeError('funding/wholesale-deposits.json: reciprocal deposits are an account without a term');
  const wholesaleSegment = depositSegments.findIndex((segment) => !segment.market);
  for (const { product } of certificates) {
    if (wholesaleSegment < 0 || !depositServes[product * S + wholesaleSegment]) throw new RangeError(`deposit product ${config.depositProducts[product]?.id}: a certificate raised in Treasury is for the segment of no county`);
  }
  const reciprocalFrom = new Uint8Array(config.depositProducts.length);
  config.depositProducts.forEach((p, i) => {
    if (p.source === 'customers' && wholesale.reciprocal.kinds.includes(p.type)) reciprocalFrom[i] = 1;
    if (p.collateralRequired !== undefined && p.type === 'time') throw new RangeError(`deposit product ${p.id}: only an account without a term is secured by collateral`);
  });
  const depositOpening = config.depositProducts.map((p) => Object.values(config.newGame.businessModels).some((model) => model.deposits.includes(p.id)));
  config.depositProducts.forEach((p, i) => {
    if (depositOpening[i] && p.offered.through !== 'deposits') throw new RangeError(`player/new-game.json: a bank cannot open with ${p.id}, which is not offered from Deposits`);
  });
  const openingMix = config.depositProducts.reduce((sum, p, i) => sum + (depositOpening[i] ? (config.standin.deposits.mix[p.id] ?? 0) : 0), 0);
  if (depositOpening.some(Boolean) && Math.abs(openingMix - 1) > 1e-9) throw new RangeError(`markets/standin.json: the deposit mix of the products a new bank can open with adds to ${openingMix}, not 1`);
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
  // Wholesale borrowing: what each lender lends against a security and a loan, and the accounts it is kept in.
  const { borrowing, liquidity } = config;
  for (const role of ['fedFundsSold', 'fedFundsSoldInterest', 'homeLoanBankStock', 'homeLoanBankDividends', 'repurchaseAgreements', 'repurchaseInterestExpense', 'homeLoanBankAdvances', 'homeLoanBankInterestExpense', 'discountWindow', 'discountWindowInterestExpense'] as const) need('wholesale funding', config.coa.roles[role]);
  // What the bank borrows is kept apart from what its customers hold: no product posts to a lender's account.
  for (const role of ['fedFundsPurchased', 'repurchaseAgreements', 'homeLoanBankAdvances', 'discountWindow', 'fedFundsSold', 'homeLoanBankStock', 'reserveBankStock'] as const) {
    const taken = [...config.depositProducts, ...config.loanProducts].find((p) => p.ledger.balance === config.coa.roles[role]);
    if (taken) throw new RangeError(`${taken.id} posts its balances to account ${config.coa.roles[role]}, which is kept for wholesale funding`);
  }
  const byClass = (table: { readonly standard: number; readonly byClass: Readonly<Record<string, number>> }, kept: boolean) => Float64Array.from(config.securities.classes, (c) => (kept ? 1 - (table.byClass[c.id] ?? table.standard) : (table.byClass[c.id] ?? table.standard)));
  const loanPledge = config.loanProducts.map((p) => borrowing.collateral.loans.byProduct[p.id] ?? borrowing.collateral.loans.byFamily[p.family]);
  const billClass = config.securities.classes.findIndex((c) => c.id === liquidity.spareCash.bills.classId);
  if (billClass >= 0) {
    const bills = config.securities.classes[billClass];
    if (bills && (liquidity.spareCash.bills.months < bills.minMaturityMonths || liquidity.spareCash.bills.months > bills.maxMaturityMonths)) throw new RangeError(`funding/liquidity.json: ${bills.id} is not bought with ${liquidity.spareCash.bills.months} months to maturity`);
  }
  for (const state of MODELED_STATES) {
    if (config.states.foreclosure[state] === undefined) throw new RangeError(`regulation/states.json has no foreclosure process for ${state}`);
  }
  for (const role of ['hedgeCollateral', 'hedgeCollateralInterest', 'hedgeGains', 'hedgeLosses', 'hedgeAdjustment', 'hedgeAssetInterest', 'hedgeFundingInterest', 'hedgeOci'] as const) need('hedges', config.coa.roles[role]);
  for (const [id, terms] of Object.entries(config.hedges.instruments)) {
    if (terms.longestMonths > config.rateRisk.nonMaturity.longestMonths) throw new RangeError(`treasury/hedges.json: a ${id} of ${terms.longestMonths} months runs beyond what interest-rate risk is measured over`);
  }
  for (const code of [config.coa.roles.otherRealEstateOwned, config.coa.roles.otherRealEstateGains, config.coa.roles.otherRealEstateRent, config.coa.roles.otherRealEstateExpense]) need('other real estate owned', code);
  for (const code of [config.coa.roles.loansHeldForSale, config.coa.roles.loanSaleGains, config.coa.roles.deferredLoanCosts, config.coa.roles.loanServicingFees, config.coa.roles.loanGuaranteeFees]) need('loan sales and programs', code);

  // Approvals (07 §13): a product added from Lending may wait for one, and for no other kind of gate yet.
  const { programs, sales } = config;
  // A catalog may hold fewer products than these files name (a test's, or an older game's): what names a product it lacks is left out.
  const productAt = (id: string): number => config.loanProducts.findIndex((p) => p.id === id);
  const loanApproval = Int32Array.from(config.loanProducts, (p) => {
    const gates = p.gates ?? [];
    if (p.offered.through !== 'lending' || gates.length !== 1 || gates[0]?.kind !== 'approval') return -1;
    const at = programs.approvals.findIndex((approval) => approval.id === gates[0]?.value);
    if (at < 0) throw new RangeError(`loan product ${p.id}: credit/programs.json has no approval "${gates[0]?.value}"`);
    return at;
  });
  for (const line of [programs.approval.line, programs.partners.line]) {
    if (!config.opex.lines.some((entry) => entry.id === line)) throw new RangeError(`credit/programs.json: "${line}" is not an expense line`);
  }
  if (!config.opex.lines.some((entry) => entry.id === config.workouts.programCostLine)) throw new RangeError(`credit/workouts.json: "${config.workouts.programCostLine}" is not an expense line`);
  if (!config.opex.lines.some((entry) => entry.id === config.capital.cblr.reportingSaving.line)) throw new RangeError(`regulation/capital.json: "${config.capital.cblr.reportingSaving.line}" is not an expense line`);
  if (!config.opex.lines.some((entry) => entry.id === config.staffing.line)) throw new RangeError(`costs/staffing.json: "${config.staffing.line}" is not an expense line`);
  for (const collateral of config.staffing.commission.collateral) if (!config.loanProducts.some((p) => p.collateral === collateral)) throw new RangeError(`costs/staffing.json: no loan product is lent against ${collateral}`);
  // Guarantees: what the agency charges, and the most a loan may charge, over the sizes the product's loans come in.
  const loanGuaranteeFee = new Float64Array(config.loanProducts.length);
  const loanGuaranteeUpfront = new Float64Array(config.loanProducts.length);
  const loanSpreadCap = new Float64Array(config.loanProducts.length).fill(Number.POSITIVE_INFINITY);
  for (const [id, terms] of Object.entries(programs.guarantees)) {
    const p = productAt(id);
    const product = config.loanProducts[p];
    if (!product) continue;
    if (!product.guarantee) throw new RangeError(`credit/programs.json: ${id} has the fees of a guarantee, and the product carries none`);
    // The share of the product's lending, by dollars, in loans of each band of size: sizes are lognormal, and so are the dollars in them.
    const size = config.material.sizes[id];
    const dollarsUpTo = (limit: number | null) => (limit === null ? 1 : size ? (size.sigma > 0 ? normalCdf((log(limit / size.median) - size.sigma * size.sigma) / size.sigma) : limit >= size.median ? 1 : 0) : 0);
    const across = <T extends { readonly upTo: number | null }>(bands: readonly T[], value: (band: T) => number) => bands.reduce((sum, band, i) => sum + (dollarsUpTo(band.upTo) - (i > 0 ? dollarsUpTo(bands[i - 1]?.upTo ?? null) : 0)) * value(band), 0);
    loanGuaranteeUpfront[p] = across(terms.upfrontFee, (band) => band.share) * product.guarantee.share;
    loanGuaranteeFee[p] = terms.annualFee * product.guarantee.share;
    if (terms.spreadCap) loanSpreadCap[p] = across(terms.spreadCap, (band) => band.spread);
  }
  // Mortgages made for sale are pools at a fixed rate: none of them is lent one loan at a time.
  const loanSale = config.loanProducts.map((p) => {
    const terms = sales.mortgage.products[p.id] ?? null;
    if (terms && (p.rate.type !== 'fixed' || config.material.sizes[p.id] !== undefined)) throw new RangeError(`credit/sales.json: ${p.id} cannot be made for sale: it is not a fixed-rate loan lent as a pool`);
    if (terms && terms.tiers > tierCount) throw new RangeError(`credit/sales.json: ${p.id} is sold in ${terms.tiers} credit tiers, and there are ${tierCount}`);
    return terms;
  });
  const partnerProduct = programs.partners.types.map((type) => productAt(type.product));
  const participationProduct = programs.participations.kinds.map((kind) => {
    const p = productAt(kind.product);
    if (p >= 0 && config.loanProducts[p]?.offered.through !== 'purchase') throw new RangeError(`credit/programs.json: ${kind.product} is not a product whose loans are bought`);
    return p;
  });
  // Policies (26 §2): each stance's program and way of selling for every product, and the rules a department head follows.
  const { policies } = config;
  const noProgram = Math.max(0, config.workouts.programs.findIndex((entry) => entry.id === config.workouts.defaultProgram));
  const usualWay = Math.max(0, config.workouts.dispositions.findIndex((entry) => entry.id === config.workouts.defaultDisposition));
  const programApplies = config.workouts.programs.map((program) => config.loanProducts.map((p) => program.families === undefined || program.families.includes(p.family)));
  const dispositionApplies = config.workouts.dispositions.map((entry) => loanProperty.map((property) => property !== null && (!entry.lease || property.rentPerYear > 0)));
  const named = <T extends { readonly id: string }>(list: readonly T[], id: string, what: string): number => {
    const at = list.findIndex((entry) => entry.id === id);
    if (at < 0) throw new RangeError(`player/policies.json: there is no ${what} "${id}"`);
    return at;
  };
  for (const appetite of policies.lending.appetites) {
    if (appetite.tierLimits.length !== tierCount) throw new RangeError(`player/policies.json: the ${appetite.id} appetite limits ${appetite.tierLimits.length} credit tiers, and there are ${tierCount}`);
  }
  const grades = tierCount + config.material.rating.criticized.length;
  /** A grade counted from the first criticized one, as a position among all grades; -1 for never. */
  const gradeFrom = (from: number | null): number => {
    if (from === null) return -1;
    if (from >= config.material.rating.criticized.length || tierCount + from < 0) throw new RangeError(`player/policies.json: there is no grade ${from} from the first criticized one`);
    return tierCount + from;
  };
  const ruleOf = (rule: { readonly watchFrom: number | null; readonly secureFrom: number | null; readonly exitFrom: number | null }) => ({ watchAt: gradeFrom(rule.watchFrom), secureAt: gradeFrom(rule.secureFrom), exitAt: gradeFrom(rule.exitFrom) });
  const policy: PolicyTables = {
    appetite: named(policies.lending.appetites, policies.lending.houseAppetite, 'appetite'),
    stance: named(policies.creditAdministration.stances, policies.creditAdministration.houseStance, 'stance'),
    stancePrograms: policies.creditAdministration.stances.map((stance) => {
      const wanted = stance.programs.map((id) => named(config.workouts.programs, id, 'modification program'));
      return config.loanProducts.map((_, p) => wanted.find((k) => programApplies[k]?.[p]) ?? noProgram);
    }),
    stanceDisposition: policies.creditAdministration.stances.map((stance) => {
      const wanted = named(config.workouts.dispositions, stance.disposition, 'way of disposing of property');
      return config.loanProducts.map((_, p) => (dispositionApplies[wanted]?.[p] ? wanted : usualWay));
    }),
    grades,
    material: {
      house: { program: named(config.material.review.programs, policies.materialLoans.house.program, 'review program'), houseLimitShare: policies.materialLoans.house.houseLimitShare, participate: policies.materialLoans.house.participate },
      houseRule: ruleOf(policies.materialLoans.house),
    },
    allowanceRule: named(policies.allowance.rules, policies.allowance.houseRule, 'allowance rule'),
    posture: named(policies.depositPricing.postures, policies.depositPricing.housePosture, 'deposit posture'),
  };
  // What the treasury's rules write must be something the bank could have set by hand.
  if (policies.depositPricing.newMoney.months > config.depositBehavior.promotion.mostMonths) throw new RangeError('player/policies.json: new money keeps its rate longer than a promotion may run');
  for (const swap of ['payFixedSwap', 'receiveFixedSwap'] as const) {
    const terms = config.hedges.instruments[swap];
    if (policies.rateRisk.house.swapMonths < terms.shortestMonths || policies.rateRisk.house.swapMonths > terms.longestMonths) throw new RangeError(`player/policies.json: the house writes swaps of ${policies.rateRisk.house.swapMonths} months, and a ${swap} runs ${terms.shortestMonths} to ${terms.longestMonths}`);
  }
  const loanMixRate = Float64Array.from(config.loanProducts, (p) => {
    const category = loanMixCategory(config.assessments, p.callReport.rcLine);
    return category === null ? 0 : config.assessments.loanMix.rates[category];
  });
  const thresholds = thresholdLines(config.thresholds, config.cra.sizes, config.opex.lines.map((line) => line.id));
  return {
    loanMixRate,
    thresholds,
    config,
    chart,
    roles: config.coa.roles,
    loanProperty,
    programApplies,
    // A property is let only where its kind brings rent.
    dispositionApplies,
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
        const to = term.appliesTo;
        // Repaid by level payments from the day it is made: no line, nothing drawn over months, no interest-only years.
        const amortizing = p.credit.line === undefined && p.credit.draw === undefined && (p.term.ioMonths ?? 0) === 0;
        const prepays = p.prepayment.model === 'constantCpr' && p.prepayment.response !== undefined;
        const own = p.offered.through === 'lending' || p.offered.through === 'business';
        const applies =
          (to.tiers === undefined || to.tiers === p.credit.tiers) &&
          (to.secured === undefined || to.secured === (index !== null)) &&
          (to.realProperty === undefined || to.realProperty === realProperty) &&
          (to.families === undefined || to.families.includes(p.family)) &&
          (to.rateTypes === undefined || to.rateTypes.includes(p.rate.type)) &&
          (to.amortizing === undefined || to.amortizing === amortizing) &&
          (to.prepays === undefined || to.prepays === prepays) &&
          (to.own === undefined || to.own === own);
        // A balloon still comes due before the shortest schedule a term allows has run out; and a share at a floating rate, and a floor, are of the kinds of rate they are written for.
        if (applies) {
          for (const option of term.options) {
            if (option.termScale !== undefined && p.term.balloon && Math.round(p.term.amortMonths * option.termScale) <= p.term.months) throw new RangeError(`credit/funnel.json: the ${option.id} ${term.id} would have ${p.id} repaid before its balloon comes due`);
            if ((option.floatingShare ?? 0) > 0 && (p.rate.type === 'floating' || p.rate.type === 'hybrid')) throw new RangeError(`credit/funnel.json: ${term.id} lends ${p.id} at a floating rate, and its rate already adjusts`);
            if (option.floorUnderStart !== undefined && p.rate.type !== 'floating') throw new RangeError(`credit/funnel.json: ${term.id} sets a floor under ${p.id}, whose rate does not float`);
            if ((option.penalty ?? 0) > 0 && !prepays) throw new RangeError(`credit/funnel.json: ${term.id} puts a prepayment penalty on ${p.id}, whose prepayment does not answer to rates`);
          }
        }
        return applies;
      }),
      standard: term.options.findIndex((option) => option.id === term.default),
    })),
    loanFloatingIndex: config.funnel.floatingIndex,
    pipelineDue: longest + 1,
    pipelineSlots: longest + 1 + config.funnel.pipeline.patienceMonths,
    tiers: config.tiers.labels.length,
    loans: config.loanProducts,
    // Loans to community development funds are no product of the bank's, and loans all the same.
    loanLeaves: [...new Set([...config.loanProducts.map(p => p.ledger.balance), config.community.accounts.loans].map(code => leafOf(chart,code)))],
    depositLeaves: [...new Set(config.depositProducts.filter(p=>p.id!=="commercial_sweep").map(p => leafOf(chart,p.ledger.balance)))],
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
    // Past due, a loan weighs more where the rule's weight is above its own; a guaranteed part keeps the guarantor's.
    loanPastDueWeight: Float64Array.from(config.loanProducts, (p) => {
      const late = Math.max(p.riskWeight, p.family === 'residential' ? config.capital.riskWeights.pastDueResidential : config.capital.riskWeights.pastDue);
      return p.guarantee ? p.guarantee.share * p.guarantee.riskWeight + (1 - p.guarantee.share) * late : late;
    }),
    loanCommitmentConversion: Float64Array.from(config.loanProducts, (p) => config.capital.commitments.conversionByProduct[p.id] ?? config.capital.commitments.defaultConversion),
    // A product with a gate waits for it: an approval can be applied for (`loanApproval`), and no other kind of gate can be met yet.
    loanOfferable: config.loanProducts.map((p) => p.offered.through === 'lending' && (p.gates ?? []).length === 0),
    loanApproval,
    loanSale,
    loanCommission: Float64Array.from(config.loanProducts, (p) => (config.staffing.commission.collateral.includes(p.collateral) ? config.staffing.commission.rate : 0)),
    loanGuaranteeFee,
    loanGuaranteeUpfront,
    loanSpreadCap,
    partnerProduct,
    participationProduct,
    policy,
    deposits: config.depositProducts,
    depositSegments,
    marketSegments,
    uninsuredShare,
    depositServes,
    depositSplit,
    depositKinds,
    depositKindOf: Int32Array.from(config.depositProducts, (p) => depositKinds.indexOf(p.type)),
    segmentLines,
    depositKindBeta,
    depositTiers,
    depositTierAt,
    depositTierShare,
    depositSpecial,
    exceptionMatched: Float64Array.from(depositSegments, (segment) => behavior.exception.matched[segment.id] ?? 0),
    // The special is offered by setting one, not by adding a product.
    depositOfferable: config.depositProducts.map((p) => p.offered.through === 'deposits' && !p.special),
    depositOpening,
    feeFamilyOf,
    cardsPerAccount,
    depositChecking: Uint8Array.from(config.depositProducts, (p) => (p.source === 'customers' && fees.checkingKinds.includes(p.type) ? 1 : 0)),
    feeMarket: fees.presets.findIndex((preset) => preset.id === fees.market),
    checkingNib: Float64Array.from(depositSegments, (_, s) => {
      const nib = segmentLines[s * depositKinds.length + depositKinds.indexOf('nib')] ?? 0;
      const paying = segmentLines[s * depositKinds.length + depositKinds.indexOf('ib_transaction')] ?? 0;
      return nib + paying > 0 ? nib / (nib + paying) : 0;
    }),
    depositFunding: config.depositProducts.map((p) => p.offered.through === 'funding'),
    depositCollateral: Float64Array.from(config.depositProducts, (p) => p.collateralRequired ?? 0),
    certificates,
    publicFunds,
    reciprocal,
    wholesaleSegment,
    reciprocalFrom,
    timeDeposits,
    ladderOf,
    securities: config.securities.classes,
    securityPool,
    securitySector: Int32Array.from(config.securities.classes, (c) => SECURITY_SECTORS.indexOf(c.sector)),
    securityAllowed: config.securities.classes.map((c) => config.investment.limits.allowed.includes(c.id)),
    investmentLimits: 1 + SECURITY_SECTORS.length + config.securities.classes.length,
    securityLendable: SECURED_LENDERS.map((lender) => byClass(borrowing.collateral.securities[lender], true)),
    loanLender: Int32Array.from(loanPledge, (pledge) => LOAN_LENDERS.indexOf(pledge.lender)),
    loanLendable: Float64Array.from(loanPledge, (pledge) => pledge.lendable),
    brokeredCertificate: certificates.findIndex((entry) => config.depositProducts[entry.product]?.source === 'brokered'),
    billClass,
    securityLiquid: byClass(liquidity.coverage.liquidAssets, true),
    securityRequiredFunding: byClass(liquidity.coverage.requiredFunding.securities, false),
    // The kinds of depositor with the largest accounts, whatever they hold.
    concentrationSegments: depositSegments.map((segment, s) => ({ s, size: segment.averageBalance })).sort((a, b) => b.size - a.size || a.s - b.s).slice(0, liquidity.concentrationSegments).map((entry) => entry.s),
    macro: macroModel,
    credit: buildCreditModel(config.credit, config.loanProducts, config.tiers, vintageAges(config.cohorts.playerVintageQuarters), config.macro.commercialRealEstate.types.map((type) => type.id)),
    models: { consumer: offered('consumer'), commercial: offered('commercial') },
  };
}
