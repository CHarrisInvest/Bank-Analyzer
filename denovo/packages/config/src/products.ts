import { z } from 'zod';
import { LINE_KINDS } from './credit';
import autoDirectLoan from '../data/products/loans/auto_direct.json' with { type: 'json' };
import ciTermLoan from '../data/products/loans/ci_term.json' with { type: 'json' };
import res1stFixed30Loan from '../data/products/loans/res_1st_fixed30.json' with { type: 'json' };
import res1stFixed15Loan from '../data/products/loans/res_1st_fixed15.json' with { type: 'json' };
import res1stArmLoan from '../data/products/loans/res_1st_arm.json' with { type: 'json' };
import resJumboLoan from '../data/products/loans/res_jumbo.json' with { type: 'json' };
import helocLoan from '../data/products/loans/heloc.json' with { type: 'json' };
import homeEquityClosedLoan from '../data/products/loans/home_equity_closed.json' with { type: 'json' };
import construction1to4Loan from '../data/products/loans/construction_1to4.json' with { type: 'json' };
import landDevelopmentLoan from '../data/products/loans/land_development.json' with { type: 'json' };
import multifamilyLoan from '../data/products/loans/multifamily.json' with { type: 'json' };
import creOwnerOccLoan from '../data/products/loans/cre_owner_occ.json' with { type: 'json' };
import sba504FirstLoan from '../data/products/loans/sba_504_first.json' with { type: 'json' };
import creNonownerOfficeLoan from '../data/products/loans/cre_nonowner_office.json' with { type: 'json' };
import creNonownerRetailLoan from '../data/products/loans/cre_nonowner_retail.json' with { type: 'json' };
import creNonownerIndustrialLoan from '../data/products/loans/cre_nonowner_industrial.json' with { type: 'json' };
import creNonownerHotelLoan from '../data/products/loans/cre_nonowner_hotel.json' with { type: 'json' };
import creNonownerOtherLoan from '../data/products/loans/cre_nonowner_other.json' with { type: 'json' };
import farmlandLoan from '../data/products/loans/farmland.json' with { type: 'json' };
import agProductionLoan from '../data/products/loans/ag_production.json' with { type: 'json' };
import ciLineLoan from '../data/products/loans/ci_line.json' with { type: 'json' };
import sba7aLoan from '../data/products/loans/sba_7a.json' with { type: 'json' };
import ablLoan from '../data/products/loans/abl.json' with { type: 'json' };
import creditCardBusinessLoan from '../data/products/loans/credit_card_business.json' with { type: 'json' };
import autoIndirectLoan from '../data/products/loans/auto_indirect.json' with { type: 'json' };
import personalInstallmentLoan from '../data/products/loans/personal_installment.json' with { type: 'json' };
import studentPrivateLoan from '../data/products/loans/student_private.json' with { type: 'json' };
import creditCardConsumerLoan from '../data/products/loans/credit_card_consumer.json' with { type: 'json' };
import municipalLoansLoan from '../data/products/loans/municipal_loans.json' with { type: 'json' };
import equipmentLeaseLoan from '../data/products/loans/equipment_lease.json' with { type: 'json' };
import securitiesBasedLoan from '../data/products/loans/securities_based.json' with { type: 'json' };
import ndfiWarehouseLoan from '../data/products/loans/ndfi_warehouse.json' with { type: 'json' };
import ndfiFundFinanceLoan from '../data/products/loans/ndfi_fund_finance.json' with { type: 'json' };
import loansToDepositoriesLoan from '../data/products/loans/loans_to_depositories.json' with { type: 'json' };
import resFhaVaLoan from '../data/products/loans/res_fha_va.json' with { type: 'json' };
import usdaBiLoan from '../data/products/loans/usda_bi.json' with { type: 'json' };
import fsaFarmLoan from '../data/products/loans/fsa_farm.json' with { type: 'json' };
import participationPurchasedCiLoan from '../data/products/loans/participation_purchased_ci.json' with { type: 'json' };
import participationPurchasedCreLoan from '../data/products/loans/participation_purchased_cre.json' with { type: 'json' };
import cd3 from '../data/products/deposits/cd_3m.json' with { type: 'json' };
import cd6 from '../data/products/deposits/cd_6m.json' with { type: 'json' };
import cd12 from '../data/products/deposits/cd_12m.json' with { type: 'json' };
import cd18 from '../data/products/deposits/cd_18m.json' with { type: 'json' };
import cd24 from '../data/products/deposits/cd_24m.json' with { type: 'json' };
import cd36 from '../data/products/deposits/cd_36m.json' with { type: 'json' };
import cd60 from '../data/products/deposits/cd_60m.json' with { type: 'json' };
import checkingInterest from '../data/products/deposits/checking_interest.json' with { type: 'json' };
import ddaBusiness from '../data/products/deposits/dda_business.json' with { type: 'json' };
import ddaConsumer from '../data/products/deposits/dda_consumer.json' with { type: 'json' };
import mmda from '../data/products/deposits/mmda.json' with { type: 'json' };
import savings from '../data/products/deposits/savings.json' with { type: 'json' };
import businessInterestChecking from '../data/products/deposits/business_interest_checking.json' with { type: 'json' };
import iraSavings from '../data/products/deposits/ira_savings.json' with { type: 'json' };
import iraCd from '../data/products/deposits/ira_cd.json' with { type: 'json' };
import publicFunds from '../data/products/deposits/public_funds.json' with { type: 'json' };
import brokeredCd from '../data/products/deposits/brokered_cd.json' with { type: 'json' };
import listingServiceCd from '../data/products/deposits/listing_service_cd.json' with { type: 'json' };
import reciprocal from '../data/products/deposits/reciprocal.json' with { type: 'json' };
import hsa from '../data/products/deposits/hsa.json' with { type: 'json' };
import commercialSweep from '../data/products/deposits/commercial_sweep.json' with { type: 'json' };
import escrow from '../data/products/deposits/escrow.json' with { type: 'json' };
import sweepBrokerage from '../data/products/deposits/sweep_brokerage.json' with { type: 'json' };
import baasProgram from '../data/products/deposits/baas_program.json' with { type: 'json' };
import correspondentDueTo from '../data/products/deposits/correspondent_due_to.json' with { type: 'json' };
import cdSpecial from '../data/products/deposits/cd_special.json' with { type: 'json' };
import securitiesRaw from '../data/products/securities.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

