/** 03 §2, 06 §1. Accounting for already decided actions, independent of pricing or approval models. */
import { groupConfig as g, type EnforcementAction } from '@denovo/config';
import { closePeriod, credit, debit, openPeriod, post, type Ledger, type PostingLine } from '../accounting/ledger';
import { cashBalance, ledgerBalance, type PlayerBank } from '../bank/bank';
import { measureCapital, type CapitalPosition } from '../bank/capital';
import type { Catalog } from '../bank/catalog';
import { netAssets, totalAssets } from '../bank/measures';
import { payIncomeTax } from '../bank/tax';
import { cents, type Cents } from '../core/money';
import type { TickCtx } from '../core/tick';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR } from '../core/time';
import { adoptLedger, workingCopy, type Parent } from './books';

import { checkCovered, type Covered } from './affiliates';

type Action =
  | { kind: 'affiliateCredit'; terms: Omit<Covered, 'kind' | 'amount'> }
  | { kind: 'affiliateRepayment' }
  | { kind: 'debt' | 'downstream' | 'distribution' }
  | { kind: 'issue'; shares: number; fees: Cents }
  | { kind: 'dividend'; pay: number; nonObjection: boolean; excessApproved: boolean };

export type Instruction = Action & {
  amount: Cents;
  authorized: number;
  approved: number | null;
  execute: number;
};

export interface Group {
  bank: PlayerBank;
  parent: Parent;
  status: 'active' | 'failed';
}

type Context = Pick<TickCtx<Catalog>, 'month' | 'calendar' | 'phase' | 'config'>;

const dividendSource = 'bank.dividendDeclared';

/** Closed earnings to date, net of declarations, including the two preceding calendar years. */
export function earningsRoom(ledger: Ledger, ctx: Pick<Context, 'calendar' | 'month'>): Cents {
  const yearStart = ctx.month - ctx.calendar.monthOfYear(ctx.month) + 1;
  const first = Math.max(-1, yearStart - 2 * MONTHS_PER_YEAR);
  let retained = 0;
  for (const record of ledger.periods.slice(-(ctx.month - first))) {
    if (!record) continue;
    if (record.period < first) continue;
    if (record.period >= ctx.month) break;
    retained += record.netIncome;
    for (const move of record.equityMoves) if (move.source === dividendSource || move.source==='preferred.dividend' || move.source==='common.retire') retained += move.amount;
  }
  return cents(Math.max(0, retained));
}

export interface Restrictions {
  action: EnforcementAction;
  /** Eligible income for the buffer test and distributions already charged against that limit. */
  eligible: Cents;
  distributed: Cents;
  /** Remaining room under the applicable group capital and distribution approvals. */
  parentRoom: Cents;
}

function checkCapital(position: CapitalPosition, limits: Restrictions, amount: number) {
  if (position.deNovoLeverageShortfall || (position.category !== 'wellCapitalized' && position.category !== 'adequatelyCapitalized')) {
    throw new Error('Dividend breaches bank capital requirements');
  }
  if (position.maxPayoutShare < 1 && amount + limits.distributed > Math.floor(position.maxPayoutShare * limits.eligible)) {
    throw new Error('Conservation buffer payout limit');
  }
}

/** The parent is a paying agent. The bank's own return still owns the tax, refund and NOL.
 * Clear both legs gross on the payment date. No lending or use of agency cash. */
function remit(catalog: Catalog, bank: PlayerBank, parent: Ledger, period: number) {
  const { chart, roles } = catalog;
  const before = bank.ledger.journal.length;
  payIncomeTax(catalog, bank, period);
  for (const entry of bank.ledger.journal.slice(before)) {
    const refund = entry.source === 'tax.refund';
    const receipt = entry.lines.find(line => line.amount > 0);
    if (!receipt || (!refund && entry.source !== 'tax.paid')) throw new Error('Unexpected tax settlement');
    const amount = receipt.amount;
    const receive = refund ? 'authority' : 'bank';
    const pay = refund ? 'bank' : 'authority';
    post(chart, parent, { period, phase: 'corporate', source: 'agent.from.' + receive,
      lines: [debit(roles.cash, amount), credit(roles.taxesPayable, amount)] });
    post(chart, parent, { period, phase: 'corporate', source: 'agent.to.' + pay,
      lines: [debit(roles.taxesPayable, amount), credit(roles.cash, amount)] });
  }
}

