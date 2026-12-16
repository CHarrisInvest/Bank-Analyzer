import { z } from 'zod';
import groupRaw from '../data/accounting/group.json' with { type: 'json' };
import raw from '../data/accounting/coa.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

/**
 * Chart of accounts (06_entities_accounting_reporting.md §2.1).
 *
 * Codes are digits and hierarchical: an account's parent is the account whose code is its longest
 * proper prefix. An account that names a `class` starts a statement section of its own and has
 * no parent; every other account takes the class of its parent. Accounts with no children are
 * leaves: only leaves are posted to, and each maps to one call report line and one Y-9C line.
 */
export const ACCOUNT_CLASSES = [
  'asset',
  'liability',
  'equity',
  'interestIncome',
  'interestExpense',
  'provision',
  'noninterestIncome',
  'securitiesGains',
  'noninterestExpense',
  'incomeTax',
  'oci',
] as const;
export type AccountClass = (typeof ACCOUNT_CLASSES)[number];

const code = z.string().regex(/^\d{1,6}$/, 'expected 1 to 6 digits');

const reportLine = z.strictObject({
  /** Schedule and line as on the form, e.g. "RC 4.b". */
  line: z.string().regex(/^[A-Z]{2}(-[A-Z])? \S+$/, 'expected a schedule and line such as "RC 4.b"'),
  /** Supporting schedule line, e.g. "RC-C 6.c". */
  detail: z.string().min(1).optional(),
  /** MDRM codes of the line, as monospace references in report views. */
  mdrm: z.array(z.string().regex(/^[A-Z]{4}[A-Z0-9]{4}$/)).min(1).optional(),
});

const account = z.strictObject({
  code,
  name: z.string().min(1),
  class: z.enum(ACCOUNT_CLASSES).optional(),
  callReport: reportLine.optional(),
  y9c: reportLine.optional(),
});
export type CoaAccount = z.infer<typeof account>;

/** The code of an account's parent among `codes`, or null when no proper prefix is an account. */
export function parentCode(codes: ReadonlySet<string>, accountCode: string): string | null {
  for (let length = accountCode.length - 1; length >= 1; length--) {
    const prefix = accountCode.slice(0, length);
    if (codes.has(prefix)) return prefix;
  }
  return null;
}