/** Decimal annual rate. */
const rate = z.number().min(-0.05).max(1);
const productId = z.string().regex(/^[a-z][a-z0-9_]*$/, 'expected a lower-case id such as "auto_direct"');
const accountCode = z.string().regex(/^\d{1,6}$/);

/** Market rates a product can be priced from. `ustNm`/`ustNy` is the Treasury curve at that maturity. */
export const BENCHMARKS = ['fedFunds', 'iorb', 'sofr', 'prime', 'mortgage30y', 'ust3m', 'ust6m', 'ust1y', 'ust2y', 'ust3y', 'ust5y', 'ust7y', 'ust10y', 'ust30y'] as const;
export type BenchmarkId = (typeof BENCHMARKS)[number];

export const SEGMENTS = ['consumer', 'smallBusiness', 'commercial', 'wealth', 'municipal'] as const;
export const LOAN_FAMILIES = ['residential', 'consumer', 'commercial', 'cre', 'ag', 'specialty'] as const;
export type LoanFamily = (typeof LOAN_FAMILIES)[number];
/** Kinds of legal gate (appendix A §2). */
export const GATE_KINDS = ['structure', 'charterPower', 'license', 'approval', 'capitalCategory', 'camels', 'cra', 'date'] as const;

const MONTHS_PER_QUARTER = 3;
/** Months that are a whole number of quarters: the bank's loans are kept by the quarter they were made in. */
const wholeQuarters = (max: number) => z.number().int().min(MONTHS_PER_QUARTER).max(max).refine((months) => months % MONTHS_PER_QUARTER === 0, 'must be a whole number of quarters');

