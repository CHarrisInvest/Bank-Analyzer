/**
 * Operating expenses and deposit insurance (13_costs_staffing_operations.md §1,
 * 10_capital_and_regulation.md §8). Phase 1 costs are a fixed amount plus a rate on balances per
 * expense line; staffing and facilities replace them in Phase 7.
 */
import { pow } from '../core/dmath';
import { credit, debit, post, type PostingLine } from '../accounting/ledger';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import type { PlayerBank } from './bank';
import type { Catalog } from './catalog';
import { grossLoans, netAssets, totalAssets, totalDeposits } from './measures';

const CENTS_PER_DOLLAR = 100;

/** Costs beyond the fixed lines, in dollars by expense line: a year's running cost of what the bank has added, and what it spends once this month. */
export interface AddedCosts {
  readonly annual: Readonly<Record<string, number>>;
  readonly oneTime: Readonly<Record<string, number>>;
}

/** Two sets of added costs as one; either may be missing. */
export function addCosts(a: AddedCosts | undefined, b: AddedCosts | undefined): AddedCosts | undefined {
  if (!a || !b) return a ?? b;
  const sum = (x: Readonly<Record<string, number>>, y: Readonly<Record<string, number>>) => {
    const out: Record<string, number> = { ...x };
    for (const line of Object.keys(y).sort()) out[line] = (out[line] ?? 0) + (y[line] as number);
    return out;
  };
  return { annual: sum(a.annual, b.annual), oneTime: sum(a.oneTime, b.oneTime) };
}

/** The month's operating expenses, paid in cash. `added` is what the offices the bank has opened cost on top of the lines' own amounts. */
export function payOperatingExpenses(catalog: Catalog, bank: PlayerBank, period: number, added?: AddedCosts): void {
  const { opex } = catalog.config;
  const balances = bank.ledger.balances;
  const growth = pow(1 + opex.annualGrowth, period / MONTHS_PER_YEAR);
  const loans = grossLoans(catalog, balances);
  const deposits = totalDeposits(catalog, balances);
  const assets = totalAssets(catalog, balances);
  const lines: PostingLine[] = [];
  let total = 0;
  for (const line of opex.lines) {
    const annual = (line.annualFixed + (added?.annual[line.id] ?? 0)) * CENTS_PER_DOLLAR * growth + (line.perDollar.loans ?? 0) * loans + (line.perDollar.deposits ?? 0) * deposits + (line.perDollar.assets ?? 0) * assets;
    const amount = Math.max(0, roundHalfAway(annual / MONTHS_PER_YEAR + (added?.oneTime[line.id] ?? 0) * CENTS_PER_DOLLAR * growth));
    lines.push(debit(line.account, cents(amount), { line: line.id }));
    total += amount;
  }
  lines.push(credit(catalog.roles.cash, cents(total)));
  post(catalog.chart, bank.ledger, { period, phase: 'opex', source: 'opex.paid', lines });
}

/**
 * Deposit insurance: accrued each month on average assets less average tangible equity at `rate`
 * a year (what the FDIC priced the bank at for the quarter: `game/assessments.ts`), and paid at the
 * start of each quarter for the quarter before. Returns the month's assessment, cents.
 */
export function accrueDepositInsurance(catalog: Catalog, bank: PlayerBank, period: number, rate: number, quarterStart: boolean, special = 0): number {
  const { roles, chart } = catalog;
  if (quarterStart && bank.assessmentAccrued > 0) {
    post(chart, bank.ledger, {
      period,
      phase: 'opex',
      source: 'depositInsurance.paid',
      lines: [debit(roles.accruedExpenses, cents(bank.assessmentAccrued)), credit(roles.cash, cents(bank.assessmentAccrued))],
    });
    bank.assessmentAccrued = 0;
  }
  const previous = bank.ledger.periods[bank.ledger.periods.length - 1]?.closing ?? bank.ledger.balances;
  const now = bank.ledger.balances;
  const base = (totalAssets(catalog, previous) + totalAssets(catalog, now)) / 2 - (netAssets(catalog, previous) + netAssets(catalog, now)) / 2;
  // A special assessment's month (10 §10), cents, is accrued and paid with the rest.
  const amount = Math.max(0, roundHalfAway((base * rate) / MONTHS_PER_YEAR)) + Math.max(0, Math.round(special));
  bank.assessmentAccrued += amount;
  post(chart, bank.ledger, {
    period,
    phase: 'opex',
    source: 'depositInsurance.accrued',
    lines: [debit(roles.depositInsurance, cents(amount)), credit(roles.accruedExpenses, cents(amount))],
  });
  return amount;
}
