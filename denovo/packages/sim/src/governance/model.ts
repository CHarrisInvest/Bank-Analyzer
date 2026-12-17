import type { Catalog } from '../bank/catalog';
import type { PlayerSettings } from '../game/decisions';
import type { Minute } from './consent';

export interface Budget {
  growth: number;
  roa: number;
  expenseRatio: number;
}
export interface BoardPatch {
  /** Maximum share of loans 90 days past due or in liquidation. */
  readonly creditLimit?: number;
  /** December only, for next calendar year. Annual rates. */
  readonly budget?: Budget;
}
export function appetite(settings: PlayerSettings, creditLimit: number) {
  const { capitalTargets, liquidityLimits, rateRiskLimits, investmentLimits, lendingPolicy, loanTierLimits } = settings;
  return { capitalTargets, liquidityLimits, rateRiskLimits, investmentLimits, lendingPolicy, loanTierLimits, creditLimit };
}
export type Appetite = ReturnType<typeof appetite>;
export interface Plan {
  approved: number;
  from: number;
  budget: Budget;
  proposed: boolean;
  targets: { month: number; assets: number; income: number; expenses: number }[];
  appetite: Appetite;
}
export interface Quarter {
  month: number;
  issuer: number;
  prior: number;
  sentiment: number;
  plan: number;
  target: Plan['targets'][number];
  assets: number;
  income: number;
  recurring: number;
  expenses: number;
  book: number;
  shares: number;
  shareholderReturn: number;
  returnBasis?:'book'|'market';
  distributions: number;
  peers: { count: number; roa: number; equity: number } | null;
  capital: { regulatory: number; internal: number; allIn: number };
  breaches: string[];
  action: string;
  findings: number;
  management: number;
  parent: string | null;
  contributions: Record<string, number>;
  review: boolean;
  largeLoss: boolean;
}
export interface Evaluation {
  month: number;
  months: number;
  earnings: number;
  hurdle: number;
  reason: string;
  award: number;
  paid: number;
  settled: number | null;
  review: string[];
}
export interface Governance {
  sentiment: number;
  near: boolean;
  removed: number | null;
  creditLimit: number;
  late: number;
  plans: Plan[];
  quarters: Quarter[];
  minutes: Minute[];
  evaluations: Evaluation[];
  events: { month: number; message: string }[];
  proposal: Budget | null;
  reserved: boolean;
  period: { income: number; recurring: number; expenses: number; surprises: boolean; breaches: string[] };
  openingBook: number;
  seats: number;
  fees: number;
  peer: Quarter['peers'];
}
export const emptyPeriod = () => ({ income: 0, recurring: 0, expenses: 0, surprises: false, breaches: [] as string[] });
export function organize(catalog: Catalog, openingBook: number): Governance {
  const r = catalog.config.governance;
  return {
    sentiment: r.open,
    near: false,
    removed: null,
    creditLimit: r.late,
    late: 0,
    plans: [],
    quarters: [],
    minutes: [],
    evaluations: [],
    events: [],
    proposal: null,
    reserved: true,
    period: emptyPeriod(),
    openingBook,
    seats: catalog.config.operations.board.directors,
    fees: 0,
    peer: null,
  };
}