/**
 * A loan product (appendix A §2; 07_lending_and_credit.md §1). Fields the engine does not use
 * yet (channels, capacity, gates, PD and LGD model references, seasoning curve) are added with
 * the systems that read them.
 */
export const loanProductSchema = versioned(1, {
  id: productId,
  name: z.string().min(1),
  /** One plain sentence on what the product is, shown where the player decides whether to offer it. */
  description: z.string().min(1),
  family: z.enum(LOAN_FAMILIES),
  callReport: z.strictObject({ rcLine: z.string().min(1), y9cLine: z.string().min(1), mdrm: z.array(z.string()).optional() }),
  /** Ledger accounts the product's balance and interest post to. */
  ledger: z.strictObject({ balance: accountCode, interestIncome: accountCode }),
  /**
   * Market-median pricing for the middle credit tier: benchmark + spread. A `fixed` rate holds
   * for the loan's life and a `floating` one follows the benchmark month by month, no lower than
   * the floor. A `reset` rate is fixed for `fixedMonths` at a time and then set again at the
   * benchmark plus the loan's own spread. A `hybrid` is fixed for `fixedMonths` and then
   * `adjusts`: to another index plus a margin, every so many months, within its caps.
   */
  rate: z.strictObject({
    type: z.enum(['fixed', 'floating', 'hybrid', 'reset']),
    benchmark: z.enum(BENCHMARKS),
    spread: rate,
    floor: rate.optional(),
    fixedMonths: wholeQuarters(240).optional(),
    adjusts: z
      .strictObject({
        benchmark: z.enum(BENCHMARKS),
        /** Over the index, for the middle credit tier. */
        margin: rate,
        everyMonths: wholeQuarters(60),
        /** The most the rate may move at one adjustment, and the most it may ever stand above the rate the loan was made at. */
        caps: z.strictObject({ periodic: rate, lifetime: rate }).optional(),
      })
      .optional(),
  }),
  /**
   * `months` to maturity and `amortMonths` the payments are worked out over. A `balloon` loan
   * matures before it has amortized: what is left comes due, and `refinancedShare` of it is
   * refinanced with the bank at the rate it then quotes. For `ioMonths` from the start a loan
   * pays interest only.
   */
  term: z.strictObject({
    months: z.number().int().min(1).max(480),
    amortMonths: z.number().int().min(1).max(480),
    ioMonths: z.number().int().min(0).max(480).refine((months) => months % MONTHS_PER_QUARTER === 0, 'must be a whole number of quarters').optional(),
    balloon: z.boolean(),
    refinancedShare: z.number().min(0).max(1).optional(),
  }),
  /** Upfront fee as a share of the amount lent. */
  fees: z.strictObject({ upfront: z.number().min(0).max(0.1) }),
  collateral: z.string().min(1),
  riskWeight: z.number().min(0).max(12.5),
  /** A government guarantee: the share of each loan it covers, and the risk weight of that share. */
  guarantee: z.strictObject({ share: z.number().positive().max(1), riskWeight: z.number().min(0).max(12.5) }).optional(),
  prepayment: z.discriminatedUnion('model', [
    /** A fixed share of the balance prepays each month. */
    z.strictObject({ model: z.literal('constantSmm'), smm: z.number().min(0).max(0.5) }),
    /** A fixed annual conditional prepayment rate. */
    /** `response` names how the pace answers to rates, the loan's age and the housing market (credit/prepayment.json); without one it is the same every month. */
    z.strictObject({ model: z.literal('constantCpr'), cpr: z.number().min(0).max(0.99), response: z.string().min(1).optional() }),
  ]),
  credit: z.strictObject({
    tiers: z.enum(['consumer', 'commercial']),
    /**
     * Yearly net charge-offs of the product's loans as a bank of ordinary standards books them,
     * over the whole cycle and at the worst of a severe recession (appendix B §2). The
     * calibration holds the product to both.
     */
    ttcNco: z.number().min(0).max(0.5),
    severeNco: z.number().min(0).max(0.5),
    /** Share of what is owed that a default loses in ordinary times. */
    lgd: z.number().min(0).max(1),
    /** The models of `credit/pd-lgd.json` the product follows: what its defaults answer to, and what a default loses. */
    pdModel: z.string().min(1),
    lgdModel: z.string().min(1),
    /** How its loans fall behind, cure and are charged off: a model of `credit/pd-lgd.json`. */
    delinquencyModel: z.string().min(1),
    /**
     * Fitted by `pnpm sim:calibrate --layer credit`: what is added to the logit of the default
     * probability so that losses over the cycle come to `ttcNco`, and how sharply the product
     * answers to its model's drivers so that the worst of a severe recession comes to `severeNco`.
     */
    cycle: z.strictObject({ offset: z.number().min(-5).max(5), scale: z.number().min(0).max(5) }),
    /** For a line of credit: its kind, and the share of the line that is drawn in ordinary times. */
    line: z.strictObject({ kind: z.enum(LINE_KINDS), utilization: z.number().positive().max(1) }).optional(),
    /** A commitment drawn in equal parts over so many months from the day it closes, as a construction loan is (appendix B §2). Not for a line. */
    draw: z.strictObject({ months: z.number().int().min(2).max(60) }).optional(),
  }),
  segment: z.enum(SEGMENTS),
  /**
   * How a bank comes to offer the product: by deciding to, in Lending; with a business line it
   * has opened (12_business_lines.md); through a partner program that sends the loans
   * (07_lending_and_credit.md §14); or by buying its loans from the banks that made them (§15).
   * `name` is how the business, the partner or the market is named to the player.
   */
  offered: z.discriminatedUnion('through', [
    z.strictObject({ through: z.literal('lending') }),
    z.strictObject({ through: z.literal('business'), business: productId, name: z.string().min(1) }),
    z.strictObject({ through: z.literal('program'), name: z.string().min(1) }),
    z.strictObject({ through: z.literal('purchase'), name: z.string().min(1) }),
  ]),
  /** Legal requirements the bank must meet before it may offer the product (appendix A §2); `message` is shown while one is unmet. */
  gates: z.array(z.strictObject({ kind: z.enum(GATE_KINDS), value: z.string().min(1), message: z.string().min(1) })).optional(),
  /**
   * Of the borrowers in the product's loan market, the share who want this product from a bank
   * that offers every product of the market. Left out for a product that lends in no county
   * market.
   */
  marketShare: z.number().positive().max(1).optional(),
  /**
   * The loan market the product lends in, by the market's id, for a product the market data does
   * not list among a market's products: one added to the catalog since that data was built.
   */
  market: z.string().regex(/^[a-z][A-Za-z0-9]*$/).optional(),
}).superRefine((p, ctx) => {
  const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
  const resets = p.rate.type === 'reset' || p.rate.type === 'hybrid';
  if (resets !== (p.rate.fixedMonths !== undefined)) issue(['rate', 'fixedMonths'], 'reset and hybrid rates, and only they, say how long the rate is fixed for');
  if ((p.rate.type === 'hybrid') !== (p.rate.adjusts !== undefined)) issue(['rate', 'adjusts'], 'hybrid rates, and only they, say what the rate adjusts to');
  if (p.term.balloon !== (p.term.refinancedShare !== undefined)) issue(['term', 'refinancedShare'], 'balloon loans, and only they, say what share is refinanced with the bank');
  if (p.term.balloon && !(p.term.months < p.term.amortMonths)) issue(['term', 'months'], 'a balloon loan matures before it has amortized');
  if (p.term.balloon && p.term.months % MONTHS_PER_QUARTER !== 0) issue(['term', 'months'], 'a balloon loan matures a whole number of quarters after it is made');
  if (!p.term.balloon && p.term.months !== p.term.amortMonths && (p.term.ioMonths ?? 0) === 0) issue(['term', 'amortMonths'], 'a loan that is no balloon and has no interest-only years amortizes over its term');
  if ((p.term.ioMonths ?? 0) > p.term.months) issue(['term', 'ioMonths'], 'the interest-only years cannot outlast the loan');
  if (p.market !== undefined && p.marketShare === undefined) issue(['marketShare'], 'a product that names its loan market says what share of the market’s borrowers want it');
});
export type LoanProduct = z.infer<typeof loanProductSchema>;

