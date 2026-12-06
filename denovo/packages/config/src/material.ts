import { z } from 'zod';
import raw from '../data/credit/material.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const share = z.number().min(0).max(1);
const id = z.string().regex(/^[a-z][A-Za-z0-9]*$/);
const words = z.array(z.string().min(1)).min(1);
const TIERS = 5;

/**
 * Loans kept one by one (07_lending_and_credit.md §10): which loans are large enough, how large
 * loans of each product come, how a borrower's fortunes move and what a review shows of them,
 * what the bank may do about a loan, the lending limit, and the made-up borrowers.
 */
export const materialConfigSchema = versioned(1, {
  /** A loan is kept one by one at this share of the bank's total capital, or at `dollars` if that is lower; the `most` largest at most. */
  threshold: z.strictObject({ shareOfCapital: z.number().positive().max(0.25), dollars: z.number().positive(), most: z.number().int().min(1).max(5000) }),
  /** By loan product id: loans of the product are made one at a time, their sizes lognormal about `median` dollars with `sigma` in the logarithm. A product not listed is lent as a pool. */
  sizes: z.record(z.string().min(1), z.strictObject({ median: z.number().positive(), sigma: z.number().min(0).max(3) })),
  /** The most a bank may lend one borrower, as a share of its total capital (05 §4.4), and the lowest share of that the bank may set as its own limit. */
  lendingLimit: z.strictObject({
    shareOfCapital: z.number().positive().max(1),
    lowestHouseShare: z.number().positive().max(1),
    /** What a new bank's own limit is, as a share of the legal one, and whether it sells what is over it to other banks or turns the borrower away. */
    defaultHouseShare: z.number().positive().max(1),
    participate: z.boolean(),
  }),
  /** A borrower's own fortunes, in the logit of its default probability: their spread across borrowers, and the share carried from month to month. Their mean leaves the cohort's probability where the credit model puts it. */
  health: z.strictObject({ sd: z.number().min(0).max(3), carryOver: z.number().min(0).max(1) }),
  /** What a review shows: one grade weaker for each `perGrade` of the logit, special mention from `specialMention`, and the grades past the tiers' own. */
  rating: z.strictObject({ perGrade: z.number().positive().max(5), specialMention: z.number().positive().max(10), criticized: z.array(z.string().min(1)).length(3) }),
  review: z
    .strictObject({
      /** Dollars a review of one loan costs. */
      cost: z.number().min(0),
      /** How often a program reviews every loan; 0 for never. */
      programs: z.array(z.strictObject({ id, label: z.string().min(1), everyMonths: z.number().int().min(0).max(60) })).min(1),
      defaultProgram: id,
      /** A loan on the watch list is reviewed this often whatever the program. */
      watchEveryMonths: z.number().int().min(1).max(24),
    })
    .refine((review) => review.programs.some((program) => program.id === review.defaultProgram), 'the default program must be one of the programs'),
  actions: z.strictObject({
    /** More collateral or a guarantee: added to the borrower's logit, multiplies the loss on a default, and the chance the borrower takes the loan elsewhere instead. */
    secure: z.strictObject({ health: z.number().min(-5).max(0), loss: z.number().positive().max(1), leaves: share }),
    /** A loan that is behind made current on easier terms: added to the borrower's logit, for how often such loans fail again. */
    restructure: z.strictObject({ health: z.number().min(0).max(5) }),
    /** What a buyer takes off what is owed, by the loan's true grade: the tiers, then the criticized grades. */
    sale: z.strictObject({ discount: z.array(share).length(TIERS + 3) }),
  }),
  /** What a loan's file shows of its terms the day it is made: loan to value by the term sheet's choice, and debt service cover by tier, each with a spread across loans. */
  terms: z.strictObject({
    loanToValue: z.strictObject({ low: share, standard: share, high: share, spread: share }),
    debtService: z.array(z.number().positive()).length(TIERS),
    debtServiceSpread: share,
  }),
  /** The lines of business a business borrower may be in, with the share of borrowers in each and the words its made-up name may end in. */
  industries: z.array(z.strictObject({ id, label: z.string().min(1), weight: z.number().positive(), kinds: words })).min(1),
  /** The industry of a farm borrower. */
  farmIndustry: id,
  /** The words the made-up name of a borrower against property may end in. */
  property: z.strictObject({ kinds: words }),
  names: z.strictObject({ first: words, second: words, suffixes: words }),
  source: z.string().min(1),
});
export type MaterialConfig = z.infer<typeof materialConfigSchema>;

export const materialConfig: MaterialConfig = parseConfig('credit/material.json', materialConfigSchema, raw);
