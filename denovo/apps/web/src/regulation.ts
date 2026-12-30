/**
 * The words and figures of the Risk screens, Bank > Capital and the Industry screens on
 * supervision (10_capital_and_regulation.md): what each rating, measure, action, application and
 * resolution is called, and how each figure is written. Sentences about one event stay with the
 * alerts in `labels.ts`.
 */
import type { ApplicationKind, AssessmentPricing, CamelsComponent, CraMeasure, CraRating, CraSize, CraTest, CraTestRating, EnforcementAction, ExamMetric, FailureReason, LargeMeasure, PcaCategory, ResolutionKind, SmallMeasure } from '@denovo/config';
import type { ApplicationBar, CapitalTarget, CblrStatus, CblrTest, FailureCause, GrowthHolder, OddsParts, PostMortemEvent, RiskGroup, WindowCredit } from '@denovo/sim';
import { formatMoney, formatMultiple, formatNumber, formatPercent } from '@denovo/ui';
import { share } from './figures';
import { CAPITAL_CATEGORY_NAMES, CRA_RATING_NAMES } from './labels';

/** A capital ratio, to a tenth of a point: a new bank's risk-based ratios run to thousands of percent, which says no more than "very high". */
export const capitalRatioText = (value: number) => (value > 10 ? 'Over 1,000%' : share(value, 1));

/** A ratio of capital or of the balance sheet, to a tenth of a point. */
export const ratioText = (value: number | null) => (value === null ? 'Not measured' : formatPercent(value, { kind: 'ratio', decimals: 1 }));

/** CAMELS components, as a row names them. */
export const COMPONENT_NAMES: Record<CamelsComponent, string> = {
  capital: 'Capital',
  assetQuality: 'Asset quality',
  management: 'Management',
  earnings: 'Earnings',
  liquidity: 'Liquidity',
  sensitivity: 'Sensitivity to market risk',
};

/** A rating from 1 to 5, as it is said. */
export const RATING_WORDS: readonly string[] = ['', 'Strong', 'Satisfactory', 'Fair', 'Marginal', 'Unsatisfactory'];
export const ratingText = (rating: number) => `${String(rating)}, ${(RATING_WORDS[rating] ?? '').toLowerCase()}`;
/** A score before examiners' judgment, 1 to 5 to a tenth. */
export const scoreText = (score: number) => formatNumber(score, { decimals: 1 });

/** What examiners measure, with the component it is read into and how its figure is written. */
export const METRICS: Record<ExamMetric, { readonly name: string; readonly format: (value: number) => string }> = {
  leverage: { name: 'Tier 1 leverage ratio', format: (v) => share(v, 1) },
  totalRatio: { name: 'Total capital ratio', format: (v) => share(v, 1) },
  tangibleEquityAllIn: { name: 'Tangible equity with every mark counted, of assets', format: (v) => share(v, 1) },
  classified: { name: 'Loans 90 days late and property taken, of tier 1 capital and the allowance', format: (v) => share(v, 1) },
  chargeOffs: { name: 'Annualized net charge-offs, up to 12 months, against expected losses at peer conditions', format: (v) => formatMultiple(v) },
  concentration: { name: 'Commercial real estate or construction, against the supervisors’ guidance', format: (v) => formatMultiple(v) },
  breaches: { name: 'Months of the last year outside a limit of the board’s', format: (v) => formatNumber(v) },
  growth: { name: 'Growth of assets over the last year', format: (v) => formatPercent(v, { kind: 'ratio', signed: true }) },
  efficiency: { name: 'Supervisory efficiency, up to 12 months of book revenue including securities gains and losses', format: (v) => share(v) },
  returnOnAssets: { name: 'Annualized return on average assets, up to 12 months', format: (v) => formatPercent(v) },
  liquidAssets: { name: 'Liquid assets, of assets', format: (v) => share(v) },
  wholesale: { name: 'Wholesale funding, of liabilities', format: (v) => share(v) },
  uninsured: { name: 'Deposits over the insurance limit, of deposits', format: (v) => share(v) },
  rateRiskUse: { name: 'The most of a limit on interest-rate risk a move in rates would take', format: (v) => share(v) },
  marksToCapital: { name: 'Unrealized losses, of common equity tier 1', format: (v) => share(v) },
  findings: { name: 'Findings standing, weighted by how late', format: (v) => formatNumber(v, { decimals: 1 }) },
  compliance: { name: 'The weakest compliance program, of the standard', format: (v) => share(v) },
  planDeviation: { name: 'How far the bank stands from its de novo business plan', format: (v) => share(v) },
  staffing: { name: 'The most a control function stood short of its work over the last year', format: (v) => share(v) },
  controls: { name: 'How well audit, loan review, IT security and ALM modelling are done', format: (v) => formatNumber(v, { decimals: 2 }) },
};