/** The kinds of account a deposit is kept in: what the Call Report and the county markets tell apart. */
export const DEPOSIT_TYPES = ['nib', 'ib_transaction', 'savings', 'mmda', 'time'] as const;
export type DepositType = (typeof DEPOSIT_TYPES)[number];
/**
 * Where a product's money comes from (08_deposits_funding_liquidity.md §1): the bank's own
 * customers, governments that ask for collateral, brokers, rate boards, a reciprocal network, a
 * brokerage's sweep, a partner's program, mortgage escrow, or other banks.
 */
export const DEPOSIT_SOURCES = ['customers', 'publicFunds', 'brokered', 'listing', 'reciprocal', 'sweep', 'program', 'escrow', 'correspondent'] as const;
export type DepositSource = (typeof DEPOSIT_SOURCES)[number];

/**
 * A deposit product (appendix A §2; 08_deposits_funding_liquidity.md §1). Appendix A puts
 * brokered, reciprocal, sweep and public among the types; here `type` is the kind of account
 * alone and `source` says where the money comes from, so that a brokered certificate is still a
 * certificate.
 */
export const depositProductSchema = versioned(1, {
  id: productId,
  name: z.string().min(1),
  /** One sentence for the player: what the product is and who holds it. */
  description: z.string().min(1),
  callReport: z.strictObject({ rcELine: z.string().min(1) }),
  /** Ledger accounts; a product that pays no interest has no interest expense account. */
  ledger: z.strictObject({ balance: accountCode, interestExpense: accountCode.optional() }),
  type: z.enum(DEPOSIT_TYPES),
  source: z.enum(DEPOSIT_SOURCES),
  termMonths: z.number().int().min(1).max(120).optional(),
  earlyWithdrawalPenaltyMonths: z.number().int().min(0).optional(),
  /**
   * Balance tiers the bank may pay different rates on (08 §3.1): each from its least balance,
   * dollars, to the next tier's; the first from nothing. An account is paid its tier's rate on
   * all it holds.
   */
  tiers: z
    .array(z.strictObject({ minBalance: z.number().min(0) }))
    .min(2)
    .refine((tiers) => tiers[0]?.minBalance === 0 && tiers.every((tier, t) => t === 0 || tier.minBalance > (tiers[t - 1]?.minBalance ?? 0)), 'tiers start at nothing and rise')
    .optional(),
  /** True for the certificate whose term the bank chooses when it offers it (a special): `termMonths` is then the longest it can run. */
  special: z.literal(true).optional(),
  /**
   * For deposits that must be secured (public funds): the worth of securities the bank must keep
   * pledged, as a multiple of the balance. A certificate raised in Treasury is sold for a term of
   * the bank's choosing, and its `termMonths` is the longest one can run.
   */
  collateralRequired: z.number().min(1).max(2).optional(),
  /**
   * The deposit segments (`customers/segments.json`) whose customers hold the product: a segment's
   * money comes only to the products that are for it.
   */
  segments: z.array(z.string().regex(/^[a-z][A-Za-z0-9]*$/)).min(1),
  /**
   * How a bank comes to offer the product: by deciding to, in Deposits; by raising the money
   * itself, in Treasury (brokers, rate boards, a reciprocal network, governments' bids); or with a
   * business line it has opened (12_business_lines.md), named to the player by `name`.
   */
  offered: z.discriminatedUnion('through', [
    z.strictObject({ through: z.literal('deposits') }),
    z.strictObject({ through: z.literal('funding') }),
    z.strictObject({ through: z.literal('business'), business: productId, name: z.string().min(1) }),
  ]),
}).superRefine((p, ctx) => {
  if ((p.type === 'time') !== (p.termMonths !== undefined)) ctx.addIssue({ code: 'custom', path: ['termMonths'], message: 'time deposits, and only time deposits, have a term' });
  if ((p.type === 'nib') === (p.ledger.interestExpense !== undefined)) ctx.addIssue({ code: 'custom', path: ['ledger', 'interestExpense'], message: 'every product except noninterest-bearing ones needs an interest expense account' });
  if (p.tiers && (p.type === 'time' || p.type === 'nib')) ctx.addIssue({ code: 'custom', path: ['tiers'], message: 'balance tiers are for interest-bearing accounts without a term' });
  if (p.special && p.type !== 'time') ctx.addIssue({ code: 'custom', path: ['special'], message: 'a special is a certificate' });
  if (new Set(p.segments).size !== p.segments.length) ctx.addIssue({ code: 'custom', path: ['segments'], message: 'a segment is named once' });
});
export type DepositProduct = z.infer<typeof depositProductSchema>;

