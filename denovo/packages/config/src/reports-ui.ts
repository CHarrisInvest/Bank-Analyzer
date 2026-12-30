import { z } from 'zod';
import raw from '../data/ui/reports.json' with { type: 'json' };
import { bankConfig, type BankConfig } from './bank';
import { each, keyed, readWords, sentence } from './families/family-words';
import { versioned } from './parse';

export const REPORT_PAGES = ['balance', 'income', 'equity', 'flows', 'returns', 'lines', 'businesses', 'common', 'forms', 'metrics'] as const;
export const FLOW_LINES = ['opening', 'netIncome', 'provision', 'depreciation', 'deferred', 'equityMethod', 'gains', 'accruals', 'other', 'operating', 'loans', 'securitiesAndPlacements', 'premisesAndSoftware', 'subsidiary', 'investing', 'deposits', 'borrowings', 'capitalAndDistributions', 'financing', 'closing'] as const;
export const RETURN_LINES = ['base', 'ytd', 'opening', 'used', 'loss', 'current', 'unpaid', 'paid', 'refunded'] as const;
export const CREDIT_LINES = ['earned', 'used', 'back', 'losses', 'saved', 'carried', 'support', 'amortized'] as const;
export const TAX_ASSETS = ['lossAsset', 'timingAsset', 'ociAsset', 'ociLiability', 'allowance', 'payable', 'receivable'] as const;
export const REPORT_RATIOS = ['returnOnAssets', 'returnOnEquity', 'netInterestMargin', 'efficiencyRatio', 'costRatio', 'chargeOffRate', 'equityToAssets', 'loansToDeposits', 'noncurrentShare', 'nonperformingShare', 'allowanceToLoans', 'allowanceToNonaccrual', 'texasRatio'] as const;
export const REPORT_AMOUNTS = ['averageAssets', 'averageEarning', 'averageLoans', 'averageDeposits', 'averageEquity', 'netChargeOffs', 'depositFees'] as const;
export const PARENT_LINES = ['cash', 'investment', 'due', 'debt', 'expensesPayable', 'equity', 'doubleLeverage', 'debtToEquity', 'separatePretax', 'pickup', 'oci', 'tax', 'netIncome'] as const;
export const CAPITAL_LINES = ['cet1', 'tier1', 'tier2', 'totalCapital', 'riskWeightedAssets', 'leverageAssets', 'cet1Ratio', 'tier1Ratio', 'totalRatio', 'leverageRatio'] as const;
const named = z.record(z.string(), sentence), schedule = <K extends string>(...items: readonly K[]) => z.strictObject({ title: sentence, items: keyed(...items) });

/** What Reports says of the statements of the company and of each company of its group (20_reports_metrics_analytics.md §§1 to 3; Stage 35, G1): whose books, which months, and a name for every line that is no account of the chart. A figure the config holds is named by its place. No save digests this file. */
export const reportsUiSchema = versioned(1, {
  scopes: keyed('company', 'bank', 'parent', 'consolidated'),
  scopeSays: keyed('company', 'bank', 'parent', 'consolidated', 'child'),
  spans: keyed('month', 'quarter', 'ytd', 'trailing', 'year'),
  pages: keyed(...REPORT_PAGES),
  gaps: keyed('first', 'parent', 'child', 'untied', 'crossing'),
  notes: keyed('zero', 'returns', 'sums', 'funds', 'noFunds', 'lines', 'linesLink', 'businesses', 'noBusinesses', 'common', 'filed', 'managed', 'parent', 'uncounted'),
  forms: keyed('callReport', 'y9c'),
  /** What moved equity, by the source of the entry; `other` for any it does not name. */
  equity: named.refine((names) => ['begin', 'netIncome', 'otherComprehensiveIncome', 'end', 'other'].every((key) => names[key]), 'It must name the two ends, both kinds of income and the rest'),
  flows: keyed(...FLOW_LINES),
  returns: keyed(...RETURN_LINES),
  credits: keyed(...CREDIT_LINES),
  assets: keyed(...TAX_ASSETS),
  /** What the lines report beside the accounts. */
  schedules: z.strictObject({
    fiduciary: schedule('managed', 'custodial', 'collective', 'accounts', 'participants', 'income', 'claim'),
    wealth: schedule('managed', 'providerAssets', 'advisory', 'networking', 'claim'),
    community: schedule('loans', 'deposits', 'funds', 'unfunded', 'late', 'days30', 'days60', 'allowance', 'chargedOff', 'recovered', 'provision'),
    servicing: schedule('rights', 'deducted', 'weighted'),
    insurance: schedule('income', 'annuities'),
  }),
  when: keyed('end', 'span'),
  measures: each(sentence, ...REPORT_RATIOS, ...REPORT_AMOUNTS),
  parentLines: keyed(...PARENT_LINES),
  /** The holding company's record with its supervisor: each line, and how it can stand. */
  supervision: keyed('title', 'payouts', 'growth', 'order', 'asked', 'settled', 'capacity', 'single', 'aggregate', 'used', 'debt', 'liquidity', 'bills', 'free', 'held', 'none', 'since', 'until', 'within', 'over', 'late', 'enough', 'short', 'paid', 'overdue', 'requested', 'unable', 'pending', 'approved', 'denied', 'lapsed', 'done'),
  capital: keyed(...CAPITAL_LINES),
});
export type ReportsUi = z.infer<typeof reportsUiSchema>;
export const reportsUiFrom = (config: BankConfig, source: unknown = raw): ReportsUi => readWords('reports', reportsUiSchema, source, config);
export const reportsUi = reportsUiFrom(bankConfig);