/** Enforcement actions, as a column names them. */
export const ACTION_NAMES: Record<EnforcementAction, string> = { none: 'None', informal: 'Memorandum of understanding', formal: 'Formal agreement', consent: 'Consent order' };
/** Why an action was taken or moved. */
export const ACTION_REASONS: Record<'report' | 'pastDue', string> = { report: 'An examiners’ report', pastDue: 'A finding past its deadline' };
/** What holds the bank's growth, as a figure names it. */
export const GROWTH_HOLDER_NAMES: Record<GrowthHolder, string> = { pca: 'Prompt corrective action', formal: 'The formal agreement', consent: 'The consent order', plan: 'The de novo business plan' };

/** Who examines the bank. */
export const EXAMINER_NAMES: Record<'occ' | 'federalReserve' | 'fdic' | 'state', string> = { occ: 'The OCC', federalReserve: 'The Federal Reserve', fdic: 'The FDIC', state: 'The state banking department' };

/** The status of an examiners' finding. */
export const FINDING_STATUS: Record<'found' | 'open' | 'pastDue' | 'met', string> = { found: 'Found; the report is to come', open: 'Open', pastDue: 'Past its deadline', met: 'Met' };

/** The capital category, with the community bank leverage ratio's word where it holds the bank. */
export function categoryText(category: PcaCategory, cblr?: CblrStatus): string {
  const name = CAPITAL_CATEGORY_NAMES[category];
  return cblr === 'qualifying' || cblr === 'grace' ? `${name}, under the community bank leverage ratio` : name;
}

/** The leverage framework's standing. */
export const CBLR_STATUS: Record<CblrStatus, string> = {
  notElected: 'Not elected: judged on the risk-based ratios',
  qualifying: 'Elected, and the bank meets its tests',
  grace: 'Elected, in its grace period: a test it met is missed',
  notQualifying: 'Elected, but the bank does not qualify: judged on the risk-based ratios until it meets all four tests',
};
/** The framework's four tests, as a row names them. */
export const CBLR_TEST_NAMES: Record<CblrTest, string> = { assets: 'Total assets', offBalance: 'Off the balance sheet, of assets', trading: 'Trading assets and liabilities, of assets', leverage: 'Tier 1 leverage ratio' };

/** The bank's own capital targets, as a row names them. */
export const TARGET_NAMES: Record<CapitalTarget, string> = { leverage: 'Tier 1 leverage ratio', cet1: 'Common equity tier 1 ratio', total: 'Total capital ratio' };

/** The capital ratios, as a row names them. */
export const RATIO_NAMES: Record<'cet1' | 'tier1' | 'total' | 'leverage', string> = { cet1: 'Common equity tier 1 ratio', tier1: 'Tier 1 capital ratio', total: 'Total capital ratio', leverage: 'Tier 1 leverage ratio' };

/** What is weighted for risk, by group. */
export const RISK_GROUP_NAMES: Record<RiskGroup, string> = {
  cash: 'Cash and balances at the Federal Reserve',
  loans: 'Loans, paying',
  pastDue: 'Loans 90 days late or not accruing',
  heldForSale: 'Loans held for sale',
  securities: 'Securities',
  otherOnBalance: 'Everything else on the balance sheet',
  commitments: 'Unused commitments to lend',
  hedgeAddOn: 'What hedges and customers’ swaps might come to be worth',
  otherOffBalance: 'Everything else off the balance sheet',
};

/** Ratings under the Community Reinvestment Act. */
export const craRatingName = (rating: CraRating | CraTestRating | 'satisfactory') => CRA_RATING_NAMES[rating] ?? rating;
/** A test's rating in the words a smaller bank's are given: both satisfactory middles are satisfactory. */
export const testRatingFor = (size: CraSize, rating: CraTestRating): CraTestRating | 'satisfactory' => (size !== 'large' && (rating === 'highSatisfactory' || rating === 'lowSatisfactory') ? 'satisfactory' : rating);
export const CRA_SIZE_NAMES: Record<CraSize, string> = { small: 'Small bank', intermediate: 'Intermediate small bank', large: 'Large bank' };
export const CRA_TEST_LABELS: Record<CraTest, string> = { lending: 'Lending test', development: 'Community development test', investment: 'Investment test', service: 'Service test' };
/** What examiners measure under the act, and how its figure is written. */
export const CRA_MEASURES: Record<CraMeasure, { readonly name: string; readonly format: (value: number) => string }> = {
  loanToDeposit: { name: 'Loans, of deposits', format: (v) => share(v) },
  inArea: { name: 'Lending inside the assessment area, of all lending', format: (v) => share(v) },
  geographic: { name: 'Lending in low- and moderate-income geographies, against the area’s households there', format: (v) => formatMultiple(v) },
  borrower: { name: 'Lending to low- and moderate-income borrowers and small businesses, against the area', format: (v) => formatMultiple(v) },
  development: { name: 'Community development, against what a bank its size is expected to do', format: (v) => formatMultiple(v) },
  branches: { name: 'Branches in low- and moderate-income geographies, against the area’s households there', format: (v) => formatMultiple(v) },
  services: { name: 'Retail and community development services, against what is expected', format: (v) => formatMultiple(v) },
};