/** The sectors an investment policy limits, and how a class's interest is taxed: fully, or exempt from federal tax as a bank-qualified municipal bond or as any other. */
export const SECURITY_SECTORS = ['treasury', 'agency', 'mortgage', 'municipal', 'corporate', 'assetBacked'] as const;
export type SecuritySector = (typeof SECURITY_SECTORS)[number];
export const SECURITY_TAX = ['taxable', 'exemptQualified', 'exempt'] as const;
export type SecurityTax = (typeof SECURITY_TAX)[number];

/** Securities the bank can hold (09_securities_alm_irr.md §1). */
export const securitiesConfigSchema = versioned(2, {
  ledger: z.strictObject({
    availableForSale: accountCode,
    heldToMaturity: accountCode,
    /** Fair-value adjustment of available-for-sale securities. */
    unrealized: accountCode,
    unrealizedOci: accountCode,
    realizedGains: accountCode,
    /** What securities moved to held to maturity were worth over or under their cost when they were moved, not yet amortized; and the line of other comprehensive income it is amortized through. */
    transferred: accountCode,
    transferredOci: accountCode,
    realizedGainsHeldToMaturity: accountCode,
  }),
  classes: z
    .array(
      z
        .strictObject({
          id: productId,
          name: z.string().min(1),
          sector: z.enum(SECURITY_SECTORS),
          /**
           * What a new issue yields: `ofBenchmark` of its benchmark (all of it where none is given),
           * plus a spread. The benchmark is the Treasury yield at the security's own maturity unless
           * one is named. In stressed credit markets the spread is multiplied by 1 plus `widening`
           * of what the market's own multiple adds; a spread under its benchmark does not widen.
           */
          yield: z.strictObject({ benchmark: z.enum(BENCHMARKS).optional(), ofBenchmark: z.number().positive().max(1.5).optional(), spread: z.number().min(-0.05).max(0.05), widening: z.number().min(0).max(1) }),
          minMaturityMonths: z.number().int().min(1),
          maxMaturityMonths: z.number().int().min(1).max(360),
          /**
           * A pool of loans: it pays level payments over its term and prepays at `cpr` a year at
           * rest, moved by rates as `response` of credit/prepayment.json says (not at all where
           * none is named). A class without this is a bullet: interest monthly, principal at maturity.
           */
          pool: z.strictObject({ cpr: z.number().min(0).max(0.9), response: z.string().regex(/^[a-z][A-Za-z0-9]*$/).optional() }).optional(),
          riskWeight: z.number().min(0).max(12.5),
          tax: z.enum(SECURITY_TAX),
          dayCount: z.enum(['30/360', 'actual/365']),
          interestIncome: accountCode,
        })
        .superRefine((c, ctx) => {
          if (c.minMaturityMonths > c.maxMaturityMonths) ctx.addIssue({ code: 'custom', path: ['maxMaturityMonths'], message: 'the longest maturity is no shorter than the shortest' });
          if (c.pool && c.minMaturityMonths !== c.maxMaturityMonths) ctx.addIssue({ code: 'custom', path: ['pool'], message: 'a pool is bought at its full term: its shortest and longest maturities are the same' });
          if (c.yield.spread < 0 && c.yield.widening > 0) ctx.addIssue({ code: 'custom', path: ['yield', 'widening'], message: 'a spread under its benchmark does not widen' });
        }),
    )
    .min(1)
    .refine((classes) => new Set(classes.map((c) => c.id)).size === classes.length, 'two classes share an id'),
  source: z.string().min(1),
});
export type SecuritiesConfig = z.infer<typeof securitiesConfigSchema>;