/** One atomic batch per month. Pass only instructions due now, in locked order.
 * An invalid batch leaves both books, taxes, pending payment and share count untouched. */
export function settle(group: Group, ctx: Context, orders: readonly Instruction[], limits: Restrictions) {
  const { config: catalog, month, calendar } = ctx;
  const { chart, roles } = catalog;
  if (ctx.phase !== 'corporate' || group.status !== 'active' || openPeriod(group.bank.ledger) !== month
    || openPeriod(group.parent.ledger) !== month || group.parent.settledThrough !== month - 1) {
    throw new Error('Outside corporate settlement window');
  }
  for (const capacity of [limits.eligible, limits.distributed, limits.parentRoom]) {
    if (cents(capacity) < 0) throw new Error('Invalid payout capacity');
  }
  const bank = { ...group.bank, ledger: workingCopy(group.bank.ledger), tax: { ...group.bank.tax } };
  const parent = { ...group.parent, affiliates: [...group.parent.affiliates], ledger: workingCopy(group.parent.ledger) };
  const book = (ledger: Ledger, source: string, ...lines: PostingLine[]) =>
    post(chart, ledger, { period: month, phase: 'corporate', source, lines });
  const cash = roles.cash;
  if (ledgerBalance(catalog, parent.ledger, cash) < 0) throw new Error('Negative opening parent cash');
  const retained = catalog.config.coa.closing.retainedEarnings;
  const balance = (code: string) => ledgerBalance(catalog, parent.ledger, code);
  const monthsIntoQuarter = (calendar.monthOfYear(month) - 1) % MONTHS_PER_QUARTER + 1;
  if (monthsIntoQuarter === 1) remit(catalog, bank, parent.ledger, month);

  function payDividend() {
    const amount = cents(balance(g.dividendDue.code));
    if (amount <= 0 || amount !== -ledgerBalance(catalog, bank.ledger, g.dividendPayable)) throw new Error('Dividend mismatch');
    if (cashBalance(catalog, bank) < amount) throw new Error('Insufficient bank cash');
    book(bank.ledger, 'bank.dividendPaid', debit(g.dividendPayable, amount), credit(cash, amount));
    book(parent.ledger, 'parent.dividendCollected', debit(cash, amount), credit(g.dividendDue.code, amount));
    parent.dividendMonth = null;
  }
  if (parent.dividendMonth !== null && parent.dividendMonth < month) throw new Error('Overdue dividend');
  if (parent.dividendMonth === month) payDividend();
  let declared = 0;
  let distributed = 0;
  const priorShares = parent.shares;
  for (const order of orders) {
    const amount = cents(order.amount);
    if (amount <= 0 || order.execute !== month || order.approved === null || !Number.isSafeInteger(order.approved)
      || !Number.isSafeInteger(order.authorized) || order.authorized < 0 || order.approved < order.authorized || order.approved > month) {
      throw new Error('Invalid or unapproved instruction');
    }
    switch (order.kind) {
      case 'affiliateCredit': {
        // Only the extended H4 chart supports a bank-to-parent advance.
        const prior = bank.capital;
        if (!prior || prior.period !== month - 1 || !prior.wellCapitalized || prior.deNovoLeverageShortfall ||
          parent.unpaidSince !== null || order.terms.affiliate !== 2 || limits.action !== 'none' ||
          cashBalance(catalog, bank) < amount || bank.ledger.balances.length !== chart.leaves.length)
          throw new Error('Affiliate credit unavailable');
        const item = { ...structuredClone(order.terms), amount, kind: 'credit' } as const;
        checkCovered(prior.totalCapital, parent.affiliates, item);
        if (parent.review?.size.small !== false && amount - balance(g.parentDebt.code) - balance(g.affiliatePayable.code) >
            g.debtToEquity * netAssets(catalog,parent.ledger.balances)) throw new Error('Small BHC debt limit');
        parent.affiliates.push(item);
        book(bank.ledger, 'affiliate.advance', debit(g.affiliateCredit.code, amount), credit(cash, amount));
        book(parent.ledger, 'affiliate.borrowed', debit(cash, amount), credit(g.affiliatePayable.code, amount));
        break;
      }
      case 'affiliateRepayment': {
        if (!parent.affiliates.length || amount !== -balance(g.affiliatePayable.code)) throw new Error('Affiliate repayment mismatch');
        parent.affiliates = [];
        book(parent.ledger, 'affiliate.repaid', debit(g.affiliatePayable.code, amount), credit(cash, amount));
        book(bank.ledger, 'affiliate.collect', debit(cash, amount), credit(g.affiliateCredit.code, amount));
        break;
      }
      case 'issue': {
        if (!Number.isSafeInteger(order.shares) || order.shares <= 0 || !Number.isSafeInteger(parent.shares + order.shares)
          || order.fees < 0 || order.fees >= amount) throw new Error('Invalid issue');
        book(parent.ledger, 'parent.issue', debit(cash, amount), credit(roles.surplus, amount));
        book(parent.ledger, 'parent.issueCosts', debit(roles.surplus, order.fees), credit(cash, order.fees));
        parent.shares += order.shares;
        break;
      }
      case 'debt':
        if (parent.review?.debt.late || parent.review?.insolvent) throw new Error('Small BHC debt remediation');
        book(parent.ledger, 'parent.borrow', debit(cash, amount), credit(g.parentDebt.code, amount));
        break;
      case 'downstream':
        if (amount > balance(cash) + balance(g.affiliatePayable.code) + balance(roles.accruedExpenses))
          throw new Error('Insufficient parent cash for independent support');
        book(parent.ledger, 'parent.invest', debit(g.investment.code, amount), credit(cash, amount));
        book(bank.ledger, 'bank.contribution', debit(cash, amount), credit(roles.surplus, amount));
        break;
      case 'dividend': {
        if (declared || parent.dividendMonth !== null || !Number.isSafeInteger(order.pay) || order.pay < month) throw new Error('Invalid dividend date or duplicate declaration');
        if (limits.action === 'formal' || limits.action === 'consent') throw new Error('Enforcement restricts dividends');
        if (month < catalog.config.capital.deNovo.months && !order.nonObjection) throw new Error('Non-objection required');
        if (amount > earningsRoom(bank.ledger, ctx) && !order.excessApproved) throw new Error('Dividend exceeds retained income');
        if (month > 0 && bank.capital?.period !== month - 1) throw new Error('Missing prior capital');
        if (bank.capital) checkCapital(bank.capital, limits, amount);
        book(bank.ledger, dividendSource, debit(retained, amount), credit(g.dividendPayable, amount));
        book(parent.ledger, 'parent.dividendDue', debit(g.dividendDue.code, amount), credit(g.investment.code, amount));
        declared = amount;
        parent.dividendMonth = order.pay;
        if (order.pay === month) payDividend();
        // Test the proposed distribution on a private close, without spending CBLR grace.
        const trial = { ...bank, ledger: workingCopy(bank.ledger) };
        closePeriod(chart, trial.ledger);
        checkCapital(measureCapital(catalog, trial, month, { monthsIntoQuarter, monthsOpen: month,
          ...(bank.capital?.mandatoryOci ? { mandatoryOci: true } : {}) }), limits, amount);
        break;
      }
      case 'distribution':
        distributed = cents(distributed + amount);
        if (parent.review?.payoutRestricted) throw new Error('Parent payout restricted');
        if (distributed > limits.parentRoom) throw new Error('Parent payout limit');
        book(parent.ledger, 'parent.distribution', debit(retained, amount), credit(cash, amount));
        break;
      default:
        throw new Error('Unknown corporate instruction');
    }
    if (balance(cash) < 0) throw new Error('Insufficient parent cash');
    if (order.kind === 'debt' || order.kind === 'distribution') {
      const threshold = catalog.thresholds.find(t => t.id === 'midsize');
      if (!threshold) throw new Error('Missing small BHC threshold');
      const assets = totalAssets(catalog, bank.ledger.balances) + totalAssets(catalog, parent.ledger.balances)
        - balance(g.investment.code) - balance(g.dividendDue.code);
      const small = parent.review?.size.small ?? (assets + balance(g.affiliatePayable.code) < threshold.assets * 100);
      const equity = netAssets(catalog, parent.ledger.balances);
      if (small && (equity <= 0 || -balance(g.parentDebt.code) - balance(g.affiliatePayable.code) > g.debtToEquity * equity)) {
        throw new Error('Small BHC debt limit');
      }
    }
  }
  parent.settledThrough = month;
  adoptLedger(group.bank.ledger, bank.ledger);
  group.bank.tax = bank.tax;
  group.parent = parent;
  return { issued: parent.shares - priorShares, dilution: (parent.shares - priorShares) / parent.shares, declared, distributed };
}