export const coaConfigSchema = versioned(1, {
  /** Where the month-end close puts net income and other comprehensive income. */
  closing: z.strictObject({ retainedEarnings: code, accumulatedOtherComprehensiveIncome: code }),
  /** Accounts the engine posts to by role rather than through a product. */
  roles: z.strictObject({
    /** Where the bank keeps its cash: the interest-bearing balance at the Federal Reserve. */
    cash: code,
    cashInterestIncome: code,
    accruedInterestReceivable: code,
    accruedInterestPayable: code,
    allowance: code,
    /** The liability for expected losses on what borrowers may yet draw on their lines (06 §2.3). */
    unfundedReserve: code,
    /** Origination fees taken and not yet earned: carried against loans and brought into interest income over each loan's life. */
    deferredLoanFees: code,
    provision: code,
    /** What a loan sold brings over or under what was owed on it, and what reviews of loans cost. */
    loanSaleGains: code,
    /** Loans made to be sold (07 §11), carried at the lower of cost and what they would bring; fees paid to the partners who send loans (07 §14), carried against loans until they are expensed; what other banks pay the bank for servicing the parts of loans it sold them; what the government's guarantee programs charge the lender each year (07 §13). */
    loansHeldForSale: code,
    deferredLoanCosts: code,
    loanServicingFees: code,
    loanGuaranteeFees: code,
    /** Service charges on deposit accounts and what debit cards earn (08 §5); what the cards cost in network fees, processing and fraud; and what a reciprocal network charges. */
    serviceCharges: code,
    interchangeIncome: code,
    cardCosts: code,
    depositNetworkFees: code,
    /** A loan officer's commission on the mortgages closed (13 §2; appendix B §6): pay, beside the salaries built from staff. */
    loanOfficerCommissions: code,
    loanReview: code,
    /** Property taken in foreclosure (07 §8.3): what it is carried at, what its sales and write-downs gain and lose, the rent of what is let, and what foreclosing and holding cost. */
    otherRealEstateOwned: code,
    otherRealEstateGains: code,
    otherRealEstateRent: code,
    otherRealEstateExpense: code,
    commonStock: code,
    surplus: code,
    preOpeningCosts: code,
    accruedExpenses: code,
    depositInsurance: code,
    currentTax: code,
    deferredTax: code,
    taxOnOci: code,
    municipalLoanInterest: code,
    treasuryInterest: code,
    taxesReceivable: code,
    taxesPayable: code,
    deferredTaxAsset: code,
    deferredTaxValuationAllowance: code,
    deferredTaxLiability: code,
    fedFundsPurchased: code,
    fedFundsInterestExpense: code,
    /**
     * Wholesale funding (08 §6): federal funds sold and what they earn; stock in the Federal Home
     * Loan Bank and its dividends; and, each with its interest expense, securities sold under
     * agreements to repurchase, advances from the Federal Home Loan Bank and borrowings at the
     * Federal Reserve's discount window.
     */
    fedFundsSold: code,
    fedFundsSoldInterest: code,
    homeLoanBankStock: code,
    homeLoanBankDividends: code,
    /** Reserve Bank stock a member of the Federal Reserve holds (10 §1), and its dividends. */
    reserveBankStock: code,
    reserveBankDividends: code,
    repurchaseAgreements: code,
    repurchaseInterestExpense: code,
    homeLoanBankAdvances: code,
    homeLoanBankInterestExpense: code,
    discountWindow: code,
    discountWindowInterestExpense: code,
    /**
     * Hedges (09 §6): cash posted with dealers and what it earns; hedges at fair value, those with
     * a gain and those with a loss; what fair-value hedges add to or take off what the hedged
     * loans are carried at; the interest hedges of assets and of funding receive and pay; and what
     * cash-flow hedges gain and lose in other comprehensive income.
     */
    hedgeCollateral: code,
    hedgeCollateralInterest: code,
    hedgeGains: code,
    hedgeLosses: code,
    hedgeAdjustment: code,
    hedgeAssetInterest: code,
    hedgeFundingInterest: code,
    hedgeOci: code,
    /** What hedges taken out of hedge accounting gain and lose, once they no longer have enough to hedge (09 §6). */
    hedgesUndesignated: code,
    /** Civil money penalties (10 §6.3, §12): an expense that is not deductible. */
    civilMoneyPenalties: code,
    /** Operational losses (13 §9): fraud, errors, cyber incidents, outages and lawsuits. */
    operationalLosses: code,
    /**
     * Premises and equipment (13 §7): land, buildings and fit-outs at cost and their depreciation,
     * expensed to premises and equipment; software capitalized (a conversion, an upgrade) and its
     * amortization, expensed to data processing; and what selling a building or a branch gains or
     * loses, a branch's deposit premium among it.
     */
    premisesCost: code,
    accumulatedDepreciation: code,
    depreciationExpense: code,
    softwareCost: code,
    accumulatedAmortization: code,
    amortizationExpense: code,
    premisesGains: code,
  }),
  accounts: z.array(account).min(1),
}).superRefine((coa, ctx) => {
  const codes = new Set<string>();
  coa.accounts.forEach((a, i) => {
    if (codes.has(a.code)) ctx.addIssue({ code: 'custom', path: ['accounts', i, 'code'], message: `duplicate account code ${a.code}` });
    codes.add(a.code);
  });
  const hasChildren = new Set<string>();
  coa.accounts.forEach((a, i) => {
    const parent = a.class ? null : parentCode(codes, a.code);
    if (parent) hasChildren.add(parent);
    else if (!a.class) ctx.addIssue({ code: 'custom', path: ['accounts', i], message: `account ${a.code} has no parent account and no class` });
  });
  coa.accounts.forEach((a, i) => {
    const leaf = !hasChildren.has(a.code);
    if (leaf && (!a.callReport || !a.y9c)) {
      ctx.addIssue({ code: 'custom', path: ['accounts', i], message: `leaf account ${a.code} needs a callReport line and a y9c line` });
    }
    if (!leaf && (a.callReport || a.y9c)) {
      ctx.addIssue({ code: 'custom', path: ['accounts', i], message: `account ${a.code} has sub-accounts, so report lines belong on them` });
    }
  });
  for (const [role, target] of Object.entries(coa.roles)) {
    if (!codes.has(target) || hasChildren.has(target)) {
      ctx.addIssue({ code: 'custom', path: ['roles', role], message: `${target} must be an account with no sub-accounts` });
    }
  }
  const classOf = (accountCode: string): AccountClass | undefined => {
    for (let c: string | null = accountCode; c; ) {
      const a = coa.accounts.find((x) => x.code === c);
      if (a?.class) return a.class;
      c = parentCode(codes, c);
    }
    return undefined;
  };
  for (const key of ['retainedEarnings', 'accumulatedOtherComprehensiveIncome'] as const) {
    const target = coa.closing[key];
    if (!codes.has(target) || hasChildren.has(target) || classOf(target) !== 'equity') {
      ctx.addIssue({ code: 'custom', path: ['closing', key], message: `${target} must be an equity account with no sub-accounts` });
    }
  }
});
export type CoaConfig = z.infer<typeof coaConfigSchema>;