function loadAll<S extends z.ZodType>(folder: string, schema: S, files: readonly unknown[]): z.infer<S>[] {
  const parsed = files.map((raw, i) => {
    const id = typeof raw === 'object' && raw !== null && 'id' in raw ? String((raw as { id: unknown }).id) : `#${i}`;
    return parseConfig(`${folder}/${id}.json`, schema, raw);
  });
  const ids = new Set<string>();
  for (const p of parsed as { id: string }[]) {
    if (ids.has(p.id)) throw new Error(`Duplicate product id ${p.id} in ${folder}`);
    ids.add(p.id);
  }
  return parsed;
}

/**
 * The product catalog. Order is the order of the engine's product arrays, so new products are
 * added at the end of each list.
 */
export const loanProducts: LoanProduct[] = loadAll('products/loans', loanProductSchema, [
  autoDirectLoan,
  ciTermLoan,
  res1stFixed30Loan,
  res1stFixed15Loan,
  res1stArmLoan,
  resJumboLoan,
  helocLoan,
  homeEquityClosedLoan,
  construction1to4Loan,
  landDevelopmentLoan,
  multifamilyLoan,
  creOwnerOccLoan,
  sba504FirstLoan,
  creNonownerOfficeLoan,
  creNonownerRetailLoan,
  creNonownerIndustrialLoan,
  creNonownerHotelLoan,
  creNonownerOtherLoan,
  farmlandLoan,
  agProductionLoan,
  ciLineLoan,
  sba7aLoan,
  ablLoan,
  creditCardBusinessLoan,
  autoIndirectLoan,
  personalInstallmentLoan,
  studentPrivateLoan,
  creditCardConsumerLoan,
  municipalLoansLoan,
  equipmentLeaseLoan,
  securitiesBasedLoan,
  ndfiWarehouseLoan,
  ndfiFundFinanceLoan,
  loansToDepositoriesLoan,
  resFhaVaLoan,
  usdaBiLoan,
  fsaFarmLoan,
  participationPurchasedCiLoan,
  participationPurchasedCreLoan,
]);
export const depositProducts: DepositProduct[] = loadAll('products/deposits', depositProductSchema, [
  ddaConsumer,
  ddaBusiness,
  checkingInterest,
  savings,
  mmda,
  cd3,
  cd6,
  cd12,
  cd18,
  cd24,
  cd36,
  cd60,
  businessInterestChecking,
  iraSavings,
  iraCd,
  publicFunds,
  brokeredCd,
  listingServiceCd,
  reciprocal,
  hsa,
  commercialSweep,
  escrow,
  sweepBrokerage,
  baasProgram,
  correspondentDueTo,
  cdSpecial,
]);
export const securitiesConfig: SecuritiesConfig = parseConfig('products/securities.json', securitiesConfigSchema, securitiesRaw);
