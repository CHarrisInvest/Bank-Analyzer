/** The rail and its tabs (19_ui_ux_spec.md §3). Only sections that exist are listed. */
import { tabs } from './screens/corporate/tabs';
import type { DecisionArea } from '@denovo/config';

export interface SectionTab {
  readonly to: string;
  readonly label: string;
  /** Where the pages opened from this tab begin: the tab stays marked on them. */
  readonly under?: string;
}

export interface Section {
  readonly id: string;
  readonly label: string;
  /** The decision area whose control mode the rail shows beside the section. */
  readonly area?: DecisionArea;
  readonly tabs: readonly SectionTab[];
}

export const SECTIONS: readonly Section[] = [
  { id: 'home', label: 'Home', tabs: [{ to: '/play/home', label: 'Dashboard' }] },
  {
    id: 'markets',
    label: 'Markets',
    tabs: [
      { to: '/play/markets/map', label: 'Map' },
      { to: '/play/markets/list', label: 'List' },
    ],
  },
  {
    id: 'bank',
    label: 'Bank',
    tabs: [
      { to: '/play/bank/balance-sheet', label: 'Balance sheet' },
      { to: '/play/bank/income-statement', label: 'Income statement' },
      { to: '/play/bank/capital', label: 'Capital' },
      { to: '/play/bank/liquidity', label: 'Liquidity' },
      { to: '/play/bank/kpis', label: 'KPIs' },
    ],
  },
  {
    id: 'lending',
    label: 'Lending',
    area: 'loanPricing',
    tabs: [
      { to: '/play/lending/products', label: 'Products' },
      { to: '/play/lending/pricing', label: 'Pricing and standards' },
      { to: '/play/lending/tiers', label: 'Tier allocation' },
      { to: '/play/lending/pipeline', label: 'Pipeline' },
      { to: '/play/lending/portfolio', label: 'Portfolio and vintages' },
      { to: '/play/lending/credit-quality', label: 'Credit quality' },
      { to: '/play/lending/material-loans', label: 'Material loans' },
      { to: '/play/lending/workouts', label: 'Workouts and OREO' },
      { to: '/play/lending/sales', label: 'Loan sales' },
      { to: '/play/lending/programs', label: 'Programs' },
      { to: '/play/lending/participations', label: 'Participations' },
    ],
  },
  {
    id: 'deposits',
    label: 'Deposits',
    area: 'depositPricing',
    tabs: [
      { to: '/play/deposits/rates', label: 'Products and rates' },
      { to: '/play/deposits/survey', label: 'Rate survey' },
      { to: '/play/deposits/composition', label: 'Composition and segments' },
      { to: '/play/deposits/betas', label: 'Betas' },
      { to: '/play/deposits/uninsured', label: 'Uninsured and concentration' },
      { to: '/play/deposits/fees', label: 'Fees' },
    ],
  },
  {
    id: 'treasury',
    label: 'Treasury',
    area: 'securities',
    tabs: [
      { to: '/play/treasury/securities', label: 'Securities' },
      { to: '/play/treasury/trade', label: 'Trade ticket' },
      { to: '/play/treasury/rate-risk', label: 'Interest-rate risk' },
      { to: '/play/treasury/hedges', label: 'Hedges' },
      { to: '/play/treasury/funding', label: 'Funding' },
      { to: '/play/treasury/contingency', label: 'Contingency plan' },
      { to: '/play/treasury/alco', label: 'ALCO summary' },
    ],
  },
  {
    id: 'businesses',
    label: 'Businesses',
    area: 'staffing',
    tabs: [
      { to: '/play/businesses/catalog', label: 'Catalog', under: '/play/businesses/start' },
      { to: '/play/businesses/active', label: 'Active businesses', under: '/play/businesses/line' },
      { to: '/play/businesses/add-ons', label: 'Add-ons' },
      { to: '/play/businesses/partnerships', label: 'Partnerships' },
      { to: '/play/businesses/performance', label: 'Performance' },
      { to: '/play/businesses/health', label: 'Business health' },
    ],
  },
  {
    id: 'network',
    label: 'Network',
    area: 'branchNetwork',
    tabs: [
      { to: '/play/network/offices', label: 'Branches and offices' },
      { to: '/play/network/planner', label: 'Expansion planner' },
      { to: '/play/network/facilities', label: 'Facilities and HQ' },
      { to: '/play/network/atms', label: 'ATMs' },
      { to: '/play/network/boxes', label: 'Safe boxes' },
    ],
  },
  {
    id: 'marketing',
    label: 'Marketing',
    area: 'marketing',
    tabs: [
      { to: '/play/marketing/overview', label: 'Overview' },
      { to: '/play/marketing/planner', label: 'Budget planner' },
      { to: '/play/marketing/campaigns', label: 'Campaigns' },
      { to: '/play/marketing/brand', label: 'Brand' },
      { to: '/play/marketing/results', label: 'Results and attribution' },
    ],
  },
  {
    id: 'customers',
    label: 'Customers',
    area: 'fees',
    tabs: [
      { to: '/play/customers/satisfaction', label: 'Satisfaction' },
      { to: '/play/customers/segments', label: 'Segments and households' },
      { to: '/play/customers/cross-sell', label: 'Cross-sell' },
      { to: '/play/customers/fees', label: 'Fees and features' },
    ],
  },
  {
    id: 'operations',
    label: 'Operations',
    area: 'staffing',
    tabs: [
      { to: '/play/operations/staffing', label: 'Staffing' },
      { to: '/play/operations/technology', label: 'Technology and systems' },
      { to: '/play/operations/back-office', label: 'Back office and outsourcing' },
      { to: '/play/operations/vendors', label: 'Vendors' },
      { to: '/play/operations/incidents', label: 'Incidents' },
    ],
  },
  {
    id: 'risk',
    label: 'Risk',
    area: 'compliance',
    tabs: [
      { to: '/play/risk/status', label: 'Regulatory status' },
      { to: '/play/risk/exams', label: 'Exams and findings' },
      { to: '/play/risk/limits', label: 'Limits and risk appetite' },
      { to: '/play/risk/concentrations', label: 'Concentrations' },
      { to: '/play/risk/cra', label: 'CRA' },
      { to: '/play/risk/compliance', label: 'Compliance programs' },
      { to: '/play/risk/applications', label: 'Applications' },
    ],
  },
  {
    id: 'corporate', label: 'Corporate',
    tabs: Object.entries(tabs).map(([id,label]) => ({to:'/play/corporate/'+id,label})),
  },
  {
    id: 'economy',
    label: 'Economy',
    tabs: [
      { to: '/play/economy/national', label: 'National dashboard' },
      { to: '/play/economy/rates', label: 'Rates and curve' },
      { to: '/play/economy/consensus', label: 'Consensus outlook' },
      { to: '/play/economy/fed', label: 'Fed' },
      { to: '/play/economy/regional', label: 'Regional' },
      { to: '/play/economy/disasters', label: 'Disasters' },
    ],
  },
  {
    id: 'industry',
    label: 'Industry',
    tabs: [
      { to: '/play/industry/competitors', label: 'Competitors' },
      { to: '/play/industry/peers', label: 'Peer group' },
      { to: '/play/industry/businesses', label: 'Businesses' },
      { to: '/play/industry/runs', label: 'Deposit runs' },
      { to: '/play/industry/failures', label: 'Failures' },
      { to: '/play/industry/supervision', label: 'Supervision' },
    ],
  },
  { id: 'reports', label: 'Reports', tabs: [{ to: '/play/reports/statements', label: 'Financial statements' }] },
  { id: 'plan', label: 'Plan', tabs: [{ to: '/play/plan/forecast', label: 'Forecast' },{ to: '/play/plan/capital', label: 'Capital plan' }] },
  { id: 'delegation', label: 'Delegation', tabs: [{ to: '/play/delegation', label: 'Control modes' }] },
  {
    id: 'settings',
    label: 'Settings',
    tabs: [
      { to: '/play/settings/saves', label: 'Save and load' },
      { to: '/play/settings/display', label: 'Display' },
    ],
  },
];

/** Whether a page is a tab's own or one opened from it. */
export const isUnder = (tab: SectionTab, pathname: string): boolean => [tab.to, tab.under].some((path) => path !== undefined && (pathname === path || pathname.startsWith(`${path}/`)));

export function sectionOf(pathname: string): Section | undefined {
  return SECTIONS.find((s) => s.tabs.some((t) => isUnder(t, pathname)));
}