export const coaConfig: CoaConfig = parseConfig('accounting/coa.json', coaConfigSchema, raw);

// Only group books use these additional leaves. Standalone chart positions,
// save identity and regulatory reports stay exactly as they were.
export const groupConfigSchema = versioned(1, {
  source: z.string().min(1),
  operations: z.strictObject({
    source: z.string().min(1),
    professional: z.number().nonnegative(),
    administration: z.number().nonnegative(),
    compliance: z.number().nonnegative(),
    support: z.number().nonnegative(),
    termsMonths: z.int().positive(),
  }),
  supervision: z.strictObject({
    source: z.string().min(1),
    responseMonths: z.int().positive(), reviewMonths: z.int().positive(), remediationMonths: z.int().positive(),
    reduceMonths: z.int().positive(), retireMonths: z.int().positive(), reduceRatio: z.number().positive().max(1),
    stressMonths: z.int().positive(), stressLoss: z.number().positive().max(1), stressLate: z.number().positive().max(1),
    stressRwaGrowth: z.number().nonnegative(), shortWholesale: z.int().positive(), highWholesale: z.int().positive(),
    reducedIV: z.number().positive().max(1), reducedIII: z.number().positive().max(1),
    surcharges: z.array(z.number().positive().max(1)).nonempty(),
    single: z.number().positive().max(1), aggregate: z.number().positive().max(1),
    collateral: z.strictObject({ government: z.number().min(1), state: z.number().min(1), debt: z.number().min(1), other: z.number().min(1) }),
  }).refine(r => r.single <= r.aggregate && r.reduceMonths < r.retireMonths && r.shortWholesale < r.highWholesale &&
    r.reducedIV <= r.reducedIII && r.surcharges.every((v,i) => !i || v > (r.surcharges[i-1] as number))),
  affiliateCredit: account,
  affiliatePayable: account,
  debtToEquity: z.number().positive(),
  dividendPayable: code,
  investment: account,
  dividendDue: account,
  parentDebt: account,
  equityIncome: account,
  equityOci: account,
});
export const groupConfig = parseConfig('accounting/group.json', groupConfigSchema, groupRaw);
