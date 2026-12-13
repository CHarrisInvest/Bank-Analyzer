import { z } from 'zod';
import raw from '../data/credit/funnel.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
import { BENCHMARKS, LOAN_FAMILIES } from './products';

const TIERS = 5;
const share = z.number().min(0).max(1);
const perFamily = <T extends z.ZodType>(item: T) => z.strictObject(Object.fromEntries(LOAN_FAMILIES.map((family) => [family, item])) as Record<(typeof LOAN_FAMILIES)[number], T>);
const multiple = z.number().positive().max(5);
const id = z.string().regex(/^[a-z][A-Za-z0-9]*$/);

/** One choice of a term: what it multiplies, against the term's default. */
const termOption = z.strictObject({
  id,
  label: z.string().min(1),
  /** Applications the bank draws: easier terms bring more borrowers to the door. */
  demand: multiple,
  /** The share of applicants approved, in every tier. */
  approval: multiple,
  /** The odds that a loan made on the term defaults, and what a default loses. */
  pd: multiple,
  lgd: multiple,
  /**
   * What the choice does to the loan itself, where it does anything (07 §3.3; 09 §4): the months
   * its payments are worked out over, as a multiple of the product's; a floor on a floating rate,
   * this far under the rate the loan is approved at; the share of what is lent that is lent at a
   * floating rate; and how much of a prepayment penalty (`credit/prepayment.json`) it carries, from none to all.
   */
  termScale: z.number().min(0.25).max(3).optional(),
  floorUnderStart: z.number().min(0).max(0.1).optional(),
  floatingShare: share.optional(),
  penalty: share.optional(),
  /** A deposit relationship the borrower must keep (07 §3.3; 5.7.13): what it brings to its checking account, as a share of what it borrows. */
  depositShare: share.optional(),
});
const unchanged = (option: z.infer<typeof termOption>) => option.demand === 1 && option.approval === 1 && option.pd === 1 && option.lgd === 1 && (option.termScale ?? 1) === 1 && option.floorUnderStart === undefined && (option.floatingShare ?? 0) === 0 && (option.penalty ?? 0) === 0 && (option.depositShare ?? 0) === 0;

/** A term of the term sheet (07_lending_and_credit.md §3.3): a setting the player chooses for a product, and what each choice does. */
const term = z
  .strictObject({
    id,
    label: z.string().min(1),
    /** One sentence on what the term is. */
    what: z.string().min(1),
    /**
     * The products it is a term of: every product when empty; `secured` for those whose
     * collateral's value is followed, `realProperty` for those on land and buildings, `tiers` for
     * consumer or commercial credit, `families` for kinds of loan, `rateTypes` for how the
     * product's rate is set, `amortizing` for loans repaid by level payments from the start (no
     * line, no draws, no interest-only years), `prepays` for those whose prepayment answers to
     * rates, and `own` for products the bank itself lends (not a partner's, nor bought).
     */
    appliesTo: z.strictObject({
      secured: z.boolean().optional(),
      realProperty: z.boolean().optional(),
      tiers: z.enum(['consumer', 'commercial']).optional(),
      families: z.array(z.enum(LOAN_FAMILIES)).min(1).optional(),
      rateTypes: z.array(z.enum(['fixed', 'floating', 'hybrid', 'reset'])).min(1).optional(),
      amortizing: z.boolean().optional(),
      prepays: z.boolean().optional(),
      own: z.boolean().optional(),
    }),
    default: id,
    options: z.array(termOption).min(2),
  })
  .refine((t) => t.options.some((option) => option.id === t.default), 'the default must be one of the options')
  .refine((t) => {
    const standard = t.options.find((option) => option.id === t.default);
    return standard !== undefined && unchanged(standard);
  }, 'the default option must change nothing');

/**
 * The origination funnel (07_lending_and_credit.md §3-§4): how applications become approvals
 * and approvals loans, how long a loan takes to close, how many an office can close, and the
 * terms a bank can vary beyond its two dials.
 */
export const funnelConfigSchema = versioned(1, {
  /** Of approved loans, the share that closes with a lender whose rate is the market's; and the most that closes however quick the lender (its loan origination system and automated underwriting, `costs/technology.json`). */
  pullThrough: share,
  mostPullThrough: share,
  /**
   * How applicants weaken in a downturn (appendix B §3.2): the economy's applicant shift is the
   * share of applicants that moves; `from` says which tiers it leaves and `to` which it joins.
   */
  applicantShift: z
    .strictObject({ from: z.array(share).length(TIERS), to: z.array(share).length(TIERS) })
    .refine((s) => Math.abs(s.from.reduce((a, b) => a + b, 0) - 1) < 1e-9 && Math.abs(s.to.reduce((a, b) => a + b, 0) - 1) < 1e-9, 'each of from and to must add to 1'),
  /** When lenders everywhere tighten, a given standard approves fewer: approvals fall by `effect` times the net share of lenders tightening, read from the economy's series for the kind of loan. */
  tightening: z.strictObject({ effect: z.number().min(0).max(2), series: perFamily(z.string().min(1)) }),
  /** Months from approval to closing, by kind of loan. */
  closingMonths: perFamily(z.number().int().min(0).max(6)),
  /** A loan the bank cannot close when it is due waits: for at most `patienceMonths`, with this share of those waiting going elsewhere each month. */
  pipeline: z.strictObject({ patienceMonths: z.number().int().min(0).max(12), falloutPerMonth: share }),
  /** Dollars of loans one office closes in a month, by kind of office and of loan. */
  terms: z.array(term).refine((terms) => new Set(terms.map((t) => t.id)).size === terms.length, 'term ids must be unique'),
  /** The index the floating part of a loan follows, where a term has a product that comes at a fixed rate lent at a floating one: it starts as far under the fixed rate as the index is under the product's benchmark, and moves with the index month by month. */
  floatingIndex: z.enum(BENCHMARKS),
  /** Where the figures of the terms come from. */
  termsSource: z.string().min(1),
  /** What the expected return beside each product is reckoned with. */
  returns: z.strictObject({ capitalShareOfRiskWeightedAssets: z.number().positive().max(1), servicingCost: perFamily(z.number().min(0).max(0.1)), source: z.string().min(1) }),
});
export type FunnelConfig = z.infer<typeof funnelConfigSchema>;
export type LoanTerm = FunnelConfig['terms'][number];

export const funnelConfig: FunnelConfig = parseConfig('credit/funnel.json', funnelConfigSchema, raw);