/** How deposit insurance is priced. */
export const PRICING_NAMES: Record<AssessmentPricing, string> = { newSmall: 'A newly insured bank, by risk category', establishedSmall: 'An established small bank, on the scorecard', large: 'A large bank, on its scorecard' };
/** The parts of the deposit insurance scorecards. */
export const ASSESSMENT_TERM_NAMES: Record<SmallMeasure | LargeMeasure, string> = {
  leverage: 'Tier 1 leverage ratio',
  pretaxReturn: 'Income before tax, of average assets',
  nonperforming: 'Nonperforming loans, of gross assets',
  otherRealEstate: 'Property taken, of gross assets',
  brokered: 'Brokered deposits, where the bank grew fast',
  growth: 'Growth of assets',
  loanMix: 'The loan mix index',
  camels: 'The weighted CAMELS components',
  concentration: 'Concentration against the guidance on commercial real estate',
  coreEarnings: 'Core earnings, of average assets',
  creditQuality: 'Loans past due and property taken, of tier 1 and the allowance',
  coreDeposits: 'Deposits not brokered, of liabilities',
  liquidity: 'Cash and securities, of assets',
};

/** Applications, as a row names them. */
export const APPLICATION_LABELS: Record<ApplicationKind, string> = {
  branch: 'A branch',
  guaranteedLending: 'An approval to lend under a guarantee',
  homeLoanBank: 'Membership of the Federal Home Loan Bank',
  brokeredWaiver: 'The FDIC’s waiver to take brokered deposits',
  planAmendment: 'An amended business plan',
  charter: 'A conversion to another charter',
  bhc: 'Form a bank holding company',
  fhc: 'Elect financial holding company status',
};
/** Why an application would be refused whatever its odds. */
export const BAR_TEXT: Record<ApplicationBar, string> = {
  restricted: 'Barred while the bank is undercapitalized or under a formal agreement or consent order',
  capital: 'Refused to a bank short of the capital it needs',
  organization: 'The current structure or insured banks do not qualify',
  composite: 'Not entertained from a bank rated this low',
};
/** What weighs on an application's odds. */
export const ODDS_PART_NAMES: Record<keyof OddsParts, string> = {
  kind: 'The kind of application',
  composite: 'The last examination’s composite rating',
  category: 'The capital category',
  cra: 'The rating under the Community Reinvestment Act',
  informal: 'A memorandum of understanding',
  plan: 'How far the bank stands from its business plan',
};
/** What the discount window lends the bank on. */
export const WINDOW_TEXT: Record<WindowCredit, string> = {
  primary: 'Primary credit, at the primary credit rate, for any purpose',
  secondary: 'Secondary credit only, at a higher rate, two months of any four',
  none: 'Nothing: the window does not lend to a critically undercapitalized bank',
};

/** How a failed bank was resolved. */
export const RESOLUTION_NAMES: Record<ResolutionKind, string> = { wholeBank: 'Sold whole', allDeposits: 'Its deposits sold', insuredDeposits: 'Its insured deposits sold', payoff: 'Insured depositors paid off' };
export const FAILURE_REASON_NAMES: Record<FailureReason, string> = { capital: 'Capital', liquidity: 'Liquidity' };

/** The post-mortem's timeline and what went wrong. */
export const POST_MORTEM_EVENT_NAMES: Record<PostMortemEvent, string> = {
  opened: 'Opened',
  examReport: 'Examiners’ report',
  finding: 'Examiners’ finding',
  enforcement: 'Enforcement action',
  penalty: 'Civil money penalty',
  application: 'Application decided',
  category: 'Capital category',
  depositRun: 'Run on deposits',
  failed: 'Closed by its regulator',
};
export const FAILURE_CAUSE_NAMES: Record<FailureCause, string> = {
  creditLosses: 'Credit losses: the provision',
  operatingCosts: 'Operating costs beyond what the bank earned',
  interestMargin: 'Paying more interest than it earned',
  depositRun: 'Deposits lost in a run',
  growth: 'Growth well past its plan',
  penalties: 'Civil money penalties',
  borrowing: 'Borrowing it could not repay',
};

/** Money, signed where it is a change. */
export const signed = (value: number) => formatMoney(value, { signed: true });
