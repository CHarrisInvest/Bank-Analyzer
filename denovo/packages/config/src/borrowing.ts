import { z } from 'zod';
import raw from '../data/funding/borrowing.json' with { type: 'json' };
import { PCA_CATEGORIES } from './finance';
import { parseConfig, versioned } from './parse';
import { BENCHMARKS, LOAN_FAMILIES } from './products';

const share = z.number().min(0).max(1);
const spread = z.number().min(-0.05).max(0.05);
const id = z.string().regex(/^[a-z][a-z0-9_]*$/);

/** Who a bank borrows from against collateral. */
export const SECURED_LENDERS = ['homeLoanBank', 'discountWindow', 'repurchase'] as const;
export type SecuredLender = (typeof SECURED_LENDERS)[number];
/** Those of them that lend against loans. */
export const LOAN_LENDERS = ['homeLoanBank', 'discountWindow'] as const;
export type LoanLender = (typeof LOAN_LENDERS)[number];

const quoted = z.strictObject({ benchmark: z.enum(BENCHMARKS), spread });
const haircuts = z.strictObject({
  /** The haircut on a class of security not named below. */
  standard: share,
  byClass: z.record(id, share),
});
const pledged = z.strictObject({ lender: z.enum(LOAN_LENDERS), lendable: share });

/**
 * Wholesale borrowing (08_deposits_funding_liquidity.md §6; 09_securities_alm_irr.md §2): the
 * unsecured lines of other banks, the Federal Home Loan Bank with its stock, the Federal Reserve's
 * discount window, repurchase agreements, and what each lender takes as collateral.
 */
export const borrowingConfigSchema = versioned(1, {
  fedFunds: z.strictObject({
    /** Cost of overnight borrowing over the federal funds rate, decimal. */
    spreadOverFedFunds: z.number().min(0).max(0.05),
    /** Lines available to a well-capitalized bank in ordinary markets, as a share of total assets. */
    maxShareOfAssets: share,
    /** The share of its lines a bank keeps in each capital category: other banks pull them from a weak one. */
    byCategory: z.record(z.enum(PCA_CATEGORIES), share),
    /** The share of the lines withdrawn when credit markets are at their most stressed. */
    stressCut: share,
  }),
  fedFundsSold: z.strictObject({
    /** What cash lent to other banks overnight earns under the federal funds rate, and its risk weight. */
    spreadUnderFedFunds: z.number().min(0).max(0.05),
    riskWeight: z.number().min(0).max(1.5),
  }),
  homeLoanBank: z.strictObject({
    /** The least capital category at which a bank may join, and take or renew an advance. */
    leastCategory: z.enum(PCA_CATEGORIES),
    /** Stock a member holds for its membership: a share of its assets, between two amounts, dollars. */
    membershipStock: z.strictObject({ shareOfAssets: share, atLeast: z.number().min(0), atMost: z.number().positive() }),
    /** Stock held against advances, as a share of them. */
    activityStockShareOfAdvances: share,
    stockRiskWeight: z.number().min(0).max(1.5),
    /** The dividend on the stock, a year, and how often it is paid. */
    dividend: z.strictObject({ benchmark: z.enum(BENCHMARKS), spread, everyMonths: z.number().int().min(1).max(12) }),
    /** What an advance costs: overnight against a benchmark, for a term over the Treasury yield for it. */
    overnight: quoted,
    termSpread: spread,
    shortestMonths: z.number().int().min(1).max(120),
    longestMonths: z.number().int().min(1).max(360),
    /** The most a member may owe, as a share of its assets. */
    maxShareOfAssets: share,
  }),
  discountWindow: z.strictObject({
    /** Primary credit, for a bank in generally sound condition: at least this category, and rated no worse than `primaryMostComposite` (or not yet rated). */
    leastCategory: z.enum(PCA_CATEGORIES),
    primaryMostComposite: z.number().int().min(1).max(5),
    rate: quoted,
    /**
     * Secondary credit, for a bank primary credit is not for: `spread` over primary credit's rate, open
     * down to `leastCategory`; a bank from `limitedFrom` down may owe at the window at a month end in no
     * more than `mostMonths` of any `inMonths`.
     */
    secondary: z.strictObject({ spread, leastCategory: z.enum(PCA_CATEGORIES), limitedFrom: z.enum(PCA_CATEGORIES), mostMonths: z.number().int().min(0).max(12), inMonths: z.number().int().min(1).max(12) }),
  }),
  repurchase: z.strictObject({ rate: quoted }),
  collateral: z.strictObject({
    /** By lender: the share taken off a security's market value. */
    securities: z.strictObject({ homeLoanBank: haircuts, discountWindow: haircuts, repurchase: haircuts }),
    /** Loans are pledged to one lender, by kind of loan, or by product where it differs: what can be borrowed against a dollar owed. */
    loans: z.strictObject({ byFamily: z.record(z.enum(LOAN_FAMILIES), pledged), byProduct: z.record(id, pledged) }),
  }),
  source: z.string().min(1),
}).superRefine((config, ctx) => {
  if (config.homeLoanBank.longestMonths < config.homeLoanBank.shortestMonths) ctx.addIssue({ code: 'custom', path: ['homeLoanBank', 'longestMonths'], message: 'the longest term is no shorter than the shortest' });
  if (config.homeLoanBank.membershipStock.atMost < config.homeLoanBank.membershipStock.atLeast) ctx.addIssue({ code: 'custom', path: ['homeLoanBank', 'membershipStock'], message: 'the most stock is no less than the least' });
  // A line does not grow as a bank's capital weakens.
  PCA_CATEGORIES.forEach((category, at) => {
    const before = PCA_CATEGORIES[at - 1];
    if (before !== undefined && config.fedFunds.byCategory[category] > config.fedFunds.byCategory[before]) ctx.addIssue({ code: 'custom', path: ['fedFunds', 'byCategory', category], message: 'a weaker bank keeps no more of its lines than a stronger one' });
  });
});
export type BorrowingConfig = z.infer<typeof borrowingConfigSchema>;
export const borrowingConfig: BorrowingConfig = parseConfig('funding/borrowing.json', borrowingConfigSchema, raw);
